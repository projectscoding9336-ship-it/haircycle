import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  daySchedule, dayProgress, progressMessage, scheduleConflicts,
  recentlyCompleted, upcomingDeadlines, nextWash,
} from '../src/lib/today.js'
import { defaultWidgets, mergeWidgets } from '../src/lib/model.js'

const TODAY = '2026-05-04' // Monday

const baseState = () => ({
  settings: { washIntervalDays: 3, nextWashDate: null, reminders: {} },
  washes: [],
  routines: [],
  tasks: [],
  habits: [],
  goals: [],
  journals: [],
  products: [],
  study: { subjects: [], items: [], sessions: [] },
})

const task = (over = {}) => ({
  id: 't1', title: 'Maths homework', date: TODAY, time: '', durationMin: null,
  done: false, priority: 'normal', notes: '', category: '', recurrence: null, ...over,
})

test('daySchedule is chronological and keeps untimed items last', () => {
  const s = baseState()
  s.tasks = [
    task({ id: 'late', title: 'Evening call', time: '19:30' }),
    task({ id: 'early', title: 'Morning stretch', time: '07:00' }),
    task({ id: 'notime', title: 'Anytime task', time: '' }),
  ]
  const { items, timed, untimed } = daySchedule(s, TODAY)
  assert.equal(timed, 2)
  assert.equal(untimed, 1)
  assert.deepEqual(items.slice(0, 2).map((i) => i.title), ['Morning stretch', 'Evening call'])
  assert.equal(items[2].title, 'Anytime task')
})

test('daySchedule marks completion from the real occurrence status', () => {
  const s = baseState()
  s.tasks = [
    task({ id: 'a', title: 'Finished task', time: '09:00', done: true }),
    task({ id: 'b', title: 'Open task', time: '10:00' }),
  ]
  const { items } = daySchedule(s, TODAY)
  assert.equal(items.find((i) => i.title === 'Finished task').done, true)
  assert.equal(items.find((i) => i.title === 'Open task').done, false)
})

test('daySchedule includes habits and study items, skips completed routine steps', () => {
  const s = baseState()
  s.habits = [{
    id: 'h1', name: 'Read', freq: { type: 'daily' }, goal: 0,
    checkins: { [TODAY]: true }, archived: false, paused: false, reminder: { on: true, time: '21:00' },
  }]
  s.routines = [{
    id: 'r1', name: 'Morning skincare', category: 'skin-am', icon: '🌤️',
    steps: [{ id: 's1', title: 'Cleanse', time: '07:30', done: { [TODAY]: true }, skipped: {}, reminder: false, durationMin: null, frequency: '' }],
  }]
  s.study.items = [{ id: 'si1', title: 'Revise algebra', dueDate: TODAY, done: false, estMinutes: 45, subject: 'Maths' }]
  const { items } = daySchedule(s, TODAY)
  const habit = items.find((i) => i.kind === 'habit')
  const step = items.find((i) => i.kind === 'routine-step')
  const study = items.find((i) => i.kind === 'study')
  // Completed steps are excluded from today's to-do schedule
  assert.equal(step, undefined)
  assert.equal(habit.done, true)
  assert.equal(habit.moduleId, 'habits')
  assert.equal(study.detail, 'Maths')
  assert.equal(study.durationMin, 45)
})

test('dayProgress counts only real records and reports 0% on an empty day', () => {
  const empty = dayProgress(baseState(), TODAY)
  assert.deepEqual([empty.done, empty.total, empty.pct], [0, 0, 0])

  const s = baseState()
  // Non-recurring tasks store `done` as a boolean (see actions.toggleTaskDone).
  s.tasks = [
    task({ id: 'a', title: 'A', done: true }),
    task({ id: 'b', title: 'B' }),
  ]
  const p = dayProgress(s, TODAY)
  assert.deepEqual([p.done, p.total, p.pct, p.remaining], [1, 2, 50, 1])
})

test('progressMessage never shames and adapts to state', () => {
  assert.equal(progressMessage({ done: 0, total: 0, remaining: 0 }), 'Nothing scheduled — a free day is a valid plan.')
  assert.match(progressMessage({ done: 0, total: 3, remaining: 3 }), /gentle start/)
  assert.match(progressMessage({ done: 1, total: 4, remaining: 3 }), /one at a time/)
  assert.match(progressMessage({ done: 3, total: 4, remaining: 1 }), /halfway/)
  assert.match(progressMessage({ done: 2, total: 2, remaining: 0 }), /Enjoy the rest/)
  // no shame words anywhere
  for (const args of [{ done: 0, total: 5, remaining: 5 }, { done: 1, total: 5, remaining: 4 }]) {
    assert.doesNotMatch(progressMessage(args), /lazy|failed|wasting|behind/i)
  }
})

