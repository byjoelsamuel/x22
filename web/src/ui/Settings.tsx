import { useState, type ChangeEvent } from 'react'
import { parseAutoEq } from '../audio/eq'
import { useAuth } from '../state/auth'
import { eqStatusText, openAccessSettings, openExternalApp, useExternal } from '../native/external'
import { isNative } from '../native/platform'
import { disconnectHomelab, useUi } from '../state/ui'
import { GESTURE_ACTIONS, useSettings, type GestureAction, type SettingsState } from '../state/settings'
import { Switch } from './Home'
import Colours from './Colours'
import PlaybackCheck from './PlaybackCheck'
import Screen from './Screen'
import Updates from './Updates'

const QUALITY = [
  { value: 0, name: 'Original', hint: 'Lossless / hi-res, no transcoding' },
  { value: 320, name: '320k', hint: 'Near-transparent' },
  { value: 192, name: '192k', hint: 'Saves data' },
  { value: 128, name: '128k', hint: 'For mobile data' },
]

export default function Settings() {
  const s = useSettings()
  const creds = useAuth((a) => a.creds)
  const openConnect = useUi((u) => u.openConnect)
  const ext = useExternal()
  const [profileError, setProfileError] = useState<string | null>(null)
  const secure = typeof window !== 'undefined' && window.isSecureContext

  async function importProfile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const p = parseAutoEq(await file.text())
      s.set({ profile: { ...p, name: file.name.replace(/\.txt$/i, '').replace(/ ParametricEQ$/i, '') }, eqEnabled: true })
      setProfileError(null)
    } catch (err) {
      setProfileError((err as Error).message)
    }
  }

  return (
    <Screen title="Settings" className="settings">
      {ext.available && (
        <section className="card">
          <h2 className="label">Other apps</h2>
          <p className="muted small">
            Follow and control YouTube Music (or whatever is playing) from x22{isNative() && ' and its widget'}.
          </p>
          <Row
            label={!ext.granted ? 'Notification access' : isNative() ? 'Access granted' : 'Windows media controls'}
            hint={ext.granted ? (ext.state?.active ? `Following ${ext.state.app}` : 'Nothing playing in other apps') : 'Needed to see other players'}
          >
            {ext.granted ? (
              <button className="pill" onClick={() => void openExternalApp()}>
                Open YT Music
              </button>
            ) : (
              <button className="pill pill-solid" onClick={() => void openAccessSettings()}>
                Grant
              </button>
            )}
          </Row>
          {isNative() && (
            <Row
              label="EQ on other apps"
              hint={`Experimental · ${eqStatusText(ext.eqStatus, ext.state?.app)}. Uses your EQ, preset or IEM profile and balance — not crossfeed, mono or dither.`}
            >
              <Switch on={s.eqOtherApps} onChange={(v) => s.set({ eqOtherApps: v })} label="EQ on other apps" />
            </Row>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="label">Streaming quality</h2>
        <div className="segmented">
          {QUALITY.map((q) => (
            <button key={q.value} className={s.maxBitRate === q.value ? 'on' : ''} onClick={() => s.set({ maxBitRate: q.value })}>
              {q.name}
            </button>
          ))}
        </div>
        <p className="muted small">{QUALITY.find((q) => q.value === s.maxBitRate)?.hint}. Applies from the next track.</p>
        <Row label="Match sample rate" hint="Open audio output at the track's rate (e.g. 96 kHz) when the device allows">
          <Switch on={s.matchSampleRate} onChange={(v) => s.set({ matchSampleRate: v })} label="Match sample rate" />
        </Row>
      </section>

      <section className="card">
        <h2 className="label">IEM profile</h2>
        <p className="muted small">
          Import an AutoEq <span className="mono">ParametricEQ.txt</span> for your IEMs (from autoeq.app) to tune them to a target curve.
        </p>
        {s.profile ? (
          <div className="row">
            <span>
              <span className="badge badge-lossless">ACTIVE</span> {s.profile.name} · {s.profile.filters.length} filters
            </span>
            <button className="link" onClick={() => s.setProfile(null)}>
              Remove
            </button>
          </div>
        ) : null}
        <label className="pill file-pill">
          Import profile
          <input type="file" accept=".txt,text/plain" onChange={importProfile} hidden />
        </label>
        {profileError && <p className="error small">{profileError}</p>}
      </section>

      <section className="card">
        <h2 className="label">Dither</h2>
        <div className="segmented">
          {([0, 16, 24] as const).map((b) => (
            <button key={b} className={s.ditherBits === b ? 'on' : ''} onClick={() => s.set({ ditherBits: b })} disabled={!secure && b > 0}>
              {b ? `${b}-bit TPDF` : 'Off'}
            </button>
          ))}
        </div>
        <p className="muted small">
          {secure
            ? 'Adds triangular noise before rounding to the chosen bit depth — useful for 16-bit DACs and dongles.'
            : 'Needs HTTPS (see the deploy guide).'}
        </p>
      </section>

      <section className="card">
        <h2 className="label">Gestures</h2>
        <p className="muted small">Tap the artwork on the player like you'd pinch an earbud.</p>
        {(
          [
            ['tap', 'Tap'],
            ['doubleTap', 'Double tap'],
            ['tripleTap', 'Triple tap'],
            ['hold', 'Tap & hold'],
          ] as [keyof SettingsState['gestures'], string][]
        ).map(([key, name]) => (
          <Row key={key} label={name}>
            <select
              value={s.gestures[key]}
              onChange={(e) => s.set({ gestures: { ...s.gestures, [key]: e.target.value as GestureAction } })}
              className="select"
            >
              {GESTURE_ACTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Row>
        ))}
        <p className="muted small mono keys-hint">keys: space play · ←/→ seek · shift+←/→ track · L like</p>
      </section>

      <section className="card">
        <h2 className="label">Appearance</h2>
        <div className="segmented">
          {(['system', 'dark', 'light'] as const).map((t) => (
            <button key={t} className={s.theme === t && !s.background ? 'on' : ''} onClick={() => s.set({ theme: t, background: null })}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <Colours />
        <h3 className="label">Album covers</h3>
        <div className="segmented">
          {(['original', 'dither'] as const).map((c) => (
            <button key={c} className={s.covers === c ? 'on' : ''} onClick={() => s.set({ covers: c })}>
              {c === 'original' ? 'Original' : 'Dithered'}
            </button>
          ))}
        </div>
        <p className="muted small">
          {s.covers === 'original' ? 'The real cover of whatever is playing, everywhere in x22' : 'Covers redrawn in pastel pixels, everywhere in x22'}
        </p>
        <Row label="Vinyl mode" hint="The player becomes a turntable. Also in the player's ⋯ menu">
          <Switch on={s.vinyl} onChange={(v) => s.set({ vinyl: v })} label="Vinyl mode" />
        </Row>
        {s.vinyl && (
          <>
            <h3 className="label">Record</h3>
            <div className="segmented">
              {(['black', 'theme', 'cover'] as const).map((r) => (
                <button key={r} className={s.record === r ? 'on' : ''} onClick={() => s.set({ record: r })}>
                  {{ black: 'Black', theme: 'My colour', cover: 'From cover' }[r]}
                </button>
              ))}
            </div>
          </>
        )}
        <Row label="Dynamic colour" hint="Tint the player with a colour from the album art">
          <Switch on={s.dynamicColor} onChange={(v) => s.set({ dynamicColor: v })} label="Dynamic colour" />
        </Row>
        {isNative() && (
          <Row
            label="Draw behind the notch"
            hint="Experimental · the page runs up behind the status bar and around the camera. Controls still clear the navigation bar."
          >
            <Switch on={s.edgeToEdge} onChange={(v) => s.set({ edgeToEdge: v })} label="Draw behind the notch" />
          </Row>
        )}
        <Row label="Visualizer" hint="Bars in the player's menu and on the home-screen widget">
          <Switch on={s.visualizer} onChange={(v) => s.set({ visualizer: v })} label="Visualizer" />
        </Row>
      </section>

      <Updates />

      {creds && <PlaybackCheck />}

      <section className="card">
        <h2 className="label">Homelab</h2>
        {creds ? (
          <Row label={creds.user} hint={creds.server || window.location.origin}>
            <button className="pill" onClick={disconnectHomelab}>
              Disconnect
            </button>
          </Row>
        ) : (
          <Row label="Not connected" hint="Optional — stream your Navidrome library in lossless">
            <button className="pill pill-solid" onClick={openConnect}>
              Connect
            </button>
          </Row>
        )}
      </section>

      <p className="muted small mono center">x22 v{__APP_VERSION__}</p>
    </Screen>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="toggle">
      <div>
        <div>{label}</div>
        {hint && <div className="muted small">{hint}</div>}
      </div>
      {children}
    </div>
  )
}
