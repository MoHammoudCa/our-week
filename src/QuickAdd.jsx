import { useMemo, useState } from 'react'
import { parse } from './lib/quick.js'
import { blank, fromLine, today } from './lib/events.js'
import { clock, dateWords, fromMinutes, minutes, repeatWords, when } from './lib/words.js'
import { Icon, Name, Sheet, tone } from './ui.jsx'

// moves a time to the other half of the day
const flip = (item) => {
  const shift = item.start >= '12:00' ? -720 : 720
  return { ...item, start: fromMinutes(minutes(item.start) + shift), end: fromMinutes(Math.min(minutes(item.end) + shift, 1439)) }
}

/**
 * The add button's sheet: one box, and a preview of what it understood.
 * slot is set when an empty hour was tapped in the Day view.
 */
export default function QuickAdd({ habits, slot, onClose, onMore, onAdd }) {
  const [text, setText] = useState('')
  const [flipped, setFlipped] = useState({})   // which items had AM and PM swapped by hand
  const [two, setTwo] = useState(false)

  const read = useMemo(() => {
    const r = parse(text, { ...habits, now: new Date() })
    let items = r.items
    // a tapped hour is the day and time unless the line names its own
    if (slot && items.length === 1 && !items[0].date) {
      items = [{ ...items[0], date: slot.date, start: slot.start, end: fromMinutes(Math.min(minutes(slot.start) + 60, 1439)), ampm: 'said' }]
    }
    if (two && r.split && items.length === 1) items = r.split.map((title) => ({ ...items[0], title }))
    items = items.map((item, i) => (flipped[i] && item.start ? flip(item) : item))
    return { ...r, items, kind: r.kind === 'todo' && items[0]?.date ? 'event' : r.kind }
  }, [text, habits, slot, two, flipped])

  const ready = read.kind === 'event' || read.kind === 'todo'
  const change = (value) => { setText(value); setFlipped({}); setTwo(false) }
  const submit = (e) => { e.preventDefault(); if (ready) onAdd(read.items.map(fromLine)) }
  const more = () => onMore(read.items[0]?.title ? fromLine(read.items[0]) : blank(habits.me, slot ? { date: slot.date, start: slot.start, end: fromMinutes(Math.min(minutes(slot.start) + 60, 1439)) } : { date: today() }))

  return (
    <Sheet onClose={onClose} label="Add something">
      <form className="col" style={{ gap: 14 }} onSubmit={submit}>
        <label className="field">
          {slot ? `New ${/^To/.test(dateWords(slot.date)) ? dateWords(slot.date).toLowerCase() : 'on ' + dateWords(slot.date)} at ${clock(slot.start)}` : 'Type it in one line'}
          <input className="input box" autoFocus value={text} onChange={(e) => change(e.target.value)} placeholder={slot ? 'What is it?' : 'dinner fri 8 with rimo'} enterKeyHint="done" autoComplete="off" />
        </label>

        {read.kind === 'empty' && !slot && habits.usual.length > 0 && (
          <div className="col" style={{ gap: 8 }}>
            <span className="small strong muted">Your usual</span>
            <div className="row wrap">
              {habits.usual.map((e) => (
                <button key={e.id} type="button" className="chip" onClick={() => onMore(blank(e.who, { title: e.title, date: today(), start: e.start, end: e.end, place: e.place, remind: e.remind }))}>
                  <span className="dot" style={{ background: tone(e.who).color }} />{e.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {read.kind === 'untitled' && <p className="small muted">I can read the time. Add a word or two to say what it is.</p>}

        {ready && (
          <div className="card preview">
            {read.items.map((item, i) => (
              <div key={i} className="row" style={{ alignItems: 'stretch' }}>
                <span className="bar" style={{ background: tone(item.who).color }} />
                <span className="col grow">
                  <span className="title">{item.title}</span>
                  {item.date
                    ? <span className="small muted">{dateWords(item.date)}{item.endDate ? ' to ' + dateWords(item.endDate, true) : ''} · {when(item)} · <Name who={item.who} /></span>
                    : <span className="small muted">No date yet · <Name who={item.who} /></span>}
                  {item.repeat && <span className="small muted">{repeatWords(item)}</span>}
                  {item.place && <span className="small muted">At {item.place}</span>}
                </span>
                {item.start && item.ampm !== 'said' && (
                  <button type="button" className="chip" aria-label={`It says ${item.start >= '12:00' ? 'PM' : 'AM'}. Change to ${item.start >= '12:00' ? 'AM' : 'PM'}`} onClick={() => setFlipped({ ...flipped, [i]: !flipped[i] })}>
                    {item.start >= '12:00' ? 'PM' : 'AM'}
                  </button>
                )}
              </div>
            ))}
            {!read.items[0].date && <p className="small muted row"><Icon name="mark" size={14} />Goes to Don't forget, with no day yet</p>}
            {read.split && !two && read.items[0].date && (
              <button type="button" className="text-btn left" onClick={() => setTwo(true)}>Make it two: {read.split.join(' and ')}</button>
            )}
            {read.change && <p className="small muted">This reads like a change to something you already have. Adding it makes a new one. To change the old one, open it.</p>}
          </div>
        )}

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="text-btn" onClick={more}>{ready && !read.items[0].date ? 'Set a date' : 'More options'}</button>
          <button className="btn main" style={{ minHeight: 48, padding: '0 28px' }} disabled={!ready}>Add{read.items.length > 1 ? ' both' : ''}</button>
        </div>
      </form>
    </Sheet>
  )
}
