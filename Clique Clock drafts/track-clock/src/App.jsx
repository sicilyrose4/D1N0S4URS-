import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import TrackScene, { Avatar } from './Track.jsx'

// Variants by URL, e.g. /?wire=ramp&group=orbit
const params = new URLSearchParams(location.search)
const WIRE = params.get('wire') ?? 'silver'
const GROUP = params.get('group') ?? 'bubble'

const ALARM_MIN = 6 * 60 + 30 // 6:30 AM
const DEMO_MINUTES = 3
const SECONDS_PER_LAP = 60 // real time: one lap = one minute

// Demo team. wake / snooze are minutes after the alarm.
const TEAM = [
  { id: 'nw', name: 'Nathan', initials: 'NW', wake: 0.12 },
  { id: 'mk', name: 'Maya', initials: 'MK', wake: 0.3 },
  { id: 'jl', name: 'Jordan', initials: 'JL', wake: 0.42, snooze: 0.2 },
  { id: 'db', name: 'Devon', initials: 'DB', wake: 0.58 },
  { id: 'eh', name: 'Emma', initials: 'EH', wake: 0.71 },
  { id: 'ar', name: 'Avery', initials: 'AR', wake: 0.9, snooze: 0.35 },
  { id: 'sp', name: 'Sam', initials: 'SP', wake: 1.05 },
  { id: 'gk', name: 'Grace', initials: 'GK', wake: 1.2, snooze: 0.6 },
  { id: 'lr', name: 'Leo', initials: 'LR', wake: 1.38 },
  { id: 'ov', name: 'Olivia', initials: 'OV', wake: 1.55, snooze: 0.95 },
  { id: 'qy', name: 'Quinn', initials: 'QY', wake: 1.74 },
  { id: 'tc', name: 'Taylor', initials: 'TC', wake: 1.93, snooze: 1.1 },
]

function clock(min, seconds = false) {
  const total = Math.floor((ALARM_MIN + min) * 60)
  const h = Math.floor(total / 3600) % 12 || 12
  const m = String(Math.floor(total / 60) % 60).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return seconds ? `${h}:${m}:${s}` : `${h}:${m}`
}

function teamAt(t) {
  const people = TEAM.map((p) => ({
    ...p,
    status: t >= p.wake ? 'up' : p.snooze != null && t >= p.snooze ? 'snoozed' : 'asleep',
    time: clock(p.wake, true),
  }))
  const up = people.filter((p) => p.status === 'up').sort((a, b) => a.wake - b.wake)
  if (up.length) up[0].tag = 'first'
  if (up.length === people.length && up.length > 1) up[up.length - 1].tag = 'last'
  return people
}

function ListView({ people }) {
  const sorted = [...people].sort((a, b) => (a.status === 'up' ? a.wake : 99) - (b.status === 'up' ? b.wake : 99))
  return (
    <div className="list">
      {sorted.map((p) => (
        <div className="row" key={p.id}>
          <Avatar p={p} className={p.tag ?? ""} />
          <div className="row-text">
            <div className="row-name">{p.name}</div>
            <div className="row-sub">
              {p.status === 'up' ? (p.tag === 'first' ? 'First up' : p.tag === 'last' ? 'Last up' : 'Up') : p.status === 'snoozed' ? 'Snoozed' : 'Asleep'}
            </div>
          </div>
          {p.status === 'up' && <div className={`row-time ${p.tag ?? ''}`}>{p.time}</div>}
        </div>
      ))}
    </div>
  )
}

export default function App() {
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [view, setView] = useState('track')
  const [follow, setFollow] = useState(true)

  useEffect(() => {
    if (!playing) return
    let last = performance.now(), raf
    const tick = (now) => {
      const dt = (now - last) / 1000
      last = now
      setT((v) => {
        const next = Math.min(DEMO_MINUTES, v + dt / SECONDS_PER_LAP)
        if (next >= DEMO_MINUTES) setPlaying(false)
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const people = useMemo(() => teamAt(t), [t])
  const upCount = people.filter((p) => p.status === 'up').length

  const togglePlay = () => {
    if (!playing && t >= DEMO_MINUTES) { setT(0); setFollow(true) }
    setPlaying(!playing)
  }

  return (
    <div className="app">
      <header>
        <div className="seg" role="tablist">
          {['track', 'list'].map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {v === 'track' ? 'Track' : 'List'}
            </button>
          ))}
        </div>
        <div className="eyebrow">Team Alarm · {clock(0)} AM</div>
        <div className="big">{clock(t)}</div>
        <div className="sub">{upCount === people.length ? 'Everyone is up' : `${upCount} of ${people.length} up`}</div>
      </header>

      <main>
        <div className="stage" hidden={view !== 'track'}>
          <Canvas camera={{ fov: 50, position: [0, 9, 0.001] }} dpr={[1, 2]}>
            <TrackScene t={t} people={people} follow={follow} onGrab={() => setFollow(false)} onIdle={() => setFollow(true)} wire={WIRE} group={GROUP} />
          </Canvas>
          {!follow && (
            <button className="follow" onClick={() => setFollow(true)}>Follow</button>
          )}
        </div>
        {view === 'list' && <ListView people={people} />}
      </main>

      <footer>
        <button className="play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg viewBox="0 0 24 24"><path d="M7 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 7 5.5z" /></svg>
          )}
        </button>
        <input
          type="range" min={0} max={DEMO_MINUTES} step={0.01} value={t}
          style={{ '--p': `${(t / DEMO_MINUTES) * 100}%` }}
          onChange={(e) => { setPlaying(false); setT(Number(e.target.value)) }}
          aria-label="Time since alarm"
        />
        <span className="elapsed">+{Math.floor(t)}:{String(Math.floor((t % 1) * 60)).padStart(2, '0')}</span>
      </footer>
    </div>
  )
}
