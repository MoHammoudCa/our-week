// Reads one typed line, like "dinner fri 8 with rimo", into an event.
// Plain rules, no AI. They come from lines the two of you really typed: see tests/quick.test.mjs.
// Since the trained model was added (understand.js), these rules step in only when it isn't sure. The date sums here are used by both.

const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
// noon, so adding days never trips over a clock change
const at = (d, n = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)

const D = '(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)'
const M = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const LIST = `${D}(?:\\s*(?:,|&|and)\\s*${D})*`
// the small words in front of a day or a time: "for tomorrow at like 11"
const P = '(?:\\b(?:at|on|in|for|to|by|from|starts?|around|about|like)\\s+)*'
const EDGE = '(?<![\\w:./-])'
const T = '(\\d{1,2})(?::(\\d{2}))?(?:\\s*(am|pm)\\b)?(?![\\w:])'

const DAYNO = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const dayNo = (w) => DAYNO[w.slice(0, 3)]
const monthNo = (w) => MONTHS.indexOf(w.slice(0, 3))
const daysIn = (text) => [...new Set((text.match(new RegExp(D, 'g')) || []).map(dayNo))]
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A bare 8 or 9 is the only hour that went both ways in the real lines, so the title decides it.
const MORNING = /\b(sobhey+e?h?|breakfast|stand ?up|class|lecture|exam|quiz|final|office|dentist|doctor|school|uni|work|meeting|errands?)\b/
const NIGHT = /\b(dinner|movie|cinema|sahra|volley(?:ball)?|football|party|date|majl[ei]s|a3de)\b/
// "daily" meant workdays when it was said about one of these
const WORK = /\b(stand ?up|meeting|one on one|class|lecture|work|office)\b/
const CAPS = /\b(aub|id|db|ml|cpp)\b/gi

// Two spellings of one word give the same key: khayata and khayyata, sobheyye and sobheye.
export const key = (title) => String(title).toLowerCase().split(/[^a-z0-9\u0600-\u06ff]+/)
  .map((w) => w.replace(/(.)\1+/g, '$1').replace(/(?:eh|e|a)$/, '')).filter(Boolean).join(' ')

export function tidy(text) {
  let t = text.replace(/\s+/g, ' ').trim(), before
  do {
    before = t
    t = t.replace(/^(?:and|at|on|in|for|to|from|[-,&])\s+/i, '').replace(/\s+(?:and|at|on|in|for|to|from|is|starts?|[-,&])$/i, '').replace(/^[-,&]$/, '')
  } while (t !== before)
  return t
}
export const nice = (title) => (title ? title[0].toUpperCase() + title.slice(1) : '').replace(CAPS, (w) => w.toUpperCase())

