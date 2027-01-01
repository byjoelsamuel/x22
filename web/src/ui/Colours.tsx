import type { CSSProperties } from 'react'
import { useSettings } from '../state/settings'
import { BASE, LOOKS } from './theme'

/** Settings → Appearance: ready-made colours, or your own. */
export default function Colours() {
  const { colour, background, set } = useSettings()
  const own = !LOOKS.some((l) => l.colour === colour && l.background === background)
  return (
    <>
      <h3 className="label">Colours</h3>
      <div className="looks" role="radiogroup" aria-label="Colours">
        {LOOKS.map((l) => (
          <button
            key={l.id}
            className="look"
            role="radio"
            aria-checked={l.colour === colour && l.background === background}
            onClick={() => set({ colour: l.colour, background: l.background })}
          >
            <span className="look-dot" style={{ '--look-bg': l.background ?? BASE.dark.background, '--look-accent': l.colour ?? BASE.dark.colour } as CSSProperties} />
            {l.name}
          </button>
        ))}
      </div>
      <Well label="Accent" value={colour} css="--lav" onChange={(v) => set({ colour: v })} />
      <Well label="Background" value={background} css="--bg" onChange={(v) => set({ background: v })} />
      {own && (
        <button className="pill" onClick={() => set({ colour: null, background: null })}>
          Back to x22's colours
        </button>
      )}
    </>
  )
}

function Well({ label, value, css, onChange }: { label: string; value: string | null; css: string; onChange: (v: string) => void }) {
  // The picker needs a starting point even when nothing has been chosen.
  const start = value ?? BASE.dark[css === '--bg' ? 'background' : 'colour']
  return (
    <label className="toggle">
      <span>{label}</span>
      <span className="colour-well" style={{ background: `var(${css})` }}>
        <input type="color" value={start} onChange={(e) => onChange(e.target.value)} aria-label={`${label} colour`} />
      </span>
    </label>
  )
}
