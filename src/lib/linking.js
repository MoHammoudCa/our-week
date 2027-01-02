// What the links to Our places and Money work out, apart from talking to them, so it can be tested on its own.
import { addDays, day, fallsOn, isOff, TOGETHER } from './events.js'

const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '')
// the same place whatever the spaces, capitals and punctuation, or the start of a name when only one begins like that
export function matchPlace(name, places) {
  const k = squash(name)
  if (!k) return null
  const same = places.find((p) => squash(p.name) === k)
  if (same) return same
  const starts = k.length >= 4 ? places.filter((p) => squash(p.name).startsWith(k)) : []
  return starts.length === 1 ? starts[0] : null
}

// the id is made from the event, so logging it twice changes nothing
export function visitFor(e, date, place, who) {
  return { id: 'w-' + e.id + (e.repeat ? '-' + date : ''), placeId: place.id, date, withWho: e.who === TOGETHER ? 'together' : 'solo', note: '', createdBy: who }
}

export const answered = (e, date) => (e.went || '').split(',').some((w) => w.slice(0, 10) === date)
export const answer = (e, date, went) => ({ ...e, went: [...(e.went ? e.went.split(',') : []), date + (went ? 'y' : 'n')].slice(-120).join(',') })

// "Did you go?": things you did together at a known place in the last week, not answered yet and not logged by Money or by hand
export function toAsk(events, links, today, now) {
  const out = []
  for (let i = 0; i <= 7; i++) {
    const date = addDays(today, -i)
    for (const e of events) {
      if (e.who !== TOGETHER || !e.place || e.kind || !fallsOn(e, date) || isOff(e, date) || answered(e, date) || (i === 0 && (!e.start || e.end > now))) continue
      const place = matchPlace(e.place, links.places)
      if (place && !links.visits.some((v) => v.placeId === place.id && v.date === date)) out.push({ e, date, place })
    }
  }
  return out
}

const monthOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const middle = (list) => { const s = [...list].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2 }

/** From Money: monthly payments, what you usually spend at each place, and what is left this month in its category. */
export function moneyFacts(data, now = new Date()) {
  const cats = Object.fromEntries(data.categories.map((c) => [c.id, c])), month = monthOf(now)
  const spent = data.entries.filter((t) => t.type === 'expense')
  const subs = (data.settings.recurring || []).filter((r) => r.type === 'expense' && !r.stopped)
    .map((r) => ({ id: r.id, title: r.place || r.note || cats[r.categoryId]?.name || 'Monthly payment', day: Number(r.day), amount: Number(r.amount) }))
  // a month without goals of its own uses the last earlier month that has some, as Money does
  const months = Object.keys(data.goals).filter((m) => m <= month && Object.keys(data.goals[m]).length).sort()
  const goals = months.length ? data.goals[months[months.length - 1]] : {}
  const left = {}
  for (const [id, goal] of Object.entries(goals)) {
    const group = cats[id] && !cats[id].parentId
    const used = spent.filter((t) => t.month === month && (group ? cats[t.categoryId]?.parentId === id : t.categoryId === id)).reduce((a, t) => a + t.amount, 0)
    left[id] = { name: cats[id]?.name || id, left: Math.round(goal - used) }
  }
  const at = {}
  for (const t of [...spent].sort((a, b) => b.date.localeCompare(a.date))) if (t.place) (at[squash(t.place)] ||= []).push(t)
  const usual = {}
  for (const [k, list] of Object.entries(at)) {
    const cat = list[0].categoryId
    usual[k] = { usual: Math.round(middle(list.slice(0, 6).map((t) => t.amount))), times: list.length, cat: left[cat] ? cat : cats[cat]?.parentId || '' }
  }
  return { subs, usual, left }
}

export function costAt(name, links) {
  const u = links.usual[squash(name)]
  return u ? { ...u, ...(links.left[u.cat] && { category: links.left[u.cat].name, left: links.left[u.cat].left }) } : null
}

// the next day a monthly payment falls on; the 31st becomes the last day of a shorter month
export function nextPayment(dayNo, today) {
  const d = day(today)
  for (let i = 0; i < 2; i++) {
    const last = new Date(d.getFullYear(), d.getMonth() + i + 1, 0, 12).getDate()
    const date = `${monthOf(new Date(d.getFullYear(), d.getMonth() + i, 1, 12))}-${String(Math.min(dayNo, last)).padStart(2, '0')}`
    if (date >= today) return date
  }
  return today
}
