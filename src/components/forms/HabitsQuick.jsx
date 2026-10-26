// Quick "complete a habit" sheet for today's scheduled habits.
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, CheckRow, EmptyState } from '../ui.jsx'
import { Sprout } from '../icons.jsx'
import { act } from '../../lib/act-helper.js'
import { habitDoneOn, habitScheduledOn, habitTarget } from '../../lib/stats.js'
import { todayISO } from '../../lib/dates.js'

export default function HabitsQuick() {
  const store = useStore()
  const { closeModal, go } = useApp()
  const today = todayISO()
  const habits = store.state.habits.filter((h) => !h.archived && !h.paused && habitScheduledOn(h, today))

  if (!habits.length) {
    return (
      <div>
        <EmptyState icon={Sprout} title="No habits scheduled today" text="Create a habit to start tracking your daily and weekly goals." />
        <div className="form-actions">
          <span className="spacer" />
          <Btn
            variant="primary"
            onClick={() => {
              closeModal()
              go('habits')
            }}
          >
            Go to Habits
          </Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="stack-sm">
      {habits.map((h) => {
        const done = habitDoneOn(h, today)
        const target = habitTarget(h)
        const value = typeof h.checkins?.[today] === 'number' ? h.checkins[today] : done ? 1 : 0
        return (
          <div key={h.id} className="habit-quick-row">
            <span className={`habit-dot ${h.color}`} aria-hidden="true">
              {h.icon}
            </span>
            <span className="habit-quick-name">{h.name}</span>
            {target > 1 ? (
              <span className="row gap-sm">
                <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', h.id, today, -1)} aria-label={`Decrease ${h.name}`}>
                  −
                </button>
                <span className="habit-count">
                  {value}/{target}
                </span>
                <button type="button" className="btn-icon" onClick={() => act(store, 'incrementHabitCheckin', h.id, today, 1)} aria-label={`Increase ${h.name}`}>
                  ＋
                </button>
              </span>
            ) : (
              <CheckRow checked={done} onChange={() => act(store, 'setHabitCheckin', h.id, today, done ? null : true)} className="compact">
                <span className="sr-only">{h.name}</span>
              </CheckRow>
            )}
          </div>
        )
      })}
      <div className="form-actions">
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Done
        </Btn>
      </div>
    </div>
  )
}
