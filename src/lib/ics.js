// Calendar files (.ics): reading one from Google Calendar once, and writing one as a backup.
import { addDays, blank, day } from './events.js'

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const pad = (n) => String(n).padStart(2, '0')

// the same text always gives the same id, so reading a file twice changes nothing
function idOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (const c of text) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 'g-' + (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

function wall(ms, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
const utcOf = (w) => Date.parse(`${w.date}T${w.time}:00Z`)

// the moment at which a clock in that zone shows this day and hour
function instant(w, zone) {
  let at = utcOf(w)
  for (let i = 0; i < 3; i++) at += utcOf(w) - utcOf(wall(at, zone))
  return at
}

// a date or a moment in the file, as the day and hour in our own time zone
function moment(prop, zone) {
  const m = prop.value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/)
  if (!m) return null
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (!m[4]) return { date, time: '' }
  const said = { date, time: `${m[4]}:${m[5]}` }
  const from = m[6] ? 'UTC' : prop.params.TZID
  if (!from || from === zone) return said
  try {
    return wall(from === 'UTC' ? utcOf(said) : instant(said, from), zone)
  } catch { return said }   // a time zone name this phone doesn't know
}

function lines(text) {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).map((line) => {
    const m = line.match(/^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/)
    if (!m) return null
    const params = {}
    for (const [, k, v] of m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)) params[k.toUpperCase()] = v.replace(/"/g, '')
    return { name: m[1].toUpperCase(), params, value: m[3] }
  }).filter(Boolean)
}
const plain = (v = '') => v.replace(/<br\s*\/?>/gi, '\n').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').replace(/<[^>]+>/g, '').trim()

// a repeat rule in our own words, or { odd: true } for one the app doesn't have
function rule(text, first, zone) {
  const r = Object.fromEntries(text.split(';').map((x) => x.split('=')))
  const every = Number(r.INTERVAL || 1)
  let repeat = '', days = ''
  if (r.BYSETPOS || r.BYYEARDAY || r.BYWEEKNO) return { odd: true }
  if (r.FREQ === 'DAILY' && every === 1 && !r.BYDAY) repeat = 'daily'
  else if ((r.FREQ === 'WEEKLY' && every === 1) || (r.FREQ === 'DAILY' && every === 1)) {
    const list = (r.BYDAY || '').split(',').filter(Boolean).map((d) => DAYS.indexOf(d))
    if (list.includes(-1)) return { odd: true }
    repeat = 'weekly'
    days = (list.length ? list : [day(first).getDay()]).sort().join(',')
  } else if (r.FREQ === 'MONTHLY' && !r.BYDAY && !(r.BYMONTHDAY && Number(r.BYMONTHDAY) !== day(first).getDate())) repeat = { 1: 'monthly', 3: '3months', 6: '6months', 12: 'yearly' }[every]
  else if (r.FREQ === 'YEARLY' && every === 1 && !r.BYDAY) repeat = 'yearly'
  if (!repeat) return { odd: true }
  let until = ''
  if (r.UNTIL) until = moment({ value: r.UNTIL, params: {} }, zone)?.date || ''
  return { repeat, days, until, count: Number(r.COUNT || 0) }
}

/**
 * Reads a calendar file. Returns the events that can be added, and the names of those that repeat in a way the app can't.
 * An event that runs past midnight stops at 23:59, because an event here belongs to one day.
 */
export function readIcs(text, { who, zone = 'Asia/Beirut', falls }) {
  const out = [], odd = [], masters = new Map(), moved = []
  let cur = null, depth = 0
  for (const p of lines(text)) {
    if (p.name === 'BEGIN') { if (p.value === 'VEVENT') { cur = { ex: [] }; depth = 0 } else if (cur) depth++; continue }
    if (p.name === 'END') {
      if (p.value !== 'VEVENT') { if (cur) depth--; continue }
      const start = cur.DTSTART && moment(cur.DTSTART, zone)
      const title = plain(cur.SUMMARY?.value).slice(0, 120)
      const e = cur; cur = null
      if (!start || !title) continue
      const own = e['RECURRENCE-ID'] && moment(e['RECURRENCE-ID'], zone)
      const uid = e.UID?.value || title + start.date + start.time
      if (own) moved.push({ uid, date: own.date })
      if (e.STATUS?.value === 'CANCELLED') continue
      let end = e.DTEND && moment(e.DTEND, zone)
      if (!end && e.DURATION && start.time) {
        const d = e.DURATION.value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/) || []
        const at = new Date(utcOf(start) + ((+d[1] || 0) * 1440 + (+d[2] || 0) * 60 + (+d[3] || 0)) * 60000).toISOString()
        end = { date: at.slice(0, 10), time: at.slice(11, 16) }
      }
      const ev = blank(who, {
        id: idOf(uid + (own ? own.date : '')), title, date: start.date, place: plain(e.LOCATION?.value).split('\n')[0].slice(0, 120), note: plain(e.DESCRIPTION?.value).slice(0, 1000), remind: start.time ? '30' : '',
      })
      if (start.time) {
        const long = end && end.date > addDays(start.date, 1)
        if (long) { ev.endDate = end.date; ev.remind = '' } else {
          ev.start = start.time > '23:58' ? '23:58' : start.time
          const same = end && end.date === start.date && end.time > ev.start
          ev.end = same ? end.time : end && end.date > start.date ? '23:59' : `${pad(Math.min(+ev.start.slice(0, 2) + 1, 23))}:${+ev.start.slice(0, 2) === 23 ? '59' : ev.start.slice(3)}`
        }
      } else if (end && end.date > addDays(start.date, 1)) ev.endDate = addDays(end.date, -1)   // the file names the day after the last one
      if (e.RRULE && !own) {
        const r = rule(e.RRULE.value, start.date, zone)
        if (r.odd) { odd.push(title); continue }
        Object.assign(ev, { repeat: r.repeat, days: r.days, until: r.until, endDate: '' })
        if (r.count) {
          let left = r.count, d = start.date
          for (let i = 0; i < 20000 && left; i++, d = addDays(d, 1)) if (falls(ev, d) && --left === 0) ev.until = d
        }
        if (ev.until && ev.until < ev.date) continue
        ev.skip = e.ex.map((x) => moment(x, zone)?.date).filter(Boolean).join(',')
        masters.set(uid, ev)
      }
      out.push(ev)
      continue
    }
    if (!cur || depth) continue
    if (p.name === 'EXDATE') cur.ex.push(...p.value.split(',').map((value) => ({ ...p, value })))
    else if (!cur[p.name]) cur[p.name] = p
  }
  // one day of a repeating event that was moved or cancelled is taken out of the row it came from
  for (const m of moved) {
    const e = masters.get(m.uid)
    if (e) e.skip = [...new Set([...(e.skip ? e.skip.split(',') : []), m.date])].join(',')
  }
  for (const e of out) if (e.skip.length > 1900) e.skip = e.skip.split(',').sort().slice(-170).join(',')
  return { events: out, odd }
}

