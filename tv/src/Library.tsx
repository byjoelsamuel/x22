import { useEffect, useRef, useState } from 'react'
import type { Album, Song } from '../../web/src/api/types'
import { useApi } from '../../web/src/state/auth'
import { usePlayer } from '../../web/src/state/player'
import DitherImage from '../../web/src/ui/DitherImage'
import { IconPlay, IconShuffle } from '../../web/src/ui/icons'
import { useNav } from './nav'
import { AlbumTile, Songs, Tile, Wait } from './parts'
import { useLoad } from './useLoad'

const LISTS = [
  ['albums', 'Albums'],
  ['artists', 'Artists'],
  ['playlists', 'Playlists'],
  ['liked', 'Liked songs'],
] as const

export default function Library() {
  const [list, setList] = useState<(typeof LISTS)[number][0]>('albums')
  return (
    <>
      <h1>Library</h1>
      <div className="choices" data-row role="tablist">
        {LISTS.map(([id, name]) => (
          <button key={id} className="choice" role="tab" aria-selected={id === list} data-first={id === list ? '' : undefined} onClick={() => setList(id)}>
            {name}
          </button>
        ))}
      </div>
      {list === 'albums' && <Albums />}
      {list === 'artists' && <Artists />}
      {list === 'playlists' && <Playlists />}
      {list === 'liked' && <Liked />}
    </>
  )
}

const PAGE = 48
function Albums() {
  const api = useApi()!
  const [albums, setAlbums] = useState<Album[]>([])
  const [wanted, setWanted] = useState(0)
  const end = useRef<HTMLDivElement>(null)
  const { data, error, again } = useLoad(() => api.albumList('alphabeticalByName', PAGE, wanted), [api, wanted])
  useEffect(() => {
    if (data) setAlbums((a) => [...a.slice(0, wanted), ...data])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // More arrive before you get to the end.
  const more = albums.length === wanted + PAGE
  useEffect(() => {
    if (!more || !end.current) return
    const near = new IntersectionObserver(([e]) => e.isIntersecting && setWanted(albums.length), { root: end.current.closest('.page'), rootMargin: '1500px' })
    near.observe(end.current)
    return () => near.disconnect()
  }, [more, albums.length])

  if (!albums.length) return data ? <p className="note soft">No albums yet</p> : <Wait error={error} again={again} />
  return (
    <>
      <div className="tiles">
        {albums.map((a) => (
          <AlbumTile key={a.id} album={a} />
        ))}
      </div>
      <div ref={end} />
      {error && <Wait error={error} again={again} />}
    </>
  )
}

function Artists() {
  const api = useApi()!
  const open = useNav((s) => s.open)
  const { data, error, again } = useLoad(() => api.artists(), [api])
  if (!data) return <Wait error={error} again={again} />
  return (
    <div className="names">
      {data.map((a) => (
        <button key={a.id} className="name" onClick={() => open({ kind: 'artist', id: a.id })}>
          <span className="cut">{a.name}</span>
          <span className="mono soft">{a.albumCount ?? 0}</span>
        </button>
      ))}
    </div>
  )
}

function Playlists() {
  const api = useApi()!
  const open = useNav((s) => s.open)
  const { data, error, again } = useLoad(() => api.playlists(), [api])
  if (!data) return <Wait error={error} again={again} />
  if (!data.length) return <p className="note soft">No playlists yet. Create them in Navidrome.</p>
  return (
    <div className="tiles">
      {data.map((p) => (
        <Tile key={p.id} cover={p.coverArt} title={p.name} sub={`${p.songCount ?? 0} songs`} onClick={() => open({ kind: 'playlist', id: p.id })} />
      ))}
    </div>
  )
}

function Liked() {
  const api = useApi()!
  const { data, error, again } = useLoad(() => api.starred(), [api])
  if (!data) return <Wait error={error} again={again} />
  if (!data.songs.length) return <p className="note soft">Songs you like show up here.</p>
  return <Songs songs={data.songs} />
}

/** An album or playlist: its cover, play and shuffle, and the songs. */
function Collection({ title, sub, cover, songs, numbered }: { title: string; sub: string; cover?: string; songs: Song[]; numbered?: boolean }) {
  const api = useApi()!
  const show = useNav((s) => s.show)
  const play = (shuffle: boolean) => {
    const p = usePlayer.getState()
    if (p.shuffle !== shuffle) p.toggleShuffle()
    p.playQueue(songs, shuffle ? Math.floor(Math.random() * songs.length) : 0)
    show('player')
  }
  return (
    <>
      <header className="collection">
        <DitherImage src={api.coverUrl(cover, 500)} grid={112} className="collection-art" />
        <div>
          <h1 className="clamp">{title}</h1>
          <p className="soft">{sub}</p>
          <div className="buttons" data-row>
            <button className="button" data-first disabled={!songs.length} onClick={() => play(false)}>
              <IconPlay /> Play
            </button>
            <button className="button" disabled={!songs.length} onClick={() => play(true)}>
              <IconShuffle /> Shuffle
            </button>
          </div>
        </div>
      </header>
      <Songs songs={songs} numbered={numbered} />
    </>
  )
}

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

export function AlbumPage({ id }: { id: string }) {
  const api = useApi()!
  const { data, error, again } = useLoad(() => api.album(id), [api, id])
  if (!data) return <Wait error={error} again={again} />
  const songs = data.song ?? []
  return <Collection title={data.name} sub={[data.artist, data.year, count(songs.length, 'song')].filter(Boolean).join(' · ')} cover={data.coverArt} songs={songs} numbered />
}

export function PlaylistPage({ id }: { id: string }) {
  const api = useApi()!
  const { data, error, again } = useLoad(() => api.playlist(id), [api, id])
  if (!data) return <Wait error={error} again={again} />
  const songs = data.entry ?? []
  return <Collection title={data.name} sub={count(songs.length, 'song')} cover={data.coverArt} songs={songs} />
}

export function ArtistPage({ id }: { id: string }) {
  const api = useApi()!
  const { data, error, again } = useLoad(() => api.artist(id), [api, id])
  if (!data) return <Wait error={error} again={again} />
  return (
    <>
      <h1>{data.name}</h1>
      <div className="tiles">
        {(data.album ?? []).map((a) => (
          <AlbumTile key={a.id} album={a} />
        ))}
      </div>
    </>
  )
}
