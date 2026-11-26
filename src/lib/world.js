// Pure decisions for the Explore world. No DOM, no Three.js — so every rule is
// unit-testable. The 3D scene is decorative; these destinations are the real
// navigation targets and are also offered as plain buttons in the 2D fallback.
export const WORLD_ISLANDS = [
  { id: 'today', label: 'Today', route: 'home', tone: 'accent', x: -5, z: 0, hint: 'Your day at a glance' },
  { id: 'explore', label: 'Explore', route: 'hair', tone: 'sky', x: -2.5, z: -3.5, hint: 'Care & discovery' },
  { id: 'organise', label: 'Organise', route: 'organise', tone: 'sage', x: 2.5, z: -3.5, hint: 'Plans in one place' },
  { id: 'ai', label: 'AI', route: 'assistant', tone: 'rose', x: 5, z: 0, hint: 'Talk it through' },
  { id: 'insights', label: 'Insights', route: 'insights', tone: 'plum', x: 2.5, z: 3.5, hint: 'See your progress' },
  { id: 'profile', label: 'Profile', route: 'profile', tone: 'gold', x: -2.5, z: 3.5, hint: 'Make it yours' },
]

// 3D loads only when all three conditions hold. Reduced motion always wins:
// a person who asked for less movement is never dropped into an animation.
export function shouldShow3D({ enabled = true, reducedMotion = false, hidden = false } = {}) {
  return enabled === true && reducedMotion === false && hidden === false
}

// Browser capability check. Kept here (not in the 3D module) so the decision
// happens before the heavy chunk is requested. Never throws.
let cachedWebgl = null
export function webglAvailable() {
  if (cachedWebgl !== null) return cachedWebgl
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    cachedWebgl = !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    cachedWebgl = false
  }
  return cachedWebgl
}

// The same destinations, always available as accessible buttons.
export function worldLinks() {
  return WORLD_ISLANDS.map(({ id, label, route, hint }) => ({ id, label, route, hint }))
}
