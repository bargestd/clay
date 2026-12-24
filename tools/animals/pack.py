"""The animals' pack: the remesher's levels (work/<id>_L<n>.*) with the rig's weights put back on them, the horse's own
hair as ribbons, the coats, into public/data/v1/animals/ (animals.json, animals.bin, pictures as KTX2 arrays, one array
a level: colour with roughness in its alpha, and relief).
  uv run --no-project --with pillow --with numpy --with scipy python -I tools/animals/pack.py <repo root> [--no-pictures]
A vertex is 24 bytes: position (4 i16: tenths of a millimetre, then its part: 0 skin 1 mane 2 tail 3 feather), normal
(4 i8, then a hair's shade), uv (2 u16), bones (4 u8), weights (4 u8).
"""
import hashlib, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree
sys.path.insert(0, str(Path(__file__).parent)); import tack
R = Path(sys.argv[1]); W = R / 'pipeline/cache/animals/work'; OUT = R / 'public/data/v1/animals'; OUT.mkdir(parents=True, exist_ok=True)
MODELS = {k: v for k, v in json.loads((R / 'tools/animals/models.json').read_text()).items() if k != '//'}
LEVELS = 4; SIZE = [1024, 512, 256, 128]
rng = np.random.default_rng(7)

def level(m, n):
    b = (W / f'{m}_L{n}.bin').read_bytes(); assert b[:4] == b'ACM1'
    nv, ni = struct.unpack_from('<II', b, 4); f = np.frombuffer(b, '<f4', nv * 8, 12)
    return f[:nv * 3].reshape(-1, 3), f[nv * 3:nv * 6].reshape(-1, 3), f[nv * 6:].reshape(-1, 2), np.frombuffer(b, '<u4', ni, 12 + nv * 32).reshape(-1, 3)

def weights(P, rig, nb, k=3):
    """each point's bones from the rigged source's nearest skin"""
    t = rig['tree']; d, i = t.query(P, k=k); w = 1 / (d + 1e-5) ** 2; w /= w.sum(1, keepdims=True)
    F = np.zeros((len(P), nb))
    for q in range(k):
        for c in range(4): np.add.at(F, (np.arange(len(P)), rig['bi'][i[:, q], c]), rig['bw'][i[:, q], c] * w[:, q])
    return F

def four(F):
    bi = np.argsort(-F, 1)[:, :4]; bw = np.take_along_axis(F, bi, 1); bw /= bw.sum(1, keepdims=True); q = np.floor(bw * 255 + 0.5).astype(int); q[:, 0] += 255 - q.sum(1)
    return bi.astype('u1'), q.astype('u1')

def cluster(X, K):
    c = X[rng.choice(len(X), K, replace=False)]
    for _ in range(12):
        a = cKDTree(c).query(X)[1]
        for j in range(K):
            s = a == j
            if s.any(): c[j] = X[s].mean(0)
    return cKDTree(X).query(c)[1], np.bincount(a, minlength=K)

