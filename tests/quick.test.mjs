// The one-line box, checked against the 38 lines in week/phrases.md and what each one meant.
import assert from 'node:assert/strict'
import { key, parse as rules } from '../src/lib/quick.js'
import { parse as model } from '../src/lib/understand.js'
import { practice, score, sealed } from '../model/lines.mjs'

// `node tests/quick.test.mjs rules` checks the older rules alone; without it, what the app really uses: the model, with the rules behind it
const alone = process.argv[2] === 'rules'
const parse = alone ? rules : model

const people = [{ name: 'Mhmd', aka: [] }, { name: 'Rimo', aka: ['Rim'] }]
const places = [{ name: 'Hayat Doner' }, { name: 'Coffee Van', aka: ['cv'] }, { name: 'Qahwa House' }]
// Monday 7 December 2026, 8:00 in the morning
const monday = new Date(2026, 11, 7, 8, 0)
const read = (line, more = {}) => parse(line, { now: monday, me: 'Mhmd', people, places, ...more })

// [line number, the line, what it should become]. A string is "title | date | start-end".
const lines = [
  [1, 'Add dinner on friday at 8', 'Dinner | 2026-12-11 | 20:00-21:00'],
  [2, 'Add date today at 7:30', 'Date | 2026-12-07 | 19:30-20:30'],
  [3, 'Add gym today at 6', 'Gym | 2026-12-07 | 18:00-19:00'],
  [4, 'Add gym today at 9:30', 'Gym | 2026-12-07 | 09:30-10:30'],
  [5, 'Add infinity war today at like 9', 'Infinity war | 2026-12-07 | 21:00-22:00'],
  [6, 'Add black widow today at 8:30', 'Black widow | 2026-12-07 | 20:30-21:30'],
  [7, 'Add home alone in dec 20 at 8:30', 'Home alone | 2026-12-20 | 20:30-21:30'],
  [8, 'Doomsday 17 8 pm', 'Doomsday | 2026-12-17 | 20:00-21:00'],
  [9, 'Home alone 20 8:30', 'Home alone | 2026-12-20 | 20:30-21:30'],
  [10, 'And Saturday at 5:50 endgame', 'Endgame | 2026-12-12 | 17:50-18:50'],
  [11, 'Add chalet 21-22', 'Chalet | 2026-12-21..2026-12-22 | all day'],
  [12, 'Add 21 noon aub alumni', 'AUB alumni | 2026-12-21 | 12:00-13:00'],
  [15, 'Add tomorrow football at 5 pm', 'Football | 2026-12-08 | 17:00-18:00'],
  [16, 'Add sobheyye friday at 10', 'Sobheyye | 2026-12-11 | 10:00-11:00'],
  [18, 'Add end of ma3rad l ketab in 18', 'End of ma3rad l ketab | 2026-12-18 | all day'],
  [20, 'Add today at 1:30 khayyata', 'Khayyata | 2026-12-07 | 13:30-14:30'],
  [21, 'Add car wash tomorrow at 12:30', 'Car wash | 2026-12-08 | 12:30-13:30'],
  [22, 'Add baba stuff at at 2:15 and jbeil at 2:30', ['Baba stuff | 2026-12-07 | 14:15-15:15', 'Jbeil | 2026-12-07 | 14:30-15:30']],
  [23, 'Add sara tomorrow at 7:30 pm', 'Sara | 2026-12-08 | 19:30-20:30'],
  [24, 'Add tomorrow sara at 5', 'Sara | 2026-12-08 | 17:00-18:00'],
  [25, 'Add sara on Friday 7:45 only this week', 'Sara | 2026-12-11 | 19:45-20:45'],
  [26, 'Add lina from 9:30 to 2:30', 'Lina | 2026-12-07 | 09:30-14:30'],
  [27, 'Add business office at 9:15 for 10 mins', 'Business office | 2026-12-07 | 09:15-09:25'],
  [28, 'Add architecture quiz for friday at 4 10 mins', 'Architecture quiz | 2026-12-11 | 16:00-16:10'],
  [29, 'Add uni id to next Wednesday at 1-4', 'Uni ID | 2026-12-16 | 13:00-16:00'],
  [30, 'Add majles tomorrow at 9', 'Majles | 2026-12-08 | 21:00-22:00'],
  [31, 'Add dentist 2 nov at 10:30', 'Dentist | 2027-11-02 | 10:30-11:30'],
  [32, 'Next friday cpp exam at 8 am and db project at like 10 or so', ['CPP exam | 2026-12-18 | 08:00-09:00', 'DB project | 2026-12-18 | 10:00-11:00']],
  [33, 'Add volleyball every Tuesday at 9', 'Volleyball | 2026-12-08 | 21:00-22:00 | weekly 2'],
  [34, 'Add inmind every tuesday 2-5 and friday 9:30-12:30 of this month',
    ['Inmind | 2026-12-08 | 14:00-17:00 | weekly 2 until 2026-12-31', 'Inmind | 2026-12-11 | 09:30-12:30 | weekly 5 until 2026-12-31']],
  [35, 'Stand up becomes daily at 9:40 except Wednesday', 'Stand up | 2026-12-07 | 09:40-10:40 | weekly 1,2,4,5'],
  [36, 'change volley from tues to thurs at 10 pm', 'Volley | 2026-12-10 | 22:00-23:00'],
  [37, 'Put karims birthday on nov 22', 'Karims birthday | 2027-11-22 | all day'],
  [38, 'Move id from today to tomorrow at 3', 'ID | 2026-12-08 | 15:00-16:00'],
]

