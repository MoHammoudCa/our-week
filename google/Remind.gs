/**
 * Our week: what is sent, to whom and when. Reminders, the morning brief, notices about changes,
 * and events that a Claude chat writes in the Inbox tab.
 *
 * Google starts a timer up to about a minute late. So the timer is set a minute early, and the
 * script waits out what is left before it sends.
 */
const EARLY = 60000
const STALE = 20 * 60000        // a reminder missed by more than this is not worth sending any more
const AHEAD = 26 * 3600000      // how far ahead the next timer is looked for; "sweep" looks again every 15 minutes
const MORNING = '09:00'         // when something without an hour is reminded about

const NOTIFY = { remind: true, changes: true, brief: false, briefAt: '08:00', quiet: false, quietFrom: '23:00', quietTo: '07:00', titles: true, usual: '30' }

// ---------- each person's settings, and the shared colours ----------

function setting_(id) {
  const row = rows_('Settings').filter(function (r) { return r.Id === id })[0]
  try { return row ? JSON.parse(row.Value) : {} } catch (err) { return {} }
}
function notify_(who) { return Object.assign({}, NOTIFY, setting_('notify:' + who)) }
function settingsFor_(who) { return { colors: setting_('colors'), notify: notify_(who) } }

function keepSetting_(id, value) {
  const old = rows_('Settings').filter(function (r) { return r.Id === id })[0]
  save_('Settings', { line: old && old.line, Id: id, Value: JSON.stringify(value) })
}

// only what is known is kept, each in the shape it should have
function saveSettings_(who, given) {
  const c = given.colors, n = given.notify
  if (c && typeof c === 'object') {
    const names = PEOPLE.concat('Together'), out = {}
    names.forEach(function (name) { if (/^[a-z]{2,12}$/.test(c[name])) out[name] = c[name] })
    const used = Object.keys(out).map(function (k) { return out[k] })
    if (used.length === names.length && used.every(function (v, i) { return used.indexOf(v) === i })) keepSetting_('colors', out)
  }
  if (n && typeof n === 'object') {
    const out = notify_(who)
    Object.keys(NOTIFY).forEach(function (k) {
      if (typeof NOTIFY[k] === 'boolean') { if (typeof n[k] === 'boolean') out[k] = n[k] }
      else if (k === 'usual') { if (/^\d{0,5}$/.test(n[k])) out[k] = n[k] }
      else if (TIME.test(n[k])) out[k] = n[k]
    })
    keepSetting_('notify:' + who, out)
  }
}

// ---------- days and hours, in Beirut time ----------

function dayAt_(ms) { return Utilities.formatDate(new Date(ms), ZONE, 'yyyy-MM-dd') }
function hourAt_(ms) { return Utilities.formatDate(new Date(ms), ZONE, 'HH:mm') }
function msAt_(day, time) { return Utilities.parseDate(day + ' ' + time, ZONE, 'yyyy-MM-dd HH:mm').getTime() }
function utc_(day) { return new Date(day + 'T12:00:00Z') }
function plusDays_(day, n) { return new Date(utc_(day).getTime() + n * 864e5).toISOString().slice(0, 10) }
function clock_(time) {
  const h = Number(time.slice(0, 2))
  return (h % 12 || 12) + time.slice(2) + (h < 12 ? ' AM' : ' PM')
}
function dayWords_(day) {
  const d = utc_(day)
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + d.getUTCDate() + ' '
    + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]
}

// Whether an event falls on a day. The app has the same rule in src/lib/events.js, and a test keeps the two equal.
function occurs_(e, day) {
  if (!e.Date || e.Deleted || day < e.Date) return false
  if (!e.Repeat) return day <= (e.EndDate || e.Date)
  if (e.Until && day > e.Until) return false
  if (e.Skip && e.Skip.split(',').indexOf(day) >= 0) return false
  const d = utc_(day), first = utc_(e.Date)
  if (e.Repeat === 'daily') return true
  if (e.Repeat === 'weekly') return (e.Days || String(first.getUTCDay())).split(',').indexOf(String(d.getUTCDay())) >= 0
  if (d.getUTCDate() !== first.getUTCDate()) return false
  const months = (d.getUTCFullYear() - first.getUTCFullYear()) * 12 + d.getUTCMonth() - first.getUTCMonth()
  return months % { monthly: 1, '3months': 3, '6months': 6, yearly: 12 }[e.Repeat] === 0
}

