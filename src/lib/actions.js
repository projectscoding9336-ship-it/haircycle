// Pure state transitions. Every user action is a function (state) -> state.
// This keeps all data logic unit-testable and the React layer thin.
import { addDays } from './dates.js'
import { uid } from './id.js'
import { defaultWidgets } from './model.js'
import { lastWash } from './stats.js'

// Recompute the next planned wash from the latest record + interval.
export function recomputeNextWash(state) {
  const last = lastWash(state.washes)
  const next = last ? addDays(last.date, state.settings.washIntervalDays) : null
  return { ...state, settings: { ...state.settings, nextWashDate: next } }
}

// ---------------------------------------------------------------- settings
export const setSetting = (state, patch) => ({ ...state, settings: { ...state.settings, ...patch } })

// First-run welcome is finished. Only the flag changes — no records touched.
export const completeOnboarding = (state) => ({
  ...state,
  meta: { ...state.meta, onboardingDone: true },
})

export const setWidgetOn = (state, id, on) =>
  setSetting(state, {
    widgets: state.settings.widgets.map((w) => (w.id === id ? { ...w, on } : w)),
  })

export const moveWidget = (state, id, dir) => {
  const widgets = [...state.settings.widgets]
  const i = widgets.findIndex((w) => w.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= widgets.length) return state
  ;[widgets[i], widgets[j]] = [widgets[j], widgets[i]]
  return setSetting(state, { widgets })
}

export const resetWidgets = (state) => setSetting(state, { widgets: defaultWidgets() })

// ---------------------------------------------------------------- washes
export const addWash = (state, wash) => {
  const next = { ...state, washes: [...state.washes, { ...wash, id: wash.id || uid() }] }
  return recomputeNextWash(next)
}

export const updateWash = (state, wash) => {
  const next = { ...state, washes: state.washes.map((w) => (w.id === wash.id ? { ...w, ...wash } : w)) }
  return recomputeNextWash(next)
}

export const deleteWash = (state, id) => recomputeNextWash({ ...state, washes: state.washes.filter((w) => w.id !== id) })

// ---------------------------------------------------------------- products
export const addProduct = (state, product) => ({
  ...state,
  products: [...state.products, { ...product, id: product.id || uid() }],
})

export const updateProduct = (state, product) => ({
  ...state,
  products: state.products.map((p) => (p.id === product.id ? { ...p, ...product } : p)),
})

// Deleting a product also unlinks it everywhere so nothing dangles.
export const deleteProduct = (state, id) => ({
  ...state,
  products: state.products.filter((p) => p.id !== id),
  washes: state.washes.map((w) => ({
    ...w,
    productsUsed: (w.productsUsed || []).filter((pid) => pid !== id),
    oilProductId: w.oilProductId === id ? null : w.oilProductId,
  })),
  routines: state.routines.map((r) => ({
    ...r,
    steps: r.steps.map((s) => (s.productId === id ? { ...s, productId: null } : s)),
  })),
})

// Removes ONLY records explicitly marked as starter examples. Everything a
// user created (or an older, unmarked record) is left exactly as it is.
// Example products are unlinked from washes/routines using the same safe
// deleteProduct path used by the regular delete button.
export const clearExampleData = (state) => {
  const exampleIds = state.products.filter((p) => p.isExample === true).map((p) => p.id)
  let next = exampleIds.reduce((s, id) => deleteProduct(s, id), state)
  next = { ...next, routines: next.routines.filter((r) => r.isExample !== true) }
  return next
}

// ---------------------------------------------------------------- routines
export const addRoutine = (state, routine) => ({
  ...state,
  routines: [...state.routines, { id: uid(), steps: [], ...routine }],
})

export const updateRoutine = (state, routine) => ({
  ...state,
  routines: state.routines.map((r) => (r.id === routine.id ? { ...r, ...routine } : r)),
})

export const deleteRoutine = (state, id) => ({ ...state, routines: state.routines.filter((r) => r.id !== id) })

export const addStep = (state, routineId, step) => ({
  ...state,
  routines: state.routines.map((r) =>
    r.id === routineId
      ? { ...r, steps: [...r.steps, { id: uid(), done: {}, skipped: {}, title: 'New step', ...step }] }
      : r,
  ),
})

export const updateStep = (state, routineId, step) => ({
  ...state,
  routines: state.routines.map((r) =>
    r.id === routineId ? { ...r, steps: r.steps.map((s) => (s.id === step.id ? { ...s, ...step } : s)) } : r,
  ),
})

export const deleteStep = (state, routineId, stepId) => ({
  ...state,
  routines: state.routines.map((r) => (r.id === routineId ? { ...r, steps: r.steps.filter((s) => s.id !== stepId) } : r)),
})

