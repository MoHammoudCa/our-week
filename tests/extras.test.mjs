// Don't forget, calendar files, and what the links to the other two sites work out.
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { addDays, blank, fallsOn, fromLine } from '../src/lib/events.js'
import { isBirthday, kindOf, nextDue, tickOff } from '../src/lib/keep.js'
import { answer, answered, costAt, matchPlace, moneyFacts, nextPayment, toAsk, visitFor } from '../src/lib/linking.js'
import { icsTexts, readIcs, stillToCome, writeIcs } from '../src/lib/ics.js'
import { parse } from '../src/lib/understand.js'

// ---- Don't forget
const keep = (o) => blank('Mhmd', { title: 'x', ...o })
const service = keep({ kind: 'service', date: '2026-07-16', repeat: '6months' })
assert.equal(nextDue(service, '2027-01-02'), '2027-01-16')
assert.equal(nextDue(service, '2027-02-10'), '2027-01-16', 'a service not ticked off stays, overdue')
assert.equal(nextDue(service, '2027-02-20'), '2027-07-16', 'for a month at most')
assert.equal(nextDue(tickOff(service, '2027-01-10'), '2027-01-10'), '2027-07-16', 'ticked off: the next one')
assert.equal(nextDue(keep({ kind: 'birthday', date: '1990-03-11', repeat: 'yearly' }), '2027-03-12'), '2028-03-11')
assert.equal(nextDue(keep({ kind: 'renewal', date: '2027-02-14' }), '2027-03-01'), '2027-02-14', 'one that never comes back stays until it is done')
assert.equal(nextDue(tickOff(keep({ kind: 'renewal', date: '2027-02-14' }), '2027-02-10'), '2027-02-10'), '')
assert.equal(nextDue(keep({ kind: 'subscription', date: '2026-12-31', repeat: 'monthly' }), '2027-02-01'), '2027-03-31')
assert.equal(nextDue(keep({ kind: 'other', date: '2026-01-05', repeat: 'monthly', until: '2026-06-01' }), '2027-01-01'), '')
const people = [{ name: 'Mhmd', aka: [] }, { name: 'Rimo', aka: ['Rim'] }], now = new Date(2026, 11, 7, 8)
const kind = (line) => kindOf(line, parse(line, { now, me: 'Mhmd', people }).items[0], people, 'Mhmd')
assert.deepEqual(kind('Put karims birthday on nov 22'), { title: 'Karims birthday', who: 'Mhmd', kind: 'birthday', repeat: 'yearly', days: [], remind: '10080,0' })
for (const line of ['karims birthday nov 22', "Ahmad's Birthday 22/11", 'birthday of ahmad on nov 22', 'birthday ahmad nov 22', 'add birthday event for sara on march 5', 'sara bday march 5', 'bday sara 5 march', 'my birthday april 24', 'happy birthday sara march 5']) {
  const item = parse(line, { now, me: 'Mhmd', people }).items[0], e = fromLine({ ...item, ...kind(line) })
  assert.deepEqual([e.kind, e.repeat, e.days, e.start], ['birthday', 'yearly', '', ''], line)
}
for (const line of ['rimo birthday april 24', "rimo's birthday april 24", 'rim birthday 24 april']) assert.deepEqual([kind(line).title, kind(line).who], ["Rimo's birthday", 'Mhmd'], line)
for (const line of ['birthday lunch march 5', 'buy birthday cake friday', 'get a gift for sara birthday friday']) assert.equal(kind(line), null, line)
assert.equal(kind('karims birthday friday at 8'), null, 'a party with an hour is an event')
assert.deepEqual(kind('gift for rim: blue headphones'), { title: 'Blue headphones', kind: 'gift', for: 'Rimo', remind: '' })
assert.equal(kind('gift idea scarf').for, '')
assert.equal(kind('buy a gift for mum'), null)
assert.equal(kind('dinner fri 8'), null)
assert.ok(isBirthday(keep({ title: "Ahmad's Birthday", date: '2026-11-22', repeat: 'yearly' })), 'one from Google Calendar')
for (const o of [{ title: 'Karims birthday', start: '20:00', end: '21:00' }, { title: 'Birthday lunch' }, { title: 'Dinner' }]) assert.ok(!isBirthday(keep({ date: '2027-01-05', ...o })), o.title)

