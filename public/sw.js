// Runs in the background on the phone. It shows a notification when one arrives, also when the app is closed.

// where to report that a test landed; only Google's script service is accepted
const given = new URL(self.location).searchParams.get('api') || ''
const api = given.startsWith('https://script.google.com/') ? given : ''

self.addEventListener('install', () => self.skipWaiting())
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
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
    for (const client of open) if ('focus' in client) return client.focus()
    return self.clients.openWindow(self.registration.scope)
  }))
})
