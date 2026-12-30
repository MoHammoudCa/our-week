import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { people, sheetUrl } from './config.js'
import { call, keep, say, session } from './api.js'
import { habits as habitsOf, store, useCalendar, whenSignedOut } from './data.js'
import { addDays, endBefore, newId, today, without } from './lib/events.js'
import { Icon } from './ui.jsx'
import Calendar from './Calendar.jsx'
import QuickAdd from './QuickAdd.jsx'
import EventForm from './EventForm.jsx'
import EventPage from './EventPage.jsx'
import Todos from './Todos.jsx'
import Settings from './Settings.jsx'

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

const TABS = [['calendar', 'Calendar', 'cal'], ['todo', "Don't forget", 'mark'], ['settings', 'Settings', 'gear']]

function Inside({ onSignOut }) {
  const me = session().who
  const calendar = useCalendar()
  const habits = useMemo(() => habitsOf(calendar.events, me), [calendar.events, me])
  const [tab, setTab] = useState('calendar')
  const [toast, setToast] = useState(null)

  // What is open on top of the tab: the add sheet, an event, the form. The phone's back button closes the top one.
  const [open, setOpen] = useState([])
  const depth = useRef(0)
  const show = (item) => { window.history.pushState({ depth: ++depth.current }, ''); setToast(null); setOpen((o) => [...o, item]) }
  const swap = (item) => setOpen((o) => [...o.slice(0, -1), item])
  const back = (n = 1) => window.history.go(-n)
  useEffect(() => {
    const pop = (e) => { depth.current = Math.max(0, Math.min(depth.current, e.state?.depth || 0)); setOpen((o) => o.slice(0, depth.current)) }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  // check with the sheet when the app opens, comes back to the front or gets signal again, and once a minute while it's showing
  useEffect(() => {
    const check = () => { if (!document.hidden) store.sync() }
    check()
    const t = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('online', check) }
  }, [])

  const say = useCallback((text, undo) => setToast({ text, undo, at: Date.now() }), [])
  useEffect(() => {
    if (!toast) return undefined
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  const top = open[open.length - 1]
  const covered = Boolean(top) && top.kind !== 'quick'   // a whole page is on top
  const shown = top?.id ? calendar.events.find((e) => e.id === top.id) : null
  // the event that was open has been deleted, here or on the other phone
  useEffect(() => { if (top?.kind === 'event' && !shown) back() }, [top, shown])

  function add(events) {
    events.forEach((e) => store.put(e))
    back()
    const dated = events[0].date
    say(events.length > 1 ? 'Both added' : dated ? 'Added' : "Added to Don't forget", () => events.forEach((e) => store.remove(e.id)))
  }

  function act(e, date, what, scope) {
    const single = { repeat: '', days: '', until: '', skip: '' }
    if (what === 'edit') {
      const draft = scope === 'one' ? { ...e, ...single, date } : scope === 'after' ? { ...e, date } : { ...e }
      show({ kind: 'form', heading: 'Change it', draft, once: scope === 'one', save: (out) => {
        if (scope === 'one') { store.put(without(e, date)); store.put({ ...out, ...single, id: newId() }) }
        else if (scope === 'after') { store.put(endBefore(e, date)); store.put({ ...out, id: newId(), skip: '' }) }
        else store.put(out)
        back(2)
        say('Saved')
      } })
    } else if (what === 'delete') {
      if (scope === 'one') store.put(without(e, date))
      else if (scope === 'after') store.put(endBefore(e, date))
      else store.remove(e.id)
      back()
      say('Deleted', () => store.put(e))
    } else if (what === 'again') {
      show({ kind: 'form', heading: 'Do this again', draft: { ...e, ...single, id: newId(), date: addDays(date || today(), 7), endDate: '' }, save: (out) => { store.put(out); back(2); say('Added') } })
    } else if (what === 'done') {
      store.put({ ...e, done: e.done ? '' : String(Date.now()) })
      if (top?.kind === 'event') back()
    }
  }

  const quick = (slot) => show({ kind: 'quick', slot })
  const form = (draft, heading) => ({ kind: 'form', heading, draft, save: (out) => { store.put(out); back(); say(out.date ? 'Saved' : "Saved to Don't forget") } })

  return (
    <div className={'shell' + (toast ? ' has-toast' : '')}>
      {/* the calendar and the list stay as they were left while something is open on top of them */}
      <div className="tab" hidden={covered || tab !== 'calendar'}>
        <Calendar events={calendar.events} open={(e, date) => show({ kind: 'event', id: e.id, date })} add={() => quick()} addAt={(date, start) => quick({ date, start })} />
      </div>
      <div className="tab" hidden={covered || tab !== 'todo'}>
        <Todos
          events={calendar.events} add={() => quick()} open={(e) => show({ kind: 'event', id: e.id })}
          tick={(e) => act(e, '', 'done')} setDate={(e) => show(form({ ...e, date: today(), remind: '30' }, 'Set a date'))}
        />
      </div>
      {!covered && tab === 'settings' && <div className="tab"><Settings calendar={calendar} onSignOut={onSignOut} /></div>}
      {top?.kind === 'quick' && <QuickAdd habits={habits} slot={top.slot} onClose={() => back()} onAdd={add} onMore={(draft) => swap(form(draft, draft.title ? 'Add it' : 'New event'))} />}
      {top?.kind === 'event' && shown && <EventPage e={shown} date={top.date} onClose={() => back()} act={(what, scope) => act(shown, top.date, what, scope)} />}
      {top?.kind === 'form' && <EventForm draft={top.draft} heading={top.heading} once={top.once} places={habits.places} onSave={top.save} onCancel={() => back()} />}

      {!top && !toast && calendar.problem === 'offline' && calendar.waiting > 0 && (
        <p className="waiting" role="status">No signal. {calendar.waiting === 1 ? '1 change is' : `${calendar.waiting} changes are`} kept on this phone and will be sent later.</p>
      )}
      {toast && (
        <div className="toast" role="status">
          <span className="grow">{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null) }}>Undo</button>}
        </div>
      )}
      {!top && tab === 'calendar' && <button type="button" className="fab" aria-label="Add something" onClick={() => quick()}><Icon name="plus" size={26} /></button>}
      {!top && (
        <nav className="nav" aria-label="Main">
          {TABS.map(([id, name, icon]) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon name={icon} size={22} />{name}</button>
          ))}
        </nav>
      )}
    </div>
  )
}

export default function App() {
  const [inside, setInside] = useState(() => Boolean(session()))
  // signing out, by choice or because the password changed, leaves nothing of the calendar on this phone
  const leave = useCallback(() => { store.clear(); keep(null); setInside(false) }, [])
  useEffect(() => { whenSignedOut(leave) }, [leave])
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
  return inside ? <Inside onSignOut={leave} /> : <SignIn onDone={() => setInside(true)} />
}
