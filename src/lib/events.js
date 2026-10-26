// Unified calendar events: everything the app knows about a date, in one list.
// Pure; guarantees no duplicates (planned wash is hidden if a record exists).
// Respects module toggles: data from disabled modules is never included.
import { addDays, compareISO } from './dates.js'
import { occurrencesInRange } from './recurrence.js'
import { habitDoneOn, habitScheduledOn, routineAppliesOn, routineProgressOn } from './stats.js'

// Event types + how they present in the UI (icons are mapped in components).
export const EVENT_TYPES = [
  { id: 'wash', label: 'Hair washes', symbol: '💧' },
  { id: 'task', label: 'Tasks & appointments', symbol: '◻' },
  { id: 'study', label: 'Study', symbol: '📖' },
  { id: 'habit', label: 'Habits', symbol: '🔁' },
  { id: 'routine', label: 'Routines', symbol: '✓' },
  { id: 'goal', label: 'Goal deadlines', symbol: '◆' },
]

// A module is enabled unless explicitly turned off (missing key = enabled).
export function moduleOn(state, id) {
  return state?.settings?.modules?.[id] !== false
}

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
        durationMin: Number(occ.task.durationMin) || null,
        title: occ.task.title, category: occ.task.category, recurring: !!occ.task.recurrence, ref: occ.task,
      })
    }
  }

  // Study items due that day (study module off → never included)
  if (on('study') && moduleOn(state, 'study')) {
    for (const item of state.study?.items || []) {
      if (item.dueDate === iso) {
        out.push({ type: 'study', date: iso, id: item.id, done: !!item.done, time: '', title: item.title, studyType: item.type, ref: item })
      }
    }
  }

  // Study sessions actually logged that day (real focus time)
  if (on('study') && moduleOn(state, 'study')) {
    const subjects = state.study?.subjects || []
    for (const s of state.study?.sessions || []) {
      if (s.date !== iso) continue
      const subject = subjects.find((x) => x.id === s.subjectId)
      out.push({
        type: 'session', date: iso, id: s.id, done: true, time: s.start || '',
        minutes: Number(s.minutes) || null,
        title: subject ? `${subject.name} — study session` : 'Study session',
        detail: s.note || '', ref: s,
      })
    }
  }

  // Habits scheduled that day (habits module off → never included)
  if (on('habit') && moduleOn(state, 'habits')) {
    for (const h of state.habits) {
      if (!h.archived && !h.paused && habitScheduledOn(h, iso)) {
        out.push({ type: 'habit', date: iso, id: `${h.id}:${iso}`, done: habitDoneOn(h, iso), time: h.reminder?.time || '', title: h.name, ref: h })
      }
    }
  }

  // Routine summaries (not every step — a compact progress row per routine).
  // Skincare routines respect the skincare module toggle; hair routines do not.
  if (on('routine')) {
    for (const r of state.routines) {
      const isSkin = r.category.startsWith('skin')
      if (isSkin && !moduleOn(state, 'skincare')) continue
      if (routineAppliesOn(r, state, iso)) {
        const p = routineProgressOn(r, iso)
        if (p.total > 0) {
          out.push({ type: 'routine', date: iso, id: r.id, done: p.remaining === 0, time: '', title: r.name, progress: p, ref: r })
        }
      }
    }
  }

  // Goal target dates (goals module off → never included)
  if (on('goal') && moduleOn(state, 'goals')) {
    for (const g of state.goals || []) {
      if (g.targetDate === iso) {
        out.push({
          type: 'goal', date: iso, id: g.id, done: !!g.done, time: '',
          title: g.title, detail: g.description || '', ref: g,
        })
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
  const badges = {
    wash: 0, planned: false, task: 0, taskDone: 0, study: 0, session: 0, sessionMin: 0,
    habit: 0, habitDone: 0, routine: 0, routineDone: 0, goal: 0,
  }
  for (const e of events) {
    if (e.type === 'wash') {
      if (e.planned) badges.planned = true
      else badges.wash++
    } else if (e.type === 'task') {
      badges.task++
      if (e.done) badges.taskDone++
    } else if (e.type === 'study') badges.study++
    else if (e.type === 'session') {
      badges.session++
      badges.sessionMin += Number(e.minutes) || 0
    } else if (e.type === 'habit') {
      badges.habit++
      if (e.done) badges.habitDone++
    } else if (e.type === 'routine') {
      badges.routine++
      if (e.done) badges.routineDone++
    } else if (e.type === 'goal') badges.goal++
  }
  return badges
}

// --- conflict detection for one day -----------------------------------------
// Only items with BOTH a start time and a duration can conflict. Reminder
// times (habits) are nudges, not scheduled blocks, so they never conflict.
const toMin = (t) => (/^\d{1,2}:\d{2}$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null)

export function eventConflicts(events) {
  const blocks = []
  for (const e of events) {
    if (e.type === 'task' && e.time && Number(e.durationMin) > 0) {
      const start = toMin(e.time)
      blocks.push({ e, start, end: start + Number(e.durationMin) })
    } else if (e.type === 'session' && e.time && Number(e.minutes) > 0) {
      const start = toMin(e.time)
      blocks.push({ e, start, end: start + Number(e.minutes) })
    }
  }
  const out = []
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i]
      const b = blocks[j]
      if (a.start < b.end && b.start < a.end) {
        out.push({
          a: a.e,
          b: b.e,
          overlapMin: Math.min(a.end, b.end) - Math.max(a.start, b.start),
        })
      }
    }
  }
  return out
}
