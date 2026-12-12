// Smart Today dashboard: personalized header (greeting, search, notifications),
// real progress card, chronological schedule with inline actions, deadlines,
// conflicts, recently completed, and configurable module widgets.
// Every number here is computed from real records (lib/today.js) — nothing invented.
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, Chip, EmptyState, Modal, Progress, ProgressRing, TextInput } from './ui.jsx'
import { ArtWash } from './Art.jsx'
import {
  AlertTriangle, ArrowRight, Bell, BookOpen, Check, CheckSquare, ClipboardList, Clock,
  Droplets, FileText, Icon, Minus, Moon, Pencil, Plus, Search, Sparkles, Sun,
  Timer as TimerIcon, X,
} from './icons.jsx'
import Timer from './Timer.jsx'
import { act } from '../lib/act-helper.js'
import { playCompletionTone } from '../lib/sound.js'
import { WIDGET_LABELS } from '../lib/model.js'
import { addDays, formatDate, relDays, todayISO, formatTime } from '../lib/dates.js'
import { occurrencesForDay } from '../lib/recurrence.js'
import { dueReminders } from '../lib/reminders.js'
import {
  habitDoneOn, habitScheduledOn, habitTarget, lastWash, routineProgressOn,
  studyOverdue, formatMinutes, weeklyActivity,
} from '../lib/stats.js'
import {
  dayProgress, daySchedule, progressMessage, scheduleConflicts,
  recentlyCompleted, upcomingDeadlines,
} from '../lib/today.js'

function greetingFor(hour) {
  if (hour < 5) return 'Hello, night owl'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Good night'
}

