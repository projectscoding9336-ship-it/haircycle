// Small app-level context: current route + navigation + global modal control.
// Kept separate from store.jsx to avoid circular imports.
import { createContext, useContext } from 'react'
import {
  BookOpen, CalendarDays, Droplets, Flower2, Home as HomeIcon,
  Repeat, Settings, Sparkles, Target,
} from './components/icons.jsx'

export const AppCtx = createContext(null)

export function useApp() {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp must be used inside AppCtx provider')
  return v
}

// Icon = Lucide component (rendered as <n.icon size={..} /> by the shell).
export const NAV = [
  { id: 'home', label: 'Home', icon: HomeIcon },
  { id: 'assistant', label: 'Assistant', icon: Sparkles, module: 'ai' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'hair', label: 'Hair Care', icon: Droplets },
  { id: 'skincare', label: 'Skincare', icon: Flower2, module: 'skincare' },
  { id: 'study', label: 'Study Planner', icon: BookOpen, module: 'study' },
  { id: 'habits', label: 'Habits', icon: Repeat, module: 'habits' },
  { id: 'goals', label: 'Goals & Insights', icon: Target, module: 'goals' },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export const VISIBLE_NAV = (state) =>
  NAV.filter((n) => {
    if (!n.module) return true
    if (n.module === 'ai') return state?.ai?.enabled !== false
    return state?.settings?.modules?.[n.module] !== false
  })
