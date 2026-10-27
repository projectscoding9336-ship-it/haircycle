// Problem-solving engine (pure). Two jobs:
//  1. analyze* — deterministic "findings" computed from REAL records, so the
//     assistant can ground its advice in facts (and label hypotheses as such).
//  2. simulate* — what-if planning that NEVER writes: it projects a proposed
//     change, lists consequences/conflicts, and returns the exact action the
//     user could later choose to execute through the normal pipeline.
// No React, no storage, no provider calls here — fully unit-testable.
import { addDays, compareISO, daysBetween, todayISO } from '../dates.js'
import { eventsForDay } from '../events.js'
import {
  averageGap, habitDoneOn, habitScheduledOn, lastWash, sortedWashes, studyMinutes,
} from '../stats.js'
import { validateArgs } from './schema.js'

const LEVEL_RANK = { None: 0, Mild: 1, Moderate: 2 }
const OIL_RANK = { None: 0, Light: 1, Medium: 2, Heavy: 3 }

// How much a user's real focus sessions suggest they can study per day.
// Returns null when there is no evidence — we never invent capacity.
export function measuredStudyCapacity(state, today = todayISO(), windowDays = 14) {
  const from = addDays(today, -(windowDays - 1))
  const sessions = (state.study?.sessions || []).filter((s) => s.date && compareISO(s.date, from) >= 0 && compareISO(s.date, today) <= 0)
  if (!sessions.length) return null
  const total = sessions.reduce((n, s) => n + (Number(s.minutes) || 0), 0)
  const daysWithSessions = new Set(sessions.map((s) => s.date)).size
  return {
    perDayMinutes: Math.round(total / windowDays),
    perActiveDayMinutes: Math.round(total / Math.max(1, daysWithSessions)),
    totalMinutes: total,
    daysWithSessions,
    windowDays,
  }
}

// ---------------------------------------------------------------- study
export function analyzeStudy(state, today = todayISO()) {
  const findings = []
  const items = (state.study?.items || []).filter((i) => !i.done)

  // Overdue items — neutral, factual.
  const overdue = items.filter((i) => i.dueDate && compareISO(i.dueDate, today) < 0)
  if (overdue.length) {
    findings.push({
      id: 'study.overdue',
      module: 'study',
      severity: 'attention',
      title: `${overdue.length} study item(s) are past their due date`,
      facts: overdue.slice(0, 5).map((i) => `“${i.title}” was due ${i.dueDate}`),
      hypotheses: ['Plans often slip when several items share a deadline, or when sessions are longer than the time actually available.'],
      options: [
        { label: 'Reschedule the oldest items to realistic dates', pros: 'Removes background pressure; keeps your plan honest.', cons: 'Deadlines move — if a real exam date exists, keep that one fixed.' },
        { label: 'Split each item into one 25–40 minute block per day', pros: 'Short blocks are easier to start and easier to fit around school.', cons: 'Needs several days of follow-through.' },
      ],
      recommend: 0,
    })
  }

  // Deadline pile-ups within the next 10 days.
  const horizon = addDays(today, 10)
  const dueSoon = items.filter((i) => i.dueDate && compareISO(i.dueDate, today) >= 0 && compareISO(i.dueDate, horizon) <= 0)
  const byDay = {}
  for (const i of dueSoon) (byDay[i.dueDate] ||= []).push(i)
  const pileups = Object.entries(byDay).filter(([, list]) => list.length >= 2 && list.reduce((n, i) => n + (Number(i.estMinutes) || 30), 0) >= 90)
  for (const [date, list] of pileups.slice(0, 2)) {
    const totalMin = list.reduce((n, i) => n + (Number(i.estMinutes) || 30), 0)
    const cap = measuredStudyCapacity(state, today)
    findings.push({
      id: `study.pileup.${date}`,
      module: 'study',
      severity: 'attention',
      title: `${list.length} items due ${date} — about ${totalMin} minutes of work`,
      facts: [
        ...list.slice(0, 6).map((i) => `“${i.title}”${i.estMinutes ? ` (~${i.estMinutes} min)` : ' (no estimate)'}`),
        cap ? `Your logged sessions suggest roughly ${cap.perActiveDayMinutes} minutes on a study day (from ${cap.daysWithSessions} recorded day(s) in the last ${cap.windowDays}).` : 'No focus sessions logged yet, so I can\'t estimate your realistic study time.',
      ],
      hypotheses: ['When several items share one day, it usually helps to start the longest one earlier rather than moving everything at once.'],
      options: [
        { label: 'Start the longest item 2–3 days earlier', pros: 'Splits the pile without changing any deadline.', cons: 'You need a free slot sooner.' },
        { label: 'Move the lowest-priority item later by 1–2 days', pros: 'Small change, immediate relief.', cons: 'Check nothing hard-depends on that date.' },
        cap && cap.perActiveDayMinutes < totalMin
          ? { label: `Plan ~${Math.max(25, Math.round(totalMin / 3))} minutes across three days instead of one big block`, pros: 'Matches your real session pattern.', cons: 'Uses three evenings instead of one.' }
          : null,
      ].filter(Boolean),
      recommend: 0,
    })
  }

  // Very long single blocks — a likelihood comment, clearly framed.
  const longBlocks = dueSoon.filter((i) => Number(i.estMinutes) >= 120)
  if (longBlocks.length) {
    findings.push({
      id: 'study.longblocks',
      module: 'study',
      severity: 'info',
      title: `${longBlocks.length} planned block(s) are 2 hours or longer`,
      facts: longBlocks.slice(0, 4).map((i) => `“${i.title}” is planned as ~${i.estMinutes} minutes`),
      hypotheses: ['Long single blocks are often postponed; shorter blocks tend to actually happen. This is a common pattern, not a rule.'],
      options: [
        { label: 'Split each long block into 2–3 shorter sessions', pros: 'Easier to start; matches typical attention span.', cons: 'More entries to keep track of.' },
        { label: 'Keep one long block but add a 10-minute break halfway', pros: 'No schedule changes.', cons: 'Still requires a long uninterrupted slot.' },
      ],
      recommend: 0,
    })
  }

  return findings
}

