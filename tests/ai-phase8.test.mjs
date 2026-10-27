// Phase 8 evidence: proactive advice (opt-in), feedback tracking and
// learned preferences. Requirements proven here:
//  - nudges are off by default and gated by quiet hours, a daily cap, a
//    cooldown and BOTH module toggles;
//  - feedback stores area + rating only; recording is pure and capped;
//  - learned preferences are mechanical counts (>=2 events), never prose
//    invented by the model, and are deletable;
//  - feedback rides into the next request (transcript annotation + context).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState, migrate } from '../src/lib/model.js'
import { MockProvider } from '../src/lib/ai/mock.js'
import { __resetRateLimits } from '../src/lib/ai/provider.js'
import { runTurn } from '../src/lib/ai/orchestrator.js'
import { buildContext } from '../src/lib/ai/context.js'
import * as A from '../src/lib/actions.js'
import {
  PROACTIVE_DEFAULTS, adjustInsights, dueInsight, feedbackSummary, hmToMin,
  isQuiet, learnedPreferences, proactiveConfig, recordInsightFeedback, recordInsightShown,
  setMessageFeedback,
} from '../src/lib/ai/proactive.js'
import { addDays } from '../src/lib/dates.js'

const NOW = new Date('2026-05-04T14:00:00') // Monday afternoon, local time
const TODAY = '2026-05-04'
const DAY = 86400000

const task = (over = {}) => ({
  id: 't1', title: 'Task', date: TODAY, time: '', durationMin: null, done: false,
  recurrence: null, exceptions: {}, category: 'general', notes: '', ...over,
})
const conflictState = () => {
  const s = defaultState()
  s.tasks = [
    task({ id: 'a', title: 'Tutoring', time: '16:00', durationMin: 60 }),
    task({ id: 'b', title: 'Call', time: '16:30', durationMin: 30 }),
  ]
  return s
}
// A habit missed on every Tuesday → stable-id finding ('habit.weekday.h1')
// that recurs across days, which is what cooldown/suppression act on.
const habitMissState = () => {
  const s = enabled(defaultState())
  const checkins = {}
  for (let d = -32; d <= 22; d++) {
    const iso = addDays(TODAY, d)
    if (new Date(`${iso}T00:00:00`).getDay() !== 2) checkins[iso] = true // every Tuesday missed
  }
  s.habits = [{
    id: 'h1', name: 'Read', icon: '🌱', color: 'sage', freq: { type: 'daily', days: [], timesPerWeek: 3 },
    goal: 0, checkins, paused: false, archived: false, reminder: { on: false, time: '20:00' },
  }]
  return s
}
const enabled = (s) => {
  s.ai.proactive = { ...s.ai.proactive, enabled: true }
  return s
}

// ---------------------------------------------------------------- time gates
test('hmToMin and isQuiet: wrap-around windows and boundaries', () => {
  assert.equal(hmToMin('07:30'), 450)
  assert.equal(hmToMin('9:05'), 545)
  assert.equal(hmToMin('24:00'), null)
  assert.equal(hmToMin('nope'), null)
  // Wrap: 22:00 → 07:30
  assert.equal(isQuiet('23:30', '22:00', '07:30'), true)
  assert.equal(isQuiet('02:00', '22:00', '07:30'), true)
  assert.equal(isQuiet('22:00', '22:00', '07:30'), true, 'start is inclusive')
  assert.equal(isQuiet('07:30', '22:00', '07:30'), false, 'end is exclusive')
  assert.equal(isQuiet('12:00', '22:00', '07:30'), false)
  // Non-wrapping
  assert.equal(isQuiet('13:30', '13:00', '15:00'), true)
  assert.equal(isQuiet('15:00', '13:00', '15:00'), false)
  // Degenerate / invalid → never quiet (no silent lockout)
  assert.equal(isQuiet('13:00', '13:00', '13:00'), false)
  assert.equal(isQuiet('13:00', 'garbage', '15:00'), false)
})

test('proactiveConfig merges defaults; model defaults stay in sync', () => {
  const s = defaultState()
  const cfg = proactiveConfig(s)
  assert.equal(cfg.enabled, false, 'opt-in: never on by default')
  for (const k of Object.keys(PROACTIVE_DEFAULTS)) {
    if (k === 'quietHours') continue
    assert.deepEqual(cfg[k], PROACTIVE_DEFAULTS[k], `model default for ${k} matches PROACTIVE_DEFAULTS`)
  }
  assert.deepEqual(cfg.quietHours, PROACTIVE_DEFAULTS.quietHours)
  // Partial user overrides merge, not replace
  const s2 = { ...s, ai: { ...s.ai, proactive: { ...s.ai.proactive, maxPerDay: 2 } } }
  assert.equal(proactiveConfig(s2).maxPerDay, 2)
  assert.deepEqual(proactiveConfig(s2).quietHours, PROACTIVE_DEFAULTS.quietHours)
})

