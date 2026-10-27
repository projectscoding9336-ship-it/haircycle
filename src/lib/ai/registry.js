// The Action Registry: the ONLY operations the AI can ever trigger.
// The model proposes {action, args}; everything here validates against live
// state, resolves friendly names to real record ids, and executes through the
// same pure functions the UI uses. Unknown actions are rejected outright.
// Deletions and permission/privacy changes are 'sensitive' and always require
// an explicit user confirmation bound to a state hash (see orchestrator).
import * as A from '../actions.js'
import { JOURNAL_FIELDS, OIL_LEVELS, LEVELS, SCALP_TYPES, PRODUCT_CATEGORIES, HABIT_COLORS, GOAL_UNITS, STUDY_TYPES, PRIORITIES, TASK_CATEGORIES, CONCERNS } from '../model.js'
import { todayISO } from '../dates.js'
import { habitDoneOn, lastWash, sortedWashes } from '../stats.js'

export const SENSITIVITY = { ORDINARY: 'ordinary', SENSITIVE: 'sensitive' }

const pick = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => keys.includes(k)))

// ---------------------------------------------------------------- resolvers
function resolveProduct(state, name) {
  const needle = String(name || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const cands = state.products.filter((p) => p.status !== 'discontinued')
  const exact = cands.filter((p) => p.name.toLowerCase() === needle)
  if (exact.length === 1) return { id: exact[0].id }
  const partial = cands.filter((p) => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((p) => ({ id: p.id, label: p.name })) }
  return { notFound: true }
}

function resolveRoutine(state, name) {
  const needle = String(name || '').trim().toLowerCase()
  const exact = state.routines.filter((r) => r.name.toLowerCase() === needle)
  if (exact.length === 1) return { id: exact[0].id }
  const partial = state.routines.filter((r) => r.name.toLowerCase().includes(needle) || needle.includes(r.name.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((r) => ({ id: r.id, label: r.name })) }
  return { notFound: true }
}

function resolveStep(routine, title) {
  const needle = String(title || '').trim().toLowerCase()
  const exact = routine.steps.filter((s) => s.title.toLowerCase() === needle)
  if (exact.length === 1) return { id: exact[0].id }
  const partial = routine.steps.filter((s) => s.title.toLowerCase().includes(needle) || needle.includes(s.title.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((s) => ({ id: s.id, label: s.title })) }
  return { notFound: true }
}

function resolveTask(state, { taskId, title }) {
  if (taskId) {
    const t = state.tasks.find((x) => x.id === taskId)
    return t ? { id: t.id } : { notFound: true }
  }
  const needle = String(title || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const cands = state.tasks
  const exact = cands.filter((t) => t.title.toLowerCase() === needle)
  const partial = exact.length ? exact : cands.filter((t) => t.title.toLowerCase().includes(needle) || needle.includes(t.title.toLowerCase()))
  const active = partial.filter((t) => t.recurrence || !t.done)
  if (active.length === 1) return { id: active[0].id }
  if (active.length > 1) return { ambiguous: active.slice(0, 6).map((t) => ({ id: t.id, label: `${t.title} (${t.date || 'no date'})` })) }
  return { notFound: true }
}

function resolveSubject(state, name) {
  const needle = String(name || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const exact = state.study.subjects.filter((s) => s.name.toLowerCase() === needle)
  if (exact.length === 1) return { id: exact[0].id }
  const partial = state.study.subjects.filter((s) => s.name.toLowerCase().includes(needle) || needle.includes(s.name.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((s) => ({ id: s.id, label: s.name })) }
  return { notFound: true }
}

function resolveStudyItem(state, { itemId, title }) {
  if (itemId) {
    const i = state.study.items.find((x) => x.id === itemId)
    return i ? { id: i.id } : { notFound: true }
  }
  const needle = String(title || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const active = state.study.items.filter((i) => !i.done)
  const exact = active.filter((i) => i.title.toLowerCase() === needle)
  const partial = exact.length ? exact : active.filter((i) => i.title.toLowerCase().includes(needle) || needle.includes(i.title.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.slice(0, 6).map((i) => ({ id: i.id, label: `${i.title} (due ${i.dueDate || '—'})` })) }
  return { notFound: true }
}

function resolveHabit(state, name) {
  const needle = String(name || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const cands = state.habits.filter((h) => !h.archived)
  const exact = cands.filter((h) => h.name.toLowerCase() === needle)
  const partial = exact.length ? exact : cands.filter((h) => h.name.toLowerCase().includes(needle) || needle.includes(h.name.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((h) => ({ id: h.id, label: h.name })) }
  return { notFound: true }
}

function resolveGoal(state, title) {
  const needle = String(title || '').trim().toLowerCase()
  if (!needle) return { missing: true }
  const exact = state.goals.filter((g) => g.title.toLowerCase() === needle)
  const partial = exact.length ? exact : state.goals.filter((g) => g.title.toLowerCase().includes(needle) || needle.includes(g.title.toLowerCase()))
  if (partial.length === 1) return { id: partial[0].id }
  if (partial.length > 1) return { ambiguous: partial.map((g) => ({ id: g.id, label: g.title })) }
  return { notFound: true }
}

function resolveWash(state, { washId, washDate }) {
  if (washId) return state.washes.some((w) => w.id === washId) ? { id: washId } : { notFound: true }
  if (washDate) {
    const list = state.washes.filter((w) => w.date === washDate)
    if (list.length === 1) return { id: list[0].id }
    if (list.length > 1) return { ambiguous: list.map((w) => ({ id: w.id, label: `${w.date} ${w.time || ''} — ${w.scalpType}` })) }
  }
  const latest = lastWash(state.washes)
  return latest ? { id: latest.id } : { notFound: true }
}

// ---------------------------------------------------------------- field specs
const f = {
  date: (label, extra = {}) => ({ kind: 'date', label, required: true, ...extra }),
  optDate: (label, extra = {}) => ({ kind: 'date', label, ...extra }),
  time: (label) => ({ kind: 'time', label }),
  text: (label, required = false, maxLen = 4000) => ({ kind: 'text', label, required, maxLen }),
  str: (label, required = false, maxLen = 200) => ({ kind: 'string', label, required, maxLen }),
  enum: (label, values, required = false) => ({ kind: 'enum', label, values, required }),
  int: (label, extra = {}) => ({ kind: 'int', label, ...extra }),
  bool: (label) => ({ kind: 'bool', label }),
  strList: (label, maxItems = 20) => ({ kind: 'stringList', label, maxItems }),
  answers: (label = 'Questionnaire answers') => ({ kind: 'answers', label }),
  project: (label, required = false) => ({ kind: 'ref', label, required, hint: 'Matched against your records by name.' }),
}

const hairWashFields = () => ({
  date: f.date('Wash date', { allowFuture: false }),
  time: f.time('Time (optional)'),
  scalpType: f.enum('Scalp type', SCALP_TYPES),
  oiliness: f.enum('Oiliness', OIL_LEVELS),
  dandruff: f.enum('Dandruff', LEVELS),
  itching: f.enum('Itching', LEVELS),
  concerns: { kind: 'stringList', label: 'Concerns', maxItems: 12, values: CONCERNS },
  oiled: f.bool('Oiled before wash'),
  oilProductName: f.project('Oil product'),
  productsUsedNames: f.strList('Products used (names)', 8),
  shampoo: f.str('Shampoo (free text)'),
  conditioner: f.str('Conditioner (free text)'),
  treatments: f.str('Treatments'),
  observations: f.text('Observations', false, 2000),
  notes: f.text('Notes', false, 2000),
})

// ---------------------------------------------------------------- operations
export const OPERATIONS = [
  // ---------------- hair care
  {
    id: 'wash.create', module: 'hair', label: 'Log a wash', sensitivity: SENSITIVITY.ORDINARY,
    fields: hairWashFields(),
    summary: (v) => `Log a wash on ${v.date}${v.scalpType ? ` (scalp: ${v.scalpType}` : ''}${v.oiliness ? `, oil: ${v.oiliness})` : v.scalpType ? ')' : ''}`,
    resolve: (state, v) => {
      const out = { ...v }
      const errs = []
      const amb = []
      if (v.oilProductName) {
        const r = resolveProduct(state, v.oilProductName)
        if (r.id) out.oilProductId = r.id
        else if (r.ambiguous) amb.push({ field: 'oilProductName', options: r.ambiguous })
        else errs.push(`I couldn't find an oil called “${v.oilProductName}” in your products.`)
        delete out.oilProductName
      }
      if (v.productsUsedNames) {
        out.productsUsed = []
        for (const name of v.productsUsedNames) {
          const r = resolveProduct(state, name)
          if (r.id) out.productsUsed.push(r.id)
          else if (r.ambiguous) amb.push({ field: `productsUsedNames.${name}`, options: r.ambiguous })
          else errs.push(`I couldn't find a product called “${name}”.`)
        }
        delete out.productsUsedNames
      }
      return { values: out, errors: errs, ambiguities: amb }
    },
    execute: (state, v) => {
      const wash = {
        id: null, ...pick(v, ['date', 'time', 'scalpType', 'oiliness', 'dandruff', 'itching', 'concerns', 'oiled', 'oilProductId', 'productsUsed', 'shampoo', 'conditioner', 'treatments', 'observations', 'notes']),
      }
      const next = A.addWash(state, wash)
      const created = next.washes[next.washes.length - 1]
      return { state: next, result: { text: `Wash logged for ${v.date}. Next planned wash: ${next.settings.nextWashDate || '—'}.`, ref: created.id } }
    },
  },
  {
    id: 'wash.update', module: 'hair', label: 'Update a wash record', sensitivity: SENSITIVITY.ORDINARY,
    fields: { washId: f.project('Which wash (id)'), washDate: f.optDate('Or pick by date'), ...hairWashFields() },
    summary: (v) => `Update a wash record${v.date ? ` (date → ${v.date})` : ''}`,
    resolve: (state, v) => {
      const r = resolveWash(state, v)
      if (r.notFound) return { errors: ['No matching wash record found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'washId', options: r.ambiguous }] }
      const out = { id: r.id, ...pick(v, ['date', 'time', 'scalpType', 'oiliness', 'dandruff', 'itching', 'concerns', 'oiled', 'shampoo', 'conditioner', 'treatments', 'observations', 'notes']) }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const cur = state.washes.find((w) => w.id === v.id)
      if (!cur) return { state, error: 'The wash record no longer exists.' }
      const next = A.updateWash(state, { ...cur, ...pick(v, Object.keys(v)) })
      return { state: next, result: { text: `Wash record updated (${v.date || cur.date}). Next planned wash: ${next.settings.nextWashDate}.`, ref: v.id } }
    },
  },
  {
    id: 'wash.schedule', module: 'hair', label: 'Schedule the next wash', sensitivity: SENSITIVITY.ORDINARY,
    fields: { date: f.date('Next wash date', { allowFuture: true }) },
    summary: (v) => `Plan the next wash for ${v.date}`,
    resolve: (state, v) => ({ values: v, errors: [], ambiguities: [] }),
    execute: (state, v) => {
      const next = A.setSetting(state, { nextWashDate: v.date })
      return { state: next, result: { text: `Next wash planned for ${v.date}.`, ref: null } }
    },
  },
  {
    id: 'wash.delete', module: 'hair', label: 'Delete a wash record', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { washId: f.project('Which wash (id)'), washDate: f.optDate('Or pick by date') },
    summary: (v, state) => {
      const r = resolveWash(state, v)
      const w = r.id ? state.washes.find((x) => x.id === r.id) : null
      return w ? `Delete the wash record from ${w.date}${w.time ? ` ${w.time}` : ''} (${w.scalpType} scalp). This cannot be undone.` : 'Delete a wash record.'
    },
    resolve: (state, v) => {
      const r = resolveWash(state, v)
      if (r.notFound) return { errors: ['No matching wash record found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'washId', options: r.ambiguous }] }
      return { values: { washId: r.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const w = state.washes.find((x) => x.id === v.washId)
      if (!w) return { state, error: 'The wash record no longer exists.' }
      return { state: A.deleteWash(state, v.washId), result: { text: `Wash record from ${w.date} deleted.`, ref: null } }
    },
  },
  {
    id: 'product.create', module: 'products', label: 'Add a product', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      name: f.str('Product name', true), brand: f.str('Brand'), category: f.enum('Category', PRODUCT_CATEGORIES.map((c) => c.id)), customCategory: f.str('Custom category'),
      ingredients: f.text('Ingredients', false, 3000), purpose: f.str('Purpose'), directions: f.text('Directions', false, 1500), frequency: f.str('Usage frequency'),
      notes: f.text('Notes', false, 1500), reactions: f.text('Reactions', false, 1000), status: f.enum('Status', ['active', 'paused', 'discontinued']),
    },
    summary: (v) => `Add product “${v.name}”${v.category ? ` (${v.category})` : ''}`,
    resolve: (state, v) => {
      const dup = state.products.find((p) => p.name.toLowerCase() === v.name.toLowerCase().trim())
      if (dup) return { errors: [`A product called “${dup.name}” already exists — would you like to update it instead?`] }
      return { values: v, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addProduct(state, { brand: '', category: 'other', customCategory: '', status: 'active', ...v, addedDate: todayISO() })
      const created = next.products[next.products.length - 1]
      return { state: next, result: { text: `“${v.name}” added to your products. Remember: adding a product doesn't mean it's right for your hair or skin — that's your call.`, ref: created.id } }
    },
  },
  {
    id: 'product.update', module: 'products', label: 'Update a product', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      productName: f.project('Product name', true), brand: f.str('Brand'), category: f.enum('Category', PRODUCT_CATEGORIES.map((c) => c.id)), customCategory: f.str('Custom category'),
      ingredients: f.text('Ingredients', false, 3000), purpose: f.str('Purpose'), directions: f.text('Directions', false, 1500), frequency: f.str('Usage frequency'),
      notes: f.text('Notes', false, 1500), reactions: f.text('Reactions', false, 1000), status: f.enum('Status', ['active', 'paused', 'discontinued']),
    },
    summary: (v) => `Update product “${v.productName}”${v.status ? ` → status: ${v.status}` : ''}`,
    resolve: (state, v) => {
      const r = resolveProduct(state, v.productName)
      if (r.notFound) return { errors: [`I couldn't find a product called “${v.productName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'productName', options: r.ambiguous }] }
      const out = { id: r.id, ...pick(v, ['brand', 'category', 'customCategory', 'ingredients', 'purpose', 'directions', 'frequency', 'notes', 'reactions', 'status']) }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const cur = state.products.find((p) => p.id === v.id)
      if (!cur) return { state, error: 'That product no longer exists.' }
      return { state: A.updateProduct(state, { ...cur, ...v }), result: { text: `Product updated.`, ref: v.id } }
    },
  },
  {
    id: 'product.delete', module: 'products', label: 'Delete a product', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { productName: f.project('Product name', true) },
    summary: (v) => `Delete product “${v.productName}” and unlink it from wash records and routine steps. This cannot be undone.`,
    resolve: (state, v) => {
      const r = resolveProduct(state, v.productName)
      if (r.notFound) return { errors: [`I couldn't find a product called “${v.productName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'productName', options: r.ambiguous }] }
      return { values: { productId: r.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.deleteProduct(state, v.productId), result: { text: 'Product deleted and unlinked.', ref: null } }),
  },
  {
    id: 'routine.addStep', module: 'routines', label: 'Add a routine step', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      routineName: f.project('Routine name', true), title: f.str('Step title', true), description: f.text('Description', false, 1000),
      time: f.time('Usual time'), durationMin: f.int('Duration (minutes)', { min: 1, max: 240 }), productName: f.project('Linked product'),
      reminder: f.bool('Remind me'), frequency: f.str('Frequency note'), notes: f.text('Notes', false, 1000),
    },
    summary: (v) => `Add step “${v.title}” to routine “${v.routineName}”`,
    resolve: (state, v) => {
      const r = resolveRoutine(state, v.routineName)
      if (r.notFound) return { errors: [`I couldn't find a routine called “${v.routineName}”. Available routines: ${state.routines.map((x) => x.name).join(', ')}.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'routineName', options: r.ambiguous }] }
      const out = { routineId: r.id, ...pick(v, ['title', 'description', 'time', 'durationMin', 'reminder', 'frequency', 'notes']) }
      if (v.productName) {
        const pr = resolveProduct(state, v.productName)
        if (pr.id) out.productId = pr.id
        else if (pr.ambiguous) return { ambiguities: [{ field: 'productName', options: pr.ambiguous }] }
        else return { errors: [`I couldn't find a product called “${v.productName}”.`] }
      }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addStep(state, v.routineId, pick(v, ['title', 'description', 'time', 'durationMin', 'productId', 'reminder', 'frequency', 'notes']))
      return { state: next, result: { text: `Step added.`, ref: null } }
    },
  },
  {
    id: 'routine.completeStep', module: 'routines', label: 'Complete / skip a routine step', sensitivity: SENSITIVITY.ORDINARY,
    fields: { routineName: f.project('Routine name', true), stepTitle: f.str('Step title', true), date: f.optDate('Date'), kind: f.enum('Action', ['complete', 'skip']) },
    summary: (v) => `${v.kind === 'skip' ? 'Skip' : 'Complete'} “${v.stepTitle}” in “${v.routineName}”${v.date ? ` on ${v.date}` : ' today'}`,
    resolve: (state, v) => {
      const r = resolveRoutine(state, v.routineName)
      if (r.notFound) return { errors: [`I couldn't find a routine called “${v.routineName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'routineName', options: r.ambiguous }] }
      const routine = state.routines.find((x) => x.id === r.id)
      const s = resolveStep(routine, v.stepTitle)
      if (s.notFound) return { errors: [`I couldn't find a step called “${v.stepTitle}” in “${routine.name}”.`] }
      if (s.ambiguous) return { ambiguities: [{ field: 'stepTitle', options: s.ambiguous }] }
      return { values: { routineId: r.id, stepId: s.id, date: v.date || todayISO(), kind: v.kind || 'complete' }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const routine = state.routines.find((x) => x.id === v.routineId)
      const step = routine?.steps.find((x) => x.id === v.stepId)
      if (!routine || !step) return { state, error: 'That routine or step no longer exists.' }
      const done = !!step.done?.[v.date]
      const skipped = !!step.skipped?.[v.date]
      let next = state
      if (v.kind === 'skip') {
        if (!skipped) next = A.toggleStepSkipped(state, v.routineId, v.stepId, v.date)
      } else if (!done) {
        next = A.toggleStepDone(state, v.routineId, v.stepId, v.date)
      }
      return { state: next, result: { text: `${v.kind === 'skip' ? 'Skipped' : 'Completed'}: “${step.title}”.`, ref: v.stepId } }
    },
  },
  {
    id: 'routine.deleteStep', module: 'routines', label: 'Delete a routine step', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { routineName: f.project('Routine name', true), stepTitle: f.str('Step title', true) },
    summary: (v) => `Delete step “${v.stepTitle}” from “${v.routineName}” and its completion history. This cannot be undone.`,
    resolve: (state, v) => {
      const r = resolveRoutine(state, v.routineName)
      if (r.notFound || r.ambiguous) return { errors: [`I couldn't find a single routine called “${v.routineName}”.`] }
      const routine = state.routines.find((x) => x.id === r.id)
      const s = resolveStep(routine, v.stepTitle)
      if (s.notFound || s.ambiguous) return { errors: [`I couldn't match step “${v.stepTitle}” to a single step.`] }
      return { values: { routineId: r.id, stepId: s.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.deleteStep(state, v.routineId, v.stepId), result: { text: 'Step deleted.', ref: null } }),
  },
  {
    id: 'journal.add', module: 'journal', label: 'Record a journal entry', sensitivity: SENSITIVITY.ORDINARY,
    fields: { type: f.enum('Journal type', ['scalp', 'hair', 'skin'], true), date: f.optDate('Date', { allowFuture: false }), answers: f.answers(), notes: f.text('Notes', false, 2000) },
    summary: (v) => `Add a ${v.type} journal entry${v.date ? ` for ${v.date}` : ' for today'} (${Object.keys(v.answers || {}).length} answer(s))`,
    resolve: (state, v) => {
      const defs = JOURNAL_FIELDS[v.type] || []
      const cleaned = {}
      const errors = []
      for (const [k, val] of Object.entries(v.answers || {})) {
        const def = defs.find((d) => d.key === k)
        if (!def) {
          errors.push(`Unknown question “${k}” for a ${v.type} entry.`)
          continue
        }
        if (def.type === 'select' && !def.options.includes(val)) {
          errors.push(`“${def.label}” must be one of: ${def.options.join(', ')}.`)
          continue
        }
        if (def.type === 'number') {
          const n = Number(val)
          if (!Number.isFinite(n) || n < 0 || n > 60) {
            errors.push(`“${def.label}” must be a number between 0 and 60.`)
            continue
          }
          cleaned[k] = n
          continue
        }
        cleaned[k] = val
      }
      return { values: { type: v.type, date: v.date || todayISO(), answers: cleaned, notes: v.notes || '' }, errors, ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.addJournal(state, v), result: { text: 'Journal entry saved.', ref: null } }),
  },

  // ---------------- calendar & tasks
  {
    id: 'task.create', module: 'calendar', label: 'Add a task', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      title: f.str('Task title', true), date: f.date('Date', { allowFuture: true }), time: f.time('Time'), category: f.enum('Category', TASK_CATEGORIES.map((c) => c.id)),
      notes: f.text('Notes', false, 1500), recFreq: f.enum('Repeats', ['daily', 'weekly', 'monthly']), recInterval: f.int('Every …', { min: 1, max: 30 }),
      recUntil: f.optDate('Until', { allowFuture: true }), recDays: { kind: 'intlist', label: 'On weekdays' },
    },
    summary: (v) => `Add task “${v.title}” on ${v.date}${v.time ? ` at ${v.time}` : ''}${v.recFreq ? ` (repeats ${v.recFreq})` : ''}`,
    resolve: (state, v) => {
      const out = pick(v, ['title', 'date', 'time', 'category', 'notes'])
      if (v.recFreq) out.recurrence = { freq: v.recFreq, interval: v.recInterval || 1, until: v.recUntil || '', days: v.recFreq === 'weekly' ? v.recDays || [] : [] }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addTask(state, { category: 'general', ...v })
      const t = next.tasks[next.tasks.length - 1]
      return { state: next, result: { text: `Task “${v.title}” added for ${v.date}.`, ref: t.id } }
    },
  },
  {
    id: 'task.complete', module: 'calendar', label: 'Complete a task', sensitivity: SENSITIVITY.ORDINARY,
    fields: { taskId: f.project('Task (id)'), title: f.str('Or task title'), occurrenceDate: f.optDate('Occurrence date') },
    summary: (v) => `Mark task “${v.title || v.taskId}” complete`,
    resolve: (state, v) => {
      const r = resolveTask(state, v)
      if (r.notFound) return { errors: ['No matching task found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'taskId', options: r.ambiguous }] }
      return { values: { taskId: r.id, occurrenceDate: v.occurrenceDate || todayISO() }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const t = state.tasks.find((x) => x.id === v.taskId)
      if (!t) return { state, error: 'That task no longer exists.' }
      const iso = t.recurrence ? v.occurrenceDate : t.date
      const done = t.recurrence ? !!t.exceptions?.[iso]?.done : !!t.done
      const next = done ? state : A.toggleTaskDone(state, v.taskId, iso)
      return { state: next, result: { text: `Task “${t.title}” marked complete${t.recurrence ? ` for ${iso}` : ''}.`, ref: v.taskId } }
    },
  },
  {
    id: 'task.reschedule', module: 'calendar', label: 'Reschedule a task', sensitivity: SENSITIVITY.ORDINARY,
    fields: { taskId: f.project('Task (id)'), title: f.str('Or task title'), newDate: f.date('New date', { allowFuture: true, required: true }), newTime: f.time('New time'), occurrenceDate: f.optDate('Occurrence (for repeats)') },
    summary: (v) => `Move task “${v.title || v.taskId}” to ${v.newDate}${v.newTime ? ` at ${v.newTime}` : ''}`,
    resolve: (state, v) => {
      const r = resolveTask(state, v)
      if (r.notFound) return { errors: ['No matching task found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'taskId', options: r.ambiguous }] }
      return { values: { taskId: r.id, newDate: v.newDate, newTime: v.newTime || '', occurrenceDate: v.occurrenceDate || null }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const t = state.tasks.find((x) => x.id === v.taskId)
      if (!t) return { state, error: 'That task no longer exists.' }
      let next
      if (t.recurrence) {
        // Moving one occurrence of a series: detach it, leaving the series intact.
        next = A.detachOccurrence(state, t.id, v.occurrenceDate || todayISO(), { date: v.newDate, time: v.newTime || t.time })
      } else {
        next = A.updateTask(state, { ...t, date: v.newDate, time: v.newTime || t.time })
      }
      return { state: next, result: { text: `“${t.title}” moved to ${v.newDate}${v.newTime ? ` ${v.newTime}` : ''}.`, ref: t.id } }
    },
  },
  {
    id: 'task.delete', module: 'calendar', label: 'Delete a task', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { taskId: f.project('Task (id)'), title: f.str('Or task title'), occurrenceDate: f.optDate('Occurrence (repeats only)') },
    summary: (v) => `Delete task “${v.title || v.taskId}”${v.occurrenceDate ? ` (one occurrence: ${v.occurrenceDate})` : ' — a repeating series is removed entirely'}. This cannot be undone.`,
    resolve: (state, v) => {
      const r = resolveTask(state, v)
      if (r.notFound) return { errors: ['No matching task found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'taskId', options: r.ambiguous }] }
      return { values: { taskId: r.id, occurrenceDate: v.occurrenceDate || null }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const t = state.tasks.find((x) => x.id === v.taskId)
      if (!t) return { state, error: 'That task no longer exists.' }
      const next = v.occurrenceDate && t.recurrence ? A.deleteOccurrence(state, v.taskId, v.occurrenceDate) : A.deleteTask(state, v.taskId)
      return { state: next, result: { text: `Task deleted.`, ref: null } }
    },
  },

  // ---------------- study
  {
    id: 'study.createItem', module: 'study', label: 'Add a study item', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      title: f.str('Title', true), subjectName: f.project('Subject'), type: f.enum('Type', STUDY_TYPES.map((t) => t.id)), chapter: f.str('Chapter'), topic: f.str('Topic'),
      dueDate: f.optDate('Due date', { allowFuture: true }), priority: f.enum('Priority', PRIORITIES.map((p) => p.id)), estMinutes: f.int('Estimated minutes', { min: 5, max: 600 }),
      notes: f.text('Notes', false, 1500), repeatWeekly: f.bool('Repeat weekly'), until: f.optDate('Repeat until', { allowFuture: true }),
    },
    summary: (v) => `Add study ${v.type || 'item'} “${v.title}”${v.subjectName ? ` for ${v.subjectName}` : ''}${v.dueDate ? ` due ${v.dueDate}` : ''}`,
    resolve: (state, v) => {
      const out = pick(v, ['title', 'type', 'chapter', 'topic', 'dueDate', 'priority', 'estMinutes', 'notes'])
      if (v.subjectName) {
        const r = resolveSubject(state, v.subjectName)
        if (r.id) out.subjectId = r.id
        else if (r.ambiguous) return { ambiguities: [{ field: 'subjectName', options: r.ambiguous }] }
        else return { errors: [`I couldn't find a subject called “${v.subjectName}”. Create it in Study → Subjects first, or ask me without a subject.`] }
      }
      if (v.repeatWeekly) out.recurrence = { freq: 'weekly', interval: 1, until: v.until || '' }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addStudyItem(state, v)
      const item = next.study.items[next.study.items.length - 1]
      return { state: next, result: { text: `Study item “${v.title}” added${v.dueDate ? `, due ${v.dueDate}` : ''}.`, ref: item.id } }
    },
  },
  {
    id: 'study.addSubtasks', module: 'study', label: 'Break an item into subtasks', sensitivity: SENSITIVITY.ORDINARY,
    fields: { itemId: f.project('Item (id)'), itemTitle: f.str('Or item title'), subtasks: f.strList('Subtasks', 12) },
    summary: (v) => `Add ${(v.subtasks || []).length} subtask(s) to “${v.itemTitle || v.itemId}”`,
    resolve: (state, v) => {
      const r = resolveStudyItem(state, { itemId: v.itemId, title: v.itemTitle })
      if (r.notFound) return { errors: ['No matching study item found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'itemId', options: r.ambiguous }] }
      return { values: { itemId: r.id, subtasks: v.subtasks }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      let next = state
      for (const s of v.subtasks) next = A.addSubtask(next, v.itemId, s)
      return { state: next, result: { text: `Added ${v.subtasks.length} subtask(s).`, ref: v.itemId } }
    },
  },
  {
    id: 'study.completeItem', module: 'study', label: 'Complete a study item', sensitivity: SENSITIVITY.ORDINARY,
    fields: { itemId: f.project('Item (id)'), itemTitle: f.str('Or item title') },
    summary: (v) => `Mark study item “${v.itemTitle || v.itemId}” complete`,
    resolve: (state, v) => {
      const r = resolveStudyItem(state, { itemId: v.itemId, title: v.itemTitle })
      if (r.notFound) return { errors: ['No matching study item found.'] }
      if (r.ambiguous) return { ambiguities: [{ field: 'itemId', options: r.ambiguous }] }
      return { values: { itemId: r.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const item = state.study.items.find((i) => i.id === v.itemId)
      if (!item) return { state, error: 'That item no longer exists.' }
      const next = item.done ? state : A.toggleStudyItem(state, v.itemId)
      return { state: next, result: { text: `“${item.title}” marked complete.`, ref: v.itemId } }
    },
  },
  {
    id: 'study.logSession', module: 'study', label: 'Log a study session', sensitivity: SENSITIVITY.ORDINARY,
    fields: { minutes: f.int('Minutes', { min: 1, max: 600, required: true }), subjectName: f.project('Subject'), note: f.text('Note', false, 500), date: f.optDate('Date', { allowFuture: false }) },
    summary: (v) => `Log a ${v.minutes}-minute study session${v.subjectName ? ` for ${v.subjectName}` : ''}`,
    resolve: (state, v) => {
      const out = { minutes: v.minutes, note: v.note || '', date: v.date || todayISO(), start: '' }
      if (v.subjectName) {
        const r = resolveSubject(state, v.subjectName)
        if (r.id) out.subjectId = r.id
        else if (r.ambiguous) return { ambiguities: [{ field: 'subjectName', options: r.ambiguous }] }
        else return { errors: [`I couldn't find a subject called “${v.subjectName}”.`] }
      }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.addSession(state, v), result: { text: `Logged ${v.minutes} minutes of study.`, ref: null } }),
  },

  // ---------------- habits
  {
    id: 'habit.create', module: 'habits', label: 'Create a habit', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      name: f.str('Habit name', true), icon: f.str('Icon (emoji)'), color: f.enum('Color', HABIT_COLORS),
      freqType: f.enum('Frequency', ['daily', 'weekdays', 'weekly']), days: { kind: 'intlist', label: 'Weekdays (0=Sun…6=Sat)' },
      timesPerWeek: f.int('Times per week', { min: 1, max: 21 }), goal: f.int('Daily numeric goal (0 = checkbox)', { min: 0, max: 99 }),
      reminderOn: f.bool('Reminder on'), reminderTime: f.time('Reminder time'),
    },
    summary: (v) => `Create habit “${v.name}” (${v.freqType || 'daily'}${v.timesPerWeek ? ` ×${v.timesPerWeek}/week` : ''}${v.goal ? `, goal ${v.goal}/day` : ''})`,
    resolve: (state, v) => {
      const dup = state.habits.find((h) => !h.archived && h.name.toLowerCase() === v.name.toLowerCase().trim())
      if (dup) return { errors: [`A habit called “${dup.name}” already exists.`] }
      const out = {
        name: v.name, icon: v.icon || '🌱', color: v.color || 'sage',
        freq: { type: v.freqType || 'daily', days: v.freqType === 'weekdays' ? (v.days || []) : [], timesPerWeek: v.timesPerWeek || 3 },
        goal: v.goal || 0,
        reminder: { on: !!v.reminderOn, time: v.reminderTime || '20:00' },
        paused: false, archived: false,
      }
      if (out.freq.type === 'weekdays' && out.freq.days.length === 0) return { errors: ['Which weekdays should this habit run on? (0=Sun … 6=Sat)'] }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addHabit(state, v)
      const h = next.habits[next.habits.length - 1]
      return { state: next, result: { text: `Habit “${v.name}” created.`, ref: h.id } }
    },
  },
  {
    id: 'habit.update', module: 'habits', label: 'Update a habit', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      habitName: f.project('Habit', true), icon: f.str('Icon'), color: f.enum('Color', HABIT_COLORS),
      freqType: f.enum('Frequency', ['daily', 'weekdays', 'weekly']), days: { kind: 'intlist', label: 'Weekdays' },
      timesPerWeek: f.int('Times per week', { min: 1, max: 21 }), goal: f.int('Daily goal', { min: 0, max: 99 }),
      paused: f.bool('Paused'), archived: f.bool('Archived'), reminderOn: f.bool('Reminder on'), reminderTime: f.time('Reminder time'),
    },
    summary: (v) => `Update habit “${v.habitName}”${v.paused !== undefined ? (v.paused ? ' → pause' : ' → resume') : ''}${v.goal !== undefined ? ` (goal: ${v.goal})` : ''}${v.archived ? ' → archive' : ''}`,
    resolve: (state, v) => {
      const r = resolveHabit(state, v.habitName)
      if (r.notFound) return { errors: [`I couldn't find a habit called “${v.habitName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'habitName', options: r.ambiguous }] }
      const cur = state.habits.find((h) => h.id === r.id)
      const out = { id: r.id }
      if (v.icon) out.icon = v.icon
      if (v.color) out.color = v.color
      if (v.goal !== undefined) out.goal = v.goal
      if (v.paused !== undefined) out.paused = v.paused
      if (v.archived !== undefined) out.archived = v.archived
      if (v.freqType || v.days || v.timesPerWeek !== undefined) {
        out.freq = {
          type: v.freqType || cur.freq.type,
          days: v.days || cur.freq.days || [],
          timesPerWeek: v.timesPerWeek || cur.freq.timesPerWeek || 3,
        }
      }
      if (v.reminderOn !== undefined || v.reminderTime) {
        out.reminder = { on: v.reminderOn !== undefined ? v.reminderOn : cur.reminder?.on || false, time: v.reminderTime || cur.reminder?.time || '20:00' }
      }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const cur = state.habits.find((h) => h.id === v.id)
      if (!cur) return { state, error: 'That habit no longer exists.' }
      return { state: A.updateHabit(state, { ...cur, ...v }), result: { text: 'Habit updated.', ref: v.id } }
    },
  },
  {
    id: 'habit.checkin', module: 'habits', label: 'Record a habit check-in', sensitivity: SENSITIVITY.ORDINARY,
    fields: { habitName: f.project('Habit', true), date: f.optDate('Date', { allowFuture: false }), done: f.bool('Done'), value: f.int('Count (for numeric goals)', { min: 0, max: 99 }) },
    summary: (v) => `Record “${v.habitName}” as ${v.done === false ? 'not done' : 'done'}${v.date ? ` on ${v.date}` : ' today'}${v.value ? ` (${v.value})` : ''}`,
    resolve: (state, v) => {
      const r = resolveHabit(state, v.habitName)
      if (r.notFound) return { errors: [`I couldn't find a habit called “${v.habitName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'habitName', options: r.ambiguous }] }
      const date = v.date || todayISO()
      let value = null
      if (v.done === false) value = null
      else if (v.value !== undefined) value = v.value
      else {
        const h = state.habits.find((x) => x.id === r.id)
        value = h.goal > 0 ? h.goal : true
      }
      return { values: { habitId: r.id, date, value }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const h = state.habits.find((x) => x.id === v.habitId)
      if (!h) return { state, error: 'That habit no longer exists.' }
      const next = A.setHabitCheckin(state, v.habitId, v.date, v.value || (v.value === 0 ? 0 : null))
      return { state: next, result: { text: `Check-in recorded for “${h.name}” (${v.date}).`, ref: v.habitId } }
    },
  },
  {
    id: 'habit.delete', module: 'habits', label: 'Delete a habit', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { habitName: f.project('Habit', true) },
    summary: (v) => `Delete habit “${v.habitName}” and its full check-in history. This cannot be undone.`,
    resolve: (state, v) => {
      const r = resolveHabit(state, v.habitName)
      if (r.notFound) return { errors: [`I couldn't find a habit called “${v.habitName}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'habitName', options: r.ambiguous }] }
      return { values: { habitId: r.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.deleteHabit(state, v.habitId), result: { text: 'Habit deleted.', ref: null } }),
  },

  // ---------------- goals
  {
    id: 'goal.create', module: 'goals', label: 'Create a goal', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      title: f.str('Goal', true), description: f.text('Description', false, 1000), unit: f.enum('Unit', GOAL_UNITS.map((u) => u.id)),
      target: f.int('Target', { min: 1, max: 9999 }), targetDate: f.optDate('Target date', { allowFuture: true }), habitName: f.project('Link to habit'),
    },
    summary: (v) => `Create goal “${v.title}” (target ${v.target || '?'} ${v.unit || ''})${v.targetDate ? ` by ${v.targetDate}` : ''}`,
    resolve: (state, v) => {
      const out = { title: v.title, description: v.description || '', unit: v.unit || 'percent', target: v.target || 100, targetDate: v.targetDate || '' }
      if (v.habitName) {
        const r = resolveHabit(state, v.habitName)
        if (r.id) out.habitId = r.id
        else if (r.ambiguous) return { ambiguities: [{ field: 'habitName', options: r.ambiguous }] }
        else return { errors: [`I couldn't find a habit called “${v.habitName}” to link.`] }
      }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      const next = A.addGoal(state, v)
      const g = next.goals[next.goals.length - 1]
      return { state: next, result: { text: `Goal “${v.title}” created.`, ref: g.id } }
    },
  },
  {
    id: 'goal.addProgress', module: 'goals', label: 'Log goal progress', sensitivity: SENSITIVITY.ORDINARY,
    fields: { goalTitle: f.project('Goal', true), value: f.int('Current progress', { min: 0, max: 999999, required: true }), note: f.text('Note', false, 500) },
    summary: (v) => `Log progress on “${v.goalTitle}”: ${v.value}`,
    resolve: (state, v) => {
      const r = resolveGoal(state, v.goalTitle)
      if (r.notFound) return { errors: [`I couldn't find a goal called “${v.goalTitle}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'goalTitle', options: r.ambiguous }] }
      return { values: { goalId: r.id, value: v.value, note: v.note || '' }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.addGoalUpdate(state, v.goalId, { value: v.value, note: v.note }), result: { text: `Progress logged: ${v.value}.`, ref: v.goalId } }),
  },
  {
    id: 'goal.delete', module: 'goals', label: 'Delete a goal', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { goalTitle: f.project('Goal', true) },
    summary: (v) => `Delete goal “${v.goalTitle}” and its progress history. This cannot be undone.`,
    resolve: (state, v) => {
      const r = resolveGoal(state, v.goalTitle)
      if (r.notFound) return { errors: [`I couldn't find a goal called “${v.goalTitle}”.`] }
      if (r.ambiguous) return { ambiguities: [{ field: 'goalTitle', options: r.ambiguous }] }
      return { values: { goalId: r.id }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: A.deleteGoal(state, v.goalId), result: { text: 'Goal deleted.', ref: null } }),
  },

  // ---------------- settings (safe preferences only; permissions are sensitive)
  {
    id: 'settings.setPreference', module: 'settings', label: 'Change a preference', sensitivity: SENSITIVITY.ORDINARY,
    fields: {
      theme: f.enum('Theme', ['light', 'dark', 'system']), assistantName: f.str('Assistant name', false, 24),
      washIntervalDays: f.int('Wash interval (days)', { min: 1, max: 30 }), sunscreen: f.bool('Sunscreen reminder'),
      sunscreenTime: f.time('Sunscreen reminder time'),
    },
    summary: (v) => {
      const parts = []
      if (v.theme) parts.push(`theme → ${v.theme}`)
      if (v.assistantName) parts.push(`assistant name → ${v.assistantName}`)
      if (v.settingsPatch?.washIntervalDays) parts.push(`wash interval → ${v.settingsPatch.washIntervalDays} days`)
      if (v.settingsPatch?.reminders) parts.push(`sunscreen reminder → ${v.settingsPatch.reminders.sunscreen ? 'on' : 'off'}`)
      return `Update preference(s): ${parts.join(', ') || 'none'}`
    },
    resolve: (state, v) => {
      const out = {}
      if (v.theme) out.theme = v.theme
      if (v.assistantName) out.assistantName = v.assistantName
      const settingsPatch = {}
      if (v.washIntervalDays) settingsPatch.washIntervalDays = v.washIntervalDays
      if (v.sunscreen !== undefined || v.sunscreenTime) {
        settingsPatch.reminders = {
          ...state.settings.reminders,
          sunscreen: v.sunscreen !== undefined ? v.sunscreen : state.settings.reminders.sunscreen,
          sunscreenTime: v.sunscreenTime || state.settings.reminders.sunscreenTime,
        }
      }
      if (Object.keys(settingsPatch).length) out.settingsPatch = settingsPatch
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      let next = state
      if (v.settingsPatch) next = A.setSetting(next, v.settingsPatch)
      if (v.theme) next = A.setSetting(next, { theme: v.theme })
      if (v.assistantName) next = { ...next, ai: { ...next.ai, assistantName: v.assistantName } }
      return { state: next, result: { text: 'Preferences updated.', ref: null } }
    },
  },
  {
    id: 'settings.updateModuleAccess', module: 'settings', label: 'Change AI module access', sensitivity: SENSITIVITY.SENSITIVE,
    fields: {
      hair: f.bool('Hair care'), skincare: f.bool('Skincare'), study: f.bool('Study'), habits: f.bool('Habits'), goals: f.bool('Goals'),
      calendar: f.bool('Calendar & tasks'), products: f.bool('Products'), routines: f.bool('Routines'), journal: f.bool('Journal'), settings: f.bool('Settings help'),
    },
    summary: (v) => `Change which modules the assistant may read: ${Object.entries(v).map(([k, x]) => `${k}: ${x ? 'on' : 'off'}`).join(', ')}.`,
    resolve: (state, v) => {
      const access = { ...state.ai.moduleAccess }
      for (const key of Object.keys(access)) if (v[key] !== undefined) access[key] = v[key]
      return { values: { access }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: { ...state, ai: { ...state.ai, moduleAccess: v.access } }, result: { text: 'Module access updated.', ref: null } }),
  },
  {
    id: 'settings.setRetention', module: 'settings', label: 'Change privacy / retention settings', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { conversationRetention: f.bool('Keep conversation history'), memoryEnabled: f.bool('Long-term memories'), enabled: f.bool('Assistant enabled') },
    summary: (v) => `Change privacy settings: ${Object.entries(v).map(([k, x]) => `${k} → ${x ? 'on' : 'off'}`).join(', ')}`,
    resolve: (state, v) => {
      const out = {}
      if (v.conversationRetention !== undefined) out.conversationRetention = v.conversationRetention
      if (v.memoryEnabled !== undefined) out.memoryEnabled = v.memoryEnabled
      if (v.enabled !== undefined) out.enabled = v.enabled
      if (!Object.keys(out).length) return { errors: ['No settings to change were provided.'] }
      return { values: out, errors: [], ambiguities: [] }
    },
    execute: (state, v) => ({ state: { ...state, ai: { ...state.ai, ...v } }, result: { text: 'Privacy settings updated.', ref: null } }),
  },
  {
    id: 'memory.save', module: 'settings', label: 'Remember a preference', sensitivity: SENSITIVITY.SENSITIVE,
    fields: { text: f.str('Memory', true, 200) },
    summary: (v) => `Save to long-term memory: “${v.text}”`,
    resolve: (state, v) => {
      if (!state.ai.memoryEnabled) return { errors: ['Long-term memory is turned off in Settings — enable it first if you want me to remember things.'] }
      return { values: { text: v.text.trim() }, errors: [], ambiguities: [] }
    },
    execute: (state, v) => {
      // Same pure helper the UI uses: proper uid, 200-char clip and the
      // 50-memory cap — an assistant loop can never grow the list unbounded.
      const next = A.addMemory(state, v.text, 'assistant')
      return { state: next, result: { text: 'Saved to memory.', ref: next.ai.memories[0]?.id || null } }
    },
  },
]

export const getOperation = (id) => OPERATIONS.find((o) => o.id === id) || null

// Compact digest for the system prompt — ids, fields, sensitivity only.
export function registryDigest() {
  return OPERATIONS.map((op) => ({
    action: op.id,
    module: op.module,
    does: op.label,
    sensitive: op.sensitivity === SENSITIVITY.SENSITIVE || undefined,
    fields: Object.fromEntries(
      Object.entries(op.fields).map(([k, fld]) => [k, fld.values ? `${fld.kind}:${fld.values.join('|')}` : fld.kind]),
    ),
  }))
}
