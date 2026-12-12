// Reusable routine engine: editable steps with reorder, complete, skip,
// reminders, linked products, notes. Used by Hair Care and Skincare.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Badge, Btn, Card, CheckRow, Chip, EmptyState, Field, Menu, MenuItem, Modal, Progress, Select, Stepper, TextArea, TextInput, useUI } from './ui.jsx'
import { ListChecks } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { ROUTINE_CATEGORIES } from '../lib/model.js'
import { formatTime, todayISO } from '../lib/dates.js'
import { routineProgressOn } from '../lib/stats.js'

function RoutineModal({ routine, cats, onClose }) {
  const store = useStore()
  const { toast } = useUI()
  const [name, setName] = useState(routine?.name || '')
  const [icon, setIcon] = useState(routine?.icon || '☀️')
  const [category, setCategory] = useState(routine?.category || cats[0])
  const allowed = ROUTINE_CATEGORIES.filter((c) => cats.includes(c.id))

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) {
      toast('Please name the routine.', { tone: 'error' })
      return
    }
    if (routine) act(store, 'updateRoutine', { id: routine.id, name: name.trim(), icon: icon.trim() || '☀️', category })
    else act(store, 'addRoutine', { name: name.trim(), icon: icon.trim() || '☀️', category })
    toast(routine ? 'Routine updated' : 'Routine added')
    onClose()
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="grid-icon">
        <Field label="Icon">
          <TextInput value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} />
        </Field>
        <Field label="Routine name">
          <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Wash day, Morning skincare…" required />
        </Field>
      </div>
      <Field label="Category">
        <Select value={category} onChange={(e) => setCategory(e.target.value)} options={allowed} />
      </Field>
      <div className="form-actions">
        <span className="spacer" />
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary">{routine ? 'Save' : 'Add routine'}</Btn>
      </div>
    </form>
  )
}

