// The calm, always-working 2D map of LifeOS. It is not a "downgrade": every
// island is a real button that opens its destination, keyboard and screen
// reader included. Used on its own or below the optional 3D scene.
import { useApp } from '../appctx.js'
import { worldLinks } from '../lib/world.js'
import { ClipboardList, Droplets, Home, Icon, Sparkles, TrendingUp, User } from './icons.jsx'

const ICONS = {
  today: Home,
  explore: Droplets,
  organise: ClipboardList,
  ai: Sparkles,
  insights: TrendingUp,
  profile: User,
}

export default function World2D({ compact = false }) {
  const { go } = useApp()
  return (
    <div className={`world-grid ${compact ? 'world-grid-compact' : ''}`} role="group" aria-label="LifeOS destinations">
      {worldLinks().map((island) => (
        <button
          key={island.id}
          type="button"
          className={`world-card ${island.tone}`}
          onClick={() => go(island.route)}
          aria-label={`Open ${island.label}: ${island.hint}`}
        >
          <span className="world-card-icon" aria-hidden="true"><Icon icon={ICONS[island.id]} size={compact ? 20 : 26} /></span>
          <span className="world-card-text">
            <strong>{island.label}</strong>
            {!compact && <span className="muted-sm">{island.hint}</span>}
          </span>
        </button>
      ))}
    </div>
  )
}
