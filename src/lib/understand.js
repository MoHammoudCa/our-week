// The one-line box. The trained model says what each word is; plain code turns those words into a date and a time.
// quick.js, the older set of rules, steps in when the model isn't sure.
import { build, dayless, iso, nice, parse as rules, tidy } from './quick.js'
import { mark, meaning, tokenize } from './tokens.js'
import { tag } from './tagger.js'

const NO = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
const MO = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }

// "wensday" -> "wednesday", "bukra" -> "tomorrow", "dec18" -> "dec 18"
const clean = (words) => words.map((w) => {
  const glued = w.match(/^([a-z]{3,9})(\d{1,2})$/)
  if (glued && meaning(glued[1])?.[0] === 'month') return `${meaning(glued[1])[1]} ${glued[2]}`
  const m = meaning(w)
  return m && m[0] !== 'hour' ? m[1] : w
}).join(' ').replace(/\bba3e?d\b/g, 'after')

function readDays(words, f) {
  let s = clean(words)
  let m
  const week = Object.keys(NO).join('|'), month = MO.join('|'), n = '(\\d{1,2})(?:st|nd|rd|th)?', to = '\\s*(?:-|–|to|till|until|til)\\s*(?:the )?'
  if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/)) && +m[2] <= 12) f.date = { d: +m[1], m: +m[2] - 1, y: m[3] ? +m[3] + (+m[3] < 100 ? 2000 : 0) : 0 }
  else if ((m = s.match(new RegExp(`\\b(${month}) ${n}${to}(?:(${month}) )?${n}`)))) { f.date = { d: +m[2], m: MO.indexOf(m[1]), y: 0 }; f.dateEnd = { d: +m[4], m: MO.indexOf(m[3] || m[1]) } }
  else if ((m = s.match(new RegExp(`\\b${n}(?: of)?(?: (${month}))?${to}${n}(?: of)? (${month})`)))) { f.date = { d: +m[1], m: MO.indexOf(m[2] || m[4]), y: 0 }; f.dateEnd = { d: +m[3], m: MO.indexOf(m[4]) } }
  else if ((m = s.match(new RegExp(`\\b(${month}) (?:the )?${n}`)))) f.date = { d: +m[2], m: MO.indexOf(m[1]), y: 0 }
  else if ((m = s.match(new RegExp(`\\b${n}(?: of)? (${month})\\b`)))) f.date = { d: +m[1], m: MO.indexOf(m[2]), y: 0 }
  else if ((m = s.match(new RegExp(`\\b${n}${to}${n}\\b`)))) { f.dom = +m[1]; f.domEnd = +m[2] }
  else if ((m = s.match(new RegExp(`\\b(${week})${to}(${week})\\b`)))) { f.wd = NO[m[1]]; f.wdEnd = NO[m[2]] }
  else if ((m = s.match(/\bin (\d+|an?|one|two|three|four|five|six) (day|week)s?\b/))) f.rel = (+m[1] || COUNT[m[1]]) * (m[2] === 'week' ? 7 : 1)
  else if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/)) && +m[1] >= 1 && +m[1] <= 31) f.dom = +m[1]
  else if (/\bafter tomorrow\b/.test(s)) f.rel = 2
  else if (/\btomorrow\b/.test(s)) f.rel = 1
  else if (/\btonight\b/.test(s)) { f.rel = 0; f.night = true }
  else if (/\btoday\b/.test(s)) f.rel = 0
  else if ((m = s.match(new RegExp(`\\b(next )?(${week})\\b`)))) { f.wd = NO[m[2]]; f.next = Boolean(m[1]) }
  else if (/\bnext week\b/.test(s)) f.rel = 7
  else if (/\bweekend\b/.test(s)) f.wd = 6
  else return false
  if (f.date && (f.date.d < 1 || f.date.d > 31 || f.date.m < 0)) return false
  return true
}

