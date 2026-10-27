// Assistant orchestrator. The single entry point for an AI turn:
// retrieve minimum context → call provider → parse & validate proposal →
// auto-execute ordinary actions (once, after re-validation) or prepare
// sensitive ones for explicit confirmation → write audit events.
// The model NEVER touches the database directly: this module is the only
// execution path and it re-checks policy itself.
import { buildContext, guessModule } from './context.js'
import { buildSystemPrompt } from './prompts.js'
import { executeProposal, extractProposal, stateHashFor, validateProposal, isSensitive } from './proposal.js'
import { runSimulation, validateSimulation } from './solver.js'
import { getOperation } from './registry.js'
import { appendAudit, makeAuditEvent } from './audit.js'
import { ProviderError, SAFE_MESSAGES, streamChatWithRetry, localRateLimitOk, noteRequest } from './provider.js'
import { MockProvider } from './mock.js'
import { configReadiness, resolveConfig } from './config.js'

export const CONFIRM_TTL_MS = 10 * 60 * 1000

const recordUsage = (s, usage) => {
  if (!usage) return s
  const cur = s.ai.usage || { requests: 0, promptTokens: 0, completionTokens: 0, lastUsedAt: null }
  return {
    ...s,
    ai: {
      ...s.ai,
      usage: {
        requests: cur.requests + 1,
        promptTokens: cur.promptTokens + (usage.promptTokens || 0),
        completionTokens: cur.completionTokens + (usage.completionTokens || 0),
        lastUsedAt: new Date().toISOString(),
      },
    },
  }
}

function defaultProviderCall({ cfg, messages, onDelta, signal }) {
  return streamChatWithRetry({ cfg, messages, onDelta, signal }, { retries: 2 })
}

/**
 * Runs one assistant turn.
 * Returns everything the UI/store needs; `stateAfter` is the new state to commit.
 */
