// Step 6: settings are real, persisted, described and safe.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { playCompletionTone } from '../src/lib/sound.js'
import { defaultState } from '../src/lib/model.js'

const settings = readFileSync(new URL('../src/components/Settings.jsx', import.meta.url), 'utf8')

test('sound is off by default and silent when disabled or unsupported', () => {
  assert.equal(defaultState().settings.soundEnabled, false)
  assert.equal(playCompletionTone(false), false)
  assert.equal(playCompletionTone(true), false, 'no AudioContext in Node means no crash and no sound')
})

test('settings offers all nine controls with descriptions', () => {
  assert.match(settings, /ariaLabel="Theme"/)
  assert.match(settings, /ariaLabel="Text size"/)
  assert.match(settings, /ariaLabel="Animation intensity"/)
  assert.match(settings, /ariaLabel="Motion"/)
  assert.match(settings, /Screen animations/)
  assert.match(settings, /Sound effects/)
  assert.match(settings, /Allow the 3D Universe/)
  assert.match(settings, /Reminder|reminders/)
  assert.match(settings, /Modules/)
  assert.match(settings, /Reduced motion always wins over animation/)
  assert.match(settings, /Off by default/)
})

test('every control writes through the existing persisted settings shape', () => {
  assert.match(settings, /animationsEnabled: s.animationsEnabled === false/)
  assert.match(settings, /animationIntensity: v/)
  assert.match(settings, /soundEnabled: s.soundEnabled !== true/)
  assert.match(settings, /universe3D: s.universe3D === false/)
  assert.match(settings, /reducedMotion: v/)
})

test('completion actions try the local tone only when the user enabled sound', () => {
  const home = readFileSync(new URL('../src/components/Home.jsx', import.meta.url), 'utf8')
  const study = readFileSync(new URL('../src/components/Study.jsx', import.meta.url), 'utf8')
  const skin = readFileSync(new URL('../src/components/Skincare.jsx', import.meta.url), 'utf8')
  assert.match(home, /playCompletionTone\(store\.state\.settings\.soundEnabled\)/)
  assert.match(study, /playCompletionTone\(store\.state\.settings\.soundEnabled\)/)
  assert.match(skin, /playCompletionTone\(store\.state\.settings\.soundEnabled\)/)
})