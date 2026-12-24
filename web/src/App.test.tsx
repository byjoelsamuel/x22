import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { useAuth } from './state/auth'
import { handleBack } from './state/back'
import { usePlayer } from './state/player'
import { useSettings } from './state/settings'
import { useUi } from './state/ui'

const creds = { server: 'https://music.lan', user: 'joel', token: 't', salt: 's' }

beforeEach(() => {
  useAuth.setState({ creds: null })
  useUi.setState({ connectOpen: false })
  usePlayer.setState({ queue: [], index: -1, playing: false })
  useSettings.setState({ edgeToEdge: false })
  document.documentElement.removeAttribute('data-edge-to-edge')
})

test('first run offers the homelab, but it can be skipped', () => {
  useSettings.setState({ onboarded: false })
  render(<App />)
  expect(screen.getByRole('button', { name: 'Connect' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Skip/ }))
  expect(useSettings.getState().onboarded).toBe(true)
  // lands on Home with the EQ — no login wall
  expect(screen.getByText('Equaliser')).toBeTruthy()
})

test('without a homelab the app still works and Library asks to connect', () => {
  useSettings.setState({ onboarded: true })
  render(<App />)
  expect(screen.getByText('Sound mode')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  expect(screen.getByText('Your library lives on your homelab')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Connect homelab' }))
  expect(useUi.getState().connectOpen).toBe(true)
  expect(screen.getByRole('dialog', { name: 'Connect homelab' })).toBeTruthy()
})

test('existing users who already connected skip onboarding', () => {
  useSettings.setState({ onboarded: false })
  useAuth.setState({ creds })
  render(<App />)
  expect(screen.getByText('Equaliser')).toBeTruthy()
})

// The setting only does anything through this attribute: index.css zeroes --sa-top off it.
// Worth pinning, because nothing else would fail if the wiring quietly came loose.
test('the experimental notch setting drives the attribute the CSS keys off', () => {
  useSettings.setState({ onboarded: true })
  render(<App />)
  expect(document.documentElement.hasAttribute('data-edge-to-edge')).toBe(false)

  act(() => useSettings.setState({ edgeToEdge: true }))
  expect(document.documentElement.dataset.edgeToEdge).toBe('on')

  act(() => useSettings.setState({ edgeToEdge: false }))
  expect(document.documentElement.hasAttribute('data-edge-to-edge')).toBe(false)
})

test('disconnecting the homelab clears its queue', () => {
  useSettings.setState({ onboarded: true })
  useAuth.setState({ creds })
  usePlayer.setState({ queue: [{ id: 's1', title: 'Song' }], index: 0 })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
  expect(useAuth.getState().creds).toBeNull()
  expect(usePlayer.getState().queue).toEqual([])
  expect(screen.getByRole('button', { name: 'Connect' })).toBeTruthy()
})

test('lyrics are a screen of their own, and back returns to the player', () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])))
  useSettings.setState({ onboarded: true })
  useAuth.setState({ creds })
  usePlayer.setState({ queue: [{ id: 's1', title: 'Song', artist: 'Band' }], index: 0 })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /open player|now playing/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Lyrics' }))
  expect(screen.getByRole('dialog', { name: 'Lyrics screen' })).toBeTruthy()
  expect(screen.queryByRole('dialog', { name: 'Now playing' })).toBeNull()

  act(() => void handleBack())
  expect(screen.queryByRole('dialog', { name: 'Lyrics screen' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Now playing' })).toBeTruthy()
})

/** A pretend Navidrome with one album. */
function fakeNavidrome() {
  const album = { id: 'al1', name: 'First Album', artist: 'Band', song: [{ id: 's1', title: 'Opening Song' }] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json({ 'subsonic-response': { status: 'ok', album, albumList2: { album: String(url).includes('getAlbumList2') ? [album] : [] } } }),
    ),
  )
}

test('Library keeps your place while you visit another tab, and back still works inside it', async () => {
  fakeNavidrome()
  useSettings.setState({ onboarded: true })
  useAuth.setState({ creds })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  fireEvent.click(await screen.findByRole('button', { name: /First Album/ }))
  expect(await screen.findByText('Opening Song')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.queryByRole('heading', { name: 'First Album' })).toBeNull() // hidden, not on top
  fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  expect(screen.getByRole('heading', { name: 'First Album' })).toBeTruthy()

  act(() => void handleBack()) // album → list, not straight to Home
  expect(screen.getByRole('heading', { name: 'Library' })).toBeTruthy()
  act(() => void handleBack())
  expect(screen.getByText('Sound mode')).toBeTruthy()
})

test('tapping the open tab again returns to its first screen', async () => {
  fakeNavidrome()
  useSettings.setState({ onboarded: true })
  useAuth.setState({ creds })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  fireEvent.click(await screen.findByRole('button', { name: /First Album/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Library' })).toBeTruthy())
})

test('on an iPhone Home Screen app, a swipe from the left edge goes back', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
  Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
  try {
    useSettings.setState({ onboarded: true })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const swipe = (from: number) => {
      fireEvent.touchStart(document, { touches: [{ clientX: from, clientY: 300 }] })
      fireEvent.touchEnd(document, { changedTouches: [{ clientX: from + 120, clientY: 305 }] })
    }
    swipe(150) // middle of the screen: nothing
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
    swipe(5)
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull()
  } finally {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'standalone')
  }
})
