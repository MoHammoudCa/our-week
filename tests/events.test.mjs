// Events in the sheet's script, the copy each phone keeps, and repeating events.
import assert from 'node:assert/strict'
import { fakeGoogle } from './fake-google.mjs'
import { makeStore } from '../src/lib/store.js'
import { addDays, blank, canCancel, copyTo, days, endBefore, fallsOn, fromLine, fromSheet, isOff, setOff, toSheet, without } from '../src/lib/events.js'
import { parse } from '../src/lib/quick.js'
import { writeIcs } from '../src/lib/ics.js'

const g = fakeGoogle()
g.props.set('password', 'sahlab-with-cinnamon')
g.setup()
const token = (who) => g.raw({ action: 'hello', who, password: 'sahlab-with-cinnamon' }).token
const mhmd = token('Mhmd'), rimo = token('Rimo')
const sync = (t, ops = [], since = 0) => g.raw({ action: 'sync', token: t, ops, since })

// ---- the script ----
assert.equal(g.raw({ action: 'sync', ops: [] }).error, 'signin', 'no token, no events')
const dinner = blank('Together', { id: 'dinner-0001', title: 'Dinner at Hayat Doner', date: '2026-12-30', start: '19:30', end: '20:30', place: 'Hayat Doner' })
let r = sync(mhmd, [dinner])
assert.deepEqual(r.refused, [])
assert.equal(r.events.length, 1)
assert.equal(r.events[0].by, 'Mhmd', 'the script writes down who added it')
assert.equal(r.events[0].title, 'Dinner at Hayat Doner')
const first = r.at

// the other phone gets it, and only what is new after that
g.later(1000)
r = sync(rimo)
assert.equal(r.events.length, 1)
assert.equal(sync(rimo, [], r.at).events.length, 0)

// an edit by the other one keeps who added it
g.later(1000)
r = sync(rimo, [{ ...dinner, start: '20:00', end: '21:00', by: 'Rimo', added: 5 }], first)
assert.equal(r.events[0].start, '20:00')
assert.equal(r.events[0].by, 'Mhmd', 'a phone cannot rewrite who added an event')
assert.equal(g.rows('Events').length, 1, 'an edit changes the row, it does not add one')

// everything that must be refused
const bad = (change, why) => assert.deepEqual(sync(mhmd, [{ ...dinner, id: 'bad-00001', ...change }]).refused, ['bad-00001'], why)
bad({ title: '' }, 'no title')
bad({ who: 'Sara' }, 'someone who is not one of the two')
bad({ date: '2026-02-30' }, 'a day that does not exist')
bad({ date: '30/12/2026' }, 'a date in another shape')
bad({ start: '25:00' }, 'an hour that does not exist')
bad({ end: '19:00' }, 'ending before it starts')
bad({ start: '', end: '20:00' }, 'an end with no start')
bad({ repeat: 'hourly' }, 'an unknown repeat')
bad({ days: '1,7', repeat: 'weekly' }, 'a weekday that does not exist')
bad({ days: '1' }, 'weekdays on an event that does not repeat')
bad({ until: '2026-12-01', repeat: 'weekly' }, 'ending before it starts')
bad({ skip: '2026-12-31,nope', repeat: 'daily' }, 'a skipped day that is not a date')
bad({ endDate: '2026-12-29', start: '', end: '' }, 'a last day before the first')
bad({ remind: 'soon' }, 'a reminder that is not minutes')
bad({ date: '', start: '', end: '' , repeat: 'weekly' }, 'no date but repeating')
assert.deepEqual(sync(mhmd, [{ ...dinner, id: 'short' }]).refused, ['short'], 'an id too short to be one of ours')
assert.deepEqual(sync(mhmd, [null, 'x', 7]).refused.length, 3, 'rubbish is refused, not crashed on')
assert.equal(g.rows('Events').length, 1, 'nothing refused was written')
// text that a spreadsheet would run as a formula is kept as text
r = sync(mhmd, [{ ...dinner, id: 'formula-01', title: '=HYPERLINK("http://x")', note: '+1' }])
assert.equal(r.events.find((e) => e.id === 'formula-01').title, '=HYPERLINK("http://x")')
// something to do with no day yet, and a trip over several days
assert.deepEqual(sync(mhmd, [blank('Mhmd', { id: 'todo-00001', title: 'Fix the car mirror', remind: '' }), blank('Together', { id: 'chalet-001', title: 'Chalet', date: '2026-12-21', endDate: '2026-12-22' })]).refused, [])

