import { useState } from 'react'
import { allReminders, dateWords, repeatWords, when } from './lib/words.js'
import { KINDS, nextDue } from './lib/keep.js'
import { answered, costAt } from './lib/linking.js'
import { placeOf, useLinks } from './links.js'
import { canCancel, isOff, today } from './lib/events.js'
import { Icon, Name, Round, Sheet, tone, toneOf } from './ui.jsx'

function Line({ icon, children }) {
  return <div className="row info"><Icon name={icon} />{children}</div>
}

/**
 * One event, or one day of a repeating one. `date` is the day that was tapped.
 * act(what, scope): what is 'edit', 'delete', 'again', 'off' (cancelled, or back on) or 'done'; scope is 'one', 'after' or 'all' for a repeating event.
 */
export default function EventPage({ e, date, act, onClose }) {
  const links = useLinks()
  const place = placeOf(e), cost = links.on.cost && e.place && !e.kind ? costAt(place?.name || e.place, links) : null
  const off = isOff(e, date)
  const been = links.on.visits && !off && place && date && !e.kind && date <= today()
  const there = been && links.visits.some((v) => v.placeId === place.id && v.date === date)
  const due = e.kind && e.kind !== 'gift' ? nextDue(e, today()) : ''
  const [asking, setAsking] = useState('')   // 'edit' or 'delete', while we ask which days are meant
  const t = tone(e.who)
  const choose = (what) => (e.repeat && !e.kind ? setAsking(what) : act(what, 'all'))

  return (
    <div className="full">
      <header className="top">
        <div className="row">
          <Round icon="left" label="Back" onClick={onClose} />
          <span className="grow" />
          <Round icon="pencil" label="Change it" onClick={() => choose('edit')} />
          <Round icon="trash" label="Delete it" onClick={() => choose('delete')} />
        </div>
      </header>
      <main className="page stack">
        <div className="col" style={{ gap: 8 }}>
          <span className="tag" style={{ background: t.soft, color: t.ink, alignSelf: 'flex-start' }}>{e.who}</span>
          <h1 className={off ? 'struck' : undefined} style={{ fontSize: 30 }}>{e.title}</h1>
          {off && <p className="strong">Cancelled</p>}
          {e.kind && <p className="muted" style={e.kind === 'birthday' ? { color: toneOf(e).ink, fontWeight: 700 } : undefined}>{e.kind === 'gift' ? 'Gift idea' + (e.for ? ' for ' + e.for : '') : KINDS[e.kind]?.name}</p>}
        </div>
        <div className="card rows">
          {e.date
            ? <Line icon="clock"><span className="col"><span className="strong">{dateWords((e.kind && due) || date || e.date, true)}{e.endDate ? ' to ' + dateWords(e.endDate, true) : ''}</span>{!e.kind && <span className="small muted">{when(e)}</span>}</span></Line>
            : e.kind !== 'gift' && <Line icon="mark"><span className="strong">No date yet</span></Line>}
          {e.repeat && <Line icon="repeat"><span>{repeatWords(e)}</span></Line>}
          {e.place && <Line icon="pin"><span>{e.place}</span></Line>}
          {e.date && !off && <Line icon="bell"><span>{allReminders(e)}</span></Line>}
          {e.note && <Line icon="note"><span className="pre">{e.note}</span></Line>}
        </div>
        {place && (place.phone || place.maps) && (
          <div className="row">
            {place.maps && <a className="btn grow" href={place.maps} target="_blank" rel="noreferrer"><Icon name="pin" />Map</a>}
            {place.phone && <a className="btn grow" href={'tel:' + place.phone.replace(/[^+\d]/g, '')}><Icon name="phone" />Call</a>}
          </div>
        )}
        {cost && <p className="card small">You usually spend about ${cost.usual} here.{cost.category ? cost.left >= 0 ? ` $${cost.left} is left for ${cost.category} this month.` : ` ${cost.category} is $${-cost.left} over this month's goal.` : ''}</p>}
        {there && <p className="small muted center">This visit is logged on Our places.</p>}
        {been && !there && !answered(e, date) && (
          <div className="card">
            <p className="strong">Did you go to {place.name}?</p>
            <div className="row"><button type="button" className="btn main grow" onClick={() => act('went')}>Log the visit</button><button type="button" className="btn grow" onClick={() => act('stayed')}>We didn't go</button></div>
          </div>
        )}
        {e.kind && e.kind !== 'gift' && (due || e.done) && <button type="button" className="btn main" onClick={() => act('tick')}><Icon name="check" />{e.done ? 'Not done after all' : e.repeat ? 'Done, until next time' : 'Mark as done'}</button>}
        {e.kind && e.kind !== 'gift' ? null : e.date
          ? <button type="button" className="btn" onClick={() => act('again', 'all')}><Icon name="copy" />Do this again</button>
          : <button type="button" className="btn main" onClick={() => act('done', 'all')}><Icon name="check" />{e.done ? 'Not done after all' : e.kind === 'gift' ? 'Got it' : 'Mark as done'}</button>}
        {(off || canCancel(e, date)) && <button type="button" className="btn" onClick={() => act('off')}><Icon name={off ? 'check' : 'x'} />{off ? 'Not cancelled after all' : e.repeat ? `Cancel only ${dateWords(date, true)}` : 'Mark as cancelled'}</button>}
        <p className="small muted center">{e.by ? <>Added by <Name who={e.by} /></> : 'Not saved to the sheet yet'}</p>
      </main>

      {asking && (
        <Sheet onClose={() => setAsking('')} label={asking === 'edit' ? 'Change which days' : 'Delete which days'}>
          <div className="col" style={{ gap: 10 }}>
            <p className="strong">{asking === 'edit' ? 'Change' : 'Delete'} which?</p>
            <button type="button" className="btn" onClick={() => act(asking, 'one')}>Only {dateWords(date, true)}</button>
            <button type="button" className="btn" onClick={() => act(asking, date === e.date ? 'all' : 'after')}>{date === e.date ? 'All of them' : 'This one and the ones after'}</button>
            <button type="button" className="text-btn" onClick={() => setAsking('')}>Cancel</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
