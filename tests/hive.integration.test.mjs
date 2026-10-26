// OPT-IN integration test against the real Hive API. Never runs by default —
// CI and normal test runs use mocks only. To run it:
//   RUN_HIVE_INTEGRATION=1 HIVE_API_KEY=<your key> node --test tests/hive.integration.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hiveStreamChat } from '../src/lib/ai/provider.js'
import { resolveConfig, setSessionKey } from '../src/lib/ai/config.js'

const ENABLED = process.env.RUN_HIVE_INTEGRATION === '1' && !!process.env.HIVE_API_KEY

test(
  'Hive integration: real chat completion with streaming + usage',
  { skip: ENABLED ? false : 'opt-in only: set RUN_HIVE_INTEGRATION=1 and HIVE_API_KEY' },
  async () => {
    setSessionKey(process.env.HIVE_API_KEY)
    const cfg = {
      ...resolveConfig({ mode: 'direct', baseUrl: process.env.HIVE_BASE_URL || '' }),
      mode: 'direct',
    }
    const res = await hiveStreamChat({
      cfg,
      messages: [{ role: 'user', content: 'Reply with exactly: ok' }],
      maxTokens: 8,
      temperature: 0,
    })
    assert.match(res.text.toLowerCase(), /ok/)
    assert.ok(res.usage && res.usage.totalTokens >= 0)
    setSessionKey(null)
  },
)
