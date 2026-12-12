// Data model: constants, defaults, and the safe versioned migration
// (v1 → v2 → v3 → v4). Pure module (no browser APIs) so it can be unit-tested
// in Node. No migration ever discards a record the previous version understood.
import { todayISO } from './dates.js'
import { uid } from './id.js'

export const STORAGE_KEY = 'haircycle:data:v1' // kept from v1 so existing data is found
export const BACKUP_KEY = 'haircycle:data:backup:v1'
// Snapshot taken right before an import replaces everything, so a mistaken
// restore can still be recovered from Settings → Data & privacy.
export const PREIMPORT_KEY = 'haircycle:data:preimport'
export const SCHEMA_VERSION = 4
export const APP_NAME = 'HairCycle Life'

// Accessibility / personalisation choices stored in settings (schema v4).
export const FONT_SCALES = ['standard', 'large', 'xl']
export const MOTION_MODES = ['system', 'on', 'off']
// Decorative animation choices (added without a schema bump — older stored
// profiles simply gain these defaults on load).
export const ANIMATION_INTENSITIES = ['subtle', 'normal']

// Module access keys the AI can read (users toggle these individually).
export const AI_MODULES = ['hair', 'skincare', 'study', 'habits', 'goals', 'calendar', 'products', 'routines', 'journal', 'settings']
export const AI_MODULE_LABELS = {
  hair: 'Hair care (washes, scalp notes)',
  skincare: 'Skincare routines & observations',
  study: 'Study planner (items, sessions)',
  habits: 'Habits & check-ins',
  goals: 'Goals & progress',
  calendar: 'Calendar, tasks & appointments',
  products: 'Products',
  routines: 'Routine steps',
  journal: 'Journal entries',
  settings: 'Settings help & preferences',
}

// ---------------------------------------------------------------- constants
export const SCALP_TYPES = ['Dry', 'Normal', 'Oily', 'Combination', 'Not sure']
export const LEVELS = ['None', 'Mild', 'Moderate']
export const OIL_LEVELS = ['None', 'Light', 'Medium', 'Heavy']
export const CONCERNS = [
  'Dryness', 'Breakage', 'Frizz', 'Split ends', 'Dullness',
  'Excess oil', 'Scalp buildup', 'Thinning appearance', 'Color-treated', 'Heat styling',
]

export const PRODUCT_CATEGORIES = [
  { id: 'shampoo', label: 'Shampoo' },
  { id: 'conditioner', label: 'Conditioner' },
  { id: 'leavein', label: 'Leave-in' },
  { id: 'oil', label: 'Oil' },
  { id: 'mask', label: 'Mask' },
  { id: 'treatment', label: 'Treatment' },
  { id: 'skincare', label: 'Skincare' },
  { id: 'other', label: 'Custom…' },
]
export const PRODUCT_STATUS = [
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
  { id: 'discontinued', label: 'Discontinued' },
]

export const ROUTINE_CATEGORIES = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'wash', label: 'Wash day' },
  { id: 'weekly', label: 'Weekly care' },
  { id: 'study', label: 'Study sessions' },
  { id: 'bedtime', label: 'Bedtime' },
  { id: 'skin-am', label: 'Skincare — Morning' },
  { id: 'skin-pm', label: 'Skincare — Evening' },
  { id: 'custom', label: 'Custom' },
]

export const TASK_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'appointment', label: 'Appointment' },
  { id: 'selfcare', label: 'Self-care' },
]

export const STUDY_TYPES = [
  { id: 'task', label: 'Task' },
  { id: 'assignment', label: 'Assignment' },
  { id: 'revision', label: 'Revision' },
  { id: 'exam', label: 'Exam' },
]
export const PRIORITIES = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
]

export const HABIT_COLORS = ['sage', 'lavender', 'rose', 'sky', 'gold']
export const GOAL_UNITS = [
  { id: 'percent', label: '%' },
  { id: 'count', label: 'count' },
  { id: 'minutes', label: 'minutes' },
  { id: 'sessions', label: 'sessions' },
]

