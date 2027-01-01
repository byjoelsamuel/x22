import { create } from 'zustand'

export type Tab = 'search' | 'home' | 'library' | 'settings'
export type Page = { kind: 'album' | 'artist' | 'playlist'; id: string }
/** Full screens in front of the tabs. */
export type Over = 'player' | 'lyrics' | 'queue' | 'close'

interface Nav {
  tab: Tab
  /** What has been opened from the tab, one on top of the other. */
  pages: Page[]
  over: Over[]
  go: (tab: Tab) => void
  open: (page: Page) => void
  show: (over: Over) => void
  /** One screen back. From the first one, asks whether to close x22. */
  back: () => void
}

export const useNav = create<Nav>((set, get) => ({
  tab: 'home',
  pages: [],
  over: [],
  go: (tab) => set({ tab, pages: [], over: [] }),
  open: (page) => set({ pages: [...get().pages, page] }),
  show: (over) => set({ over: [...get().over.filter((o) => o !== over), over] }),
  back: () => {
    const { over, pages, tab } = get()
    if (over.length) set({ over: over.slice(0, -1) })
    else if (pages.length) set({ pages: pages.slice(0, -1) })
    else if (tab !== 'home') set({ tab: 'home' })
    else set({ over: ['close'] })
  },
}))
