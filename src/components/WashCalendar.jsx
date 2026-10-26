// Wash calendar with month / week / agenda views. Uses symbols as well as
// colors, supports multiple records per date, and clearly distinguishes
// completed washes from the planned one.
import { useMemo, useState } from 'react'
import { Badge, Btn, Segmented } from './ui.jsx'
import { Droplets } from './icons.jsx'
import { addDays, addMonths, compareISO, formatDate, monthDays, monthMatrix, relDays, todayISO, weekDays } from '../lib/dates.js'
import { DAY_NAMES } from '../lib/model.js'

const VIEWS = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'agenda', label: 'Agenda' },
]

const washesByDate = (washes) => {
  const map = {}
  for (const w of washes) (map[w.date] = map[w.date] || []).push(w)
  return map
}

export default function WashCalendar({ washes, nextWashDate, onSelectDate }) {
  const [view, setView] = useState('month')
  const [cursor, setCursor] = useState(() => todayISO())
  const today = todayISO()
  const map = useMemo(() => washesByDate(washes), [washes])

  const cDate = useMemo(() => new Date(cursor + 'T00:00:00'), [cursor])
  const monthLabel = cDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const shift = (delta) => {
    if (view === 'month') {
      const d = new Date(cDate.getFullYear(), cDate.getMonth() + delta, 1)
      setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
    } else if (view === 'week') {
      setCursor(addDays(cursor, delta * 7))
    } else {
      setCursor(addDays(cursor, delta * 30))
    }
  }

  const monthCells = useMemo(() => monthMatrix(cDate.getFullYear(), cDate.getMonth()), [cDate])
  const week = useMemo(() => weekDays(cursor), [cursor])

  return (
    <section className="card wash-cal">
      <header className="cal-toolbar">
        <div className="cal-nav">
          <button type="button" className="btn-icon" onClick={() => shift(-1)} aria-label={view === 'month' ? 'Previous month' : 'Previous period'}>‹</button>
          <span className="cal-month">
            {view === 'month'
              ? monthLabel
              : view === 'week'
                ? `${formatDate(week[0], 'short')} – ${formatDate(week[6], 'short')}`
                : `From ${formatDate(cursor, 'short')}`}
          </span>
          <button type="button" className="btn-icon" onClick={() => shift(1)} aria-label={view === 'month' ? 'Next month' : 'Next period'}>›</button>
        </div>
        <div className="cal-tools">
          <Btn variant="ghost" size="sm" onClick={() => setCursor(today)}>
            Today
          </Btn>
          <Segmented options={VIEWS} value={view} onChange={setView} ariaLabel="Calendar view" />
        </div>
      </header>

      {view === 'month' && (
        <>
          <div className="cal-grid cal-weekdays" aria-hidden="true">
            {DAY_NAMES.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="cal-grid">
            {monthCells.map((iso, i) => {
              if (!iso) return <span key={`b${i}`} className="cal-cell cal-blank" />
              const dayWashes = map[iso] || []
              const count = dayWashes.length
              const isToday = iso === today
              const isPlanned = iso === nextWashDate && count === 0
              return (
                <button
                  key={iso}
                  type="button"
                  className={`cal-cell ${isToday ? 'is-today' : ''} ${isPlanned ? 'is-planned' : ''} ${count ? 'has-wash' : ''}`}
                  onClick={() => onSelectDate(iso)}
                  aria-label={`${iso}${count ? ` — ${count} wash record(s)` : ''}${isPlanned ? ' — planned wash' : ''}`}
                >
                  <span className="cal-daynum">{Number(iso.slice(8, 10))}</span>
                  <span className="cal-symbols">
                    {count > 0 && <span className="sym-wash" aria-hidden="true"><Droplets size={13} /></span>}
                    {count > 1 && <span className="sym-multi">{count}×</span>}
                    {isPlanned && <span className="sym-planned" aria-hidden="true">○</span>}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="cal-legend">
            <span><i className="lg-dot wash" /> <Droplets size={13} style={{ verticalAlign: '-2px' }} /> Wash logged</span>
            <span><i className="lg-dot planned" /> ○ Planned</span>
            <span><i className="lg-dot today" /> Today</span>
            <span><i className="lg-txt">2×</i> Multiple records</span>
          </div>
        </>
      )}

      {view === 'week' && (
        <div className="week-list">
          {week.map((iso) => {
            const dayWashes = map[iso] || []
            const isToday = iso === today
            const isPlanned = iso === nextWashDate && dayWashes.length === 0
            return (
              <div key={iso} className={`week-day-row ${isToday ? 'is-today' : ''}`}>
                <div className="week-day-head">
                  <span className="week-day-name">{formatDate(iso, 'weekday')}</span>
                  <span className="week-day-date">{formatDate(iso, 'short')}</span>
                </div>
                <div className="week-day-body">
                  {dayWashes.length === 0 && !isPlanned && <span className="muted-sm">—</span>}
                  {dayWashes.map((w) => (
                    <button key={w.id} type="button" className="pill-btn wash" onClick={() => onSelectDate(iso)}>
                      <Droplets size={13} style={{ verticalAlign: '-2px' }} /> {w.time ? `${w.time} · ` : ''}{w.scalpType || 'Wash'}
                    </button>
                  ))}
                  {isPlanned && <span className="pill-btn planned">○ Planned wash</span>}
                </div>
                <button type="button" className="btn-mini" onClick={() => onSelectDate(iso)}>
                  {dayWashes.length ? 'Open' : '＋'}
                </button>
              </div>
            )
          })}
        </div>
      )}

      {view === 'agenda' && (
        <div className="agenda-list">
          {Array.from({ length: 30 }, (_, i) => addDays(cursor, i)).map((iso) => {
            const dayWashes = map[iso] || []
            const isPlanned = iso === nextWashDate && dayWashes.length === 0
            if (!dayWashes.length && !isPlanned) return null
            return (
              <button key={iso} type="button" className="agenda-row" onClick={() => onSelectDate(iso)}>
                <span className="agenda-date">
                  <strong>{formatDate(iso, 'short')}</strong>
                  <span className="muted-sm">{relDays(iso)}</span>
                </span>
                <span className="agenda-body">
                  {dayWashes.length > 0 && <Badge><Droplets size={13} /> {dayWashes.length} record{dayWashes.length > 1 ? 's' : ''}</Badge>}
                  {isPlanned && <Badge tone="warn">○ Planned</Badge>}
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            )
          })}
          <p className="hint">Showing 30 days from {formatDate(cursor, 'short')}. Tap any row for details.</p>
        </div>
      )}

      <p className="hint">Tap any date to view, add, edit or delete wash records for that day.</p>
    </section>
  )
}