function on_(all, day) {
  return all.filter(function (e) { return occurs_(e, day) && !(e.Done && e.Kind) })
    .sort(function (a, b) { return (a.Start || '').localeCompare(b.Start || '') || a.Title.localeCompare(b.Title) })
}

function quietAt_(set, ms) {
  if (!set.quiet || set.quietFrom === set.quietTo) return false
  const t = hourAt_(ms)
  return set.quietFrom < set.quietTo ? t >= set.quietFrom && t < set.quietTo : t >= set.quietFrom || t < set.quietTo
}

// ---------- what has to be sent ----------

function ahead_(minutes) {
  if (minutes < 60) return minutes + ' minutes'
  if (minutes < 1440) return minutes === 60 ? '1 hour' : Math.round(minutes / 60) + ' hours'
  const days = Math.round(minutes / 1440)
  return days % 7 === 0 ? (days === 7 ? '1 week' : days / 7 + ' weeks') : days + ' days'
}

function reminder_(e, day, minutes, titles) {
  const at = e.Start ? ' at ' + clock_(e.Start) : ''
  let when
  if (minutes === 0) when = e.Start ? 'Now' : 'Today'
  else if (minutes < 1440) when = 'In ' + ahead_(minutes) + ',' + at
  else if (minutes === 1440) when = 'Tomorrow' + at
  else when = 'In ' + ahead_(minutes) + ', on ' + dayWords_(day) + at
  return {
    kind: 'event', id: 'r-' + e.Id + '-' + day + '-' + minutes, open: 'event/' + e.Id + '/' + day, ttl: 1800,
    title: titles ? e.Title : 'Our week',
    body: titles ? when + (e.Place ? ' · ' + e.Place : '') : 'You have something ' + when.charAt(0).toLowerCase() + when.slice(1),
  }
}

function brief_(all, day, who, titles) {
  const today = on_(all, day).filter(function (e) { return !e.Kind })
  const line = function (e) { return (e.Start ? clock_(e.Start) + ' ' : '') + e.Title + (e.Who === who || e.Who === 'Together' ? '' : ' (' + e.Who + ')') }
  const soon = []
  for (let i = 0; i <= 7; i++) on_(all, plusDays_(day, i)).forEach(function (e) {
    if (e.Kind && (e.Who === who || e.Who === 'Together') && soon.indexOf(e) < 0) { soon.push(e); e.soonOn = i === 0 ? 'today' : i === 1 ? 'tomorrow' : dayWords_(plusDays_(day, i)) }
  })
  let body = titles ? today.map(line).join(', ') : ''
  if (!today.length) {
    const next = on_(all, plusDays_(day, 1)).filter(function (e) { return !e.Kind })
    body = next.length && titles ? 'Tomorrow: ' + line(next[0]) : ''
  }
  if (soon.length) body += (body ? '. ' : '') + "Don't forget" + (titles ? ': ' + soon.map(function (e) { return e.Title + ', ' + e.soonOn }).join('; ') : ' ' + soon.length + (soon.length === 1 ? ' thing' : ' things'))
  return {
    kind: 'brief', id: 'brief-' + day, open: 'brief', ttl: 4 * 3600,
    title: dayWords_(day) + ': ' + (today.length === 0 ? 'nothing planned' : today.length === 1 ? '1 thing' : today.length + ' things'),
    body: body.slice(0, 400),
  }
}

// Everything due after `from` and up to `to`: { at, who, make }. The text is only written when it's sent.
function due_(all, from, to) {
  const out = [], sets = {}, spans = {}
  PEOPLE.forEach(function (p) { sets[p] = notify_(p) })
  const add = function (at, who, make) { if (at > from && at <= to && !quietAt_(sets[who], at)) out.push({ at: at, who: who, make: make }) }
  // the days on which something could fall that is reminded about this many minutes before
  const daysFor = function (minutes) {
    if (!spans[minutes]) {
      spans[minutes] = []
      for (let d = dayAt_(from + minutes * 60000), end = dayAt_(to + minutes * 60000); d <= end; d = plusDays_(d, 1)) spans[minutes].push(d)
    }
    return spans[minutes]
  }
  all.forEach(function (e) {
    if (!e.Date || e.Deleted || e.Remind === '' || (e.Done && e.Kind)) return
    const people = (e.Who === 'Together' ? PEOPLE : [e.Who]).filter(function (p) { return sets[p] && sets[p].remind })
    if (!people.length) return
    e.Remind.split(',').map(function (m) { return e.Start ? Number(m) : Math.floor(Number(m) / 1440) * 1440 })
      .filter(function (m, i, list) { return list.indexOf(m) === i })
      .forEach(function (m) {
        daysFor(m).forEach(function (day) {
          // a trip over several days is reminded about once, before its first day
          if (!occurs_(e, day) || (e.EndDate && day !== e.Date)) return
          const at = msAt_(day, e.Start || MORNING) - m * 60000
          people.forEach(function (p) { add(at, p, function () { return reminder_(e, day, m, sets[p].titles) }) })
        })
      })
  })
  PEOPLE.forEach(function (p) {
    if (sets[p].brief) daysFor(0).forEach(function (day) { add(msAt_(day, sets[p].briefAt), p, function () { return brief_(all, day, p, sets[p].titles) }) })
  })
  return out.sort(function (a, b) { return a.at - b.at })
}

