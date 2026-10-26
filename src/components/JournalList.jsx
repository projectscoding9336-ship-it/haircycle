// Shared journal entry list (used by Hair Care and Skincare).
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, EmptyState, Menu, MenuItem, useUI } from './ui.jsx'
import { act } from '../lib/act-helper.js'
import { formatDate } from '../lib/dates.js'
import { JOURNAL_TYPES } from '../lib/model.js'

const TYPE_ICON = { scalp: '🫧', hair: '💇', skin: '🧴' }

export default function JournalList({ types, addType, emptyTitle, emptyText }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()

  const entries = store.state.journals.filter((j) => types.includes(j.type)).sort((a, b) => (a.date < b.date ? 1 : -1))

  const remove = async (entry) => {
    const ok = await confirm({ title: 'Delete this journal entry?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteJournal', entry.id)
    toast('Journal entry deleted')
  }

  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted-sm">
          {entries.length} entr{entries.length === 1 ? 'y' : 'ies'} — all optional, editable anytime, and never a diagnosis.
        </p>
        <Btn variant="primary" size="sm" onClick={() => openModal('journal', { type: addType })}>
          ＋ New entry
        </Btn>
      </div>

      {entries.length === 0 ? (
        <EmptyState icon="📝" title={emptyTitle || 'No journal entries yet'} text={emptyText || 'Journaling is optional. Add an entry whenever you feel like recording observations.'} />
      ) : (
        <ul className="list">
          {entries.map((j) => {
            const summary = Object.entries(j.answers || {})
              .slice(0, 3)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · ')
            return (
              <li key={j.id} className="list-row">
                <button type="button" className="list-main" onClick={() => openModal('journal', { entry: j })}>
                  <span className="journal-head">
                    <span className="journal-icon" aria-hidden="true">{TYPE_ICON[j.type]}</span>
                    <span className="journal-title">{JOURNAL_TYPES.find((t) => t.id === j.type)?.label || j.type}</span>
                    <Badge>{formatDate(j.date, 'short')}</Badge>
                  </span>
                  <span className="muted-sm ellipsis">{summary || j.notes || 'No answers recorded'}</span>
                </button>
                <Menu ariaLabel="Entry actions">
                  <MenuItem onClick={() => openModal('journal', { entry: j })}>Edit</MenuItem>
                  <MenuItem danger onClick={() => remove(j)}>
                    Delete
                  </MenuItem>
                </Menu>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
