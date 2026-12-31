// Plays the part of x22-media.exe where there is no Windows, for smoke.js.
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'

const art = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAApGgMBR1nqzwAAAABJRU5ErkJggg=='
let state = { active: false }
const say = (change) => {
  state = { ...state, ...change, updatedAt: Date.now() }
  console.log(JSON.stringify(state))
}
say({})
const waiting = setInterval(() => {
  if (!existsSync(process.env.X22_GO)) return
  clearInterval(waiting)
  say({ active: true, id: 'Chrome', title: 'Other song', artist: 'Someone', playing: true, duration: 200000, position: 0, speed: 1, canSeek: true, artKey: '1', art })
}, 200)
createInterface({ input: process.stdin })
  .on('line', (line) => {
    if (line === 'pause' || line === 'play') say({ playing: line === 'play' })
    else if (line === 'toggle') say({ playing: !state.playing })
    else if (line === 'next') say({ title: 'Another song' })
  })
  .on('close', () => process.exit())
