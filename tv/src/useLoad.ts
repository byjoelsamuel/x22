import { useCallback, useEffect, useState } from 'react'

/** Loads something, and keeps showing the last answer while it loads again. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    load().then(
      (data) => live && setState({ data, error: null }),
      (e: Error) => live && setState((s) => ({ ...s, error: e instanceof TypeError ? 'Can’t reach your homelab' : e.message })),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tries])
  return { ...state, again: useCallback(() => setTries((n) => n + 1), []) }
}
