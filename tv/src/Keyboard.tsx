import { useEffect, useState } from 'react'

const LETTERS = ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx', 'yz0123', '456789']
/** Everything a password can have. */
const FULL = {
  abc: ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  ABC: ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  '#+=': ['!@#$%^&*()', '-_=+[]{}\\|', ';:\'",.<>/?', '`~'],
}
type Layer = keyof typeof FULL

interface Props {
  value: string
  onChange: (value: string) => void
  /** Also capitals and symbols, for passwords. */
  full?: boolean
}

/** Typing with the arrows. A real keyboard works too. */
export default function Keyboard({ value, onChange, full }: Props) {
  const [layer, setLayer] = useState<Layer>('abc')
  const rows = full ? FULL[layer] : LETTERS

  useEffect(() => {
    const typed = (e: KeyboardEvent) => {
      // Space and Enter press the selected key.
      if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      onChange(value + e.key)
    }
    window.addEventListener('keydown', typed)
    return () => window.removeEventListener('keydown', typed)
  }, [value, onChange])

  return (
    <div className={`keyboard ${full ? 'full' : ''}`}>
      {rows.map((row, r) => (
        <div className="keyboard-row" key={r}>
          {[...row].map((c, i) => (
            <button key={i} className="letter" data-first={r === 0 && i === 0 ? '' : undefined} onClick={() => onChange(value + c)}>
              {c}
            </button>
          ))}
        </div>
      ))}
      <div className="keyboard-row">
        {full &&
          (Object.keys(FULL) as Layer[]).map((l) => (
            <button key={l} className="letter wide" aria-pressed={l === layer} onClick={() => setLayer(l)}>
              {l}
            </button>
          ))}
        <button className="letter wide" onClick={() => onChange(value + ' ')}>
          Space
        </button>
        <button className="letter wide" onClick={() => onChange(value.slice(0, -1))}>
          Delete
        </button>
        {!full && (
          <button className="letter wide" onClick={() => onChange('')}>
            Clear
          </button>
        )}
      </div>
    </div>
  )
}
