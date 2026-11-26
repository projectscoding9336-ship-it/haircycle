// Finance Planet's real page: local budgets and savings only. No bank links,
// no forecasts, no numbers that were not entered by the user.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { formatDate } from '../lib/dates.js'
import { Btn, Card, EmptyState } from './ui.jsx'
import { Pencil, Plus, Trash2 } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { useUI } from './ui.jsx'

function Section({ kind, title, sub }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const list = store.state.finance?.[kind] || []
  const total = list.reduce((n, e) => n + (Number(e.amount) || 0), 0)

  const remove = async (entry) => {
    const ok = await confirm({ title: 'Delete this entry?', body: `“${entry.name}” will be removed.`, confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteFinanceEntry', kind, entry.id)
    toast('Entry deleted')
  }

  return (
    <Card title={title} sub={sub}>
      <p className="muted-sm">{list.length} entr{list.length === 1 ? 'y' : 'ies'} · total {total}</p>
      <Btn variant="soft" size="sm" className="mt-sm" onClick={() => openModal('finance', { kind })}><Plus size={14} /> Add {kind === 'budget' ? 'budget' : 'saving'}</Btn>
      {list.length ? (
        <div className="stack-sm mt-sm">
          {list.map((e) => (
            <div key={e.id} className="row-between wrap gap">
              <span className="row gap-sm">
                <strong>{e.name}</strong>
                <span className="muted-sm">{e.amount}{e.date ? ` · ${formatDate(e.date)}` : ''}</span>
              </span>
              <span className="row gap-sm">
                <Btn variant="ghost" size="sm" onClick={() => openModal('finance', { kind, entry: e })}><Pencil size={13} /> Edit</Btn>
                <Btn variant="ghost-danger" size="sm" onClick={() => remove(e)}><Trash2 size={13} /> Delete</Btn>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={`No ${kind} entries yet`} text="Add one whenever you want — everything stays in this browser." />
      )}
    </Card>
  )
}

export default function Finance() {
  return (
    <div className="stack">
      <Section kind="budget" title="Budgets" sub="Amounts you chose to plan. No automatic calculations." />
      <Section kind="saving" title="Savings" sub="Amounts you recorded yourself." />
    </div>
  )
}
