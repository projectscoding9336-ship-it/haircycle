// Unified calendar: washes, tasks, study items, habits and routines in one
// view with filters, month/agenda views and a full day panel.
import { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, Chip, Modal, Segmented } from './ui.jsx'
import { act } from '../lib/act-helper.js'
import { dayBadges, EVENT_TYPES, eventsForDay } from '../lib/events.js'
import { addDays, compareISO, formatDate, formatTime, monthMatrix, relDays, todayISO } from '../lib/dates.js'
import { habitDoneOn, habitTarget } from '../lib/stats.js'
import { BookOpen, Check, CheckSquare, Droplets, Icon, ListChecks, Minus, Plus, Repeat } from './icons.jsx'

// Icon per event type (kept out of the pure events lib on purpose).
const TYPE_ICONS = { wash: Droplets, task: CheckSquare, study: BookOpen, habit: Repeat, routine: ListChecks }

const VIEWS = [
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
]

function DayPanel({ iso, onClose }) {
  const store = useStore()
  const { openModal, go } = useApp()
  const events = eventsForDay(store.state, iso, null)
  const planned = events.find((e) => e.type === 'wash' && e.planned)
  const washes = events.filter((e) => e.type === 'wash' && !e.planned)
  const tasks = events.filter((e) => e.type === 'task')
  const study = events.filter((e) => e.type === 'study')
  const habits = events.filter((e) => e.type === 'habit')
  const routines = events.filter((e) => e.type === 'routine')

  return (
    <Modal title={formatDate(iso, 'long')} onClose={onClose} wide>
      <p className="muted-sm mb-sm">{relDays(iso)}</p>

      {planned && <p className="banner planned-banner">○ Planned wash day</p>}

      {(washes.length > 0 || planned) && (
        <section className="day-section">
          <h3 className="day-sec-title"><Droplets size={15} /> Hair washes</h3>
          {washes.map((e) => (
            <button key={e.id} type="button" className="row-link" onClick={() => openModal('wash', { wash: e.ref })}>
              <span><Droplets size={14} style={{ verticalAlign: '-2px' }} /> {e.time ? `${formatTime(e.time)} · ` : ''}{e.ref.scalpType !== 'Not sure' ? `${e.ref.scalpType} scalp` : 'Wash record'}</span>
              <span className="chev">›</span>
            </button>
          ))}
          <Btn variant="soft" size="sm" onClick={() => openModal('wash', { date: iso })}><Plus size={15} /> Log wash on this date</Btn>
        </section>
      )}

      {tasks.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title"><CheckSquare size={15} /> Tasks & appointments</h3>
          {tasks.map((e) => (
            <div key={e.id} className={`day-row ${e.done ? 'done' : ''}`}>
              <button
                type="button"
                className={`btn-check small ${e.done ? 'on' : ''}`}
                onClick={() => act(store, 'toggleTaskDone', e.ref.id, e.date)}
                aria-label={e.done ? 'Mark not done' : 'Mark done'}
              >
                {e.done ? <Check size={13} strokeWidth={2.5} /> : ''}
              </button>
              <span className="day-row-main">
                <span className={e.done ? 'strike' : ''}>{e.title}</span>
                <span className="muted-sm">
                  {e.time ? formatTime(e.time) : ''}
                  {e.recurring ? ' · repeats' : ''} · {e.category}
                </span>
              </span>
              <button type="button" className="btn-mini" onClick={() => openModal('task', { task: e.ref, occurrenceDate: e.recurring ? e.date : undefined })}>
                Edit
              </button>
            </div>
          ))}
        </section>
      )}

      {study.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title"><BookOpen size={15} /> Study</h3>
          {study.map((e) => (
            <div key={e.id} className={`day-row ${e.done ? 'done' : ''}`}>
              <button
                type="button"
                className={`btn-check small ${e.done ? 'on' : ''}`}
                onClick={() => act(store, 'toggleStudyItem', e.ref.id)}
                aria-label={e.done ? 'Mark not done' : 'Mark done'}
              >
                {e.done ? <Check size={13} strokeWidth={2.5} /> : ''}
              </button>
              <span className="day-row-main">
                <span className={e.done ? 'strike' : ''}>{e.title}</span>
                <span className="muted-sm">{e.studyType}</span>
              </span>
              <button type="button" className="btn-mini" onClick={() => openModal('studyItem', { item: e.ref })}>Edit</button>
            </div>
          ))}
        </section>
      )}

      {habits.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title"><Repeat size={15} /> Habits</h3>
          {habits.map((e) => {
            const done = habitDoneOn(e.ref, iso)
            const target = habitTarget(e.ref)
            const value = typeof e.ref.checkins?.[iso] === 'number' ? e.ref.checkins[iso] : done ? 1 : 0
            return (
              <div key={e.id} className="day-row">
                <span className={`habit-dot small ${e.ref.color}`} aria-hidden="true">{e.ref.icon}</span>
                <span className="day-row-main">
                  <span>{e.title}</span>
                  {e.time && <span className="muted-sm">{formatTime(e.time)}</span>}
                </span>
                {target > 1 ? (
                  <span className="row gap-sm">
                    <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', e.ref.id, iso, -1)} aria-label="Decrease"><Icon icon={Minus} size={14} /></button>
                    <span className="habit-count">{value}/{target}</span>
                    <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', e.ref.id, iso, 1)} aria-label="Increase"><Plus size={14} /></button>
                  </span>
                ) : (
                  <button type="button" className={`btn-check ${done ? 'on' : ''}`} onClick={() => act(store, 'setHabitCheckin', e.ref.id, iso, done ? null : true)} aria-label="Toggle habit">
                    {done ? <Check size={15} strokeWidth={2.5} /> : ''}
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}

      {routines.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title"><ListChecks size={15} /> Routines</h3>
          {routines.map((e) => (
            <button
              key={e.id}
              type="button"
              className="row-link"
              onClick={() => go(e.ref.category.startsWith('skin') ? 'skincare' : e.ref.category === 'study' ? 'study' : 'hair')}
            >
              <span>{e.ref.icon} {e.title}</span>
              <Badge tone={e.progress.remaining === 0 ? 'done' : ''}>{e.progress.done}/{e.progress.total}</Badge>
            </button>
          ))}
        </section>
      )}

      {events.length === 0 && <p className="muted-sm">Nothing on this date.</p>}

      <div className="row gap wrap mt-sm">
        <Btn variant="soft" size="sm" onClick={() => openModal('task', { occurrenceDate: iso })}><Plus size={15} /> Task</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('wash', { date: iso })}><Plus size={15} /> Wash</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('studyItem', { defaultDate: iso })}><Plus size={15} /> Study</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('journal', { date: iso })}><Plus size={15} /> Journal</Btn>
      </div>
    </Modal>
  )
}

