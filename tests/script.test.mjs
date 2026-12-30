import assert from 'node:assert/strict'
import { createECDH, createHmac, createDecipheriv, createPublicKey, randomBytes, verify } from 'node:crypto'
import { fakeGoogle } from './fake-google.mjs'

const g = fakeGoogle()
const password = 'sahlab-with-cinnamon'
const hello = (who, typed = password) => g.raw({ action: 'hello', who, password: typed })

assert.equal(g.raw({ action: 'status' }).error, 'setup', 'no password yet: nothing opens')
assert.match(g.setup(), /add the password/)
g.props.set('password', password)
assert.match(g.setup(), /Ready/)
assert.equal(hello('Rimo', 'wrong').error, 'password')
assert.equal(hello('Someone').error, 'name')
const me = hello('Mhmd'), her = hello('Rimo')
assert.match(me.token, /^[0-9a-f]{64}$/)
assert.notEqual(me.token, her.token)
assert.equal(g.raw({ action: 'status' }).error, 'signin')
assert.equal(g.raw({ action: 'status', password, who: 'Rimo' }).error, 'signin', 'the password is only good for signing in')
assert.equal(Buffer.from(me.pushKey, 'base64url').length, 65)
assert.ok(!JSON.stringify(g.raw({ action: 'status', token: me.token })).includes(g.props.get('pushPrivate')), 'the private key never leaves')

// a phone, played by Node
function phone(endpoint) {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys()
  const secret = randomBytes(16)
  const sub = { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: secret.toString('base64url') } }
  const open = (body) => {
    const hm = (k, d) => createHmac('sha256', k).update(d).digest()
    const sender = body.subarray(21, 86), sealed = body.subarray(86)
    const ikm = hm(hm(secret, ecdh.computeSecret(sender)), Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender, Buffer.from([1])]))
    const prk = hm(body.subarray(0, 16), ikm)
    const d = createDecipheriv('aes-128-gcm', hm(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).subarray(0, 16), hm(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).subarray(0, 12))
    d.setAuthTag(sealed.subarray(-16))
    return JSON.parse(Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]).subarray(0, -1).toString())
  }
  return { sub, open }
}
const android = phone('https://fcm.googleapis.com/fcm/send/abc123'), iphone = phone('https://web.push.apple.com/QGx9')

// only real push services are accepted, so the script can't be made to call somewhere else
for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', '']) {
  assert.equal(g.raw({ action: 'device', token: me.token, sub: { ...android.sub, endpoint: bad } }).error, 'endpoint', bad)
}
assert.equal(g.raw({ action: 'device', token: me.token, sub: { endpoint: android.sub.endpoint, keys: { p256dh: 'AAAA', auth: 'AAAA' } } }).error, 'keys')
const mine = g.raw({ action: 'device', token: me.token, sub: android.sub, label: 'Android <b>' })
assert.match(mine.device, /^[0-9a-f]{16}$/)
g.raw({ action: 'device', token: me.token, sub: android.sub, label: 'Android' })
assert.equal(g.rows('Devices').length, 1, 'the same phone twice is one row')
const hers = g.raw({ action: 'device', token: her.token, sub: iphone.sub, label: 'iPhone' })
assert.equal(g.rows('Devices').length, 2)

