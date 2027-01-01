import { type ReactNode } from 'react'
import type { Album, Song } from '../../web/src/api/types'
import { useApi } from '../../web/src/state/auth'
import { usePlayer } from '../../web/src/state/player'
import DitherImage from '../../web/src/ui/DitherImage'
import { fmtTime, qualityBadge } from '../../web/src/ui/format'
import { useNav } from './nav'

/** A cover with its name. */
export function Tile({ cover, title, sub, onClick, round }: { cover?: string; title: string; sub?: string; onClick: () => void; round?: boolean }) {
  const api = useApi()!
  return (
    <button className="tile" onClick={onClick}>
      <DitherImage src={api.coverUrl(cover, 300)} grid={72} className={`tile-art ${round ? 'round' : ''}`} />
      <span className="cut">{title}</span>
      <span className="cut soft">{sub || ' '}</span>
    </button>
  )
}

export function AlbumTile({ album }: { album: Album }) {
  const open = useNav((s) => s.open)
  return <Tile cover={album.coverArt} title={album.name} sub={album.artist} onClick={() => open({ kind: 'album', id: album.id })} />
}

/** Covers side by side. Left and right go through them. */
export function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="row">
      <h2>{title}</h2>
      <div className="row-tiles" data-row>
        {children}
      </div>
    </section>
  )
}

export function Songs({ songs, onPick, numbered }: { songs: Song[]; onPick?: (i: number) => void; numbered?: boolean }) {
  const playing = usePlayer((p) => p.queue[p.index]?.id)
  const play = usePlayer((p) => p.playQueue)
  const show = useNav((s) => s.show)
  return (
    <ol className="songs">
      {songs.map((song, i) => {
        const badge = qualityBadge(song)
        return (
          <li key={`${song.id} ${i}`}>
            <button
              className={`song ${song.id === playing ? 'on' : ''}`}
              onClick={() => {
                if (onPick) return onPick(i)
                play(songs, i)
                show('player')
              }}
            >
              <span className="mono soft">{numbered ? (song.track ?? i + 1) : i + 1}</span>
              <span className="cut">{song.title}</span>
              <span className="cut soft">{song.artist}</span>
              <span className="mono soft">{badge.tier === 'lossy' ? '' : badge.label}</span>
              <span className="mono soft">{fmtTime(song.duration ?? 0)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** While there's nothing to show yet: why, and a way to try again. */
export function Wait({ error, again }: { error: string | null; again: () => void }) {
  if (!error) return <p className="note soft">Loading…</p>
  return (
    <div className="note">
      <p>{error}</p>
      <button className="button" onClick={again}>
        Try again
      </button>
    </div>
  )
}
