// What is sent, to whom and when: reminders, notices, the morning brief, quiet hours and the Inbox.
import assert from 'node:assert/strict'
import { createDecipheriv, createECDH, createHmac, randomBytes } from 'node:crypto'
import { fakeGoogle } from './fake-google.mjs'
import { addDays, blank, fallsOn, setOff, toSheet } from '../src/lib/events.js'

const password = 'only-for-the-tests'
function phone(endpoint) {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys()
  const secret = randomBytes(16), hm = (k, d) => createHmac('sha256', k).update(d).digest()
  return {
    sub: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: secret.toString('base64url') } },
    open(body) {
      const sender = body.subarray(21, 86), sealed = body.subarray(86)
      const prk = hm(body.subarray(0, 16), hm(hm(secret, ecdh.computeSecret(sender)), Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender, Buffer.from([1])])))
      const d = createDecipheriv('aes-128-gcm', hm(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).subarray(0, 16), hm(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).subarray(0, 12))
      d.setAuthTag(sealed.subarray(-16))
      return JSON.parse(Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]).subarray(0, -1).toString())
    },
  }
}

// a sheet, two signed-in phones, and the clock at a moment in Beirut
function start(moment) {
  const g = fakeGoogle()
  g.props.set('password', password); g.setup(); g.clock(moment)
  const token = (who) => g.raw({ action: 'hello', who, password }).token
  const phones = { Mhmd: phone('https://fcm.googleapis.com/a'), Rimo: phone('https://web.push.apple.com/b') }
  const t = { Mhmd: token('Mhmd'), Rimo: token('Rimo') }
  for (const who of ['Mhmd', 'Rimo']) g.raw({ action: 'device', token: t[who], sub: phones[who].sub, label: 'Phone' })
  let read = 0
  return {
    g,
    sync: (who, ops = [], since = 0) => g.raw({ action: 'sync', token: t[who], ops, since }),
    set: (who, notify) => g.raw({ action: 'sync', token: t[who], since: 0, ops: [{ id: 'settings', settings: { notify } }] }).settings.notify,
    // the notifications since the last look, as "who: title | body"
    got() {
      const list = g.sent.slice(read).map((s) => { const who = s.url.includes('apple') ? 'Rimo' : 'Mhmd'; return { who, ...phones[who].open(s.body) } })
      read = g.sent.length
      return list
    },
    texts() { return this.got().map((n) => `${n.who}: ${n.title} | ${n.body}`).sort() },
    // runs the clock to a moment the way Google does: the timer when it's due, and the sweep every 15 minutes
    run(to) {
      const { world } = g, end = world.Utilities.parseDate(to, 'Asia/Beirut').getTime()
      while (g.now() < end) {
        const next = Math.min(g.timers[0]?.at ?? Infinity, g.now() + 15 * 60000, end)
        g.later(Math.max(next - g.now(), 0))
        if (g.timers[0] && g.timers[0].at <= g.now() + 5) g.tick(); else g.sweep()
      }
    },
  }
}

