import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayBadges, eventConflicts, eventsForDay, moduleOn } from '../src/lib/events.js'

const TODAY = '2026-05-04'

const baseState = () => ({
  settings: {
    washIntervalDays: 3,
    nextWashDate: null,
    modules: { skincare: true, study: true, habits: true, goals: true },
  },
  washes: [],
  routines: [],
  tasks: [],
  habits: [],
  goals: [],
  journals: [],
  products: [],
  study: { subjects: [], items: [], sessions: [] },
})

test('moduleOn treats a missing key as enabled (forward compatibility)', () => {
  assert.equal(moduleOn({ settings: {} }, 'study'), true)
  assert.equal(moduleOn({ settings: { modules: {} } }, 'study'), true)
  assert.equal(moduleOn({ settings: { modules: { study: false } } }, 'study'), false)
  assert.equal(moduleOn({ settings: { modules: { study: true } } }, 'study'), true)
})

test('planned wash appears only when no completed wash exists that day', () => {
  const s = baseState()
  s.settings.nextWashDate = TODAY
  const withPlanned = eventsForDay(s, TODAY)
  assert.equal(withPlanned.length, 1)
  assert.equal(withPlanned[0].planned, true)

  s.washes = [{ id: 'w1', date: TODAY, scalpType: 'Dry' }]
  const afterWash = eventsForDay(s, TODAY)
  assert.equal(afterWash.filter((e) => e.type === 'wash').length, 1)
  assert.equal(afterWash.find((e) => e.type === 'wash').planned, undefined)
})

test('goal target dates show up as events with a due marker', () => {
  const s = baseState()
  s.goals = [
    { id: 'g1', title: 'Finish chapter 4', targetDate: TODAY, done: false },
    { id: 'g2', title: 'Old goal', targetDate: '2026-04-01', done: false },
  ]
  const evts = eventsForDay(s, TODAY)
  const goal = evts.find((e) => e.type === 'goal')
  assert.ok(goal, 'goal event present on its target date')
  assert.equal(goal.title, 'Finish chapter 4')
  assert.equal(evts.filter((e) => e.type === 'goal').length, 1, 'other dates not affected')
})

test('logged study sessions appear with real time and duration', () => {
  const s = baseState()
  s.study.subjects = [{ id: 'sub1', name: 'Maths', color: 'lavender' }]
  s.study.sessions = [{ id: 'sess1', subjectId: 'sub1', date: TODAY, start: '18:00', minutes: 45, note: 'Algebra' }]
  const evts = eventsForDay(s, TODAY)
  const sess = evts.find((e) => e.type === 'session')
  assert.ok(sess, 'session appears on its logged date')
  assert.equal(sess.title, 'Maths — study session')
  assert.equal(sess.time, '18:00')
  assert.equal(sess.minutes, 45)
  const b = dayBadges(evts)
  assert.equal(b.session, 1)
  assert.equal(b.sessionMin, 45)
})

test('disabled modules are never retrieved — study, habits and goals', () => {
  const s = baseState()
  s.settings.modules = { skincare: true, study: false, habits: false, goals: false }
  s.study.items = [{ id: 'i1', title: 'Essay', dueDate: TODAY, done: false }]
  s.study.sessions = [{ id: 'sess1', date: TODAY, start: '10:00', minutes: 30 }]
  s.habits = [{ id: 'h1', name: 'Read', freq: { type: 'daily' }, archived: false, paused: false, checkins: {} }]
  s.goals = [{ id: 'g1', title: 'Goal', targetDate: TODAY, done: false }]
  s.tasks = [{ id: 't1', title: 'Open task', date: TODAY, time: '', done: false, recurrence: null }]

  const evts = eventsForDay(s, TODAY)
  assert.equal(evts.filter((e) => e.type === 'study').length, 0)
  assert.equal(evts.filter((e) => e.type === 'session').length, 0)
  assert.equal(evts.filter((e) => e.type === 'habit').length, 0)
  assert.equal(evts.filter((e) => e.type === 'goal').length, 0)
  assert.equal(evts.filter((e) => e.type === 'task').length, 1, 'core task events still shown')
})

test('skincare routines hide with the skincare module, hair routines do not', () => {
  const s = baseState()
  // A wash routine only applies on the planned-wash date (see stats.routineAppliesOn)
  s.settings.nextWashDate = TODAY
  const step = (title) => ({ id: title, title, time: '', done: {}, skipped: {}, reminder: false, durationMin: null, frequency: '' })
  s.routines = [
    { id: 'r1', name: 'Wash day', category: 'wash', icon: '💧', steps: [step('a')] },
    { id: 'r2', name: 'Morning skincare', category: 'skin-am', icon: '🌤️', steps: [step('b')] },
  ]
  const all = eventsForDay(s, TODAY).filter((e) => e.type === 'routine')
  assert.deepEqual(all.map((e) => e.title).sort(), ['Morning skincare', 'Wash day'])

  s.settings.modules.skincare = false
  const gated = eventsForDay(s, TODAY).filter((e) => e.type === 'routine')
  assert.deepEqual(gated.map((e) => e.title), ['Wash day'])
})

test('eventConflicts flags overlapping timed blocks only', () => {
  const s = baseState()
  s.tasks = [
    { id: 't1', title: 'Tutoring', date: TODAY, time: '16:00', durationMin: 60, done: false, recurrence: null },
    { id: 't2', title: 'Call', date: TODAY, time: '16:30', durationMin: 30, done: false, recurrence: null },
    { id: 't3', title: 'Gym', date: TODAY, time: '18:00', durationMin: 45, done: false, recurrence: null },
    { id: 't4', title: 'No duration', date: TODAY, time: '16:15', done: false, recurrence: null },
  ]
  s.study.sessions = [{ id: 'sess1', date: TODAY, start: '18:15', minutes: 30 }] // overlaps gym
  const conflicts = eventConflicts(eventsForDay(s, TODAY))
  assert.equal(conflicts.length, 2)
  const pairs = conflicts.map((c) => `${c.a.title}|${c.b.title}`).sort()
  assert.deepEqual(pairs, ['Gym|Study session', 'Tutoring|Call'])
  assert.ok(conflicts.every((c) => c.overlapMin > 0))
})

test('eventConflicts: no time or no duration never conflicts', () => {
  const s = baseState()
  s.tasks = [
    { id: 't1', title: 'A', date: TODAY, time: '10:00', done: false, recurrence: null }, // no duration
    { id: 't2', title: 'B', date: TODAY, time: '10:30', durationMin: 30, done: false, recurrence: null },
  ]
  assert.deepEqual(eventConflicts(eventsForDay(s, TODAY)), [])
})

test('dayBadges counts are accurate and never double-count the planned wash', () => {
  const s = baseState()
  s.settings.nextWashDate = TODAY
  s.washes = [{ id: 'w1', date: TODAY }]
  s.tasks = [
    { id: 't1', title: 'Done', date: TODAY, done: true, recurrence: null },
    { id: 't2', title: 'Open', date: TODAY, done: false, recurrence: null },
  ]
  const b = dayBadges(eventsForDay(s, TODAY))
  assert.equal(b.wash, 1)
  assert.equal(b.planned, false)
  assert.equal(b.task, 2)
  assert.equal(b.taskDone, 1)
})
