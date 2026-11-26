// Local-only budget / saving entry. No bank connection, no inference, no API.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { act } from '../../lib/act-helper.js'
import { todayISO } from '../../lib/dates.js'
import { Btn, Field, Select, TextArea, TextInput, useUI } from '../ui.jsx'

export default function FinanceForm({ kind = 'budget', entry }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [k, setK] = useState(entry?.kind || kind)
  const [name, setName] = useState(entry?.name || '')
  const [amount, setAmount] = useState(entry?.amount ?? '')
  const [date, setDate] = useState(entry?.date || todayISO())
  const [note, setNote] = useState(entry?.note || '')

  const submit = (e) => {
    e.preventDefault()
    const n = Number(amount)
    if (!name.trim() || !Number.isFinite(n) || n < 0) {
      toast('Add a name and a valid amount (0 or more).', { tone: 'error' })
      return
    }
    const data = { kind: k, name: name.trim(), amount: n, date, note: note.trim() }
    const list = k === 'budget' ? 'budgets' : 'savings'
    if (entry) {
      act(store, 'updateFinanceEntry', list, { ...entry, ...data })
      toast('Entry updated')
    } else {
      act(store, 'addFinanceEntry', list, data)
      toast('Entry saved — stays in this browser')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({ title: 'Delete this entry?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteFinanceEntry', k === 'budget' ? 'budgets' : 'savings', entry.id)
    toast('Entry deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Type">
        <Select
          value={k}
          onChange={(e) => setK(e.target.value)}
          aria-label="Entry type"
          options={[{ id: 'budget', label: 'Budget' }, { id: 'saving', label: 'Saving' }]}
        />
      </Field>
      <Field label="Name">
        <TextInput value={name} maxLength={60} placeholder="e.g. Groceries" onChange={(e) => setName(e.target.value)} aria-label="Entry name" />
      </Field>
      <Field label="Amount" hint="A number in your own currency — the app does not assume one.">
        <TextInput type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
      </Field>
      <Field label="Date">
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </Field>
      <Field label="Note (optional)">
        <TextArea value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
      </Field>
      <div className="row gap wrap">
        <Btn type="submit" variant="primary">Save</Btn>
        {entry && <Btn type="button" variant="ghost-danger" onClick={remove}>Delete</Btn>}
      </div>
    </form>
  )
}
