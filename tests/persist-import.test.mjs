// Import validation: only real HairCycle Life backups/state may be accepted.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportJSON, importJSON } from '../src/lib/persist.js'
import { defaultState, SCHEMA_VERSION } from '../src/lib/model.js'

test('importJSON round-trips an exported backup', () => {
  const s = defaultState()
  const res = importJSON(exportJSON(s))
  assert.equal(res.ok, true)
  assert.equal(res.state.version, s.version)
  assert.equal(res.state.products.length, s.products.length)
})

test('importJSON accepts a raw v1-style state (no wrapper)', () => {
  // v1 states predate theming; migration carries washIntervalDays, washes,
  // products and routineItems — assert exactly those guarantees.
  const res = importJSON(JSON.stringify({
    settings: { washIntervalDays: 4 },
    washes: [{ id: 'w1', date: '2026-11-10' }],
  }))
  assert.equal(res.ok, true)
  assert.equal(res.migrated, true)
  assert.equal(res.state.version, SCHEMA_VERSION)
  assert.equal(res.state.washes[0].date, '2026-11-10') // record preserved
  assert.equal(res.state.settings.washIntervalDays, 4) // setting carried over
})

test('importJSON rejects non-JSON, random objects and arrays', () => {
  const notJson = importJSON('this is not json {{{')
  assert.equal(notJson.ok, false)
  assert.match(notJson.error, /does not look like a HairCycle Life backup/)

  const randomObj = importJSON(JSON.stringify({ hello: 1 }))
  assert.equal(randomObj.ok, false)
  assert.match(randomObj.error, /does not look like a HairCycle Life backup/)

  const arr = importJSON(JSON.stringify([1, 2, 3]))
  assert.equal(arr.ok, false)

  const nullish = importJSON('null')
  assert.equal(nullish.ok, false)
})
