// Focus timer with start / pause / resume / reset. Survives navigation and
// reloads (state is kept in localStorage) and logs real sessions.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store.jsx'
import { useUI, Btn, Field, Select } from './ui.jsx'
import { act } from '../lib/act-helper.js'
import { todayISO, nowHHMM } from '../lib/dates.js'
import { Pause, Play, RotateCcw } from './icons.jsx'

const TIMER_KEY = 'haircycle:timer:v1'

function readTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY)
    if (!raw) return null
    const t = JSON.parse(raw)
    if (t && typeof t.acc === 'number') return t
  } catch {
    /* ignore */
  }
  return null
}

function writeTimer(t) {
  try {
    if (!t || (t.acc === 0 && !t.running)) localStorage.removeItem(TIMER_KEY)
    else localStorage.setItem(TIMER_KEY, JSON.stringify(t))
  } catch {
    /* ignore */
  }
}

export function useTimerState() {
  const [t, setT] = useState(() => readTimer() || { acc: 0, running: false, startedAt: null })
  const [now, setNow] = useState(() => Date.now())
  const startedLabel = useRef(null)

  useEffect(() => {
    writeTimer(t)
  }, [t])

  useEffect(() => {
    if (!t.running) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [t.running])

  const elapsedMs = t.acc + (t.running && t.startedAt ? now - t.startedAt : 0)

  const start = () => {
    if (t.running) return
    startedLabel.current = nowHHMM()
    setT({ acc: t.acc, running: true, startedAt: Date.now() })
  }
  const pause = () => {
    if (!t.running) return
    setT({ acc: t.acc + (Date.now() - t.startedAt), running: false, startedAt: null })
  }
  const reset = () => {
    startedLabel.current = null
    setT({ acc: 0, running: false, startedAt: null })
  }
  return { elapsedMs, running: t.running, start, pause, reset, startedLabel }
}

export function formatClock(ms) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export default function Timer({ compact = false, onSaved }) {
  const store = useStore()
  const { toast, confirm } = useUI()
  const { elapsedMs, running, start, pause, reset, startedLabel } = useTimerState()
  const [subjectId, setSubjectId] = useState('')
  const [note, setNote] = useState('')

  const subjects = store.state.study.subjects
  const minutes = Math.round(elapsedMs / 60000)

  const save = () => {
    if (running) pause()
    if (minutes < 1) {
      toast('Session under 1 minute — nothing logged.', { tone: 'info' })
      reset()
      return
    }
    act(store, 'addSession', {
      subjectId,
      date: todayISO(),
      start: startedLabel.current || nowHHMM(),
      minutes,
      note: note.trim(),
    })
    toast(`Study session saved — ${minutes} min`)
    reset()
    setNote('')
    if (onSaved) onSaved()
  }

  const askReset = async () => {
    if (minutes >= 1) {
      const ok = await confirm({
        title: 'Discard this session?',
        body: `${minutes} minute(s) will not be logged.`,
        confirmLabel: 'Discard',
        danger: true,
      })
      if (!ok) return
    }
    reset()
  }

  return (
    <div className={`timer ${compact ? 'timer-compact' : ''}`}>
      <div className="timer-clock" aria-live="off">
        {formatClock(elapsedMs)}
      </div>
      <div className="timer-controls">
        {running ? (
          <Btn variant="primary" onClick={pause}>
            <Pause size={16} /> Pause
          </Btn>
        ) : (
          <Btn variant="primary" onClick={start}>
            <Play size={16} /> {elapsedMs > 0 ? 'Resume' : 'Start'}
          </Btn>
        )}
        <Btn variant="ghost" onClick={askReset} disabled={elapsedMs === 0 && !running}>
          <RotateCcw size={16} /> Reset
        </Btn>
        <Btn variant="soft" onClick={save} disabled={elapsedMs === 0}>
          Save session
        </Btn>
      </div>
      {!compact && (
        <div className="timer-meta">
          <Field label="Subject (optional)">
            <Select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              options={[{ id: '', label: 'No subject' }, ...subjects.map((s) => ({ id: s.id, label: s.name }))]}
            />
          </Field>
          <Field label="Note (optional)">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you work on?" />
          </Field>
        </div>
      )}
    </div>
  )
}
