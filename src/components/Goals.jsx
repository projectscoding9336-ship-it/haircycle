// Goals with measurable progress + honest insights. Numbers come only from
// real logs; planned events are never counted as completed.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, EmptyState, Field, Menu, MenuItem, Modal, Progress, Tabs, TextArea, TextInput, useUI } from './ui.jsx'
import { Check, Target, X } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { milestones } from '../lib/subjects.js'
import { addDays, compareISO, formatDate, relDays, todayISO } from '../lib/dates.js'
import { averageGap, formatMinutes, habitDoneOn, lastWash, monthlySummary, productUsage, studyMinutes, weeklyActivity } from '../lib/stats.js'

const TABS = [
  { id: 'goals', label: 'Goals' },
  { id: 'insights', label: 'Insights' },
]

export function goalCurrent(goal, state, today) {
  const target = Number(goal.target) || 1
  if (goal.habitId) {
    const habit = state.habits.find((h) => h.id === goal.habitId)
    if (!habit) return { value: 0, source: 'Linked habit missing' }
    const from = (goal.createdAt || new Date().toISOString()).slice(0, 10)
    let count = 0
    for (let d = from, i = 0; compareISO(d, today) <= 0 && i < 730; d = addDays(d, 1), i++) {
      if (habitDoneOn(habit, d)) count++
    }
    return { value: Math.min(count, target), source: `Counted from “${habit.name}” check-ins` }
  }
  const latest = goal.updates?.[0]
  return { value: latest ? Number(latest.value) || 0 : 0, source: latest ? `Last logged ${latest.date}` : 'No progress logged yet' }
}

function ProgressModal({ goal, onClose }) {
  const store = useStore()
  const { toast } = useUI()
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const v = Number(value)
    if (Number.isNaN(v) || v < 0) {
      toast('Enter a progress number.', { tone: 'error' })
      return
    }
    act(store, 'addGoalUpdate', goal.id, { value: v, note: note.trim() })
    toast('Progress logged')
    onClose()
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className="muted-sm">
        Goal: {goal.title} — target {goal.target} {goal.unit}
      </p>
      <Field label="Current progress">
        <TextInput data-autofocus type="number" min="0" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 40" required />
      </Field>
      <Field label="Note (optional)">
        <TextArea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What moved it forward?" />
      </Field>
      <div className="form-actions">
        <span className="spacer" />
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary">Log progress</Btn>
      </div>
    </form>
  )
}

