// Reminders Centre: only real, user-configured sources are shown.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { configuredReminders } from '../src/lib/reminders.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-11-26'

test('no configured sources means an honest empty list', () => {
  const s = defaultState()
  s.settings.reminders.sunscreen = false // sunscreen starts on by default
  assert.deepEqual(configuredReminders(s, TODAY), [])
})

test('configured reminders come only from real settings and records', () => {
  const s = defaultState()
  s.settings.nextWashDate = addDays(TODAY, 1)
  s.routines = [{ id: 'r1', name: 'Wash day', category: 'wash', steps: [
    { id: 's1', title: 'Rinse', time: '09:00', reminder: true, done: {}, skipped: {} },
    { id: 's2', title: 'Condition', time: '', reminder: false, done: {}, skipped: {} },
  ] }]
  s.habits = [{ id: 'h1', name: 'Meditate', freq: { type: 'daily' }, reminder: { on: true, time: '20:30' } }]
  s.study.items = [{ id: 'i1', title: 'Exam prep', dueDate: addDays(TODAY, 2), done: false }]
  s.settings.reminders.sunscreen = true
  s.settings.reminders.sunscreenTime = '08:15'

  const list = configuredReminders(s, TODAY)
  assert.equal(list.length, 5)
  assert.ok(list.some((x) => x.kind === 'wash' && x.route === 'hair'))
  assert.ok(list.some((x) => x.kind === 'routine' && x.time === '09:00' && x.route === 'hair'))
  assert.ok(list.some((x) => x.kind === 'habit' && x.time === '20:30' && x.route === 'habits'))
  assert.ok(list.some((x) => x.kind === 'study' && x.route === 'study'))
  assert.ok(list.some((x) => x.kind === 'skincare' && x.time === '08:15'))
})

test('paused habits are shown with a clear note, never hidden silently', () => {
  const s = defaultState()
  s.settings.reminders.sunscreen = false
  s.habits = [{ id: 'h1', name: 'Paused habit', paused: true, reminder: { on: true } }]
  const list = configuredReminders(s, TODAY)
  assert.equal(list.length, 1)
  assert.match(list[0].detail, /Paused/)
})

test('configuredReminders does not mutate state', () => {
  const s = defaultState()
  s.habits = [{ id: 'h1', name: 'Meditate', reminder: { on: true } }]
  const before = JSON.stringify(s)
  configuredReminders(s, TODAY)
  assert.equal(JSON.stringify(s), before)
})
