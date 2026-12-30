// google/Push.gs checked against Node's own crypto, which is written by other people and widely used.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createHash, createHmac, randomBytes, createECDH, createPublicKey, createDecipheriv, createCipheriv, verify } from 'node:crypto'

const world = {
  hmac_: (key, data) => [...createHmac('sha256', Buffer.from(key)).update(Buffer.from(data)).digest()],
  sha256_: (data) => [...createHash('sha256').update(Buffer.from(data)).digest()],
  random_: (n) => [...randomBytes(n)],
}
vm.createContext(world)
vm.runInContext(readFileSync(new URL('../google/Push.gs', import.meta.url), 'utf8'), world)
// the file's own names, read out of its world
const get = (name) => vm.runInContext(name, world)
const [utf8, toB64u, fromB64u, publicKey, newKey, sign, vapidToken, aesKey, aesBlock, aesGcm, webPushBody] =
  ['utf8_', 'toB64u_', 'fromB64u_', 'publicKey_', 'newKey_', 'sign_', 'vapidToken_', 'aesKey_', 'aesBlock_', 'aesGcm_', 'webPushBody_'].map(get)
const hex = (s) => [...Buffer.from(s, 'hex')]
// arrays made inside the script's world are compared by what they hold
const same = (a, b, why) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), why)

// base64 both ways, for every length
for (let n = 0; n < 40; n++) {
  const b = [...randomBytes(n)]
  assert.equal(toB64u(b), Buffer.from(b).toString('base64url'))
  same(fromB64u(toB64u(b)), b)
}
same(utf8('قهوة ☕'), [...Buffer.from('قهوة ☕')])

// AES: the example block from the standard (FIPS 197, appendix C.1)
same(aesBlock(aesKey(hex('000102030405060708090a0b0c0d0e0f')), hex('00112233445566778899aabbccddeeff')), hex('69c4e0d86a7b0430d8cdb78070b4c55a'))

// AES-GCM: same output as Node for many lengths
for (const n of [0, 1, 15, 16, 17, 31, 32, 100, 1000]) {
  const key = randomBytes(16), nonce = randomBytes(12), plain = randomBytes(n)
  const c = createCipheriv('aes-128-gcm', key, nonce)
  const want = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()])
  same(aesGcm([...key], [...nonce], [...plain]), [...want], 'gcm at length ' + n)
}

// the curve: our public key is the one Node works out from the same private key
for (let i = 0; i < 5; i++) {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const d = Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32)
  same(publicKey([...d]), [...ecdh.getPublicKey()])
}
const priv = newKey()
assert.equal(priv.length, 32)
const pub = publicKey(priv)

// signing: Node accepts our signature, and refuses it on a changed message
const nodeKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: toB64u(pub.slice(1, 33)), y: toB64u(pub.slice(33)) }, format: 'jwk' })
const check = (msg, sig) => verify('sha256', Buffer.from(msg), { key: nodeKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig))
for (const text of ['', 'a', 'our week', 'x'.repeat(500)]) {
  const sig = sign(priv, utf8(text))
  assert.equal(sig.length, 64)
  assert.ok(check(utf8(text), sig), 'signature on ' + text.length + ' characters')
  assert.ok(!check(utf8(text + '!'), sig))
}
same(sign(priv, utf8('same')), sign(priv, utf8('same')), 'the same message signs the same way')

// the token a push service checks
const token = vapidToken(priv, 'https://fcm.googleapis.com', 'https://example.org/', 1900000000)
const [h, p, s] = token.split('.')
same(JSON.parse(Buffer.from(h, 'base64url')), { typ: 'JWT', alg: 'ES256' })
same(JSON.parse(Buffer.from(p, 'base64url')), { aud: 'https://fcm.googleapis.com', exp: 1900000000, sub: 'https://example.org/' })
assert.ok(check(utf8(h + '.' + p), fromB64u(s)))

// the message: a phone, played here by Node, opens what we sealed (RFC 8291)
function open(body, phone, secret) {
  const salt = body.subarray(0, 16), size = body.readUInt32BE(16), idLength = body[20]
  const sender = body.subarray(21, 21 + idLength), sealed = body.subarray(21 + idLength)
  assert.equal(size, 4096); assert.equal(idLength, 65)
  const hm = (key, data) => createHmac('sha256', key).update(data).digest()
  const shared = phone.computeSecret(sender)
  const ikm = hm(hm(secret, shared), Buffer.concat([Buffer.from('WebPush: info\0'), phone.getPublicKey(), sender, Buffer.from([1])]))
  const prk = hm(salt, ikm)
  const key = hm(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).subarray(0, 16)
  const nonce = hm(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).subarray(0, 12)
  const d = createDecipheriv('aes-128-gcm', key, nonce)
  d.setAuthTag(sealed.subarray(sealed.length - 16))
  const plain = Buffer.concat([d.update(sealed.subarray(0, sealed.length - 16)), d.final()])
  assert.equal(plain[plain.length - 1], 2, 'ends with the last-record mark')
  return plain.subarray(0, plain.length - 1).toString()
}
for (const text of ['{"title":"Test"}', JSON.stringify({ title: 'عشا', body: 'x'.repeat(900) })]) {
  const phone = createECDH('prime256v1'); phone.generateKeys()
  const secret = randomBytes(16)
  const body = Buffer.from(webPushBody([...phone.getPublicKey()], [...secret], utf8(text)))
  assert.equal(open(body, phone, secret), text)
  const other = createECDH('prime256v1'); other.generateKeys()
  assert.throws(() => open(body, other, secret), 'another phone cannot read it')
}
assert.throws(() => webPushBody(hex('04' + '11'.repeat(64)), [...randomBytes(16)], [1]), /curve/, 'a made-up key is refused')

// the example in RFC 8291, section 5: same keys in, same shared values out is covered above by Node;
// here, timing, since the script has to do this inside Google's limits
const t = Date.now()
const phone = createECDH('prime256v1'); phone.generateKeys()
webPushBody([...phone.getPublicKey()], [...randomBytes(16)], utf8('{"title":"speed"}'))
vapidToken(priv, 'https://web.push.apple.com', 'https://example.org/', 1900000000)
// the Apps Script editor refuses big numbers written like 8n, though Node takes them
for (const f of ['Push.gs', 'Code.gs', 'Remind.gs']) assert.doesNotMatch(readFileSync(new URL('../google/' + f, import.meta.url), 'utf8'), /\b(0x[0-9a-f]+|\d+)n\b/, f)
console.log('push checks passed, one message and token in', Date.now() - t, 'ms')
