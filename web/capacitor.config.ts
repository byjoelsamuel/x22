import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'dev.x22.player',
  appName: 'x22',
  webDir: 'dist',
  backgroundColor: '#0a0a0a',
  server: {
    // The app runs at http://localhost — still a secure context (AudioWorklet, service
    // worker), but a plain-HTTP Navidrome on the LAN is no longer "mixed content".
    // From an https:// page Android's WebView silently refuses http:// audio streams,
    // which made songs spin at 0:00. HTTPS servers (Caddy) keep working too.
    androidScheme: 'http',
  },
  android: {
    // Capacitor's own edge-to-edge handling adds margins to the WebView, which would both
    // double up with the padding app.css already applies from --sa-* and make it impossible
    // for the page to reach the camera cutout. Insets are ours to place here.
    adjustMarginsForEdgeToEdge: 'disable',
    // Pinch to zoom. Capacitor's default is off, and Android's WebView ignores the pinch
    // gesture entirely unless built-in zoom is on, so without this the screen can't be
    // resized by hand. MainActivity must not switch it back off.
    zoomEnabled: true,
  },
}

export default config
