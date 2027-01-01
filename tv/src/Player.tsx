import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { usePlayer } from '../../web/src/state/player'
import { useSettings } from '../../web/src/state/settings'
import { sourceActions, useNowPlaying, type NowPlayingView } from '../../web/src/state/source'
import DitherImage from '../../web/src/ui/DitherImage'
import { fmtTime } from '../../web/src/ui/format'
import { IconAlbum, IconHeart, IconLyrics, IconNext, IconPause, IconPlay, IconPrev, IconQueue, IconRepeat, IconShuffle } from '../../web/src/ui/icons'
import { Turntable } from '../../web/src/ui/Vinyl'
import Backdrop from './Backdrop'
import { useConverted } from './engine'
import { useNav } from './nav'
import { buttonFor } from './remote'

const noop = () => {}
/** The record can't be touched on a TV. */
const NO_GESTURES = { onPointerDown: noop, onPointerMove: noop, onPointerUp: noop, onPointerLeave: noop, onContextMenu: noop, flash: null }
const REST_MS = 7000

export default function Player() {
  const np = useNowPlaying(700)
  const vinyl = useSettings((s) => s.vinyl)
  const back = useNav((s) => s.back)
  const scrubbing = useScrub(np)
  const resting = useRest(vinyl && !!np?.playing)
  if (!np) {
    return (
      <div className="player empty" data-screen>
        <h1>Nothing is playing</h1>
        <button className="button" onClick={back}>
          Back
        </button>
      </div>
    )
  }
  return (
    <div className={`player ${vinyl ? 'is-vinyl' : ''} ${resting ? 'resting' : ''}`} data-screen role="dialog" aria-label="Player">
      <Backdrop src={np.cover} />
      {vinyl ? (
        <div className="stage">
          <Turntable np={np} gestures={NO_GESTURES} scrub={scrubbing.at} onScrub={noop} />
        </div>
      ) : (
        <DitherImage key={np.cover} src={np.cover} grid={128} className="player-art" />
      )}
      <div className="player-words">
        <h1 className="clamp">{np.title}</h1>
        <p className="player-artist cut">{np.artist}</p>
        <p className="player-album soft cut">{np.album}</p>
        <Quality np={np} />
      </div>
      <div className="player-controls">
        <Scrubber np={np} {...scrubbing} />
        <Buttons np={np} />
      </div>
    </div>
  )
}

/** Vinyl mode tidies its buttons away when the remote is left alone. */
function useRest(on: boolean) {
  const [resting, setResting] = useState(false)
  const now = useRef(false)
  useEffect(() => {
    const rest = (v: boolean) => {
      now.current = v
      setResting(v)
    }
    if (!on) return rest(false)
    let timer = setTimeout(rest, REST_MS, true)
    const wake = (e: globalThis.KeyboardEvent) => {
      clearTimeout(timer)
      timer = setTimeout(rest, REST_MS, true)
      // The first press only brings the buttons back. Player keys and Back still do their job.
      if (now.current && ['up', 'down', 'left', 'right', 'ok'].includes(buttonFor(e) ?? '')) {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
      rest(false)
    }
    window.addEventListener('keydown', wake, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', wake, true)
    }
  }, [on])
  return resting
}

/** What is being sent to the TV: the file itself, or a copy when the TV couldn't play it. */
function Quality({ np }: { np: NowPlayingView }) {
  const converted = useConverted((s) => s.now)
  if (!np.badge) return null
  return <p className={`quality ${converted ? '' : np.badge.tier}`}>{converted ? `MP3 320 · this TV can’t play the ${np.badge.label}` : np.badge.label}</p>
}

/** Left and right on the bar move through the song, faster when held. */
function useScrub(np: NowPlayingView | null) {
  const [at, setAt] = useState<number | null>(null)
  const held = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const duration = np?.duration ?? 0
  const time = np?.time ?? 0
  const title = np?.title
  useEffect(() => {
    clearTimeout(timer.current)
    setAt(null)
    return () => clearTimeout(timer.current)
  }, [title])
  const step = useCallback(
    (direction: 1 | -1, repeat: boolean) => {
      held.current = repeat ? held.current + 1 : 0
      const to = Math.max(0, Math.min(duration - 1, (at ?? time) + direction * (held.current > 12 ? 20 : 10)))
      setAt(to)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        sourceActions.seek(to)
        // Until the song has caught up, or the bar would jump back for a moment.
        timer.current = setTimeout(() => setAt(null), 400)
      }, 450)
    },
    [at, time, duration],
  )
  return { at, step }
}

