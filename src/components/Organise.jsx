// Organise: one view of everything already planned. It never creates its own
// data — every row is a real record and every edit opens the existing form.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { todayISO, formatDate, compareISO } from '../lib/dates.js'
import { habitStreak } from '../lib/stats.js'
import { Btn, Card, EmptyState, Tabs } from './ui.jsx'
import { BookOpen, Check, CheckSquare, Icon, Pencil, Repeat, Target } from './icons.jsx'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'habits', label: 'Habits' },
  { id: 'study', label: 'Study' },
  { id: 'goals', label: 'Goals' },
]

export default function Organise() {
  const store = useStore()
  const { openModal } = useApp()
  const [filter, setFilter] = useState('all')
  const s = store.state
  const iso = todayISO()

  const tasks = s.tasks || []
  const habits = (s.habits || []).filter((h) => !h.archived)
  const items = s.study?.items || []
  const goals = s.goals || []
  const counts = { all: tasks.length + habits.length + items.length + goals.length,
    tasks: tasks.length, habits: habits.length, study: items.length, goals: goals.length }

  const rows = []
  if (filter === 'all' || filter === 'tasks') {
    for (const t of tasks) rows.push({ key: `t:${t.id}`, kind: 'task', item: t,
      title: t.title || 'Untitled task',
      meta: t.date ? formatDate(t.date) : 'No date',
      done: !!t.done,
      action: () => act(store, 'toggleTaskDone', t.id, iso),
      edit: () => openModal('task', { task: t }) })
  }
  if (filter === 'all' || filter === 'habits') {
    for (const h of habits) rows.push({ key: `h:${h.id}`, kind: 'habit', item: h,
      title: h.title || 'Untitled habit',
      meta: `${habitStreak(h, iso)} day streak`,
      done: false,
      edit: () => openModal('habit', { habit: h }) })
  }
  if (filter === 'all' || filter === 'study') {
    for (const i of items) rows.push({ key: `s:${i.id}`, kind: 'study', item: i,
      title: i.title || 'Untitled study item',
      meta: i.dueDate ? `Due ${formatDate(i.dueDate)}${compareISO(i.dueDate, iso) < 0 ? ' (overdue)' : ''}` : 'No due date',
      done: !!i.done,
      action: () => act(store, 'toggleStudyItem', i.id),
      edit: () => openModal('studyItem', { item: i }) })
  }
  if (filter === 'all' || filter === 'goals') {
    for (const g of goals) rows.push({ key: `g:${g.id}`, kind: 'goal', item: g,
      title: g.title || 'Untitled goal',
      meta: g.targetDate ? `Target ${formatDate(g.targetDate)}` : 'No target date',
      done: !!g.done,
      edit: () => openModal('goal', { goal: g }) })
  }
  rows.sort((a, b) => (a.meta < b.meta ? -1 : a.meta > b.meta ? 1 : 0))

  const kindIcon = { task: CheckSquare, habit: Repeat, study: BookOpen, goal: Target }

  return (
    <div className="stack">
      <Card title="Organise" sub="Tasks, habits, study and goals — everything you've planned, together.">
        <div className="row gap wrap">
          <Btn variant="primary" size="sm" onClick={() => openModal('task')}><Icon icon={CheckSquare} size={15} /> Add task</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('habit')}><Icon icon={Repeat} size={15} /> New habit</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('studyItem')}><Icon icon={BookOpen} size={15} /> Add study item</Btn>
          <Btn variant="soft" size="sm" onClick={() => openModal('goal')}><Icon icon={Target} size={15} /> New goal</Btn>
        </div>
        <div className="mt-sm"><Tabs tabs={FILTERS} value={filter} onChange={setFilter} /></div>
      </Card>

      <Card title={`${counts[filter]} item${counts[filter] === 1 ? '' : 's'}`}>
        {rows.length ? (
          <div className="org-list">
            {rows.map((r) => (
              <div key={r.key} className={`org-row ${r.done ? 'is-done' : ''}`}>
                {r.action ? (
                  <button
                    type="button"
                    className={`org-check ${r.done ? 'on' : ''}`}
                    onClick={r.action}
                    aria-label={r.done ? `Mark ${r.title} not done` : `Mark ${r.title} done`}
                  >
                    {r.done && <Icon icon={Check} size={15} />}
                  </button>
                ) : (
                  <span className="org-kind" aria-hidden="true"><Icon icon={kindIcon[r.kind]} size={17} /></span>
                )}
                <span className="org-main">
                  <strong>{r.title}</strong>
                  <span className="muted-sm">{r.meta}</span>
                </span>
                <Btn variant="ghost" size="sm" onClick={r.edit}>
                  <Icon icon={Pencil} size={14} /> Edit
                </Btn>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing here yet" text="Use the buttons above to add something, or choose another filter." />
        )}
      </Card>
    </div>
  )
}