// pulls the day, the time and the rest out of one piece of the line
function read(orig, places) {
  const low = orig.toLowerCase()
  let s = low
  const f = { days: [], except: [] }
  // each rule blanks what it understood, so what is left at the end is the title
  const eat = (re, fn) => {
    s = s.replace(re, (...a) => {
      const kept = fn(a)
      return kept === false ? a[0] : typeof kept === 'string' ? kept : ' '.repeat(a[0].length)
    })
  }
  const hasDay = () => f.date || f.rel != null || f.wd != null || f.dom || (f.repeat === 'weekly' && f.days.length > 0)
  const time = (a, i) => ({ h: +a[i], m: +(a[i + 1] || 0), ap: a[i + 2] || '' })
  const take = (t) => {
    if (t.h > 23 || t.m > 59) return false
    if (!f.start) f.start = t
    else if (!f.end) f.end = t
    else return false
  }

  for (const p of places) {
    for (const name of [p.name, ...(p.aka || [])]) {
      eat(new RegExp(`${P}(?<!\\w)${esc(name.toLowerCase())}(?!\\w)`), () => { if (f.place) return false; f.place = p.name })
    }
  }

  // how often
  eat(new RegExp(`\\bexcept\\s+(${LIST})\\b`), (a) => { f.except = daysIn(a[1]) })
  eat(new RegExp(`\\bevery\\s+(${LIST})\\b`), (a) => { f.repeat = 'weekly'; f.days = daysIn(a[1]) })
  eat(/\b(?:every\s*day|daily|each day)\b/, () => { f.repeat = 'daily' })
  eat(/\b(?:every\s+(?:weekday|workday)|weekdays|workdays)\b/, () => { f.repeat = 'weekly'; f.days = [1, 2, 3, 4, 5] })
  eat(/\b(?:every\s+week|weekly)\b/, () => { f.repeat = 'weekly' })
  eat(/\b(?:every\s+month|monthly)\b/, () => { f.repeat = 'monthly' })
  eat(/\b(?:every\s+year|yearly|annually)\b/, () => { f.repeat = 'yearly' })
  eat(new RegExp(`${P}\\b(${D}(?:\\s*(?:,|&|and)\\s*${D})+)\\b`), (a) => { f.repeat = 'weekly'; f.days = daysIn(a[1]) })

  // until when
  const till = '\\b(?:from\\s+(?:now|today)\\s+)?(?:until|till|til|through)\\s+'
  eat(new RegExp(`${till}(mid[\\s-]+)?(${M})(?![a-z])(?:\\s*(\\d{1,2})\\b)?`), (a) => { f.until = { m: monthNo(a[2]), d: a[3] ? +a[3] : a[1] ? 15 : 0 } })
  eat(new RegExp(`${till}(\\d{1,2})\\s+(${M})\\b`), (a) => { f.until = { m: monthNo(a[2]), d: +a[1] } })
  eat(/(?:\b(?:of|for|during|in)\s+)?\bthis\s+month\b/, () => { f.until = { m: -1, d: 0 } })

  // "2 nov", "dec 20", "dec18", "24 october". With a number on both sides, the one that can't be an hour is the day.
  eat(new RegExp(`${P}(?:\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?\\b(${M})(?![a-z])(?:\\s*(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?!\\s*(?:am|pm|mins?|hrs?|hours?)\\b))?(?:,?\\s+(20\\d\\d)\\b)?`), (a) => {
    const [all, before, month, after, year] = a
    if (!before && !after) return false
    const from = all.indexOf(month, before ? all.indexOf(before) + before.length : 0), to = from + month.length
    const useAfter = after && (!before || +after > 12)
    f.date = { d: +(useAfter ? after : before), m: monthNo(month), y: +(year || 0) }
    if (before && after) return useAfter ? all.slice(0, from) + ' '.repeat(all.length - from) : ' '.repeat(to) + all.slice(to)
  })
  if (!f.date) {
    eat(new RegExp(`${P}(?<![\\w/])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\w/])`), (a) => {
      if (+a[2] > 12 || +a[1] > 31) return false
      f.date = { d: +a[1], m: +a[2] - 1, y: a[3] ? (+a[3] < 100 ? 2000 + +a[3] : +a[3]) : 0 }
    })
  }
  if (!hasDay()) eat(new RegExp(`${P}\\bday after (?:tomorrow|tmrw)\\b`), () => { f.rel = 2 })
  if (!hasDay()) eat(new RegExp(`${P}\\b(?:tomorrow|tomorow|tommorow|tmrw|tmw)\\b`), () => { f.rel = 1 })
  if (!hasDay()) eat(new RegExp(`${P}\\b(today|tonight)\\b`), (a) => { f.rel = 0; f.night = a[1] === 'tonight' })
  if (!hasDay()) eat(new RegExp(`${P}\\bnext\\s+(${D})\\b`), (a) => { f.wd = dayNo(a[1]); f.next = true })
  if (!hasDay()) eat(new RegExp(`${P}\\b(?:this\\s+)?(${D})\\b`), (a) => { f.wd = dayNo(a[1]) })
  // "21-22" in a line with no other day is two dates, not two hours
  if (!hasDay()) {
    eat(new RegExp(`${EDGE}(\\d{1,2})\\s*-\\s*(\\d{1,2})(?![\\w:./-])`), (a) => {
      if (!(+a[1] > 12 && +a[2] > +a[1] && +a[2] <= 31)) return false
      f.dom = +a[1]; f.domEnd = +a[2]
    })
  }
  if (!hasDay()) eat(new RegExp(`${P}\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b`), (a) => { f.dom = +a[1] })
  if (!hasDay()) {
    eat(/\b(?:on|in)\s+(?:the\s+)?(\d{1,2})\b(?!\s*(?::|(?:am|pm|mins?|minutes?|hrs?|hours?|days?|weeks?)\b))/, (a) => {
      if (+a[1] < 1 || +a[1] > 31) return false
      f.dom = +a[1]
    })
  }

  // the time
  eat(new RegExp(`${P}\\b(noon|midday|midnight)\\b`), (a) => { f.start = a[1] === 'midnight' ? { h: 0, m: 0, ap: 'am' } : { h: 12, m: 0, ap: 'pm' } })
  eat(new RegExp(`(?:\\bfor\\s+)?${EDGE}(\\d+(?:\\.\\d+)?)\\s*(mins?|minutes?|hrs?|hours?)\\b`), (a) => { f.dur = Math.round(+a[1] * (a[2][0] === 'm' ? 1 : 60)) })
  eat(/(?:\bfor\s+)?\b(?:half an hour|half hour)\b/, () => { f.dur = 30 })
  eat(/(?:\bfor\s+)?\ban hour\b/, () => { f.dur = 60 })
  eat(new RegExp(`${P}${EDGE}${T}\\s*(?:-|–|to|till|til|until)\\s*${T}`), (a) => {
    if (f.start || +a[1] > 23 || +a[4] > 23) return false
    f.start = time(a, 1); f.end = time(a, 4)
  })
  eat(new RegExp(`\\b(?:till|til|until)\\s+${T}`), (a) => { if (f.end) return false; f.end = time(a, 1) })
  eat(new RegExp(`(?:\\b(?:at|around|about|like|from|starts?)\\s+)+${T}`, 'g'), (a) => take(time(a, 1)))
  eat(new RegExp(`${EDGE}(\\d{1,2}):(\\d{2})(?:\\s*(am|pm)\\b)?(?![\\w:])`, 'g'), (a) => take(time(a, 1)))
  eat(new RegExp(`${EDGE}(\\d{1,2})()\\s*(am|pm)\\b`, 'g'), (a) => take(time(a, 1)))
  // a number alone: 13 to 31 can only be a day of the month, 1 to 12 is an hour
  eat(new RegExp(`${EDGE}(\\d{1,2})(?![\\w:./-])`, 'g'), (a) => {
    const n = +a[1]
    if (n >= 13 && n <= 31 && !hasDay()) { f.dom = n; return }
    if (n >= 1 && n <= 12 && !f.start) { f.start = { h: n, m: 0, ap: '' }; return }
    return false
  })

  let title = ''
  for (let i = 0; i < orig.length; i++) title += s[i] === ' ' && low[i] !== ' ' ? ' ' : orig[i]
  f.title = tidy(title)
  return f
}