export const moveStep = (state, routineId, stepId, dir) => ({
  ...state,
  routines: state.routines.map((r) => {
    if (r.id !== routineId) return r
    const steps = [...r.steps]
    const i = steps.findIndex((s) => s.id === stepId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= steps.length) return r
    ;[steps[i], steps[j]] = [steps[j], steps[i]]
    return { ...r, steps }
  }),
})

export const toggleStepDone = (state, routineId, stepId, iso) =>
  ({
    ...state,
    routines: state.routines.map((r) =>
      r.id !== routineId
        ? r
        : {
            ...r,
            steps: r.steps.map((s) => {
              if (s.id !== stepId) return s
              const done = { ...(s.done || {}) }
              const skipped = { ...(s.skipped || {}) }
              if (done[iso]) delete done[iso]
              else {
                done[iso] = true
                delete skipped[iso]
              }
              return { ...s, done, skipped }
            }),
          },
    ),
  })

export const toggleStepSkipped = (state, routineId, stepId, iso) =>
  ({
    ...state,
    routines: state.routines.map((r) =>
      r.id !== routineId
        ? r
        : {
            ...r,
            steps: r.steps.map((s) => {
              if (s.id !== stepId) return s
              const done = { ...(s.done || {}) }
              const skipped = { ...(s.skipped || {}) }
              if (skipped[iso]) delete skipped[iso]
              else {
                skipped[iso] = true
                delete done[iso]
              }
              return { ...s, done, skipped }
            }),
          },
    ),
  })

// ---------------------------------------------------------------- tasks
export const addTask = (state, task) => ({ ...state, tasks: [...state.tasks, { id: uid(), done: false, exceptions: {}, ...task }] })

export const updateTask = (state, task) => ({
  ...state,
  tasks: state.tasks.map((t) => (t.id === task.id ? { ...t, ...task } : t)),
})

export const deleteTask = (state, id) => ({ ...state, tasks: state.tasks.filter((t) => t.id !== id) })

// iso is the occurrence date; for non-recurring tasks pass the task's own date.
export const toggleTaskDone = (state, taskId, iso) =>
  ({
    ...state,
    tasks: state.tasks.map((t) => {
      if (t.id !== taskId) return t
      if (!t.recurrence) return { ...t, done: !t.done, doneAt: !t.done ? iso : null }
      const ex = { ...(t.exceptions || {}) }
      const cur = ex[iso] || {}
      ex[iso] = { ...cur, done: !cur.done, deleted: false }
      return { ...t, exceptions: ex }
    }),
  })

// Delete: whole task if not recurring, otherwise just this occurrence.
export const deleteOccurrence = (state, taskId, iso) => {
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) return state
  if (!task.recurrence) return deleteTask(state, taskId)
  return {
    ...state,
    tasks: state.tasks.map((t) => {
      if (t.id !== taskId) return t
      const ex = { ...(t.exceptions || {}) }
      ex[iso] = { ...(ex[iso] || {}), deleted: true }
      return { ...t, exceptions: ex }
    }),
  }
}

// Edit "this occurrence only": detach it into a standalone one-off task and
// mark the original occurrence as deleted (no duplicates, no date shifts).
export const detachOccurrence = (state, taskId, iso, patch = {}) => {
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) return state
  const copy = {
    ...task,
    ...patch,
    id: uid(),
    date: patch.date || iso,
    recurrence: null,
    exceptions: {},
    done: false,
    doneAt: null,
    detachedFrom: task.id,
  }
  const withCopy = { ...state, tasks: [...state.tasks, copy] }
  return {
    ...withCopy,
    tasks: withCopy.tasks.map((t) => {
      if (t.id !== taskId) return t
      const ex = { ...(t.exceptions || {}) }
      ex[iso] = { ...(ex[iso] || {}), deleted: true }
      return { ...t, exceptions: ex }
    }),
  }
}

// ---------------------------------------------------------------- habits
export const addHabit = (state, habit) => ({
  ...state,
  habits: [
    ...state.habits,
    {
      id: uid(), icon: '🌱', color: 'sage', checkins: {}, goal: 0, paused: false, archived: false,
      freq: { type: 'daily', days: [], timesPerWeek: 3 }, reminder: { on: false, time: '20:00' },
      createdAt: new Date().toISOString(), ...habit,
    },
  ],
})

export const updateHabit = (state, habit) => ({
  ...state,
  habits: state.habits.map((h) => (h.id === habit.id ? { ...h, ...habit } : h)),
})

export const deleteHabit = (state, id) => ({
  ...state,
  habits: state.habits.filter((h) => h.id !== id),
  goals: state.goals.map((g) => (g.habitId === id ? { ...g, habitId: null } : g)),
})

