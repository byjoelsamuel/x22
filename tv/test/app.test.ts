import fs from 'node:fs'
import { buttonFor } from '../src/remote'
import { useNav } from '../src/nav'
import { firstThatWorks, pairingBase } from '../src/SignIn'

describe('the remote', () => {
  it('knows Samsung’s keys, and a keyboard’s when trying it on a PC', () => {
    const code = (keyCode: number) => buttonFor({ keyCode, key: '' })
    expect([37, 38, 39, 40, 13, 10009, 10252, 427, 428].map(code)).toEqual(['left', 'up', 'right', 'down', 'ok', 'back', 'playpause', 'next', 'prev'])
    expect(buttonFor({ keyCode: 27, key: 'Escape' })).toBe('back')
    expect(buttonFor({ keyCode: 65, key: 'a' })).toBeUndefined()
  })
})

describe('Back', () => {
  it('goes back one screen at a time, and asks before closing x22', () => {
    const nav = () => useNav.getState()
    nav().go('library')
    nav().open({ kind: 'artist', id: '1' })
    nav().open({ kind: 'album', id: '2' })
    nav().show('player')
    nav().show('lyrics')
    const seen = []
    for (let i = 0; i < 7; i++) {
      nav().back()
      seen.push([nav().tab, nav().pages.length, nav().over.join()])
    }
    expect(seen).toEqual([
      ['library', 2, 'player'],
      ['library', 2, ''],
      ['library', 1, ''],
      ['library', 0, ''],
      ['home', 0, ''],
      ['home', 0, 'close'],
      ['home', 0, ''],
    ])
  })
})

describe('signing in', () => {
  it('finds the homelab next to Navidrome', () => {
    expect(pairingBase('http://192.168.0.100:4533')).toBe('http://192.168.0.100')
  })
  it('uses the first address that answers', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (!url.startsWith('http://192.168.0.100:4533/')) throw new TypeError('no route')
      return { ok: true, json: async () => ({ 'subsonic-response': { status: 'ok' } }) }
    })
    const who = { user: 'joel', token: 't', salt: 's' }
    expect((await firstThatWorks(['http://navidrome:4533', 'http://192.168.0.100:4533/'], who)).server).toBe('http://192.168.0.100:4533')
    await expect(firstThatWorks(['http://navidrome:4533'], who)).rejects.toThrow('no route')
    vi.unstubAllGlobals()
  })
})

describe('the package', () => {
  const xml = fs.readFileSync('public/config.xml', 'utf8')
  it('has an id Samsung accepts', () => {
    const [, id, pkg] = /tizen:application id="([^"]+)" package="([^"]+)"/.exec(xml)!
    expect(pkg).toMatch(/^[0-9a-zA-Z]{10}$/)
    expect(id).toBe(`${pkg}.x22`)
  })
  it('asks only for the network and the remote’s keys', () => {
    expect([...xml.matchAll(/privilege name="([^"]+)"/g)].map((m) => m[1].split('/').pop())).toEqual(['internet', 'tv.inputdevice'])
  })
})
