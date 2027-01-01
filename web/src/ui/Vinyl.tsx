import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { haptic } from '../native/haptics'
import { useSettings } from '../state/settings'
import { sourceActions, type NowPlayingView } from '../state/source'
import DitherImage from './DitherImage'
import { IconNext, IconPause, IconPlay, IconPrev } from './icons'
import type { ArtGestures } from './NowPlaying'
import { armAngle, armProgress, bearing, FIRST_GROOVE, LAST_GROOVE, turned } from './turntable'
import './vinyl.css'

/** One turn of a playing record. Slower than a real one, so the cover can be seen. */
const TURN_MS = 3200
/** How far a full turn by hand moves the song. */
const TURN_SECONDS = 15

const centre = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/** Spins an element, speeding up and slowing down like a real platter. */
function useSpin(playing: boolean, held: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const spin = useRef<Animation | null>(null)

  useEffect(() => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const a = calm ? null : (ref.current?.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN_MS, iterations: Infinity }) ?? null)
    if (a) {
      a.pause()
      a.playbackRate = 0
      a.currentTime = TURN_MS * 1000 // room to turn it backwards by hand
    }
    spin.current = a
    return () => a?.cancel()
  }, [])

  useEffect(() => {
    const a = spin.current
    if (!a) return
    if (held) {
      a.playbackRate = 0
      a.pause()
      return
    }
    const from = a.playbackRate
    const to = playing ? 1 : 0
    if (from === to) return
    if (playing) a.play()
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - began) / 900))
      a.playbackRate = from + (to - from) * (1 - (1 - t) ** 2)
      if (t < 1) frame = requestAnimationFrame(step)
      else if (!to) a.pause()
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, held])

  const turn = (degrees: number) => {
    const a = spin.current
    if (a) a.currentTime = Math.max(0, Number(a.currentTime ?? 0) + (degrees / 360) * TURN_MS)
  }
  return { ref, turn }
}

interface RecordProps {
  np: NowPlayingView
  gestures: ArtGestures
  scrub: number | null
  onScrub: (seconds: number | null) => void
}

/** The record. Tap it like the cover, or turn it to move through the song. */
function Record({ np, gestures, scrub, onScrub }: RecordProps) {
  const hand = useRef<{ at: number; moved: number; time: number; scrubbing: boolean } | null>(null)
  const [held, setHeld] = useState(false)
  const { ref, turn } = useSpin(np.playing, held)

  const end = (seek: boolean) => {
    const h = hand.current
    hand.current = null
    setHeld(false)
    if (!h?.scrubbing) return false
    if (seek && scrub !== null) sourceActions.seek(scrub)
    onScrub(null)
    return true
  }

  return (
    <div
      className="record"
      data-no-swipe
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        gestures.onPointerDown(e)
        if (!np.canSeek) return
        e.currentTarget.setPointerCapture?.(e.pointerId)
        hand.current = { at: bearing(centre(e.currentTarget), { x: e.clientX, y: e.clientY }), moved: 0, time: np.time, scrubbing: false }
      }}
      onPointerMove={(e) => {
        gestures.onPointerMove(e)
        const h = hand.current
        if (!h) return
        const at = bearing(centre(e.currentTarget), { x: e.clientX, y: e.clientY })
        const by = turned(h.at, at)
        h.at = at
        h.moved += by
        if (!h.scrubbing && Math.abs(h.moved) < 5) return
        if (!h.scrubbing) {
          h.scrubbing = true
          gestures.onPointerLeave() // no longer a press
          setHeld(true)
          haptic()
        }
        turn(by)
        onScrub(Math.max(0, Math.min(np.duration, h.time + (h.moved / 360) * TURN_SECONDS)))
      }}
      onPointerUp={(e) => {
        if (!end(true)) gestures.onPointerUp(e)
      }}
      onPointerCancel={() => {
        end(false)
        gestures.onPointerLeave()
      }}
    >
      <div className="record-disc" ref={ref}>
        <div className="record-label">
          <DitherImage src={np.cover} grid={96} className="record-art" />
          <div className="record-text" aria-hidden>
            <span className="dot">x22</span>
            <strong>{np.title}</strong>
            <span>{np.artist}</span>
          </div>
        </div>
      </div>
      <div className="record-shine" />
    </div>
  )
}

