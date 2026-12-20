import { beforeEach, expect, test, vi } from 'vitest'
import { clearForTest, indexAt, lyricsFor, parse, pick, shortTitle } from './lrclib'

beforeEach(() => clearForTest())

test('parses LRC stamps, in time order', () => {
  const lines = parse('[00:12.50] second\n[00:03.00] first')
  expect(lines).toEqual([
    { atMs: 3000, text: 'first' },
    { atMs: 12500, text: 'second' },
  ])
})

test('fractions are hundredths or thousandths, not whatever digits appear', () => {
  // .5 is half a second, .50 is also half a second, .500 likewise — getting this wrong
  // drifts every line by up to a second, which is exactly where sync feels broken.
  expect(parse('[00:01.5] a')?.[0].atMs).toBe(1500)
  expect(parse('[00:01.50] a')?.[0].atMs).toBe(1500)
  expect(parse('[00:01.500] a')?.[0].atMs).toBe(1500)
})

test('one line can carry several stamps, and empty lines become a note', () => {
  // Starts inside the first three seconds on purpose, so no intro note is added and this
  // test is only about the repeated stamps.
  expect(parse('[00:02.00][01:20.00] chorus')).toEqual([
    { atMs: 2000, text: 'chorus' },
    { atMs: 80000, text: 'chorus' },
  ])
  expect(parse('[00:01.00]')).toEqual([{ atMs: 1000, text: '♪' }])
})

test('a long intro gets a note to hold, a short one does not', () => {
  expect(parse('[00:09.00] late')?.[0]).toEqual({ atMs: 0, text: '♪' })
  expect(parse('[00:02.00] early')).toHaveLength(1)
})

test('text without timings is not lyrics', () => {
  expect(parse('just a plain transcript')).toBeNull()
  expect(parse('')).toBeNull()
  expect(parse('null')).toBeNull()
})

test('picks the result whose length is closest to the song', () => {
  const lines = pick(
    [
      { syncedLyrics: '[00:01.00] wrong', duration: 400 },
      { syncedLyrics: '[00:01.00] right', duration: 243 },
      { syncedLyrics: null, duration: 240 },
    ],
    240,
  )
  expect(lines?.[0].text).toBe('right')
})

test('the current line is the last one that has started', () => {
  const lines = [
    { atMs: 0, text: 'a' },
    { atMs: 1000, text: 'b' },
    { atMs: 2000, text: 'c' },
  ]
  expect(indexAt(lines, 0)).toBe(0)
  expect(indexAt(lines, 999)).toBe(0)
  expect(indexAt(lines, 1000)).toBe(1)
  expect(indexAt(lines, 99_999)).toBe(2)
})

test('titles lose their brackets and remaster suffix', () => {
  expect(shortTitle('Song (feat. Someone) - 2014 Remaster')).toBe('Song')
  expect(shortTitle('(Instrumental)')).toBe('(Instrumental)')
})

test('a 404 from the exact match falls through to search rather than failing', async () => {
  const fetchImpl = vi.fn(async (url: string | URL | Request) =>
    String(url).includes('/get?')
      ? new Response('not found', { status: 404 })
      : Response.json([{ syncedLyrics: '[00:01.00] found by search', duration: 200 }]),
  )
  const song = { title: 'T', artist: 'A', album: 'Al', duration: 200 }

  expect(lyricsFor(song, fetchImpl as typeof fetch)).toEqual({ status: 'loading' })
  await vi.waitFor(() => expect(lyricsFor(song, fetchImpl as typeof fetch).status).toBe('ready'))

  const state = lyricsFor(song, fetchImpl as typeof fetch)
  expect(state.status === 'ready' && state.lines[0].text).toBe('found by search')
  expect(fetchImpl).toHaveBeenCalledTimes(2)
})

test('a song is only ever asked about once', async () => {
  const fetchImpl = vi.fn(async () => Response.json([{ syncedLyrics: '[00:01.00] x', duration: 10 }]))
  const song = { title: 'T', artist: 'A', album: '', duration: 0 }

  lyricsFor(song, fetchImpl as unknown as typeof fetch)
  lyricsFor(song, fetchImpl as unknown as typeof fetch)
  await vi.waitFor(() => expect(lyricsFor(song, fetchImpl as unknown as typeof fetch).status).toBe('ready'))
  lyricsFor(song, fetchImpl as unknown as typeof fetch)

  expect(fetchImpl).toHaveBeenCalledTimes(1)
})

test('nothing timed anywhere reads as none, not as a failure', async () => {
  const fetchImpl = vi.fn(async () => Response.json([{ syncedLyrics: null, duration: 200 }]))
  const song = { title: 'T', artist: 'A', album: '', duration: 0 }

  lyricsFor(song, fetchImpl as unknown as typeof fetch)
  await vi.waitFor(() => expect(lyricsFor(song, fetchImpl as unknown as typeof fetch).status).toBe('none'))
})
