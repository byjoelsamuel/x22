/**
 * Moving around with arrow keys. One thing is always selected, and an arrow goes to whatever
 * is nearest in that direction. Only the front screen takes part: those behind it are inert.
 */
export type Direction = 'up' | 'down' | 'left' | 'right'
export type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

const SELECTABLE = 'button:not(:disabled), [tabindex="0"]'

/** Which box is next from here, or -1. Straight ahead beats nearer-but-off-to-the-side. */
export function nearest(from: Box, boxes: Box[], dir: Direction): number {
  const side = dir === 'left' || dir === 'right'
  let best = -1
  let score = Infinity
  boxes.forEach((b, i) => {
    // How far ahead it starts. A little overlap is fine: a selected tile is drawn larger.
    const ahead = { left: from.left - b.right, right: b.left - from.right, up: from.top - b.bottom, down: b.top - from.bottom }[dir]
    if (ahead < -24) return
    const [a1, a2, b1, b2] = side ? [from.top, from.bottom, b.top, b.bottom] : [from.left, from.right, b.left, b.right]
    const gap = Math.max(0, b1 - a2, a1 - b2)
    const off = Math.abs((a1 + a2) / 2 - (b1 + b2) / 2)
    // Left and right only change lines when there is nothing else on this one.
    const s = Math.max(0, ahead) + gap * 4 + off * 0.3 + (side && gap > 0 ? 2000 : 0)
    if (s < score) [best, score] = [i, s]
  })
  return best
}

/** The front screen. */
const front = () => [...document.querySelectorAll<HTMLElement>('[data-screen]')].filter((e) => !e.closest('[inert]')).pop() ?? document.body
const inside = (el: Element) => [...el.querySelectorAll<HTMLElement>(SELECTABLE)].filter((e) => !e.closest('[inert]') && e.getClientRects().length > 0)
/** Where each screen, and each group that remembers, was left. */
const left = new WeakMap<Element, HTMLElement>()
const usable = (e: HTMLElement | undefined) => (e?.isConnected && !e.closest('[inert]') && !(e as HTMLButtonElement).disabled ? e : undefined)

export const selected = () => {
  const e = document.activeElement as HTMLElement | null
  return e && e !== document.body && front().contains(e) ? e : null
}

export function select(el: HTMLElement, smooth = true) {
  el.focus({ preventScroll: true })
  const calm = !smooth || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView?.({ block: 'center', inline: 'center', behavior: calm ? 'auto' : 'smooth' })
  const screen = el.closest('[data-screen]')
  if (screen) left.set(screen, el)
  const group = el.closest('[data-remember]')
  if (group) left.set(group, el)
}

/** Selected only because the page was still empty. Moves on once there is something to select. */
let parked: HTMLElement | null = null

/** Selects something sensible: where you were, what the page suggests, or its first thing. */
export function settle() {
  const now = selected()
  if (now && now !== parked) return
  const screen = front()
  const page = [...screen.querySelectorAll('[data-remember]:not(.rail)')].filter((e) => !e.closest('[inert]')).pop() ?? screen
  const here = inside(page).filter((e) => !e.closest('.rail'))
  const el = usable(left.get(page)) ?? here.find((e) => e.matches('[data-first]')) ?? here[0]
  if (el) {
    parked = null
    return select(el, false)
  }
  if (now) return
  parked = screen.querySelector<HTMLElement>('.rail [aria-current]')
  parked?.focus()
}

export function move(dir: Direction, held = false) {
  const from = selected()
  if (!from) return settle()
  parked = null
  // Left and right stay in a row of covers, and only leave it at the ends.
  const row = dir === 'left' || dir === 'right' ? from.closest<HTMLElement>('[data-row]') : null
  for (const area of row ? [row, front()] : [front()]) {
    let all = inside(area).filter((e) => e !== from && !e.contains(from))
    if (row && area !== row) {
      if (held) return // holding the key stops at the end of a row
      all = all.filter((e) => !row.contains(e))
      if (dir === 'right') return // nothing continues past the end of a row
    }
    // Covers that have scrolled off to the side can only be reached along their own row.
    if (area !== row) {
      all = all.filter((e) => {
        const r = e.getBoundingClientRect()
        return r.right > 0 && r.left < window.innerWidth
      })
    }
    const i = nearest(from.getBoundingClientRect(), all.map((e) => e.getBoundingClientRect()), dir)
    if (i < 0) continue
    // The page is as you left it, and the menu starts at the tab you're in.
    const group = all[i].closest('[data-remember]')
    const entering = group && !group.contains(from)
    const back = entering ? (group.querySelector<HTMLElement>('.rail-item[aria-current]') ?? usable(left.get(group))) : undefined
    return select(back ?? all[i], !held)
  }
}

/** Something must always be selected, also after a button goes away or a screen closes. */
export function keepSelection(root: Element) {
  let due = false
  const check = () => {
    if (due) return
    due = true
    requestAnimationFrame(() => {
      due = false
      settle()
    })
  }
  const seen = new MutationObserver(check)
  seen.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert', 'disabled', 'hidden'] })
  document.addEventListener('focusout', check)
  check()
  return () => {
    seen.disconnect()
    document.removeEventListener('focusout', check)
  }
}
