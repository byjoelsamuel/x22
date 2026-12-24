import { Capacitor } from '@capacitor/core'

/** True inside the Android APK (Capacitor), false in the browser / PWA. */
export const isNative = () => Capacitor.isNativePlatform()

/** iPhone or iPad, in Safari or on the Home Screen. (iPads call themselves Macs.) */
export const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

/** Opened from the Home Screen rather than in a browser tab. */
export const isStandalone = () =>
  (navigator as { standalone?: boolean }).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches

let format: 'opus' | 'mp3' | null = null
/** What to ask Navidrome for when a bitrate cap is on. iPhones before iOS 18.4 can't play Ogg Opus. */
export function transcodeFormat(): 'opus' | 'mp3' {
  format ??= isIOS() && !new Audio().canPlayType('audio/ogg; codecs=opus') ? 'mp3' : 'opus'
  return format
}
