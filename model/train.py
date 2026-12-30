"""Trains the word tagger on the generated sentences and writes src/lib/weights.js (whole numbers from -127 to 127).
   python3 model/train.py data.jsonl src/lib/weights.js [passes]      needs: pip install jax optax numpy"""
import sys, json, base64, time
import numpy as np, jax, jax.numpy as jnp, optax

BUCKETS, EMB, HID, LEN, GR = 2048, 32, 48, 28, 40
rows = [json.loads(l) for l in open(sys.argv[1])]
SH = max(max((max(o) if o else 0) for o in r[2]) for r in rows) + 1
SH = max(SH, int(sys.argv[4]) if len(sys.argv) > 4 else 0)
NT = 14
n = len(rows)
G = np.full((n, LEN, GR), BUCKETS, np.int16); S = np.zeros((n, LEN, SH), np.uint8); Y = np.zeros((n, LEN), np.int8); M = np.zeros((n, LEN), np.uint8)
for i, (_, g, on, y) in enumerate(rows):
    for j in range(len(y)):
        k = g[j][:GR]; G[i, j, :len(k)] = k; S[i, j, on[j]] = 1; Y[i, j] = y[j]; M[i, j] = 1
print('sentences', n, 'shapes', SH, flush=True)

key = jax.random.PRNGKey(0)
def init(key, *s, scale=None): return jax.random.normal(key, s) * (scale or (1 / np.sqrt(s[0])))
k = jax.random.split(key, 12)
IN = EMB + SH
def gru(a, b): return dict(W=init(a, IN, 3 * HID), U=init(b, HID, 3 * HID), b=jnp.zeros(3 * HID))
P = dict(E=init(k[0], BUCKETS, EMB, scale=.1), f=gru(k[1], k[2]), r=gru(k[3], k[4]),
         H=init(k[5], 2 * HID, HID), hb=jnp.zeros(HID), O=init(k[6], HID, NT), ob=jnp.zeros(NT), T=jnp.zeros((NT, NT)))

def run(p, x, m):
    def step(h, xm):
        x, m = xm
        a = x @ p['W'] + p['b']; u = h @ p['U']
        z = jax.nn.sigmoid(a[:, :HID] + u[:, :HID]); r = jax.nn.sigmoid(a[:, HID:2*HID] + u[:, HID:2*HID])
        c = jnp.tanh(a[:, 2*HID:] + r * u[:, 2*HID:])
        n = ((1 - z) * h + z * c) * m[:, None] + h * (1 - m[:, None])
        return n, n
    return jax.lax.scan(step, jnp.zeros((x.shape[1], HID)), (x, m))[1]

def logits(p, g, s, m, key=None):
    E = jnp.concatenate([p['E'], jnp.zeros((1, EMB))])
    c = (g < BUCKETS).sum(-1, keepdims=True).clip(1)
    e = E[g].sum(2) / jnp.sqrt(c)
    if key is not None:  # hide a word's spelling now and then, so the words around it have to be enough
        a, b = jax.random.split(key)
        e = e * jax.random.bernoulli(a, .9, e.shape[:2] + (1,)) * jax.random.bernoulli(b, .9, e.shape) / .9
    x = jnp.concatenate([e, s.astype(jnp.float32)], -1).transpose(1, 0, 2); mt = m.astype(jnp.float32).T
    f = run(p['f'], x, mt); r = run(p['r'], x[::-1], mt[::-1])[::-1]
    h = jnp.concatenate([f, r], -1).transpose(1, 0, 2)
    return jax.nn.relu(h @ p['H'] + p['hb']) @ p['O'] + p['ob']

def crf(p, o, y, m):   # the whole row of tags is judged together, not word by word
    m = m.astype(jnp.float32); y = y.astype(jnp.int32)
    pick = jnp.take_along_axis(o, y[..., None], -1)[..., 0]
    gold = (pick * m).sum(1) + (p['T'][y[:, :-1], y[:, 1:]] * m[:, 1:]).sum(1)
    def step(a, om):
        o, m = om
        n = jax.nn.logsumexp(a[:, :, None] + p['T'][None], 1) + o
        return jnp.where(m[:, None] > 0, n, a), None
    a, _ = jax.lax.scan(step, o[:, 0], (o[:, 1:].transpose(1, 0, 2), m[:, 1:].T))
    return (jax.nn.logsumexp(a, -1) - gold).mean()

passes, B = int(sys.argv[3]) if len(sys.argv) > 3 else 6, 256
val = n // 40; steps = (n - val) // B * passes
opt = optax.chain(optax.clip_by_global_norm(1.), optax.adamw(optax.cosine_onecycle_schedule(steps, 6e-3), weight_decay=1e-3))
st = opt.init(P)
@jax.jit
def train(P, st, g, s, y, m, key):
    l, d = jax.value_and_grad(lambda p: crf(p, logits(p, g, s, m, key), y, m))(P)
    u, st = opt.update(d, st, P); return optax.apply_updates(P, u), st, l
@jax.jit
def right(P, g, s, y, m):
    ok = (logits(P, g, s, m).argmax(-1) == y) | (m == 0); return ok.all(1).mean(), (ok & (m > 0)).sum() / m.sum()
rng = np.random.default_rng(0); t0 = time.time()
for ep in range(passes):
    tot = 0; order = rng.permutation(n - val) + val
    for i in range(0, len(order) // B * B, B):
        b = order[i:i+B]; key, kk = jax.random.split(key)
        P, st, l = train(P, st, G[b].astype(np.int32), S[b], Y[b], M[b], kk); tot += float(l)
    a, w = right(P, G[:val].astype(np.int32), S[:val], Y[:val], M[:val])
    print(f'pass {ep+1} loss {tot / (len(order)//B):.3f}  whole line right {float(a):.3f}  words right {float(w):.4f}  {time.time()-t0:.0f}s', flush=True)

out, blob = {}, b''
def put(name, a):
    global blob
    a = np.asarray(a, np.float32); s = float(np.abs(a).max() / 127) or 1.
    out[name] = dict(shape=list(a.shape), scale=round(s, 8), at=len(blob)); blob += np.clip(np.round(a / s), -127, 127).astype(np.int8).tobytes()
put('E', P['E'])
for d in 'fr':
    for q in 'WUb': put(d + q, P[d][q])
for q in ['H', 'hb', 'O', 'ob', 'T']: put(q, P[q])
open(sys.argv[2], 'w').write('// Made by model/train.py. Nothing in here is written by hand.\nexport const shapes = ' + json.dumps(out) + '\nexport const data = \'' + base64.b64encode(blob).decode() + '\'\n')
print('bytes', len(blob))
