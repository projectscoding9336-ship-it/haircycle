// Phase 3: first-run welcome flags and safe removal of starter examples.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearExampleData, completeOnboarding } from '../src/lib/actions.js'
import { defaultState, migrate, SCHEMA_VERSION } from '../src/lib/model.js'

test('brand-new profiles are unwelcomed and ship marked examples', () => {
  const s = defaultState()
  assert.equal(s.meta.onboardingDone, false)
  assert.ok(s.products.length > 0 && s.products.every((p) => p.isExample === true))
  assert.ok(s.routines.length > 0 && s.routines.every((r) => r.isExample === true))
})

test('existing v3 profiles are considered welcomed and keep their data', () => {
  const old = defaultState()
  old.version = 3
  delete old.meta.onboardingDone
  old.washes.push({ id: 'real-wash', date: '2026-11-01' })
  const { state } = migrate(old)
  assert.equal(state.version, SCHEMA_VERSION)
  assert.equal(state.meta.onboardingDone, true, 'no welcome on upgrade')
  assert.ok(state.washes.some((w) => w.id === 'real-wash'), 'records preserved')
})

test('a profile saved mid-welcome keeps onboardingDone = false', () => {
  const fresh = defaultState()
  fresh.washes.push({ id: 'w1', date: '2026-11-02' })
  const { state } = migrate(fresh)
  assert.equal(state.meta.onboardingDone, false)
  assert.equal(state.washes.length, 1)
})

test('completeOnboarding changes only the flag', () => {
  const s = defaultState()
  s.washes.push({ id: 'w1', date: '2026-11-02' })
  const out = completeOnboarding(s)
  assert.equal(out.meta.onboardingDone, true)
  assert.equal(out.washes.length, 1)
  assert.equal(s.meta.onboardingDone, false, 'the original state is not mutated')
})

test('clearExampleData removes only flagged examples and keeps user records', () => {
  const s = defaultState()
  s.products.push({ id: 'mine', name: 'My own shampoo', category: 'shampoo', isExample: undefined })
  s.routines.push({ id: 'mine-r', name: 'My routine', steps: [], isExample: undefined })
  s.washes.push({ id: 'w1', date: '2026-11-02', productsUsed: [s.products[0].id, 'mine'] })
  const out = clearExampleData(s)
  assert.deepEqual(out.products.map((p) => p.id), ['mine'])
  assert.deepEqual(out.routines.map((r) => r.id), ['mine-r'])
  assert.deepEqual(out.washes[0].productsUsed, ['mine'], 'example product unlinked, own product kept')
  assert.equal(s.products.length, 3, 'original state untouched')
})

test('clearExampleData is safe when there are no examples', () => {
  const s = defaultState()
  s.products = []
  s.routines = []
  const out = clearExampleData(s)
  assert.equal(out.products.length, 0)
  assert.equal(out.routines.length, 0)
})