HAIR = {'mane': ([300, 110, 36, 10], 0.030, 1), 'tail': ([170, 64, 22, 7], 0.034, 2), 'feather': ([260, 60, 0, 0], 0.013, 3)}
def ribbons(m, n, rig, J):
    """the source's hairs, gathered into ribbons that follow the middle hair of each lock"""
    H = np.load(W / f'{m}_hair.npy'); names = J['bones']; low = H[:, 0, 1] < 0.5; back = H[:, 0, 2] < -0.5; seg = [5, 3, 2, 1][n]
    V = []
    for part, sel in (('mane', ~low & ~back), ('tail', ~low & back), ('feather', low)):
        Ks, width, code = HAIR[part]; K = Ks[n]
        if not K: continue
        if not sel.any(): continue   # (this one has none there)
        X = H[sel]; K = min(K, len(X)); pick, _ = cluster(X[:, [0, 3, 5]].reshape(len(X), -1), K); C = X[pick]; w0 = width * (Ks[0] / K) ** 0.62
        if part == 'mane': # the last locks over the withers shorter and shorter, not cut off square
            z = C[:, 0, 2]; k = np.clip((z - z.min()) / 0.30, 0, 1)[:, None, None]; C = C[:, :1] + (C - C[:, :1]) * (0.28 + 0.72 * k) * rng.uniform(0.86, 1.06, (K, 1, 1))
        if part == 'tail': # gathered at the dock, fullest half way down, its ends uneven
            C = C.copy(); C[:, :, 1] = C[:, :1, 1] + (C[:, :, 1] - C[:, :1, 1]) * rng.uniform(0.80, 1.08, (K, 1)); y = C[..., 1]; top, end = y.max(), np.percentile(y[:, -1], 10); q = (top - y) / (top - end)
            cx = np.median(X[:, :, 0]); g = np.interp(q, [0, 0.12, 0.45, 1], [0.30, 0.62, 1, 0.72]); zy = np.argsort(X[..., 1].ravel()); zs = X[..., 2].ravel()[zy]; w = max(1, len(zs) // 12); ys = X[..., 1].ravel()[zy]
            cz = np.interp(y, [ys[i:i + w].mean() for i in range(0, len(zs), w)], [zs[i:i + w].mean() for i in range(0, len(zs), w)]); C[..., 0] = cx + (C[..., 0] - cx) * g; C[..., 2] = cz + (C[..., 2] - cz) * g
        t = np.linspace(0, 5, seg + 1); lo = np.floor(np.minimum(t, 4.999)).astype(int); C = C[:, lo] * (1 - (t - lo))[None, :, None] + C[:, lo + 1] * (t - lo)[None, :, None]
        T = np.gradient(C, axis=1) if seg > 1 else np.repeat((C[:, 1:] - C[:, :1]), 2, 1); T /= np.linalg.norm(T, axis=2, keepdims=True) + 1e-9
        # out of the hair's volume: from the neck's, the tail's or the leg's middle
        mid = C.copy(); mid[..., 0] = 0
        if part == 'tail': # (its middle at each height, a little ahead: a tail's hair faces back and out all the way down)
            o = np.argsort(C[..., 1].ravel()); b = np.array_split(o, 12); mid[..., 2] = np.interp(C[..., 1], [C[..., 1].ravel()[i].mean() for i in b], [C[..., 2].ravel()[i].mean() for i in b]) + 0.045
        if part == 'feather':
            for sx in (-1, 1):
                for fr in (True, False):
                    s = (np.sign(C[:, 0, 0]) == sx) & ((C[:, 0, 2] > 0) == fr); s2 = (np.sign(X[:, 0, 0]) == sx) & ((X[:, 0, 2] > 0) == fr)
                    if s.any(): mid[s] = X[s2, 0].mean(0)
        O = C - mid; O -= (O * T).sum(2, keepdims=True) * T; O[..., 1] += 1e-4; O /= np.linalg.norm(O, axis=2, keepdims=True) + 1e-9
        S = np.cross(T, O); a = rng.normal(0, 0.45, (K, 1, 1)); S = S * np.cos(a) + O * np.sin(a)
        taper = np.interp(np.linspace(0, 1, seg + 1), [0, 0.15, 0.6, 1], [0.7, 1, 1, 0.45])[None, :, None] * w0 / 2
        O2 = O * 0.9 + np.array([0, 1.0, 0]) * (0.15 + (0.0 if part == 'feather' else 1.1) * np.clip(1 - np.linspace(0, 1, seg + 1) / 0.4, 0, 1))[None, :, None]   # (at its root a lock lies over the crest or the dock and faces up)
        O2 /= np.linalg.norm(O2, axis=2, keepdims=True)
        P = np.stack([C - S * taper, C + S * taper], 2).reshape(-1, 3); N = np.repeat(O2, 2, 1).reshape(-1, 3)
        u0 = rng.uniform(0, 0.8, (K, 1)); v = np.broadcast_to(np.linspace(0, 1, seg + 1), (K, seg + 1)); uv = np.stack([np.stack([np.broadcast_to(u0, v.shape), v], 2), np.stack([np.broadcast_to(u0 + 0.2, v.shape), v], 2)], 2).reshape(-1, 2)
        shade = np.repeat(rng.integers(40, 127, K), 2 * (seg + 1))
        q = (np.arange(K)[:, None] * 2 * (seg + 1) + np.arange(seg)[None] * 2).reshape(-1, 1); idx = (q + np.array([[0, 2, 1, 1, 2, 3]])).reshape(-1, 3)
        F = weights(np.repeat(C[:, 0], 2 * (seg + 1), 0), rig, len(names))
        for e in ('earL', 'earR', 'jaw'): F[:, names.index('head')] += F[:, names.index(e)]; F[:, names.index(e)] = 0
        if part == 'tail':
            F[:] = 0; tb = [names.index(f'tail{i}') for i in range(3)]; y = P[:, 1]; hy = [J['head'][b][1] for b in tb] + [J['tail'][tb[2]][1]]; s = np.interp(-y, [-h for h in hy], [0, 1, 2, 3]) - 0.5
            for i, b in enumerate(tb): F[:, b] = np.clip(1 - abs(np.clip(s, 0, 2) - i), 0, 1)
        V.append((P, N, uv, idx, F, np.full(len(P), code), shade))
    return V

def tufts(m, n, rig, J):
    """a curly coat's locks over the parts of the skin that are hair (the source's second material): short ribbons that rise and curl over"""
    K, seg, size = [(3000, 2, 0.027), (900, 1, 0.038), (280, 1, 0.056), (0, 0, 0)][n]
    if not K: return []
    z = np.load(W / f'{m}_rig.npz'); P0 = z['pos'].astype('f8'); t = z['tri'][z['mat'] == 1]; A, B, C = (P0[t[:, q]] for q in range(3)); N0 = np.cross(B - A, C - A); ar = np.linalg.norm(N0, axis=1); g = np.random.default_rng(12)
    pick = g.choice(len(t), K * 6, p=ar / ar.sum()); u, v = g.random((2, K * 6)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; X = A[pick] + (B - A)[pick] * u[:, None] + (C - A)[pick] * v[:, None]
    # (spread evenly: the one farthest from those before it among a few)
    keep, tr = [], None
    for s in range(0, K * 6, 6):
        q = X[s:s + 6]; b = 0 if not keep else int(np.argmax(cKDTree(np.array(keep[-1200:])).query(q)[0])) if s % 60 else 0; keep.append(q[b]); pick[s // 6] = pick[s + b]
    X = np.array(keep); idn = pick[:K]; nm = N0[idn] / ar[idn][:, None]
    d, i = cKDTree(P0).query(X, k=24); sm = z['nrm'][i].astype('f8').sum(1); sm /= np.linalg.norm(sm, axis=1, keepdims=True) + 1e-9; nm = sm
    r = g.normal(size=(K, 3)) + [0, -0.7, -0.25]; T = r - (r * nm).sum(1, keepdims=True) * nm; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; S = np.cross(nm, T)
    # each a lock lying on the coat, its middle raised; none over the eyes, small ones round the face
    eye = z['pos'][np.unique(z['tri'][z['mat'] == 3])].astype('f8'); bare = z['pos'][np.unique(z['tri'][z['mat'] == 0])].astype('f8'); de = cKDTree(eye).query(X)[0]; ok = de > 0.010; L = size * g.uniform(0.75, 1.2, K) * np.interp(np.minimum(cKDTree(bare).query(X)[0], de - 0.006), [0, 0.03], [0.45, 1])
    X, nm, T, S, L = X[ok], nm[ok], T[ok], S[ok], L[ok][:, None, None]; K = len(X); s = np.linspace(-0.5, 0.5, seg + 1); up = np.where(np.abs(s) < 0.2, 0.17, 0.02) if seg > 1 else np.array([0.02, 0.16]); lean = g.normal(0, 0.16, (K, 1, 1))
    M = X[:, None] + nm[:, None] * (up[None, :, None] * L) + T[:, None] * (s[None, :, None] * L); side = (S[:, None] + nm[:, None] * lean) * L * 0.5
    V = np.stack([M - side, M + side], 2).reshape(-1, 3); N = np.repeat(nm[:, None] + T[:, None] * (0.25 * s)[None, :, None] + [0, 0.08, 0], 2, 1).reshape(-1, 3)
    c = g.integers(0, 16, K); cu, cv = (c % 4)[:, None] / 4, (c // 4)[:, None] / 4; vv = cv + (0.004 + 0.242 * (s + 0.5))[None]; uv = np.stack([np.stack([np.broadcast_to(cu + o, vv.shape), vv], 2) for o in (0.004, 0.246)], 2).reshape(-1, 2)
    q = (np.arange(K)[:, None] * 2 * (seg + 1) + np.arange(seg)[None] * 2).reshape(-1, 1); idx = (q + np.array([[0, 2, 1, 1, 2, 3]])).reshape(-1, 3); F = weights(np.repeat(X, 2 * (seg + 1), 0), rig, len(J['bones']))
    ears = F[::2 * (seg + 1)][:, [J['bones'].index('earL'), J['bones'].index('earR')]].sum(1); sh = np.where(ears > 0.5, g.integers(60, 74, K), g.integers(84, 112, K))   # (the ears' darker locks: the shader warms them)
    return [(V, N, uv, idx, F, np.full(len(V), -1), np.repeat(sh, 2 * (seg + 1)))]

def wet(m, n, rig, J, d):
    """eyeballs and nose as smooth pieces of their own, which shine (part codes -2 and -3): 'wet' in models.json names the source's materials they are measured from"""
    z = np.load(W / f'{m}_rig.npz'); out = []
    def ball(q, code, rows, cols, grow):
        c, h = (q.min(0) + q.max(0)) / 2, np.ptp(q, axis=0) / 2 * grow; a, b = np.meshgrid(np.linspace(0, np.pi, rows + 1), np.linspace(0, 2 * np.pi, cols + 1), indexing='ij'); u = np.stack([np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)], -1).reshape(-1, 3)
        i = (np.arange(rows)[:, None] * (cols + 1) + np.arange(cols)[None]).reshape(-1, 1); x = (i + np.array([[0, 1, cols + 1, 1, cols + 2, cols + 1]])).reshape(-1, 3); P = c + u * h; x = x[np.linalg.norm(np.cross(P[x[:, 1]] - P[x[:, 0]], P[x[:, 2]] - P[x[:, 0]]), axis=1) > 1e-10]
        F = np.repeat(weights(c[None], rig, len(J['bones'])), len(P), 0); out.append((P, u / h, np.zeros((len(P), 2)), x, F, np.full(len(P), code), np.zeros(len(P))))
    q = z['pos'][np.unique(z['tri'][z['mat'] == d['eye']])].astype('f8')
    for s in (-1, 1): ball(q[q[:, 0] * s > 0], -2, *[(8, 12), (5, 8), (4, 6), (3, 4)][n], d.get('grow', 1.01))
    if 'nose' in d: q = z['pos'][np.unique(z['tri'][z['mat'] == d['nose']])].astype('f8'); q = q[q[:, 2] > q[:, 2].max() - 0.012]; q = q[q[:, 1] > q[:, 1].max() - d.get('noseHeight', 0.018)]; ball(q, -3, *[(9, 14), (5, 8), (4, 6), (3, 5)][n], 1.06)
    return out

def put(parts):
    global blob
    rows, ix, at = [], [], 0
    for P, N, uv, idx, F, code, shade in parts:
        bi, bw = four(F); v = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2), ('b', 'u1', 4), ('w', 'u1', 4)])
        v['p'][:, :3] = np.round(P * 10000); v['p'][:, 3] = code; v['n'][:, :3] = np.round(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9) * 127); v['n'][:, 3] = shade
        v['t'] = np.round(np.clip(uv, 0, 1) * 65535); v['b'] = bi; v['w'] = bw; rows.append(v.tobytes()); ix.append(idx + at); at += len(P)
    ix = np.concatenate(ix).astype('<u2'); assert at < 65536
    o = len(blob); blob += b''.join(rows); i = len(blob); blob += ix.tobytes(); blob += b'\0' * (-len(blob) % 4)
    return {'v': o, 'nv': at, 'i': i, 'ni': int(ix.size)}

