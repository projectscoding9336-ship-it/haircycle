import { useEffect, useRef, useState } from 'react'
import { AppCtx } from './appctx.js'
import { useStore } from './store.jsx'
import { Modal, useUI } from './components/ui.jsx'
import Shell from './components/Shell.jsx'
import Home from './components/Home.jsx'
import UniverseHome from './components/UniverseHome.jsx'
import Finance from './components/Finance.jsx'
import Journal from './components/Journal.jsx'
import Reminders from './components/Reminders.jsx'
import Assistant from './components/Assistant.jsx'
import CalendarPage from './components/CalendarPage.jsx'
import HairCare from './components/HairCare.jsx'
import Skincare from './components/Skincare.jsx'
import Study from './components/Study.jsx'
import Habits from './components/Habits.jsx'
import Goals from './components/Goals.jsx'
import Settings from './components/Settings.jsx'
import Profile from './components/Profile.jsx'
import Onboarding from './components/Onboarding.jsx'
import Organise from './components/Organise.jsx'
import Insights from './components/Insights.jsx'
import AIHub from './components/AIHub.jsx'
import WashForm from './components/forms/WashForm.jsx'
import TaskForm from './components/forms/TaskForm.jsx'
import ProductForm from './components/forms/ProductForm.jsx'
import HabitForm from './components/forms/HabitForm.jsx'
import StudyItemForm from './components/forms/StudyItemForm.jsx'
import GoalForm from './components/forms/GoalForm.jsx'
import SessionForm from './components/forms/SessionForm.jsx'
import JournalForm from './components/forms/JournalForm.jsx'
import FinanceForm from './components/forms/FinanceForm.jsx'
import HabitsQuick from './components/forms/HabitsQuick.jsx'
import Timer from './components/Timer.jsx'
import { dueReminders, markNotified, notifiedToday } from './lib/reminders.js'
import { storageAvailable } from './lib/persist.js'
import { appearanceAttrs, applyAppearance } from './lib/appearance.js'

const PAGES = {
  home: Home,
  // The Universe is an optional experience, never a blocker to normal use.
  universe: UniverseHome,
  'home-flat': Home, // kept so older links keep working
  finance: Finance,
  journal: Journal,
  reminders: Reminders,
  assistant: Assistant,
  calendar: CalendarPage,
  hair: HairCare,
  skincare: Skincare,
  study: Study,
  habits: Habits,
  goals: Goals,
  settings: Settings,
  profile: Profile,
  organise: Organise,
  insights: Insights,
  ai: AIHub,
}

