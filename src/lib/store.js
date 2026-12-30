// The phone's own copy of the events, and the changes that still have to reach the sheet.
// Everything shows from the copy at once; the sheet catches up when there is signal.
const KEY = 'ourweek.events'

export function makeStore({ storage, send, signedOut = () => {} }) {
  let state = { since: 0, events: {}, queue: [] }
  try { state = { ...state, ...JSON.parse(storage.getItem(KEY) || '{}') } } catch { /* a broken copy is rebuilt from the sheet */ }
  let view, busy = false, again = false, problem = '', refused = 0
  const watchers = new Set()

  const changed = () => {
    try { storage.setItem(KEY, JSON.stringify(state)) } catch { /* storage full or private mode: it still works until the page closes */ }
    view = { events: Object.values(state.events), waiting: state.queue.length, problem, refused, synced: state.since }
    watchers.forEach((fn) => fn())
  }
  changed()

  const queue = (op) => { state.queue = state.queue.filter((o) => o.id !== op.id).concat(op) }

  async function sync() {
    if (busy) { again = true; return }
    busy = true
    const sending = state.queue.slice()
    try {
      const r = await send({ action: 'sync', since: state.since, ops: sending })
      // a change made while the request was away is newer than what came back
      const newer = new Set(state.queue.filter((o) => !sending.includes(o)).map((o) => o.id))
      for (const e of r.events) {
        if (newer.has(e.id)) continue
        if (e.deleted) delete state.events[e.id]; else state.events[e.id] = e
      }
      state.queue = state.queue.filter((o) => !sending.includes(o))
      state.since = r.at
      problem = ''
      if (r.refused.length) {
        // the sheet turned something down: drop our version and take the sheet's again
        r.refused.forEach((id) => { if (!newer.has(id)) delete state.events[id] })
        state.since = 0
        refused = r.refused.length
        again = true
      }
    } catch (err) {
      problem = err.message
      if (err.message === 'signin') signedOut()
    }
    busy = false
    changed()
    if (again && problem !== 'offline' && problem !== 'signin') { again = false; return sync() }
    again = false
  }

  return {
    get: () => view,
    watch: (fn) => { watchers.add(fn); return () => watchers.delete(fn) },
    put(e) { refused = 0; state.events[e.id] = { ...e }; queue({ ...e }); changed(); return sync() },
    remove(id) { delete state.events[id]; queue({ id, del: true }); changed(); return sync() },
    sync,
    // signing out leaves nothing of the calendar on the phone
    clear() { state = { since: 0, events: {}, queue: [] }; problem = ''; changed(); try { storage.removeItem(KEY) } catch { /* nothing kept */ } },
  }
}
