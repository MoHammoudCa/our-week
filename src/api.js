// Talking to the sheet's script, and remembering who is signed in on this phone.
import { sheetUrl } from './config.js'

const KEY = 'ourweek.session'

export function session() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}
export function keep(s) {
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
}

const WORDS = {
  password: "That password isn't right.",
  wait: 'Too many wrong tries. Signing in is paused until the next hour.',
  name: "That name isn't one of the two.",
  setup: "The sheet's script has no password yet. Add one in its Script Properties.",
  signin: 'This phone was signed out. Sign in again.',
  offline: "Can't reach the sheet. Check your signal and try again.",
}
export const say = (code) => WORDS[code] || 'Something went wrong. Try again.'

export async function call(body) {
  let data
  try {
    // text/plain on purpose: Apps Script can't answer the preflight a JSON content type would trigger
    const res = await fetch(sheetUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    data = await res.json()
  } catch {
    throw new Error('offline')
  }
  if (data.error) throw new Error(data.error)
  return data
}

export const signed = (body) => call({ ...body, token: session()?.token })
