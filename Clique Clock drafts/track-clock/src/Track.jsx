import { useMemo, useRef, useEffect } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html, Environment, Lightformer, Line } from '@react-three/drei'

// Track shape: a stadium (two straights + two half circles). One lap = one minute.
export const STRAIGHT = 3
export const RADIUS = 1
export const LAP_HEIGHT = 0.32
export const MAX_LAPS = 10
const SEGMENTS_PER_LAP = 720
const RADIAL = 12
const perimeter = (r) => 2 * STRAIGHT + 2 * Math.PI * r

// Point on a flat stadium of radius r at distance s along it.
// Starts mid front straight, heading +x.
function stadium(s, r, out) {
  const L = STRAIGHT, half = L / 2, arc = Math.PI * r
  s = ((s % perimeter(r)) + perimeter(r)) % perimeter(r)
  if (s < half) return out.set(s, 0, r)
  s -= half
  if (s < arc) { const a = s / r; return out.set(half + r * Math.sin(a), 0, r * Math.cos(a)) }
  s -= arc
  if (s < L) return out.set(half - s, 0, -r)
  s -= L
  if (s < arc) { const a = s / r; return out.set(-half - r * Math.sin(a), 0, -r * Math.cos(a)) }
  return out.set(-half + (s - arc), 0, r)
}

// 12 o'clock = the far end of the stadium (top of screen when looking down).
const TWELVE = STRAIGHT / 2 + Math.PI * RADIUS + STRAIGHT + (Math.PI * RADIUS) / 2

// Position on the coil after `laps` minutes. Starts at 12, runs clockwise seen from above.
export function coil(laps, out = new THREE.Vector3()) {
  const frac = laps - Math.floor(laps)
  stadium(TWELVE - frac * perimeter(RADIUS), RADIUS, out)
  out.y = laps * LAP_HEIGHT
  return out
}

// Point on the coil plus the flat outward direction, for ticks and tags.
function tickAt(laps) {
  const p = coil(laps), a = coil(laps - 0.002), b = coil(laps + 0.002)
  const n = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize()
  if (n.x * p.x + n.z * p.z < 0) n.negate()
  return { p, n }
}

const QUARTERS = [':00', ':15', ':30', ':45']

// Second marks ride the newest lap: the last four marks the tip passed.
// Before the first lap is done, lap 0 shows its whole face.
function Ticks({ t }) {
  const k = Math.floor(t * 4)
  const first = Math.max(0, k - 3)
  const marks = []
  for (let i = first; i < first + 4; i++) {
    const { p, n } = tickAt(i / 4)
    marks.push(
      <group key={i}>
        <Line points={[p.clone().addScaledVector(n, 0.1), p.clone().addScaledVector(n, -0.1)]} color="#ffffff" transparent opacity={i % 4 === 0 ? 0.9 : 0.5} lineWidth={i % 4 === 0 ? 2.5 : 1.5} />
        <Html position={p.addScaledVector(n, 0.38)} center distanceFactor={9} zIndexRange={[5, 0]}>
          <div className={`tick ${i % 4 === 0 ? 'zero' : ''}`}>{QUARTERS[i % 4]}</div>
        </Html>
      </group>
    )
  }
  return marks
}

// coil() already moves at constant speed, so arc length = parameter. Skipping three.js's
// coarse arc-length table keeps every tube segment exactly where the ball is.
class CoilCurve extends THREE.Curve {
  getPoint(v, out = new THREE.Vector3()) { return coil(v * MAX_LAPS, out) }
  getUtoTmapping(u) { return u }
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

// Smooth growth: every path carries a per-vertex `lap` value and its material discards
// anything past the ball. The path then ends exactly at the ball on every frame,
// instead of jumping one whole segment at a time.
function addLap(g) {
  const uv = g.attributes.uv, lap = new Float32Array(uv.count)
  for (let i = 0; i < uv.count; i++) lap[i] = uv.getX(i) * MAX_LAPS
  g.setAttribute('lap', new THREE.BufferAttribute(lap, 1))
  return g
}
function clipToBall(mat, uT) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT
    sh.vertexShader = 'attribute float lap;\nvarying float vLap;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLap = lap;')
    sh.fragmentShader = 'uniform float uT;\nvarying float vLap;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vLap > uT) discard;')
  }
  return mat
}
// Draw whole segments up to one past the ball; the shader trims the rest.
const segsFor = (t, perLap) => Math.min(MAX_LAPS * perLap, Math.ceil(t * perLap) + 1)