blob = bytearray(); meta = {'v': 1, 'models': {}, 'layers': [], 'sizes': SIZE}
pics = [[] for _ in range(LEVELS)]; nrms = [[] for _ in range(LEVELS)]
def rgba(m, n, what): return np.frombuffer((W / f'{m}_L{n}_{what}.rgba').read_bytes(), 'u1').reshape(SIZE[n], SIZE[n], 4)
lin = lambda c: (c / 255.0) ** 2.2
def broad(l):
    """a picture's lightness with what is finer than about a sixtieth of it blurred away"""
    q = np.log(np.maximum(l, 1e-3)); s = l.shape[0] / 100; pale = 1 / (1 + np.exp(-(gaussian_filter(q, s / 12) - np.log(0.11)) * 7)); out = 0 # (its pale and its dark patches each by themselves)
    for m in (pale, 1 - pale): out = out + m * gaussian_filter(q * m, s) / np.maximum(gaussian_filter(m, s), 1e-3)
    return np.exp(out)
def coat(c, how):
    """a horse's photographed coat turned to another colour: its light and dark kept, its hue the coat's"""
    x = lin(c[..., :3].astype('f4')); l = x @ [0.2126, 0.7152, 0.0722]; md = np.median(l[l > 0.002]); r = l / md
    f = {'darkbay': lambda: np.stack([0.060 * r, 0.027 * r, 0.016 * r], -1) * np.where(r > 5, 4.0, 1.0)[..., None],
         'black': lambda: np.stack([0.018 * r ** .8, 0.016 * r ** .8, 0.016 * r ** .8], -1),
         'white': lambda: np.stack([0.66 * r ** .28, 0.62 * r ** .28, 0.55 * r ** .28], -1),
         # a zebu's cream: the pied cow's patches (what is broad in its picture) flattened, the hair and folds kept
         'cream': lambda: (lambda b: np.stack([k * b ** .05 * (l / np.maximum(b, 1e-4)) ** e for k, e in ((0.50, .55), (0.43, .60), (0.33, .68))], -1))(broad(l)),
         'blackgoat': lambda: np.stack([0.034 * r ** 1.15, 0.027 * r ** 1.15, 0.022 * r ** 1.15], -1).clip(0.004, 0.16),
         'roan': lambda: np.stack([0.235 * r ** .55, 0.215 * r ** .55, 0.205 * r ** .55], -1)}[how]()
    return np.dstack([(f.clip(0, 0.9) ** (1 / 2.2) * 255).round().astype('u1'), c[..., 3]])
