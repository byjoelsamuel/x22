import { expect, test } from 'vitest'
import capacitorConfig from '../../capacitor.config.ts?raw'
import mainActivity from '../../android/app/src/main/java/dev/x22/player/MainActivity.java?raw'

// Pinch-to-zoom in the Android app hangs on two native settings that no browser test can see,
// and either one quietly undoes the other, so pin both here:
//  * Capacitor's zoomEnabled defaults to false, which leaves the WebView's built-in zoom off,
//    and the WebView ignores the pinch gesture entirely while that is off;
//  * anything MainActivity sets after super.onCreate() overrides what Capacitor configured,
//    which is how a lockZoom() there switched zoom off.

test('pinch-to-zoom is switched on for the Android app', () => {
  expect(capacitorConfig).toMatch(/zoomEnabled:\s*true/)
})

test('MainActivity never switches WebView zoom back off', () => {
  expect(mainActivity).not.toMatch(/setSupportZoom\s*\(\s*false/)
  expect(mainActivity).not.toMatch(/setBuiltInZoomControls\s*\(\s*false/)
  expect(mainActivity).not.toMatch(/lockZoom/)
})
