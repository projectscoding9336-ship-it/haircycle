// Pure model for the 3D Digital Universe. No DOM, no Three.js — every rule and
// every holographic panel value is unit-testable and comes from real records.
import { addDays, formatDate, todayISO } from './dates.js'
import { dayProgress, nextWash, progressMessage, scheduleConflicts, upcomingDeadlines } from './today.js'
import { formatMinutes, habitStreak, lastWash, studyMinutes } from './stats.js'

// Eight interactive destinations. "route" is the REAL page behind each portal.
export const UNIVERSE_DESTINATIONS = [
  { id: 'personal', label: 'Personal Space', route: 'home-flat', tone: 'violet', x: 0, z: 0, hint: 'Today & daily tasks' },
  { id: 'knowledge', label: 'Knowledge Planet', route: 'study', tone: 'sky', x: -6, z: -4, hint: 'Study & learning' },
  { id: 'wellness', label: 'Wellness Planet', route: 'hair', tone: 'rose', x: -2, z: -6.5, hint: 'Hair, skin & care' },
  { id: 'productivity', label: 'Productivity Planet', route: 'organise', tone: 'sage', x: 3, z: -6, hint: 'Habits, goals & projects' },
  { id: 'finance', label: 'Finance Planet', route: 'finance', tone: 'gold', x: 7, z: -2.5, hint: 'Budgets & savings' },
  { id: 'memory', label: 'Memory Planet', route: 'journal', tone: 'plum', x: 6, z: 3.5, hint: 'Journal & memories' },
  { id: 'ai', label: 'AI Portal', route: 'ai', tone: 'accent', x: 2, z: 6, hint: 'Your assistant' },
  { id: 'time', label: 'Time Portal', route: 'calendar', tone: 'blue', x: -4.5, z: 5, hint: 'Calendar & schedule' },
]

export const universeLinks = () =>
  UNIVERSE_DESTINATIONS.map(({ id, label, route, tone, hint }) => ({ id, label, route, tone, hint }))

// 3D is never loaded when any guard says no. Low-performance devices and
// reduced-motion users get the complete, fully functional 2D universe.
export function shouldRenderUniverse({ enabled = true, reducedMotion = false, hidden = false, lowPower = false, webgl = true } = {}) {
  return enabled === true && reducedMotion === false && hidden === false && lowPower === false && webgl === true
}

// Conservative, synchronous device check. Unknown values are treated as a
// normal device; only clearly weak hardware opts out of 3D.
export function isLowPowerDevice(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false
  const memory = nav.deviceMemory
  const cores = nav.hardwareConcurrency
  if (typeof memory === 'number' && memory > 0 && memory <= 2) return true
  if (typeof cores === 'number' && cores > 0 && cores <= 2) return true
  return false
}

// WebGL capability check, done before the heavy 3D chunk is requested.
// Cached on purpose: creating a throwaway context on every mount can exhaust
// the browser's limited WebGL contexts and make later visits fall back to 2D.
let cachedWebgl = null
export function webglAvailable() {
  if (cachedWebgl !== null) return cachedWebgl
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    cachedWebgl = !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    cachedWebgl = false
  }
  return cachedWebgl
}

const sum = (list) => list.reduce((n, e) => n + (Number(e.amount) || 0), 0)

