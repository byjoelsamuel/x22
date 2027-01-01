import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useAuth } from '../../web/src/state/auth'
import { usePlayer } from '../../web/src/state/player'
import { useSettings, type SettingsState } from '../../web/src/state/settings'
import { useNowPlaying } from '../../web/src/state/source'
import { BASE, LOOKS } from '../../web/src/ui/theme'
import { getEngine, useConverted } from './engine'
import { useNav } from './nav'

const ACCENTS = ['#ff3b30', '#ff8a3d', '#ffd23f', '#9be36b', '#3ddc97', '#4fc3f7', '#6b8cff', '#a98bff', '#ff7ac6', '#f2f2f2']
const BACKGROUNDS = ['#000000', '#161616', '#0b1022', '#0c1f24', '#0c1711', '#1b120e', '#230d14', '#170d22', '#f7efe0', '#ffffff']

export default function Settings() {
  const { colour, background, set } = useSettings()
  return (
    <>
      <h1>Settings</h1>
      <section>
        <h2>Colours</h2>
        <div className="looks">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              className="look"
              aria-pressed={l.colour === colour && l.background === background}
              onClick={() => set({ colour: l.colour, background: l.background })}
            >
              <i style={{ '--look-bg': l.background ?? BASE.dark.background, '--look-accent': l.colour ?? BASE.dark.colour } as CSSProperties} />
              {l.name}
            </button>
          ))}
        </div>
      </section>
      <Swatches title="Your own accent" colours={ACCENTS} value={colour} onPick={(v) => set({ colour: v })} />
      <Swatches title="Your own background" colours={BACKGROUNDS} value={background} onPick={(v) => set({ background: v })} />
      <section>
        <h2>Player</h2>
        <Choice name="Vinyl mode" value="vinyl" options={[[false, 'Off'], [true, 'On']]} />
        <Choice name="Record" value="record" options={[['black', 'Black'], ['theme', 'Theme'], ['cover', 'From cover']]} />
        <Choice name="Covers" value="covers" options={[['original', 'Original'], ['dither', 'Dithered']]} />
      </section>
      <Sound />
      <Account />
    </>
  )
}

function Swatches({ title, colours, value, onPick }: { title: string; colours: string[]; value: string | null; onPick: (v: string) => void }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="swatches" data-row>
        {colours.map((c) => (
          <button key={c} className="swatch" style={{ background: c }} aria-label={c} aria-pressed={c === value} onClick={() => onPick(c)} />
        ))}
      </div>
    </section>
  )
}

function Choice<K extends 'vinyl' | 'record' | 'covers'>({ name, value, options }: { name: string; value: K; options: [SettingsState[K], string][] }) {
  const now = useSettings((s) => s[value])
  const set = useSettings((s) => s.set)
  return (
    <div className="setting">
      <span>{name}</span>
      <div className="choices" data-row>
        {options.map(([v, label]) => (
          <button key={label} className="choice" aria-pressed={v === now} onClick={() => set({ [value]: v })}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** What the TV says about itself. Anything it won't tell is left open rather than guessed. */
function useTvSound() {
  const [said, setSaid] = useState<{ flac: string; rate: string } | null>(null)
  useEffect(() => {
    const flac = { probably: 'Yes', maybe: 'Maybe', '': 'No' }[new Audio().canPlayType('audio/flac')]
    try {
      const ctx = new AudioContext()
      setSaid({ flac, rate: `${ctx.sampleRate / 1000} kHz` })
      void ctx.close()
    } catch {
      setSaid({ flac, rate: 'It doesn’t say' })
    }
  }, [])
  return said
}

function Sound() {
  const tv = useTvSound()
  const np = useNowPlaying(120)
  const converted = useConverted((s) => s.now)
  const Line = ({ name, children }: { name: string; children: ReactNode }) => (
    <p>
      <span className="soft">{name}</span>
      <span>{children}</span>
    </p>
  )
  return (
    <section>
      <h2>Sound</h2>
      <div className="facts">
        <Line name="Playing now">{np?.badge?.label ?? 'Nothing'}</Line>
        <Line name="Sent to the TV as">{!np ? '–' : converted ? 'MP3 320, because the original wouldn’t play' : 'The original file, untouched'}</Line>
        <Line name="TV says it plays FLAC">{tv?.flac}</Line>
        <Line name="TV’s own output rate">{tv?.rate}</Line>
        <Line name="TV’s output bit depth">It doesn’t say</Line>
      </div>
    </section>
  )
}

function Account() {
  const creds = useAuth((s) => s.creds)
  const signOut = () => {
    getEngine().stop()
    usePlayer.setState({ queue: [], index: -1, playing: false, time: 0, duration: 0, error: null })
    useNav.getState().go('home')
    useAuth.getState().setCreds(null)
  }
  return (
    <section>
      <h2>Homelab</h2>
      <p className="soft">
        {creds?.user} on {creds?.server}
      </p>
      <button className="button" onClick={signOut}>
        Sign out
      </button>
      <p className="soft">x22 {__APP_VERSION__}</p>
    </section>
  )
}