// deleting leaves a marked row, so the other phone hears about it
g.later(1000)
const before = sync(rimo).at
g.later(1000)
sync(mhmd, [{ id: 'formula-01', del: true }])
r = sync(rimo, [], before)
assert.equal(r.events.length, 1)
assert.ok(r.events[0].deleted > 0)
assert.deepEqual(sync(mhmd, [{ id: 'never-existed', del: true }]).refused, [], 'deleting what is not there is not an error')
// the same event twice in one request: the second is an edit of the first
g.later(1000)
r = sync(mhmd, [blank('Mhmd', { id: 'twice-0001', title: 'One', date: '2027-01-02' }), blank('Mhmd', { id: 'twice-0001', title: 'Two', date: '2027-01-02' })])
assert.equal(g.rows('Events').filter((row) => row[0] === 'twice-0001').length, 1)
assert.equal(r.events.find((e) => e.id === 'twice-0001').title, 'Two')
// past the sheet's first 1000 rows
const many = Array.from({ length: 200 }, (_, i) => blank('Mhmd', { id: 'bulk-' + String(i).padStart(5, '0'), title: 'Event ' + i, date: '2027-02-01' }))
for (let i = 0; i < 6; i++) assert.deepEqual(sync(mhmd, many.map((e) => ({ ...e, id: e.id + '-' + i }))).refused, [])
assert.ok(g.rows('Events').length > 1000)
assert.deepEqual(g.log.filter((l) => String(l).startsWith('error')), [], 'nothing went wrong in the script')

// ---- two phones ----
const g2 = fakeGoogle()
g2.props.set('password', 'sahlab-with-cinnamon'); g2.setup()
function phone(who) {
  const kept = new Map(), t = g2.raw({ action: 'hello', who, password: 'sahlab-with-cinnamon' }).token
  const p = { online: true, kept }
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }
  const send = async (body) => {
    if (!p.online) throw new Error('offline')
    const out = g2.raw({ ...body, token: t })
    if (out.error) throw new Error(out.error)
    return out
  }
  p.open = () => { p.store = makeStore({ storage, send }); return p.store }
  p.open()
  p.titles = () => p.store.get().events.map((e) => e.title).sort()
  return p
}
const his = phone('Mhmd'), hers = phone('Rimo')

await his.store.put(blank('Mhmd', { title: 'Volleyball', date: '2026-12-31', start: '22:00', end: '23:00' }))
await hers.store.sync()
assert.deepEqual(hers.titles(), ['Volleyball'], 'added on one phone, shown on the other')

// airplane mode: it shows on her phone at once, waits, survives closing the app, and arrives when she is back
hers.online = false
g2.later(1000)
await hers.store.put(blank('Rimo', { title: 'Class', date: '2026-12-31', start: '18:00', end: '20:00' }))
assert.deepEqual(hers.titles(), ['Class', 'Volleyball'])
assert.equal(hers.store.get().waiting, 1)
assert.equal(hers.store.get().problem, 'offline')
await his.store.sync()
assert.deepEqual(his.titles(), ['Volleyball'], 'not on his phone yet')
hers.open()   // the app was closed and opened again, still offline
assert.equal(hers.store.get().waiting, 1, 'the unsent change is still there')
assert.deepEqual(hers.titles(), ['Class', 'Volleyball'])
hers.online = true
g2.later(1000)
await hers.store.sync()
assert.equal(hers.store.get().waiting, 0)
await his.store.sync()
assert.deepEqual(his.titles(), ['Class', 'Volleyball'])