// a typed hour as minutes after midnight, and how we know: said, learned from last time, or guessed
function clock(t, title, learned) {
  const min = (t.h % 12) * 60 + t.m
  if (t.ap) return { min: min + (t.ap === 'pm' ? 720 : 0), how: 'said' }
  if (t.h === 0 || t.h > 12) return { min: t.h * 60 + t.m, how: 'said' }
  if (t.h === 12) return { min: 720 + t.m, how: 'guess' }
  const known = learned[key(title)]
  if (known) return { min: min + (known === 'pm' ? 720 : 0), how: 'learned' }
  const words = title.toLowerCase()
  const pm = min < 480 ? true : min <= 540 ? !MORNING.test(words) : NIGHT.test(words)
  return { min: min + (pm ? 720 : 0), how: 'guess' }
}

export function build(f, prev, o) {
  const today = at(o.now), nowMin = o.now.getHours() * 60 + o.now.getMinutes()
  const title = f.title || f.place || (prev ? prev.title : '')
  const words = title.toLowerCase()

  let repeat = f.repeat || '', days = f.days.slice()
  // "every tuesday 2-5 and friday 9:30-12:30": the second half repeats too
  if (prev && !repeat && prev.repeat === 'weekly' && f.wd != null) { repeat = 'weekly'; days = [f.wd] }
  if (repeat === 'daily' && (f.except.length || WORK.test(words))) {
    repeat = 'weekly'
    days = (WORK.test(words) ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6])
  }
  days = days.filter((d) => !f.except.includes(d))

  let start = null, end = null, how = ''
  if (f.start) {
    const c = clock(f.start, title, o.learned)
    start = c.min; how = c.how
    if (f.night && how !== 'said' && start < 720) start += 720
    // typed for today with the morning already gone: it's the evening one
    const forToday = f.rel === 0 || !(f.date || f.rel != null || f.wd != null || f.dom || repeat || (prev && prev.date))
    if (how === 'guess' && forToday && start < 720 && start <= nowMin && start + 720 > nowMin) start += 720
    if (f.end) {
      const twelve = (f.end.h % 12) * 60 + f.end.m
      if (f.end.ap || f.end.h > 12) {
        end = clock(f.end, '', {}).min
        if (how !== 'said') {   // "9 to 11 pm": the start is the latest reading that still comes first
          const same = (f.start.h % 12) * 60 + f.start.m
          start = [same + 720, same].find((x) => x < end) ?? start
          how = 'said'
        }
      } else end = [twelve, twelve + 720].find((x) => x > start) ?? 1439
    } else end = start + (f.dur || 60)
    start = Math.min(start, 1438)   // 11:59 PM would leave no room for an end
    // "10 pm to 2 am" runs past midnight, and an event belongs to one day: it stops at the end of it
    if (end <= start) end = f.end && end < 720 ? 1439 : start + 60
    end = Math.min(end, 1439)
  }

  const dayOfMonth = (n) => {
    let d = new Date(today.getFullYear(), today.getMonth(), n, 12)
    for (let i = 1; (d.getDate() !== n || d < today) && i < 13; i++) d = new Date(today.getFullYear(), today.getMonth() + i, n, 12)
    return d
  }
  const gone = start != null && start <= nowMin   // that hour has passed today
  let date = null, endDate = null
  if (f.date) {
    const y = f.date.y || today.getFullYear()
    date = new Date(y, f.date.m, f.date.d, 12)
    if (!f.date.y && date < today) date = new Date(y + 1, f.date.m, f.date.d, 12)
    if (f.dateEnd) {
      endDate = new Date(date.getFullYear(), f.dateEnd.m, f.dateEnd.d, 12)
      if (endDate < date) endDate.setFullYear(endDate.getFullYear() + 1)
    }
  } else if (f.rel != null) date = at(today, f.rel)
  else if (f.wd != null && f.next) {
    // "next friday" is the Friday of next week, counting weeks from Monday
    const monday = at(today, (8 - today.getDay()) % 7 || 7)
    date = at(monday, (f.wd + 6) % 7)
  } else if (f.wd != null) {
    const gap = (f.wd - today.getDay() + 7) % 7
    date = at(today, gap === 0 && gone ? 7 : gap)
    if (f.wdEnd != null) endDate = at(date, (f.wdEnd - f.wd + 7) % 7)
  } else if (f.dom) {
    date = dayOfMonth(f.dom)
    if (f.domEnd) endDate = at(date, f.domEnd - f.dom)
  } else if (prev && prev.date) date = new Date(prev.date + 'T12:00')
  else if (repeat === 'weekly' && days.length) {
    for (let i = gone && days.includes(today.getDay()) ? 1 : 0; i < 8 && !date; i++) if (days.includes(at(today, i).getDay())) date = at(today, i)
  } else if (repeat || start != null) date = at(today, gone ? 1 : 0)

  if (repeat === 'weekly' && !days.length && date) days = [date.getDay()]

  let until = ''
  if (f.until && repeat) {
    const last = (y, m) => new Date(y, m + 1, 0, 12)
    const m = f.until.m < 0 ? today.getMonth() : f.until.m
    const on = (y) => (f.until.d ? new Date(y, m, f.until.d, 12) : last(y, m))
    until = iso(on(today.getFullYear()) < today ? on(today.getFullYear() + 1) : on(today.getFullYear()))
  }

  const together = o.together || /^(?:dinner )?date(?: night)?$/.test(words)
  return {
    title: nice(title), who: together ? 'Together' : o.who,
    date: date ? iso(date) : '', endDate: endDate ? iso(endDate) : '',
    start: start == null ? '' : hhmm(start), end: start == null ? '' : hhmm(end),
    repeat, days: repeat === 'weekly' ? days.sort() : [], until, place: f.place || '',
    ampm: start == null ? '' : how,
  }
}

