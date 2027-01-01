import { useCallback, useEffect, useMemo, useState } from 'react'
import { palette, people } from './config.js'
import { store } from './data.js'
import { choose, refreshLinks, unlock, useLinks } from './links.js'
import { fallsOn, today } from './lib/events.js'
import { icsTexts, readIcs, stillToCome, writeIcs } from './lib/ics.js'
import { dateWords, REMIND, repeatWords, when } from './lib/words.js'
import { Back, birthdayTone, colorOf, Go, Name, Pills, Switch, tone, WHO } from './ui.jsx'
import { say, session, signed } from './api.js'
import { canNotify, fromHomeScreen, isIphone, label, subscription, turnOff, turnOn } from './push.js'

const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
// how long after it was due, in words
function late(ms) {
  const s = Math.round(ms / 1000)
  if (s <= 1) return 'on time'
  return s < 90 ? `${s} seconds late` : `${Math.round(s / 60)} minutes late`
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
      <p>Get notifications on this phone, also when the app is closed.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main" onClick={enable} disabled={busy}>{busy ? 'Turning on' : 'Turn on notifications'}</button>
    </div>
  )
}

// what the script knows about the phones, asked for once or every few seconds
function useStatus(onSignOut, often) {
  const [status, setStatus] = useState(null)
  const [on, setOn] = useState(false)
  const [error, setError] = useState('')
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
    const t = often ? setInterval(() => { if (!document.hidden) refresh() }, 5000) : 0
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh, often])
  return { status, on, error, setError, refresh }
}

