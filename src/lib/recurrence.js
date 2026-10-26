// Recurrence engine for tasks and study revision reminders. Pure & tested.
// Date-only math (local 'YYYY-MM-DD') avoids timezone/DST shift bugs.
import { addDays, compareISO, daysBetween, daysInMonth, parseISO, startOfWeekISO, toISO } from './dates.js'

export const RECUR_FREQS = [
  { id: 'daily', label: 'Every day' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
]

// Does a recurrence (attached to an item starting at originISO) occur on `iso`?
export function recurRepeatsOn(recurrence, originISO, iso) {
  if (!recurrence || !recurrence.freq) return false
  if (!originISO || compareISO(iso, originISO) < 0) return false
  if (recurrence.until && compareISO(iso, recurrence.until) > 0) return false
  const interval = Math.max(1, Number(recurrence.interval) || 1)

  switch (recurrence.freq) {
    case 'daily':
      return daysBetween(originISO, iso) % interval === 0
    case 'weekly': {
      const days = recurrence.days && recurrence.days.length ? recurrence.days : [parseISO(originISO).getDay()]
      if (!days.includes(parseISO(iso).getDay())) return false
      const weeks = Math.round(daysBetween(startOfWeekISO(originISO), startOfWeekISO(iso)) / 7)
      return weeks % interval === 0
    }
    case 'monthly': {
      const o = parseISO(originISO)
      const t = parseISO(iso)
      const months = (t.getFullYear() - o.getFullYear()) * 12 + (t.getMonth() - o.getMonth())
      if (months < 0 || months % interval !== 0) return false
      return t.getDate() === Math.min(o.getDate(), daysInMonth(t.getFullYear(), t.getMonth()))
    }
    default:
      return false
  }
}

// All occurrences of one task within [fromISO, toISO], honoring exceptions.
// Returns [{task, date, done, detached?}] — never duplicated.
export function expandTaskOccurrences(task, fromISO, toISO) {
  const out = []
  const exceptions = task.exceptions || {}

  const include = (iso) => {
    const ex = exceptions[iso]
    if (ex && ex.deleted) return
    out.push({ task, date: iso, done: ex && ex.done ? true : !!(task.done && !task.recurrence) })
  }

  if (!task.recurrence || !task.recurrence.freq) {
    if (task.date && compareISO(task.date, fromISO) >= 0 && compareISO(task.date, toISO) <= 0) include(task.date)
    return out
  }

  // Recurring series: walk day by day from max(from, origin) to to. Range is capped by callers.
  let cursor = task.date && compareISO(task.date, fromISO) > 0 ? task.date : fromISO
  let guard = 0
  while (compareISO(cursor, toISO) <= 0 && guard < 1000) {
    if (recurRepeatsOn(task.recurrence, task.date, cursor)) include(cursor)
    cursor = addDays(cursor, 1)
    guard++
  }
  return out
}

export function occurrencesInRange(tasks, fromISO, toISO) {
  const out = []
  for (const t of tasks) out.push(...expandTaskOccurrences(t, fromISO, toISO))
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export function occurrencesForDay(tasks, iso) {
  return occurrencesInRange(tasks, iso, iso)
}

export function recurrenceLabel(recurrence) {
  if (!recurrence || !recurrence.freq) return ''
  const n = Math.max(1, Number(recurrence.interval) || 1)
  const base =
    recurrence.freq === 'daily'
      ? n === 1
        ? 'Every day'
        : `Every ${n} days`
      : recurrence.freq === 'weekly'
        ? n === 1
          ? 'Weekly'
          : `Every ${n} weeks`
        : n === 1
          ? 'Monthly'
          : `Every ${n} months`
  return recurrence.until ? `${base} until ${recurrence.until}` : base
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export { toISO }
