import { convertedUrl, setKindOf, TvEngine, useConverted } from '../src/engine'

const raw = (id: string) => `http://music:4533/rest/stream?u=j&id=${id}&format=raw`
const error = (code: number) => ({ code }) as MediaError

class FakeAudio extends EventTarget {
  src = ''
  currentTime = 0
  duration = 200
  paused = true
  ended = false
  error: MediaError | null = null
  preload = ''
  getAttribute = () => this.src || null
  removeAttribute = () => void (this.src = '')
  load() {}
  async play() {
    this.paused = false
  }
  pause() {
    this.paused = true
  }
  fire(type: string) {
    this.dispatchEvent(new Event(type))
  }
  fails(code: number) {
    this.error = error(code)
    this.fire('error')
  }
  plays() {
    this.error = null
    this.currentTime ||= 0.2
    this.fire('timeupdate')
  }
}

let made: FakeAudio[]
let said: string[]
const engine = () => {
  const e = new TvEngine(1000)
  e.events = { onError: (m) => said.push(m), onEnded: (ready) => said.push(`ended ${ready}`) }
  return e
}
beforeEach(() => {
  made = []
  said = []
  vi.useFakeTimers()
  vi.stubGlobal('Audio', function () {
    const a = new FakeAudio()
    made.push(a)
    return a
  })
  vi.stubGlobal('MediaError', { MEDIA_ERR_NETWORK: 2, MEDIA_ERR_DECODE: 3, MEDIA_ERR_SRC_NOT_SUPPORTED: 4 })
  setKindOf((id) => (id.startsWith('f') ? 'flac 24/96000' : 'mp3 /44100'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('TvEngine', () => {
  it('plays the original file', async () => {
    await engine().play(raw('f1'))
    expect(made[0].src).toBe(raw('f1'))
    expect(useConverted.getState().now).toBe(false)
  })

  it('takes an MP3 when the TV can’t play a file, and remembers the kind', async () => {
    const e = engine()
    await e.play(raw('f1'))
    made[0].fails(4)
    expect(made[0].src).toBe(convertedUrl(raw('f1')))
    expect(made[0].src).toContain('format=mp3')
    expect(useConverted.getState().now).toBe(false) // not until it really plays
    made[0].plays()
    expect(useConverted.getState().now).toBe(true)
    await e.play(raw('f2'))
    expect(made[0].src).toBe(convertedUrl(raw('f2')))
    await e.play(raw('m1'))
    expect(made[0].src).toBe(raw('m1'))
    expect(said).toEqual([])
  })

  it('also when a file just never starts', async () => {
    await engine().play(raw('f1'))
    vi.advanceTimersByTime(1100)
    expect(made[0].src).toBe(convertedUrl(raw('f1')))
  })

  it('doesn’t blame the file when nothing at all plays', async () => {
    const e = engine()
    await e.play(raw('f1'))
    made[0].fails(4)
    made[0].fails(4)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('homelab')
    await e.play(raw('f2'))
    expect(made[0].src).toBe(raw('f2'))
  })

  it('says so when the homelab goes away, and carries on from there', async () => {
    const e = engine()
    await e.play(raw('f1'))
    made[0].plays()
    made[0].currentTime = 42
    made[0].fails(2)
    expect(said[0]).toContain('homelab')
    await e.resume()
    expect(made[0].src).toBe(raw('f1'))
    expect(made[0].currentTime).toBe(42)
    expect(made[0].paused).toBe(false)
  })

  it('has the next song ready and never plays two at once', async () => {
    const e = engine()
    await e.play(raw('f1'))
    made[0].plays()
    e.setNext(raw('f2'))
    expect(made[1].src).toBe(raw('f2'))
    made[0].ended = true
    made[0].fire('ended')
    expect(said).toEqual(['ended true'])
    expect(made[1].paused).toBe(false)
    await e.play(raw('f3'))
    expect(made.filter((a) => !a.paused)).toHaveLength(1)
  })

  it('keeps playing after a quick pause and play', async () => {
    const e = engine()
    const first = e.play(raw('f1'))
    e.pause()
    const again = e.resume()
    await Promise.all([first, again])
    expect(made[0].paused).toBe(false)
    const late = e.resume()
    e.pause()
    await late
    expect(made[0].paused).toBe(true)
  })

  it('rescues a next song that couldn’t be loaded ahead', async () => {
    const e = engine()
    await e.play(raw('m1'))
    e.setNext(raw('f2'))
    made[1].fails(4)
    made[0].fire('ended')
    expect(made[1].src).toBe(convertedUrl(raw('f2')))
  })
})
