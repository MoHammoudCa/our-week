// The phone's own copy of the events, and the changes that still have to reach the sheet.
// Everything shows from the copy at once; the sheet catches up when there is signal.
import { fromSheet, toSheet } from './events.js'

const KEY = 'ourweek.events'
const BATCH = 100   // changes sent in one go; the script takes at most 200

export function makeStore({ storage, send, signedOut = () => {} }) {
  let state = { since: 0, events: {}, queue: [], settings: {} }
  try { state = { ...state, ...JSON.parse(storage.getItem(KEY) || '{}') } } catch { /* a broken copy is rebuilt from the sheet */ }
  let view, busy = false, again = false, problem = '', refused = 0
  const watchers = new Set()

  const changed = () => {
    try { storage.setItem(KEY, JSON.stringify(state)) } catch { /* storage full or private mode: it still works until the page closes */ }
    view = { events: Object.values(state.events).map(fromSheet), waiting: state.queue.length, problem, refused, synced: state.since, settings: state.settings }
    watchers.forEach((fn) => fn())
  }
  changed()

  const queue = (op) => { state.queue = state.queue.filter((o) => o.id !== op.id).concat(op) }

  // asked while one is under way: answers when that one, and the one it starts after it, are done
  let running = null
  function sync() {
    if (busy) { again = true; return running }
    return (running = exchange())
  }
  async function exchange() {
    busy = true
    const sending = state.queue.slice(0, BATCH)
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
      if (r.settings && !newer.has('settings')) state.settings = r.settings
      if (state.queue.length) again = true   // more than one batch, or something changed meanwhile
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
    put(e) { refused = 0; const row = toSheet(e); state.events[e.id] = row; queue({ ...row }); changed(); return sync() },
    // several changes that belong together leave in one request
    putAll(list) { refused = 0; list.map(toSheet).forEach((e) => { state.events[e.id] = e; queue({ ...e }) }); changed(); return sync() },
    // part is { colors } or { notify }, each complete
    saveSettings(part) {
      const waiting = state.queue.find((o) => o.id === 'settings')
      state.settings = { ...state.settings, ...part }
      queue({ id: 'settings', settings: { ...waiting?.settings, ...part } })
      changed()
      return sync()
    },
    remove(id) { delete state.events[id]; queue({ id, del: true }); changed(); return sync() },
    sync,
    // signing out leaves nothing of the calendar on the phone
    clear() { state = { since: 0, events: {}, queue: [], settings: {} }; problem = ''; changed(); try { storage.removeItem(KEY) } catch { /* nothing kept */ } },
  }
}
