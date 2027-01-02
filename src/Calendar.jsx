import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, day, days, isOff, today, TOGETHER } from './lib/events.js'
import { KINDS } from './lib/keep.js'
import { clock, dateWords, dayName, dayNumber, fromMinutes, minutes, monthWords, shortDate, WEEK, weekday, when } from './lib/words.js'
import { people } from './config.js'
import { Icon, Name, Pills, Round, tone, toneOf, WHO } from './ui.jsx'

const struck = (e, date) => (isOff(e, date) ? ' off' : '')

export function Row({ e, date, open }) {
  return (
    <button type="button" className={'event' + struck(e, date)} onClick={() => open(e, date)}>
      <span className="bar" style={{ background: toneOf(e).color }} />
      <span className="col grow">
        <span className="title">{e.title}</span>
        <span className="small muted">{isOff(e, date) ? 'Cancelled · ' : ''}{!date ? (e.kind === 'gift' ? 'Gift idea' : 'No date yet') : e.kind ? KINDS[e.kind]?.name : when(e)} · <Name who={e.who} />{e.place && !e.title.toLowerCase().includes(e.place.toLowerCase()) ? ' · ' + e.place : ''}</span>
      </span>
    </button>
  )
}

function Agenda({ list, weeks, more, open, add, ask }) {
  const now = today()
  // whole days first: the day the clocks change is an hour short
  const weekOf = (date) => Math.floor(Math.round((day(date) - day(now)) / 864e5) / 7)
  const shown = list.filter((d) => d.events.length || d.date === now)
  const empty = list.every((d) => !d.events.length)
  if (empty && weeks === 1) {
    return (
      <>{ask}<div className="empty">
        <span className="mark soft"><Icon name="cal" size={30} /></span>
        <p className="strong">Nothing this week</p>
        <p className="muted">Add the first thing in one line, like "dinner fri 8".</p>
        <button type="button" className="btn main" onClick={add}>Add something</button>
        <button type="button" className="text-btn" onClick={more}>Look further ahead</button>
      </div></>
    )
  }
  return (
    <div className="stack">
      {ask}
      {shown.map((d, i) => {
        // a small heading where a new week starts
        const week = weekOf(d.date)
        const before = i ? weekOf(shown[i - 1].date) : 0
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
      const clash = timed.filter((o, j) => o !== e && (side(o) === side(e) || side(o) === 'both' || side(e) === 'both') && o.start < e.end && e.start < o.end && (o.start < e.start || (o.start === e.start && j < i))).length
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
        {people.map((p) => <span key={p.name} style={{ color: tone(p.name).ink }}>{p.name}</span>)}
      </div>
      <div className="grid" style={{ height: hours.length * HOUR }}>
        {hours.map((h, i) => (
          <button key={h} type="button" className="hour" style={{ top: i * HOUR, height: HOUR }} aria-label={`Add something at ${clock(fromMinutes(h * 60))}`} onClick={() => addAt(date, fromMinutes(h * 60))}>
            <span>{clock(fromMinutes(h * 60)).replace(':00', '')}</span>
          </button>
        ))}
        <div className="lanes">
          {placed.map(({ e, clash, top, height }) => {
            const t = toneOf(e), at = WHO.indexOf(e.who)
            const left = e.who === TOGETHER ? 0 : at * 50
            const width = e.who === TOGETHER ? 100 : 50
            return (
              <button
                key={e.id} type="button" className={'block' + struck(e, date)} onClick={() => open(e, date)}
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

const SMALL = 44
const mondayOf = (date) => addDays(date, -((day(date).getDay() + 6) % 7))

// Seven days by the hour. The names are cut short; tapping one opens it.
function Week({ list, open, addAt, goDay }) {
  const all = list.flatMap((d) => d.events.filter((e) => e.start))
  const first = Math.min(8, ...all.map((e) => Math.floor(minutes(e.start) / 60)))
  const last = Math.max(23, ...all.map((e) => Math.ceil(minutes(e.end) / 60)))
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const now = today()
  return (
    <div className="weekview">
      <div className="week-head">
        <span />
        {list.map((d) => (
          <button key={d.date} type="button" className={d.date === now ? 'now' : ''} onClick={() => goDay(d.date)} aria-label={dateWords(d.date, true)}>
            <span>{weekday(d.date)[0]}</span><b>{dayNumber(d.date)}</b>
          </button>
        ))}
      </div>
      {list.some((d) => d.events.some((e) => !e.start)) && (
        <div className="week-day-long">
          <span className="tiny">All day</span>
          {list.map((d) => (
            <div key={d.date} className="col">
              {d.events.filter((e) => !e.start).map((e) => <button key={e.id} type="button" className={'mini' + struck(e, d.date)} style={{ background: toneOf(e).soft, color: toneOf(e).ink }} onClick={() => open(e, d.date)}>{e.title}</button>)}
            </div>
          ))}
        </div>
      )}
      <div className="week-grid" style={{ height: hours.length * SMALL }}>
        {hours.map((h, i) => <span key={h} className="tiny" style={{ top: i * SMALL }}>{clock(fromMinutes(h * 60)).replace(':00', '')}</span>)}
        {list.map((d, col) => {
          const timed = d.events.filter((e) => e.start)
          return (
            <div key={d.date} className={'week-col' + (d.date === now ? ' now' : '')} style={{ left: `calc(34px + ${col} * (100% - 34px) / 7)` }}>
              {hours.map((h, i) => <button key={h} type="button" className="slot" style={{ top: i * SMALL, height: SMALL }} aria-label={`Add something on ${dateWords(d.date, true)} at ${clock(fromMinutes(h * 60))}`} onClick={() => addAt(d.date, fromMinutes(h * 60))} />)}
              {timed.map((e, i) => {
                const clash = timed.filter((o, j) => j < i && o.start < e.end && e.start < o.end).length, t = toneOf(e)
                return (
                  <button key={e.id} type="button" className={'mini block-mini' + struck(e, d.date)} onClick={() => open(e, d.date)} aria-label={`${e.title}, ${isOff(e, d.date) ? 'cancelled, ' : ''}${when(e)}, ${e.who}`}
                    style={{ top: (minutes(e.start) - first * 60) * SMALL / 60, height: Math.max(20, (minutes(e.end) - minutes(e.start)) * SMALL / 60 - 2), left: 1 + clash * 8, background: t.soft, color: t.ink, borderColor: t.color }}>{e.title}</button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// A month of days with a dot for each thing, and what is on the day you tapped below it.
function Month({ list, month, date, pick, open, addAt }) {
  const now = today(), chosen = list.find((d) => d.date === date)
  return (
    <div className="stack">
      <div className="card month">
        {WEEK.map((n) => <span key={n} className="tiny center">{dayName(n)[0]}</span>)}
        {list.map((d) => {
          const on = d.events.filter((e) => !isOff(e, d.date))
          const words = on.length === 0 ? 'nothing' : on.length === 1 ? '1 thing' : `${on.length} things`
          return (
            <button key={d.date} type="button" className={(d.date.slice(0, 7) === month ? '' : 'other') + (d.date === now ? ' now' : '')} aria-pressed={d.date === date} aria-label={`${dateWords(d.date, true)}, ${words}`} onClick={() => pick(d.date)}>
              <b>{dayNumber(d.date)}</b>
              <span className="dots">{on.slice(0, 4).map((e) => <i key={e.id} style={{ background: toneOf(e).color }} />)}</span>
            </button>
          )
        })}
      </div>
      <h2>{dateWords(date)}</h2>
      <div className="card" style={{ gap: 6 }}>
        {chosen?.events.map((e) => <Row key={e.id} e={e} date={date} open={open} />)}
        {!chosen?.events.length && <p className="muted free">Nothing planned</p>}
        <button type="button" className="text-btn left teal" onClick={() => addAt(date, '')}>Add on this day</button>
      </div>
    </div>
  )
}

export default function Calendar({ events, open, add, addAt, ask }) {
  const [view, setView] = useState('agenda')
  const [date, setDate] = useState(today)
  const [weeks, setWeeks] = useState(1)
  const [only, setOnly] = useState('')
  const [filtering, setFiltering] = useState(false)

  // what has been ticked off in Don't forget is no longer on the calendar
  const mine = useMemo(() => events.filter((e) => (!only || e.who === only) && !(e.kind && e.done)), [events, only])
  const month = date.slice(0, 7)
  const list = useMemo(() => {
    if (view === 'agenda') return days(mine, today(), addDays(today(), weeks * 7 - 1))
    if (view === 'day') return days(mine, date, date)
    const from = mondayOf(view === 'week' ? date : month + '-01')
    if (view === 'week') return days(mine, from, addDays(from, 6))
    const end = day(month + '-01'); end.setMonth(end.getMonth() + 1, 0)
    return days(mine, from, addDays(mondayOf(`${month}-${end.getDate()}`), 6))
  }, [mine, view, weeks, date, month])

  function move(by) {
    if (view !== 'month') return setDate(addDays(date, by * (view === 'week' ? 7 : 1)))
    const d = day(month + '-01'); d.setMonth(d.getMonth() + by)
    const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
    setDate(first.slice(0, 7) === today().slice(0, 7) ? today() : first)
  }
  const title = view === 'agenda' ? (weeks === 1 ? 'This week' : 'Coming up') : view === 'day' ? dateWords(date) : view === 'week' ? `${shortDate(list[0].date)} to ${shortDate(list[6].date)}` : monthWords(month, month !== today().slice(0, 7))
  const away = view === 'agenda' ? weeks > 1 : view === 'day' ? date !== today() : view === 'week' ? !list.some((d) => d.date === today()) : month !== today().slice(0, 7)

  return (
    <>
      <header className="top">
        <div className="row" style={{ gap: 6 }}>
          <h1 className="grow" style={view === 'agenda' ? undefined : { fontSize: 21 }}>{title}</h1>
          {away && <button type="button" className="chip" onClick={() => { setDate(today()); setWeeks(1) }}>Today</button>}
          {view !== 'agenda' && (
            <>
              <Round icon="left" label={`The ${view} before`} onClick={() => move(-1)} />
              <Round icon="right" label={`The ${view} after`} onClick={() => move(1)} />
            </>
          )}
          <button type="button" className={'round' + (only ? ' active' : '')} aria-label="Show everyone, or only one of you" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}><Icon name="filter" /></button>
        </div>
        {filtering && <Pills label="Whose events to show" value={only} onChange={setOnly} options={[['', 'All'], ...WHO.map((w) => [w, w])]} />}
        <Pills label="How to see the calendar" value={view} onChange={setView} options={[['agenda', 'Agenda'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />
      </header>
      <main className="page">
        {view === 'agenda' && <Agenda list={list} weeks={weeks} more={() => setWeeks(weeks + 1)} open={open} add={add} ask={ask} />}
        {view === 'day' && <Day date={date} events={list[0].events} open={open} addAt={addAt} />}
        {view === 'week' && <Week list={list} open={open} addAt={addAt} goDay={(d) => { setDate(d); setView('day') }} />}
        {view === 'month' && <Month list={list} month={month} date={date} pick={setDate} open={open} addAt={addAt} />}
      </main>
    </>
  )
}
