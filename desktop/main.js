// x22 for Windows: the same screens as the Android app, in a window of their own.
import { app, BrowserWindow, ipcMain, nativeTheme, protocol, session, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from './files.js'
import { followMedia } from './media.js'
import { downloadUpdate, startInstaller } from './update.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = existsSync(join(here, 'web')) ? join(here, 'web') : join(here, '../web/dist')
const ORIGIN = 'x22://app'
const BACKGROUND = { dark: '#0a0a0a', light: '#f4f4f2' }

// A secure origin of its own, so the EQ's audio worklet loads, while music from a plain-HTTP
// Navidrome on the home network still isn't "mixed content" (that only applies to https pages).
protocol.registerSchemesAsPrivileged([
  { scheme: 'x22', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

app.commandLine.appendSwitch('disable-component-update') // nothing x22 uses
app.setAppUserModelId('dev.x22.player') // names x22 in Windows' media controls and taskbar
let win = null

// Reads and controls whatever other apps are playing: desktop/media. Only exists for Windows.
const helper = app.isPackaged
  ? [join(process.resourcesPath, 'x22-media.exe')]
  : process.env.X22_MEDIA // a stand-in, for trying it on other computers
    ? ['node', process.env.X22_MEDIA]
    : [join(here, 'media/target/release/x22-media.exe')]
const canFollow = existsSync(helper.at(-1))

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.whenReady().then(start)
  app.on('window-all-closed', () => app.quit())
}

const boundsFile = () => join(app.getPath('userData'), 'window.json')
function savedBounds() {
  try {
    const { width, height } = JSON.parse(readFileSync(boundsFile(), 'utf8'))
    if (width >= 360 && height >= 480) return { width: Math.round(width), height: Math.round(height) }
  } catch {
    /* first start */
  }
  return { width: 1100, height: 760 }
}

function start() {
  protocol.handle('x22', (req) => serve(root, req.url))

  // x22 needs no camera, microphone, location or the like. Reaching a server at home and
  // filling the screen are the exceptions.
  const allowed = new Set(['fullscreen', 'local-network-access', 'local-network', 'loopback-network'])
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(allowed.has(permission)))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission))

  win = new BrowserWindow({
    ...savedBounds(),
    minWidth: 360,
    minHeight: 480,
    title: 'x22',
    icon: join(root, 'icons/icon-512.png'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light,
    webPreferences: {
      preload: join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false, // keep going to the next song while minimised
      autoplayPolicy: 'no-user-gesture-required',
      spellcheck: false,
    },
  })
  win.setMenu(null)
  win.once('ready-to-show', () => win.show())
  win.on('close', () => {
    try {
      writeFileSync(boundsFile(), JSON.stringify(win.getNormalBounds()))
    } catch {
      /* not worth stopping for */
    }
  })
  win.on('closed', () => (win = null))
  // The back button on a mouse.
  win.on('app-command', (e, cmd) => {
    if (cmd !== 'browser-backward') return
    e.preventDefault()
    win.webContents.navigationHistory.goBack()
  })

  // The window only ever shows x22. Links open in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => {
    if (!e.url.startsWith(`${ORIGIN}/`)) e.preventDefault()
  })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())

  const handle = (channel, fn) =>
    ipcMain.handle(channel, (e, arg) => {
      if (!e.senderFrame?.url.startsWith(`${ORIGIN}/`)) throw new Error('Not allowed')
      return fn(arg)
    })
  handle('version', () => app.getVersion())
  handle('theme', (theme) => {
    nativeTheme.themeSource = ['dark', 'light'].includes(theme) ? theme : 'system'
  })
  const updates = join(app.getPath('userData'), 'updates')
  handle('update-download', (o) => downloadUpdate(updates, o, (fraction) => win?.webContents.send('update-progress', fraction)))
  handle('update-install', async () => {
    await startInstaller(updates)
    app.quit()
  })

  let media = null
  handle('media-start', () => {
    if (!canFollow) return null
    media ??= followMedia(helper[0], helper.slice(1), (state) => win?.webContents.send('media-state', state))
    return media.state()
  })
  handle('media-control', (o) => media?.control(o) ?? false)
  handle('media-open', () => shell.openExternal('https://music.youtube.com/'))
  app.on('will-quit', () => media?.stop())

  void win.loadURL(`${ORIGIN}/`)
}