export default function Settings({ onSignOut, calendar, go }) {
  const me = session(), links = useLinks(), t = tone(me.who), n = calendar.settings.notify
  const saved = calendar.problem === 'offline' ? 'No signal. Changes wait on this phone and are sent when you are back.'
    : calendar.waiting ? `Sending ${calendar.waiting} ${calendar.waiting === 1 ? 'change' : 'changes'}`
      : calendar.synced ? `Everything is saved. Last checked at ${new Date(calendar.synced).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : 'Not checked with the sheet yet.'
  const locked = ['places', 'money'].filter((s) => ['locked', 'wrong'].includes(links.status[s]))
  return (
    <>
      <header className="top">
        <div className="row"><h1 className="grow">Settings</h1><span className="tag" style={{ background: t.soft, color: t.ink }}>{me.who}</span></div>
      </header>
      <main className="page stack">
        <div className="card">
          <p>{saved}</p>
          {calendar.refused > 0 && <p className="error" role="alert">The sheet turned down {calendar.refused === 1 ? 'a change' : `${calendar.refused} changes`}. It was taken back off this phone.</p>}
        </div>
        <div className="card rows">
          <Go first icon="bell" title="Notifications" sub={n ? [n.remind && 'reminders', n.changes && 'changes', n.brief && 'morning brief'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'All off' : 'Reminders, changes, morning brief'} onClick={() => go('alerts')} />
          <Go icon="sun" title="Today's brief" sub="What the morning notification opens" onClick={() => go('brief')} />
          <Go icon="user" title="Colours" sub="For each of you, and together" onClick={() => go('colors')} />
          {(links.status.places !== 'none' || links.status.money !== 'none') && <Go icon="link" title="Our places and Money" sub={locked.length ? (locked.length === 2 ? 'Both need' : (locked[0] === 'places' ? 'Our places' : 'Money') + ' needs') + ' a password on this phone' : 'Linked'} onClick={() => go('links')} />}
          <Go icon="down" title="Move in and back up" sub="From Google Calendar, or to a file" onClick={() => go('move')} />
        </div>
        <button className="text-btn" onClick={onSignOut}>Sign out</button>
      </main>
    </>
  )
}

export function Alerts({ settings, go, onSignOut, onClose }) {
  const me = session()
  const { on, error, refresh } = useStatus(onSignOut)
  const n = settings.notify
  const set = (change) => store.saveSettings({ notify: { ...n, ...change } })
  const row = (k, title, sub, first) => (
    <div className={'row' + (first ? '' : ' line')} style={{ padding: '10px 0' }}><span className="col grow"><span className="strong">{title}</span><span className="small muted">{sub}</span></span><Switch label={title} on={n[k]} onChange={(v) => set({ [k]: v })} /></div>
  )
  return (
    <div className="full">
      <Back title="Notifications" onClose={onClose} />
      <main className="page stack">
        {error && <p className="error" role="alert">{error}</p>}
        <ThisPhone me={me} on={on} mine={localStorage.getItem('ourweek.device')} refresh={refresh} />
        {!n && <p className="muted">Loading your choices</p>}
        {n && (
          <>
            <h2>What {me.who} gets</h2>
            <div className="card rows">
              {row('remind', 'Reminders', 'Before your events and the ones together', true)}
              {row('changes', 'Changes', `When ${people.find((p) => p.name !== me.who).name} adds, changes or cancels something together`)}
              {row('brief', 'Morning brief', 'Your day in one notification')}
              {n.brief && <label className="row line"><span className="grow strong">Brief at</span><input type="time" className="pick" value={n.briefAt} onChange={(ev) => ev.target.value && set({ briefAt: ev.target.value })} /></label>}
              {row('titles', 'Show names on the lock screen', 'Off: "You have something in 30 minutes"')}
            </div>
            <div className="card rows">
              {row('quiet', 'Quiet hours', 'Nothing arrives, reminders included', true)}
              {n.quiet && (
                <>
                  <label className="row line"><span className="grow strong">From</span><input type="time" className="pick" value={n.quietFrom} onChange={(ev) => ev.target.value && set({ quietFrom: ev.target.value })} /></label>
                  <label className="row line"><span className="grow strong">Until</span><input type="time" className="pick" value={n.quietTo} onChange={(ev) => ev.target.value && set({ quietTo: ev.target.value })} /></label>
                </>
              )}
            </div>
            <div className="card rows">
              <label className="row"><span className="grow strong">A new event reminds you</span>
                <select className="pick" value={n.usual} onChange={(ev) => set({ usual: ev.target.value })}>{REMIND.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
              </label>
            </div>
          </>
        )}
        <div className="card rows"><Go first icon="clock" title="Send a test" sub="See how fast one reaches each phone" onClick={() => go('tests')} /></div>
      </main>
    </div>
  )
}

export function Colors({ onClose }) {
  const [who, setWho] = useState(WHO[0])
  const now = Object.fromEntries(WHO.map((w) => [w, colorOf(w)])), cake = birthdayTone()
  return (
    <div className="full">
      <Back title="Colours" onClose={onClose} />
      <main className="page stack">
        <Pills label="Whose colour" value={who} onChange={setWho} options={WHO.map((w) => [w, w])} />
        <div className="card swatches" role="group" aria-label={`Colour for ${who}`}>
          {Object.entries(palette).map(([id, c]) => {
            const taken = WHO.find((w) => w !== who && now[w] === id)
            return (
              <button key={id} type="button" aria-pressed={now[who] === id} disabled={Boolean(taken)} onClick={() => store.saveSettings({ colors: { ...now, [who]: id } })}>
                <span style={{ background: c.color, boxShadow: now[who] === id ? `0 0 0 3px #fff, 0 0 0 6px ${c.color}` : 'none' }} />{taken ? (taken === 'Together' ? taken : taken + "'s") : id[0].toUpperCase() + id.slice(1)}
              </button>
            )
          })}
        </div>
        <div className="card" style={{ gap: 8 }}>
          {WHO.map((w) => <div key={w} className="block" style={{ position: 'static', background: tone(w).soft, color: tone(w).ink, borderColor: tone(w).color }}><b>{w}</b><span>This is how it looks</span></div>)}
          <div className="block" style={{ position: 'static', background: cake.soft, color: cake.ink, borderColor: cake.color }}><b>Birthdays</b><span>Always a colour none of you has</span></div>
        </div>
        <p className="small muted" style={{ padding: '0 4px' }}>A change shows on both phones.</p>
      </main>
    </div>
  )
}

