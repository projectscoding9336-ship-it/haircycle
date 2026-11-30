// Phase 1 foundation: five-tab navigation mapping and additive design tokens.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MOBILE_TAB_DEFS as MOBILE_TABS, tabForRoute } from '../src/lib/navigation.js'

test('there are exactly five mobile tabs and one is the Add action', () => {
  assert.equal(MOBILE_TABS.length, 5)
  assert.deepEqual(MOBILE_TABS.map((t) => t.label), ['Home', 'Planner', 'Add', 'Progress', 'Profile'])
  const add = MOBILE_TABS.find((t) => t.id === 'add')
  assert.equal(add.action, 'quick-add')
  assert.equal(add.route, undefined, 'Add is an action, never a fake page')
})

test('every existing page maps to a visible tab', () => {
  for (const route of ['home', 'home-flat', 'calendar', 'hair', 'skincare', 'study', 'habits',
    'reminders', 'finance', 'insights', 'goals', 'journal', 'profile', 'settings', 'universe',
    'ai', 'assistant', 'organise']) {
    assert.ok(MOBILE_TABS.some((t) => t.pages?.includes(route)), `${route} is reachable from a tab`)
    assert.ok(['home', 'planner', 'progress', 'profile'].includes(tabForRoute(route)), `${route} → ${tabForRoute(route)}`)
  }
})

test('unknown routes still land on Home instead of nothing being selected', () => {
  assert.equal(tabForRoute('does-not-exist'), 'home')
})

test('subject colour tokens are defined in both themes without removing the brand palette', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  for (const token of ['--strawberry', '--lavender', '--lilac', '--mint', '--peach', '--gold-warm']) {
    assert.match(css, new RegExp(`${token}:`), `${token} defined`)
  }
  assert.match(css, /--accent: #8b79c4/, 'original accent token is untouched')
  assert.match(css, /\[data-theme='dark'\]/, 'dark theme exists')
})
