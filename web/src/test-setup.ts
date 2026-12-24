// jsdom has no media playback; stub what the audio engine calls.
Object.assign(HTMLMediaElement.prototype, {
  play: () => Promise.resolve(),
  pause: () => {},
  load: () => {},
})

// jsdom has no ResizeObserver either. The lyrics column uses one to re-measure line
// positions when the player is resized; nothing in jsdom ever resizes, so a no-op is
// enough to let the component mount.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

// Nor scrolling. Returns a promise like current Chromium, which a React effect must not pass on.
window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
