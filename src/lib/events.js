// Unified calendar events: everything the app knows about a date, in one list.
// Pure; guarantees no duplicates (planned wash is hidden if a record exists).
import { addDays, compareISO } from './dates.js'
import { occurrencesInRange } from './recurrence.js'
import { habitDoneOn, habitScheduledOn, routineAppliesOn, routineProgressOn } from './stats.js'

// Event types + how they present in the UI (symbols in addition to color).
export const EVENT_TYPES = [
  { id: 'wash', label: 'Hair washes', symbol: '💧' },
  { id: 'task', label: 'Tasks & appointments', symbol: '◻' },
  { id: 'study', label: 'Study', symbol: '📖' },
  { id: 'habit', label: 'Habits', symbol: '🔁' },
  { id: 'routine', label: 'Routines', symbol: '✓' },
]

export function eventsForDay(state, iso, filters = null) {
  const on = (t) => !filters || filters.size === 0 || filters.has(t)
  const out = []

  // Washes (completed records — multiple per day allowed)
  if (on('wash')) {
    const washes = state.washes.filter((w) => w.date === iso)
    for (const w of washes) {
      out.push({ type: 'wash', date: iso, id: w.id, done: true, time: w.time || '', title: 'Wash logged', ref: w })
    }
    // Planned wash — only when there is no completed record that day.
    if (state.settings.nextWashDate === iso && washes.length === 0) {
      out.push({ type: 'wash', date: iso, id: 'planned-wash', done: false, planned: true, title: 'Planned wash day', ref: null })
    }
  }

  // Tasks & appointments (recurring occurrences expanded, exceptions honored)
  if (on('task')) {
    for (const occ of occurrencesInRange(state.tasks, iso, iso)) {
      out.push({
        type: 'task', date: iso, id: `${occ.task.id}:${occ.date}`, done: occ.done, time: occ.task.time || '',
        title: occ.task.title, category: occ.task.category, recurring: !!occ.task.recurrence, ref: occ.task,
      })
    }
  }

  // Study items due that day
  if (on('study')) {
    for (const item of state.study?.items || []) {
      if (item.dueDate === iso) {
        out.push({ type: 'study', date: iso, id: item.id, done: !!item.done, time: '', title: item.title, studyType: item.type, ref: item })
      }
    }
  }

  // Habits scheduled that day
  if (on('habit')) {
    for (const h of state.habits) {
      if (!h.archived && !h.paused && habitScheduledOn(h, iso)) {
        out.push({ type: 'habit', date: iso, id: `${h.id}:${iso}`, done: habitDoneOn(h, iso), time: h.reminder?.time || '', title: h.name, ref: h })
      }
    }
  }

  // Routine summaries (not every step — a compact progress row per routine)
  if (on('routine')) {
    for (const r of state.routines) {
      if (routineAppliesOn(r, state, iso)) {
        const p = routineProgressOn(r, iso)
        if (p.total > 0) {
          out.push({ type: 'routine', date: iso, id: r.id, done: p.remaining === 0, time: '', title: r.name, progress: p, ref: r })
        }
      }
    }
  }

  return out
}

export function eventsInRange(state, fromISO, toISOdate, filters = null) {
  const map = {}
  let cursor = fromISO
  let guard = 0
  while (compareISO(cursor, toISOdate) <= 0 && guard < 400) {
    const evts = eventsForDay(state, cursor, filters)
    if (evts.length) map[cursor] = evts
    cursor = addDays(cursor, 1)
    guard++
  }
  return map
}

// Day "chips" for calendar cells: symbols + counts, never color alone.
export function dayBadges(events) {
  const badges = { wash: 0, planned: false, task: 0, taskDone: 0, study: 0, habit: 0, habitDone: 0, routine: 0, routineDone: 0 }
  for (const e of events) {
    if (e.type === 'wash') {
      if (e.planned) badges.planned = true
      else badges.wash++
    } else if (e.type === 'task') {
      badges.task++
      if (e.done) badges.taskDone++
    } else if (e.type === 'study') badges.study++
    else if (e.type === 'habit') {
      badges.habit++
      if (e.done) badges.habitDone++
    } else if (e.type === 'routine') {
      badges.routine++
      if (e.done) badges.routineDone++
    }
  }
  return badges
}
