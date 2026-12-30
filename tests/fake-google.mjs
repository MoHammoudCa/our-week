// google/Code.gs and google/Push.gs running against a spreadsheet, a timer and a push service that only exist in memory
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createHash, createHmac, randomUUID } from 'node:crypto'

// a moment as Google writes it in a time zone, and back again
function inZone(ms, zone, how) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value]))
  return how.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second)
}
function fromZone(text, zone) {
  const want = Date.parse(text.replace(' ', 'T') + ':00Z')
  let at = want
  for (let i = 0; i < 3; i++) at += want - Date.parse(inZone(at, zone, 'yyyy-MM-ddTHH:mm:00') + 'Z')
  return at
}

export function fakeGoogle() {
  const slept = []
  const props = new Map(), cache = new Map(), tabs = new Map(), log = [], sent = [], timers = []
  let reply = () => ({ code: 201, text: '' })
  // a sheet starts with 1000 rows and refuses to write below them, as the real one does
  const sheet = (grid) => ({
    getMaxRows: () => grid.max, setFrozenRows() {}, getLastRow: () => grid.length,
    deleteRow: (n) => grid.splice(n - 1, 1),
    insertRowsAfter: (_, n) => { grid.max += n },
    getRange: (row, col, rows, cols) => (row + rows - 1 > grid.max ? (() => { throw new Error('outside the sheet') })() : {
      getDisplayValues: () => grid.slice(row - 1, row - 1 + rows).map((r) => Array.from({ length: cols }, (_, c) => String(r[col - 1 + c] ?? ''))),
      getValues: () => grid.slice(row - 1, row - 1 + rows).map((r) => Array.from({ length: cols }, (_, c) => r[col - 1 + c] ?? '')),
      setValues(v) { v.forEach((r, i) => { const line = grid[row - 1 + i] || []; r.forEach((c, k) => { line[col - 1 + k] = String(c).replace(/^'/, '') }); grid[row - 1 + i] = line }); return this },
      setFontWeight() { return this }, setNumberFormat() { return this },
    }),
  })
  const grid = () => Object.assign([], { max: 1000 })
  const bytes = (a) => Buffer.from(Int8Array.from(a).buffer)
  const world = {
    console: { log: (t) => log.push(t), error: (e) => log.push('error: ' + e), warn: (e) => log.push('error: ' + e) },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({
      getSheetByName: (n) => (tabs.has(n) ? sheet(tabs.get(n)) : null),
      insertSheet: (n) => { tabs.set(n, grid()); return sheet(tabs.get(n)) },
    }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: {
      AuthMode: { FULL: 'FULL' }, requireAllScopes() {},
      getProjectTriggers: () => timers.map((t) => ({ getHandlerFunction: () => t.fn, t })),
      deleteTrigger: (tr) => timers.splice(timers.indexOf(tr.t), 1),
      newTrigger: (fn) => ({ timeBased: () => ({ at: (when) => ({ create: () => timers.push({ fn, at: +when }) }), everyMinutes: () => ({ create: () => timers.push({ fn }) }) }) }),
    },
    UrlFetchApp: { fetch: (url, o) => { sent.push({ url, headers: o.headers, body: bytes(o.payload) }); const r = reply(url); return { getResponseCode: () => r.code, getContentText: () => r.text } } },
    Utilities: {
      computeHmacSha256Signature: (v, k) => [...new Int8Array(createHmac('sha256', bytes(k)).update(bytes(v)).digest())],
      DigestAlgorithm: {}, getUuid: randomUUID,
      computeDigest: (_, v) => [...new Int8Array(createHash('sha256').update(bytes(v)).digest())],
      formatDate: (d, zone, how) => inZone(+d, zone, how),
      parseDate: (text, zone) => ({ getTime: () => fromZone(text, zone) }),
      sleep: (ms) => { slept.push(ms); later(ms) },
    },
    ContentService: { MimeType: {}, createTextOutput: (text) => ({ text, setMimeType() { return this } }) },
  }
  // moves the script's clock forward
  let shift = 0
  const later = (ms) => { shift += ms }
  vm.createContext(world)
  world.shift_ = () => shift
  vm.runInContext('{ const R = Date; Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + shift_()) } static now() { return R.now() + shift_() } } }', world)
  for (const f of ['Push.gs', 'Code.gs', 'Remind.gs']) vm.runInContext(readFileSync(new URL('../google/' + f, import.meta.url), 'utf8'), world)
  const raw = (body) => JSON.parse(world.doPost({ postData: { contents: JSON.stringify(body) } }).text)
  return {
    raw, props, sent, log,
    get timers() { return timers.filter((t) => t.fn === 'tick') },
    head: (tab) => tabs.get(tab)[0],
    // a tab as an older version left it, with fewer columns
    cut: (tab, n) => tabs.get(tab).forEach((r) => { r.length = n }),
    type: (tab, row) => tabs.get(tab).push(row),
    setup: () => { log.length = 0; world.setup(); return log[0] },
    rows: (tab) => (tabs.get(tab) || []).slice(1),
    tick: () => world.tick(),
    later, slept, world, sweep: () => world.sweep(),
    // the clock of the script, set to a moment in Beirut: '2027-01-02 08:00'
    clock: (text) => later(fromZone(text, 'Asia/Beirut') - (Date.now() + shift)),
    now: () => (Date.now() + shift),
    answer: (fn) => { reply = fn },
  }
}
