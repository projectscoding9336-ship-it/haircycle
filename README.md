# HairCycle Life 2.0

A personal routine journal — hair care, skincare, study, habits, goals and daily
planning — with a built-in AI assistant. 100% static (works as a PWA), data stays
in your browser (localStorage), no account, no backend.

**Live:** https://smooth-tinsel-e2z9.here.now/
**Last deployed version:** `01M9QHPJC1WGHZ7A6N21XZT20C` (Animation Step 7; verified on the live site).

**What's in 2.0** (over the original app — every original feature is preserved):

- **Premium pastel UI** — lavender/blush/warm-white design, light + dark, Lucide
  icons + custom SVG art (no emoji as interface), desktop sidebar / tablet /
  mobile bottom nav + quick-add, no horizontal scrolling.
- **Smart Today dashboard** — greeting header, day progress card, chronological
  schedule with one-tap complete/edit, deadlines, conflict warnings, shortcuts.
- **Unified calendar** — week/month views merging tasks, study sessions and goal
  deadlines with module-aware filtering and conflict detection.
- **Assistant everywhere** — floating button on every module (hidden where it
  can't help), opens the chat in one tap.
- **Problem-solving engine** — findings computed from your real records (facts
  separated from hypotheses) with 2–3 options, each with pros and cons.
- **What-if simulations** — "what if I move my wash / can my deadlines fit?"
  projections that never write; apply goes through the normal confirmation rails.
- **Proactive gentle nudges (opt-in, off by default)** — one local tip at the
  top of the chat, gated by quiet hours, a daily cap and a cooldown.
- **"Was this helpful?" feedback** — rate any reply or nudge; preferences are
  learned by simple counts of your ratings (never model-written), deletable.
- **Hardened AI safety** — 30-op allowlist, module permissions, minimum-context
  retrieval, prompt-injection containment, sensitive-action confirmations bound
  to a state hash, append-only redacted audit log (see below).
- **LifeOS foundation (Phase 2)** — six top-level destinations (Today, Explore,
  Organise, AI, Insights, Profile) layered over the original pages, schema v4
  with safe migration, debounced autosave, a pre-import safety snapshot,
  text-size / reduced-motion settings, keyboard skip link, `aria-current` and
  WCAG-AA contrast text tokens. A Content Security Policy blocks third-party
  scripts.
- **Gentle onboarding (Phase 3)** — a one-time welcome for brand-new profiles
  (name, module choices, optional starter examples), a Profile page to personalise
  or replay the welcome, and clearly marked example records that can be removed
  without touching anything you created.
- **Real destination hubs (Phase 4)** — the Organise hub gathers tasks, habits,
  study items and goals with filters, quick-add and edit links into existing forms;
  the Insights hub shows wash cadence, habit consistency/streaks, study time and
  goal progress computed locally from your records (no uploads, no invented numbers).
- **Explore 3D world (Phase 5)** — an optional little 3D island map of the six
  destinations, dynamically imported only from the Explore page. It pauses in
  background tabs, is skipped when reduced motion is on or WebGL is unavailable,
  and always has a complete 2D map of real navigation buttons.
- **AI hub (Phase 6)** — the AI destination shows honest provider status and
  ready-to-send questions built locally from your own findings. Nothing is sent
  until you review it in the chat composer; the assistant can be switched off
  from the hub, and module permissions still apply.
- **Animation Step 7** — Mobile performance verified: no horizontal scroll at
  360/390/412 px and tablet, no accidental input zoom, smooth scrolling, calm
  behaviour with animations off or Subtle, exactly one lazy 3D canvas that
  pauses in background tabs.
- **Animation Step 6** — Settings upgrade: animations on/off, Subtle/Normal
  intensity, reduced motion, 3D Universe switch, theme, text size, reminders,
  module management, and an optional local completion tone (off by default).
  Every control persists and reduced motion always wins.
- **Animation Step 5** — Calendar and interaction motion: selected dates pop,
  view changes fade, modals/bottom sheets rise smoothly with fading backdrops,
  and progress bars use the shared easing. All actions remain functional.
- **Animation Step 4** — Subject animations: floating strawberry and original
  study character, fading subject tabs, smooth routine/product lists, animated
  study ring and brief completion celebrations, gentle habit plant growth and
  goal milestone effects. All obey the animation and reduced-motion settings.
- **Animation Step 3** — Home animations: greeting fade, staggered card
  entrances, gently floating module icons, a smooth SVG progress ring and a
  brief completion celebration. All use transform/opacity and obey the
  animations-off and reduced-motion settings.
- **Animation Step 2** — a CSS-only motion system: short transform/opacity
  utilities, Subtle/Normal intensity tokens, an animations off switch and a
  silent-by-default sound preference (controls arrive in Step 6). Reduced motion
  still overrides everything.
- **Phase 7 production PWA** — installable manifest and icons, service worker
  cache bumped to `haircycle-life-v4` (old caches are cleared on activation),
  offline shell verified from the live production build.
- **Phase 6 testing & polish** — verified no horizontal scrolling at 360, 390,
  412 px, tablet and desktop across nine routes; 44px touch targets; accessible
  button names and skip link; reduced motion; offline shell from the service
  worker; and lazy 3D loading (zero canvases and no 3D chunk until Universe opens).
- **Phase 5 calendar & progress** — the calendar now has Day, Week, Month and
  Agenda views, all reading real records; Progress adds task completion,
  skincare steps, saved study minutes and real milestones alongside the existing
  habit / hair / goal summaries.
- **Phase 4 single Universe** — the older duplicate Explore 3D world was
  removed after a dependency check. There is now exactly one optional 3D scene,
  one WebGL canvas and one 3D setting; no user data was touched.
- **Phase 3 subject modules** — Skincare has a strawberry home with real
  weekly routine bars plus weekly/monthly progress; Study has an original
  illustrated student character, a daily goal, subject breakdown and a focus
  timer with custom duration and short/long breaks (breaks are never logged as
  study time); Hair Care, Habits and Goals have gentle colour identities and
  honest, real-record milestones. No medical scores or invented progress.
- **Phase 2 home** — the Today dashboard is the default home again; the 3D
  Universe is now an optional destination reached by an "Explore Universe"
  action. The dashboard has a profile avatar, all daily quick actions, and
  friendly setup suggestions for a brand-new journal (real actions only).
- **Phase 1 foundation** — compact five-tab mobile navigation (Home, Planner,
  prominent central **Add**, Progress, Profile), subject colour tokens
  (strawberry / lavender / lilac / mint / peach / warm gold), a visible Backup
  button on Profile, and verified local-first storage with safe migrations.
- **Reminders Centre** — one honest place for every reminder you configured
  (routines, habits, study deadlines, washes, sunscreen). Shows what is due now,
  lets you silence an item for today, request system notices and send a local
  test. No push service, no background delivery, no tracking.
- **Premium 3D Digital Universe (new Phase 5)** — the **home page itself** is an
  explorable lavender/midnight world with eight interactive destinations
  (Personal Space, Knowledge, Wellness, Productivity, Finance, Memory, AI and
  Time portals). Select a platform by pointer, tap or keyboard to open a glass
  holographic panel built from real records; rotate and zoom the world; every
  portal opens its real page. A one-tap **Flat view** preserves the original
  Smart Today dashboard, and a complete 2D universe covers reduced motion,
  weak devices, hidden tabs and browsers without WebGL. Finance (local budgets
  and savings) and a standalone Journal page are included; no reward or penalty
  is attached to missed days.

---

## Quick start (local development)

```bash
# install dependencies (use the flag if your npm cache complains)
npm install

# run the app with the AI assistant connected (key stays server-side)
HIVE_API_KEY=your-hive-key node node_modules/vite/bin/vite.js
# → http://localhost:5173

# run the app WITHOUT an AI key (assistant runs in offline demo mode)
node node_modules/vite/bin/vite.js
```

> If `npm`/`yarn` behave oddly in your environment, call vite directly as shown:
> `node node_modules/vite/bin/vite.js build` / `... npm run dev`.

## Tests

```bash
node --test                 # full suite: 279 tests (278 pass, 1 opt-in skip)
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
message → context builder (only enabled modules, minimal data, ids+dates,
          locally computed insights + your feedback ratings)
        → system prompt (personality + rules + allowlist digest)
        → Hive via /api/hive proxy (key injected server-side)
        → parse fenced ```json block (action OR what-if simulation; bare JSON ignored)
        → validate: 30-op allowlist, field types/enums/dates, real record ids,
          ambiguity checks, module-permission check
        → sensitive ops (deletions, permissions, privacy, memories):
          confirmation bound to a state hash + 10-min expiry, re-checked at click
        → execute through the same pure functions the UI uses
        → append-only audit log (redacted summaries, no secrets)
```

Simulations (`{"simulate": ...}` blocks) follow the same validation but are
computed locally and NEVER write; the chat card offers "Apply it", which routes
back through the ordinary confirmation rails above.

Key files (all under `src/lib/ai/`):
`config.js` (provider modes) · `provider.js` (Hive adapter: SSE, retries,
timeout, rate limit) · `mock.js` (offline provider) · `context.js` (minimum
authorized retrieval) · `prompts.js` (system prompt) · `registry.js` (30
allowlisted operations) · `schema.js` (argument validation) · `proposal.js`
(parse/validate/execute) · `solver.js` (problem-solving findings + what-if
simulations, pure) · `proactive.js` (nudge gates, feedback, learned
preferences, pure) · `orchestrator.js` (the single execution path) ·
`audit.js` (activity log).

UI: `src/components/Assistant.jsx` (chat, proposal forms, confirmations,
nudge card, feedback, activity, memories), `src/components/SettingsAi.jsx`
(permissions, privacy, nudges, learned preferences, provider) and
`src/components/Shell.jsx` (assistant FAB).

Data schema is version 4 (`SCHEMA_VERSION` in `src/lib/model.js`); v1/v2/v3 data
migrates automatically and keeps all existing records. A one-time backup is
written before any migration. New fields (AI, accessibility choices, onboarding
flag) are additive — older saved states gain safe defaults (nudges off, no
welcome) on load.

## Backup, restore, leaving

- **Export**: Settings → Data & privacy → Export — one JSON file with every
  record, memory, conversation and the audit log. Do this regularly; it is the
  only copy (your data lives in this browser's localStorage).
- **Restore**: Settings → Data & privacy → Import — the file replaces current
  data after a confirmation showing what it contains. Before the replace, your
  current data is snapshotted automatically; "Download snapshot before last
  import" stays available on this page. A pre-migration backup is also offered
  if an old-format file needs upgrading.
- **Erase everything**: Settings → Data & privacy → Erase — removes the storage
  key entirely.
- Deleting the browser/site data or using a different browser/device = the data
  is gone unless you exported it. There is no cloud sync and no account — by
  design.

## Deployment

```bash
node node_modules/vite/bin/vite.js build          # → dist/ (includes .herenow/proxy.json)
/root/.agents/skills/here-now/scripts/publish.sh ./dist --slug smooth-tinsel-e2z9 --client opencode
# verify: the published index.html must reference the new hashed bundle,
# and a live completion must return 200 (curl example in "AI assistant setup")
```

## Known limitations (honest list)

- **Single-user, local-first**: safeguards protect against AI errors and prompt
  injection, not a hostile person with your device. Anyone with the device has
  the data. No multi-user accounts, no cloud sync, no server-side backup.
- **Chat replies are generated text** — only *actions* are validated against
  real records. Occasionally the wording of a reply can still be wrong; the
  Activity tab shows exactly what was executed.
- **Not medical, ever**: no diagnoses; reaction notes are your observations.
  Persistent or worrying symptoms deserve a professional.
- **Your message + a short summary of relevant records go to Hive
  (TheHive.ai)** when you use the assistant — review their retention/training
  policies. The API key never reaches the browser.
- **What-if coverage is partial**: `wash.move`, `task.move` (needs an estimated
  duration for exact overlap checks), `habit.reduce` and `study.fitCheck` exist;
  there is no simulation for moving a study item's due date (no update op for
  study items yet).
- **Proactive nudges** appear only in the assistant chat (not on the home
  screen), at most a few per day, and need the app open — there is no
  background/scheduled notification for them.
- **Learned preferences are simple counts** of your ratings (≥2 events per
  line) — deliberately dumb, not a profile. They can be deleted any time.
- **Feedback module attribution** uses a keyword guess on the message text and
  can mislabel unusual wording.
- **Reminders** only fire while the app is open (in-app or system notification).
- **The audit log is append-only from the UI and the AI** — but it lives in
  localStorage like everything else; clearing browser data clears it.