function Wire({ t }) {
  const uT = useMemo(() => ({ value: 0 }), [])
  const geo = useMemo(() => addLap(new THREE.TubeGeometry(new CoilCurve(), MAX_LAPS * SEGMENTS_PER_LAP, 0.035, RADIAL, false)), [])
  const mat = useMemo(() => clipToBall(new THREE.MeshStandardMaterial({ color: '#d8dade', metalness: 1, roughness: 0.22 }), uT), [uT])
  useEffect(() => {
    uT.value = t
    geo.setDrawRange(0, segsFor(t, SEGMENTS_PER_LAP) * RADIAL * 6)
  }, [t, geo, uT])
  return <mesh geometry={geo} material={mat} />
}

function Tip({ t }) {
  const halo = useRef()
  const pos = useMemo(() => coil(t), [t])
  useFrame(({ clock }) => {
    const p = (clock.elapsedTime % 1.6) / 1.6
    halo.current.scale.setScalar(1 + p * 2.2)
    halo.current.material.opacity = 0.5 * (1 - p)
  })
  return (
    <group position={pos}>
      <mesh>
        <sphereGeometry args={[0.07, 24, 24]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh ref={halo}>
        <sphereGeometry args={[0.07, 24, 24]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

// The flat running track on the ground, like the reference photo.
function Ground() {
  const pts = (r) => {
    const n = 160, out = []
    for (let i = 0; i <= n; i++) out.push(stadium((i / n) * perimeter(r), r, new THREE.Vector3()))
    return out
  }
  const ring = useMemo(() => {
    const shape = new THREE.Shape(pts(RADIUS + 0.32).map((p) => new THREE.Vector2(p.x, -p.z)))
    shape.holes.push(new THREE.Path(pts(RADIUS - 0.32).map((p) => new THREE.Vector2(p.x, -p.z))))
    return new THREE.ShapeGeometry(shape, 1)
  }, [])
  return (
    <group position={[0, -0.02, 0]}>
      <mesh geometry={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial color="#14222b" />
      </mesh>
      {[-0.32, -0.107, 0.107, 0.32].map((o) => (
        <Line key={o} points={pts(RADIUS + o)} color="#ffffff" transparent opacity={0.14} lineWidth={1} />
      ))}
    </group>
  )
}

const Zs = () => <span className="zz" aria-hidden><i>z</i><i>z</i><i>z</i></span>

export function Avatar({ p, className = '', style, noZ }) {
  return (
    <div className={`av ${p.status} ${className}`} style={style}>
      {p.initials}
      {p.status === 'asleep' && !noZ && <Zs />}
    </div>
  )
}

// Waiting people huddle inside a glass bubble whose tail points at the tip.
function huddle(n) {
  const ring = (count, r, offset = 0) => Array.from({ length: count }, (_, i) => {
    const a = ((i + offset) / count) * Math.PI * 2 - Math.PI / 2
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
  if (n === 1) return [[0, 0]]
  if (n <= 5) return ring(n, 14 / Math.sin(Math.PI / n)) // neighbors just touch
  if (n <= 7) return [[0, 0], ...ring(n - 1, 29)]
  return [[0, 0], ...ring(6, 29), ...ring(n - 7, 57, 0.5)]
}
function Pod({ people }) {
  const spots = huddle(people.length)
  const size = 2 * Math.max(...spots.map(([x, y]) => Math.hypot(x, y))) + 30 + 12
  return (
    <div className="pod" style={{ '--size': `${size}px` }}>
      <div className="bubble">
        {people.map((p, i) => {
          const [x, y] = spots[i]
          return <Avatar key={p.id} p={p} noZ style={{ transform: `translate(${x - 15}px, ${y - 15}px)`, zIndex: people.length - i }} />
        })}
        {people.some((p) => p.status === 'asleep') && <div className="pod-z"><Zs /></div>}
      </div>
      <div className="tail" />
    </div>
  )
}

function Avatars({ t, people, group }) {
  const up = people.filter((p) => p.status === 'up')
  const waiting = people.filter((p) => p.status !== 'up')
  const tip = coil(t)
  return (
    <>
      {up.map((p) => (
        <Html key={p.id} position={coil(p.wake).add(new THREE.Vector3(0, 0.2, 0))} center distanceFactor={9} zIndexRange={[10, 0]}>
          <div className="pin">
            <Avatar p={p} className={`drop ${p.tag ?? ''}`} />
            <div className={`pin-time ${p.tag ?? ''}`}>{p.time}</div>
          </div>
        </Html>
      ))}
      {waiting.length > 0 && group === 'train' && <Train t={t} people={waiting} />}
      {waiting.length > 0 && group === 'orbit' && (
        <Html position={tip} center distanceFactor={9} zIndexRange={[20, 11]}>
          <Orbit people={waiting} />
        </Html>
      )}
      {waiting.length > 0 && group === 'bubble' && (
        <Html position={tip} distanceFactor={9} zIndexRange={[20, 11]}>
          <Pod people={waiting} />
        </Html>
      )}
    </>
  )
}

// Camera director. Opens top-down on the flat track, reveals the 3D at 10 s, then drifts
// in a slow orbit. Pushes in on each person who wakes. Any touch hands control to the person;
// after 10 s without a touch the director takes over again.
const IDLE_SECONDS = 10
const REVEAL_AT = 10 / 60 // laps (10 s)
const ORBIT_SECONDS = 40 // one slow turn
const PUSH_SECONDS = 3.2
const bell = (x) => smooth(0, 0.25, x) * (1 - smooth(0.7, 1, x)) // in, hold, out

function Rig({ t, people, follow, onGrab, onIdle }) {
  const controls = useRef()
  const { camera, size } = useThree()
  const tmp = useMemo(() => ({ target: new THREE.Vector3(), pos: new THREE.Vector3(), sph: new THREE.Spherical(), focus: new THREE.Vector3() }), [])
  const state = useRef({ orbit: 0, lastTouch: 0, push: null, upIds: null })

  // Detect who just woke, for the push-in.
  useEffect(() => {
    const ids = people.filter((p) => p.status === 'up').map((p) => p.id)
    const prev = state.current.upIds
    state.current.upIds = ids
    if (!prev) return
    const fresh = people.find((p) => p.status === 'up' && !prev.includes(p.id))
    if (fresh && ids.length === prev.length + 1) state.current.push = { pos: coil(fresh.wake), start: performance.now() }
  }, [people])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    const st = state.current
    const tipY = t * LAP_HEIGHT
    const k = 1 - Math.exp(-dt * 2.2)
    if (follow) {
      const tilt = smooth(REVEAL_AT, REVEAL_AT + 5 / 60, t)
      st.orbit += (dt * Math.PI * 2 * tilt) / ORBIT_SECONDS
      const aspect = size.width / size.height
      const vfov = THREE.MathUtils.degToRad(camera.fov)
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect)
      const fitTop = Math.max((STRAIGHT / 2 + RADIUS + 0.6) / Math.tan(vfov / 2), (RADIUS + 0.6) / Math.tan(hfov / 2))
      const fitSide = (STRAIGHT / 2 + RADIUS + 0.5) / Math.tan(hfov / 2)
      let radius = lerp(fitTop, fitSide, tilt)
      tmp.target.set(0, tilt * Math.max(tipY / 2, tipY - 2.5), 0)
      // Push in toward whoever just woke, then ease back out.
      if (st.push) {
        const x = (performance.now() - st.push.start) / 1000 / PUSH_SECONDS
        if (x >= 1) st.push = null
        else {
          const w = bell(x) * tilt
          tmp.target.lerp(st.push.pos, w)
          radius = lerp(radius, 3.2, w)
        }
      }
      tmp.sph.set(radius, lerp(0.0001, 1.2, tilt), lerp(Math.PI / 2, 0.28 + st.orbit, tilt))
      tmp.pos.setFromSpherical(tmp.sph).add(tmp.target)
      c.target.lerp(tmp.target, k)
      camera.position.lerp(tmp.pos, k)
    } else {
      // Barriers: keep the focus point on the coil.
      c.target.x = THREE.MathUtils.clamp(c.target.x, -2.5, 2.5)
      c.target.z = THREE.MathUtils.clamp(c.target.z, -1.5, 1.5)
      c.target.y = THREE.MathUtils.clamp(c.target.y, 0, tipY + 0.5)
      if (performance.now() - st.lastTouch > IDLE_SECONDS * 1000) {
        // Continue the orbit from wherever the person left the camera.
        st.orbit = Math.atan2(camera.position.x - c.target.x, camera.position.z - c.target.z) - 0.28
        onIdle()
      }
    }
    c.update()
  })

  const touch = () => { state.current.lastTouch = performance.now() }
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={2.5}
      maxDistance={28}
      maxPolarAngle={Math.PI / 2 + 0.25}
      onStart={() => { touch(); onGrab() }}
      onChange={() => { if (!follow) touch() }}
      onEnd={touch}
    />
  )
}


// ---------- Wire style variants ----------

// 3-lane ramp: the track itself spirals up. A flat band plus four lane lines, extruded behind the ball.
const RAMP_SEG = 240
function ribbon(offset, width, lift = 0) {
  const n = MAX_LAPS * RAMP_SEG, pos = [], idx = [], laps = []
  for (let i = 0; i <= n; i++) {
    const { p, n: out } = tickAt(i / RAMP_SEG)
    p.y += lift
    pos.push(...p.clone().addScaledVector(out, offset - width / 2).toArray(), ...p.clone().addScaledVector(out, offset + width / 2).toArray())
    laps.push(i / RAMP_SEG, i / RAMP_SEG)
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('lap', new THREE.Float32BufferAttribute(laps, 1))
  g.setIndex(idx)
  return g
}
function Ramp({ t }) {
  const uT = useMemo(() => ({ value: 0 }), [])
  const geos = useMemo(() => [ribbon(0, 0.64), ...[-0.32, -0.107, 0.107, 0.32].map((o) => ribbon(o, Math.abs(o) > 0.2 ? 0.02 : 0.012, 0.003))], [])
  const mats = useMemo(() => [
    clipToBall(new THREE.MeshBasicMaterial({ color: '#1b3d4c', side: THREE.DoubleSide }), uT),
    ...[0.55, 0.3, 0.3, 0.55].map((o) => clipToBall(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: o, side: THREE.DoubleSide }), uT)),
  ], [uT])
  useEffect(() => {
    uT.value = t
    geos.forEach((g) => g.setDrawRange(0, segsFor(t, RAMP_SEG) * 6))
  }, [t, geos, uT])
  return geos.map((g, i) => <mesh key={i} geometry={g} material={mats[i]} />)
}

// Dotted line: one dot per second, 60 per lap. Older laps dim.
function Dots({ t }) {
  const ref = useRef()
  const total = MAX_LAPS * 60
  const color = useMemo(() => new THREE.Color(), [])
  useEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < total; i++) ref.current.setMatrixAt(i, m.makeTranslation(coil(i / 60)))
    ref.current.instanceMatrix.needsUpdate = true
  }, [total])
  const shown = Math.min(total, Math.floor(t * 60) + 1)
  const lap = Math.floor(t)
  useEffect(() => {
    for (let i = 0; i < total; i++) {
      const age = lap - Math.floor(i / 60)
      ref.current.setColorAt(i, color.setScalar(Math.max(0.25, 1 - age * 0.28)))
    }
    ref.current.instanceColor.needsUpdate = true
  }, [lap, total, color])
  useEffect(() => { ref.current.count = shown }, [shown])
  // The newest dot grows in as the ball rolls over it, so nothing pops.
  const tmpM = useMemo(() => new THREE.Matrix4(), [])
  useEffect(() => {
    const i = shown - 1, grow = Math.min(1, (t * 60 - i) * 3 + 0.15)
    tmpM.makeScale(grow, grow, grow).setPosition(coil(i / 60))
    ref.current.setMatrixAt(i, tmpM)
    if (i > 0) ref.current.setMatrixAt(i - 1, tmpM.makeTranslation(coil((i - 1) / 60)))
    ref.current.instanceMatrix.needsUpdate = true
  }, [t, shown, tmpM])
  return (
    <instancedMesh ref={ref} args={[null, null, total]}>
      <sphereGeometry args={[0.03, 12, 12]} />
      <meshBasicMaterial color="#ffffff" />
    </instancedMesh>
  )
}