// ---- reminders
{
  const s = start('2027-01-04 08:00')   // a Monday
  s.sync('Mhmd', [
    blank('Mhmd', { title: 'Gym', date: '2027-01-04', start: '18:00', end: '19:00', remind: '30' }),
    blank('Together', { title: 'Dinner', date: '2027-01-04', start: '20:30', end: '21:30', remind: '60,1440', place: 'Hayat Doner' }),
    blank('Rimo', { title: 'Class', date: '2027-01-05', start: '09:00', end: '10:00', remind: '1440' }),
    blank('Mhmd', { title: 'Quiet one', date: '2027-01-04', start: '15:00', end: '16:00', remind: '' }),
    blank('Mhmd', { title: 'Too late', date: '2027-01-04', start: '08:10', end: '09:00', remind: '30' }),
  ])
  s.got()   // the notice about dinner is looked at below
  s.run('2027-01-04 17:27'); assert.deepEqual(s.texts(), ['Rimo: Class | Tomorrow at 9:00 AM'])
  s.run('2027-01-04 17:31')
  let n = s.got()
  assert.deepEqual(n.map((x) => [x.who, x.title, x.body, x.kind, x.ttl]), [['Mhmd', 'Gym', 'In 30 minutes, at 6:00 PM', 'event', 1800]], "only the person it's for")
  assert.match(n[0].open, /^event\/[\w-]+\/2027-01-04$/)
  s.run('2027-01-04 23:00')
  assert.deepEqual(s.texts(), ['Mhmd: Dinner | In 1 hour, at 8:30 PM · Hayat Doner', 'Rimo: Dinner | In 1 hour, at 8:30 PM · Hayat Doner'], 'Together reminds both, once')
  s.run('2027-01-06 12:00')
  assert.deepEqual(s.texts(), [], 'nothing is sent again')
  assert.equal(s.g.timers.length, 0, 'no timer when nothing is ahead')
  assert.deepEqual(s.g.log.filter((l) => String(l).startsWith('error')), [])
}
// the moment it leaves: exactly on time when the timer runs a minute early, and still sent when Google is late
for (const late of [0, 55000, 118000]) {
  const s = start('2027-01-04 08:00')
  s.sync('Mhmd', [blank('Mhmd', { title: 'Gym', date: '2027-01-04', start: '18:00', end: '19:00', remind: '30' })])
  s.g.later(s.g.timers[0].at + late - s.g.now())
  s.g.tick()
  const off = (s.g.now() - s.g.world.Utilities.parseDate('2027-01-04 17:30', 'Asia/Beirut').getTime()) / 1000
  assert.ok(Math.abs(off - Math.max(0, (late - 60000) / 1000)) < 2, `timer ${late / 1000}s late: sent ${off}s after it was due`)
  assert.equal(s.got().length, 1)
}
// repeating events, one day taken out, moved, deleted, and across the clock change in March
{
  const s = start('2027-03-22 08:00')
  const volley = blank('Mhmd', { title: 'Volleyball', date: '2027-03-04', start: '22:00', end: '23:00', repeat: 'weekly', days: '4', remind: '60' })
  s.sync('Mhmd', [volley, blank('Mhmd', { title: 'Stand up', date: '2027-03-22', start: '09:40', end: '10:00', repeat: 'daily', remind: '10' })])
  s.run('2027-03-30 08:00')
  const sent = s.texts()
  assert.equal(sent.filter((t) => t.includes('Volleyball')).length, 1)
  assert.equal(sent.filter((t) => t.includes('Stand up')).length, 8, 'every day, the day the clock changes included')
  s.sync('Mhmd', [{ ...volley, skip: '2027-04-01' }])
  s.run('2027-04-02 08:00'); assert.ok(!s.texts().some((t) => t.includes('Volleyball')), 'the day taken out is quiet')
  s.sync('Mhmd', [{ id: volley.id, del: true }])
  s.run('2027-04-09 08:00'); assert.ok(!s.texts().some((t) => t.includes('Volleyball')), 'a deleted event is quiet')
}
// things with a day and no hour: at 9 in the morning, whole days before
{
  const s = start('2027-01-08 12:00')
  const service = blank('Mhmd', { title: 'Car service', date: '2027-01-16', remind: '10080,0', kind: 'service', repeat: '6months' })
  assert.deepEqual(s.sync('Mhmd', [service, blank('Together', { title: 'Chalet', date: '2027-01-11', endDate: '2027-01-13', remind: '1440' }), blank('Rimo', { title: 'Odd', date: '2027-01-10', remind: '30' })]).refused, [])
  s.got()
  s.run('2027-01-09 08:57'); assert.deepEqual(s.texts(), [])
  s.run('2027-01-09 09:01'); assert.deepEqual(s.texts(), ['Mhmd: Car service | In 1 week, on Sat 16 Jan'])
  s.run('2027-01-15 12:00'); assert.deepEqual(s.texts(), ['Mhmd: Chalet | Tomorrow', 'Rimo: Chalet | Tomorrow', 'Rimo: Odd | Today'], 'a trip is reminded about once')
  s.run('2027-01-16 10:00'); assert.deepEqual(s.texts(), ['Mhmd: Car service | Today'])
  s.sync('Mhmd', [{ ...service, skip: '2027-07-16' }])
  s.g.clock('2027-07-08 08:00')
  s.run('2027-07-20 10:00'); assert.deepEqual(s.texts(), [], 'marked as done ahead of time')
}