// ---------------------------------------------------------------- dueInsight
test('dueInsight: off by default, off when assistant is off', () => {
  assert.equal(dueInsight(conflictState(), { now: NOW, today: TODAY }), null, 'proactive disabled by default')
  const s = enabled(conflictState())
  s.ai.enabled = false
  assert.equal(dueInsight(s, { now: NOW, today: TODAY }), null)
})

test('dueInsight: surfaces a real local finding during the day', () => {
  const s = enabled(conflictState())
  const ins = dueInsight(s, { now: NOW, today: TODAY })
  assert.ok(ins, 'a nudge is due')
  assert.equal(ins.module, 'calendar')
  assert.match(ins.id, /^calendar\.conflict\./)
  assert.ok(ins.facts.length >= 1 && ins.options.length >= 1)
})

test('dueInsight: quiet hours block it; leaving quiet hours allows it', () => {
  const s = enabled(conflictState())
  const night = new Date('2026-05-04T23:30:00')
  assert.equal(dueInsight(s, { now: night, today: TODAY }), null)
  const noon = new Date('2026-05-04T12:00:00')
  assert.ok(dueInsight(s, { now: noon, today: TODAY }))
})

test('dueInsight: daily cap and per-finding cooldown', () => {
  const s = habitMissState()
  const ins = dueInsight(s, { now: NOW, today: TODAY })
  assert.equal(ins.id, 'habit.weekday.h1')
  const shown = recordInsightShown(s, ins, { now: NOW })
  assert.equal(dueInsight(shown, { now: new Date('2026-05-04T18:00:00'), today: TODAY }), null, 'cap of 1/day respected')
  // Same finding 2 days later → still cooling down
  assert.equal(dueInsight(shown, { now: new Date('2026-05-06T14:00:00'), today: '2026-05-06' }), null, 'cooldown active')
  // 8 days later (cooldown is 7) → shown again
  assert.ok(dueInsight(shown, { now: new Date('2026-05-12T14:00:00'), today: '2026-05-12' }), 'cooldown expired')
})

test('dueInsight: "not helpful" suppresses the whole finding family', () => {
  let s = habitMissState()
  s = recordInsightFeedback(s, { id: 'habit.weekday.h1', module: 'habits', rating: 'not_helpful' }, { now: NOW })
  assert.equal(dueInsight(s, { now: NOW, today: TODAY }), null)
  assert.equal(dueInsight(s, { now: new Date('2026-05-14T14:00:00'), today: '2026-05-14' }), null, 'still suppressed within 14 days')
  // After the suppression window (14 days) it may return
  assert.ok(dueInsight(s, { now: new Date('2026-05-24T14:00:00'), today: '2026-05-24' }), 'suppression expired')
})

test('dueInsight: "resolved" silences the exact finding only', () => {
  const s0 = enabled(conflictState())
  const ins = dueInsight(s0, { now: NOW, today: TODAY })
  assert.match(ins.id, /calendar\.conflict\.2026-05-04/)
  const s = recordInsightFeedback(s0, { id: ins.id, module: ins.module, rating: 'helpful', followUp: 'resolved' }, { now: NOW })
  assert.equal(dueInsight(s, { now: NOW, today: TODAY }), null, 'resolved finding is not re-nudged')
  // Same state, different day → different finding id → allowed again even
  // though the family carries a resolved entry.
  const dayX = '2026-05-14'
  s.tasks = s.tasks.map((t) => ({ ...t, date: dayX }))
  const nowX = new Date('2026-05-14T14:00:00')
  assert.ok(dueInsight(s, { now: nowX, today: dayX }), 'a new conflict on another day still nudges')
})

test('dueInsight: never writes state and respects disabled modules', () => {
  const s = enabled(conflictState())
  const snapshot = JSON.stringify(s)
  dueInsight(s, { now: NOW, today: TODAY })
  assert.equal(JSON.stringify(s), snapshot, 'dueInsight is pure — only recordInsightShown writes')

  const off = enabled(conflictState())
  off.ai.moduleAccess = { ...off.ai.moduleAccess, calendar: false }
  assert.equal(dueInsight(off, { now: NOW, today: TODAY }), null, 'a disabled module is never nudged')

  const appOff = enabled(conflictState())
  appOff.settings = { ...appOff.settings, modules: { ...appOff.settings.modules, calendar: false } }
  assert.equal(dueInsight(appOff, { now: NOW, today: TODAY }), null, 'an app-disabled module is never nudged')
})

