// Explore: an optional 3D view of LifeOS with an always-available 2D map.
// The 3D module is code-split and only requested from this page, and only when
// the user has 3D on, has not asked for reduced motion, and the tab is visible.
import { Component, lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { reduceMotionOn } from '../lib/appearance.js'
import { shouldShow3D, webglAvailable } from '../lib/world.js'
import { Btn, Card } from './ui.jsx'
import World2D from './World2D.jsx'

const World3D = lazy(() => import('./World3D.jsx'))

// If WebGL is unavailable or the 3D chunk cannot load, fall back to the real
// 2D buttons rather than leaving an empty screen.
class WorldBoundary extends Component {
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

export default function Explore() {
  const store = useStore()
  const { go } = useApp()
  const [hidden, setHidden] = useState(
    typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const reduced = reduceMotionOn(
    store.state.settings.reducedMotion,
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  const wanted = store.state.settings.world3D !== false
  const webgl = useMemo(webglAvailable, [])
  const show3D = shouldShow3D({ enabled: wanted, reducedMotion: reduced, hidden }) && webgl

  return (
    <div className="stack">
      <Card
        title="Explore"
        sub="A little map of your LifeOS. Pick an island to go there."
      >
        <p className="muted-sm">
          The 3D view is optional and loads only here. If you prefer a calm,
          animation-free page — or your browser can't do 3D — the same six
          destinations are always available as buttons.
        </p>
        <div className="row gap wrap mt-sm">
          <Btn variant={wanted ? 'soft' : 'primary'} size="sm" onClick={() => act(store, 'setSetting', { world3D: !wanted })}>
            {wanted ? 'Use the calm 2D map' : 'Try the 3D world'}
          </Btn>
        </div>
        {reduced && wanted && (
          <p className="field-hint">Reduced motion is on, so the 2D map is shown instead. Your choice is saved for later.</p>
        )}
        {hidden && wanted && (
          <p className="field-hint">This tab is in the background, so the 3D scene is paused to save power.</p>
        )}
        {wanted && !webgl && (
          <p className="field-hint">This browser can't draw 3D, so the calm 2D map is shown instead. Nothing is lost.</p>
        )}
      </Card>

      <Card title={show3D ? 'Your 3D world' : 'Destination map'}>
        {show3D ? (
          <WorldBoundary fallback={<World2D />}>
            <Suspense fallback={<div className="world-loading">Preparing your world…</div>}>
              <World3D paused={hidden} onSelect={go} />
            </Suspense>
          </WorldBoundary>
        ) : (
          <World2D />
        )}
      </Card>

      {show3D && (
        <Card title="All destinations" sub="The same places, as plain buttons for keyboard and screen readers.">
          <World2D compact />
        </Card>
      )}
    </div>
  )
}
