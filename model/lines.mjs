// Lines to judge the one-line box on. Claude wrote them; they are not real lines from the two of you
// (those are the 38 in tests/quick.test.mjs). None of them is used in training.
// Now is Monday 7 December 2026, 8:00. "title | date | time | extras". Extras: together, @place, repeat, change.
export const practice = [
  ['dinner w rimo friday 8', 'dinner | 2026-12-11 | 20:00-21:00 | together'],
  ['me and rimo are going to the cinema on saturday at 9', 'cinema | 2026-12-12 | 21:00-22:00 | together'],
  ['i have a dentist appointment on thursday at 10:30', 'dentist appointment | 2026-12-10 | 10:30-11:30'],
  ['dont forget to pick up the cake tomorow at 5', 'pick up the cake | 2026-12-08 | 17:00-18:00'],
  ['bukra gym 3al 6', 'gym | 2026-12-08 | 18:00-19:00'],
  ['meeting with dr watfa wensday 11', 'meeting with dr watfa | 2026-12-09 | 11:00-12:00'],
  ['we have lunch at teta on sunday at 1', 'lunch at teta | 2026-12-13 | 13:00-14:00'],
  ['fast and furious sat 9pm', 'fast and furious | 2026-12-12 | 21:00-22:00'],
  ['toy story 3 on friday at 7', 'toy story 3 | 2026-12-11 | 19:00-20:00'],
  ['math 201 exam thursday 9 am', 'math 201 exam | 2026-12-10 | 09:00-10:00'],
  ['gym tomorrow at 7 then groceries at 9 pm', 'gym | 2026-12-08 | 19:00-20:00 + groceries | 2026-12-08 | 21:00-22:00'],
  ['football tuesday 8pm, barber wednesday 5pm', 'football | 2026-12-08 | 20:00-21:00 + barber | 2026-12-09 | 17:00-18:00'],
  ['can you add a haircut for thursday at 6 pm', 'haircut | 2026-12-10 | 18:00-19:00'],
  ['remind me to call the bank tomorrow at 10', 'call the bank | 2026-12-08 | 10:00-11:00'],
  ['push the dentist to friday at 4', 'dentist | 2026-12-11 | 16:00-17:00 | change'],
  ['sobhiye 3and teta jem3a 10', 'sobhiye 3and teta | 2026-12-11 | 10:00-11:00'],
  ['breakfast at 9 in the morning on saturday', 'breakfast | 2026-12-12 | 09:00-10:00'],
  ['oil change half past 4 thursday', 'oil change | 2026-12-10 | 16:30-17:30'],
  ['wedding of karim and lina saturday 7pm', 'wedding of karim and lina | 2026-12-12 | 19:00-20:00'],
  ['flight to istanbul on the 23rd at 6 am', 'flight to istanbul | 2026-12-23 | 06:00-07:00'],
  ['chalet from the 26th to the 28th', 'chalet | 2026-12-26..2026-12-28 | all day'],
  ['study with sara thurs from 4 til 6', 'study with sara | 2026-12-10 | 16:00-18:00'],
  ['yoga every mon and wed 7pm', 'yoga | 2026-12-07 | 19:00-20:00 | weekly 1,3'],
  ['coffe with rimo tmrw 6:30', 'coffe | 2026-12-08 | 18:30-19:30 | together'],
  ['date with rimo at em sherif saturday 9', 'date | 2026-12-12 | 21:00-22:00 | together | @em sherif'],
  ['dinner at mayrig friday 8:30', 'dinner | 2026-12-11 | 20:30-21:30 | @mayrig'],
  ['fix the car mirror', 'fix the car mirror | |'],
  ['buy a gift for mama before friday', 'buy a gift for mama before friday | |'],
  ['project submission dec 15 11:59 pm', 'project submission | 2026-12-15 | 23:58-23:59'],
  ['mama birthday 3 january', 'mama birthday | 2027-01-03 | all day'],
  ['friday night sahra at 9', 'sahra | 2026-12-11 | 21:00-22:00'],
  ['the one with the lawyer moves to 3pm thursday', 'the one with the lawyer | 2026-12-10 | 15:00-16:00 | change'],
  ['saterday hiking 7 am', 'hiking | 2026-12-12 | 07:00-08:00'],
  ['lyom 3a 8 a3de 3and karim', 'a3de 3and karim | 2026-12-07 | 20:00-21:00'],
  ['work from home wednesday', 'work from home | 2026-12-09 | all day'],
  ['interview monday 14 at 11:30', 'interview | 2026-12-14 | 11:30-12:30'],
  ['volleyball thu 10pm for an hour and a half', 'volleyball | 2026-12-10 | 22:00-23:30'],
  ['pay rent on the 1st of every month', 'pay rent | 2027-01-01 | all day | monthly'],
  ['zumba class tuesdays at 6', 'zumba class | 2026-12-08 | 18:00-19:00 | weekly 2'],
  ['drop the car at the garage tomorrow 8:30 am', 'drop the car | 2026-12-08 | 08:30-09:30 | @garage'],
]
export const sealed = [
  ['rimo and i have dinner thursday at 8', 'dinner | 2026-12-10 | 20:00-21:00 | together'],
  ['going to the doctor tmrw 11:15', 'doctor | 2026-12-08 | 11:15-12:15'],
  ['i need to renew my passport on wednesday at 9 am', 'renew my passport | 2026-12-09 | 09:00-10:00'],
  ['pls put basketball on thurday 9 pm', 'basketball | 2026-12-10 | 21:00-22:00'],
  ['bokra ghada 3and ahle 3al 2', 'ghada 3and ahle | 2026-12-08 | 14:00-15:00'],
  ['ocean 11 movie saturday 8:30', 'ocean 11 movie | 2026-12-12 | 20:30-21:30'],
  ['beauty and the beast friday 7 pm', 'beauty and the beast | 2026-12-11 | 19:00-20:00'],
  ['physics 212 final on the 16th at 8 am', 'physics 212 final | 2026-12-16 | 08:00-09:00'],
  ['laundry sat 11 am and barbecue sat 6 pm', 'laundry | 2026-12-12 | 11:00-12:00 + barbecue | 2026-12-12 | 18:00-19:00'],
  ['nails at 4 then coffee with nour at 6 tomorrow', 'nails | 2026-12-08 | 16:00-17:00 + coffee with nour | 2026-12-08 | 18:00-19:00'],
  ['shift the interview to monday 14 dec 10 am', 'interview | 2026-12-14 | 10:00-11:00 | change'],
  ['swimming at 7 in the evening on tuesday', 'swimming | 2026-12-08 | 19:00-20:00'],
  ['bank quarter to 11 thursday', 'bank | 2026-12-10 | 10:45-11:45'],
  ['engagement party of omar and dana dec 19 8pm', 'engagement party of omar and dana | 2026-12-19 | 20:00-21:00'],
  ['faraya trip from dec 27 to dec 29', 'faraya trip | 2026-12-27..2026-12-29 | all day'],
  ['tutoring wed from 5:30 till 7', 'tutoring | 2026-12-09 | 17:30-19:00'],
  ['pilates every sat and sun 10 am', 'pilates | 2026-12-12 | 10:00-11:00 | weekly 0,6'],
  ['brunch w rim sunday 11:30', 'brunch | 2026-12-13 | 11:30-12:30 | together'],
  ['lunch at swiss butter friday 2', 'lunch | 2026-12-11 | 14:00-15:00 | @swiss butter'],
  ['dinner with rimo at liza saturday 8:30', 'dinner | 2026-12-12 | 20:30-21:30 | together | @liza'],
  ['clean the balcony', 'clean the balcony | |'],
  ['return the library books', 'return the library books | |'],
  ['rent payment january 5', 'rent payment | 2027-01-05 | all day'],
  ['tuseday car inspection 9:30', 'car inspection | 2026-12-08 | 09:30-10:30'],
  ['khamis football 3a 9', 'football | 2026-12-10 | 21:00-22:00'],
  ['the haircut becomes friday 5 pm', 'haircut | 2026-12-11 | 17:00-18:00 | change'],
  ['conference dec 14-16', 'conference | 2026-12-14..2026-12-16 | all day'],
  ['tomorrow i have a presentation at 1:15 for 20 mins', 'presentation | 2026-12-08 | 13:15-13:35'],
  ['watch the match tonight 10', 'watch the match | 2026-12-07 | 22:00-23:00'],
  ['guitar lessons mondays 6 pm', 'guitar lessons | 2026-12-07 | 18:00-19:00 | weekly 1'],
  ['pick up mama from the airport sunday 3 am', 'pick up mama from the airport | 2026-12-13 | 03:00-04:00'],
  ['the batman sunday at 9 with rimo', 'the batman | 2026-12-13 | 21:00-22:00 | together'],
]
export const now = new Date(2026, 11, 7, 8, 0)
export const options = { now, me: 'Mhmd', people: [{ name: 'Mhmd', aka: [] }, { name: 'Rimo', aka: ['Rim'] }],
  places: [{ name: 'Hayat Doner' }, { name: 'Coffee Van', aka: ['cv'] }, { name: 'Qahwa House' }] }