const SITES = { places: ['Our places', 'The password you use on Our places'], money: ['Money', 'The secret phrase you use on Money'] }
function Unlock({ site }) {
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function submit(ev) {
    ev.preventDefault(); setBusy(true); setError('')
    try { await unlock(site, key.trim()); setKey('') } catch (err) { setError(err.message === 'wrong' ? "That isn't the right one." : `Can't reach ${SITES[site][0]}. Try again.`) }
    setBusy(false)
  }
  return (
    <form className="col" style={{ gap: 10 }} onSubmit={submit}>
      <label className="field">{SITES[site][1]}<input className="input" type="password" autoComplete="off" value={key} onChange={(ev) => setKey(ev.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy || !key.trim()}>{busy ? 'Checking' : 'Link it on this phone'}</button>
    </form>
  )
}
export function Links({ onClose }) {
  const l = useLinks()
  useEffect(() => { refreshLinks(true) }, [])
  const state = { ok: 'Linked', away: "Can't be reached just now", locked: 'Needs its password on this phone', wrong: 'Its password has changed' }
  const row = (k, title, sub) => <div className="row line" style={{ paddingBottom: 2 }}><span className="col grow"><span className="strong">{title}</span><span className="small muted">{sub}</span></span><Switch label={title} on={l.on[k]} onChange={(v) => choose(k, v)} /></div>
  const card = (site, rows) => l.status[site] !== 'none' && (
    <div className="card">
      <div className="row"><span className="grow strong">{SITES[site][0]}</span><span className="small muted">{state[l.status[site]]}</span></div>
      {['locked', 'wrong'].includes(l.status[site]) ? <Unlock site={site} /> : rows}
    </div>
  )
  return (
    <div className="full">
      <Back title="Our places and Money" onClose={onClose} />
      <main className="page stack">
        {card('places', <>
          <p className="small muted">{l.places.length === 1 ? '1 place' : `${l.places.length} places`} to pick from when you add something, with their map and phone.</p>
          {row('visits', 'Ask if you went', 'One tap logs the visit on Our places')}
        </>)}
        {card('money', <>
          {row('subs', 'Monthly payments', "Shown in Don't forget")}
          {row('cost', 'What a place usually costs', 'And what is left for it this month')}
        </>)}
        <p className="small muted" style={{ padding: '0 4px' }}>Money is only read. Its amounts stay on this phone and never go into this app's sheet or a notification.</p>
      </main>
    </div>
  )
}

// One-time import from Google Calendar, and a backup of everything.
export function Move({ events, me, onAdd, onClose }) {
  const [found, setFound] = useState(null), [error, setError] = useState(''), [past, setPast] = useState(false)
  const [off, setOff] = useState({}), [whose, setWhose] = useState({})
  const have = useMemo(() => new Set(events.map((e) => e.id)), [events])
  async function read(ev) {
    const file = ev.target.files[0]; ev.target.value = ''
    if (!file) return
    setError(''); setFound(null)
    try {
      const all = new Map(), odd = []
      for (const { text } of await icsTexts(await file.arrayBuffer())) { const r = readIcs(text, { who: me, falls: fallsOn }); r.events.forEach((e) => all.set(e.id, e)); odd.push(...r.odd) }
      if (!all.size && !odd.length) throw new Error('empty')
      setFound({ events: [...all.values()].sort((a, b) => (b.repeat ? 1 : 0) - (a.repeat ? 1 : 0) || a.date.localeCompare(b.date)), odd: [...new Set(odd)] }); setOff({}); setWhose({})
    } catch { setError("That file has no calendar in it. It should be the .zip or .ics file from Google Calendar's export.") }
  }
  const list = (found?.events || []).filter((e) => !have.has(e.id) && (past || stillToCome(e, today())))
  const chosen = list.filter((e) => !off[e.id])
  const already = (found?.events || []).filter((e) => have.has(e.id)).length

  async function save() {
    const name = `our-week ${today()}.ics`, file = new File([writeIcs(events)], name, { type: 'text/calendar' })
    if (navigator.canShare?.({ files: [file] }) && isIphone) { try { await navigator.share({ files: [file] }) } catch { /* closed without choosing */ } return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file); a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }

  return (
    <div className="full">
      <Back title="Move in and back up" onClose={onClose} />
      <main className="page stack">
        <h2>From Google Calendar, once</h2>
        <div className="card">
          <div className="step"><b>1</b><span>On a computer, open calendar.google.com, then Settings, then Import and export, and press Export.</span></div>
          <div className="step"><b>2</b><span>Send the file to this phone, or open Our week on the computer.</span></div>
          <div className="step"><b>3</b><span>Choose it here and pick what to keep. Nothing stays linked to Google Calendar.</span></div>
          {error && <p className="error" role="alert">{error}</p>}
          <label className="btn main">Choose the file<input type="file" accept=".ics,.zip,text/calendar,application/zip" onChange={read} className="hidden-file" /></label>
        </div>
        {found && (
          <>
            <div className="card">
              <p className="strong">{list.length ? `${chosen.length} of ${list.length} will be added` : 'Nothing new to add'}</p>
              {already > 0 && <p className="small muted">{already} {already === 1 ? 'is' : 'are'} already here and {already === 1 ? 'was' : 'were'} left out.</p>}
              {found.odd.length > 0 && <p className="small muted">These repeat in a way the app can't, like "every second Tuesday". Add them by hand: {found.odd.join(', ')}.</p>}
              <div className="row"><span className="grow">Past events too</span><Switch label="Past events too" on={past} onChange={setPast} /></div>
              {list.length > 0 && <Pills label="Everyone's" value="" onChange={(w) => setWhose(Object.fromEntries(list.map((e) => [e.id, w])))} options={WHO.map((w) => [w, 'All ' + w])} />}
            </div>
            {list.length > 0 && (
              <div className="card rows">
                {list.slice(0, 300).map((e, i) => {
                  const w = whose[e.id] || e.who
                  return (
                    <div key={e.id} className={'row' + (i ? ' line' : '')} style={{ padding: '8px 0' }}>
                      <button type="button" className="tick" role="checkbox" aria-checked={!off[e.id]} aria-label={`Keep ${e.title}`} onClick={() => setOff({ ...off, [e.id]: !off[e.id] })}><span className={off[e.id] ? '' : 'on'}>{!off[e.id] && '✓'}</span></button>
                      <span className="col grow"><span className="title">{e.title}</span><span className="small muted">{e.repeat ? repeatWords(e) : dateWords(e.date, true)} · {when(e)}</span></span>
                      <button type="button" className="chip" aria-label={`${e.title} is for ${w}. Change`} onClick={() => setWhose({ ...whose, [e.id]: WHO[(WHO.indexOf(w) + 1) % 3] })}><Name who={w} /></button>
                    </div>
                  )
                })}
              </div>
            )}
            {list.length > 300 && <p className="small muted">Showing the first 300. All {list.length} are included unless you untick them.</p>}
            {chosen.length > 0 && <button type="button" className="btn main" onClick={() => onAdd(chosen.map((e) => ({ ...e, who: whose[e.id] || e.who })))}>Add {chosen.length}</button>}
          </>
        )}
        <h2>Back up</h2>
        <div className="card">
          <p>Everything with a date, in a file that Google Calendar and other apps can open.</p>
          <button type="button" className="btn" onClick={save} disabled={!events.some((e) => e.date)}>Save a calendar file</button>
        </div>
      </main>
    </div>
  )
}

export function Tests({ onSignOut, onClose }) {
  const { status, error, setError, refresh } = useStatus(onSignOut, true)
  const [sending, setSending] = useState('')
  const mine = localStorage.getItem('ourweek.device')
  async function send(to, delay) {
    setSending(to + delay); setError('')
    try { await signed({ action: 'test', to, delay }); await refresh() } catch (err) { setError(say(err.message)) }
    setSending('')
  }
  const names = Object.fromEntries((status?.devices || []).map((d) => [d.id, `${d.who}'s ${d.label}`]))

  return (
    <div className="full">
      <Back title="Send a test" onClose={onClose} />
      <main className="page stack">
      {error && <p className="error" role="alert">{error}</p>}
      <div className="card">
        <p className="small muted">For the last two, close the app after pressing. That shows whether it arrives with the app closed.</p>
        <button className="btn main" onClick={() => send('me', 0)} disabled={Boolean(sending)}>To me, now</button>
        <button className="btn" onClick={() => send('both', 60)} disabled={Boolean(sending)}>To both, in 1 minute</button>
        <button className="btn" onClick={() => send('both', 300)} disabled={Boolean(sending)}>To both, in 5 minutes</button>
      </div>

      <h2>Phones that get notifications</h2>
      <div className="card">
        {!status && <p className="muted">Loading</p>}
        {status && status.devices.length === 0 && <p className="muted">None yet. Turn them on in Settings, on each phone.</p>}
        {status?.devices.map((d, i) => (
          <div key={d.id} className={'row' + (i ? ' line' : '')}>
            <span className="tag" style={{ background: tone(d.who).soft, color: tone(d.who).ink }}>{d.who}</span>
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

      </main>
    </div>
  )
}