// ---- each person's settings
{
  const s = start('2027-01-04 08:00')
  const all = s.set('Rimo', { remind: false, changes: false, nonsense: 1, briefAt: '99:00' })
  assert.deepEqual([all.remind, all.changes, all.briefAt, all.nonsense], [false, false, '08:00', undefined], 'only what fits is kept')
  s.set('Mhmd', { titles: false, quiet: true, quietFrom: '23:00', quietTo: '07:00' })
  s.sync('Mhmd', [
    blank('Together', { title: 'Secret plan', date: '2027-01-04', start: '18:00', end: '19:00' }),
    blank('Together', { title: 'Early', date: '2027-01-05', start: '07:15', end: '08:00' }),
    blank('Together', { title: 'Later', date: '2027-01-05', start: '07:45', end: '08:00' }),
  ])
  s.run('2027-01-05 09:00')
  assert.deepEqual(s.texts(), ['Mhmd: Our week | You have something in 30 minutes, at 6:00 PM', 'Mhmd: Our week | You have something in 30 minutes, at 7:45 AM'], 'no titles, nothing before 7, and nothing at all for the one who turned it off')
  // colours belong to both, and two can't share one
  s.g.raw({ action: 'sync', token: s.g.raw({ action: 'hello', who: 'Mhmd', password }).token, ops: [{ id: 'settings', settings: { colors: { Mhmd: 'plum', Rimo: 'rose', Together: 'teal' } } }] })
  s.g.raw({ action: 'sync', token: s.g.raw({ action: 'hello', who: 'Mhmd', password }).token, ops: [{ id: 'settings', settings: { colors: { Mhmd: 'rose', Rimo: 'rose', Together: 'teal' } } }] })
  assert.deepEqual(s.sync('Rimo').settings.colors, { Mhmd: 'plum', Rimo: 'rose', Together: 'teal' })
}

// ---- telling the other one
{
  const s = start('2027-01-04 08:00')
  const dinner = blank('Together', { title: 'Dinner', date: '2027-01-08', start: '20:00', end: '21:00', place: 'Hayat Doner', remind: '' })
  s.sync('Mhmd', [dinner]); assert.deepEqual(s.texts(), ['Rimo: Mhmd added Dinner | Fri 8 Jan at 8:00 PM · Hayat Doner'])
  s.sync('Rimo', [{ ...dinner, start: '21:00', end: '22:00' }]); assert.deepEqual(s.texts(), ['Mhmd: Rimo changed Dinner | Fri 8 Jan at 9:00 PM · Hayat Doner'])
  s.sync('Rimo', [{ ...dinner, start: '21:00', end: '22:00', note: 'Window table', went: '2027-01-08y' }]); assert.deepEqual(s.texts(), [], 'a note is not worth a notice')
  s.sync('Rimo', [{ id: dinner.id, del: true }]); assert.deepEqual(s.texts(), ['Mhmd: Rimo cancelled Dinner | Fri 8 Jan at 9:00 PM · Hayat Doner'])
  s.sync('Mhmd', [blank('Mhmd', { title: 'Mine', date: '2027-01-08' }), blank('Together', { title: 'Long ago', date: '2026-12-01' }), blank('Together', { title: 'Some day' })])
  assert.deepEqual(s.texts(), [], "not for one person's own things, the past, or things with no day")
  // one day of a repeating event
  const film = blank('Together', { title: 'Film night', date: '2027-01-07', start: '21:00', end: '23:00', repeat: 'weekly', days: '4', remind: '' })
  s.sync('Mhmd', [film]); s.got()
  s.sync('Mhmd', [{ ...film, skip: '2027-01-14' }]); assert.deepEqual(s.texts(), ['Rimo: Mhmd cancelled Film night | Thu 14 Jan at 9:00 PM'])
  s.sync('Mhmd', [{ ...film, skip: '2027-01-14,2027-01-21' }, blank('Together', { title: 'Film night', date: '2027-01-22', start: '21:00', end: '23:00' })])
  assert.deepEqual(s.texts(), ['Rimo: Mhmd changed Film night | Fri 22 Jan at 9:00 PM'], 'moving one day is one notice')
  s.sync('Mhmd', Array.from({ length: 30 }, (_, i) => blank('Together', { title: 'Import ' + i, date: '2027-02-01', remind: '' })))
  assert.deepEqual(s.texts(), ['Rimo: Mhmd changed 30 things you do together | '], 'many at once is one notice')
  s.g.answer(() => { throw new Error('no network') })
  assert.ok(s.sync('Mhmd', [dinner]).ok, 'the change is saved even when the notice fails')
}