const show = (i) => [
  i.title,
  i.endDate ? `${i.date}..${i.endDate}` : i.date,
  i.start ? `${i.start}-${i.end}` : 'all day',
  ...(i.repeat ? [`${i.repeat} ${i.days.join(',')}${i.until ? ' until ' + i.until : ''}`.replace(' until', ' until').trim()] : []),
].join(' | ')

let wrong = 0
for (const [n, line, want] of lines) {
  const got = read(line).items.map(show), expected = [].concat(want)
  try { assert.deepEqual(got, expected) } catch { wrong++; console.log(`line ${n}: ${line}\n   wanted ${expected.join('  +  ')}\n   got    ${got.join('  +  ')}`) }
}
assert.equal(wrong, 0, `${wrong} of ${lines.length} lines were read differently from what they meant`)

// The four lines that are not a new event by themselves. The box reads what it can and never guesses the rest.
// 13 was a reply ("11-6") giving hours for the line before it: the hours are read, and there is no title to add.
const thirteen = read('11-6')
assert.equal(thirteen.kind, 'untitled')
assert.equal(show(thirteen.items[0]), ' | 2026-12-07 | 11:00-18:00')
// 14 explained 13 in words. It's a sentence, not an event; it only has to come out as one thing, at 6 PM.
assert.equal(read('aub alumni and chalet starts from 6').items[0].start, '18:00')
// 17 is a title with no day in it. It goes to the list with no date yet.
const seventeen = read('Sobheye m3 7amete')
assert.equal(seventeen.kind, 'todo')
assert.equal(seventeen.items[0].title, 'Sobheye m3 7amete')
// 19 meant two events at one time. The box can't know that from "and" alone, so it adds one and offers the split.
const nineteen = read('Add for tomorrow at like 11 khayata and laundry')
assert.equal(show(nineteen.items[0]), 'Khayata and laundry | 2026-12-08 | 11:00-12:00')
assert.deepEqual(nineteen.split, ['Khayata', 'Laundry'])
assert.equal(read('Add dinner on friday at 8').split, null)
// 35, 36 and 38 change an event that exists. The box says so, and still reads where it should go.
for (const line of ['Stand up becomes daily at 9:40 except Wednesday', 'change volley from tues to thurs at 10 pm', 'Move id from today to tomorrow at 3']) assert.equal(read(line).change, true, line)
assert.equal(read('Add gym today at 6').change, false)

// the line from the request for the handoff
const doner = read('dinner hayat doner wed 7:30 with rimo').items[0]
assert.equal(show(doner), 'Dinner | 2026-12-09 | 19:30-20:30')
assert.equal(doner.place, 'Hayat Doner')
assert.equal(doner.who, 'Together')
assert.equal(read('cv sat 5').items[0].title, 'Coffee Van', 'a place alone is its own title')
assert.equal(read('coffee at qahwa house 8:30 pm').items[0].title, 'Coffee')

