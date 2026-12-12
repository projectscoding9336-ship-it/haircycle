// Habit tracker: any frequency, flexible fair streaks, numeric goals,
// check-in history, pause/archive. Designed to never shame missed days.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, Chip, EmptyState, Menu, MenuItem, Modal, Tabs, useUI } from './ui.jsx'
import { ArtSprout } from './Art.jsx'
import { Flame, Minus, Plus } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { DAY_NAMES } from '../lib/model.js'
import { addDays, formatDate, todayISO, weekDays, compareISO } from '../lib/dates.js'
import { habitConsistency, habitDoneOn, habitScheduledOn, habitStreak, habitTarget } from '../lib/stats.js'

export function freqLabel(h) {
  const f = h.freq || { type: 'daily' }
  if (f.type === 'daily') return 'Every day'
  if (f.type === 'weekly') return `${f.timesPerWeek || 3}× per week`
  const days = (f.days || []).map((d) => DAY_NAMES[d]).join(', ')
  return days || 'Selected days'
}

function weekProgress(h, today) {
  const days = weekDays(today).filter((d) => compareISO(d, today) <= 0)
  const f = h.freq || { type: 'daily' }
  if (f.type === 'weekly') {
    const target = f.timesPerWeek || 3
    const done = days.filter((d) => habitDoneOn(h, d)).length
    return { label: `${Math.min(done, target)}/${target} this week`, done, target }
  }
  const scheduled = days.filter((d) => habitScheduledOn(h, d))
  const done = scheduled.filter((d) => habitDoneOn(h, d)).length
  return { label: `${done}/${scheduled.length} so far this week`, done, target: scheduled.length }
}

function DaySquares({ habit, days }) {
  return (
    <span className="squares" aria-hidden="true">
      {days.map((d) => {
        const scheduled = habitScheduledOn(habit, d)
        const done = habitDoneOn(habit, d)
        const value = typeof habit.checkins?.[d] === 'number' ? habit.checkins[d] : done ? 1 : 0
        const target = habitTarget(habit)
        const cls = !scheduled
          ? 'na'
          : done
            ? 'done'
            : value > 0 && value < target
              ? 'partial'
              : d > todayISO()
                ? 'future'
                : 'miss'
        return <i key={d} className={`sq ${cls}`} title={`${d}${scheduled ? (done ? ' — done' : ' — not done') : ' — not scheduled'}`} />
      })}
    </span>
  )
}

function TodayControl({ habit, today }) {
  const store = useStore()
  const done = habitDoneOn(habit, today)
  const target = habitTarget(habit)
  const value = typeof habit.checkins?.[today] === 'number' ? habit.checkins[today] : done ? 1 : 0
  if (target > 1) {
    return (
      <span className="row gap-sm">
        <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', habit.id, today, -1)} aria-label="Decrease"><Minus size={16} aria-hidden="true" /></button>
        <span className="habit-count">{value}/{target}</span>
        <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', habit.id, today, 1)} aria-label="Increase"><Plus size={16} aria-hidden="true" /></button>
      </span>
    )
  }
  return (
    <button
      type="button"
      className={`btn-check ${done ? 'on' : ''}`}
      onClick={() => act(store, 'setHabitCheckin', habit.id, today, done ? null : true)}
      aria-label={done ? 'Mark not done' : 'Mark done'}
    >
      {done ? '✓' : ''}
    </button>
  )
}

function HistoryModal({ habit, onClose }) {
  const store = useStore()
  const { openModal } = useApp()
  const today = todayISO()
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, -(29 - i)))
  const c = habitConsistency(habit, 30, today)
  const streak = habitStreak(habit, today)
  const total = Object.keys(habit.checkins || {}).length

  return (
    <div className="stack">
      <div className="stat-strip">
        <div className="mini-stat"><span className="stat-label">Current streak</span><strong><Flame size={15} style={{ verticalAlign: '-2px' }} /> {streak}</strong></div>
        <div className="mini-stat"><span className="stat-label">30-day consistency</span><strong>{c ? `${c.rate}%` : '—'}</strong></div>
        <div className="mini-stat"><span className="stat-label">Total check-ins</span><strong>{total}</strong></div>
      </div>
      <p className="muted-sm">Tap any day to change it. Missed days are shown neutrally — no guilt, this is just information.</p>
      <div className="grid-30">
        {days.map((d) => {
          const scheduled = habitScheduledOn(habit, d)
          const done = habitDoneOn(habit, d)
          const value = typeof habit.checkins?.[d] === 'number' ? habit.checkins[d] : done ? 1 : 0
          const target = habitTarget(habit)
          const cls = !scheduled ? 'na' : done ? 'done' : value > 0 && value < target ? 'partial' : d > today ? 'future' : 'miss'
          return (
            <button
              key={d}
              type="button"
              className={`grid-30-cell ${cls}`}
              title={`${d} — ${done ? 'done' : scheduled ? 'not done' : 'not scheduled'}`}
              onClick={() => act(store, 'setHabitCheckin', habit.id, d, done ? null : habitTarget(habit) > 1 ? habitTarget(habit) : true)}
            >
              {Number(d.slice(8, 10))}
            </button>
          )
        })}
      </div>
      <div className="form-actions">
        <Btn variant="ghost" onClick={() => { onClose(); openModal('habit', { habit }) }}>Edit habit</Btn>
        <span className="spacer" />
        <Btn variant="primary" onClick={onClose}>Done</Btn>
      </div>
    </div>
  )
}