// ---- cancelled: one notice, and then no reminder
{
  const s = start('2027-01-04 08:00')
  const dinner = blank('Together', { title: 'Dinner', date: '2027-01-05', start: '20:00', end: '21:00', remind: '30' })
  s.sync('Mhmd', [dinner]); s.got()
  s.sync('Mhmd', [toSheet(setOff(dinner, dinner.date, true))]); assert.deepEqual(s.texts(), ['Rimo: Mhmd cancelled Dinner | Tue 5 Jan at 8:00 PM'])
  s.run('2027-01-05 22:00'); assert.deepEqual(s.texts(), [], 'nobody is reminded')
}

// ---- the morning brief
{
  const s = start('2027-01-15 12:00')
  s.set('Mhmd', { brief: true })
  s.sync('Mhmd', [
    blank('Mhmd', { title: 'Gym', date: '2027-01-16', start: '10:00', end: '11:00', remind: '' }),
    blank('Rimo', { title: 'Class', date: '2027-01-16', start: '18:00', end: '20:00', remind: '' }),
    blank('Together', { title: 'Dinner', date: '2027-01-18', start: '20:00', end: '21:00', remind: '' }),
    blank('Mhmd', { title: 'Car insurance', date: '2027-01-20', kind: 'renewal', remind: '' }),
    blank('Rimo', { title: 'Passport', date: '2027-01-20', kind: 'renewal', remind: '' }),
  ])
  s.got()
  s.run('2027-01-16 08:01')
  const [b] = s.got()
  assert.equal(`${b.who}: ${b.title} | ${b.body}`, "Mhmd: Sat 16 Jan: 2 things | 10:00 AM Gym, 6:00 PM Class (Rimo). Don't forget: Car insurance, Wed 20 Jan")
  assert.equal(b.open, 'brief')
  s.run('2027-01-17 08:01'); assert.deepEqual(s.texts(), ["Mhmd: Sun 17 Jan: nothing planned | Tomorrow: 8:00 PM Dinner. Don't forget: Car insurance, Wed 20 Jan"])
  s.set('Mhmd', { briefAt: '07:30' })
  s.run('2027-01-18 07:31'); assert.equal(s.got().length, 1, 'at the new time')
  s.run('2027-01-18 09:00'); assert.equal(s.got().length, 0, 'once a day')
  s.set('Mhmd', { brief: false }); s.run('2027-01-19 09:00'); assert.equal(s.got().length, 0)
}

// ---- a gift idea stays a surprise
{
  const s = start('2027-01-04 08:00')
  const gift = blank('Mhmd', { title: 'Headphones', kind: 'gift', for: 'Rimo', remind: '' })
  s.sync('Mhmd', [gift, blank('Mhmd', { title: 'Scarf', kind: 'gift', for: 'Mum', remind: '' })])
  assert.ok(!JSON.stringify(s.sync('Rimo')).includes('Headphones'))
  assert.ok(JSON.stringify(s.sync('Rimo')).includes('Scarf'))
  assert.ok(JSON.stringify(s.sync('Mhmd')).includes('Headphones'))
}

