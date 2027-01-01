/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import pkg from '../web/package.json' with { type: 'json' }

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** The TV shares x22's code from ../web, except for these parts, which it does its own way. */
const OWN = new Map([
  [here('../web/src/audio/engine.ts'), here('./src/engine.ts')],
  [here('../web/src/state/mediaSession.ts'), here('./src/mediaSession.ts')],
])
const swapForTv: Plugin = {
  name: 'x22-swap-for-tv',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !source.startsWith('.')) return null
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    return (found && OWN.get(found.id)) ?? null
  },
}

/** An installed TV app is opened from a file, where browsers refuse module scripts. */
const plainScript: Plugin = {
  name: 'x22-plain-script',
  enforce: 'post',
  transformIndexHtml: (html) => html.replace(/<script type="module" crossorigin/g, '<script defer').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
}

export default defineConfig({
  base: './',
  plugins: [swapForTv, react(), plainScript],
  resolve: { dedupe: ['react', 'react-dom', 'zustand'] },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'chrome108', // Samsung's 2024 TVs (Tizen 8)
    modulePreload: false,
    cssCodeSplit: false, // one real stylesheet, not one hidden in the script
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'x22.js', assetFileNames: '[name][extname]' },
    },
  },
  server: { host: true, fs: { allow: [here('..')] } },
  test: { environment: 'jsdom', globals: true, include: ['test/**/*.test.{ts,tsx}'], setupFiles: ['../web/src/test-setup.ts'] },
})
