/**
 * Our week: sending a notification straight from the sheet's script.
 *
 * Phones accept notifications through the Web Push standard: the message is encrypted for one
 * phone (RFC 8291) and signed with this script's own key (VAPID, RFC 8292). Apps Script has no
 * built-in tools for the curve maths or for AES-GCM, so they are written out here. Nothing in this
 * file talks to the network or to the sheet; Code.gs does that.
 *
 * It needs three small helpers from Code.gs: hmac_(key, data), sha256_(data) and random_(n).
 * Everywhere, "bytes" is a plain array of numbers from 0 to 255.
 */

// The Apps Script editor refuses big-number literals (a number with an n after it), so the few that the maths needs are made here once.
const _0 = BigInt(0), _1 = BigInt(1), _2 = BigInt(2), _3 = BigInt(3), _4 = BigInt(4), _8 = BigInt(8), _120 = BigInt(120), _127 = BigInt(127), _225 = BigInt(225), _255 = BigInt(255)

// ---------- bytes ----------

function utf8_(text) {
  const s = unescape(encodeURIComponent(String(text)))
  const out = []
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i))
  return out
}

const B64U_ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function toB64u_(bytes) {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2]
    out += B64U_[a >> 2] + B64U_[((a & 3) << 4) | ((b || 0) >> 4)]
    if (i + 1 < bytes.length) out += B64U_[((b & 15) << 2) | ((c || 0) >> 6)]
    if (i + 2 < bytes.length) out += B64U_[c & 63]
  }
  return out
}

function fromB64u_(text) {
  const s = String(text).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const out = []
  let bits = 0, have = 0
  for (let i = 0; i < s.length; i++) {
    const v = B64U_.indexOf(s[i])
    if (v < 0) throw new Error('not base64')
    bits = (bits << 6) | v
    have += 6
    if (have >= 8) { have -= 8; out.push((bits >> have) & 255) }
  }
  return out
}

function toBig_(bytes) {
  let n = _0
  for (let i = 0; i < bytes.length; i++) n = (n << _8) | BigInt(bytes[i])
  return n
}

function fromBig_(n, length) {
  const out = new Array(length)
  for (let i = length - 1; i >= 0; i--) { out[i] = Number(n & _255); n >>= _8 }
  return out
}

// ---------- the P-256 curve ----------

const P_ = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff')
const N_ = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551')
const B_ = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b')
const G_ = [
  BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
  BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'),
]

function mod_(a, m) { const r = a % m; return r < _0 ? r + m : r }

function inverse_(a, m) {
  let r0 = m, r1 = mod_(a, m), t0 = _0, t1 = _1
  while (r1 !== _0) {
    const q = r0 / r1
    const r2 = r0 - q * r1; r0 = r1; r1 = r2
    const t2 = t0 - q * t1; t0 = t1; t1 = t2
  }
  return mod_(t0, m)
}

// k times the point (x, y). Points in between are kept as (X, Y, Z) so that only one division is needed, at the end.
function multiply_(k, point) {
  const x2 = point[0], y2 = point[1]
  let X = _0, Y = _1, Z = _0   // Z = 0 is "nothing yet"
  const double = function () {
    if (Z === _0) return
    const delta = mod_(Z * Z, P_), gamma = mod_(Y * Y, P_), beta = mod_(X * gamma, P_)
    const alpha = mod_(_3 * (X - delta) * (X + delta), P_)
    const X3 = mod_(alpha * alpha - _8 * beta, P_)
    const Z3 = mod_((Y + Z) * (Y + Z) - gamma - delta, P_)
    Y = mod_(alpha * (_4 * beta - X3) - _8 * gamma * gamma, P_)
    X = X3; Z = Z3
  }
  const add = function () {
    if (Z === _0) { X = x2; Y = y2; Z = _1; return }
    const zz = mod_(Z * Z, P_)
    const h = mod_(x2 * zz - X, P_), r = mod_(y2 * Z * zz - Y, P_)
    if (h === _0) { if (r === _0) double(); else Z = _0; return }
    const hh = mod_(h * h, P_), hhh = mod_(h * hh, P_), v = mod_(X * hh, P_)
    const X3 = mod_(r * r - hhh - _2 * v, P_)
    Y = mod_(r * (v - X3) - Y * hhh, P_)
    Z = mod_(Z * h, P_)
    X = X3
  }
  const bits = k.toString(2)
  for (let i = 0; i < bits.length; i++) { double(); if (bits[i] === '1') add() }
  if (Z === _0) throw new Error('point at infinity')
  const zi = inverse_(Z, P_), zi2 = mod_(zi * zi, P_)
  return [mod_(X * zi2, P_), mod_(Y * zi2 * zi, P_)]
}

