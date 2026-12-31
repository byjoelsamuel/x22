// All that the screens can ask of the desktop app.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('x22desktop', {
  version: () => ipcRenderer.invoke('version'),
  setTheme: (theme) => ipcRenderer.invoke('theme', theme),
  download: (o) => ipcRenderer.invoke('update-download', o),
  install: () => ipcRenderer.invoke('update-install'),
  media: {
    start: () => ipcRenderer.invoke('media-start'),
    control: (o) => ipcRenderer.invoke('media-control', o),
    open: () => ipcRenderer.invoke('media-open'),
    onState: (cb) => ipcRenderer.on('media-state', (_e, state) => cb(state)),
  },
  onProgress: (cb) => {
    const fn = (_e, fraction) => cb(fraction)
    ipcRenderer.on('update-progress', fn)
    return () => ipcRenderer.removeListener('update-progress', fn)
  },
})