// ---- the Inbox
{
  const s = start('2027-01-04 08:00')
  const row = (o) => ['Title', 'Who', 'Date', 'Start', 'End', 'Repeat', 'Until', 'Place', 'Note', 'Status'].map((k) => o[k] || '')
  const type = (o) => s.g.type('Inbox', row(o))
  type({ Title: 'Dinner', Who: 'Together', Date: '2027-01-08', Start: '20:00', Place: 'Hayat Doner' })
  type({ Title: 'Class', Who: 'rim', Date: '2027-01-05', Start: '6 pm', End: '8:00 PM', Repeat: 'weekly tue, thu', Until: '2027-02-01' })
  type({ Title: 'Fix the mirror', Who: 'Mhmd' })
  type({ Title: 'Bad day', Who: 'Mhmd', Date: '31/01/2027' })
  type({ Title: 'Who?', Who: 'Sara', Date: '2027-01-08' })
  type({ Title: '', Who: 'Mhmd', Date: '2027-01-08' })
  type({ Title: 'No day', Who: 'Mhmd', Start: '20:00' })
  type({ Title: 'Backwards', Who: 'Mhmd', Date: '2027-01-08', Start: '20:00', End: '19:00' })
  type({ Title: 'Odd time', Who: 'Mhmd', Date: '2027-01-08', Start: 'evening' })
  type({ Title: 'Odd repeat', Who: 'Mhmd', Date: '2027-01-08', Repeat: 'sometimes' })
  type({ Title: '=1+1', Who: 'Mhmd', Date: '2027-01-09' })
  const events = s.sync('Rimo').events
  assert.deepEqual(events.map((e) => [e.title, e.who, e.date, e.start, e.end, e.repeat, e.days, e.until, e.by]), [
    ['Dinner', 'Together', '2027-01-08', '20:00', '21:00', '', '', '', 'Claude'],
    ['Class', 'Rimo', '2027-01-05', '18:00', '20:00', 'weekly', '2,4', '2027-02-01', 'Claude'],
    ['Fix the mirror', 'Mhmd', '', '', '', '', '', '', 'Claude'],
    ['=1+1', 'Mhmd', '2027-01-09', '', '', '', '', '', 'Claude'],
  ])
  const status = () => s.g.rows('Inbox').map((r) => r[9])
  assert.deepEqual(status().map((x) => x.split(':')[0]), ['added', 'added', 'added', 'refused', 'refused', 'refused', 'refused', 'refused', 'refused', 'refused', 'added'])
  assert.match(status()[3], /2027-01-31/)
  assert.equal(s.sync('Rimo').events.length, 4, 'a row is taken in once')
  type({ Title: 'Lunch', Who: 'Mhmd', Date: '2027-01-04', Start: '13:00' })
  s.run('2027-01-04 13:00')
  assert.deepEqual(s.texts().filter((t) => t.includes('Lunch')), ['Mhmd: Lunch | In 30 minutes, at 1:00 PM'], 'taken in with both apps closed, and reminded about')
}

// ---- the script and the app agree on which days an event falls on
{
  const { world } = fakeGoogle()
  let seed = 7
  const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length]
  let compared = 0
  for (let i = 0; i < 400; i++) {
    const date = addDays('2026-12-01', pick([...Array(60).keys()]))
    const repeat = pick(['', 'daily', 'weekly', 'monthly', '3months', '6months', 'yearly'])
    const e = blank('Mhmd', { title: 'x', date, repeat, days: repeat === 'weekly' ? pick(['', '1', '2,4', '0,6']) : '', until: repeat ? pick(['', addDays(date, 40)]) : '', skip: repeat ? pick(['', addDays(date, 7)]) : '', endDate: repeat ? '' : pick(['', addDays(date, 2)]) })
    const theirs = { Date: e.date, EndDate: e.endDate, Repeat: e.repeat, Days: e.days, Until: e.until, Skip: e.skip }
    for (let d = addDays(date, -3), n = 0; n < 400; d = addDays(d, 1), n++, compared++) assert.equal(world.occurs_(theirs, d), fallsOn(e, d), JSON.stringify(e) + d)
  }
  assert.equal(compared, 160000)
}
// a sheet made by the first version: setup adds the new columns and leaves the events alone
{
  const s = start('2027-01-04 08:00')
  const e = blank('Mhmd', { title: 'Kept', date: '2027-01-08' })
  s.sync('Mhmd', [e])
  s.g.cut('Events', 19)
  s.g.setup()
  assert.deepEqual(s.g.head('Events').slice(-3), ['Kind', 'For', 'Went'])
  const [back] = s.sync('Rimo').events
  assert.deepEqual([back.title, back.kind, back.went], ['Kept', '', ''])
}
console.log('reminder checks passed')
