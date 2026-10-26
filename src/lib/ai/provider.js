// Provider adapter — provider-neutral interface + the Hive implementation.
// Hive chat completions are OpenAI-compatible with SSE streaming:
//   POST {base}/chat/completions   Authorization: Bearer <key>
//   request:  { model, messages, stream: true, max_completion_tokens, temperature, reasoning_effort }
//   response: `data: {choices[0].delta.content}` chunks, a final usage chunk, `data: [DONE]`
// Errors are JSON { status_code, message } (401 auth, 405 out-of-balance, 429 rate limit).
// Auth: 'proxy' mode gets the Authorization header injected server-side by the
// here.now proxy (never in the browser); 'direct' mode uses a session-only key.
import { authHeaders, chatEndpoint, HIVE_DEFAULTS } from './config.js'

export class ProviderError extends Error {
  constructor(code, message, opts = {}) {
    super(message || code)
    this.code = code
    this.retryable = !!opts.retryable
    this.status = opts.status ?? null
    this.userMessage = opts.userMessage || SAFE_MESSAGES[code] || SAFE_MESSAGES.network
  }
}

export const SAFE_MESSAGES = {
  not_configured:
    'The assistant isn\'t connected yet. Open Settings → AI assistant for the two-minute setup (proxy + API key), then try again.',
  auth: 'The AI provider rejected the request. If you just set things up, double-check the Hive API key in your here.now variables.',
  balance: 'Your Hive organization has no credit balance, so the model is paused. Top up at thehive.ai to continue.',
  rate_limited: 'There have been a lot of requests just now — give it a few seconds and try again.',
  rate_limited_local: 'Let\'s take it a little slower — one message at a time, please. 🙂',
  timeout: 'That took too long to answer. Nothing was changed — you can retry.',
  provider_down: 'The AI provider is having a moment. Nothing was changed — try again shortly.',
  malformed: 'The assistant sent something unexpected, so no action was taken. Retrying usually fixes it.',
  network: 'I couldn\'t reach the AI provider. Check the connection and try again.',
  aborted: 'Response stopped.',
  proxy_not_ready: 'The site\'s AI proxy isn\'t answering yet. If you just published, wait a few seconds and retry.',
}

// ---------------------------------------------------------------- helpers
const JITTER = () => Math.floor(Math.random() * 250)

function classify(status, bodyText) {
  let parsed = null
  try {
    parsed = JSON.parse(bodyText)
  } catch {
    /* not JSON */
  }
  const rawMessage = (parsed && (parsed.message || parsed.error?.message)) || ''
  if (status === 401 || status === 403) return new ProviderError('auth', rawMessage, { status })
  if (status === 405) return new ProviderError('balance', rawMessage, { status })
  if (status === 429) return new ProviderError('rate_limited', rawMessage, { status, retryable: true })
  if (status === 404) return new ProviderError('proxy_not_ready', rawMessage, { status })
  if (status >= 500) return new ProviderError('provider_down', rawMessage, { status, retryable: true })
  return new ProviderError('network', rawMessage || `HTTP ${status}`, { status })
}

function retryAfterMs(res) {
  const h = res.headers?.get?.('retry-after')
  const n = h ? Number(h) : NaN
  return Number.isFinite(n) ? Math.min(n * 1000, 5000) : null
}

// Parse one SSE payload; returns {content, usage, finishReason} or null.
function parseSsePayload(payload) {
  if (!payload || payload === '[DONE]') return null
  let obj
  try {
    obj = JSON.parse(payload)
  } catch {
    return null
  }
  const out = { content: '', usage: null, finishReason: null }
  const choice = obj.choices?.[0]
  if (choice) {
    if (choice.delta?.content) out.content = choice.delta.content
    if (choice.finish_reason) out.finishReason = choice.finish_reason
  }
  if (obj.usage && (obj.usage.prompt_tokens !== undefined || obj.usage.completion_tokens !== undefined)) {
    out.usage = {
      promptTokens: obj.usage.prompt_tokens ?? null,
      completionTokens: obj.usage.completion_tokens ?? null,
      totalTokens: obj.usage.total_tokens ?? null,
    }
  }
  return out
}

// ---------------------------------------------------------------- the adapter
/**
 * Streams a chat completion. onDelta(chunk) is called for each token chunk.
 * Returns { text, usage, finishReason, model }. Throws ProviderError.
 */
