"""A horse's tack, laid on the horse's own surface so that it fits and moves with it: the saddle cloth, the saddle with
its flaps, girth and stirrups, the halter. Used by pack.py. Parts (the vertex's part number): 4 cloth (the
record's colour), 5 leather, 6 halter, 7 steel. Their picture is one layer: scanned leather below, woven cloth above
(Poly Haven, CC0), each part cut from it once, nothing tiled."""
import numpy as np

def caster(P, idx):
    """rays from `o` along `d` (unit): the distance to the farthest hit within `far` (the skin seen from outside)"""
    A, B, C = P[idx[:, 0]], P[idx[:, 1]], P[idx[:, 2]]; e1, e2 = B - A, C - A
    def cast(o, d, far=1.0):
        out = np.full(len(o), np.nan)
        for k in range(0, len(o), 64):
            O, D = o[k:k + 64, None], d[k:k + 64, None]; h = np.cross(D, e2[None]); a = (e1[None] * h).sum(2); a = np.where(abs(a) < 1e-12, 1e-12, a); f = 1 / a
            s = O - A[None]; u = f * (s * h).sum(2); q = np.cross(s, e1[None]); v = f * (D * q).sum(2); t = f * (e2[None] * q).sum(2)
            t = np.where((u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 0) & (t < far), t, -1); m = t.max(1); out[k:k + 64] = np.where(m > 0, m, np.nan)
        return out
    return cast

def fill(R):
    """holes in a grid of distances taken from the neighbours along each row"""
    for r in R:
        b = np.isnan(r)
        if b.any() and not b.all(): r[b] = np.interp(np.flatnonzero(b), np.flatnonzero(~b), r[~b])
    return R

def sheet(P, uv, flip=False, closed=False):
    """a grid of points (rows, columns, 3) as a surface: its corners, normals, uvs, triangles"""
    r, c = P.shape[:2]; du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0)
    if closed: du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) / 2
    N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    q = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)[None]).reshape(-1, 1); idx = (q + np.array([[0, 1, c, c, 1, c + 1]])).reshape(-1, 3)
    if flip: N = -N; idx = idx[:, ::-1]
    return P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), idx

def tube(C, r, n, uv0, uv1):
    """a round cord along the points C"""
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; X = np.cross(T, [0.3, 1.0, 0.2]); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(T, X); a = np.linspace(0, 2 * np.pi, n + 1)
    O = X[:, None] * np.cos(a)[None, :, None] + Y[:, None] * np.sin(a)[None, :, None]; P = C[:, None] + O * r
    s = np.linspace(0, 1, len(C)); uv = np.stack(np.meshgrid(np.linspace(0, 1, n + 1), s), 2) * (np.array(uv1) - uv0) + uv0
    p, N, uv, idx = sheet(P, uv); return p, O.reshape(-1, 3), uv, idx

def build(P, idx, J, n, at=0.0):
    """`built`, for a horse whose back is `at` metres ahead of the first one's"""
    by = np.array([0, 0, at]); q = {**J, 'head': [(np.array(p) - by).tolist() for p in J['head']], 'tail': [(np.array(p) - by).tolist() for p in J['tail']]}; V, ride = built(P - by, idx, q, n)
    go = lambda p: [round(float(a + b), 4) for a, b in zip(p, by)]
    return [(v[0] + by, *v[1:]) for v in V], {k: [go(p) for p in v] if k == 'foot' else go(v) for k, v in ride.items()}