// Light trail: glowing line, bright at the ball, fading toward the first lap.
const trailShader = (color, glow) => ({
  uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color(color) } },
  vertexShader: `attribute float lap; varying float vLap; void main() { vLap = lap; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uT; uniform vec3 uColor; varying float vLap;
    void main() { if (vLap > uT) discard; float b = clamp(1.0 - (uT - vLap) * 0.4, 0.12, 1.0); gl_FragColor = vec4(uColor * b, ${glow ? 'b * 0.22' : '1.0'}); }`,
  transparent: glow, depthWrite: !glow, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
})
function Trail({ t }) {
  const core = useMemo(() => addLap(new THREE.TubeGeometry(new CoilCurve(), MAX_LAPS * SEGMENTS_PER_LAP, 0.018, 8, false)), [])
  const halo = useMemo(() => addLap(new THREE.TubeGeometry(new CoilCurve(), MAX_LAPS * SEGMENTS_PER_LAP, 0.09, 8, false)), [])
  const mats = useMemo(() => [new THREE.ShaderMaterial(trailShader('#e8f8ff', false)), new THREE.ShaderMaterial(trailShader('#5cc8ff', true))], [])
  const segs = segsFor(t, SEGMENTS_PER_LAP)
  useEffect(() => {
    core.setDrawRange(0, segs * 8 * 6)
    halo.setDrawRange(0, segs * 8 * 6)
    mats.forEach((m) => { m.uniforms.uT.value = t })
  }, [segs, t, core, halo, mats])
  return (
    <>
      <mesh geometry={core} material={mats[0]} />
      <mesh geometry={halo} material={mats[1]} />
    </>
  )
}