/** The arm shows how far the song is. Drag it to jump, or lift it off the record to pause. */
function Arm({ np, scrub, onScrub }: { np: NowPlayingView | null; scrub: number | null; onScrub: (seconds: number | null) => void }) {
  const [dragged, setDragged] = useState<number | null>(null)
  const grab = useRef<{ offset: number; from: number } | null>(null)
  const pivot = useRef<SVGCircleElement>(null)
  const time = scrub ?? np?.time ?? 0
  const onRecord = !!np && (np.playing || scrub !== null)
  const angle = dragged ?? (onRecord ? armAngle(time / (np.duration || Infinity)) : 0)
  // Straight down is 0, and it turns towards the record.
  const pointer = (e: PointerEvent) => bearing(centre(pivot.current!), { x: e.clientX, y: e.clientY }) - 180
  const lifted = (a: number) => a < FIRST_GROOVE - 3

  const release = () => {
    const g = grab.current
    grab.current = null
    setDragged(null)
    onScrub(null)
    if (!g || !np || dragged === null) return
    haptic('medium')
    if (Math.abs(dragged - g.from) < 1.5) sourceActions.toggle() // just a tap
    else if (lifted(dragged)) {
      if (np.playing) sourceActions.toggle()
    } else {
      if (np.canSeek) sourceActions.seek(armProgress(dragged) * np.duration)
      if (!np.playing) sourceActions.toggle()
    }
  }

  return (
    <>
      <svg className="arm-base" viewBox="0 0 1120 1000" aria-hidden>
        <circle cx="980" cy="115" r="104" className="arm-plate" />
        <circle cx="980" cy="115" r="78" className="arm-ring" />
        <rect x="966" y="640" width="28" height="70" rx="14" className="arm-plate" />
        <circle ref={pivot} cx="980" cy="115" r="4" fill="none" />
      </svg>
      <svg className={`arm ${dragged !== null || scrub !== null ? 'held' : ''}`} viewBox="0 0 1120 1000" aria-hidden style={{ transform: `rotate(${angle.toFixed(2)}deg)` }}>
        <defs>
          <linearGradient id="arm-metal">
            <stop offset="0" stopColor="#77797f" />
            <stop offset="0.35" stopColor="#f4f5f7" />
            <stop offset="0.65" stopColor="#c3c5ca" />
            <stop offset="1" stopColor="#5d5f65" />
          </linearGradient>
        </defs>
        <rect x="940" y="8" width="80" height="62" rx="14" className="arm-dark" />
        <rect x="940" y="30" width="80" height="6" className="arm-accent" />
        <rect x="970" y="60" width="20" height="60" fill="url(#arm-metal)" />
        <circle cx="980" cy="115" r="46" className="arm-dark" />
        <circle cx="980" cy="115" r="17" fill="url(#arm-metal)" />
        <path d="M980 158V700q0 22-12 42l-10 18" fill="none" stroke="#5d5f65" strokeWidth="18" strokeLinecap="round" />
        <path d="M980 158V700q0 22-12 42l-10 18" fill="none" stroke="#e3e4e8" strokeWidth="8" strokeLinecap="round" />
        <g transform="rotate(27 958 760)">
          <rect x="930" y="748" width="56" height="112" rx="12" className="arm-dark" />
          <circle cx="958" cy="836" r="7" className="arm-accent" />
          <path d="M986 800h26" stroke="#5d5f65" strokeWidth="7" strokeLinecap="round" />
        </g>
        <path
          d="M980 40V760l-40 100"
          className="arm-grip"
          data-no-swipe
          onPointerDown={(e) => {
            if (!np) return
            e.currentTarget.setPointerCapture?.(e.pointerId)
            grab.current = { offset: turned(angle, pointer(e)), from: angle }
            setDragged(angle)
          }}
          onPointerMove={(e) => {
            if (!grab.current || !np) return
            const a = Math.min(LAST_GROOVE, Math.max(0, turned(grab.current.offset, pointer(e))))
            setDragged(a)
            onScrub(np.canSeek && !lifted(a) && Math.abs(a - grab.current.from) >= 1.5 ? armProgress(a) * np.duration : null)
          }}
          onPointerUp={release}
          onPointerCancel={() => {
            grab.current = null
            setDragged(null)
            onScrub(null)
          }}
        />
      </svg>
    </>
  )
}

export function Turntable({ np, gestures, scrub, onScrub }: Omit<RecordProps, 'np'> & { np: NowPlayingView | null }) {
  const record = useSettings((s) => s.record)
  const colour = { black: '#131316', theme: 'var(--lav)', cover: 'var(--dyn)' }[record] ?? '#131316'
  return (
    <div className="deck" style={{ '--record': colour } as CSSProperties}>
      <div className="platter dither" />
      {np && (
        <div className="lp" key={`${np.title}\n${np.artist}`}>
          <DitherImage src={np.cover} grid={128} className="sleeve" alt={np.album} />
          <Record np={np} gestures={gestures} scrub={scrub} onScrub={onScrub} />
        </div>
      )}
      <div className="spindle" />
      <Arm np={np} scrub={scrub} onScrub={onScrub} />
      {gestures.flash && <span className="np-flash dot">{gestures.flash}</span>}
    </div>
  )
}

/** Chunky buttons, like the ones on a real deck. */
export function Keys({ np }: { np: NowPlayingView }) {
  return (
    <div className="keys">
      <button className="key" onClick={sourceActions.prev} aria-label="Previous">
        <IconPrev />
      </button>
      <button className={`key key-play ${np.playing ? 'down' : ''} ${np.buffering && np.playing ? 'pulse' : ''}`} onClick={sourceActions.toggle} aria-label={np.playing ? 'Pause' : 'Play'}>
        <i className="led" />
        {np.playing ? <IconPause /> : <IconPlay />}
      </button>
      <button className="key" onClick={sourceActions.next} aria-label="Next">
        <IconNext />
      </button>
    </div>
  )
}
