import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with x22, so text never jumps while they load, or falls back when offline.
import '@fontsource-variable/doto/wght.css'
import '@fontsource-variable/space-grotesk/wght.css'
import '@fontsource/space-mono/400.css'
import '@fontsource/space-mono/700.css'
import './index.css'
import App from './App.tsx'
import { isInstalledApp, isStandalone } from './native/platform'
import './ui/connect.css'
import { bindKeyboard } from './ui/keyboard'
import CrashScreen from './ui/CrashScreen'

// Offline cache for the website only. The apps already carry every file, and on Android the
// cache kept showing the previous version's screens after an update.
if (import.meta.env.PROD && !isInstalledApp() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}

// An app doesn't zoom like a web page. In a browser tab, zooming stays available.
if (isInstalledApp() || isStandalone()) {
  document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
}

bindKeyboard()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
