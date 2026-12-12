// Unified calendar: washes, tasks, study items & sessions, habits, routines
// and goal deadlines in one view — month/week/agenda, category filters,
// conflict detection and a full day panel that edits the underlying records.
import { useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, Chip, EmptyState, Modal, Segmented } from './ui.jsx'
import { act } from '../lib/act-helper.js'
import { dayBadges, EVENT_TYPES, eventConflicts, eventsForDay, moduleOn } from '../lib/events.js'
import { addDays, compareISO, formatDate, formatTime, monthMatrix, relDays, todayISO, weekDays } from '../lib/dates.js'
import { habitDoneOn, habitTarget } from '../lib/stats.js'
import {
  AlertTriangle, BookOpen, Check, CheckSquare, Droplets, Icon, ListChecks,
  Minus, Plus, Repeat, Target, Timer,
} from './icons.jsx'

// Icon per event type (kept out of the pure events lib on purpose).
const TYPE_ICONS = { wash: Droplets, task: CheckSquare, study: BookOpen, habit: Repeat, routine: ListChecks, goal: Target }
// Which module toggle controls each event type (null = always shown).
const TYPE_MODULES = { wash: null, task: null, study: 'study', session: 'study', habit: 'habits', routine: null, goal: 'goals' }
const TYPE_LABELS = { wash: 'wash', task: 'task', study: 'study', session: 'focus', habit: 'habit', routine: 'routine', goal: 'goal' }

const VIEWS = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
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
  const sessions = events.filter((e) => e.type === 'session')
  const habits = events.filter((e) => e.type === 'habit')
  const routines = events.filter((e) => e.type === 'routine')
  const goals = events.filter((e) => e.type === 'goal')
  const conflicts = eventConflicts(events)

  return (
    <Modal title={formatDate(iso, 'long')} onClose={onClose} wide>
      <p className="muted-sm mb-sm">{relDays(iso)}</p>

      {planned && <p className="banner planned-banner">○ Planned wash day</p>}

      {conflicts.length > 0 && (
        <div className="conflict-row mb-sm">
          <AlertTriangle size={15} style={{ color: 'var(--gold)', flexShrink: 0 }} />
          <span>
            {conflicts.map((c, i) => (
              <span key={i}>
                {i > 0 && ' '}
                <strong>{c.a.title}</strong> overlaps <strong>{c.b.title}</strong> by {c.overlapMin} min.
              </span>
            ))}{' '}
            Move one, or keep both if that is intentional.
          </span>
        </div>
      )}

      {(washes.length > 0 || planned) && (
        <section className="day-section">
          <h3 className="day-sec-title t-wash"><Droplets size={15} /> Hair washes</h3>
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
          <h3 className="day-sec-title t-task"><CheckSquare size={15} /> Tasks & appointments</h3>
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
                  {e.durationMin ? ` · ${e.durationMin} min` : ''}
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

      {(study.length > 0 || sessions.length > 0) && (
        <section className="day-section">
          <h3 className="day-sec-title t-study"><BookOpen size={15} /> Study</h3>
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
                <span className="muted-sm">{e.studyType || 'due this day'}</span>
              </span>
              <button type="button" className="btn-mini" onClick={() => openModal('studyItem', { item: e.ref })}>Edit</button>
            </div>
          ))}
          {sessions.map((e) => (
            <div key={e.id} className="day-row">
              <span className="day-row-main">
                <span><Timer size={14} style={{ verticalAlign: '-2px' }} /> {e.title}</span>
                <span className="muted-sm">
                  {e.time ? formatTime(e.time) : ''}{e.minutes ? ` · ${e.minutes} min` : ''}{e.detail ? ` · ${e.detail}` : ''}
                </span>
              </span>
              <button type="button" className="btn-mini" onClick={() => go('study')}>Open</button>
            </div>
          ))}
        </section>
      )}

      {habits.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title t-habit"><Repeat size={15} /> Habits</h3>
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
          <h3 className="day-sec-title t-routine"><ListChecks size={15} /> Routines</h3>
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

      {goals.length > 0 && (
        <section className="day-section">
          <h3 className="day-sec-title t-goal"><Target size={15} /> Goal deadlines</h3>
          {goals.map((e) => (
            <button key={e.id} type="button" className="row-link" onClick={() => go('goals')}>
              <span><Target size={14} style={{ verticalAlign: '-2px' }} /> {e.title}</span>
              <Badge tone="warn">due</Badge>
            </button>
          ))}
        </section>
      )}

      {events.length === 0 && (
        <EmptyState
          icon={ListChecks}
          title="Nothing on this date"
          text="A clear day — add a task, wash, study session or journal entry with the buttons below."
        />
      )}

      <div className="row gap wrap mt-sm">
        <Btn variant="soft" size="sm" onClick={() => openModal('task', { occurrenceDate: iso })}><Plus size={15} /> Task</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('wash', { date: iso })}><Plus size={15} /> Wash</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('studyItem', { defaultDate: iso })}><Plus size={15} /> Study</Btn>
        <Btn variant="soft" size="sm" onClick={() => openModal('journal', { date: iso })}><Plus size={15} /> Journal</Btn>
      </div>
    </Modal>
  )
}