function readHours(words, f) {
  let s = ` ${words.join(' ')} `.replace(/(\d)(am|pm)\b/g, '$1 $2').replace(/\ba\.?m\b/g, 'am').replace(/\bp\.?m\b/g, 'pm')
  // the part of the day, said in any way
  let part = ''
  s = s.replace(/\b[a-z0-9]+\b/g, (w) => {
    if (/^\d/.test(w) && w !== '3ashiye') return w
    const m = meaning(w)
    if (w === 'am' || w === 'pm') return w
    if (w === 'leil') { part = 'pm'; return '' }
    if (m && m[0] === 'hour') { if (m[1] === 'noon') return '12 pm'; if (m[1] === 'midnight') return '0:00 am'; part = m[1]; return '' }
    if (m && m[1] === 'tonight') { part = 'pm'; if (f.rel == null) { f.rel = 0; f.night = true } return '' }
    return w
  })
  s = s.replace(/\bhalf past (\d+)/, '$1:30').replace(/\bquarter past (\d+)/, '$1:15')
    .replace(/\bquarter to (\d+)/, (_, h) => `${+h === 1 ? 12 : h - 1}:45`)
    .replace(/\b(\d+) w nos+\b/, '$1:30').replace(/\b(\d+) w rob3\b/, '$1:15').replace(/\b(\d+) ella rob3\b/, (_, h) => `${+h === 1 ? 12 : h - 1}:45`)
    .replace(/\b3al\b|\b3a\b/g, ' ')
  const all = [...s.matchAll(/(?<![\d:])(\d{1,2})(?::(\d{2}))?(?:\s*(am|pm)\b)?(?![\d:])/g)].map((m) => ({ h: +m[1], m: +(m[2] || 0), ap: m[3] || '' })).filter((t) => t.h < 24 && t.m < 60)
  if (!all.length) { if (part === 'pm') f.night = true; return Boolean(part) }
  // "7 in the evening" says PM; "11 at night" too
  if (part && !all.some((t) => t.ap)) all[all.length - 1].ap = part === 'pm' && all[all.length - 1].h === 12 ? 'am' : part
  if (/^\s*(?:till|until|til)\b/.test(s) && all.length === 1) f.end = all[0]
  else { f.start = all[0]; if (all[1]) f.end = all[1] }
  return all.length <= 2
}

function readLength(words, f) {
  const s = words.join(' ').replace(/(\d)([a-z])/g, '$1 $2')
  const half = /\band a half\b/.test(s), m = s.match(/(\d+(?:\.\d+)?|\ban?\b|\bone\b|\btwo\b|\bthree\b|\bfour\b|\bfive\b)(?: and a half)?\s*(m|h)/)
  if (/\bhalf (?:an )?hour\b/.test(s) && !half) f.dur = 30
  else if (m) f.dur = Math.round(((+m[1] || COUNT[m[1]] || 1) + (half ? 0.5 : 0)) * (m[2] === 'h' ? 60 : 1))
  return Boolean(f.dur)
}

const daysIn = (words) => [...new Set(clean(words).split(' ').map((w) => NO[w.replace(/,/g, '')]).filter((x) => x != null))]
function readRepeat(words, f) {
  const s = clean(words), days = daysIn(words)
  if (days.length) { f.repeat = 'weekly'; f.days = days }
  else if (/\bweekdays?\b|\bworkdays?\b/.test(s)) { f.repeat = 'weekly'; f.days = [1, 2, 3, 4, 5] }
  else if (/\bdaily\b|\bevery ?day\b|\beach day\b|\byom\b/.test(s)) f.repeat = 'daily'
  else if (/\bweek/.test(s)) f.repeat = 'weekly'
  else if (/\bmonth/.test(s) || /\d/.test(s)) { f.repeat = 'monthly'; const d = s.match(/\d+/); if (d && !f.dom) f.dom = +d[0] }
  else if (/\byear|\bannual/.test(s)) f.repeat = 'yearly'
  else return false
  return true
}
function readUntil(words, f) {
  const s = clean(words)
  if (/\bthis month\b/.test(s)) { f.until = { m: -1, d: 0 }; return true }
  const month = s.match(new RegExp(`\\b(${MO.join('|')})\\b`)), day = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/)
  if (month) f.until = { m: MO.indexOf(month[1]), d: day ? +day[1] : /\bmid\b/.test(s) ? 15 : 0 }
  return Boolean(month)
}

// The only words that may be left out. Anything else you typed ends up in the title or the place, whatever the model says.
const FILLER = new Set(('a an the and also add put schedule please pls plz can could you i im ill ive me my we our us he she they is are am was be been will would should shall ' +
  'have has had having got get getting gotta need needs want wants to go going for of on at in by about around like or so just only with set create make book new event note save remind reminder ' +
  'dont do not forget there theres its it this that let lets from until till now moved moves move changed becomes 3ande 3anna 3anda 3ando fi lezem baddi ana w').split(' '))
