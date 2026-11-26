// Turns the assistant's LOCAL findings into ready-to-send questions. No model
// call happens here: the text is built from real records and only lands in the
// chat composer when the user chooses it. Pure and unit-testable.
import { todayISO } from '../dates.js'
import { localInsights } from './solver.js'

export function suggestPrompts(state, { today = todayISO(), max = 4 } = {}) {
  const findings = localInsights(state, {
    moduleAccess: state.ai?.moduleAccess || {},
    today,
    max,
  })
  const prompts = findings.map((f) => ({
    id: f.id,
    area: f.module || 'general',
    severity: f.severity || 'info',
    title: f.title,
    prompt: `Help me with this: ${f.title}. Show me the facts and 2–3 options before changing anything.`,
  }))
  if (!prompts.length) {
    prompts.push({
      id: 'general',
      area: 'general',
      severity: 'info',
      title: 'Ask anything about your journal',
      prompt: 'What can you help me with, based on what I have recorded so far?',
    })
  }
  return prompts
}

// Encodes a prompt into the hash so the route stays "#/assistant" while the
// composer can be prefilled. Used by the AI hub's suggestion buttons.
export function assistantHashFor(prompt) {
  return `assistant?prompt=${encodeURIComponent(prompt)}`
}
