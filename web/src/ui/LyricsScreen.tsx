import { useEffect } from 'react'
import { sourceActions, useNowPlaying } from '../state/source'
import DitherImage from './DitherImage'
import { useSwipe } from './gestures'
import { IconDown, IconPause, IconPlay } from './icons'
import Lyrics from './Lyrics'

/** Lyrics as a screen of their own: what's playing in a bar, and the words. Nothing else. */
export default function LyricsScreen({ onClose }: { onClose: () => void }) {
  const np = useNowPlaying(200)
  const swipe = useSwipe((dir) => {
    if (dir !== 'down') return false
    onClose()
  })

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  if (!np) return null
  return (
    <div className="lyrics-screen" role="dialog" aria-label="Lyrics screen">
      {/* Swipe down on the bar closes; the list below keeps its own scrolling. */}
      <header
        className="lyrics-bar"
        onPointerDown={swipe.onPointerDown}
        onPointerMove={swipe.onPointerMove}
        onPointerUp={swipe.onPointerUp}
        onPointerCancel={swipe.onPointerCancel}
      >
        <button className="icon-btn" onClick={onClose} aria-label="Back to player">
          <IconDown />
        </button>
        <DitherImage src={np.cover} grid={48} className="lyrics-art" alt="" />
        <div className="np-text">
          <h1 className="lyrics-title">{np.title}</h1>
          <p className="muted small lyrics-artist">{np.artist}</p>
        </div>
        <button className="icon-btn" onClick={sourceActions.toggle} aria-label={np.playing ? 'Pause' : 'Play'}>
          {np.playing ? <IconPause /> : <IconPlay />}
        </button>
      </header>
      {/* Keyed by song so the next one starts at the top and following again. */}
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
  )
}
