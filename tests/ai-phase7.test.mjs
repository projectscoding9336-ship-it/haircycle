// Phase 7 evidence: the problem-solving engine and what-if simulations.
// Analyzers must be based on real records only, name hypotheses as hypotheses,
// and never shame; simulations must be pure (they never write) and must return
// an exact mapped action the user can later apply through the normal pipeline.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultState } from '../src/lib/model.js'
import { MockProvider } from '../src/lib/ai/mock.js'
import { __resetRateLimits } from '../src/lib/ai/provider.js'
import { runTurn, executeValidated } from '../src/lib/ai/orchestrator.js'
import { validateProposal, extractProposal } from '../src/lib/ai/proposal.js'
import {
  analyzeCalendar, analyzeGoals, analyzeHair, analyzeHabits, analyzeSkincare, analyzeStudy,
  localInsights, measuredStudyCapacity, runSimulation, validateSimulation,
} from '../src/lib/ai/solver.js'
import { addDays, todayISO } from '../src/lib/dates.js'

const TODAY = '2026-05-04' // Monday
const NO_SHAME = /lazi|lazy|undisciplin|careless|excuse|weak-willed|should have/i

const fresh = () => defaultState()
const allText = (f) => JSON.stringify(f)

const habit = (over = {}) => ({
  id: 'h1', name: 'Read', icon: '🌱', color: 'sage', freq: { type: 'daily', days: [], timesPerWeek: 3 },
  goal: 0, checkins: {}, paused: false, archived: false, reminder: { on: false, time: '20:00' }, ...over,
})

const task = (over = {}) => ({
  id: 't1', title: 'Task', date: TODAY, time: '', durationMin: null, done: false,
  recurrence: null, exceptions: {}, category: 'general', notes: '', ...over,
})

// ---------------------------------------------------------------- capacity
test('study capacity is measured from real sessions — null without evidence', () => {
  const s = fresh()
  assert.equal(measuredStudyCapacity(s, TODAY), null)
  s.study.sessions = [
    { id: 'x1', date: addDays(TODAY, -1), minutes: 60 },
    { id: 'x2', date: addDays(TODAY, -3), minutes: 30 },
  ]
  const cap = measuredStudyCapacity(s, TODAY)
  assert.equal(cap.totalMinutes, 90)
  assert.equal(cap.daysWithSessions, 2)
  assert.equal(cap.perActiveDayMinutes, 45)
})

// ---------------------------------------------------------------- study
test('study: pile-up, overdue and long blocks are detected with real numbers', () => {
  const s = fresh()
  s.study.sessions = [{ id: 'x1', date: addDays(TODAY, -2), minutes: 60 }]
  s.study.items = [
    { id: 'i1', title: 'Overdue essay', done: false, dueDate: addDays(TODAY, -2), estMinutes: 40 },
    { id: 'i2', title: 'Maths revision', done: false, dueDate: '2026-05-06', estMinutes: 45 },
    { id: 'i3', title: 'Physics problems', done: false, dueDate: '2026-05-06', estMinutes: 30 },
    { id: 'i4', title: 'History chapter', done: false, dueDate: '2026-05-06', estMinutes: 30 },
    { id: 'i5', title: 'Big project', done: false, dueDate: '2026-05-08', estMinutes: 150 },
  ]
  const findings = analyzeStudy(s, TODAY)
  const ids = findings.map((f) => f.id)
  assert.ok(ids.includes('study.overdue'))
  assert.ok(ids.includes('study.pileup.2026-05-06'))
  assert.ok(ids.includes('study.longblocks'))
  const pileup = findings.find((f) => f.id === 'study.pileup.2026-05-06')
  assert.ok(pileup.title.includes('3 items'))
  assert.ok(pileup.title.includes('105 minutes'), 'total minutes are real')
  assert.ok(pileup.facts.some((x) => x.includes('~45 min')), 'per-item estimates are real')
  assert.ok(pileup.facts.some((x) => x.includes('60 minutes on a study day')), 'capacity grounded in logged sessions')
  assert.ok(pileup.options.length >= 2 && pileup.options.every((o) => o.pros && o.cons), 'every option has trade-offs')
  assert.doesNotMatch(allText(findings), NO_SHAME)
})

test('study: no capacity claim when nothing was ever logged', () => {
  const s = fresh()
  s.study.items = [
    { id: 'i1', title: 'A', done: false, dueDate: '2026-05-06', estMinutes: 45 },
    { id: 'i2', title: 'B', done: false, dueDate: '2026-05-06', estMinutes: 45 },
  ]
  const pileup = analyzeStudy(s, TODAY).find((f) => f.id.startsWith('study.pileup'))
  assert.ok(pileup.facts.some((x) => x.includes("can't estimate")))
})