// ---------- Sleeper group variants ----------

// Orbit ring: faces circle the ball like moons, each staying upright.
function Orbit({ people }) {
  const r = Math.max(40, (people.length * 30) / (2 * Math.PI))
  return (
    <div className="orbit" style={{ '--r': `${r}px` }}>
      <div className="orbit-spin">
        {people.map((p, i) => (
          <div key={p.id} className="moon" style={{ transform: `rotate(${(i / people.length) * 360}deg) translateY(calc(var(--r) * -1))` }}>
            <div style={{ transform: `rotate(${-(i / people.length) * 360}deg)` }}>
              <div className="moon-up"><Avatar p={p} noZ /></div>
            </div>
          </div>
        ))}
      </div>
      {people.some((p) => p.status === 'asleep') && <div className="orbit-z"><Zs /></div>}
    </div>
  )
}

// Runner train: sleepers chase the ball in single file along the track. Snoozers run closest.
function Train({ t, people }) {
  const order = [...people].sort((a, b) => (a.status === 'snoozed' ? 0 : 1) - (b.status === 'snoozed' ? 0 : 1))
  return order.map((p, i) => {
    const at = Math.max(0, t - (i + 1) * 0.035)
    const pos = coil(at)
    pos.y += 0.16
    return (
      <Html key={p.id} position={pos} center distanceFactor={9} zIndexRange={[19 - i, 11]}>
        <div className="runner" style={{ transform: `scale(${1 - i * 0.04})` }}>
          <Avatar p={p} />
        </div>
      </Html>
    )
  })
}

export default function TrackScene({ t, people, follow, onGrab, onIdle, wire = 'silver', group = 'bubble' }) {
  return (
    <>
      <color attach="background" args={['#000000']} />
      <Environment resolution={256}>
        <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        <Lightformer intensity={1.2} position={[-6, 2, 3]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
        <Lightformer intensity={0.8} position={[6, 1, -3]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
      <Ground />
      {wire === 'silver' && <Wire t={t} />}
      {wire === 'ramp' && <Ramp t={t} />}
      {wire === 'dots' && <Dots t={t} />}
      {wire === 'trail' && <Trail t={t} />}
      <Ticks t={t} />
      <Tip t={t} />
      <Avatars t={t} people={people} group={group} />
      <Rig t={t} people={people} follow={follow} onGrab={onGrab} onIdle={onIdle} />
    </>
  )
}
