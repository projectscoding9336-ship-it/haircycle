import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCHEMA_VERSION, migrate } from '../src/lib/model.js'

const v1Fixture = {
  version: 1,
  settings: { washIntervalDays: 5, nextWashDate: '2026-01-10' },
  washes: [
    { id: 'w1', date: '2026-01-05', scalpType: 'Oily', dandruff: 'Mild', oiliness: 'Heavy', itching: 'None', concerns: ['Frizz'], notes: 'first' },
    { id: 'w2', date: '2026-01-08', scalpType: 'Normal', dandruff: 'None', oiliness: 'Light', itching: 'Mild', concerns: [], notes: '' },
  ],
  products: [
    { id: 'p1', name: 'My Shampoo', type: 'shampoo', active: true, addedDate: '2025-12-01' },
    { id: 'p2', name: 'Old Conditioner', type: 'conditioner', active: false, addedDate: '2025-11-01' },
  ],
  routineItems: [
    { id: 'r1', label: 'Brush hair gently', doneForDate: '2026-01-08' },
    { id: 'r2', label: 'Cool rinse', doneForDate: null },
  ],
}

test('migrate(null) returns fresh v2 defaults', () => {
  const { state, migrated } = migrate(null)
  assert.equal(migrated, false)
  assert.equal(state.version, SCHEMA_VERSION)
  assert.deepEqual(state.washes, [])
  assert.ok(Array.isArray(state.routines) && state.routines.length >= 1)
  assert.equal(state.settings.washIntervalDays, 3)
})

test('v1 -> v2 migration preserves user data', () => {
  const { state, migrated, fromVersion } = migrate(v1Fixture)
  assert.equal(migrated, true)
  assert.equal(fromVersion, 1)

  // settings preserved
  assert.equal(state.settings.washIntervalDays, 5)
  assert.equal(state.settings.nextWashDate, '2026-01-10')

  // washes preserved and extended
  assert.equal(state.washes.length, 2)
  const w = state.washes.find((x) => x.id === 'w1')
  assert.equal(w.date, '2026-01-05')
  assert.equal(w.scalpType, 'Oily')
  assert.deepEqual(w.concerns, ['Frizz'])
  assert.equal(w.notes, 'first')
  assert.deepEqual(w.productsUsed, [])

  // products mapped to status
  const p1 = state.products.find((x) => x.id === 'p1')
  const p2 = state.products.find((x) => x.id === 'p2')
  assert.equal(p1.category, 'shampoo')
  assert.equal(p1.status, 'active')
  assert.equal(p2.status, 'paused')
  assert.equal(p2.category, 'conditioner')

  // routineItems became the Wash day routine steps
  const washRoutine = state.routines.find((r) => r.category === 'wash')
  assert.ok(washRoutine)
  assert.deepEqual(washRoutine.steps.map((s) => s.title), ['Brush hair gently', 'Cool rinse'])
})

test('migration is idempotent and v2 passes through unchanged', () => {
  const once = migrate(v1Fixture).state
  const twice = migrate(once)
  assert.equal(twice.migrated, false)
  assert.equal(twice.state.washes.length, 2)
  assert.equal(twice.state.settings.washIntervalDays, 5)
})

test('v2 state keeps arrays and settings', () => {
  const v2 = migrate(v1Fixture).state
  v2.tasks.push({ id: 't1', title: 'Test', date: '2026-02-01', done: false, exceptions: {} })
  v2.habits.push({ id: 'h1', name: 'Read', checkins: { '2026-02-01': true } })
  const res = migrate(v2)
  assert.equal(res.migrated, false)
  assert.equal(res.state.tasks.length, 1)
  assert.equal(res.state.habits[0].name, 'Read')
  assert.deepEqual(res.state.settings.widgets.length > 0, true)
})

test('garbage input returns defaults instead of crashing', () => {
  assert.equal(migrate('garbage').state.version, SCHEMA_VERSION)
  assert.equal(migrate(42).state.version, SCHEMA_VERSION)
  assert.equal(migrate({ random: true }).state.version, SCHEMA_VERSION)
})

test('missing routineItems still yields a default wash routine', () => {
  const v1 = { ...v1Fixture, routineItems: undefined }
  const { state } = migrate(v1)
  const washRoutine = state.routines.find((r) => r.category === 'wash')
  assert.ok(washRoutine.steps.length >= 4)
})
