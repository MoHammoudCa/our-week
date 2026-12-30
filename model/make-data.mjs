// Writes labelled practice sentences for the model. Nobody's real events are in here: every line is put together from lists.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { features, mark, tokenize, TAGS } from '../src/lib/tokens.js'

let seed = 7
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const chance = (p) => rnd() < p
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))
const pick = (a) => a[Math.floor(rnd() * a.length)]
const L = (s) => s.split('|').map((x) => x.trim())

const people = L('sara|lina|karim|nour|omar|dana|ali|maya|jad|rami|hiba|tarek|mama|baba|teta|jeddo|my sister|my brother|my cousin|the boys|the girls|the team|dr haddad|dr saad|prof khoury|the lawyer|the landlord|ahmad|hassan|zeinab|fatima|layal|3ammo|khalto|7amete|ahle|ahla|her parents|my parents|his family|the neighbours|el chabeb|george|elie|rita|yara')
const events = L(`dinner|lunch|breakfast|brunch|coffee|gym|football|basketball|volleyball|tennis|padel|swimming|yoga|pilates|zumba|hiking|run|movie|movie night|cinema|theater|concert|party|birthday|graduation|wedding|engagement|funeral|visit|meeting|team meeting|stand up|call|zoom call|interview|job interview|dentist|doctor|doctor appointment|eye doctor|blood test|checkup|physio|haircut|barber|hairdresser|nails|facial|massage|car wash|oil change|mechanic|car service|inspection|laundry|dry cleaning|groceries|shopping|errands|bank|post office|insurance|visa appointment|passport|embassy|exam|final|midterm|quiz|class|lecture|lab|tutoring|study session|project|presentation|thesis meeting|office hours|workshop|conference|seminar|training|course|training session|proctoring|deadline|flight|airport|trip|beach|mountain|picnic|barbecue|bbq|game night|playstation|match|the match|house visit|open house|appointment|photoshoot|rehearsal|choir|church|mosque|prayer|friday prayer|duaa|majles|iftar|suhoor|family lunch|family dinner|family gathering|sahra|sobhiye|sobheyye|3asrouniye|ghada|3asha|terwi2a|a3de|zyara|3ers|khetbe|3azime|mchawe|7alla2|khayyat|khayata|7akim|jem3a prayer|baba stuff|mama stuff|uni stuff|uni id|bank stuff|house stuff|water delivery|gas delivery|plumber|electrician|carpenter|cleaning|deep clean|car inspection|road trip|book fair|ma3rad|exhibition|museum|escape room|bowling|karaoke|board games|stand up comedy|play|festival|market|souk el tayeb|volunteering|blood donation|rent|rent payment|electricity bill|internet bill|report|budget review|one on one|demo|sprint planning|night shift|work|work dinner|farewell|baby shower|reunion|date night|anniversary|driving lesson|driving test|piano lesson|guitar class|french class|swimming lesson|vaccination|vet|vet appointment`)
const subjects = L('math|physics|cpp|db|ml|stats|algorithms|chemistry|biology|english|arabic|history|economics|networks|data ethics|big data|calculus|java|python')
const verbs = L('pick up|buy|call|fix|return|renew|pay|send|submit|print|clean|wash|order|book|cancel|check|finish|visit|see|drop off|get|collect|bring|prepare|review|read|write|water|sell|change|install|sign|sort|pack|move|watch|cook|take')
const objects = L('the cake|the car|flowers|the keys|my laptop|the dress|the suit|a gift|the passport|the tickets|the documents|the kids|milk|bread|the plants|the kitchen|the books|the tires|the phone screen|the light|the sink|the report|the homework|the slides|the invoice|the rent|the bill|the insurance|medicine|the medicine|a table|the hotel|the shoes|the package|my id|the id|the car mirror|my glasses|new curtains|the tv|the balcony|the wardrobe|the room|the match|the game|the new episode|the application|the contract|the photos|the lab results|photos|vitamins|cat food|the ac|the fridge|the bed')
const nouns = L('king|queen|dragon|shadow|night|star|stars|house|island|war|world|dream|dreams|fire|ice|storm|river|mountain|city|lights|ghost|soldier|hunter|wolf|lion|panther|spider|matrix|planet|apes|garden|secret|kingdom|hero|heroes|game|games|ring|rings|sea|moon|sun|sky|machine|knight|joker|witch|doctor|code|heart|silence|sinners|avatar|gladiator|inception|parasite|oppenheimer|barbie|moana|frozen|interstellar|venom|thor|hulk|endgame|creed|rocky|wicked|elf|grinch|tenet|dune|shrek|cars|coco|up|her|it|us|heat|seven|speed|friday|saturday|sunday|march|may|midnight|tomorrow|morning|day|week|noon|hour')
// for sequels: "friday 8" is a day and an hour, not a film
const calm = nouns.filter((w) => !/day|morning|march|may|midnight|tomorrow|week|noon|hour|sun|sat|up|it|us/.test(w))
const adjectives = L('last|dark|black|red|blue|silent|lost|great|little|big|good|bad|wild|iron|golden|broken|final|first|second|third|american|crazy|hidden|white|super|ultimate|living|fast|slow')
const places = L('mayrig|em sherif|the garage|garage|uni|the office|home|starbucks|the mall|city mall|abc|abc verdun|verdun|hamra|badaro|mar mikhael|downtown|jounieh|byblos|jbeil|batroun|tyre|saida|zahle|faraya|the beach|roadster|crepaway|socrate|barbar|zaatar w zeit|al falamanki|kababji|the club|the gym|teta|the hospital|clemenceau|aub|lau|the library|cafe younes|urbanista|the park|the stadium|the restaurant|ristorante|la piazza|sushi place|the burger place|the coffee shop|sporting|raouche|dbayeh|le mall|the airport|the station|the embassy|bliss|tawlet|onno|casper|the bakery|my place|their place|her place|karims|saras')
const shortPlaces = L('hayat doner|cv|coffee van|qahwa house|al abdallah|stories|cremino|kyoto|mandarine|sip|kalei|blue door|green house|dar|the corner|pizza lab')
const couple = L('rimo|rim|mhmd|mohammad|rimo|layla|adam|noor|jana|sami')

