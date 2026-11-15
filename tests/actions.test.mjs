import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../src/lib/actions.js'
import { defaultState } from '../src/lib/model.js'

const fresh = () => defaultState()

test('addWash recomputes the next planned date from the interval', () => {
  let s = fresh()
  s = A.setSetting(s, { washIntervalDays: 4 })
  s = A.addWash(s, { id: 'w1', date: '2026-03-01' })
  assert.equal(s.settings.nextWashDate, '2026-03-05')
  s = A.addWash(s, { id: 'w2', date: '2026-03-10' })
  assert.equal(s.settings.nextWashDate, '2026-03-14')
})

test('multiple washes on one date are allowed and the latest recalculates', () => {
  let s = fresh()
  s = A.addWash(s, { id: 'w1', date: '2026-03-01' })
  s = A.addWash(s, { id: 'w2', date: '2026-03-01' })
  assert.equal(s.washes.length, 2)
  assert.equal(s.settings.nextWashDate, '2026-03-04')
})

test('deleteWash recalculates or clears the planned date', () => {
  let s = fresh()
  s = A.addWash(s, { id: 'w1', date: '2026-03-01' })
  s = A.addWash(s, { id: 'w2', date: '2026-03-05' })
  s = A.deleteWash(s, 'w2')
  assert.equal(s.settings.nextWashDate, '2026-03-04')
  s = A.deleteWash(s, 'w1')
  assert.equal(s.settings.nextWashDate, null)
})

test('updateWash keeps records consistent', () => {
  let s = fresh()
  s = A.addWash(s, { id: 'w1', date: '2026-03-01', notes: 'a' })
  s = A.updateWash(s, { id: 'w1', date: '2026-03-02', notes: 'b' })
  assert.equal(s.washes[0].date, '2026-03-02')
  assert.equal(s.washes[0].notes, 'b')
  assert.equal(s.settings.nextWashDate, '2026-03-05')
})

test('deleting a product unlinks it from washes and routine steps', () => {
  let s = fresh()
  const defaults = s.products.length // fresh state ships with default products
  s = A.addProduct(s, { id: 'p1', name: 'Shampoo', category: 'shampoo', status: 'active' })
  s = A.addWash(s, { id: 'w1', date: '2026-03-01', productsUsed: ['p1'], oilProductId: 'p1' })
  s = A.addRoutine(s, { id: 'r1', name: 'Custom', category: 'custom', steps: [] })
  s = A.addStep(s, 'r1', { title: 'Shampoo', productId: 'p1' })
  s = A.deleteProduct(s, 'p1')
  assert.equal(s.products.find((p) => p.id === 'p1'), undefined)
  assert.equal(s.products.length, defaults)
  assert.deepEqual(s.washes[0].productsUsed, [])
  assert.equal(s.washes[0].oilProductId, null)
  assert.equal(s.routines.find((r) => r.id === 'r1').steps[0].productId, null)
})

test('product pause/resume keeps history', () => {
  let s = fresh()
  s = A.addProduct(s, { id: 'p1', name: 'X', category: 'shampoo' })
  const get = () => s.products.find((p) => p.id === 'p1')
  s = A.updateProduct(s, { id: 'p1', status: 'paused' })
  assert.equal(get().status, 'paused')
  s = A.updateProduct(s, { id: 'p1', status: 'active' })
  assert.equal(get().status, 'active')
})

test('routine step completion and skip behave correctly', () => {
  let s = fresh()
  s = A.addRoutine(s, { id: 'r1', name: 'Evening', category: 'evening', steps: [] })
  s = A.addStep(s, 'r1', { id: 'st1', title: 'Cleanse' })
  const step = () => s.routines.find((r) => r.id === 'r1').steps.find((x) => x.id === 'st1')
  s = A.toggleStepDone(s, 'r1', 'st1', '2026-03-10')
  assert.equal(step().done['2026-03-10'], true)
  s = A.toggleStepSkipped(s, 'r1', 'st1', '2026-03-10')
  assert.equal(step().skipped['2026-03-10'], true)
  assert.equal(step().done['2026-03-10'], undefined) // skip clears done
  s = A.toggleStepSkipped(s, 'r1', 'st1', '2026-03-10')
  assert.equal(step().skipped['2026-03-10'], undefined)
})

test('reorder steps respects boundaries', () => {
  let s = fresh()
  s = A.addRoutine(s, { id: 'r1', name: 'R', category: 'custom', steps: [] })
  s = A.addStep(s, 'r1', { id: 'a', title: 'A' })
  s = A.addStep(s, 'r1', { id: 'b', title: 'B' })
  const titles = () => s.routines.find((r) => r.id === 'r1').steps.map((x) => x.title)
  s = A.moveStep(s, 'r1', 'b', -1)
  assert.deepEqual(titles(), ['B', 'A'])
  s = A.moveStep(s, 'r1', 'b', -1) // already first: no-op
  assert.deepEqual(titles(), ['B', 'A'])
  s = A.moveStep(s, 'r1', 'a', 1) // already last: no-op
  assert.deepEqual(titles(), ['B', 'A'])
})

