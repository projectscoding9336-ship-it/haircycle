// Memory Planet's page: every journal entry, across hair and skin, in one place.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { formatDate } from '../lib/dates.js'
import { Btn, Card, EmptyState, useUI } from './ui.jsx'
import { FileText, Pencil, Plus, Trash2 } from './icons.jsx'

export default function Journal() {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const entries = [...(store.state.journals || [])].sort((a, b) =>
    (a.date || '') < (b.date || '') ? 1 : (a.date || '') > (b.date || '') ? -1 : 0,
  )

  const remove = async (entry) => {
    const ok = await confirm({ title: 'Delete this entry?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteJournal', entry.id)
    toast('Journal entry deleted')
  }

  return (
    <Card
      title="Journal"
      sub="Your own observations and notes. Optional, private, and always editable."
      actions={<Btn variant="soft" size="sm" onClick={() => openModal('journal')}><Plus size={14} /> New entry</Btn>}
    >
      {entries.length ? (
        <div className="stack-sm">
          {entries.map((e) => (
            <div key={e.id} className="journal-row">
              <span className="row gap-sm">
                <FileText size={16} aria-hidden="true" />
                <span className="row gap-sm wrap">
                  <strong>{e.date ? formatDate(e.date) : 'No date'}</strong>
                  <span className="muted-sm">{e.type || 'note'}</span>
                </span>
              </span>
              <p className="muted-sm">{e.notes || 'Answers only — open to read.'}</p>
              <span className="row gap-sm">
                <Btn variant="ghost" size="sm" onClick={() => openModal('journal', { entry: e, type: e.type })}><Pencil size={13} /> Edit</Btn>
                <Btn variant="ghost-danger" size="sm" onClick={() => remove(e)}><Trash2 size={13} /> Delete</Btn>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No journal entries yet" text="Journaling is optional. Add an entry whenever you feel like recording observations." />
      )}
    </Card>
  )
}