// ---------------------------------------------------------------- habits
test('habits: repeated same-weekday misses are surfaced neutrally', () => {
  const s = fresh()
  const checkins = {}
  for (let i = 1; i <= 28; i++) {
    const iso = addDays(TODAY, -i)
    const dow = new Date(iso + 'T00:00:00').getDay()
    if (dow !== 2) checkins[iso] = true // missed every Tuesday
  }
  s.habits = [habit({ checkins })]
  const findings = analyzeHabits(s, TODAY)
  assert.equal(findings.length, 1)
  const f = findings[0]
  assert.match(f.title, /missed on Tuesdays/i)
  assert.ok(f.facts.some((x) => /Missed 4 of the last 4 Tuesdays/.test(x)))
  assert.ok(f.hypotheses.some((x) => /may be|record shows when, not why/i.test(x)), 'hypothesis is labelled as such')
  assert.ok(f.options.some((o) => /Move .* off Tuesdays/.test(o.label)))
  assert.ok(f.options[0].cons.includes('history and streak stay intact'))
  assert.doesNotMatch(allText(findings), NO_SHAME)
})

test('habits: a healthy habit produces no findings', () => {
  const s = fresh()
  const checkins = {}
  for (let i = 1; i <= 28; i++) checkins[addDays(TODAY, -i)] = true
  s.habits = [habit({ checkins })]
  assert.deepEqual(analyzeHabits(s, TODAY), [])
})

// ---------------------------------------------------------------- calendar
test('calendar: an overlap is reported with free alternative windows', () => {
  const s = fresh()
  s.tasks = [
    task({ id: 'a', title: 'Tutoring', time: '16:00', durationMin: 60 }),
    task({ id: 'b', title: 'Call', time: '16:30', durationMin: 30 }),
  ]
  const findings = analyzeCalendar(s, TODAY)
  assert.equal(findings.length, 1)
  assert.match(findings[0].title, /overlap today/i)
  assert.ok(findings[0].slots.length >= 1, 'offers at least one free window')
  assert.ok(findings[0].options[0].label.includes(findings[0].slots[0].from), 'option quotes a concrete slot')
  assert.doesNotMatch(allText(findings), NO_SHAME)
})

test('calendar: no conflict, no finding', () => {
  const s = fresh()
  s.tasks = [task({ id: 'a', title: 'A', time: '16:00', durationMin: 30 })]
  assert.deepEqual(analyzeCalendar(s, TODAY), [])
})

// ---------------------------------------------------------------- goals
test('goals: past-due and pace-gap goals get honest, measured findings', () => {
  const s = fresh()
  s.goals = [
    { id: 'g1', title: 'Finish workbook', target: 100, unit: 'percent', targetDate: addDays(TODAY, -3), createdAt: '2026-03-01T00:00:00.000Z', updates: [{ value: 40, date: addDays(TODAY, -5) }] },
    { id: 'g2', title: 'Read books', target: 12, unit: 'count', targetDate: addDays(TODAY, 10), createdAt: '2026-04-04T00:00:00.000Z', habitId: 'h1' },
  ]
  s.habits = [habit({ id: 'h1', name: 'Read', checkins: { [addDays(TODAY, -1)]: true, [addDays(TODAY, -2)]: true } })] // 2 of 12
  const findings = analyzeGoals(s, TODAY)
  const past = findings.find((f) => f.id === 'goal.pastdue.g1')
  assert.ok(past)
  assert.ok(past.facts.some((x) => x.includes('current progress 40')))
  const pace = findings.find((f) => f.id === 'goal.pace.g2')
  assert.ok(pace)
  assert.ok(pace.facts.some((x) => x.includes('check-ins')), 'linked-habit progress comes from real check-ins')
  assert.ok(pace.options.length >= 2)
  assert.doesNotMatch(allText(findings), NO_SHAME)
})

