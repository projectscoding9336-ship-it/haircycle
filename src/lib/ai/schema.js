// Server-side-style validation for AI-generated values. Nothing the model
// produces is trusted: unknown fields are rejected, enums enforced, dates and
// ids checked against the real app state.
import { isValidISO, parseISO, todayISO } from '../dates.js'

export class ValidationError extends Error {
  constructor(message, code = 'validation_failed') {
    super(message)
    this.code = code
  }
}

// ---------------------------------------------------------------- field kinds
// Each field: { kind, required?, values?, min?, max?, maxLen?, allowFuture? }
// kind: string | text | date | time | enum | int | bool | stringList | id
//       | ref (resolved by the operation's resolve() against live state)

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function validateField(field, kindName, value) {
  const { kind } = field
  const label = field.label || kindName
  switch (kind) {
    case 'string':
      if (typeof value !== 'string') return { error: `${label} must be text.` }
      if (field.maxLen && value.length > field.maxLen) return { error: `${label} is too long.` }
      return { value: value.trim() }
    case 'text':
      if (typeof value !== 'string') return { error: `${label} must be text.` }
      if (field.maxLen && value.length > field.maxLen) return { error: `${label} is too long.` }
      return { value: value.trim() }
    case 'date': {
      if (typeof value !== 'string' || !isValidISO(value)) return { error: `${label} must be a real date (YYYY-MM-DD).` }
      if (value > todayISO() && field.allowFuture === false) return { error: `${label} cannot be in the future.` }
      return { value }
    }
    case 'time':
      if (typeof value !== 'string' || !TIME_RE.test(value)) return { error: `${label} must be a time like 08:30.` }
      return { value }
    case 'enum': {
      if (!Array.isArray(field.values) || !field.values.includes(value)) {
        return { error: `${label} must be one of: ${(field.values || []).join(', ')}.` }
      }
      return { value }
    }
    case 'int': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
      if (typeof n !== 'number' || !Number.isFinite(n) || Math.round(n) !== n) return { error: `${label} must be a whole number.` }
      if (field.min !== undefined && n < field.min) return { error: `${label} must be at least ${field.min}.` }
      if (field.max !== undefined && n > field.max) return { error: `${label} must be at most ${field.max}.` }
      return { value: n }
    }
    case 'bool':
      if (typeof value !== 'boolean') return { error: `${label} must be true or false.` }
      return { value }
    case 'stringList': {
      if (!Array.isArray(value)) return { error: `${label} must be a list.` }
      const items = value.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim())
      if (field.maxItems && items.length > field.maxItems) return { error: `${label} has too many items.` }
      return { value: items }
    }
    case 'id': {
      if (typeof value !== 'string' || !value.trim()) return { error: `${label} must be a record reference.` }
      return { value: value.trim() }
    }
    case 'answers': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return { error: `${label} must be an object of question → answer pairs.` }
      const entries = Object.entries(value)
      if (entries.length > 30) return { error: `${label} has too many answers.` }
      for (const [k, v] of entries) {
        if (typeof k !== 'string' || k.length > 64) return { error: `${label} contains an invalid question key.` }
        if (!['string', 'number', 'boolean'].includes(typeof v)) return { error: `${label} answers must be text, numbers or booleans.` }
      }
      return { value }
    }
    case 'intlist': {
      if (!Array.isArray(value)) return { error: `${label} must be a list of whole numbers.` }
      const items = []
      for (const item of value) {
        const n = Number(item)
        if (!Number.isFinite(n) || Math.round(n) !== n || n < (field.min ?? 0) || n > (field.max ?? 6)) {
          return { error: `${label} must contain whole numbers between ${field.min ?? 0} and ${field.max ?? 6}.` }
        }
        items.push(n)
      }
      return { value: items.slice(0, 7) }
    }
    case 'ref':
      // refs are resolved against state by the registry; accept strings/numbers for now
      if (value === undefined || value === null || value === '') return { error: `${label} is required.` }
      return { value }
    default:
      return { error: `${label} has an unsupported type.` }
  }
}

/**
 * Validates a raw args object against a field spec.
 * Returns { values, missing[], errors[] } — unknown fields are rejected.
 */
export function validateArgs(fields, rawArgs = {}) {
  const missing = []
  const errors = []
  const values = {}
  const raw = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {}

  for (const key of Object.keys(raw)) {
    if (!fields[key]) errors.push(`Unknown field "${key}" — rejected.`)
  }

  for (const [key, field] of Object.entries(fields)) {
    const value = raw[key]
    if (value === undefined || value === null || value === '') {
      if (field.required) missing.push({ key, label: field.label || key, kind: field.kind, values: field.values, hint: field.hint })
      continue
    }
    const res = validateField(field, key, value)
    if (res.error) errors.push(res.error)
    else values[key] = res.value
  }

  return { values, missing, errors }
}

// Penalize dates far outside a plausible range (defense against nonsense).
export function plausibleDate(iso, maxPastDays = 400, maxFutureDays = 800) {
  if (!isValidISO(iso)) return false
  const t = parseISO(iso).getTime()
  const now = Date.now()
  const day = 86400000
  return t >= now - maxPastDays * day && t <= now + maxFutureDays * day
}
