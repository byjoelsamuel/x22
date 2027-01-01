// Signing in on a TV without typing a password with the remote.
//
//   1. The TV asks for a code (start) and shows it as a QR code.
//   2. The phone opens /api/tv, where you approve it with your Navidrome login.
//   3. The TV, which has been asking (poll), gets a salted token. Once.
//
// Nothing is written to disk. Codes last a few minutes and the password is never kept.

import crypto from 'node:crypto'
import fs from 'node:fs'

const LIFETIME = 5 * 60_000
const MAX_WAITING = 20
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // nothing that looks like something else

const file = (name) => fs.readFileSync(new URL(`./pair/${name}`, import.meta.url))
const PAGE = {
  '/api/tv': ['text/html; charset=utf-8', file('index.html')],
  '/api/tv/page.js': ['text/javascript; charset=utf-8', file('page.js')],
  '/api/tv/page.css': ['text/css; charset=utf-8', file('page.css')],
}

/** `verify({ user, token, salt })` asks Navidrome and resolves to { ok, status, message }. */
export function createPairing({ navidrome, verify, now = Date.now }) {
  const waiting = new Map() // code → { secret, until, creds }
  const tidy = () => {
    for (const [code, w] of waiting) if (w.until <= now()) waiting.delete(code)
  }

  function start() {
    tidy()
    if (waiting.size >= MAX_WAITING) return [429, { error: 'Too many TVs are waiting. Try again in a few minutes.' }]
    let code
    do code = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('')
    while (waiting.has(code))
    const secret = crypto.randomBytes(24).toString('hex')
    waiting.set(code, { secret, until: now() + LIFETIME, creds: null })
    return [200, { code, secret, seconds: LIFETIME / 1000 }]
  }

  function poll({ code, secret }) {
    tidy()
    const w = waiting.get(code)
    if (!w || typeof secret !== 'string' || !same(secret, w.secret)) return [404, { error: 'This code has run out' }]
    if (!w.creds) return [200, { waiting: true }]
    waiting.delete(code)
    return [200, { ...w.creds, navidrome }]
  }

  async function approve({ code, user, password, token, salt }) {
    tidy()
    const w = waiting.get(String(code ?? '').toUpperCase())
    if (!w || w.creds) return [404, { error: 'That code isn’t on a TV right now. Check it, or get a new one on the TV.' }]
    if (typeof user !== 'string' || !user.trim()) return [400, { error: 'Enter your username' }]
    if (typeof password === 'string' && password) {
      salt = crypto.randomBytes(12).toString('hex')
      token = crypto.createHash('md5').update(password + salt).digest('hex') // what Subsonic asks for
    }
    if (typeof token !== 'string' || typeof salt !== 'string' || !token || !salt) return [400, { error: 'Enter your password' }]
    const creds = { user: user.trim(), token, salt }
    const checked = await verify(creds)
    if (!checked.ok) return [checked.status, { error: checked.status === 401 ? 'Wrong username or password' : checked.message }]
    w.creds = creds
    return [200, { ok: true }]
  }

  return { start, poll, approve, page: (path) => PAGE[path] }
}

function same(a, b) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}
