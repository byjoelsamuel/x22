import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const ACTIONS = new Set(['play', 'pause', 'toggle', 'next', 'prev'])
const IDLE = { active: false }

/** A name people know for the app behind a Windows app id. */
export function appName(id) {
  const s = String(id).toLowerCase()
  const known = [
    [/_crx_cinhimb|music\.youtube|youtube-?music/, 'YouTube Music'],
    [/spotify/, 'Spotify'],
    [/msedge|microsoftedge/, 'Edge'],
    [/^chrome|chrome\.exe/, 'Chrome'],
    [/firefox|^308046b0af4a39cb/, 'Firefox'],
    [/brave/, 'Brave'],
    [/opera/, 'Opera'],
    [/vivaldi/, 'Vivaldi'],
    [/applemusic|itunes/, 'Apple Music'],
    [/zunemusic/, 'Media Player'],
    [/vlc/, 'VLC'],
    [/tidal/, 'TIDAL'],
    [/foobar2000/, 'foobar2000'],
  ].find(([re]) => re.test(s))
  if (known) return known[1]
  // "C:\Apps\Player.exe" → "Player", "Company.Player_abc123!App" → "Player"
  const name = String(id).split('!')[0].split(/[\\/]/).pop().replace(/\.exe$/i, '').replace(/_[a-z0-9]+$/i, '').split('.').pop()
  return name.slice(0, 30) || 'Other app'
}

const text = (v) => (typeof v === 'string' ? v.slice(0, 500) : '')
const number = (v) => (Number.isFinite(v) && v > 0 ? v : 0)

/** One line from the helper, as the screens expect it. Null when it makes no sense. */
export function parseState(line) {
  let s
  try {
    s = JSON.parse(line)
  } catch {
    return null
  }
  if (!s || typeof s !== 'object') return null
  if (s.active !== true) return IDLE
  const state = {
    active: true,
    app: appName(text(s.id)),
    title: text(s.title),
    artist: text(s.artist),
    album: text(s.album),
    playing: s.playing === true,
    duration: number(s.duration),
    position: number(s.position),
    updatedAt: number(s.updatedAt),
    speed: number(s.speed) || 1,
    canSeek: s.canSeek === true && number(s.duration) > 0,
    artKey: s.artKey ? text(s.artKey) : null,
  }
  if ('art' in s) state.art = typeof s.art === 'string' && /^data:image\/(jpeg|png|webp|bmp);base64,[\w+/=]+$/.test(s.art) ? s.art : null
  return state
}

/** The helper's command for a button press, or null for anything unexpected. */
export function commandFor({ action, position } = {}) {
  if (ACTIONS.has(action)) return action
  if (action === 'seek' && Number.isFinite(position) && position >= 0) return `seek ${Math.round(position)}`
  return null
}

/** Runs the helper (desktop/media) for as long as x22 is open. */
export function followMedia(command, args, onState) {
  let child = null
  let state = IDLE
  let stopped = false
  let failures = 0
  const update = (next) => {
    // The cover is only sent when it changes; keep it for screens that ask later.
    state = next.active && !('art' in next) && next.artKey === state.artKey && state.art ? { ...next, art: state.art } : next
    onState(next)
  }
  const start = () => {
    const began = Date.now()
    child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
    child.on('error', () => {}) // "close" follows
    child.stdin.on('error', () => {})
    createInterface({ input: child.stdout }).on('line', (line) => {
      const next = parseState(line)
      if (next && !stopped) update(next)
    })
    child.on('close', () => {
      child = null
      if (stopped) return
      if (state.active) update(IDLE)
      failures = Date.now() - began > 60_000 ? 1 : failures + 1
      if (failures < 5) setTimeout(() => !stopped && start(), 1000 * failures)
    })
  }
  start()
  return {
    state: () => state,
    control(o) {
      const line = commandFor(o)
      if (!line || !child) return false
      child.stdin.write(`${line}\n`)
      return true
    },
    stop() {
      stopped = true
      child?.stdin.end() // it closes itself
      child = null
    },
  }
}