export const setHabitCheckin = (state, habitId, iso, value) =>
  ({
    ...state,
    habits: state.habits.map((h) => {
      if (h.id !== habitId) return h
      const checkins = { ...(h.checkins || {}) }
      if (value === null || value === undefined || value === false) delete checkins[iso]
      else checkins[iso] = value
      return { ...h, checkins }
    }),
  })

export const incrementHabitCheckin = (state, habitId, iso, delta) => {
  const h = state.habits.find((x) => x.id === habitId)
  if (!h) return state
  const cur = typeof h.checkins?.[iso] === 'number' ? h.checkins[iso] : h.checkins?.[iso] ? 1 : 0
  const next = Math.max(0, cur + delta)
  return setHabitCheckin(state, habitId, iso, next === 0 ? null : next)
}

// ---------------------------------------------------------------- study
export const addSubject = (state, subject) => ({
  ...state,
  study: { ...state.study, subjects: [...state.study.subjects, { id: uid(), color: 'lavender', ...subject }] },
})

export const updateSubject = (state, subject) => ({
  ...state,
  study: { ...state.study, subjects: state.study.subjects.map((s) => (s.id === subject.id ? { ...s, ...subject } : s)) },
})

export const deleteSubject = (state, id) => ({
  ...state,
  study: {
    ...state.study,
    subjects: state.study.subjects.filter((s) => s.id !== id),
    items: state.study.items.map((i) => (i.subjectId === id ? { ...i, subjectId: '' } : i)),
    sessions: state.study.sessions.map((s) => (s.subjectId === id ? { ...s, subjectId: '' } : s)),
  },
})

export const addStudyItem = (state, item) => ({
  ...state,
  study: {
    ...state.study,
    items: [...state.study.items, { id: uid(), priority: 'medium', estMinutes: 30, subtasks: [], done: false, ...item }],
  },
})

export const updateStudyItem = (state, item) => ({
  ...state,
  study: { ...state.study, items: state.study.items.map((i) => (i.id === item.id ? { ...i, ...item } : i)) },
})

export const deleteStudyItem = (state, id) => ({
  ...state,
  study: { ...state.study, items: state.study.items.filter((i) => i.id !== id) },
})

export const toggleStudyItem = (state, id) => ({
  ...state,
  study: {
    ...state.study,
    items: state.study.items.map((i) => (i.id === id ? { ...i, done: !i.done, doneAt: !i.done ? new Date().toISOString() : null } : i)),
  },
})

export const toggleSubtask = (state, itemId, subId) => ({
  ...state,
  study: {
    ...state.study,
    items: state.study.items.map((i) =>
      i.id !== itemId
        ? i
        : { ...i, subtasks: (i.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s)) },
    ),
  },
})

export const addSubtask = (state, itemId, title) => ({
  ...state,
  study: {
    ...state.study,
    items: state.study.items.map((i) =>
      i.id === itemId ? { ...i, subtasks: [...(i.subtasks || []), { id: uid(), title, done: false }] } : i,
    ),
  },
})

export const deleteSubtask = (state, itemId, subId) => ({
  ...state,
  study: {
    ...state.study,
    items: state.study.items.map((i) => (i.id === itemId ? { ...i, subtasks: (i.subtasks || []).filter((s) => s.id !== subId) } : i)),
  },
})

export const addSession = (state, session) => ({
  ...state,
  study: { ...state.study, sessions: [{ id: uid(), ...session }, ...state.study.sessions] },
})

export const deleteSession = (state, id) => ({
  ...state,
  study: { ...state.study, sessions: state.study.sessions.filter((s) => s.id !== id) },
})

export const updateSession = (state, session) => ({
  ...state,
  study: {
    ...state.study,
    sessions: state.study.sessions.map((s) => (s.id === session.id ? { ...s, ...session } : s)),
  },
})

// ---------------------------------------------------------------- goals
export const addGoal = (state, goal) => ({
  ...state,
  goals: [
    ...state.goals,
    { id: uid(), unit: 'percent', target: 100, updates: [], habitId: null, createdAt: new Date().toISOString(), ...goal },
  ],
})

export const updateGoal = (state, goal) => ({
  ...state,
  goals: state.goals.map((g) => (g.id === goal.id ? { ...g, ...goal } : g)),
})

export const deleteGoal = (state, id) => ({ ...state, goals: state.goals.filter((g) => g.id !== id) })

export const addGoalUpdate = (state, goalId, update) => ({
  ...state,
  goals: state.goals.map((g) =>
    g.id === goalId ? { ...g, updates: [{ id: uid(), date: new Date().toISOString().slice(0, 10), ...update }, ...g.updates] } : g,
  ),
})

export const deleteGoalUpdate = (state, goalId, updateId) => ({
  ...state,
  goals: state.goals.map((g) => (g.id === goalId ? { ...g, updates: g.updates.filter((u) => u.id !== updateId) } : g)),
})

