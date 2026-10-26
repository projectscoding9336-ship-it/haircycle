// Smart Today dashboard computations.
// Everything here is derived from real records — nothing is invented.
// Pure functions only (Node-testable, no React, no storage).
import { addDays, compareISO, todayISO } from './dates.js'
import { occurrencesForDay } from './recurrence.js'
import {
  habitDoneOn,
  habitScheduledOn,
  habitTarget,
  habitValueOn,
  routineAppliesOn,
  routineProgressOn,
  studyMinutes,
} from './stats.js'

// --- time helpers -----------------------------------------------------------
// "HH:MM" sorts lexicographically, which is exactly what we want.
const hm = (t) => (typeof t === 'string' && /^\d{2}:\d{2}$/.test(t) ? t : null)
const toMinutes = (t) => {
  const v = hm(t)
  return v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : null
}

// --- unified day schedule ---------------------------------------------------
// One chronological list mixing tasks, routine steps, habits and study items.
// Untimed items are grouped at the end so timed planning stays readable.
export function daySchedule(state, iso = todayISO()) {
  const items = []

  for (const occ of occurrencesForDay(state.tasks, iso)) {
    items.push({
      key: `task:${occ.task.id}:${iso}`,
      kind: 'task',
      moduleId: 'calendar',
      title: occ.task.title,
      time: hm(occ.task.time),
      durationMin: Number(occ.task.durationMin) || null,
      done: !!occ.done,
      priority: occ.task.priority || 'normal',
      detail: occ.task.notes || occ.task.category || '',
      open: { modal: 'task', props: { task: occ.task, occurrenceDate: iso } },
    })
  }

  for (const routine of state.routines) {
    if (!routineAppliesOn(routine, state, iso)) continue
    const module = routine.category.startsWith('skin') ? 'skincare' : 'hair'
    for (const s of routine.steps || []) {
      if (s.done?.[iso] || s.skipped?.[iso]) continue
      items.push({
        key: `step:${s.id}:${iso}`,
        kind: 'routine-step',
        moduleId: module,
        title: `${routine.name}: ${s.title}`,
        time: hm(s.time),
        durationMin: Number(s.durationMin) || null,
        done: false,
        priority: 'normal',
        detail: s.frequency || '',
        skipped: !!s.skipped?.[iso],
        open: { route: module },
      })
    }
  }

  for (const h of state.habits) {
    if (h.archived || h.paused || !habitScheduledOn(h, iso)) continue
    const target = habitTarget(h)
    const value = habitValueOn(h, iso)
    items.push({
      key: `habit:${h.id}:${iso}`,
      kind: 'habit',
      moduleId: 'habits',
      title: h.name,
      time: hm(h.reminder?.time),
      durationMin: null,
      done: habitDoneOn(h, iso),
      priority: 'normal',
      detail: target > 1 ? `${value}/${target}` : '',
      open: { route: 'habits' },
    })
  }

  for (const i of state.study?.items || []) {
    const due = i.dueDate || null
    if (i.done || !due || due !== iso) continue
    // Study items have no separate time field — a due date may carry a time
    // ("2026-05-04 18:00"), so read it when present and otherwise leave untimed.
    const [dueDate, dueTime] = String(due).split(' ')
    if (dueDate !== iso) continue
    items.push({
      key: `study:${i.id}:${iso}`,
      kind: 'study',
      moduleId: 'study',
      title: i.title,
      time: hm(dueTime),
      durationMin: Number(i.estMinutes) || Number(i.durationMin) || null,
      done: false,
      priority: i.priority || 'normal',
      detail: i.subject ? String(i.subject) : '',
      open: { modal: 'studyItem', props: { item: i } },
    })
  }

  const withTime = items.filter((i) => i.time).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0))
  const withoutTime = items.filter((i) => !i.time)
  return { items: [...withTime, ...withoutTime], timed: withTime.length, untimed: withoutTime.length }
}

// --- progress ---------------------------------------------------------------
export function dayProgress(state, iso = todayISO()) {
  const { items } = daySchedule(state, iso)
  const done = items.filter((i) => i.done).length
  const total = items.length
  const pct = total ? Math.round((done / total) * 100) : 0
  return { done, total, pct, remaining: total - done }
}

