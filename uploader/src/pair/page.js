const $ = (id) => document.getElementById(id)
const code = new URLSearchParams(location.search).get('code')
if (code) $('code').value = code.toUpperCase()

// This page comes from the same address as x22's website. If you're signed in there, no typing.
let known = null
try {
  known = JSON.parse(localStorage.getItem('x22.auth'))?.state?.creds ?? null
} catch {
  /* not signed in here */
}
function choose(useKnown) {
  $('known').hidden = $('other').hidden = !useKnown
  $('login').hidden = useKnown
  $('user').required = $('password').required = !useKnown
}
if (known?.user) $('known').textContent = `Sign in on the TV as ${known.user}`
choose(!!known?.user)

async function send(who) {
  const buttons = document.querySelectorAll('button')
  for (const b of buttons) b.disabled = true
  $('message').textContent = 'Signing in…'
  try {
    const res = await fetch('/api/tv/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: $('code').value.trim(), ...who }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error)
    $('form').hidden = true
    $('message').textContent = 'Done. Your TV is signing in now. You can close this page.'
  } catch (e) {
    $('message').textContent = e.message || 'Your homelab didn’t answer. Try again.'
  } finally {
    for (const b of buttons) b.disabled = false
  }
}

$('known').onclick = () => $('code').reportValidity() && send({ user: known.user, token: known.token, salt: known.salt })
$('other').onclick = () => choose(false)
$('form').onsubmit = (e) => {
  e.preventDefault()
  if (!$('login').hidden) send({ user: $('user').value, password: $('password').value })
}
