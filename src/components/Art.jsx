// Custom inline SVG illustrations — soft, pastel, palette-aware.
// Inline (not <img>) so they can never fail to load, cost zero network, and
// inherit the active theme. Used sparingly: empty states, onboarding, the
// assistant's first contact. Decorative — always aria-hidden.
import { Sparkles } from './icons.jsx'

const frame = (children) => (
  <svg viewBox="0 0 160 110" width="160" height="110" role="img" aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
    {children}
  </svg>
)

/** Growth / habits & goals empty state. */
export function ArtSprout({ size = 160 }) {
  return (
    <svg viewBox="0 0 160 110" width={size} height={(size * 110) / 160} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <ellipse cx="80" cy="96" rx="46" ry="8" fill="var(--accent-softer)" />
      <path d="M64 96 Q66 74 80 70 Q94 74 96 96 Z" fill="var(--blush)" stroke="var(--rose)" strokeWidth="1.5" />
      <path d="M80 72 L80 44" stroke="var(--sage)" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M80 56 Q64 52 60 38 Q76 38 80 56 Z" fill="var(--sage)" opacity="0.85" />
      <path d="M80 48 Q96 44 100 30 Q84 30 80 48 Z" fill="var(--sage)" opacity="0.65" />
      <circle cx="116" cy="26" r="4" fill="var(--gold)" opacity="0.7" />
      <circle cx="44" cy="34" r="3" fill="var(--rose)" opacity="0.7" />
      <circle cx="128" cy="58" r="2.5" fill="var(--accent)" opacity="0.55" />
    </svg>
  )
}

/** Calendar / schedule empty state. */
export function ArtCalendar({ size = 160 }) {
  return (
    <svg viewBox="0 0 160 110" width={size} height={(size * 110) / 160} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <rect x="38" y="22" width="84" height="70" rx="12" fill="var(--card)" stroke="var(--line)" strokeWidth="2" />
      <rect x="38" y="22" width="84" height="18" rx="9" fill="var(--accent-soft)" />
      <circle cx="58" cy="18" r="4" fill="var(--accent)" />
      <circle cx="102" cy="18" r="4" fill="var(--rose)" />
      <circle cx="58" cy="52" r="5" fill="var(--accent-soft)" />
      <circle cx="80" cy="52" r="5" fill="var(--blush)" />
      <circle cx="102" cy="52" r="5" fill="var(--accent-soft)" />
      <rect x="52" y="66" width="56" height="7" rx="3.5" fill="var(--bg-soft)" />
      <rect x="52" y="78" width="36" height="7" rx="3.5" fill="var(--accent-softer)" />
    </svg>
  )
}

/** Assistant first-contact illustration (speech bubble + sparkle). */
export function ArtAssistant({ size = 160 }) {
  return (
    <svg viewBox="0 0 160 110" width={size} height={(size * 110) / 160} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <path
        d="M34 34 Q34 20 48 20 L112 20 Q126 20 126 34 L126 66 Q126 80 112 80 L74 80 L58 94 L58 80 L48 80 Q34 80 34 66 Z"
        fill="var(--card)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <circle cx="64" cy="50" r="5" fill="var(--accent)" opacity="0.85" />
      <circle cx="80" cy="50" r="5" fill="var(--rose)" opacity="0.85" />
      <circle cx="96" cy="50" r="5" fill="var(--sage)" opacity="0.85" />
      <g transform="translate(118,12)">
        <circle cx="10" cy="10" r="12" fill="var(--accent-soft)" />
        <g transform="translate(3,3) scale(0.58)">
          <Sparkles size={24} strokeWidth={2} style={{ color: 'var(--accent-strong)' }} />
        </g>
      </g>
    </svg>
  )
}

/** Hair care / wash empty state — droplet over soft waves. */
export function ArtWash({ size = 160 }) {
  return (
    <svg viewBox="0 0 160 110" width={size} height={(size * 110) / 160} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <path d="M20 78 Q40 66 60 78 T100 78 T140 78 L140 96 L20 96 Z" fill="var(--accent-softer)" />
      <path d="M20 86 Q40 76 60 86 T100 86 T140 86 L140 98 L20 98 Z" fill="var(--accent-soft)" opacity="0.7" />
      <path
        d="M80 22 Q94 40 94 54 Q94 66 80 66 Q66 66 66 54 Q66 40 80 22 Z"
        fill="var(--sky)"
        opacity="0.85"
      />
      <path d="M74 54 Q74 46 80 40" stroke="var(--card)" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.8" />
      <circle cx="38" cy="34" r="3.5" fill="var(--rose)" opacity="0.7" />
      <circle cx="124" cy="42" r="3" fill="var(--accent)" opacity="0.55" />
    </svg>
  )
}

/** Study / focus empty state — book with moon. */
export function ArtStudy({ size = 160 }) {
  return (
    <svg viewBox="0 0 160 110" width={size} height={(size * 110) / 160} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <ellipse cx="80" cy="96" rx="44" ry="7" fill="var(--accent-softer)" />
      <path d="M46 34 Q64 26 80 34 L80 84 Q64 76 46 84 Z" fill="var(--card)" stroke="var(--accent)" strokeWidth="2" />
      <path d="M114 34 Q96 26 80 34 L80 84 Q96 76 114 84 Z" fill="var(--card-soft)" stroke="var(--accent)" strokeWidth="2" />
      <path d="M54 46 L72 43 M54 56 L72 53 M88 43 L106 46 M88 53 L106 56" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
      <path d="M116 18 A10 10 0 1 0 126 34 A8 8 0 1 1 116 18 Z" fill="var(--gold)" opacity="0.75" />
      <circle cx="44" cy="20" r="2.5" fill="var(--rose)" opacity="0.7" />
    </svg>
  )
}