def built(P, idx, J, n):
    """the tack at level n: parts as pack.py lists them (points, normals, uvs, triangles, bone or None, part, shade), and where a rider sits, holds and stands"""
    cast = caster(P, idx); cs, rs = [(29, 19), (15, 9), (9, 5), (7, 3)][n]; V = []; bone = {b: i for i, b in enumerate(J['bones'])}
    def ring(z, th, y0=1.08, off=0.0):
        """points on the barrel at z's, at the angles th from straight up"""
        Z, A = np.meshgrid(z, th, indexing='ij'); d = np.stack([np.sin(A), np.cos(A), np.zeros_like(A)], 2).reshape(-1, 3); o = np.stack([np.zeros(A.size), np.full(A.size, y0), Z.ravel()], 1)
        R = fill(cast(o, d).reshape(A.shape)); R = R + off
        return o.reshape(*A.shape, 3) + d.reshape(*A.shape, 3) * R[..., None]
    def smooth(G, k=1):
        for _ in range(k): G[1:-1, 1:-1] = G[1:-1, 1:-1] * 0.5 + (G[2:, 1:-1] + G[:-2, 1:-1] + G[1:-1, 2:] + G[1:-1, :-2]) * 0.125
        return G
    box = lambda r, c, a, b: np.stack(np.meshgrid(np.linspace(a[0], b[0], c), np.linspace(a[1], b[1], r)), 2)
    # the cloth: over the back from the withers to the loins, its lower corners rounded, its edges close to the coat
    z = np.linspace(-0.40, 0.17, rs); th = np.linspace(-1.95, 1.95, cs); G = ring(z, th, off=0.016)
    e = np.minimum.outer(np.minimum(np.arange(rs), np.arange(rs)[::-1]), np.full(cs, 99)); 
    if n < 2:
        edge = np.minimum(np.minimum(np.arange(rs), np.arange(rs)[::-1])[:, None], np.minimum(np.arange(cs), np.arange(cs)[::-1])[None]) == 0
        c0 = np.stack([np.zeros((rs, cs)), np.full((rs, cs), 1.08), G[..., 2]], 2); G = np.where(edge[..., None], G + (c0 - G) / np.linalg.norm(c0 - G, axis=2, keepdims=True) * 0.013, G)
    V.append((*sheet(G, box(rs, cs, (0.02, 0.98), (0.98, 0.52)), flip=False), None, 4, 90))
    over = lambda *vs: [caster(v[0], v[3]) for v in vs]; lay = np.array([(i, j, 6 - i - j) for i in range(7) for j in range(7 - i)]) / 6
    def clear(F, on, gap=0.006, o=np.array([0, 1.08, 0]), ax=np.array([0, 0, 1.0]), most=0.05):
        """a coarse sheet's corners moved out until the whole of it, not its corners alone, stands `gap` off the surfaces `on` (seen from the axis `ax` through `o`): its flat
        pieces cut inside the horse's round and let what is under them through"""
        G = F.reshape(-1, 3).copy(); ix = sheet(F, np.zeros((*F.shape[:2], 2)))[3]; out = lambda p: (p - o) - ((p - o) @ ax)[:, None] * ax
        for _ in range(12):
            p = np.einsum('kc,tcx->tkx', lay, G[ix]).reshape(-1, 3); d = out(p); r = np.linalg.norm(d, axis=1); d /= r[:, None]; a = p - d * r[:, None]; top = np.fmax.reduce([c(a, d) for c in on])
            need = np.nan_to_num(top + gap - r); need[need > most] = 0 # (that far off is another part, the neck seen past the throat)
            need = need.reshape(len(ix), -1).clip(0); push = np.zeros(len(G)); np.maximum.at(push, ix, (need[..., None] * lay / (lay ** 2).sum(1)[:, None]).max(1))
            if push.max() < 1e-4: break
            d = out(G); G += d / np.linalg.norm(d, axis=1, keepdims=True) * push[:, None]
        return G.reshape(F.shape)
    ztop = lambda q: float(np.nanmax(cast(np.array([[0, 1.08, q]]), np.array([[0, 1.0, 0]])))) + 1.08
    seatz = -0.13; seaty = ztop(seatz) + 0.055
    # the saddle: a seat between a low pommel and a cantle, flaps down the sides
    if n < 3:
        c, r = [(25, 17), (13, 9), (7, 5)][n]; z = np.linspace(-0.34, 0.09, r); t = np.linspace(-1, 1, c); u = (z - seatz) / 0.215
        B = ring(z, t * 0.62, off=0.022); w = np.abs(t)[None]; rise = 0.030 + 0.075 * np.clip(-u - 0.35, 0, 1) ** 1.3 * 1.6 + 0.062 * np.clip(u - 0.35, 0, 1) ** 1.3 * 1.5
        up = rise[:, None] * np.cos(np.clip(w, 0, 1) * np.pi / 2) ** 0.55; narrow = 1 - 0.42 * np.clip(u, 0, 1)[:, None] ** 1.2 - 0.10 * np.clip(-u - 0.6, 0, 1)[:, None]
        B[..., 0] *= narrow; B[..., 1] += up; ends = (np.arange(r) == 0) | (np.arange(r) == r - 1); B[ends, :, 1] -= up[ends] * 0.9
        V.append((*sheet(smooth(B, 2 if n == 0 else 0), box(r, c, (0.02, 0.02), (0.46, 0.46))), None, 5, 100))
        for s in (-1, 1): # the flaps
            c2, r2 = [(9, 9), (5, 5), (3, 3)][n]; F = ring(np.linspace(-0.20, 0.13, c2), s * np.linspace(0.50, 1.72, r2), off=0.024)
            k = np.linspace(0, 1, r2)[None, :]; mid = -0.02; F[..., 2] = mid + (F[..., 2] - mid) * (1 - 0.35 * np.clip(k - 0.55, 0, 1) ** 1.5 * 3) + 0.03 * k
            if n == 2: F = clear(F, over(V[0]))
            V.append((*sheet(F, box(c2, r2, (0.50, 0.02), (0.74, 0.46)), flip=s > 0), None, 5, 84))
    # the girth, all the way round behind the elbows
    c, r = [(33, 3), (17, 2), (11, 2), (0, 0)][n]
    if c:
        zg = np.linspace(0.02, 0.105, r); g = ring(zg, np.linspace(-np.pi, np.pi, c), off=0.007) if n < 2 else clear(ring(zg, np.linspace(1.75, 2 * np.pi - 1.75, c), off=0.006), [cast], 0.004); V.append((*sheet(g, box(r, c, (0.76, 0.02), (0.98, 0.46)).transpose(0, 1, 2)), None, 5, 70))
    # stirrups: a strap over the flap and an iron the foot stands in
    out = []
    for s in (-1, 1):
        top = ring(np.array([0.0]), np.array([s * 1.0]), off=0.04)[0, 0]; foot = np.array([s * (abs(ring(np.array([0.02]), np.array([s * 1.75]), off=0.055)[0, 0, 0]) + 0.02), 0.745, 0.03]); out.append(foot)
        if n == 3: continue
        m = [7, 4, 4][n]; k = np.linspace(0, 1, m)[:, None]; mid = ring(np.array([0.0]), np.array([s * 1.55]), off=0.042)[0, 0]; C = (1 - k) ** 2 * top + 2 * k * (1 - k) * (mid + [s * .02, 0, 0]) + k ** 2 * (foot + [0, 0.13, 0]); w = np.array([0, 0, 0.016])
        B = np.stack([C - w, C + w], 1); B = clear(B, [cast, *over(V[0], V[2 if s < 0 else 3])], 0.005) if n == 2 else B
        V.append((*sheet(B, box(m, 2, (0.80, 0.02), (0.86, 0.46)), flip=s < 0), None, 5, 60))
        if n < 3:
            a = np.linspace(0, 2 * np.pi, [15, 9, 7][n]); q = np.stack([foot[0] + 0.0 * a, foot[1] + 0.062 + 0.066 * np.cos(a), foot[2] + 0.058 * np.sin(a)], 1); q[:, 1] = np.maximum(q[:, 1], foot[1]); V.append((*tube(q, 0.0055, [6, 4, 3][n], (0.9, 0.1), (0.95, 0.2)), 'spine', 7, 110))
    # the halter: a noseband, a band behind the ears, cheeks between them, a throat strap
    hd, tl = np.array(J['head'][bone['head']]), np.array(J['tail'][bone['jaw']]); ax = np.array([0, tl[1] - hd[1], tl[2] - hd[2]]); L = np.linalg.norm(ax); ax /= L; fw = np.array([0, -ax[2], ax[1]]); fw = fw if fw[2] > 0 else -fw
    def band(at, tilt, wide, c, off=0.005, cut=(0, 2 * np.pi)):
        o = hd + ax * L * at + fw * 0.0; a = np.linspace(*cut, c); e = fw * np.cos(tilt) + ax * np.sin(tilt); d = np.array([1.0, 0, 0])[None] * np.sin(a)[:, None] + e[None] * np.cos(a)[:, None]
        R = cast(np.repeat(o[None], c, 0), d, 0.32)[None]; R = fill(R)[0] + off; p = o + d * R[:, None]; w = np.cross(np.gradient(p, axis=0), d); w /= np.linalg.norm(w, axis=1, keepdims=True) + 1e-9
        return np.stack([p - w * wide / 2, p + w * wide / 2], 0), p
    c = [21, 13, 11, 0][n]; hug = lambda G: clear(G, [cast], 0.003, hd, ax, 0.015) if n == 2 else G
    if c:
        nose, np_ = band(0.66, 0.10, 0.022, c); V.append((*sheet(hug(nose), box(2, c, (0.88, 0.02), (0.92, 0.46))), 'head', 6, 90))
        poll, pp = band(0.13, -0.42, 0.022, c); V.append((*sheet(hug(poll), box(2, c, (0.93, 0.02), (0.97, 0.46))), 'head', 6, 90))
        for s in (-1, 1): # (a cheek strap: along the skin between the two bands)
            m = [7, 4, 4][n]; A, B = np_[np.argmax(np_[:, 0] * s)], pp[np.argmax(pp[:, 0] * s)]; k = np.linspace(0, 1, m)[:, None]; C = A + (B - A) * k; o = C * [0, 1, 1]; R = cast(o, np.repeat([[float(s), 0, 0]], m, 0), 0.3)[None]
            C[:, 0] = s * (fill(R)[0] + (0.006 if n < 2 else 0.010)) if not np.isnan(R).all() else C[:, 0]; w = fw * 0.010; V.append((*sheet(np.stack([C - w, C + w], 1), box(m, 2, (0.88, 0.02), (0.92, 0.46)), flip=s < 0), 'head', 6, 90))
    bit = [np_[np.argmax(np_[:, 0] * s)] if c else np.array([s * 0.07, 1.28, 0.9]) for s in (-1, 1)]; hand = np.array([0, seaty + 0.20, seatz + 0.30])
    # (every sheet faced away from what it lies on: the barrel's middle, or the head's; the reins and the lead are the ropes the
    # worker hangs between hands and halter: wasm/accra-animals riders.rs)
    W = []
    for p, N, uv, ix, on, code, shade in V:
        if code != 7:
            q = p[ix].mean(1); f = np.cross(p[ix[:, 1]] - p[ix[:, 0]], p[ix[:, 2]] - p[ix[:, 0]])
            o = q - (hd + ax * ((q - hd) @ ax)[:, None]) if on == 'head' else (q - [0, 1.08, 0]) * [1, 1, 0]
            if (f * o).sum() < 0: ix = ix[:, ::-1]
            if (np.cross(p[ix[:, 1]] - p[ix[:, 0]], p[ix[:, 2]] - p[ix[:, 0]]) * N[ix[:, 0]]).sum() < 0: N = -N
        W.append((p, N, uv, ix, on, code, shade))
    V = W
    return V, {'seat': [0.0, round(seaty, 4), seatz], 'hand': [round(float(x), 4) for x in hand], 'foot': [[round(float(x), 4) for x in f] for f in out], 'lead': [round(float(x), 4) for x in bit[1]]}
