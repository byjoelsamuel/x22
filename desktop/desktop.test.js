import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { serve } from './files.js'
import { downloadUpdate, startInstaller } from './update.js'

const temp = () => mkdtempSync(join(tmpdir(), 'x22-'))
const url = 'https://github.com/byjoelsamuel/x22/releases/download/v1.7.0/x22-windows.exe'
const body = Buffer.from('pretend installer')
const sha256 = createHash('sha256').update(body).digest('hex')
const github = async () => new Response(body, { headers: { 'content-length': String(body.length) } })

test('serves the app, and nothing outside its folder', async () => {
  const top = temp()
  const root = join(top, 'web')
  mkdirSync(root)
  writeFileSync(join(root, 'index.html'), 'hello')
  writeFileSync(join(top, 'secret.txt'), 'no')
  const page = await serve(root, 'x22://app/')
  assert.equal(await page.text(), 'hello')
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/)
  for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/missing.js', '/%', '/%00']) {
    assert.notEqual((await serve(root, `x22://app${path}`)).status, 200, path)
  }
  assert.equal((await serve(root, 'x22://other/')).status, 404)
})

test('only downloads x22 releases that have a checksum', async () => {
  const dir = join(temp(), 'updates')
  const never = () => assert.fail('should not download')
  for (const bad of [
    'https://example.com/x22-windows.exe',
    url.replace('byjoelsamuel', 'someone'),
    url.replace('v1.7.0', '..'),
    `${url}?x=1`,
    `${url}\n`,
    undefined,
  ]) {
    await assert.rejects(downloadUpdate(dir, { url: bad, sha256 }, undefined, never), /Not an x22 release/)
  }
  await assert.rejects(downloadUpdate(dir, { url, sha256: null }, undefined, never), /no checksum/)
})

test('a download that fails its checksum is deleted and never run', async () => {
  const dir = join(temp(), 'updates')
  await assert.rejects(downloadUpdate(dir, { url, sha256: '0'.repeat(64) }, undefined, github), /checksum/)
  assert.equal(existsSync(dir), false)
  await assert.rejects(startInstaller(dir, () => assert.fail('should not run')), /again/)
})

test('a good download runs, unless the file was changed afterwards', async () => {
  const dir = join(temp(), 'updates')
  const progress = []
  await downloadUpdate(dir, { url, sha256 }, (f) => progress.push(f), github)
  assert.equal(progress.at(-1), 1)
  const runs = []
  const run = (...args) => {
    runs.push(args)
    const child = Object.assign(new EventEmitter(), { unref() {} })
    setImmediate(() => child.emit('spawn'))
    return child
  }
  await startInstaller(dir, run)
  assert.deepEqual(runs[0].slice(0, 2), [join(dir, 'x22-windows.exe'), ['--updated']])
  writeFileSync(join(dir, 'x22-windows.exe'), 'swapped')
  await assert.rejects(startInstaller(dir, run), /again/)
  assert.equal(runs.length, 1)
})
