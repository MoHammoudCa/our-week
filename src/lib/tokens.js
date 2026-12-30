// Cuts a line into words and describes each one in numbers for the model.
// Training and the phone both use this file, so they always see a word the same way.

export const TAGS = ['O', 'T', 'D', 'H', 'L', 'R', 'X', 'U', 'P', 'W', 'N', 'S', 'F', 'C']
// O filler, T title, D day, H hour, L length, R repeat, X except, U until, P place,
// W with the other one of you, N whose it is, S a new event starts, F the old day of a change, C "this is a change"
export const BUCKETS = 2048

const list = (text) => text.trim().split(/\s+/)
const DAYS = {
  sunday: 'sunday sun ahad a7ad', monday: 'monday mon tnen tanen', tuesday: 'tuesday tues tue tleta talata',
  wednesday: 'wednesday wed weds orb3a arb3a erb3a', thursday: 'thursday thurs thur thu khamis 5amis', friday: 'friday fri jem3a jom3a jim3a',
  saturday: 'saturday sat sabet sabt',
}
const MONTHS = {
  jan: 'january jan', feb: 'february feb', mar: 'march mar', apr: 'april apr', may: 'may', jun: 'june jun', jul: 'july jul',
  aug: 'august aug', sep: 'september sept sep', oct: 'october oct', nov: 'november nov', dec: 'december dec',
}
const REL = {
  today: 'today lyom elyom lyoum alyom', tomorrow: 'tomorrow tmrw tmw tomorow tommorow bukra bokra bkra boukra',
  tonight: 'tonight tonite layle lyle',
}
const HOURS = { am: 'am morning sobh sob7 sobe7', pm: 'pm afternoon evening night masa 3ashiye', noon: 'noon midday dohr', midnight: 'midnight' }
const WORDS = new Map()   // spelling -> [kind, what it means]
const load = (kind, table) => { for (const [value, spellings] of Object.entries(table)) for (const w of list(spellings)) WORDS.set(w, [kind, value]) }
load('day', DAYS); load('month', MONTHS); load('rel', REL); load('hour', HOURS)
const LONG = [...WORDS.keys()].filter((w) => w.length >= 5)

// one slip apart: a letter missing, added, changed, or two swapped. Two slips are allowed in long words.
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 0; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
const seen = new Map()
/** What a word means as a day, month or part of the day: [kind, meaning, exact], or null. */
export function meaning(word) {
  if (seen.has(word)) return seen.get(word)
  let hit = WORDS.get(word), out = hit ? [...hit, true] : null
  if (!out && /^[a-z]+s$/.test(word) && WORDS.get(word.slice(0, -1))?.[0] === 'day') out = [...WORDS.get(word.slice(0, -1)), true]
  if (!out && word.length >= 5 && /^[a-z0-9]+$/.test(word)) {
    let best = 3
    for (const w of LONG) {
      const max = w.length >= 8 ? 2 : 1, n = slips(word, w, max)
      if (n <= max && n < best) { best = n; out = [...WORDS.get(w), false] }
    }
  }
  if (seen.size > 5000) seen.clear()
  seen.set(word, out)
  return out
}

export function tokenize(text) {
  const out = []
  for (const m of text.matchAll(/[^\s,;&+]+|[,;&+]/g)) {
    const raw = m[0].replace(/^["“(]+|["”).!?]+$/g, '')
    if (raw) out.push({ raw, low: raw.toLowerCase().replace(/[’']/g, ''), at: m.index })
  }
  return out
}

const SMALL = list('at on in for to from by of the a an and w with m3 3al 3a then till until every next this last i we my me is are')
export const SHAPES = 27 + SMALL.length
function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h ^ (h >>> 15)) >>> 0) % BUCKETS
}

/** marks: for each word, whether it's one of your two names and whether it belongs to a known place. */
export function features(tokens, marks) {
  return tokens.map((t, i) => {
    const w = t.low, on = []
    const n = w.match(/^(\d{1,4})(?::(\d{2}))?(st|nd|rd|th)?(am|pm)?(mins?|m|hrs?|h|hours?)?$/)
    const r = w.match(/^(\d{1,2})(?::\d{2})?(?:am|pm)?-(\d{1,2})(?::\d{2})?(am|pm)?$/)
    if (n) {
      const v = +n[1]
      on.push(v <= 7 ? 0 : v <= 12 ? 1 : v <= 23 ? 2 : v <= 31 ? 3 : 4)
      if (n[2]) on.push(5)
      if (n[3]) on.push(6)
      if (n[4]) on.push(7)
      if (n[5]) on.push(8)
    }
    if (r) on.push(+r[1] > 12 && +r[2] > +r[1] ? 9 : 10)
    if (/^\d{1,2}\/\d{1,2}(\/\d+)?$/.test(w)) on.push(11)
    if (/\d/.test(w) && /[a-z]/.test(w)) on.push(12)
    const m = meaning(w)
    if (m) on.push({ day: 13, month: 14, rel: 15, hour: 16 }[m[0]], m[2] ? 17 : 18)
    if (m && m[0] === 'day' && w.endsWith('s') && w.length > 5) on.push(19)
    if (/^[a-z]{3,9}\d{1,2}$/.test(w) && meaning(w.replace(/\d+$/, ''))?.[0] === 'month') on.push(20)
    if (marks[i].name) on.push(21)
    if (marks[i].place) on.push(22)
    if (i === 0) on.push(23)
    if (i === tokens.length - 1) on.push(24)
    if (/^[,;&+]$/.test(w)) on.push(25)
    if (w.length > 6) on.push(26)
    const s = SMALL.indexOf(w)
    if (s >= 0) on.push(27 + s)
    // pieces of the word, so a word it has never seen still looks like something. Your names are left out: any two names work.
    const grams = []
    if (!marks[i].name) {
      const b = `<${w.replace(/\d/g, '0')}>`
      grams.push(hash('=' + b))
      for (let k = 2; k <= 4; k++) for (let j = 0; j + k <= b.length; j++) grams.push(hash(b.slice(j, j + k)))
    } else grams.push(hash('=name'))
    return { grams, on }
  })
}

/** Finds your names and the places you've used among the words. */
export function mark(tokens, names, places) {
  const marks = tokens.map((t) => ({ name: names.includes(t.low.replace(/s$/, '')) || names.includes(t.low), place: '' }))
  for (const p of places) for (const n of [p.name, ...(p.aka || [])]) {
    const words = tokenize(n).map((t) => t.low)
    for (let i = 0; words.length && i + words.length <= tokens.length; i++) {
      if (words.every((w, k) => tokens[i + k].low === w && !marks[i + k].place)) words.forEach((_, k) => { marks[i + k].place = p.name })
    }
  }
  return marks
}