// ---------------------------------------------------------------- adjust/order
test('adjustInsights: helpful families move to the front, others keep order', () => {
  const insights = [
    { id: 'calendar.conflict.x', module: 'calendar' },
    { id: 'habit.weekday.h1', module: 'habits' },
    { id: 'study.pileup.2026-05-06', module: 'study' },
  ]
  const log = [
    { id: 'habit.weekday.h1', family: 'habit.weekday', module: 'habits', rating: 'helpful', followUp: null, at: new Date(NOW).toISOString() },
  ]
  const out = adjustInsights(insights, log, { now: NOW })
  assert.equal(out[0].id, 'habit.weekday.h1', 'helpful family boosted to front')
  assert.deepEqual(out.slice(1).map((x) => x.id), ['calendar.conflict.x', 'study.pileup.2026-05-06'], 'original order preserved otherwise')
})

// ---------------------------------------------------------------- recording
test('recordInsightFeedback: pure, validated, capped, follow-up validated', () => {
  const s = enabled(conflictState())
  const snapshot = JSON.stringify(s)
  const bad = recordInsightFeedback(s, { id: 'x', module: 'hair', rating: 'screaming' }, { now: NOW })
  assert.equal(bad, s, 'invalid ratings change nothing')

  const s2 = recordInsightFeedback(s, { id: 'habit.weekday.h1', module: 'habits', rating: 'partly', followUp: 'nonsense' }, { now: NOW })
  assert.notEqual(JSON.stringify(s2), snapshot, 'valid rating appended')
  assert.equal(JSON.stringify(s), snapshot, 'original untouched')
  const e = s2.ai.insightFeedback[0]
  assert.equal(e.rating, 'partly')
  assert.equal(e.followUp, null, 'invalid follow-up is dropped')
  assert.equal(e.family, 'habit.weekday')

  let big = s
  for (let i = 0; i < 130; i++) big = recordInsightFeedback(big, { id: `f${i}`, module: 'habits', rating: 'helpful' }, { now: NOW })
  assert.equal(big.ai.insightFeedback.length, 100, 'log capped at 100')
})

test('setMessageFeedback (pure): marks only the target message', () => {
  const msgs = [
    { id: 'm1', role: 'user', text: 'hi' },
    { id: 'm2', role: 'assistant', text: 'hello' },
    { id: 'm3', role: 'assistant', text: 'done' },
  ]
  const out = setMessageFeedback(msgs, 'm2', { rating: 'not_helpful', followUp: 'remains' }, { now: NOW })
  assert.equal(out[1].fb.rating, 'not_helpful')
  assert.equal(out[1].fb.followUp, 'remains')
  assert.equal(out[2].fb, undefined, 'other messages untouched')
  assert.equal(msgs[1].fb, undefined, 'input array untouched')
  assert.equal(setMessageFeedback(msgs, 'm2', { rating: 'bogus' }), msgs, 'invalid rating is ignored')
})

// ---------------------------------------------------------------- learning
test('learnedPreferences: mechanical counts, >=2 events per line', () => {
  assert.deepEqual(learnedPreferences([]), [])
  assert.deepEqual(learnedPreferences([{ rating: 'helpful', module: 'habits' }]), [], 'one event teaches nothing')
  const log = [
    { rating: 'helpful', module: 'habits', followUp: null },
    { rating: 'helpful', module: 'habits', followUp: null },
  ]
  const out = learnedPreferences(log)
  assert.equal(out.length, 1)
  assert.match(out[0].text, /Habits/, 'uses the real module label')
  assert.match(out[0].text, /lead with them/)

  const muted = learnedPreferences([
    { rating: 'not_helpful', module: 'study', followUp: null },
    { rating: 'not_helpful', module: 'study', followUp: null },
    { rating: 'helpful', module: 'study', followUp: null },
  ])
  assert.equal(muted.length, 1)
  assert.match(muted[0].text, /keep them brief/)

  const style = learnedPreferences([
    { rating: 'helpful', module: null, followUp: 'resolved' },
    { rating: 'helpful', module: null, followUp: 'resolved' },
  ])
  assert.ok(style.some((p) => p.id === 'pref.style.actionable'))

  const deeper = learnedPreferences([
    { rating: 'helpful', module: null, followUp: 'remains' },
    { rating: 'helpful', module: null, followUp: 'remains' },
  ])
  assert.ok(deeper.some((p) => p.id === 'pref.style.deeper'))
})

test('feedbackSummary: compact area+rating view, newest first, capped', () => {
  const log = [
    { module: 'hair', rating: 'helpful', followUp: 'resolved' },
    ...Array.from({ length: 12 }, (_, i) => ({ module: 'study', rating: 'not_helpful', followUp: null })),
  ]
  const out = feedbackSummary(log)
  assert.equal(out.length, 8)
  assert.equal(out[0].area, 'hair')
  assert.equal(out[0].followUp, 'resolved')
  assert.ok(!JSON.stringify(out).includes('text'), 'no free text is carried')
})

