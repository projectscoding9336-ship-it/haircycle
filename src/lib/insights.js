// Local-only insights: computed from the user's own records, never invented.
// Pure module (no DOM, no AI) so every number is unit-testable. Returns null /
// empty lists when there isn't enough data instead of guessing.
import { addDays, compareISO, todayISO } from './dates.js'
import { averageGap, formatMinutes, habitConsistency, habitStreak, sortedWashes, studyMinutes } from './stats.js'
import { nextWash, upcomingDeadlines } from './today.js'

export function buildInsights(state, iso = todayISO()) {
  const washes = sortedWashes(state.washes || [])
  const last30From = addDays(iso, -29)
  const habits = (state.habits || []).filter((h) => !h.archived && !h.paused)
  const items = state.study?.items || []
  const goals = state.goals || []
  const minutes = studyMinutes(state, last30From, iso)

  return {
    hair: {
      total: washes.length,
      lastDate: washes[0]?.date || null,
      last30: washes.filter((w) => compareISO(w.date, last30From) >= 0 && compareISO(w.date, iso) <= 0).length,
      avgGapDays: averageGap(washes),
      next: nextWash(state, iso),
    },
    habits: {
      active: habits.length,
      bestStreak: habits.reduce((best, h) => Math.max(best, habitStreak(h, iso)), 0),
      byHabit: habits
        .map((h) => ({ id: h.id, title: h.title || 'Untitled habit', ...(habitConsistency(h, 30, iso) || { rate: null }) }))
        .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)),
    },
    study: {
      items: items.length,
      doneItems: items.filter((i) => i.done).length,
      sessions: (state.study?.sessions || []).length,
      minutes30: minutes,
      minutesLabel: formatMinutes(minutes),
    },
    goals: {
      total: goals.length,
      done: goals.filter((g) => g.done).length,
      upcoming: upcomingDeadlines(state, iso, 14),
    },
    journal: { total: (state.journals || []).length },
  }
}