const LEAD = /^(?:at|in|@|on|to|the|3and|3al|3a)$/

const WHEN = /^(?:from|next|this|half|past|quarter|like|around|about|starts?|between|until|till|after|before|days?|weeks?|weekend|mins?|minutes?|hours?|hour|hrs?|noss?|rob3|ella|nhar|ba3e?d|leil|just|only|two|three|four|five)$/
const SURE = 0.5   // under this, the rules decide

// ---- what has only one meaning is settled before the model sees the line ----

const DAY = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?'
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MO.join('|')})[a-z]*|(?:${MO.join('|')})[a-z]*\\s+\\d{1,2}(?:st|nd|rd|th)?)`
const MANY = { two: 2, three: 3, four: 4, six: 6, twelve: 12, other: 2 }
const ERRAND = /^(?:(?:add|put|please|plz|remind|me|to|need|want)\s+)*(?:buy|get|bring|make|pay|order|send|wrap|pick|cook|find|book|call|ask|gift|gifts|present|surprise|print|fix|take|return|prepare|flowers|cake)\b/i
// what may follow "for both" or "for rimo" when it says whose it is: nothing, a day or a time
const followed = (rest) => { const w = rest.trim().toLowerCase().split(/\s+/)[0]; return !w || /^(?:\d|@|,)/.test(w) || /^(?:at|on|in|from|next|this|every|until|till)$/.test(w) || Boolean(meaning(w)) }

function settle(line, people, now) {
  let text = String(line || '').replace(/\s+/g, ' ').trim()
  const said = { who: '', repeat: '', days: null, odd: '' }
  text = text.replace(/\b(20\d\d)-(\d\d?)-(\d\d?)\b/g, (_, y, m, d) => `${+d}/${+m}/${y}`)
  // "06:00" is how a 24-hour clock writes the morning
  text = text.replace(/(?<![\d:])0([1-9]):(\d\d)(?![\d:])(?!\s*[ap]\.?m)/gi, '$1:$2 am')
  text = text.replace(new RegExp(`(?:\\bfrom\\s+)?\\b(${DATE})\\s+(?:until|till|til)\\s+(${DATE})\\b`, 'i'), '$1 to $2')
  text = text.replace(/\bin (an?|one|two|three|\d{1,3}) ?(hours?|hrs?|h|minutes?|mins?)\b/i, (all, n, unit) => {
    const t = new Date(now.getTime() + (+n || COUNT[n.toLowerCase()]) * (/^h/i.test(unit) ? 60 : 1) * 60000), same = iso(t) === iso(now)
    if (!same && iso(t) !== iso(new Date(now.getTime() + 864e5))) return all
    return `${same ? 'today' : 'tomorrow'} at ${t.getHours() % 12 || 12}:${String(t.getMinutes()).padStart(2, '0')} ${t.getHours() < 12 ? 'am' : 'pm'}`
  })
  text = text.replace(/\s*\bevery (\d{1,2}|two|three|four|six|twelve|other) (day|week|month|year)s?\b/i, (all, n, unit) => {
    const many = +n || MANY[n.toLowerCase()], u = unit.toLowerCase()
    const known = { month: { 1: 'monthly', 3: '3months', 6: '6months', 12: 'yearly' }, year: { 1: 'yearly' }, week: { 1: 'weekly' }, day: { 1: 'daily', 7: 'weekly' } }[u][many]
    if (known) said.repeat = known; else said.odd = all.trim()
    return ''
  })
  // "every mon wed fri": a list of days needs no commas
  text = text.replace(new RegExp(`\\s*\\b(?:every|each)\\s+(${DAY}(?:(?:\\s*(?:,|&|and)\\s*|\\s+)${DAY}\\b)+)`, 'i'), (all, list, at, whole) => {
    // "every tuesday and friday 9:30" after another time is two events, which the model reads
    if (/\d/.test(whole.slice(0, at))) return all
    said.repeat = 'weekly'; said.days = [...new Set(list.toLowerCase().match(new RegExp(DAY, 'g')).map((w) => NO[meaning(w)?.[1]]).filter((n) => n != null))].sort()
    return ''
  })
  // whose it is, said at the end of the title: "ali birthday for both", "dentist for rimo tuesday"
  text = text.replace(/\s*\bfor (?:both(?: of us)?|us both|us two|the two of us)\b(.*)$/i, (all, rest) => { if (!followed(rest)) return all; said.who = 'Together'; return rest })
  if (!said.who && !ERRAND.test(text)) {
    for (const p of people) for (const n of [p.name, ...(p.aka || [])]) {
      text = text.replace(new RegExp(`(\\S)\\s+for ${n}\\b(.*)$`, 'i'), (all, before, rest) => { if (said.who || !followed(rest)) return all; said.who = p.name; return before + rest })
    }
  }
  return { text: text.replace(/\s+/g, ' ').trim(), said }
}

/** Same options and same answer as parse() in quick.js, plus how: 'model' or 'rules', and odd: a repeat the app doesn't have. */
export function parse(line, o = {}) {
  const now = o.now || new Date(), { text, said } = settle(line, o.people || [], now)
  const r = read(text, { ...o, now })
  for (const i of r.items) {
    if (said.who) i.who = said.who
    if (!said.repeat) continue
    i.repeat = said.repeat
    if (!i.date) i.date = iso(now)
    i.endDate = ''
    if (said.repeat === 'weekly') {
      i.days = said.days || [new Date(i.date + 'T12:00').getDay()]
      for (let n = 0; n < 7 && !i.days.includes(new Date(i.date + 'T12:00').getDay()); n++) { const d = new Date(i.date + 'T12:00'); d.setDate(d.getDate() + 1); i.date = iso(d) }
    } else i.days = []
  }
  return { ...r, kind: r.kind === 'todo' && r.items[0]?.date ? 'event' : r.kind, bare: r.bare && !said.repeat, odd: said.odd }
}

function read(line, o) {
  const { now = new Date(), me = '', people = [], places = [], learned = {} } = o
  const old = () => ({ ...rules(line, o), how: 'rules' })
  let text = String(line || '').replace(/\s+/g, ' ').trim()
  const nameOf = (w) => (people.find((p) => [p.name, ...(p.aka || [])].some((n) => n.toLowerCase() === w)) || {}).name
  let who = me
  const head = text.match(/^([^\s:]+)\s*:\s+/)
  if (head && nameOf(head[1].toLowerCase())) { who = nameOf(head[1].toLowerCase()); text = text.slice(head[0].length) }

  // it happens once unless a line says otherwise, so these words add nothing
  text = text.replace(/\s*\b(?:only|just)\s+this\s+week\b/gi, '').replace(/\b(?:only|just)\s+(?=(?:for\s+)?(?:today|tomorrow|tonight)\b)/gi, '').trim()

  const tokens = tokenize(text)
  if (!tokens.length || tokens.length > 40) return old()
  const names = people.flatMap((p) => [p.name, ...(p.aka || [])]).map((n) => n.toLowerCase())
  const marks = mark(tokens, names, places)
  const { tags, sure } = tag(tokens, marks)
  if (sure < SURE) return old()
  tokens.forEach((t, i) => {
    const lost = (tags[i] === 'O' && !FILLER.has(t.low) && /[^\W_]|[^\x00-\x7f]/.test(t.low)) || (tags[i] === 'N' && !marks[i].name) ||
      (/^[DHL]$/.test(tags[i]) && t.low.length > 3 && !/\d/.test(t.low) && !meaning(t.low) && !WHEN.test(t.low))
    if (lost) tags[i] = tags[i - 1] === 'P' ? 'P' : 'T'
    // "3aza" is a word that starts with a number, not a time
    else if (/^[DHL]$/.test(tags[i]) && /^\d[a-z]{2,}/.test(t.low) && !/^\d+(?:st|nd|rd|th|am|pm|m|mins?|minutes?|hrs?|hours?)\b/.test(t.low) && !meaning(t.low) && !WHEN.test(t.low) && !LEAD.test(t.low)) tags[i] = 'T'
  })

  // "bring rimo flowers" is a thing to do: a name means the two of you only after "with", "and" and the like
  tokens.forEach((t, i) => { if (tags[i] === 'W' && !marks[i].name && !/^(?:with|w|w\/|m3|and|&|me|i|ana|together|both|of|us)$/.test(t.low)) tags[i] = 'T' })
  tokens.forEach((t, i) => {
    if (tags[i] === 'W' && marks[i].name && tags[i - 1] !== 'W' && tags[i + 1] !== 'W') tags[i] = 'T'
  })
  // "change the tires friday" is one too: moving something needs a "to"
  tokens.forEach((t, i) => {
    if (tags[i] === 'C' && /^(?:move|change|reschedule|push|shift|postpone|delay|bring|switch)$/.test(t.low) &&
      !tokens.some((u, k) => k > i && tags[k] !== 'T' && /^(?:to|till|until)$/.test(u.low))) tags[i] = 'T'
  })
  // "buy milk, eggs and bread": a second event needs its own day or time on both sides
  const timed = (from, step) => { for (let i = from; i >= 0 && i < tags.length && tags[i] !== 'S'; i += step) if (/[DHR]/.test(tags[i])) return true; return false }
  tags.forEach((g, i) => { if (g === 'S' && !(timed(i - 1, -1) && timed(i + 1, 1))) tags[i] = 'T' })

  // one group of words per event
  const groups = [[]]
  tokens.forEach((t, i) => { if (tags[i] === 'S') groups.push([]); else groups[groups.length - 1].push(i) })
  if (groups.some((g) => !g.length)) return old()
  const change = tags.includes('C')
  let together = false, whose = who
  const fields = []
  for (const g of groups) {
    const f = { days: [], except: [] }
    const of = (t) => g.filter((i) => tags[i] === t).map((i) => tokens[i].low)
    let fine = true
    const use = (t, fn) => { const w = of(t); if (w.length && !fn(w, f)) fine = false }
    use('D', readDays); use('H', readHours); use('L', readLength); use('R', readRepeat); use('U', readUntil)
    f.except = daysIn(of('X'))
    if (!fine) return old()   // a tag that makes no sense as a date or a time: the model misread it
    for (const i of g) {
      const n = marks[i].name && nameOf(tokens[i].low)
      if (tags[i] === 'N' && n) whose = n
    }
    const w = g.filter((i) => tags[i] === 'W')
    if (w.some((i) => tokens[i].low === 'together' || tokens[i].low === 'both' || (marks[i].name && nameOf(tokens[i].low) !== whose))) together = true
    const known = g.filter((i) => tags[i] === 'P').map((i) => marks[i].place).find(Boolean)
    // next to a place you've used, a word that isn't part of its name belongs to the title
    if (known) g.forEach((i) => { if (tags[i] === 'P' && !marks[i].place && !LEAD.test(tokens[i].low)) tags[i] = 'T' })
    const spot = g.filter((i) => tags[i] === 'P')
    // "aub alumni" and "sobheye 3and teta" are titles. A place you've never used counts only after "at" or "in".
    const inTitle = !known && spot.length > 0 && !/^(?:at|in|@)$/.test(tokens[spot[0]].low)
    if (inTitle) spot.splice(0).forEach((i) => { tags[i] = 'T' })
    while (spot.length && LEAD.test(tokens[spot[0]].low)) spot.shift()
    f.place = known || nice(spot.map((i) => tokens[i].raw).join(' '))
    // "move the gym to friday" is about the event called gym
    f.title = (change ? (t) => t.replace(/^(?:the|my|our)\s+(?=\S)/i, '') : (t) => t)(tidy(g.filter((i) => tags[i] === 'T').map((i) => tokens[i].raw).join(' ').replace(/ ,/g, ',')))
    fields.push(f)
  }
  // "nails at 4 then coffee at 6 tomorrow": the day at the end is for both
  const last = fields[fields.length - 1], dated = (f) => f.date || f.rel != null || f.wd != null || f.dom || f.repeat
  if (fields.length > 1 && !dated(fields[0]) && dated(last) && !last.repeat) {
    for (const f of fields) if (!dated(f)) Object.assign(f, { date: last.date, rel: last.rel, wd: last.wd, next: last.next, dom: last.dom, night: last.night })
  }
  if (fields.some((f) => !f.title && !f.place)) return old()

  const items = []
  for (const f of fields) items.push(build(f, items[items.length - 1], { now, learned, who: whose, together }))
  const until = (items.find((i) => i.until) || {}).until
  if (until) items.forEach((i) => { if (i.repeat && !i.until) i.until = until })
  const halves = items.length === 1 ? items[0].title.split(/\s+and\s+/i) : []
  return {
    kind: !items[0].title ? 'untitled' : items[0].date ? 'event' : 'todo',
    items, split: halves.length === 2 ? halves.map(nice) : null, change, bare: fields.every(dayless), how: 'model', sure,
  }
}
