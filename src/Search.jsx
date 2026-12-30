import { useDeferredValue, useMemo, useState } from 'react'
import { addDays, days, today } from './lib/events.js'
import { nextDue } from './lib/keep.js'
import { dateWords } from './lib/words.js'
import { Row } from './Calendar.jsx'

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// the day to show for something: its next one, or its last when it's over
function dayOf(e, now) {
  if (!e.date) return ''
  if (e.kind) return nextDue(e, now) || e.date
  if (!e.repeat) return e.date
  if (e.date >= now) return e.date
  const next = days([e], now, addDays(now, 366)).find((d) => d.events.length)
  return next ? next.date : e.until || e.date
}

export default function Search({ events, open }) {
  const [text, setText] = useState('')
  const wanted = plain(useDeferredValue(text)).split(/\s+/).filter(Boolean)
  const now = today()
  const found = useMemo(() => {
    if (!wanted.length) return []
    return events.filter((e) => { const all = plain([e.title, e.place, e.note, e.who, e.for].join(' ')); return wanted.every((w) => all.includes(w)) }).map((e) => ({ e, date: dayOf(e, now) }))
  }, [events, wanted.join(' '), now])   // eslint-disable-line react-hooks/exhaustive-deps
  const next = found.filter((x) => x.date >= now).sort((a, b) => (a.date + a.e.start).localeCompare(b.date + b.e.start))
  const none = found.filter((x) => !x.date), past = found.filter((x) => x.date && x.date < now).sort((a, b) => b.date.localeCompare(a.date))
  const group = (title, list) => list.length > 0 && (
    <>
      <h2>{title}</h2>
      <div className="card" style={{ gap: 12 }}>
        {list.slice(0, 60).map(({ e, date }) => <div key={e.id} className="col">{date && <span className="small strong muted">{dateWords(date)}</span>}<Row e={e} date={date} open={open} /></div>)}
      </div>
    </>
  )
  return (
    <>
      <header className="top">
        <h1>Search</h1>
        <input className="input" type="search" aria-label="Search by name, place or note" placeholder="Name, place or note" value={text} onChange={(ev) => setText(ev.target.value)} autoComplete="off" />
      </header>
      <main className="page stack">
        {group('Coming up', next)}{group('No date yet', none)}{group('Before', past)}
        {wanted.length > 0 && !found.length && <p className="muted" style={{ padding: '0 4px' }}>Nothing found for "{text.trim()}".</p>}
      </main>
    </>
  )
}