// whether anything of it is still to come
export const stillToCome = (e, today) => (e.repeat ? !e.until || e.until >= today : (e.endDate || e.date) >= today)

const esc = (v) => v.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n')
// lines are folded at 75 bytes, never inside a letter
function fold(line) {
  let out = '', size = 0
  for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out += '\r\n '; size = 1 } out += c; size += n }
  return out
}

/** Everything with a date, as a calendar file that Google Calendar and other apps can read. */
export function writeIcs(events, { zone = 'Asia/Beirut', now = new Date() } = {}) {
  const bare = (d) => d.replace(/-/g, ''), stamp = now.toISOString().replace(/[-:]|\.\d+/g, '')
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Our week//EN', 'CALSCALE:GREGORIAN']
  for (const e of events) {
    if (!e.date || (e.off && !e.repeat)) continue   // what was cancelled isn't exported
    const at = (d, t) => (t ? `;TZID=${zone}:${bare(d)}T${t.replace(':', '')}00` : `;VALUE=DATE:${bare(d)}`)
    // the first day has to be one it really falls on
    l.push('BEGIN:VEVENT', 'UID:' + e.id + '@our-week', 'DTSTAMP:' + stamp, 'DTSTART' + at(e.date, e.start), 'DTEND' + at(e.start ? e.date : addDays(e.endDate || e.date, 1), e.end), 'SUMMARY:' + esc(e.title))
    if (e.repeat) {
      const freq = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', '3months': 'MONTHLY;INTERVAL=3', '6months': 'MONTHLY;INTERVAL=6', yearly: 'YEARLY' }[e.repeat]
      const byday = e.repeat === 'weekly' && e.days ? ';BYDAY=' + e.days.split(',').map((d) => DAYS[d]).join(',') : ''
      l.push(`RRULE:FREQ=${freq}${byday}${e.until ? ';UNTIL=' + (e.start ? new Date(instant({ date: e.until, time: '23:59' }, zone)).toISOString().replace(/[-:]|\.\d+/g, '') : bare(e.until)) : ''}`)
      for (const d of [e.skip, e.off].filter(Boolean).join(',').split(',').filter(Boolean)) l.push('EXDATE' + at(d, e.start))
    }
    if (e.place) l.push('LOCATION:' + esc(e.place))
    l.push('DESCRIPTION:' + esc([e.note, 'For: ' + e.who].filter(Boolean).join('\n')), 'END:VEVENT')
  }
  l.push('END:VCALENDAR')
  return l.map(fold).join('\r\n') + '\r\n'
}

/** Google gives its calendars in a zip. Returns the text of every .ics in the file, whether zipped or not. */
export async function icsTexts(buffer) {
  const b = new DataView(buffer), bytes = new Uint8Array(buffer), utf = new TextDecoder()
  if (b.byteLength < 22 || b.getUint32(0, true) !== 0x04034b50) return [{ name: '', text: utf.decode(bytes) }]
  let end = b.byteLength - 22
  while (end >= 0 && b.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('zip')
  const out = []
  let at = b.getUint32(end + 16, true)
  for (let n = b.getUint16(end + 10, true); n > 0; n--) {
    const method = b.getUint16(at + 10, true), size = b.getUint32(at + 20, true), nameLen = b.getUint16(at + 28, true), head = b.getUint32(at + 42, true)
    const name = utf.decode(bytes.subarray(at + 46, at + 46 + nameLen))
    if (/\.ics$/i.test(name)) {
      const from = head + 30 + b.getUint16(head + 26, true) + b.getUint16(head + 28, true), data = bytes.subarray(from, from + size)
      const text = method === 0 ? utf.decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
      out.push({ name: name.replace(/^.*\//, '').replace(/\.ics$/i, ''), text })
    }
    at += 46 + nameLen + b.getUint16(at + 30, true) + b.getUint16(at + 32, true)
  }
  return out
}
