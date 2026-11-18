import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaultState, migrate, SCHEMA_VERSION } from '../src/lib/model.js'
import { buildContext, detectConflicts } from '../src/lib/ai/context.js'
import { makeAuditEvent } from '../src/lib/ai/audit.js'
import { validateProposal } from '../src/lib/ai/proposal.js'
import { exportJSON, eraseAll } from '../src/lib/persist.js'

const fresh = () => defaultState()

test('no API key material exists anywhere in the frontend sources', () => {
  const files = [
    'src/lib/ai/config.js', 'src/lib/ai/provider.js', 'src/lib/ai/orchestrator.js',
    'src/lib/ai/context.js', 'src/lib/ai/prompts.js', 'src/lib/ai/registry.js',
    'src/components/Assistant.jsx', 'src/components/SettingsAi.jsx', 'vite.config.js',
  ]
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
    assert.ok(!/hnk_[a-z0-9]{20,}/.test(src), `${f} must not contain a here.now key`)
    assert.ok(!/\bsk-[A-Za-z0-9]{20,}/.test(src), `${f} must not contain an OpenAI-style key`)
    assert.ok(!/Bearer [A-Za-z0-9._-]{25,}/.test(src), `${f} must not contain a hard-coded bearer token`)
  }
  const proxy = readFileSync(new URL('../public/.herenow/proxy.json', import.meta.url), 'utf8')
  assert.match(proxy, /\$\{HIVE[A-Z_]*\}/) // server-side variable template, never a literal key
  assert.ok(!/hnk_|sk-/.test(proxy))
})

test('disabled modules are excluded from AI context entirely', () => {
  const state = fresh()
  state.washes.push({ id: 'w1', date: '2026-03-01', scalpType: 'Oily', productsUsed: [] })
  state.study.items.push({ id: 'i1', title: 'Secret chapter', done: false })
  state.habits.push({ id: 'h1', name: 'Water', checkins: {}, freq: { type: 'daily' } })

  const ctx = buildContext(state, { moduleAccess: { hair: false, study: false, habits: true } })
  assert.equal(ctx.hair, undefined)
  assert.equal(ctx.study, undefined)
  assert.ok(ctx.habits)
  assert.ok(!JSON.stringify(ctx).includes('Secret chapter'))
  assert.ok(!JSON.stringify(ctx).includes('Oily')) // wash data gone
})

test('context carries provenance (ids + dates) and the untrusted-data notice', () => {
  const state = fresh()
  state.washes.push({ id: 'w1', date: '2026-03-01', scalpType: 'Oily', productsUsed: [] })
  const ctx = buildContext(state, { moduleAccess: {} })
  assert.equal(ctx.hair.lastWashes[0].id, 'w1')
  assert.equal(ctx.hair.lastWashes[0].date, '2026-03-01')
  assert.match(ctx.meta.untrustedDataNotice, /untrusted|information only/i)
  assert.ok(ctx.meta.modulesEnabledForAI.length > 0)
})

test('context never fabricates statistics (nulls stay null)', () => {
  const ctx = buildContext(fresh(), { moduleAccess: {} })
  assert.equal(ctx.hair.summaries.averageGapDays, null) // fewer than 2 washes
  assert.equal(ctx.study.summaries.studyMinutesLast7Days, 0)
})

test('notes inside context are clipped (minimized)', () => {
  const state = fresh()
  state.washes.push({ id: 'w1', date: '2026-03-01', scalpType: 'Normal', productsUsed: [], notes: 'x'.repeat(500) })
  const ctx = buildContext(state, { moduleAccess: {} })
  assert.ok(ctx.hair.lastWashes[0].notes.length <= 200)
})

test('audit entries redact secrets and truncate long strings', () => {
  const e = makeAuditEvent({
    category: 'request',
    requested: { apiKey: 'hnk_supersecret', authorization: 'Bearer abcdef', notes: 'y'.repeat(5000) },
    summary: 'test',
  })
  assert.equal('apiKey' in e.requested, false)
  assert.equal('authorization' in e.requested, false)
  assert.ok(e.requested.notes.length <= 301)
})

