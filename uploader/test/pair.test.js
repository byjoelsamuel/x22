import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import { createPairing } from '../src/pair.js'

const PASSWORD = 'hunter2'
let clock, pairing

beforeEach(() => {
  clock = 0
  pairing = createPairing({
    navidrome: 'http://music:4533',
    now: () => clock,
    verify: async ({ user, token, salt }) => {
      const good = user === 'joel' && (token === 'good' || token === crypto.createHash('md5').update(PASSWORD + salt).digest('hex'))
      return good ? { ok: true } : { ok: false, status: 401, message: 'no' }
    },
  })
})

test('a phone approves a code and the TV gets the login, once', async () => {
  const [, { code, secret }] = pairing.start()
  assert.match(code, /^[A-Z2-9]{6}$/)
  assert.deepEqual(pairing.poll({ code, secret }), [200, { waiting: true }])
  assert.equal((await pairing.approve({ code: code.toLowerCase(), user: 'joel', password: PASSWORD }))[0], 200)

  const [status, login] = pairing.poll({ code, secret })
  assert.equal(status, 200)
  assert.equal(login.user, 'joel')
  assert.equal(login.navidrome, 'http://music:4533')
  assert.equal(login.token, crypto.createHash('md5').update(PASSWORD + login.salt).digest('hex'))
  assert.ok(!JSON.stringify(login).includes(PASSWORD))
  assert.equal(pairing.poll({ code, secret })[0], 404)
})

test('a phone that is signed in already needs no password', async () => {
  const [, { code, secret }] = pairing.start()
  assert.equal((await pairing.approve({ code, user: 'joel', token: 'good', salt: 's' }))[0], 200)
  assert.equal(pairing.poll({ code, secret })[1].token, 'good')
})

test('knowing the code is not enough to collect the login', async () => {
  const [, { code }] = pairing.start()
  await pairing.approve({ code, user: 'joel', token: 'good', salt: 's' })
  for (const secret of [undefined, '', 'x'.repeat(48), 7]) assert.equal(pairing.poll({ code, secret })[0], 404)
})

test('wrong passwords, unknown codes and second approvals are refused', async () => {
  const [, { code, secret }] = pairing.start()
  assert.equal((await pairing.approve({ code, user: 'joel', password: 'nope' }))[0], 401)
  assert.deepEqual(pairing.poll({ code, secret }), [200, { waiting: true }])
  assert.equal((await pairing.approve({ code: 'ZZZZZZ', user: 'joel', token: 'good', salt: 's' }))[0], 404)
  assert.equal((await pairing.approve({ code, user: 'joel' }))[0], 400)
  assert.equal((await pairing.approve({ code, user: 'joel', token: 'good', salt: 's' }))[0], 200)
  assert.equal((await pairing.approve({ code, user: 'joel', token: 'good', salt: 's' }))[0], 404)
})

test('codes run out, and only so many can wait', () => {
  const [, { code, secret }] = pairing.start()
  clock = 5 * 60_000
  assert.equal(pairing.poll({ code, secret })[0], 404)
  for (let i = 0; i < 20; i++) assert.equal(pairing.start()[0], 200)
  assert.equal(pairing.start()[0], 429)
  clock *= 2
  assert.equal(pairing.start()[0], 200)
})

// ── Over HTTP ──
let server, base
before(async () => {
  const { createServer } = await import('../src/server.js')
  server = createServer()
  await new Promise((r) => server.listen(0, r))
  base = `http://127.0.0.1:${server.address().port}/api/tv`
})
after(() => server.close())
const post = (path, body, type = 'text/plain') => fetch(base + path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': type, Origin: 'null' } })

test('the phone page and its files are served', async () => {
  for (const [path, type] of [['', 'text/html'], ['/page.js', 'text/javascript'], ['/page.css', 'text/css']]) {
    const r = await fetch(base + path)
    assert.equal(r.status, 200)
    assert.ok(r.headers.get('content-type').startsWith(type))
  }
  for (const path of ['/server.js', '/../server.js', '/constructor', '/start']) assert.equal((await fetch(base + path)).status, 404)
})

test('the TV may ask from anywhere; approving is for the homelab page only', async () => {
  const started = await post('/start', {})
  assert.equal(started.headers.get('access-control-allow-origin'), '*')
  const { code, secret } = await started.json()
  assert.deepEqual(await (await post('/poll', { code, secret })).json(), { waiting: true })

  const foreign = await post('/approve', { code, user: 'joel', token: 'good', salt: 's' })
  assert.equal(foreign.status, 415)
  assert.equal(foreign.headers.get('access-control-allow-origin'), null)
  const preflight = await new Promise((done) => http.request(`${base}/approve`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } }, done).end())
  assert.equal(preflight.headers['access-control-allow-origin'], undefined)
  for (const body of [null, 'x', []]) assert.equal((await post('/poll', body)).status, 404)
})