// One compact cell shared by month and week grids.
function DayCell({ iso, evts, today, onOpen, isSelected = false }) {
  const b = dayBadges(evts)
  const taskTotal = b.task
  return (
    <button
      key={iso}
      type="button"
      className={`cal-cell multi ${iso === today ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
      onClick={() => onOpen(iso)}
      aria-label={`${formatDate(iso, 'short')} — ${evts.length} event(s)`}
    >
      <span className="cal-daynum">{Number(iso.slice(8, 10))}</span>
      <span className="cal-mini-badges">
        {b.wash > 0 && <span className="mb wash" title={`${b.wash} wash(es)`}><Droplets size={11} />{b.wash > 1 ? b.wash : ''}</span>}
        {b.planned && <span className="mb planned" title="Planned wash">○</span>}
        {taskTotal > 0 && <span className={`mb task ${b.taskDone === taskTotal ? 'full' : ''}`} title={`${b.taskDone}/${taskTotal} tasks`}><Check size={11} />{taskTotal}</span>}
        {b.study > 0 && <span className="mb study" title={`${b.study} study item(s)`}><BookOpen size={11} /></span>}
        {b.session > 0 && <span className="mb study" title={`${b.session} session(s), ${b.sessionMin} min`}><Timer size={11} />{b.sessionMin || ''}</span>}
        {b.habit > 0 && <span className={`mb habit ${b.habitDone === b.habit ? 'full' : ''}`} title={`${b.habitDone}/${b.habit} habits`}><Repeat size={11} /></span>}
        {b.routine > 0 && <span className={`mb routine ${b.routineDone === b.routine ? 'full' : ''}`} title="Routines"><ListChecks size={11} /></span>}
        {b.goal > 0 && <span className="mb goal" title="Goal deadline"><Target size={11} /></span>}
      </span>
    </button>
  )
}

const LEGEND = (
  <div className="cal-legend wrap">
    <span><Droplets size={13} /> wash</span><span>○ planned</span>
    <span><Check size={13} /> tasks (done/total)</span><span><BookOpen size={13} /> study due</span>
    <span><Timer size={13} /> study min</span><span><Repeat size={13} /> habits</span>
    <span><ListChecks size={13} /> routines</span><span><Target size={13} /> goal deadline</span>
  </div>
)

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
  const week = useMemo(() => weekDays(cursor), [cursor])

  const active = filters.size === 0 ? null : filters
  const dayEvents = useMemo(() => {
    const map = {}
    const collect = (isoList) => {
      for (const iso of isoList) {
        if (!iso) continue
        map[iso] = eventsForDay(store.state, iso, active)
      }
    }
    if (view === 'month') collect(cells)
    else if (view === 'week') collect(week)
    else if (view === 'day') collect([cursor])
    return map
  }, [cells, week, view, store.state, active])

  const shift = (delta) => {
    if (view === 'month') {
      const d = new Date(cDate.getFullYear(), cDate.getMonth() + delta, 1)
      setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
    } else if (view === 'week') {
      setCursor(addDays(cursor, delta * 7))
    } else if (view === 'day') {
      setCursor(addDays(cursor, delta))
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

  // Chips only for event types whose module is enabled.
  const visibleTypes = EVENT_TYPES.filter((t) => {
    const mod = TYPE_MODULES[t.id]
    return !mod || moduleOn(store.state, mod)
  })

  const weekLabel = `${formatDate(week[0], 'short')} – ${formatDate(week[6], 'short')}`

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-sub">Everything in one place — washes, tasks, study, habits, routines and goal deadlines.</p>
        </div>
        <Btn variant="primary" onClick={() => openModal('task', { occurrenceDate: today })}><Plus size={16} /> Task</Btn>
      </header>

      <div className="cal-filter-row">
        <Chip on={filters.size === 0} onClick={() => setFilters(new Set())}>All</Chip>
        {visibleTypes.map((t) => (
          <Chip key={t.id} on={filters.has(t.id)} onClick={() => toggleFilter(t.id)}>
            <Icon icon={TYPE_ICONS[t.id]} size={14} /> {t.label}
          </Chip>
        ))}
      </div>

      <Card className="unified-cal">
        <header className="cal-toolbar">
          <div className="cal-nav">
            <button type="button" className="btn-icon" onClick={() => shift(-1)} aria-label="Previous">‹</button>
            <span className="cal-month">{view === 'month' ? monthLabel : view === 'week' ? weekLabel : view === 'day' ? formatDate(cursor, 'long') : `From ${formatDate(cursor, 'short')}`}</span>
            <button type="button" className="btn-icon" onClick={() => shift(1)} aria-label="Next">›</button>
          </div>
          <div className="cal-tools">
            <Btn variant="ghost" size="sm" onClick={() => setCursor(today)}>Today</Btn>
            <Segmented options={VIEWS} value={view} onChange={setView} ariaLabel="Calendar view" />
          </div>
        </header>

        <div key={`${view}-${cursor}`} className="anim-fade">
        {view === 'day' && (
          <div className="day-view">
            <div className="day-view-head">
              <div>
                <strong>{formatDate(cursor, 'long')}</strong>
                <span className="muted-sm">{relDays(cursor)}</span>
              </div>
              <Btn variant="soft" size="sm" onClick={() => setSelected(cursor)}>Open full day</Btn>
            </div>
            {(dayEvents[cursor] || []).length ? (
              <ul className="day-view-list">
                {(dayEvents[cursor] || []).map((e) => (
                  <li key={e.id}>
                    <span className={`day-view-dot ${e.type}`} aria-hidden="true" />
                    <span className="row-between wrap gap" style={{ flex: 1 }}>
                      <strong>{e.title}</strong>
                      <span className="muted-sm">{e.time ? formatTime(e.time) : TYPE_LABELS[e.type] || e.type}{e.done ? ' · done' : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing on this day" text="A quiet day is a valid plan. Use the day panel to add something." />
            )}
            <div className="row gap wrap">
              <Btn variant="soft" size="sm" onClick={() => openModal('task', { date: cursor })}><Plus size={14} /> Task</Btn>
              <Btn variant="ghost" size="sm" onClick={() => openModal('wash', { date: cursor })}>Wash</Btn>
              <Btn variant="ghost" size="sm" onClick={() => openModal('journal', { date: cursor })}>Journal</Btn>
            </div>
          </div>
        )}

        {view === 'month' && (
          <>
            <div className="cal-grid cal-weekdays" aria-hidden="true">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="cal-grid">
              {cells.map((iso, i) =>
                iso ? (
                  <DayCell key={iso} iso={iso} evts={dayEvents[iso] || []} today={today} onOpen={setSelected} isSelected={selected === iso} />
                ) : (
                  <span key={`b${i}`} className="cal-cell cal-blank" />
                ),
              )}
            </div>
            {LEGEND}
          </>
        )}

        {view === 'week' && (
          <>
            <div className="cal-grid cal-weekdays" aria-hidden="true">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="cal-grid cal-week-grid">
              {week.map((iso) => (
                <DayCell key={iso} iso={iso} evts={dayEvents[iso] || []} today={today} onOpen={setSelected} isSelected={selected === iso} />
              ))}
            </div>
            {LEGEND}
          </>
        )}

        {view === 'agenda' && (
          <div className="agenda-list">
            {agendaDays.length === 0 && <p className="muted-sm">Nothing in the next 45 days with the current filters.</p>}
            {agendaDays.map(({ iso, evts }) => {
              const b = dayBadges(evts)
              return (
                <button key={iso} type="button" className="agenda-row" onClick={() => setSelected(iso)}>
                  <span className="agenda-date">
                    <strong>{formatDate(iso, 'short')}</strong>
                    <span className="muted-sm">{relDays(iso)}</span>
                  </span>
                  <span className="agenda-body wrap">
                    {b.wash > 0 && <Badge><Droplets size={13} /> {b.wash}</Badge>}
                    {b.planned && <Badge tone="warn">○ planned</Badge>}
                    {b.task > 0 && <Badge tone="soft"><Check size={13} /> {b.taskDone}/{b.task}</Badge>}
                    {b.study > 0 && <Badge tone="soft"><BookOpen size={13} /> {b.study}</Badge>}
                    {b.session > 0 && <Badge tone="soft"><Timer size={13} /> {b.sessionMin} min</Badge>}
                    {b.habit > 0 && <Badge tone="soft"><Repeat size={13} /> {b.habitDone}/{b.habit}</Badge>}
                    {b.routine > 0 && <Badge tone="soft"><ListChecks size={13} /> {b.routine}</Badge>}
                    {b.goal > 0 && <Badge tone="warn"><Target size={13} /> due</Badge>}
                  </span>
                  <span className="chev" aria-hidden="true">›</span>
                </button>
              )
            })}
          </div>
        )}
        </div>
      </Card>

      {selected && <DayPanel iso={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
