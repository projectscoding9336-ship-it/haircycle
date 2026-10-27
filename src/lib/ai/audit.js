// Audit service: structured, append-only activity log.
// Ordinary UI offers no way to edit or delete individual audit entries; the
// AI cannot touch the log either (no registry operation writes to it from the
// model's choices — entries are added by the orchestrator itself).
// Redaction: summaries only — no full private records, no secrets, no
// transcripts, no tokens.
import { uid } from '../id.js'

export const AUDIT_MAX = 400

const REDACT_KEYS = /key|token|secret|authorization|password/i

export function redact(obj) {
  if (obj === null || obj === undefined) return null
  if (typeof obj === 'string') return obj.length > 300 ? `${obj.slice(0, 300)}…` : obj
  if (typeof obj === 'number' || typeof obj === 'boolean') return obj
  if (Array.isArray(obj)) return obj.slice(0, 12).map(redact)
  if (typeof obj === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(obj)) {
      if (REDACT_KEYS.test(k)) continue
      out[k] = redact(v)
    }
    return out
  }
  return String(obj)
}

/**
 * Creates an audit entry. Fields mirror the spec: identity (implicit: the
 * local device owner), correlation ids, module, action, target, confirmation,
 * authorization/validation outcome, execution result, error category,
 * provider/model, usage.
 */
export function makeAuditEvent(fields) {
  return {
    id: uid(),
    ts: new Date().toISOString(),
    user: 'local-user', // single-user local app: identity is the device owner
    conversationId: fields.conversationId || null,
    requestId: fields.requestId || null,
    module: fields.module || null,
    actionId: fields.actionId || null,
    category: fields.category, // request | proposal | simulation | confirmation | execution | provider | memory | policy
    targetRef: fields.targetRef || null,
    requested: redact(fields.requested) || null,
    confirmation: fields.confirmation || null, // 'required' | 'granted' | 'denied' | 'not_required' | 'expired' | 'stale'
    authorization: fields.authorization || null, // 'allowed' | 'denied'
    validation: fields.validation || null, // 'passed' | 'failed' | 'missing_fields'
    execution: fields.execution || null, // 'succeeded' | 'failed' | 'skipped'
    error: fields.error || null, // safe category string
    provider: fields.provider || null,
    model: fields.model || null,
    usage: fields.usage || null, // { promptTokens, completionTokens, totalTokens }
    proposalId: fields.proposalId || null,
    summary: fields.summary ? String(fields.summary).slice(0, 300) : null,
  }
}

export function appendAudit(state, event) {
  const log = [event, ...(state.ai?.auditLog || [])].slice(0, AUDIT_MAX)
  return { ...state, ai: { ...state.ai, auditLog: log } }
}

export function auditStats(state) {
  const log = state.ai?.auditLog || []
  const executed = log.filter((e) => e.execution === 'succeeded').length
  const failed = log.filter((e) => e.execution === 'failed' || e.execution === 'skipped' && e.error).length
  return { total: log.length, executed, failed }
}
