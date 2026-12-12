// Step 3: Home animations stay cheap, brief and tied to real data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ringOffset } from '../src/lib/progressRing.js'

const home = readFileSync(new URL('../src/components/Home.jsx', import.meta.url), 'utf8')
const ui = readFileSync(new URL('../src/components/ui.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

test('progress ring geometry is honest and clamped', () => {
  const empty = ringOffset(0, 5)
  const full = ringOffset(5, 5)
  assert.equal(empty.pct, 0)
  assert.equal(full.pct, 100)
  assert.ok(Math.abs(empty.offset - empty.circumference) < 1e-9)
  assert.equal(full.offset, 0)
  assert.equal(ringOffset(9, 5).pct, 100, 'cannot exceed 100%')
  assert.equal(ringOffset(2, 0).pct, 0, 'no divide by zero')
})

test('home uses the motion utilities without inventing data', () => {
  assert.match(home, /ProgressRing value=\{p.done\} max=\{Math.max\(1, p.total\)\}/)
  assert.match(home, /greeting-widget anim-fade/)
  assert.match(home, /shortcut-row anim-stagger/)
  assert.match(home, /shortcut-icon anim-float/)
  assert.match(home, /widget-grid anim-stagger/)
  assert.match(home, /celebration anim-pop/)
  assert.match(home, /setTimeout\(\(\) => setCelebrate\(null\), 900\)/)
  assert.match(home, /return \(\) => clearTimeout\(id\)/)
})

test('animation CSS uses transform/opacity and keeps the celebration tiny', () => {
  assert.match(css, /\.progress-ring-value/)
  assert.match(css, /stroke-dashoffset var\(--anim-slow\)/)
  assert.match(css, /\.quick-chips \.chip:active \{ transform: scale\(0.95\); \}/)
  assert.match(css, /\.celebration \{/)
  assert.match(css, /pointer-events: none;/)
  assert.match(ui, /export function ProgressRing/)
})