// common English words, so a title can be almost anything: see words.py
const common = existsSync(process.argv[4] || '') ? JSON.parse(readFileSync(process.argv[4], 'utf8')) : nouns
const syll = L('ka|ri|mo|ta|sha|le|ba|nor|vi|zen|el|da|qu|pro|fi|ga|lu|tor|mi|san|re|cho|bel|wa|dou|ny|ker|ha|jo|pi|xa|or|un|st|gr')
const made = () => Array.from({ length: int(2, 3) }, () => pick(syll)).join('')
function title() {
  const r = rnd()
  let t
  if (r < 0.30) t = pick(events)
  else if (r < 0.36) t = `${pick(events)} ${pick(['with', 'with', 'for', 'm3', '3and'])} ${pick(people)}`
  else if (r < 0.41) t = `${pick(subjects)}${chance(0.3) ? ' ' + int(101, 499) : ''} ${pick(['exam', 'final', 'quiz', 'project', 'class', 'lab', 'midterm', 'assignment', 'presentation', 'session'])}`
  else if (r < 0.53) t = `${pick(verbs)} ${pick(objects)}${chance(0.25) ? ' ' + pick(['for', 'from', 'to', 'with']) + ' ' + pick([...people, 'the shop', 'the airport', 'work', 'the bank', 'uni', 'the tailor']) : ''}`
  else if (r < 0.58) t = pick(people)
  else if (r < 0.62) t = `${pick(verbs)} ${pick(people)}${chance(0.35) ? ' from ' + pick(['the airport', 'work', 'uni', 'school', 'the station', 'home']) : ''}`
  else if (r < 0.65) t = `${pick(people)}${pick(['s', ' ', '\'s'])}${pick([' birthday', ' wedding', ' graduation', ' party', ' engagement'])}`
  else if (r < 0.68) t = `${pick(['wedding', 'engagement', 'engagement party', 'birthday', 'party', 'graduation', 'dinner'])} of ${pick(people)}${chance(0.6) ? ' and ' + pick(people) : ''}`
  else if (r < 0.71) t = `${pick(events)} and ${pick(events)}`
  else if (r < 0.76) t = `${chance(0.5) ? 'the ' : ''}${pick(adjectives)} ${pick(nouns)}`
  else if (r < 0.79) t = `${chance(0.4) ? 'the ' : ''}${pick(nouns)} ${pick(['of', 'of the', 'and', 'and the', 'in the', 'in', 'for', 'at the', 'on the'])} ${pick(nouns)}`
  else if (r < 0.80) t = `${chance(0.3) ? 'the ' : ''}${pick(calm)}${chance(0.3) ? ' ' + pick(calm) : ''} ${int(1, 13)}`
  else if (r < 0.81) t = pick(nouns)
  else if (r < 0.90) t = Array.from({ length: pick([1, 1, 1, 2, 2, 3]) }, () => pick(common)).join(' ')
  else if (r < 0.93) t = Array.from({ length: int(1, 2) }, made).join(' ')
  else if (r < 0.96) t = `${pick(events)} ${made()}`
  else if (r < 0.98) t = `${made()} ${pick(['trip', 'event', 'meetup', 'party', 'exam', 'stuff', 'movie', 'appointment'])}`
  else t = `${pick(['end of', 'start of', 'last day of', 'first day of'])} ${pick(events)}`
  return t.replace(/\s+/g, ' ')
}