/** Strawberry — the skincare module's own visual identity. */
export function ArtStrawberry({ size = 120 }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <ellipse cx="60" cy="108" rx="34" ry="6" fill="var(--strawberry-soft)" />
      <path d="M60 30 C40 30 26 46 26 64 C26 84 44 102 60 108 C76 102 94 84 94 64 C94 46 80 30 60 30 Z" fill="var(--strawberry)" stroke="var(--strawberry-ink)" strokeWidth="2" />
      <path d="M60 30 L60 14 M60 22 Q46 10 38 20 Q52 26 60 22 M60 22 Q74 10 82 20 Q68 26 60 22" fill="var(--mint)" stroke="var(--mint-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <g fill="var(--strawberry-soft)" opacity="0.9">
        <ellipse cx="44" cy="56" rx="2.6" ry="4" transform="rotate(-20 44 56)" />
        <ellipse cx="76" cy="52" rx="2.6" ry="4" transform="rotate(20 76 52)" />
        <ellipse cx="60" cy="74" rx="2.6" ry="4" />
        <ellipse cx="46" cy="88" rx="2.4" ry="3.6" transform="rotate(-15 46 88)" />
        <ellipse cx="74" cy="86" rx="2.4" ry="3.6" transform="rotate(15 74 86)" />
      </g>
      <circle cx="30" cy="34" r="3" fill="var(--gold-warm)" opacity="0.7" />
      <circle cx="96" cy="92" r="2.5" fill="var(--rose)" opacity="0.6" />
    </svg>
  )
}

/** Original anime-inspired student character for the study module / timer. */
export function ArtStudent({ size = 150 }) {
  return (
    <svg viewBox="0 0 150 150" width={size} height={size} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
      <ellipse cx="75" cy="140" rx="50" ry="7" fill="var(--lavender-soft)" />
      {/* desk */}
      <rect x="22" y="112" width="106" height="10" rx="5" fill="var(--lavender)" />
      <rect x="34" y="122" width="6" height="16" rx="3" fill="var(--lavender-ink)" opacity="0.6" />
      <rect x="110" y="122" width="6" height="16" rx="3" fill="var(--lavender-ink)" opacity="0.6" />
      {/* book */}
      <path d="M52 112 Q65 104 75 112 Q85 104 98 112 L98 111 Q85 103 75 111 Q65 103 52 111 Z" fill="var(--cream, var(--card))" stroke="var(--lavender-ink)" strokeWidth="1.5" />
      {/* body */}
      <path d="M48 112 Q46 84 75 84 Q104 84 102 112 Z" fill="var(--card)" stroke="var(--lavender-ink)" strokeWidth="2" />
      <path d="M64 90 L75 100 L86 90" stroke="var(--lavender)" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* head */}
      <circle cx="75" cy="60" r="27" fill="#ffe8d6" stroke="var(--lavender-ink)" strokeWidth="2" />
      <path d="M48 58 Q48 28 75 28 Q102 28 102 58 Q94 46 75 46 Q56 46 48 58 Z" fill="var(--lavender-ink)" />
      <path d="M46 56 Q42 78 52 92 Q50 68 56 58 Z M104 56 Q108 78 98 92 Q100 68 94 58 Z" fill="var(--lavender-ink)" />
      {/* face */}
      <circle cx="66" cy="62" r="2.6" fill="var(--ink)" />
      <circle cx="84" cy="62" r="2.6" fill="var(--ink)" />
      <path d="M70 72 Q75 76 80 72" stroke="var(--rose-ink)" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="59" cy="70" r="3.5" fill="var(--rose)" opacity="0.5" />
      <circle cx="91" cy="70" r="3.5" fill="var(--rose)" opacity="0.5" />
      {/* sparkles */}
      <circle cx="120" cy="34" r="3" fill="var(--gold-warm)" />
      <circle cx="30" cy="44" r="2.5" fill="var(--lavender)" />
      <path d="M116 58 l3 -6 l3 6 l6 3 l-6 3 l-3 6 l-3 -6 l-6 -3 Z" fill="var(--gold-warm)" opacity="0.7" />
    </svg>
  )
}

/** Generic "nothing here yet" — used when no specific art fits. */
export function ArtEmpty({ size = 160 }) {
  return frame(
    <>
      <ellipse cx="80" cy="94" rx="40" ry="7" fill="var(--accent-softer)" />
      <rect x="52" y="34" width="56" height="44" rx="10" fill="var(--card)" stroke="var(--line)" strokeWidth="2" />
      <path d="M64 50 L96 50 M64 60 L86 60" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      <circle cx="112" cy="30" r="9" fill="var(--accent-soft)" />
      <circle cx="112" cy="30" r="3" fill="var(--accent)" />
    </>,
  )
}