// 65 bytes: 4, then x, then y. This is how phones and push services write a public key.
function pointToBytes_(point) { return [4].concat(fromBig_(point[0], 32), fromBig_(point[1], 32)) }

function pointFromBytes_(bytes) {
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('bad public key')
  const x = toBig_(bytes.slice(1, 33)), y = toBig_(bytes.slice(33))
  if (x >= P_ || y >= P_ || mod_(y * y - (x * x * x - _3 * x + B_), P_) !== _0) throw new Error('key is not on the curve')
  return [x, y]
}

// a new private key, as 32 bytes
function newKey_() {
  return fromBig_(mod_(toBig_(random_(40)), N_ - _1) + _1, 32)
}

function publicKey_(privateBytes) { return pointToBytes_(multiply_(toBig_(privateBytes), G_)) }

// ---------- signing (ECDSA with SHA-256, the "ES256" of a web token) ----------

// The one-time number is worked out from the key and the message (RFC 6979), so it never depends on luck.
function sign_(privateBytes, message) {
  const d = toBig_(privateBytes)
  const hash = sha256_(message)
  const z = toBig_(hash)
  const h1 = fromBig_(mod_(z, N_), 32)
  let V = new Array(32).fill(1), K = new Array(32).fill(0)
  K = hmac_(K, V.concat([0], privateBytes, h1)); V = hmac_(K, V)
  K = hmac_(K, V.concat([1], privateBytes, h1)); V = hmac_(K, V)
  for (;;) {
    V = hmac_(K, V)
    const k = toBig_(V)
    if (k >= _1 && k < N_) {
      const r = mod_(multiply_(k, G_)[0], N_)
      const s = mod_(inverse_(k, N_) * (z + r * d), N_)
      if (r !== _0 && s !== _0) return fromBig_(r, 32).concat(fromBig_(s, 32))
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V)
  }
}

// What goes in the Authorization header: proof that the message comes from this script.
// audience is the push service's address, like https://fcm.googleapis.com
function vapidToken_(privateBytes, audience, subject, expiresAtSeconds) {
  const part = function (o) { return toB64u_(utf8_(JSON.stringify(o))) }
  const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: audience, exp: expiresAtSeconds, sub: subject })
  return unsigned + '.' + toB64u_(sign_(privateBytes, utf8_(unsigned)))
}

// ---------- AES-128-GCM ----------

let SBOX_ = null

function sbox_() {
  if (SBOX_) return SBOX_
  const rot = function (x, n) { return ((x << n) | (x >> (8 - n))) & 255 }
  const box = new Array(256)
  let p = 1, q = 1
  do {
    p = (p ^ (p << 1) ^ (p & 128 ? 0x11b : 0)) & 255
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255
    if (q & 128) q ^= 9
    box[p] = (q ^ rot(q, 1) ^ rot(q, 2) ^ rot(q, 3) ^ rot(q, 4) ^ 0x63) & 255
  } while (p !== 1)
  box[0] = 0x63
  SBOX_ = box
  return box
}

