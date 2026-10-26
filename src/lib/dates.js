// Pure date helpers. Dates are local-time 'YYYY-MM-DD' strings; times are 'HH:MM'.
// Everything here is unit-tested in tests/dates.test.mjs.

export function toISO(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayISO() {
  return toISO(new Date())
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isValidISO(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const d = parseISO(iso)
  return !Number.isNaN(d.getTime()) && toISO(d) === iso
}

export function compareISO(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

export function addDays(iso, n) {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

// Whole-day difference. Uses local midnights, so DST transitions round correctly.
export function daysBetween(fromISO, toISODate) {
  return Math.round((parseISO(toISODate) - parseISO(fromISO)) / 86400000)
}

export function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate()
}

// Month arithmetic with day clamping (Jan 31 + 1 month -> Feb 28/29).
export function addMonths(iso, n) {
  const d = parseISO(iso)
  const day = d.getDate()
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const dim = daysInMonth(target.getFullYear(), target.getMonth())
  target.setDate(Math.min(day, dim))
  return toISO(target)
}

export function startOfWeekISO(iso) {
  const d = parseISO(iso)
  d.setDate(d.getDate() - d.getDay()) // Sunday start, matches the calendar UI
  return toISO(d)
}

export function weekDays(iso) {
  const s = startOfWeekISO(iso)
  return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}

export function monthDays(year, monthIndex) {
  const dim = daysInMonth(year, monthIndex)
  return Array.from({ length: dim }, (_, i) => toISO(new Date(year, monthIndex, i + 1)))
}

// Grid cells for a month view: leading/trailing blanks are null.
export function monthMatrix(year, monthIndex) {
  const first = new Date(year, monthIndex, 1)
  const startPad = first.getDay()
  const days = monthDays(year, monthIndex)
  const cells = []
  for (let i = 0; i < startPad; i++) cells.push(null)
  for (const d of days) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export function formatDate(iso, style = 'medium') {
  if (!iso) return '—'
  const d = parseISO(iso)
  if (style === 'short') return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  if (style === 'long')
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  if (style === 'weekday') return d.toLocaleDateString(undefined, { weekday: 'long' })
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function relDays(iso) {
  const diff = daysBetween(iso, todayISO())
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  if (diff > 0) return `${diff} days ago`
  if (diff === -1) return 'tomorrow'
  return `in ${Math.abs(diff)} days`
}

// 'HH:MM' -> localized time string (respects the user's locale).
export function formatTime(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(2000, 0, 1, h, m)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function nowHHMM() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function minutesBetweenHHMM(a, b) {
  const [ah, am] = a.split(':').map(Number)
  const [bh, bm] = b.split(':').map(Number)
  return bh * 60 + bm - (ah * 60 + am)
}
