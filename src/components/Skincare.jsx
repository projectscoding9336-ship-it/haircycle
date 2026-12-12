// Skincare module: morning/evening routines, products, skin journal and an
// optional sunscreen reminder. No diagnoses, no outcome promises.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, EmptyState, Segmented, Tabs, TextInput, useUI } from './ui.jsx'
import { ArtStrawberry } from './Art.jsx'
import { ArrowRight, Flower2 } from './icons.jsx'
import Routines from './Routines.jsx'
import Products from './Products.jsx'
import JournalList from './JournalList.jsx'
import { act } from '../lib/act-helper.js'
import { playCompletionTone } from '../lib/sound.js'
import { todayISO } from '../lib/dates.js'
import { routineProgressOn } from '../lib/stats.js'
import { observationCount, routineMonthTotal, routineProgressSeries } from '../lib/subjects.js'

const TABS = [
  { id: 'home', label: 'Home' },
  { id: 'routines', label: 'Routines' },
  { id: 'products', label: 'Products' },
  { id: 'journal', label: 'Skin journal' },
  { id: 'progress', label: 'Progress' },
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

function greetingFor(hour) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Good night'
}

function SkincareHome({ onTab }) {
  const store = useStore()
  const today = todayISO()
  const routines = store.state.routines.filter((r) => ['skin-am', 'skin-pm'].includes(r.category))
  const week = routineProgressSeries(store.state, today)
  const name = (store.state.settings.displayName || 'friend').trim()
  const todayDone = week[week.length - 1]?.done || 0
  const todayTotal = week[week.length - 1]?.total || 0
  const maxDone = Math.max(1, ...week.map((d) => d.done))

  return (
    <div className="stack">
      <Card className="subject-home subject-skincare">
        <div className="subject-home-head">
          <span className="anim-float"><ArtStrawberry size={104} /></span>
          <div>
            <h2 className="subject-greeting">{greetingFor(new Date().getHours())}, {name}</h2>
            <p className="muted-sm">A little care, at your own pace. Everything here is optional.</p>
          </div>
        </div>
        <div className="mini-stat-row mt-sm">
          <div className="mini-stat"><span className="stat-label">Today's routine</span><strong>{todayDone}/{todayTotal}</strong></div>
          <div className="mini-stat"><span className="stat-label">This week</span><strong>{week.reduce((n, d) => n + d.done, 0)} steps</strong></div>
          {todayTotal > 0 && todayDone === todayTotal && (
            <span className="anim-sparkle"><Badge tone="done">All done ✦</Badge></span>
          )}
        </div>
        <div className="subject-bars" aria-label="Routine steps completed over the last 7 days">
          {week.map((d) => (
            <div key={d.date} className="subject-bar-wrap" title={`${d.label}: ${d.done} step(s)`}>
              <span className="subject-bar" style={{ height: `${Math.max(4, (d.done / maxDone) * 60)}px` }} />
              <span className="subject-bar-label">{d.label.slice(0, 3)}</span>
            </div>
          ))}
        </div>
        <div className="row gap wrap mt-sm">
          <Btn variant="soft" size="sm" onClick={() => onTab('routines')}>Today's routine <ArrowRight size={14} /></Btn>
          <Btn variant="ghost" size="sm" onClick={() => onTab('products')}>Products</Btn>
          <Btn variant="ghost" size="sm" onClick={() => onTab('journal')}>Skin diary</Btn>
        </div>
      </Card>

      <Card title="Today's skincare routine" sub="Tap a step to complete it. Skipping is always allowed.">
        {routines.length ? routines.map((r) => {
          const p = routineProgressOn(r, today)
          return (
            <div key={r.id} className="stack-sm mt-sm">
              <strong>{r.name} · {p?.done || 0}/{p?.total || 0}</strong>
              {(r.steps || []).map((s) => (
                <CheckRow
                  key={s.id}
                  checked={!!s.done?.[today]}
                  onChange={() => {
                    act(store, 'toggleStepDone', r.id, s.id, today)
                    if (!s.done?.[today]) playCompletionTone(store.state.settings.soundEnabled)
                  }}
                >
                  {s.title}
                </CheckRow>
              ))}
            </div>
          )
        }) : (
          <EmptyState icon={Flower2} title="No routines yet" text="Add a morning or night routine in the Routines tab whenever you like." />
        )}
      </Card>
    </div>
  )
}

function SkincareProgress() {
  const store = useStore()
  const [view, setView] = useState('weekly')
  const today = todayISO()
  const week = routineProgressSeries(store.state, today)
  const now = new Date()
  const monthTotal = routineMonthTotal(store.state, now.getFullYear(), now.getMonth())
  const maxDone = Math.max(1, ...week.map((d) => d.done))

  return (
    <div className="stack">
      <Card title="Your own progress" sub="Only steps you completed and notes you entered. No skin scores or medical claims.">
        <Segmented
          options={[{ id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }]}
          value={view}
          onChange={setView}
          ariaLabel="Progress view"
        />
        <div className="mini-stat-row mt-sm">
          <div className="mini-stat"><span className="stat-label">Steps this week</span><strong>{week.reduce((n, d) => n + d.done, 0)}</strong></div>
          <div className="mini-stat"><span className="stat-label">Steps this month</span><strong>{monthTotal}</strong></div>
          <div className="mini-stat"><span className="stat-label">Observations</span><strong>{observationCount(store.state, ['skin'])}</strong></div>
        </div>
        {view === 'weekly' ? (
          <div className="subject-bars mt-sm" aria-label="Last 7 days of routine completion">
            {week.map((d) => (
              <div key={d.date} className="subject-bar-wrap" title={`${d.label}: ${d.done}/${d.total}`}>
                <span className="subject-bar" style={{ height: `${Math.max(4, (d.done / maxDone) * 60)}px` }} />
                <span className="subject-bar-label">{d.label.slice(0, 3)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted-sm mt-sm">{monthTotal} routine step(s) completed this month.</p>
        )}
      </Card>
    </div>
  )
}

export default function Skincare() {
  const store = useStore()
  const [tab, setTab] = useState('home')

  return (
    <div className="page subject-skincare-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Skincare</h1>
          <p className="page-sub">Gentle routines, product notes and skin observations — all optional.</p>
        </div>
      </header>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      <div key={tab} className="anim-fade">
        {tab === 'home' && <SkincareHome onTab={setTab} />}
        {tab === 'progress' && <SkincareProgress />}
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
    </div>
  )
}
