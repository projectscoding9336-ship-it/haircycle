// Phase 2: home is the working dashboard; the Universe is optional.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MOBILE_TAB_DEFS, tabForRoute } from '../src/lib/navigation.js'
import { defaultState } from '../src/lib/model.js'
import { dayProgress, progressMessage } from '../src/lib/today.js'
import { readFileSync } from 'node:fs'

test('Home tab owns both the dashboard and the optional Universe route', () => {
  const home = MOBILE_TAB_DEFS.find((t) => t.id === 'home')
  assert.ok(home.pages.includes('home'))
  assert.ok(home.pages.includes('universe'))
  assert.equal(tabForRoute('universe'), 'home')
  assert.equal(tabForRoute('home-flat'), 'home')
})

test('App maps home to the dashboard and universe to the optional scene', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /home: Home,/)
  assert.match(app, /universe: UniverseHome,/)
  assert.match(app, /route !== 'universe' && <Page \/>/)
})

test('a fresh journal is detected honestly and progress is never invented', () => {
  const s = defaultState()
  const fresh = [s.tasks.length, s.habits.length, s.goals.length, s.washes.length, s.study.items.length].every((n) => n === 0)
  assert.equal(fresh, true)
  const p = dayProgress(s, '2026-11-29')
  // Starter routines supply real scheduled steps; the dashboard counts those,
  // and never invents progress for them.
  assert.ok(p.total > 0)
  assert.equal(p.done, 0)
  assert.equal(p.pct, 0)
  assert.match(progressMessage(p), /gentle start/i)
  const empty = { done: 0, total: 0, remaining: 0 }
  assert.match(progressMessage(empty), /free day/i)
})

test('dashboard offers all required daily actions', () => {
  const home = readFileSync(new URL('../src/components/Home.jsx', import.meta.url), 'utf8')
  for (const label of ['Add task', 'Start focus', 'Calendar', 'Journal', 'Explore Universe']) {
    assert.match(home, new RegExp(label), `${label} action present`)
  }
  assert.match(home, /SetupWidget/, 'new-user setup suggestions present')
})