const DAY = [L('sunday|sun|sunday|ahad|a7ad'), L('monday|mon|monday|tnen'), L('tuesday|tues|tue|tleta'), L('wednesday|wed|wednesday|orb3a'), L('thursday|thurs|thu|thur|khamis'), L('friday|fri|friday|jem3a'), L('saturday|sat|saturday|sabet')]
const EN = L('sunday|monday|tuesday|wednesday|thursday|friday|saturday')
const MON = L('january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec')
function typo(w) {
  if (w.length < 5) return w
  const i = int(1, w.length - 2), r = rnd()
  if (r < 0.35) return w.slice(0, i) + w.slice(i + 1)
  if (r < 0.65) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)
  if (r < 0.85) return w.slice(0, i) + w[i] + w.slice(i)
  return w.slice(0, i) + pick('aeiourstnl'.split('')) + w.slice(i + 1)
}
const wd = () => { const w = chance(0.12) ? pick(pick(DAY)) : pick(DAY[int(0, 6)].slice(0, 3)); return chance(0.12) ? typo(w) : w }
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th')
const mon = () => (chance(0.06) ? typo(pick(MON)) : pick(MON))

// each piece is a list of [text, tag]; the small word in front goes with it
function day() {
  const r = rnd()
  if (r < 0.34) return [[`${chance(0.45) ? pick(['on', 'on', 'for', 'to', 'this', 'on this', 'l', 'nhar', 'nhar l']) + ' ' : ''}${wd()}`, 'D']]
  if (r < 0.54) { const w = pick(L('tomorrow|tomorrow|tomorrow|tmrw|tmw|bukra|bokra|bkra')); return [[`${chance(0.15) ? 'for ' : ''}${chance(0.12) ? typo(w) : w}`, 'D']] }
  if (r < 0.64) return [[`${chance(0.12) ? 'for ' : ''}${pick(L('today|today|today|tonight|tonight|lyom|elyom|layle'))}`, 'D']]
  if (r < 0.70) return [[`${chance(0.3) ? 'on ' : ''}next ${wd()}`, 'D']]
  if (r < 0.80) { const n = int(1, 31); return [[`${chance(0.4) ? pick(['on', 'in', 'for', 'on the']) + ' ' : ''}${pick([`${mon()} ${n}`, `${mon()} ${n}`, `${n} ${mon()}`, `${ord(n)} of ${mon()}`, `${mon()} ${ord(n)}`, `${mon()}${n}`])}`, 'D']] }
  if (r < 0.86) return [[`${pick(['on the ', 'the ', 'on ', ''])}${ord(int(1, 31))}`, 'D']]
  if (r < 0.90) return [[`${wd()} ${pick(['', 'the '])}${chance(0.5) ? int(13, 31) : ord(int(1, 31))}${chance(0.3) ? ' ' + mon() : ''}`, 'D']]
  if (r < 0.92) return [[`${pick(['on ', 'in ', '', ''])}${int(13, 31)}`, 'D']]
  if (r < 0.94) return [[`${int(1, 28)}/${int(1, 12)}`, 'D']]
  if (r < 0.96) return [[pick(['day after tomorrow', 'the day after tomorrow', 'ba3d bukra', 'ba3ed bokra']), 'D']]
  if (r < 0.98) return [[pick(['next week', 'this weekend', 'on the weekend', `in ${int(2, 9)} days`, 'in a week', `in ${int(2, 4)} weeks`]), 'D']]
  return [[`${wd()} ${pick(['morning', 'night', 'evening', 'afternoon'])}`, 'D+']]
}
function days() {   // several days in a row
  const a = int(1, 25), b = a + int(1, 5), m = mon()
  return [[pick([`${Math.max(a, 13)}-${Math.max(b, 14 + (b - a))}`, `from the ${ord(a)} to the ${ord(b)}`, `from ${m} ${a} to ${m} ${b}`, `${m} ${a}-${b}`, `${a}-${b} ${m}`, `${m} ${a} to ${b}`, `from ${ord(a)} till ${ord(b)}`, `${m} ${a} - ${m} ${b}`, `from ${wd()} to ${wd()}`, `the ${ord(a)} to the ${ord(b)}`]), 'D']]
}
const mins = () => pick(['', '', '', ':30', ':30', ':15', ':45', ':' + String(int(1, 11) * 5).padStart(2, '0')])
const ap = () => pick(['', '', '', '', ' pm', 'pm', ' am', 'am'])
const lead = () => pick(['at ', 'at ', 'at ', '', '', '@ ', 'at like ', 'around ', 'at around ', 'by ', 'from ', 'about ', '3al ', '3a ', 'starts at ', 'at about '])
function hour() {
  const r = rnd(), h = int(1, 12)
  if (r < 0.62) return [[`${lead()}${h}${mins()}${ap()}${chance(0.04) ? ' or so' : ''}`, 'H']]
  if (r < 0.68) return [[`${lead()}${h}${mins()} ${pick(['in the morning', 'in the evening', 'at night', 'in the afternoon', 'el sobh', 'el masa', 'bel leil', 'tonight', 'l sobh'])}`, 'H']]
  if (r < 0.73) return [[`${pick(['at ', '', ''])}${pick(['half past', 'quarter past', 'quarter to'])} ${h}${ap()}`, 'H']]
  if (r < 0.76) return [[`${pick(['3al ', '3a ', '', 'at '])}${h} ${pick(['w noss', 'w nos', 'w rob3', 'ella rob3'])}`, 'H']]
  if (r < 0.79) return [[pick(['at noon', 'noon', 'midnight', 'at midnight', 'at midday']), 'H']]
  const e = (h + int(1, 4) - 1) % 12 + 1, m = mins(), m2 = mins(), p = pick(['', '', '', ' pm', 'pm', ' am'])
  return [[pick([`${h}${m}-${e}${m2}${p}`, `at ${h}-${e}`, `from ${h}${m} to ${e}${m2}${p}`, `from ${h}${m} till ${e}${m2}${p}`, `${h}${m} to ${e}${m2}${p}`, `${h}${m} - ${e}${m2}${p}`, `from ${h}${m} until ${e}${m2}${p}`, `at ${h}${m} till ${e}${m2}`, `from ${h}${m} til ${e}${m2}`, `between ${h} and ${e}`]), 'H']]
}
const length = () => [[pick([`for ${int(1, 9) * 5} mins`, `for ${int(2, 4)} hours`, `${int(1, 9) * 5} mins`, `for ${int(1, 9) * 5} minutes`, 'for an hour', 'for half an hour', 'for an hour and a half', `for ${int(2, 4)} hrs`, `${int(2, 3)} hours`, 'for 2 and a half hours', 'for 1 hour', `for ${int(1, 9) * 5}min`, `${int(1, 4)}h`, 'for two hours', 'for 1.5 hours', 'just 15 mins']), 'L']]
function repeat() {
  const a = pick(EN), b = pick(EN), r = rnd()
  const every = pick(['every', 'every', 'each', 'kel'])
  if (r < 0.35) return [[`${every} ${wd()}`, 'R']]
  if (r < 0.50) return [[`${pick(['', 'on '])}${a}s`, 'R']]
  if (r < 0.62) return [[`${every} ${wd()} ${pick(['and', '&', ','])} ${wd()}`, 'R']]
  if (r < 0.68) return [[`${pick(['', 'on '])}${pick([a, wd()])} and ${pick([b, wd()])}`, 'R']]
  if (r < 0.70) return [[`${every} ${wd()} , ${wd()} and ${wd()}`, 'R']]
  if (r < 0.82) return [[pick(['every day', 'daily', 'everyday', 'every weekday', 'on weekdays', 'kel yom']), 'R'], ...(chance(0.35) ? [[`except ${wd()}`, 'X']] : [])]
  if (r < 0.88) return [[pick(['every week', 'weekly', 'every month', 'monthly', 'every year', 'yearly']), 'R'], ...(chance(0.6) ? day() : [])]
  const n = ord(int(1, 28))
  return [[pick([`on the ${n} of every month`, `every month on the ${n}`, `the ${n} of each month`, `every ${n}`]), 'RD']]
}
const until = () => [[pick([`until ${mon()} ${int(1, 28)}`, `till ${int(1, 28)} ${mon()}`, `until ${mon()}`, `from now till mid ${mon()}`, 'of this month', 'for this month', 'this month', `until the end of ${mon()}`, `till ${mon()}`, `until ${ord(int(1, 28))} of ${mon()}`]), 'U']]

