import { createContext, useContext } from 'react'

/**
 * Tabs keep their place, as on iPhone: Library and Import stay mounted while another tab is
 * open, so an album stays open and an upload keeps its list.
 */
export interface TabInfo {
  /** This tab is on screen. */
  active: boolean
  /** Goes up each time the tab is opened, for lists that should refresh then. */
  visit: number
  /** Goes up when the open tab is tapped again: return to its first screen. */
  reset: number
}

export const TabContext = createContext<TabInfo>({ active: true, visit: 0, reset: 0 })
export const useTab = () => useContext(TabContext)
