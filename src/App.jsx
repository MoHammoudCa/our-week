import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { people, sheetUrl } from './config.js'
import { call, keep, say, session } from './api.js'
import { habits as habitsOf, store, useCalendar, whenSignedOut } from './data.js'
import { addDays, blank, day, endBefore, isOff, newId, setOff, today, without } from './lib/events.js'
import { tickOff } from './lib/keep.js'
import { answer, toAsk } from './lib/linking.js'
import { key } from './lib/quick.js'
import { dateWords, fromMinutes, minutes } from './lib/words.js'
import { forgetLinks, logVisit, refreshLinks, useLinks } from './links.js'
import { Icon, tone } from './ui.jsx'
import { mend, turnOff } from './push.js'
import Calendar from './Calendar.jsx'
import QuickAdd from './QuickAdd.jsx'
import EventForm from './EventForm.jsx'
import EventPage from './EventPage.jsx'
import Keep from './Keep.jsx'
import KeepForm from './KeepForm.jsx'
import Search from './Search.jsx'
import Brief from './Brief.jsx'
import Settings, { Alerts, Colors, Links, Move, Tests } from './Settings.jsx'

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
              style={who === p.name ? { borderColor: tone(p.name).color, background: tone(p.name).soft, color: tone(p.name).ink } : { color: tone(p.name).ink }}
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

const TABS = [['calendar', 'Calendar', 'cal'], ['keep', "Don't forget", 'mark'], ['search', 'Search', 'search'], ['settings', 'Settings', 'gear']]

