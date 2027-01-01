import { useEffect, useRef } from 'react'
import { usePlayer } from '../../web/src/state/player'
import { select } from './focus'
import { Songs } from './parts'

export default function Queue() {
  const queue = usePlayer((s) => s.queue)
  const playAt = usePlayer((s) => s.playAt)
  const screen = useRef<HTMLDivElement>(null)
  // Opens at the song that's playing.
  useEffect(() => {
    const at = screen.current?.querySelectorAll<HTMLElement>('.song')[usePlayer.getState().index]
    if (at) select(at, false)
  }, [])
  return (
    <div className="queue" data-screen ref={screen} role="dialog" aria-label="Up next">
      <h1>Up next</h1>
      <Songs songs={queue} onPick={playAt} />
    </div>
  )
}