// ---------------------------------------------------------------- header
function HeaderWidget() {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const hour = new Date().getHours()
  const name = store.state.ai?.assistantName || 'Lumi'
  const [searchOpen, setSearchOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const reminders = useMemo(
    () => (store.state.settings.reminders?.enabled ? dueReminders(store.state) : []),
    [store.state],
  )

  return (
    <Card className="widget greeting-widget anim-fade">
      <div className="row-between wrap">
        <div>
          <p className="greet-hi">
            {greetingFor(hour)}, {store.state.settings.displayName || 'friend'}{' '}
            <Sparkles size={16} style={{ verticalAlign: '-3px', color: 'var(--rose-ink)' }} />
          </p>
          <p className="greet-date">{formatDate(today, 'long')}</p>
        </div>
        <div className="row gap-sm">
          <button type="button" className="btn btn-soft btn-sm" onClick={() => go('universe')}>Universe view</button>
          <button type="button" className="home-avatar" onClick={() => go('profile')} aria-label="Open your profile" title="Your profile">
            {(store.state.settings.displayName || 'F').trim().charAt(0).toUpperCase()}
          </button>
          <button type="button" className="btn-icon" onClick={() => setSearchOpen(true)} aria-label="Search your records">
            <Search size={17} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setNotesOpen(true)}
            aria-label={`Notifications (${reminders.length} due)`}
            title={`${reminders.length} reminder${reminders.length === 1 ? '' : 's'} due`}
          >
            <Bell size={17} />
            {reminders.length > 0 && <span className="bell-dot" aria-hidden="true">{reminders.length}</span>}
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => go('assistant')}
            aria-label={`Ask ${name}, your assistant`}
            title={`Ask ${name}`}
          >
            <Sparkles size={17} />
          </button>
        </div>
      </div>
      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} />}
      {notesOpen && (
        <Modal title="Notifications" onClose={() => setNotesOpen(false)}>
          {reminders.length === 0 ? (
            <p className="muted-sm">Nothing due right now. Reminders appear here when enabled in Settings.</p>
          ) : (
            <div className="stack-sm">
              {reminders.map((r) => (
                <div key={r.id} className="row-link static">
                  <span>{r.title}</span>
                </div>
              ))}
              <p className="fineprint">Reminders only fire while the app is open — browsers cannot deliver background notifications without a push service.</p>
            </div>
          )}
        </Modal>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- search
function SearchModal({ onClose }) {
  const store = useStore()
  const { go } = useApp()
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()

  const results = useMemo(() => {
    if (needle.length < 2) return []
    const hit = (s) => (s || '').toLowerCase().includes(needle)
    const out = []
    for (const t of store.state.tasks.filter((t) => hit(t.title) || hit(t.notes))) {
      out.push({ key: `task:${t.id}`, title: t.title, sub: `Task${t.date ? ` · ${t.date}` : ''}`, route: 'calendar' })
    }
    for (const w of store.state.washes.filter((w) => hit(w.scalpType) || hit(w.notes) || hit(w.shampoo))) {
      out.push({ key: `wash:${w.id}`, title: `${w.scalpType || 'Wash'} — ${w.date}`, sub: 'Hair wash record', route: 'hair' })
    }
    for (const p of store.state.products.filter((p) => hit(p.name) || hit(p.brand) || hit(p.notes))) {
      out.push({ key: `product:${p.id}`, title: p.name, sub: `Product${p.brand ? ` · ${p.brand}` : ''}`, route: 'hair' })
    }
    for (const i of (store.state.study?.items || []).filter((i) => hit(i.title) || hit(i.topic))) {
      out.push({ key: `study:${i.id}`, title: i.title, sub: `Study item${i.dueDate ? ` · due ${i.dueDate}` : ''}`, route: 'study' })
    }
    for (const g of (store.state.goals || []).filter((g) => hit(g.title) || hit(g.description))) {
      out.push({ key: `goal:${g.id}`, title: g.title, sub: 'Goal', route: 'goals' })
    }
    for (const j of (store.state.journals || []).filter((j) => hit(j.notes))) {
      out.push({ key: `journal:${j.id}`, title: j.notes.slice(0, 60), sub: `Journal · ${j.date}`, route: 'hair' })
    }
    return out.slice(0, 20)
  }, [needle, store.state])

  return (
    <Modal title="Search" onClose={onClose}>
      <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tasks, washes, products, study, goals, journal…" data-autofocus />
      {needle.length >= 2 && (
        <div className="stack-sm mt-sm">
          {results.length === 0 ? (
            <p className="muted-sm">Nothing matches “{q}”. Try a shorter word.</p>
          ) : (
            results.map((r) => (
              <button
                key={r.key}
                type="button"
                className="row-link"
                onClick={() => {
                  onClose()
                  go(r.route)
                }}
              >
                <span className="ellipsis">{r.title}</span>
                <span className="muted-sm">{r.sub}</span>
              </button>
            ))
          )}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------- progress
function ProgressWidget() {
  const store = useStore()
  const { go, openModal } = useApp()
  const today = todayISO()
  const p = dayProgress(store.state, today)

  return (
    <Card className="widget progress-widget" title="Today" sub={`${p.done} of ${p.total} done`}>
      <div className="progress-main">
        <ProgressRing value={p.done} max={Math.max(1, p.total)} />
        <div className="progress-main-text">
          <Progress value={p.done} max={Math.max(1, p.total)} />
          <p className="progress-msg">{progressMessage(p)}</p>
        </div>
      </div>
      <div className="quick-chips mt-sm">
        <Chip onClick={() => openModal('task')}><Plus size={14} /> Add task</Chip>
        <Chip onClick={() => openModal('timer')}><TimerIcon size={14} /> Start focus</Chip>
        <Chip onClick={() => go('calendar')}><Clock size={14} /> Calendar</Chip>
        <Chip onClick={() => openModal('journal')}><FileText size={14} /> Journal</Chip>
        <Chip onClick={() => go('universe')}><Sparkles size={14} /> Explore Universe</Chip>
      </div>
    </Card>
  )
}

function ShortcutsWidget() {
  const { go } = useApp()
  const store = useStore()
  const on = (m) => !m || store.state.settings.modules[m] !== false
  const shortcuts = [
    { id: 'study', label: 'Study', route: 'study', icon: BookOpen },
    { id: 'hair', label: 'Hair Care', route: 'hair', icon: Droplets },
    { id: 'skincare', label: 'Skincare', route: 'skincare', icon: Sun, module: 'skincare' },
    { id: 'habits', label: 'Habits', route: 'habits', icon: Check, module: 'habits' },
    { id: 'goals', label: 'Goals', route: 'goals', icon: ClipboardList, module: 'goals' },
  ].filter((s) => on(s.module))

  return (
    <div className="shortcut-row anim-stagger">
      {shortcuts.map((s) => (
        <button key={s.id} type="button" className="shortcut" onClick={() => go(s.route)}>
          <span className="shortcut-icon anim-float" aria-hidden="true"><Icon icon={s.icon} size={18} /></span>
          <span className="shortcut-label">{s.label}</span>
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- schedule
const KIND_ICONS = { task: CheckSquare, 'routine-step': Sun, habit: Check, study: BookOpen }

function ScheduleWidget() {
  const store = useStore()
  const { go, openModal } = useApp()
  const today = todayISO()
  const { items } = daySchedule(store.state, today)
  const [celebrate, setCelebrate] = useState(null)

  // A tiny, brief celebration after a completion. The timeout is cleaned up
  // on unmount so no state update can happen after the page is gone.
  useEffect(() => {
    if (!celebrate) return undefined
    const id = setTimeout(() => setCelebrate(null), 900)
    return () => clearTimeout(id)
  }, [celebrate])

  const openItem = (item) => {
    if (item.open?.modal) openModal(item.open.modal, item.open.props || {})
    else if (item.open?.route) go(item.open.route)
  }

  const reschedule = (item) => {
    if (item.kind === 'task' && item.open?.props?.task) {
      openModal('task', { task: item.open.props.task })
      return
    }
    if (item.kind === 'study' && item.open?.props?.item) {
      openModal('studyItem', { item: item.open.props.item })
      return
    }
    go(item.open?.route || 'calendar')
  }

  const toggle = (item) => {
    const willBeDone = !item.done
    if (item.kind === 'task') {
      const t = item.open?.props?.task
      if (t) {
        act(store, 'toggleTaskDone', t.id, today)
        if (willBeDone) {
          setCelebrate(item.key)
          playCompletionTone(store.state.settings.soundEnabled)
        }
      }
      return
    }
    if (item.kind === 'habit') {
      act(store, 'setHabitCheckin', item.key.split(':')[1], today, item.done ? null : true)
      if (willBeDone) {
        setCelebrate(item.key)
        playCompletionTone(store.state.settings.soundEnabled)
      }
      return
    }
    openItem(item) // routine steps & study items are completed in their module
  }

  return (
    <Card
      className="widget"
      title="Today's schedule"
      sub="Chronological — from your real records"
      actions={<Btn variant="ghost" size="sm" onClick={() => go('calendar')}>Calendar <ArrowRight size={14} /></Btn>}
    >
      {items.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="Nothing scheduled today"
          text="Tasks, routines, habits and study items you plan will appear here in time order."
        >
          <Btn variant="primary" size="sm" onClick={() => openModal('task')}><Plus size={15} /> Add a task</Btn>
        </EmptyState>
      ) : (
        <div className="stack-sm">
          {items.map((item) => (
            <div key={item.key} className={`schedule-row ${item.done ? 'done' : ''}`}>
              {celebrate === item.key && (
                <span className="celebration anim-pop" aria-hidden="true"><Sparkles size={13} /> Nice</span>
              )}
              <button type="button" className={`btn-check ${item.done ? 'on' : ''}`} onClick={() => toggle(item)} aria-label={`Mark ${item.title} ${item.done ? 'not done' : 'done'}`}>
                {item.done ? <Check size={15} strokeWidth={2.5} /> : ''}
              </button>
              <button type="button" className="schedule-main" onClick={() => openItem(item)}>
                <span className="ellipsis">{item.title}</span>
                <span className="muted-sm schedule-meta">
                  <Icon icon={KIND_ICONS[item.kind] || CheckSquare} size={12} />
                  {item.time ? formatTime(item.time) : 'no time set'}
                  {item.durationMin ? ` · ${item.durationMin} min` : ''}
                  {item.priority && item.priority !== 'normal' ? ` · ${item.priority}` : ''}
                  {item.detail ? ` · ${item.detail}` : ''}
                </span>
              </button>
              <button type="button" className="btn-icon" onClick={() => reschedule(item)} aria-label={`Reschedule ${item.title}`} title="Edit or reschedule">
                <Pencil size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- conflicts
function ConflictsWidget() {
  const today = todayISO()
  const store = useStore()
  const conflicts = useMemo(() => scheduleConflicts(store.state, today), [store.state, today])
  if (conflicts.length === 0) return null

  return (
    <Card className="widget warn-widget" title="Schedule conflicts" sub="Overlapping timed items today">
      <div className="stack-sm">
        {conflicts.map((c) => (
          <div key={`${c.a.key}:${c.b.key}`} className="conflict-row">
            <AlertTriangle size={15} style={{ color: 'var(--gold)', flexShrink: 0 }} />
            <span>
              <strong>{c.a.title}</strong> ({formatTime(c.a.time)}, {c.a.minutes} min) overlaps{' '}
              <strong>{c.b.title}</strong> ({formatTime(c.b.time)}, {c.b.minutes} min) by {c.overlapMin} min.
              Move one, or keep both if that is intentional.
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- deadlines
function DeadlinesWidget() {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const overdue = studyOverdue(store.state, today)
  const deadlines = useMemo(() => upcomingDeadlines(store.state, today, 14), [store.state, today])
  if (overdue.length === 0 && deadlines.length === 0) return null

  return (
    <Card className="widget" title="Upcoming deadlines" sub="Study items and goal targets, next 14 days">
      <div className="stack-sm">
        {overdue.length > 0 && (
          <p className="muted-sm warn"><AlertTriangle size={14} style={{ verticalAlign: '-2px' }} /> {overdue.length} overdue study item{overdue.length > 1 ? 's' : ''} — reschedule without guilt.</p>
        )}
        {deadlines.map((d) => (
          <button key={d.key} type="button" className="row-link" onClick={() => go(d.route)}>
            <span className="ellipsis"><Icon icon={d.kind === 'goal' ? ClipboardList : BookOpen} size={14} /> {d.title}</span>
            <Badge tone={d.date === today ? 'warn' : ''}>{relDays(d.date)}</Badge>
          </button>
        ))}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- recently done
function RecentWidget() {
  const store = useStore()
  const today = todayISO()
  const list = useMemo(() => recentlyCompleted(store.state, today, 2), [store.state, today])
  if (list.length === 0) return null

  return (
    <Card className="widget" title="Recently completed" sub="Your real completions, last 3 days">
      <div className="stack-sm">
        {list.slice(0, 6).map((i) => (
          <div key={i.key} className="row-link static">
            <span className="ellipsis"><Check size={14} style={{ color: 'var(--sage-ink)' }} /> {i.title}</span>
            <span className="muted-sm">{i.date === today ? 'today' : relDays(i.date)}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- wash
function NextWashWidget() {
  const store = useStore()
  const { openModal, go } = useApp()
  const last = lastWash(store.state.washes)
  const next = store.state.settings.nextWashDate
  const today = todayISO()
  const overdue = next && next < today

  return (
    <Card
      className="widget wash-widget"
      title="Hair wash"
      actions={<Btn variant="ghost" size="sm" onClick={() => go('hair')}>Hair Care <ArrowRight size={14} /></Btn>}
    >
      {!last ? (
        <EmptyState art={<ArtWash />} title="No washes logged yet" text="Log your first wash whenever you're ready — no questionnaire needed.">
          <Btn variant="primary" size="sm" onClick={() => openModal('wash')}>Log a wash</Btn>
        </EmptyState>
      ) : (
        <div className="wash-grid">
          <div>
            <span className="stat-label">Last wash</span>
            <strong className="stat-value sm">{formatDate(last.date, 'short')}</strong>
            <span className="muted-sm">{relDays(last.date)}</span>
            <div className="hero-tags">
              {last.scalpType && <Badge>{last.scalpType} scalp</Badge>}
              {last.oiliness && last.oiliness !== 'None' && <Badge>Oil: {last.oiliness}</Badge>}
              {last.itching && last.itching !== 'None' && <Badge>Itch: {last.itching}</Badge>}
            </div>
          </div>
          <div>
            <span className="stat-label">Next planned</span>
            <strong className={`stat-value sm ${overdue ? 'overdue-text' : ''}`}>{next ? formatDate(next, 'short') : '—'}</strong>
            <span className={`muted-sm ${overdue ? 'overdue-text' : ''}`}>
              {next ? (overdue ? `overdue by ${Math.abs(Math.round((new Date(next) - new Date(today)) / 86400000))} day(s)` : relDays(next)) : 'log a wash to plan ahead'}
            </span>
          </div>
        </div>
      )}
      <div className="row gap mt-sm">
        <Btn variant="primary" size="sm" onClick={() => openModal('wash', { date: today })}>I washed today</Btn>
        {next && (
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => act(store, 'setSetting', { nextWashDate: addDays(next, 1) })}
            title="Push the planned wash one day"
          >
            +1 day
          </Btn>
        )}
        <span className="muted-sm">every {store.state.settings.washIntervalDays} days</span>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- habits
function HabitsWidget() {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const habits = store.state.habits.filter((h) => !h.archived && !h.paused && habitScheduledOn(h, today))

  return (
    <Card className="widget" title="Habits today" actions={<Btn variant="ghost" size="sm" onClick={() => go('habits')}>All <ArrowRight size={14} /></Btn>}>
      {habits.length === 0 ? (
        <p className="muted-sm">No habits scheduled for today. Create one in the Habits section.</p>
      ) : (
        <div className="stack-sm">
          {habits.map((h) => {
            const done = habitDoneOn(h, today)
            const target = habitTarget(h)
            const value = typeof h.checkins?.[today] === 'number' ? h.checkins[today] : done ? 1 : 0
            return (
              <div key={h.id} className="habit-quick-row">
                <span className={`habit-dot ${h.color}`} aria-hidden="true">{h.icon}</span>
                <span className="habit-quick-name">{h.name}</span>
                {target > 1 ? (
                  <span className="row gap-sm">
                    <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', h.id, today, -1)} aria-label={`Decrease ${h.name}`}><Minus size={15} /></button>
                    <span className="habit-count">{value}/{target}</span>
                    <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', h.id, today, 1)} aria-label={`Increase ${h.name}`}><Plus size={15} /></button>
                  </span>
                ) : (
                  <button type="button" className={`btn-check ${done ? 'on' : ''}`} onClick={() => act(store, 'setHabitCheckin', h.id, today, done ? null : true)} aria-label={`Mark ${h.name} done`}>
                    {done ? <Check size={15} strokeWidth={2.5} /> : ''}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- study
function StudyWidget() {
  const store = useStore()
  const { go, openModal } = useApp()
  const today = todayISO()
  const overdue = studyOverdue(store.state, today)
  const upcoming = (store.state.study.items || [])
    .filter((i) => !i.done && i.dueDate && i.dueDate >= today)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
    .slice(0, 3)

  return (
    <Card className="widget" title="Study" actions={<Btn variant="ghost" size="sm" onClick={() => go('study')}>Open <ArrowRight size={14} /></Btn>}>
      {overdue.length === 0 && upcoming.length === 0 ? (
        <p className="muted-sm">No deadlines ahead — you're all clear.</p>
      ) : (
        <div className="stack-sm">
          {upcoming.map((i) => (
            <button key={i.id} type="button" className="row-link" onClick={() => go('study')}>
              <span className="ellipsis"><BookOpen size={14} /> {i.title}</span>
              <Badge tone={i.dueDate === today ? 'warn' : ''}>{relDays(i.dueDate)}</Badge>
            </button>
          ))}
          <Btn variant="soft" size="sm" onClick={() => openModal('timer')}><TimerIcon size={15} /> Start focus session</Btn>
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- weekly
function WeeklyWidget() {
  const store = useStore()
  const days = weeklyActivity(store.state)
  const max = Math.max(1, ...days.map((d) => d.tasksDone + d.stepsDone))

  return (
    <Card className="widget" title="Weekly activity" sub="Only real, logged activity — last 7 days">
      <div className="week-rows">
        {days.map((d) => (
          <div key={d.date} className="week-row">
            <span className="week-day">{formatDate(d.date, 'weekday').slice(0, 3)}</span>
            <span className="week-bar-wrap">
              <span className="week-bar" style={{ width: `${((d.tasksDone + d.stepsDone) / max) * 100}%` }} />
            </span>
            <span className="week-meta">
              {d.tasksDone + d.stepsDone} done{d.washes ? ` · ${d.washes} wash` : ''}{d.studyMin ? ` · ${formatMinutes(d.studyMin)}` : ''}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}

function FocusWidget() {
  return (
    <Card className="widget" title="Focus timer">
      <Timer compact />
    </Card>
  )
}

function SkinWidget() {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const am = store.state.routines.find((r) => r.category === 'skin-am')
  const pm = store.state.routines.find((r) => r.category === 'skin-pm')
  if (!am && !pm) return null
  const rp = (r) => (r ? routineProgressOn(r, today) : null)
  const amP = rp(am)
  const pmP = rp(pm)
  const sunscreen = store.state.settings.reminders.sunscreen

  return (
    <Card className="widget" title="Skincare today" actions={<Btn variant="ghost" size="sm" onClick={() => go('skincare')}>Open <ArrowRight size={14} /></Btn>}>
      <div className="stack-sm">
        {amP && (
          <div className="row-link static">
            <span><Sun size={15} style={{ verticalAlign: '-2px', color: 'var(--gold)' }} /> Morning routine</span>
            <Badge tone={amP.remaining === 0 ? 'done' : ''}>{amP.done}/{amP.total}</Badge>
          </div>
        )}
        {pmP && (
          <div className="row-link static">
            <span><Moon size={15} style={{ verticalAlign: '-2px', color: 'var(--accent)' }} /> Evening routine</span>
            <Badge tone={pmP.remaining === 0 ? 'done' : ''}>{pmP.done}/{pmP.total}</Badge>
          </div>
        )}
        {sunscreen && <p className="muted-sm">Sun protection reminder is on.</p>}
      </div>
    </Card>
  )
}

// A brand-new journal should not feel empty. These are real, working actions —
// no pretend data is ever inserted into the user's records.
function SetupWidget() {
  const { go, openModal } = useApp()
  return (
    <Card className="widget setup-widget anim-rise" title="Make this space yours" sub="Three small starts — skip any you don't want.">
      <div className="setup-list">
        <button type="button" onClick={() => openModal('task')}><CheckSquare size={16} /> Add one task for today <ArrowRight size={14} /></button>
        <button type="button" onClick={() => go('habits')}><Check size={16} /> Create a gentle habit <ArrowRight size={14} /></button>
        <button type="button" onClick={() => go('profile')}><Sparkles size={16} /> Personalise your profile <ArrowRight size={14} /></button>
      </div>
    </Card>
  )
}

const WIDGETS = {
  greeting: HeaderWidget,
  progress: ProgressWidget,
  schedule: ScheduleWidget,
  conflicts: ConflictsWidget,
  deadlines: DeadlinesWidget,
  recent: RecentWidget,
  nextWash: NextWashWidget,
  habits: HabitsWidget,
  study: StudyWidget,
  weekly: WeeklyWidget,
  focus: FocusWidget,
  skin: SkinWidget,
}

export default function Home() {
  const store = useStore()
  const [customOpen, setCustomOpen] = useState(false)
  const widgets = store.state.settings.widgets.filter((w) => w.on && WIDGETS[w.id])
  const skinOn = store.state.settings.modules.skincare !== false
  const isFresh = [
    store.state.tasks.length,
    store.state.habits.length,
    store.state.goals.length,
    store.state.washes.length,
    store.state.study.items.length,
  ].every((n) => n === 0)

  const toggleWidget = (id) => {
    const cur = store.state.settings.widgets
    act(store, 'setSetting', {
      widgets: cur.map((w) => (w.id === id ? { ...w, on: !w.on } : w)),
    })
  }

  return (
    <div className="page home">
      <h1 className="page-title sr-only">Home</h1>
      <ShortcutsWidget />
      {isFresh && <SetupWidget />}
      <div className="widget-grid anim-stagger">
        {widgets
          .filter((w) => (w.id === 'skin' ? skinOn : true))
          .map((w) => {
            const W = WIDGETS[w.id]
            return <W key={w.id} />
          })}
      </div>
      <div className="row center">
        <Btn variant="ghost" size="sm" onClick={() => setCustomOpen(true)}><Pencil size={14} /> Customize this dashboard</Btn>
      </div>
      {customOpen && (
        <Modal title="Customize dashboard" onClose={() => setCustomOpen(false)}>
          <div className="stack-sm">
            <p className="muted-sm">Hide sections you do not need. Your choice is saved on this device.</p>
            {store.state.settings.widgets.map((w) => (
              <CheckRow key={w.id} checked={!!w.on} onChange={() => toggleWidget(w.id)}>
                {WIDGET_LABELS[w.id] || w.id}
              </CheckRow>
            ))}
          </div>
        </Modal>
      )}
      <p className="fineprint center">
        Your data lives only in this browser. It is not synced between devices unless you export a backup yourself.
      </p>
    </div>
  )
}
