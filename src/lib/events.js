// What an event is, and which days it falls on.
import { iso } from './quick.js'

export const TOGETHER = 'Together'
export const day = (date) => new Date(date + 'T12:00')
export const addDays = (date, n) => { const d = day(date); d.setDate(d.getDate() + n); return iso(d) }
export const today = () => iso(new Date())
export const newId = () => crypto.randomUUID()

export function blank(who, more = {}) {
  return { id: newId(), title: '', who, date: '', endDate: '', start: '', end: '', repeat: '', days: '', until: '', skip: '', place: '', remind: '30', note: '', done: '', kind: '', for: '', went: '', ...more }
}

// an item from the one-line box, as an event ready to save
export function fromLine(item) {
  const { ampm, ...rest } = item
  return blank(item.who, { ...rest, days: item.days.join(','), remind: item.date ? '30' : '' })
}

export function fallsOn(e, date) {
  if (!e.date || date < e.date) return false
  if (!e.repeat) return date <= (e.endDate || e.date)
  if (e.until && date > e.until) return false
  if (e.skip && e.skip.split(',').includes(date)) return false
  const d = day(date), first = day(e.date)
  if (e.repeat === 'daily') return true
  if (e.repeat === 'weekly') return (e.days || String(first.getDay())).split(',').includes(String(d.getDay()))
  if (d.getDate() !== first.getDate()) return false
  const months = (d.getFullYear() - first.getFullYear()) * 12 + d.getMonth() - first.getMonth()
  return months % { monthly: 1, '3months': 3, '6months': 6, yearly: 12 }[e.repeat] === 0
}

const order = (a, b) => (a.start || '').localeCompare(b.start || '') || a.title.localeCompare(b.title)

// every day from `from` to `to`, each with its events in order: all-day ones first, then by the clock
export function days(events, from, to) {
  const out = []
  for (let date = from; date <= to; date = addDays(date, 1)) out.push({ date, events: events.filter((e) => fallsOn(e, date)).sort(order) })
  return out
}

// Changing or removing one day of a repeating event never rewrites the days before it.
export const without = (e, date) => ({ ...e, skip: [...(e.skip ? e.skip.split(',') : []), date].join(',') })
export const endBefore = (e, date) => ({ ...e, until: addDays(date, -1) })
// the same event starting on another day, as a new one
export const copyTo = (e, date, more = {}) => ({ ...e, id: newId(), date, skip: '', ...more })
