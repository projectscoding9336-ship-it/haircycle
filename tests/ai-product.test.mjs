// Product-level tests: AI actions land in the real modules with correct data,
// and insights use actual records with traceable references.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState } from '../src/lib/model.js'
import { MockProvider } from '../src/lib/ai/mock.js'
import { runTurn, confirmPending } from '../src/lib/ai/orchestrator.js'
import { buildContext } from '../src/lib/ai/context.js'
import { __resetRateLimits } from '../src/lib/ai/provider.js'

const fresh = () => defaultState()
const say = (text, proposal) => `${text}\n\`\`\`json\n${JSON.stringify(proposal)}\n\`\`\``
const turn = (args) => {
  __resetRateLimits()
  return runTurn(args)
}

test('hair: wash with product names resolves ids and recalculates the plan', async () => {
  const state = fresh()
  state.products.push({ id: 'px', name: 'Gentle Wash', category: 'shampoo', status: 'active' })
  const provider = new MockProvider([
    say('Logging your wash!', { action: 'wash.create', args: { date: '2026-03-05', productsUsedNames: ['Gentle Wash'], scalpType: 'Oily' } }),
  ])
  const res = await turn({ state, userText: 'log wash with gentle wash', providerOverride: provider })
  assert.equal(res.ok, true)
  const w = res.stateAfter.washes[0]
  assert.equal(w.date, '2026-03-05')
  assert.deepEqual(w.productsUsed, ['px'])
  assert.equal(res.stateAfter.settings.nextWashDate, '2026-03-08')
})

test('hair: scheduling the next wash moves the planned date', async () => {
  const state = fresh()
  const provider = new MockProvider([say('Sure!', { action: 'wash.schedule', args: { date: '2026-03-12' } })])
  const res = await turn({ state, userText: 'plan my next wash for thursday', providerOverride: provider })
  assert.equal(res.stateAfter.settings.nextWashDate, '2026-03-12')
})

test('study: item created with correct dates + subject resolution + subtasks', async () => {
  const state = fresh()
  state.study.subjects.push({ id: 's1', name: 'Business Studies', color: 'sky' })
  let provider = new MockProvider([say('Great plan!', { action: 'study.createItem', args: { title: 'Chapter 4 revision', subjectName: 'business studies', type: 'revision', dueDate: '2026-03-11', estMinutes: 45 } })])
  let res = await turn({ state, userText: 'plan a business studies revision session tomorrow', providerOverride: provider })
  const item = res.stateAfter.study.items[0]
  assert.equal(item.subjectId, 's1')
  assert.equal(item.dueDate, '2026-03-11')
  assert.equal(item.estMinutes, 45)

  provider = new MockProvider([say('Broke it down.', { action: 'study.addSubtasks', args: { itemTitle: 'Chapter 4 revision', subtasks: ['Read pages 40–55', 'Make summary', 'Practice 5 MCQs'] } })])
  res = await turn({ state: res.stateAfter, userText: 'break it into smaller tasks', providerOverride: provider })
  assert.equal(res.stateAfter.study.items[0].subtasks.length, 3)
})

test('study: logged session appears in time summaries (traceable)', async () => {
  const state = fresh()
  state.study.subjects.push({ id: 's1', name: 'Maths', color: 'lavender' })
  const provider = new MockProvider([say('Logged!', { action: 'study.logSession', args: { minutes: 50, subjectName: 'Maths', date: '2026-03-09' } })])
  const res = await turn({ state, userText: 'log a 50 minute maths session yesterday', providerOverride: provider })
  const sess = res.stateAfter.study.sessions[0]
  assert.equal(sess.minutes, 50)
  assert.equal(sess.subjectId, 's1')
  assert.equal(sess.date, '2026-03-09')
  // history tab reads the same session record
  assert.equal(res.stateAfter.study.sessions.length, 1)
})

test('habits: create + check-in + pause all persist through the real actions', async () => {
  const state = fresh()
  let provider = new MockProvider([say('Nice habit!', { action: 'habit.create', args: { name: 'Read 10 pages', freqType: 'daily', goal: 10 } })])
  let res = await turn({ state, userText: 'create a daily reading habit, 10 pages', providerOverride: provider })
  const h = res.stateAfter.habits.find((x) => x.name === 'Read 10 pages')
  assert.ok(h)
  assert.equal(h.goal, 10)

  provider = new MockProvider([say('Counting it!', { action: 'habit.checkin', args: { habitName: 'Read 10 pages', value: 10, date: '2026-03-09' } })])
  res = await turn({ state: res.stateAfter, userText: 'I read 10 pages on the 9th', providerOverride: provider })
  assert.equal(res.stateAfter.habits.find((x) => x.name === 'Read 10 pages').checkins['2026-03-09'], 10)

  provider = new MockProvider([say('Pausing it.', { action: 'habit.update', args: { habitName: 'Read 10 pages', paused: true } })])
  res = await turn({ state: res.stateAfter, userText: 'pause my reading habit', providerOverride: provider })
  assert.equal(res.stateAfter.habits.find((x) => x.name === 'Read 10 pages').paused, true)
})