function Scrubber({ np, at, step }: { np: NowPlayingView; at: number | null; step: (d: 1 | -1, repeat: boolean) => void }) {
  const time = at ?? np.time
  const part = np.duration ? Math.min(1, time / np.duration) : 0
  const keys = (e: KeyboardEvent) => {
    const b = buttonFor(e.nativeEvent)
    if (b !== 'left' && b !== 'right') return
    e.preventDefault()
    e.nativeEvent.stopImmediatePropagation()
    step(b === 'left' ? -1 : 1, e.repeat)
  }
  return (
    <div
      className="scrubber"
      role="slider"
      tabIndex={0}
      aria-label="Position"
      aria-valuemin={0}
      aria-valuemax={Math.round(np.duration)}
      aria-valuenow={Math.round(time)}
      aria-valuetext={`${fmtTime(time)} of ${fmtTime(np.duration)}`}
      onKeyDown={keys}
    >
      <span className="mono">{fmtTime(time)}</span>
      <span className="bar">
        <i style={{ transform: `scaleX(${part.toFixed(4)})` }} />
        <b style={{ left: `${(part * 100).toFixed(2)}%` }} />
      </span>
      <span className="mono">{fmtTime(np.duration)}</span>
    </div>
  )
}

function Round({ name, on, onClick, first, children }: { name: string; on?: boolean; onClick: () => void; first?: boolean; children: ReactNode }) {
  return (
    <button className={`round ${first ? 'big' : ''}`} aria-label={name} aria-pressed={on} data-first={first ? '' : undefined} onClick={onClick}>
      {children}
      <span className="round-name">{name}</span>
    </button>
  )
}

function Buttons({ np }: { np: NowPlayingView }) {
  const { shuffle, repeat, toggleShuffle, setRepeat, toggleLike } = usePlayer()
  const liked = usePlayer((p) => !!p.queue[p.index]?.starred)
  const vinyl = useSettings((s) => s.vinyl)
  const show = useNav((s) => s.show)
  const next = { off: 'all', all: 'one', one: 'off' } as const
  return (
    <div className="player-buttons" data-row>
      <Round name="Previous" onClick={sourceActions.prev}>
        <IconPrev />
      </Round>
      <Round name={np.playing ? 'Pause' : 'Play'} first onClick={sourceActions.toggle}>
        {np.playing ? <IconPause /> : <IconPlay />}
      </Round>
      <Round name="Next" onClick={sourceActions.next}>
        <IconNext />
      </Round>
      <span className="gap" />
      <Round name="Like" on={liked} onClick={() => void toggleLike()}>
        <IconHeart filled={liked} />
      </Round>
      <Round name="Shuffle" on={shuffle} onClick={toggleShuffle}>
        <IconShuffle />
      </Round>
      <Round name={repeat === 'one' ? 'Repeat song' : 'Repeat'} on={repeat !== 'off'} onClick={() => setRepeat(next[repeat])}>
        <IconRepeat />
      </Round>
      <Round name="Lyrics" onClick={() => show('lyrics')}>
        <IconLyrics />
      </Round>
      <Round name="Up next" onClick={() => show('queue')}>
        <IconQueue />
      </Round>
      <Round name="Vinyl" on={vinyl} onClick={() => useSettings.getState().set({ vinyl: !vinyl })}>
        <IconAlbum />
      </Round>
    </div>
  )
}