def places(m, n, normals=False):
    """where on the body each texel of a level's picture is, or which way it faces (texels between the pieces: the nearest piece's)"""
    P, N, uv, idx = level(m, n); P = N if normals else P; s = SIZE[n]; g = np.full((s, s, 3), np.nan, 'f4')
    for t in idx:
        q = uv[t] * s; a, b, c = q; lo = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(q.max(0)).astype(int) + 2, s); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5); u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        k = (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02); g[lo[1]:hi[1], lo[0]:hi[0]][k] = (P[t[0]] + u[..., None] * (P[t[1]] - P[t[0]]) + v[..., None] * (P[t[2]] - P[t[0]]))[k]
    i = distance_transform_edt(np.isnan(g[..., 0]), return_distances=False, return_indices=True); return g[i[0], i[1]]
def noise(P, f, seed):
    """smooth noise about the body, 0 to 1"""
    v = np.random.default_rng(seed).random((32, 32, 32)); q = P * f + 40; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): o = o + v[(i[..., 0] + x) % 32, (i[..., 1] + y) % 32, (i[..., 2] + z) % 32] * (t[..., 0] if x else 1 - t[..., 0]) * (t[..., 1] if y else 1 - t[..., 1]) * (t[..., 2] if z else 1 - t[..., 2])
    return o
def pinto(c, m, n):
    """brown and white: the bay's own photographed coat and its white turning, in great patches over the body; the legs
    white from the knee, the head brown but for its own blaze (a stand-in until a pinto's own model is in)"""
    P = places(m, n); w = 0.72 * noise(P, 2.1, 11) + 0.28 * noise(P, 5.2, 5) + 0.03 * (noise(P, 60, 3) - 0.5) + 0.02 * (noise(P * [1, 0.25, 1], 170, 4) - 0.5)
    w = w + np.clip((0.55 - P[..., 1]) / 0.25, 0, 1) * 0.5 - np.clip((P[..., 2] - 0.75) / 0.25, 0, 1) * 0.6; k = np.clip((w - 0.497) / 0.012, 0, 1)[..., None]
    a, b = lin(c[..., :3].astype('f4')), lin(coat(c, 'white')[..., :3].astype('f4')); return np.dstack([((a * (1 - k) + b * k) ** (1 / 2.2) * 255).round().astype('u1'), c[..., 3]])
def fulani(c, m, n):
    """the white cow: a zebu's cream hide, the model's own eyes, horns and hooves kept, a dark muzzle and dark in the ears"""
    P = places(m, n); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; o = lin(c[..., :3].astype('f4')); a = lin(coat(c, 'cream')[..., :3].astype('f4')); on = lambda v, e0, e1: np.clip((v - e0) / (e1 - e0), 0, 1)
    eye = 1 - on(np.sqrt(((np.stack([x, y, z], -1) - [0.118, 1.111, 0.916]) ** 2).sum(-1)), 0.020, 0.034); own = np.maximum(eye, np.maximum(on(y, 1.22, 1.25) * on(z, 0.6, 0.65) * on(x, 0.08, 0.10), 1 - on(y, 0.045, 0.06)))[..., None]
    nose = (on(z, 1.09, 1.13) * (1 - on(y, 0.95, 1.0)))[..., None]; a = a * (1 - nose) + a * [0.16, 0.13, 0.13] * nose; a = a * (1 - own) + o * own
    return np.dstack([((a.clip(0, 0.9) ** (1 / 2.2)) * 255).round().astype('u1'), c[..., 3]])
def grey(c, m, n):
    """the white horse: a grey gone white, warm and not chalk; the model's own eyes, the muzzle's dark skin, hooves of horn"""
    P = places(m, n); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; o = lin(c[..., :3].astype('f4')); a = lin(coat(c, 'white')[..., :3].astype('f4')) * [0.90, 0.87, 0.83]; on = lambda v, e0, e1: np.clip((v - e0) / (e1 - e0), 0, 1)
    nose = (on(z, 0.92, 1.0) * (1 - on(y, 1.24, 1.32)))[..., None]; hoof = (1 - on(y, 0.055, 0.075))[..., None]; r = np.hypot(y - 1.487, z - 0.822); eye = ((1 - on(r, 0.020, 0.032)) * on(x, 0.03, 0.05))[..., None]; lid = ((1 - on(r, 0.030, 0.060)) * on(x, 0.03, 0.05))[..., None]
    a = a * (1 - nose * (1 - np.array([0.20, 0.18, 0.18]))) * (1 - hoof * (1 - np.array([0.42, 0.36, 0.28]))) * (1 - 0.65 * lid); a = a * (1 - eye) + o * eye
    return np.dstack([((a.clip(0, 0.9) ** (1 / 2.2)) * 255).round().astype('u1'), c[..., 3]])
