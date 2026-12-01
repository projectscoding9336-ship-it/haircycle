// Phase 5: calendar views and progress come from real records only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildProgress } from '../src/lib/progress.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-12-01'

test('progress reads tasks, study, hair, skincare, habits and goals', () => {
  const s = defaultState()
  const am = s.routines.find((r) => r.category === 'skin-am')
  am.steps[0].done = { [TODAY]: true }
  s.tasks = [
    { id: 't1', title: 'Done', date: TODAY, done: true, exceptions: {} },
    { id: 't2', title: 'Open', date: TODAY, done: false, exceptions: {} },
  ]
  s.washes = [{ id: 'w1', date: TODAY }]
  s.study.sessions = [{ id: 's1', date: TODAY, minutes: 40 }]
  s.habits = [{ id: 'h1', name: 'Read', freq: { type: 'daily' }, checkins: { [TODAY]: true } }]
  s.goals = [{ id: 'g1', title: 'Goal', done: true }]

  const p = buildProgress(s, TODAY)
  // dayProgress also counts routine steps (one was completed above).
  assert.ok(p.tasks.done >= 1)
  assert.ok(p.tasks.total >= 2)
  assert.equal(p.tasks.allDone, 1, 'all-time count uses tasks only')
  assert.equal(p.study.minutes, 40)
  assert.equal(p.study.sessions, 1)
  assert.equal(p.hair.washes30, 1)
  assert.ok(p.skincare.week.some((d) => d.done > 0))
  assert.equal(p.habits.active, 1)
  assert.equal(p.goals.done, 1)
  assert.equal(p.goals.milestones.find((m) => m.id === 'first-task').done, true)
})

test('empty progress never invents numbers', () => {
  const p = buildProgress(defaultState(), TODAY)
  assert.equal(p.tasks.done, 0)
  assert.equal(p.study.minutes, 0)
  assert.equal(p.hair.washes30, 0)
  assert.equal(p.skincare.week.reduce((n, d) => n + d.done, 0), 0)
  assert.ok(p.goals.milestones.every((m) => !m.done))
})

test('old study sessions stay outside the 7-day window', () => {
  const s = defaultState()
  s.study.sessions = [
    { id: 'recent', date: TODAY, minutes: 10 },
    { id: 'old', date: addDays(TODAY, -40), minutes: 500 },
  ]
  assert.equal(buildProgress(s, TODAY).study.minutes, 10)
})

test('calendar has day, week, month and agenda views', () => {
  const src = readFileSync(new URL('../src/components/CalendarPage.jsx', import.meta.url), 'utf8')
  for (const view of ['day', 'week', 'month', 'agenda']) {
    assert.match(src, new RegExp(`id: '${view}'`), `${view} view exists`)
  }
  assert.match(src, /view === 'day'/, 'day view renders')
})
