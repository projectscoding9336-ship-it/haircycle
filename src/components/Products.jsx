// Product inventory: search, filter, sort, edit, pause/resume, delete.
// Used by both Hair Care and Skincare (with a preset category filter).
import { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, EmptyState, Menu, MenuItem, Select, TextInput, useUI } from './ui.jsx'
import { FlaskConical, AlertTriangle } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { PRODUCT_CATEGORIES, PRODUCT_STATUS } from '../lib/model.js'
import { daysBetween, todayISO } from '../lib/dates.js'
import { productUsage } from '../lib/stats.js'

export const categoryLabel = (p) =>
  p.category === 'other' ? p.customCategory || 'Custom' : PRODUCT_CATEGORIES.find((c) => c.id === p.category)?.label || p.category

export default function Products({ presetCategory = '' }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState(presetCategory)
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('recent')

  const usage = useMemo(() => productUsage(store.state), [store.state])
  const today = todayISO()

  const list = useMemo(() => {
    let items = [...store.state.products]
    if (cat) items = items.filter((p) => p.category === cat)
    if (status) items = items.filter((p) => p.status === status)
    const needle = q.trim().toLowerCase()
    if (needle)
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          (p.brand || '').toLowerCase().includes(needle) ||
          (p.ingredients || '').toLowerCase().includes(needle),
      )
    if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name))
    else items.sort((a, b) => ((a.addedDate || '') < (b.addedDate || '') ? 1 : -1))
    return items
  }, [store.state.products, q, cat, status, sort])

  const toggleStatus = (p) => {
    act(store, 'updateProduct', { ...p, status: p.status === 'active' ? 'paused' : 'active' })
    toast(p.status === 'active' ? `“${p.name}” paused — history kept` : `“${p.name}” back in use`)
  }

  const remove = async (p) => {
    const ok = await confirm({
      title: `Delete “${p.name}”?`,
      body: 'It will be unlinked from wash records and routine steps. Usage history cannot be recovered.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteProduct', p.id)
    toast('Product deleted')
  }

  const expiryInfo = (p) => {
    if (!p.expiryDate) return null
    const left = daysBetween(today, p.expiryDate)
    if (left < 0) return { label: 'expired', tone: 'danger' }
    if (left <= 30) return { label: `expires in ${left}d`, tone: 'warn' }
    return null
  }

  return (
    <div className="stack">
      <div className="row-between wrap">
        <p className="muted-sm">
          {store.state.products.length} product(s) stored. Adding one never means it's right for you — you decide.
        </p>
        <Btn variant="primary" size="sm" onClick={() => openModal('product', { defaultCategory: cat || undefined })}>＋ Add product</Btn>
      </div>

      <div className="filter-row">
        <TextInput placeholder="Search name, brand, ingredients…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <Select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          options={[{ id: '', label: 'All categories' }, ...PRODUCT_CATEGORIES]}
          aria-label="Filter by category"
        />
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[{ id: '', label: 'All statuses' }, ...PRODUCT_STATUS]}
          aria-label="Filter by status"
        />
        <Select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[
            { id: 'recent', label: 'Newest first' },
            { id: 'name', label: 'Name A–Z' },
          ]}
          aria-label="Sort"
        />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={FlaskConical} title="No products found" text={store.state.products.length ? 'Try clearing the filters — or add a product in this category.' : 'Record the products you actually use — shampoo, conditioner, skincare, anything.'}>
          <Btn variant="primary" onClick={() => openModal('product', { defaultCategory: cat || undefined })}>
            {store.state.products.length ? 'Add a product' : 'Add your first product'}
          </Btn>
        </EmptyState>
      ) : (
        <ul className="list anim-stagger">
          {list.map((p) => {
            const exp = expiryInfo(p)
            const used = (usage.washUses[p.id] || 0) + (usage.routineUses[p.id] || 0)
            return (
              <li key={p.id} className={`list-row ${p.status !== 'active' ? 'dim' : ''}`}>
                <button type="button" className="list-main" onClick={() => openModal('product', { product: p })}>
                  <span className="record-head">
                    <strong>{p.name}</strong>
                    {p.brand && <span className="muted-sm">{p.brand}</span>}
                    <Badge tone={p.status === 'active' ? 'done' : p.status === 'paused' ? 'warn' : 'soft'}>
                      {PRODUCT_STATUS.find((s) => s.id === p.status)?.label}
                    </Badge>
                    {exp && <Badge tone={exp.tone}>{exp.label}</Badge>}
                  </span>
                  <span className="record-badges">
                    <Badge tone="soft">{categoryLabel(p)}</Badge>
                    {p.frequency && <Badge tone="soft">{p.frequency}</Badge>}
                    <span className="muted-sm">added {p.addedDate}{used ? ` · used ${used}×` : ''}</span>
                  </span>
                  {p.reactions && <span className="muted-sm ellipsis row gap-sm"><AlertTriangle size={13} style={{ color: 'var(--gold)' }} /> {p.reactions}</span>}
                </button>
                <span className="row gap-sm">
                  <button type="button" className="btn-mini" onClick={() => toggleStatus(p)}>
                    {p.status === 'active' ? 'Pause' : 'Use'}
                  </button>
                  <Menu ariaLabel={`Actions for ${p.name}`}>
                    <MenuItem onClick={() => openModal('product', { product: p })}>Edit</MenuItem>
                    <MenuItem onClick={() => toggleStatus(p)}>{p.status === 'active' ? 'Pause (keep history)' : 'Resume use'}</MenuItem>
                    <MenuItem danger onClick={() => remove(p)}>Delete</MenuItem>
                  </Menu>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="fineprint">Ingredient lists may be incomplete and this app does not evaluate safety or effectiveness. Persistent or concerning symptoms deserve professional assessment.</p>
    </div>
  )
}
