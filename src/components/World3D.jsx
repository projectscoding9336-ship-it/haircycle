// Optional 3D view of the six LifeOS destinations. This module is dynamically
// imported ONLY when Explore opens with 3D enabled, so the first load of the
// app never pays for Three.js. It is decorative: the same destinations are
// always available as real buttons in the 2D map below.
import { useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { WORLD_ISLANDS } from '../lib/world.js'

// Pastel island colours from the app's own design identity.
const TONES = {
  accent: '#8b79c4', sky: '#7fa3c9', sage: '#8fae8c',
  rose: '#d98f9d', plum: '#a793d6', gold: '#c9a45c',
}

function Island({ island, onSelect }) {
  const float = useRef(null)
  const [hover, setHover] = useState(false)

  // Gentle bobbing. The whole scene is not rendered when the user prefers
  // reduced motion or the tab is hidden, so this never runs in those cases.
  useFrame(({ clock }) => {
    if (float.current) float.current.position.y = Math.sin(clock.elapsedTime * 0.7 + island.x) * 0.08
  })

  return (
    <group position={[island.x, 0, island.z]}>
      <group ref={float}>
        <mesh
          position={[0, 0.35, 0]}
          onPointerOver={(e) => { e.stopPropagation(); setHover(true) }}
          onPointerOut={() => setHover(false)}
          onClick={(e) => { e.stopPropagation(); onSelect(island.route) }}
          scale={hover ? 1.06 : 1}
        >
          <cylinderGeometry args={[1.15, 1.3, 0.55, 24]} />
          <meshStandardMaterial color={TONES[island.tone] || TONES.accent} roughness={0.75} />
        </mesh>
        <mesh position={[0.35, 1.05, -0.25]}>
          <coneGeometry args={[0.32, 0.9, 10]} />
          <meshStandardMaterial color="#7fa37c" roughness={0.9} />
        </mesh>
        <mesh position={[-0.4, 0.9, 0.3]}>
          <sphereGeometry args={[0.28, 12, 12]} />
          <meshStandardMaterial color="#f6d6b8" roughness={0.9} />
        </mesh>
        <Html center position={[0, 1.85, 0]} distanceFactor={9}>
          <button type="button" className="world-3d-label" onClick={() => onSelect(island.route)}>
            {island.label}
          </button>
        </Html>
      </group>
    </group>
  )
}

export default function World3D({ paused = false, onSelect }) {
  return (
    <div className="world-canvas-wrap" aria-hidden="true">
      <Canvas
        className="world-canvas"
        dpr={[1, 1.5]}
        frameloop={paused ? 'never' : 'always'}
        camera={{ position: [0, 6.5, 12.5], fov: 46 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      >
        <ambientLight intensity={1.6} />
        <directionalLight position={[6, 10, 6]} intensity={1.15} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
          <planeGeometry args={[40, 40]} />
          <meshStandardMaterial color="#f3eee5" transparent opacity={0.4} />
        </mesh>
        {WORLD_ISLANDS.map((island) => (
          <Island key={island.id} island={island} onSelect={onSelect} />
        ))}
      </Canvas>
    </div>
  )
}