// an edit and a delete cross over
g2.later(1000)
const volleyball = his.store.get().events.find((e) => e.title === 'Volleyball')
await his.store.put({ ...volleyball, start: '21:00', end: '22:00' })
g2.later(1000)
await hers.store.sync()
assert.equal(hers.store.get().events.find((e) => e.title === 'Volleyball').start, '21:00')
await hers.store.remove(volleyball.id)
g2.later(1000)
await his.store.sync()
assert.deepEqual(his.titles(), ['Class'])
// added and deleted while offline: nothing is left behind
his.online = false
const gone = blank('Mhmd', { title: 'Never mind', date: '2027-01-05' })
await his.store.put(gone); await his.store.remove(gone.id)
assert.equal(his.store.get().waiting, 1, 'one request, not two')
his.online = true
await his.store.sync()
await hers.store.sync()
assert.deepEqual(hers.titles(), ['Class'])
// something the sheet refuses is taken back off the phone, and the rest is untouched
g2.later(1000)
await his.store.put(blank('Mhmd', { title: 'Bad day', date: '2026-13-40' }))
assert.deepEqual(his.titles(), ['Class'])
assert.equal(his.store.get().waiting, 0)
// signing out leaves nothing on the phone
his.store.clear()
assert.equal(his.kept.size, 0)
assert.deepEqual(his.titles(), [])

