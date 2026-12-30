// Runs in the background on the phone. It shows a notification when one arrives, also when the app is closed.

// where to report that a test landed; only Google's script service is accepted
const given = new URL(self.location).searchParams.get('api') || ''
const api = given.startsWith('https://script.google.com/') ? given : ''

self.addEventListener('install', () => self.skipWaiting())

// The app's own files: fetched fresh when there is signal, and from the copy kept on the phone when there is none.
// Nothing sent to the sheet is ever kept here.
const SHELF = 'ourweek-app'
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  event.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELF).then((c) => c.put(req, copy)) }
      return res
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((kept) => kept || Response.error())),
  )
})
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let note = {}
  try { note = event.data.json() } catch { /* an empty push still has to show something, or iPhones stop delivering */ }
  const show = self.registration.showNotification(note.title || 'Our week', {
    body: note.body || '',
    tag: note.id,
    icon: './icon-192.png',
    data: note,
  })
  const report = note.kind === 'test' && api
    ? fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'arrived', id: note.id, device: note.device, at: Date.now() }),
    }).catch(() => {})
    : null
  event.waitUntil(Promise.all([show, report]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const where = String(event.notification.data?.open || '')
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
    // only this app's own window: the other sites share the same address
    const ours = open.find((c) => c.url.startsWith(self.registration.scope) && 'focus' in c)
    if (ours) { if (where) ours.postMessage({ open: where }); return ours.focus() }
    return self.clients.openWindow(self.registration.scope + (where ? '#' + encodeURIComponent(where) : ''))
  }))
})