// ---------------------------------------------------------------- finance
// Local-only budgets and savings. No bank links, no APIs, no inferences.
const financeList = (state, kind) => state.finance?.[kind] || []
const financePatch = (state, kind, list) => ({
  ...state,
  finance: { ...(state.finance || {}), [kind]: list },
})

export const addFinanceEntry = (state, kind, entry) =>
  financePatch(state, kind, [
    ...financeList(state, kind),
    { id: uid(), createdAt: new Date().toISOString(), ...entry },
  ])

export const updateFinanceEntry = (state, kind, entry) =>
  financePatch(state, kind, financeList(state, kind).map((e) => (e.id === entry.id ? { ...e, ...entry } : e)))

export const deleteFinanceEntry = (state, kind, id) =>
  financePatch(state, kind, financeList(state, kind).filter((e) => e.id !== id))

// ---------------------------------------------------------------- journal
export const addJournal = (state, entry) => ({
  ...state,
  journals: [{ id: uid(), createdAt: new Date().toISOString(), ...entry }, ...state.journals],
})

export const updateJournal = (state, entry) => ({
  ...state,
  journals: state.journals.map((j) => (j.id === entry.id ? { ...j, ...entry } : j)),
})

export const deleteJournal = (state, id) => ({ ...state, journals: state.journals.filter((j) => j.id !== id) })

// ---------------------------------------------------------------- suggestions
export const dismissSuggestion = (state, id) => ({
  ...state,
  suggestionsDismissed: [...new Set([...(state.suggestionsDismissed || []), id])],
})

export const resetSuggestions = (state) => ({ ...state, suggestionsDismissed: [] })

// ---------------------------------------------------------------- AI assistant
export const setAi = (state, patch) => ({ ...state, ai: { ...state.ai, ...patch } })

export const addMemory = (state, text, source = 'user') => ({
  ...state,
  ai: {
    ...state.ai,
    memories: [{ id: uid(), text: String(text).slice(0, 200), createdAt: new Date().toISOString(), source }, ...(state.ai.memories || [])].slice(0, 50),
  },
})

export const updateMemory = (state, id, text) => ({
  ...state,
  ai: { ...state.ai, memories: (state.ai.memories || []).map((m) => (m.id === id ? { ...m, text: String(text).slice(0, 200) } : m)) },
})

export const deleteMemory = (state, id) => ({
  ...state,
  ai: { ...state.ai, memories: (state.ai.memories || []).filter((m) => m.id !== id) },
})

export const clearMemories = (state) => ({ ...state, ai: { ...state.ai, memories: [] } })

// Per-message rating from the user ("was this helpful?"). Stored on the
// message so it travels with the transcript; the UI also mirrors a compact
// entry (area + rating only, never the text) into ai.insightFeedback.
export const setMessageFeedback = (state, conversationId, messageId, fb) => ({
  ...state,
  ai: {
    ...state.ai,
    conversations: (state.ai.conversations || []).map((c) =>
      c.id !== conversationId
        ? c
        : {
            ...c,
            messages: c.messages.map((m) =>
              m.id === messageId
                ? { ...m, fb: { rating: fb?.rating || 'partly', followUp: fb?.followUp || null, at: new Date().toISOString() } }
                : m,
            ),
          },
    ),
  },
})

// Erases every stored feedback rating and the preferences derived from them.
export const clearInsightFeedback = (state) => ({ ...state, ai: { ...state.ai, insightFeedback: [] } })

const CONVERSATION_MAX = 20
const MESSAGE_MAX = 60

// Appends a message; creates the conversation when missing. Only called when
// conversation retention is enabled (the UI enforces the opt-out).
export const appendMessage = (state, conversationId, message) => {
  const conversations = [...(state.ai.conversations || [])]
  const idx = conversations.findIndex((c) => c.id === conversationId)
  const msg = { id: uid(), ts: new Date().toISOString(), ...message }
  if (idx === -1) {
    conversations.unshift({
      id: conversationId,
      title: String(message.text || 'New chat').slice(0, 48) || 'New chat',
      createdAt: msg.ts,
      updatedAt: msg.ts,
      messages: [msg],
    })
  } else {
    const conv = { ...conversations[idx], updatedAt: msg.ts, messages: [...conversations[idx].messages, msg].slice(-MESSAGE_MAX) }
    conversations.splice(idx, 1)
    conversations.unshift(conv)
  }
  return { ...state, ai: { ...state.ai, conversations: conversations.slice(0, CONVERSATION_MAX) } }
}

export const deleteConversation = (state, id) => ({
  ...state,
  ai: { ...state.ai, conversations: (state.ai.conversations || []).filter((c) => c.id !== id) },
})

export const clearConversations = (state) => ({ ...state, ai: { ...state.ai, conversations: [] } })
