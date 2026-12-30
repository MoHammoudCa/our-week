import { useState } from 'react'
import { dateWords, remindWords, repeatWords, when } from './lib/words.js'
import { Icon, Name, Round, Sheet, tone } from './ui.jsx'

function Line({ icon, children }) {
  return <div className="row info"><Icon name={icon} />{children}</div>
}

/**
 * One event, or one day of a repeating one. `date` is the day that was tapped.
 * act(what, scope): what is 'edit', 'delete', 'again' or 'done'; scope is 'one', 'after' or 'all' for a repeating event.
 */
export default function EventPage({ e, date, act, onClose }) {
  const [asking, setAsking] = useState('')   // 'edit' or 'delete', while we ask which days are meant
  const t = tone(e.who)
  const choose = (what) => (e.repeat ? setAsking(what) : act(what, 'all'))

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
          <h1 style={{ fontSize: 30 }}>{e.title}</h1>
        </div>
        <div className="card rows">
          {e.date
            ? <Line icon="clock"><span className="col"><span className="strong">{dateWords(date || e.date, true)}{e.endDate ? ' to ' + dateWords(e.endDate, true) : ''}</span><span className="small muted">{when(e)}</span></span></Line>
            : <Line icon="mark"><span className="strong">No date yet</span></Line>}
          {e.repeat && <Line icon="repeat"><span>{repeatWords(e)}</span></Line>}
          {e.place && <Line icon="pin"><span>{e.place}</span></Line>}
          {e.date && <Line icon="bell"><span>{remindWords(e.remind)}</span></Line>}
          {e.note && <Line icon="note"><span className="pre">{e.note}</span></Line>}
        </div>
        {e.date
          ? <button type="button" className="btn" onClick={() => act('again', 'all')}><Icon name="copy" />Do this again</button>
          : <button type="button" className="btn main" onClick={() => act('done', 'all')}><Icon name="check" />{e.done ? 'Not done after all' : 'Mark as done'}</button>}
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
