// In-app reminders while the app is open. Honest limitation: browsers cannot
// deliver background notifications without a push service, which this app
// does not use. When the user grants notification permission we show system
// notifications; otherwise they appear as toasts.
import { addDays, compareISO, nowHHMM, todayISO } from './dates.js'
import { habitDoneOn, habitScheduledOn, routineAppliesOn } from './stats.js'

const NOTIFIED_KEY = 'haircycle:notified'

export function dueReminders(state, now = new Date()) {
  const out = []
  const r = state.settings.reminders
  if (!r?.enabled) return out
  const today = todayISO()
  const nowHM = nowHHMM()

  // Planned wash today / overdue
  const next = state.settings.nextWashDate
  if (next && compareISO(next, today) <= 0) {
    const hasWash = state.washes.some((w) => w.date === today)
    if (!hasWash) {
      out.push({
        id: `wash:${next}`,
        title: next === today ? 'Wash planned for today' : `A wash was planned for ${next} — still want to log it?`,
      })
    }
  }

  // Routine steps: only those the user explicitly marked with a reminder time
  for (const routine of state.routines) {
    if (!routineAppliesOn(routine, state, today)) continue
    for (const s of routine.steps) {
      if (!s.reminder || !s.time) continue
      if (s.done?.[today] || s.skipped?.[today]) continue
      if (s.time <= nowHM) {
        out.push({ id: `step:${s.id}:${today}`, title: `${routine.name}: ${s.title}` })
      }
    }
  }

  // Habit reminders (only when the user turned them on)
  for (const h of state.habits) {
    if (h.archived || h.paused || !h.reminder?.on) continue
    if (!habitScheduledOn(h, today) || habitDoneOn(h, today)) continue
    if ((h.reminder.time || '20:00') <= nowHM) out.push({ id: `habit:${h.id}:${today}`, title: `Habit: ${h.name}` })
  }

  // Study deadlines within 48h, and overdue items
  const limit = addDays(today, 2)
  for (const i of state.study?.items || []) {
    if (i.done || !i.dueDate) continue
    if (compareISO(i.dueDate, today) < 0) {
      out.push({ id: `studylate:${i.id}:${today}`, title: `Overdue study item: ${i.title}` })
    } else if (compareISO(i.dueDate, limit) <= 0) {
      out.push({ id: `study:${i.id}:${today}`, title: `Study deadline soon: ${i.title} (${i.dueDate})` })
    }
  }

  // Sunscreen reminder (skincare module feature, off unless enabled)
  if (r.sunscreen && r.sunscreenTime && r.sunscreenTime <= nowHM) {
    const skinAm = state.routines.find((x) => x.category === 'skin-am')
    const done = skinAm && skinAm.steps.some((s) => /sunscreen/i.test(s.title) && s.done?.[today])
    if (skinAm && !done) out.push({ id: `sunscreen:${today}`, title: 'Sunscreen reminder' })
  }

  return out.slice(0, 5)
}

// Everything that can produce a reminder, shown honestly in the Reminders
// Centre. Pure function: no storage, no side effects, no invented reminders.
export function configuredReminders(state, today = todayISO()) {
  const out = []
  const r = state.settings.reminders || {}
  if (state.settings.nextWashDate) {
    out.push({
      id: 'cfg:wash', kind: 'wash', title: 'Planned wash',
      detail: state.settings.nextWashDate,
      time: '', route: 'hair',
    })
  }
  for (const routine of state.routines || []) {
    for (const s of routine.steps || []) {
      if (!s.reminder || !s.time) continue
      out.push({
        id: `cfg:step:${s.id}`, kind: 'routine', title: `${routine.name}: ${s.title}`,
        detail: 'Only on days this routine applies',
        time: s.time,
        route: String(routine.category || '').startsWith('skin') ? 'skincare' : 'hair',
      })
    }
  }
  for (const h of state.habits || []) {
    if (!h.reminder?.on) continue
    out.push({
      id: `cfg:habit:${h.id}`, kind: 'habit', title: `Habit: ${h.name}`,
      detail: h.archived || h.paused ? 'Paused / archived — no reminders' : 'On scheduled days until done',
      time: h.reminder.time || '20:00', route: 'habits',
    })
  }
  for (const i of state.study?.items || []) {
    if (i.done || !i.dueDate) continue
    out.push({
      id: `cfg:study:${i.id}`, kind: 'study', title: `Deadline: ${i.title}`,
      detail: i.dueDate, time: '', route: 'study',
    })
  }
  if (r.sunscreen && r.sunscreenTime) {
    out.push({
      id: 'cfg:sunscreen', kind: 'skincare', title: 'Sunscreen',
      detail: 'Morning skincare routine', time: r.sunscreenTime, route: 'skincare',
    })
  }
  return out
}

export function notifiedToday(id) {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY)
    if (!raw) return false
    const m = JSON.parse(raw)
    return m.date === todayISO() && !!m.ids?.[id]
  } catch {
    return false
  }
}

export function markNotified(id) {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY)
    const m = raw ? JSON.parse(raw) : null
    const fresh = !m || m.date !== todayISO() ? { date: todayISO(), ids: {} } : m
    fresh.ids[id] = true
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(fresh))
  } catch {
    /* ignore */
  }
}
