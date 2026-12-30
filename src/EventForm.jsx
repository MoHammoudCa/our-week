import { useState } from 'react'
import { day, today } from './lib/events.js'
import { dayName, fromMinutes, minutes, REMIND, REMIND_DAY, WEEK } from './lib/words.js'
import { Round, Switch, tone, WHO } from './ui.jsx'

// up to two reminders: the second is only offered once there is a first
export function Reminders({ value, allDay, onChange }) {
  const list = allDay ? REMIND_DAY : REMIND
  const [one = '', two = ''] = value ? value.split(',').map((v) => (allDay ? String(Math.floor(v / 1440) * 1440) : v)) : []
  const pick = (label, now, set) => (
    <label className="field">
      {label}
      <select className="input" value={now} onChange={(ev) => set(ev.target.value)}>
        {!list.some(([v]) => v === now) && <option value={now}>{now} minutes before</option>}
        {list.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
  const join = (a, b) => onChange([...new Set([a, b].filter(Boolean))].join(','))
  return <>{pick('Reminder', one, (v) => join(v, v && two))}{one && pick('A second one', two, (v) => join(one, v))}</>
}

/**
 * The full form, for a new event or a change to one.
 * once: a single day of a repeating event is being changed, so how it repeats is not offered.
 */
export default function EventForm({ draft, heading, places, once, onSave, onCancel }) {
  const [e, setE] = useState(draft)
  const [error, setError] = useState('')
  const set = (change) => { setE({ ...e, ...change }); setError('') }
  const dated = Boolean(e.date), allDay = !e.start
  const weekdays = e.days ? e.days.split(',').map(Number) : dated ? [day(e.date).getDay()] : []

  function toggleDay(n) {
    const next = weekdays.includes(n) ? weekdays.filter((d) => d !== n) : [...weekdays, n]
    if (next.length) set({ days: next.sort().join(',') })
  }

  function submit(ev) {
    ev.preventDefault()
    const title = e.title.trim()
    if (!title) return setError('Give it a name first.')
    if (e.start && e.end <= e.start) return setError('It ends before it starts. Change one of the two times.')
    if (e.endDate && e.endDate <= e.date) return setError('The last day is before the first.')
    if (e.until && e.until < e.date) return setError('It stops repeating before it starts.')
    const out = { ...e, title }
    // whole days before, for something with no hour
    if (dated && allDay) out.remind = [...new Set(e.remind.split(',').filter(Boolean).map((v) => String(Math.floor(v / 1440) * 1440)))].join(',')
    if (!dated) Object.assign(out, { endDate: '', start: '', end: '', repeat: '', remind: '' })
    if (out.start || out.repeat) out.endDate = ''
    if (out.repeat !== 'weekly') out.days = ''
    else if (!out.days) out.days = String(day(out.date).getDay())
    if (!out.repeat) Object.assign(out, { until: '', skip: '' })
    onSave(out)
  }

  return (
    <form className="full" onSubmit={submit}>
      <header className="top">
        <div className="row">
          <Round icon="x" label="Close without saving" onClick={onCancel} />
          <h1 className="grow center" style={{ fontSize: 20 }}>{heading}</h1>
          <button className="btn main" style={{ minHeight: 44, padding: '0 20px', borderRadius: 22 }}>Save</button>
        </div>
      </header>
      <main className="page stack">
        {error && <p className="error" role="alert">{error}</p>}
        <label className="field">
          What is it?
          <input className="input" value={e.title} onChange={(ev) => set({ title: ev.target.value })} maxLength={120} autoFocus={!draft.title} />
        </label>

        <div className="field">
          <span id="for">For</span>
          <div className="row" role="group" aria-labelledby="for">
            {WHO.map((w) => {
              const t = tone(w), on = e.who === w
              return <button key={w} type="button" className="who small-who" aria-pressed={on} onClick={() => set({ who: w })} style={on ? { background: t.color, borderColor: t.color, color: '#fff' } : { color: t.ink }}>{w}</button>
            })}
          </div>
        </div>

        <div className="card rows">
          <div className="row"><span className="grow strong">No date yet</span><Switch label="No date yet" on={!dated} onChange={(off) => set(off ? { date: '' } : { date: today() })} /></div>
          {dated && (
            <>
              <label className="row line"><span className="grow strong">{e.endDate ? 'First day' : 'Day'}</span><input type="date" className="pick" value={e.date} onChange={(ev) => ev.target.value && set({ date: ev.target.value })} required /></label>
              <div className="row line"><span className="grow strong">All day</span><Switch label="All day" on={allDay} onChange={(on) => set(on ? { start: '', end: '' } : { start: '09:00', end: '10:00', endDate: '' })} /></div>
              {allDay && !e.repeat && (
                <label className="row line"><span className="grow strong">Last day</span><input type="date" className="pick" value={e.endDate} min={e.date} onChange={(ev) => set({ endDate: ev.target.value })} aria-describedby="last-day" /></label>
              )}
              {!allDay && (
                <>
                  <label className="row line"><span className="grow strong">Starts</span>
                    <input type="time" className="pick" value={e.start} required onChange={(ev) => {
                      // moving the start keeps the length
                      const length = minutes(e.end) - minutes(e.start), start = ev.target.value
                      if (start) set({ start, end: fromMinutes(Math.min(minutes(start) + length, 1439)) })
                    }} />
                  </label>
                  <label className="row line"><span className="grow strong">Ends</span><input type="time" className="pick" value={e.end} required onChange={(ev) => ev.target.value && set({ end: ev.target.value })} /></label>
                </>
              )}
            </>
          )}
        </div>

        {dated && !once && !e.endDate && (
          <div className="card rows">
            <label className="row"><span className="grow strong">Repeats</span>
              <select className="pick" value={e.repeat} onChange={(ev) => set({ repeat: ev.target.value })}>
                <option value="">Never</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="3months">Every 3 months</option><option value="6months">Every 6 months</option><option value="yearly">Every year</option>
              </select>
            </label>
            {e.repeat === 'weekly' && (
              <div className="row line week" role="group" aria-label="On which days">
                {WEEK.map((n) => <button key={n} type="button" aria-pressed={weekdays.includes(n)} aria-label={dayName(n)} onClick={() => toggleDay(n)}>{dayName(n)[0]}</button>)}
              </div>
            )}
            {e.repeat && (
              <label className="row line"><span className="grow strong">Until</span><input type="date" className="pick" value={e.until} min={e.date} onChange={(ev) => set({ until: ev.target.value })} aria-label="Until, or empty for no end" /></label>
            )}
          </div>
        )}

        <label className="field">
          Place
          <input className="input" value={e.place} onChange={(ev) => set({ place: ev.target.value })} maxLength={120} list="known-places" placeholder="Optional" />
          <datalist id="known-places">{places.map((p) => <option key={p.name} value={p.name} />)}</datalist>
        </label>

        {dated && <Reminders value={e.remind} allDay={allDay} onChange={(remind) => set({ remind })} />}

        <label className="field">
          Note
          <textarea className="input area" value={e.note} onChange={(ev) => set({ note: ev.target.value })} maxLength={1000} rows={3} placeholder="Optional" />
        </label>
      </main>
    </form>
  )
}
