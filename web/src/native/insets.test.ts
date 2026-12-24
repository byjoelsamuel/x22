import { expect, test } from 'vitest'
import mainActivity from '../../android/app/src/main/java/dev/x22/player/MainActivity.java?raw'

// The window insets reach the page through MainActivity.reportInsets, and two mistakes there
// each left the player drawn under the status bar. Neither can be seen from a browser test.

test('the insets listener is never put on the WebView itself', () => {
  // A listener on a view is called instead of that view's own onApplyWindowInsets, which cut
  // the WebView off from the insets it uses to fill env(safe-area-inset-*).
  expect(mainActivity).not.toMatch(/setOnApplyWindowInsetsListener\(\s*webView\b/)
  expect(mainActivity).toMatch(/setOnApplyWindowInsetsListener\(\s*host\b/)
})

test('the latest insets are handed to the page again whenever it finishes loading', () => {
  // The first insets arrive before the page exists and Android does not resend them, so a
  // listener that only reacts to changes leaves a freshly launched page with none.
  expect(mainActivity).toMatch(/addWebViewListener/)
  expect(mainActivity).toMatch(/onPageLoaded[\s\S]*evaluateJavascript/)
})
