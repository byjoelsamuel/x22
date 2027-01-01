import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { desktop } from './native/platform'
import { useAuth } from './state/auth'
import { bindBackButton, useBack } from './state/back'
import { bindPlayer, usePlayer } from './state/player'
import { useSettings } from './state/settings'
import { skipBy, sourceActions } from './state/source'
import { TabContext } from './state/tabs'
import { useUi } from './state/ui'
import './ui/app.css'
import './ui/shell.css'
import ConnectHomelab from './ui/ConnectHomelab'
import DynamicAccent from './ui/DynamicAccent'
import { toggleFullscreen } from './ui/fullscreen'
import Home from './ui/Home'
import Import from './ui/Import'
import Library from './ui/Library'
import LyricsScreen from './ui/LyricsScreen'
import MiniPlayer from './ui/MiniPlayer'
import Nav, { type TabId } from './ui/Nav'
import NowPlaying from './ui/NowPlaying'
import Onboarding from './ui/Onboarding'
import Settings from './ui/Settings'
import { useTheme } from './ui/theme'
import { useEdgeBack } from './ui/useEdgeBack'
import { useLeaving } from './ui/useLeaving'

/** One tab. Kept in the page but hidden while another tab is open. */
function TabView({ active, visit, reset, children }: { active: boolean; visit: number; reset: number; children: ReactNode }) {
  const info = useMemo(() => ({ active, visit, reset }), [active, visit, reset])
  return (
    <div className="tab-view" hidden={!active}>
      <TabContext.Provider value={info}>{children}</TabContext.Provider>
    </div>
  )
}

export default function App() {
  const connected = useAuth((s) => !!s.creds)
  const { theme, colour, background } = useTheme()
  const edgeToEdge = useSettings((s) => s.edgeToEdge)
  const onboarded = useSettings((s) => s.onboarded)
  const connectOpen = useUi((s) => s.connectOpen)
  const closeConnect = useUi((s) => s.closeConnect)
  const [tab, setTab] = useState<TabId>('home')
  const [playerOpen, setPlayerOpen] = useState(false)
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [libraryVersion, setLibraryVersion] = useState(0)
  const [visits, setVisits] = useState<Partial<Record<TabId, number>>>({ home: 1 })
  const [resets, setResets] = useState<Partial<Record<TabId, number>>>({})

  function openTab(next: TabId) {
    if (next === tab) {
      // Tapping the open tab goes back to its start.
      setResets((r) => ({ ...r, [tab]: (r[tab] ?? 0) + 1 }))
      return
    }
    setVisits((v) => ({ ...v, [next]: (v[next] ?? 0) + 1 }))
    setTab(next)
  }
  const over = lyricsOpen ? 'lyrics' : playerOpen ? 'player' : null
  const leaving = useLeaving(over)
  const tabInfo = (id: TabId) => ({ active: tab === id, visit: visits[id] ?? 0, reset: resets[id] ?? 0 })

  useEffect(() => {
    // The browser / iPhone status bar takes the page's background colour.
    const paint = () => {
      const bg = playerOpen ? '#15161d' : getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
      if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    }
    paint()
    const light = window.matchMedia?.('(prefers-color-scheme: light)')
    light?.addEventListener('change', paint)
    return () => light?.removeEventListener('change', paint)
  }, [theme, colour, background, playerOpen])

  // Drives the --sa-top override in index.css. An attribute rather than an inline style
  // because the native shell writes the raw insets inline, and inline always wins.
  useEffect(() => {
    if (edgeToEdge) document.documentElement.dataset.edgeToEdge = 'on'
    else document.documentElement.removeAttribute('data-edge-to-edge')
  }, [edgeToEdge])

  useEffect(() => {
    bindPlayer()
    bindBackButton()
  }, [])

  // Android back: sheet → Lyrics → Now Playing → inner screens → Home tab → background (never exit).
  useBack(tab !== 'home', () => openTab('home'), true)
  useBack(playerOpen, () => setPlayerOpen(false))
  useBack(lyricsOpen, () => setLyricsOpen(false))
  useBack(connectOpen, closeConnect)
  useEdgeBack()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      // Browsers do F11 themselves.
      if (e.key === 'F11' && desktop()) {
        e.preventDefault()
        return toggleFullscreen()
      }
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Space' && !t.closest('button, [role=slider]')) sourceActions.toggle()
      else if (e.key === 'ArrowRight' && e.shiftKey) sourceActions.next()
      else if (e.key === 'ArrowLeft' && e.shiftKey) sourceActions.prev()
      else if (e.key === 'ArrowRight' && !t.closest('[role=slider]')) skipBy(10)
      else if (e.key === 'ArrowLeft' && !t.closest('[role=slider]')) skipBy(-10)
      else if (e.key.toLowerCase() === 'l') void usePlayer.getState().toggleLike()
      else if (e.key.toLowerCase() === 'f' && !e.repeat) toggleFullscreen()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // First run (people who connected before this version count as onboarded).
  if (!onboarded && !connected) return <Onboarding />

  return (
    <div className="shell">
      <DynamicAccent />
      {visits.home && (
        <TabView {...tabInfo('home')}>
          <Home onOpenPlayer={() => setPlayerOpen(true)} />
        </TabView>
      )}
      {visits.library && (
        <TabView {...tabInfo('library')}>
          <Library refreshKey={libraryVersion} />
        </TabView>
      )}
      {visits.import && (
        <TabView {...tabInfo('import')}>
          <Import onLibraryChanged={() => setLibraryVersion((v) => v + 1)} />
        </TabView>
      )}
      {visits.settings && (
        <TabView {...tabInfo('settings')}>
          <Settings />
        </TabView>
      )}
      {!playerOpen && <MiniPlayer onOpen={() => setPlayerOpen(true)} />}
      <Nav tab={tab} onTab={openTab} />
      {(over || leaving) && (
        <div className={`over ${over ? '' : 'leaving'}`} aria-hidden={!over} key={over ?? leaving}>
          {(over ?? leaving) === 'lyrics' ? (
            <LyricsScreen onClose={() => setLyricsOpen(false)} />
          ) : (
            <NowPlaying onClose={() => setPlayerOpen(false)} onLyrics={() => setLyricsOpen(true)} />
          )}
        </div>
      )}
      {connectOpen && (
        <div className="sheet" role="dialog" aria-label="Connect homelab">
          <ConnectHomelab onDone={closeConnect} onSkip={closeConnect} skipLabel="Cancel" />
        </div>
      )}
    </div>
  )
}
