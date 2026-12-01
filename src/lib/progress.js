// One honest progress picture from records the user actually entered.
// Pure functions only: no network, no invented scores, no fake history.
import { addDays, compareISO, todayISO } from './dates.js'
import { habitConsistency, habitStreak, washesInRange } from './stats.js'
import { dayProgress } from './today.js'
import { formatMinutes } from './stats.js'
import { milestones, routineProgressSeries, studyWeekMinutes } from './subjects.js'

export function buildProgress(state, iso = todayISO()) {
  const s = state || {}
  const tasks = s.tasks || []
  const habits = (s.habits || []).filter((h) => !h.archived && !h.paused)
  const goals = s.goals || []
  const from = addDays(iso, -6)

  return {
    tasks: {
      ...dayProgress(s, iso),
      all: tasks.length,
      allDone: tasks.filter((t) => t.done).length,
    },
    habits: {
      active: habits.length,
      bestStreak: habits.reduce((best, h) => Math.max(best, habitStreak(h, iso)), 0),
      byHabit: habits.map((h) => ({
        id: h.id,
        title: h.name || h.title || 'Habit',
        ...(habitConsistency(h, 30, iso) || { rate: null }),
      })),
    },
    study: {
      minutes: studyWeekMinutes(s, iso),
      minutesLabel: formatMinutes(studyWeekMinutes(s, iso)),
      sessions: (s.study?.sessions || []).filter((x) => x.date && compareISO(x.date, from) >= 0 && compareISO(x.date, iso) <= 0).length,
      items: (s.study?.items || []).length,
      itemsDone: (s.study?.items || []).filter((i) => i.done).length,
    },
    hair: {
      washes30: washesInRange(s.washes || [], addDays(iso, -29), iso).length,
      total: (s.washes || []).length,
    },
    skincare: {
      week: routineProgressSeries(s, iso, 7, ['skin-am', 'skin-pm']),
    },
    goals: {
      total: goals.length,
      done: goals.filter((g) => g.done).length,
      milestones: milestones(s, iso),
    },
  }
}