export async function runTurn({
  state,
  userText,
  conversation = [],
  onDelta,
  signal,
  providerOverride = null,
  now = Date.now(),
}) {
  const cfg = resolveConfig(state.ai?.provider)
  const out = {
    ok: false,
    error: null,
    reply: '',
    parseWarning: null,
    proposal: null,
    simulation: null,
    executed: null,
    pending: null,
    usage: null,
    provider: { mode: cfg.mode, model: cfg.model },
    stateAfter: state,
  }

  // ---- policy gates -------------------------------------------------------
  if (!state.ai?.enabled) {
    out.error = { code: 'disabled', message: 'The assistant is turned off. You can enable it in Settings → AI assistant.' }
    return out
  }
  const readiness = configReadiness(cfg)
  if (!readiness.ready) {
    out.error = { code: 'not_configured', message: SAFE_MESSAGES.not_configured }
    return out
  }
  const rate = localRateLimitOk(now)
  if (!rate.ok) {
    out.error = { code: 'rate_limited_local', message: SAFE_MESSAGES.rate_limited_local }
    return out
  }
  noteRequest(now)

  // ---- request audit entry ------------------------------------------------
  let s = appendAudit(
    state,
    makeAuditEvent({
      category: 'request',
      module: guessModule(userText),
      requested: { promptChars: (userText || '').length },
      authorization: 'allowed',
      summary: 'Assistant request received',
    }),
  )

  // ---- context + messages --------------------------------------------------
  const context = buildContext(s, { moduleAccess: s.ai.moduleAccess || {} })
  const system = buildSystemPrompt({
    assistantName: s.ai.assistantName || 'Lumi',
    context,
    memories: s.ai.memoryEnabled ? s.ai.memories || [] : [],
  })
  const history = (conversation || [])
    .slice(-12)
    .map((m) => {
      let content = String(m.text || '').slice(0, 4000)
      // "Was this helpful?" ratings ride along as transcript annotations so
      // the model can adapt — aggregate area+rating only, no extra text.
      if (m.role === 'assistant' && m.fb?.rating) {
        const label = m.fb.rating === 'helpful' ? 'helpful' : m.fb.rating === 'not_helpful' ? 'not helpful' : 'partly helpful'
        content += `\n[user marked this reply: ${label}${m.fb.followUp ? ` — ${m.fb.followUp}` : ''}]`
      }
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content }
    })
    .filter((m) => m.content)
  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: userText }]

  // ---- provider call -------------------------------------------------------
  let providerResult
  try {
    const call = providerOverride
      ? ({ cfg: c, messages: msgs, onDelta: d, signal: sg }) => providerOverride.streamChat({ cfg: c, messages: msgs, onDelta: d, signal: sg })
      : cfg.mode === 'mock'
        ? ((mock) => ({ cfg: c, messages: msgs, onDelta: d, signal: sg }) => mock.streamChat({ messages: msgs, onDelta: d, signal: sg }))(new MockProvider())
        : defaultProviderCall
    providerResult = await call({ cfg, messages, onDelta, signal })
  } catch (e) {
    const code = e instanceof ProviderError ? e.code : 'network'
    const message = e instanceof ProviderError ? e.userMessage : SAFE_MESSAGES.network
    s = appendAudit(
      s,
      makeAuditEvent({
        category: 'provider',
        module: guessModule(userText),
        validation: 'failed',
        execution: 'skipped',
        error: code,
        provider: cfg.mode,
        model: cfg.model,
        summary: e instanceof ProviderError ? e.message : 'provider error',
      }),
    )
    out.error = { code, message }
    out.stateAfter = s
    return out
  }

  out.usage = providerResult.usage || null
  s = recordUsage(s, providerResult.usage)

  // ---- proposal pipeline ---------------------------------------------------
  const { reply, proposal: rawProposal, simulation: rawSimulation, parseWarning } = extractProposal(providerResult.text || '')
  out.reply = reply
  out.parseWarning = parseWarning

  // ---- what-if simulation ---------------------------------------------------
  // A simulation is ONLY a projection: it is validated against live state and
  // computed locally; records are untouched. Only the audit entry is added.
  if (rawSimulation && !rawProposal) {
    const sim = validateSimulation(rawSimulation, s, { moduleAccess: s.ai.moduleAccess || {}, today: context.meta.today })
    const accessDenied = !!sim.module && s.ai.moduleAccess?.[sim.module] === false
    s = appendAudit(
      s,
      makeAuditEvent({
        category: 'simulation',
        module: sim.module || guessModule(userText),
        requested: { kind: rawSimulation.simulate, args: rawSimulation.args },
        authorization: accessDenied ? 'denied' : 'allowed',
        validation: sim.valid ? 'passed' : sim.missing.length ? 'missing_fields' : 'failed',
        execution: 'skipped', // simulations never execute
        provider: cfg.mode,
        model: cfg.model,
        summary: sim.valid ? `Simulated: ${sim.label}` : (sim.errors[0] || 'simulation rejected'),
      }),
    )
    out.simulation = sim.valid ? { validated: sim, result: runSimulation(sim, s, context.meta.today) } : { validated: sim, result: null }
    out.ok = true // the turn succeeded; validity of the simulation is in out.simulation.validated
    out.stateAfter = s
    return out
  }

  if (rawProposal) {
    const opMeta = getOperation(rawProposal.action)
    const accessDenied = opMeta && s.ai.moduleAccess?.[opMeta.module] === false
    const proposal = validateProposal(rawProposal, s, { moduleAccess: s.ai.moduleAccess || {} })
    out.proposal = proposal

    s = appendAudit(
      s,
      makeAuditEvent({
        category: 'proposal',
        module: proposal.module,
        actionId: proposal.actionId,
        targetRef: proposal.values ? summarizeRef(proposal.values) : null,
        requested: proposal.values || { keys: Object.keys(proposal.args || {}) },
        authorization: accessDenied ? 'denied' : 'allowed',
        validation: proposal.valid ? 'passed' : proposal.missing.length ? 'missing_fields' : 'failed',
        execution: 'skipped',
        provider: cfg.mode,
        model: cfg.model,
        summary: proposal.summary || (proposal.errors[0] || 'proposal received'),
      }),
    )

    if (proposal.valid && !isSensitive(proposal)) {
      // Ordinary action: auto-execute exactly once, after re-validation.
      const res = executeProposal(proposal, s)
      if (res.ok) {
        s = res.state
        s = appendAudit(
          s,
          makeAuditEvent({
            category: 'execution',
            module: proposal.module,
            actionId: proposal.actionId,
            targetRef: res.result.ref || null,
            requested: proposal.values,
            confirmation: 'not_required',
            authorization: 'allowed',
            validation: 'passed',
            execution: 'succeeded',
            provider: cfg.mode,
            model: cfg.model,
            usage: providerResult.usage || null,
            summary: res.result.text,
            proposalId: proposal.id,
          }),
        )
        out.executed = { text: res.result.text, ref: res.result.ref || null, summary: proposal.summary }
        out.ok = true
      } else {
        s = appendAudit(
          s,
          makeAuditEvent({
            category: 'execution',
            module: proposal.module,
            actionId: proposal.actionId,
            requested: proposal.values,
            authorization: 'allowed',
            validation: 'passed',
            execution: 'failed',
            error: 'execution_failed',
            provider: cfg.mode,
            model: cfg.model,
            summary: res.error,
          }),
        )
        out.error = { code: 'execution_failed', message: res.error || 'The action could not be completed — nothing was changed.' }
      }
    } else if (proposal.valid && isSensitive(proposal)) {
      const pending = {
        id: `c-${proposal.id}`,
        proposalId: proposal.id,
        actionId: proposal.actionId,
        module: proposal.module,
        label: proposal.label,
        sensitivity: 'sensitive',
        summary: proposal.summary,
        proposal: { actionId: proposal.actionId, values: proposal.values, module: proposal.module, summary: proposal.summary },
        stateHash: stateHashFor(proposal, s),
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + CONFIRM_TTL_MS).toISOString(),
      }
      const fresh = (s.ai.pendingConfirmations || []).filter((p) => new Date(p.expiresAt).getTime() > now)
      s = { ...s, ai: { ...s.ai, pendingConfirmations: [...fresh, pending].slice(-5) } }
      s = appendAudit(
        s,
        makeAuditEvent({
          category: 'confirmation',
          module: proposal.module,
          actionId: proposal.actionId,
          requested: proposal.values,
          confirmation: 'required',
          authorization: 'allowed',
          validation: 'passed',
          execution: 'skipped',
          provider: cfg.mode,
          model: cfg.model,
          summary: `Awaiting confirmation: ${proposal.summary}`,
        }),
      )
      out.pending = pending
      out.ok = true
    } else {
      out.ok = true // invalid proposal → reply text + errors/missing are shown; no execution
    }
  } else {
    out.ok = true
  }

  out.stateAfter = s
  return out
}

