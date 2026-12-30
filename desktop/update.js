import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

const FILE = 'x22-windows.exe'
const RELEASE_URL = /^https:\/\/github\.com\/byjoelsamuel\/x22\/releases\/download\/v\d+\.\d+\.\d+\/x22-windows\.exe$/
const MAX_BYTES = 400 * 1024 * 1024

let ready = null // checksum of the installer that passed

/** Download a release's installer, and keep it only if it matches the checksum GitHub lists. */
export async function downloadUpdate(dir, { url, sha256, size } = {}, onProgress = () => {}, fetchImpl = fetch) {
  if (!RELEASE_URL.test(String(url))) throw new Error('Not an x22 release')
  const expected = String(sha256 ?? '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(expected)) {
    throw new Error("This release has no checksum, so x22 can't verify it. Get it from the Releases page.")
  }
  ready = null
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  const partial = join(dir, `${FILE}.part`)
  try {
    const res = await fetchImpl(url)
    if (!res.ok || !res.body) throw new Error(`GitHub said ${res.status}`)
    const total = Number(res.headers.get('content-length')) || Number(size) || 0
    const hash = createHash('sha256')
    const file = await open(partial, 'wx')
    let done = 0
    let shown = 0
    try {
      for await (const chunk of res.body) {
        done += chunk.length
        if (done > MAX_BYTES) throw new Error('The download is too large')
        hash.update(chunk)
        await file.write(chunk)
        if (total && done / total - shown >= 0.01) onProgress((shown = Math.min(1, done / total)))
      }
    } finally {
      await file.close()
    }
    if (hash.digest('hex') !== expected) throw new Error("The download doesn't match its checksum, so x22 deleted it. Try again.")
    await rename(partial, join(dir, FILE))
    ready = expected
  } catch (e) {
    await rm(dir, { recursive: true, force: true })
    throw e
  }
}

const sha256Of = async (path) => {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

/** Run the installer just downloaded. It waits for x22 to close, updates it and opens it again. */
export async function startInstaller(dir, run = spawn) {
  const path = join(dir, FILE)
  if (!ready || (await sha256Of(path)) !== ready) throw new Error('Download the update again')
  const child = run(path, ['--updated'], { detached: true, stdio: 'ignore' })
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', reject)
  })
  child.unref()
}
