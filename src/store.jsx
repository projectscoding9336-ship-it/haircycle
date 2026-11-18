// React state store: one provider, autosave on every change, tiny API.
// Components call `act(actions.something, arg1, ...)` — pure functions from
// lib/actions.js applied to the current state.
//
// Saving is debounced so a burst of edits becomes one write (keeps big stores
// responsive), and it is always flushed before the tab goes away so no change
// can be lost by closing the page.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { loadState, saveState } from './lib/persist.js'

const StoreCtx = createContext(null)
const SAVE_DEBOUNCE_MS = 250

export function StoreProvider({ children }) {
  const [state, setState] = useState(() => loadState())
  const [saveIssue, setSaveIssue] = useState(null)
  const first = useRef(true)
  // Always-current copy of the state so delayed writes see the latest data.
  const stateRef = useRef(state)
  stateRef.current = state
  const timerRef = useRef(null)

  const writeNow = () => {
    const res = saveState(stateRef.current)
    setSaveIssue(res.ok ? null : res.error)
  }

  // Debounced save on every change (skipped for the initial load).
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      writeNow()
    }, SAVE_DEBOUNCE_MS)
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [state])

  // Flush any pending write when the page is hidden, closed or unmounted.
  // No setState here: the page may be going away.
  useEffect(() => {
    const flush = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      saveState(stateRef.current)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVisibility)
      flush()
    }
  }, [])

  const api = {
    state,
    saveIssue,
    act: (fn, ...args) => setState((s) => fn(s, ...args)),
    replace: (s) => setState(s),
  }

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const v = useContext(StoreCtx)
  if (!v) throw new Error('useStore must be used inside StoreProvider')
  return v
}
