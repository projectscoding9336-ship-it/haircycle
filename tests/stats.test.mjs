import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  averageGap, dailyProgress, habitConsistency, habitDoneOn, habitScheduledOn, habitStreak,
  lastWash, monthlySummary, routineAppliesOn, studyMinutes, taskProgressOn,
} from '../src/lib/stats.js'

const baseState = () => ({
  settings: { washIntervalDays: 3, nextWashDate: null },
  washes: [],
  routines: [],
  tasks: [],
  habits: [],
  goals: [],
  journals: [],
  study: { subjects: [], items: [], sessions: [] },
})

test('averageGap never invents data from insufficient records', () => {
  assert.equal(averageGap([]), null)
  assert.equal(averageGap([{ date: '2026-01-01' }]), null)
  assert.equal(averageGap([{ date: '2026-01-01' }, { date: '2026-01-05' }, { date: '2026-01-08' }]), 4) // gaps 4 and 3
})

test('lastWash picks the newest regardless of order', () => {
  const washes = [{ date: '2026-01-01' }, { date: '2026-02-01' }, { date: '2026-01-15' }]
  assert.equal(lastWash(washes).date, '2026-02-01')
  assert.equal(lastWash([]), null)
})

test('habit streak: daily with a pending today does not break the streak', () => {
  const today = '2026-03-10'
  const habit = {
    id: 'h', name: 'Water', freq: { type: 'daily' }, goal: 0,
    checkins: { '2026-03-09': true, '2026-03-08': true },
    archived: false, paused: false,
  }
  assert.equal(habitStreak(habit, today), 2) // today pending, streak still 2
  habit.checkins[today] = true
  assert.equal(habitStreak(habit, today), 3)
  delete habit.checkins['2026-03-08']
  assert.equal(habitStreak(habit, today), 2) // 03-08 gap stops it after today + 03-09
})

test('habit streak: weekdays-only habit skips non-scheduled days fairly', () => {
  const today = '2026-03-12' // Thursday
  const habit = {
    id: 'h2', name: 'Gym', freq: { type: 'weekdays', days: [1, 3, 5] }, goal: 0,
    // Wed 03-11, Mon 03-09, Fri 03-06 done; Tue/Thu/Sat/Sun not scheduled
    checkins: { '2026-03-11': true, '2026-03-09': true, '2026-03-06': true },
    archived: false, paused: false,
  }
  assert.equal(habitScheduledOn(habit, '2026-03-11'), true)
  assert.equal(habitScheduledOn(habit, '2026-03-12'), false)
  assert.equal(habitStreak(habit, today), 3)
})

test('habit streak: weekly target counts whole weeks and current week is pending-safe', () => {
  const today = '2026-03-10' // Tuesday, week starts Sun 03-08
  const habit = {
    id: 'h3', name: 'Deep clean', freq: { type: 'weekly', timesPerWeek: 2 }, goal: 0,
    checkins: {
      '2026-03-09': true, '2026-03-08': true, // current week: 2 (met)
      '2026-03-02': true, '2026-03-06': true, // previous week: 2 (met)
      '2026-02-24': true, // week before: only 1 (not met)
    },
    archived: false, paused: false,
  }
  assert.equal(habitStreak(habit, today), 2)

  const pending = { ...habit, checkins: { '2026-03-02': true, '2026-03-06': true } } // current week empty
  assert.equal(habitStreak(pending, today), 1) // running week doesn't break, previous counts
})

test('habit consistency rate', () => {
  const habit = {
    id: 'h4', name: 'Read', freq: { type: 'daily' }, goal: 0,
    checkins: {},
    archived: false, paused: false,
  }
  // 10-day window, checkins on 5 days
  habit.checkins = {
    '2026-03-10': true, '2026-03-09': true, '2026-03-08': true, '2026-03-06': true, '2026-03-05': true,
  }
  const c = habitConsistency(habit, 10, '2026-03-10')
  assert.equal(c.scheduled, 10)
  assert.equal(c.done, 5)
  assert.equal(c.rate, 50)
})

test('numeric habit goal requires reaching the target', () => {
  const habit = { id: 'h5', freq: { type: 'daily' }, goal: 8, checkins: { '2026-03-10': 5 }, archived: false, paused: false }
  assert.equal(habitDoneOn(habit, '2026-03-10'), false)
  habit.checkins['2026-03-10'] = 8
  assert.equal(habitDoneOn(habit, '2026-03-10'), true)
})

test('routine applies on the right days', () => {
  const state = baseState()
  state.washes = [{ date: '2026-03-08' }]
  state.settings.nextWashDate = '2026-03-11'
  const washR = { category: 'wash' }
  const weeklyR = { category: 'weekly' }
  const dailyR = { category: 'morning' }
  assert.equal(routineAppliesOn(washR, state, '2026-03-08'), true) // wash day
  assert.equal(routineAppliesOn(washR, state, '2026-03-11'), true) // planned
  assert.equal(routineAppliesOn(washR, state, '2026-03-09'), false)
  assert.equal(routineAppliesOn(weeklyR, state, '2026-03-08'), true) // Sunday
  assert.equal(routineAppliesOn(weeklyR, state, '2026-03-09'), false)
  assert.equal(routineAppliesOn(dailyR, state, '2026-03-09'), true)
})

test('task progress counts recurring occurrences and exceptions honestly', () => {
  const state = baseState()
  state.tasks = [
    { id: 'a', date: '2026-03-10', done: false, recurrence: { freq: 'daily', interval: 1 }, exceptions: { '2026-03-10': { done: true } } },
    { id: 'b', date: '2026-03-10', done: false, exceptions: {} },
  ]
  const p = taskProgressOn(state, '2026-03-10')
  assert.equal(p.total, 2)
  assert.equal(p.done, 1) // only the exception-marked one; never assume done
})

test('study minutes only count real sessions', () => {
  const state = baseState()
  state.study.sessions = [
    { date: '2026-03-09', minutes: 25 },
    { date: '2026-03-10', minutes: 50 },
    { date: '2026-02-01', minutes: 90 },
  ]
  assert.equal(studyMinutes(state, '2026-03-09', '2026-03-10'), 75)
  assert.equal(studyMinutes(state, '2026-03-01', '2026-03-31'), 75)
})

test('dailyProgress and monthlySummary handle empty data without fabricating', () => {
  const state = baseState()
  const p = dailyProgress(state, '2026-03-10')
  assert.equal(p.tasks.total, 0)
  assert.equal(p.stepsDone, 0)
  assert.equal(p.habits.total, 0)
  const m = monthlySummary(state, 2026, 2)
  assert.deepEqual({ washes: m.washes, tasksDone: m.tasksDone, studyMinutes: m.studyMinutes }, { washes: 0, tasksDone: 0, studyMinutes: 0 })
})