// One glass panel, built from real state. Returns plain data only.
export function universePanel(state, id, iso = todayISO()) {
  const s = state || {}
  switch (id) {
    case 'personal': {
      const p = dayProgress(s, iso)
      return {
        title: 'Personal Space',
        lines: [
          { label: 'Today done', value: `${p.done}/${p.total}` },
          { label: 'Remaining', value: String(p.remaining) },
        ],
        note: progressMessage(p),
        action: { label: 'Open flat dashboard', route: 'home-flat' },
      }
    }
    case 'knowledge': {
      const items = s.study?.items || []
      const due = upcomingDeadlines(s, iso, 7).filter((e) => e.kind === 'study')
      return {
        title: 'Knowledge Planet',
        lines: [
          { label: 'Study items', value: String(items.length) },
          { label: 'Done', value: String(items.filter((i) => i.done).length) },
          { label: 'Due in 7 days', value: String(due.length) },
          { label: 'Studied (7 days)', value: formatMinutes(studyMinutes(s, addDays(iso, -6), iso)) },
        ],
        note: 'Time is counted only from sessions you logged.',
        action: { label: 'Open Study Planner', route: 'study' },
      }
    }
    case 'wellness': {
      const last = lastWash(s.washes || [])
      const next = nextWash(s, iso)
      return {
        title: 'Wellness Planet',
        lines: [
          { label: 'Last wash', value: last ? formatDate(last.date) : 'Not logged' },
          { label: 'Next planned', value: next ? formatDate(next.date) : 'Not planned' },
          { label: 'Products', value: String((s.products || []).length) },
        ],
        note: 'A plan is a gentle hint, never a rule.',
        action: { label: 'Open Hair Care', route: 'hair' },
      }
    }
    case 'productivity': {
      const habits = (s.habits || []).filter((h) => !h.archived && !h.paused)
      const goals = s.goals || []
      return {
        title: 'Productivity Planet',
        lines: [
          { label: 'Active habits', value: String(habits.length) },
          { label: 'Best streak', value: `${habits.reduce((m, h) => Math.max(m, habitStreak(h, iso)), 0)} days` },
          { label: 'Goals', value: `${goals.filter((g) => g.done).length}/${goals.length}` },
        ],
        note: 'Projects live with your goals and tasks — no separate list to maintain.',
        action: { label: 'Open Organise', route: 'organise' },
      }
    }
    case 'finance': {
      const budgets = s.finance?.budgets || []
      const savings = s.finance?.savings || []
      return {
        title: 'Finance Planet',
        lines: [
          { label: 'Budget entries', value: String(budgets.length) },
          { label: 'Budgeted', value: String(sum(budgets)) },
          { label: 'Savings entries', value: String(savings.length) },
          { label: 'Saved', value: String(sum(savings)) },
        ],
        note: 'Numbers are only what you entered. No bank link, no inference.',
        action: { label: 'Open Finance', route: 'finance' },
      }
    }
    case 'memory': {
      const journals = s.journals || []
      return {
        title: 'Memory Planet',
        lines: [
          { label: 'Entries', value: String(journals.length) },
          { label: 'Latest', value: journals.length ? formatDate(journals[0].date || journals[0].createdAt?.slice(0, 10) || '') : 'None' },
        ],
        note: 'Your notes never leave this browser.',
        action: { label: 'Open Journal', route: 'journal' },
      }
    }
    case 'ai': {
      const ai = s.ai || {}
      return {
        title: 'AI Portal',
        lines: [
          { label: 'Assistant', value: ai.enabled === false ? 'Off' : 'On' },
          { label: 'Areas allowed', value: String(Object.values(ai.moduleAccess || {}).filter(Boolean).length) },
          { label: 'Mode', value: ai.provider?.mode || 'proxy' },
        ],
        note: 'You review every suggested question before it is sent.',
        action: { label: 'Open AI hub', route: 'ai' },
      }
    }
    case 'time': {
      const due = upcomingDeadlines(s, iso, 14)
      return {
        title: 'Time Portal',
        lines: [
          { label: 'Due in 14 days', value: String(due.length) },
          { label: 'Next date', value: due.length ? formatDate(due[0].date) : 'Nothing planned' },
          { label: 'Conflicts today', value: String(scheduleConflicts(s, iso).length) },
        ],
        note: 'Only real dates from your records are shown.',
        action: { label: 'Open Calendar', route: 'calendar' },
      }
    }
    default:
      return { title: 'LifeOS', lines: [], note: '', action: null }
  }
}
