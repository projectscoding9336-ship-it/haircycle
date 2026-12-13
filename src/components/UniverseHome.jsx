// Primary home environment: an interactive 3D Digital Universe connected to
// real app data. The original Smart Today dashboard stays one tap away in
// "Flat view" and every feature from earlier phases remains reachable.
import { Component, lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { reduceMotionOn } from '../lib/appearance.js'
import { todayISO } from '../lib/dates.js'
import { dayProgress } from '../lib/today.js'
import { isLowPowerDevice, shouldRenderUniverse, universePanel, webglAvailable } from '../lib/universe.js'
import { Btn } from './ui.jsx'
import { LayoutGrid, Sparkles } from './icons.jsx'
import Universe2D from './universe/Universe2D.jsx'

const UniverseScene = lazy(() => import('./universe/UniverseScene.jsx'))

class UniverseBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function UniverseHome({ paused = false }) {
  const store = useStore()
  const { go } = useApp()
  const [selected, setSelected] = useState('personal')
  const [hidden, setHidden] = useState(
    typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )
  // The 3D chunk must not download just because this wrapper is mounted on
  // every route. Remember once the Universe has actually been opened, then
  // keep the single canvas mounted (paused) so WebGL contexts are not churned.
  const [everOpened, setEverOpened] = useState(false)
  useEffect(() => {
    if (!paused) setEverOpened(true)
  }, [paused])
  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const reduced = reduceMotionOn(
    store.state.settings.reducedMotion,
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  const lowPower = useMemo(isLowPowerDevice, [])
  const webgl = useMemo(webglAvailable, [])
  const enabled = store.state.settings.universe3D !== false
  // The canvas stays mounted across route changes and hidden tabs — it is only
  // paused. Unmounting it each time creates a new WebGL context and browsers
  // block those after a few losses.
  const show3D = shouldRenderUniverse({ enabled, reducedMotion: reduced, lowPower, webgl })
  const panel = universePanel(store.state, selected, todayISO())
  const progress = dayProgress(store.state, todayISO()).done

  return (
    <div className="universe-home">
      <header className="universe-head">
        <div>
          <h1 className="universe-title"><Sparkles size={20} /> LifeOS Universe</h1>
          <p className="universe-sub">Your life, mapped as a world. Choose a place to see what is really there.</p>
        </div>
        <div className="row gap-sm wrap">
          <Btn variant="soft" size="sm" onClick={() => go('home-flat')}><LayoutGrid size={15} /> Flat view</Btn>
          <Btn variant="ghost" size="sm" onClick={() => act(store, 'setSetting', { universe3D: !enabled })}>
            {enabled ? 'Use calm 2D view' : 'Enter 3D universe'}
          </Btn>
        </div>
      </header>

      <div className="universe-stage">
        <div className="universe-view">
          {show3D && everOpened ? (
            <UniverseBoundary fallback={<Universe2D selected={selected} onSelect={setSelected} />}>
              <Suspense fallback={<div className="universe-loading">Opening your universe…</div>}>
                <UniverseScene
                  selected={selected}
                  onSelect={setSelected}
                  paused={hidden || paused}
                  lowPower={lowPower}
                  progress={progress}
                />
              </Suspense>
            </UniverseBoundary>
          ) : (
            <Universe2D selected={selected} onSelect={setSelected} />
          )}
        </div>

        <aside className="holo-panel" aria-label="Destination details">
          <span className="holo-eyebrow">Holographic panel</span>
          <h2>{panel.title}</h2>
          {panel.lines.length > 0 && (
            <dl className="holo-stats">
              {panel.lines.map((l) => (
                <div key={l.label}><dt>{l.label}</dt><dd>{l.value}</dd></div>
              ))}
            </dl>
          )}
          {panel.note && <p className="holo-note">{panel.note}</p>}
          {panel.action && (
            <Btn variant="primary" size="sm" block onClick={() => go(panel.action.route)}>{panel.action.label}</Btn>
          )}
        </aside>
      </div>

      {show3D && (
        <section className="universe-2d-section" aria-label="All destinations as buttons">
          <h2 className="universe-section-title">Choose a destination</h2>
          <Universe2D selected={selected} onSelect={setSelected} />
        </section>
      )}

      {hidden && enabled && (
        <p className="universe-note">This tab is in the background, so the 3D scene is paused to save power. Everything still works.</p>
      )}

      {(reduced || lowPower || !webgl) && enabled && (
        <p className="universe-note">
          A calm 2D universe is shown because {reduced ? 'reduced motion is on' : lowPower ? 'this device needs lighter graphics' : '3D is unavailable here'}.
          Everything still works — no destination or feature is locked.
        </p>
      )}
    </div>
  )
}
