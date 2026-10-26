import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addDays, addMonths, compareISO, daysBetween, daysInMonth, formatTime, isValidISO,
  monthMatrix, parseISO, relDays, startOfWeekISO, toISO, todayISO, weekDays,
} from '../src/lib/dates.js'

test('toISO / parseISO round-trip', () => {
  assert.equal(toISO(new Date(2026, 0, 5)), '2026-01-05')
  assert.equal(toISO(parseISO('2026-12-31')), '2026-12-31')
})

test('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.equal(addDays('2024-03-01', -1), '2024-02-29') // leap year
})

test('daysBetween handles a DST change in local time', () => {
  // In many time zones late March includes a DST jump; result must still be whole days.
  assert.equal(daysBetween('2026-03-27', '2026-03-30'), 3)
  assert.equal(daysBetween('2026-10-24', '2026-10-25'), 1)
})

test('addMonths clamps day-of-month', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29') // leap
  assert.equal(addMonths('2026-01-15', 2), '2026-03-15')
  assert.equal(addMonths('2026-03-15', -1), '2026-02-15')
  assert.equal(addMonths('2026-12-31', 1), '2027-01-31')
})

test('startOfWeekISO / weekDays (Sunday start)', () => {
  // 2026-01-01 is a Thursday
  assert.equal(startOfWeekISO('2026-01-01'), '2025-12-28')
  const week = weekDays('2026-01-01')
  assert.equal(week.length, 7)
  assert.equal(week[0], '2025-12-28')
  assert.equal(week[6], '2026-01-03')
  assert.equal(weekDays('2025-12-28')[0], '2025-12-28') // Sunday maps to itself
})

test('monthMatrix pads correctly and covers the month', () => {
  const cells = monthMatrix(2026, 1) // Feb 2026 (28 days, starts on Sunday)
  assert.equal(cells.length % 7, 0)
  assert.equal(cells[0], '2026-02-01')
  assert.equal(cells[27], '2026-02-28')
  assert.equal(cells.filter(Boolean).length, 28)

  const leap = monthMatrix(2024, 1)
  assert.equal(leap.filter(Boolean).length, 29)

  const jan = monthMatrix(2027, 0) // Jan 2027 starts on Friday
  assert.equal(jan[0], null)
  assert.equal(jan[4], null)
  assert.equal(jan[5], '2027-01-01')
})

test('daysInMonth and margins around boundaries', () => {
  assert.equal(daysInMonth(2026, 1), 28)
  assert.equal(daysInMonth(2024, 1), 29)
  assert.equal(daysInMonth(2026, 11), 31)
  assert.equal(addDays('2026-01-01', -1), '2025-12-31')
})

test('isValidISO rejects malformed and impossible dates', () => {
  assert.equal(isValidISO('2026-02-28'), true)
  assert.equal(isValidISO('2026-02-30'), false)
  assert.equal(isValidISO('2026-13-01'), false)
  assert.equal(isValidISO('26-01-01'), false)
  assert.equal(isValidISO('nope'), false)
  assert.equal(isValidISO(null), false)
})

test('compareISO', () => {
  assert.equal(compareISO('2026-01-01', '2026-01-02'), -1)
  assert.equal(compareISO('2026-01-02', '2026-01-02'), 0)
  assert.equal(compareISO('2026-02-01', '2026-01-02'), 1)
})

test('relDays uses real today', () => {
  assert.equal(relDays(todayISO()), 'today')
  assert.equal(relDays(addDays(todayISO(), 1)), 'tomorrow')
  assert.equal(relDays(addDays(todayISO(), -1)), 'yesterday')
  assert.equal(relDays(addDays(todayISO(), -3)), '3 days ago')
  assert.equal(relDays(addDays(todayISO(), 2)), 'in 2 days')
})

test('formatTime', () => {
  assert.equal(formatTime(''), '')
  assert.equal(formatTime('bad'), '')
  assert.match(formatTime('14:30'), /2:30/)
})
