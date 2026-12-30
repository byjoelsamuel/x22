import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}

// Same rules as the website (deploy/Caddyfile).
const CSP = "script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

/** Answer x22://app/… from the app's own files; anything that isn't there is a 404. */
export async function serve(root, address) {
  const url = new URL(address)
  let path
  try {
    path = normalize(join(root, decodeURIComponent(url.pathname)))
  } catch {
    return new Response('Bad address', { status: 400 })
  }
  if (url.pathname === '/') path = join(root, 'index.html')
  if (url.host !== 'app' || !path.startsWith(normalize(root) + sep)) return new Response('Not found', { status: 404 })
  try {
    return new Response(await readFile(path), {
      headers: {
        'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}
