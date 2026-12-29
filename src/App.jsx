import { useCallback, useEffect, useState } from 'react'
import { people, sheetUrl } from './config.js'
import { call, keep, say, session, signed } from './api.js'
import { canNotify, fromHomeScreen, isIphone, label, subscription, turnOff, turnOn } from './push.js'

const person = (name) => people.find((p) => p.name === name) || people[0]
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
// how long after it was due, in words
function late(ms) {
  const s = Math.round(ms / 1000)
  if (s <= 1) return 'on time'
  return s < 90 ? `${s} seconds late` : `${Math.round(s / 60)} minutes late`
}

function Logo() {
  return (
    <span className="mark" aria-hidden="true">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    </span>
  )
}

function SignIn({ onDone }) {
  const [who, setWho] = useState(people[0].name)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const r = await call({ action: 'hello', who, password })
      keep({ who: r.who, token: r.token, pushKey: r.pushKey })
      onDone()
    } catch (err) { setError(say(err.message)) }
    setBusy(false)
  }

  return (
    <form className="app" onSubmit={submit} style={{ paddingTop: 72 }}>
      <div className="col center" style={{ gap: 12 }}>
        <Logo />
        <h1 style={{ fontSize: 30 }}>Our week</h1>
        <p className="muted">A calendar for the two of you.</p>
      </div>
      <div className="field" style={{ marginTop: 26 }}>
        <span id="who">Who are you?</span>
        <div className="row" role="group" aria-labelledby="who">
          {people.map((p) => (
            <button
              key={p.name} type="button" className="who" aria-pressed={who === p.name} onClick={() => setWho(p.name)}
              style={who === p.name ? { borderColor: p.color, background: p.soft, color: p.ink } : { color: p.ink }}
            >{p.name}</button>
          ))}
        </div>
      </div>
      <label className="field">
        Password
        <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" disabled={busy || !password}>{busy ? 'Signing in' : 'Sign in'}</button>
      <p className="small muted center" style={{ textAlign: 'center' }}>You share one password. After 10 wrong tries, signing in pauses for an hour.</p>
    </form>
  )
}

