import { useEffect, useState } from 'react'
import { useApi } from '../../web/src/state/auth'
import Keyboard from './Keyboard'
import { useNav } from './nav'
import { AlbumTile, Row, Songs, Wait } from './parts'
import { useLoad } from './useLoad'

export default function Search() {
  const api = useApi()!
  const { open, tab, pages, over } = useNav()
  const typing = tab === 'search' && !pages.length && !over.length
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 350)
    return () => clearTimeout(t)
  }, [text])
  const { data, error, again } = useLoad(async () => (query ? { query, ...(await api.search(query)) } : null), [api, query])
  const nothing = data && !data.songs.length && !data.albums.length && !data.artists.length

  return (
    <div className="search">
      <div className="search-side">
        <p className={`typed ${text ? '' : 'soft'}`} aria-live="polite">
          {text || 'Songs, albums, artists'}
          <i />
        </p>
        {typing && <Keyboard value={text} onChange={setText} />}
      </div>
      <div className="results">
        {query && !data && <Wait error={error} again={again} />}
        {query && nothing && <p className="note soft">Nothing found for “{data.query}”</p>}
        {query && data && (
          <>
            {data.songs.length > 0 && (
              <section>
                <h2>Songs</h2>
                <Songs songs={data.songs.slice(0, 12)} />
              </section>
            )}
            {data.albums.length > 0 && (
              <Row title="Albums">
                {data.albums.map((a) => (
                  <AlbumTile key={a.id} album={a} />
                ))}
              </Row>
            )}
            {data.artists.length > 0 && (
              <section>
                <h2>Artists</h2>
                <div className="names">
                  {data.artists.map((a) => (
                    <button key={a.id} className="name" onClick={() => open({ kind: 'artist', id: a.id })}>
                      <span className="cut">{a.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