export const HAIR_TEXTURES = ['Straight', 'Wavy', 'Curly', 'Coily', 'Not sure']
export const HAIR_LENGTHS = ['Short', 'Shoulder length', 'Mid-back', 'Long', 'Not sure']
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// ------------------------------------------------------------ questionnaire
// All questions are optional by design — users skip whatever they like.
export const JOURNAL_TYPES = [
  { id: 'scalp', label: 'Scalp' },
  { id: 'hair', label: 'Hair' },
  { id: 'skin', label: 'Skin' },
]

export const JOURNAL_FIELDS = {
  scalp: [
    { key: 'oiliness', label: 'Oiliness', type: 'select', options: OIL_LEVELS },
    { key: 'dryness', label: 'Dryness', type: 'select', options: LEVELS },
    { key: 'flaking', label: 'Flaking / dandruff', type: 'select', options: LEVELS },
    { key: 'itching', label: 'Itching', type: 'select', options: LEVELS },
    { key: 'redness', label: 'Redness', type: 'select', options: LEVELS },
    { key: 'tenderness', label: 'Tenderness / irritation', type: 'select', options: LEVELS },
    { key: 'sensitivity', label: 'Sensitivity noticed', type: 'select', options: LEVELS },
  ],
  hair: [
    { key: 'texture', label: 'Hair texture', type: 'select', options: HAIR_TEXTURES },
    { key: 'length', label: 'Hair length', type: 'select', options: HAIR_LENGTHS },
    { key: 'washFrequency', label: 'Washes per week (approx.)', type: 'number' },
    { key: 'styling', label: 'Styling / heat use', type: 'select', options: ['None', 'Occasional', 'Frequent'] },
    { key: 'environment', label: 'Environment', type: 'select', options: ['Not sure', 'Dry climate', 'Humid', 'Hard water', 'Soft water', 'Polluted city'] },
    { key: 'shedding', label: 'Hair shedding noticed', type: 'select', options: LEVELS },
  ],
  skin: [
    { key: 'dryness', label: 'Dryness', type: 'select', options: LEVELS },
    { key: 'oiliness', label: 'Oiliness', type: 'select', options: OIL_LEVELS },
    { key: 'breakouts', label: 'Breakouts', type: 'select', options: LEVELS },
    { key: 'reactivity', label: 'Reaction to a product', type: 'select', options: LEVELS },
    { key: 'sunscreen', label: 'Sunscreen used today', type: 'select', options: ['Yes', 'No', 'Not sure'] },
  ],
}

// ---------------------------------------------------------------- defaults
export function defaultWidgets() {
  return [
    { id: 'greeting', on: true },
    { id: 'progress', on: true },
    { id: 'schedule', on: true },
    { id: 'nextWash', on: true },
    { id: 'habits', on: true },
    { id: 'study', on: true },
    { id: 'deadlines', on: true },
    { id: 'conflicts', on: true },
    { id: 'recent', on: true },
    { id: 'weekly', on: true },
    { id: 'focus', on: true },
    { id: 'skin', on: true },
  ]
}

export const WIDGET_LABELS = {
  greeting: 'Greeting & quick add',
  progress: 'Daily progress',
  schedule: "Today's schedule",
  nextWash: 'Next hair wash',
  habits: 'Habit progress',
  study: 'Study deadlines',
  deadlines: 'Upcoming deadlines',
  conflicts: 'Schedule conflicts',
  recent: 'Recently completed',
  weekly: 'Weekly activity',
  focus: 'Focus timer',
  skin: 'Skincare today',
}

// Merge a saved widget list with current defaults: keep the user's on/off
// choices, add any widgets introduced by newer versions (default on).
export function mergeWidgets(saved) {
  if (!Array.isArray(saved)) return defaultWidgets()
  const byId = new Map(saved.map((w) => [w.id, !!w.on]))
  return defaultWidgets().map((w) => (byId.has(w.id) ? { id: w.id, on: byId.get(w.id) } : w))
}

