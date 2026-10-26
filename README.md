# HairCycle Life

A personal routine journal — hair care, skincare, study, habits, goals and daily
planning — with a built-in AI assistant. 100% static (works as a PWA), data stays
in your browser (localStorage), no account, no backend.

**Live:** https://smooth-tinsel-e2z9.here.now/

---

## Quick start (local development)

```bash
# install dependencies (use the flag if your npm cache complains)
npm install

# run the app with the AI assistant connected (key stays server-side)
HIVE_API_KEY=your-hive-key node node_modules/vite/bin/vite.js npm run dev
# → http://localhost:5173

# run the app WITHOUT an AI key (assistant runs in offline demo mode)
node node_modules/vite/bin/vite.js npm run dev
```

> If `npm`/`yarn` behave oddly in your environment, call vite directly as shown:
> `node node_modules/vite/bin/vite.js build` / `... npm run dev`.

## Tests

```bash
node --test                 # full suite (unit + integration with mocks)
```

- All tests run **offline** with a deterministic mock provider — no key, no cost.
- One test is **opt-in** (real Hive API call):
  ```bash
  RUN_HIVE_INTEGRATION=1 HIVE_API_KEY=your-key node --test tests/hive.integration.test.mjs
  ```

## Build & deploy

```bash
node node_modules/vite/bin/vite.js build          # → dist/
/root/.agents/skills/here-now/scripts/publish.sh ./dist --slug smooth-tinsel-e2z9 --client opencode
```

---

## AI assistant setup

### 1. Get a Hive API key
Create an account at **thehive.ai**, add credit, copy your **secret API key**.

### 2. Tell here.now about it (one time, for the live site)
The key is injected **server-side** into a proxy route — it never appears in the
browser bundle, the JS, or your data.

- Set an account variable named **`HIVEAPIKEY`** = your Hive key
  (dashboard, or `PUT /api/v1/me/variables/HIVEAPIKEY` — see https://here.now/docs).
- The proxy manifest lives at `public/.herenow/proxy.json` and is republished
  with the site:
  ```json
  { "proxies": { "/api/hive/chat/completions": {
      "upstream": "https://api-cdn.thehive.ai/api/v3/chat/completions",
      "method": "POST",
      "headers": { "Authorization": "Bearer ${HIVEAPIKEY}" } } } }
  ```
- Verify: `curl -s -X POST https://smooth-tinsel-e2z9.here.now/api/hive/chat/completions -H 'content-type: application/json' -d '{"model":"deepseek-ai/deepseek-v4.1-flash-1017","messages":[{"role":"user","content":"hi"}],"stream":false}'`
  → `200` with a `choices` array means it works.

### 3. Local dev
`HIVE_API_KEY=... npm run dev` — the vite dev middleware (`vite.config.js`)
forwards `/api/hive/*` to Hive with the key from the environment variable.
(Env var name for local dev is your choice; only the deployed proxy uses `HIVEAPIKEY`.)

### Provider modes (Settings → AI assistant)
| Mode | Key source | Use for |
|---|---|---|
| `proxy` (default) | here.now variable, server-side | production |
| `mock` | none — offline, deterministic | trying the UI free |
| `direct` | session-only, memory only, never saved | local testing |

**Model:** `deepseek-ai/deepseek-v4.1-flash-1017` — a *reasoning* model. Hidden
reasoning tokens share the reply budget, so `maxCompletionTokens` (1400) is
deliberately generous. Streaming deltas carry reasoning in `reasoning_content`
(ignored by the app) and the visible reply in `content` (used).

---

## How the AI stays safe (architecture)

```
message → context builder (only enabled modules, minimal data, ids+dates)
        → system prompt (personality + rules + allowlist digest)
        → Hive via /api/hive proxy (key injected server-side)
        → parse fenced ```json proposal (bare JSON is ignored)
        → validate: 30-op allowlist, field types/enums/dates, real record ids,
          ambiguity checks, module-permission check
        → sensitive ops (deletions, permissions, privacy, memories):
          confirmation bound to a state hash + 10-min expiry, re-checked at click
        → execute through the same pure functions the UI uses
        → append-only audit log (redacted summaries, no secrets)
```

Key files (all under `src/lib/ai/`):
`config.js` (provider modes) · `provider.js` (Hive adapter: SSE, retries,
timeout, rate limit) · `mock.js` (offline provider) · `context.js` (minimum
authorized retrieval) · `prompts.js` (system prompt) · `registry.js` (30
allowlisted operations) · `schema.js` (argument validation) · `proposal.js`
(parse/validate/execute) · `orchestrator.js` (the single execution path) ·
`audit.js` (activity log).

UI: `src/components/Assistant.jsx` (chat, proposal forms, confirmations,
activity, memories) and `src/components/SettingsAi.jsx` (permissions, privacy,
provider).

Data schema is version 3 (`SCHEMA_VERSION` in `src/lib/model.js`); v1/v2 data
migrates automatically and keeps all existing records.

## Known limitations

- Single-user, local-first: safeguards protect against AI errors and prompt
  injection, not a hostile person with your device.
- Chat replies are generated text — only *actions* are validated against real
  records. Check the Activity tab for what actually happened.
- Not medical: no diagnoses, ever.
- Your message + a short summary of relevant records go to Hive (TheHive.ai)
  when you use the assistant — review their retention/training policies.
