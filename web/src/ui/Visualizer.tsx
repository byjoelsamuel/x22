import { useEffect, useRef } from 'react'
import { getEngine } from '../audio/engine'
import { BAR_COUNT } from '../audio/visualizer'
import { useSettings } from '../state/settings'

/**
 * Dot-matrix level meter in x22's style: each bar is a column of squares that light up,
 * tinted with the artwork's accent colour.
 */
export default function Visualizer({ playing, rows = 5, className = '' }: { playing: boolean; rows?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const on = useSettings((s) => s.visualizer)

  useEffect(() => {
    const c = canvas.current
    if (!c || !on) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const style = getComputedStyle(document.documentElement)
    let accent = ''
    let dim = ''
    let raf = 0
    let frame = 0

    const draw = () => {
      // Paused bars don't move, so don't keep the phone awake redrawing them.
      if (playing) raf = requestAnimationFrame(draw)
      // The accent colour follows the cover, which can load after the song starts.
      if (frame++ % 30 === 0) {
        accent = style.getPropertyValue('--dyn').trim() || '#c9b8f0'
        dim = style.getPropertyValue('--line').trim() || '#2a2a2a'
      }
      const levels = playing ? getEngine().spectrum.read() : new Array(BAR_COUNT).fill(0)
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = c.clientWidth
      const h = c.clientHeight
      if (c.width !== w * dpr || c.height !== h * dpr) {
        c.width = w * dpr
        c.height = h * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const gap = 3
      const barW = (w - gap * (BAR_COUNT - 1)) / BAR_COUNT
      const cellH = (h - gap * (rows - 1)) / rows
      for (let b = 0; b < BAR_COUNT; b++) {
        const lit = Math.round((levels[b] ?? 0) * rows)
        for (let r = 0; r < rows; r++) {
          ctx.fillStyle = r < lit ? accent : dim
          ctx.fillRect(b * (barW + gap), h - (r + 1) * cellH - r * gap, barW, cellH)
        }
      }
    }
    draw()
    const redraw = () => !playing && draw()
    window.addEventListener('resize', redraw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', redraw)
    }
  }, [playing, rows, on])

  if (!on) return null
  return <canvas ref={canvas} className={`viz ${className}`} aria-hidden />
}