const LEGACY_WASH_ROUTINE = [
  'Brush hair gently before washing',
  'Massage scalp with fingertips (1–2 min)',
  'Rinse thoroughly with lukewarm water',
  'Conditioner from mid-lengths to ends',
  'Pat dry with a soft towel',
  'Finish with a cool rinse or air dry',
]

function step(title, extra = {}) {
  return {
    id: uid(), title, description: '', category: '', productId: null, time: '',
    frequency: '', durationMin: null, reminder: false, notes: '', done: {}, skipped: {},
    ...extra,
  }
}

export function defaultRoutines(legacyLabels) {
  const washSteps = legacyLabels && legacyLabels.length ? legacyLabels : LEGACY_WASH_ROUTINE
  return [
    {
      id: uid(), name: 'Wash day', category: 'wash', icon: '💧', isExample: true,
      steps: washSteps.map((label) => step(typeof label === 'string' ? label : label.title)),
    },
    {
      id: uid(), name: 'Morning skincare', category: 'skin-am', icon: '🌤️', isExample: true,
      steps: [step('Cleanse gently'), step('Moisturizer'), step('Sunscreen if going outside')],
    },
    {
      id: uid(), name: 'Evening skincare', category: 'skin-pm', icon: '🌙', isExample: true,
      steps: [step('Cleanse gently (remove sunscreen)'), step('Moisturizer')],
    },
  ]
}

export function defaultProducts() {
  const d = todayISO()
  return [
    { id: uid(), name: 'Everyday Shampoo', brand: '', category: 'shampoo', customCategory: '', ingredients: '', purpose: '', directions: '', frequency: '', addedDate: d, purchaseDate: '', expiryDate: '', status: 'active', notes: '', reactions: '', isExample: true },
    { id: uid(), name: 'Everyday Conditioner', brand: '', category: 'conditioner', customCategory: '', ingredients: '', purpose: '', directions: '', frequency: '', addedDate: d, purchaseDate: '', expiryDate: '', status: 'active', notes: '', reactions: '', isExample: true },
  ]
}

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    settings: {
      theme: 'system',
      // Text size + motion preference (see lib/appearance.js for how they
      // become DOM attributes). 'system' = follow the OS setting.
      fontScale: 'standard',
      reducedMotion: 'system',
      // Screen animations and optional local sound. Both are safe defaults.
      animationsEnabled: true,
      animationIntensity: 'normal',
      soundEnabled: false,
      // Immersive Universe is the home environment. Additive setting; older
      // profiles get it on load and can switch to the flat dashboard anytime.
      universe3D: true,
      sidebarCollapsed: false,
      displayName: '',
      washIntervalDays: 3,
      nextWashDate: null,
      modules: { skincare: true, study: true, habits: true, goals: true },
      widgets: defaultWidgets(),
      reminders: { enabled: false, minutesWindow: 60, sunscreen: true, sunscreenTime: '08:00' },
      // Gentle study goal in minutes. Additive; older profiles get 25.
      studyDailyGoalMin: 25,
    },
    washes: [],
    products: defaultProducts(),
    routines: defaultRoutines(),
    journals: [],
    suggestionsDismissed: [],
    tasks: [],
    habits: [],
    goals: [],
    study: { subjects: [], items: [], sessions: [] },
    // Local-only, optional finance slice used by the Finance Planet. Additive:
    // older profiles simply gain empty arrays on load, with no data migration.
    finance: { budgets: [], savings: [] },
    ai: {
      enabled: true,
      assistantName: 'Lumi',
      moduleAccess: Object.fromEntries(AI_MODULES.map((m) => [m, true])),
      conversationRetention: true,
      memoryEnabled: true,
      memories: [],
      conversations: [],
      auditLog: [],
      pendingConfirmations: [],
      // Feedback on tips/replies ("was this helpful?") + preferences derived
      // from it. Aggregate only: area + rating, never conversation text.
      // Keep in sync with lib/ai/proactive.js PROACTIVE_DEFAULTS (inlined
      // here to avoid an import cycle — tests assert both match).
      insightFeedback: [],
      proactive: {
        enabled: false, // opt-in
        quietHours: { start: '22:00', end: '07:30' },
        maxPerDay: 1,
        cooldownDays: 7,
        suppressDays: 14,
        shown: [],
      },
      usage: { requests: 0, promptTokens: 0, completionTokens: 0, lastUsedAt: null },
      provider: { mode: 'proxy', baseUrl: '', model: '', proxyPath: '' },
    },
    // Only brand-new profiles show the welcome. Existing profiles have a meta
    // object without this key, which the UI treats as "already welcomed".
    meta: { createdAt: new Date().toISOString(), migratedFrom: null, onboardingDone: false },
  }
}

