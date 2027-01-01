import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useState } from 'react'
import { ApiError, login, normalizeServer, Subsonic, type Credentials } from '../../web/src/api/subsonic'
import { useAuth } from '../../web/src/state/auth'
import Keyboard from './Keyboard'

const HOME = 'http://192.168.0.100:4533'

/** The homelab's x22 address, from Navidrome's: same machine, without the port. */
export const pairingBase = (server: string) => `http://${new URL(server).hostname}`

const post = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(8000) })
  const json = await res.json()
  if (!res.ok) throw new ApiError({ code: res.status, message: json.error ?? `HTTP ${res.status}` })
  return json
}

/** Tries the address the homelab uses for Navidrome, then the one typed here. */
export async function firstThatWorks(servers: string[], who: Omit<Credentials, 'server'>): Promise<Credentials> {
  let problem: unknown
  for (const server of new Set(servers.map(normalizeServer))) {
    try {
      const creds = { server, ...who }
      await new Subsonic(creds).ping()
      return creds
    } catch (e) {
      problem = e
    }
  }
  throw problem
}

export default function SignIn() {
  const [server, setServer] = useState(HOME)
  const [typing, setTyping] = useState(false)
  return (
    <div className="sign-in" data-screen>
      <header>
        <p className="logo dot">x22</p>
        <button className="button" onClick={() => setTyping(!typing)}>
          {typing ? 'Use my phone instead' : 'Type it in instead'}
        </button>
      </header>
      {typing ? <Typed server={server} setServer={setServer} /> : <Phone server={server} />}
    </div>
  )
}

function Phone({ server }: { server: string }) {
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const setCreds = useAuth((s) => s.setCreds)
  const base = pairingBase(server)

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const wait = (ms: number) => new Promise((r) => (timer = setTimeout(r, ms)))
    void (async () => {
      setError(null)
      try {
        // A code lasts five minutes. Then a new one takes its place.
        while (live) {
          const mine = await post(`${base}/api/tv/start`, {})
          if (!live) return
          setCode(mine.code)
          for (;;) {
            await wait(2000)
            if (!live) return
            let answer
            try {
              answer = await post(`${base}/api/tv/poll`, { code: mine.code, secret: mine.secret })
            } catch (e) {
              if (e instanceof ApiError) break // it ran out
              continue // a hiccup on the network
            }
            if (answer.waiting) continue
            const { user, token, salt, navidrome } = answer
            const creds = await firstThatWorks([server, navidrome].filter(Boolean), { user, token, salt })
            if (live) setCreds(creds)
            return
          }
        }
      } catch {
        if (!live) return
        setCode(null)
        setError('Your phone can’t be used yet')
      }
    })()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [base, server, setCreds, tries])

  const link = `${base}/api/tv?code=${code}`
  const qr = useMemo(() => {
    if (!code) return ''
    const q = qrcode(0, 'M')
    q.addData(link)
    q.make()
    return q.createDataURL(10, 0)
  }, [code, link])

  if (error) {
    return (
      <div className="sign-in-body">
        <div>
          <h1>{error}</h1>
          <p className="soft">x22 didn’t find your homelab’s x22 server at {base}. Update it, or type your login in with the remote.</p>
          <button className="button" data-first onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="sign-in-body">
      <div className="qr">{qr && <img src={qr} alt={`QR code for ${link}`} />}</div>
      <div>
        <h1>Sign in with your phone</h1>
        <ol>
          <li>Put your phone on your home Wi-Fi.</li>
          <li>Scan this with its camera.</li>
          <li>Check the code is the same, and approve.</li>
        </ol>
        <p className="code mono">{code ?? '······'}</p>
        <p className="soft">No camera? Open {base}/api/tv</p>
      </div>
    </div>
  )
}

type Field = 'server' | 'user' | 'password'
function Typed({ server, setServer }: { server: string; setServer: (s: string) => void }) {
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [field, setField] = useState<Field>('user')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fields: [Field, string, string, (v: string) => void][] = [
    ['server', 'Navidrome address', server, setServer],
    ['user', 'Username', user, setUser],
    ['password', 'Password', password, setPassword],
  ]
  const [, , value, change] = fields.find(([id]) => id === field)!

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      useAuth.getState().setCreds(await login(server, user, password))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Can’t reach Navidrome at that address')
      setBusy(false)
    }
  }
  return (
    <div className="sign-in-body typing">
      <div className="fields">
        {fields.map(([id, name, v]) => (
          <button key={id} className="field" aria-pressed={id === field} onClick={() => setField(id)}>
            <span className="soft">{name}</span>
            <span className="cut mono">
              {id === 'password' ? '•'.repeat(v.length) : v}
              {id === field && <i />}
            </span>
          </button>
        ))}
        <button className="button" disabled={!user || !password} onClick={() => void submit()}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
      <Keyboard key={field} full value={value} onChange={change} />
    </div>
  )
}