// Returns the route for hashes shaped like "#/page". An empty hash means the
// home page; any OTHER hash (for example an in-page anchor such as the skip
// link's "#main") returns null so it can never change the current route.
function routeFromHash() {
  const hash = window.location.hash || ''
  const m = hash.match(/^#\/([a-z-]+)/)
  if (m) return m[1]
  return hash === '' || hash === '#' ? 'home' : null
}

function useHashRoute() {
  const [route, setRoute] = useState(() => routeFromHash() || 'home')
  useEffect(() => {
    const onHash = () => {
      const r = routeFromHash()
      if (r) setRoute(r)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (r) => {
    setRoute(r)
    try {
      window.location.hash = `#/${r}`
      document.getElementById('main')?.scrollTo?.({ top: 0 })
      window.scrollTo({ top: 0 })
    } catch {
      /* ignore */
    }
  }
  return { route, go }
}

export default function App() {
  const store = useStore()
  const { toast } = useUI()
  const { route, go } = useHashRoute()
  const [modal, setModal] = useState(null)

  const openModal = (type, props = {}) => setModal({ type, props })
  const closeModal = () => setModal(null)

  // ---- first-run welcome: brand-new profiles only (meta flag === false) ----
  const welcomeShown = useRef(false)
  useEffect(() => {
    if (welcomeShown.current) return
    if (store.state.meta?.onboardingDone === false) {
      welcomeShown.current = true
      openModal('onboarding')
    }
  }, [store.state.meta?.onboardingDone])

  // ---- theme, text size and reduced motion (light / dark / system) ----
  useEffect(() => {
    const s = store.state.settings
    const apply = () => {
      const attrs = appearanceAttrs(s, {
        prefersDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
        prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      })
      applyAppearance(document.documentElement, attrs)
      // theme-color must follow the IN-APP theme, not the OS preference
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', attrs.theme === 'dark' ? '#17151f' : '#faf6ef')
    }
    apply()
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)')
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => apply()
    darkMq.addEventListener?.('change', onChange)
    motionMq.addEventListener?.('change', onChange)
    return () => {
      darkMq.removeEventListener?.('change', onChange)
      motionMq.removeEventListener?.('change', onChange)
    }
  }, [
    store.state.settings.theme,
    store.state.settings.fontScale,
    store.state.settings.reducedMotion,
    store.state.settings.animationsEnabled,
    store.state.settings.animationIntensity,
    store.state.settings.soundEnabled,
  ])

  // ---- surface storage problems honestly ----
  useEffect(() => {
    if (store.saveIssue) toast(store.saveIssue, { tone: 'error', duration: 7000 })
  }, [store.saveIssue, toast])

  // ---- localStorage blocked (private mode / blocked storage)? Warn once. ----
  useEffect(() => {
    if (!storageAvailable()) {
      toast(
        'This browser is blocking local storage (private mode?), so changes may not survive a refresh. Export a backup from Settings before you close the tab.',
        { tone: 'error', duration: 9000 },
      )
    }
  }, [toast])

  // ---- in-app reminders (foreground only — see Settings for limits) ----
  const stateRef = useRef(store.state)
  useEffect(() => {
    stateRef.current = store.state
  })
  useEffect(() => {
    const check = () => {
      const st = stateRef.current
      const due = dueReminders(st)
      for (const item of due) {
        if (notifiedToday(item.id)) continue
        markNotified(item.id)
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('HairCycle Life', { body: item.title, tag: item.id })
          } catch {
            toast(item.title, { tone: 'info', duration: 8000 })
          }
        } else {
          toast(item.title, { tone: 'info', duration: 8000 })
        }
      }
    }
    check()
    const id = setInterval(check, 60000)
    return () => clearInterval(id)
  }, [toast])

  const Page = PAGES[route] || PAGES.home
  const ctx = { route, go, modal, openModal, closeModal }

  const renderModal = () => {
    if (!modal) return null
    const { type, props } = modal
    const M = Modal
    switch (type) {
      case 'wash':
        return (
          <M title={props.wash ? 'Edit wash record' : 'Log a wash'} onClose={closeModal} wide>
            <WashForm {...props} />
          </M>
        )
      case 'task':
        return (
          <M title={props.task ? 'Edit task' : 'Add a task'} onClose={closeModal}>
            <TaskForm {...props} />
          </M>
        )
      case 'product':
        return (
          <M title={props.product ? 'Edit product' : 'Add a product'} onClose={closeModal} wide>
            <ProductForm {...props} />
          </M>
        )
      case 'habit':
        return (
          <M title={props.habit ? 'Edit habit' : 'New habit'} onClose={closeModal}>
            <HabitForm {...props} />
          </M>
        )
      case 'studyItem':
        return (
          <M title={props.item ? 'Edit study item' : 'Add study item'} onClose={closeModal}>
            <StudyItemForm {...props} />
          </M>
        )
      case 'session':
        return (
          <M title="Edit session" onClose={closeModal}>
            <SessionForm {...props} />
          </M>
        )
      case 'goal':
        return (
          <M title={props.goal ? 'Edit goal' : 'New goal'} onClose={closeModal}>
            <GoalForm {...props} />
          </M>
        )
      case 'journal':
        return (
          <M title={props.entry ? 'Edit journal entry' : 'New journal entry'} onClose={closeModal} wide>
            <JournalForm {...props} />
          </M>
        )
      case 'timer':
        return (
          <M title="Focus timer" onClose={closeModal}>
            <Timer />
          </M>
        )
      case 'habits-quick':
        return (
          <M title="Today's habits" onClose={closeModal}>
            <HabitsQuick />
          </M>
        )
      case 'onboarding':
        return <Onboarding onDone={closeModal} />
      case 'finance':
        return (
          <M title={props.entry ? 'Edit entry' : 'Add entry'} onClose={closeModal}>
            <FinanceForm {...props} />
          </M>
        )
      default:
        return null
    }
  }

  return (
    <AppCtx.Provider value={ctx}>
      <Shell>
        {/* Keep the Universe (and its single WebGL context) mounted on every
            route; hide and pause it instead of unmounting. */}
        <div style={route === 'universe' ? undefined : { display: 'none' }}>
          <UniverseHome paused={route !== 'universe'} />
        </div>
        {route !== 'universe' && <Page />}
      </Shell>
      {renderModal()}
    </AppCtx.Provider>
  )
}