const starts = L('add|add|add|add|put|schedule|and|also add|please add|pls add|can you add|could you put|book|set|create|new event|remind me to|remind me about|remind me of|dont forget|dont forget to|dont forget the|i have|i have a|i have an|ive got|i got|we have|we have a|we have an|we got|there is|theres|theres a|i need to|i have to|i want to|i gotta|we need to|we should|lets|we are having|im going to|im going to the|going to|going to the|going for|i should|we will|ill|i will|make a|add a|add an|add the|put a|please put|note|save|3ande|3anna|fi|lezem|baddi|we are going to|we are going to the|need to|gotta|have to|have a|got a')
const pieces = []
function line() {
  const me = pick(couple), other = pick(couple.filter((c) => c !== me))
  const known = [pick(shortPlaces), pick(places)]
  const out = []
  let twoDay = null
  const one = (first, more) => {
    let t = [[title(), 'T']]
    if (chance(0.17)) { const p = chance(0.35) ? known[0] : pick(places); t.push([`${pick(['at', 'at', 'at', 'in', '@', '3and', chance(0.3) ? '' : 'at'])}`, 'P'], [p, 'P']) }
    else if (chance(0.03)) t = [[known[0], 'P']]
    let withs = null
    if (chance(0.16)) withs = [pick([`with ${other}`, `with ${other}`, `w ${other}`, `m3 ${other}`, `w/ ${other}`, 'together', `me and ${other}`, `and ${other}`, `ana w ${other}`, 'both of us']), 'W']
    const when = []
    const r = rnd()
    if (more) {
      if (!first && twoDay === 'shared' && chance(0.7)) when.push(hour())
      else { when.push(day()); when.push(hour()) }
    } else if (r < 0.60) { when.push(day(), hour()) }
    else if (r < 0.68) when.push(day())
    else if (r < 0.74) when.push(hour())
    else if (r < 0.79) when.push(days())
    else if (r < 0.92) { when.push(repeat()); if (chance(0.8)) when.push(hour()); if (chance(0.25)) when.push(until()) }
    if (when.length && chance(0.14) && when.some((w) => w[0][1] === 'H')) when.push(length())
    // order: anything goes, but usually the title comes first
    let seq
    const w = when.map((x) => x)
    if (chance(0.25)) w.reverse()
    const place = chance(0.5) && t.length > 1 ? t.splice(1) : null
    const bits = [...w]
    if (place) bits.splice(int(0, bits.length), 0, place)
    if (withs) bits.splice(chance(0.5) ? 0 : bits.length, 0, [withs])
    if (chance(0.72)) seq = [t, ...bits]
    else if (chance(0.5) && bits.length) seq = [bits[0], t, ...bits.slice(1)]
    else seq = [...bits, t]
    if (when.length === 0 && chance(0.12)) seq.push([[`${pick(['before', 'by'])} ${wd()}`, 'T']])
    if (first && chance(0.45)) {
      const s = [[pick(starts), 'O']]
      if (withs && /^(with|w|m3)/.test(withs[0]) === false && /and/.test(withs[0])) { /* keep as is */ }
      seq.unshift(s)
    } else if (first && chance(0.10)) {
      // "rimo and i have dinner", "me and rimo are going to the cinema"
      seq = seq.filter((x) => x[0] !== withs)
      seq.unshift([[pick([`me and ${other}`, `${other} and i`, `${other} and me`, `i and ${other}`, `ana w ${other}`]), 'W'], [pick(['have', 'have a', 'are going to', 'are going to the', 'have the', '3anna', 'are having', 'got', 'will', 'need to', 'should']), 'O']])
    } else if (first && chance(0.09)) {
      const who = chance(0.85) ? other : me
      seq = seq.filter((x) => x[0] !== withs)
      seq.unshift([[who, 'N'], [pick(['has', 'has a', 'has an', 'is going to', 'needs to', 'has the', 'has to', '3anda', '3ando', 'will', 'is having', 'got']), 'O']])
    }
    return seq.flat()
  }
  const r = rnd()
  if (r < 0.10) {
    // moving something that exists
    const t = [chance(0.4) ? `the ${title()}` : title(), 'T'], to = [...(chance(0.75) ? day() : []), ...(chance(0.8) ? hour() : [])]
    if (!to.length) to.push(...day())
    const strip = to.map(([x, g], i) => (i ? [x, g] : [x.replace(/^(on|for|to|at|this|from|by|3al|3a|in|about|around) /, ''), g]))
    const old = chance(0.25) ? [[`from ${pick([wd(), 'today', 'tomorrow', `${int(1, 12)}${mins()}`])}`, 'F']] : []
    if (chance(0.72)) out.push([pick(['move', 'move', 'change', 'reschedule', 'push', 'shift', 'postpone', 'delay', 'bring', 'switch', 'please move', 'can you move']), 'C'], t, ...old, [pick(['to', 'to', 'to', 'till', 'until']), 'O'], ...strip)
    else out.push(t, [pick(['becomes', 'becomes', 'is now', 'moved to', 'moves to', 'is moved to', 'changed to', 'got moved to', 'is now on', 'will be', 'got pushed to']), 'C'], ...strip)
  } else if (r < 0.26) {
    twoDay = chance(0.6) ? 'shared' : ''
    const sep = () => [pick(['and', 'and', 'and', 'then', 'and then', ',', ', then', 'w', 'after that', 'w ba3den', ', and', '+', 'and also']), 'S']
    const a = one(true, true), b = one(false, true)
    out.push(...a, sep(), ...b)
    if (chance(0.12)) out.push(sep(), ...one(false, true))
  } else out.push(...one(true, false))
  return { out, names: [me, other], known }
}