// ---------------------------------------------------------------- hair & skin
test('hair: reaction notes and interval drift are reported without diagnosis', () => {
  const s = fresh()
  s.products = [{ id: 'p1', name: 'Strong Shampoo', category: 'shampoo', status: 'active', reactions: 'scalp felt tight and itchy' }]
  s.washes = [
    { id: 'w1', date: addDays(TODAY, -10), scalpType: 'Normal', itching: 'None', productsUsed: [] },
    { id: 'w2', date: addDays(TODAY, -5), scalpType: 'Normal', itching: 'None', productsUsed: [] },
    { id: 'w3', date: addDays(TODAY, -1), scalpType: 'Normal', itching: 'Mild', productsUsed: [] },
  ]
  const findings = analyzeHair(s, TODAY)
  const reactions = findings.find((f) => f.id === 'hair.reactions')
  assert.ok(reactions)
  assert.ok(reactions.hypotheses.some((x) => /not possible to know whether the product caused it/i.test(x)), 'no diagnosis, explicit uncertainty')
  const interval = findings.find((f) => f.id === 'hair.interval')
  assert.ok(interval, '5-day real spacing vs 3-day plan is flagged')
  assert.doesNotMatch(allText(findings), /you have|condition|fungus|infection/i)
})

test('skincare: recorded skin-product reactions are summarised neutrally', () => {
  const s = fresh()
  s.products = [{ id: 'p1', name: 'Day Cream', category: 'moisturizer', status: 'active', reactions: 'slight stinging' }]
  const findings = analyzeSkincare(s, TODAY)
  assert.equal(findings.length, 1)
  assert.match(findings[0].title, /1 skincare product/)
  assert.ok(findings[0].hypotheses.some((x) => /do not establish a cause/i.test(x)))
})

// ---------------------------------------------------------------- assembly gates
test('localInsights respects AI permissions AND app module toggles', () => {
  const s = fresh()
  s.tasks = [task({ id: 'a', title: 'Tutoring', time: '16:00', durationMin: 60 }), task({ id: 'b', title: 'Call', time: '16:30', durationMin: 30 })]
  s.habits = [habit({ checkins: {} })]
  const on = localInsights(s, { moduleAccess: {}, today: TODAY })
  assert.ok(on.some((f) => f.module === 'calendar'))
  const offAI = localInsights(s, { moduleAccess: { calendar: false }, today: TODAY })
  assert.ok(!offAI.some((f) => f.module === 'calendar'))
  const offApp = localInsights({ ...s, settings: { ...s.settings, modules: { ...s.settings.modules, habits: false } } }, { moduleAccess: {}, today: TODAY })
  assert.ok(!offApp.some((f) => f.module === 'habits'))
})

// ---------------------------------------------------------------- simulation validation
test('simulations: unknown kinds and disabled modules are rejected', () => {
  const s = fresh()
  let v = validateSimulation({ simulate: 'db.reset', args: {} }, s, { moduleAccess: {} })
  assert.equal(v.valid, false)
  assert.ok(v.errors.some((e) => /not a simulation/i.test(e)))
  v = validateSimulation({ simulate: 'wash.move', args: { newDate: '2026-05-20' } }, s, { moduleAccess: { hair: false } })
  assert.equal(v.valid, false)
  assert.ok(v.errors.some((e) => /turned off/i.test(e)))
})

test('simulations: task.move resolves by title and reports ambiguity instead of guessing', () => {
  const s = fresh()
  s.tasks = [
    task({ id: 'a', title: 'Physics revision', date: '2026-05-06' }),
    task({ id: 'b', title: 'Physics revision part 2', date: '2026-05-07' }),
  ]
  const v = validateSimulation({ simulate: 'task.move', args: { taskTitle: 'physics', newDate: '2026-05-09' } }, s, { moduleAccess: {} })
  assert.equal(v.valid, false)
  assert.equal(v.ambiguities.length, 1)
  assert.equal(v.ambiguities[0].options.length, 2)
})

test('simulations: habit.reduce requires an actual change', () => {
  const s = fresh()
  s.habits = [habit({})]
  const v = validateSimulation({ simulate: 'habit.reduce', args: { habitName: 'read' } }, s, { moduleAccess: {} })
  assert.equal(v.valid, false)
  assert.ok(v.errors.some((e) => /new frequency/i.test(e)))
})

// ---------------------------------------------------------------- purity + projections
test('simulations never mutate state — every kind is pure', () => {
  const s = fresh()
  s.habits = [habit({ freq: { type: 'daily', days: [], timesPerWeek: 3 } })]
  s.tasks = [task({ id: 'a', title: 'Tutoring', time: '16:00', durationMin: 60 })]
  s.washes = [{ id: 'w1', date: addDays(TODAY, -2), scalpType: 'Normal', productsUsed: [] }]
  s.study.items = [{ id: 'i1', title: 'Essay', done: false, dueDate: addDays(TODAY, 2), estMinutes: 60 }]
  const snapshot = JSON.stringify(s)
  for (const [kind, args] of [
    ['wash.move', { newDate: addDays(todayISO(), 3) }],
    ['task.move', { taskTitle: 'Tutoring', newDate: addDays(todayISO(), 1), newTime: '17:00' }],
    ['habit.reduce', { habitName: 'Read', freqType: 'weekdays', days: [1, 3, 5] }],
    ['study.fitCheck', { withinDays: 3 }],
  ]) {
    const v = validateSimulation({ simulate: kind, args }, s, { moduleAccess: {} })
    assert.equal(v.valid, true, `${kind} validates`)
    runSimulation(v, s, TODAY)
  }
  assert.equal(JSON.stringify(s), snapshot, 'state unchanged after running every simulation')
})