export default function CalendarPage() {
  const store = useStore()
  const { openModal } = useApp()
  const [view, setView] = useState('month')
  const [cursor, setCursor] = useState(() => todayISO())
  const [selected, setSelected] = useState(null)
  const [filters, setFilters] = useState(() => new Set()) // empty = show all

  const today = todayISO()
  const cDate = useMemo(() => new Date(cursor + 'T00:00:00'), [cursor])
  const monthLabel = cDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const cells = useMemo(() => monthMatrix(cDate.getFullYear(), cDate.getMonth()), [cDate])

  const active = filters.size === 0 ? null : filters
  const dayEvents = useMemo(() => {
    const map = {}
    for (const iso of cells) {
      if (!iso) continue
      map[iso] = eventsForDay(store.state, iso, active)
    }
    return map
  }, [cells, store.state, active])

  const shift = (delta) => {
    if (view === 'month') {
      const d = new Date(cDate.getFullYear(), cDate.getMonth() + delta, 1)
      setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
    } else {
      setCursor(addDays(cursor, delta * 14))
    }
  }

  const agendaDays = useMemo(() => {
    const out = []
    for (let i = 0; i < 45; i++) {
      const iso = addDays(cursor, i)
      const evts = eventsForDay(store.state, iso, active)
      if (evts.length) out.push({ iso, evts })
    }
    return out
  }, [cursor, store.state, active])

  const toggleFilter = (id) => {
    setFilters((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-sub">Everything in one place — washes, tasks, study, habits and routines.</p>
        </div>
        <Btn variant="primary" onClick={() => openModal('task', { occurrenceDate: today })}><Plus size={16} /> Task</Btn>
      </header>

      <div className="cal-filter-row">
        <Chip on={filters.size === 0} onClick={() => setFilters(new Set())}>All</Chip>
        {EVENT_TYPES.map((t) => (
          <Chip key={t.id} on={filters.has(t.id)} onClick={() => toggleFilter(t.id)}>
            <Icon icon={TYPE_ICONS[t.id]} size={14} /> {t.label}
          </Chip>
        ))}
      </div>

      <Card className="unified-cal">
        <header className="cal-toolbar">
          <div className="cal-nav">
            <button type="button" className="btn-icon" onClick={() => shift(-1)} aria-label="Previous">‹</button>
            <span className="cal-month">{view === 'month' ? monthLabel : `From ${formatDate(cursor, 'short')}`}</span>
            <button type="button" className="btn-icon" onClick={() => shift(1)} aria-label="Next">›</button>
          </div>
          <div className="cal-tools">
            <Btn variant="ghost" size="sm" onClick={() => setCursor(today)}>Today</Btn>
            <Segmented options={VIEWS} value={view} onChange={setView} ariaLabel="Calendar view" />
          </div>
        </header>

        {view === 'month' && (
          <>
            <div className="cal-grid cal-weekdays" aria-hidden="true">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="cal-grid">
              {cells.map((iso, i) => {
                if (!iso) return <span key={`b${i}`} className="cal-cell cal-blank" />
                const evts = dayEvents[iso] || []
                const b = dayBadges(evts)
                const isToday = iso === today
                const taskTotal = b.task
                return (
                  <button key={iso} type="button" className={`cal-cell multi ${isToday ? 'is-today' : ''}`} onClick={() => setSelected(iso)} aria-label={`${iso} — ${evts.length} event(s)`}>
                    <span className="cal-daynum">{Number(iso.slice(8, 10))}</span>
                    <span className="cal-mini-badges">
                      {b.wash > 0 && <span className="mb wash" title={`${b.wash} wash(es)`}><Droplets size={11} />{b.wash > 1 ? b.wash : ''}</span>}
                      {b.planned && <span className="mb planned" title="Planned wash">○</span>}
                      {taskTotal > 0 && <span className={`mb task ${b.taskDone === taskTotal ? 'full' : ''}`} title={`${b.taskDone}/${taskTotal} tasks`}><Check size={11} />{taskTotal}</span>}
                      {b.study > 0 && <span className="mb study" title={`${b.study} study item(s)`}><BookOpen size={11} /></span>}
                      {b.habit > 0 && <span className={`mb habit ${b.habitDone === b.habit ? 'full' : ''}`} title={`${b.habitDone}/${b.habit} habits`}><Repeat size={11} /></span>}
                      {b.routine > 0 && <span className={`mb routine ${b.routineDone === b.routine ? 'full' : ''}`} title="Routines"><ListChecks size={11} /></span>}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="cal-legend wrap">
              <span><Droplets size={13} /> wash</span><span>○ planned</span><span><Check size={13} /> tasks (done/total)</span><span><BookOpen size={13} /> study</span><span><Repeat size={13} /> habits</span><span><ListChecks size={13} /> routines</span>
            </div>
          </>
        )}

        {view === 'agenda' && (
          <div className="agenda-list">
            {agendaDays.length === 0 && <p className="muted-sm">Nothing in the next 45 days with the current filters.</p>}
            {agendaDays.map(({ iso, evts }) => (
              <button key={iso} type="button" className="agenda-row" onClick={() => setSelected(iso)}>
                <span className="agenda-date">
                  <strong>{formatDate(iso, 'short')}</strong>
                  <span className="muted-sm">{relDays(iso)}</span>
                </span>
                <span className="agenda-body wrap">
                  {dayBadges(evts).wash > 0 && <Badge><Droplets size={13} /> {dayBadges(evts).wash}</Badge>}
                  {dayBadges(evts).planned && <Badge tone="warn">○ planned</Badge>}
                  {dayBadges(evts).task > 0 && <Badge tone="soft"><Check size={13} /> {dayBadges(evts).taskDone}/{dayBadges(evts).task}</Badge>}
                  {dayBadges(evts).study > 0 && <Badge tone="soft"><BookOpen size={13} /> {dayBadges(evts).study}</Badge>}
                  {dayBadges(evts).habit > 0 && <Badge tone="soft"><Repeat size={13} /> {dayBadges(evts).habitDone}/{dayBadges(evts).habit}</Badge>}
                  {dayBadges(evts).routine > 0 && <Badge tone="soft"><ListChecks size={13} /> {dayBadges(evts).routine}</Badge>}
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      {selected && <DayPanel iso={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