const N = +process.argv[2] || 120000
const rows = []
while (rows.length < N) {
  const { out, names, known } = line()
  const words = [], tags = []
  for (const [text, tag] of out) {
    const tk = tokenize(text)
    tk.forEach((t, i) => {
      let g = tag
      if (tag === 'D+') g = i === tk.length - 1 ? 'H' : 'D'
      if (tag === 'RD') g = /^(every|each|month|of)$/.test(t.low) ? 'R' : 'D'
      let raw = t.raw
      if (chance(0.015) && g !== 'W' && g !== 'N' && /^[a-z]+$/.test(raw)) raw = typo(raw)
      if (chance(0.06)) raw = raw[0].toUpperCase() + raw.slice(1)
      words.push(raw); tags.push(g)
    })
  }
  if (!words.length || words.length > 28) continue
  const tokens = tokenize(words.join(' '))
  if (tokens.length !== words.length) continue
  const places2 = chance(0.7) ? known.map((name) => ({ name })) : []
  const f = features(tokens, mark(tokens, names, places2))
  rows.push(JSON.stringify([words.join(' '), f.map((x) => x.grams), f.map((x) => x.on), tags.map((t) => TAGS.indexOf(t))]))
}
writeFileSync(process.argv[3] || '/tmp/data.jsonl', rows.join('\n'))
for (const r of rows.slice(0, 25)) { const [t, , , g] = JSON.parse(r); console.log(t.split(' ').map((w, i) => w + '/' + TAGS[g[i]]).join(' ')) }
