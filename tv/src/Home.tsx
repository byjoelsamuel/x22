import { useApi } from '../../web/src/state/auth'
import { usePlayer } from '../../web/src/state/player'
import { useNowPlaying } from '../../web/src/state/source'
import DitherImage from '../../web/src/ui/DitherImage'
import { IconPlay, IconShuffle } from '../../web/src/ui/icons'
import { useNav } from './nav'
import { AlbumTile, Row, Tile, Wait } from './parts'
import { useLoad } from './useLoad'

const ROWS = [
  ['recent', 'Recently played'],
  ['newest', 'Recently added'],
  ['frequent', 'Most played'],
] as const

export default function Home() {
  const api = useApi()!
  const { open, show } = useNav()
  const here = useNav((s) => s.tab === 'home' && !s.pages.length && !s.over.length)
  const np = useNowPlaying(300)
  // Fresh each time you come back to it.
  const { data, error, again } = useLoad(
    async () => ({ rows: await Promise.all(ROWS.map(([type]) => api.albumList(type, 18))), playlists: await api.playlists() }),
    [api, here],
  )

  const shuffleAll = async () => {
    const songs = await api.randomSongs(100).catch(() => [])
    if (!songs.length) return
    usePlayer.getState().playQueue(songs)
    show('player')
  }

  return (
    <>
      <div className="hero" data-row>
        {np && (
          <button className="hero-now" data-first onClick={() => show('player')}>
            <DitherImage src={np.cover} className="hero-art" />
            <span className="soft">{np.playing ? 'Playing now' : 'Carry on with'}</span>
            <span className="hero-title cut">{np.title}</span>
            <span className="soft cut">{np.artist}</span>
            <IconPlay />
          </button>
        )}
        <button className="hero-shuffle" data-first={np ? undefined : ''} onClick={() => void shuffleAll()}>
          <IconShuffle />
          Shuffle everything
        </button>
      </div>
      {!data && <Wait error={error} again={again} />}
      {data?.rows.map(
        (albums, i) =>
          albums.length > 0 && (
            <Row key={ROWS[i][0]} title={ROWS[i][1]}>
              {albums.map((a) => (
                <AlbumTile key={a.id} album={a} />
              ))}
            </Row>
          ),
      )}
      {!!data?.playlists.length && (
        <Row title="Playlists">
          {data.playlists.map((p) => (
            <Tile key={p.id} cover={p.coverArt} title={p.name} sub={`${p.songCount ?? 0} songs`} onClick={() => open({ kind: 'playlist', id: p.id })} />
          ))}
        </Row>
      )}
    </>
  )
}
