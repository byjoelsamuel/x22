import { useEffect, useState } from 'react'
import { getEngine } from '../audio/engine'
import { useBack } from '../state/back'
import { usePlayer } from '../state/player'
import type { NowPlayingView } from '../state/source'
import DitherImage from './DitherImage'
import { useSwipe } from './gestures'
import { IconBack, IconHeart, IconMoon, IconQueue, IconRepeat, IconShuffle } from './icons'
import TrackList from './TrackList'
import Visualizer from './Visualizer'

const SLEEP_OPTIONS: { label: string; value: number | 'track' | null }[] = [
  { label: 'Off', value: null },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '60 min', value: 60 },
  { label: 'End of track', value: 'track' },
]

/** Everything the player can do that isn't on its face: like, shuffle, repeat, queue, sleep. */
export default function PlayerMenu({ np, onClose }: { np: NowPlayingView; onClose: () => void }) {
  const p = usePlayer()
  const [queue, setQueue] = useState(false)
  const [, tick] = useState(0)
  const [dy, setDy] = useState(0)
  const swipe = useSwipe(
    (dir) => {
      if (dir !== 'down') return false
      onClose()
    },
    (_x, y) => setDy(Math.max(0, y)),
  )
  useBack(true, onClose)
  useBack(queue, () => setQueue(false))

  // Keep the minutes left up to date.
  useEffect(() => {
    if (!p.sleepAt || p.sleepAt < 0) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [p.sleepAt])

  const song = np.isX22 ? p.queue[p.index] : undefined
  const outRate = song ? getEngine().sampleRate : null
  const sleepLeft =
    p.sleepAt === -1 ? 'End of track' : p.sleepAt ? `${Math.max(0, Math.ceil((p.sleepAt - Date.now()) / 60000))} min left` : 'Off'

  return (
    <>
      <button className="np-scrim" aria-label="Close menu" onClick={onClose} />
      <div className="np-menu" role="dialog" aria-label="Player menu" style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}>
        <div
          className="np-menu-head"
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerCancel}
        >
          {queue ? (
            <button className="icon-btn" aria-label="Back to menu" onClick={() => setQueue(false)}>
              <IconBack />
            </button>
          ) : (
            <DitherImage src={np.cover} dither={false} className="np-menu-art" />
          )}
          <div className="np-text">
            <strong>{queue ? 'Up next' : np.title}</strong>
            <span className="muted small">{queue ? `${p.queue.length} songs` : [np.artist, np.album].filter(Boolean).join(' · ')}</span>
          </div>
          {song && <Visualizer playing={np.playing} />}
        </div>

        <div className="np-menu-body">
          {queue ? (
            <TrackList songs={p.queue} onPick={p.playAt} />
          ) : (
            <>
              {song && (
                <div className="np-rows">
                  <button className={`np-row ${song.starred ? 'on' : ''}`} aria-pressed={!!song.starred} onClick={() => void p.toggleLike()}>
                    <IconHeart filled={!!song.starred} />
                    <span>{song.starred ? 'Liked' : 'Like'}</span>
                  </button>
                  <button className={`np-row ${p.shuffle ? 'on' : ''}`} aria-pressed={p.shuffle} onClick={p.toggleShuffle}>
                    <IconShuffle />
                    <span>Shuffle</span>
                    <span className="value">{p.shuffle ? 'On' : 'Off'}</span>
                  </button>
                  <button
                    className={`np-row ${p.repeat !== 'off' ? 'on' : ''}`}
                    onClick={() => p.setRepeat(p.repeat === 'off' ? 'all' : p.repeat === 'all' ? 'one' : 'off')}
                  >
                    <IconRepeat />
                    <span>Repeat</span>
                    <span className="value">{p.repeat === 'off' ? 'Off' : p.repeat === 'all' ? 'All' : 'This song'}</span>
                  </button>
                  <button className="np-row" onClick={() => setQueue(true)}>
                    <IconQueue />
                    <span>Up next</span>
                    <span className="value">{Math.max(0, p.queue.length - p.index - 1)} songs</span>
                  </button>
                </div>
              )}
              <div className="np-rows">
                <div className={`np-row ${p.sleepAt ? 'on' : ''}`}>
                  <IconMoon />
                  <span>Sleep timer</span>
                  <span className="value">{sleepLeft}</span>
                </div>
                <div className="np-sleep">
                  {SLEEP_OPTIONS.filter((o) => song || o.value !== 'track').map((o) => (
                    <button key={o.label} className="chip" onClick={() => p.setSleep(o.value)}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              {np.badge && (
                <p className="muted small mono center">{[np.badge.label, outRate && `${outRate / 1000} kHz output`].filter(Boolean).join(' · ')}</p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
