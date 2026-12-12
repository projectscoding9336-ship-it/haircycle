// Study planner: items/subjects/deadlines, subtask breakdown, focus timer,
// session history and honest time summaries.
import { useEffect, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, Chip, EmptyState, Field, Menu, MenuItem, Modal, ProgressRing, Segmented, Stepper, Tabs, TextArea, TextInput, useUI } from './ui.jsx'
import { ArtStudy } from './Art.jsx'
import { AlertTriangle, ArrowRight, BookOpen, Layers, Plus, Repeat, Sparkles, Timer as TimerIcon, X } from './icons.jsx'
import { ArtStudent } from './Art.jsx'
import Timer from './Timer.jsx'
import { act } from '../lib/act-helper.js'
import { playCompletionTone } from '../lib/sound.js'
import { HABIT_COLORS, PRIORITIES, STUDY_TYPES } from '../lib/model.js'
import { addDays, formatDate, formatTime, relDays, todayISO } from '../lib/dates.js'
import { formatMinutes, studyMinutes, studyOverdue } from '../lib/stats.js'
import { studyDailyGoal, studyProgressSeries, studySubjectTotals, studyWeekMinutes } from '../lib/subjects.js'

const TABS = [
  { id: 'home', label: 'Home' },
  { id: 'plan', label: 'Plan' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'timer', label: 'Focus timer' },
  { id: 'progress', label: 'Progress' },
  { id: 'history', label: 'History' },
]

