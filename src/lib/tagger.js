// Runs the small trained model on the phone: words in, one tag per word out. No network, no library.
import { shapes, data } from './weights.js'
import { features, SHAPES, TAGS } from './tokens.js'

let W = null
function load() {
  const raw = atob(data), all = new Int8Array(raw.length)
  for (let i = 0; i < raw.length; i++) all[i] = raw.charCodeAt(i)
  W = {}
  for (const [name, { shape, scale, at }] of Object.entries(shapes)) {
    const size = shape.reduce((a, b) => a * b, 1), out = new Float32Array(size)
    for (let i = 0; i < size; i++) out[i] = all[at + i] * scale
    W[name] = out
  }
}
const EMB = shapes.E.shape[1], HID = shapes.fU.shape[0], N = TAGS.length
const sig = (x) => 1 / (1 + Math.exp(-x))
// out += v x m, where m has v.length rows
function times(v, m, cols, out) {
  for (let i = 0; i < v.length; i++) { const x = v[i]; if (x) for (let j = 0; j < cols; j++) out[j] += x * m[i * cols + j] }
  return out
}
function pass(xs, dir) {
  const A = W[dir + 'W'], U = W[dir + 'U'], b = W[dir + 'b']
  let h = new Float32Array(HID)
  return xs.map((x) => {
    const a = times(x, A, 3 * HID, Float32Array.from(b)), u = times(h, U, 3 * HID, new Float32Array(3 * HID)), n = new Float32Array(HID)
    for (let i = 0; i < HID; i++) {
      const z = sig(a[i] + u[i]), r = sig(a[HID + i] + u[HID + i])
      n[i] = (1 - z) * h[i] + z * Math.tanh(a[2 * HID + i] + r * u[2 * HID + i])
    }
    return (h = n)
  })
}
const lse = (v) => { const m = Math.max(...v); return m + Math.log(v.reduce((s, x) => s + Math.exp(x - m), 0)) }

/** Returns { tags, sure }: a tag for each word, and how likely the whole row of tags is, from 0 to 1. */
export function tag(tokens, marks) {
  if (!tokens.length) return { tags: [], sure: 1 }
  if (!W) load()
  const xs = features(tokens, marks).map(({ grams, on }) => {
    const x = new Float32Array(EMB + SHAPES), g = grams.slice(0, 40), by = 1 / Math.sqrt(g.length)
    for (const k of g) for (let j = 0; j < EMB; j++) x[j] += W.E[k * EMB + j] * by
    for (const k of on) x[EMB + k] = 1
    return x
  })
  const f = pass(xs, 'f'), r = pass(xs.slice().reverse(), 'r').reverse()
  const o = xs.map((_, i) => {
    const h = times([...f[i], ...r[i]], W.H, HID, Float32Array.from(W.hb)).map((v) => Math.max(v, 0))
    return times(h, W.O, N, Float32Array.from(W.ob))
  })
  // the best row of tags, and the total of all rows to compare it with
  let best = [...o[0]], sum = [...o[0]]
  const from = []
  for (let i = 1; i < o.length; i++) {
    const nb = [], ns = [], back = []
    for (let t = 0; t < N; t++) {
      let k = 0
      const all = best.map((v, p) => v + W.T[p * N + t])
      all.forEach((v, p) => { if (v > all[k]) k = p })
      nb.push(all[k] + o[i][t]); back.push(k)
      ns.push(lse(sum.map((v, p) => v + W.T[p * N + t])) + o[i][t])
    }
    best = nb; sum = ns; from.push(back)
  }
  let k = best.indexOf(Math.max(...best))
  const sure = Math.exp(best[k] - lse(sum)), path = [k]
  for (let i = from.length - 1; i >= 0; i--) { k = from[i][k]; path.unshift(k) }
  return { tags: path.map((t) => TAGS[t]), sure }
}
