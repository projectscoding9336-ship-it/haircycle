// Small app-level context: current route + navigation + global modal control.
// Kept separate from store.jsx to avoid circular imports.
import { createContext, useContext } from 'react'

export const AppCtx = createContext(null)

export function useApp() {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp must be used inside AppCtx provider')
  return v
}

export const NAV = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'assistant', label: 'Assistant', icon: '✨', module: 'ai' },
  { id: 'calendar', label: 'Calendar', icon: '📅' },
  { id: 'hair', label: 'Hair Care', icon: '💧' },
  { id: 'skincare', label: 'Skincare', icon: '🧴', module: 'skincare' },
  { id: 'study', label: 'Study Planner', icon: '📖', module: 'study' },
  { id: 'habits', label: 'Habits', icon: '🔁', module: 'habits' },
  { id: 'goals', label: 'Goals & Insights', icon: '🎯', module: 'goals' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
]

export const VISIBLE_NAV = (state) =>
  NAV.filter((n) => {
    if (!n.module) return true
    if (n.module === 'ai') return state?.ai?.enabled !== false
    return state?.settings?.modules?.[n.module] !== false
  })