// ---------------------------------------------------------------- habits
// Looks for the same weekday being repeatedly missed — a scheduling signal,
// never a character judgement.
export function analyzeHabits(state, today = todayISO()) {
  const findings = []
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  for (const h of state.habits || []) {
    if (h.archived || h.paused) continue
    const missesByDay = {}
    const scheduledByDay = {}
    let missStreak = 0

    for (let i = 28; i >= 1; i--) {
      const iso = addDays(today, -i)
      if (!habitScheduledOn(h, iso)) continue
      const dow = new Date(iso + 'T00:00:00').getDay()
      scheduledByDay[dow] = (scheduledByDay[dow] || 0) + 1
      if (!habitDoneOn(h, iso)) missesByDay[dow] = (missesByDay[dow] || 0) + 1
    }
    // consecutive misses ending yesterday
    for (let i = 1; i <= 28; i++) {
      const iso = addDays(today, -i)
      if (!habitScheduledOn(h, iso)) continue
      if (habitDoneOn(h, iso)) break
      missStreak++
    }

    const worst = Object.entries(missesByDay)
      .map(([dow, misses]) => ({ dow: Number(dow), misses, scheduled: scheduledByDay[dow] || 0 }))
      .filter((x) => x.misses >= 3 && x.scheduled >= 4 && x.misses / x.scheduled >= 0.6)
      .sort((a, b) => b.misses / b.scheduled - a.misses / a.scheduled)[0]

    if (worst) {
      findings.push({
        id: `habit.weekday.${h.id}`,
        module: 'habits',
        severity: 'attention',
        title: `“${h.name}” is usually missed on ${DAY[worst.dow]}s`,
        facts: [`Missed ${worst.misses} of the last ${worst.scheduled} ${DAY[worst.dow]}s`],
        hypotheses: [`${DAY[worst.dow]}s may be busier or the habit may land at an inconvenient time on that day. The record shows when, not why.`],
        options: [
          { label: `Move “${h.name}” off ${DAY[worst.dow]}s (keep the other days)`, pros: 'Plan matches the days that already work.', cons: 'One fewer day per week — history and streak stay intact.' },
          { label: 'Keep the day but attach it to something you already do at that time', pros: 'No schedule change; uses an existing cue.', cons: 'Only helps if there really is a stable cue.' },
        ],
        recommend: 0,
      })
    } else if (missStreak >= 5) {
      findings.push({
        id: `habit.streak.${h.id}`,
        module: 'habits',
        severity: 'info',
        title: `“${h.name}” hasn't been checked in for ${missStreak} scheduled days`,
        facts: [`Last completed check-in is at least ${missStreak} scheduled days ago`],
        hypotheses: ['A pause in check-ins is usually about timing or size of the habit, not effort.'],
        options: [
          { label: 'Make it smaller for one week (half the target)', pros: 'Lower activation cost; easy to restart.', cons: 'Temporarily slower progress.' },
          { label: 'Pause it deliberately for a week', pros: 'Keeps records clean and removes guilt from pending lists.', cons: 'No check-ins while paused.' },
        ],
        recommend: 0,
      })
    }
  }

  return findings.slice(0, 3)
}

