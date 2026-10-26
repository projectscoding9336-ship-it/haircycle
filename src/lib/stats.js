// Honest statistics. Nothing is fabricated: functions return null / empty
// states instead of inventing numbers when there isn't enough data.
import { addDays, compareISO, daysBetween, parseISO, startOfWeekISO, todayISO, toISO, weekDays } from './dates.js'
import { occurrencesForDay } from './recurrence.js'

// ---------------------------------------------------------------- washes
export function sortedWashes(washes) {
  return [...washes].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export function lastWash(washes) {
  return sortedWashes(washes)[0] || null
}

export function averageGap(washes) {
  if (!Array.isArray(washes) || washes.length < 2) return null // never guess from 1 record
  const sorted = [...washes].sort((a, b) => (a.date < b.date ? -1 : 1))
  let total = 0
  for (let i = 1; i < sorted.length; i++) total += daysBetween(sorted[i - 1].date, sorted[i].date)
  return Math.round(total / (sorted.length - 1))
}

export function washesInMonth(washes, year, monthIndex) {
  return washes.filter((w) => {
    const d = parseISO(w.date)
    return d.getFullYear() === year && d.getMonth() === monthIndex
  })
}

export function washesInRange(washes, fromISO, toISOdate) {
  return washes.filter((w) => compareISO(w.date, fromISO) >= 0 && compareISO(w.date, toISOdate) <= 0)
}

// ---------------------------------------------------------------- routines
// Which routines apply on a given date: wash-day routine on wash days (record
// or planned), weekly-care routines on Sundays, everything else daily.
export function routineAppliesOn(routine, state, iso) {
  if (routine.category === 'wash') {
    return (
      state.settings.nextWashDate === iso ||
      state.washes.some((w) => w.date === iso)
    )
  }
  if (routine.category === 'weekly') return parseISO(iso).getDay() === 0
  return true
}

export function routineProgressOn(routine, iso) {
  const total = routine.steps.length
  const done = routine.steps.filter((s) => s.done && s.done[iso]).length
  const skipped = routine.steps.filter((s) => s.skipped && s.skipped[iso]).length
  return { done, total, skipped, remaining: total - done - skipped }
}

// ---------------------------------------------------------------- tasks
export function taskProgressOn(state, iso) {
  const occ = occurrencesForDay(state.tasks, iso)
  const done = occ.filter((o) => o.done).length
  return { done, total: occ.length }
}

// ---------------------------------------------------------------- habits
export function habitTarget(habit) {
  return habit.goal && habit.goal > 0 ? habit.goal : 1
}

export function habitValueOn(habit, iso) {
  const v = habit.checkins ? habit.checkins[iso] : undefined
  if (v === true) return 1
  return typeof v === 'number' ? v : 0
}

export function habitDoneOn(habit, iso) {
  return habitValueOn(habit, iso) >= habitTarget(habit)
}

export function habitScheduledOn(habit, iso) {
  if (habit.archived) return false
  const freq = habit.freq || { type: 'daily' }
  const day = parseISO(iso).getDay()
  if (freq.type === 'daily') return true
  if (freq.type === 'weekdays') return (freq.days || []).includes(day)
  if (freq.type === 'weekly') return true // any day can satisfy the weekly target
  if (freq.type === 'custom') return (freq.days || []).includes(day)
  return true
}

// Flexible, fair streak:
//  - day-based habits: consecutive scheduled days met. A scheduled day that is
//    still today does not break the streak while it's pending.
//  - weekly habits (timesPerWeek): consecutive weeks that met the target;
//    the current week does not break the streak while it's still running.
export function habitStreak(habit, todayIso = todayISO()) {
  if (!habit || habit.archived || habit.paused) return 0
  const freq = habit.freq || { type: 'daily' }

  if (freq.type === 'weekly') {
    const perWeek = Math.max(1, freq.timesPerWeek || 1)
    let streak = 0
    let weekStart = startOfWeekISO(todayIso)
    for (let i = 0; i < 520; i++) {
      const days = weekDays(weekStart)
      const count = days.filter((d) => compareISO(d, todayIso) <= 0 && habitDoneOn(habit, d)).length
      if (count >= perWeek) streak++
      else {
        // Current week still running? Don't break yet.
        const isCurrentWeek = weekStart === startOfWeekISO(todayIso)
        if (!isCurrentWeek) break
      }
      weekStart = addDays(weekStart, -7)
      if (i > 0 && streak === 0) break
    }
    return streak
  }

  let streak = 0
  let cursor = todayIso
  for (let i = 0; i < 750; i++) {
    if (!habitScheduledOn(habit, cursor)) {
      cursor = addDays(cursor, -1)
      continue
    }
    if (habitDoneOn(habit, cursor)) {
      streak++
    } else if (cursor !== todayIso) {
      break
    }
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function habitConsistency(habit, days = 30, endIso = todayISO()) {
  const from = addDays(endIso, -(days - 1))
  let scheduled = 0
  let done = 0
  const freq = habit.freq || { type: 'daily' }

  if (freq.type === 'weekly') {
    const perWeek = Math.max(1, freq.timesPerWeek || 1)
    let weekStart = startOfWeekISO(from)
    const endWeek = startOfWeekISO(endIso)
    let weeks = 0
    let met = 0
    while (compareISO(weekStart, endWeek) <= 0) {
      const count = weekDays(weekStart).filter((d) => compareISO(d, endIso) <= 0 && habitDoneOn(habit, d)).length
      weeks++
      if (count >= perWeek) met++
      weekStart = addDays(weekStart, 7)
    }
    return weeks ? { rate: Math.round((met / weeks) * 100), met, weeks } : null
  }

  for (let d = from; compareISO(d, endIso) <= 0; d = addDays(d, 1)) {
    if (!habitScheduledOn(habit, d)) continue
    scheduled++
    if (habitDoneOn(habit, d)) done++
  }
  return scheduled ? { rate: Math.round((done / scheduled) * 100), done, scheduled } : null
}

export function habitCheckinsOn(habits, iso) {
  const list = habits.filter((h) => !h.archived && !h.paused && habitScheduledOn(h, iso))
  const done = list.filter((h) => habitDoneOn(h, iso)).length
  return { done, total: list.length }
}

// ---------------------------------------------------------------- study
export function studyMinutes(state, fromISO, toISOdate) {
  return (state.study?.sessions || [])
    .filter((s) => s.date && compareISO(s.date, fromISO) >= 0 && compareISO(s.date, toISOdate) <= 0)
    .reduce((sum, s) => sum + (Number(s.minutes) || 0), 0)
}

export function formatMinutes(min) {
  if (!min) return '0m'
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h ${m ? `${m}m` : ''}`.trim() : `${m}m`
}

// ---------------------------------------------------------------- daily/weekly
export function dailyProgress(state, iso) {
  const tasks = taskProgressOn(state, iso)
  const routines = state.routines
    .filter((r) => routineAppliesOn(r, state, iso))
    .map((r) => ({ routine: r, ...routineProgressOn(r, iso) }))
  const stepsDone = routines.reduce((n, r) => n + r.done, 0)
  const stepsTotal = routines.reduce((n, r) => n + r.total, 0)
  const habits = habitCheckinsOn(state.habits, iso)
  return { tasks, routines, stepsDone, stepsTotal, habits }
}

// Last 7 days of real activity counts (endIso inclusive).
export function weeklyActivity(state, endIso = todayISO()) {
  const days = []
  for (let i = 6; i >= 0; i--) {
    const iso = addDays(endIso, -i)
    const p = dailyProgress(state, iso)
    days.push({
      date: iso,
      washes: state.washes.filter((w) => w.date === iso).length,
      tasksDone: p.tasks.done,
      stepsDone: p.stepsDone,
      habitsDone: p.habits.done,
      studyMin: studyMinutes(state, iso, iso),
    })
  }
  return days
}

// Pending items for a date (used by the "today" widget):
export function todayAgenda(state, iso) {
  const tasks = occurrencesForDay(state.tasks, iso).filter((o) => !o.done)
  const routines = state.routines
    .filter((r) => routineAppliesOn(r, state, iso))
    .map((r) => ({ routine: r, progress: routineProgressOn(r, iso) }))
    .filter((r) => r.progress.remaining > 0)
  const habits = state.habits.filter(
    (h) => !h.archived && !h.paused && habitScheduledOn(h, iso) && !habitDoneOn(h, iso),
  )
  const studyDue = studyDueSoon(state, iso, 7)
  return { tasks, routines, habits, studyDue }
}

export function studyDueSoon(state, fromIso, withinDays) {
  const to = addDays(fromIso, withinDays)
  return (state.study?.items || [])
    .filter((i) => !i.done && i.dueDate && compareISO(i.dueDate, fromIso) >= 0 && compareISO(i.dueDate, to) <= 0)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
}

export function studyOverdue(state, fromIso) {
  return (state.study?.items || [])
    .filter((i) => !i.done && i.dueDate && compareISO(i.dueDate, fromIso) < 0)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
}

// ---------------------------------------------------------------- products
export function productUsage(state) {
  const map = {}
  for (const w of state.washes) {
    for (const pid of w.productsUsed || []) map[pid] = (map[pid] || 0) + 1
  }
  const routineUses = {}
  for (const r of state.routines) {
    for (const s of r.steps) {
      if (s.productId) routineUses[s.productId] = (routineUses[s.productId] || 0) + 1
    }
  }
  return { washUses: map, routineUses }
}

export function monthlySummary(state, year, monthIndex) {
  const from = toISO(new Date(year, monthIndex, 1))
  const to = toISO(new Date(year, monthIndex + 1, 0))
  let tasksDone = 0
  let habitsDone = 0
  let stepsDone = 0
  for (let d = from; compareISO(d, to) <= 0; d = addDays(d, 1)) {
    const p = dailyProgress(state, d)
    tasksDone += p.tasks.done
    stepsDone += p.stepsDone
    habitsDone += p.habits.done
  }
  return {
    from, to,
    washes: washesInRange(state.washes, from, to).length,
    tasksDone,
    stepsDone,
    habitsDone,
    studyMinutes: studyMinutes(state, from, to),
  }
}
