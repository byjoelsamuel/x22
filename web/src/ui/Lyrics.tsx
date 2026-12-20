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
  className?: string
}

/**
 * A spring, the same shape as the one DriveSanity draws its lyrics with, so a new line glides
 * up instead of snapping. Fixed 4 ms substeps mean a slow frame can't make it overshoot.
 */
class Spring {
  value = 0
  target = 0
  private velocity = 0

  private readonly tension: number
  private readonly friction: number

  // Fields assigned in the body rather than as constructor parameter properties, which
  // tsconfig's erasableSyntaxOnly rules out.
  constructor(tension = 170, friction = 26) {
    this.tension = tension
    this.friction = friction
  }

  snap(to: number) {
    this.value = to
    this.target = to
    this.velocity = 0
  }

  step(dtMs: number) {
    let left = Math.min(Math.max(dtMs, 0), 64) / 1000
    while (left > 0) {
      const h = Math.min(left, 0.004)
      this.velocity += (this.tension * (this.target - this.value) - this.friction * this.velocity) * h
      this.value += this.velocity * h
      left -= h
    }
  }
}

/**
 * Time-synced lyrics beside the artwork, the way Apple Music shows them: the line being sung
 * is bright and full size, its neighbours shrink and fade, and the column glides between them.
 *
 * The position has to be worked out here rather than read from the player. p.time only moves
 * on the audio element's timeupdate (about four times a second) and an external player is
 * polled once a second, so lines driven straight off it would arrive late and in visible
 * steps. Instead the last known position seeds a clock that runs on from it, and the whole
 * thing animates by writing transforms in a rAF loop — no React render per frame.
 */
export default function Lyrics({ title, artist, album, duration, time, playing, onSeek, className = '' }: LyricsProps) {
  const [state, setState] = useState<LyricsState>({ status: 'loading' })
  const stackRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)

  // Where playback was the last time we heard, and when that was.
  const clock = useRef({ posMs: 0, atMs: 0, playing: false })
  clock.current = { posMs: time * 1000, atMs: performance.now(), playing }

  const song = { title, artist, album, duration }

  useEffect(() => {
    setState(lyricsFor(song))
    return onLyrics(() => setState(lyricsFor(song)))
    // Re-asked per song, not per render; the fields below are the whole identity of one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, artist, album, duration])

  const lines = state.status === 'ready' ? state.lines : null

  useEffect(() => {
    if (!lines) return
    const stack = stackRef.current
    const view = viewRef.current
    if (!stack || !view) return

    const items = Array.from(stack.children) as HTMLElement[]
    // Someone who has asked for less motion still wants the words, just not the glide, so
    // every line lands the way a seek does.
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const scroll = new Spring()
    const emphasis = lines.map(() => new Spring())
    let shown = -1
    let last = 0
    let frame = 0

    // Centres come from layout, and the size change is a transform, so growing the current
    // line never reflows the ones under it.
    const centres = () => items.map((el) => el.offsetTop + el.offsetHeight / 2)
    let centre = centres()
    const remeasure = new ResizeObserver(() => {
      centre = centres()
    })
    remeasure.observe(stack)

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const dt = last === 0 ? 0 : now - last
      last = now

      const c = clock.current
      const posMs = c.posMs + (c.playing ? now - c.atMs : 0)
      const index = indexAt(lines, posMs)
      // A seek or a new song should land, not scroll through everything in between.
      const jump = reduced || shown < 0 || Math.abs(index - shown) > 2
      shown = index

      for (let i = 0; i < emphasis.length; i += 1) {
        const goal = i === index ? 1 : 0
        if (jump || Math.abs(i - index) > 4) emphasis[i].snap(goal)
        else {
          emphasis[i].target = goal
          emphasis[i].step(dt)
        }
      }

      if (jump) scroll.snap(centre[index] ?? 0)
      else {
        scroll.target = centre[index] ?? 0
        scroll.step(dt)
      }

      stack.style.transform = `translateY(${view.clientHeight / 2 - scroll.value}px)`
      for (let i = 0; i < items.length; i += 1) {
        // Only the handful of lines around the current one can be seen; skip the rest so a
        // six-minute song with 90 lines still costs nothing per frame.
        if (Math.abs(i - index) > 5) {
          if (items[i].style.opacity !== '0') items[i].style.opacity = '0'
          continue
        }
        const e = Math.min(Math.max(emphasis[i].value, 0), 1)
        // Fade with distance from the centre as well, so lines dissolve at the edges rather
        // than being chopped off by the mask.
        const d = Math.abs(centre[i] - scroll.value)
        const edge = Math.min(Math.max(1 - d / (view.clientHeight / 2), 0), 1)
        items[i].style.opacity = String((0.28 + 0.72 * e) * edge)
        items[i].style.transform = `scale(${0.84 + 0.16 * e})`
      }
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      remeasure.disconnect()
    }
  }, [lines])

  if (state.status !== 'ready') {
    const note =
      state.status === 'loading'
        ? 'Finding lyrics'
        : state.status === 'none'
          ? 'No timed lyrics for this song'
          : 'Lyrics need an internet connection'
    return (
      <div className={`np-lyrics ${className}`.trim()}>
        <p className="muted small np-lyrics-note">{note}</p>
      </div>
    )
  }

  return (
    <div className={`np-lyrics ${className}`.trim()} ref={viewRef} aria-label="Lyrics" role="region">
      <div className="np-lyrics-stack" ref={stackRef}>
        {/* Each line is a real button so it can be tapped to jump there, and reached by
            keyboard. Without a seek it stays a button but disabled, which keeps the element
            count and ordering the same as what the rAF loop walks. */}
        {state.lines.map((line, i) => (
          <button
            type="button"
            className="np-lyrics-line"
            key={`${line.atMs}-${i}`}
            disabled={!onSeek}
            onClick={onSeek ? () => onSeek(line.atMs / 1000) : undefined}
          >
            {line.text}
          </button>
        ))}
      </div>
    </div>
  )
}