HELD = {}
def onto(m, n, of):
    """for each texel of a level's picture of `m`, the texel of the model `of`'s at the same place of the same animal: each
    bone's flesh carried to the other's bone, then the nearest skin there. For a coat photographed on one worn by the other"""
    if (m, n, of) in HELD: return HELD[m, n, of]
    P = places(m, n).reshape(-1, 3); a, b = (json.loads((W / f'{q}_rig.json').read_text()) for q in (m, of)); z, zo = (np.load(W / f'{q}_rig.npz') for q in (m, of)); by = np.ptp(zo['pos'], axis=0)[1] / np.ptp(z['pos'], axis=0)[1]
    d, i = cKDTree(z['pos']).query(P); F = np.zeros((len(P), len(a['bones'])), 'f4')
    for c in range(4): np.add.at(F, (np.arange(len(P)), z['bi'][i, c]), z['bw'][i, c])
    Y = np.zeros_like(P)
    for k in range(F.shape[1]):
        on = F[:, k] > 0
        if not on.any(): continue
        h, t, H, T = (np.array(q[e][k]) for q in (a, b) for e in ('head', 'tail')); u, U = t - h, T - H; l, L = np.linalg.norm(u), np.linalg.norm(U); u /= l; U /= L
        x = P[on] - h; s = x @ u; x = x - s[:, None] * u; v = np.cross(u, U); c = u @ U; x = x * c + np.cross(v, x) + v * (x @ v)[:, None] / (1 + c + 1e-6)   # (the shortest turn of one bone to the other)
        Y[on] += F[on, k, None] * (H + (s * L / l)[:, None] * U + x * by)
    Q, _, uv, idx = level(of, n); s = SIZE[n]; im = Image.new('L', (s, s)); dr = ImageDraw.Draw(im)
    for q in idx: dr.polygon([tuple(uv[k] * s) for k in q], fill=1)
    at = np.flatnonzero(np.asarray(im).ravel()); HELD[m, n, of] = at[cKDTree(places(of, n).reshape(-1, 3)[at]).query(Y.astype('f4'), workers=4)[1]].reshape(s, s); return HELD[m, n, of]
def calf(c, m, n):
    """a West African calf's fawn: the hair photographed on the bay horse, its colour a fawn deeper along the back and
    paler under, in the legs and round the muzzle and eyes; dark nose, hooves and tail's end; the model's own eyes"""
    P = places(m, n); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; on = lambda v, e0, e1: (lambda t: t * t * (3 - 2 * t))(np.clip((v - e0) / (e1 - e0), 0, 1)); at = lambda *q: np.sqrt(((np.stack([x, y, z], -1) - q) ** 2).sum(-1))
    l = lin(rgba('horse_bay', n, 'color')[..., :3].astype('f4')) @ [0.2126, 0.7152, 0.0722]; d = (l / np.maximum(broad(l), 1e-4)).ravel()[onto(m, n, 'horse_bay')].clip(0.55, 1.35) ** 0.7; h = on(z, 0.16, 0.30); d = d * (1 - h) + h * (0.93 + 0.14 * noise(P * [1, 1, 0.5], 95, 26))
    w = noise(P, 5, 21) * 0.6 + noise(P, 13, 22) * 0.4; body = on(z, -0.62, -0.5); under = 1 - on(y + 0.05 * (w - 0.5), 0.38, 0.60); k = np.clip(under * 0.75 + 0.25 * (1 - on(x, 0.03, 0.10)) * (1 - on(y, 0.45, 0.6)), 0, 1)
    a = np.array([0.36, 0.165, 0.066]) * (1 - k[..., None]) + np.array([0.50, 0.32, 0.18]) * k[..., None]; a = a * (1 - 0.30 * on(y, 0.70, 0.80) * (1 - on(z, 0.2, 0.3)))[..., None] * (0.84 + 0.32 * w)[..., None]
    ring = np.maximum(0.8 * on(z - 0.5 * (y - 0.68), 0.560, 0.600) * (1 - on(y, 0.74, 0.78)), 0.45 * (1 - on(at(0.075, 0.83, 0.513), 0.035, 0.06)))[..., None]; a = a * (1 - ring) + np.array([0.52, 0.38, 0.25]) * ring
    a = a * (d * (1 + 0.10 * (noise(P * [1, 0.4, 1], 150, 23) - 0.5)))[..., None]
    nose = (on(z - 0.25 * (y - 0.655), 0.596, 0.614) * (1 - on(y, 0.700, 0.722)))[..., None]; hoof = (1 - on(y, 0.058, 0.072))[..., None]; end = ((1 - on(z, -0.63, -0.60)) * (1 - on(y, 0.58, 0.64)))[..., None]
    g = 0.7 + 0.6 * noise(P, 90, 24)[..., None]; a = a * (1 - nose) + np.array([0.045, 0.036, 0.034]) * g * nose; a = a * (1 - hoof) + np.array([0.055, 0.045, 0.036]) * g * hoof; a = a * (1 - end) + np.array([0.045, 0.030, 0.022]) * d[..., None] * end
    s = np.load(W / f'{m}_rig.npz'); q = s['pos'][np.unique(s['tri'][s['mat'] == 1])]; q = q[q[:, 0] > 0]; c0 = (q.min(0) + q.max(0)) / 2; e = np.sqrt(((np.stack([x, y, z], -1) - c0) ** 2).sum(-1)); R = np.ptp(q, axis=0).max() / 2
    eye = (1 - on(e, R * 0.84, R * 0.94))[..., None]; lid = (1 - on(e, R * 1.0, R * 1.2))[..., None]; a = a * (1 - 0.8 * lid); a = a * (1 - eye) + np.array([0.010, 0.007, 0.006]) * eye
    return np.dstack([((a.clip(0.003, 0.9) ** (1 / 2.2)) * 255).round().astype('u1'), c[..., 3]])
