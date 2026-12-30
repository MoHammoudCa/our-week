import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, days, today, TOGETHER } from './lib/events.js'
import { clock, dateWords, dayNumber, fromMinutes, minutes, weekday, when } from './lib/words.js'
import { people } from './config.js'
import { Icon, Name, Pills, Round, tone, WHO } from './ui.jsx'

function Row({ e, date, open }) {
  return (
    <button type="button" className="event" onClick={() => open(e, date)}>
      <span className="bar" style={{ background: tone(e.who).color }} />
      <span className="col grow">
        <span className="title">{e.title}</span>
        <span className="small muted">{when(e)} · <Name who={e.who} />{e.place && !e.title.toLowerCase().includes(e.place.toLowerCase()) ? ' · ' + e.place : ''}</span>
      </span>
    </button>
  )
}

function Agenda({ list, weeks, more, open, add }) {
  const now = today()
  const shown = list.filter((d) => d.events.length || d.date === now)
  const empty = list.every((d) => !d.events.length)
  if (empty && weeks === 1) {
    return (
      <div className="empty">
        <span className="mark soft"><Icon name="cal" size={30} /></span>
        <p className="strong">Nothing this week</p>
        <p className="muted">Add the first thing in one line, like "dinner fri 8".</p>
        <button type="button" className="btn main" onClick={add}>Add something</button>
        <button type="button" className="text-btn" onClick={more}>Look further ahead</button>
      </div>
    )
  }
  return (
    <div className="stack">
      {shown.map((d, i) => {
        // a small heading where a new week starts
        const week = Math.floor((new Date(d.date + 'T12:00') - new Date(now + 'T12:00')) / 6048e5)
        const before = i ? Math.floor((new Date(shown[i - 1].date + 'T12:00') - new Date(now + 'T12:00')) / 6048e5) : 0
        return (
          <div key={d.date} className="stack">
            {week !== before && <h2>{week === 1 ? 'Next week' : `From ${dateWords(addDays(now, week * 7), true)}`}</h2>}
            <div className="card day-card">
              <div className={'date' + (d.date === now ? ' now' : '')}>
                <span>{d.date === now ? 'Today' : weekday(d.date)}</span>
                <b>{dayNumber(d.date)}</b>
              </div>
              <div className="col grow" style={{ gap: 6 }}>
                {d.events.map((e) => <Row key={e.id} e={e} date={d.date} open={open} />)}
                {!d.events.length && <p className="muted free">Nothing planned</p>}
              </div>
            </div>
          </div>
        )
      })}
      <button type="button" className="text-btn" onClick={more}>Show another week</button>
    </div>
  )
}

const HOUR = 56

// One day by the hour. Each of you has a side, and what you do together spans both.
function Day({ date, events, open, addAt }) {
  const timed = events.filter((e) => e.start), allDay = events.filter((e) => !e.start)
  const first = Math.min(8, ...timed.map((e) => Math.floor(minutes(e.start) / 60)))
  const last = Math.max(23, ...timed.map((e) => Math.ceil(minutes(e.end) / 60)))
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const line = useRef(null)
  useEffect(() => { line.current?.scrollIntoView({ block: 'center' }) }, [date])

  // events that share a side and overlap sit next to each other
  const placed = useMemo(() => {
    const side = (e) => (e.who === TOGETHER ? 'both' : e.who)
    return timed.map((e, i) => {
      const clash = timed.filter((o, j) => o !== e && (side(o) === side(e)) && o.start < e.end && e.start < o.end && (o.start < e.start || (o.start === e.start && j < i))).length
      return { e, clash, top: (minutes(e.start) - first * 60) * HOUR / 60, height: Math.max(30, (minutes(e.end) - minutes(e.start)) * HOUR / 60 - 3) }
    })
  }, [events, first])   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack">
      {allDay.length > 0 && (
        <div className="card" style={{ gap: 6 }}>
          {allDay.map((e) => <Row key={e.id} e={e} date={date} open={open} />)}
        </div>
      )}
      <div className="sides" aria-hidden="true">
        {people.map((p) => <span key={p.name} style={{ color: p.ink }}>{p.name}</span>)}
      </div>
      <div className="grid" style={{ height: hours.length * HOUR }}>
        {hours.map((h, i) => (
          <button key={h} type="button" className="hour" style={{ top: i * HOUR, height: HOUR }} aria-label={`Add something at ${clock(fromMinutes(h * 60))}`} onClick={() => addAt(date, fromMinutes(h * 60))}>
            <span>{clock(fromMinutes(h * 60)).replace(':00', '')}</span>
          </button>
        ))}
        <div className="lanes">
          {placed.map(({ e, clash, top, height }) => {
            const t = tone(e.who), at = WHO.indexOf(e.who)
            const left = e.who === TOGETHER ? 0 : at * 50
            const width = e.who === TOGETHER ? 100 : 50
            return (
              <button
                key={e.id} type="button" className="block" onClick={() => open(e, date)}
                style={{ top, height, left: `calc(${left}% + ${clash * 14}px)`, width: `calc(${width}% - ${clash * 14 + 4}px)`, background: t.soft, color: t.ink, borderColor: t.color }}
              >
                <b>{e.title}</b>
                {height > 44 && <span>{when(e)}</span>}
              </button>
            )
          })}
          {date === today() && nowMin >= first * 60 && nowMin < last * 60 && <div ref={line} className="now-line" style={{ top: (nowMin - first * 60) * HOUR / 60 }} />}
        </div>
      </div>
    </div>
  )
}

export default function Calendar({ events, open, add, addAt }) {
  const [view, setView] = useState('agenda')
  const [date, setDate] = useState(today)
  const [weeks, setWeeks] = useState(1)
  const [only, setOnly] = useState('')
  const [filtering, setFiltering] = useState(false)

  const mine = useMemo(() => (only ? events.filter((e) => e.who === only) : events), [events, only])
  const list = useMemo(() => days(mine, today(), addDays(today(), weeks * 7 - 1)), [mine, weeks])
  const one = useMemo(() => days(mine, date, date)[0].events, [mine, date])

  return (
    <>
      <header className="top">
        <div className="row">
          <h1 className="grow">{view === 'agenda' ? (weeks === 1 ? 'This week' : 'Coming up') : dateWords(date)}</h1>
          {view === 'day' && (
            <>
              <Round icon="left" label="The day before" onClick={() => setDate(addDays(date, -1))} />
              <Round icon="right" label="The day after" onClick={() => setDate(addDays(date, 1))} />
            </>
          )}
          {(view === 'day' ? date !== today() : weeks > 1) && <button type="button" className="chip" onClick={() => { setDate(today()); setWeeks(1) }}>Today</button>}
          <button type="button" className={'round' + (only ? ' active' : '')} aria-label="Show everyone, or only one of you" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}><Icon name="filter" /></button>
        </div>
        {filtering && <Pills label="Whose events to show" value={only} onChange={setOnly} options={[['', 'All'], ...WHO.map((w) => [w, w])]} />}
        <Pills label="How to see the calendar" value={view} onChange={setView} options={[['agenda', 'Agenda'], ['day', 'Day']]} />
      </header>
      <main className="page">
        {view === 'agenda'
          ? <Agenda list={list} weeks={weeks} more={() => setWeeks(weeks + 1)} open={open} add={add} />
          : <Day date={date} events={one} open={open} addAt={addAt} />}
      </main>
    </>
  )
}