// ---------------------------------------------------------------- calendar
function busyBlocks(state, iso) {
  const out = []
  for (const e of eventsForDay(state, iso)) {
    if (e.type === 'task' && e.time && Number(e.durationMin) > 0) {
      const s = Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3, 5))
      out.push({ start: s, end: s + Number(e.durationMin), title: e.title })
    } else if (e.type === 'session' && e.time && Number(e.minutes) > 0) {
      const s = Number(e.time.slice(0, 2)) * 60 + Number(e.time.slice(3, 5))
      out.push({ start: s, end: s + Number(e.minutes), title: e.title })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

const minToHM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Free windows inside 08:00–21:00 long enough for `needMin`.
export function freeSlots(state, iso, needMin, dayStart = 8 * 60, dayEnd = 21 * 60, max = 3) {
  const busy = busyBlocks(state, iso)
  const slots = []
  let cursor = dayStart
  for (const b of busy) {
    if (b.start - cursor >= needMin && slots.length < max) slots.push({ from: minToHM(cursor), to: minToHM(b.start) })
    cursor = Math.max(cursor, b.end)
  }
  if (dayEnd - cursor >= needMin && slots.length < max) slots.push({ from: minToHM(cursor), to: minToHM(dayEnd) })
  return slots
}

export function analyzeCalendar(state, today = todayISO()) {
  const findings = []
  for (let i = 0; i <= 6 && findings.length < 2; i++) {
    const iso = addDays(today, i)
    const evts = eventsForDay(state, iso)
    const timed = busyBlocks(state, iso)
    const conflicts = []
    for (let a = 0; a < timed.length; a++) {
      for (let b = a + 1; b < timed.length; b++) {
        if (timed[a].start < timed[b].end && timed[b].start < timed[a].end) {
          const dur = Math.min(timed[a].end - timed[a].start, timed[b].end - timed[b].start)
          conflicts.push({ a: timed[a], b: timed[b], dur })
        }
      }
    }
    const first = conflicts[0]
    if (!first) continue
    const need = Math.min(first.a.end - first.a.start, first.b.end - first.b.start)
    const slots = freeSlots(state, iso, need)
    findings.push({
      id: `calendar.conflict.${iso}`,
      module: 'calendar',
      severity: 'attention',
      title: iso === today ? 'Two timed items overlap today' : `Two timed items overlap on ${iso}`,
      facts: [
        `“${first.a.title}” ${minToHM(first.a.start)}–${minToHM(first.a.end)} and “${first.b.title}” ${minToHM(first.b.start)}–${minToHM(first.b.end)} overlap`,
        `The day has ${evts.length} planned item(s) in total`,
      ],
      hypotheses: ['Overlaps usually mean one item was added later, or it was expected to be quicker.'],
      options: [
        slots.length
          ? { label: `Move one item to a free window (e.g. ${slots[0].from}–${slots[0].to})`, pros: 'Both items happen today; the overlap disappears.', cons: 'Roughly a few hours later/earlier than planned.' }
          : { label: 'Move one item to tomorrow', pros: 'Guaranteed free slot; keeps today lighter.', cons: 'Tomorrow gets busier.' },
        { label: 'Keep both and shorten one', pros: 'No time shifting.', cons: 'Only works if the shorter version is still useful.' },
      ],
      recommend: 0,
      slots,
    })
  }
  return findings
}

// ---------------------------------------------------------------- goals
export function analyzeGoals(state, today = todayISO()) {
  const findings = []
  for (const g of state.goals || []) {
    if (!g.targetDate || g.done) continue
    const target = Number(g.target) || 0
    if (!target) continue
    let value = 0
    let source = 'latest logged value'
    if (g.habitId) {
      const habit = (state.habits || []).find((h) => h.id === g.habitId)
      if (habit) {
        const from = (g.createdAt || `${today}`).slice(0, 10)
        let count = 0
        for (let d = from, i = 0; compareISO(d, today) <= 0 && i < 730; d = addDays(d, 1), i++) {
          if (habitDoneOn(habit, d)) count++
        }
        value = Math.min(count, target)
        source = `counted from “${habit.name}” check-ins`
      }
    } else {
      value = Number(g.updates?.[0]?.value) || 0
    }
    const daysLeft = daysBetween(today, g.targetDate)
    const remaining = Math.max(0, target - value)
    if (daysLeft < 0 && remaining > 0) {
      findings.push({
        id: `goal.pastdue.${g.id}`,
        module: 'goals',
        severity: 'attention',
        title: `“${g.title}” passed its target date with ${remaining} ${g.unit || ''} to go`,
        facts: [`Target was ${target} by ${g.targetDate}; current progress ${value} (${source})`],
        hypotheses: ['Target dates set at the start often turn out optimistic once real weeks happen.'],
        options: [
          { label: 'Set a new, later target date', pros: 'Keeps the goal alive with an honest date.', cons: 'The original date is abandoned — say so to yourself openly.' },
          { label: 'Reduce the target to what is realistically reachable', pros: 'Goal stays motivating and finishable.', cons: 'Smaller ambition.' },
        ],
        recommend: 0,
      })
      continue
    }
    if (daysLeft <= 21 && remaining > 0) {
      const required = remaining / Math.max(1, daysLeft)
      const created = (g.createdAt || '').slice(0, 10)
      const elapsed = created && compareISO(created, today) < 0 ? daysBetween(created, today) : null
      const pace = elapsed && elapsed > 0 ? value / elapsed : null
      const tight = pace !== null && pace > 0 ? required > pace * 1.25 : required > 0.5 * (target / Math.max(1, daysLeft + 21))
      if (tight) {
        findings.push({
          id: `goal.pace.${g.id}`,
          module: 'goals',
          severity: 'info',
          title: `“${g.title}” needs about ${Math.ceil(required * 10) / 10} ${g.unit || 'units'} per day to hit ${g.targetDate}`,
          facts: [
            `Progress ${value} of ${target} (${source}); ${daysLeft} day(s) left`,
            pace !== null ? `Your logged pace so far is about ${Math.round(pace * 10) / 10} per day` : 'No measured pace yet — only the current value is known',
          ],
          hypotheses: ['The final stretch of a goal usually needs a deliberate plan; pace rarely changes by itself.'],
          options: [
            { label: 'Add a small daily step linked to an existing routine', pros: 'Uses an existing habit cue; no new schedule.', cons: 'Only works if the step is genuinely small.' },
            { label: 'Plan two catch-up sessions this week', pros: 'Front-loads the gap while there is still time.', cons: 'Needs two free slots.' },
            { label: 'Extend the target date by 1–2 weeks', pros: 'Keeps the pace human.', cons: 'Later finish.' },
          ],
          recommend: 0,
        })
      }
    }
  }
  return findings.slice(0, 2)
}

// ---------------------------------------------------------------- hair & skin
export function analyzeHair(state, today = todayISO()) {
  const findings = []
  const reacted = (state.products || []).filter((p) => p.reactions && String(p.reactions).trim())
  if (reacted.length) {
    findings.push({
      id: 'hair.reactions',
      module: 'hair',
      severity: 'attention',
      title: `${reacted.length} product(s) have recorded reaction notes`,
      facts: reacted.slice(0, 4).map((p) => `“${p.name}”: ${String(p.reactions).slice(0, 120)}`),
      hypotheses: [
        'A noted reaction is a user observation. From notes alone it is not possible to know whether the product caused it — timing, other products, weather and scalp state all vary.',
      ],
      options: [
        { label: 'Pause the flagged product(s) for a week and keep logging observations', pros: 'Creates a cleaner comparison period.', cons: 'Needs a week of notes to be informative.' },
        { label: 'Change one thing at a time (products or frequency)', pros: 'Makes any pattern easier to see.', cons: 'Slower to try new things.' },
      ],
      recommend: 0,
    })
  }

  // Interval drift — fact, with the setting as reference.
  const gap = averageGap(state.washes)
  const interval = Number(state.settings?.washIntervalDays) || 0
  if (gap !== null && interval && Math.abs(gap - interval) >= 1.5) {
    findings.push({
      id: 'hair.interval',
      module: 'hair',
      severity: 'info',
      title: `Actual wash spacing (${gap} days) differs from the planned interval (${interval} days)`,
      facts: [`Average over ${Math.min(state.washes.length, 6)} recent records`],
      hypotheses: ['Plans and real weeks often disagree; the recorded spacing may simply reflect busy periods.'],
      options: [
        { label: `Set the planned interval to ${gap} days to match reality`, pros: 'Reminders stop feeling wrong.', cons: 'If the shorter/longer spacing was intentional, keep your plan instead.' },
        { label: 'Keep the interval and accept flexible wash days', pros: 'Plan stays aspirational.', cons: 'Overdue prompts will keep appearing.' },
      ],
      recommend: 0,
    })
  }

  // Recent scalp observation trend (last 3-4 washes, monotonic change only).
  const recent = sortedWashes(state.washes).slice(0, 4)
  if (recent.length >= 3) {
    const itch = recent.map((w) => LEVEL_RANK[w.itching] ?? null).filter((x) => x !== null)
    if (itch.length >= 3) {
      const asc = itch.every((v, i) => i === 0 || v >= itch[i - 1]) && itch[itch.length - 1] > itch[0]
      const desc = itch.every((v, i) => i === 0 || v <= itch[i - 1]) && itch[itch.length - 1] < itch[0]
      if (asc || desc) {
        findings.push({
          id: 'hair.trend',
          module: 'hair',
          severity: 'info',
          title: `Your last ${itch.length} washes show ${asc ? 'increasing' : 'decreasing'} itching notes`,
          facts: [`Sequence (oldest → newest): ${recent.map((w) => w.itching || '—').reverse().join(' → ')}`],
          hypotheses: [asc ? 'Recent changes (products, weather, stress) can all show up this way; the record cannot say which.' : 'Whatever you changed recently may be helping, or the skin settled on its own.'],
          options: [
            { label: 'Keep logging the itching level at each wash', pros: 'A few more points turn this into a usable trend.', cons: 'Small effort each wash.' },
            asc ? { label: 'Note what changed in the last two weeks', pros: 'Gives the trend a possible explanation.', cons: 'Retrospective notes are approximate.' } : null,
          ].filter(Boolean),
          recommend: 0,
        })
      }
    }
  }
  return findings.slice(0, 3)
}

export function analyzeSkincare(state, today = todayISO()) {
  const findings = []
  const reacted = (state.products || []).filter(
    (p) => p.reactions && String(p.reactions).trim() && /skin|serum|cream|cleanser|sunscreen|toner|moistur/i.test(`${p.category} ${p.name}`),
  )
  if (reacted.length) {
    findings.push({
      id: 'skin.reactions',
      module: 'skincare',
      severity: 'attention',
      title: `${reacted.length} skincare product(s) have recorded reaction notes`,
      facts: reacted.slice(0, 4).map((p) => `“${p.name}”: ${String(p.reactions).slice(0, 120)}`),
      hypotheses: ['Reaction notes are observations you recorded; they do not establish a cause. Change one product at a time if you want a clearer signal.'],
      options: [
        { label: 'Pause the flagged product and keep the rest of the routine unchanged', pros: 'Keeps the comparison simple.', cons: 'Routine quality may dip while paused.' },
        { label: 'Introduce nothing new this week and keep notes', pros: 'Stable baseline to compare against.', cons: 'Slower experimentation.' },
      ],
      recommend: 0,
    })
  }
  if (findings.length >= 2) findings.length = 2
  return findings
}

// ---------------------------------------------------------------- assembly
export function localInsights(state, { moduleAccess = {}, today = todayISO(), max = 4 } = {}) {
  // Findings respect BOTH gates: the AI module permissions and the app's own
  // module toggles. A disabled module is never analyzed.
  const may = (m) => moduleAccess[m] !== false && state?.settings?.modules?.[m] !== false
  const all = [
    ...(may('calendar') ? analyzeCalendar(state, today) : []),
    ...(may('study') ? analyzeStudy(state, today) : []),
    ...(may('habits') ? analyzeHabits(state, today) : []),
    ...(may('goals') ? analyzeGoals(state, today) : []),
    ...(may('hair') ? analyzeHair(state, today) : []),
    ...(may('skincare') ? analyzeSkincare(state, today) : []),
  ]
  const rank = { attention: 0, info: 1 }
  return all.sort((a, b) => (rank[a.severity] ?? 2) - (rank[b.severity] ?? 2)).slice(0, max)
}

// ---------------------------------------------------------------- simulations
// Allowlist + schemas. Everything validated against live state like proposals.
const SIM_FIELDS = {
  'wash.move': {
    module: 'hair',
    label: 'Move the next planned wash',
    fields: { newDate: { kind: 'date', label: 'New wash date', required: true, allowFuture: true } },
    resolve: (state, v) => {
      if (daysBetween(todayISO(), v.newDate) > 60) return { errors: ['That date is more than 60 days away — seems too far for a wash plan.'] }
      return { values: { newDate: v.newDate }, errors: [], ambiguities: [] }
    },
  },
  'task.move': {
    module: 'calendar',
    label: 'Move a task',
    fields: {
      taskTitle: { kind: 'string', label: 'Task', required: true },
      newDate: { kind: 'date', label: 'New date', required: true, allowFuture: true },
      newTime: { kind: 'time', label: 'New time (optional)' },
    },
    resolve: (state, v) => {
      const needle = v.taskTitle.trim().toLowerCase()
      const cands = state.tasks.filter((t) => !t.done || t.recurrence)
      const exact = cands.filter((t) => t.title.toLowerCase() === needle)
      const partial = exact.length ? exact : cands.filter((t) => t.title.toLowerCase().includes(needle) || needle.includes(t.title.toLowerCase()))
      if (partial.length === 1) return { values: { taskId: partial[0].id, taskTitle: partial[0].title, newDate: v.newDate, newTime: v.newTime || '' }, errors: [], ambiguities: [] }
      if (partial.length > 1) return { values: null, errors: [], ambiguities: [{ field: 'taskTitle', options: partial.slice(0, 6).map((t) => ({ id: t.id, label: `${t.title} (${t.date || 'no date'})` })) }] }
      return { errors: [`I couldn't find a task called “${v.taskTitle}”.`], ambiguities: [] }
    },
  },
  'habit.reduce': {
    module: 'habits',
    label: 'Change a habit\'s frequency',
    fields: {
      habitName: { kind: 'string', label: 'Habit', required: true },
      freqType: { kind: 'enum', label: 'Frequency', values: ['daily', 'weekdays', 'weekly'] },
      days: { kind: 'intlist', label: 'Weekdays (0=Sun…6=Sat)' },
      timesPerWeek: { kind: 'int', label: 'Times per week', min: 1, max: 21 },
    },
    resolve: (state, v) => {
      const needle = v.habitName.trim().toLowerCase()
      const h = state.habits.find((x) => !x.archived && x.name.toLowerCase() === needle)
      if (!h) return { errors: [`I couldn't find a habit called “${v.habitName}”.`], ambiguities: [] }
      if (!v.freqType && !v.days && !v.timesPerWeek) return { errors: ['Tell me the new frequency (daily, chosen days, or times per week).'], ambiguities: [] }
      const values = { habitId: h.id, habitName: h.name }
      if (v.freqType) values.freqType = v.freqType
      if (v.days) values.days = v.days
      if (v.timesPerWeek) values.timesPerWeek = v.timesPerWeek
      return { values, errors: [], ambiguities: [] }
    },
  },
  'study.fitCheck': {
    module: 'study',
    label: 'Check whether deadlines fit a time window',
    fields: { withinDays: { kind: 'int', label: 'Window (days)', min: 1, max: 14 } },
    resolve: (state, v) => ({ values: { withinDays: v.withinDays || 3 }, errors: [], ambiguities: [] }),
  },
}

const weeklyOccurrences = (freq) => {
  if (!freq) return 7
  if (freq.type === 'weekdays') return (freq.days || []).length || 0
  if (freq.type === 'weekly') return Math.min(7, Number(freq.timesPerWeek) || 3)
  return 7
}

export function validateSimulation(raw, state, { moduleAccess = {}, today = todayISO() } = {}) {
  const base = { valid: false, kind: raw?.simulate || null, label: null, module: null, values: null, missing: [], errors: [], ambiguities: [], summary: '' }
  const spec = raw?.simulate ? SIM_FIELDS[raw.simulate] : null
  if (!spec) {
    base.errors.push(raw?.simulate ? `“${raw.simulate}” is not a simulation I can run.` : 'No simulation was requested.')
    return base
  }
  base.module = spec.module
  base.label = spec.label
  if (moduleAccess[spec.module] === false) {
    base.errors.push(`You've turned off assistant access to this area (${spec.module}).`)
    return base
  }
  const gate = validateArgs(spec.fields, raw.args || {})
  base.missing = gate.missing
  base.errors.push(...gate.errors)
  if (gate.errors.length || gate.missing.length) return base
  const resolved = spec.resolve(state, gate.values)
  base.values = resolved.values || null
  base.errors.push(...(resolved.errors || []))
  base.ambiguities = resolved.ambiguities || []
  if (base.errors.length || base.ambiguities.length || !base.values) return base
  base.valid = true
  return base
}

// Pure projection of a validated simulation. NEVER writes state.
export function runSimulation(sim, state, today = todayISO()) {
  const kind = sim.kind
  if (kind === 'wash.move') {
    const { newDate } = sim.values
    const last = lastWash(state.washes)
    const current = state.settings?.nextWashDate || null
    const interval = Number(state.settings?.washIntervalDays) || 3
    const changes = []
    const consequences = []
    const uncertainty = []
    if (current && current !== newDate) changes.push(`Next planned wash: ${current} → ${newDate}`)
    else if (!current) changes.push(`Next planned wash: not planned yet → ${newDate}`)
    if (last) {
      const gapDays = daysBetween(last.date, newDate)
      consequences.push(`${gapDays} day(s) after your last wash on ${last.date} (you usually plan ${interval})`)
      if (gapDays > interval) consequences.push(`${gapDays - interval} day(s) later than your usual interval — your scalp may feel oilier by then if that is how it usually behaves`)
      if (gapDays < interval) consequences.push(`${interval - gapDays} day(s) earlier than usual`)
    } else {
      uncertainty.push('No wash records yet, so there is nothing to compare against.')
    }
    const dayEvents = eventsForDay(state, newDate).filter((e) => e.type === 'task')
    consequences.push(`${dayEvents.length} task(s) already planned on ${newDate}${dayEvents.length ? ` (e.g. “${dayEvents[0].title}”)` : ''}`)
    return {
      kind, summary: `Move the next planned wash to ${newDate}`,
      changes, consequences, uncertainty,
      conflicts: [],
      mappedAction: { action: 'wash.schedule', args: { date: newDate } },
    }
  }

  if (kind === 'task.move') {
    const { taskId, taskTitle, newDate, newTime } = sim.values
    const task = state.tasks.find((t) => t.id === taskId)
    const changes = [`“${taskTitle}” date: ${task?.date || '—'} → ${newDate}${newTime ? `, time: ${task?.time || '—'} → ${newTime}` : ''}`]
    const conflicts = []
    const consequences = []
    const time = newTime || task?.time || ''
    const dur = Number(task?.durationMin) || 0
    if (time && dur > 0) {
      const s = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
      const e = s + dur
      for (const b of busyBlocks(state, newDate)) {
        if (b.title === taskTitle) continue
        if (s < b.end && b.start < e) {
          conflicts.push(`“${b.title}” ${minToHM(b.start)}–${minToHM(b.end)} overlaps the new ${time}–${minToHM(e)} slot`)
        }
      }
      if (!conflicts.length) {
        const slots = freeSlots(state, newDate, dur)
        if (slots.length) consequences.push(`No overlap with existing timed items; free windows that day include ${slots.slice(0, 2).map((x) => `${x.from}–${x.to}`).join(' and ')}`)
      }
    } else if (time && !dur) {
      consequences.push(`“${taskTitle}” has no estimated minutes, so overlap detection cannot check ${time} — add a duration to make this exact.`)
    }
    const dayEvents = eventsForDay(state, newDate).filter((e) => e.type === 'task')
    consequences.push(`${dayEvents.filter((e) => e.title !== taskTitle).length} other task(s) already planned on ${newDate}`)
    return {
      kind, summary: `Move “${taskTitle}” to ${newDate}${newTime ? ` at ${newTime}` : ''}`,
      changes, consequences, uncertainty: [], conflicts,
      mappedAction: { action: 'task.reschedule', args: { taskId, newDate, newTime: newTime || '' } },
    }
  }

  if (kind === 'habit.reduce') {
    const { habitId, freqType, days, timesPerWeek } = sim.values
    const habit = state.habits.find((h) => h.id === habitId)
    const before = weeklyOccurrences(habit?.freq)
    const after = weeklyOccurrences({ type: freqType || habit?.freq?.type || 'daily', days: days || (freqType === 'weekdays' ? habit?.freq?.days : undefined), timesPerWeek: timesPerWeek || habit?.freq?.timesPerWeek })
    const changes = [`“${habit.name}” weekly schedule: about ${before} day(s) → about ${after} day(s)`]
    const consequences = [
      'All existing check-ins and streaks stay exactly as they are — history is never deleted by this change',
      `${Math.max(0, before - after)} fewer reminder day(s) per week`,
      'A day is only "missed" if it is still scheduled, so fewer days means fewer miss days by design',
    ]
    return {
      kind, summary: `Change “${habit.name}” frequency`,
      changes, consequences, uncertainty: [], conflicts: [],
      mappedAction: {
        action: 'habit.update',
        args: { habitName: habit.name, ...(freqType ? { freqType } : {}), ...(days ? { days } : {}), ...(timesPerWeek ? { timesPerWeek } : {}) },
      },
    }
  }

  if (kind === 'study.fitCheck') {
    const { withinDays } = sim.values
    const to = addDays(today, withinDays)
    const items = (state.study?.items || []).filter((i) => !i.done && i.dueDate && compareISO(i.dueDate, today) >= 0 && compareISO(i.dueDate, to) <= 0)
    const totalMin = items.reduce((n, i) => n + (Number(i.estMinutes) || 30), 0)
    const cap = measuredStudyCapacity(state, today)
    const capacity = cap ? cap.perActiveDayMinutes * withinDays : null
    const changes = []
    const consequences = []
    const uncertainty = []
    if (!items.length) {
      return {
        kind, summary: `Nothing is due in the next ${withinDays} day(s)`,
        changes: [], consequences: ['There is nothing to fit — the window is clear.'], uncertainty: [], conflicts: [], mappedAction: null,
      }
    }
    changes.push(`${items.length} item(s) due in the next ${withinDays} day(s), about ${totalMin} minute(s) of work total`)
    consequences.push(...items.slice(0, 8).map((i) => `“${i.title}”${i.estMinutes ? ` (~${i.estMinutes} min)` : ' (no estimate — counted as 30)'} due ${i.dueDate}`))
    let verdict
    if (capacity === null) {
      verdict = 'unknown'
      uncertainty.push(`You have no logged focus sessions yet, so I cannot estimate your realistic study time per day. Tell me how many minutes you can realistically give each day and I can check the fit properly.`)
    } else {
      verdict = totalMin <= capacity * 0.8 ? 'fits' : totalMin <= capacity * 1.1 ? 'tight' : 'does_not_fit'
      consequences.push(
        `Your logged sessions suggest about ${cap.perActiveDayMinutes} min on a study day (${cap.daysWithSessions} recorded day(s) in ${cap.windowDays} days) → roughly ${capacity} min across ${withinDays} day(s)`,
      )
      if (verdict === 'fits') consequences.push('The work fits your recent study pattern with room to spare.')
      if (verdict === 'tight') consequences.push('It fits, but with little margin — one interrupted evening would change that.')
      if (verdict === 'does_not_fit') uncertainty.push(`This is ${totalMin - capacity} minute(s) more than your recent pattern suggests — something needs to give: a later date, shorter blocks, or more time per day.`)
    }
    return {
      kind, summary: `Can ${items.length} item(s) fit into ${withinDays} day(s)?`,
      changes, consequences, uncertainty, conflicts: [], estimate: { totalMin, capacity, verdict }, mappedAction: null,
    }
  }

  return { kind, summary: 'Unknown simulation', changes: [], consequences: [], uncertainty: ['Nothing was simulated.'], conflicts: [], mappedAction: null }
}
