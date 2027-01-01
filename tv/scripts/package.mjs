// Turns dist/ into out/x22-tv.wgt, the TV's app package (a zip). It isn't signed: Samsung TVs
// only take an app signed with a certificate made for that very TV, and that stays with you.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const root = fileURLToPath(new URL('..', import.meta.url))
const { version } = JSON.parse(fs.readFileSync(path.join(root, '../web/package.json'), 'utf8'))
const dist = path.join(root, 'dist')

const config = path.join(dist, 'config.xml')
const xml = fs.readFileSync(config, 'utf8')
if (!xml.includes('version="0.0.0"')) throw new Error('config.xml has no version to fill in')
fs.writeFileSync(config, xml.replace('version="0.0.0"', `version="${version}"`))

const files = {}
for (const f of fs.readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue
  const full = path.join(f.parentPath, f.name)
  files[path.relative(dist, full).split(path.sep).join('/')] = fs.readFileSync(full)
}
fs.mkdirSync(path.join(root, 'out'), { recursive: true })
fs.writeFileSync(path.join(root, 'out/x22-tv.wgt'), zipSync(files, { level: 9 }))
console.log(`x22-tv.wgt ${version}: ${Object.keys(files).length} files`)