test('wash.move: consequence math uses the real last wash and interval', () => {
  const s = fresh()
  s.settings.washIntervalDays = 3
  s.settings.nextWashDate = addDays(TODAY, 1)
  s.washes = [{ id: 'w1', date: TODAY, scalpType: 'Normal', productsUsed: [] }]
  const v = validateSimulation({ simulate: 'wash.move', args: { newDate: addDays(TODAY, 5) } }, s, { moduleAccess: {} })
  assert.equal(v.valid, true)
  const r = runSimulation(v, s, TODAY)
  assert.ok(r.changes[0].includes(`→ ${addDays(TODAY, 5)}`))
  assert.ok(r.consequences.some((c) => c.includes('5 day(s) after your last wash')))
  assert.ok(r.consequences.some((c) => c.includes('later than your usual interval')))
  assert.deepEqual(r.mappedAction, { action: 'wash.schedule', args: { date: addDays(TODAY, 5) } })
})

test('task.move: overlapping target slot lists the conflict; free slot lists windows', () => {
  const s = fresh()
  s.tasks = [
    task({ id: 'a', title: 'Tutoring', date: addDays(TODAY, 3), time: '16:00', durationMin: 60 }),
    task({ id: 'b', title: 'Gym', date: TODAY, time: '18:00', durationMin: 45 }),
  ]
  const overlap = validateSimulation({ simulate: 'task.move', args: { taskTitle: 'Gym', newDate: addDays(TODAY, 3), newTime: '16:30' } }, s, { moduleAccess: {} })
  const r1 = runSimulation(overlap, s, TODAY)
  assert.equal(r1.conflicts.length, 1)
  assert.match(r1.conflicts[0], /Tutoring/)

  const free = validateSimulation({ simulate: 'task.move', args: { taskTitle: 'Gym', newDate: addDays(TODAY, 3), newTime: '19:00' } }, s, { moduleAccess: {} })
  const r2 = runSimulation(free, s, TODAY)
  assert.equal(r2.conflicts.length, 0)
  assert.ok(r2.consequences.some((c) => c.includes('free windows')))
  assert.deepEqual(r2.mappedAction.action, 'task.reschedule')
})

test('habit.reduce: weekly-occurrence math and history reassurance', () => {
  const s = fresh()
  s.habits = [habit({})]
  const v = validateSimulation({ simulate: 'habit.reduce', args: { habitName: 'Read', freqType: 'weekdays', days: [1, 3, 5] } }, s, { moduleAccess: {} })
  const r = runSimulation(v, s, TODAY)
  assert.ok(r.changes[0].includes('about 7 day(s) → about 3 day(s)'))
  assert.ok(r.consequences.some((c) => c.includes('history is never deleted')))
  assert.deepEqual(r.mappedAction, { action: 'habit.update', args: { habitName: 'Read', freqType: 'weekdays', days: [1, 3, 5] } })
})

test('study.fitCheck: verdicts from measured capacity — fits, tight, or unknown', () => {
  const s = fresh()
  s.study.items = [{ id: 'i1', title: 'Essay', done: false, dueDate: addDays(TODAY, 2), estMinutes: 60 }]

  // No sessions → unknown, honest
  let v = validateSimulation({ simulate: 'study.fitCheck', args: { withinDays: 3 } }, s, { moduleAccess: {} })
  let r = runSimulation(v, s, TODAY)
  assert.equal(r.estimate.verdict, 'unknown')
  assert.ok(r.uncertainty.some((u) => u.includes('no logged focus sessions')))

  // 60 min per active day, 3 days → 180 capacity vs 60 work → fits
  s.study.sessions = [{ id: 's1', date: addDays(TODAY, -1), minutes: 60 }]
  v = validateSimulation({ simulate: 'study.fitCheck', args: { withinDays: 3 } }, s, { moduleAccess: {} })
  r = runSimulation(v, s, TODAY)
  assert.equal(r.estimate.verdict, 'fits')

  // Load it up: 400 min vs 180 capacity → does not fit
  s.study.items.push({ id: 'i2', title: 'Big project', done: false, dueDate: addDays(TODAY, 2), estMinutes: 340 })
  v = validateSimulation({ simulate: 'study.fitCheck', args: { withinDays: 3 } }, s, { moduleAccess: {} })
  r = runSimulation(v, s, TODAY)
  assert.equal(r.estimate.verdict, 'does_not_fit')
  assert.ok(r.uncertainty.some((u) => /minute\(s\) more than your recent pattern/.test(u)))
  assert.equal(r.mappedAction, null, 'fit check proposes nothing by itself')
})

