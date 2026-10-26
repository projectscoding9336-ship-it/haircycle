// Optional questionnaire / journal entry. Every question can be skipped, and
// answers stay editable later. Stored as user-reported observations only.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Field, Segmented, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { JOURNAL_FIELDS, JOURNAL_TYPES } from '../../lib/model.js'
import { todayISO } from '../../lib/dates.js'

export default function JournalForm({ entry, type, date: initialDate }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [t, setT] = useState(entry?.type || type || 'scalp')
  const [date, setDate] = useState(entry?.date || initialDate || todayISO())
  const [answers, setAnswers] = useState(entry?.answers || {})
  const [notes, setNotes] = useState(entry?.notes || '')

  const setAnswer = (key, value) => setAnswers((prev) => ({ ...prev, [key]: value }))

  const submit = (e) => {
    e.preventDefault()
    const cleaned = Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== '' && v !== undefined && v !== null))
    if (Object.keys(cleaned).length === 0 && !notes.trim()) {
      toast('Nothing to save yet — answer any question or add a note. You can also just close this.', { tone: 'info' })
      return
    }
    if (entry) {
      act(store, 'updateJournal', { id: entry.id, type: t, date, answers: cleaned, notes: notes.trim() })
      toast('Journal entry updated')
    } else {
      act(store, 'addJournal', { type: t, date, answers: cleaned, notes: notes.trim() })
      toast('Journal entry saved')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({ title: 'Delete this journal entry?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteJournal', entry.id)
    toast('Journal entry deleted')
    closeModal()
  }

  const fields = JOURNAL_FIELDS[t] || []

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Journal type">
        <Segmented
          options={JOURNAL_TYPES}
          value={t}
          onChange={(v) => {
            setT(v)
            setAnswers({})
          }}
          ariaLabel="Journal type"
        />
      </Field>

      <Field label="Date">
        <TextInput type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
      </Field>

      <p className="hint">Answer only what you feel like — every question is optional, and you can update this later.</p>

      {fields.map((q) => (
        <Field key={q.key} label={q.label}>
          {q.type === 'select' ? (
            <select className="input select" value={answers[q.key] || ''} onChange={(e) => setAnswer(q.key, e.target.value)}>
              <option value="">Skip</option>
              {q.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : (
            <TextInput type="number" min="0" max="30" value={answers[q.key] || ''} onChange={(e) => setAnswer(q.key, e.target.value)} placeholder="Skip" />
          )}
        </Field>
      ))}

      <Field label="Notes (optional)">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything else you noticed…" />
      </Field>

      <p className="fineprint">Entries are your own observations. They are not medical assessments — only a professional can diagnose or treat.</p>

      <div className="form-actions">
        {entry && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {entry ? 'Save' : 'Save entry'}
        </Btn>
      </div>
    </form>
  )
}
