// Small app-level context: current route + navigation + global modal control.
// Kept separate from store.jsx to avoid circular imports.
import { createContext, useContext } from 'react'
import {
  BellRing, BookOpen, CalendarDays, ClipboardList, Droplets, FileText, Flower2, Home as HomeIcon,
  PieChart, Plus, Radar, Repeat, Settings, Sparkles, Target, TrendingUp, User,
} from './components/icons.jsx'
import { MOBILE_TAB_DEFS, tabForRoute } from './lib/navigation.js'

export const AppCtx = createContext(null)

export function useApp() {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp must be used inside AppCtx provider')
  return v
}

// Icon = Lucide component (rendered as <n.icon size={..} /> by the shell).
// The nine original pages are still here, unchanged — existing links such as
// go('hair') and hashes like #/hair keep working exactly as before.
export const NAV = [
  { id: 'home', label: 'Home', icon: HomeIcon },
  { id: 'explore', label: 'Explore world', icon: Radar },
  { id: 'ai', label: 'AI hub', icon: Sparkles, module: 'ai' },
  { id: 'assistant', label: 'Assistant', icon: Sparkles, module: 'ai' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'reminders', label: 'Reminders', icon: BellRing },
  { id: 'hair', label: 'Hair Care', icon: Droplets },
  { id: 'skincare', label: 'Skincare', icon: Flower2, module: 'skincare' },
  { id: 'study', label: 'Study Planner', icon: BookOpen, module: 'study' },
  { id: 'organise', label: 'Organise hub', icon: ClipboardList },
  { id: 'habits', label: 'Habits', icon: Repeat, module: 'habits' },
  { id: 'insights', label: 'Insights hub', icon: TrendingUp },
  { id: 'goals', label: 'Goals & Insights', icon: Target, module: 'goals' },
  { id: 'finance', label: 'Finance', icon: PieChart },
  { id: 'journal', label: 'Journal', icon: FileText },
  { id: 'profile', label: 'Personalise', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export const VISIBLE_NAV = (state) =>
  NAV.filter((n) => {
    if (!n.module) return true
    if (n.module === 'ai') return state?.ai?.enabled !== false
    return state?.settings?.modules?.[n.module] !== false
  })

// ---------------------------------------------------------------- LifeOS
// Six top-level destinations group those pages. This is a navigation layer,
// NOT a page rewrite: clicking a destination opens the primary page below,
// and its other pages appear as sub-items in the sidebar / More sheet.
export const DESTINATIONS = [
  { id: 'today', label: 'Today', icon: HomeIcon, primary: 'home', pages: ['home', 'calendar', 'reminders'] },
  { id: 'explore', label: 'Explore', icon: Radar, primary: 'explore', pages: ['explore', 'hair', 'skincare'] },
  { id: 'organise', label: 'Organise', icon: ClipboardList, primary: 'organise', pages: ['organise', 'habits', 'study', 'finance'] },
  { id: 'ai', label: 'AI', icon: Sparkles, primary: 'ai', pages: ['ai', 'assistant'], module: 'ai' },
  { id: 'insights', label: 'Insights', icon: TrendingUp, primary: 'insights', pages: ['insights', 'goals'] },
  { id: 'profile', label: 'Profile', icon: User, primary: 'settings', pages: ['profile', 'settings', 'journal'] },
]

// Which destination is the given page route part of? Defaults to Today so an
// unknown hash can never leave the navigation in a confusing "nothing on"
// state.
export function destinationForRoute(route) {
  return DESTINATIONS.find((d) => d.pages.includes(route))?.id || 'today'
}

// ---------------------------------------------------------------- mobile tabs
// Five compact tabs. "Add" is an action, not a page — it opens the quick-add
// sheet. Rules live in lib/navigation.js (pure, testable); icons are attached
// here where Lucide is available.
const TAB_ICONS = {
  home: HomeIcon,
  planner: CalendarDays,
  add: Plus,
  progress: TrendingUp,
  profile: User,
}

export const MOBILE_TABS = MOBILE_TAB_DEFS.map((t) => ({ ...t, icon: TAB_ICONS[t.id] }))
export { tabForRoute }

// Module switches still work: hiding a module hides its whole destination.
export const VISIBLE_DESTINATIONS = (state) =>
  DESTINATIONS.filter((d) => {
    if (!d.module) return true
    if (d.module === 'ai') return state?.ai?.enabled !== false
    return state?.settings?.modules?.[d.module] !== false
  })