/**
 * Executes a proposal that has been fully validated (used by the UI after the
 * user fills in missing fields). Writes the same audit trail as runTurn.
 */
export function executeValidated(state, proposal) {
  let s = state
  const res = executeProposal(proposal, s)
  if (res.ok) {
    s = res.state
    s = appendAudit(s, makeAuditEvent({
      category: 'execution', module: proposal.module, actionId: proposal.actionId,
      targetRef: res.result.ref || null, requested: proposal.values,
      confirmation: 'not_required', authorization: 'allowed', validation: 'passed',
      execution: 'succeeded', summary: res.result.text, proposalId: proposal.id,
    }))
    return { ok: true, state: s, executed: { text: res.result.text, ref: res.result.ref || null, summary: proposal.summary }, error: null }
  }
  s = appendAudit(s, makeAuditEvent({
    category: 'execution', module: proposal.module, actionId: proposal.actionId,
    requested: proposal.values, authorization: 'allowed', validation: 'passed',
    execution: 'failed', error: 'execution_failed', summary: res.error,
  }))
  return { ok: false, state: s, executed: null, error: res.error || 'The action could not be completed — nothing was changed.' }
}

/** Turns a validated sensitive proposal into a pending confirmation (UI flow). */
export function createPendingFromProposal(state, proposal, { now = Date.now() } = {}) {
  const pending = {
    id: `c-${proposal.id}`,
    proposalId: proposal.id,
    actionId: proposal.actionId,
    module: proposal.module,
    label: proposal.label,
    sensitivity: 'sensitive',
    summary: proposal.summary,
    proposal: { actionId: proposal.actionId, values: proposal.values, module: proposal.module, summary: proposal.summary },
    stateHash: stateHashFor(proposal, state),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + CONFIRM_TTL_MS).toISOString(),
  }
  const fresh = (state.ai.pendingConfirmations || []).filter((p) => new Date(p.expiresAt).getTime() > now)
  let s = { ...state, ai: { ...state.ai, pendingConfirmations: [...fresh, pending].slice(-5) } }
  s = appendAudit(s, makeAuditEvent({
    category: 'confirmation', module: proposal.module, actionId: proposal.actionId,
    requested: proposal.values, confirmation: 'required', authorization: 'allowed',
    validation: 'passed', execution: 'skipped', summary: `Awaiting confirmation: ${proposal.summary}`,
  }))
  return { state: s, pending }
}

