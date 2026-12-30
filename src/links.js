// The links to the other two sites. Our places: its places, and a visit when you've been somewhere.
// Money: read only. What it says is shown on the phone and never copied into this app's sheet.
//
// All three sites have the same address (username.github.io), so a password already typed into one of them on this
// phone can be read here. An iPhone keeps Home Screen apps apart, so there it has to be typed once in Settings.
import { useSyncExternalStore } from 'react'
import { moneyUrl, placesUrl } from './config.js'
import { matchPlace, moneyFacts, visitFor } from './lib/linking.js'

const ls = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { /* storage full or private mode */ } },
  del(k) { try { localStorage.removeItem(k) } catch { /* same */ } },
}
const json = (k, fallback) => { try { return JSON.parse(ls.get(k)) ?? fallback } catch { return fallback } }

const CACHE = 'ourweek.links.cache', CHOICES = 'ourweek.links', KEYS = { places: 'ourweek.places.key', money: 'ourweek.money.key' }
const url = { places: placesUrl, money: moneyUrl }
const keyOf = (site) => (site === 'places' ? ls.get(KEYS.places) || ls.get('ourplaces.key') : ls.get(KEYS.money) || ls.get('money.secret')) || ''

// status of each: none (no such site), locked (no password on this phone), wrong, ok, or away (can't be reached just now)
let state = {
  places: [], visits: [], subs: [], usual: {}, left: {},
  ...json(CACHE, {}),
  on: { visits: true, subs: true, cost: true, ...json(CHOICES, {}) },
  status: { places: !placesUrl ? 'none' : keyOf('places') ? 'ok' : 'locked', money: !moneyUrl ? 'none' : keyOf('money') ? 'ok' : 'locked' },
}
const watchers = new Set()
function change(part) {
  state = { ...state, ...part }
  const { places, visits, subs, usual, left } = state
  ls.set(CACHE, JSON.stringify({ places, visits, subs, usual, left }))
  watchers.forEach((fn) => fn())
}
export const useLinks = () => useSyncExternalStore((fn) => { watchers.add(fn); return () => watchers.delete(fn) }, () => state)
export const knownPlaces = () => state.places

async function ask(site, body, key = keyOf(site)) {
  const res = await fetch(url[site], {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...body, [site === 'places' ? 'key' : 'secret']: key }),
  })
  const data = await res.json()
  if (data.error === 'wrong passcode' || data.error === 'secret') throw new Error('wrong')
  if (data.error) throw new Error('away')
  return data
}

const take = {
  places: (d) => ({
    places: d.places.map((p) => ({ id: p.id, name: p.name, status: p.status, phone: p.phone, maps: /^https?:\/\//.test(p.mapsUrl) ? p.mapsUrl : '' })).filter((p) => p.name),
    visits: d.visits.map((v) => ({ id: v.id, placeId: v.placeId, date: v.date })),
  }),
  money: (d) => moneyFacts(d),
}
async function load(site, key) {
  if (!url[site] || !(key || keyOf(site))) return
  try {
    const data = await ask(site, { action: site === 'places' ? 'load' : 'pull' }, key || keyOf(site))
    change({ ...take[site](data), status: { ...state.status, [site]: 'ok' } })
  } catch (err) {
    if (key) throw err
    change({ status: { ...state.status, [site]: err.message === 'wrong' ? 'wrong' : 'away' } })
  }
}
let last = 0
// at most every 10 minutes: places and budgets don't change by the minute
export function refreshLinks(now) {
  if (!now && Date.now() - last < 600000) return
  last = Date.now()
  load('places'); load('money')
}

// a password typed in Settings is only kept once it has opened the site
export async function unlock(site, key) {
  await load(site, key)
  ls.set(KEYS[site], key)
}
export function choose(which, yes) {
  ls.set(CHOICES, JSON.stringify({ ...state.on, [which]: yes }))
  change({ on: { ...state.on, [which]: yes } })
}
// signing out leaves nothing from the other two here. Their own sites stay signed in.
export function forgetLinks() {
  [CACHE, CHOICES, KEYS.places, KEYS.money].forEach(ls.del)
  state = { ...state, places: [], visits: [], subs: [], usual: {}, left: {} }
}

export const placeOf = (e) => (e.place ? matchPlace(e.place, state.places) : null)

// Writes the visit on Our places, in the same way Money does it. Throws when it can't be reached.
export async function logVisit(e, date, who) {
  const place = placeOf(e), visit = visitFor(e, date, place, who)
  const ops = [{ sheet: 'visits', type: 'put', id: visit.id, row: visit }]
  // you went, so it's off the want-to-go list
  if (place.status === 'wishlist') ops.push({ sheet: 'places', type: 'patch', id: place.id, row: { status: 'visited' } })
  await ask('places', { ops })
  change({
    visits: [...state.visits.filter((v) => v.id !== visit.id), { id: visit.id, placeId: place.id, date }],
    places: state.places.map((p) => (p.id === place.id ? { ...p, status: 'visited' } : p)),
  })
}
