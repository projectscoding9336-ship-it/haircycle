// Edit a logged study session: date, start time, duration, subject, note.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Field, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'

export default function SessionForm({ session }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => ({
    date: session?.date || '',
    start: session?.start || '',
    minutes: session?.minutes ?? 30,
    subjectId: session?.subjectId || '',
    note: session?.note || '',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))
  const subjects = store.state.study.subjects

  const submit = (e) => {
    e.preventDefault()
    const minutes = Number(f.minutes)
    if (!f.date) {
      toast('Please pick a date for this session.', { tone: 'error' })
      return
    }
    if (!Number.isFinite(minutes) || minutes < 1) {
      toast('Minutes must be at least 1.', { tone: 'error' })
      return
    }
    act(store, 'updateSession', {
      id: session.id,
      date: f.date,
      start: f.start,
      minutes,
      subjectId: f.subjectId,
      note: f.note.trim(),
    })
    toast('Session updated')
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this session?',
      body: 'The time will no longer count in summaries.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteSession', session.id)
    toast('Session deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="grid-2">
        <Field label="Date">
          <TextInput data-autofocus type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} required />
        </Field>
        <Field label="Start time (optional)">
          <TextInput type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} />
        </Field>
      </div>

      <div className="grid-2">
        <Field label="Subject">
          <select className="input select" value={f.subjectId} onChange={(e) => set({ subjectId: e.target.value })}>
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Minutes">
          <TextInput type="number" min="1" max="1440" value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} required />
        </Field>
      </div>

      <Field label="Note (optional)">
        <TextArea value={f.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>

      <div className="form-actions">
        <Btn variant="ghost-danger" onClick={remove}>Delete</Btn>
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>Cancel</Btn>
        <Btn variant="primary" type="submit">Save</Btn>
      </div>
    </form>
  )
}
