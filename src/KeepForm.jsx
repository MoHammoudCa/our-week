import { useState } from 'react'
import { today } from './lib/events.js'
import { KINDS } from './lib/keep.js'
import { people } from './config.js'
import { session } from './api.js'
import { Reminders } from './EventForm.jsx'
import { Icon, Round, tone, WHO } from './ui.jsx'

// Adding or changing something in Don't forget: a dated thing of some kind, or a gift idea.
export default function KeepForm({ draft, heading, onSave, onCancel }) {
  const [e, setE] = useState(draft)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(Boolean(draft.title))   // once you've chosen, a new kind doesn't change it
  const set = (change) => { setE({ ...e, ...change }); setError('') }
  const gift = e.kind === 'gift', me = session()?.who
  const other = people.find((p) => p.name.toLowerCase() === e.for.trim().toLowerCase())

  const kind = (k) => set({ kind: k, ...(touched ? {} : { remind: KINDS[k].remind, repeat: KINDS[k].repeat }) })
  function submit(ev) {
    ev.preventDefault()
    if (!e.title.trim()) return setError('Give it a name first.')
    // ticked off once and given a new day: it's waiting again
    const same = e.repeat === draft.repeat && e.date === draft.date
    onSave({ ...e, title: e.title.trim(), done: same || gift ? e.done : '', for: other ? other.name : e.for.trim(), skip: e.repeat && e.repeat === draft.repeat && e.date === draft.date ? e.skip : '', ...(gift ? { date: '', repeat: '', remind: '' } : {}) })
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
          {gift ? 'The idea' : 'What is it?'}
          <input className="input" value={e.title} onChange={(ev) => set({ title: ev.target.value })} maxLength={120} autoFocus={!draft.title} placeholder={gift ? 'The headphones she tried on' : 'Car insurance'} />
        </label>
        {gift ? (
          <label className="field">
            Who is it for?
            <input className="input" value={e.for} onChange={(ev) => set({ for: ev.target.value })} maxLength={40} list="for-whom" placeholder="Optional" />
            <datalist id="for-whom">{people.map((p) => <option key={p.name} value={p.name} />)}</datalist>
            {other && other.name !== me && <span>{other.name} won't see it in the app.</span>}
          </label>
        ) : (
          <>
            <div className="field">
              <span id="kind">Kind</span>
              <div className="row wrap" role="group" aria-labelledby="kind">
                {Object.entries(KINDS).map(([k, v]) => <button key={k} type="button" className={'chip' + (e.kind === k ? ' on' : '')} aria-pressed={e.kind === k} onClick={() => kind(k)}><Icon name={v.icon} size={16} />{v.name}</button>)}
              </div>
            </div>
            <div className="field">
              <span id="keep-for">For</span>
              <div className="row" role="group" aria-labelledby="keep-for">
                {WHO.map((w) => { const t = tone(w), on = e.who === w; return <button key={w} type="button" className="who small-who" aria-pressed={on} onClick={() => set({ who: w })} style={on ? { background: t.color, borderColor: t.color, color: '#fff' } : { color: t.ink }}>{w}</button> })}
              </div>
            </div>
            <div className="card rows">
              <label className="row"><span className="grow strong">Due</span><input type="date" className="pick" value={e.date || today()} onChange={(ev) => ev.target.value && set({ date: ev.target.value })} required /></label>
              <label className="row line"><span className="grow strong">Comes back</span>
                <select className="pick" value={e.repeat} onChange={(ev) => { setTouched(true); set({ repeat: ev.target.value }) }}>
                  <option value="">Never</option><option value="monthly">Every month</option><option value="3months">Every 3 months</option><option value="6months">Every 6 months</option><option value="yearly">Every year</option>
                </select>
              </label>
            </div>
            <Reminders value={e.remind} allDay onChange={(remind) => { setTouched(true); set({ remind }) }} />
          </>
        )}
        <label className="field">
          Note
          <textarea className="input area" value={e.note} onChange={(ev) => set({ note: ev.target.value })} maxLength={1000} rows={3} placeholder="Optional" />
        </label>
      </main>
    </form>
  )
}
