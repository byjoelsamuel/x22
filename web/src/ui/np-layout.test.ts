/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Read from disk: Vitest swaps a stylesheet import for an empty string, ?raw included.
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const css = read('src/ui/app.css')

// jsdom does no layout, so these pin the rules that make Now Playing fit any screen.
test('the cover is sized from the room around it, with a plain fallback', () => {
  expect(css).toMatch(/@supports \(width: 1cqw\)[\s\S]*container-type: size[\s\S]*min\(100cqw, 100cqh\)/)
  // Landscape puts the cover in a grid column, where size containment would collapse it.
  expect(css).toMatch(/\.np > \.np-art-wrap \{[^}]*container-type: normal/)
})

test('landscape never centres the player off the top of the screen', () => {
  expect(css).toMatch(/\n {2}\.np \{[^}]*align-content: safe center/)
})

test('the Android app never registers the offline cache', () => {
  // It served the previous version's screens on the first launch after every update.
  expect(read('vite.config.ts')).toMatch(/injectRegister: false/)
  expect(read('src/main.tsx')).toMatch(/!isNative\(\)[^\n]*serviceWorker/)
  expect(read('android/app/src/main/java/dev/x22/player/MainActivity.java')).toMatch(/evaluateJavascript\(DROP_OLD_CACHE/)
})
