// Time-synced lyrics from LRCLIB (lrclib.net), an open lyrics database that needs no account
// and no key. Only the song's title, artist, album and length are sent, and only while the
// lyrics panel is open. Each song is asked about once and the last 20 answers are kept.
//
// LRCLIB answers with access-control-allow-origin: *, so the browser build calls it directly;
// no proxy and no Caddy route. Works for whatever is playing, x22's own queue or another app
// x22 is following, because every field it needs is already on NowPlayingView.

export interface LyricLine {
  /** Milliseconds into the song that this line starts. */
  atMs: number
  text: string
}

export type LyricsState =
  | { status: 'loading' }
  /** LRCLIB has no timed lyrics for this song. */
  | { status: 'none' }
  /** It couldn't be reached. Asked again on the next song, or after a minute. */
  | { status: 'failed' }
  | { status: 'ready'; lines: LyricLine[] }

export interface SongKey {
  title: string
  artist: string
  album: string
  /** Song length in seconds. 0 when unknown, which happens with external players. */
  duration: number
}

const BASE = 'https://lrclib.net/api'
const RETRY_MS = 60_000
const MAX_CACHE = 20

const cache = new Map<string, LyricsState>()
const failedAt = new Map<string, number>()
const inFlight = new Map<string, Promise<LyricsState>>()

export function songKey(s: Pick<SongKey, 'title' | 'artist'>): string {
  return `${s.title}\u0000${s.artist}`
}

const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?]/g

/**
 * LRC text ("[01:02.50] words", sometimes several stamps on one line) into lines in time
 * order. A line with no words of its own becomes a note symbol, and so does the intro when
 * the singing starts more than three seconds in, so the panel has something to hold while
 * the song opens. Null when the text carries no timings at all, which is LRCLIB's way of
 * saying it only has a plain transcript.
 */
export function parse(lrc: string | null | undefined): LyricLine[] | null {
  if (!lrc || !lrc.trim() || lrc === 'null') return null
  const out: LyricLine[] = []
  for (const raw of lrc.split('\n')) {
    const stamps = [...raw.matchAll(STAMP)]
    if (stamps.length === 0) continue
    const last = stamps[stamps.length - 1]
    const words = raw.slice(last.index + last[0].length).trim() || '♪'
    for (const m of stamps) {
      const [, min, sec, frac = ''] = m
      const ms = frac.length === 0 ? 0 : frac.length === 1 ? +frac * 100 : frac.length === 2 ? +frac * 10 : +frac.slice(0, 3)
      out.push({ atMs: +min * 60_000 + +sec * 1000 + ms, text: words })
    }
  }
  if (out.length === 0) return null
  out.sort((a, b) => a.atMs - b.atMs)
  if (out[0].atMs > 3000) out.unshift({ atMs: 0, text: '♪' })
  return out
}

interface SearchResult {
  syncedLyrics?: string | null
  duration?: number
}

/** From search results: the timed lyrics whose length sits closest to the song's. */
export function pick(results: SearchResult[], duration: number): LyricLine[] | null {
  let best: LyricLine[] | null = null
  let bestGap = Number.MAX_VALUE
  for (const r of results) {
    const lines = parse(r.syncedLyrics)
    if (!lines) continue
    const gap = duration > 0 ? Math.abs((r.duration ?? 0) - duration) : 0
    if (gap < bestGap) {
      best = lines
      bestGap = gap
    }
  }
  return best
}

/** The line being sung at [positionMs]: the last one that has started. */
export function indexAt(lines: LyricLine[], positionMs: number): number {
  let lo = 0
  let hi = lines.length - 1
  let ans = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].atMs <= positionMs) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return ans
}

/** "Song (feat. Someone) - 2014 Remaster" into "Song". */
export function shortTitle(title: string): string {
  const cut = title.replace(/\s*[([].*?[)\]]/g, '').split(' - ')[0].trim()
  return cut || title
}

export function getUrl(s: SongKey): string {
  const q = new URLSearchParams({
    track_name: s.title,
    artist_name: s.artist,
    album_name: s.album,
    duration: String(Math.round(s.duration)),
  })
  return `${BASE}/get?${q}`
}

export function searchUrl(s: SongKey): string {
  return `${BASE}/search?${new URLSearchParams({ track_name: s.title, artist_name: s.artist })}`
}

async function lookup(s: SongKey, fetchImpl: typeof fetch): Promise<LyricsState> {
  // The exact match first — it needs the album and the length — then a search by title and
  // artist. A 404 from /get only means "no exact match", so it falls through rather than
  // counting as a failure; anything else is a real problem worth reporting.
  if (s.album && s.duration > 0) {
    const res = await fetchImpl(getUrl(s))
    if (res.ok) {
      const lines = parse(((await res.json()) as SearchResult).syncedLyrics)
      if (lines) return { status: 'ready', lines }
    } else if (res.status !== 404) {
      throw new Error(`LRCLIB answered ${res.status}`)
    }
  }
  const res = await fetchImpl(searchUrl(s))
  if (!res.ok) throw new Error(`LRCLIB answered ${res.status}`)
  const lines = pick((await res.json()) as SearchResult[], s.duration)
  return lines ? { status: 'ready', lines } : { status: 'none' }
}

/**
 * What's known about this song's lyrics, starting the lookup the first time it's asked.
 * Safe to call on every render: a song already being looked up returns 'loading' rather than
 * firing a second request.
 */
export function lyricsFor(s: SongKey, fetchImpl: typeof fetch = fetch): LyricsState {
  const key = songKey(s)
  const have = cache.get(key)
  if (have && (have.status !== 'failed' || Date.now() - (failedAt.get(key) ?? 0) < RETRY_MS)) {
    // Touch it so the least recently used song is the one dropped.
    cache.delete(key)
    cache.set(key, have)
    return have
  }
  if (inFlight.has(key)) return { status: 'loading' }

  const run = lookup(s, fetchImpl)
    .catch((): LyricsState => {
      failedAt.set(key, Date.now())
      return { status: 'failed' }
    })
    .then((state) => {
      cache.set(key, state)
      while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string)
      inFlight.delete(key)
      notify()
      return state
    })

  inFlight.set(key, run)
  cache.set(key, { status: 'loading' })
  return { status: 'loading' }
}

// Lyrics arrive long after the render that asked for them, and there is no store to put them
// in — so anything showing lyrics subscribes here and re-reads lyricsFor when one lands.
const listeners = new Set<() => void>()

function notify() {
  for (const l of listeners) l()
}

export function onLyrics(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Lets tests start from an empty database. */
export function clearForTest(): void {
  cache.clear()
  failedAt.clear()
  inFlight.clear()
}
