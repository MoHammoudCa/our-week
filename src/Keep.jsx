import { useState } from 'react'
import { today } from './lib/events.js'
import { isBirthday, KINDS, nextDue } from './lib/keep.js'
import { nextPayment } from './lib/linking.js'
import { away, dateWords, day, shortDate, weekday } from './lib/words.js'
import { useLinks } from './links.js'
import { Icon, Name, Pills, Round, toneOf } from './ui.jsx'

const added = (e) => (e.added ? new Date(e.added).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'just now')

// what is due next, with the monthly payments from Money among them
export function dueList(events, links, now = today()) {
  // a yearly birthday that came from Google Calendar belongs here too
  const own = events.map((e) => (!e.kind && e.repeat === 'yearly' && isBirthday(e) ? { ...e, kind: 'birthday' } : e)).filter((e) => e.kind && e.kind !== 'gift').map((e) => ({ e, date: nextDue(e, now) })).filter((x) => x.date)
  const subs = links.on.subs ? links.subs.map((s) => ({ sub: s, date: nextPayment(s.day, now) })) : []
  return [...own, ...subs].sort((a, b) => a.date.localeCompare(b.date))
}

export function Due({ x, open, first }) {
  const now = today(), soon = day(x.date) - day(now) <= 7 * 864e5
  // the year is only worth its space when it's far away
  const on = day(x.date) - day(now) < 200 * 864e5 ? `${weekday(x.date)} ${shortDate(x.date)}` : dateWords(x.date, true)
  const inside = (
    <>
      <span className="badge" style={x.e ? { background: toneOf(x.e).soft, color: toneOf(x.e).ink } : undefined}><Icon name={x.e ? KINDS[x.e.kind].icon : 'card'} /></span>
      <span className="col grow">
        <span className="title">{x.e ? x.e.title : x.sub.title}</span>
        <span className="small muted">{x.e ? <><Name who={x.e.who} /> · {on}</> : `From Money · $${x.sub.amount} on ${on}`}</span>
      </span>
      <span className={'late small' + (x.e && soon ? ' bad' : ' muted')}>{away(x.date)}</span>
    </>
  )
  const cls = 'row due' + (first ? '' : ' line')
  return x.e ? <button type="button" className={cls} onClick={() => open(x.e, x.date)}>{inside}</button> : <div className={cls}>{inside}</div>
}

// Don't forget: what is coming up, what has no day yet, and gift ideas
export default function Keep({ events, view, setView, add, addGift, addQuick, open, tick, setDate }) {
  const links = useLinks()
  const [showDone, setShowDone] = useState(false)
  const due = dueList(events, links), now = today()
  const isGift = view === 'gifts'
  const rows = events.filter((e) => !e.date && (isGift ? e.kind === 'gift' : !e.kind)).sort((a, b) => (a.added || Infinity) - (b.added || Infinity))
  const waiting = rows.filter((e) => !e.done), done = rows.filter((e) => e.done)
  const month = due.filter((x) => day(x.date) - day(now) <= 31 * 864e5), later = due.filter((x) => !month.includes(x))
  const finished = events.filter((e) => e.kind && e.kind !== 'gift' && e.done)

  const item = (e, i) => (
    <div key={e.id} className={'row todo' + (i ? ' line' : '')}>
      <button type="button" className="tick" role="checkbox" aria-checked={Boolean(e.done)} aria-label={`${e.title}, done`} onClick={() => tick(e)}>
        <span className={e.done ? 'on' : ''}>{e.done && <Icon name="check" size={14} />}</span>
      </button>
      <button type="button" className="col grow plain" onClick={() => open(e)}>
        <span className={'title' + (e.done ? ' struck' : '')}>{e.title}</span>
        <span className="small muted">{isGift ? (e.for ? 'For ' + e.for : 'For anyone') : <Name who={e.who} />} · {isGift ? 'noted' : 'added'} {added(e)}</span>
      </button>
      {!e.done && !isGift && !e.kind && <button type="button" className="text-btn teal" onClick={() => setDate(e)}>Set a date</button>}
    </div>
  )
  const group = (title, list) => list.length > 0 && <><h2>{title}</h2><div className="card rows">{list.map((x, i) => <Due key={x.e ? x.e.id : 'm' + x.sub.id} x={x} open={open} first={!i} />)}</div></>
  const old = view === 'due' ? finished : done

  return (
    <>
      <header className="top">
        <div className="row"><h1 className="grow">Don't forget</h1><Round icon="plus" label="Add something" main onClick={view === 'due' ? add : isGift ? addGift : addQuick} /></div>
        <Pills label="Which list" value={view} onChange={(v) => { setView(v); setShowDone(false) }} options={[['due', 'Coming up'], ['todo', 'No date yet'], ['gifts', 'Gift ideas']]} />
      </header>
      <main className="page stack">
        {view === 'due' && (due.length ? <>{group('In the next month', month)}{group('Later', later)}</>
          : <div className="card"><p className="muted">Nothing yet. Add the things that sneak up on you: car service, insurance, passports, birthdays.</p><button type="button" className="btn main" onClick={add}>Add the first one</button></div>)}
        {view !== 'due' && (waiting.length
          ? <div className="card rows">{waiting.map(item)}</div>
          : <div className="card"><p className="muted">{isGift ? 'No ideas yet. Note one when you spot it, or type "gift for mum: scarf" in the add box.' : 'Nothing waiting. A line with no day, like "fix the car mirror", lands here.'}</p></div>)}
        {view === 'todo' && <p className="small muted" style={{ padding: '0 4px' }}>Nothing here sends a notification. Give one a date and it moves to the calendar.</p>}
        {isGift && <p className="small muted" style={{ padding: '0 4px' }}>An idea for one of you stays hidden from that person's phone.</p>}
        {old.length > 0 && (
          <>
            <button type="button" className="text-btn left" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><Icon name="check" size={16} /> {old.length} done</button>
            {showDone && <div className="card rows">{old.map(item)}</div>}
          </>
        )}
      </main>
    </>
  )
}