// ---- Our places
const places = [{ id: 'p1', name: 'Hayat Doner', status: 'visited' }, { id: 'p2', name: 'Al Abdallah', status: 'wishlist' }, { id: 'p3', name: 'Ahmad el Abdallah', status: 'visited' }]
assert.equal(matchPlace('hayat', places).id, 'p1'); assert.equal(matchPlace('HAYAT-DONER', places).id, 'p1')
assert.equal(matchPlace('al abdallah', places).id, 'p2', 'not the other Abdallah'); assert.equal(matchPlace('abdallah', places), null); assert.equal(matchPlace('', places), null)
const dinner = blank('Together', { id: 'dinner-0001', title: 'Dinner', place: 'Hayat Doner', date: '2027-01-05', start: '20:00', end: '21:00' })
const ask = (events, more = {}, clock = '12:00') => toAsk(events, { places, visits: [], ...more }, '2027-01-06', clock).map((x) => x.date)
assert.deepEqual(ask([dinner]), ['2027-01-05'])
assert.deepEqual(ask([answer(dinner, '2027-01-05', false)]), [], 'answered once is answered')
assert.ok(answered(answer(dinner, '2027-01-05', true), '2027-01-05'))
assert.deepEqual(ask([dinner], { visits: [{ id: 'm-1', placeId: 'p1', date: '2027-01-05' }] }), [], 'Money logged it already')
assert.deepEqual(ask([{ ...dinner, who: 'Mhmd' }, { ...dinner, place: 'Somewhere' }, { ...dinner, date: '2026-12-20' }]), [])
assert.deepEqual(ask([{ ...dinner, date: '2027-01-06' }]), [], 'not before it is over'); assert.deepEqual(ask([{ ...dinner, date: '2027-01-06' }], {}, '21:30'), ['2027-01-06'])
assert.deepEqual(visitFor(dinner, '2027-01-05', places[0], 'Mhmd'), { id: 'w-dinner-0001', placeId: 'p1', date: '2027-01-05', withWho: 'together', note: '', createdBy: 'Mhmd' })
assert.equal(visitFor({ ...dinner, repeat: 'weekly' }, '2027-01-05', places[0], 'Mhmd').id, 'w-dinner-0001-2027-01-05')

// ---- Money
const facts = moneyFacts({
  categories: [{ id: 'food', name: 'Food', parentId: null }, { id: 'food.dinner', name: 'Dinner', parentId: 'food' }, { id: 'subs', name: 'Subscriptions', parentId: null }],
  goals: { '2026-07': { food: 200 }, '2026-12': {} },
  settings: { recurring: [{ id: 'r1', type: 'expense', amount: 9.99, day: 31, place: 'Netflix' }, { id: 'r2', type: 'income', amount: 1000, day: 1 }, { id: 'r3', type: 'expense', amount: 5, day: 2, stopped: true }] },
  entries: [['2026-12-01', 20], ['2026-12-10', 24], ['2026-11-01', 90]].map(([date, amount]) => ({ type: 'expense', date, month: date.slice(0, 7), amount, categoryId: 'food.dinner', place: 'Hayat Doner' })),
}, new Date(2026, 11, 15))
assert.deepEqual(facts.subs, [{ id: 'r1', title: 'Netflix', day: 31, amount: 9.99 }])
assert.deepEqual(costAt('hayat doner', facts), { usual: 24, times: 3, cat: 'food', category: 'Food', left: 156 })
assert.equal(costAt('nowhere', facts), null)
assert.equal(nextPayment(31, '2027-02-03'), '2027-02-28'); assert.equal(nextPayment(5, '2026-12-30'), '2027-01-05'); assert.equal(nextPayment(30, '2026-12-30'), '2026-12-30')

