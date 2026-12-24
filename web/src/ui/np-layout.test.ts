/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Read from disk: Vitest swaps a stylesheet import for an empty string, ?raw included.
const css = readFileSync(join(process.cwd(), 'src/ui/app.css'), 'utf8')

// jsdom does no layout, so these pin the rules that make Now Playing fit any screen.

test('the lyrics fill the room the screen leaves instead of a fixed height', () => {
  const block = css.match(/\n\.np-lyrics \{([^}]*)\}/)?.[1] ?? ''
  expect(block).toMatch(/flex:\s*1 1 0/)
  expect(block).not.toMatch(/(?<![-\w])height:\s*\d+px/)
  // No phone-width override pinning it back to a fixed height.
  expect(css).not.toMatch(/\.np-lyrics \{ height:\s*\d+px/)
})

test('the cover is sized from the room around it, with a plain fallback', () => {
  expect(css).toMatch(/@supports \(width: 1cqw\)[\s\S]*container-type: size[\s\S]*min\(100cqw, 100cqh\)/)
  // Landscape puts the cover in a grid column, where size containment would collapse it.
  expect(css).toMatch(/\.np > \.np-art-wrap \{[^}]*container-type: normal/)
})