// whose event it is
assert.equal(read('gym today at 6').items[0].who, 'Mhmd')
assert.equal(read('Rim: gym today at 6').items[0].who, 'Rimo')
assert.equal(read('rimo: gym today at 6').items[0].who, 'Rimo')
assert.equal(read('Mhmd: football tomorrow at 5 pm with rim').items[0].who, 'Together')
assert.equal(read('gym today at 6', { me: 'Rimo' }).items[0].who, 'Rimo')
assert.equal(read('lunch with sara tomorrow at 1').items[0].title, 'Lunch with sara', 'someone else stays in the title')
assert.equal(read('Add date today at 7:30').items[0].who, 'Together')

// "next" + a weekday, as it was really used. Five of the six follow the rule; the sixth was spoken, and is why the preview shows the date.
const next = (y, m, d, line) => parse(line, { now: new Date(y, m - 1, d, 10) }).items[0].date
assert.equal(next(2026, 8, 6, 'x next monday'), '2026-08-10')
assert.equal(next(2026, 9, 18, 'x next Wednesday'), '2026-09-23')
assert.equal(next(2026, 11, 24, 'x Next Wednesday'), '2026-12-02')
assert.equal(next(2026, 11, 24, 'x Next Thursday'), '2026-12-03')
assert.equal(next(2026, 11, 24, 'x Next friday'), '2026-12-04')
assert.equal(next(2026, 8, 10, 'x next Wednesday'), '2026-08-19', 'the one that meant the 12th')

// lines that came out wrong in the check of 2 January 2027
const settled = (line) => { const r = model(line, { now: new Date(2027, 0, 2, 2, 5), me: 'Mhmd', people, places: [{ name: 'Der al zahrani' }] }), i = r.items[0]; return [show(i), i.who, r.odd].filter(Boolean).join(' | ') }
if (!alone) for (const [line, want] of Object.entries({
  'dinner for both friday 8': 'Dinner | 2027-01-08 | 20:00-21:00 | Together',
  'ali birthday for both oct 9': 'Ali birthday | 2027-10-09 | all day | Together',
  'dentist for rimo tuesday 10 am': 'Dentist | 2027-01-05 | 10:00-11:00 | Rimo',
  'buy flowers for rimo friday': 'Buy flowers for rimo | 2027-01-08 | all day | Mhmd',
  'lunch with both families sunday 2': 'Lunch with both families | 2027-01-03 | 14:00-15:00 | Mhmd',
  'gym every mon wed fri 7am': 'Gym | 2027-01-04 | 07:00-08:00 | weekly 1,3,5 | Mhmd',
  'car service every 6 months': 'Car service | 2027-01-02 | all day | 6months | Mhmd',
  'haircut every 2 weeks friday 5': 'Haircut | 2027-01-08 | 17:00-18:00 | Mhmd | every 2 weeks',
  'party friday 10pm to 2am': 'Party | 2027-01-08 | 22:00-23:59 | Mhmd',
  'movie friday at 11:59 pm': 'Movie | 2027-01-08 | 23:58-23:59 | Mhmd',
  'flight friday 06:00': 'Flight | 2027-01-08 | 06:00-07:00 | Mhmd',
  'wedding 2027-06-12': 'Wedding | 2027-06-12 | all day | Mhmd',
  'trip from 10 feb until 14 feb': 'Trip | 2027-02-10..2027-02-14 | all day | Mhmd',
  '3aza der al zahrani today 3': '3aza | 2027-01-02 | 15:00-16:00 | Mhmd',
  'check oven in 30 min': 'Check oven | 2027-01-02 | 02:35-03:35 | Mhmd',
})) assert.equal(settled(line), want, line)

// a bare hour
const hour = (line, more) => read(line, more).items[0]
assert.equal(hour('lunch tomorrow at 12').start, '12:00')
assert.equal(hour('stand up tomorrow at 9').start, '09:00', 'a morning word')
assert.equal(hour('majles tomorrow at 9', { learned: { [key('majles')]: 'am' } }).start, '09:00', 'what was picked last time wins')
assert.equal(hour('majles tomorrow at 9', { learned: { [key('majles')]: 'am' } }).ampm, 'learned')
assert.equal(hour('gym tomorrow at 9:30').ampm, 'guess')
assert.equal(hour('gym tomorrow at 9:30 pm').ampm, 'said')
assert.equal(hour('volleyball thu 10pm').start, '22:00')
assert.equal(hour('dinner tomorrow 9-11 pm').start, '21:00')
assert.equal(hour('study tomorrow from 5 to 8').end, '20:00')
assert.equal(hour('study tomorrow 10:15 to 12').end, '12:00')
assert.equal(hour('study tomorrow at 5 till 7:30').end, '19:30')
assert.equal(hour('study tomorrow at 5 for 2 hrs').end, '19:00')
// typed in the afternoon: the morning has gone, so "at 9:30" today is tonight, and a bare time that has passed is tomorrow
const afternoon = new Date(2026, 11, 7, 15, 0)
assert.equal(hour('gym today at 9:30', { now: afternoon }).start, '21:30')
assert.equal(hour('dentist at 2', { now: afternoon }).date, '2026-12-08')
assert.equal(hour('friday prayer friday at 12', { now: new Date(2026, 11, 11, 15, 0) }).date, '2026-12-18', 'this Friday noon has passed')

