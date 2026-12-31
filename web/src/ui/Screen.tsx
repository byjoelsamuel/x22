import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTab } from '../state/tabs'
import { IconBack } from './icons'

interface Props {
  title: string
  /** Shown at the right of the large title. */
  actions?: ReactNode
  /** Gives the screen a back button; the title then sits in the bar. */
  onBack?: () => void
  /** Leave out the large title, for screens that show their own heading. */
  plain?: boolean
  className?: string
  children?: ReactNode
}

/**
 * One full screen. Only its content scrolls: the bar, mini player and tab bar never move.
 * The large title shrinks into the bar once it scrolls away.
 */
export default function Screen({ title, actions, onBack, plain, className = '', children }: Props) {
  const { reset } = useTab()
  const scroller = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)

  // The open tab was tapped again.
  useEffect(() => {
    if (reset) scroller.current?.scrollTo?.({ top: 0, behavior: 'smooth' })
  }, [reset])

  return (
    <div className={`screen ${onBack ? 'has-back' : ''} ${scrolled ? 'scrolled' : ''}`}>
      <header className="screen-bar">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <IconBack />
          </button>
        )}
        <span className="screen-bar-title" aria-hidden>
          {title}
        </span>
      </header>
      <div className="screen-scroll" ref={scroller} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > (plain ? 240 : 40))}>
        <div className={`page ${className}`}>
          {!plain && (
            <div className="screen-title">
              <h1 className="dot page-title">{title}</h1>
              {actions}
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
