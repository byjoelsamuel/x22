import { useSyncExternalStore } from 'react'
import { canFillScreen, toggleFullscreen, watchFullscreen } from './fullscreen'
import { IconFullscreen, IconFullscreenExit } from './icons'

export default function FullscreenButton() {
  const on = useSyncExternalStore(watchFullscreen, () => !!document.fullscreenElement)
  if (!canFillScreen()) return null
  const name = on ? 'Exit full screen' : 'Full screen'
  return (
    <button className="icon-btn" onClick={toggleFullscreen} aria-label={name} title={`${name} (F)`}>
      {on ? <IconFullscreenExit /> : <IconFullscreen />}
    </button>
  )
}
