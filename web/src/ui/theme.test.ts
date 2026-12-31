import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { BASE, contrast, isDark, LOOKS, themeVars } from './theme'

const css = readFileSync('src/index.css', 'utf8')
const awkward = ['#000000', '#ffffff', '#808080', '#767676', '#ffff00', '#0000ff', '#ff0000', '#00ff00', '#7f7f00', '#c86432']

test('whatever colours are picked, everything stays readable', () => {
  const picks = [...LOOKS.map((l) => [l.colour, l.background]), ...awkward.flatMap((a) => awkward.map((b) => [a, b])), ...awkward.map((b) => [null, b])]
  for (const [colour, background] of picks) {
    if (!background) continue
    const v = themeVars(colour, background, true)
    const name = `${colour} on ${background}`
    for (const on of ['--bg', '--surface']) {
      expect(contrast(v['--text'], v[on]), `text, ${name}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v['--muted'], v[on]), `muted, ${name}`).toBeGreaterThanOrEqual(4.4)
      expect(contrast(v['--lav'], v[on]), `accent, ${name}`).toBeGreaterThanOrEqual(3)
    }
    expect(contrast(v['--on-lav'], v['--lav']), `on accent, ${name}`).toBeGreaterThanOrEqual(4)
  }
})

test("x22's own colours come from the stylesheet untouched", () => {
  expect(themeVars(null, null, true)).toEqual({})
  for (const { background, colour } of [BASE.dark, BASE.light]) {
    expect(css).toContain(`--bg: ${background}`)
    expect(css).toContain(`--lav: ${colour}`)
  }
})

test('an accent alone keeps light and dark, and adapts to each', () => {
  expect(themeVars('#ffff00', null, true)).toMatchObject({ '--lav': '#ffff00' })
  expect(themeVars('#ffff00', null, true)['--bg']).toBeUndefined()
  expect(themeVars('#ffff00', null, false)['--lav']).not.toBe('#ffff00') // yellow on white
})

test('light backgrounds get dark text', () => {
  expect(isDark('#f7efe0')).toBe(false)
  expect(isDark('#0b1022')).toBe(true)
})
