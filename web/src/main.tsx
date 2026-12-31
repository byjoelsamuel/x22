import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isInstalledApp } from './native/platform'
import './ui/connect.css'
import CrashScreen from './ui/CrashScreen'

// Offline cache for the website only. The apps already carry every file, and on Android the
// cache kept showing the previous version's screens after an update.
if (import.meta.env.PROD && !isInstalledApp() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
