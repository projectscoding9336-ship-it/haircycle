// Phase 2 foundation: appearance decisions, v4 migration and import safety.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  appearanceAttrs, applyAppearance, isDarkTheme, reduceMotionOn, resolveFontScale,
} from '../src/lib/appearance.js'
import { defaultState, FONT_SCALES, MOTION_MODES, SCHEMA_VERSION, migrate } from '../src/lib/model.js'
import { readPreimport, snapshotBeforeImport } from '../src/lib/persist.js'

// --- tiny in-memory localStorage stub so persist.js can be tested in Node ---
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

test('schema version is 4 and accessibility choices are enumerated', () => {
  assert.equal(SCHEMA_VERSION, 4)
  assert.deepEqual(FONT_SCALES, ['standard', 'large', 'xl'])
  assert.deepEqual(MOTION_MODES, ['system', 'on', 'off'])
})

test('v3 → v4 migration keeps every existing record and adds accessibility defaults', () => {
  const v3 = defaultState()
  v3.version = 3
  delete v3.settings.fontScale
  delete v3.settings.reducedMotion
  v3.washes.push({ id: 'w-old', date: '2026-01-05' })
  v3.products.push({ id: 'p-old', name: 'Kept shampoo', type: 'shampoo' })

  const { state, migrated, fromVersion } = migrate(JSON.parse(JSON.stringify(v3)))
  assert.equal(migrated, true)
  assert.equal(fromVersion, 3)
  assert.equal(state.version, 4)
  assert.equal(state.washes.length, v3.washes.length, 'no wash records lost')
  assert.equal(state.products.length, v3.products.length, 'no products lost')
  assert.equal(state.settings.fontScale, 'standard')
  assert.equal(state.settings.reducedMotion, 'system')
  assert.equal(state.meta.migratedFrom, 3)

  // Idempotent: migrating the result again changes nothing.
  const again = migrate(state)
  assert.equal(again.migrated, false)
  assert.equal(again.state.settings.fontScale, 'standard')
})

test('v4 migration normalises unknown accessibility values instead of trusting them', () => {
  const s = defaultState()
  s.version = 4
  s.settings.fontScale = 'huge'
  s.settings.reducedMotion = 'sometimes'
  const out = migrate(s).state
  assert.equal(out.settings.fontScale, 'standard')
  assert.equal(out.settings.reducedMotion, 'system')
})

test('appearance: theme follows settings then OS preference', () => {
  assert.equal(isDarkTheme('dark', false), true)
  assert.equal(isDarkTheme('light', true), false)
  assert.equal(isDarkTheme('system', true), true)
  assert.equal(isDarkTheme('system', false), false)
  assert.equal(isDarkTheme('unknown', true), true)
})

test('appearance: motion can be forced on, forced off, or follow the OS', () => {
  assert.equal(reduceMotionOn('on', false), true)
  assert.equal(reduceMotionOn('off', true), false)
  assert.equal(reduceMotionOn('system', true), true)
  assert.equal(reduceMotionOn('system', false), false)
  assert.equal(reduceMotionOn('nonsense', true), true, 'unknown values fall back to system')
  assert.equal(resolveFontScale('xl'), 'xl')
  assert.equal(resolveFontScale('bad'), 'standard')
})

test('appearanceAttrs + applyAppearance writes every data attribute', () => {
  const attrs = appearanceAttrs(
    { theme: 'system', fontScale: 'large', reducedMotion: 'system' },
    { prefersDark: true, prefersReducedMotion: false },
  )
  assert.deepEqual(attrs, {
    theme: 'dark', fontscale: 'large', motion: 'off', anim: 'normal', sound: 'off',
  })
  const root = { dataset: {} }
  applyAppearance(root, attrs)
  assert.deepEqual(root.dataset, {
    theme: 'dark', fontscale: 'large', motion: 'off', anim: 'normal', sound: 'off',
  })
  applyAppearance(null, attrs) // must not throw
})

test('pre-import snapshot survives a round trip and is removed with eraseAll', async () => {
  const { eraseAll } = await import('../src/lib/persist.js')
  store.clear()
  const s = defaultState()
  s.washes.push({ id: 'keep-me', date: '2026-11-18' })
  assert.equal(snapshotBeforeImport(s), true)
  const back = readPreimport()
  assert.ok(back, 'snapshot exists')
  assert.equal(back.washes.at(-1).id, 'keep-me')
  assert.equal(eraseAll(), true)
  assert.equal(readPreimport(), null, 'eraseAll clears the snapshot too')
})

test('readPreimport never throws on missing or corrupted snapshots', () => {
  store.clear()
  assert.equal(readPreimport(), null)
  store.set('haircycle:data:preimport', '{not json')
  assert.equal(readPreimport(), null)
  store.set('haircycle:data:preimport', '[1,2,3]')
  assert.equal(readPreimport(), null)
})