function StudyHome({ onTab }) {
  const store = useStore()
  const { go } = useApp()
  const today = todayISO()
  const name = (store.state.settings.displayName || 'friend').trim()
  const goal = studyDailyGoal(store.state)
  const todayMin = studyMinutes(store.state, today, today)
  const items = store.state.study.items || []
  const doneToday = items.filter((i) => i.done && i.dueDate === today).length
  const dueToday = items.filter((i) => !i.done && i.dueDate === today).length
  const subjects = store.state.study.subjects || []
  const week = studyProgressSeries(store.state, today)
  const maxMin = Math.max(1, ...week.map((d) => d.minutes))

  return (
    <div className="stack">
      <Card className="subject-home subject-study">
        <div className="subject-home-head">
          <span className="anim-float"><ArtStudent size={120} /></span>
          <div>
            <h2 className="subject-greeting">Ready to study, {name}?</h2>
            <p className="muted-sm">Small sessions count. Your progress comes only from what you actually logged.</p>
          </div>
        </div>
        <div className="mini-stat-row mt-sm">
          <div className="mini-stat"><span className="stat-label">Daily goal</span><strong>{formatMinutes(goal)}</strong></div>
          <div className="mini-stat"><span className="stat-label">Today</span><strong>{formatMinutes(todayMin)}</strong></div>
          <div className="mini-stat"><span className="stat-label">Due today</span><strong>{dueToday}</strong></div>
          <div className="mini-stat"><span className="stat-label">Done today</span><strong>{doneToday}</strong></div>
        </div>
        <div className="subject-bars mt-sm" aria-label="Study minutes over the last 7 days">
          {week.map((d) => (
            <div key={d.date} className="subject-bar-wrap" title={`${d.label}: ${formatMinutes(d.minutes)}`}>
              <span className="subject-bar" style={{ height: `${Math.max(4, (d.minutes / maxMin) * 60)}px` }} />
              <span className="subject-bar-label">{d.label.slice(0, 3)}</span>
            </div>
          ))}
        </div>
        <div className="row gap wrap mt-sm">
          <Btn variant="soft" size="sm" onClick={() => onTab('timer')}><TimerIcon size={14} /> Start focus <ArrowRight size={14} /></Btn>
          <Btn variant="ghost" size="sm" onClick={() => onTab('plan')}>Weekly planner</Btn>
          <Btn variant="ghost" size="sm" onClick={() => onTab('progress')}>My progress</Btn>
        </div>
      </Card>

      <Card title="Subjects" sub="Jump straight into a subject.">
        {subjects.length ? (
          <div className="row gap wrap">
            {subjects.map((sub) => (
              <button key={sub.id} type="button" className="subject-chip" onClick={() => onTab('plan')}>
                <i className={`subject-dot ${sub.color || 'lavender'}`} aria-hidden="true" /> {sub.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted-sm">No subjects yet. Add one in the Subjects tab.</p>
        )}
      </Card>
    </div>
  )
}

function StudyProgress() {
  const store = useStore()
  const today = todayISO()
  const week = studyProgressSeries(store.state, today)
  const totals = studySubjectTotals(store.state, addDays(today, -6), today)
  const maxMin = Math.max(1, ...week.map((d) => d.minutes))
  const items = store.state.study.items || []

  return (
    <div className="stack">
      <Card title="Study progress" sub="Real minutes from saved sessions, and tasks you marked done.">
        <div className="progress-main">
          <ProgressRing value={items.filter((i) => i.done).length} max={Math.max(1, items.length)} />
          <div className="progress-main-text mini-stat-row">
            <div className="mini-stat"><span className="stat-label">Last 7 days</span><strong>{formatMinutes(studyWeekMinutes(store.state, today))}</strong></div>
            <div className="mini-stat"><span className="stat-label">Sessions</span><strong>{week.reduce((n, d) => n + d.sessions, 0)}</strong></div>
            <div className="mini-stat"><span className="stat-label">Items done</span><strong>{items.filter((i) => i.done).length}/{items.length}</strong></div>
          </div>
        </div>
        <div className="subject-bars mt-sm" aria-label="Study minutes per day">
          {week.map((d) => (
            <div key={d.date} className="subject-bar-wrap" title={`${d.label}: ${formatMinutes(d.minutes)}`}>
              <span className="subject-bar" style={{ height: `${Math.max(4, (d.minutes / maxMin) * 60)}px` }} />
              <span className="subject-bar-label">{d.label.slice(0, 3)}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card title="By subject" sub="Only sessions you assigned to a subject are listed here.">
        {totals.length ? (
          <div className="stack-sm">
            {totals.map((s) => (
              <div key={s.id} className="row-between wrap gap">
                <strong className="row gap-sm"><BookOpen size={15} /> {s.name}</strong>
                <span className="muted-sm">{formatMinutes(s.minutes)} · {s.sessions} session(s)</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted-sm">Add subjects and assign sessions to see a breakdown.</p>
        )}
      </Card>
    </div>
  )
}

function SubjectDot({ subject }) {
  if (!subject) return null
  return <i className={`subject-dot ${subject.color || 'lavender'}`} title={subject.name} aria-hidden="true" />
}

function ItemRow({ item, subject, onCelebrate }) {
  const store = useStore()
  const { openModal } = useApp()
  const { confirm, toast } = useUI()
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState('')
  const [justDone, setJustDone] = useState(false)
  const doneSubs = (item.subtasks || []).filter((s) => s.done).length

  useEffect(() => {
    if (!justDone) return undefined
    const id = setTimeout(() => setJustDone(false), 900)
    return () => clearTimeout(id)
  }, [justDone])

  const toggleDone = () => {
    if (!item.done) {
      setJustDone(true)
      onCelebrate?.(item.id)
      playCompletionTone(store.state.settings.soundEnabled)
    }
    act(store, 'toggleStudyItem', item.id)
  }

  const remove = async () => {
    const ok = await confirm({ title: `Delete “${item.title}”?`, body: 'Logged sessions are kept.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteStudyItem', item.id)
    toast('Study item deleted')
  }

  const reschedule = () => {
    const base = item.dueDate || todayISO()
    act(store, 'updateStudyItem', { ...item, dueDate: addDays(base, 1) })
    toast(`Rescheduled to ${formatDate(addDays(base, 1))}`)
  }

  return (
    <li className={`list-row study-row ${item.done ? 'dim' : ''}`}>
      <div className="list-main as-div">
        <div className="study-head">
          <CheckRow checked={item.done} onChange={toggleDone} className="compact">
            <span className={item.done ? 'strike' : ''}>
              <SubjectDot subject={subject} /> {item.title}
            </span>
          </CheckRow>
          {justDone && <span className="celebration anim-pop" aria-hidden="true"><Sparkles size={13} /> Nice</span>}
          <span className="row gap-sm">
            <Badge tone={item.priority === 'high' ? 'danger' : item.priority === 'low' ? 'soft' : 'warn'}>{item.priority}</Badge>
            <Menu ariaLabel={`Actions for ${item.title}`}>
              <MenuItem onClick={() => openModal('studyItem', { item })}>Edit</MenuItem>
              <MenuItem onClick={reschedule}>Reschedule +1 day</MenuItem>
              <MenuItem onClick={() => setOpen((o) => !o)}>{open ? 'Hide breakdown' : 'Break into subtasks'}</MenuItem>
              <MenuItem danger onClick={remove}>Delete</MenuItem>
            </Menu>
          </span>
        </div>
        <div className="study-meta muted-sm">
          {subject?.name && <span>{subject.name}</span>}
          <span>{STUDY_TYPES.find((t) => t.id === item.type)?.label || item.type}</span>
          {item.chapter && <span>{item.chapter}</span>}
          {item.topic && <span>{item.topic}</span>}
          {item.dueDate && <span className={item.dueDate < todayISO() && !item.done ? 'overdue-text' : ''}>{relDays(item.dueDate)}</span>}
          {item.estMinutes ? <span>≈{item.estMinutes} min</span> : null}
          {item.recurrence ? <span className="row gap-sm"><Repeat size={13} /> weekly</span> : null}
        </div>
        {item.notes && <p className="muted-sm">{item.notes}</p>}
        {open && (
          <div className="subtasks">
            {(item.subtasks || []).map((s) => (
              <div key={s.id} className="subtask-row">
                <CheckRow checked={s.done} onChange={() => act(store, 'toggleSubtask', item.id, s.id)} className="compact">
                  <span className={s.done ? 'strike' : ''}>{s.title}</span>
                </CheckRow>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={`Delete subtask ${s.title}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: `Delete subtask “${s.title}”?`,
                      body: 'The parent task and its other subtasks stay.',
                      confirmLabel: 'Delete',
                      danger: true,
                    })
                    if (!ok) return
                    act(store, 'deleteSubtask', item.id, s.id)
                    toast('Subtask deleted')
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            <div className="row gap-sm">
              <TextInput value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Smaller task, e.g. read pages 40–55" aria-label="New subtask" />
              <Btn
                variant="soft"
                size="sm"
                onClick={() => {
                  if (!sub.trim()) return
                  act(store, 'addSubtask', item.id, sub.trim())
                  setSub('')
                }}
              >
                Add
              </Btn>
            </div>
            {doneSubs === (item.subtasks || []).length && doneSubs > 0 && <Badge tone="done">All subtasks done ✓</Badge>}
          </div>
        )}
      </div>
    </li>
  )
}

function PlanTab() {
  const store = useStore()
  const { openModal } = useApp()
  const [showDone, setShowDone] = useState(false)
  const [celebrateId, setCelebrateId] = useState(null)
  useEffect(() => {
    if (!celebrateId) return undefined
    const id = setTimeout(() => setCelebrateId(null), 900)
    return () => clearTimeout(id)
  }, [celebrateId])
  const today = todayISO()
  const items = store.state.study.items
  const subjects = store.state.study.subjects
  const subj = (id) => subjects.find((s) => s.id === id)

  const active = items.filter((i) => !i.done)
  const done = items.filter((i) => i.done)
  const overdue = active.filter((i) => i.dueDate && i.dueDate < today).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const rest = active.filter((i) => !overdue.includes(i))
  const group = (label, list) =>
    list.length ? (
      <section key={label} className="study-group">
        <h3 className="group-title">{label}</h3>
        <ul className="list">
          {list.map((i) => (
            <ItemRow key={i.id} item={i} subject={subj(i.subjectId)} onCelebrate={setCelebrateId} />
          ))}
        </ul>
      </section>
    ) : null

  const due = (i) => i.dueDate || ''
  return (
    <div className="stack">
      <div className="row-between wrap">
        <p className="muted-sm">
          {items.length === 0 ? 'Plan chapters, assignments, revision and exams — then break them down.' : `${active.length} active item(s), ${done.length} completed`}
          {celebrateId && <span className="celebration anim-pop" aria-hidden="true"><Sparkles size={13} /> Nice</span>}
        </p>
        <Btn variant="primary" size="sm" onClick={() => openModal('studyItem')}><Plus size={15} /> Add study item</Btn>
      </div>
      {items.length === 0 && (
        <EmptyState art={<ArtStudy />} title="Your study plan is empty" text="Add subjects and items, or start a focus session to log study time.">
          <Btn variant="primary" onClick={() => openModal('studyItem')}>Add your first item</Btn>
        </EmptyState>
      )}
      {group('Overdue', overdue)}
      {group('Today', rest.filter((i) => due(i) === today))}
      {group('Tomorrow', rest.filter((i) => due(i) === addDays(today, 1)))}
      {group('This week', rest.filter((i) => due(i) > addDays(today, 1) && due(i) <= addDays(today, 7)))}
      {group('Later', rest.filter((i) => due(i) > addDays(today, 7)))}
      {group('No date', rest.filter((i) => !due(i)))}
      {done.length > 0 && (
        <div>
          <Chip on={showDone} onClick={() => setShowDone((s) => !s)}>
            {showDone ? 'Hide completed' : `Show completed (${done.length})`}
          </Chip>
          {showDone && <ul className="list mt-sm">{done.slice(0, 30).map((i) => <ItemRow key={i.id} item={i} subject={subj(i.subjectId)} />)}</ul>}
        </div>
      )}
    </div>
  )
}

function SubjectModal({ subject, onClose }) {
  const store = useStore()
  const { toast } = useUI()
  const [name, setName] = useState(subject?.name || '')
  const [color, setColor] = useState(subject?.color || 'lavender')

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) {
      toast('Please name the subject.', { tone: 'error' })
      return
    }
    if (subject) act(store, 'updateSubject', { id: subject.id, name: name.trim(), color })
    else act(store, 'addSubject', { name: name.trim(), color })
    toast(subject ? 'Subject updated' : 'Subject added')
    onClose()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Subject name">
        <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Biology, Maths…" required />
      </Field>
      <Field label="Color">
        <div className="chips">
          {HABIT_COLORS.map((c) => (
            <button key={c} type="button" className={`color-dot ${c} ${color === c ? 'on' : ''}`} onClick={() => setColor(c)} aria-label={`Color ${c}`} />
          ))}
        </div>
      </Field>
      <div className="form-actions">
        <span className="spacer" />
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary">{subject ? 'Save' : 'Add subject'}</Btn>
      </div>
    </form>
  )
}

function SubjectsTab() {
  const store = useStore()
  const { confirm, toast } = useUI()
  const [modal, setModal] = useState(null)
  const subjects = store.state.study.subjects
  const items = store.state.study.items
  const sessions = store.state.study.sessions

  const remove = async (s) => {
    const ok = await confirm({
      title: `Delete “${s.name}”?`,
      body: 'Items and sessions are kept but will lose their subject label.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteSubject', s.id)
    toast('Subject deleted')
  }

  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted-sm">{subjects.length} subject(s)</p>
        <Btn variant="primary" size="sm" onClick={() => setModal({})}>＋ Add subject</Btn>
      </div>
      {subjects.length === 0 ? (
        <EmptyState icon={Layers} title="No subjects yet" text="Subjects group your items and color-code them in lists." />
      ) : (
        <ul className="list">
          {subjects.map((s) => {
            const itemCount = items.filter((i) => i.subjectId === s.id && !i.done).length
            const subjMins = sessions.filter((x) => x.subjectId === s.id).reduce((n, x) => n + (x.minutes || 0), 0)
            return (
              <li key={s.id} className="list-row">
                <div className="list-main as-div">
                  <span className="record-head">
                    <SubjectDot subject={s} />
                    <strong>{s.name}</strong>
                    <Badge tone="soft">{itemCount} active item(s)</Badge>
                    <Badge tone="soft">{formatMinutes(subjMins)} logged</Badge>
                  </span>
                </div>
                <Menu ariaLabel={`Actions for ${s.name}`}>
                  <MenuItem onClick={() => setModal({ subject: s })}>Edit</MenuItem>
                  <MenuItem danger onClick={() => remove(s)}>Delete</MenuItem>
                </Menu>
              </li>
            )
          })}
        </ul>
      )}
      {modal && (
        <Modal title={modal.subject ? 'Edit subject' : 'Add subject'} onClose={() => setModal(null)}>
          <SubjectModal subject={modal.subject} onClose={() => setModal(null)} />
        </Modal>
      )}
    </div>
  )
}

function TimerTab() {
  const store = useStore()
  const today = todayISO()
  const mins = studyMinutes(store.state, today, today)
  const sessions = store.state.study.sessions.filter((s) => s.date === today)

  return (
    <div className="stack">
      <Card title="Focus session" sub={`Logged today: ${formatMinutes(mins)} across ${sessions.length} session(s)`}>
        <Timer />
        <p className="hint">The timer keeps running while you browse other sections, and survives a page reload. Sessions under 1 minute are not logged.</p>
      </Card>
      <Card title="Today's plan">
        {store.state.study.items.filter((i) => !i.done && i.dueDate === today).length === 0 ? (
          <p className="muted-sm">Nothing due today.</p>
        ) : (
          <ul className="list">
            {store.state.study.items
              .filter((i) => !i.done && i.dueDate === today)
              .map((i) => (
                <li key={i.id} className="list-row">
                  <CheckRow checked={i.done} onChange={() => act(store, 'toggleStudyItem', i.id)}>
                    {i.title}
                  </CheckRow>
                </li>
              ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function HistoryTab() {
  const store = useStore()
  const { confirm, toast } = useUI()
  const { openModal } = useApp()
  const today = todayISO()
  const sessions = store.state.study.sessions
  const subjects = store.state.study.subjects
  const subjName = (id) => subjects.find((s) => s.id === id)?.name || 'No subject'

  const totals = {
    today: studyMinutes(store.state, today, today),
    week: studyMinutes(store.state, addDays(today, -6), today),
    month: studyMinutes(store.state, addDays(today, -29), today),
  }

  const perSubject = subjects
    .map((s) => ({
      s,
      mins: sessions.filter((x) => x.subjectId === s.id && x.date >= addDays(today, -29)).reduce((n, x) => n + (x.minutes || 0), 0),
    }))
    .filter((x) => x.mins > 0)
    .sort((a, b) => b.mins - a.mins)
  const maxMins = Math.max(1, ...perSubject.map((x) => x.mins))

  const remove = async (sess) => {
    const ok = await confirm({ title: 'Delete this session?', body: 'The time will no longer count in summaries.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    act(store, 'deleteSession', sess.id)
    toast('Session deleted')
  }

  return (
    <div className="stack">
      <div className="stat-strip">
        <div className="mini-stat"><span className="stat-label">Today</span><strong>{formatMinutes(totals.today)}</strong></div>
        <div className="mini-stat"><span className="stat-label">Last 7 days</span><strong>{formatMinutes(totals.week)}</strong></div>
        <div className="mini-stat"><span className="stat-label">Last 30 days</span><strong>{formatMinutes(totals.month)}</strong></div>
      </div>

      {perSubject.length > 0 && (
        <Card title="By subject (30 days)">
          <div className="stack-sm">
            {perSubject.map(({ s, mins }) => (
              <div key={s.id} className="bar-row">
                <span className="row gap-sm"><SubjectDot subject={s} /> {s.name}</span>
                <span className="bar-wrap"><span className={`bar bar-${s.color || 'lavender'}`} style={{ width: `${(mins / maxMins) * 100}%` }} /></span>
                <span className="muted-sm">{formatMinutes(mins)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Session history" sub={sessions.length ? `Latest ${Math.min(50, sessions.length)} of ${sessions.length}` : null}>
        {sessions.length === 0 ? (
          <p className="muted-sm">No sessions logged yet. Start the focus timer to record study time.</p>
        ) : (
          <ul className="list">
            {sessions.slice(0, 50).map((s) => (
              <li key={s.id} className="list-row">
                <button
                  type="button"
                  className="list-main"
                  onClick={() => openModal('session', { session: s })}
                  aria-label={`Edit session ${formatDate(s.date, 'short')}`}
                >
                  <span className="record-head">
                    <strong>{formatDate(s.date, 'short')}</strong>
                    {s.start && <span className="muted-sm">{formatTime(s.start)}</span>}
                    <Badge tone="soft">{formatMinutes(s.minutes)}</Badge>
                    <span className="muted-sm">{subjName(s.subjectId)}</span>
                  </span>
                  {s.note && <span className="muted-sm ellipsis">{s.note}</span>}
                </button>
                <button type="button" className="btn-icon" onClick={() => remove(s)} aria-label="Delete session"><X size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default function Study() {
  const store = useStore()
  const { openModal } = useApp()
  const [tab, setTab] = useState('home')
  const overdue = studyOverdue(store.state, todayISO())

  return (
    <div className="page subject-study-page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Study Planner</h1>
          <p className="page-sub row gap-sm">
            {overdue.length > 0 ? (
              <>
                <AlertTriangle size={14} style={{ verticalAlign: '-2px', color: 'var(--danger)' }} />
                {overdue.length} overdue item(s) — reschedule without guilt.
              </>
            ) : (
              'Plan, focus and track your study time honestly.'
            )}
          </p>
        </div>
        <Btn variant="primary" onClick={() => openModal('studyItem')}><Plus size={16} /> Add item</Btn>
      </header>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'home' && <StudyHome onTab={setTab} />}
      {tab === 'progress' && <StudyProgress />}
      {tab === 'plan' && <PlanTab />}
      {tab === 'subjects' && <SubjectsTab />}
      {tab === 'timer' && <TimerTab />}
      {tab === 'history' && <HistoryTab />}
    </div>
  )
}
