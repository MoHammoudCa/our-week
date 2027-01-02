// What has to survive closing the app: who is signed in, the calendar's copy with its unsent changes, and whether
// notifications are on. Every site on username.github.io shares one localStorage, and once it's full nothing more is saved
// there. So each of these is also kept in IndexedDB, which has far more room.
const NAME = 'ourweek', SHELF = 'kept', KEYS = ['ourweek.session', 'ourweek.events', 'ourweek.device']
const extra = new Map()   // what didn't fit in localStorage, for as long as the page is open

let opened
function db() {
  opened ||= new Promise((done, fail) => {
    const r = indexedDB.open(NAME, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(SHELF)
    r.onsuccess = () => done(r.result)
    r.onerror = () => fail(r.error)
  })
  return opened
}
async function shelf(mode, work) {
  const d = await db()
  return new Promise((done, fail) => {
    const t = d.transaction(SHELF, mode), r = work(t.objectStore(SHELF))
    t.oncomplete = () => done(r.result)
    t.onerror = t.onabort = () => fail(t.error)
  })
}

export const safe = {
  get(k) {
    if (extra.has(k)) return extra.get(k)
    try { return localStorage.getItem(k) } catch { return null }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); extra.delete(k) } catch {
      extra.set(k, v)
      try { localStorage.removeItem(k) } catch { /* not there either */ }   // an old copy must not win the next time
      shelf('readwrite', (s) => s.put(v, k)).catch(() => {})
      return
    }
    shelf('readwrite', (s) => s.delete(k)).catch(() => {})
  },
  // resolves once it's really gone
  del(k) {
    extra.delete(k)
    try { localStorage.removeItem(k) } catch { /* not there */ }
    return shelf('readwrite', (s) => s.delete(k)).catch(() => {})
  },
}

// run once before the app starts: brings back what only fitted in IndexedDB
export async function bringBack() {
  const all = Promise.all(KEYS.map(async (k) => {
    if (safe.get(k) != null) return
    const v = await shelf('readonly', (s) => s.get(k))
    if (v != null) extra.set(k, v)
  }))
  await Promise.race([all, new Promise((done) => setTimeout(done, 1500))]).catch(() => {})
}
