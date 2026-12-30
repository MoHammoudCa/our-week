/**
 * Our week: the script that lets the app read and write this spreadsheet and send notifications.
 * It signs you in, keeps the events and remembers each phone. Remind.gs decides what is sent and when.
 *
 * Set-up, once:
 *   1. In the spreadsheet: Extensions > Apps Script. Add three files, Code, Push and Remind,
 *      and paste the files with those names from the repo's google folder into them. Save.
 *   2. Put your own two names in PEOPLE, and your site's address in SITE.
 *   3. Pick "setup" next to Run, and press Run. Allow it to use the spreadsheet, to contact other
 *      services (that is how a notification leaves) and to run at a set time.
 *   4. Project Settings (the gear) > Script Properties > Add script property.
 *      Property: password. Value: one password the two of you share, 6 characters or more. Save.
 *      After 10 wrong tries, signing in is paused until the next hour.
 *   5. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   6. Copy the web app link into src/config.js.
 *
 * Lost phone? Change the password in Script Properties. Both phones then ask for the new one.
 */
const PEOPLE = ['Mhmd', 'Rimo']
const SITE = 'https://mohammoudca.github.io/our-week/'   // push services want an address to reach the sender
const ZONE = 'Asia/Beirut'
const ALSO = { rim: 'Rimo' }   // other ways a name is written, in small letters

const SHORTEST = 6
const TRIES = 10   // wrong passwords allowed per hour

const TABS = {
  Events: ['Id', 'Title', 'Who', 'Date', 'EndDate', 'Start', 'End', 'Repeat', 'Days', 'Until', 'Skip', 'Place', 'Remind', 'Note', 'Done', 'By', 'Added', 'Changed', 'Deleted', 'Kind', 'For', 'Went'],
  Devices: ['Id', 'Who', 'Label', 'Endpoint', 'Key', 'Secret', 'Added', 'LastOk', 'LastError'],
  Tests: ['Id', 'By', 'To', 'Due', 'Sent', 'Result', 'Arrived'],
  Settings: ['Id', 'Value'],
  // a Claude chat adds events here, one row each; the script fills in Status
  Inbox: ['Title', 'Who', 'Date', 'Start', 'End', 'Repeat', 'Until', 'Place', 'Note', 'Status'],
}
// A notification is only ever sent to the services that phones and browsers really use.
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//

function setup() {
  // Google lets you untick permissions one by one. This asks again for any that are missing.
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL)
  Object.keys(TABS).forEach(function (name) {
    // a tab from an older version gets the columns it doesn't have yet
    const sh = tab_(name), head = TABS[name]
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold')
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@')
  })
  keys_()
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sweep' })) {
    ScriptApp.newTrigger('sweep').timeBased().everyMinutes(15).create()
  }
  console.log(password_() ? 'Ready. The password is set.' : 'Now add the password: Project Settings > Script Properties, ' + SHORTEST + ' characters or more.')
}

// ---------- what Push.gs needs from Google ----------

function signed_(bytes) { return bytes.map(function (b) { return b > 127 ? b - 256 : b }) }
function plain_(bytes) { return bytes.map(function (b) { return (b + 256) % 256 }) }
function hmac_(key, data) { return plain_(Utilities.computeHmacSha256Signature(signed_(data), signed_(key))) }
function sha256_(data) { return plain_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signed_(data))) }
// Apps Script has no random bytes of its own; its unique ids are random, so they are mixed into as many bytes as asked for.
function random_(n) {
  let out = []
  while (out.length < n) out = out.concat(sha256_(utf8_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + out.length)))
  return out.slice(0, n)
}
function hex_(bytes) { return bytes.map(function (b) { return ('0' + b.toString(16)).slice(-2) }).join('') }
function unhex_(text) { return (text.match(/../g) || []).map(function (h) { return parseInt(h, 16) }) }

// ---------- signing in (the same way as Kifna) ----------

function props_() { return PropertiesService.getScriptProperties() }

function password_() {
  const set = String(props_().getProperty('password') || '').trim()
  return set.length >= SHORTEST ? set : ''
}

