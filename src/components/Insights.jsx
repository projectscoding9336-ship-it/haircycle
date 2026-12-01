// Insights: honest, local-only numbers computed from records the user entered.
// No AI, no uploads, and no invented figures — empty data means empty states.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { todayISO, formatDate, relDays } from '../lib/dates.js'
import { buildInsights } from '../lib/insights.js'
import { Badge, Btn, Card, EmptyState, Progress } from './ui.jsx'
import { ArrowRight, Check, Droplets, Flower2, Repeat, Target, TrendingUp } from './icons.jsx'
import { buildProgress } from '../lib/progress.js'

function Stat({ label, value, hint }) {
  return (
    <div className="mini-stat">
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
      {hint && <span className="muted-sm">{hint}</span>}
    </div>
  )
}

export default function Insights() {
  const store = useStore()
  const { go } = useApp()
  const d = buildInsights(store.state, todayISO())
  const p = buildProgress(store.state, todayISO())
  const hasData =
    d.hair.total > 0 || d.habits.active > 0 || d.study.items > 0 || d.goals.total > 0 || d.journal.total > 0

  return (
    <div className="stack">
      <Card
        title="Insights"
        sub="A quiet look at what your own records show. Nothing here is guessed or sent anywhere."
      >
        {hasData ? (
          <div className="counts-grid">
            <Stat label="Today's tasks" value={`${p.tasks.done}/${p.tasks.total}`} hint={`${p.tasks.allDone} of ${p.tasks.all} all-time`} />
            <Stat label="Study (7 days)" value={p.study.minutesLabel} hint={`${p.study.sessions} session(s)`} />
            <Stat label="Wash records" value={d.hair.total} hint={d.hair.lastDate ? `Last ${formatDate(d.hair.lastDate)}` : 'None yet'} />
            <Stat label="Active habits" value={d.habits.active} hint={`Best streak ${d.habits.bestStreak} days`} />
            <Stat label="Study (30 days)" value={d.study.minutesLabel} hint={`${d.study.sessions} session(s)`} />
            <Stat label="Goals" value={`${d.goals.done}/${d.goals.total}`} hint="Completed" />
          </div>
        ) : (
          <EmptyState title="No records yet" text="Add a wash, habit, study item or goal and your numbers will appear here." />
        )}
      </Card>

      {hasData && (
        <>
          {p.skincare.week.some((x) => x.done > 0) && (
            <Card title="Skincare routine" sub="Steps you actually completed in the last 7 days. No skin scores.">
              <div className="mini-stat-row">
                <Stat label="Steps" value={p.skincare.week.reduce((n, x) => n + x.done, 0)} hint="completed" />
                <Stat label="Best day" value={`${Math.max(...p.skincare.week.map((x) => x.done))} step(s)`} />
              </div>
              <Btn variant="ghost" size="sm" className="mt-sm" onClick={() => go('skincare')}><Flower2 size={14} /> Open Skincare <ArrowRight size={14} /></Btn>
            </Card>
          )}

          {p.goals.milestones.some((m) => m.done) && (
            <Card title="Milestones" sub="Things you did, from your own records. A rest day never takes them away.">
              <div className="milestone-grid">
                {p.goals.milestones.filter((m) => m.done).map((m) => (
                  <span key={m.id} className="milestone done"><Check size={14} aria-hidden="true" /> {m.label}</span>
                ))}
              </div>
            </Card>
          )}

          <Card title="Hair care" sub="Based only on washes you logged.">
            <div className="counts-grid">
              <Stat label="Last 30 days" value={d.hair.last30} hint="washes logged" />
              <Stat label="Average gap" value={d.hair.avgGapDays ? `${d.hair.avgGapDays} days` : 'Not enough data'} hint="between logged washes" />
              <Stat label="Next planned" value={d.hair.next ? formatDate(d.hair.next.date) : 'Not planned'} hint={d.hair.next?.overdue ? 'Overdue' : ''} />
            </div>
            <Btn variant="ghost" size="sm" className="mt-sm" onClick={() => go('hair')}><Droplets size={14} /> Open Hair Care <ArrowRight size={14} /></Btn>
          </Card>

          {d.habits.active > 0 && (
            <Card title="Habit consistency" sub="Last 30 days, scheduled days only.">
              <div className="stack-sm">
                {d.habits.byHabit.map((h) => (
                  <div key={h.id}>
                    <div className="row-between">
                      <strong>{h.title}</strong>
                      <span className="muted-sm">{h.rate === null ? 'No scheduled days' : `${h.rate}%`}</span>
                    </div>
                    <Progress value={h.rate || 0} max={100} tone="sage" />
                  </div>
                ))}
              </div>
              <Btn variant="ghost" size="sm" className="mt-sm" onClick={() => go('habits')}><Repeat size={14} /> Open Habits <ArrowRight size={14} /></Btn>
            </Card>
          )}

          {(d.study.items > 0 || d.study.sessions > 0) && (
            <Card title="Study" sub="Sessions and items you recorded.">
              <div className="counts-grid">
                <Stat label="Items done" value={`${d.study.doneItems}/${d.study.items}`} />
                <Stat label="Sessions" value={d.study.sessions} />
                <Stat label="Time (30 days)" value={d.study.minutesLabel} />
              </div>
              <Btn variant="ghost" size="sm" className="mt-sm" onClick={() => go('study')}><TrendingUp size={14} /> Open Study Planner <ArrowRight size={14} /></Btn>
            </Card>
          )}

          {d.goals.total > 0 && (
            <Card title="Goals" sub="Progress and real upcoming dates.">
              <Progress value={d.goals.done} max={d.goals.total} />
              <p className="muted-sm mt-sm">{d.goals.done} of {d.goals.total} goal(s) completed.</p>
              {d.goals.upcoming.length > 0 && (
                <ul className="sim-list mt-sm">
                  {d.goals.upcoming.map((e) => (
                    <li key={e.key}>
                      {e.title} — {formatDate(e.date)} <Badge tone="warn">{relDays(e.date)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <Btn variant="ghost" size="sm" className="mt-sm" onClick={() => go('goals')}><Target size={14} /> Open Goals <ArrowRight size={14} /></Btn>
            </Card>
          )}

          {d.journal.total > 0 && (
            <Card title="Journal" sub="Your own notes stay yours.">
              <p className="muted-sm">{d.journal.total} journal entr{d.journal.total === 1 ? 'y' : 'ies'} recorded.</p>
              <Btn variant="ghost" size="sm" onClick={() => go('hair')}><Flower2 size={14} /> Open journal <ArrowRight size={14} /></Btn>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
