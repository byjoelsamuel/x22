import { useEffect, useRef, useState } from 'react'
import { indexAt, lyricsFor, onLyrics, type LyricsState } from '../api/lrclib'

export interface LyricsProps {
  title: string
  artist: string
  album: string
  /** Song length in seconds. */
  duration: number
  /** Playback position in seconds. */
  time: number
  playing: boolean
  /** Jump to a line. Left out when the source can't seek, and the lines go inert. */
  onSeek?: (seconds: number) => void
}

/** How far down the view the current line rests: high enough to read what comes next. */
const REST = 0.32

/**
 * Time-synced lyrics as an ordinary scrolling list. It follows the song until you scroll it
 * yourself, then stays where you left it until you ask it to follow again.
 */
export default function Lyrics({ title, artist, album, duration, time, playing, onSeek }: LyricsProps) {
  const [state, setState] = useState<LyricsState>({ status: 'loading' })
  const [index, setIndex] = useState(0)
  const [following, setFollowing] = useState(true)
  const viewRef = useRef<HTMLDivElement>(null)
  const shown = useRef(-1)

  useEffect(() => {
    const song = { title, artist, album, duration }
    const read = () => setState(lyricsFor(song))
    read()
    return onLyrics(read)
  }, [title, artist, album, duration])

  const lines = state.status === 'ready' ? state.lines : null

  // `time` only arrives a few times a second, or once a second from another app, so between
  // updates a timer set for the next line's start turns it over on the beat.
  useEffect(() => {
    if (!lines) return
    const from = performance.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    const turn = () => {
      const pos = time * 1000 + (playing ? performance.now() - from : 0)
      const i = indexAt(lines, pos)
      setIndex(i)
      const next = lines[i + 1]
      if (playing && next) timer = setTimeout(turn, Math.max(16, next.atMs - pos))
    }
    turn()
    return () => clearTimeout(timer)
  }, [lines, time, playing])

  useEffect(() => {
    const view = viewRef.current
    if (!lines || !view || !following) return
    const settle = (smooth: boolean) => {
      const line = view.querySelectorAll<HTMLElement>('.lyrics-line')[index]
      if (line) view.scrollTo?.({ top: line.offsetTop - view.clientHeight * REST, behavior: smooth ? 'smooth' : 'auto' })
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    // Opening the screen or seeking lands on the line; only a step to the next one glides.
    settle(!reduced && shown.current >= 0 && Math.abs(index - shown.current) <= 2)
    shown.current = index

    // Rotating the phone rewraps every line, so find the current one again.
    let width = view.clientWidth
    let height = view.clientHeight
    const resized = new ResizeObserver(() => {
      if (view.clientWidth === width && view.clientHeight === height) return
      width = view.clientWidth
      height = view.clientHeight
      settle(false)
    })
    resized.observe(view)
    return () => resized.disconnect()
  }, [lines, index, following])

  if (!lines) {
    const note =
      state.status === 'loading'
        ? 'Finding lyrics'
        : state.status === 'none'
          ? 'No timed lyrics for this song'
          : 'Lyrics need an internet connection'
    return <p className="muted lyrics-note">{note}</p>
  }

  const letGo = () => setFollowing(false)
  return (
    <div className="lyrics">
      <div className="lyrics-view" ref={viewRef} role="region" aria-label="Lyrics" onTouchMove={letGo} onWheel={letGo}>
        {lines.map((line, i) => (
          <button
            type="button"
            className={`lyrics-line ${i === index ? 'on' : ''}`}
            key={`${line.atMs}-${i}`}
            aria-current={i === index || undefined}
            disabled={!onSeek}
            onClick={() => {
              onSeek?.(line.atMs / 1000)
              setFollowing(true)
            }}
          >
            {line.text}
          </button>
        ))}
      </div>
      {!following && (
        <button className="pill pill-on lyrics-follow" onClick={() => setFollowing(true)}>
          Follow song
        </button>
      )}
    </div>
  )
}