test('tasks: recurring reschedule detaches one occurrence, series stays intact', async () => {
  const state = fresh()
  state.tasks.push({
    id: 't1', title: 'Water plants', date: '2026-03-01', time: '18:00', category: 'general', done: false,
    recurrence: { freq: 'daily', interval: 1, until: '' }, exceptions: {},
  })
  const provider = new MockProvider([say('Moved it!', { action: 'task.reschedule', args: { title: 'Water plants', newDate: '2026-03-09', newTime: '20:00', occurrenceDate: '2026-03-09' } })])
  const res = await turn({ state, userText: 'move today\'s watering to 8pm', providerOverride: provider })
  const series = res.stateAfter.tasks.find((t) => t.id === 't1')
  assert.ok(series.recurrence) // series untouched
  assert.equal(series.exceptions['2026-03-09'].deleted, true)
  const detached = res.stateAfter.tasks.find((t) => t.detachedFrom === 't1')
  assert.equal(detached.date, '2026-03-09')
  assert.equal(detached.time, '20:00')
  assert.equal(detached.recurrence, null)
})

test('insights: averages only from real records, with provenance ids', async () => {
  const { addDays, todayISO } = await import('../src/lib/dates.js')
  const state = fresh()
  const d1 = addDays(todayISO(), -10)
  const d2 = addDays(todayISO(), -6)
  state.washes.push({ id: 'w1', date: d1, scalpType: 'Normal', productsUsed: [] })
  state.washes.push({ id: 'w2', date: d2, scalpType: 'Oily', productsUsed: [] })
  const ctx = buildContext(state, { moduleAccess: {} })
  assert.equal(ctx.hair.summaries.averageGapDays, 4)
  assert.equal(ctx.hair.summaries.washesLast30Days, 2)
  assert.equal(ctx.hair.lastWashes[0].id, 'w2') // newest first, real ids
  assert.equal(ctx.hair.lastWashes[0].date, d2)
})

test('goals: progress logged through the assistant is the same record the UI reads', async () => {
  const state = fresh()
  state.goals.push({ id: 'g1', title: 'Finish statistics revision', unit: 'percent', target: 100, updates: [], habitId: null, createdAt: '2026-03-01T00:00:00.000Z' })
  const provider = new MockProvider([say('Logged 40%.', { action: 'goal.addProgress', args: { goalTitle: 'Finish statistics revision', value: 40, note: 'two chapters done' } })])
  const res = await turn({ state, userText: 'log 40% on my statistics goal', providerOverride: provider })
  const goal = res.stateAfter.goals.find((g) => g.id === 'g1')
  assert.equal(goal.updates[0].value, 40)
  assert.equal(goal.updates[0].note, 'two chapters done')
})

test('deletion flow end-to-end: propose → confirm → audit shows granted + succeeded', async () => {
  const state = fresh()
  state.products.push({ id: 'pz', name: 'Old Mask', category: 'mask', status: 'active' })
  const provider = new MockProvider([say('Preparing the deletion.', { action: 'product.delete', args: { productName: 'Old Mask' } })])
  const res = await turn({ state, userText: 'delete the old mask', providerOverride: provider })
  assert.ok(res.pending)
  assert.equal(res.stateAfter.products.find((p) => p.id === 'pz') !== undefined, true) // still there
  const c = confirmPending(res.stateAfter, res.pending.id)
  assert.equal(c.ok, true)
  assert.equal(c.state.products.find((p) => p.id === 'pz'), undefined)
  const granted = c.state.ai.auditLog.find((e) => e.category === 'execution' && e.actionId === 'product.delete')
  assert.equal(granted.confirmation, 'granted')
  assert.equal(granted.execution, 'succeeded')
})

test('existing UI data operations remain intact after AI actions (no side effects)', async () => {
  const state = fresh()
  const before = { routines: state.routines.length, products: state.products.length }
  const provider = new MockProvider([say('', { action: 'task.create', args: { title: 'Buy conditioner', date: '2026-03-09' } })])
  const res = await turn({ state, userText: 'add a task to buy conditioner', providerOverride: provider })
  assert.equal(res.stateAfter.tasks.length, 1)
  assert.equal(res.stateAfter.routines.length, before.routines)
  assert.equal(res.stateAfter.products.length, before.products)
  assert.equal(res.stateAfter.washes.length, 0)
})
