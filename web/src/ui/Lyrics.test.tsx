import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { clearForTest } from '../api/lrclib'
import Lyrics from './Lyrics'

// Two lines a second and a half apart, in LRCLIB's real shape — the fraction is two digits
// there ("[00:01.50]"), which is hundredths, not milliseconds.
const SYNCED = '[00:00.00] first line\n[00:01.50] second line'

const song = { title: 'Song', artist: 'Band', album: 'Record', duration: 180 }

beforeEach(() => {
  clearForTest()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ syncedLyrics: SYNCED })),
  )
})

test('shows the words once they arrive', async () => {
  render(<Lyrics {...song} time={0} playing={false} />)
  expect(screen.getByText('Finding lyrics')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('second line')).toBeTruthy())
})

test('tapping a line seeks to where it starts', async () => {
  const onSeek = vi.fn()
  render(<Lyrics {...song} time={0} playing={false} onSeek={onSeek} />)

  const line = await screen.findByRole('button', { name: 'second line' })
  line.click()

  // 1500ms into the song is 1.5 seconds — seek takes seconds.
  expect(onSeek).toHaveBeenCalledWith(1.5)
})

test('without a seek the lines are inert rather than looking tappable', async () => {
  render(<Lyrics {...song} time={0} playing={false} />)
  const line = await screen.findByRole('button', { name: 'second line' })
  expect((line as HTMLButtonElement).disabled).toBe(true)
})

test('a song with no timed lyrics says so instead of sitting blank', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json([])),
  )
  render(<Lyrics {...song} album="" duration={0} time={0} playing={false} />)
  await waitFor(() => expect(screen.getByText('No timed lyrics for this song')).toBeTruthy())
})
