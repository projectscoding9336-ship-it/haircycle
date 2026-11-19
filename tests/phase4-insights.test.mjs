// Phase 4: local-only insights are honest, computed and non-mutating.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildInsights } from '../src/lib/insights.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-11-19'

test('empty journal produces honest zero/null values, no invented numbers', () => {
  const d = buildInsights(defaultState(), TODAY)
  assert.equal(d.hair.total, 0)
  assert.equal(d.hair.lastDate, null)
  assert.equal(d.hair.avgGapDays, null, 'one or zero washes cannot yield an average')
  assert.equal(d.habits.active, 0)
  assert.deepEqual(d.habits.byHabit, [])
  assert.equal(d.study.minutes30, 0)
  assert.equal(d.journal.total, 0)
})

test('insights reflect real records across all modules', () => {
  const s = defaultState()
  s.washes = [
    { id: 'w1', date: addDays(TODAY, -10) },
    { id: 'w2', date: addDays(TODAY, -5) },
    { id: 'w3', date: TODAY },
  ]
  s.habits = [{
    id: 'h1', title: 'Meditate', freq: { type: 'daily' },
    checkins: { [TODAY]: true, [addDays(TODAY, -1)]: true, [addDays(TODAY, -2)]: true },
  }]
  s.study.items = [
    { id: 'i1', title: 'Chapter 1', done: true, dueDate: addDays(TODAY, 2) },
    { id: 'i2', title: 'Chapter 2', done: false, dueDate: addDays(TODAY, 5) },
  ]
  s.study.sessions = [
    { id: 's1', date: TODAY, minutes: 90 },
    { id: 's2', date: addDays(TODAY, -40), minutes: 600 }, // outside 30-day window
  ]
  s.goals = [
    { id: 'g1', title: 'Goal done', done: true, targetDate: TODAY },
    { id: 'g2', title: 'Goal soon', done: false, targetDate: addDays(TODAY, 3) },
  ]
  s.journals = [{ id: 'j1', createdAt: TODAY }]

  const d = buildInsights(s, TODAY)
  assert.equal(d.hair.total, 3)
  assert.equal(d.hair.lastDate, TODAY)
  assert.equal(d.hair.last30, 3)
  assert.equal(d.hair.avgGapDays, 5)
  assert.equal(d.habits.active, 1)
  assert.equal(d.habits.bestStreak, 3)
  assert.equal(d.habits.byHabit[0].rate, 10, '3 of 30 scheduled days')
  assert.equal(d.study.doneItems, 1)
  assert.equal(d.study.sessions, 2)
  assert.equal(d.study.minutes30, 90, 'old session excluded')
  assert.equal(d.study.minutesLabel, '1h 30m')
  assert.equal(d.goals.done, 1)
  assert.ok(d.goals.upcoming.some((e) => e.title === 'Goal soon'))
  assert.equal(d.journal.total, 1)
})

test('buildInsights does not mutate the state it reads', () => {
  const s = defaultState()
  s.washes = [{ id: 'w1', date: TODAY }, { id: 'w2', date: addDays(TODAY, -7) }]
  const before = JSON.stringify(s)
  buildInsights(s, TODAY)
  assert.equal(JSON.stringify(s), before, 'no sorting in place, no fields added')
})
