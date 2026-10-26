// Log / edit a wash record. All fields optional except the date.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Chip, Field, Segmented, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { CONCERNS, LEVELS, OIL_LEVELS, SCALP_TYPES } from '../../lib/model.js'
import { todayISO } from '../../lib/dates.js'
import { uid } from '../../lib/id.js'

const emptyForm = (wash, date) => ({
  id: wash?.id || uid(),
  date: wash?.date || date || todayISO(),
  time: wash?.time || '',
  scalpType: wash?.scalpType || 'Not sure',
  dandruff: wash?.dandruff || 'None',
  oiliness: wash?.oiliness || 'Light',
  itching: wash?.itching || 'None',
  concerns: wash?.concerns || [],
  oiled: !!wash?.oiled,
  oilProductId: wash?.oilProductId || '',
  productsUsed: wash?.productsUsed || [],
  shampoo: wash?.shampoo || '',
  conditioner: wash?.conditioner || '',
  treatments: wash?.treatments || '',
  observations: wash?.observations || '',
  notes: wash?.notes || '',
})

export default function WashForm({ wash, date }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => emptyForm(wash, date))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))

  const products = store.state.products.filter((p) => p.status !== 'discontinued')
  const oils = products.filter((p) => p.category === 'oil')

  const toggleConcern = (c) => {
    if (c === 'None') return set({ concerns: [] })
    set({ concerns: f.concerns.includes(c) ? f.concerns.filter((x) => x !== c) : [...f.concerns, c] })
  }
  const toggleProduct = (id) =>
    set({ productsUsed: f.productsUsed.includes(id) ? f.productsUsed.filter((x) => x !== id) : [...f.productsUsed, id] })

  const submit = (e) => {
    e.preventDefault()
    if (!f.date) {
      toast('Please pick a date.', { tone: 'error' })
      return
    }
    if (wash) {
      act(store, 'updateWash', f)
      toast('Wash updated')
    } else {
      act(store, 'addWash', f)
      toast('Wash logged — next wash date recalculated')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this wash record?',
      body: 'This cannot be undone. The next planned wash date will be recalculated.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteWash', wash.id)
    toast('Wash record deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="grid-2">
        <Field label="Wash date">
          <TextInput type="date" value={f.date} max={todayISO()} onChange={(e) => set({ date: e.target.value })} required />
        </Field>
        <Field label="Time (optional)">
          <TextInput type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
      </div>

      <Field label="Scalp condition">
        <div className="chips">
          {SCALP_TYPES.map((t) => (
            <Chip key={t} on={f.scalpType === t} onClick={() => set({ scalpType: t })}>
              {t}
            </Chip>
          ))}
        </div>
      </Field>

      <div className="grid-3">
        <Field label="Dandruff">
          <Segmented options={LEVELS} value={f.dandruff} onChange={(v) => set({ dandruff: v })} ariaLabel="Dandruff" />
        </Field>
        <Field label="Oiliness">
          <Segmented options={OIL_LEVELS} value={f.oiliness} onChange={(v) => set({ oiliness: v })} ariaLabel="Oiliness" />
        </Field>
        <Field label="Itching">
          <Segmented options={LEVELS} value={f.itching} onChange={(v) => set({ itching: v })} ariaLabel="Itching" />
        </Field>
      </div>

      <Field label="Hair concerns (optional)">
        <div className="chips">
          <Chip on={f.concerns.length === 0} onClick={() => toggleConcern('None')}>
            None
          </Chip>
          {CONCERNS.map((c) => (
            <Chip key={c} on={f.concerns.includes(c)} onClick={() => toggleConcern(c)}>
              {c}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Oiling (optional)">
        <div className="row gap">
          <Chip on={f.oiled} onClick={() => set({ oiled: !f.oiled })}>
            {f.oiled ? '✓ Oiled before wash' : 'Oiled before wash'}
          </Chip>
          {f.oiled && oils.length > 0 && (
            <select className="input select inline" value={f.oilProductId} onChange={(e) => set({ oilProductId: e.target.value })} aria-label="Oil used">
              <option value="">Which oil?</option>
              {oils.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </Field>

      {products.length > 0 && (
        <Field label="Products used (optional)">
          <div className="chips">
            {products.map((p) => (
              <Chip key={p.id} on={f.productsUsed.includes(p.id)} onClick={() => toggleProduct(p.id)}>
                {p.name}
              </Chip>
            ))}
          </div>
        </Field>
      )}

      <div className="grid-2">
        <Field label="Shampoo used (free text)">
          <TextInput value={f.shampoo} onChange={(e) => set({ shampoo: e.target.value })} placeholder="e.g. hydrating shampoo" />
        </Field>
        <Field label="Conditioner used (free text)">
          <TextInput value={f.conditioner} onChange={(e) => set({ conditioner: e.target.value })} placeholder="e.g. light conditioner" />
        </Field>
      </div>

      <Field label="Treatments / extras (optional)">
        <TextInput value={f.treatments} onChange={(e) => set({ treatments: e.target.value })} placeholder="e.g. deep mask, leave-in" />
      </Field>

      <Field label="Observations (optional)">
        <TextArea
          value={f.observations}
          onChange={(e) => set({ observations: e.target.value })}
          placeholder="Anything you noticed — scalp feel, product reaction, environment…"
        />
      </Field>

      <Field label="Notes (optional)">
        <TextArea value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. hard water, windy day…" />
      </Field>

      <div className="form-actions">
        {wash && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {wash ? 'Save changes' : 'Save wash'}
        </Btn>
      </div>
    </form>
  )
}
