// The interactive 3D Digital Universe. Loaded only from the Universe home page.
// Every platform/portal/label is a real control: it can be selected with a
// pointer, tap or keyboard and opens a holographic panel with real data.
import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, Sparkles, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { UNIVERSE_DESTINATIONS } from '../../lib/universe.js'

const TONES = {
  violet: '#a58be4', sky: '#7fa3c9', rose: '#d98f9d', sage: '#8fae8c',
  gold: '#c9a45c', plum: '#a793d6', accent: '#8b79c4', blue: '#6f90d6',
}

function CoreOrb({ progress, lowPower }) {
  const pulse = useRef(1)
  const mesh = useRef(null)
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    if (!progress) return
    setFlash(true)
    const t = setTimeout(() => setFlash(false), 700)
    return () => clearTimeout(t)
  }, [progress])

  useFrame((_, delta) => {
    const goal = flash ? 1.3 : 1
    pulse.current += (goal - pulse.current) * Math.min(1, delta * 4)
    if (mesh.current) mesh.current.scale.setScalar(pulse.current)
  })

  return (
    <group>
      <mesh ref={mesh}>
        <icosahedronGeometry args={[0.85, lowPower ? 1 : 2]} />
        <meshStandardMaterial color="#bda6f2" emissive="#7c5fc4" emissiveIntensity={flash ? 1.6 : 0.7} roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.35, 0.025, 8, 48]} />
        <meshBasicMaterial color="#c9b3ff" transparent opacity={0.7} />
      </mesh>
    </group>
  )
}

function Portal({ dest, selected, onSelect, lowPower }) {
  const bob = useRef(null)
  const [hover, setHover] = useState(false)
  const active = selected === dest.id
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  useFrame(({ clock }) => {
    if (!bob.current) return
    bob.current.position.y = Math.sin(clock.elapsedTime * 0.6 + dest.x) * 0.12
  })

  return (
    <group position={[dest.x, 0, dest.z]}>
      <group ref={bob}>
        <mesh
          onClick={(e) => { e.stopPropagation(); onSelect(dest.id) }}
          onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
          onPointerOut={() => { setHover(false); document.body.style.cursor = '' }}
          scale={active ? 1.12 : hover ? 1.06 : 1}
        >
          <cylinderGeometry args={[1.05, 1.22, 0.34, lowPower ? 12 : 28]} />
          <meshStandardMaterial
            color={TONES[dest.tone] || TONES.violet}
            emissive={TONES[dest.tone] || TONES.violet}
            emissiveIntensity={active ? 0.55 : hover ? 0.32 : 0.12}
            roughness={0.55}
            metalness={0.15}
          />
        </mesh>
        <mesh position={[0, 1.1, 0]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.55, 0.06, lowPower ? 6 : 10, lowPower ? 18 : 36]} />
          <meshStandardMaterial color="#d8c8ff" emissive="#a98fff" emissiveIntensity={active ? 1.3 : 0.5} roughness={0.3} />
        </mesh>
        {active && (
          <pointLight color="#c9b3ff" intensity={lowPower ? 1 : 3} distance={6} position={[0, 1, 0]} />
        )}
        <Html center position={[0, 1.9, 0]} distanceFactor={10} zIndexRange={[10, 0]}>
          <button
            type="button"
            className={`universe-label ${active ? 'on' : ''}`}
            onClick={() => onSelect(dest.id)}
            onFocus={() => onSelect(dest.id)}
          >
            {dest.label}
          </button>
        </Html>
      </group>
    </group>
  )
}

function CameraRig({ selected, controls, paused }) {
  const { camera } = useThree()
  const target = useRef(new THREE.Vector3(0, 0, 0))
  useEffect(() => {
    const d = UNIVERSE_DESTINATIONS.find((x) => x.id === selected)
    target.current.set(d ? d.x * 0.45 : 0, 0, d ? d.z * 0.45 : 0)
  }, [selected])
  useFrame(() => {
    if (paused) return
    const c = controls.current
    if (!c) return
    c.target.lerp(target.current, 0.05)
    c.update()
  })
  // camera is kept stable; users can rotate/zoom freely with OrbitControls.
  void camera
  return null
}

export default function UniverseScene({ selected, onSelect, paused = false, lowPower = false, progress = 0 }) {
  const controls = useRef(null)
  return (
    <div className="universe-canvas-wrap">
      <Canvas
        dpr={[1, lowPower ? 1 : 1.5]}
        frameloop={paused ? 'demand' : 'always'}
        camera={{ position: [0, 8, 18], fov: 52, near: 0.1, far: 120 }}
        gl={{ antialias: !lowPower, alpha: false, powerPreference: 'low-power' }}
      >
        <color attach="background" args={['#0d0a1f']} />
        <fog attach="fog" args={['#0d0a1f', 14, 42]} />
        <ambientLight intensity={0.55} color="#c9b6ff" />
        <pointLight position={[0, 9, 0]} intensity={lowPower ? 20 : 45} color="#9b7ce0" distance={34} />
        <directionalLight position={[-8, 12, 6]} intensity={0.6} color="#d8c8ff" />
        <Stars radius={60} depth={36} count={lowPower ? 500 : 1600} factor={3} saturation={0} fade speed={paused ? 0 : 0.35} />
        <Sparkles count={lowPower ? 18 : 55} scale={[20, 8, 20]} size={2.2} speed={paused ? 0 : 0.25} color="#d3bcff" opacity={0.6} />
        <CoreOrb progress={progress} lowPower={lowPower} />
        {UNIVERSE_DESTINATIONS.map((dest) => (
          <Portal key={dest.id} dest={dest} selected={selected} onSelect={onSelect} lowPower={lowPower} />
        ))}
        <OrbitControls
          ref={controls}
          enablePan={false}
          enableZoom
          enableRotate
          minDistance={10}
          maxDistance={30}
          maxPolarAngle={Math.PI / 2.15}
          enableDamping
          dampingFactor={0.08}
        />
        <CameraRig selected={selected} controls={controls} paused={paused} />
      </Canvas>
    </div>
  )
}
