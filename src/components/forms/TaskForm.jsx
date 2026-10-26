// Add / edit a task, with clear rules for editing one occurrence vs the series.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Chip, Field, Segmented, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { TASK_CATEGORIES } from '../../lib/model.js'
import { todayISO } from '../../lib/dates.js'
import { recurrenceLabel, WEEKDAY_NAMES } from '../../lib/recurrence.js'

export default function TaskForm({ task, occurrenceDate }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()

  const editingSeries = !!task && !!task.recurrence && !!occurrenceDate
  const [scope, setScope] = useState(editingSeries ? 'occurrence' : 'series')
  const [f, setF] = useState(() => ({
    title: task?.title || '',
    notes: task?.notes || '',
    date: occurrenceDate || task?.date || todayISO(),
    time: task?.time || '',
    durationMin: task?.durationMin || '',
    priority: task?.priority || 'normal',
    category: task?.category || 'general',
    recFreq: task?.recurrence?.freq || '',
    recInterval: task?.recurrence?.interval || 1,
    recUntil: task?.recurrence?.until || '',
    recDays: task?.recurrence?.days || [],
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))

  const submit = (e) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) {
      toast('Please give the task a title.', { tone: 'error' })
      return
    }
    const recurrence = f.recFreq
      ? { freq: f.recFreq, interval: Math.max(1, Number(f.recInterval) || 1), until: f.recUntil || '', days: f.recFreq === 'weekly' ? f.recDays : [] }
      : null
    const base = {
      title, notes: f.notes.trim(), date: f.date, time: f.time, category: f.category,
      durationMin: Number(f.durationMin) || null,
      priority: f.priority || 'normal',
    }

    if (editingSeries && scope === 'occurrence') {
      act(store, 'detachOccurrence', task.id, occurrenceDate, base)
      toast('This occurrence was changed — the rest of the series is untouched')
    } else if (task) {
      act(store, 'updateTask', { ...base, id: task.id, recurrence })
      toast('Task updated')
    } else {
      act(store, 'addTask', { ...base, recurrence })
      toast('Task added')
    }
    closeModal()
  }

  const remove = async () => {
    const target = editingSeries && scope === 'occurrence' ? 'this occurrence' : 'this task'
    const ok = await confirm({
      title: `Delete ${target}?`,
      body: editingSeries && scope === 'series' ? 'The whole repeating series will be removed.' : 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    if (editingSeries && scope === 'occurrence') act(store, 'deleteOccurrence', task.id, occurrenceDate)
    else act(store, 'deleteTask', task.id)
    toast('Task deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Task">
        <TextInput data-autofocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Dentist appointment, water the plants…" required />
      </Field>

      {editingSeries && (
        <Field label="Apply changes to">
          <Segmented
            options={[
              { id: 'occurrence', label: 'This occurrence' },
              { id: 'series', label: 'All occurrences' },
            ]}
            value={scope}
            onChange={setScope}
            ariaLabel="Edit scope"
          />
          <span className="field-hint">
            Currently showing “{recurrenceLabel(task.recurrence)}” starting {task.date}.
          </span>
        </Field>
      )}

      <div className="grid-2">
        <Field label="Date" hint={editingSeries && scope === 'series' ? 'Shifts the whole series.' : undefined}>
          <TextInput type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Time (optional)">
          <TextInput type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      </div>

      <div className="grid-2">
        <Field label="Estimated minutes (optional)" hint="Used for conflict detection.">
          <TextInput type="number" min="0" max="720" step="5" value={f.durationMin} onChange={(e) => set({ durationMin: e.target.value })} placeholder="e.g. 30" />
        </Field>
        <Field label="Priority">
          <Segmented
            options={[
              { id: 'normal', label: 'Normal' },
              { id: 'high', label: 'High' },
              { id: 'low', label: 'Low' },
            ]}
            value={f.priority}
            onChange={(v) => set({ priority: v })}
            ariaLabel="Priority"
          />
        </Field>
      </div>

      <Field label="Category">
        <Segmented options={TASK_CATEGORIES} value={f.category} onChange={(v) => set({ category: v })} ariaLabel="Category" />
      </Field>

      {(!editingSeries || scope === 'series') && (
        <>
          <Field label="Repeats">
            <Segmented
              options={[
                { id: '', label: 'Once' },
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ]}
              value={f.recFreq}
              onChange={(v) => set({ recFreq: v })}
              ariaLabel="Repeat frequency"
            />
          </Field>
          {f.recFreq && (
            <div className="grid-2">
              <Field label={`Every … (${f.recFreq})`}>
                <TextInput type="number" min="1" max="30" value={f.recInterval} onChange={(e) => set({ recInterval: e.target.value })} />
              </Field>
              <Field label="Until (optional)">
                <TextInput type="date" value={f.recUntil} onChange={(e) => set({ recUntil: e.target.value })} />
              </Field>
            </div>
          )}
          {f.recFreq === 'weekly' && (
            <Field label="On days">
              <div className="chips">
                {WEEKDAY_NAMES.map((n, i) => (
                  <Chip
                    key={n}
                    on={f.recDays.includes(i)}
                    onClick={() => set({ recDays: f.recDays.includes(i) ? f.recDays.filter((d) => d !== i) : [...f.recDays, i] })}
                  >
                    {n}
                  </Chip>
                ))}
              </div>
            </Field>
          )}
        </>
      )}

      <Field label="Notes (optional)">
        <TextArea value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>

      <div className="form-actions">
        {task && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {task ? 'Save' : 'Add task'}
        </Btn>
      </div>
    </form>
  )
}
