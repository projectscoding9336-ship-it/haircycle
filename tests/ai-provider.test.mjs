import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ProviderError, hiveStreamChat, streamChatWithRetry, testConnection } from '../src/lib/ai/provider.js'
import { resolveConfig, chatEndpoint, authHeaders, configReadiness, setSessionKey } from '../src/lib/ai/config.js'

const sse = (chunks, { status = 200, contentType = 'text/event-stream' } = {}) => {
  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder()
      for (const c of chunks) controller.enqueue(enc.encode(c))
      controller.close()
    },
  })
  return new Response(stream, { status, headers: { 'content-type': contentType } })
}

const chunksFor = (obj) => [
  `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: obj.a }, finish_reason: null }] })}\n\n`,
  `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: obj.b }, finish_reason: null }] })}\n\n`,
  `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [], usage: { prompt_tokens: 18, completion_tokens: 7, total_tokens: 25 } })}\n\n`,
  'data: [DONE]\n\n',
]

test('config: proxy mode points at the same-origin proxy and carries no key', () => {
  const cfg = resolveConfig({})
  assert.equal(cfg.mode, 'proxy')
  assert.equal(chatEndpoint(cfg), '/api/hive/chat/completions')
  assert.deepEqual(authHeaders(cfg), {})
  assert.equal(cfg.baseUrl, 'https://api-cdn.thehive.ai/api/v3')
  assert.equal(cfg.model, 'deepseek-ai/deepseek-v4.1-flash-1017')
})

test('config: readiness per mode', () => {
  assert.equal(configReadiness(resolveConfig({ mode: 'proxy' })).ready, true)
  assert.equal(configReadiness(resolveConfig({ mode: 'mock' })).ready, true)
  assert.equal(configReadiness(resolveConfig({ mode: 'direct' })).ready, false) // no session key
  setSessionKey('test-session-key')
  assert.equal(configReadiness(resolveConfig({ mode: 'direct' })).ready, true)
  const cfg = resolveConfig({ mode: 'direct' })
  assert.equal(authHeaders(cfg).Authorization, 'Bearer test-session-key')
  setSessionKey(null) // never leave a key around
})

test('Hive adapter: parses SSE content and usage', async () => {
  const seen = { url: null, body: null }
  const fetchImpl = async (url, opts) => {
    seen.url = url
    seen.body = JSON.parse(opts.body)
    return sse(chunksFor({ a: 'Hello', b: ' there' }))
  }
  const deltas = []
  const res = await hiveStreamChat({
    cfg: resolveConfig({}),
    messages: [{ role: 'user', content: 'hi' }],
    onDelta: (d) => deltas.push(d),
    fetchImpl,
  })
  assert.equal(seen.url, '/api/hive/chat/completions')
  assert.equal(seen.body.model, 'deepseek-ai/deepseek-v4.1-flash-1017')
  assert.equal(seen.body.stream, true)
  assert.ok(seen.body.max_completion_tokens > 0)
  assert.equal(res.text, 'Hello there')
  assert.deepEqual(deltas, ['Hello', ' there'])
  assert.deepEqual(res.usage, { promptTokens: 18, completionTokens: 7, totalTokens: 25 })
})

test('Hive adapter: 401 → auth error (safe message, not retryable)', async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ status_code: 401, message: 'Authorization header missing' }), { status: 401, headers: { 'content-type': 'application/json' } })
  await assert.rejects(
    () => hiveStreamChat({ cfg: resolveConfig({}), messages: [], fetchImpl }),
    (e) => e instanceof ProviderError && e.code === 'auth' && e.retryable === false && /rejected|key/i.test(e.userMessage),
  )
})

test('Hive adapter: 405 out-of-balance → balance error', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ status_code: 405, message: 'Organization paused' }), { status: 405 })
  await assert.rejects(
    () => hiveStreamChat({ cfg: resolveConfig({}), messages: [], fetchImpl }),
    (e) => e.code === 'balance',
  )
})

test('Hive adapter: 429 is retried with backoff, then succeeds', async () => {
  let calls = 0
  const fetchImpl = async () => {
    calls++
    if (calls === 1) return new Response(JSON.stringify({ status_code: 429, message: 'Too Many Requests' }), { status: 429, headers: { 'retry-after': '0' } })
    return sse(chunksFor({ a: 'ok', b: '' }))
  }
  const res = await streamChatWithRetry({ cfg: resolveConfig({}), messages: [], fetchImpl }, { retries: 2 })
  assert.equal(calls, 2)
  assert.equal(res.text, 'ok')
})

test('Hive adapter: timeout aborts and maps to a safe timeout error', async () => {
  const fetchImpl = (url, opts) =>
    new Promise((_, reject) => {
      opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    })
  await assert.rejects(
    () => hiveStreamChat({ cfg: resolveConfig({ timeoutMs: 60 }), messages: [], fetchImpl }),
    (e) => e.code === 'timeout' && e.retryable === true,
  )
})

test('Hive adapter: user cancellation maps to aborted, never retried', async () => {
  const ctrl = new AbortController()
  const fetchImpl = (url, opts) =>
    new Promise((_, reject) => {
      opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    })
  const p = hiveStreamChat({ cfg: resolveConfig({}), messages: [], fetchImpl, signal: ctrl.signal })
  ctrl.abort()
  await assert.rejects(() => p, (e) => e.code === 'aborted')
  await assert.rejects(
    () => streamChatWithRetry({ cfg: resolveConfig({}), messages: [], fetchImpl, signal: ctrl.signal }, { retries: 2 }),
    (e) => e.code === 'aborted',
  )
})

test('Hive adapter: malformed SSE payloads are skipped, not crashed on', async () => {
  const fetchImpl = async () => sse(['data: {not json}\n\n', ...chunksFor({ a: 'fine', b: '' })])
  const res = await hiveStreamChat({ cfg: resolveConfig({}), messages: [], fetchImpl })
  assert.equal(res.text, 'fine')
})

test('Hive adapter: non-streaming JSON fallback (buffering proxies)', async () => {
  const fetchImpl = async () =>
    new Response(
      JSON.stringify({ choices: [{ message: { content: 'buffered reply' }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  const res = await hiveStreamChat({ cfg: resolveConfig({}), messages: [], fetchImpl })
  assert.equal(res.text, 'buffered reply')
  assert.equal(res.usage.totalTokens, 8)
})

test('connection test helper works against the mock transport', async () => {
  const fetchImpl = async () => sse(chunksFor({ a: 'ok', b: '' }))
  const res = await testConnection(resolveConfig({}), { fetchImpl })
  assert.equal(res.ok, true)
  assert.equal(res.text, 'ok')
})