// a test to me, now
const t1 = g.raw({ action: 'test', token: me.token, to: 'me', delay: 0 })
assert.equal(g.sent.length, 1)
const one = g.sent[0]
assert.equal(one.url, android.sub.endpoint)
assert.equal(one.headers['Content-Encoding'], 'aes128gcm')
const note = android.open(one.body)
assert.equal(note.kind, 'test'); assert.equal(note.id, t1.id); assert.equal(note.device, mine.device)
assert.match(note.body, /asked for by Mhmd/)
assert.throws(() => iphone.open(one.body), 'the other phone cannot read it')
// the pass in the header is signed by the script's key and names the right service
const [, jwt, key] = one.headers.Authorization.match(/^vapid t=(\S+), k=(\S+)$/)
assert.equal(key, me.pushKey)
const [h, p, s] = jwt.split('.')
const claims = JSON.parse(Buffer.from(p, 'base64url'))
assert.equal(claims.aud, 'https://fcm.googleapis.com')
assert.ok(claims.exp - Date.now() / 1000 <= 24 * 3600, 'push services refuse a pass longer than a day')
const pub = Buffer.from(key, 'base64url')
const nodeKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' })
assert.ok(verify('sha256', Buffer.from(h + '.' + p), { key: nodeKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')))

// a test to both, in a minute: nothing leaves until the timer runs
const t2 = g.raw({ action: 'test', token: her.token, to: 'both', delay: 60 })
assert.equal(g.sent.length, 1)
assert.equal(g.timers.length, 1)
assert.ok(g.timers[0].at - Date.now() < 3000, 'the timer is set a minute early')
g.sweep()
assert.equal(g.sent.length, 1, 'nothing leaves before its time')
g.tick()
assert.ok(g.slept[0] > 50000 && g.slept[0] <= 60000, 'the script waits out the rest of the minute')
assert.equal(g.sent.length, 3)
assert.equal(g.timers.length, 0, 'no timer left when nothing is waiting')
assert.equal(iphone.open(g.sent.find((x) => x.url === iphone.sub.endpoint).body).id, t2.id)
assert.equal(JSON.parse(Buffer.from(g.sent.find((x) => x.url === iphone.sub.endpoint).headers.Authorization.split('.')[1], 'base64url')).aud, 'https://web.push.apple.com')
g.tick()
assert.equal(g.sent.length, 3, 'never sent twice')

// the phone reports when it landed
assert.equal(g.raw({ action: 'arrived', id: 'nope', device: hers.device }).error, 'unknown')
assert.equal(g.raw({ action: 'arrived', id: '00000000-0000-4000-8000-000000000000', device: hers.device }).error, 'unknown')
assert.ok(g.raw({ action: 'arrived', id: t2.id, device: hers.device, at: g.now() + 500 }).ok)
g.raw({ action: 'arrived', id: t2.id, device: hers.device, at: g.now() + 900 })
const st = g.raw({ action: 'status', token: me.token })
const seen = st.tests.find((t) => t.id === t2.id)
assert.equal(Object.keys(seen.arrived).length, 1, 'each phone is written down once')
assert.ok(seen.arrived[hers.device] - seen.due < 3000 && seen.sent >= seen.due)
assert.equal(seen.result, '2 sent')
assert.equal(st.devices.length, 2)
assert.ok(!JSON.stringify(st).includes(iphone.sub.keys.auth), "a phone's keys are never sent back")

// a phone that turned notifications off is dropped; another kind of failure is kept and noted
g.answer((url) => (url.includes('apple') ? { code: 410, text: 'gone' } : { code: 500, text: 'try later' }))
g.raw({ action: 'test', token: me.token, to: 'both', delay: 0 })
assert.equal(g.rows('Devices').length, 1)
assert.match(g.raw({ action: 'status', token: me.token }).devices[0].lastError, /^500 try later/)
assert.equal(g.raw({ action: 'status', token: me.token }).tests[0].result, '0 sent, 2 failed')

// you can only remove your own phone
g.raw({ action: 'forget', token: her.token, device: mine.device })
assert.equal(g.rows('Devices').length, 1)
g.raw({ action: 'forget', token: me.token, device: mine.device })
assert.equal(g.rows('Devices').length, 0)

// guessing: the 11th try of the hour is refused even if it's right, and signed-in phones carry on
for (let i = 0; i < 12; i++) hello('Rimo', 'guess' + i)
assert.equal(hello('Rimo').error, 'wait')
assert.ok(g.raw({ action: 'status', token: her.token }).ok)
g.props.set('password', 'mghli-bi-toum-2027')
assert.equal(g.raw({ action: 'status', token: her.token }).error, 'signin', 'a new password signs every phone out')
g.props.set('password', 'short')
assert.equal(g.raw({ action: 'hello', who: 'Rimo', password: 'short' }).error, 'setup', 'a password under 6 characters opens nothing')
assert.deepEqual(g.log.filter((l) => String(l).startsWith('error')), [], 'nothing went wrong on the way')
console.log('script checks passed')
