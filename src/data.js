// The one copy of the calendar this phone keeps, and what the app works out from it.
import { useSyncExternalStore } from 'react'
import { makeStore } from './lib/store.js'
import { key } from './lib/quick.js'
import { signed } from './api.js'
import { people, places as shortNames } from './config.js'
import { knownPlaces } from './links.js'

const storage = {
  getItem: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => { try { localStorage.removeItem(k) } catch { /* nothing kept */ } },
}
let signedOut = () => {}
export const whenSignedOut = (fn) => { signedOut = fn }
export const store = makeStore({ storage, send: signed, signedOut: () => signedOut() })
export const useCalendar = () => useSyncExternalStore(store.watch, store.get)

const newest = (events) => [...events].sort((a, b) => (b.changed || Infinity) - (a.changed || Infinity))

// what the one-line box needs to know about this phone's owner and their habits
export function habits(events, me, theirPlaces = knownPlaces()) {
  const learned = {}, seen = new Map(), known = new Map(shortNames.map((p) => [p.name.toLowerCase(), p]))
  for (const e of newest(events)) {
    const k = key(e.title)
    // the last time picked for a title settles AM or PM for it next time
    if (e.start && !(k in learned)) learned[k] = e.start >= '12:00' ? 'pm' : 'am'
    if (e.place && !known.has(e.place.toLowerCase())) known.set(e.place.toLowerCase(), { name: e.place })
    if (e.date && !e.kind && (e.by || me) === me) {
      const u = seen.get(k) || { count: 0, last: e }
      u.count++
      seen.set(k, u)
    }
  }
  // every place on Our places too; very short names would be found inside ordinary words
  for (const p of theirPlaces) if (p.name.length > 2 && !known.has(p.name.toLowerCase())) known.set(p.name.toLowerCase(), { name: p.name })
  const usual = [...seen.values()].filter((u) => u.count > 1).sort((a, b) => b.count - a.count).slice(0, 3).map((u) => u.last)
  return { me, people, places: [...known.values()], learned, usual }
}