// the card about this phone: on, off, or what has to happen first
function ThisPhone({ me, on, mine, refresh }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function enable() {
    setBusy(true); setError('')
    try {
      const sub = await turnOn(me.pushKey)
      const r = await signed({ action: 'device', sub, label })
      localStorage.setItem('ourweek.device', r.device)
      await refresh()
    } catch (err) {
      setError(err.message === 'denied' ? "Notifications are blocked for this site. Allow them in the phone's settings, then try again." : say(err.message))
    }
    setBusy(false)
  }
  async function disable() {
    setBusy(true)
    try { await turnOff(); if (mine) await signed({ action: 'forget', device: mine }) } catch { /* it's off on the phone either way */ }
    localStorage.removeItem('ourweek.device')
    await refresh()
    setBusy(false)
  }

  if (!canNotify) {
    return (
      <div className="card">
        {isIphone && !fromHomeScreen ? (
          <>
            <p className="strong">On iPhone, do this first</p>
            <div className="step"><b>1</b><span>Open this page in Safari and tap Share.</span></div>
            <div className="step"><b>2</b><span>Choose Add to Home Screen.</span></div>
            <div className="step"><b>3</b><span>Open Our week from its new icon and sign in there.</span></div>
          </>
        ) : <p>This browser can't receive notifications. On an iPhone it needs iOS 16.4 or later.</p>}
      </div>
    )
  }
  if (on) {
    return (
      <div className="card good">
        <div className="row"><span className="grow strong">On for this phone</span>
          <button className="text-btn" style={{ color: 'inherit' }} onClick={disable} disabled={busy}>Turn off</button></div>
      </div>
    )
  }
  return (
    <div className="card">
      <p>Get the test on this phone, also when the app is closed.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" onClick={enable} disabled={busy}>{busy ? 'Turning on' : 'Turn on notifications'}</button>
    </div>
  )
}

function Test({ onSignOut }) {
  const me = session()
  const [status, setStatus] = useState(null)
  const [on, setOn] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState('')
  const mine = localStorage.getItem('ourweek.device')

  const refresh = useCallback(async () => {
    try {
      const [s, sub] = await Promise.all([signed({ action: 'status' }), subscription()])
      setStatus(s); setError('')
      setOn(Boolean(sub) && s.devices.some((d) => d.id === localStorage.getItem('ourweek.device')))
    } catch (err) {
      if (err.message === 'signin') return onSignOut()
      setError(say(err.message))
    }
  }, [onSignOut])

  useEffect(() => {
    refresh()
    const t = setInterval(() => { if (!document.hidden) refresh() }, 5000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])

  async function send(to, delay) {
    setSending(to + delay); setError('')
    try { await signed({ action: 'test', to, delay }); await refresh() } catch (err) { setError(say(err.message)) }
    setSending('')
  }

  const names = Object.fromEntries((status?.devices || []).map((d) => [d.id, `${d.who}'s ${d.label}`]))
  const mePerson = person(me.who)

  return (
    <div className="app">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="col grow" style={{ gap: 4 }}>
          <h1>Notification test</h1>
          <p className="muted">Stage 1 of Our week. This checks that both phones get a notification on time.</p>
        </div>
        <span className="tag" style={{ background: mePerson.soft, color: mePerson.ink }}>{me.who}</span>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <h2>This phone</h2>
      <ThisPhone me={me} on={on} mine={mine} refresh={refresh} />

      <h2>Send a test</h2>
      <div className="card">
        <p className="small muted">For the last two, close the app after pressing. That shows whether it arrives with the app closed.</p>
        <button className="btn main" onClick={() => send('me', 0)} disabled={Boolean(sending)}>To me, now</button>
        <button className="btn" onClick={() => send('both', 60)} disabled={Boolean(sending)}>To both, in 1 minute</button>
        <button className="btn" onClick={() => send('both', 300)} disabled={Boolean(sending)}>To both, in 5 minutes</button>
      </div>

      <h2>Phones that get notifications</h2>
      <div className="card">
        {!status && <p className="muted">Loading</p>}
        {status && status.devices.length === 0 && <p className="muted">None yet. Turn notifications on above, on each phone.</p>}
        {status?.devices.map((d, i) => (
          <div key={d.id} className={'row' + (i ? ' line' : '')}>
            <span className="tag" style={{ background: person(d.who).soft, color: person(d.who).ink }}>{d.who}</span>
            <span className="grow strong">{d.label}{d.id === mine ? ' (this one)' : ''}</span>
            {d.lastError && <span className="small late bad">{d.lastError.slice(0, 24)}</span>}
          </div>
        ))}
      </div>

      <h2>Last tests</h2>
      <div className="card">
        {status && status.tests.length === 0 && <p className="muted">Nothing sent yet.</p>}
        {status?.tests.map((t, i) => (
          <div key={t.id} className={'col' + (i ? ' line' : '')} style={{ gap: 6 }}>
            <div className="row">
              <span className="grow strong">Due {clock(t.due)}</span>
              <span className="small muted">{t.to.includes(',') ? 'to both' : 'to ' + t.to}</span>
            </div>
            <div className="row small">
              <span className="grow muted">Left the sheet</span>
              <span className={'late' + (t.sent && t.sent - t.due > 120000 ? ' bad' : '')}>{t.sent ? `${late(t.sent - t.due)} · ${t.result}` : 'waiting'}</span>
            </div>
            {Object.entries(t.arrived).map(([id, at]) => (
              <div key={id} className="row small">
                <span className="grow muted">Reached {names[id] || 'a phone'}</span>
                <span className={'late' + (at - t.due > 120000 ? ' bad' : '')}>{late(at - t.due)}</span>
              </div>
            ))}
            {t.sent > 0 && Object.keys(t.arrived).length === 0 && <p className="small muted">No phone has reported it yet.</p>}
          </div>
        ))}
      </div>

      <button className="text-btn" onClick={() => { keep(null); onSignOut() }}>Sign out</button>
    </div>
  )
}

export default function App() {
  const [inside, setInside] = useState(() => Boolean(session()))
  if (!sheetUrl) {
    return (
      <div className="app" style={{ paddingTop: 72 }}>
        <div className="col center" style={{ gap: 12 }}><Logo /><h1 style={{ fontSize: 30 }}>Our week</h1></div>
        <div className="card" style={{ marginTop: 20 }}>
          <p className="strong">Not connected to a sheet yet</p>
          <p className="muted">The app needs the address of its Google Sheet script. It goes in src/config.js. The steps are in the README.</p>
        </div>
      </div>
    )
  }
  return inside ? <Test onSignOut={() => setInside(false)} /> : <SignIn onDone={() => setInside(true)} />
}
