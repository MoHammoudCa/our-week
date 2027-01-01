// Don't forget: the kinds of things in it, and when each is next due.
import { addDays, day, fallsOn } from './events.js'

export const KINDS = {
  service: { name: 'Car or home service', icon: 'car', remind: '10080', repeat: '6months' },
  renewal: { name: 'Renewal', icon: 'file', remind: '20160', repeat: 'yearly' },
  subscription: { name: 'Subscription', icon: 'card', remind: '1440', repeat: 'monthly' },
  birthday: { name: 'Birthday', icon: 'cake', remind: '10080,0', repeat: 'yearly' },
  other: { name: 'Something else', icon: 'mark', remind: '1440', repeat: '' },
}

/**
 * The next day it's due, or '' when there is none left. A service or a renewal you haven't ticked off stays,
 * as overdue, for a month. A birthday or a payment simply moves on to the next one.
 */
export function nextDue(e, today) {
  if (!e.date || e.done) return ''
  if (!e.repeat) return e.date
  const back = e.kind === 'birthday' || e.kind === 'subscription' ? 0 : 30
  let d = addDays(today, -back)
  if (d < e.date) d = e.date
  if (e.repeat === 'daily' || e.repeat === 'weekly') { for (let i = 0; i < 60; i++, d = addDays(d, 1)) if (fallsOn(e, d)) return d; return '' }
  // monthly and longer: only one day of each month can match
  const no = day(e.date).getDate()
  for (let i = 0; i < 62; i++) {
    const at = new Date(day(d).getFullYear(), day(d).getMonth() + i, no, 12)
    if (at.getDate() !== no) continue
    const date = addDays(e.date, Math.round((at - day(e.date)) / 864e5))
    if (date >= d && fallsOn(e, date)) return date
  }
  return ''
}

// ticking one off: a repeating one moves on to its next day, any other is done
export const tickOff = (e, today) => (e.repeat ? { ...e, skip: [...(e.skip ? e.skip.split(',') : []), nextDue(e, today)].join(',') } : { ...e, done: e.done ? '' : String(Date.now()) })

// Somebody's birthday: "sara birthday", "bday sara", "birthday event for sara". Not "birthday lunch" or "buy a gift for her birthday".
const BDAY = /\b(?:birthday|bday|b-day)\b/i
const ABOUT = /\b(?:party|dinner|lunch|brunch|breakfast|cake|gifts?|presents?|cards?|flowers|balloons|decorations?|surprise|trip|shopping|outfit|photos?|buy|get|order|book|plan|call|pick|bring|wrap|send|before|after)\b/i

/** A birthday, whether it was added as one or only named like one, such as those from Google Calendar. A party with an hour isn't. */
export const isBirthday = (e) => e.kind === 'birthday' || (!e.kind && Boolean(e.date) && !e.start && !e.endDate && BDAY.test(e.title) && !ABOUT.test(e.title))

// What a line in the one-line box says beyond a day and a title: "karims birthday nov 22", "gift for rimo: headphones"
export function kindOf(line, item, people, me = item.who) {
  const gift = line.match(/^\s*(?:add\s+)?gift(?:\s+ideas?)?(?:\s+for\s+([\p{L}']+))?\s*[:,-]?\s+(.+)$/iu)
  if (gift && !item.date) {
    const who = people.find((p) => [p.name, ...(p.aka || [])].some((n) => n.toLowerCase() === (gift[1] || '').toLowerCase()))
    return { title: gift[2][0].toUpperCase() + gift[2].slice(1), kind: 'gift', for: who ? who.name : gift[1] ? gift[1][0].toUpperCase() + gift[1].slice(1) : '', remind: '' }
  }
  if (isBirthday(item)) {
    // "rimo birthday": the name was read as whose event it is. It belongs in the title, and the reminder goes to whoever typed it.
    const names = people.flatMap((p) => [p.name, ...(p.aka || [])].map((n) => [n.toLowerCase(), p.name]))
    const said = /^(?:birthday|bday|b-day)$/i.test(item.title) && names.find(([n]) => new RegExp(`(?<![\\w])${n}(?:['’]?s)?\\s+(?:birthday|bday|b-day)\\b`, 'i').test(line))
    return { title: said ? said[1] + "'s birthday" : item.title.replace(/^is\s+(.)/i, (_, c) => c.toUpperCase()), who: item.who === 'Together' ? item.who : me, kind: 'birthday', repeat: 'yearly', days: [], remind: KINDS.birthday.remind }
  }
  return null
}
