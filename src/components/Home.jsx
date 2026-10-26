// Personalized dashboard: greeting, today's agenda, next wash, habits,
// study deadlines, weekly activity, focus timer, skincare — configurable.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, Chip, EmptyState, Progress } from './ui.jsx'
import { ArtWash } from './Art.jsx'
import { AlertTriangle, BookOpen, Check, ClipboardList, Droplets, FileText, Icon, Minus, Pencil, Plus, Sparkles, Sun, Moon, Timer as TimerIcon } from './icons.jsx'
import Timer from './Timer.jsx'
import { act } from '../lib/act-helper.js'
import { addDays, formatDate, relDays, todayISO, formatTime } from '../lib/dates.js'
import {
  habitDoneOn,
  habitScheduledOn,
  habitTarget,
  lastWash,
  routineProgressOn,
  studyOverdue,
  todayAgenda,
  weeklyActivity,
  formatMinutes,
} from '../lib/stats.js'
import { occurrencesForDay } from '../lib/recurrence.js'

function greetingFor(hour) {
  if (hour < 5) return 'Hello, night owl'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Good night'
}

function QuickChips() {
  const { openModal, go } = useApp()
  return (
    <div className="quick-chips">
      <Chip onClick={() => openModal('task')}><Plus size={14} /> Task</Chip>
      <Chip onClick={() => { go('hair'); openModal('wash') }}><Droplets size={14} /> Log wash</Chip>
      <Chip onClick={() => openModal('timer')}><TimerIcon size={14} /> Focus</Chip>
      <Chip onClick={() => openModal('journal')}><FileText size={14} /> Journal</Chip>
    </div>
  )
}

function GreetingWidget() {
  const today = todayISO()
  const hour = new Date().getHours()
  return (
    <Card className="widget greeting-widget">
      <p className="greet-hi">{greetingFor(hour)} <Sparkles size={17} style={{ verticalAlign: '-3px', color: 'var(--rose)' }} /></p>
      <p className="greet-date">{formatDate(today, 'long')}</p>
      <QuickChips />
    </Card>
  )
}

function TodayWidget() {
  const store = useStore()
  const { go, openModal } = useApp()
  const today = todayISO()
  const { tasks, routines, studyDue } = todayAgenda(store.state, today)
  const occ = occurrencesForDay(store.state.tasks, today)
  const doneTasks = occ.filter((o) => o.done).length
  const totalSteps = routines.reduce((n, r) => n + r.progress.total, 0)
  const doneSteps = routines.reduce((n, r) => n + r.progress.done, 0)
  const pct = occ.length + totalSteps > 0 ? Math.round(((doneTasks + doneSteps) / (occ.length + totalSteps)) * 100) : 0

  return (
    <Card
      className="widget"
      title="Today"
      sub={`${doneTasks + doneSteps} of ${occ.length + totalSteps} done`}
      actions={<Btn variant="ghost" size="sm" onClick={() => go('calendar')}>Calendar →</Btn>}
    >
      <Progress value={doneTasks + doneSteps} max={Math.max(1, occ.length + totalSteps)} />
      <div className="stack-sm mt-sm">
        {occ.length === 0 && tasks.length === 0 && routines.length === 0 && (
          <p className="muted-sm">Nothing scheduled today. Enjoy it, or add something with Quick add.</p>
        )}
        {occ.map((o) => (
          <CheckRow
            key={`${o.task.id}:${o.date}`}
            checked={o.done}
            onChange={() => act(store, 'toggleTaskDone', o.task.id, o.date)}
            meta={o.task.time ? formatTime(o.task.time) : undefined}
          >
            {o.task.title}
          </CheckRow>
        ))}
        {routines.map(({ routine, progress }) => (
          <button
            key={routine.id}
            type="button"
            className="row-link"
            onClick={() => {
              if (routine.category.startsWith('skin')) go('skincare')
              else go('hair')
            }}
          >
            <span>{routine.icon} {routine.name}</span>
            <Badge tone={progress.remaining === 0 ? 'done' : ''}>
              {progress.done}/{progress.total}
            </Badge>
          </button>
        ))}
        {studyDue.length > 0 && (
          <p className="muted-sm">
            <BookOpen size={14} style={{ verticalAlign: '-2px' }} /> {studyDue.length} study item{studyDue.length > 1 ? 's' : ''} due within a week —{' '}
            <button type="button" className="linklike" onClick={() => go('study')}>
              open Study
            </button>
          </p>
        )}
        <div className="row gap mt-sm">
          <Btn variant="soft" size="sm" onClick={() => openModal('task')}><Plus size={15} /> Task</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('journal')}><Plus size={15} /> Journal</Btn>
        </div>
      </div>
    </Card>
  )
}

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
      actions={<Btn variant="ghost" size="sm" onClick={() => go('hair')}>Hair Care →</Btn>}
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

function HabitsWidget() {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const habits = store.state.habits.filter((h) => !h.archived && !h.paused && habitScheduledOn(h, today))

  return (
    <Card className="widget" title="Habits today" actions={<Btn variant="ghost" size="sm" onClick={() => go('habits')}>All →</Btn>}>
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
    <Card className="widget" title="Study" actions={<Btn variant="ghost" size="sm" onClick={() => go('study')}>Open →</Btn>}>
      {overdue.length === 0 && upcoming.length === 0 ? (
        <p className="muted-sm">No deadlines ahead — you're all clear.</p>
      ) : (
        <div className="stack-sm">
          {overdue.length > 0 && (
            <p className="muted-sm warn"><AlertTriangle size={14} style={{ verticalAlign: '-2px' }} /> {overdue.length} overdue item{overdue.length > 1 ? 's' : ''}</p>
          )}
          {upcoming.map((i) => (
            <button key={i.id} type="button" className="row-link" onClick={() => go('study')}>
              <span className="ellipsis"><Icon icon={i.type === 'exam' ? ClipboardList : BookOpen} size={15} /> {i.title}</span>
              <Badge tone={i.dueDate === today ? 'warn' : ''}>{relDays(i.dueDate)}</Badge>
            </button>
          ))}
          <Btn variant="soft" size="sm" onClick={() => openModal('timer')}><TimerIcon size={15} /> Start focus session</Btn>
        </div>
      )}
    </Card>
  )
}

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
    <Card className="widget" title="Skincare today" actions={<Btn variant="ghost" size="sm" onClick={() => go('skincare')}>Open →</Btn>}>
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

const WIDGETS = {
  greeting: GreetingWidget,
  today: TodayWidget,
  nextWash: NextWashWidget,
  habits: HabitsWidget,
  study: StudyWidget,
  weekly: WeeklyWidget,
  focus: FocusWidget,
  skin: SkinWidget,
}

export default function Home() {
  const store = useStore()
  const widgets = store.state.settings.widgets.filter((w) => w.on && WIDGETS[w.id])
  const skinOn = store.state.settings.modules.skincare !== false

  return (
    <div className="page home">
      <h1 className="page-title sr-only">Home</h1>
      <div className="widget-grid">
        {widgets
          .filter((w) => (w.id === 'skin' ? skinOn : true))
          .map((w) => {
            const W = WIDGETS[w.id]
            return <W key={w.id} />
          })}
      </div>
      <p className="fineprint center">
        Your data lives only in this browser. It is not synced between devices unless you export a backup yourself.
      </p>
    </div>
  )
}
