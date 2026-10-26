// AI configuration. The API key NEVER lives here — it is injected server-side
// by the here.now proxy route (see public/.herenow/proxy.json), or by the
// Vite dev middleware from the HIVE_API_KEY environment variable.
//
// Provider modes:
//   'proxy'  — production default: same-origin /api/hive/* proxy (key hidden)
//   'mock'   — offline deterministic provider for demos and tests
//   'direct' — advanced/local testing only: absolute base URL + session-only
//              key typed by the developer (never persisted, never bundled)

export const HIVE_DEFAULTS = {
  baseUrl: 'https://api-cdn.thehive.ai/api/v3',
  model: 'deepseek-ai/deepseek-v4.1-flash-1017',
  proxyPath: '/api/hive',
  reasoningEffort: 'low',
  temperature: 0.5,
  timeoutMs: 45000,
  // Generous ceiling: this is a REASONING model — hidden reasoning tokens and
  // the visible reply share this budget. A tight cap lets reasoning starve the
  // reply (or cut off the JSON action block). Unused tokens cost nothing.
  maxCompletionTokens: 1400,
}

// Session-only key for 'direct' mode. Deliberately a module variable (never
// localStorage, never persisted, cleared on reload) — see SettingsAi warnings.
let sessionKey = null

export function setSessionKey(key) {
  sessionKey = key && key.trim() ? key.trim() : null
}

export function hasSessionKey() {
  return !!sessionKey
}

/**
 * Resolves effective provider configuration from app state.
 * state.ai.provider holds user overrides ({ mode, baseUrl, model, proxyPath }).
 */
export function resolveConfig(aiProvider = {}) {
  const mode = aiProvider.mode || 'proxy'
  const baseUrl = (aiProvider.baseUrl || HIVE_DEFAULTS.baseUrl).replace(/\/+$/, '')
  const model = aiProvider.model || HIVE_DEFAULTS.model
  const proxyPath = (aiProvider.proxyPath || HIVE_DEFAULTS.proxyPath).replace(/\/+$/, '')
  return { mode, baseUrl, model, proxyPath, ...HIVE_DEFAULTS, baseUrlResolved: baseUrl }
}

export function configReadiness(cfg) {
  if (cfg.mode === 'mock') return { ready: true, mode: 'mock', note: 'Demo provider — no network calls.' }
  if (cfg.mode === 'direct') {
    return hasSessionKey()
      ? { ready: true, mode: 'direct', note: 'Direct mode (testing). Key is kept in memory for this session only.' }
      : { ready: false, mode: 'direct', note: 'Enter a session key to use direct mode, or use a different mode.' }
  }
  return {
    ready: true,
    mode: 'proxy',
    note: 'Routes through your site\'s server-side proxy. If it says "not configured", add the HIVEAPIKEY variable and publish the proxy.json manifest (see setup guide).',
  }
}

export function chatEndpoint(cfg) {
  if (cfg.mode === 'direct') return `${cfg.baseUrl}/chat/completions`
  if (cfg.mode === 'mock') return 'mock://local'
  return `${cfg.proxyPath}/chat/completions`
}

// Auth header is added:
//  - proxy mode: by here.now server-side (${HIVEAPIKEY} template) — we send none
//  - direct mode: from the session-only key
export function authHeaders(cfg) {
  if (cfg.mode === 'direct' && sessionKey) return { Authorization: `Bearer ${sessionKey}` }
  return {}
}