// What a signed-in phone keeps instead of the password. It's long, so it can't be guessed,
// each person has their own, and changing the password makes all of them stop working.
function token_(who, password) {
  let secret = props_().getProperty('secret')
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid()
    props_().setProperty('secret', secret)
  }
  return hex_(hmac_(utf8_(secret), utf8_(who + '\n' + password)))
}

// The only place the password is checked. Wrong tries are counted for everyone together.
function signIn_(req, password) {
  const lock = LockService.getScriptLock()
  lock.waitLock(25000)
  try {
    const hour = Math.floor(Date.now() / 36e5)
    const seen = JSON.parse(props_().getProperty('wrong') || '{}')
    const wrong = seen.hour === hour ? seen.count : 0
    if (wrong >= TRIES) return { error: 'wait' }
    if (String(req.password || '').trim() !== password) {
      props_().setProperty('wrong', JSON.stringify({ hour: hour, count: wrong + 1 }))
      return { error: 'password' }
    }
    if (PEOPLE.indexOf(req.who) < 0) return { error: 'name' }
    return { ok: true, who: req.who, token: token_(req.who, password), pushKey: keys_().publicKey }
  } finally {
    lock.releaseLock()
  }
}

// ---------- requests from the app ----------

function doGet() {
  return ContentService.createTextOutput('Our week is connected to this spreadsheet. Open the app to use it.')
}

function doPost(e) {
  let out
  try {
    const req = JSON.parse(e.postData.contents)
    const password = password_()
    const who = password && req.token && PEOPLE.filter(function (name) { return token_(name, password) === req.token })[0]
    if (!password) out = { error: 'setup' }
    else if (req.action === 'hello') out = signIn_(req, password)
    else if (req.action === 'arrived') out = arrived_(req)   // sent by the phone when a test lands; it has no token to offer there
    else if (!who) out = { error: 'signin' }
    else if (req.action === 'sync') out = sync_(who, req)
    else if (req.action === 'status') out = status_(who)
    else if (req.action === 'device') out = device_(who, req)
    else if (req.action === 'forget') out = forget_(who, req)
    else if (req.action === 'test') out = test_(who, req)
    else out = { error: 'unknown action' }
  } catch (err) {
    console.error(err)
    out = { error: 'failed' }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON)
}

// ---------- the sheet ----------

function tab_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  let sh = ss.getSheetByName(name)
  if (!sh) {
    const head = TABS[name]
    sh = ss.insertSheet(name)
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold')
    // plain text, so Sheets leaves ids, keys and times as they were sent
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@')
    sh.setFrozenRows(1)
  }
  return sh
}

// every row of a tab as an object, with the line it sits on
function rows_(name) {
  const sh = tab_(name), head = TABS[name], last = sh.getLastRow()
  if (last < 2) return []
  return sh.getRange(2, 1, last - 1, head.length).getValues().map(function (r, i) {
    const o = { line: i + 2 }
    head.forEach(function (h, c) { o[h] = String(r[c]) })
    return o
  }).filter(function (o) { return o.Id })
}