// Encouraging, context-appropriate message. Never shaming.
export function progressMessage({ done, total, remaining } = {}) {
  if (!total) return 'Nothing scheduled — a free day is a valid plan.'
  if (remaining === 0) return 'Everything planned is done. Enjoy the rest of your day.'
  if (done === 0) return `A gentle start counts — ${total} small thing${total === 1 ? '' : 's'} planned today.`
  if (done / total >= 0.6) return 'You are well past halfway. Keep the pace that suits you.'
  return `${done} done, ${remaining} to go — one at a time is a real plan.`
}

// --- conflicts --------------------------------------------------------------
// Overlap = both items have a start time and their minutes-long blocks intersect.
export function scheduleConflicts(state, iso = todayISO()) {
  const { items } = daySchedule(state, iso)
  const timed = items.filter((i) => i.time && i.durationMin > 0)
  const out = []
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i]
      const b = timed[j]
      const aS = toMinutes(a.time)
      const aE = aS + a.durationMin
      const bS = toMinutes(b.time)
      const bE = bS + b.durationMin
      if (aS < bE && bS < aE) {
        out.push({
          iso,
          a: { key: a.key, title: a.title, time: a.time, minutes: a.durationMin, open: a.open },
          b: { key: b.key, title: b.title, time: b.time, minutes: b.durationMin, open: b.open },
          overlapMin: Math.min(aE, bE) - Math.max(aS, bS),
        })
      }
    }
  }
  return out
}

// --- recently completed -----------------------------------------------------
export function recentlyCompleted(state, iso = todayISO(), lookbackDays = 2) {
  const out = []
  for (let i = 0; i <= lookbackDays; i++) {
    const day = addDays(iso, -i)
    for (const occ of occurrencesForDay(state.tasks, day)) {
      if (occ.done) out.push({ key: `task:${occ.task.id}:${day}`, kind: 'task', title: occ.task.title, date: day })
    }
    for (const h of state.habits) {
      if (!h.archived && habitDoneOn(h, day)) out.push({ key: `habit:${h.id}:${day}`, kind: 'habit', title: h.name, date: day })
    }
    for (const r of state.routines) {
      if (!routineAppliesOn(r, state, day)) continue
      for (const s of r.steps || []) {
        if (s.done?.[day]) out.push({ key: `step:${s.id}:${day}`, kind: 'routine-step', title: `${r.name}: ${s.title}`, date: day })
      }
    }
    for (const w of state.washes.filter((x) => x.date === day)) {
      out.push({ key: `wash:${w.id}`, kind: 'wash', title: w.scalpType ? `${w.scalpType} scalp wash` : 'Wash logged', date: day })
    }
    for (const s of state.study?.sessions || []) {
      const d = s.date || s.startedAt?.slice?.(0, 10)
      if (d === day && (s.minutes || s.durationMin)) {
        out.push({ key: `session:${s.id}`, kind: 'study', title: `Study session (${s.minutes || s.durationMin} min)`, date: day })
      }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 12)
}

// --- deadlines --------------------------------------------------------------
// Study items and goal target dates inside the window. Real dates only.
export function upcomingDeadlines(state, iso = todayISO(), withinDays = 14) {
  const to = addDays(iso, withinDays)
  const out = []
  for (const i of state.study?.items || []) {
    if (i.done || !i.dueDate) continue
    if (compareISO(i.dueDate, iso) >= 0 && compareISO(i.dueDate, to) <= 0) {
      out.push({ key: `study:${i.id}`, kind: 'study', title: i.title, date: i.dueDate, moduleId: 'study', route: 'study' })
    }
  }
  for (const g of state.goals || []) {
    if (g.done || !g.targetDate) continue
    if (compareISO(g.targetDate, iso) >= 0 && compareISO(g.targetDate, to) <= 0) {
      out.push({ key: `goal:${g.id}`, kind: 'goal', title: g.title, date: g.targetDate, moduleId: 'goals', route: 'goals' })
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

// --- next planned hair wash -------------------------------------------------
export function nextWash(state, iso = todayISO()) {
  const next = state.settings?.nextWashDate || null
  return next ? { date: next, overdue: compareISO(next, iso) < 0 } : null
}

// --- module shortcuts -------------------------------------------------------
export const SHORTCUTS = [
  { id: 'study', label: 'Study', route: 'study' },
  { id: 'hair', label: 'Hair Care', route: 'hair' },
  { id: 'skincare', label: 'Skincare', route: 'skincare', module: 'skincare' },
  { id: 'habits', label: 'Habits', route: 'habits', module: 'habits' },
  { id: 'goals', label: 'Goals', route: 'goals', module: 'goals' },
]
