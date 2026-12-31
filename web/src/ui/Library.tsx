import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Album, AlbumListType, Artist, Playlist, Song } from '../api/types'
import { useApi, useAuth } from '../state/auth'
import { useBack } from '../state/back'
import { usePlayer } from '../state/player'
import { useTab } from '../state/tabs'
import ConnectCard from './ConnectCard'
import DitherImage from './DitherImage'
import { IconAlbum, IconArtist, IconChevron, IconHeart, IconQueue, IconSearch, IconShuffle } from './icons'
import Screen from './Screen'
import TrackList from './TrackList'

type List = 'playlists' | 'artists' | 'albums' | 'liked'
type View = { kind: List } | { kind: 'album' | 'artist' | 'playlist'; id: string }

const LISTS: { kind: List; name: string; icon: ReactNode }[] = [
  { kind: 'playlists', name: 'Playlists', icon: <IconQueue /> },
  { kind: 'artists', name: 'Artists', icon: <IconArtist /> },
  { kind: 'albums', name: 'Albums', icon: <IconAlbum /> },
  { kind: 'liked', name: 'Liked songs', icon: <IconHeart /> },
]

const SORTS: { id: AlbumListType; name: string }[] = [
  { id: 'newest', name: 'Recently added' },
  { id: 'recent', name: 'Recently played' },
  { id: 'frequent', name: 'Most played' },
  { id: 'random', name: 'Random' },
  { id: 'alphabeticalByName', name: 'A–Z' },
]

/** Tiny async loader hook. */
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  })
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (e: Error) => live && setState({ data: null, error: e.message, loading: false }),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export default function Library({ refreshKey = 0 }: { refreshKey?: number }) {
  const connected = useAuth((s) => !!s.creds)
  if (!connected) {
    return (
      <Screen title="Library">
        <ConnectCard
          title="Your library lives on your homelab"
          body="Connect Navidrome to browse albums, artists and playlists and stream them in lossless."
        />
      </Screen>
    )
  }
  return <LibraryBrowser refreshKey={refreshKey} />
}

/** The front page, with everything opened from it stacked on top. Each keeps its own place. */
function LibraryBrowser({ refreshKey }: { refreshKey: number }) {
  const [stack, setStack] = useState<View[]>([])
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const { active, reset } = useTab()
  const push = (v: View) => setStack((s) => [...s, v])
  const pop = () => setStack((s) => s.slice(0, -1))
  useBack(active && !!query, () => setQuery(''))
  useBack(active && stack.length > 0, pop)

  // Library tapped again: back to the front page.
  useEffect(() => {
    if (!reset) return
    setStack([])
    setQuery('')
  }, [reset])

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  const open = {
    album: (id: string) => push({ kind: 'album', id }),
    artist: (id: string) => push({ kind: 'artist', id }),
    playlist: (id: string) => push({ kind: 'playlist', id }),
  }
  const show = (v: View) => {
    if (v.kind === 'album') return <AlbumView id={v.id} onBack={pop} />
    if (v.kind === 'artist') return <ArtistView id={v.id} onBack={pop} onAlbum={open.album} />
    if (v.kind === 'playlist') return <PlaylistView id={v.id} onBack={pop} />
    return (
      <Screen title={LISTS.find((l) => l.kind === v.kind)!.name} onBack={pop}>
        {v.kind === 'albums' && <Albums refreshKey={refreshKey} onOpen={open.album} />}
        {v.kind === 'artists' && <Artists onOpen={open.artist} />}
        {v.kind === 'playlists' && <Playlists refreshKey={refreshKey} onOpen={open.playlist} />}
        {v.kind === 'liked' && <Liked />}
      </Screen>
    )
  }

  const gone = useGone(stack)
  const covered = (i: number) => (i < stack.length ? { inert: true, 'aria-hidden': true } : {})
  return (
    <>
      <div {...covered(0)}>
        <Screen title="Library">
          <label className="search">
            <IconSearch />
            <input
              type="search"
              placeholder="Songs, albums, artists"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search"
            />
          </label>
          {debounced ? (
            <SearchResults query={debounced} onAlbum={open.album} onArtist={open.artist} />
          ) : (
            <>
              <ul className="rows">
                {LISTS.map((l) => (
                  <li key={l.kind}>
                    <button onClick={() => push({ kind: l.kind })}>
                      {l.icon}
                      <span>{l.name}</span>
                      <span />
                      <IconChevron />
                    </button>
                  </li>
                ))}
              </ul>
              <RecentlyAdded refreshKey={refreshKey} onOpen={open.album} />
            </>
          )}
        </Screen>
      </div>
      {/* One list, so a closing screen keeps its content and scroll while it slides away. */}
      {[...stack.map((view, at) => ({ view, at })), ...(gone ? [gone] : [])].map(({ view, at }) => {
        const leaving = at >= stack.length
        return (
          <div key={viewKey(view, at)} className={`pushed ${leaving ? 'leaving' : ''}`} {...(leaving ? { inert: true, 'aria-hidden': true } : covered(at + 1))}>
            {show(view)}
          </div>
        )
      })}
    </>
  )
}

