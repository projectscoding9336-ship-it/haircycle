// Create / edit a habit: any frequency, optional numeric goal, optional reminder.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Chip, Field, Segmented, Stepper, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { HABIT_COLORS, DAY_NAMES } from '../../lib/model.js'

export default function HabitForm({ habit }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => ({
    name: habit?.name || '',
    icon: habit?.icon || '🌱',
    color: habit?.color || 'sage',
    freqType: habit?.freq?.type || 'daily',
    freqDays: habit?.freq?.days || [],
    timesPerWeek: habit?.freq?.timesPerWeek || 3,
    goal: habit?.goal || 0,
    reminderOn: habit?.reminder?.on || false,
    reminderTime: habit?.reminder?.time || '20:00',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))

  const submit = (e) => {
    e.preventDefault()
    const name = f.name.trim()
    if (!name) {
      toast('Please name the habit.', { tone: 'error' })
      return
    }
    if (f.freqType !== 'daily' && f.freqType !== 'weekly' && f.freqDays.length === 0) {
      toast('Pick at least one day, or use a different frequency.', { tone: 'error' })
      return
    }
    const payload = {
      name,
      icon: f.icon.trim() || '🌱',
      color: f.color,
      freq: {
        type: f.freqType,
        days: f.freqType === 'daily' || f.freqType === 'weekly' ? [] : f.freqDays,
        timesPerWeek: f.timesPerWeek,
      },
      goal: Number(f.goal) || 0,
      reminder: { on: f.reminderOn, time: f.reminderTime },
    }
    if (habit) {
      act(store, 'updateHabit', { ...payload, id: habit.id })
      toast('Habit updated')
    } else {
      act(store, 'addHabit', payload)
      toast('Habit created')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${habit.name}”?`,
      body: 'Its full check-in history will be removed. Consider archiving instead if you might return to it.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteHabit', habit.id)
    toast('Habit deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="grid-icon">
        <Field label="Icon">
          <TextInput value={f.icon} onChange={(e) => set({ icon: e.target.value })} maxLength={4} aria-label="Habit icon" />
        </Field>
        <Field label="Habit name">
          <TextInput data-autofocus value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Read 10 pages, Drink water…" required />
        </Field>
      </div>

      <Field label="Color">
        <div className="chips">
          {HABIT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-dot ${c} ${f.color === c ? 'on' : ''}`}
              onClick={() => set({ color: c })}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
      </Field>

      <Field label="Frequency">
        <Segmented
          options={[
            { id: 'daily', label: 'Daily' },
            { id: 'weekdays', label: 'Selected days' },
            { id: 'weekly', label: 'Times per week' },
          ]}
          value={f.freqType === 'custom' ? 'weekdays' : f.freqType}
          onChange={(v) => set({ freqType: v })}
          ariaLabel="Frequency"
        />
      </Field>

      {f.freqType === 'weekdays' && (
        <Field label="On these days">
          <div className="chips">
            {DAY_NAMES.map((n, i) => (
              <Chip key={n} on={f.freqDays.includes(i)} onClick={() => set({ freqDays: f.freqDays.includes(i) ? f.freqDays.filter((d) => d !== i) : [...f.freqDays, i] })}>
                {n}
              </Chip>
            ))}
          </div>
        </Field>
      )}

      {f.freqType === 'weekly' && (
        <Field label="Target per week" hint="Any days count toward the weekly target — helpful for water, gym, or deep-cleaning tasks.">
          <Stepper value={f.timesPerWeek} onChange={(v) => set({ timesPerWeek: v })} min={1} max={21} suffix="×" />
        </Field>
      )}

      <Field label="Daily numeric goal (optional)" hint="Leave at 0 for a simple done / not-done checkbox. With a goal (e.g. 8 glasses of water), tap ＋ to count up.">
        <Stepper value={f.goal} onChange={(v) => set({ goal: v })} min={0} max={99} />
      </Field>

      <Field label="Reminder (optional)">
        <div className="row gap">
          <Chip on={f.reminderOn} onClick={() => set({ reminderOn: !f.reminderOn })}>
            {f.reminderOn ? '🔔 Reminder on' : 'Reminder off'}
          </Chip>
          {f.reminderOn && <TextInput type="time" className="input inline" value={f.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} />}
        </div>
      </Field>

      <div className="form-actions">
        {habit && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {habit ? 'Save' : 'Create habit'}
        </Btn>
      </div>
    </form>
  )
}
