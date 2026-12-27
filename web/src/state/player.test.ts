import { beforeEach, expect, test, vi } from 'vitest'
import { getEngine } from '../audio/engine'
import { useAuth } from './auth'
import { mediaActions } from './mediaSession'
import { bindPlayer, usePlayer } from './player'
import { disconnectHomelab } from './ui'

const songs = [
  { id: 'a', title: 'A' },
  { id: 'b', title: 'B' },
]

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ 'subsonic-response': { status: 'ok' } })))
  useAuth.setState({ creds: { server: 'https://music.lan', user: 'u', token: 't', salt: 's' } })
  bindPlayer()
  usePlayer.setState({ queue: songs, index: 0, sleepAt: null, repeat: 'off', shuffle: false })
})

test('"end of track" sleep really stops at the end of the track', () => {
  const setNext = vi.spyOn(getEngine(), 'setNext')
  usePlayer.getState().setSleep('track')
  expect(setNext).toHaveBeenLastCalledWith(null) // nothing lined up to play on
  usePlayer.getState().setSleep(null)
  expect(setNext.mock.lastCall?.[0]).toContain('id=b') // cancelled: carry on as normal
})

test('disconnecting leaves nothing loaded that could start again', () => {
  usePlayer.getState().setSleep('track')
  disconnectHomelab()
  expect(getEngine().els.map((e) => e.getAttribute('src'))).toEqual([null, null])
})

test('lock-screen play and pause do what they say, whatever the state', () => {
  const toggle = vi.fn()
  usePlayer.setState({ toggle, playing: true })
  const actions = new Map(mediaActions(false))
  actions.get('play')!({ action: 'play' })
  expect(toggle).not.toHaveBeenCalled()
  actions.get('pause')!({ action: 'pause' })
  expect(toggle).toHaveBeenCalledOnce()
})

test('on iPhone the lock screen gets next/previous instead of ±10 s', () => {
  const names = (ios: boolean) => mediaActions(ios).map(([a]) => a)
  expect(names(false)).toContain('seekforward')
  expect(names(true)).not.toContain('seekforward')
  expect(names(true)).toContain('nexttrack')
})
