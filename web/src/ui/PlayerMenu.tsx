import { useEffect, useState, type ReactNode } from 'react'
import { getEngine } from '../audio/engine'
import { useBack } from '../state/back'
import { usePlayer } from '../state/player'
import { toggleCovers, useSettings } from '../state/settings'
import type { NowPlayingView } from '../state/source'
import { useSwipe } from './gestures'
import { IconAlbum, IconBack, IconCheck, IconChevron, IconHeart, IconLyrics, IconMoon, IconPicture, IconQueue, IconRepeat, IconShuffle } from './icons'
import TrackList from './TrackList'
import Visualizer from './Visualizer'

const SLEEP_OPTIONS: { label: string; value: number | 'track' | null }[] = [
  { label: 'Off', value: null },
  { label: '15 minutes', value: 15 },
  { label: '30 minutes', value: 30 },
  { label: '60 minutes', value: 60 },
  { label: 'End of track', value: 'track' },
]

interface Props {
  np: NowPlayingView
  /** The ⋯ button, which the menu grows out of. */
  from: DOMRect
  onLyrics: () => void
  onClose: () => void
}

/** Everything the player can do that isn't on its face, as a small pop-up menu. */
export default function PlayerMenu({ np, from, onLyrics, onClose }: Props) {
  const p = usePlayer()
  const { covers, vinyl, set } = useSettings()
  const [view, setView] = useState<'main' | 'sleep' | 'queue'>('main')
  const [, tick] = useState(0)
  useBack(true, onClose)
  useBack(view === 'sleep', () => setView('main'))

  // Keep the minutes left up to date.
  useEffect(() => {
    if (!p.sleepAt || p.sleepAt < 0) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [p.sleepAt])

  // Turning the phone moves the button away from under the menu.
  useEffect(() => {
    window.addEventListener('resize', onClose)
    return () => window.removeEventListener('resize', onClose)
  }, [onClose])

  if (view === 'queue') return <Queue playing={np.playing} onClose={onClose} />

  const song = np.isX22 ? p.queue[p.index] : undefined
  const outRate = song ? getEngine().sampleRate : null
  const sleepLeft = p.sleepAt === -1 ? 'End of track' : p.sleepAt ? `${Math.max(0, Math.ceil((p.sleepAt - Date.now()) / 60000))} min` : ''
  // Sideways there is no room below the button, so the menu covers it instead.
  const top = window.innerHeight < 560 ? 'calc(var(--sa-top) + 10px)' : `${from.bottom + 6}px`

  return (
    <>
      <button className="np-scrim" aria-label="Close menu" onClick={onClose} />
      <div className="np-pop" role="dialog" aria-label="Player menu" style={{ top, right: Math.max(12, window.innerWidth - from.right), maxHeight: `calc(100% - ${top} - var(--sa-bottom) - 12px)` }}>
        {view === 'sleep' ? (
          <>
            <Item icon={<IconBack />} label="Sleep timer" className="np-pop-title" onClick={() => setView('main')} />
            <hr />
            {SLEEP_OPTIONS.filter((o) => song || o.value !== 'track').map((o) => (
              <Item
                key={o.label}
                icon={(o.value === null && !p.sleepAt) || (o.value === 'track' && p.sleepAt === -1) ? <IconCheck /> : <i />}
                label={o.label}
                onClick={() => {
                  p.setSleep(o.value)
                  onClose()
                }}
              />
            ))}
          </>
        ) : (
          <>
            {song && (
              <>
                <div className="np-tiles">
                  <Tile icon={<IconHeart filled={!!song.starred} />} label={song.starred ? 'Liked' : 'Like'} on={!!song.starred} onClick={() => void p.toggleLike()} />
                  <Tile icon={<IconShuffle />} label="Shuffle" on={p.shuffle} onClick={p.toggleShuffle} />
                  <Tile
                    icon={<IconRepeat />}
                    label={p.repeat === 'one' ? 'Repeat 1' : 'Repeat'}
                    on={p.repeat !== 'off'}
                    onClick={() => p.setRepeat(p.repeat === 'off' ? 'all' : p.repeat === 'all' ? 'one' : 'off')}
                  />
                </div>
                <hr />
              </>
            )}
            <Item
              icon={<IconLyrics />}
              label="Lyrics"
              onClick={() => {
                onClose()
                onLyrics()
              }}
            />
            {song && <Item icon={<IconQueue />} label="Up next" value={String(Math.max(0, p.queue.length - p.index - 1))} onClick={() => setView('queue')} />}
            <Item icon={<IconMoon />} label="Sleep timer" value={sleepLeft} more onClick={() => setView('sleep')} />
            <hr />
            <Item icon={<IconPicture />} label="Original cover" value={covers === 'original' ? <IconCheck /> : ''} pressed={covers === 'original'} onClick={toggleCovers} />
            <Item icon={<IconAlbum />} label="Vinyl mode" value={vinyl ? <IconCheck /> : ''} pressed={vinyl} onClick={() => set({ vinyl: !vinyl })} />
            {np.badge && <p className="np-pop-note">{[np.badge.label, outRate && `${outRate / 1000} kHz output`].filter(Boolean).join(' · ')}</p>}
          </>
        )}
      </div>
    </>
  )
}

function Item(props: { icon: ReactNode; label: string; value?: ReactNode; more?: boolean; pressed?: boolean; className?: string; onClick: () => void }) {
  return (
    <button className={`np-item ${props.className ?? ''}`} aria-pressed={props.pressed} onClick={props.onClick}>
      {props.icon}
      <span>{props.label}</span>
      <span className="value">{props.value}</span>
      {props.more && <IconChevron className="np-item-more" />}
    </button>
  )
}

function Tile({ icon, label, on, onClick }: { icon: ReactNode; label: string; on: boolean; onClick: () => void }) {
  return (
    <button className={`np-tile ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

/** The queue is a list, so it gets a sheet of its own. */
function Queue({ playing, onClose }: { playing: boolean; onClose: () => void }) {
  const p = usePlayer()
  const [dy, setDy] = useState(0)
  const swipe = useSwipe(
    (dir) => {
      if (dir !== 'down') return false
      onClose()
    },
    (_x, y) => setDy(Math.max(0, y)),
  )
  return (
    <>
      <button className="np-scrim dim" aria-label="Close queue" onClick={onClose} />
      <div className="np-menu" role="dialog" aria-label="Up next" style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}>
        <div className="np-menu-head" onPointerDown={swipe.onPointerDown} onPointerMove={swipe.onPointerMove} onPointerUp={swipe.onPointerUp} onPointerCancel={swipe.onPointerCancel}>
          <span className="grabber" aria-hidden />
          <div className="np-text">
            <strong>Up next</strong>
            <span className="muted small">{p.queue.length} songs</span>
          </div>
          <Visualizer playing={playing} />
        </div>
        <div className="np-menu-body">
          <TrackList songs={p.queue} onPick={p.playAt} />
        </div>
      </div>
    </>
  )
}