function aesKey_(key) {
  const box = sbox_()
  const w = key.slice()
  let rcon = 1
  for (let i = 16; i < 176; i += 4) {
    let t = w.slice(i - 4, i)
    if (i % 16 === 0) {
      t = [box[t[1]] ^ rcon, box[t[2]], box[t[3]], box[t[0]]]
      rcon = (rcon << 1) ^ (rcon & 128 ? 0x11b : 0)
    }
    for (let j = 0; j < 4; j++) w.push(w[i - 16 + j] ^ t[j])
  }
  return w
}

function aesBlock_(w, block) {
  const box = sbox_()
  const x2 = function (b) { return ((b << 1) ^ (b & 128 ? 0x11b : 0)) & 255 }
  let s = block.map(function (b, i) { return b ^ w[i] })
  for (let round = 1; round <= 10; round++) {
    const t = new Array(16)
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) t[4 * c + r] = box[s[4 * ((c + r) % 4) + r]]
    if (round < 10) {
      for (let c = 0; c < 4; c++) {
        const a = t.slice(4 * c, 4 * c + 4)
        const all = a[0] ^ a[1] ^ a[2] ^ a[3]
        for (let r = 0; r < 4; r++) t[4 * c + r] = a[r] ^ all ^ x2(a[r] ^ a[(r + 1) % 4])
      }
    }
    s = t.map(function (b, i) { return b ^ w[16 * round + i] })
  }
  return s
}

// returns the encrypted text followed by its 16-byte tag
function aesGcm_(key, nonce, plain) {
  const w = aesKey_(key)
  const H = toBig_(aesBlock_(w, new Array(16).fill(0)))
  const R = _225 << _120
  const times = function (x) {
    let z = _0, v = H
    for (let i = _127; i >= _0; i--) {
      if ((x >> i) & _1) z ^= v
      v = v & _1 ? (v >> _1) ^ R : v >> _1
    }
    return z
  }
  const counter = function (n) { return nonce.concat([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]) }
  const out = []
  let y = _0
  for (let i = 0; i < plain.length; i += 16) {
    const pad = aesBlock_(w, counter(2 + i / 16))
    const chunk = plain.slice(i, i + 16).map(function (b, j) { return b ^ pad[j] })
    Array.prototype.push.apply(out, chunk)
    while (chunk.length < 16) chunk.push(0)
    y = times(y ^ toBig_(chunk))
  }
  y = times(y ^ BigInt(plain.length * 8))
  const first = aesBlock_(w, counter(1))
  return out.concat(fromBig_(y, 16).map(function (b, j) { return b ^ first[j] }))
}

// ---------- the message itself ----------

// Encrypts `plain` so that only the phone holding these two keys can read it.
// phoneKey is the phone's public key (65 bytes), phoneSecret its 16-byte secret. Both come with its subscription.
function webPushBody_(phoneKey, phoneSecret, plain) {
  if (phoneSecret.length !== 16) throw new Error('bad secret')
  if (plain.length > 3000) throw new Error('too long for a notification')
  const theirs = pointFromBytes_(phoneKey)
  const ours = newKey_()                       // used for this one message and then forgotten
  const oursPublic = publicKey_(ours)
  const shared = fromBig_(multiply_(toBig_(ours), theirs)[0], 32)
  const salt = random_(16)
  const expand = function (key, info, length) { return hmac_(key, info.concat([1])).slice(0, length) }
  const ikm = expand(hmac_(phoneSecret, shared), utf8_('WebPush: info').concat([0], phoneKey, oursPublic), 32)
  const prk = hmac_(salt, ikm)
  const key = expand(prk, utf8_('Content-Encoding: aes128gcm').concat([0]), 16)
  const nonce = expand(prk, utf8_('Content-Encoding: nonce').concat([0]), 12)
  const sealed = aesGcm_(key, nonce, plain.concat([2]))   // the 2 marks the last (and only) record
  return salt.concat([0, 0, 16, 0], [65], oursPublic, sealed)
}
