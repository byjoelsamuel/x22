/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Read from disk: Vitest swaps a stylesheet import for an empty string, ?raw included.
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const css = read('src/ui/app.css')
const player = read('src/ui/player.css')

// jsdom does no layout, so these pin the rules that make Now Playing fit any screen.
test('the cover is sized from the room around it, with a plain fallback', () => {
  expect(player).toMatch(/\.np-art-wrap \{[^}]*container-type: size/)
  expect(player).toMatch(/\.np-art \{ width: 100%;[\s\S]*@supports \(width: 1cqw\) \{ \.np-art \{ width: min\(100cqw, 100cqh\)/)
  // Size containment would collapse the cover sideways unless its box has a size of its own.
  expect(player).toMatch(/\.np > \.np-art-wrap \{[^}]*width: var\(--art\); height: var\(--art\)/)
})

test('sideways, the cover never gets taller than the screen between the system bars', () => {
  expect(player).toMatch(/--art: min\(calc\(var\(--vh\) - var\(--sa-top\) - var\(--sa-bottom\)/)
})

test('the installed apps never register the offline cache', () => {
  // It served the previous version's screens on the first launch after every update.
  expect(read('vite.config.ts')).toMatch(/injectRegister: false/)
  expect(read('src/main.tsx')).toMatch(/!isInstalledApp\(\)[^\n]*serviceWorker/)
  expect(read('android/app/src/main/java/dev/x22/player/MainActivity.java')).toMatch(/evaluateJavascript\(DROP_OLD_CACHE/)
})

test('the last lyric line fades out above the phone navigation bar', () => {
  expect(css).toMatch(/--fade: linear-gradient\([^;]*100% - 72px - var\(--sa-bottom\)[^;]*transparent calc\(100% - var\(--sa-bottom\)\)/)
})

test('typing never makes iPhone zoom in, and sideways text keeps its size', () => {
  const base = read('src/index.css')
  expect(base).toMatch(/-webkit-text-size-adjust: 100%/)
  // Safari zooms into any field with text under 16px; fields must inherit the 16px body size.
  for (const rule of css.match(/[^{}]*\binput[^{}]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/font-size/)
})

test('downloads are only accepted with a checksum, and only updates are shared', () => {
  const android = 'android/app/src/main/'
  const updater = read(`${android}java/dev/x22/player/UpdaterPlugin.java`)
  expect(updater).toMatch(/RELEASE_URL\.matcher\(url\)\.matches\(\)/)
  expect(updater).toMatch(/sha256 == null \|\|/)
  expect(read(`${android}res/xml/file_paths.xml`)).not.toMatch(/external-path|path="\."/)
  expect(read(`${android}AndroidManifest.xml`)).toMatch(/allowBackup="false"/)
  // getLong() silently returns the default for ordinary numbers.
  expect(read(`${android}java/dev/x22/player/NowPlayingPlugin.java`)).not.toMatch(/call\.getLong/)
})

test('the page never scrolls or moves: only the content of a screen does', () => {
  const shell = read('src/ui/shell.css')
  expect(shell).toMatch(/html, body, #root \{ overflow: hidden/)
  expect(shell).toMatch(/\.shell \{ position: fixed; inset: 0/)
  for (const bar of ['nav', 'mini', 'screen-bar']) expect(shell).toMatch(new RegExp(`\\n\\.${bar} \\{\\n  position: absolute`))
})

test('fonts ship with the app instead of being fetched', () => {
  expect(read('index.html')).not.toMatch(/fonts\.g/)
})