// ---------------------------------------------------------------- migration
function looksLikeV1(s) {
  return (
    s && typeof s === 'object' &&
    (Array.isArray(s.washes) || Array.isArray(s.products) || Array.isArray(s.routineItems) || s.settings) &&
    !s.version
  )
}

function migrateWashV1(w) {
  return {
    id: w.id || uid(),
    date: w.date,
    time: '',
    scalpType: w.scalpType || 'Not sure',
    dandruff: w.dandruff || 'None',
    oiliness: w.oiliness || 'Light',
    itching: w.itching || 'None',
    concerns: Array.isArray(w.concerns) ? w.concerns : [],
    oiled: false,
    oilProductId: null,
    productsUsed: [],
    shampoo: '',
    conditioner: '',
    treatments: '',
    observations: '',
    notes: w.notes || '',
  }
}

function migrateProductV1(p) {
  return {
    id: p.id || uid(),
    name: p.name || 'Product',
    brand: '',
    category: p.type === 'conditioner' ? 'conditioner' : 'shampoo',
    customCategory: '',
    ingredients: '',
    purpose: '',
    directions: '',
    frequency: '',
    addedDate: p.addedDate || todayISO(),
    purchaseDate: '',
    expiryDate: '',
    status: p.active === false ? 'paused' : 'active',
    notes: '',
    reactions: '',
  }
}

function migrateV1ToV2(v1) {
  const base = defaultState()
  base.settings.washIntervalDays = Number(v1.settings?.washIntervalDays) || 3
  base.settings.nextWashDate = v1.settings?.nextWashDate || null
  base.products = Array.isArray(v1.products) && v1.products.length ? v1.products.map(migrateProductV1) : base.products
  base.washes = Array.isArray(v1.washes) ? v1.washes.filter((w) => w && w.date).map(migrateWashV1) : []
  const legacy = Array.isArray(v1.routineItems) ? v1.routineItems.filter((i) => i && i.label).map((i) => i.label) : []
  base.routines = defaultRoutines(legacy.length ? legacy : null)
  base.meta.migratedFrom = 1
  return base
}