def curls(m, n):
    """a poodle's coat at a level: how high the curls stand at each texel (0 to 1), how much of a curl it is (0 shaved, 1 hair), its other
    parts. The curls are a scan of curly wool (Poly Haven, CC0) laid on from three sides, once over the whole dog: no tile of it is seen twice"""
    if ('curls', n) in HELD: return HELD['curls', n]
    P = places(m, n); N = np.abs(places(m, n, True)) ** 6; N = N / N.sum(-1, keepdims=True); T = R / 'public/data/v1/npc/fabrics/curly_teddy_natural'; px = 512 >> n
    s = sum(np.asarray(Image.open(T / f).convert('L').resize((px, px), Image.LANCZOS)).astype('f4') * w for f, w in (('rough.jpg', 0.6), ('diff.jpg', 0.4))); s = (s - gaussian_filter(s, px / 12, mode='wrap')); s = np.clip(0.5 + s / (4.2 * s.std()), 0, 1)
    def at(u, v):
        u, v = (u % 1) * px, (v % 1) * px; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; g = lambda p, q: s[q % px, p % px]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b
    k = 1 / 0.62; h = N[..., 0] * at(P[..., 2] * k + 0.13 + (P[..., 0] < 0) * 0.41, P[..., 1] * k) + N[..., 1] * at(P[..., 0] * k + 0.57, P[..., 2] * k + 0.31) + N[..., 2] * at(P[..., 0] * k + 0.71, P[..., 1] * k + 0.43 + (P[..., 2] < 0) * 0.37)
    z = np.load(W / f'{m}_rig.npz'); d = [cKDTree(z['pos'][np.unique(z['tri'][z['mat'] == q])]).query(P, workers=4)[0] for q in range(4)]
    hair = np.clip(0.5 + (np.minimum(d[0], d[2]) - d[1]) / 0.010, 0, 1); HELD['curls', n] = P, h, hair, d; return HELD['curls', n]
def poodle(c, m, n):
    """a white poodle in a puppy cut: cream curls, darker where they part; short hair on the muzzle; black nose and lips, dark eyes"""
    P, h, hair, d = curls(m, n); on = lambda v, e0, e1: np.clip((v - e0) / (e1 - e0), 0, 1); w = noise(P, 9, 31) * 0.6 + noise(P, 26, 32) * 0.4; hair = hair[..., None]
    a = np.array([0.56, 0.49, 0.39]) * (0.68 + 0.32 * on(h, 0.10, 0.60))[..., None] * (0.86 + 0.26 * w)[..., None]
    b = np.array([0.56, 0.485, 0.39]) * (0.86 + 0.22 * w + 0.16 * (noise(P * [1, 0.4, 0.4], 260, 33) - 0.5))[..., None]; a = a * hair + b * (1 - hair)
    lip = (1 - on(d[2] - np.minimum(d[0], d[1]), -0.0035, 0.0025))[..., None]; a = a * (1 - lip) + np.array([0.020, 0.017, 0.017]) * (0.7 + 0.6 * noise(P, 420, 34))[..., None] * lip
    z = np.load(W / f'{m}_rig.npz'); q = z['pos'][np.unique(z['tri'][z['mat'] == 3])]; q = q[q[:, 0] > 0]; c0 = q.mean(0); r0 = np.ptp(q, axis=0).max() / 2; e = np.sqrt(((np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1) - c0) ** 2).sum(-1))
    eye = (1 - on(e, r0 * 1.0, r0 * 1.12))[..., None]; rim = (1 - on(e, r0 * 1.0, r0 * 1.22))[..., None]; a = a * (1 - 0.88 * rim); a = a * (1 - eye) + np.array([0.012, 0.007, 0.005]) * eye
    return np.dstack([((a.clip(0.003, 0.9) ** (1 / 2.2)) * 255).round().astype('u1'), c[..., 3]])
def curled(m, n):
    """its relief: the curls' heights as slopes in the picture's own directions, over what the shape itself bakes"""
    P, h, hair, d = curls(m, n); q = rgba(m, n, 'normal')[..., :3].astype('f4') / 127.5 - 1; H = h * hair * 0.0022 * [1, 1, 0.8, 0.6][n]; P0, _, uv, idx = level(m, n)
    e = np.linalg.norm(np.cross(P0[idx[:, 1]] - P0[idx[:, 0]], P0[idx[:, 2]] - P0[idx[:, 0]]), axis=1).sum(); f = abs(np.cross(np.append(uv[idx[:, 1]] - uv[idx[:, 0]], np.zeros((len(idx), 1)), 1), np.append(uv[idx[:, 2]] - uv[idx[:, 0]], np.zeros((len(idx), 1)), 1))[:, 2]).sum()
    step = np.sqrt(e / f) / SIZE[n]; gv, gu = np.gradient(H); q[..., 0] -= (gu / step).clip(-1.2, 1.2); q[..., 1] += (gv / step).clip(-1.2, 1.2); q /= np.linalg.norm(q, axis=2, keepdims=True); return ((q + 1) * 127.5).round().clip(0, 255).astype('u1')
def chestnut(c, m, n):
    """the second horse's own photographed coat in the light its picture was too dark for: a chestnut's red gold; blaze and socks kept"""
    P = places(m, n); a = lin(c[..., :3].astype('f4')); l = a @ [0.2126, 0.7152, 0.0722]; k = np.clip((0.16 - l) / 0.10, 0, 1)[..., None]; a = a * (1 + k * (np.array([1.9, 2.5, 2.3]) - 1)); s = ((np.abs(P[..., 0]) < 0.034) & (P[..., 1] > 1.09) & (P[..., 2] < -0.872))[..., None]
    a = np.where(s, np.array([0.075, 0.020, 0.007]), a); return np.dstack([((a.clip(0, 0.9) ** (1 / 2.2)) * 255).round().astype('u1'), c[..., 3]])
def fur(m, n, of):
    """a model's relief with the hair's own (finer than a sixtieth of the picture) from another's laid into it"""
    a = rgba(m, n, 'normal')[..., :3].astype('f4'); b = rgba(of, n, 'normal')[..., :2].astype('f4'); b -= np.stack([gaussian_filter(b[..., k], SIZE[n] / 100) for k in (0, 1)], -1); a[..., :2] += b.reshape(-1, 2)[onto(m, n, of)].clip(-40, 40)
    return a.clip(0, 255).astype('u1')