// ---------- sending on time ----------

// Everything due is sent once. How far we got is written down before sending, so a crash can't send it twice.
function deliver_(all) {
  deliverTests_()
  const now = Date.now(), upTo = now + 1500
  const done = Number(props_().getProperty('sentUntil')) || now
  props_().setProperty('sentUntil', String(Math.max(done, upTo)))
  due_(all || rows_('Events'), Math.max(done, now - STALE), upTo).forEach(function (n) { sendTo_([n.who], n.make()) })
}

// One timer, for the next thing that is due. Google allows a script 20 timers and 90 minutes of timed work a day.
function plan_(all) {
  let from = Number(props_().getProperty('sentUntil'))
  // the first time: what comes from now on is ours to send, however late the first timer is
  if (!from) { from = Date.now(); props_().setProperty('sentUntil', String(from)) }
  const times = rows_('Tests').filter(function (t) { return !t.Sent }).map(function (t) { return Date.parse(t.Due) })
  const first = due_(all || rows_('Events'), from, from + AHEAD)[0]
  if (first) times.push(first.at)
  const next = times.length ? String(Math.min.apply(null, times)) : ''
  if ((props_().getProperty('nextDue') || '') === next) return
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(tr) })
  if (next) ScriptApp.newTrigger('tick').timeBased().at(new Date(Math.max(Number(next) - EARLY, Date.now() + 1000))).create()
  props_().setProperty('nextDue', next)
}

// run by the timer: wait for the exact moment, without holding up the phones, then send
function tick() {
  const wait = Number(props_().getProperty('nextDue')) - Date.now()
  if (wait > 0 && wait < EARLY + 30000) Utilities.sleep(wait)
  props_().setProperty('nextDue', '-')   // this timer is used up, so plan_ has to make another
  sweep()
}

// run by the timer and every 15 minutes: takes in the Inbox, sends what is due and sets the next timer
function sweep() {
  locked_(function () {
    const all = rows_('Events')
    inbox_(all)
    deliver_(all)
    plan_(all)
  })
}

// ---------- telling the other one about a change ----------

const SEEN = ['Title', 'Who', 'Date', 'EndDate', 'Start', 'End', 'Repeat', 'Days', 'Until', 'Place']

// what a change means to the other person: { what, e } or nothing. Only for things you do together that are still to come.
function change_(before, after, today) {
  const e = after || before
  const over = function (x) { return (x.Repeat ? x.Until || '9999' : x.EndDate || x.Date) < today }
  if (e.Kind || !e.Date || ((!before || before.Who !== 'Together') && (!after || after.Who !== 'Together')) || over(e)) return null
  if (!after) return { what: 'cancelled', e: before }
  if (!before) return { what: 'added', e: after }
  if (before.Who !== 'Together') return { what: 'added', e: after }
  if (after.Who !== 'Together') return { what: 'cancelled', e: before }
  const skipped = (after.Skip || '').split(',').filter(function (d) { return d && (before.Skip || '').split(',').indexOf(d) < 0 })[0]
  if (skipped) return skipped < today ? null : { what: 'cancelled', e: before, day: skipped }
  return SEEN.some(function (k) { return String(before[k]) !== String(after[k]) }) ? { what: 'changed', e: after } : null
}

