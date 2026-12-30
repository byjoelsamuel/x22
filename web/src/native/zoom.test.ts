import { expect, test } from 'vitest'
import capacitorConfig from '../../capacitor.config.ts?raw'
import mainActivity from '../../android/app/src/main/java/dev/x22/player/MainActivity.java?raw'

// x22 is an app, not a web page: no browser test can see these native settings, so pin them here.
test('the Android app does not pinch-zoom', () => {
  expect(capacitorConfig).toMatch(/zoomEnabled:\s*false/)
  expect(mainActivity).not.toMatch(/setSupportZoom\s*\(\s*true|setBuiltInZoomControls\s*\(\s*true/)
})

test("the phone's font size is followed, but never past what the screens fit", () => {
  expect(mainActivity).toMatch(/setTextZoom\([\s\S]*Math\.min\(1\.15f/)
})