// ---- repeating ----
const weekly = blank('Mhmd', { title: 'Volleyball', date: '2026-12-03', start: '22:00', end: '23:00', repeat: 'weekly', days: '4' })
assert.ok(fallsOn(weekly, '2026-12-03') && fallsOn(weekly, '2026-12-31') && fallsOn(weekly, '2027-01-07'))
assert.ok(!fallsOn(weekly, '2026-11-26'), 'not before it starts')
assert.ok(!fallsOn(weekly, '2026-12-30'))
assert.ok(!fallsOn(without(weekly, '2026-12-31'), '2026-12-31'), 'one day taken out')
assert.ok(fallsOn(without(weekly, '2026-12-31'), '2027-01-07'))
const ended = endBefore(weekly, '2026-12-31')
assert.ok(fallsOn(ended, '2026-12-24') && !fallsOn(ended, '2026-12-31'), 'this one and the ones after are gone, the earlier ones stay')
const moved = copyTo(weekly, '2026-12-29', { days: '2' })
assert.notEqual(moved.id, weekly.id)
assert.ok(fallsOn(moved, '2026-12-29') && fallsOn(moved, '2027-01-05') && !fallsOn(moved, '2026-12-31'))
const standup = blank('Mhmd', { title: 'Stand up', date: '2026-12-07', start: '09:40', end: '10:40', repeat: 'weekly', days: '1,2,4,5' })
assert.deepEqual(days([standup], '2026-12-07', '2026-12-13').filter((d) => d.events.length).map((d) => d.date), ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11'])
assert.ok(fallsOn(blank('Mhmd', { date: '2026-12-01', repeat: 'daily', until: '2026-12-03' }), '2026-12-03'))
assert.ok(!fallsOn(blank('Mhmd', { date: '2026-12-01', repeat: 'daily', until: '2026-12-03' }), '2026-12-04'))
const rent = blank('Together', { date: '2026-12-31', repeat: 'monthly' })
assert.ok(fallsOn(rent, '2027-01-31') && !fallsOn(rent, '2027-02-28'), 'a month with no 31st has no rent day')
const birthday = blank('Together', { date: '2026-11-22', repeat: 'yearly' })
assert.ok(fallsOn(birthday, '2027-11-22') && !fallsOn(birthday, '2027-12-22'))
const chalet = blank('Together', { date: '2026-12-21', endDate: '2026-12-22' })
assert.ok(fallsOn(chalet, '2026-12-21') && fallsOn(chalet, '2026-12-22') && !fallsOn(chalet, '2026-12-23'))
assert.ok(!fallsOn(blank('Mhmd', { title: 'No day yet' }), '2026-12-30'))
// across the clock change in March, a weekly event stays on its day
assert.equal(addDays('2027-03-27', 1), '2027-03-28')
assert.equal(addDays('2027-03-28', 1), '2027-03-29')
// all-day first, then by the clock
assert.deepEqual(days([standup, { ...chalet, date: '2026-12-07', endDate: '', title: 'All day' }, blank('Rimo', { title: 'Early', date: '2026-12-07', start: '07:00', end: '08:00' })], '2026-12-07', '2026-12-07')[0].events.map((e) => e.title), ['All day', 'Early', 'Stand up'])

// a line from the box, saved as it was read, is accepted by the script
const g3 = fakeGoogle(); g3.props.set('password', 'sahlab-with-cinnamon'); g3.setup()
const t3 = g3.raw({ action: 'hello', who: 'Mhmd', password: 'sahlab-with-cinnamon' }).token
const now = new Date(2026, 11, 7, 8)
for (const line of ['Add inmind every tuesday 2-5 and friday 9:30-12:30 of this month', 'Add chalet 21-22', 'Stand up becomes daily at 9:40 except Wednesday', 'Sobheye m3 7amete', 'Put karims birthday on nov 22', 'dinner fri 8 with rimo']) {
  const items = parse(line, { now, me: 'Mhmd', people: [{ name: 'Mhmd' }, { name: 'Rimo', aka: ['Rim'] }] }).items.map(fromLine)
  assert.deepEqual(g3.raw({ action: 'sync', token: t3, ops: items }).refused, [], line)
}

console.log('event checks passed')

// ---- cancelled: crossed out in the app, left out by the script ----
{
  const sheet = (e) => { const { refused, events } = sync(mhmd, [toSheet(e)], r.at); assert.deepEqual(refused, [], 'the script takes it as it is'); return events.find((x) => x.id === e.id) }
  const same = (a, b, why) => { for (const k of Object.keys(blank('Mhmd'))) assert.equal(a[k], b[k], `${why}: ${k}`) }
  const meal = blank('Together', { id: 'off-00001', title: 'Dinner', date: '2027-03-05', start: '20:00', end: '21:00', went: '2027-03-01y' })
  const trip = blank('Together', { id: 'off-00002', title: 'Chalet', date: '2027-03-26', endDate: '2027-03-29' })
  const film = blank('Together', { id: 'off-00003', title: 'Film', date: '2027-03-04', start: '21:00', end: '23:00', repeat: 'weekly', days: '4', skip: '2027-03-11' })
  for (const [e, date] of [[meal, '2027-03-05'], [trip, '2027-03-27'], [film, '2027-03-18']]) {
    const off = setOff(e, date, true), row = sheet(off), back = fromSheet(row)
    assert.ok(!fallsOn(row, date), e.title + ': not in the sheet on that day, so no reminder and not in a widget')
    same(back, off, e.title)
    assert.ok(isOff(back, date) && fallsOn(back, date), 'in the app it is still there')
    same(fromSheet(sheet(setOff(back, date, false))), e, e.title + ' put back')
  }
  const two = fromSheet(toSheet(setOff(film, '2027-03-18', true)))
  assert.ok(!isOff(two, '2027-03-25'), 'the other days are on')
  const gone = fromSheet(toSheet(without(two, '2027-03-18')))
  assert.ok(!fallsOn(gone, '2027-03-18') && !gone.off, 'a cancelled day can be deleted')
  const stayed = fromSheet(toSheet(without({ ...film, went: '2027-03-04n' }, '2027-03-04')))
  assert.ok(!stayed.off && !fallsOn(stayed, '2027-03-04'), 'deleting a day you did not go to is not cancelling it')
  assert.ok(canCancel(meal, '2027-03-05') && !canCancel({ ...meal, kind: 'renewal' }, '2027-03-05') && !canCancel(film, '2027-03-05'))
  assert.ok(!canCancel({ ...trip, endDate: '2028-01-01' }, '2027-03-27'))
  assert.ok(!writeIcs([setOff(meal, '', true)]).includes('BEGIN:VEVENT') && writeIcs([two]).includes('EXDATE;TZID=Asia/Beirut:20270318'))
}
