// Add / edit a study item: task, assignment, revision session or exam.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Chip, Field, Segmented, Stepper, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { PRIORITIES, STUDY_TYPES } from '../../lib/model.js'

export default function StudyItemForm({ item, defaultDate }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => ({
    subjectId: item?.subjectId || '',
    title: item?.title || '',
    type: item?.type || 'task',
    chapter: item?.chapter || '',
    topic: item?.topic || '',
    dueDate: item?.dueDate || defaultDate || '',
    priority: item?.priority || 'medium',
    estMinutes: item?.estMinutes || 30,
    notes: item?.notes || '',
    recWeekly: !!item?.recurrence,
    recUntil: item?.recurrence?.until || '',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))
  const subjects = store.state.study.subjects

  const submit = (e) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) {
      toast('Please give this item a title.', { tone: 'error' })
      return
    }
    const payload = {
      subjectId: f.subjectId,
      title,
      type: f.type,
      chapter: f.chapter.trim(),
      topic: f.topic.trim(),
      dueDate: f.dueDate,
      priority: f.priority,
      estMinutes: Number(f.estMinutes) || 30,
      notes: f.notes.trim(),
      recurrence: f.recWeekly ? { freq: 'weekly', interval: 1, until: f.recUntil || '' } : null,
    }
    if (item) {
      act(store, 'updateStudyItem', { ...payload, id: item.id })
      toast('Study item updated')
    } else {
      act(store, 'addStudyItem', payload)
      toast('Study item added')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({ title: `Delete “${item.title}”?`, body: 'Logged sessions are kept.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteStudyItem', item.id)
    toast('Study item deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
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
        <Field label="Type">
          <Segmented options={STUDY_TYPES} value={f.type} onChange={(v) => set({ type: v })} ariaLabel="Type" />
        </Field>
      </div>

      <Field label="Title">
        <TextInput data-autofocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Chapter 4 summary, Problem set 7…" required />
      </Field>

      <div className="grid-2">
        <Field label="Chapter (optional)">
          <TextInput value={f.chapter} onChange={(e) => set({ chapter: e.target.value })} />
        </Field>
        <Field label="Topic (optional)">
          <TextInput value={f.topic} onChange={(e) => set({ topic: e.target.value })} />
        </Field>
      </div>

      <div className="grid-2">
        <Field label={f.type === 'exam' ? 'Exam date' : 'Due date'}>
          <TextInput type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
        </Field>
        <Field label="Estimated duration">
          <Stepper value={f.estMinutes} onChange={(v) => set({ estMinutes: v })} min={5} max={480} suffix=" min" />
        </Field>
      </div>

      <Field label="Priority">
        <Segmented options={PRIORITIES} value={f.priority} onChange={(v) => set({ priority: v })} ariaLabel="Priority" />
      </Field>

      <Field label="Repeat weekly (optional)" hint="Useful for revision reminders. Each weekly occurrence shows in the calendar.">
        <div className="row gap">
          <Chip on={f.recWeekly} onClick={() => set({ recWeekly: !f.recWeekly })}>
            {f.recWeekly ? '🔁 Weekly revision' : 'No repeat'}
          </Chip>
          {f.recWeekly && <TextInput type="date" className="input inline" value={f.recUntil} onChange={(e) => set({ recUntil: e.target.value })} aria-label="Repeat until" />}
        </div>
      </Field>

      <Field label="Notes (optional)">
        <TextArea value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>

      <div className="form-actions">
        {item && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {item ? 'Save' : 'Add'}
        </Btn>
      </div>
    </form>
  )
}