const viewKey = (v: View, depth: number) => `${depth}:${v.kind}:${'id' in v ? v.id : ''}`

/** The screen that was just closed, while it slides away. */
function useGone(stack: View[]) {
  const [seen, setSeen] = useState(stack)
  const [closed, setClosed] = useState<{ view: View; at: number } | null>(null)
  if (seen !== stack) {
    setSeen(stack)
    setClosed(stack.length < seen.length ? { view: seen[seen.length - 1], at: seen.length - 1 } : null)
  }
  useEffect(() => {
    if (!closed) return
    const t = setTimeout(() => setClosed(null), 240)
    return () => clearTimeout(t)
  }, [closed])
  return closed
}

function RecentlyAdded({ onOpen, refreshKey }: { onOpen: (id: string) => void; refreshKey: number }) {
  const api = useApi()!
  const { visit } = useTab()
  const { data, error } = useLoad(() => api.albumList('newest', 20, 0), [visit, refreshKey])
  return (
    <>
      <h2 className="section-title">Recently added</h2>
      {error && <p className="error">{error}</p>}
      <AlbumGrid albums={data ?? []} onOpen={onOpen} />
    </>
  )
}

function Albums({ onOpen, refreshKey }: { onOpen: (id: string) => void; refreshKey: number }) {
  const api = useApi()!
  const [sort, setSort] = useState<AlbumListType>('newest')
  const [albums, setAlbums] = useState<Album[]>([])
  const [more, setMore] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  async function load(reset: boolean) {
    const request = ++latest.current
    try {
      const page = await api.albumList(sort, 40, reset ? 0 : albums.length)
      if (request !== latest.current) return // the sort changed while this was loading
      setAlbums((a) => (reset ? page : [...a, ...page]))
      setMore(page.length === 40)
      setError(null)
    } catch (e) {
      if (request === latest.current) setError((e as Error).message)
    }
  }
  useEffect(() => {
    void load(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, refreshKey])

  return (
    <>
      <div className="chips">
        {SORTS.map((s) => (
          <button key={s.id} className={`chip ${sort === s.id ? 'on' : ''}`} onClick={() => setSort(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      {error && (
        <div className="row">
          <span className="error">{error}</span>
          <button className="pill" onClick={() => void load(!albums.length)}>
            Try again
          </button>
        </div>
      )}
      <AlbumGrid albums={albums} onOpen={onOpen} />
      {more && albums.length > 0 && (
        <button className="pill" onClick={() => void load(false)}>
          Load more
        </button>
      )}
    </>
  )
}

function AlbumGrid({ albums, onOpen }: { albums: Album[]; onOpen: (id: string) => void }) {
  const api = useApi()!
  return (
    <div className="grid">
      {albums.map((a) => (
        <button key={a.id} className="tile" onClick={() => onOpen(a.id)}>
          <DitherImage src={api.coverUrl(a.coverArt, 300)} grid={72} className="tile-art" alt={a.name} />
          <span className="tile-title">{a.name}</span>
          <span className="muted small tile-sub">{a.artist}</span>
        </button>
      ))}
    </div>
  )
}

function Artists({ onOpen }: { onOpen: (id: string) => void }) {
  const api = useApi()!
  const { visit } = useTab()
  const { data, error } = useLoad<Artist[]>(() => api.artists(), [visit])
  if (error) return <p className="error">{error}</p>
  return (
    <ul className="rows plain">
      {(data ?? []).map((a) => (
        <li key={a.id}>
          <button onClick={() => onOpen(a.id)}>
            <span>{a.name}</span>
            <span className="muted small mono">{a.albumCount ?? 0}</span>
            <IconChevron />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Playlists({ onOpen, refreshKey }: { onOpen: (id: string) => void; refreshKey: number }) {
  const api = useApi()!
  const { visit } = useTab()
  const { data, error } = useLoad<Playlist[]>(() => api.playlists(), [visit, refreshKey])
  if (error) return <p className="error">{error}</p>
  if (data && !data.length) return <p className="muted empty">No playlists yet. Create them in Navidrome.</p>
  return (
    <ul className="rows plain">
      {(data ?? []).map((p) => (
        <li key={p.id}>
          <button onClick={() => onOpen(p.id)}>
            <span>{p.name}</span>
            <span className="muted small mono">{p.songCount ?? 0}</span>
            <IconChevron />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Liked() {
  const api = useApi()!
  const { visit } = useTab()
  const { data, error } = useLoad(() => api.starred(), [visit])
  if (error) return <p className="error">{error}</p>
  return data ? <TrackList songs={data.songs} /> : null
}

function SearchResults({ query, onAlbum, onArtist }: { query: string; onAlbum: (id: string) => void; onArtist: (id: string) => void }) {
  const api = useApi()!
  const { data, error, loading } = useLoad(() => api.search(query), [query])
  if (error) return <p className="error">{error}</p>
  if (!data) return <p className="muted empty">{loading ? 'Searching…' : ''}</p>
  if (!data.songs.length && !data.albums.length && !data.artists.length) return <p className="muted empty">No results for “{query}”</p>
  return (
    <>
      {data.artists.length > 0 && (
        <div className="chips">
          {data.artists.map((a) => (
            <button key={a.id} className="chip" onClick={() => onArtist(a.id)}>
              {a.name}
            </button>
          ))}
        </div>
      )}
      {data.albums.length > 0 && <AlbumGrid albums={data.albums} onOpen={onAlbum} />}
      {data.songs.length > 0 && (
        <>
          <h2 className="label">Songs</h2>
          <TrackList songs={data.songs} />
        </>
      )}
    </>
  )
}

function DetailHeader(props: { title: string; sub?: string; cover?: string; songs: Song[] }) {
  const api = useApi()!
  const play = (shuffle: boolean) => {
    const p = usePlayer.getState()
    if (p.shuffle !== shuffle) p.toggleShuffle()
    p.playQueue(props.songs, shuffle ? Math.floor(Math.random() * props.songs.length) : 0)
  }
  return (
      <div className="detail-head">
        <DitherImage src={api.coverUrl(props.cover, 500)} grid={112} className="detail-art" alt={props.title} />
        <h1 className="detail-title">{props.title}</h1>
        {props.sub && <p className="muted">{props.sub}</p>}
        <div className="row-start">
          <button className="pill pill-solid" disabled={!props.songs.length} onClick={() => play(false)}>
            Play
          </button>
          <button className="pill" disabled={!props.songs.length} onClick={() => play(true)} aria-label="Shuffle">
            <IconShuffle width={18} height={18} />
          </button>
        </div>
      </div>
  )
}

/** While it loads, or when it couldn't: still offer the way back. */
function Pending({ message, onBack }: { message?: string | null; onBack: () => void }) {
  return (
    <Screen title="" plain onBack={onBack}>
      {message && <p className="error">{message}</p>}
    </Screen>
  )
}

function AlbumView({ id, onBack }: { id: string; onBack: () => void }) {
  const api = useApi()!
  const { data, error } = useLoad(() => api.album(id), [id])
  if (!data) return <Pending message={error} onBack={onBack} />
  const songs = data.song ?? []
  return (
    <Screen title={data.name} plain onBack={onBack}>
      <DetailHeader title={data.name} sub={[data.artist, data.year].filter(Boolean).join(' · ')} cover={data.coverArt} songs={songs} />
      <TrackList songs={songs} numbered />
    </Screen>
  )
}

function ArtistView({ id, onBack, onAlbum }: { id: string; onBack: () => void; onAlbum: (id: string) => void }) {
  const api = useApi()!
  const { data, error } = useLoad(() => api.artist(id), [id])
  if (!data) return <Pending message={error} onBack={onBack} />
  return (
    <Screen title={data.name} onBack={onBack}>
      <AlbumGrid albums={data.album ?? []} onOpen={onAlbum} />
    </Screen>
  )
}

function PlaylistView({ id, onBack }: { id: string; onBack: () => void }) {
  const api = useApi()!
  const { data, error } = useLoad(() => api.playlist(id), [id])
  if (!data) return <Pending message={error} onBack={onBack} />
  const songs = data.entry ?? []
  return (
    <Screen title={data.name} plain onBack={onBack}>
      <DetailHeader title={data.name} sub={`${songs.length} tracks`} cover={data.coverArt} songs={songs} />
      <TrackList songs={songs} />
    </Screen>
  )
}
