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

function openPlayer() {
  useSettings.setState({ onboarded: true })
  useAuth.setState({ creds })
  usePlayer.setState({ queue: [{ id: 's1', title: 'Song', artist: 'Band' }, { id: 's2', title: 'Second' }], index: 0, time: 0, duration: 100 })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /open player|now playing/i }))
}

test('the player keeps its extras in a menu, and back closes one layer at a time', () => {
  openPlayer()
  expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull()
  const more = () => fireEvent.click(screen.getByRole('button', { name: 'More' }))
  more()
  for (const name of ['Like', 'Shuffle', 'Repeat', 'Original cover']) expect(screen.getByRole('button', { name })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /^Sleep timer/ }))
  expect(screen.getByRole('button', { name: '30 minutes' })).toBeTruthy()
  act(() => void handleBack())
  expect(screen.queryByRole('button', { name: '30 minutes' })).toBeNull()
  act(() => void handleBack())
  expect(screen.queryByRole('dialog', { name: 'Player menu' })).toBeNull()

  more()
  fireEvent.click(screen.getByRole('button', { name: /^Up next/ }))
  expect(screen.getByText('Second')).toBeTruthy()
  act(() => void handleBack())
  expect(screen.queryByText('Second')).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Now playing' })).toBeTruthy()
})

test('vinyl mode turns the player into a turntable, and stays on', () => {
  openPlayer()
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vinyl mode' }))
  expect(document.querySelector('.deck .record')).toBeTruthy()
  for (const name of ['Play', 'Previous', 'Next']) expect(screen.getByRole('button', { name })).toBeTruthy()
  expect(screen.getByRole('slider', { name: 'Seek' })).toBeTruthy()

  act(() => void handleBack())
  // Lyrics go where the title is, instead of opening their own screen.
  fireEvent.click(screen.getByRole('button', { name: 'Lyrics' }))
  expect(document.querySelector('.np-meta .np-words')).toBeTruthy()
  expect(document.querySelector('.deck .record')).toBeTruthy()
  expect(screen.queryByRole('dialog', { name: 'Lyrics screen' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Lyrics' }))
  expect(document.querySelector('.np-words')).toBeNull()

  // With nothing playing the deck is empty, not a blank screen.
  act(() => usePlayer.setState({ queue: [], index: -1, playing: false }))
  expect(document.querySelector('.deck .record')).toBeNull()
  expect(screen.getByText('Nothing on')).toBeTruthy()
  act(() => useSettings.setState({ vinyl: false }))
})

test('a button and the F key fill the screen, where that is possible', () => {
  let filled: Element | null = null
  const change = (to: Element | null) => async () => {
    filled = to
    document.dispatchEvent(new Event('fullscreenchange'))
  }
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => filled })
  Object.assign(document, { exitFullscreen: change(null) })
  document.documentElement.requestFullscreen = change(document.documentElement)

  const { unmount } = render(<App />)
  expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull()
  unmount()
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
  expect(filled).toBe(document.documentElement)
  expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeTruthy()
  act(() => void fireEvent.keyDown(document.body, { key: 'f' }))
  expect(filled).toBeNull()
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false })
})

test('album covers are the real ones by default, and one setting changes them everywhere', () => {
  openPlayer()
  expect(useSettings.getState().covers).toBe('original')
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  fireEvent.click(screen.getByRole('button', { name: 'Original cover' }))
  expect(useSettings.getState().covers).toBe('dither')
  fireEvent.click(screen.getByRole('button', { name: 'Original cover' }))
  expect(useSettings.getState().covers).toBe('original')
})

test('dragging the progress bar seeks once, on release, and never closes the player', () => {
  const seek = vi.spyOn(usePlayer.getState(), 'seek').mockImplementation(() => {})
  openPlayer()
  const bar = screen.getByRole('slider', { name: 'Seek' }).parentElement!
  bar.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 44, right: 200, bottom: 44, x: 0, y: 0 }) as DOMRect
  // jsdom has no PointerEvent, and drops the coordinates of a made-up one.
  const pointer = (type: string, clientX: number, clientY: number) => fireEvent(bar, new MouseEvent(type, { bubbles: true, clientX, clientY }))
  pointer('pointerdown', 20, 10)
  pointer('pointermove', 100, 200)
  expect(seek).not.toHaveBeenCalled()
  pointer('pointerup', 100, 200)
  expect(seek.mock.calls).toEqual([[50]])
  expect(screen.getByRole('dialog', { name: 'Now playing' })).toBeTruthy()
})

test('an EQ curve can be saved by name, without a browser prompt (the Windows app has none)', () => {
  useSettings.setState({ onboarded: true })
  act(() => useSettings.getState().setGain(0, 4))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '+ Save' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Preset name' }), { target: { value: ' My IEMs ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('option', { name: 'My IEMs' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.queryByRole('textbox', { name: 'Preset name' })).toBeNull()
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