function Inside({ onSignOut, signOut }) {
  const me = session().who
  const calendar = useCalendar()
  const links = useLinks()
  const habits = useMemo(() => habitsOf(calendar.events, me, links.places), [calendar.events, me, links.places])
  const usual = calendar.settings.notify?.usual ?? '30'   // the reminder a new event starts with
  const [tab, setTab] = useState('calendar')
  const [list, setList] = useState('due')
  const [toast, setToast] = useState(null)

  // What is open on top of the tab: the add sheet, an event, the form. The phone's back button closes the top one.
  const [open, setOpen] = useState([])
  const depth = useRef(0)
  const show = (item) => { window.history.pushState({ depth: ++depth.current }, ''); setToast(null); setOpen((o) => [...o, item]) }
  const swap = (item) => setOpen((o) => [...o.slice(0, -1), item])
  const back = (n = 1) => window.history.go(-n)
  useEffect(() => {
    // reloaded with a page open: that page is gone, so counting starts again here
    window.history.replaceState({ depth: 0 }, '')
    const pop = (e) => { depth.current = Math.max(0, Math.min(depth.current, e.state?.depth || 0)); setOpen((o) => o.slice(0, depth.current)) }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  // check with the sheet when the app opens, comes back to the front or gets signal again, and once a minute while it's showing
  useEffect(() => {
    const check = () => { if (!document.hidden) { store.sync(); refreshLinks() } }
    check()
    const t = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('online', check) }
  }, [])

  const say = useCallback((text, undo) => setToast({ text, undo, at: Date.now() }), [])
  // each time the app is opened, see that notifications still reach this phone
  useEffect(() => {
    const look = () => { if (!document.hidden) mend().then((r) => { if (r === 'blocked') say('This phone is blocking notifications. Allow them in its settings.') }) }
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [say])
  // a change that the sheet wouldn't take has to be said where you are, not only in Settings
  useEffect(() => { if (calendar.refused) say(`The sheet didn't take ${calendar.refused === 1 ? 'that change' : 'those changes'}, so it wasn't saved. Try again.`) }, [calendar.refused, say])
  useEffect(() => {
    if (!toast) return undefined
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  const top = open[open.length - 1]
  const covered = Boolean(top) && top.kind !== 'quick'   // a whole page is on top
  const shown = top?.id ? calendar.events.find((e) => e.id === top.id) : null
  // a tapped notification opens what it is about, whether the app was already open or not
  useEffect(() => {
    const go = (where) => {
      const [what, id, date] = String(where || '').split('/')
      if (what === 'brief') show({ kind: 'brief' })
      if (what === 'event' && id) store.sync().then(() => { if (store.get().events.some((e) => e.id === id)) show({ kind: 'event', id, date }) })
    }
    const hash = decodeURIComponent(window.location.hash.slice(1))
    if (hash) { window.history.replaceState(null, '', window.location.pathname); go(hash) }
    const heard = (ev) => { if (ev.data?.open) go(ev.data.open) }
    navigator.serviceWorker?.addEventListener('message', heard)
    return () => navigator.serviceWorker?.removeEventListener('message', heard)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  // the event that was open has been deleted, here or on the other phone
  useEffect(() => { if (top?.kind === 'event' && !shown) back() }, [top, shown])

  function add(events) {
    store.putAll(events)
    back()
    const [e] = events
    say(events.length > 1 ? 'Both added' : e.kind === 'gift' ? 'Added to your gift ideas' : e.date ? 'Added' : "Added to Don't forget", () => events.forEach((e) => store.remove(e.id)))
  }

  function act(e, date, what, scope) {
    const single = { repeat: '', days: '', until: '', skip: '', off: '' }
    if (what === 'edit') {
      const draft = scope === 'one' ? { ...e, ...single, date } : scope === 'after' ? { ...e, date } : { ...e }
      show({ kind: e.kind ? 'keep' : 'form', heading: 'Change it', draft, once: scope === 'one', save: (out) => {
        if (scope === 'one') store.putAll([without(e, date), { ...out, ...single, id: newId(), went: '' }])
        else if (scope === 'after') store.putAll([endBefore(e, date), { ...out, id: newId(), skip: out.repeat ? e.skip.split(',').filter((d) => d > out.date).join(',') : '', off: out.repeat ? (e.off || '').split(',').filter((d) => d > out.date).join(',') : '', went: '' }])
        // a cancelled event that gets a new day is on again
        else store.put(out.repeat === e.repeat && (e.repeat || out.date === e.date) ? out : { ...out, off: '' })
        back(2)
        say('Saved')
      } })
    } else if (what === 'delete') {
      if (scope === 'one') store.put(without(e, date))
      else if (scope === 'after') store.put(endBefore(e, date))
      else store.remove(e.id)   // its page closes by itself, now that it's gone
      if (scope !== 'all') back()
      say('Deleted', () => store.put(e))
    } else if (what === 'again') {
      show({ kind: 'form', heading: 'Do this again', draft: { ...e, ...single, id: newId(), date: addDays(date || today(), 7), endDate: '', went: '' }, save: (out) => { store.put(out); back(2); say('Added') } })
    } else if (what === 'tick') {
      store.put(tickOff(e, today()))
      back()
      say(e.done ? 'Back on the list' : 'Done', () => store.put(e))
    } else if (what === 'off') {
      const on = isOff(e, date)
      store.put(setOff(e, date, !on))
      back()
      say(on ? 'Back on' : 'Cancelled', () => store.put(e))
    } else if (what === 'stayed') {
      store.put(answer(e, date, false))
      say('Noted', () => store.put(e))
    } else if (what === 'went') {
      logVisit(e, date, me).then(() => { store.put(answer(e, date, true)); say('Logged on Our places') }, () => say("Can't reach Our places. Try again in a moment."))
    } else if (what === 'done') {
      store.put({ ...e, done: e.done ? '' : String(Date.now()) })
      if (top?.kind === 'event') back()
    }
  }

  // "move volleyball to thursday at 10": the event it means, and where it goes
  function findOld(item) {
    const k = key(item.title), now = today()
    const match = (e) => { const t = key(e.title); return t === k || (k.length >= 4 && (t.startsWith(k) || k.startsWith(t))) }
    return calendar.events.filter((e) => e.date && !e.kind && match(e) && (e.repeat ? !e.until || e.until >= now : e.date >= now && !e.off)).sort((a, b) => a.date.localeCompare(b.date))[0]
  }
  function moveOld(e, item) {
    const length = e.start ? minutes(e.end) - minutes(e.start) : 60
    const start = item.start || e.start
    // a trip of several days keeps its length
    const time = start ? { start, end: fromMinutes(Math.min(minutes(start) + length, 1439)), endDate: '' } : e.endDate ? { endDate: item.repeat ? '' : item.endDate || addDays(item.date, Math.round((day(e.endDate) - day(e.date)) / 864e5)) } : { endDate: item.repeat ? '' : item.endDate || '' }
    let out
    if (!e.repeat) out = [{ ...e, ...time, date: item.date, ...(item.repeat ? { repeat: item.repeat, days: item.days.join(','), until: item.until } : {}) }]
    else {
      // the days that have passed stay as they were; from now on it's on the new day
      const next = { ...e, ...time, id: newId(), skip: '', off: '', date: item.date, repeat: item.repeat || e.repeat, days: (item.repeat || e.repeat) === 'weekly' ? (item.days.length ? item.days.join(',') : String(day(item.date).getDay())) : '' }
      if (next.until && next.until < next.date) next.until = ''
      out = e.date >= today() ? [{ ...next, id: e.id }] : [endBefore(e, today()), next]
    }
    store.putAll(out)
    back()
    say(`Moved to ${dateWords(item.date)}`, () => { if (out.length > 1) store.remove(out[1].id); store.put(e) })
  }

  const quick = (slot) => show({ kind: 'quick', slot })
  const form = (draft, heading) => ({ kind: 'form', heading, draft, save: (out) => { store.put(out); back(); say(out.date ? 'Saved' : "Saved to Don't forget") } })
  const keepForm = (more, heading) => ({ kind: 'keep', heading, draft: blank(me, more), save: (out) => { store.put(out); setList(out.kind === 'gift' ? 'gifts' : 'due'); back(); say('Saved') } })
  const addKeep = () => show(keepForm({ kind: 'renewal', who: 'Together', date: today(), remind: '20160', repeat: 'yearly' }, "Don't forget"))
  const addGift = () => show(keepForm({ kind: 'gift', remind: '' }, 'Gift idea'))
  const openIt = (e, date) => show({ kind: 'event', id: e.id, date })

  // one question at a time, on top of the agenda
  const [asked] = links.on.visits && links.status.places !== 'none' ? toAsk(calendar.events, links, today(), new Date().toTimeString().slice(0, 5)) : []
  const ask = asked && (
    <div className="card">
      <p><b>Did you go to {asked.place.name}?</b> <span className="muted">{asked.e.title}, {dateWords(asked.date)}</span></p>
      <div className="row"><button type="button" className="btn main grow" onClick={() => act(asked.e, asked.date, 'went')}>Log the visit</button><button type="button" className="btn grow" onClick={() => act(asked.e, asked.date, 'stayed')}>We didn't go</button></div>
    </div>
  )

  return (
    <div className={'shell' + (toast ? ' has-toast' : '')}>
      {/* the calendar and the list stay as they were left while something is open on top of them */}
      <div className="tab" hidden={covered || tab !== 'calendar'}>
        <Calendar events={calendar.events} ask={ask} open={openIt} add={() => quick()} addAt={(date, start) => quick({ date, start })} />
      </div>
      <div className="tab" hidden={covered || tab !== 'keep'}>
        <Keep
          events={calendar.events} view={list} setView={setList} add={addKeep} addGift={addGift} addQuick={() => quick()} open={openIt}
          tick={(e) => { const was = e; store.put({ ...e, done: e.done ? '' : String(Date.now()) }); say(e.done ? 'Back on the list' : 'Done', () => store.put(was)) }}
          setDate={(e) => show(form({ ...e, date: today(), remind: '0' }, 'Set a date'))}
        />
      </div>
      <div className="tab" hidden={covered || tab !== 'search'}><Search events={calendar.events} open={openIt} /></div>
      {!covered && tab === 'settings' && <div className="tab"><Settings calendar={calendar} go={(kind) => show({ kind })} onSignOut={signOut} /></div>}
      {top?.kind === 'quick' && <QuickAdd habits={habits} slot={top.slot} usual={usual} findOld={findOld} onMove={moveOld} onClose={() => back()} onAdd={add} onMore={(draft) => swap(draft.kind ? keepForm(draft, draft.kind === 'gift' ? 'Gift idea' : "Don't forget") : form(draft, draft.title ? 'Add it' : 'New event'))} />}
      {top?.kind === 'event' && shown && <EventPage e={shown} date={top.date} onClose={() => back()} act={(what, scope) => act(shown, top.date, what, scope)} />}
      {top?.kind === 'form' && <EventForm draft={top.draft} heading={top.heading} once={top.once} places={habits.places} onSave={top.save} onCancel={() => back()} />}
      {top?.kind === 'keep' && <KeepForm draft={top.draft} heading={top.heading} onSave={top.save} onCancel={() => back()} />}
      {top?.kind === 'brief' && <Brief events={calendar.events} me={me} open={openIt} add={() => swap({ kind: 'quick' })} goTodo={() => { back(); setTab('keep'); setList('todo') }} onClose={() => back()} />}
      {top?.kind === 'alerts' && <Alerts settings={calendar.settings} go={(kind) => show({ kind })} onSignOut={onSignOut} onClose={() => back()} />}
      {top?.kind === 'tests' && <Tests onSignOut={onSignOut} onClose={() => back()} />}
      {top?.kind === 'colors' && <Colors onClose={() => back()} />}
      {top?.kind === 'links' && <Links onClose={() => back()} />}
      {top?.kind === 'move' && <Move events={calendar.events} me={me} onAdd={(events) => { store.putAll(events); back(); say(events.length === 1 ? '1 event added' : `${events.length} events added`, () => events.forEach((e) => store.remove(e.id))) }} onClose={() => back()} />}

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
  const leave = useCallback(async () => {
    flushSync(() => setInside(null))   // the screens go first: they need to know who is signed in
    store.clear(); forgetLinks(); await Promise.race([keep(null), new Promise((done) => setTimeout(done, 1000))])
    setInside(false)
  }, [])
  // by choice, this phone also stops getting notifications. That needs the sign-in, so it goes first, but never holds the door for long.
  const signOut = useCallback(async () => { await Promise.race([turnOff(), new Promise((done) => setTimeout(done, 4000))]).catch(() => {}); leave() }, [leave])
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
  if (inside === null) return null
  return inside ? <Inside onSignOut={leave} signOut={signOut} /> : <SignIn onDone={() => setInside(true)} />
}
