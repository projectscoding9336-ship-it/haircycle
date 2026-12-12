// Step 5: calendar navigation, selection and shared modal motion.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const cal = readFileSync(new URL('../src/components/CalendarPage.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

test('calendar cells animate selection and views fade on change', () => {
  assert.match(cal, /isSelected = false/)
  assert.match(cal, /isSelected \? 'is-selected' : ''/)
  assert.match(cal, /isSelected=\{selected === iso\}/)
  assert.match(cal, /<div key=\{`\$\{view\}-\$\{cursor\}`\} className="anim-fade">/)
})

test('four views remain functional', () => {
  for (const v of ['day', 'week', 'month', 'agenda']) {
    assert.match(cal, new RegExp(`view === '${v}'`), `${v} still renders`)
  }
})

test('modals, sheets, toasts and progress share the motion tokens', () => {
  assert.match(css, /\.modal-backdrop \{[\s\S]*animation: animFade var\(--anim-fast\)/)
  assert.match(css, /\.modal \{[\s\S]*animation: animSheet var\(--anim-normal\)/)
  assert.match(css, /@keyframes animSheet/)
  assert.match(css, /animation: toastIn var\(--anim-normal\)/)
  assert.match(css, /\.progress-bar \{[\s\S]*transition: width var\(--anim-slow\)/)
  assert.match(css, /\.cal-cell\.is-selected \{[\s\S]*animation: animPop/)
  assert.match(css, /\.tab-pill:active \{ transform: scale\(0.96\); \}/)
})
