import { useState } from 'react'
import { Icon, Name, Round } from './ui.jsx'

const added = (e) => (e.added ? new Date(e.added).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'just now')

// Don't forget, so far: the things with no date yet. The dated kinds come in a later stage.
export default function Todos({ events, add, open, tick, setDate }) {
  const [showDone, setShowDone] = useState(false)
  const all = events.filter((e) => !e.date).sort((a, b) => (a.added || Infinity) - (b.added || Infinity))
  const waiting = all.filter((e) => !e.done), done = all.filter((e) => e.done)

  const item = (e, i) => (
    <div key={e.id} className={'row todo' + (i ? ' line' : '')}>
      <button type="button" className="tick" role="checkbox" aria-checked={Boolean(e.done)} aria-label={`${e.title}, done`} onClick={() => tick(e)}>
        <span className={e.done ? 'on' : ''}>{e.done && <Icon name="check" size={14} />}</span>
      </button>
      <button type="button" className="col grow plain" onClick={() => open(e)}>
        <span className={'title' + (e.done ? ' struck' : '')}>{e.title}</span>
        <span className="small muted"><Name who={e.who} /> · added {added(e)}</span>
      </button>
      {!e.done && <button type="button" className="text-btn teal" onClick={() => setDate(e)}>Set a date</button>}
    </div>
  )

  return (
    <>
      <header className="top">
        <div className="row"><h1 className="grow">Don't forget</h1><Round icon="plus" label="Add something" main onClick={add} /></div>
      </header>
      <main className="page stack">
        <h2>No date yet</h2>
        {waiting.length
          ? <div className="card rows">{waiting.map(item)}</div>
          : <div className="card"><p className="muted">Nothing waiting. A line with no day, like "fix the car mirror", lands here.</p></div>}
        <p className="small muted" style={{ padding: '0 4px' }}>Nothing here sends a notification. Give one a date and it moves to the calendar.</p>
        {done.length > 0 && (
          <>
            <button type="button" className="text-btn left" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><Icon name="check" size={16} /> {done.length} done</button>
            {showDone && <div className="card rows">{done.map(item)}</div>}
          </>
        )}
      </main>
    </>
  )
}
