// Phase 5: the 3D decision is pure and the 2D fallback is always complete.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouldShow3D, webglAvailable, WORLD_ISLANDS, worldLinks } from '../src/lib/world.js'

test('the world has exactly six destinations, all pointing at real routes', () => {
  assert.equal(WORLD_ISLANDS.length, 6)
  assert.equal(new Set(WORLD_ISLANDS.map((i) => i.id)).size, 6)
  assert.deepEqual(
    WORLD_ISLANDS.map((i) => i.id).sort(),
    ['ai', 'explore', 'insights', 'organise', 'profile', 'today'],
  )
  for (const i of WORLD_ISLANDS) {
    assert.ok(i.route && /^[a-z]+$/.test(i.route), `${i.id} has a route`)
    assert.ok(Math.abs(i.x) <= 6 && Math.abs(i.z) <= 6, `${i.id} stays near the centre`)
  }
})

test('3D is only chosen when enabled, motion is allowed, and the tab is visible', () => {
  assert.equal(shouldShow3D({ enabled: true, reducedMotion: false, hidden: false }), true)
  assert.equal(shouldShow3D({ enabled: false, reducedMotion: false, hidden: false }), false)
  assert.equal(shouldShow3D({ enabled: true, reducedMotion: true, hidden: false }), false, 'reduced motion wins')
  assert.equal(shouldShow3D({ enabled: true, reducedMotion: false, hidden: true }), false, 'hidden tab wins')
  assert.equal(shouldShow3D(), true, 'default is the gentle 3D view')
})

test('WebGL check is safe outside a browser (Node tests)', () => {
  assert.equal(webglAvailable(), false)
})

test('the 2D fallback exposes all six destinations without scene internals', () => {
  const links = worldLinks()
  assert.equal(links.length, 6)
  for (const l of links) {
    assert.ok(l.label && l.route && l.hint)
    assert.equal(l.x, undefined, 'no 3D coordinates leak into the fallback')
    assert.equal(l.tone, undefined)
  }
})