const bare = (t) => t.toLowerCase().replace(/^(?:the|a|an|my) /, '').trim()
// a place counts either in its own field or left in the title ("dinner at mayrig")
const plain = (t) => bare(t).replace(/ (?:at|in) (?:the )?/g, ' ')
export function score(set, parse, log) {
  let ok = 0
  for (const [line, want] of set) {
    const r = parse(line, options)
    const wants = want.split(' + ').map((w) => w.split('|').map((x) => x.trim()))
    const good = r.items.length === wants.length && wants.every(([title, date, time, ...x], i) => {
      const e = r.items[i], place = (x.find((v) => v[0] === '@') || '').slice(1), rep = x.find((v) => /^(week|month|year|dai)/.test(v)) || ''
      return plain([e.title, e.place].filter(Boolean).join(' ')) === plain([title, place].filter(Boolean).join(' '))
        && (e.endDate ? `${e.date}..${e.endDate}` : e.date) === date
        && (e.start ? `${e.start}-${e.end}` : e.date ? 'all day' : '') === time
        && (e.who === 'Together') === x.includes('together') && r.change === x.includes('change')
        && `${e.repeat} ${e.days.join(',')}`.trim() === rep
    })
    if (good) ok++
    else if (log) console.log('  ✗', line, '\n     got ', r.items.map((e) => [e.title, e.endDate ? e.date + '..' + e.endDate : e.date, e.start && e.start + '-' + e.end, e.who === 'Together' ? 'together' : '', e.place && '@' + e.place, e.repeat, r.change ? 'change' : ''].filter(Boolean).join(' | ')).join(' + '))
  }
  return ok
}