// Fill missing keys on an already-v2 state (forward compatibility).
function ensureV2Shape(parsed) {
  const base = defaultState()
  const s = {
    ...base,
    ...parsed,
    version: SCHEMA_VERSION,
    settings: {
      ...base.settings,
      ...(parsed.settings || {}),
      // Normalise the accessibility choices added in schema v4: anything we
      // don't recognise falls back to the safe default instead of being kept.
      fontScale: FONT_SCALES.includes(parsed.settings?.fontScale) ? parsed.settings.fontScale : 'standard',
      reducedMotion: MOTION_MODES.includes(parsed.settings?.reducedMotion) ? parsed.settings.reducedMotion : 'system',
      animationIntensity: ANIMATION_INTENSITIES.includes(parsed.settings?.animationIntensity)
        ? parsed.settings.animationIntensity
        : 'normal',
      animationsEnabled: parsed.settings?.animationsEnabled !== false,
      soundEnabled: parsed.settings?.soundEnabled === true,
      modules: { ...base.settings.modules, ...(parsed.settings?.modules || {}) },
      reminders: { ...base.settings.reminders, ...(parsed.settings?.reminders || {}) },
      widgets: mergeWidgets(parsed.settings?.widgets),
    },
  }
  s.meta = {
    ...base.meta,
    ...(parsed.meta || {}),
    // Existing profiles have already seen the app; never welcome them again.
    // Only an explicit false (a brand-new profile saved mid-welcome) survives.
    onboardingDone: parsed.meta?.onboardingDone === false ? false : true,
  }
  s.washes = Array.isArray(parsed.washes) ? parsed.washes.map((w) => migrateWashV1(w) && { ...migrateWashV1(w), ...w }) : []
  s.products = Array.isArray(parsed.products) ? parsed.products.map((p) => ({ ...migrateProductV1(p), ...p })) : base.products
  s.routines = Array.isArray(parsed.routines) ? parsed.routines : base.routines
  s.journals = Array.isArray(parsed.journals) ? parsed.journals : []
  s.suggestionsDismissed = Array.isArray(parsed.suggestionsDismissed) ? parsed.suggestionsDismissed : []
  s.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : []
  s.habits = Array.isArray(parsed.habits) ? parsed.habits : []
  s.goals = Array.isArray(parsed.goals) ? parsed.goals : []
  s.study = {
    subjects: Array.isArray(parsed.study?.subjects) ? parsed.study.subjects : [],
    items: Array.isArray(parsed.study?.items) ? parsed.study.items : [],
    sessions: Array.isArray(parsed.study?.sessions) ? parsed.study.sessions : [],
  }
  s.finance = {
    budgets: Array.isArray(parsed.finance?.budgets) ? parsed.finance.budgets : [],
    savings: Array.isArray(parsed.finance?.savings) ? parsed.finance.savings : [],
  }
  s.ai = {
    ...base.ai,
    ...(parsed.ai || {}),
    moduleAccess: { ...base.ai.moduleAccess, ...(parsed.ai?.moduleAccess || {}) },
    provider: { ...base.ai.provider, ...(parsed.ai?.provider || {}) },
    usage: { ...base.ai.usage, ...(parsed.ai?.usage || {}) },
    memories: Array.isArray(parsed.ai?.memories) ? parsed.ai.memories : [],
    conversations: Array.isArray(parsed.ai?.conversations) ? parsed.ai.conversations : [],
    auditLog: Array.isArray(parsed.ai?.auditLog) ? parsed.ai.auditLog : [],
    pendingConfirmations: Array.isArray(parsed.ai?.pendingConfirmations) ? parsed.ai.pendingConfirmations : [],
    insightFeedback: Array.isArray(parsed.ai?.insightFeedback) ? parsed.ai.insightFeedback : [],
    proactive: {
      ...base.ai.proactive,
      ...(parsed.ai?.proactive || {}),
      quietHours: { ...base.ai.proactive.quietHours, ...(parsed.ai?.proactive?.quietHours || {}) },
      shown: Array.isArray(parsed.ai?.proactive?.shown) ? parsed.ai.proactive.shown : [],
    },
  }
  return s
}

// v3 -> v4: adds the accessibility choices (text size, reduced motion).
// Purely additive — every existing record and setting is carried over intact.
function migrateV3ToV4(v3) {
  const s = ensureV2Shape(v3)
  if (!s.meta.migratedFrom) s.meta.migratedFrom = 3
  return s
}

// Entry point used by persist.js. Accepts anything; returns {state, migrated, fromVersion}.
export function migrate(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { state: defaultState(), migrated: false, fromVersion: null }
  }
  if (parsed.version === 1 || looksLikeV1(parsed)) {
    return { state: migrateV1ToV2(parsed), migrated: true, fromVersion: 1 }
  }
  if (parsed.version === 2) {
    // v2 → v4: adds the AI slice (assistant settings, memories, audit log) and
    // the v4 accessibility settings. All existing records are preserved.
    return { state: ensureV2Shape(parsed), migrated: true, fromVersion: 2 }
  }
  if (parsed.version === 3) {
    return { state: migrateV3ToV4(parsed), migrated: true, fromVersion: 3 }
  }
  if (parsed.version === SCHEMA_VERSION) {
    return { state: ensureV2Shape(parsed), migrated: false, fromVersion: SCHEMA_VERSION }
  }
  // Unknown/newer version: keep what we understand instead of destroying data.
  return { state: ensureV2Shape(parsed), migrated: true, fromVersion: parsed.version ?? null }
}
