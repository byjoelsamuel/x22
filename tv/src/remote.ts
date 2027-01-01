/** The TV remote: which key is which, in the TV app and on a keyboard when trying it on a PC. */
export type Button = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'play' | 'pause' | 'playpause' | 'stop' | 'next' | 'prev' | 'forward' | 'rewind'

const CODES: Record<number, Button> = {
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down',
  13: 'ok',
  10009: 'back',
  415: 'play',
  19: 'pause',
  10252: 'playpause',
  413: 'stop',
  417: 'forward',
  412: 'rewind',
  10233: 'next',
  10232: 'prev',
  // Today's small Samsung remotes have no skip keys, so channel up and down skip instead.
  427: 'next',
  428: 'prev',
}
const KEYS: Record<string, Button> = {
  Escape: 'back',
  Backspace: 'back',
  MediaPlayPause: 'playpause',
  MediaPlay: 'play',
  MediaPause: 'pause',
  MediaStop: 'stop',
  MediaTrackNext: 'next',
  MediaTrackPrevious: 'prev',
  MediaFastForward: 'forward',
  MediaRewind: 'rewind',
  PageUp: 'next',
  PageDown: 'prev',
}

export const buttonFor = (e: Pick<KeyboardEvent, 'keyCode' | 'key'>): Button | undefined => CODES[e.keyCode] ?? KEYS[e.key]

/** What x22 uses of Samsung's own API. Missing in a browser. */
interface Tizen {
  tvinputdevice: { registerKey(name: string): void }
  application: { getCurrentApplication(): { exit(): void } }
}
interface WebApis {
  appcommon: { AppCommonScreenSaverState: { SCREEN_SAVER_ON: number; SCREEN_SAVER_OFF: number }; setScreenSaver(state: number): void }
}
const tizen = () => (globalThis as { tizen?: Tizen }).tizen
const webapis = () => (globalThis as { webapis?: WebApis }).webapis

/** Ask for the keys the TV otherwise keeps to itself. */
export function claimKeys() {
  for (const name of ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaTrackNext', 'MediaTrackPrevious', 'MediaFastForward', 'MediaRewind', 'ChannelUp', 'ChannelDown']) {
    try {
      tizen()?.tvinputdevice.registerKey(name)
    } catch {
      /* this remote doesn't have it */
    }
  }
  if (tizen() && !webapis()) {
    const s = document.createElement('script')
    s.src = '$WEBAPIS/webapis/webapis.js' // the TV fills this in
    document.head.append(s)
  }
}

/** Keep the TV's screensaver away while music plays, so the record keeps turning. */
export function keepAwake(on: boolean) {
  try {
    const a = webapis()?.appcommon
    a?.setScreenSaver(a.AppCommonScreenSaverState[on ? 'SCREEN_SAVER_OFF' : 'SCREEN_SAVER_ON'])
  } catch {
    /* not on this TV */
  }
}

export function closeApp() {
  const t = tizen()
  if (t) t.application.getCurrentApplication().exit()
  else window.close()
}
