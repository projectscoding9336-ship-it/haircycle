// Proactive advice (opt-in), feedback tracking and learned preferences. Pure.
// Principles:
//  - Nudges are OFF by default and computed locally from real records — no
//    provider call is ever needed to show one.
//  - Quiet hours, a per-day cap and a per-finding cooldown always apply; a
//    disabled module is never surfaced (solver gates by both toggles).
//  - Feedback ("helpful / partly / not helpful" + optional "resolved / still
//    remains / I changed something") stores ONLY the area and the rating —
//    never the conversation text.
//  - Learned preferences are MECHANICALLY derived from those ratings; the
//    model never writes them and the user can delete them at any time.
import { localInsights } from './solver.js'
import { AI_MODULE_LABELS } from '../model.js'

export const PROACTIVE_DEFAULTS = {
  enabled: false, // opt-in, never on unless the user turns it on
  quietHours: { start: '22:00', end: '07:30' },
  maxPerDay: 1,
  cooldownDays: 7, // don't re-show the same finding sooner than this
  suppressDays: 14, // after "not helpful", stay quiet about that family this long
  shown: [], // [{ id, module, at }]
}

export const FEEDBACK_RATINGS = ['helpful', 'partly', 'not_helpful']
export const FEEDBACK_FOLLOWUPS = ['resolved', 'remains', 'changed']
export const FEEDBACK_MAX = 100
const DAY_MS = 86400000

const pad2 = (n) => String(n).padStart(2, '0')

export function proactiveConfig(state) {
  const raw = state?.ai?.proactive || {}
  return {
    ...PROACTIVE_DEFAULTS,
    ...raw,
    quietHours: { ...PROACTIVE_DEFAULTS.quietHours, ...(raw.quietHours || {}) },
  }
}

// 'HH:MM' → minutes since midnight (null when unparseable).
export function hmToMin(hm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '').trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** Quiet-hours check; the window may wrap midnight (e.g. 22:00 → 07:30). */
export function isQuiet(hm, start, end) {
  const t = hmToMin(hm)
  const a = hmToMin(start)
  const b = hmToMin(end)
  if (t === null || a === null || b === null || a === b) return false
  return a < b ? t >= a && t < b : t >= a || t < b
}

/** 'study.pileup.2026-05-06' → 'study.pileup' (feedback groups by family). */
export function insightFamily(id) {
  return String(id || '').split('.').slice(0, 2).join('.')
}

