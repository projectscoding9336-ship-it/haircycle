// Hair Care module: wash calendar (month/week/agenda), records, routines,
// journal and transparent suggestions. Hair care is core but never forced —
// users log only what they want.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, EmptyState, Tabs, useUI } from './ui.jsx'
import { ArtWash } from './Art.jsx'
import { Droplets, FileText, Lightbulb, Sprout } from './icons.jsx'
import WashCalendar from './WashCalendar.jsx'
import JournalList from './JournalList.jsx'
import Routines from './Routines.jsx'
import { act } from '../lib/act-helper.js'
import { formatDate, formatTime, relDays, todayISO } from '../lib/dates.js'
import { averageGap, lastWash, sortedWashes } from '../lib/stats.js'
import { DISCLAIMER, suggestionsFor } from '../lib/rules.js'

const TABS = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'records', label: 'Records' },
  { id: 'routines', label: 'Routines' },
  { id: 'journal', label: 'Journal' },
  { id: 'foryou', label: 'For you' },
]

function DayDetails({ iso, onClose }) {
  const store = useStore()
  const { openModal } = useApp()
  const washes = store.state.washes.filter((w) => w.date === iso)
  const planned = store.state.settings.nextWashDate === iso
  const products = store.state.products

  return (
    <Card
      title={formatDate(iso, 'long')}
      sub={relDays(iso) + (washes.length > 1 ? ` · ${washes.length} records` : '')}
      actions={<Btn variant="ghost" size="sm" onClick={onClose}>Close</Btn>}
    >
      {planned && washes.length === 0 && (
        <p className="banner planned-banner">○ This is your planned wash day.</p>
      )}
      {washes.length === 0 && !planned && <p className="muted-sm">No wash records on this date.</p>}
      <div className="stack-sm">
        {washes.map((w) => (
          <button key={w.id} type="button" className="row-link" onClick={() => openModal('wash', { wash: w })}>
            <span className="ellipsis">
              <Droplets size={14} style={{ verticalAlign: '-2px' }} /> {w.time ? `${formatTime(w.time)} · ` : ''}
              {[w.scalpType !== 'Not sure' ? `${w.scalpType} scalp` : null, w.oiliness && w.oiliness !== 'None' ? `oil ${w.oiliness.toLowerCase()}` : null, w.itching && w.itching !== 'None' ? `itching ${w.itching.toLowerCase()}` : null]
                .filter(Boolean)
                .join(' · ') || 'Wash logged'}
              {(w.productsUsed || []).length > 0 && (
                <span className="muted-sm"> · {w.productsUsed.map((pid) => products.find((p) => p.id === pid)?.name).filter(Boolean).join(', ')}</span>
              )}
            </span>
            <span className="chev" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <div className="row gap mt-sm">
        <Btn variant="primary" size="sm" onClick={() => openModal('wash', { date: iso })}>＋ Log wash</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('journal', { date: iso })}><FileText size={15} /> Journal entry</Btn>
      </div>
    </Card>
  )
}

function RecordsTab() {
  const store = useStore()
  const { openModal } = useApp()
  const washes = sortedWashes(store.state.washes)
  const products = store.state.products

  if (!washes.length) {
    return (
      <EmptyState art={<span className="anim-float"><ArtWash /></span>} title="No washes logged yet" text="Log a wash whenever you like — all details except the date are optional.">
        <Btn variant="primary" onClick={() => openModal('wash')}>Log your first wash</Btn>
      </EmptyState>
    )
  }
  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted-sm">{washes.length} wash record(s)</p>
        <Btn variant="primary" size="sm" onClick={() => openModal('wash')}>＋ Log wash</Btn>
      </div>
      <ul className="list">
        {washes.map((w) => (
          <li key={w.id} className="list-row">
            <button type="button" className="list-main" onClick={() => openModal('wash', { wash: w })}>
              <span className="record-head">
                <strong>{formatDate(w.date)}</strong>
                {w.time && <span className="muted-sm">{formatTime(w.time)}</span>}
                <span className="muted-sm">{relDays(w.date)}</span>
              </span>
              <span className="record-badges">
                {w.scalpType && w.scalpType !== 'Not sure' && <Badge>{w.scalpType}</Badge>}
                {w.oiliness && w.oiliness !== 'None' && <Badge>oil {w.oiliness.toLowerCase()}</Badge>}
                {w.itching && w.itching !== 'None' && <Badge>itch {w.itching.toLowerCase()}</Badge>}
                {w.dandruff && w.dandruff !== 'None' && <Badge>flake {w.dandruff.toLowerCase()}</Badge>}
                {w.oiled && <Badge tone="warn">oiled</Badge>}
                {(w.productsUsed || []).map((pid) => {
                  const p = products.find((x) => x.id === pid)
                  return p ? <Badge key={pid} tone="soft">{p.name}</Badge> : null
                })}
              </span>
              {(w.notes || w.observations) && <span className="muted-sm ellipsis">{w.observations || w.notes}</span>}
            </button>
            <span className="chev" aria-hidden="true">›</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ForYouTab() {
  const store = useStore()
  const { openModal } = useApp()
  const { toast } = useUI()
  const list = suggestionsFor(store.state)
  const dismissedCount = (store.state.suggestionsDismissed || []).length

  return (
    <div className="stack">
      <Card title="Care notes for you" sub="Built only from your own reports — with the reason for each note shown.">
        {list.length === 0 ? (
          <EmptyState icon={Lightbulb} title="Nothing to suggest right now" text="As you log washes and journal entries, gentle, transparent care notes will appear here. Nothing is forced or auto-added." />
        ) : (
          <div className="stack">
            {list.map((s) => (
              <article key={s.id} className={`suggestion ${s.tone}`}>
                <h3 className="sug-title">{s.title}</h3>
                <p className="sug-body">{s.body}</p>
                <details className="sug-why">
                  <summary>Why am I seeing this?</summary>
                  <p>{s.why}</p>
                  {s.actionHint && <p>{s.actionHint}</p>}
                </details>
                <div className="row gap mt-sm">
                  <Btn
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      act(store, 'dismissSuggestion', s.id)
                      toast('Note dismissed — you can bring dismissed notes back below.', { tone: 'info' })
                    }}
                  >
                    Dismiss
                  </Btn>
                </div>
              </article>
            ))}
          </div>
        )}
        {dismissedCount > 0 && (
          <div className="row-between mt-sm">
            <span className="muted-sm">{dismissedCount} note(s) dismissed</span>
            <Btn variant="ghost" size="sm" onClick={() => act(store, 'resetSuggestions')}>Bring dismissed notes back</Btn>
          </div>
        )}
      </Card>

      <Card title="Keep the picture complete" sub="Suggestions improve with your own data.">
        <div className="row gap">
          <Btn variant="soft" size="sm" onClick={() => openModal('wash')}>＋ Log wash</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('journal', { type: 'hair' })}>＋ Hair survey</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('journal', { type: 'scalp' })}>＋ Scalp notes</Btn>
        </div>
        <p className="fineprint mt-sm">{DISCLAIMER}</p>
      </Card>
    </div>
  )
}

export default function HairCare() {
  const store = useStore()
  const { openModal } = useApp()
  const [tab, setTab] = useState('calendar')
  const [selected, setSelected] = useState(null)
  const last = lastWash(store.state.washes)
  const gap = averageGap(store.state.washes)
  const interval = store.state.settings.washIntervalDays
  const next = store.state.settings.nextWashDate
  const today = todayISO()

  return (
    <div className="page subject-hair-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Hair Care</h1>
          <p className="page-sub">
            {last ? `Last wash ${relDays(last.date)} · planned every ${interval} days` : 'Log washes whenever you like — nothing here is mandatory'}
            {gap !== null && ` · average gap ≈ ${gap} days`}
          </p>
        </div>
        <Btn variant="primary" onClick={() => openModal('wash')}>＋ Log wash</Btn>
      </header>

      <div className="stat-strip">
        <div className="mini-stat">
          <span className="stat-label">Next planned</span>
          <strong className={next && next < today ? 'overdue-text' : ''}>{next ? formatDate(next, 'short') : '—'}</strong>
        </div>
        <div className="mini-stat">
          <span className="stat-label">Interval</span>
          <strong>{interval} days</strong>
        </div>
        <div className="mini-stat">
          <span className="stat-label">Avg gap</span>
          <strong>{gap === null ? '—' : `${gap} d`}</strong>
        </div>
      </div>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'calendar' && (
        <div className="stack">
          <WashCalendar
            washes={store.state.washes}
            nextWashDate={next}
            onSelectDate={(iso) => setSelected(iso)}
          />
          {selected && <DayDetails iso={selected} onClose={() => setSelected(null)} />}
        </div>
      )}
      {tab === 'records' && <RecordsTab />}
      {tab === 'routines' && (
        <Routines
          cats={['wash', 'weekly', 'morning', 'afternoon', 'evening', 'bedtime', 'custom']}
          title="Hair & daily routines"
          hint="Completing steps updates your dashboard and weekly activity — skip anything that isn't right for today."
        />
      )}
      {tab === 'journal' && (
        <JournalList
          types={['scalp', 'hair']}
          addType="scalp"
          emptyTitle="No scalp or hair entries yet"
          emptyText="Optional questionnaires: oiliness, flaking, itching, texture, environment and more. Skip whatever you like."
        />
      )}
      {tab === 'foryou' && <ForYouTab />}
    </div>
  )
}
