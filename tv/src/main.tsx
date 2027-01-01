import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/doto/wght.css'
import '@fontsource-variable/space-grotesk/wght.css'
import '@fontsource/space-mono/400.css'
import '../../web/src/index.css'
import './tv.css'
import CrashScreen from '../../web/src/ui/CrashScreen'
import { useSettings } from '../../web/src/state/settings'
import App from './App'

// TVs say they prefer light, but a dark room doesn't.
if (useSettings.getState().theme === 'system') useSettings.setState({ theme: 'dark' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