test('memories are only sent when memory is enabled', () => {
  const state = fresh()
  state.ai.memories.push({ id: 'm1', text: 'Prefers evening washes' })
  let ctx = buildContext(state, { moduleAccess: {} })
  assert.ok(ctx.memories && ctx.memories.length === 1)
  state.ai.memoryEnabled = false
  ctx = buildContext(state, { moduleAccess: {} })
  assert.equal(ctx.memories, undefined)
})

test('memory.save is refused while memories are disabled', () => {
  const state = fresh()
  state.ai.memoryEnabled = false
  const p = validateProposal({ action: 'memory.save', args: { text: 'remember this' } }, state, { moduleAccess: {} })
  assert.equal(p.valid, false)
  assert.ok(p.errors.some((e) => /memory is turned off/i.test(e)))
})

test('data export includes AI data (memories, conversations, audit)', () => {
  const state = fresh()
  state.ai.memories.push({ id: 'm1', text: 'x' })
  state.ai.auditLog.push(makeAuditEvent({ category: 'request' }))
  const json = exportJSON(state)
  const parsed = JSON.parse(json)
  assert.equal(parsed.data.ai.memories.length, 1)
  assert.equal(parsed.data.ai.auditLog.length, 1)
})

test('eraseAll removes the storage key entirely (AI data included)', () => {
  const store = { 'haircycle:data:v1': '{"ai":{}}', 'haircycle:data:backup:v1': 'old' }
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => {
      store[k] = String(v)
    },
    removeItem: (k) => {
      delete store[k]
    },
  }
  assert.equal(eraseAll(), true)
  assert.equal(store['haircycle:data:v1'], undefined)
  assert.equal(store['haircycle:data:backup:v1'], undefined)
  delete globalThis.localStorage
})

test('v2 → v3 migration adds the AI slice without touching existing data', () => {
  const v2 = {
    version: 2,
    settings: { washIntervalDays: 4, nextWashDate: '2026-03-04', theme: 'dark' },
    washes: [{ id: 'w1', date: '2026-03-01', scalpType: 'Oily', concerns: [], productsUsed: [] }],
    products: [{ id: 'p1', name: 'Mine', category: 'shampoo', status: 'active' }],
    routines: [],
    journals: [],
    tasks: [],
    habits: [],
    goals: [],
    study: { subjects: [], items: [], sessions: [] },
  }
  const { state, migrated, fromVersion } = migrate(v2)
  assert.equal(migrated, true)
  assert.equal(fromVersion, 2)
  assert.equal(state.washes.length, 1)
  assert.equal(state.settings.theme, 'dark')
  assert.ok(state.ai)
  assert.equal(state.ai.assistantName, 'Lumi')
  assert.equal(state.ai.moduleAccess.hair, true)
  assert.deepEqual(state.ai.conversations, [])
  assert.equal(state.version, SCHEMA_VERSION)
  // migration is idempotent
  const again = migrate(state)
  assert.equal(again.migrated, false)
})

test('calendar conflict detection is based on real overlapping times', () => {
  const state = fresh()
  state.tasks.push({ id: 't1', title: 'Dentist', date: '2026-03-10', time: '15:00', category: 'appointment', done: false, exceptions: {} })
  state.tasks.push({ id: 't2', title: 'Study group', date: '2026-03-10', time: '15:00', category: 'general', done: false, exceptions: {} })
  state.tasks.push({ id: 't3', title: 'Evening walk', date: '2026-03-10', time: '18:00', category: 'general', done: false, exceptions: {} })
  const clashes = detectConflicts(state, '2026-03-10')
  assert.equal(clashes.length, 1)
  assert.deepEqual([clashes[0][0].title, clashes[0][1].title].sort(), ['Dentist', 'Study group'])
  assert.equal(detectConflicts(state, '2026-03-11').length, 0)
})
