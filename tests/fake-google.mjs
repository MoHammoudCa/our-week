// google/Code.gs and google/Push.gs running against a spreadsheet, a timer and a push service that only exist in memory
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createHash, createHmac, randomUUID } from 'node:crypto'

export function fakeGoogle() {
  const props = new Map(), cache = new Map(), tabs = new Map(), log = [], sent = [], timers = []
  let reply = () => ({ code: 201, text: '' })
  // a sheet starts with 1000 rows and refuses to write below them, as the real one does
  const sheet = (grid) => ({
    getMaxRows: () => grid.max, setFrozenRows() {}, getLastRow: () => grid.length,
    deleteRow: (n) => grid.splice(n - 1, 1),
    insertRowsAfter: (_, n) => { grid.max += n },
    getRange: (row, col, rows, cols) => (row + rows - 1 > grid.max ? (() => { throw new Error('outside the sheet') })() : {
      getValues: () => grid.slice(row - 1, row - 1 + rows).map((r) => r.slice(col - 1, col - 1 + cols)),
      setValues(v) { v.forEach((r, i) => { grid[row - 1 + i] = r.map((c) => String(c).replace(/^'/, '')) }); return this },
      setFontWeight() { return this }, setNumberFormat() { return this },
    }),
  })
  const grid = () => Object.assign([], { max: 1000 })
  const bytes = (a) => Buffer.from(Int8Array.from(a).buffer)
  const world = {
    console: { log: (t) => log.push(t), error: (e) => log.push('error: ' + e) },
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
      newTrigger: (fn) => ({ timeBased: () => ({ at: (when) => ({ create: () => timers.push({ fn, at: +when }) }) }) }),
    },
    UrlFetchApp: { fetch: (url, o) => { sent.push({ url, headers: o.headers, body: bytes(o.payload) }); const r = reply(url); return { getResponseCode: () => r.code, getContentText: () => r.text } } },
    Utilities: {
      computeHmacSha256Signature: (v, k) => [...new Int8Array(createHmac('sha256', bytes(k)).update(bytes(v)).digest())],
      DigestAlgorithm: {}, getUuid: randomUUID,
      computeDigest: (_, v) => [...new Int8Array(createHash('sha256').update(bytes(v)).digest())],
      formatDate: (d) => new Date(d).toISOString().slice(11, 19),
    },
    ContentService: { MimeType: {}, createTextOutput: (text) => ({ text, setMimeType() { return this } }) },
  }
  vm.createContext(world)
  for (const f of ['Push.gs', 'Code.gs']) vm.runInContext(readFileSync(new URL('../google/' + f, import.meta.url), 'utf8'), world)
  const raw = (body) => JSON.parse(world.doPost({ postData: { contents: JSON.stringify(body) } }).text)
  return {
    raw, props, sent, timers, log,
    setup: () => { log.length = 0; world.setup(); return log[0] },
    rows: (tab) => (tabs.get(tab) || []).slice(1),
    tick: () => world.tick(),
    // moves the script's clock forward
    later: (ms) => vm.runInContext(`{ const R = Date; Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + ${ms}) } static now() { return R.now() + ${ms} } } }`, world),
    answer: (fn) => { reply = fn },
  }
}