// no day was typed, so the day is only a guess: a day tapped in the calendar wins over it
export const dayless = (f) => !(f.date || f.rel != null || f.wd != null || f.dom || f.repeat)

/**
 * line: what was typed. Options: now, me (who is typing), people [{name, aka}], places [{name, aka}],
 * learned {title key: 'am' | 'pm'} from the times this person picked before.
 * Returns kind: 'event', 'todo' (no day yet), 'untitled' or 'empty', with one or two items.
 */
export function parse(line, { now = new Date(), me = '', people = [], places = [], learned = {} } = {}) {
  let text = String(line || '').replace(/\s+/g, ' ').trim()
  const nameOf = (word) => (people.find((p) => [p.name, ...(p.aka || [])].some((n) => n.toLowerCase() === word.toLowerCase())) || {}).name
  const names = people.flatMap((p) => [p.name, ...(p.aka || [])]).sort((a, b) => b.length - a.length).map(esc).join('|') || '\\0'

  // "Rim: gym at 6" says whose it is
  let who = me
  const head = text.match(/^([^\s:]+)\s*:\s+/)
  if (head && nameOf(head[1])) { who = nameOf(head[1]); text = text.slice(head[0].length) }

  text = text.replace(/^(?:(?:and|also|please|plz)\s+)+/i, '').replace(/^(?:add|put|schedule)\s+/i, '')
  // "move id to tomorrow" is about an event that exists. The box still reads where it should go.
  let change = false
  if (/^(?:change|move|reschedule)\s+/i.test(text)) { change = true; text = text.replace(/^\S+\s+/, '') }
  if (/\bbecomes\b/i.test(text)) { change = true; text = text.replace(/\s*\bbecomes\b\s*/i, ' ') }
  if (change) text = text.replace(new RegExp(`\\bfrom\\s+(?:${D}|today|tomorrow)\\s+to\\s+(?=${D}|today|tomorrow)`, 'i'), '')

  let together = false
  text = text.replace(new RegExp(`\\s*\\b(?:with|m3)\\s+(${names})\\b`, 'gi'), (all, name) => {
    if (nameOf(name) === who) return all
    together = true
    return ''
  })
  text = text.replace(/\s*\btogether\b/i, () => { together = true; return '' })
  text = text.replace(/\s*\bor so\b/gi, '').replace(/\s*\b(?:only|just)\s+this\s+week\b/gi, '').replace(/\b(?:only|just)\s+(?=(?:for\s+)?(?:today|tomorrow|tonight)\b)/gi, '').trim()
  if (!text) return { kind: 'empty', items: [], split: null, change }

  const sorted = [...places].sort((a, b) => b.name.length - a.name.length)
  // "tues and thurs" is one list of days, not two events
  const parts = text.replace(new RegExp(`\\b(${D})\\s+and\\s+(?=${D}\\b)`, 'gi'), '$1 & ').split(/\s+and\s+/i)
  // an "and" starts a second event only when each side has its own time. Otherwise it's part of the title.
  const groups = []
  parts.forEach((part) => {
    const timed = Boolean(read(part, sorted).start), last = groups[groups.length - 1]
    if (!last) groups.push({ text: part, timed })
    else if (timed && last.timed) groups.push({ text: part, timed })
    else { last.text += ' and ' + part; last.timed = last.timed || timed }
  })

  const items = [], fields = groups.map((g) => read(g.text, sorted))
  for (const f of fields) items.push(build(f, items[items.length - 1], { now, learned, who, together }))
  const until = (items.find((i) => i.until) || {}).until
  if (until) items.forEach((i) => { if (i.repeat && !i.until) i.until = until })

  const first = items[0]
  const halves = items.length === 1 ? first.title.split(/\s+and\s+/i) : []
  return {
    kind: !first.title ? 'untitled' : first.date ? 'event' : 'todo',
    items,
    // "khayata and laundry" may be two things at the same time: offered, never assumed
    split: halves.length === 2 ? halves.map(nice) : null,
    change,
    bare: fields.every(dayless),
  }
}
