import { useEffect, useRef } from 'react'

/**
 * The cover, out of focus, behind the player. A live blur is too much for a TV, so this is a
 * tiny picture stretched over the screen: the stretching does the blurring, once.
 */
export default function Backdrop({ src }: { src?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !src) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    let live = true
    img.onload = () => {
      if (!live) return
      // Down to a few pixels, then back up in small steps. Each step rounds them off more.
      let from: CanvasImageSource = img
      for (const [w, h] of [[32, 32], [8, 8], [16, 16], [32, 32], [64, 64]]) {
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const g = c.getContext('2d')!
        g.imageSmoothingQuality = 'high'
        g.drawImage(from, 0, 0, w, h)
        from = c
      }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(from, 0, 14, 64, 36, 0, 0, 128, 72)
    }
    img.src = src
    return () => {
      live = false
    }
  }, [src])
  return (
    <div className="backdrop" aria-hidden>
      <canvas ref={canvas} width={128} height={72} />
    </div>
  )
}
