// Turning notifications on and off for this phone.
import { signed } from './api.js'
import { sheetUrl } from './config.js'

const ua = navigator.userAgent
export const isIphone = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
// an iPhone only allows notifications for a site opened from its Home Screen icon
export const fromHomeScreen = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const canNotify = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const label = isIphone ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computer'

const bytes = (b64u) => Uint8Array.from(atob(b64u.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const WANTED = 'ourweek.device'   // set while notifications are meant to be on here

// the worker is told where the sheet is, so it can report when a test lands
const worker = () => navigator.serviceWorker.register('./sw.js?api=' + encodeURIComponent(sheetUrl))

export async function subscription() {
  if (!canNotify) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.pushManager.getSubscription() : null
}

// Asks the phone for permission, and tells the script where to reach it.
export async function turnOn(pushKey) {
  // asked first, straight from the tap: an iPhone refuses the question if anything else happens in between
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied')
  await worker()
  const reg = await navigator.serviceWorker.ready
  // Always a new address. The phone can go on handing out one that Google has already closed, and then nothing ever arrives.
  const old = await reg.pushManager.getSubscription()
  if (old) await old.unsubscribe()
  const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(pushKey) })).toJSON()
  const r = await signed({ action: 'device', sub, label })
  try { localStorage.setItem(WANTED, r.device) } catch { /* storage full: it works, but can't mend itself */ }
}

export async function turnOff() {
  const sub = await subscription(), id = sub ? await idOf(sub) : localStorage.getItem(WANTED)
  localStorage.removeItem(WANTED)
  if (sub) await sub.unsubscribe()
  if (id) await signed({ action: 'forget', device: id })
}

// the name the script gives this phone: the start of its address's SHA-256
async function idOf(sub) {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint))
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

/** Is this phone on the sheet's list, under the person signed in here? */
export async function isOn(status) {
  const sub = await subscription()
  if (!sub || Notification.permission !== 'granted') return false
  const id = await idOf(sub)
  return status.devices.some((d) => d.id === id && d.who === status.who)
}

// Google or Apple can close an address by themselves, and the script then drops the phone. If notifications were turned on
// here and not turned off, this turns them on again. Answers 'blocked' when the phone itself no longer allows them.
let mending = null
export function mend() {
  if (!canNotify || !localStorage.getItem(WANTED)) return Promise.resolve('')
  if (Notification.permission !== 'granted') return Promise.resolve('blocked')
  mending ||= (async () => {
    const status = await signed({ action: 'status' })
    if (await isOn(status)) return ''
    await turnOn(status.pushKey)
    return 'mended'
  })().catch(() => '').finally(() => { mending = null })   // no signal: tried again the next time the app opens
  return mending
}
