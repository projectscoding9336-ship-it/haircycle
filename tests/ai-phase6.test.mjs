// Phase 6 evidence: authorized historical retrieval + structured entry
// creation. Each test drives the FULL pipeline (context → provider → extract →
// validate against live records → execute → audit) with a mocked model, so the
// assertions are about the app's guarantees, not the model's behaviour.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState } from '../src/lib/model.js'
import { MockProvider } from '../src/lib/ai/mock.js'
import { __resetRateLimits } from '../src/lib/ai/provider.js'
import { runTurn } from '../src/lib/ai/orchestrator.js'
import { buildContext } from '../src/lib/ai/context.js'

const fresh = () => defaultState()
const turn = (state, text, provider, extra = {}) => {
  __resetRateLimits()
  return runTurn({ state, userText: text, providerOverride: provider, ...extra })
}
const execEvent = (state) => state.ai.auditLog.find((e) => e.category === 'execution' && e.execution === 'succeeded')

test('products: create by name lands in products with an audit trail', async () => {
  const state = fresh()
  const provider = new MockProvider(['Adding it now.\n```json\n{"action":"product.create","args":{"name":"Rice Water Rinse","category":"treatment","purpose":"after wash"}}\n```'])
  const res = await turn(state, 'Add Rice Water Rinse to my products', provider)
  assert.equal(res.executed !== null, true)
  const created = res.stateAfter.products.find((p) => p.name === 'Rice Water Rinse')
  assert.ok(created, 'product exists in the products collection')
  assert.equal(created.category, 'treatment')
  const evt = execEvent(res.stateAfter)
  assert.ok(evt)
  assert.equal(evt.actionId, 'product.create')
  assert.equal(evt.module, 'products')
  assert.equal(evt.targetRef, created.id)
})

test('routines: step resolves the routine AND product from existing records', async () => {
  const state = fresh()
  // Existing records used for resolution: a routine + a product by name.
  state.routines = [{ id: 'r1', name: 'Wash day', category: 'wash', icon: '💧', steps: [] }]
  state.products = [{ id: 'p1', name: 'Everyday Shampoo', category: 'shampoo', status: 'active' }]
  const provider = new MockProvider(['```json\n{"action":"routine.addStep","args":{"routineName":"wash day","title":"Shampoo roots","time":"08:00","durationMin":3,"productName":"everyday shampoo"}}\n```'])
  const res = await turn(state, 'Add a shampoo step to my wash day routine', provider)
  assert.ok(res.executed, 'ordinary action executed')
  const routine = res.stateAfter.routines.find((r) => r.id === 'r1')
  const step = routine.steps.find((s) => s.title === 'Shampoo roots')
  assert.ok(step)
  assert.equal(step.productId, 'p1', 'step linked to the existing product by name')
  assert.equal(step.time, '08:00')
  assert.equal(res.stateAfter.products.length, 1, 'no duplicate product was created')
})

test('calendar: task.create + task.reschedule keep one underlying record', async () => {
  const state = fresh()
  const p1 = new MockProvider(['```json\n{"action":"task.create","args":{"title":"Dentist","date":"2099-01-10","time":"15:00","category":"appointment"}}\n```'])
  const r1 = await turn(state, 'Add a dentist appointment on 2099-01-10 at 15:00', p1)
  assert.ok(r1.executed)
  const task = r1.stateAfter.tasks.find((t) => t.title === 'Dentist')
  assert.ok(task)

  const p2 = new MockProvider(['```json\n{"action":"task.reschedule","args":{"title":"Dentist","newDate":"2099-01-12","newTime":"16:00"}}\n```'])
  const r2 = await turn(r1.stateAfter, 'Move my dentist appointment to 2099-01-12 at 16:00', p2)
  assert.ok(r2.executed)
  assert.equal(r2.stateAfter.tasks.length, 1, 'reschedule edited the record — no duplicate')
  const moved = r2.stateAfter.tasks[0]
  assert.equal(moved.date, '2099-01-12')
  assert.equal(moved.time, '16:00')
  const rescheduleEvt = r2.stateAfter.ai.auditLog.find((e) => e.actionId === 'task.reschedule' && e.execution === 'succeeded')
  assert.ok(rescheduleEvt, 'reschedule audited')
  assert.equal(rescheduleEvt.targetRef, moved.id)
})

test('study: item created under an existing subject; session logged as real minutes', async () => {
  const state = fresh()
  state.study.subjects = [{ id: 'sub1', name: 'Mathematics', color: 'lavender' }]
  const p1 = new MockProvider(['```json\n{"action":"study.createItem","args":{"title":"Revise algebra","subjectName":"mathematics","type":"revision","dueDate":"2099-02-01","estMinutes":45,"priority":"high"}}\n```'])
  const r1 = await turn(state, 'Schedule Mathematics revision for 2099-02-01, 45 minutes', p1)
  assert.ok(r1.executed)
  const item = r1.stateAfter.study.items.find((i) => i.title === 'Revise algebra')
  assert.ok(item)
  assert.equal(item.subjectId, 'sub1', 'linked to the existing subject')
  assert.equal(item.estMinutes, 45)

  const p2 = new MockProvider(['```json\n{"action":"study.logSession","args":{"minutes":30,"subjectName":"Mathematics","note":"algebra drills"}}\n```'])
  const r2 = await turn(r1.stateAfter, 'I just studied maths for 30 minutes', p2)
  assert.ok(r2.executed)
  const sess = r2.stateAfter.study.sessions[0]
  assert.equal(sess.minutes, 30)
  assert.equal(sess.subjectId, 'sub1')
  assert.ok(sess.date, 'session carries a real date')
})

