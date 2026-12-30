import { useEffect, useState } from 'react'

/** Keeps the last value around for `ms` after it goes, so what it showed can slide away. */
export function useLeaving<T>(value: T | null, ms = 240): T | null {
  const [last, setLast] = useState<T | null>(value)
  if (value !== null && value !== last) setLast(value)
  useEffect(() => {
    if (value !== null || last === null) return
    const t = setTimeout(() => setLast(null), ms)
    return () => clearTimeout(t)
  }, [value, last, ms])
  return value === null ? last : null
}
