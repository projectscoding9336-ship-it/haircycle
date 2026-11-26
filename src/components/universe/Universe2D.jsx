// The complete, always-available 2D universe: eight real destinations with the
// same selection behaviour as the 3D portals. Keyboard and screen-reader first.
import { universeLinks } from '../../lib/universe.js'
import {
  BookOpen, CalendarDays, Droplets, FileText, Home, Icon, PieChart, Repeat, Sparkles,
} from '../icons.jsx'

const ICONS = {
  personal: Home,
  knowledge: BookOpen,
  wellness: Droplets,
  productivity: Repeat,
  finance: PieChart,
  memory: FileText,
  ai: Sparkles,
  time: CalendarDays,
}

export default function Universe2D({ selected, onSelect }) {
  return (
    <div className="universe-2d" role="group" aria-label="Universe destinations">
      {universeLinks().map((d) => (
        <button
          key={d.id}
          type="button"
          className={`universe-2d-card ${d.tone} ${selected === d.id ? 'on' : ''}`}
          onClick={() => onSelect(d.id)}
          aria-pressed={selected === d.id}
          aria-label={`Select ${d.label}: ${d.hint}`}
        >
          <span className="universe-2d-icon" aria-hidden="true"><Icon icon={ICONS[d.id]} size={22} /></span>
          <span>
            <strong>{d.label}</strong>
            <span className="universe-2d-hint">{d.hint}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