export async function hiveStreamChat({ cfg, messages, signal, onDelta, fetchImpl, maxTokens, temperature } = {}) {
  const fetchFn = fetchImpl || fetch
  const url = chatEndpoint(cfg)
  const body = {
    model: cfg.model,
    messages,
    stream: true,
    max_completion_tokens: maxTokens ?? cfg.maxCompletionTokens ?? HIVE_DEFAULTS.maxCompletionTokens,
    temperature: temperature ?? cfg.temperature ?? HIVE_DEFAULTS.temperature,
    reasoning_effort: cfg.reasoningEffort || HIVE_DEFAULTS.reasoningEffort,
  }

  const timeoutMs = cfg.timeoutMs || HIVE_DEFAULTS.timeoutMs
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, timeoutMs)
  const onAbort = () => ctrl.abort()
  // Guard: the caller may abort BEFORE we attach the listener (abort() is
  // synchronous). Without this check the request would hang until timeout.
  if (signal?.aborted) ctrl.abort()
  else signal?.addEventListener?.('abort', onAbort)

  try {
    // If the caller already cancelled before we got here, don't send anything.
    if (ctrl.signal.aborted) throw new ProviderError('aborted', 'Stopped by user')
    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'text/event-stream',
        ...authHeaders(cfg),
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })

    if (!res.ok) {
      let text = ''
      try {
        text = (await res.text()).slice(0, 2000)
      } catch {
        /* ignore */
      }
      const err = classify(res.status, text)
      if (res.status === 429) {
        const wait = retryAfterMs(res)
        if (wait) err.retryAfterMs = wait
      }
      throw err
    }

    const ctype = res.headers?.get?.('content-type') || ''
    let text = ''
    let usage = null
    let finishReason = null

    if (ctype.includes('text/event-stream') && res.body?.getReader) {
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split(/\r?\n\r?\n/)
        buffer = parts.pop() || ''
        for (const part of parts) {
          for (const line of part.split(/\r?\n/)) {
            if (!line.startsWith('data:')) continue
            const payload = line.slice(5).trim()
            if (payload === '[DONE]') {
              buffer = ''
              continue
            }
            const parsed = parseSsePayload(payload)
            if (!parsed) continue
            if (parsed.content) {
              text += parsed.content
              onDelta?.(parsed.content)
            }
            if (parsed.usage) usage = parsed.usage
            if (parsed.finishReason) finishReason = parsed.finishReason
          }
        }
      }
    } else {
      // Non-streaming fallback (some proxies buffer): parse a whole chat.completion.
      const raw = await res.text()
      let obj = null
      try {
        obj = JSON.parse(raw)
      } catch {
        throw new ProviderError('malformed', 'Unparseable response body')
      }
      text = obj.choices?.[0]?.message?.content || ''
      if (obj.usage) {
        usage = { promptTokens: obj.usage.prompt_tokens ?? null, completionTokens: obj.usage.completion_tokens ?? null, totalTokens: obj.usage.total_tokens ?? null }
      }
      finishReason = obj.choices?.[0]?.finish_reason || null
      if (text && onDelta) onDelta(text)
    }

    return { text, usage, finishReason, model: cfg.model }
  } catch (e) {
    if (e instanceof ProviderError) throw e
    if (timedOut) throw new ProviderError('timeout', 'Request timed out', { retryable: true })
    if (signal?.aborted) throw new ProviderError('aborted', 'Stopped by user')
    if (e?.name === 'AbortError') throw new ProviderError('timeout', 'Aborted', { retryable: true })
    throw new ProviderError('network', e?.message || 'Network failure', { retryable: true })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onAbort)
  }
}

/** Retries transient failures (network, timeout, 429, 5xx) with backoff. */
export async function streamChatWithRetry(opts, { retries = 2 } = {}) {
  let attempt = 0
  for (;;) {
    try {
      return await hiveStreamChat(opts)
    } catch (e) {
      if (!(e instanceof ProviderError) || !e.retryable || opts.signal?.aborted || attempt >= retries) throw e
      const wait = e.retryAfterMs || 600 * 2 ** attempt + JITTER()
      await new Promise((r) => setTimeout(r, Math.min(wait, 5000)))
      attempt++
    }
  }
}

/** Light local rate limiting: one request at a time, min gap, hourly cap. */
const _stamps = []
export function localRateLimitOk(now = Date.now()) {
  const hourAgo = now - 3600000
  while (_stamps.length && _stamps[0] < hourAgo) _stamps.shift()
  const last = _stamps.length ? _stamps[_stamps.length - 1] : null
  if (last !== null && now - last < 1500) return { ok: false, reason: 'too_fast' }
  if (_stamps.length >= 60) return { ok: false, reason: 'hour_cap' }
  return { ok: true }
}
export function noteRequest(now = Date.now()) {
  _stamps.push(now)
}
// Test-only helper: clears the local request window between test cases.
export function __resetRateLimits() {
  _stamps.length = 0
}

/** Connection test used by Settings → "Test connection". */
export async function testConnection(cfg, { fetchImpl } = {}) {
  const res = await streamChatWithRetry(
    {
      cfg,
      fetchImpl,
      messages: [
        { role: 'user', content: 'Reply with exactly: ok' },
      ],
      maxTokens: 8,
      temperature: 0,
    },
    { retries: 0 },
  )
  return { ok: true, model: res.model, text: res.text.slice(0, 40), usage: res.usage }
}
