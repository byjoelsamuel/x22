import { isNative } from '../native/platform'

/** On a phone x22 already fills the screen, and iPhones have no such thing for web pages. */
export const canFillScreen = () => !!document.fullscreenEnabled && !isNative()

export function toggleFullscreen() {
  if (!canFillScreen()) return
  const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  void done.catch(() => {})
}

/** Calls `changed` whenever x22 starts or stops filling the screen. */
export const watchFullscreen = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed)
  return () => document.removeEventListener('fullscreenchange', changed)
}
