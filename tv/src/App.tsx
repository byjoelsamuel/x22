import { useEffect, useRef, useState, type ReactNode } from 'react'
import DitherImage from '../../web/src/ui/DitherImage'
import DynamicAccent from '../../web/src/ui/DynamicAccent'
import { IconHome, IconLibrary, IconSearch, IconSettings } from '../../web/src/ui/icons'
import { useTheme } from '../../web/src/ui/theme'
import { useAuth } from '../../web/src/state/auth'
import { bindPlayer, usePlayer } from '../../web/src/state/player'
import { useNowPlaying } from '../../web/src/state/source'
import { getEngine, setKindOf } from './engine'
import { keepSelection, move, selected } from './focus'
import Home from './Home'
import Library, { AlbumPage, ArtistPage, PlaylistPage } from './Library'
import LyricsScreen from './LyricsScreen'
import { useNav, type Over, type Page, type Tab } from './nav'
import Player from './Player'
import Queue from './Queue'
import { buttonFor, claimKeys, closeApp, keepAwake, type Button } from './remote'
import Search from './Search'
import Settings from './Settings'
import SignIn from './SignIn'

const TABS: { id: Tab; name: string; icon: ReactNode; page: ReactNode }[] = [
  { id: 'search', name: 'Search', icon: <IconSearch />, page: <Search /> },
  { id: 'home', name: 'Home', icon: <IconHome />, page: <Home /> },
  { id: 'library', name: 'Library', icon: <IconLibrary />, page: <Library /> },
  { id: 'settings', name: 'Settings', icon: <IconSettings />, page: <Settings /> },
]
const OVERS: Record<Over, ReactNode> = { player: <Player />, lyrics: <LyricsScreen />, queue: <Queue />, close: <Close /> }

/** Player buttons work on every screen. */
function press(button: Button) {
  const p = usePlayer.getState()
  if (!p.current()) return
  if (button === 'playpause' || (button === 'play' && !p.playing) || ((button === 'pause' || button === 'stop') && p.playing)) p.toggle()
  else if (button === 'next') p.next()
  else if (button === 'prev') p.prev()
  else if (button === 'forward') p.seek(Math.min(p.duration - 1, p.time + 10))
  else if (button === 'rewind') p.seek(Math.max(0, p.time - 10))
}

let started = false
function start() {
  if (started) return
  started = true
  claimKeys()
  bindPlayer()
  setKindOf((id) => {
    const s = usePlayer.getState().queue.find((x) => x.id === id)
    return s?.suffix && `${s.suffix} ${s.bitDepth ?? ''}/${s.samplingRate ?? ''}`
  })
  usePlayer.subscribe((s, was) => s.playing !== was.playing && keepAwake(s.playing))
  // Samsung stops apps you leave, so stop cleanly instead of being cut off.
  document.addEventListener('visibilitychange', () => document.hidden && usePlayer.getState().playing && getEngine().pause())
}

export default function App() {
  const root = useRef<HTMLDivElement>(null)
  const signedIn = useAuth((s) => !!s.creds)
  useTheme()
  useEffect(start, [])
  useEffect(() => keepSelection(root.current!), [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const button = buttonFor(e)
      if (!button) return
      if (button === 'ok') {
        // Pressed here, not left to the browser, which ignores some remotes' OK. Holding it presses once.
        e.preventDefault()
        if (e.repeat) return
        const on = selected()
        if (on) on.click()
        else move('down')
        return
      }
      e.preventDefault()
      if (button === 'up' || button === 'down' || button === 'left' || button === 'right') move(button, e.repeat)
      else if (e.repeat) return
      else if (button === 'back') {
        if (useAuth.getState().creds || useNav.getState().over.length) useNav.getState().back()
        else useNav.getState().show('close')
      } else press(button)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  return (
    <div ref={root}>
      {signedIn ? <Shell /> : <SignInShell />}
    </div>
  )
}

function SignInShell() {
  const closing = useNav((s) => s.over.includes('close'))
  return (
    <>
      <div inert={closing}>
        <SignIn />
      </div>
      {closing && <Close />}
    </>
  )
}

function Shell() {
  const { tab, pages, over } = useNav()
  // Tabs you've been to keep their place.
  const [seen, setSeen] = useState<Tab[]>([tab])
  if (!seen.includes(tab)) setSeen([...seen, tab])

  return (
    <>
      <DynamicAccent />
      <div className="base" data-screen inert={over.length > 0}>
        <Rail />
        <main>
          {TABS.filter((t) => seen.includes(t.id)).map((t) => (
            <Layer key={t.id} front={t.id === tab && !pages.length}>
              {t.page}
            </Layer>
          ))}
          {pages.map((p, i) => (
            <Layer key={`${i} ${p.kind} ${p.id}`} front={i === pages.length - 1}>
              <Opened page={p} />
            </Layer>
          ))}
        </main>
      </div>
      {over.map((o, i) => (
        <div key={o} inert={i < over.length - 1}>
          {OVERS[o]}
        </div>
      ))}
      <Trouble />
    </>
  )
}

const Layer = ({ front, children }: { front: boolean; children: ReactNode }) => (
  <div className={`page ${front ? '' : 'behind'}`} data-remember inert={!front}>
    {children}
  </div>
)

function Opened({ page }: { page: Page }) {
  if (page.kind === 'album') return <AlbumPage id={page.id} />
  if (page.kind === 'artist') return <ArtistPage id={page.id} />
  return <PlaylistPage id={page.id} />
}

function Rail() {
  const { tab, go, show } = useNav()
  const np = useNowPlaying(200)
  return (
    <nav className="rail" data-remember>
      <p className="logo dot">x22</p>
      {TABS.map((t) => (
        <button
          key={t.id}
          className="rail-item"
          aria-current={t.id === tab ? 'page' : undefined}
          onClick={(e) => {
            go(t.id)
            e.currentTarget.blur() // on to the page itself
          }}
        >
          {t.icon}
          {t.name}
        </button>
      ))}
      {np && (
        <button className="rail-now" onClick={() => show('player')} aria-label={`Now playing: ${np.title}, ${np.artist}`}>
          <DitherImage src={np.cover} className="rail-art" />
          <span className="cut">{np.title}</span>
          <span className="cut soft">{np.artist}</span>
        </button>
      )}
    </nav>
  )
}

function Close() {
  const back = useNav((s) => s.back)
  return (
    <div className="ask" data-screen role="alertdialog" aria-label="Close x22?">
      <div className="ask-card">
        <h1>Close x22?</h1>
        <p className="soft">The music stops.</p>
        <div className="buttons">
          <button className="button" data-first onClick={back}>
            Stay
          </button>
          <button className="button" onClick={closeApp}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

/** Says what's wrong with the music, whichever screen is open. */
function Trouble() {
  const error = usePlayer((s) => s.error)
  return error ? (
    <p className="trouble" role="alert">
      {error}
    </p>
  ) : null
}