// ---------------------------------------------------------------- pipeline
const turn = (state, text, provider, extra = {}) => {
  __resetRateLimits()
  return runTurn({ state, userText: text, providerOverride: provider, ...extra })
}

test('orchestrator: a simulate block is run locally, audited, and changes no records', async () => {
  const state = fresh()
  state.washes.push({ id: 'w1', date: todayISO(), scalpType: 'Normal', productsUsed: [] })
  state.settings.nextWashDate = addDays(todayISO(), 2)
  const before = JSON.stringify({ washes: state.washes, tasks: state.tasks, habits: state.habits, goals: state.goals, study: state.study })
  const target = addDays(todayISO(), 4)
  const provider = new MockProvider([`Let me simulate that — nothing will change yet.\n\`\`\`json\n{"simulate":"wash.move","args":{"newDate":"${target}"}}\n\`\`\``])
  const res = await turn(state, 'What if I move my wash two days later?', provider)
  assert.equal(res.ok, true)
  assert.ok(res.simulation)
  assert.equal(res.simulation.validated.valid, true)
  assert.ok(res.simulation.result.changes[0].includes(target))
  const after = JSON.stringify({ washes: res.stateAfter.washes, tasks: res.stateAfter.tasks, habits: res.stateAfter.habits, goals: res.stateAfter.goals, study: res.stateAfter.study })
  assert.equal(after, before, 'records untouched by the simulation')
  const evt = res.stateAfter.ai.auditLog.find((e) => e.category === 'simulation')
  assert.ok(evt)
  assert.equal(evt.execution, 'skipped')
  assert.equal(evt.validation, 'passed')

  // The user then chooses to apply it — exactly once, through the same rails.
  const vp = validateProposal(res.simulation.result.mappedAction, res.stateAfter, { moduleAccess: res.stateAfter.ai.moduleAccess })
  assert.equal(vp.valid, true)
  const applied = executeValidated(res.stateAfter, vp)
  assert.equal(applied.ok, true)
  assert.equal(applied.state.settings.nextWashDate, target)
})

test('orchestrator: a simulation for a denied module is audited as denied and returns no result', async () => {
  const state = fresh()
  state.ai.moduleAccess = { ...state.ai.moduleAccess, hair: false }
  const provider = new MockProvider(['```json\n{"simulate":"wash.move","args":{"newDate":"2099-01-01"}}\n```'])
  const res = await turn(state, 'what if I move my wash', provider)
  assert.equal(res.simulation.result, null)
  assert.ok(res.simulation.validated.errors.some((e) => /turned off/i.test(e)))
  assert.equal(res.stateAfter.settings.nextWashDate, null, 'nothing changed')
  const evt = res.stateAfter.ai.auditLog.find((e) => e.category === 'simulation')
  assert.equal(evt.authorization, 'denied')
})

test('orchestrator: an invalid simulation shows errors, executes nothing', async () => {
  const state = fresh()
  const provider = new MockProvider(['```json\n{"simulate":"study.fitCheck","args":{"withinDays":99}}\n```'])
  const res = await turn(state, 'can my deadlines fit in 99 days', provider)
  assert.equal(res.simulation.result, null)
  assert.ok(res.simulation.validated.errors.length > 0)
  const evt = res.stateAfter.ai.auditLog.find((e) => e.category === 'simulation')
  assert.equal(evt.validation, 'failed')
})

test('extraction: simulate blocks only count inside the fenced block', () => {
  const good = extractProposal('Sure.\n```json\n{"simulate":"wash.move","args":{"newDate":"2026-05-10"}}\n```')
  assert.equal(good.simulation.simulate, 'wash.move')
  assert.equal(good.proposal, null)
  const bare = extractProposal('{"simulate":"wash.move","args":{"newDate":"2026-05-10"}}')
  assert.equal(bare.simulation, null)
})
