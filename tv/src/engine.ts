import { create } from 'zustand'
import type { DspSettings, EngineEvents } from '../../web/src/audio/engine'
import { StallWatchdog } from '../../web/src/audio/watchdog'

/**
 * Playback on the TV. Songs go to the TV's own player untouched: no EQ graph in between, both
 * because Samsung's browser often plays silence through one and because this way nothing in
 * x22 resamples the file.
 *
 * Not every TV plays every FLAC. When one won't start, x22 asks Navidrome for an MP3 of it
 * and remembers that for other files of the same kind until the app is closed.
 */

interface Converted {
  /** The song that's playing is a converted copy. */
  now: boolean
}
export const useConverted = create<Converted>(() => ({ now: false }))

/** Names the kind of file behind a stream, e.g. "flac 24/96000". Set by the app. */
let kindOf: (id: string) => string | undefined = () => undefined
export const setKindOf = (f: typeof kindOf) => {
  kindOf = f
}

const idIn = (url: string) => new URL(url, location.href).searchParams.get('id') ?? ''

/** The same song as a 320 kbps MP3, which every TV plays. */
export function convertedUrl(url: string) {
  const u = new URL(url, location.href)
  u.searchParams.set('format', 'mp3')
  u.searchParams.set('maxBitRate', '320')
  return u.href
}

const noop = () => {}

export class TvEngine {
  events: EngineEvents = {}
  private readonly els = [this.element(), this.element()]
  private active = 0
  /** The original address of what each element holds. */
  private readonly holds: (string | null)[] = [null, null]
  private nextUrl: string | null = null
  private token = 0
  /** Whether music should be playing. An earlier start that only now gets going asks this. */
  private wanted = false
  private readonly refused = new Set<string>()
  private readonly watchdog: StallWatchdog

  constructor(stallMs = 9000) {
    this.watchdog = new StallWatchdog(stallMs)
  }

  get current(): HTMLAudioElement {
    return this.els[this.active]
  }
  /** x22 doesn't touch the signal here, so it has no rate of its own to report. */
  readonly sampleRate = null
  readonly ctx = null

  private element() {
    const el = new Audio()
    el.preload = 'auto'
    const mine = (f: () => void) => () => el === this.current && f()
    const time = mine(() => {
      if (el.currentTime > 0) this.started()
      this.events.onTime?.(el.currentTime, el.duration || 0)
    })
    el.addEventListener('timeupdate', time)
    el.addEventListener('durationchange', time)
    el.addEventListener('playing', mine(() => {
      this.events.onBuffering?.(false)
      this.events.onPlaying?.(true)
    }))
    el.addEventListener('pause', mine(() => !el.ended && this.events.onPlaying?.(false)))
    el.addEventListener('waiting', mine(() => this.events.onBuffering?.(true)))
    el.addEventListener('ended', mine(() => this.ended()))
    el.addEventListener('error', mine(() => el.getAttribute('src') && this.failed()))
    return el
  }

  private isConverted(i: number) {
    const el = this.els[i]
    return !!this.holds[i] && el.src !== new URL(this.holds[i]!, location.href).href
  }

  private load(i: number, url: string, convert = this.refused.has(kindOf(idIn(url)) ?? '')) {
    this.holds[i] = url
    this.els[i].src = convert ? convertedUrl(url) : url
  }

  async play(url: string, opts: { sampleRate?: number; startAt?: number } = {}) {
    const other = 1 - this.active
    if (this.holds[other] === url && !this.els[other].error) this.active = other // it was ready and waiting
    else if (this.holds[this.active] !== url || this.current.error) this.load(this.active, url)
    await this.begin(opts.startAt ?? 0)
  }

  private async begin(from: number | null) {
    const token = ++this.token
    this.wanted = true
    const el = this.current
    for (const e of this.els) if (e !== el && !e.paused) e.pause()
    if (from !== null && el.currentTime !== from) el.currentTime = from
    useConverted.setState({ now: false })
    this.events.onBuffering?.(true)
    this.watchdog.arm(() => this.failed())
    try {
      await el.play()
      if (!this.wanted || el !== this.current) el.pause()
    } catch (e) {
      // A file that can't be played also fires "error", which decides what to do.
      if (token !== this.token || (e as DOMException).name !== 'NotAllowedError') return
      this.watchdog.cancel()
      this.events.onBuffering?.(false)
      this.events.onPlaying?.(false)
    }
  }

  private started() {
    this.watchdog.cancel()
    // Only now is it sure that the file was the problem and not the network.
    if (this.isConverted(this.active) && !useConverted.getState().now) {
      useConverted.setState({ now: true })
      const kind = kindOf(idIn(this.holds[this.active]!))
      if (kind) this.refused.add(kind)
    }
  }

  /** The song didn't start, or stopped with an error: try the converted copy, then give up. */
  private failed() {
    this.watchdog.cancel()
    const url = this.holds[this.active]
    const at = this.current.currentTime
    const lost = this.current.error?.code === MediaError.MEDIA_ERR_NETWORK
    if (url && !lost && !this.isConverted(this.active)) {
      this.load(this.active, url, true)
      void this.begin(at || 0)
      return
    }
    this.token++
    this.wanted = false
    this.current.pause()
    this.events.onBuffering?.(false)
    this.events.onPlaying?.(false)
    // Every TV plays MP3, so if that failed too it's the connection.
    this.events.onError?.('Can’t get this song from your homelab. Press play to try again.')
  }

  async resume() {
    const url = this.holds[this.active]
    if (this.current.error && url) {
      const at = this.current.currentTime
      this.load(this.active, url)
      return this.begin(at)
    }
    await this.begin(null)
  }

  pause() {
    this.token++
    this.wanted = false
    this.watchdog.cancel()
    this.current.pause()
    this.events.onBuffering?.(false)
  }

  seek(t: number) {
    const el = this.current
    if (Number.isFinite(t)) el.currentTime = Math.max(0, Math.min(t, el.duration || t))
  }

  stop() {
    this.token++
    this.wanted = false
    this.nextUrl = null
    this.watchdog.cancel()
    this.els.forEach((el, i) => {
      this.holds[i] = null
      el.pause()
      el.removeAttribute('src')
      el.load()
    })
  }

  /** Gets the next song ready, so it follows without a gap. */
  setNext(url: string | null) {
    this.nextUrl = url
    const other = 1 - this.active
    if (url && url !== this.holds[this.active] && this.holds[other] !== url) {
      this.load(other, url)
      this.els[other].load()
    }
  }

  private ended() {
    const url = this.nextUrl
    const other = 1 - this.active
    if (!url || this.holds[other] !== url) return this.events.onEnded?.(false)
    this.nextUrl = null
    this.active = other
    if (this.els[other].error) this.failed() // couldn't be loaded ahead: same rescue as ever
    else void this.begin(0)
    this.events.onEnded?.(true)
  }

  // The EQ isn't on the TV.
  setDsp: (d: Partial<DspSettings>) => void = noop
  readonly spectrum = { read: () => [] as number[] }
}

let engine: TvEngine | null = null
export const getEngine = () => (engine ??= new TvEngine())