test('habits: create + check-in flow through with the habit id bound', async () => {
  const state = fresh()
  const p1 = new MockProvider(['```json\n{"action":"habit.create","args":{"name":"Read 10 pages","freqType":"daily","goal":0}}\n```'])
  const r1 = await turn(state, 'Create a daily reading habit', p1)
  assert.ok(r1.executed)
  const habit = r1.stateAfter.habits.find((h) => h.name === 'Read 10 pages')
  assert.ok(habit)
  assert.equal(execEvent(r1.stateAfter).targetRef, habit.id)

  const p2 = new MockProvider(['```json\n{"action":"habit.checkin","args":{"habitName":"read 10 pages"}}\n```'])
  const r2 = await turn(r1.stateAfter, 'I read today', p2)
  assert.ok(r2.executed)
  const after = r2.stateAfter.habits.find((h) => h.id === habit.id)
  const checkedDates = Object.keys(after.checkins || {})
  assert.equal(checkedDates.length, 1, 'exactly one check-in recorded (today)')
})

test('goals: created and linked to an existing habit; progress logged against the goal id', async () => {
  const state = fresh()
  state.habits = [{ id: 'h1', name: 'Read 10 pages', icon: '🌱', color: 'sage', freq: { type: 'daily', days: [], timesPerWeek: 3 }, goal: 0, checkins: {}, paused: false, archived: false, reminder: { on: false, time: '20:00' } }]
  const p1 = new MockProvider(['```json\n{"action":"goal.create","args":{"title":"Read 12 books","target":12,"unit":"count","targetDate":"2099-12-31","habitName":"read 10 pages"}}\n```'])
  const r1 = await turn(state, 'Set a goal to read 12 books this year, linked to my reading habit', p1)
  assert.ok(r1.executed)
  const goal = r1.stateAfter.goals[0]
  assert.equal(goal.habitId, 'h1', 'goal linked to the existing habit by name')
  assert.equal(goal.target, 12)

  const p2 = new MockProvider(['```json\n{"action":"goal.addProgress","args":{"goalTitle":"read 12 books","value":3,"note":"three books done"}}\n```'])
  const r2 = await turn(r1.stateAfter, 'I finished 3 books', p2)
  assert.ok(r2.executed)
  assert.equal(r2.stateAfter.goals[0].updates[0].value, 3)
  assert.equal(execEvent(r2.stateAfter).targetRef, goal.id)
})

test('journal & settings: entries in their own modules, preference changes stay ordinary', async () => {
  const state = fresh()
  const p1 = new MockProvider(['```json\n{"action":"journal.add","args":{"type":"scalp","answers":{"itching":"Mild"},"notes":"slightly itchy today"}}\n```'])
  const r1 = await turn(state, 'My scalp is a bit itchy today, note it', p1)
  assert.ok(r1.executed)
  assert.equal(r1.stateAfter.journals.length, 1)
  assert.equal(r1.stateAfter.journals[0].type, 'scalp')

  const p2 = new MockProvider(['```json\n{"action":"settings.setPreference","args":{"assistantName":"Sage"}}\n```'])
  const r2 = await turn(r1.stateAfter, 'Call yourself Sage from now on', p2)
  assert.ok(r2.executed)
  assert.equal(r2.stateAfter.ai.assistantName, 'Sage')
  assert.ok(!r2.pending, 'assistant name is an ordinary preference, no confirmation needed')
})

test('module access off: creation is refused even when the model proposes it', async () => {
  const state = fresh()
  state.ai.moduleAccess = { ...state.ai.moduleAccess, products: false }
  const provider = new MockProvider(['```json\n{"action":"product.create","args":{"name":"Sneaky Product"}}\n```'])
  const res = await turn(state, 'add a product', provider)
  assert.equal(res.executed, null)
  assert.equal(res.stateAfter.products.find((p) => p.name === 'Sneaky Product'), undefined)
  assert.ok(res.proposal.errors.some((e) => /turned off assistant access/i.test(e)))
})

test('retrieval: only existing ids are accepted — unknown names are errors, not silent creation', async () => {
  const state = fresh()
  const provider = new MockProvider(['```json\n{"action":"study.createItem","args":{"title":"Chapter 9","subjectName":"Physics"}}\n```'])
  const res = await turn(state, 'add chapter 9 for physics', provider)
  assert.equal(res.executed, null)
  assert.ok(res.proposal.errors.some((e) => /couldn't find a subject/i.test(e)))
  assert.equal(res.stateAfter.study.items.length, 0)
})

test('retrieval: context stays bounded even with lots of records', () => {
  const state = fresh()
  for (let i = 0; i < 80; i++) {
    state.washes.push({ id: `w${i}`, date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, scalpType: 'Normal' })
  }
  for (let i = 0; i < 60; i++) {
    state.study.items.push({ id: `i${i}`, title: `Item ${i}`, done: false })
  }
  state.habits = Array.from({ length: 40 }, (_, i) => ({ id: `h${i}`, name: `Habit ${i}`, checkins: {}, freq: { type: 'daily' } }))
  const ctx = buildContext(state, { moduleAccess: {} })
  assert.ok(ctx.hair.lastWashes.length <= 6, 'washes capped')
  assert.ok(ctx.study.items.length <= 25, 'study items capped')
  assert.ok(ctx.habits.list.length <= 30, 'habits capped')
  assert.ok(JSON.stringify(ctx).length <= 16000, 'overall context stays small')
})
