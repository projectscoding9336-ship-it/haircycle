// Pure mobile navigation model — no React or icon imports, so it is testable
// in Node. Shell attaches Lucide icons in appctx.js; this file owns the rules.
export const MOBILE_TAB_DEFS = [
  { id: 'home', label: 'Home', route: 'home', pages: ['home', 'home-flat', 'universe', 'explore', 'ai', 'assistant'] },
  { id: 'planner', label: 'Planner', route: 'calendar', pages: ['calendar', 'organise', 'study', 'habits', 'reminders', 'finance'] },
  { id: 'add', label: 'Add', action: 'quick-add' },
  { id: 'progress', label: 'Progress', route: 'insights', pages: ['insights', 'goals', 'journal'] },
  { id: 'profile', label: 'Profile', route: 'profile', pages: ['profile', 'settings', 'hair', 'skincare'] },
]

export function tabForRoute(route) {
  return MOBILE_TAB_DEFS.find((t) => t.pages?.includes(route))?.id || 'home'
}
