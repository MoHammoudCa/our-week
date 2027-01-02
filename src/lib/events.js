// What an event is, and which days it falls on.
import { iso } from './quick.js'

export const TOGETHER = 'Together'
export const day = (date) => new Date(date + 'T12:00')
export const addDays = (date, n) => { const d = day(date); d.setDate(d.getDate() + n); return iso(d) }
export const today = () => iso(new Date())
export const newId = () => crypto.randomUUID()

export function blank(who, more = {}) {
  return { id: newId(), title: '', who, date: '', endDate: '', start: '', end: '', repeat: '', days: '', until: '', skip: '', place: '', remind: '30', note: '', done: '', kind: '', for: '', went: '', off: '', ...more }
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

const split = (s) => (s ? s.split(',') : [])

const order = (a, b) => (a.start || '').localeCompare(b.start || '') || a.title.localeCompare(b.title)

// every day from `from` to `to`, each with its events in order: all-day ones first, then by the clock
export function days(events, from, to) {
  const out = []
  for (let date = from; date <= to; date = addDays(date, 1)) out.push({ date, events: events.filter((e) => fallsOn(e, date)).sort(order) })
  return out
}

// Changing or removing one day of a repeating event never rewrites the days before it.
export const without = (e, date) => ({ ...e, skip: [...split(e.skip), date].join(','), off: split(e.off).filter((d) => d !== date).join(',') })
export const endBefore = (e, date) => ({ ...e, until: addDays(date, -1) })
// the same event starting on another day, as a new one
export const copyTo = (e, date, more = {}) => ({ ...e, id: newId(), date, skip: '', off: '', ...more })

// ---- Cancelled ----
// A cancelled day stays on the calendar, crossed out. In the app those days are in `off`.
export const isOff = (e, date) => Boolean(e.off) && (!e.repeat || split(e.off).includes(date))
const LONGEST = 150   // days; a longer trip has more days than fit in the sheet's Skip
export const canCancel = (e, date) => !e.kind && Boolean(date) && fallsOn(e, date) && (!e.endDate || addDays(e.date, LONGEST) > e.endDate)
export function setOff(e, date, on) {
  if (!e.repeat) return { ...e, off: on ? e.date : '' }
  const rest = split(e.off).filter((d) => d !== date)
  return { ...e, off: (on ? [...rest, date] : rest).join(',') }
}

// The sheet has no column for it. There a cancelled day is one that is skipped and also answered "didn't go" (n in Went),
// so its script, and the widgets that read the sheet, leave it out by themselves. Skip only goes with a repeat, so
// something that happens once is kept as a daily one with all of its days skipped.
export function toSheet({ off, ...e }) {
  const days = e.repeat ? split(off) : []
  let out = e
  if (off && !e.repeat && e.date) {
    for (let d = e.date; d <= (e.endDate || e.date); d = addDays(d, 1)) days.push(d)
    out = { ...e, repeat: 'daily', until: e.endDate || e.date, endDate: '' }
  }
  if (!days.length && !e.skip) return out
  const skip = [...new Set([...split(e.skip), ...days])]
  // a day that was deleted can't also be one that was cancelled
  const went = split(e.went).filter((w) => !(skip.includes(w.slice(0, 10)) && w.endsWith('n')))
  return { ...out, skip: skip.join(','), went: [...went, ...days.map((d) => d + 'n')].slice(-160).join(',') }
}
export function fromSheet(e) {
  const no = new Set(split(e.went).filter((w) => w.endsWith('n')).map((w) => w.slice(0, 10)))
  const days = e.kind || !e.repeat ? [] : split(e.skip).filter((d) => no.has(d))
  if (!days.length) return { ...e, off: '' }
  const went = split(e.went).filter((w) => !(w.endsWith('n') && days.includes(w.slice(0, 10)))).join(',')
  const once = e.repeat === 'daily' && e.until && (e.until === e.date || !e.start) && days.length === Math.round((day(e.until) - day(e.date)) / 864e5) + 1
  if (once) return { ...e, repeat: '', until: '', skip: '', endDate: e.until === e.date ? '' : e.until, went, off: e.date }
  return { ...e, skip: split(e.skip).filter((d) => !days.includes(d)).join(','), went, off: days.join(',') }
}