FUR = {'cattle_calf': 'cattle_red'}
OWN = {'poodle': poodle, 'calf': calf, 'chestnut': chestnut, 'pinto': pinto, 'fulani': fulani, 'grey': grey}
COATS = {'dog_poodle': {'poodle': 'poodle'}, 'horse_chestnut': {'chestnut': 'chestnut'}, 'horse_bay': {'bay': None, 'darkbay': 'darkbay', 'white': 'grey', 'roan': 'roan', 'black': 'black', 'pinto': 'pinto'},
         'cattle_calf': {'calf': 'calf'}, 'cattle_black': {'black': None, 'white': 'fulani'}, 'goat_brown': {'brown': None, 'black': 'blackgoat'}}
for m, d in MODELS.items():
    J = json.loads((W / f'{m}_rig.json').read_text()); z = np.load(W / f'{m}_rig.npz'); rig = {'tree': cKDTree(z['pos']), 'bi': z['bi'], 'bw': z['bw']}
    rec = {'kind': d['kind'], 'coat': d['coat'], 'plan': d['plan'], 'head': J['head'], 'tail': J['tail'], 'levels': [], 'layers': {}, 'size': np.ptp(z['pos'], axis=0).round(3).tolist()}
    for n in range(LEVELS):
        P, N, uv, idx = level(m, n); F = weights(P, rig, len(J['bones']))
        parts = [(P, N, uv, idx, F, np.zeros(len(P)), np.zeros(len(P)))] + (ribbons(m, n, rig, J) if 'hair' in d or 'cards' in d else tufts(m, n, rig, J) if d.get('tufts') else []) + (wet(m, n, rig, J, d['wet']) if 'wet' in d else [])
        rec['levels'].append(put(parts))
    for name, how in COATS.get(m, {d['coat']: None}).items():
        rec['layers'][name] = len(meta['layers']); meta['layers'].append(f'{m}:{name}')
        for n in range(LEVELS):
            c = rgba(m, n, 'color'); c = OWN[how](c, m, n) if how in OWN else coat(c, how) if how else c; o = rgba(m, n, 'orm')
            pics[n].append(np.dstack([c[..., :3], o[..., 1]])); nrms[n].append(curled(m, n) if how == 'poodle' else fur(m, n, FUR[m]) if m in FUR else rgba(m, n, 'normal')[..., :3])
    if d.get('tack'):
        P, _, _, idx = level(m, 0); names = J['bones']; rec['tack'] = []
        for n in range(LEVELS):
            V, rec['ride'] = tack.build(P, idx, J, n, d.get('tackAt', 0.0)); parts = []
            for p, N, uv, ix, on, code, shade in V:
                F = weights(p, rig, len(names), 4)
                if on: F[:] = 0; F[:, names.index(on)] = 1
                parts.append((p, N, uv, ix, F, np.full(len(p), code), np.full(len(p), shade)))
            rec['tack'].append(put(parts))
    if 'scale' in d: rec['scale'] = d['scale']
    meta['models'][m] = rec
    print(m, [(l['nv'], l['ni'] // 3) for l in rec['levels']], rec['layers'])
# the hairs' picture: fine hairs side by side, ending at their own lengths; its alpha is where they are
def hairs(s):
    q = 4; I = np.zeros((s, s * q), 'f4'); A = np.zeros((s, s * q), 'f4'); y = np.arange(s); w = max(1, round(s * q / 420))
    for _ in range(520):
        x = (rng.uniform(0, 1) + 0.006 * np.sin(y / s * rng.uniform(2, 7) + rng.uniform(0, 6)) + rng.normal(0, 0.012) * (y / s) ** 2) * s * q; b = rng.uniform(0.35, 1.0); e = min(1, rng.normal(0.86, 0.12)) * s
        for k in range(w): j = (x.astype(int) + k) % (s * q); on = y < e; I[y[on], j[on]] = b; A[y[on], j[on]] = 1
    I, A = I.reshape(s, s, q).mean(2), A.reshape(s, s, q).mean(2); c = np.where(A > 0.02, I / np.maximum(A, 0.02), 0.5) * 255
    return np.dstack([c, c, c, np.clip(A * 1.15, 0, 1) * 255]).astype('u1')
meta['hair'] = len(meta['layers']); meta['layers'].append('hair')
for n in range(LEVELS): pics[n].append(hairs(SIZE[n])); nrms[n].append(np.full((SIZE[n], SIZE[n], 3), (128, 128, 255), 'u1'))
meta['tack'] = len(meta['layers']); meta['layers'].append('tack')
T = R / 'pipeline/cache/animals/tex'; pic = lambda f, s: np.asarray(Image.open(T / f).convert('RGB').resize((s, s // 2 if s else 0), Image.LANCZOS, box=(0, 0, 1024, 512)))
for n in range(LEVELS): # (leather in the lower half, the cloth's weave in the upper, as greys about 1: the record's colour goes over it)
    s = SIZE[n]; le, cl = pic('brown_leather_albedo_1k.jpg', s), pic('hessian_230_diff_1k.jpg', s).astype('f4'); cl = np.clip(cl.mean(2, keepdims=True) / cl.mean() * 150, 0, 255).repeat(3, 2).astype('u1'); ro = np.concatenate([pic('brown_leather_rough_1k.jpg', s)[..., 0], np.full((s // 2, s), 235, 'u1')])
    pics[n].append(np.dstack([np.concatenate([le, cl]), ro])); nrms[n].append(np.concatenate([pic('brown_leather_nor_gl_1k.jpg', s), pic('hessian_230_nor_gl_1k.jpg', s)]))
# curly locks, sixteen of them: each a bundle of fine hairs wound together into a coil, light on its back and dark where it turns under
def locks(s):
    q = 3; c = s * q // 4; I = np.zeros((s * q, s * q), 'f4'); A = np.zeros((s * q, s * q), 'f4'); g = np.random.default_rng(7); t = np.linspace(0, 1, c * 4)
    for k in range(16):
        ox, oy = k % 4 * c, k // 4 * c; L = []
        for b in range(6):
            a0, w, way, R0 = g.uniform(0, 6.3), g.uniform(4.0, 7.5), g.choice([-1, 1]), g.uniform(0.15, 0.25); r, a = 0.20 * np.sqrt(b / 5), b * 2.4 + g.uniform(0, 1); mx, my = r * np.cos(a), r * np.sin(a); wide = g.uniform(0.055, 0.085); el = g.uniform(0.7, 1.0)
            for h in g.normal(0, 0.5, 130): L.append((5 - b + g.uniform(0, 1.3) - 0.5 * abs(h), a0, w, way, R0, mx, my, wide, el, h))
        for _, a0, w, way, R0, mx, my, wide, el, h in sorted(L):
            stray = g.random() < 0.12; e0, e1 = g.uniform(0, 0.25), g.uniform(0.6, 1.0); u = t[(t > e0) & (t < e1)]; ph = a0 + way * w * u + g.normal(0, 0.25 if stray else 0.12); rr = R0 * (1 - 0.68 * u) * (g.uniform(0.8, 1.45) if stray else 1) + h * wide * (1 - 0.4 * u) + 0.010 * np.sin(u * g.uniform(6, 26) + g.uniform(0, 6))
            x, y = 0.5 + mx + np.cos(ph) * rr, 0.5 + my + np.sin(ph) * rr * el; br = (0.62 + 0.38 * np.exp(-1.2 * h * h)) * g.uniform(0.78, 1.08) * (0.90 + 0.10 * np.sin(ph + 0.8)) * (0.80 + 0.20 * np.minimum(1, u * 3))
            on = (x > 0.02) & (x < 0.98) & (y > 0.02) & (y < 0.98); i, j = (oy + y[on] * c).astype(int), (ox + x[on] * c).astype(int)
            for dx in range(max(1, round(c / 200))): I[i, np.minimum(j + dx, ox + c - 1)] = br[on]; A[i, np.minimum(j + dx, ox + c - 1)] = 1
    f = lambda a: a.reshape(s, q, s, q).mean((1, 3)); I, A = f(I), f(A); o = np.where(A > 0.02, I / np.maximum(A, 0.02), 0.7) * 255; return np.dstack([o, o, o, np.clip(A * 1.2, 0, 1) * 255]).clip(0, 255).astype('u1')
meta['layers'].append('locks')
for n in range(LEVELS): pics[n].append(locks(SIZE[n])); nrms[n].append(np.full((SIZE[n], SIZE[n], 3), (128, 128, 255), 'u1'))
KINDS = ['horse', 'dog', 'cat', 'cattle', 'goat', 'hen', 'cock', 'chick', 'dove']; sk = []
for m, r in meta['models'].items():
    J = json.loads((W / f'{m}_rig.json').read_text()); P = np.load(W / f'{m}_rig.npz')['pos']; mid = J['bones'].index('spine' if r['plan'] == 'quad' else 'root'); z = (J['head'][mid][2] + J['tail'][mid][2]) / 2; s = (abs(P[:, 2] - z) < 0.06 * r['size'][2]) & (abs(P[:, 0]) < 0.03 * r['size'][2])
    top = J['head'][mid][1]; q = P[s, 1]; r['belly'] = MODELS[m].get('belly') or round(float(q[(q > 0.2 * top)].min()), 4); r['parent'] = J['parent']; r['kindId'] = KINDS.index(r['kind'])
    sk.append(' '.join([m, str(r['kindId']), str(len(J['bones'])), *(f'{x:.5f}' for h, t in zip(J['head'], J['tail']) for x in (*h, *t)), str(r['belly']), str(max(r['size'])), str(min(r['layers'].values())), *map(str, J['parent'])]))
(OUT / 'skel.txt').write_text('\n'.join(sk) + '\n')
(OUT / 'animals.bin').write_bytes(blob); (OUT / 'animals.json').write_text(json.dumps(meta, separators=(',', ':')))
print('geometry', len(blob) // 1024, 'KB')
if '--no-pictures' not in sys.argv:
    tmp = W / 'tex'; tmp.mkdir(exist_ok=True); jobs = []
    for n in range(LEVELS):
        for what, arr in (('c', pics[n]), ('n', nrms[n])):
            # (encoding is the slow part: only what has changed is encoded again)
            h = hashlib.sha1(b''.join(a.tobytes() for a in arr)).hexdigest(); hf = tmp / f'{what}{n}.sha1'; dst = OUT / f'animals_{n}{what}.ktx2'
            if dst.exists() and hf.exists() and hf.read_text() == h: continue
            hf.write_text(h)
            fs = []
            for k, a in enumerate(arr):
                f = tmp / f'{what}{n}_{k:02d}.png'; im = Image.fromarray(a); (im if what == 'c' or n else im.resize((512, 512), Image.LANCZOS)).save(f); fs.append(str(f))
            jobs.append(subprocess.Popen([str(R / 'pipeline/cache/tools/basis_universal/bin/basisu'), '-ktx2', '-mipmap', '-tex_array', *(['-q', '255', '-comp_level', '2'] if what == 'c' else ['-uastc', '-uastc_level', '1', '-uastc_rdo_l', '1.5', '-linear']), *(['-mip_srgb'] if what == 'c' else ['-mip_linear']), '-max_threads', '2', '-output_file', str(OUT / f'animals_{n}{what}.ktx2'), *fs], stdout=subprocess.DEVNULL))
    for j in jobs: assert j.wait() == 0
    for f in sorted(OUT.glob('*.ktx2')): print(f.name, f.stat().st_size // 1024, 'KB')
