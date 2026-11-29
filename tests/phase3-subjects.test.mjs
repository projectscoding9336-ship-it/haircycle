// Phase 3: subject screens use only real records and honest milestones.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  milestones, observationCount, routineMonthTotal, routineProgressSeries,
  studyDailyGoal, studyProgressSeries, studySubjectTotals, studyWeekMinutes,
} from '../src/lib/subjects.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-11-29'

test('skincare weekly series counts only completed routine steps', () => {
  const s = defaultState()
  const am = s.routines.find((r) => r.category === 'skin-am')
  am.steps[0].done = { [TODAY]: true }
  am.steps[1].done = { [TODAY]: true }
  const series = routineProgressSeries(s, TODAY, 7)
  assert.equal(series.length, 7)
  assert.equal(series.at(-1).done, 2)
  assert.equal(series.at(-1).total, am.steps.length + s.routines.filter((r) => r.category === 'skin-pm').reduce((n, r) => n + r.steps.length, 0))
  assert.equal(series[0].date, addDays(TODAY, -6))
  assert.ok(routineMonthTotal(s, 2026, 10) >= 0)
})

test('study series and subject totals use saved sessions only', () => {
  const s = defaultState()
  s.study.subjects = [{ id: 'sub1', name: 'Maths', color: 'lavender' }]
  s.study.sessions = [
    { id: 's1', date: TODAY, subjectId: 'sub1', minutes: 30 },
    { id: 's2', date: addDays(TODAY, -40), subjectId: 'sub1', minutes: 500 },
  ]
  const series = studyProgressSeries(s, TODAY)
  assert.equal(series.at(-1).minutes, 30)
  assert.equal(series.at(-1).sessions, 1)
  assert.equal(studyWeekMinutes(s, TODAY), 30, 'old session excluded')
  const totals = studySubjectTotals(s, addDays(TODAY, -6), TODAY)
  assert.equal(totals.length, 1)
  assert.equal(totals[0].minutes, 30)
})

test('daily study goal is a gentle default that the user can change', () => {
  assert.equal(studyDailyGoal(defaultState()), 25)
  const s = defaultState()
  s.settings.studyDailyGoalMin = 40
  assert.equal(studyDailyGoal(s), 40)
  s.settings.studyDailyGoalMin = -5
  assert.equal(studyDailyGoal(s), 25, 'bad values fall back safely')
})

test('observation count and milestones describe real records only', () => {
  const s = defaultState()
  assert.equal(observationCount(s, ['skin']), 0)
  s.journals = [{ id: 'j1', type: 'skin', date: TODAY, notes: 'ok' }]
  assert.equal(observationCount(s, ['skin']), 1)
  const before = milestones(s, TODAY)
  assert.equal(before.find((m) => m.id === 'first-task').done, false)
  assert.equal(before.find((m) => m.id === 'first-wash').done, false)
  s.tasks = [{ id: 't1', title: 'Task', date: TODAY }]
  const after = milestones(s, TODAY)
  assert.equal(after.find((m) => m.id === 'first-task').done, true)
  assert.equal(after.length, 6, 'fixed list, no invented achievements')
})

test('subject helpers never mutate the state', () => {
  const s = defaultState()
  s.study.sessions = [{ id: 's1', date: TODAY, minutes: 20 }]
  const before = JSON.stringify(s)
  routineProgressSeries(s, TODAY)
  studyProgressSeries(s, TODAY)
  studySubjectTotals(s, TODAY, TODAY)
  milestones(s, TODAY)
  assert.equal(JSON.stringify(s), before)
})