function tell_(who, notes) {
  // moving one day of a repeating event arrives as one day taken out and one event added: that is one change
  const added = notes.filter(function (n) { return n.what === 'added' })
  notes = notes.filter(function (n) {
    const twin = added.indexOf(n) < 0 && added.filter(function (a) { return a.e.Title === n.e.Title })[0]
    if (twin) twin.what = 'changed'
    return !twin
  })
  if (!notes.length) return
  const words = function (n) { return dayWords_(n.day || n.e.Date) + (n.e.Start ? ' at ' + clock_(n.e.Start) : '') + (n.e.Place ? ' · ' + n.e.Place : '') }
  PEOPLE.filter(function (p) { return p !== who }).forEach(function (p) {
    const set = notify_(p)
    if (!set.changes || quietAt_(set, Date.now())) return
    const n = notes[0], many = notes.length > 3
    ;(many ? [n] : notes).forEach(function (one) {
      sendTo_([p], {
        kind: 'event', id: 'c-' + (many ? Date.now() : one.e.Id), ttl: 4 * 3600,
        open: many || one.what === 'cancelled' ? '' : 'event/' + one.e.Id + '/' + one.e.Date,
        title: many ? who + ' changed ' + notes.length + ' things you do together' : set.titles ? who + ' ' + one.what + ' ' + one.e.Title : who + ' ' + one.what + ' something you do together',
        body: many || !set.titles ? '' : words(one),
      })
    })
  })
}

// ---------- events written by a Claude chat, in the Inbox tab ----------

// "8:00 PM", "20:00" and "8 pm" as 20:00; '' when it's empty and null when it can't be read
function time_(text) {
  if (!text) return ''
  const m = String(text).trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?(?::00)?\s*(am|pm)?$/)
  if (!m || (!m[2] && !m[3])) return null
  let h = Number(m[1])
  if (m[3]) { if (h < 1 || h > 12) return null; h = h % 12 + (m[3] === 'pm' ? 12 : 0) }
  const t = ('0' + h).slice(-2) + ':' + (m[2] || '00')
  return TIME.test(t) ? t : null
}

// One Inbox row as an event, or a text that says what is wrong with it.
function fromInbox_(r) {
  const typed = r.Who.trim().toLowerCase(), names = PEOPLE.concat('Together')
  const who = ALSO[typed] || names.filter(function (n) { return n.toLowerCase() === typed })[0]
  if (!r.Title.trim()) return 'there is no title'
  if (!who) return 'Who has to be ' + names.join(', ')
  const date = r.Date.trim()
  if (date && !realDate_(date)) return 'the date has to look like 2027-01-31'
  const start = time_(r.Start), until = r.Until.trim()
  let end = time_(r.End)
  if (start === null || end === null) return 'the time has to look like 20:00'
  if (start && !date) return 'there is a time but no date'
  if (start && !end) { const m = Math.min(Number(start.slice(0, 2)) * 60 + Number(start.slice(3)) + 60, 1439); end = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2) }
  if (start && end <= start) return 'it ends before it starts'
  const rep = r.Repeat.trim().toLowerCase().split(/[\s,]+/).filter(String), days = rep.slice(1).map(function (d) { return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(d.slice(0, 3)) })
  if (rep.length && ['daily', 'weekly', 'monthly', 'yearly'].indexOf(rep[0]) < 0) return 'Repeat has to be daily, weekly, monthly or yearly'
  if (days.indexOf(-1) >= 0 || (days.length && rep[0] !== 'weekly')) return 'the days in Repeat have to look like: weekly tue,thu'
  if (until && !realDate_(until)) return 'Until has to look like 2027-01-31'
  const e = event_({
    id: 'i-' + Utilities.getUuid(), title: r.Title, who: who, date: date, start: start, end: start ? end : '', repeat: rep[0] || '',
    days: days.sort().join(','), until: until, place: r.Place, note: r.Note, remind: !date ? '' : start ? '30' : '0',
  })
  return e || 'something in the row does not fit together'
}

// Turns new Inbox rows into events and writes next to each what happened to it. Returns how many were added.
function inbox_(all) {
  const sh = tab_('Inbox'), head = TABS.Inbox, last = sh.getLastRow()
  if (last < 2) return 0
  const status = head.indexOf('Status'), fresh = []
  sh.getRange(2, 1, last - 1, head.length).getDisplayValues().forEach(function (cells, i) {
    if (cells[status] || !cells.join('').trim() || fresh.length >= 50) return
    const r = {}
    head.forEach(function (h, c) { r[h] = String(cells[c]) })
    const e = fromInbox_(r), at = String(Date.now())
    if (typeof e !== 'string') { e.By = 'Claude'; e.Added = at; e.Changed = at; e.Deleted = ''; fresh.push(e) }
    sh.getRange(i + 2, status + 1, 1, 1).setValues([[typeof e === 'string' ? 'refused: ' + e : 'added']])
  })
  append_('Events', fresh)
  fresh.forEach(function (e) { all.push(e) })
  return fresh.length
}
