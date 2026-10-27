// Proposal extraction + validation pipeline.
// Flow: raw model text → extract last fenced JSON block → shape check →
// field validation → registry resolve against live state.
// Nothing executes here; the orchestrator decides based on sensitivity.
import { getOperation, SENSITIVITY } from './registry.js'
import { validateArgs } from './schema.js'

export function extractProposal(text) {
  if (!text || typeof text !== 'string') return { reply: text || '', proposal: null, simulation: null, parseWarning: null }
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)]
  if (!blocks.length) return { reply: text.trim(), proposal: null, simulation: null, parseWarning: null }
  const candidate = blocks[blocks.length - 1][1].trim()
  const reply = text.replace(blocks[blocks.length - 1][0], '').trim()
  let parsed
  try {
    parsed = JSON.parse(candidate)
  } catch {
    return { reply, proposal: null, simulation: null, parseWarning: 'The assistant included a block I couldn\'t parse — no action was taken.' }
  }
  if (!parsed || typeof parsed !== 'object') return { reply, proposal: null, simulation: null, parseWarning: null }
  if (typeof parsed.simulate === 'string') {
    // What-if request: the app runs it locally; simulations never write.
    return { reply, proposal: null, simulation: { simulate: parsed.simulate, args: parsed.args || {} }, parseWarning: null }
  }
  if (typeof parsed.action !== 'string') return { reply, proposal: null, simulation: null, parseWarning: null }
  return { reply, proposal: parsed, simulation: null, parseWarning: null }
}

export const uuid = () => `p-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`

/**
 * Validates a raw proposal against the registry and live state.
 * Returns a normalized proposal object:
 * { id, actionId, module, label, sensitivity, args, missing[], errors[],
 *   ambiguities[], values, summary, valid }
 */
export function validateProposal(rawProposal, state, { moduleAccess = {} } = {}) {
  const id = uuid()
  const base = {
    id, actionId: rawProposal?.action || null, module: null, label: null, sensitivity: null,
    args: rawProposal?.args || {}, missing: [], errors: [], ambiguities: [], values: null,
    summary: '', valid: false, createdAt: new Date().toISOString(),
  }

  const op = rawProposal?.action ? getOperation(rawProposal.action) : null
  if (!op) {
    base.errors.push(rawProposal?.action ? `“${rawProposal.action}” is not a supported action.` : 'No action was proposed.')
    return base
  }
  base.module = op.module
  base.label = op.label
  base.sensitivity = op.sensitivity

  // Policy: module must be enabled for AI access (checked again at execution).
  if (moduleAccess[op.module] === false) {
    base.errors.push(`You've turned off assistant access to this area (${op.module}). You can enable it in Settings → AI assistant.`)
    return base
  }

  const gate = validateArgs(op.fields, rawProposal.args || {})
  base.missing = gate.missing
  base.errors.push(...gate.errors)
  if (gate.errors.length) return base
  if (gate.missing.length) return base // incomplete → app collects the rest via a form

  let resolved
  try {
    resolved = op.resolve(state, gate.values)
  } catch (e) {
    base.errors.push('That request couldn\'t be checked against your records.')
    return base
  }
  base.errors.push(...(resolved.errors || []))
  base.ambiguities = resolved.ambiguities || []
  if (base.errors.length || base.ambiguities.length) return base

  base.values = resolved.values || {}
  try {
    base.summary = op.summary(base.values, state)
  } catch {
    base.summary = op.label
  }
  base.valid = true
  return base
}

export function isSensitive(proposal) {
  return proposal?.sensitivity === SENSITIVITY.SENSITIVE
}

// Stable hash of the *relevant* state for confirmation binding: the target
// record(s) plus the args. If anything moved, the confirmation is stale.
export function stateHashFor(proposal, state) {
  const relevant = { action: proposal.actionId, values: proposal.values }
  const refKeys = ['washId', 'productId', 'routineId', 'stepId', 'taskId', 'itemId', 'habitId', 'goalId']
  const refs = {}
  for (const k of refKeys) if (proposal.values?.[k]) refs[k] = proposal.values[k] ?? null
  relevant.refs = refs
  // Include the current content of referenced records so edits invalidate.
  const snapshot = {}
  for (const [k, v] of Object.entries(refs)) {
    if (k === 'washId') snapshot[k] = state.washes.find((x) => x.id === v)?.date || null
    if (k === 'washId') continue
    if (k === 'productId') snapshot[k] = state.products.find((x) => x.id === v)?.status || null
    if (k === 'routineId') snapshot[k] = state.routines.find((x) => x.id === v)?.steps.length ?? null
    if (k === 'taskId') snapshot[k] = state.tasks.find((x) => x.id === v)?.title || null
    if (k === 'itemId') snapshot[k] = state.study.items.find((x) => x.id === v)?.title || null
    if (k === 'habitId') snapshot[k] = state.habits.find((x) => x.id === v)?.name || null
    if (k === 'goalId') snapshot[k] = state.goals.find((x) => x.id === v)?.title || null
  }
  relevant.snapshot = snapshot
  const json = JSON.stringify(relevant)
  let h = 5381
  for (let i = 0; i < json.length; i++) h = ((h << 5) + h + json.charCodeAt(i)) | 0
  return `h${(h >>> 0).toString(36)}`
}

/**
 * Executes a validated proposal through the registry (the only execution path).
 * Returns { ok, state, result?, error? } — pure, caller commits the state.
 */
export function executeProposal(op_, state) {
  const op = getOperation(op_.actionId)
  if (!op) return { ok: false, error: 'This action is no longer available.', state }
  try {
    const res = op.execute(state, op_.values || {})
    if (res.error) return { ok: false, error: res.error, state: res.state || state }
    return { ok: true, state: res.state, result: res.result || { text: 'Done.', ref: null } }
  } catch (e) {
    return { ok: false, error: 'The action could not be completed — nothing was changed.', state }
  }
}
