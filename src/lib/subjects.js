// Subject-module statistics. Pure functions over real records — no invented
// scores, no medical claims, no rewards that can lock functionality.
import { addDays, compareISO, formatDate, todayISO } from './dates.js'
import { routineProgressOn, studyMinutes, habitStreak } from './stats.js'

const sum = (list) => list.reduce((n, x) => n + x, 0)

// Daily routine completion for a set of routine categories (skincare by default).
export function routineProgressSeries(state, endIso = todayISO(), days = 7, cats = ['skin-am', 'skin-pm']) {
  const routines = (state.routines || []).filter((r) => cats.includes(r.category))
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(endIso, -i)
    let done = 0
    let total = 0
    for (const routine of routines) {
      const p = routineProgressOn(routine, date)
      done += p?.done || 0
      total += p?.total || 0
    }
    out.push({ date, label: formatDate(date, 'short'), done, total, pct: total ? Math.round((done / total) * 100) : null })
  }
  return out
}

export function routineMonthTotal(state, year, monthIndex, cats = ['skin-am', 'skin-pm']) {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`
  return routineProgressSeries(state, `${prefix}-28`, 31, cats)
    .filter((d) => d.date.startsWith(prefix))
    .reduce((n, d) => n + d.done, 0)
}

// Real logged study time per day. Sessions are added once (in studyMinutes).
export function studyProgressSeries(state, endIso = todayISO(), days = 7) {
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(endIso, -i)
    const sessions = (state.study?.sessions || []).filter((s) => s.date === date)
    out.push({
      date,
      label: formatDate(date, 'short'),
      minutes: sum(sessions.map((s) => Number(s.minutes) || 0)),
      sessions: sessions.length,
    })
  }
  return out
}

export function studySubjectTotals(state, fromIso, toIso) {
  const subjects = state.study?.subjects || []
  const sessions = (state.study?.sessions || []).filter(
    (s) => s.date && compareISO(s.date, fromIso) >= 0 && compareISO(s.date, toIso) <= 0,
  )
  return subjects
    .map((sub) => {
      const own = sessions.filter((s) => s.subjectId === sub.id)
      return {
        id: sub.id,
        name: sub.name,
        minutes: sum(own.map((s) => Number(s.minutes) || 0)),
        sessions: own.length,
      }
    })
    .sort((a, b) => b.minutes - a.minutes)
}

// A gentle daily goal the user can change. Default is a suggestion, never a rule.
export function studyDailyGoal(state) {
  const n = Number(state.settings?.studyDailyGoalMin)
  return Number.isFinite(n) && n > 0 ? n : 25
}

export function studyWeekMinutes(state, endIso = todayISO()) {
  return studyMinutes(state, addDays(endIso, -6), endIso)
}

export function observationCount(state, types = ['skin', 'scalp']) {
  return (state.journals || []).filter((j) => types.includes(j.type)).length
}

// Milestones are computed from existing records. They describe what happened;
// they never gate a feature or shame a missed day.
export function milestones(state, endIso = todayISO()) {
  const habits = (state.habits || []).filter((h) => !h.archived && !h.paused)
  return [
    { id: 'first-task', label: 'First task added', done: (state.tasks || []).length > 0 },
    { id: 'first-wash', label: 'First wash logged', done: (state.washes || []).length > 0 },
    { id: 'first-goal', label: 'First goal created', done: (state.goals || []).length > 0 },
    { id: 'goal-complete', label: 'A goal completed', done: (state.goals || []).some((g) => g.done) },
    { id: 'habit-streak', label: 'A 7-day habit streak', done: habits.some((h) => habitStreak(h, endIso) >= 7) },
    { id: 'study-session', label: 'A focus session saved', done: (state.study?.sessions || []).length > 0 },
  ]
}
