// New Phase 5: eight real destinations, honest holographic panels, finance data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  UNIVERSE_DESTINATIONS, isLowPowerDevice, shouldRenderUniverse, universeLinks, universePanel,
} from '../src/lib/universe.js'
import { addFinanceEntry, deleteFinanceEntry, updateFinanceEntry } from '../src/lib/actions.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-11-26'

test('the universe has eight distinct destinations, all with real routes', () => {
  assert.equal(UNIVERSE_DESTINATIONS.length, 8)
  assert.equal(new Set(UNIVERSE_DESTINATIONS.map((d) => d.id)).size, 8)
  assert.equal(new Set(UNIVERSE_DESTINATIONS.map((d) => d.route)).size, 8)
  for (const d of UNIVERSE_DESTINATIONS) {
    assert.ok(d.label && d.hint && d.tone)
    assert.match(d.route, /^[a-z-]+$/)
  }
  assert.equal(universeLinks().length, 8)
})

test('3D is skipped for reduced motion, hidden tabs, weak devices and no WebGL', () => {
  const base = { enabled: true, reducedMotion: false, hidden: false, lowPower: false, webgl: true }
  assert.equal(shouldRenderUniverse(base), true)
  assert.equal(shouldRenderUniverse({ ...base, enabled: false }), false)
  assert.equal(shouldRenderUniverse({ ...base, reducedMotion: true }), false)
  assert.equal(shouldRenderUniverse({ ...base, hidden: true }), false)
  assert.equal(shouldRenderUniverse({ ...base, lowPower: true }), false)
  assert.equal(shouldRenderUniverse({ ...base, webgl: false }), false)
})

test('low-power detection is conservative and never throws', () => {
  assert.equal(isLowPowerDevice(null), false)
  assert.equal(isLowPowerDevice({ deviceMemory: 2 }), true)
  assert.equal(isLowPowerDevice({ hardwareConcurrency: 2 }), true)
  assert.equal(isLowPowerDevice({ deviceMemory: 8, hardwareConcurrency: 8 }), false)
  assert.equal(isLowPowerDevice({}), false)
})

test('holographic panels report only real records, including finance', () => {
  const s = defaultState()
  s.tasks = [{ id: 't1', title: 'Task', date: TODAY, done: true, exceptions: {} }]
  s.finance.budgets = [{ id: 'b1', name: 'Food', amount: 100 }]
  s.finance.savings = [{ id: 's1', name: 'Rainy day', amount: 250 }]
  s.journals = [{ id: 'j1', date: TODAY, type: 'scalp', notes: 'ok' }]

  const personal = universePanel(s, 'personal', TODAY)
  assert.ok(personal.lines.some((l) => l.label === 'Today done' && /^1\/\d+$/.test(l.value)),
    'the logged task is counted among today\'s items')
  const finance = universePanel(s, 'finance', TODAY)
  assert.ok(finance.lines.some((l) => l.label === 'Budgeted' && l.value === '100'))
  assert.ok(finance.lines.some((l) => l.label === 'Saved' && l.value === '250'))
  const memory = universePanel(s, 'memory', TODAY)
  assert.ok(memory.lines.some((l) => l.label === 'Entries' && l.value === '1'))
  const ai = universePanel(s, 'ai', TODAY)
  assert.equal(ai.lines.find((l) => l.label === 'Mode').value, 'proxy')
  assert.equal(JSON.stringify(s.finance.budgets), '[{"id":"b1","name":"Food","amount":100}]', 'no mutation')
})

test('time panel uses real deadlines only', () => {
  const s = defaultState()
  s.study.items = [{ id: 'i1', title: 'Chapter', dueDate: addDays(TODAY, 2), done: false }]
  const panel = universePanel(s, 'time', TODAY)
  assert.ok(panel.lines.some((l) => l.label === 'Due in 14 days' && l.value === '1'))
})

test('finance actions add, update and delete without touching other lists', () => {
  let s = defaultState()
  s = addFinanceEntry(s, 'budgets', { name: 'Food', amount: 100 })
  s = addFinanceEntry(s, 'savings', { name: 'Trip', amount: 50 })
  const budget = s.finance.budgets[0]
  s = updateFinanceEntry(s, 'budgets', { ...budget, amount: 120 })
  assert.equal(s.finance.budgets[0].amount, 120)
  assert.equal(s.finance.savings.length, 1, 'savings untouched')
  s = deleteFinanceEntry(s, 'budgets', budget.id)
  assert.equal(s.finance.budgets.length, 0)
  assert.equal(s.finance.savings[0].name, 'Trip')
})
