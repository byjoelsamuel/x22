import { useEffect, useSyncExternalStore } from 'react'
import { desktop } from '../native/platform'
import { useSettings } from '../state/settings'

export interface Look {
  id: string
  name: string
  colour: string | null
  background: string | null
}

/** Ready-made colours. The first is x22's own, in light or dark. */
export const LOOKS: Look[] = [
  { id: 'x22', name: 'x22', colour: null, background: null },
  { id: 'red', name: 'Red dot', colour: '#ff3b30', background: '#000000' },
  { id: 'midnight', name: 'Midnight', colour: '#8fc0ff', background: '#0b1022' },
  { id: 'forest', name: 'Forest', colour: '#9be3b4', background: '#0c1711' },
  { id: 'cocoa', name: 'Cocoa', colour: '#ffb48a', background: '#1b120e' },
  { id: 'grape', name: 'Grape', colour: '#e3a6ff', background: '#170d22' },
  { id: 'cream', name: 'Cream', colour: '#c4552d', background: '#f7efe0' },
  { id: 'blossom', name: 'Blossom', colour: '#cf3f78', background: '#fdeef2' },
  { id: 'matcha', name: 'Matcha', colour: '#4c7a2e', background: '#eaf0dc' },
  { id: 'sky', name: 'Sky', colour: '#1f6fc4', background: '#e6f1fb' },
]

/** x22's own background and accent, from index.css. */
export const BASE = {
  dark: { background: '#0a0a0a', colour: '#c9b8f0' },
  light: { background: '#f4f4f2', colour: '#a58fe0' },
}

type Rgb = [number, number, number]
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const format = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
export const isColour = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

/** `amount` of the way from one colour to another. */
export function mix(from: string, to: string, amount: number) {
  const [a, b] = [parse(from), parse(to)]
  return format(a.map((v, i) => v + (b[i] - v) * amount) as Rgb)
}

function luminance(hex: string) {
  const [r, g, b] = parse(hex).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** How well two colours stand out from each other, 1–21 (WCAG). */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Moves a colour towards another until it can be read on the background. */
function readable(colour: string, towards: string, on: string[], wanted: number) {
  for (let i = 0; i <= 20; i++) {
    const c = mix(colour, towards, i / 20)
    if (on.every((bg) => contrast(c, bg) >= wanted)) return c
  }
  return towards
}

export const isDark = (background: string) => contrast(background, '#ffffff') >= contrast(background, '#000000')

/**
 * Everything the screens need from two colours. Whatever was picked, text stays readable:
 * only what was chosen is set, and the rest comes from index.css.
 */
export function themeVars(colour: string | null, background: string | null, dark: boolean): Record<string, string> {
  if (background) dark = isDark(background)
  const bg = background ?? BASE[dark ? 'dark' : 'light'].background
  const vars: Record<string, string> = {}
  let surface = dark ? '#141414' : '#ffffff'
  const ink = dark ? '#ffffff' : '#000000'
  if (background) {
    surface = mix(bg, '#ffffff', dark ? 0.05 : 0.55)
    const surface2 = mix(bg, ink, 0.09)
    const text = readable(dark ? '#f2f2f2' : '#0e0e0e', ink, [bg, surface, surface2], 7)
    Object.assign(vars, {
      '--bg': bg,
      '--surface': surface,
      '--surface-2': surface2,
      '--line': mix(bg, ink, 0.16),
      '--text': text,
      '--muted': readable(mix(bg, text, 0.58), text, [bg, surface], 4.5),
    })
  }
  if (colour || background) {
    const accent = readable(colour ?? BASE[dark ? 'dark' : 'light'].colour, ink, [bg, surface], 3)
    vars['--lav'] = accent
    vars['--on-lav'] = contrast(accent, '#1a1626') >= contrast(accent, '#ffffff') ? '#1a1626' : '#ffffff'
  }
  return vars
}

const NAMES = Object.keys(themeVars('#000000', '#000000', true))

const light = () => window.matchMedia?.('(prefers-color-scheme: light)')
const watch = (changed: () => void) => {
  const q = light()
  q?.addEventListener('change', changed)
  return () => q?.removeEventListener('change', changed)
}

/** Puts the chosen theme and colours on the page. */
export function useTheme() {
  const theme = useSettings((s) => s.theme)
  const colour = useSettings((s) => (isColour(s.colour) ? s.colour : null))
  const background = useSettings((s) => (isColour(s.background) ? s.background : null))
  const systemDark = useSyncExternalStore(watch, () => !light()?.matches)

  useEffect(() => {
    const root = document.documentElement
    const shown = background ? (isDark(background) ? 'dark' : 'light') : theme
    void desktop()?.setTheme(shown) // the title bar follows
    if (shown === 'system') root.removeAttribute('data-theme')
    else root.dataset.theme = shown
    const vars = themeVars(colour, background, shown === 'system' ? systemDark : shown === 'dark')
    for (const name of NAMES) {
      if (vars[name]) root.style.setProperty(name, vars[name])
      else root.style.removeProperty(name)
    }
  }, [theme, colour, background, systemDark])
  return { theme, colour, background }
}