function GoalCard({ goal, onProgress }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const today = todayISO()
  const { value, source } = goalCurrent(goal, store.state, today)
  const target = Number(goal.target) || 1
  const daysLeft = goal.targetDate ? Math.round((new Date(goal.targetDate + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000) : null

  const remove = async () => {
    const ok = await confirm({ title: `Delete “${goal.title}”?`, body: 'Progress history will be removed.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteGoal', goal.id)
    toast('Goal deleted')
  }

  return (
    <Card className="goal-card">
      <div className="goal-head">
        <div>
          <h3 className="goal-title">{goal.title}</h3>
          {goal.description && <p className="muted-sm">{goal.description}</p>}
        </div>
        <Menu ariaLabel={`Actions for ${goal.title}`}>
          <MenuItem onClick={() => openModal('goal', { goal })}>Edit</MenuItem>
          <MenuItem danger onClick={remove}>Delete</MenuItem>
        </Menu>
      </div>
      <Progress value={value} max={target} tone={value >= target ? 'done' : ''} />
      <div className="goal-meta">
        <span>
          <strong>{value}</strong> / {target} {goal.unit}
        </span>
        {daysLeft !== null && (
          <Badge tone={daysLeft < 0 && value < target ? 'warn' : 'soft'}>
            {daysLeft < 0 ? `${Math.abs(daysLeft)}d past target` : daysLeft === 0 ? 'target is today' : `${daysLeft}d left`}
          </Badge>
        )}
        {value >= target && <Badge tone="done">Reached!</Badge>}
      </div>
      <p className="muted-sm">{source}</p>
      <div className="row gap mt-sm">
        <Btn variant="soft" size="sm" onClick={() => onProgress(goal)}>＋ Log progress</Btn>
        {goal.updates?.length > 0 && (
          <details className="goal-history">
            <summary className="linklike">History ({goal.updates.length})</summary>
            <ul className="list mt-sm">
              {goal.updates.slice(0, 5).map((u) => (
                <li key={u.id} className="list-row">
                  <div className="list-main as-div">
                    <span className="record-head">
                      <strong>{formatDate(u.date, 'short')}</strong>
                      <Badge tone="soft">{u.value} {goal.unit}</Badge>
                    </span>
                    {u.note && <span className="muted-sm">{u.note}</span>}
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label="Delete update"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Delete this progress entry?',
                        body: 'It will be removed from the history.',
                        confirmLabel: 'Delete',
                        danger: true,
                      })
                      if (!ok) return
                      act(store, 'deleteGoalUpdate', goal.id, u.id)
                      toast('Entry deleted')
                    }}
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Card>
  )
}

function Insights() {
  const store = useStore()
  const today = todayISO()
  const state = store.state
  const week = weeklyActivity(state, today)
  const sum = (key) => week.reduce((n, d) => n + d[key], 0)
  const month = monthlySummary(state, new Date().getFullYear(), new Date().getMonth())
  const gap = averageGap(state.washes)
  const last = lastWash(state.washes)
  const usage = productUsage(state)
  const topProducts = state.products
    .map((p) => ({ p, uses: usage.washUses[p.id] || 0 }))
    .filter((x) => x.uses > 0)
    .sort((a, b) => b.uses - a.uses)
    .slice(0, 3)
  const activeProducts = state.products.filter((p) => p.status === 'active').length

  return (
    <div className="stack">
      <Card title="This week" sub="Last 7 days, from your logs only">
        <ul className="stat-list">
          <li><span>Tasks completed</span><strong>{sum('tasksDone')}</strong></li>
          <li><span>Routine steps completed</span><strong>{sum('stepsDone')}</strong></li>
          <li><span>Habit check-ins</span><strong>{sum('habitsDone')}</strong></li>
          <li><span>Study time</span><strong>{formatMinutes(sum('studyMin'))}</strong></li>
          <li><span>Washes logged</span><strong>{sum('washes')}</strong></li>
        </ul>
      </Card>

      <Card title={`This month (${formatDate(month.from, 'short')} – ${formatDate(month.to, 'short')})`}>
        <ul className="stat-list">
          <li><span>Washes</span><strong>{month.washes}</strong></li>
          <li><span>Tasks completed</span><strong>{month.tasksDone}</strong></li>
          <li><span>Routine steps</span><strong>{month.stepsDone}</strong></li>
          <li><span>Habit check-ins</span><strong>{month.habitsDone}</strong></li>
          <li><span>Study time</span><strong>{formatMinutes(month.studyMinutes)}</strong></li>
        </ul>
      </Card>

      <Card title="Hair wash history">
        {state.washes.length === 0 ? (
          <p className="muted-sm">No wash records yet — insights appear once you log a few.</p>
        ) : (
          <ul className="stat-list">
            <li><span>Total washes logged</span><strong>{state.washes.length}</strong></li>
            <li>
              <span>Average interval</span>
              <strong>{gap === null ? 'Need 2+ records' : `${gap} days`}</strong>
            </li>
            <li><span>Last wash</span><strong>{last ? relDays(last.date) : '—'}</strong></li>
          </ul>
        )}
      </Card>

      <Card title="Products">
        <ul className="stat-list">
          <li><span>In rotation (active)</span><strong>{activeProducts}</strong></li>
          <li><span>Paused / discontinued</span><strong>{state.products.length - activeProducts}</strong></li>
        </ul>
        {topProducts.length > 0 ? (
          <p className="muted-sm">Most linked to washes: {topProducts.map((x) => `${x.p.name} (${x.uses}×)`).join(', ')}</p>
        ) : (
          <p className="muted-sm">No products linked to wash records yet.</p>
        )}
      </Card>

      <Card title="Study">
        <ul className="stat-list">
          <li><span>Last 7 days</span><strong>{formatMinutes(studyMinutes(state, addDays(today, -6), today))}</strong></li>
          <li><span>Last 30 days</span><strong>{formatMinutes(studyMinutes(state, addDays(today, -29), today))}</strong></li>
          <li><span>Sessions logged</span><strong>{state.study.sessions.length}</strong></li>
        </ul>
      </Card>

      <p className="fineprint">
        Every figure above comes from what you logged. Planned washes, scheduled tasks and future items are never counted as completed, and
        averages are only shown when there is enough data to compute them.
      </p>
    </div>
  )
}

export default function Goals() {
  const store = useStore()
  const { openModal } = useApp()
  const [tab, setTab] = useState('goals')
  const [progressGoal, setProgressGoal] = useState(null)
  const goals = store.state.goals

  return (
    <div className="page subject-goals-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Goals & Insights</h1>
          <p className="page-sub">Personal goals with measurable progress, and honest summaries of your logs.</p>
        </div>
        <Btn variant="primary" onClick={() => openModal('goal')}>＋ New goal</Btn>
      </header>

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'goals' && (
        <div className="stack">
          {goals.length === 0 ? (
            <EmptyState icon={Target} title="No goals yet" text="Set a target with a date, log progress as you go, or link a goal to a habit and let check-ins count for you.">
              <Btn variant="primary" onClick={() => openModal('goal')}>Create a goal</Btn>
            </EmptyState>
          ) : (
            goals.map((g) => <GoalCard key={g.id} goal={g} onProgress={setProgressGoal} />)
          )}
          <Card title="Milestones" sub="Things you actually did in this journal. Nothing is locked or lost by a missed day.">
            <div className="milestone-grid anim-stagger">
              {milestones(store.state).map((m) => (
                <span key={m.id} className={`milestone ${m.done ? 'done' : ''}`}>
                  <Check size={14} aria-hidden="true" /> {m.label}
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'insights' && <Insights />}

      {progressGoal && (
        <Modal title="Log progress" onClose={() => setProgressGoal(null)}>
          <ProgressModal goal={progressGoal} onClose={() => setProgressGoal(null)} />
        </Modal>
      )}
    </div>
  )
}
