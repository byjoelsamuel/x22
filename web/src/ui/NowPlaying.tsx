import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { openExternalApp, useExternal } from '../native/external'
import { usePlayer } from '../state/player'
import { toggleCovers, useSettings, type GestureAction } from '../state/settings'
import { sourceActions, useNowPlaying, type NowPlayingView } from '../state/source'
import DitherImage from './DitherImage'
import { useSwipe } from './gestures'
import { haptic } from '../native/haptics'
import { fmtTime } from './format'
import FullscreenButton from './FullscreenButton'
import { IconBackward, IconDown, IconForward, IconLyrics, IconMore, IconPauseBig, IconPlayBig } from './icons'
import Lyrics from './Lyrics'
import PlayerMenu from './PlayerMenu'
import { Keys, Turntable } from './Vinyl'
import './player.css'

function runGesture(action: GestureAction) {
  // Transport gestures follow whatever is playing (x22 or another app); like is homelab-only.
  if (action === 'toggle') sourceActions.toggle()
  else if (action === 'next') sourceActions.next()
  else if (action === 'prev') sourceActions.prev()
  else if (action === 'like') void usePlayer.getState().toggleLike()
  else if (action === 'art') toggleCovers()
}

export type ArtGestures = ReturnType<typeof useGestures>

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
    onPointerLeave: () => {
      if (hold.current) clearTimeout(hold.current)
    },
  }
}

/** Progress as a thick bar: tap or drag anywhere on it. */
function SeekBar({ np, scrub, setScrub }: { np: NowPlayingView; scrub: number | null; setScrub: (v: number | null) => void }) {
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

/** The deck without a record on it. */
function NothingOn() {
  const canControlApps = useExternal((e) => e.available && e.granted)
  return (
    <div className="np-empty">
      <h1 className="np-title">Nothing on</h1>
      <p>{canControlApps ? 'Play something in x22 or another app' : 'Play something from your library'}</p>
      {canControlApps && (
        <button className="pill" onClick={() => void openExternalApp()}>
          Open YouTube Music
        </button>
      )}
    </div>
  )
}

/**
 * The full-screen player. Only what you need while listening is on it; the rest is one tap
 * away in PlayerMenu.
 */
export default function NowPlaying({ onClose, onLyrics }: { onClose: () => void; onLyrics: () => void }) {
  const np = useNowPlaying(800)
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const [scrub, setScrub] = useState<number | null>(null)
  const vinyl = useSettings((s) => s.vinyl)
  const words = useSettings((s) => s.vinyl && s.vinylLyrics)
  // Beside the record there is room for the lyrics. Otherwise they are a screen of their own.
  const showLyrics = vinyl ? () => useSettings.setState({ vinylLyrics: !words }) : onLyrics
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
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (menu ? setMenu(null) : onClose())
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, menu])

  if (!np && !vinyl) return null
  return (
    <>
      <div
        className={`np ${vinyl ? 'vinyl' : ''} ${words && np ? 'with-words' : ''}`}
        role="dialog"
        aria-label="Now playing"
        style={dy ? { transform: `translateY(${dy}px)`, opacity: 1 - dy / 600, transition: 'none' } : undefined}
        onPointerDown={swipe.onPointerDown}
        onPointerMove={swipe.onPointerMove}
        onPointerUp={swipe.onPointerUp}
        onPointerCancel={swipe.onPointerCancel}
      >
        <div className="np-bg" aria-hidden>
          {np?.cover && <img key={np.cover} src={np.cover} alt="" />}
        </div>

        <header className="np-top">
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <IconDown />
          </button>
          {np && (
            <>
              <FullscreenButton />
              <button className={`icon-btn ${words ? 'on' : ''}`} onClick={showLyrics} aria-label="Lyrics" aria-pressed={vinyl ? words : undefined}>
                <IconLyrics width={28} height={28} />
              </button>
              <button className="icon-btn" onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())} aria-label="More">
                <IconMore width={28} height={28} />
              </button>
            </>
          )}
        </header>

        {vinyl && (
          <div className="np-art-wrap">
            <Turntable np={np} gestures={g} scrub={scrub} onScrub={setScrub} />
          </div>
        )}
        {np && !vinyl && (
          <div
            className="np-art-wrap"
            onPointerDown={g.onPointerDown}
            onPointerMove={g.onPointerMove}
            onPointerUp={g.onPointerUp}
            onPointerCancel={g.onPointerLeave}
            onPointerLeave={g.onPointerLeave}
            onContextMenu={(e) => e.preventDefault()}
          >
            <DitherImage src={np.cover} grid={128} className="np-art" alt={np.album} />
            {g.flash && <span className="np-flash dot">{g.flash}</span>}
          </div>
        )}

        {np ? (
          <>
            <div className="np-meta">
              <h1 className="np-title">{np.title}</h1>
              <p className="np-artist">{np.artist}</p>
              {words && (
                <div className="np-words" data-no-swipe>
                  <Lyrics
                    key={`${np.title}\n${np.artist}`}
                    title={np.title}
                    artist={np.artist}
                    album={np.album}
                    duration={np.duration}
                    time={np.time}
                    playing={np.playing}
                    onSeek={np.canSeek ? sourceActions.seek : undefined}
                  />
                </div>
              )}
              {(np.error ?? np.notice) && <p className={`np-status ${np.error ? 'error' : ''}`}>{np.error ?? np.notice}</p>}
            </div>

            {/* On the deck the buttons are nearest the thumb. */}
            {vinyl && <SeekBar np={np} scrub={scrub} setScrub={setScrub} />}
            {vinyl ? (
              <Keys np={np} />
            ) : (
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
            )}
            {!vinyl && <SeekBar np={np} scrub={scrub} setScrub={setScrub} />}
          </>
        ) : (
          <NothingOn />
        )}
      </div>
      {menu && np && <PlayerMenu np={np} from={menu} onLyrics={showLyrics} onClose={() => setMenu(null)} />}
    </>
  )
}
