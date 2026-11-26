// Phase 6: AI-hub prompts are local, honest, gated by permissions and non-mutating.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assistantHashFor, suggestPrompts } from '../src/lib/ai/suggestions.js'
import { defaultState } from '../src/lib/model.js'
import { addDays } from '../src/lib/dates.js'

const TODAY = '2026-11-26'

test('an empty journal produces a single honest fallback question', () => {
  const prompts = suggestPrompts(defaultState(), { today: TODAY })
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].id, 'general')
  assert.match(prompts[0].prompt, /what I have recorded so far/i)
})

test('suggestions come from real findings and carry a ready-to-send prompt', () => {
  const s = defaultState()
  s.study.items = [{ id: 'i1', title: 'Overdue chapter', dueDate: addDays(TODAY, -3), done: false }]
  const prompts = suggestPrompts(s, { today: TODAY })
  assert.ok(prompts.length >= 1)
  const study = prompts.find((p) => p.area === 'study')
  assert.ok(study, 'an overdue study item is surfaced')
  assert.match(study.title, /past their due date/)
  assert.match(study.prompt, /facts and 2–3 options before changing anything/)
})

test('module permissions still gate what the AI may look at', () => {
  const s = defaultState()
  s.study.items = [{ id: 'i1', title: 'Overdue chapter', dueDate: addDays(TODAY, -3), done: false }]
  s.ai.moduleAccess.study = false
  const prompts = suggestPrompts(s, { today: TODAY })
  assert.ok(!prompts.some((p) => p.area === 'study'), 'no prompt about a disabled area')
})

test('suggestPrompts never mutates the state', () => {
  const s = defaultState()
  s.study.items = [{ id: 'i1', title: 'Overdue chapter', dueDate: addDays(TODAY, -3), done: false }]
  const before = JSON.stringify(s)
  suggestPrompts(s, { today: TODAY })
  assert.equal(JSON.stringify(s), before)
})

test('assistantHashFor keeps the route while safely encoding the prompt', () => {
  const hash = assistantHashFor('Help with "today"? & more')
  assert.ok(hash.startsWith('assistant?prompt='))
  const q = new URLSearchParams(hash.split('?')[1]).get('prompt')
  assert.equal(q, 'Help with "today"? & more')
  assert.equal(hash.split('?')[0], 'assistant', 'route stays #/assistant')
})