test('scheduleConflicts detects overlapping timed blocks only', () => {
  const s = baseState()
  s.tasks = [
    task({ id: 'a', title: 'Tutoring', time: '16:00', durationMin: 60 }),
    task({ id: 'b', title: 'Call grandma', time: '16:30', durationMin: 30 }), // overlaps
    task({ id: 'c', title: 'Gym', time: '18:00', durationMin: 45 }), // no overlap
    task({ id: 'd', title: 'No duration', time: '16:15' }), // untimed length: never conflicts
  ]
  const conflicts = scheduleConflicts(s, TODAY)
  assert.equal(conflicts.length, 1)
  assert.equal(conflicts[0].a.title, 'Tutoring')
  assert.equal(conflicts[0].b.title, 'Call grandma')
  assert.equal(conflicts[0].overlapMin, 30)
})

test('scheduleConflicts returns [] for an empty day', () => {
  assert.deepEqual(scheduleConflicts(baseState(), TODAY), [])
})

test('recentlyCompleted reports real completions newest first, capped', () => {
  const s = baseState()
  s.tasks = [
    task({ id: 'a', title: 'Done today', done: true, doneAt: TODAY }),
    task({ id: 'b', title: 'Done yesterday', date: '2026-05-03', done: true, doneAt: '2026-05-03' }),
    task({ id: 'c', title: 'Still open' }),
  ]
  s.washes = [{ id: 'w1', date: TODAY, scalpType: 'Oily' }]
  const list = recentlyCompleted(s, TODAY, 2)
  assert.equal(list[0].title, 'Done today')
  assert.ok(list.some((i) => i.title === 'Oily scalp wash'))
  assert.ok(list.some((i) => i.title === 'Done yesterday'))
  assert.ok(!list.some((i) => i.title === 'Still open'))
})

test('upcomingDeadlines includes study and goal dates inside the window only', () => {
  const s = baseState()
  s.study.items = [
    { id: 'si1', title: 'Within week', dueDate: '2026-05-08', done: false },
    { id: 'si2', title: 'Far away', dueDate: '2026-09-01', done: false },
    { id: 'si3', title: 'Already done', dueDate: '2026-05-05', done: true },
    { id: 'si4', title: 'Yesterday', dueDate: '2026-05-03', done: false },
  ]
  s.goals = [{ id: 'g1', title: 'Finish chapter', targetDate: '2026-05-10', done: false }]
  const dl = upcomingDeadlines(s, TODAY, 14)
  assert.deepEqual(dl.map((d) => d.title), ['Within week', 'Finish chapter'])
})

test('nextWash surfaces the planned date and overdue state without inventing one', () => {
  assert.equal(nextWash(baseState(), TODAY), null)
  assert.deepEqual(nextWash({ ...baseState(), settings: { nextWashDate: '2026-05-06' } }, TODAY), { date: '2026-05-06', overdue: false })
  assert.deepEqual(nextWash({ ...baseState(), settings: { nextWashDate: '2026-05-01' } }, TODAY), { date: '2026-05-01', overdue: true })
})

test('mergeWidgets: new users get defaults, existing users keep choices, legacy ids dropped', () => {
  // No saved list (brand new user) → defaults
  assert.deepEqual(mergeWidgets(undefined), defaultWidgets())

  // Existing user: keeps off widgets off, gains newly added widgets (default on),
  // and a legacy widget id that no longer exists is dropped, not resurrected.
  const saved = [
    { id: 'greeting', on: true },
    { id: 'today', on: true }, // legacy id, removed in the Smart Today upgrade
    { id: 'weekly', on: false },
  ]
  const merged = mergeWidgets(saved)
  const byId = Object.fromEntries(merged.map((w) => [w.id, w.on]))
  assert.equal(byId.weekly, false) // preserved off
  assert.equal(byId.progress, true) // new widget added, default on
  assert.equal(byId.schedule, true) // new widget added, default on
  assert.equal('today' in byId, false) // legacy id dropped
  // Membership and order match current defaults exactly
  assert.deepEqual(merged.map((w) => w.id), defaultWidgets().map((w) => w.id))
})

test('simulation safety: schedule computations do not mutate state', () => {
  const s = baseState()
  s.tasks = [task({ id: 'a', time: '10:00', durationMin: 30 })]
  const snapshot = JSON.stringify(s)
  daySchedule(s, TODAY)
  dayProgress(s, TODAY)
  scheduleConflicts(s, TODAY)
  recentlyCompleted(s, TODAY)
  upcomingDeadlines(s, TODAY)
  nextWash(s, TODAY)
  assert.equal(JSON.stringify(s), snapshot)
})
