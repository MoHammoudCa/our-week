// How dates, times and repeats are written on the screen.
import { addDays, day, today } from './events.js'
export { day }

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const WEEK = [1, 2, 3, 4, 5, 6, 0]   // Monday first
export const dayName = (n) => DAYS[n]

const parts = (time) => { const [h, m] = time.split(':').map(Number); return { h: h % 12 || 12, m: String(m).padStart(2, '0'), pm: h >= 12 } }
// "19:30" as "7:30 PM"
export function clock(time, bare) {
  const p = parts(time)
  return `${p.h}:${p.m}` + (bare ? '' : p.pm ? ' PM' : ' AM')
}
export const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
export const fromMinutes = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

// one hour is the usual length, so only other lengths show their end
export function when(e) {
  if (!e.start) return 'All day'
  if (minutes(e.end) - minutes(e.start) === 60) return clock(e.start)
  return `${clock(e.start, parts(e.start).pm === parts(e.end).pm)} to ${clock(e.end)}`
}

export function dateWords(date, long) {
  const d = day(date), now = today()
  const text = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}` + (d.getFullYear() !== day(now).getFullYear() ? ' ' + d.getFullYear() : '')
  if (long) return text
  return date === now ? 'Today' : date === addDays(now, 1) ? 'Tomorrow' : text
}
// without the weekday or the year, for tight places: "3 Jan"
export const shortDate = (date) => `${day(date).getDate()} ${MONTHS[day(date).getMonth()]}`
export const weekday = (date) => DAYS[day(date).getDay()]
export const dayNumber = (date) => day(date).getDate()

export function repeatWords(e) {
  if (!e.repeat) return ''
  const list = String(e.days?.length ? e.days : day(e.date).getDay()).split(',').map(Number)
  const on = WEEK.filter((n) => list.includes(n)).map((n) => DAYS[n])
  const how = { daily: 'Every day', weekly: on.length === 7 ? 'Every day' : 'Every ' + on.join(', '), monthly: `Every month on the ${day(e.date).getDate()}`, '3months': 'Every 3 months', '6months': 'Every 6 months', yearly: 'Every year' }[e.repeat]
  return how + (e.until ? `, until ${dateWords(e.until, true)}` : '')
}

export const REMIND = [['', 'No reminder'], ['0', 'At the time'], ['10', '10 minutes before'], ['30', '30 minutes before'], ['60', '1 hour before'], ['1440', '1 day before']]
export const remindWords = (value) => (REMIND.find(([v]) => v === String(value).split(',')[0]) || REMIND[0])[1]

// for something with a day and no hour
export const REMIND_DAY = [['', 'No reminder'], ['0', 'That morning'], ['1440', '1 day before'], ['4320', '3 days before'], ['10080', '1 week before'], ['20160', '2 weeks before'], ['43200', '1 month before']]
export function allReminders(e) {
  if (!e.remind) return 'No reminder'
  const list = e.start ? REMIND : REMIND_DAY
  return e.remind.split(',').map((v) => (list.find(([x]) => x === (e.start ? v : String(Math.floor(v / 1440) * 1440))) || [0, v + ' minutes before'])[1]).join(', and ').replace(/, and (\w)/g, (_, c) => ', and ' + c.toLowerCase())
}
// how far away a day is: "today", "in 6 days", "3 days ago"
export function away(date) {
  const n = Math.round((day(date) - day(today())) / 864e5)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n < 0) return n === -1 ? 'yesterday' : `${-n} days ago`
  return n < 21 ? `in ${n} days` : n < 70 ? `in ${Math.round(n / 7)} weeks` : `in ${Math.round(n / 30)} months`
}
export const monthWords = (month, short) => `${short ? MONTHS[month.slice(5) - 1] : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month.slice(5) - 1]} ${month.slice(0, 4)}`
