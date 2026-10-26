// Create / edit a personal goal with a measurable target and a target date.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Field, Select, Stepper, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { GOAL_UNITS } from '../../lib/model.js'

export default function GoalForm({ goal }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => ({
    title: goal?.title || '',
    description: goal?.description || '',
    unit: goal?.unit || 'percent',
    target: goal?.target || (goal?.unit === 'minutes' ? 300 : 30),
    targetDate: goal?.targetDate || '',
    habitId: goal?.habitId || '',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))
  const habits = store.state.habits.filter((h) => !h.archived)

  const submit = (e) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) {
      toast('Please name the goal.', { tone: 'error' })
      return
    }
    const payload = { title, description: f.description.trim(), unit: f.unit, target: Number(f.target) || 1, targetDate: f.targetDate, habitId: f.habitId || null }
    if (goal) {
      act(store, 'updateGoal', { ...payload, id: goal.id })
      toast('Goal updated')
    } else {
      act(store, 'addGoal', payload)
      toast('Goal created')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({ title: `Delete “${goal.title}”?`, body: 'Progress history will be removed.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteGoal', goal.id)
    toast('Goal deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Goal">
        <TextInput data-autofocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Finish statistics revision, Read 12 books…" required />
      </Field>

      <Field label="Description (optional)">
        <TextArea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>

      <div className="grid-2">
        <Field label="Unit">
          <Select value={f.unit} onChange={(e) => set({ unit: e.target.value })} options={GOAL_UNITS.map((u) => ({ id: u.id, label: u.label }))} />
        </Field>
        <Field label="Target">
          <Stepper value={Number(f.target) || 1} onChange={(v) => set({ target: v })} min={1} max={9999} />
        </Field>
      </div>

      <Field label="Target date (optional)">
        <TextInput type="date" value={f.targetDate} onChange={(e) => set({ targetDate: e.target.value })} />
      </Field>

      <Field label="Link to a habit (optional)" hint="Linked goals can count your habit check-ins automatically as progress.">
        <Select
          value={f.habitId}
          onChange={(e) => set({ habitId: e.target.value })}
          options={[{ id: '', label: 'No link — I will log progress myself' }, ...habits.map((h) => ({ id: h.id, label: h.name }))]}
        />
      </Field>

      <div className="form-actions">
        {goal && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {goal ? 'Save' : 'Create goal'}
        </Btn>
      </div>
    </form>
  )
}
