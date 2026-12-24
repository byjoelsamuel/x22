import { useEffect } from 'react'
import { isIOS, isStandalone } from '../native/platform'
import { handleBack } from '../state/back'

const EDGE = 24 // px from the left where the swipe must start
const FAR = 70 // px it must travel

/**
 * Swipe in from the left edge to go back. Safari does this itself in a tab, but an iPhone app
 * on the Home Screen has no back gesture (and no back button) unless it brings its own.
 */
export function useEdgeBack() {
  useEffect(() => {
    if (!isIOS() || !isStandalone()) return
    let from: { x: number; y: number } | null = null
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      from = e.touches.length === 1 && t.clientX <= EDGE ? { x: t.clientX, y: t.clientY } : null
    }
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0]
      if (from && t.clientX - from.x > FAR && Math.abs(t.clientY - from.y) < (t.clientX - from.x) / 2) handleBack()
      from = null
    }
    const cancel = () => (from = null)
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', cancel)
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [])
}
