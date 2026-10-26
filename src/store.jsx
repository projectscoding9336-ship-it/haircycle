// React state store: one provider, autosave on every change, tiny API.
// Components call `act(actions.something, arg1, ...)` — pure functions from
// lib/actions.js applied to the current state.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { loadState, saveState } from './lib/persist.js'

const StoreCtx = createContext(null)

export function StoreProvider({ children }) {
  const [state, setState] = useState(() => loadState())
  const [saveIssue, setSaveIssue] = useState(null)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const res = saveState(state)
    setSaveIssue(res.ok ? null : res.error)
  }, [state])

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
