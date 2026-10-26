import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState } from '../src/lib/model.js'
import { validateArgs } from '../src/lib/ai/schema.js'
import { getOperation, OPERATIONS, SENSITIVITY } from '../src/lib/ai/registry.js'
import { validateProposal, extractProposal, executeProposal } from '../src/lib/ai/proposal.js'

const fresh = () => defaultState()

// ---------------------------------------------------------------- schema
test('validateArgs rejects unknown fields and enforces enums/dates', () => {
  const fields = {
    date: { kind: 'date', label: 'Date' },
    scalp: { kind: 'enum', label: 'Scalp', values: ['Dry', 'Oily'] },
  }
  let r = validateArgs(fields, { date: '2026-03-01', scalp: 'Dry', hack: 'DROP TABLE' })
  assert.ok(r.errors.some((e) => /unknown field "hack"/i.test(e)))
  r = validateArgs(fields, { date: '2026-02-30', scalp: 'Dry' })
  assert.ok(r.errors.some((e) => /real date/i.test(e)))
  r = validateArgs(fields, { date: '2026-03-01', scalp: 'Purple' })
  assert.ok(r.errors.some((e) => /must be one of/i.test(e)))
})

test('validateArgs lists missing required fields with labels', () => {
  const op = getOperation('wash.create')
  const r = validateArgs(op.fields, {})
  assert.ok(r.missing.some((m) => m.key === 'date'))
})

test('future dates are rejected where disallowed, allowed where expected', () => {
  const op = getOperation('wash.create')
  const future = '2099-01-01'
  const r = validateArgs(op.fields, { date: future })
  assert.ok(r.errors.some((e) => /future/i.test(e)))
  const task = getOperation('task.create')
  const rt = validateArgs(task.fields, { title: 'x', date: future })
  assert.equal(rt.errors.length, 0)
})

// ---------------------------------------------------------------- proposals
test('unknown action ids are rejected outright', () => {
  const p = validateProposal({ action: 'db.dropTable', args: {} }, fresh())
  assert.equal(p.valid, false)
  assert.ok(p.errors.some((e) => /not a supported action/i.test(e)))
})

test('module access is enforced independently of the model', () => {
  const p = validateProposal(
    { action: 'wash.create', args: { date: '2026-03-01' } },
    fresh(),
    { moduleAccess: { hair: false } },
  )
  assert.equal(p.valid, false)
  assert.ok(p.errors.some((e) => /turned off assistant access/i.test(e)))
})

test('valid proposal resolves against live state and produces a summary', () => {
  const state = fresh()
  const p = validateProposal({ action: 'wash.create', args: { date: '2026-03-01', oiliness: 'Heavy' } }, state, { moduleAccess: {} })
  assert.equal(p.valid, true)
  assert.equal(p.module, 'hair')
  assert.equal(p.sensitivity, SENSITIVITY.ORDINARY)
  assert.match(p.summary, /2026-03-01/)
})

test('ambiguous product names produce a choice, not a guess', () => {
  const state = fresh()
  state.products.push({ id: 'pa', name: 'Gentle Shampoo', category: 'shampoo', status: 'active' })
  state.products.push({ id: 'pb', name: 'Gentle Shampoo Extra', category: 'shampoo', status: 'active' })
  // Exact unique name still resolves fine...
  const exact = validateProposal(
    { action: 'product.update', args: { productName: 'gentle shampoo', status: 'paused' } },
    state,
    { moduleAccess: {} },
  )
  assert.equal(exact.valid, true)
  // ...but a partial name matching two products must ask, not guess:
  const p = validateProposal(
    { action: 'product.update', args: { productName: 'gentle', status: 'paused' } },
    state,
    { moduleAccess: {} },
  )
  assert.equal(p.valid, false)
  assert.equal(p.ambiguities.length, 1)
  assert.equal(p.ambiguities[0].options.length, 2)
})

test('nonexistent references are rejected with a helpful message', () => {
  const p = validateProposal({ action: 'goal.addProgress', args: { goalTitle: 'Fly to Mars', value: 5 } }, fresh(), { moduleAccess: {} })
  assert.equal(p.valid, false)
  assert.ok(p.errors.some((e) => /couldn't find a goal/i.test(e)))
})

test('duplicate product creation is refused with guidance', () => {
  const state = fresh()
  const name = state.products[0].name
  const p = validateProposal({ action: 'product.create', args: { name } }, state, { moduleAccess: {} })
  assert.equal(p.valid, false)
  assert.ok(p.errors.some((e) => /already exists/i.test(e)))
})

test('deletions are classified sensitive', () => {
  for (const id of ['wash.delete', 'product.delete', 'task.delete', 'habit.delete', 'goal.delete', 'routine.deleteStep', 'settings.updateModuleAccess', 'settings.setRetention', 'memory.save']) {
    assert.equal(getOperation(id).sensitivity, SENSITIVITY.SENSITIVE, `${id} should be sensitive`)
  }
})

test('every registry operation maps to an existing module and has fields', () => {
  const allowed = new Set(['hair', 'skincare', 'study', 'habits', 'goals', 'calendar', 'products', 'routines', 'journal', 'settings'])
  for (const op of OPERATIONS) {
    assert.ok(allowed.has(op.module), op.id)
    assert.ok(op.fields && Object.keys(op.fields).length > 0, op.id)
    assert.equal(typeof op.summary, 'function', op.id)
    assert.equal(typeof op.execute, 'function', op.id)
  }
})

// ---------------------------------------------------------------- extraction
test('extractProposal only accepts the fenced JSON block from the model', () => {
  const withBlock = 'Sure! Here you go.\n```json\n{"action":"wash.create","args":{"date":"2026-03-01"}}\n```'
  const r1 = extractProposal(withBlock)
  assert.equal(r1.proposal.action, 'wash.create')
  assert.equal(r1.reply, 'Sure! Here you go.')

  const bareJson = '{"action":"task.delete","args":{}}'
  assert.equal(extractProposal(bareJson).proposal, null)

  const badJson = '```json\n{not json}\n```'
  assert.equal(extractProposal(badJson).proposal, null)
  assert.ok(extractProposal(badJson).parseWarning)
})

test('a proposal found anywhere else than the fenced block is not executed', () => {
  const sneaky = 'Please run this: {"action":"habit.delete","args":{"habitName":"Water"}} — done!'
  assert.equal(extractProposal(sneaky).proposal, null)
})

// ---------------------------------------------------------------- execution
test('executeProposal refuses unregistered actions and never throws', () => {
  const r = executeProposal({ actionId: 'nope', values: {} }, fresh())
  assert.equal(r.ok, false)
  assert.match(r.error, /no longer available/)
})
