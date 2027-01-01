import { sourceActions, useNowPlaying } from '../../web/src/state/source'
import DitherImage from '../../web/src/ui/DitherImage'
import { IconNext, IconPause, IconPlay, IconPrev } from '../../web/src/ui/icons'
import Lyrics from '../../web/src/ui/Lyrics'

/** The words follow the song. The buttons beside them are all there is to select. */
export default function LyricsScreen() {
  const np = useNowPlaying(500)
  if (!np) return null
  return (
    <div className="lyrics-screen" data-screen role="dialog" aria-label="Lyrics screen">
      <aside>
        <DitherImage src={np.cover} grid={112} className="lyrics-art" />
        <h1 className="clamp">{np.title}</h1>
        <p className="soft cut">{np.artist}</p>
        <div className="buttons" data-row>
          <button className="round" aria-label="Previous" onClick={sourceActions.prev}>
            <IconPrev />
          </button>
          <button className="round big" data-first aria-label={np.playing ? 'Pause' : 'Play'} onClick={sourceActions.toggle}>
            {np.playing ? <IconPause /> : <IconPlay />}
          </button>
          <button className="round" aria-label="Next" onClick={sourceActions.next}>
            <IconNext />
          </button>
        </div>
      </aside>
      <Lyrics key={`${np.title}\n${np.artist}`} title={np.title} artist={np.artist} album={np.album} duration={np.duration} time={np.time} playing={np.playing} />
    </div>
  )
}