// a leading = would be read as a formula; the ' in front makes it text and doesn't show
function text_(v, max) {
  const s = String(v == null ? '' : v).slice(0, max)
  return /^[=+\-@']/.test(s) ? "'" + s : s
}

// writes one row and says which line it went to
function save_(name, o) {
  const sh = tab_(name), head = TABS[name]
  const row = head.map(function (h) { return text_(o[h], 2000) })
  const line = o.line || sh.getLastRow() + 1
  if (line > sh.getMaxRows()) {
    const from = sh.getMaxRows()
    sh.insertRowsAfter(from, 500)
    sh.getRange(from + 1, 1, 500, head.length).setNumberFormat('@')
  }
  sh.getRange(line, 1, 1, head.length).setValues([row])
  return line
}

// adds many rows in one go, which is much faster than one by one
function append_(name, list) {
  if (!list.length) return
  const sh = tab_(name), head = TABS[name], first = sh.getLastRow() + 1, short = first + list.length - 1 - sh.getMaxRows()
  if (short > 0) {
    const from = sh.getMaxRows()
    sh.insertRowsAfter(from, short + 500)
    sh.getRange(from + 1, 1, short + 500, head.length).setNumberFormat('@')
  }
  sh.getRange(first, 1, list.length, head.length).setValues(list.map(function (o) { return head.map(function (h) { return text_(o[h], 2000) }) }))
  list.forEach(function (o, i) { o.line = first + i })
}

function locked_(work) {
  const lock = LockService.getScriptLock()
  lock.waitLock(25000)
  try { return work() } finally { SpreadsheetApp.flush(); lock.releaseLock() }
}

// ---------- events ----------

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/
function realDate_(s) {
  if (!DATE.test(s)) return false
  const d = new Date(s + 'T12:00:00Z')
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

// What a phone sends is checked piece by piece, and anything that doesn't fit is refused whole.
// An event with no date is something to do that has no day yet.
function event_(o) {
  const s = function (k, max) { return String(o[k] == null ? '' : o[k]).trim().slice(0, max) }
  const e = {
    Id: s('id', 41), Title: s('title', 120), Who: s('who', 20), Date: s('date', 11), EndDate: s('endDate', 11), Start: s('start', 6), End: s('end', 6),
    Repeat: s('repeat', 10), Days: s('days', 14), Until: s('until', 11), Skip: s('skip', 1990), Place: s('place', 120), Remind: s('remind', 12),
    Note: s('note', 1000), Done: s('done', 14), Kind: s('kind', 14), For: s('for', 40), Went: s('went', 1990),
  }
  const ok = /^[\w-]{8,40}$/.test(e.Id) && e.Title
    && (PEOPLE.indexOf(e.Who) >= 0 || e.Who === 'Together')
    && (e.Date ? realDate_(e.Date) : !e.EndDate && !e.Start && !e.Repeat)
    && (!e.EndDate || (realDate_(e.EndDate) && e.EndDate > e.Date && !e.Start && !e.Repeat))
    && (e.Start ? TIME.test(e.Start) && TIME.test(e.End) && e.End > e.Start : !e.End)
    && ['', 'daily', 'weekly', 'monthly', '3months', '6months', 'yearly'].indexOf(e.Repeat) >= 0
    && (!e.Days || (e.Repeat === 'weekly' && /^[0-6](,[0-6]){0,6}$/.test(e.Days)))
    && (!e.Until || (e.Repeat && realDate_(e.Until) && e.Until >= e.Date))
    && (!e.Skip || (e.Repeat && e.Skip.split(',').every(realDate_)))
    && /^(\d{1,5}(,\d{1,5})?)?$/.test(e.Remind)
    && /^\d{0,13}$/.test(e.Done)
    // the kinds in Don't forget have a day but no hour, and a gift idea has neither
    && ['', 'service', 'renewal', 'subscription', 'birthday', 'other', 'gift'].indexOf(e.Kind) >= 0
    && !(e.Kind && e.Start) && !(e.Kind === 'gift' && e.Date)
    && /^(\d{4}-\d{2}-\d{2}[yn](,|$))*$/.test(e.Went)
  return ok ? e : null
}

function shown_(r) {
  return {
    id: r.Id, title: r.Title, who: r.Who, date: r.Date, endDate: r.EndDate, start: r.Start, end: r.End, repeat: r.Repeat, days: r.Days, until: r.Until,
    skip: r.Skip, place: r.Place, remind: r.Remind, note: r.Note, done: r.Done, kind: r.Kind, for: r.For, went: r.Went, by: r.By, added: Number(r.Added), changed: Number(r.Changed), deleted: Number(r.Deleted) || 0,
  }
}

// A gift idea for one of the two is kept from that person's phone.
function secret_(r, who) { return r.Kind === 'gift' && r.By !== who && r.For.toLowerCase() === who.toLowerCase() }

// A phone sends what it changed and gets back everything that changed since it last asked.
// The last change to an event wins. A deleted event stays in the sheet as a marked row, so the other phone hears about it.
function sync_(who, req) {
  const ops = Array.isArray(req.ops) ? req.ops.slice(0, 200) : []
  const since = Number(req.since) || 0
  const notes = []
  const out = locked_(function () {
    const all = rows_('Events'), refused = [], fresh = []
    let touched = inbox_(all) > 0
    const at = Date.now(), today = dayAt_(at)
    const note = function (before, after) { const n = change_(before, after, today); if (n) notes.push(n) }
    ops.forEach(function (op) {
      op = op || {}
      if (op.settings) { saveSettings_(who, op.settings); touched = true; return }
      const old = all.filter(function (r) { return r.Id === String(op.id) })[0]
      const before = old && !old.Deleted ? Object.assign({}, old) : null
      if (op.del) {
        if (before) {
          old.Deleted = String(at); old.Changed = String(at)
          if (old.line) save_('Events', old)
          note(before, null); touched = true
        }
        return
      }
      const e = event_(op)
      if (!e) { refused.push(String(op.id).slice(0, 40)); return }
      e.By = old ? old.By : who
      e.Added = old ? old.Added : String(at)
      e.Changed = String(at)
      e.Deleted = ''
      if (old) { Object.assign(old, e); if (old.line) save_('Events', old) } else { all.push(e); fresh.push(e) }
      note(before, e); touched = true
    })
    append_('Events', fresh)
    if (touched) plan_(all)
    const events = all.filter(function (r) { return Number(r.Changed) > since }).map(function (r) {
      return secret_(r, who) ? { id: r.Id, deleted: Number(r.Changed) } : shown_(r)
    })
    return { ok: true, who: who, at: at, refused: refused, events: events, settings: settingsFor_(who) }
  })
  // the change is saved by now, so a notice that can't be sent is no reason to fail
  if (notes.length) { try { locked_(function () { tell_(who, notes) }) } catch (err) { console.warn(err) } }
  return out
}

// ---------- phones ----------

// The script's own pair of keys for signing notifications. Made once, by the script, and never shown to anyone.
function keys_() {
  let priv = props_().getProperty('pushPrivate'), pub = props_().getProperty('pushPublic')
  if (!priv || !pub) {
    const bytes = newKey_()
    priv = hex_(bytes)
    pub = toB64u_(publicKey_(bytes))
    props_().setProperty('pushPrivate', priv)
    props_().setProperty('pushPublic', pub)
  }
  return { privateKey: unhex_(priv), publicKey: pub }
}

function deviceId_(endpoint) { return hex_(sha256_(utf8_(endpoint))).slice(0, 16) }

// a phone that turned notifications on tells us where to reach it
function device_(who, req) {
  const sub = req.sub || {}, k = sub.keys || {}
  const endpoint = String(sub.endpoint || '')
  if (endpoint.length > 1000 || !PUSH_HOSTS.test(endpoint)) return { error: 'endpoint' }
  try {
    pointFromBytes_(fromB64u_(k.p256dh))
    if (fromB64u_(k.auth).length !== 16) throw new Error('secret')
  } catch (err) { return { error: 'keys' } }
  return locked_(function () {
    const id = deviceId_(endpoint)
    const old = rows_('Devices').filter(function (d) { return d.Id === id })[0]
    save_('Devices', {
      line: old && old.line, Id: id, Who: who, Label: String(req.label || 'Phone').replace(/[^\w ]/g, '').slice(0, 30), Endpoint: endpoint,
      Key: k.p256dh, Secret: k.auth, Added: old ? old.Added : new Date().toISOString(), LastOk: old ? old.LastOk : '', LastError: '',
    })
    return { ok: true, who: who, device: id }
  })
}

// a phone can only remove itself or another phone of the same person
function forget_(who, req) {
  return locked_(function () {
    const d = rows_('Devices').filter(function (x) { return x.Id === String(req.device) && x.Who === who })[0]
    if (d) tab_('Devices').deleteRow(d.line)
    return { ok: true, who: who }
  })
}

function status_(who) {
  const tests = rows_('Tests').slice(-8).reverse().map(function (t) {
    let arrived = {}
    try { arrived = JSON.parse(t.Arrived || '{}') } catch (err) { arrived = {} }
    return { id: t.Id, by: t.By, to: t.To, due: Date.parse(t.Due), sent: Date.parse(t.Sent) || 0, result: t.Result, arrived: arrived }
  })
  const devices = rows_('Devices').map(function (d) {
    return { id: d.Id, who: d.Who, label: d.Label, added: Date.parse(d.Added), lastOk: Date.parse(d.LastOk) || 0, lastError: d.LastError }
  })
  return { ok: true, who: who, pushKey: keys_().publicKey, devices: devices, tests: tests, now: Date.now() }
}

// ---------- sending ----------

function origin_(url) { return url.match(/^https:\/\/[^\/]+/)[0] }

// The signed pass for one push service. Good for 12 hours, made again after 6.
function pass_(audience) {
  const cache = CacheService.getScriptCache()
  const kept = cache.get('pass:' + audience)
  if (kept) return kept
  const token = vapidToken_(keys_().privateKey, audience, SITE, Math.floor(Date.now() / 1000) + 12 * 3600)
  cache.put('pass:' + audience, token, 6 * 3600)
  return token
}

// Sends one notification to one phone. Returns '' when the service took it, otherwise what went wrong.
function send_(device, message) {
  const body = webPushBody_(fromB64u_(device.Key), fromB64u_(device.Secret), utf8_(JSON.stringify(message)))
  const res = UrlFetchApp.fetch(device.Endpoint, {
    method: 'post',
    contentType: 'application/octet-stream',
    payload: signed_(body),
    headers: {
      TTL: String(message.ttl || 900), Urgency: 'high', 'Content-Encoding': 'aes128gcm',
      Authorization: 'vapid t=' + pass_(origin_(device.Endpoint)) + ', k=' + keys_().publicKey,
    },
    muteHttpExceptions: true,
  })
  const code = res.getResponseCode()
  if (code >= 200 && code < 300) return ''
  return code + ' ' + String(res.getContentText()).replace(/\s+/g, ' ').slice(0, 120)
}

// Sends to every phone of the people named, and writes down how each one went.
function sendTo_(people, message) {
  let ok = 0, failed = 0
  rows_('Devices').slice().reverse().forEach(function (d) {
    if (people.indexOf(d.Who) < 0) return
    let problem
    try { problem = send_(d, Object.assign({ device: d.Id }, message)) } catch (err) { problem = String(err).slice(0, 120) }
    // 404 and 410 mean the phone has turned notifications off: stop sending to it
    if (/^(404|410) /.test(problem)) { tab_('Devices').deleteRow(d.line); failed++; return }
    if (problem) { d.LastError = problem; failed++ } else { d.LastOk = new Date().toISOString(); d.LastError = ''; ok++ }
    save_('Devices', d)
  })
  return ok + ' sent' + (failed ? ', ' + failed + ' failed' : '')
}

// ---------- the test: a notification due at a set moment ----------

function test_(who, req) {
  const delay = Math.max(0, Math.min(Number(req.delay) || 0, 900))
  const to = req.to === 'both' ? PEOPLE.join(',') : who
  return locked_(function () {
    const t = { Id: Utilities.getUuid(), By: who, To: to, Due: new Date(Date.now() + delay * 1000).toISOString(), Sent: '', Result: '', Arrived: '{}' }
    save_('Tests', t)
    if (delay) plan_(); else deliverTests_()
    return { ok: true, who: who, id: t.Id }
  })
}

// the tests that are due and not yet sent
function deliverTests_() {
  rows_('Tests').forEach(function (t) {
    if (t.Sent || Date.parse(t.Due) > Date.now() + 1500) return
    const when = Utilities.formatDate(new Date(t.Due), ZONE, 'HH:mm:ss')
    t.Result = sendTo_(t.To.split(','), { kind: 'test', id: t.Id, due: Date.parse(t.Due), title: 'Test from Our week', body: 'Due at ' + when + ', asked for by ' + t.By })
    t.Sent = new Date().toISOString()
    save_('Tests', t)
  })
}

// The phone says when the test reached it, so we can see how late notifications are.
// Only the long id of a test that exists opens this, and each phone is written down once.
function arrived_(req) {
  const id = String(req.id || ''), device = String(req.device || '')
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{16}$/.test(device)) return { error: 'unknown' }
  return locked_(function () {
    const t = rows_('Tests').filter(function (x) { return x.Id === id })[0]
    if (!t) return { error: 'unknown' }
    let seen = {}
    try { seen = JSON.parse(t.Arrived || '{}') } catch (err) { seen = {} }
    if (!seen[device] && Object.keys(seen).length < 10) {
      // the phone's own clock, unless it is clearly off
      const at = Number(req.at), now = Date.now()
      seen[device] = at > now - 600000 && at < now + 5000 ? at : now
      t.Arrived = JSON.stringify(seen)
      save_('Tests', t)
    }
    return { ok: true }
  })
}