// ---- a file from Google Calendar
const file = `BEGIN:VCALENDAR
VERSION:2.0
X-WR-TIMEZONE:Asia/Beirut
BEGIN:VEVENT
DTSTART:20270108T180000Z
DTEND:20270108T193000Z
UID:a@google.com
SUMMARY:Dinner\\, with
  friends
LOCATION:Hayat Doner\\, Beirut
DESCRIPTION:<b>Bring</b> cake\\nand flowers
BEGIN:VALARM
TRIGGER:-PT30M
DESCRIPTION:This is an event reminder
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Beirut:20261203T220000
DTEND;TZID=Asia/Beirut:20261203T230000
RRULE:FREQ=WEEKLY;BYDAY=TH
EXDATE;TZID=Asia/Beirut:20261210T220000
UID:volley
SUMMARY:Volleyball
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Beirut:20261218T210000
DTEND;TZID=Asia/Beirut:20261218T220000
RECURRENCE-ID;TZID=Asia/Beirut:20261217T220000
UID:volley
SUMMARY:Volleyball
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261221
DTEND;VALUE=DATE:20261223
UID:chalet
SUMMARY:Chalet
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Beirut:20261207T094000
DTEND;TZID=Asia/Beirut:20261207T100000
RRULE:FREQ=WEEKLY;COUNT=5;BYDAY=MO,TU,TH,FR
UID:standup
SUMMARY:Stand up
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Asia/Beirut:20261208T180000
DTEND;TZID=Asia/Beirut:20261208T190000
RRULE:FREQ=WEEKLY;INTERVAL=2
UID:odd
SUMMARY:Every second Tuesday
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=America/New_York:20270110T170000
DURATION:PT3H
UID:call
SUMMARY:Late call
END:VEVENT
BEGIN:VEVENT
DTSTART:20270111T100000Z
DTEND:20270111T110000Z
UID:gone
STATUS:CANCELLED
SUMMARY:Cancelled
END:VEVENT
END:VCALENDAR`.replace(/\n/g, '\r\n')
const got = readIcs(file, { who: 'Mhmd', falls: fallsOn })
const by = (t) => got.events.filter((e) => e.title === t)
assert.deepEqual(got.odd, ['Every second Tuesday'])
assert.deepEqual(got.events.map((e) => e.title), ['Dinner, with friends', 'Volleyball', 'Volleyball', 'Chalet', 'Stand up', 'Late call'])
let e = got.events[0]
assert.deepEqual([e.date, e.start, e.end, e.place, e.note], ['2027-01-08', '20:00', '21:30', 'Hayat Doner, Beirut', 'Bring cake\nand flowers'], "its own words, not the reminder's")
assert.deepEqual([by('Volleyball')[0].repeat, by('Volleyball')[0].days, by('Volleyball')[0].skip], ['weekly', '4', '2026-12-10,2026-12-17'])
assert.deepEqual([by('Volleyball')[1].date, by('Volleyball')[1].start, by('Volleyball')[1].repeat], ['2026-12-18', '21:00', ''])
assert.deepEqual([by('Chalet')[0].date, by('Chalet')[0].endDate, by('Chalet')[0].start], ['2026-12-21', '2026-12-22', ''])
assert.equal(by('Stand up')[0].until, '2026-12-14', 'five times, then no more')
assert.deepEqual([by('Late call')[0].date, by('Late call')[0].start, by('Late call')[0].end], ['2027-01-11', '00:00', '03:00'], 'New York time, in ours')
assert.deepEqual(readIcs(file, { who: 'Mhmd', falls: fallsOn }).events.map((x) => x.id), got.events.map((x) => x.id), 'the same ids every time')
assert.equal(new Set(got.events.map((x) => x.id)).size, 6)
assert.ok(got.events.every((x) => /^[\w-]{8,40}$/.test(x.id)))
assert.deepEqual(got.events.filter((x) => stillToCome(x, '2026-12-30')).map((x) => x.title), ['Dinner, with friends', 'Volleyball', 'Late call'])

// out to a file and back in again, the events fall on the same days
const ours = [...got.events, blank('Rimo', { title: 'Séance; très longue, avec un nom qui dépasse largement la ligne permise ça', date: '2026-12-31', repeat: 'monthly', until: '2027-06-01' }), service]
const text = writeIcs(ours)
assert.ok(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75))
const again = readIcs(text, { who: 'Mhmd', falls: fallsOn })
assert.deepEqual(again.odd, [])
for (const [i, a] of ours.entries()) {
  const b = again.events[i]
  assert.equal(b.title, a.title)
  for (let d = '2026-12-01'; d < '2027-08-01'; d = addDays(d, 1)) assert.equal(fallsOn(b, d), fallsOn(a, d), a.title + d)
}

// Google's zip, with the names of the calendars inside
const name = Buffer.from('me@gmail.com.ics'), body = Buffer.from(file), packed = deflateRawSync(body)
const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26)
const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(8, 10); central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(body.length, 24); central.writeUInt16LE(name.length, 28)
const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + packed.length, 16)
const zip = Buffer.concat([local, name, packed, central, name, end])
const inside = await icsTexts(new Uint8Array(zip).buffer)
assert.equal(inside.length, 1); assert.equal(inside[0].text, file)
assert.equal((await icsTexts(new Uint8Array(body).buffer))[0].text, file)
console.log("Don't forget, calendar file and link checks passed")
