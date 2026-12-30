import { addDays, day, days, today } from './lib/events.js'
import { dateWords } from './lib/words.js'
import { Row } from './Calendar.jsx'
import { Due, dueList } from './Keep.jsx'
import { useLinks } from './links.js'
import { Back } from './ui.jsx'

// The page the morning notification opens: today, tomorrow, and what is due this week.
export default function Brief({ events, me, open, add, goTodo, onClose }) {
  const links = useLinks(), now = today()
  const two = days(events.filter((e) => !e.kind), now, addDays(now, 1))
  const soon = dueList(events, links).filter((x) => day(x.date) - day(now) <= 7 * 864e5 && (!x.e || x.e.who === me || x.e.who === 'Together'))
  // on Saturdays, a line about what has no date yet, so the list isn't forgotten and doesn't nag every day
  const waiting = day(now).getDay() === 6 ? events.filter((e) => !e.date && !e.kind && !e.done) : []
  const hour = new Date().getHours()
  return (
    <div className="full">
      <Back title={hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'} onClose={onClose} />
      <main className="page stack">
        <p className="muted" style={{ padding: '0 4px' }}>{dateWords(now, true)}</p>
        {two.map((d) => (
          <div key={d.date} className="stack">
            <h2>{dateWords(d.date)}</h2>
            <div className="card" style={{ gap: 6 }}>{d.events.map((e) => <Row key={e.id} e={e} date={d.date} open={open} />)}{!d.events.length && <p className="muted free">Nothing planned</p>}</div>
          </div>
        ))}
        {(soon.length > 0 || waiting.length > 0) && (
          <>
            <h2>Don't forget</h2>
            <div className="card rows">
              {soon.map((x, i) => <Due key={x.e ? x.e.id : 'm' + x.sub.id} x={x} open={open} first={!i} />)}
              {waiting.length > 0 && <button type="button" className={'row due' + (soon.length ? ' line' : '')} onClick={goTodo}><span className="col grow"><span className="title">{waiting.length} {waiting.length === 1 ? 'thing' : 'things'} with no date yet</span><span className="small muted">{waiting[0].title}{waiting.length > 1 ? ` and ${waiting.length - 1} more` : ''}</span></span><span className="small strong teal">See them</span></button>}
            </div>
          </>
        )}
        <button type="button" className="text-btn" onClick={add}>Anything missing?</button>
      </main>
    </div>
  )
}
