import { Capacitor } from '@capacitor/core'
import type { ExternalAction, ExternalState } from './external'

/** True inside the Android APK (Capacitor), false in the browser / PWA. */
export const isNative = () => Capacitor.isNativePlatform()

/** What the Windows app offers its screens: desktop/preload.cjs. */
export interface DesktopBridge {
  version(): Promise<string>
  setTheme(theme: 'system' | 'dark' | 'light'): Promise<void>
  download(o: { url: string; sha256: string | null; size: number }): Promise<void>
  install(): Promise<void>
  onProgress(cb: (fraction: number) => void): () => void
  /** What other apps are playing, from Windows' own media controls. */
  media: {
    /** Starts following. Null when this computer can't. */
    start(): Promise<ExternalState | null>
    control(o: { action: ExternalAction; position?: number }): Promise<boolean>
    open(): Promise<void>
    onState(cb: (s: ExternalState) => void): void
  }
}

/** Set inside the Windows app, null everywhere else. */
export const desktop = () => (globalThis as { x22desktop?: DesktopBridge }).x22desktop ?? null

/** An installed app that carries its own files, rather than a page the homelab serves. */
export const isInstalledApp = () => isNative() || !!desktop()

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
