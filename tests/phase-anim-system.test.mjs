// Step 2: animation preferences are safe, persisted and overridable.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { appearanceAttrs, resolveAnimationIntensity } from '../src/lib/appearance.js'
import { ANIMATION_INTENSITIES, defaultState, migrate } from '../src/lib/model.js'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

test('animation defaults are gentle and silent', () => {
  const s = defaultState()
  assert.equal(s.settings.animationsEnabled, true)
  assert.equal(s.settings.animationIntensity, 'normal')
  assert.equal(s.settings.soundEnabled, false)
})

test('unknown animation values fall back safely', () => {
  assert.equal(resolveAnimationIntensity('wild'), 'normal')
  const s = defaultState()
  s.settings.animationIntensity = 'wild'
  s.settings.soundEnabled = true
  const out = migrate(s).state
  assert.equal(out.settings.animationIntensity, 'normal')
  assert.equal(out.settings.soundEnabled, true)
  assert.deepEqual(ANIMATION_INTENSITIES, ['subtle', 'normal'])
})

test('appearance exposes anim and sound attributes', () => {
  const base = { theme: 'light', fontScale: 'standard', reducedMotion: 'system' }
  assert.deepEqual(appearanceAttrs(base), {
    theme: 'light', fontscale: 'standard', motion: 'off', anim: 'normal', sound: 'off',
  })
  assert.equal(appearanceAttrs({ ...base, animationsEnabled: false }).anim, 'off')
  assert.equal(appearanceAttrs({ ...base, animationIntensity: 'subtle' }).anim, 'subtle')
  assert.equal(appearanceAttrs({ ...base, soundEnabled: true }).sound, 'on')
  assert.equal(appearanceAttrs({ ...base, reducedMotion: 'on' }, { prefersReducedMotion: false }).motion, 'on')
})

test('CSS motion tokens, utilities and the reduced-motion override exist', () => {
  for (const token of ['--anim-fast', '--anim-normal', '--anim-slow', '--anim-ease', '--anim-float']) {
    assert.match(css, new RegExp(`${token}:`), `${token} defined`)
  }
  for (const cls of ['anim-fade', 'anim-rise', 'anim-pop', 'anim-float', 'anim-sparkle', 'anim-fill', 'anim-stagger']) {
    assert.match(css, new RegExp(`\\.${cls}\\b`), `.${cls} defined`)
  }
  assert.match(css, /\[data-anim='off'\]/)
  const offAt = css.indexOf("[data-anim='off']")
  const reduceAt = css.indexOf("[data-motion='on'] *")
  assert.ok(reduceAt > offAt, 'reduced motion rule comes last and wins')
  assert.match(css, /animation: none !important/)
})

test('legacy profiles gain animation defaults without losing records', () => {
  const old = defaultState()
  old.version = 3
  delete old.settings.animationsEnabled
  delete old.settings.animationIntensity
  old.washes.push({ id: 'w1', date: '2026-01-05' })
  const out = migrate(old).state
  assert.equal(out.settings.animationsEnabled, true)
  assert.equal(out.settings.animationIntensity, 'normal')
  assert.equal(out.washes.length, 1)
})
