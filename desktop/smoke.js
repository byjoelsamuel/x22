// Drives the real app against a pretend Navidrome: connect, play, skip, follow another player, close, reopen.
//   node smoke.js                 the app from this folder
//   node smoke.js path\to\x22.exe  an installed one
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 44100
const SECONDS = 20
const wav = Buffer.alloc(44 + RATE * SECONDS * 2)
wav.write('RIFF', 0)
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(RATE, 24)
wav.writeUInt32LE(RATE * 2, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)
for (let i = 0; i < RATE * SECONDS; i++) wav.writeInt16LE(Math.round(Math.sin(i / 20) * 6000), 44 + i * 2)

const songs = ['Blinding Lights', 'Nightcall', 'Resonance'].map((title, i) => ({ id: `s${i}`, title, artist: 'Artist', album: 'Album', duration: SECONDS, suffix: 'flac', bitDepth: 24, samplingRate: 96000 }))
// A web player in Edge, announcing its songs to Windows the way YouTube Music does.
const OTHER_PLAYER = `<title>Other</title><audio src="/stream" loop></audio><script>
  const a = document.querySelector('audio'), c = document.createElement('canvas'), m = navigator.mediaSession
  c.width = c.height = 300
  c.getContext('2d').fillStyle = 'tomato'
  c.getContext('2d').fillRect(0, 0, 300, 300)
  const show = (title) => (m.metadata = new MediaMetadata({ title, artist: 'Someone', artwork: [{ src: c.toDataURL(), sizes: '300x300', type: 'image/png' }] }))
  show('Other song')
  m.setActionHandler('play', () => a.play())
  m.setActionHandler('pause', () => a.pause())
  m.setActionHandler('nexttrack', () => show('Another song'))
  a.play()
</script>`
let otherPlays = false
const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.url === '/other') {
    res.setHeader('Content-Type', 'text/html')
    return res.end(OTHER_PLAYER)
  }
  const method = new URL(req.url, 'http://x').pathname.split('/').pop().replace('.view', '')
  if (method === 'stream') {
    if (req.headers.referer?.endsWith('/other')) otherPlays = true
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '')
    const from = range ? Number(range[1]) : 0
    const to = range?.[2] ? Number(range[2]) : wav.length - 1
    res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, ...(range && { 'Content-Range': `bytes ${from}-${to}/${wav.length}` }) })
    return res.end(wav.subarray(from, to + 1))
  }
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ 'subsonic-response': { status: 'ok', version: '1.16.1', randomSongs: { song: songs }, albumList2: { album: [] }, playlists: {}, starred2: {}, artists: {} } }))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const exe = process.argv[2] ?? (await import('electron')).default
const data = mkdtempSync(join(tmpdir(), 'x22-smoke-'))
const go = join(data, 'go')
let other = null
/** Something else starts playing: Edge on Windows, a stand-in for the helper elsewhere. */
async function startOther() {
  if (process.platform !== 'win32') return writeFileSync(go, '')
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].map((dir) => join(dir ?? '', 'Microsoft/Edge/Application/msedge.exe')).find((f) => existsSync(f))
  if (!edge) throw new Error('Edge is missing')
  other = spawn(edge, [`--user-data-dir=${mkdtempSync(join(tmpdir(), 'x22-edge-'))}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', `http://127.0.0.1:${server.address().port}/other`], { stdio: 'ignore' })
  // A fresh Edge can take a while to start. That time isn't x22's.
  const began = Date.now()
  while (!otherPlays) {
    if (Date.now() - began > 60_000) throw new Error('Edge never started playing')
    await sleep(250)
  }
  console.log(`Edge took ${((Date.now() - began) / 1000).toFixed(1)} s to start playing`)
}
let port = 9300 + Math.floor(Math.random() * 500)

async function open() {
  port++
  const args = [...(process.argv[2] ? [] : ['.']), `--remote-debugging-port=${port}`, `--user-data-dir=${data}`]
  if (process.platform === 'linux') args.push('--no-sandbox')
  const app = spawn(exe, args, {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, X22_MEDIA: fileURLToPath(new URL('media/stand-in.js', import.meta.url)), X22_GO: go },
  })
  let page
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(500)
    const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])
    page = targets.find((t) => t.type === 'page' && t.url.startsWith('x22://app/'))
  }
  if (!page) throw new Error('The window never opened')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)))
  const waiting = new Map()
  const problems = []
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) waiting.get(m.id)?.(m)
    else if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/fonts\.g/.test(m.params.entry.text + m.params.entry.url)) problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`)
  }
  let id = 0
  const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))))
  await send('Runtime.enable')
  await send('Log.enable')
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'Script failed')
    return result.result.value
  }
  const until = async (what, expression) => {
    for (let i = 0; i < 40; i++) {
      const v = await run(`!!(${expression})`).catch(() => null)
      if (v) return v
      await sleep(250)
    }
    throw new Error(`Never happened: ${what}\n${await run('document.body.innerText')}\n${problems.join('\n')}`)
  }
  const shot = async (name) => {
    const { result } = await send('Page.captureScreenshot')
    if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from(result.data, 'base64'))
  }
  // Asks the window to close, as the X does, so settings get saved.
  const close = async () => {
    const gone = new Promise((r) => app.once('exit', r))
    void run('window.close()').catch(() => {})
    if ((await Promise.race([gone, sleep(8000).then(() => 'stuck')])) === 'stuck') {
      app.kill()
      throw new Error('x22 did not close')
    }
  }
  const press = async (key) => {
    for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: 122 })
  }
  return { app, run, until, shot, close, press, problems }
}

const button = (label) => `[...document.querySelectorAll('button')].find((b) => (b.ariaLabel ?? b.textContent).trim().match(${label}))`
const seconds = `(document.querySelector('.np-times span')?.textContent ?? '0:0').split(':').reduce((m, s) => m * 60 + +s, 0)`

let x22 = await open()
try {
  await x22.until('the connect screen', `document.querySelector('.login-form input')`)
  const setup = await x22.run(`({ secure: isSecureContext, node: typeof require + typeof process, server: document.querySelector('.login-form input').value })`)
  if (!setup.secure || setup.node !== 'undefinedundefined') throw new Error(`Unexpected setup ${JSON.stringify(setup)}`)
  await x22.shot('connect')
  await x22.run(`(() => {
    const values = ['http://127.0.0.1:${server.address().port}', 'me', 'secret']
    document.querySelectorAll('.login-form input').forEach((el, i) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, values[i])
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    document.querySelector('.login-form').requestSubmit()
  })()`)
  await x22.until('Home', `!!${button('/^Shuffle/')}`)
  await x22.run(`${button('/^Shuffle/')}.click()`)
  await x22.until('the mini player or hero', `document.querySelector('.hero, .mini-main')`)
  await sleep(800)
  await x22.shot('home')
  await x22.run(`(document.querySelector('.mini-main') ?? document.querySelector('.hero')).click()`)
  await x22.until('music to move', `${seconds} >= 2 && !!${button('/^Pause$/')}`)
  await x22.shot('player')
  const first = await x22.run(`document.querySelector('.np-title').textContent`)
  await x22.run(`${button('/^Next$/')}.click()`)
  await x22.until('the next song', `document.querySelector('.np-title').textContent !== ${JSON.stringify(first)} && ${seconds} >= 1`)
  const media = await x22.run(`navigator.mediaSession.metadata?.title + '|' + navigator.mediaSession.playbackState`)
  if (!media.endsWith('|playing')) throw new Error(`Windows' media controls would show ${media}`)

  // Another player starts: x22 pauses, shows it and controls it.
  const title = `document.querySelector('.np-title')?.textContent`
  await startOther()
  await x22.until('x22 to follow the other player', `${title} === 'Other song' && ${button('/^Pause$/')}`)
  await x22.until('x22 to pause', `navigator.mediaSession.playbackState === 'paused'`)
  await x22.until('its cover', `document.querySelector('.np-art')?.src?.startsWith('data:image/')`)
  await x22.run(`${button('/^More$/')}.click()`)
  await x22.until('the menu', button('/^Vinyl mode$/'))
  await x22.run(`${button('/^Vinyl mode$/')}.click(); ${button('/^Close menu$/')}.click()`)
  await sleep(1500)
  await x22.shot('vinyl')
  await x22.run(`${button('/^Full screen$/')}.click()`)
  await x22.until('the window to fill the screen', `${button('/^Exit full screen$/')} && innerWidth === screen.width && innerHeight === screen.height`)
  await sleep(500)
  await x22.shot('fullscreen')
  await x22.press('F11')
  await x22.until('the window to go back', `${button('/^Full screen$/')} && innerHeight < screen.height`)
  await x22.run(`${button('/^Pause$/')}.click()`)
  await x22.until('the other player to pause', button('/^Play$/'))
  await x22.run(`${button('/^Next$/')}.click()`)
  await x22.until('the other player to skip', `${title} === 'Another song'`)
  other?.kill()

  // Files outside the app, and updates from anywhere but x22's releases, are refused.
  const escape = await x22.run(`fetch('/..%2fpackage.json').then((r) => r.status)`)
  if (escape !== 404) throw new Error(`Files outside the app are readable (${escape})`)
  const refused = await x22.run(`x22desktop.download({ url: 'https://example.com/a.exe', sha256: '0' }).then(() => 'ran', (e) => e.message)`)
  if (!/Not an x22 release/.test(refused)) throw new Error(`Bad update: ${refused}`)
  const version = await x22.run('x22desktop.version()')
  const problems = x22.problems.filter((p) => !/404/.test(p))
  if (problems.length) throw new Error(problems.join('\n'))
  await x22.close()

  x22 = await open()
  await x22.until('to still be connected after reopening', `!!${button('/^(Shuffle|Library)/')}`)
  await x22.close()
  console.log(`OK: x22 ${version} connects, plays, skips, follows another player, saves its settings and closes (${media})`)
  server.closeAllConnections()
  process.exit(0)
} catch (e) {
  console.error(e)
  await x22.shot('failed').catch(() => {})
  x22.app.kill()
  other?.kill()
  process.exit(1)
}
