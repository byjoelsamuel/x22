/**
 * The page doesn't scroll, so nothing moves out of the on-screen keyboard's way by itself.
 * Screens leave room for it (--kb in index.css), and the field being typed in is brought into view.
 */
export function bindKeyboard() {
  const view = window.visualViewport
  view?.addEventListener('resize', () => {
    const height = Math.max(0, window.innerHeight - view.height - view.offsetTop)
    document.documentElement.style.setProperty('--kb-web', `${Math.round(height)}px`)
  })
  document.addEventListener('focusin', (e) => {
    const field = e.target as HTMLElement
    if (!field.matches('input:not([type=range], [type=checkbox], [type=file]), textarea')) return
    // Once the keyboard has finished sliding up.
    setTimeout(() => field.isConnected && field.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 350)
  })
}
