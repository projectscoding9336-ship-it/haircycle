// Step 4: subject animations are decorative, brief and driven by real state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (name) => readFileSync(new URL(`../src/components/${name}`, import.meta.url), 'utf8')
const skincare = read('Skincare.jsx')
const study = read('Study.jsx')
const timer = read('Timer.jsx')
const hair = read('HairCare.jsx')
const habits = read('Habits.jsx')
const goals = read('Goals.jsx')
const routines = read('Routines.jsx')
const products = read('Products.jsx')
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

test('skincare floats, fades between tabs and celebrates completion', () => {
  assert.match(skincare, /<span className="anim-float"><ArtStrawberry/)
  assert.match(skincare, /<div key=\{tab\} className="anim-fade">/)
  assert.match(skincare, /todayDone === todayTotal/)
  assert.match(skincare, /anim-sparkle/)
})

test('study floats its original character, celebrates and uses a real ring', () => {
  assert.match(study, /<span className="anim-float"><ArtStudent/)
  assert.match(study, /setJustDone\(true\)/)
  assert.match(study, /setTimeout\(\(\) => setJustDone\(false\), 900\)/)
  assert.match(study, /return \(\) => clearTimeout\(id\)/)
  assert.match(study, /<ProgressRing value=\{items\.filter/)
})

test('timer and other subjects use gentle, bounded motion', () => {
  assert.match(timer, /<span className="anim-float"><ArtStudent/)
  assert.match(timer, /timer-clock \$\{running \? 'is-running'/)
  assert.match(hair, /anim-float.*ArtWash/)
  assert.match(habits, /anim-grow.*ArtSprout/)
  assert.match(goals, /milestone-grid anim-stagger/)
  assert.match(routines, /step-list anim-stagger/)
  assert.match(products, /list anim-stagger/)
})

test('subject CSS respects the shared motion system', () => {
  assert.match(css, /@keyframes animGrow/)
  assert.match(css, /\.subject-bar \{ transition: height var\(--anim-slow\)/)
  assert.match(css, /\.timer-clock\.is-running/)
  assert.match(css, /\.milestone\.done \{ animation: animSparkle 1.2s/)
})