function StepModal({ routineId, step, onClose }) {
  const store = useStore()
  const { toast } = useUI()
  const [f, setF] = useState(() => ({
    title: step?.title || '',
    description: step?.description || '',
    productId: step?.productId || '',
    time: step?.time || '',
    frequency: step?.frequency || '',
    durationMin: step?.durationMin || 0,
    reminder: !!step?.reminder,
    notes: step?.notes || '',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))
  const products = store.state.products.filter((p) => p.status !== 'discontinued')

  const submit = (e) => {
    e.preventDefault()
    if (!f.title.trim()) {
      toast('Please give the step a title.', { tone: 'error' })
      return
    }
    const payload = { ...f, title: f.title.trim(), durationMin: Number(f.durationMin) || null, productId: f.productId || null }
    if (step) act(store, 'updateStep', routineId, { ...payload, id: step.id })
    else act(store, 'addStep', routineId, payload)
    toast(step ? 'Step updated' : 'Step added')
    onClose()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Step title">
        <TextInput data-autofocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Massage scalp 1–2 min…" required />
      </Field>
      <Field label="Description (optional)">
        <TextArea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <div className="grid-2">
        <Field label="Linked product (optional)">
          <Select
            value={f.productId}
            onChange={(e) => set({ productId: e.target.value })}
            options={[{ id: '', label: 'None' }, ...products.map((p) => ({ id: p.id, label: p.name }))]}
          />
        </Field>
        <Field label="Usual time (optional)">
          <TextInput type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      </div>
      <div className="grid-2">
        <Field label="Estimated duration">
          <Stepper value={Number(f.durationMin) || 0} onChange={(v) => set({ durationMin: v })} min={0} max={120} suffix=" min" />
        </Field>
        <Field label="Frequency note (optional)">
          <TextInput value={f.frequency} onChange={(e) => set({ frequency: e.target.value })} placeholder="e.g. every wash day" />
        </Field>
      </div>
      <Field label="Reminder">
        <Chip on={f.reminder} onClick={() => set({ reminder: !f.reminder })}>
          {f.reminder ? 'Remind me at this time' : 'No reminder'}
        </Chip>
        {f.reminder && !f.time && <span className="field-hint">Set a "usual time" above so the reminder knows when to fire.</span>}
      </Field>
      <Field label="Notes (optional)">
        <TextArea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <div className="form-actions">
        <span className="spacer" />
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary">{step ? 'Save step' : 'Add step'}</Btn>
      </div>
    </form>
  )
}

export default function Routines({ cats, title, hint }) {
  const store = useStore()
  const { confirm, toast } = useUI()
  const [routineModal, setRoutineModal] = useState(null) // {routine?}
  const [stepModal, setStepModal] = useState(null) // {routineId, step?}
  const today = todayISO()

  const routines = store.state.routines.filter((r) => cats.includes(r.category))
  const products = store.state.products

  const deleteRoutine = async (r) => {
    const ok = await confirm({
      title: `Delete “${r.name}”?`,
      body: 'All steps and their completion history will be removed.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteRoutine', r.id)
    toast('Routine deleted')
  }

  const deleteStep = async (r, s) => {
    const ok = await confirm({ title: `Delete step “${s.title}”?`, body: 'Completion history for this step will be removed.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteStep', r.id, s.id)
    toast('Step deleted')
  }

  return (
    <div className="stack">
      <div className="row-between wrap">
        <p className="muted-sm">{hint}</p>
        <Btn variant="primary" size="sm" onClick={() => setRoutineModal({})}>＋ New routine</Btn>
      </div>

      {routines.length === 0 && (
        <EmptyState icon={ListChecks} title="No routines here yet" text="Create a routine and add steps — complete, skip, reorder and edit them any time." />
      )}

      {routines.map((r) => {
        const p = routineProgressOn(r, today)
        return (
          <Card
            key={r.id}
            title={`${r.icon} ${r.name}`}
            sub={`${ROUTINE_CATEGORIES.find((c) => c.id === r.category)?.label || r.category} · ${p.done}/${p.total} today${p.skipped ? ` · ${p.skipped} skipped` : ''}`}
            className="routine-card"
            actions={
              <Menu ariaLabel={`Actions for ${r.name}`}>
                <MenuItem onClick={() => setRoutineModal({ routine: r })}>Edit routine</MenuItem>
                <MenuItem danger onClick={() => deleteRoutine(r)}>Delete routine</MenuItem>
              </Menu>
            }
          >
            {r.steps.length > 0 && <Progress value={p.done} max={p.total} tone={p.remaining === 0 && p.total > 0 ? 'done' : ''} />}
            <ul className="step-list anim-stagger">
              {r.steps.map((s, i) => {
                const done = !!s.done?.[today]
                const skipped = !!s.skipped?.[today]
                const product = products.find((x) => x.id === s.productId)
                const meta = [
                  s.time ? formatTime(s.time) : null,
                  s.durationMin ? `${s.durationMin} min` : null,
                  product ? product.name : null,
                  s.reminder ? 'reminder' : null,
                  s.frequency || null,
                ]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <li key={s.id} className={`step-row ${skipped ? 'skipped' : ''}`}>
                    <CheckRow
                      checked={done}
                      onChange={() => act(store, 'toggleStepDone', r.id, s.id, today)}
                      meta={[meta, skipped ? 'skipped today' : null].filter(Boolean).join(' · ') || s.description || undefined}
                    >
                      {s.title}
                    </CheckRow>
                    <Menu ariaLabel={`Actions for ${s.title}`}>
                      <MenuItem onClick={() => setStepModal({ routineId: r.id, step: s })}>Edit</MenuItem>
                      <MenuItem disabled={i === 0} onClick={() => act(store, 'moveStep', r.id, s.id, -1)}>Move up</MenuItem>
                      <MenuItem disabled={i === r.steps.length - 1} onClick={() => act(store, 'moveStep', r.id, s.id, 1)}>Move down</MenuItem>
                      <MenuItem onClick={() => act(store, 'toggleStepSkipped', r.id, s.id, today)}>{skipped ? 'Unskip today' : 'Skip today'}</MenuItem>
                      <MenuItem danger onClick={() => deleteStep(r, s)}>Delete step</MenuItem>
                    </Menu>
                  </li>
                )
              })}
            </ul>
            <div className="row gap mt-sm">
              <Btn variant="soft" size="sm" onClick={() => setStepModal({ routineId: r.id })}>＋ Add step</Btn>
              {p.remaining === 0 && p.total > 0 && (
                <span className="anim-sparkle"><Badge tone="done">All done today ✓</Badge></span>
              )}
            </div>
          </Card>
        )
      })}

      {routineModal && (
        <Modal title={routineModal.routine ? 'Edit routine' : 'New routine'} onClose={() => setRoutineModal(null)}>
          <RoutineModal routine={routineModal.routine} cats={cats} onClose={() => setRoutineModal(null)} />
        </Modal>
      )}
      {stepModal && (
        <Modal title={stepModal.step ? 'Edit step' : 'Add step'} onClose={() => setStepModal(null)}>
          <StepModal routineId={stepModal.routineId} step={stepModal.step} onClose={() => setStepModal(null)} />
        </Modal>
      )}
    </div>
  )
}
