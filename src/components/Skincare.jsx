// Skincare module: morning/evening routines, products, skin journal and an
// optional sunscreen reminder. No diagnoses, no outcome promises.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Badge, Btn, Card, CheckRow, Tabs, TextInput, useUI } from './ui.jsx'
import Routines from './Routines.jsx'
import Products from './Products.jsx'
import JournalList from './JournalList.jsx'
import { act } from '../lib/act-helper.js'
import { todayISO } from '../lib/dates.js'
import { routineProgressOn } from '../lib/stats.js'

const TABS = [
  { id: 'routines', label: 'Routines' },
  { id: 'products', label: 'Products' },
  { id: 'journal', label: 'Skin journal' },
]

function SunscreenCard() {
  const store = useStore()
  const { toast } = useUI()
  const r = store.state.settings.reminders
  const today = todayISO()
  const am = store.state.routines.find((x) => x.category === 'skin-am')
  const p = am ? routineProgressOn(am, today) : null
  const sunscreenStep = am?.steps.find((s) => /sunscreen/i.test(s.title))
  const doneToday = !!(sunscreenStep && sunscreenStep.done?.[today])

  return (
    <Card title="Sun protection reminder" sub="A nudge only — you decide what's right for your skin.">
      <div className="row-between wrap gap">
        <div className="stack-sm">
          <CheckRow
            checked={r.sunscreen}
            onChange={() => {
              act(store, 'setSetting', { reminders: { ...r, sunscreen: !r.sunscreen } })
              toast(r.sunscreen ? 'Sunscreen reminder off' : 'Sunscreen reminder on')
            }}
          >
            Remind me about sunscreen: {r.sunscreen ? 'on' : 'off'}
          </CheckRow>
          {r.sunscreen && (
            <span className="row gap-sm">
              <span className="muted-sm">at</span>
              <TextInput
                type="time"
                className="input inline"
                value={r.sunscreenTime || '08:00'}
                onChange={(e) => act(store, 'setSetting', { reminders: { ...r, sunscreenTime: e.target.value } })}
                aria-label="Sunscreen reminder time"
              />
              <span className="muted-sm">(appears while HairCycle Life is open)</span>
            </span>
          )}
        </div>
        {p && (
          <div className="mini-stat">
            <span className="stat-label">Today's AM routine</span>
            <strong>{p.done}/{p.total}</strong>
            {sunscreenStep && <Badge tone={doneToday ? 'done' : 'soft'}>{doneToday ? 'sunscreen ✓' : 'sunscreen pending'}</Badge>}
          </div>
        )}
      </div>
    </Card>
  )
}

export default function Skincare() {
  const store = useStore()
  const [tab, setTab] = useState('routines')

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Skincare</h1>
          <p className="page-sub">Gentle routines, product notes and skin observations — all optional.</p>
        </div>
      </header>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'routines' && (
        <div className="stack">
          <SunscreenCard />
          <Routines
            cats={['skin-am', 'skin-pm']}
            title="Skincare routines"
            hint="Keep it simple: complete steps as you go, skip anything that doesn't suit your skin today."
          />
          <p className="fineprint">
            This module stores your own routine and notes. It does not diagnose skin conditions or guarantee cosmetic outcomes, and it does not
            advise combining active ingredients — for that, ask a dermatologist or pharmacist.
          </p>
        </div>
      )}
      {tab === 'products' && <Products presetCategory="skincare" />}
      {tab === 'journal' && (
        <JournalList
          types={['skin']}
          addType="skin"
          emptyTitle="No skin observations yet"
          emptyText="Optional notes: dryness, oiliness, breakouts, reactions to products. Skip whatever you like."
        />
      )}
    </div>
  )
}