test('task completion: one-off vs recurring occurrence', () => {
  let s = fresh()
  s = A.addTask(s, { id: 't1', title: 'One', date: '2026-03-10' })
  s = A.toggleTaskDone(s, 't1', '2026-03-10')
  assert.equal(s.tasks[0].done, true)
  s = A.toggleTaskDone(s, 't1', '2026-03-10')
  assert.equal(s.tasks[0].done, false)

  s = A.addTask(s, { id: 't2', title: 'Repeat', date: '2026-03-01', recurrence: { freq: 'daily', interval: 1 } })
  s = A.toggleTaskDone(s, 't2', '2026-03-05')
  assert.equal(s.tasks.find((t) => t.id === 't2').exceptions['2026-03-05'].done, true)
})

test('deleting one occurrence of a series keeps the series', () => {
  let s = fresh()
  s = A.addTask(s, { id: 't1', title: 'Series', date: '2026-03-01', recurrence: { freq: 'daily', interval: 1 } })
  s = A.deleteOccurrence(s, 't1', '2026-03-05')
  assert.equal(s.tasks.length, 1)
  assert.equal(s.tasks[0].exceptions['2026-03-05'].deleted, true)
  s = A.deleteTask(s, 't1')
  assert.equal(s.tasks.length, 0)
})

test('detaching an occurrence: exactly one new standalone task, original date removed', () => {
  let s = fresh()
  s = A.addTask(s, { id: 't1', title: 'Series', date: '2026-03-01', recurrence: { freq: 'daily', interval: 1 } })
  s = A.detachOccurrence(s, 't1', '2026-03-05', { title: 'Moved one', date: '2026-03-06' })
  const original = s.tasks.find((t) => t.id === 't1')
  const copy = s.tasks.find((t) => t.detachedFrom === 't1')
  assert.ok(original.exceptions['2026-03-05'].deleted)
  assert.equal(copy.title, 'Moved one')
  assert.equal(copy.date, '2026-03-06')
  assert.equal(copy.recurrence, null)
})

test('habit check-ins increment, clamp at 0, and never invent data', () => {
  let s = fresh()
  s = A.addHabit(s, { id: 'h1', name: 'Water', goal: 3 })
  s = A.incrementHabitCheckin(s, 'h1', '2026-03-10', 1)
  s = A.incrementHabitCheckin(s, 'h1', '2026-03-10', 1)
  assert.equal(s.habits[0].checkins['2026-03-10'], 2)
  s = A.incrementHabitCheckin(s, 'h1', '2026-03-10', -5)
  assert.equal(s.habits[0].checkins['2026-03-10'], undefined) // 0 removes the entry
  assert.deepEqual(s.habits[0].checkins, {})
})

test('deleting a habit unlinks goals but keeps the goal itself', () => {
  let s = fresh()
  s = A.addHabit(s, { id: 'h1', name: 'Read' })
  s = A.addGoal(s, { id: 'g1', title: 'Finish 12 books', habitId: 'h1' })
  s = A.deleteHabit(s, 'h1')
  assert.equal(s.goals.length, 1)
  assert.equal(s.goals[0].habitId, null)
})

test('deleting a subject scrubs item and session references', () => {
  let s = fresh()
  s = A.addSubject(s, { id: 's1', name: 'Maths' })
  s = A.addStudyItem(s, { id: 'i1', title: 'Ch4', subjectId: 's1' })
  s = A.addSession(s, { subjectId: 's1', date: '2026-03-10', minutes: 30 })
  s = A.deleteSubject(s, 's1')
  assert.equal(s.study.items[0].subjectId, '')
  assert.equal(s.study.sessions[0].subjectId, '')
})

test('updateSession edits a session in place without touching the rest', () => {
  let s = fresh()
  s = A.addSession(s, { id: 'sess1', date: '2026-03-10', minutes: 30, note: 'Ch4' })
  s = A.addSession(s, { id: 'sess2', date: '2026-03-11', minutes: 15, note: '' })
  s = A.updateSession(s, { id: 'sess1', date: '2026-03-12', minutes: 45, note: 'Ch5' })
  assert.equal(s.study.sessions.length, 2)
  const edited = s.study.sessions.find((x) => x.id === 'sess1')
  assert.equal(edited.date, '2026-03-12')
  assert.equal(edited.minutes, 45)
  assert.equal(edited.note, 'Ch5')
  const other = s.study.sessions.find((x) => x.id === 'sess2')
  assert.equal(other.date, '2026-03-11') // untouched
  assert.equal(other.minutes, 15)
})

test('suggestions can be dismissed and restored', () => {
  let s = fresh()
  s = A.dismissSuggestion(s, 'itch-persistent')
  s = A.dismissSuggestion(s, 'itch-persistent')
  assert.deepEqual(s.suggestionsDismissed, ['itch-persistent'])
  s = A.resetSuggestions(s)
  assert.deepEqual(s.suggestionsDismissed, [])
})

test('widget layout can be toggled and reordered safely', () => {
  let s = fresh()
  const [first, second] = s.settings.widgets.map((w) => w.id)
  s = A.moveWidget(s, second, -1)
  assert.equal(s.settings.widgets[0].id, second)
  s = A.moveWidget(s, first, -1) // already lower boundary relative position: no-op
  s = A.setWidgetOn(s, first, false)
  assert.equal(s.settings.widgets.find((w) => w.id === first).on, false)
  s = A.resetWidgets(s)
  assert.equal(s.settings.widgets[0].id, first)
  assert.equal(s.settings.widgets[0].on, true)
})
