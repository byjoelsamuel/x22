import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { appName, commandFor, followMedia, parseState } from './media.js'

test('names the app behind a Windows id', () => {
  for (const [id, name] of [
    ['Chrome', 'Chrome'],
    ['Chrome._crx_cinhimbnkkaeohfgghhklp', 'YouTube Music'],
    ['MSEdge', 'Edge'],
    ['308046B0AF4A39CB', 'Firefox'],
    ['SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'Spotify'],
    ['C:\\Apps\\Player.exe', 'Player'],
    ['Company.Tunes_8wekyb3d8bbwe!App', 'Tunes'],
    ['', 'Other app'],
  ]) assert.equal(appName(id), name)
})

test('takes only what it expects from the helper', () => {
  assert.equal(parseState('not json'), null)
  assert.equal(parseState('null'), null)
  assert.deepEqual(parseState('{"active":false,"title":"x"}'), { active: false })
  const s = parseState(JSON.stringify({ active: true, id: 'Chrome', title: 5, playing: 'yes', duration: -1, position: 1e9, canSeek: true, artKey: 'k', art: 'data:text/html;base64,AAAA' }))
  assert.equal(s.title, '')
  assert.equal(s.playing, false)
  assert.equal(s.canSeek, false) // no length, nowhere to seek to
  assert.equal(s.art, null)
})

test('only sends the commands the helper knows', () => {
  assert.equal(commandFor({ action: 'next' }), 'next')
  assert.equal(commandFor({ action: 'seek', position: 1234.6 }), 'seek 1235')
  for (const bad of [undefined, {}, { action: 'next\nquit' }, { action: 'seek' }, { action: 'seek', position: -1 }, { action: 'seek', position: '1\n' }]) assert.equal(commandFor(bad), null)
})

test('follows the helper, keeps the cover, and starts it again if it stops', async () => {
  const script = join(mkdtempSync(join(tmpdir(), 'x22-')), 'helper.cjs')
  writeFileSync(script, `
    const say = (o) => console.log(JSON.stringify({ active: true, id: 'Chrome', artKey: 'a', ...o }))
    say({ title: 'One', art: 'data:image/png;base64,AAAA' })
    require('readline').createInterface({ input: process.stdin }).on('line', (l) => l === 'pause' ? process.exit() : say({ title: l })).on('close', () => process.exit())
  `)
  const seen = []
  let wake = () => {}
  const media = followMedia(process.execPath, [script], (s) => (seen.push(s), wake()))
  const until = async (ok) => {
    while (!ok()) await new Promise((r) => (wake = r))
  }
  await until(() => seen.length === 1)
  assert.equal(media.control({ action: 'next' }), true)
  await until(() => seen.length === 2)
  assert.equal(media.state().title, 'next')
  assert.equal(media.state().art, 'data:image/png;base64,AAAA')
  assert.equal('art' in seen[1], false) // not sent twice
  media.control({ action: 'pause' })
  await until(() => seen.length === 4)
  assert.deepEqual(seen[2], { active: false })
  assert.equal(seen[3].title, 'One')
  media.stop()
})