function HabitCard({ habit, onHistory }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const today = todayISO()
  const streak = habitStreak(habit, today)
  const wp = weekProgress(habit, today)
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, -(6 - i)))

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${habit.name}”?`,
      body: 'Its full check-in history will be removed. Consider archiving instead if you might return to it.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteHabit', habit.id)
    toast('Habit deleted')
  }

  return (
    <Card className={`habit-card ${habit.paused ? 'dim' : ''}`}>
      <div className="habit-head">
        <span className={`habit-dot ${habit.color}`} aria-hidden="true">{habit.icon}</span>
        <div className="habit-title-block">
          <h3 className="habit-name">{habit.name}</h3>
          <p className="muted-sm">
            {freqLabel(habit)}
            {habit.paused ? ' · paused' : ''}
            {streak > 0 && !habit.paused ? ` · ${streak} streak` : ''}
            {` · ${wp.label}`}
          </p>
        </div>
        <Menu ariaLabel={`Actions for ${habit.name}`}>
          <MenuItem onClick={() => openModal('habit', { habit })}>Edit</MenuItem>
          <MenuItem onClick={() => onHistory(habit)}>History & 30-day view</MenuItem>
          <MenuItem onClick={() => act(store, 'updateHabit', { ...habit, paused: !habit.paused })}>{habit.paused ? 'Resume' : 'Pause'}</MenuItem>
          <MenuItem onClick={() => act(store, 'updateHabit', { ...habit, archived: true })}>Archive</MenuItem>
          <MenuItem danger onClick={remove}>Delete</MenuItem>
        </Menu>
      </div>
      <div className="habit-body">
        <DaySquares habit={habit} days={last7} />
        {!habit.paused && !habit.archived && <TodayControl habit={habit} today={today} />}
      </div>
    </Card>
  )
}

export default function Habits() {
  const store = useStore()
  const { openModal } = useApp()
  const { toast, confirm } = useUI()
  const [showArchived, setShowArchived] = useState(false)
  const [history, setHistory] = useState(null)
  const today = todayISO()

  const active = store.state.habits.filter((h) => !h.archived)
  const archived = store.state.habits.filter((h) => h.archived)
  const todays = active.filter((h) => !h.paused && habitScheduledOn(h, today))
  const doneToday = todays.filter((h) => habitDoneOn(h, today)).length
  const bestStreak = Math.max(0, ...active.map((h) => habitStreak(h, today)))

  return (
    <div className="page subject-habits-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Habits</h1>
          <p className="page-sub">Any habit, any frequency. Missed days happen — streaks stay fair.</p>
        </div>
        <Btn variant="primary" onClick={() => openModal('habit')}>＋ New habit</Btn>
      </header>

      <div className="stat-strip">
        <div className="mini-stat"><span className="stat-label">Done today</span><strong>{doneToday}/{todays.length}</strong></div>
        <div className="mini-stat"><span className="stat-label">Best current streak</span><strong><Flame size={15} style={{ verticalAlign: '-2px' }} /> {bestStreak}</strong></div>
        <div className="mini-stat"><span className="stat-label">Active habits</span><strong>{active.filter((h) => !h.paused).length}</strong></div>
      </div>

      {active.length === 0 && (
        <EmptyState art={<span className="anim-grow"><ArtSprout /></span>} title="No habits yet" text="Ideas: reading, water, language practice, journaling, tidying your desk, practising a skill. Pick something small.">
          <Btn variant="primary" onClick={() => openModal('habit')}>Create your first habit</Btn>
        </EmptyState>
      )}

      <div className="stack">
        {active.map((h) => (
          <HabitCard key={h.id} habit={h} onHistory={setHistory} />
        ))}
      </div>

      {archived.length > 0 && (
        <div className="stack">
          <Chip on={showArchived} onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Hide archived' : `Show archived (${archived.length})`}
          </Chip>
          {showArchived &&
            archived.map((h) => (
              <Card key={h.id} className="habit-card dim">
                <div className="habit-head">
                  <span className={`habit-dot ${h.color}`} aria-hidden="true">{h.icon}</span>
                  <div className="habit-title-block">
                    <h3 className="habit-name">{h.name} <Badge tone="soft">archived</Badge></h3>
                    <p className="muted-sm">{freqLabel(h)}</p>
                  </div>
                  <span className="row gap-sm">
                    <Btn variant="soft" size="sm" onClick={() => act(store, 'updateHabit', { ...h, archived: false })}>Restore</Btn>
                    <Btn
                      variant="ghost-danger"
                      size="sm"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `Delete “${h.name}”?`,
                          body: 'Its full check-in history will be removed.',
                          confirmLabel: 'Delete',
                          danger: true,
                        })
                        if (ok) {
                          act(store, 'deleteHabit', h.id)
                          toast('Habit deleted')
                        }
                      }}
                    >
                      Delete
                    </Btn>
                  </span>
                </div>
              </Card>
            ))}
        </div>
      )}

      {history && (
        <Modal title={history.name} onClose={() => setHistory(null)} wide>
          <HistoryModal habit={history} onClose={() => setHistory(null)} />
        </Modal>
      )}
    </div>
  )
}
