import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expandTaskOccurrences, occurrencesForDay, recurRepeatsOn } from '../src/lib/recurrence.js'

// 2026-01-01 is a Thursday.
test('daily recurrence with interval', () => {
  const rec = { freq: 'daily', interval: 2 }
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-01'), true)
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-02'), false)
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-03'), true)
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2025-12-31'), false) // before origin
})

test('until cutoff stops recurrence', () => {
  const rec = { freq: 'daily', interval: 1, until: '2026-01-03' }
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-03'), true)
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-04'), false)
})

test('weekly recurrence on origin weekday', () => {
  const rec = { freq: 'weekly', interval: 1, days: [] }
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-08'), true) // Thursday
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-09'), false) // Friday
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2025-12-25'), false)
})

test('weekly with chosen days (Mon & Wed)', () => {
  const rec = { freq: 'weekly', interval: 1, days: [1, 3] }
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-05'), true) // Monday
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-07'), true) // Wednesday
  assert.equal(recurRepeatsOn(rec, '2026-01-01', '2026-01-06'), false) // Tuesday
})

test('monthly recurrence clamps to the last day of shorter months', () => {
  const rec = { freq: 'monthly', interval: 1 }
  assert.equal(recurRepeatsOn(rec, '2026-01-31', '2026-02-28'), true)
  assert.equal(recurRepeatsOn(rec, '2026-01-31', '2026-02-27'), false)
  assert.equal(recurRepeatsOn(rec, '2026-01-31', '2026-03-31'), true)
  assert.equal(recurRepeatsOn(rec, '2026-01-31', '2026-04-30'), true)
})

test('expandTaskOccurrences: one-off task appears only on its date', () => {
  const task = { id: 't1', title: 'Dentist', date: '2026-02-10', done: false, exceptions: {} }
  assert.equal(expandTaskOccurrences(task, '2026-02-01', '2026-02-28').length, 1)
  assert.equal(expandTaskOccurrences(task, '2026-03-01', '2026-03-31').length, 0)
})

test('expandTaskOccurrences: no duplicates, exceptions honored', () => {
  const task = {
    id: 't2',
    title: 'Water plants',
    date: '2026-01-01',
    done: false,
    recurrence: { freq: 'weekly', interval: 1, days: [4] }, // Thursdays
    exceptions: {
      '2026-01-08': { done: true },
      '2026-01-15': { deleted: true },
    },
  }
  const occ = expandTaskOccurrences(task, '2026-01-01', '2026-01-29')
  assert.deepEqual(occ.map((o) => o.date), ['2026-01-01', '2026-01-08', '2026-01-22', '2026-01-29'])
  assert.equal(occ.find((o) => o.date === '2026-01-08').done, true)
  assert.equal(occ.find((o) => o.date === '2026-01-01').done, false)
  // no duplicate dates
  assert.equal(new Set(occ.map((o) => o.date)).size, occ.length)
})

test('occurrencesForDay returns the right occurrence', () => {
  const state = {
    tasks: [
      { id: 'a', title: 'Daily', date: '2026-01-01', done: false, recurrence: { freq: 'daily', interval: 1 }, exceptions: {} },
      { id: 'b', title: 'Once', date: '2026-01-20', done: false, exceptions: {} },
    ],
  }
  const day = occurrencesForDay(state.tasks, '2026-01-20')
  assert.equal(day.length, 2)
  const other = occurrencesForDay(state.tasks, '2026-01-21')
  assert.equal(other.length, 1)
  assert.equal(other[0].task.id, 'a')
})

test('month-boundary expansion does not shift dates', () => {
  const task = {
    id: 't3',
    title: 'Pay rent',
    date: '2026-01-31',
    done: false,
    recurrence: { freq: 'monthly', interval: 1 },
    exceptions: {},
  }
  const occ = expandTaskOccurrences(task, '2026-01-01', '2026-04-30')
  assert.deepEqual(occ.map((o) => o.date), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
})
