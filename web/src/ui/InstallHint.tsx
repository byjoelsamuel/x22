import { isIOS, isNative, isStandalone } from '../native/platform'
import { useSettings } from '../state/settings'

/** iPhone has no install prompt, so say once how to put x22 on the Home Screen. */
export default function InstallHint() {
  const hidden = useSettings((s) => s.installHintSeen)
  if (hidden || isNative() || !isIOS() || isStandalone()) return null
  return (
    <section className="card update-banner">
      <div className="row">
        <span>
          <strong>Add x22 to your Home Screen</strong>
          <br />
          <span className="muted small">Tap Share, then “Add to Home Screen”. It opens full screen, like an app.</span>
        </span>
        <button className="pill" onClick={() => useSettings.getState().set({ installHintSeen: true })}>
          Got it
        </button>
      </div>
    </section>
  )
}
