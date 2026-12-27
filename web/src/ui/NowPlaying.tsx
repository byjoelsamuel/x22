import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { usePlayer } from '../state/player'
import { useSettings, type GestureAction } from '../state/settings'
import { sourceActions, useNowPlaying, type NowPlayingView } from '../state/source'
import DitherImage from './DitherImage'
import { useSwipe } from './gestures'
import { haptic } from '../native/haptics'
import { fmtTime } from './format'
import { IconBackward, IconDown, IconForward, IconLyrics, IconMore, IconPauseBig, IconPlayBig } from './icons'
import PlayerMenu from './PlayerMenu'
import './player.css'

function runGesture(action: GestureAction) {
  // Transport gestures follow whatever is playing (x22 or another app); like is homelab-only.
  if (action === 'toggle') sourceActions.toggle()
  else if (action === 'next') sourceActions.next()
  else if (action === 'prev') sourceActions.prev()
  else if (action === 'like') void usePlayer.getState().toggleLike()
  else if (action === 'art') useSettings.getState().set({ ditherPlayer: !useSettings.getState().ditherPlayer })
}

/** Tap / double / triple tap and hold on the artwork — like pinching an earbud stem. */
function useGestures() {
  const gestures = useSettings((s) => s.gestures)
  const taps = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const downAt = useRef<{ x: number; y: number } | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const fire = (a: GestureAction, label: string) => {
    if (a === 'none') return
    haptic('medium')
    runGesture(a)
    setFlash(label)
    setTimeout(() => setFlash(null), 600)
  }

  return {
    flash,
    onPointerDown: (e: PointerEvent) => {
      downAt.current = { x: e.clientX, y: e.clientY }
      held.current = false
      hold.current = setTimeout(() => {
        held.current = true
        fire(gestures.hold, 'hold')
      }, 550)
    },
    // Once the finger moves it is a swipe, not a hold.
    onPointerMove: (e: PointerEvent) => {
      const d = downAt.current
      if (d && hold.current && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) clearTimeout(hold.current)
    },
    onPointerUp: (e: PointerEvent) => {
      if (hold.current) clearTimeout(hold.current)
      if (held.current) return
      // A drag (e.g. swiping the player closed) is not a tap.
      const d = downAt.current
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return
      taps.current += 1
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        const n = taps.current
        taps.current = 0
        if (n === 1) fire(gestures.tap, '•')
        else if (n === 2) fire(gestures.doubleTap, '••')
        else fire(gestures.tripleTap, '•••')
      }, 260)
    },
    onPointerLeave: () => hold.current && clearTimeout(hold.current),
  }
}

/** Progress as a thick bar: tap or drag anywhere on it. */
function SeekBar({ np }: { np: NowPlayingView }) {
  const [scrub, setScrub] = useState<number | null>(null)
  const total = np.duration || 1
  const now = Math.min(scrub ?? np.time, total)
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) * total
  }
  return (
    <div className="np-seek">
      <div
        className={`np-bar ${scrub !== null ? 'held' : ''}`}
        data-no-swipe
        aria-disabled={!np.canSeek}
        onPointerDown={(e) => {
          if (!np.canSeek) return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          setScrub(at(e))
        }}
        onPointerMove={(e) => scrub !== null && setScrub(at(e))}
        onPointerUp={(e) => {
          if (scrub === null) return
          sourceActions.seek(at(e))
          setScrub(null)
        }}
        onPointerCancel={() => setScrub(null)}
      >
        <div className="np-track">
          <div className="np-fill" style={{ width: `${(now / total) * 100}%` }} />
        </div>
        <input
          type="range"
          min={0}
          max={total}
          step={5}
          value={now}
          disabled={!np.canSeek}
          onChange={(e) => sourceActions.seek(parseFloat(e.target.value))}
          aria-label="Seek"
          aria-valuetext={`${fmtTime(now)} of ${fmtTime(np.duration)}`}
        />
      </div>
      <div className="np-times">
        <span>{fmtTime(now)}</span>
        <span className="np-quality">{np.badge && np.badge.tier !== 'lossy' ? np.badge.label : ''}</span>
        <span>−{fmtTime(Math.max(0, np.duration - now))}</span>
      </div>
    </div>
  )
}

/**
 * The full-screen player. Only what you need while listening is on it; the rest is one tap
 * away in PlayerMenu.
 */
export default function NowPlaying({ onClose, onLyrics }: { onClose: () => void; onLyrics: () => void }) {
  const np = useNowPlaying(800)
  const dither = useSettings((s) => s.ditherPlayer)
  const [menu, setMenu] = useState(false)
  const g = useGestures()
  const [dy, setDy] = useState(0)
  const swipe = useSwipe(
    (dir) => {
      if (dir !== 'down') return false
      onClose()
    },
    (_x, y) => setDy(Math.max(0, Math.min(240, y))),
  )

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (menu ? setMenu(false) : onClose())
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, menu])

  if (!np) return null
  return (
    <>
      <div
        className="np"
        role="dialog"
        aria-label="Now playing"
        style={dy ? { transform: `translateY(${dy}px)`, opacity: 1 - dy / 600, transition: 'none' } : undefined}
        onPointerDown={swipe.onPointerDown}
        onPointerMove={swipe.onPointerMove}
        onPointerUp={swipe.onPointerUp}
        onPointerCancel={swipe.onPointerCancel}
      >
        <div className="np-bg" aria-hidden>
          {np.cover && <img key={np.cover} src={np.cover} alt="" />}
        </div>

        <header className="np-top">
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <IconDown />
          </button>
          <button className="icon-btn" onClick={onLyrics} aria-label="Lyrics">
            <IconLyrics width={28} height={28} />
          </button>
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label="More">
            <IconMore width={28} height={28} />
          </button>
        </header>

        <div
          className="np-art-wrap"
          onPointerDown={g.onPointerDown}
          onPointerMove={g.onPointerMove}
          onPointerUp={g.onPointerUp}
          onPointerCancel={g.onPointerLeave}
          onPointerLeave={g.onPointerLeave}
          onContextMenu={(e) => e.preventDefault()}
        >
          <DitherImage src={np.cover} grid={128} dither={dither} className="np-art" alt={np.album} />
          {g.flash && <span className="np-flash dot">{g.flash}</span>}
        </div>

        <div className="np-meta">
          <h1 className="np-title">{np.title}</h1>
          <p className="np-artist">{np.artist}</p>
          {(np.error ?? np.notice) && <p className={`np-status ${np.error ? 'error' : ''}`}>{np.error ?? np.notice}</p>}
        </div>

        <div className="np-controls">
          <button onClick={sourceActions.prev} aria-label="Previous">
            <IconBackward />
          </button>
          <button className={np.buffering && np.playing ? 'pulse' : ''} onClick={sourceActions.toggle} aria-label={np.playing ? 'Pause' : 'Play'}>
            {np.playing ? <IconPauseBig /> : <IconPlayBig />}
          </button>
          <button onClick={sourceActions.next} aria-label="Next">
            <IconForward />
          </button>
        </div>

        <SeekBar np={np} />
      </div>
      {menu && <PlayerMenu np={np} onClose={() => setMenu(false)} />}
    </>
  )
}