/** User discarded an uncommitted proposal — recorded, nothing executed. */
export function cancelProposal(state, proposal) {
  return appendAudit(state, makeAuditEvent({
    category: 'proposal', module: proposal?.module || null, actionId: proposal?.actionId || null,
    validation: proposal?.valid ? 'passed' : 'failed', execution: 'skipped',
    error: 'cancelled_by_user', summary: 'Proposal discarded by the user — nothing was executed.',
  }))
}

function summarizeRef(values) {
  for (const k of ['washId', 'productId', 'taskId', 'itemId', 'habitId', 'goalId', 'routineId', 'stepId']) {
    if (values[k]) return values[k]
  }
  return null
}

/**
 * Confirms and executes a sensitive action.
 * Re-checks expiry, the bound state hash (stale protection) and module access
 * immediately before execution. Returns { ok, state, result, error }.
 */
export function confirmPending(state, pendingId, { now = Date.now() } = {}) {
  const pendings = state.ai.pendingConfirmations || []
  const pending = pendings.find((p) => p.id === pendingId)
  if (!pending) return { ok: false, state, error: 'That confirmation no longer exists — please ask me again.' }

  const removePending = (s) => ({ ...s, ai: { ...s.ai, pendingConfirmations: (s.ai.pendingConfirmations || []).filter((p) => p.id !== pendingId) } })

  if (new Date(pending.expiresAt).getTime() <= now) {
    let s = appendAudit(removePending(state), makeAuditEvent({
      category: 'confirmation', module: pending.module, actionId: pending.actionId, confirmation: 'expired',
      execution: 'skipped', error: 'expired', summary: `Confirmation expired: ${pending.summary}`,
    }))
    return { ok: false, state: s, error: 'That confirmation expired (they last 10 minutes). Ask me again and I\'ll prepare a fresh one.' }
  }

  // Policy re-check immediately before executing.
  if (state.ai.moduleAccess?.[pending.module] === false) {
    let s = appendAudit(removePending(state), makeAuditEvent({
      category: 'confirmation', module: pending.module, actionId: pending.actionId, confirmation: 'denied',
      authorization: 'denied', execution: 'skipped', error: 'access_revoked',
      summary: `Access was revoked before confirmation: ${pending.summary}`,
    }))
    return { ok: false, state: s, error: 'Access to that area was turned off, so I didn\'t perform the action.' }
  }

  // Stale check: recompute the hash against current state.
  const hash = stateHashFor(pending.proposal, state)
  if (hash !== pending.stateHash) {
    let s = appendAudit(removePending(state), makeAuditEvent({
      category: 'confirmation', module: pending.module, actionId: pending.actionId, confirmation: 'stale',
      execution: 'skipped', error: 'stale_confirmation',
      summary: `Stale confirmation rejected: ${pending.summary}`,
    }))
    return { ok: false, state: s, error: 'Things changed since I prepared this, so I didn\'t do it. Ask me again and I\'ll re-check.' }
  }

  const res = executeProposal(pending.proposal, state)
  if (!res.ok) {
    let s = appendAudit(removePending(state), makeAuditEvent({
      category: 'execution', module: pending.module, actionId: pending.actionId, confirmation: 'granted',
      validation: 'passed', execution: 'failed', error: 'execution_failed', summary: res.error,
    }))
    return { ok: false, state: s, error: res.error }
  }

  let s = removePending(res.state)
  s = appendAudit(s, makeAuditEvent({
    category: 'execution', module: pending.module, actionId: pending.actionId, targetRef: res.result.ref || null,
    confirmation: 'granted', authorization: 'allowed', validation: 'passed', execution: 'succeeded',
    summary: res.result.text,
  }))
  return { ok: true, state: s, result: res.result, error: null }
}

export function denyPending(state, pendingId) {
  const pending = (state.ai.pendingConfirmations || []).find((p) => p.id === pendingId)
  if (!pending) return state
  let s = { ...state, ai: { ...state.ai, pendingConfirmations: (state.ai.pendingConfirmations || []).filter((p) => p.id !== pendingId) } }
  s = appendAudit(s, makeAuditEvent({
    category: 'confirmation', module: pending.module, actionId: pending.actionId,
    confirmation: 'denied', execution: 'skipped', summary: `User declined: ${pending.summary}`,
  }))
  return s
}