// days and dates
const date = (line, now = monday) => parse(line, { now }).items[0].date
assert.equal(date('x dec18'), '2026-12-18')
assert.equal(date('x 24 october'), '2027-10-24')
assert.equal(date('x september 22 at 5'), '2027-09-22')
assert.equal(date('x on the 9th'), '2026-12-09')
assert.equal(date('x 3 at 5', new Date(2026, 11, 29, 9)), '2026-12-29', 'a bare small number is an hour, not a date')
assert.equal(date('x 31', new Date(2027, 1, 2, 9)), '2027-03-31', 'February has no 31st')
assert.equal(date('x 5', new Date(2026, 11, 29, 20)), '2026-12-30', '5 PM has passed today')
assert.equal(date('x 9/1 at 5'), '2027-01-09')
assert.equal(date('x this thurs'), '2026-12-10')
assert.equal(date('x day after tomorrow'), '2026-12-09')
assert.equal(date('march for science sat at 10'), '2026-12-12', 'a month name with no number is a word')

// repeating
const rep = (line) => { const i = read(line).items[0]; return `${i.repeat} ${i.days.join(',')} ${i.until}`.trim() }
assert.equal(rep('gym on tues and thurs at 6'), 'weekly 2,4')
assert.equal(read('gym on tues and thurs at 6').items.length, 1)
assert.equal(rep('medicine daily at 8 am'), 'daily')
assert.equal(rep('medicine daily at 8 am except friday'), 'weekly 0,1,2,3,4,6')
assert.equal(rep('class every weekday at 8 am until dec 15'), 'weekly 1,2,3,4,5 2026-12-15')
assert.equal(rep('duaa every thursday at 8 from now till mid december'), 'weekly 4 2026-12-15')
assert.equal(rep('rent every month on the 1st'), 'monthly')
assert.equal(read('rent every month on the 1st').items[0].date, '2027-01-01')
assert.equal(rep('karims birthday nov 22 every year'), 'yearly')

// spellings
assert.equal(key('khayata'), key('khayyata'))
assert.equal(key('Sobheyye'), key('sobheye'))
assert.notEqual(key('gym'), key('game'))

// a day tapped in the calendar is used when the line names none
assert.equal(read('gym at 6').bare, true)
assert.equal(read('gym friday at 6').bare, false)

// nothing useful typed
assert.equal(read('').kind, 'empty')
assert.equal(read('add').kind, 'todo')
assert.equal(read('   ').kind, 'empty')

console.log(`one-line box: all ${lines.length} dated lines read as they were meant, and the other 4 handled as written above`)

// new wording the model never saw in training. The rules alone get about 4 in 10 of these.
if (!alone) {
  const all = [...practice, ...sealed], ok = score(all, parse, true)
  assert.ok(ok >= all.length - 2, `only ${ok} of ${all.length} new lines read right`)
  // a word you typed is never lost, and a list isn't two events
  const title = (line) => { const r = read(line); assert.equal(r.items.length, 1, line); return `${r.items[0].title} ${r.items[0].place}`.trim() }
  assert.equal(title('lunch at swiss butter friday 2'), 'Lunch Swiss butter')
  assert.equal(title('zorblatt quxley friday 8'), 'Zorblatt quxley')
  assert.equal(title('bring rimo flowers friday 5'), 'Bring rimo flowers')
  assert.equal(title('change the tires friday 5'), 'Change the tires')
  assert.equal(title('buy milk, eggs and bread tomorrow at 6'), 'Buy milk, eggs and bread')
  assert.equal(read('change the tires friday 5').change, false)
  console.log(`one-line box: ${ok} of ${all.length} new lines read right`)
}