// ---------------------------------------------------------------- state/migration
test('migration: older v3 states gain proactive defaults and keep feedback', () => {
  const stored = { ...defaultState(), version: 3 }
  delete stored.ai.proactive
  delete stored.ai.insightFeedback
  stored.ai.insightFeedback = [{ id: 'x1', module: 'habits', family: 'habit.weekday', rating: 'helpful', followUp: null, at: new Date(NOW).toISOString() }]
  const { state } = migrate(JSON.parse(JSON.stringify(stored)))
  assert.equal(state.ai.proactive.enabled, false, 'existing users are never opted in')
  assert.deepEqual(state.ai.proactive.quietHours, PROACTIVE_DEFAULTS.quietHours)
  assert.equal(state.ai.proactive.maxPerDay, 1)
  assert.deepEqual(state.ai.proactive.shown, [])
  assert.equal(state.ai.insightFeedback.length, 1, 'existing feedback preserved')
})

// ---------------------------------------------------------------- context & prompt
test('context: learned preferences and recent ratings reach the model', () => {
  const s = enabled(conflictState())
  let ctx = buildContext(s, { moduleAccess: s.ai.moduleAccess })
  assert.equal(ctx.feedback, undefined, 'nothing to say before any feedback')
  const withFb = recordInsightFeedback(
    recordInsightFeedback(s, { id: 'a', module: 'habits', rating: 'helpful' }, { now: NOW }),
    { id: 'b', module: 'habits', rating: 'helpful' },
    { now: NOW },
  )
  ctx = buildContext(withFb, { moduleAccess: withFb.ai.moduleAccess })
  assert.ok(ctx.feedback)
  assert.match(ctx.feedback.learnedPreferences[0], /Habits/)
  assert.equal(ctx.feedback.recent.length, 2)
  assert.ok(!JSON.stringify(ctx.feedback).includes('conversation'), 'no transcript text leaks in')
})

test('orchestrator: reply ratings ride into the next request as annotations', async () => {
  const state = enabled(defaultState())
  state.ai.insightFeedback = [
    { id: 'h1', module: 'habits', family: 'habit.weekday', rating: 'helpful', followUp: null, at: new Date(NOW - DAY).toISOString() },
    { id: 'h2', module: 'habits', family: 'habit.streak', rating: 'helpful', followUp: null, at: new Date(NOW - DAY).toISOString() },
  ]
  const captured = []
  const provider = { streamChat: async ({ messages }) => { captured.push(messages); return { text: 'Sure.', usage: null } } }
  __resetRateLimits()
  const res = await runTurn({
    state,
    userText: 'How are my habits?',
    conversation: [
      { role: 'user', text: 'Check my habit' },
      { role: 'assistant', text: 'Here is what I see.', fb: { rating: 'helpful', followUp: 'resolved' } },
    ],
    providerOverride: provider,
  })
  assert.equal(res.ok, true)
  const sent = captured[0]
  const sys = sent.find((m) => m.role === 'system').content
  assert.match(sys, /lead with them/, 'learned preference is in the system prompt')
  assert.match(sys, /mark(ed)? this reply|marked this reply/i, 'prompt explains rating annotations')
  const transcript = sent.find((m) => m.role === 'assistant').content
  assert.match(transcript, /\[user marked this reply: helpful — resolved\]/)
  assert.ok(!JSON.stringify(sent).includes('HIVE'), 'no keys in messages (sanity)')
})

// ---------------------------------------------------------------- actions
test('actions: setMessageFeedback persists on the conversation; clear works', () => {
  let s = defaultState()
  s = A.appendMessage(s, 'c1', { role: 'user', text: 'hi' })
  s = A.appendMessage(s, 'c1', { role: 'assistant', text: 'hello there' })
  const msgId = s.ai.conversations[0].messages.find((m) => m.role === 'assistant').id
  const rated = A.setMessageFeedback(s, 'c1', msgId, { rating: 'partly', followUp: 'remains' })
  const stored = rated.ai.conversations[0].messages.find((m) => m.id === msgId)
  assert.equal(stored.fb.rating, 'partly')
  assert.equal(stored.fb.followUp, 'remains')
  const cleared = A.clearInsightFeedback({ ...rated, ai: { ...rated.ai, insightFeedback: [{ id: 'x' }] } })
  assert.deepEqual(cleared.ai.insightFeedback, [])
  assert.equal(cleared.ai.conversations.length, 1, 'conversations survive the feedback clear')
})

// ---------------------------------------------------------------- mock sanity
test('MockProvider remains usable for the same pipeline', async () => {
  const state = enabled(defaultState())
  __resetRateLimits()
  const res = await runTurn({ state, userText: 'hello', providerOverride: new MockProvider(['Hi!']) })
  assert.equal(res.ok, true)
  assert.equal(res.reply, 'Hi!')
})