const localDay = (now) => {
  const d = new Date(now)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

const freshWithin = (entry, days, now) =>
  !!entry && now - new Date(entry.at).getTime() < days * DAY_MS

/**
 * Applies the user's feedback to a list of insights:
 *  - drops a finding whose family (or exact id) was marked "not helpful"
 *    within the suppression window,
 *  - drops an exact finding marked "resolved" within the resolved window,
 *  - moves findings from families the user found helpful to the front.
 * Order is otherwise preserved (localInsights already ranks severity first).
 */
export function adjustInsights(insights, feedbackLog = [], { now = Date.now(), suppressDays = PROACTIVE_DEFAULTS.suppressDays, resolvedDays = 7 } = {}) {
  const newestFirst = (pred) => feedbackLog.find(pred) || null // log is stored newest-first
  return insights
    .map((ins, i) => {
      const family = insightFamily(ins.id)
      const famFb = newestFirst((e) => e.family === family)
      const exactFb = newestFirst((e) => e.id === ins.id)
      let drop = false
      if (famFb?.rating === 'not_helpful' && freshWithin(famFb, suppressDays, now)) drop = true
      if (exactFb?.rating === 'not_helpful' && freshWithin(exactFb, suppressDays, now)) drop = true
      if (exactFb?.followUp === 'resolved' && freshWithin(exactFb, resolvedDays, now)) drop = true
      const boost = famFb?.rating === 'helpful' && freshWithin(famFb, 60, now) ? 1 : 0
      return { ins, drop, boost, i }
    })
    .filter((x) => !x.drop)
    .sort((a, b) => b.boost - a.boost || a.i - b.i)
    .map((x) => x.ins)
}

const withProactive = (state, patch) => ({
  ...state,
  ai: {
    ...state.ai,
    proactive: { ...proactiveConfig(state), ...patch },
  },
})

/**
 * The one insight to nudge with right now, or null. All gates: opt-in,
 * assistant on, quiet hours, daily cap, feedback suppression, cooldown.
 */
export function dueInsight(state, { now = Date.now(), today = null } = {}) {
  if (!state?.ai?.enabled) return null
  const cfg = proactiveConfig(state)
  if (!cfg.enabled) return null
  const d = new Date(now)
  if (isQuiet(`${pad2(d.getHours())}:${pad2(d.getMinutes())}`, cfg.quietHours.start, cfg.quietHours.end)) return null

  const day = today || localDay(now)
  const shownToday = (cfg.shown || []).filter((x) => localDay(new Date(x.at).getTime()) === day)
  if (shownToday.length >= Math.max(1, Number(cfg.maxPerDay) || 1)) return null

  let candidates = []
  try {
    candidates = localInsights(state, { moduleAccess: state?.ai?.moduleAccess || {}, today: day, max: 6 })
  } catch {
    return null // insights are best-effort; never break the chat over them
  }
  const adjusted = adjustInsights(candidates, state?.ai?.insightFeedback || [], {
    now,
    suppressDays: Number(cfg.suppressDays) || PROACTIVE_DEFAULTS.suppressDays,
  })
  for (const ins of adjusted) {
    const last = (cfg.shown || []).filter((x) => x.id === ins.id).pop()
    if (last && now - new Date(last.at).getTime() < (Number(cfg.cooldownDays) || PROACTIVE_DEFAULTS.cooldownDays) * DAY_MS) continue
    return ins
  }
  return null
}

/** Records that a nudge was displayed (drives cap + cooldown). Pure. */
export function recordInsightShown(state, insight, { now = Date.now() } = {}) {
  const shown = [...(proactiveConfig(state).shown || []), { id: insight.id, module: insight.module, at: new Date(now).toISOString() }]
    .filter((x) => now - new Date(x.at).getTime() < 30 * DAY_MS)
    .slice(-40)
  return withProactive(state, { shown })
}

/**
 * Records one feedback entry. Pure; appends to ai.insightFeedback (newest
 * first, capped). Invalid ratings are ignored — the state is returned as-is.
 */
export function recordInsightFeedback(state, { id, module = null, rating, followUp = null }, { now = Date.now() } = {}) {
  if (!FEEDBACK_RATINGS.includes(rating)) return state
  const entry = {
    id: String(id || '').slice(0, 120),
    module: module || null,
    family: insightFamily(id),
    rating,
    followUp: FEEDBACK_FOLLOWUPS.includes(followUp) ? followUp : null,
    at: new Date(now).toISOString(),
  }
  const log = [entry, ...(state?.ai?.insightFeedback || [])].slice(0, FEEDBACK_MAX)
  return { ...state, ai: { ...(state?.ai || {}), insightFeedback: log } }
}

/**
 * Marks one assistant message with the user's rating (kept on the message so
 * it travels with the transcript). Pure — works on any message array.
 */
export function setMessageFeedback(messages, messageId, feedback, { now = Date.now() } = {}) {
  if (!FEEDBACK_RATINGS.includes(feedback?.rating)) return messages
  return (messages || []).map((m) =>
    m.id === messageId
      ? { ...m, fb: { rating: feedback.rating, followUp: FEEDBACK_FOLLOWUPS.includes(feedback.followUp) ? feedback.followUp : null, at: new Date(now).toISOString() } }
      : m,
  )
}

/**
 * Long-term preferences, derived ONLY by counting the user's own ratings.
 * Requires at least two events per line — one click never teaches anything.
 */
export function learnedPreferences(feedbackLog = []) {
  const byModule = {}
  for (const e of feedbackLog) {
    if (!e?.module) continue
    const c = (byModule[e.module] ||= { helpful: 0, not: 0 })
    if (e.rating === 'helpful') c.helpful++
    if (e.rating === 'not_helpful') c.not++
  }
  const out = []
  for (const [mod, c] of Object.entries(byModule)) {
    const label = AI_MODULE_LABELS[mod] || mod
    if (c.helpful >= 2 && c.helpful > c.not) {
      out.push({ id: `pref.${mod}.helpful`, module: mod, text: `You usually find ${label} suggestions useful — lead with them.` })
    } else if (c.not >= 2 && c.not > c.helpful) {
      out.push({ id: `pref.${mod}.muted`, module: mod, text: `You often mark ${label} suggestions as not useful — keep them brief and only mention when asked.` })
    }
  }
  const resolved = feedbackLog.filter((e) => e?.followUp === 'resolved').length
  const remains = feedbackLog.filter((e) => e?.followUp === 'remains').length
  if (resolved >= 2 && resolved > remains) {
    out.push({ id: 'pref.style.actionable', module: null, text: 'Tips you mark as resolved tend to be small and immediately doable — favour those.' })
  }
  if (remains >= 2 && remains > resolved) {
    out.push({ id: 'pref.style.deeper', module: null, text: 'When something still remains after advice, offer a change of plan rather than more effort.' })
  }
  return out.slice(0, 6)
}

/** Compact recent-ratings view for the AI context (area + rating only). */
export function feedbackSummary(feedbackLog = []) {
  return feedbackLog.slice(0, 8).map((e) => ({
    area: e?.module || null,
    rating: e?.rating || null,
    followUp: e?.followUp || undefined,
  }))
}
