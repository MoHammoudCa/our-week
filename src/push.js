// Turning notifications on and off for this phone.
import { sheetUrl } from './config.js'

const ua = navigator.userAgent
export const isIphone = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
// an iPhone only allows notifications for a site opened from its Home Screen icon
export const fromHomeScreen = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const canNotify = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const label = isIphone ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computer'

const bytes = (b64u) => Uint8Array.from(atob(b64u.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

// the worker is told where the sheet is, so it can report when a test lands
const worker = () => navigator.serviceWorker.register('./sw.js?api=' + encodeURIComponent(sheetUrl))

export async function subscription() {
  if (!canNotify) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.pushManager.getSubscription() : null
}

// Asks the phone for permission and returns what the script needs to reach it.
export async function turnOn(pushKey) {
  // asked first, straight from the tap: an iPhone refuses the question if anything else happens in between
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied')
  await worker()
  const reg = await navigator.serviceWorker.ready
  const old = await reg.pushManager.getSubscription()
  const sub = old || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(pushKey) })
  return sub.toJSON()
}

export async function turnOff() {
  const sub = await subscription()
  if (sub) await sub.unsubscribe()
}
