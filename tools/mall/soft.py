"""Things of the mall's shops that no model on the drive gives, made here as finely as a scan would be (their seams, stitches, plush and pleats are real shapes): home.py hands
them on to the remesher, which bakes them onto a few hundred triangles. In metres, y up, the face to -z. Each part: (triangles x 3 x 3, None, normals, its look)."""
import numpy as np

TAU = 2 * np.pi


def noise(p, size, seed=0):
    """an even noise in space, -1 to 1, of lumps `size` across"""
    q = np.asarray(p, float) / size + 1000
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0.
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                n = ((i[..., 0] + a) * 73856093) ^ ((i[..., 1] + b) * 19349663) ^ ((i[..., 2] + c) * 83492791) ^ (seed * 2654435)
                n = ((n ^ (n >> 13)) * 1274126177) & 0x7fffffff
                out = out + ((n >> 8 & 0xffff) / 32767.5 - 1) * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return out


def smooth(v, f):
    """each corner's own normal, by the size of the faces round it"""
    n = np.zeros_like(v)
    w = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], w)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)


def part(v, f, look):
    n = smooth(v, f)
    return v[f], np.zeros((len(f), 3, 2)), n[f], look


def grid(v, around=True, shut=False):
    """rows x columns of points as a skin; `around`: its columns meet; `shut`: its rows too"""
    r, c = v.shape[:2]
    i, j = np.meshgrid(np.arange(r if shut else r - 1), np.arange(c if around else c - 1), indexing='ij')
    a, b, d, e = i * c + j, i * c + (j + 1) % c, (i + 1) % r * c + j, (i + 1) % r * c + (j + 1) % c
    return v.reshape(-1, 3), np.concatenate([np.stack([a, b, e], -1).reshape(-1, 3), np.stack([a, e, d], -1).reshape(-1, 3)])


def outward(v, f):
    """its faces looking out (its volume above nothing)"""
    q = v[f] - v.mean(0)
    return f if np.einsum('ij,ij->', q[:, 0], np.cross(q[:, 1], q[:, 2])) > 0 else f[:, ::-1]


def tube(line, r, n=12, shut=False):
    """a round pipe along a line, its ends rounded; `r` one or one a point"""
    p = np.asarray(line, float)
    r = np.broadcast_to(np.asarray(r, float), len(p)).copy()
    t = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if shut else np.gradient(p, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
    u = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < .8 else [1, 0, 0])
    us = []
    for q in t:
        u = u - q * (u @ q)
        u /= np.linalg.norm(u)
        us.append(u)
    us = np.array(us)
    w = np.cross(t, us)
    a = np.arange(n) / n * TAU
    ring = lambda k, c, s: c + (us[k][None] * np.cos(a)[:, None] + w[k][None] * np.sin(a)[:, None]) * s
    rows = [ring(k, p[k], r[k]) for k in range(len(p))]
    if not shut:
        cap = lambda k, way: [ring(k, p[k] + way * t[k] * r[k] * np.sin(b), r[k] * np.cos(b)) for b in (.5, 1., 1.35, 1.55)]
        rows = cap(0, -1)[::-1] + rows + cap(-1, 1)
    v, f = grid(np.array(rows), True, shut)
    return v, outward(v, f)


def ball(c, r, n=40):
    a, b = np.arange(n) / n * TAU, np.linspace(.02, np.pi - .02, n // 2)
    v = np.stack([np.sin(b)[:, None] * np.cos(a), np.broadcast_to(np.cos(b)[:, None], (n // 2, n)), np.sin(b)[:, None] * np.sin(a)], -1)
    v, f = grid(v)
    return v * r + c, outward(v, f)


def nets(field, lo, hi, step):
    """the skin where a field of space is nothing (negative inside), its points on it"""
    ax = [np.arange(lo[k], hi[k] + step, step) for k in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = np.concatenate([field(q) for q in np.array_split(g, 24)])
    s = d < 0
    n = np.array(d.shape)
    cell = np.zeros(n - 1)
    tot, cnt = np.zeros((*(n - 1), 3)), cell
    for k in range(3):
        a, b = np.moveaxis(d, k, 0)[:-1], np.moveaxis(d, k, 0)[1:]
        x = np.where((a < 0) != (b < 0), a / np.where(a == b, 1, a - b), np.nan)
        x = np.moveaxis(x, 0, k)
        o = [q for q in range(3) if q != k]
        for i in (0, 1):
            for j in (0, 1):
                sl = [slice(None)] * 3
                sl[o[0]], sl[o[1]] = slice(i, n[o[0]] - 1 + i), slice(j, n[o[1]] - 1 + j)
                v = x[tuple(sl)]
                h = ~np.isnan(v)
                q = np.zeros((*v.shape, 3))
                q[..., k], q[..., o[0]], q[..., o[1]] = np.nan_to_num(v), i, j
                tot += q * h[..., None]
                cnt += h
    on = cnt > 0
    num = np.full(on.shape, -1)
    num[on] = np.arange(on.sum())
    v = (np.argwhere(on) + tot[on] / cnt[on][:, None]) * step + np.array([a[0] for a in ax])
    f = []
    for k in range(3):
        o = [(k + 1) % 3, (k + 2) % 3]
        a, b = np.moveaxis(s, k, 0)[:-1], np.moveaxis(s, k, 0)[1:]
        e = np.argwhere(np.moveaxis(a != b, 0, k))
        e = e[(e[:, o[0]] > 0) & (e[:, o[1]] > 0) & (e[:, o[0]] < n[o[0]] - 1) & (e[:, o[1]] < n[o[1]] - 1)]
        out = s[tuple(e.T)]
        def c(i, j):
            q = e.copy()
            q[:, o[0]] -= i
            q[:, o[1]] -= j
            return num[tuple(q.T)]
        q = np.stack([c(1, 1), c(0, 1), c(0, 0), c(1, 0)], -1)
        q[~out] = q[~out][:, ::-1]
        f += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    f = np.concatenate(f)
    # (each point drawn onto the skin itself)
    for _ in range(2):
        h = step * .5
        w = field(v)
        gr = np.stack([field(v + np.eye(3)[k] * h) - field(v - np.eye(3)[k] * h) for k in range(3)], -1) / (2 * h)
        v = v - gr * (w / np.maximum((gr * gr).sum(-1), .2))[:, None]
    return v, f


def melt(a, b, k):
    """two bodies grown together over `k` metres"""
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def egg(p, c, r, turn=0.):
    """how far from an egg of radii `r`, turned in the picture's own plane"""
    q = p - np.array(c)
    if turn:
        s, k = np.sin(turn), np.cos(turn)
        q = np.stack([q[..., 0] * k + q[..., 1] * s, -q[..., 0] * s + q[..., 1] * k, q[..., 2]], -1)
    r = np.array(r)
    a, b = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / (r * r), axis=-1)
    return a * (a - 1) / np.maximum(b, 1e-9)


# ---------------------------------------------------------------- what they are
def bear(mat):
    """a plush bear sitting, 24 cm: its fur in tufts, pads sewn on, glass eyes, a stitched nose and a satin bow"""
    fur, pale = mat((206, 206, 206), .95, own=1), mat((236, 220, 196), .95)
    dark, black = mat((44, 30, 26), .7), mat((14, 11, 10), .08)
    def body(p):
        x = p.copy()
        x[..., 0] = abs(x[..., 0])
        d = melt(egg(p, (0, .075, .004), (.062, .078, .056)), egg(p, (0, .176, -.006), (.058, .054, .052)), .014)
        d = melt(d, egg(x, (.047, .224, .004), (.024, .024, .0135)), .007)
        d = melt(d, egg(x, (.069, .098, -.022), (.02, .047, .021), .55), .01)
        d = melt(d, egg(x, (.053, .031, -.062), (.0285, .0275, .052)), .012)
        d = melt(d, egg(x, (.057, .038, -.108), (.0265, .036, .0165)), .01)
        return d + .0022
    # (all of one skin, its colours by where they lie: a nose of its own mesh is the first thing a remesher loses)
    def pads(p):
        x = p.copy()
        x[..., 0] = abs(x[..., 0])
        return np.minimum(np.minimum(egg(p, (0, .162, -.052), (.029, .0235, .021)), egg(x, (.057, .038, -.1195), (.0195, .027, .0075))), egg(x, (.047, .224, -.0085), (.0145, .0145, .0055)))
    nose = lambda p: egg(p, (0, .1705, -.0715), (.0108, .0074, .0058))
    def eyes(p):
        x = p.copy()
        x[..., 0] = abs(x[..., 0])
        return np.linalg.norm(x - (.0225, .1875, -.0528), axis=-1) - .0056
    def mouth(p):
        x, y = abs(p[..., 0]), p[..., 1]
        smile = abs(np.hypot(x - .0068, y - .1585) - .0068) + 9 * (y > .1575)
        return np.where(p[..., 2] < -.06, np.minimum(smile, np.where((y > .151) & (y < .168), x, 9)), 9)
    v, f = nets(lambda p: np.minimum(np.minimum(melt(body(p), pads(p), .002), nose(p)), eyes(p)), (-.13, -.012, -.14), (.13, .262, .08), .00155)
    n = smooth(v, f)
    much = np.where((nose(v) < .0008) | (eyes(v) < .0008), 0, np.where(pads(v) < body(v), .5, 1.))
    # (tufts that lie downward: noise drawn out along the way the fur falls)
    q = v * [1, .42, 1]
    v = v + n * ((.0011 * noise(q, .0036, 1) + .0008 * noise(q, .0062, 2) + .0012 * noise(v, .017, 3) + .0008) * much)[:, None]
    v[:, 1] = np.maximum(v[:, 1], 0)
    m, c = smooth(v, f), v[f].mean(1)
    which = np.where(eyes(c) < .0009, 3, np.where((nose(c) < .0011) | (mouth(c) < .00095), 2, np.where(pads(c) < body(c), 1, 0)))
    out = [(v[f[which == k]], np.zeros(((which == k).sum(), 3, 2)), m[f[which == k]], look) for k, look in enumerate((fur, pale, dark, black)) if (which == k).any()]
    # the bow, and the ribbon round its neck
    red = mat((172, 24, 34), .32)
    a = np.linspace(0, TAU, 90, False)
    def band(rows):
        v, g = grid(np.array(rows))
        return part(v, outward(v, g), red)
    out.append(band([np.stack([(.0465 + b) * np.cos(a), np.full(90, .1335 + h) + .0015 * np.sin(a * 9), (.0425 + b) * np.sin(a) - .001], -1) for h, b in ((-.006, 0), (-.006, .0016), (.006, .0016), (.006, 0))]))
    for s in (-1, 1):
        rows = []
        for t in np.linspace(0, 1, 26):
            w = .006 + .0125 * np.sin(np.pi * min(t * 1.15, 1) * .5) - .006 * max(0, t - .8) * 4
            th = .0025 + .0085 * np.sin(np.pi * t) ** .8
            k = np.linspace(0, TAU, 28, False)
            rows.append(np.stack([s * (.004 + .035 * t) + 0 * k, .1335 + .004 * t + w * np.sign(np.sin(k)) * abs(np.sin(k)) ** .7 + .0008 * np.sin(k * 6) * (1 - t), -.0515 + .006 * t + th * np.cos(k) * .7], -1))
        v, g = grid(np.array(rows))
        out.append(part(v, outward(v, g), red))
    q, g = ball(np.zeros(3), 1., 24)
    out.append(part(q * (.0072, .0078, .006) + (0, .1335, -.054), g, red))
    return out


PHI = (1 + 5 ** .5) / 2


def football(mat):
    """a real ball's thirty-two panels, sewn: twelve dark fives, twenty sixes in its copy's colour"""
    ico = np.array([(0, s, t * PHI) for s in (-1, 1) for t in (-1, 1)] + [(s, t * PHI, 0) for s in (-1, 1) for t in (-1, 1)] + [(t * PHI, 0, s) for s in (-1, 1) for t in (-1, 1)], float)
    ico /= np.linalg.norm(ico[0])
    near = np.linalg.norm(ico[0] - ico, axis=1)
    e = np.sort(near)[1]
    six = [ico[[a, b, c]].mean(0) for a in range(12) for b in range(a) for c in range(b) if all(abs(np.linalg.norm(ico[i] - ico[j]) - e) < 1e-6 for i, j in ((a, b), (b, c), (a, c)))]
    c = np.concatenate([ico, np.array([q / np.linalg.norm(q) for q in six])])
    # (a cut ico: how far each middle's flat face lies from the ball's own)
    corner = (2 * ico[0] + ico[np.argsort(near)[1]]) / 3
    corner /= np.linalg.norm(corner)
    lift = np.r_[np.full(12, corner @ ico[0]), np.full(20, max(corner @ q for q in c[12:]))]
    n = 420
    k = np.arange(n * n // 2) + .5
    # an even skin: a cube blown up
    g = np.tan(np.linspace(-1, 1, 150) * np.pi / 4)
    out = []
    dark, own = mat((24, 25, 28), .42), mat((206, 206, 206), .4, own=1)
    a, b = np.meshgrid(g, g, indexing='ij')
    for axis in range(3):
        for s in (-1, 1):
            q = np.zeros((*a.shape, 3))
            q[..., axis], q[..., (axis + 1) % 3], q[..., (axis + 2) % 3] = s, a, b * s
            q /= np.linalg.norm(q, axis=-1, keepdims=True)
            v, f = grid(q, False)
            d = v @ c.T / lift
            o = np.sort(d, axis=1)
            gap = (o[:, -1] - o[:, -2])
            r = .11 * (1 - .021 * np.exp(-(gap / .021) ** 2)) + .00022 * noise(v * .11, .0021, 4) * (gap > .03)
            w = v * r[:, None] * [1, 1, 1] + (0, .11, 0)
            m = smooth(v * r[:, None], f)
            if np.einsum('ij,ij->', m, v) < 0:
                f, m = f[:, ::-1], -m
            which = np.argmax(v[f].mean(1) @ c.T / lift, 1) < 12
            for t, look in ((which, dark), (~which, own)):
                if t.any():
                    out.append((w[f[t]], np.zeros((t.sum(), 3, 2)), m[f[t]], look))
    return out


def box(c, size, r, n=9):
    """a block with round edges"""
    k = np.linspace(-1, 1, 2 * n + 2)
    vs, fs, m = [], [], 0
    s = np.array(size) / 2
    for axis in range(3):
        for way in (-1, 1):
            a, b = np.meshgrid(k, k, indexing='ij')
            q = np.zeros((*a.shape, 3))
            q[..., axis], q[..., (axis + 1) % 3], q[..., (axis + 2) % 3] = way, a, b * way
            # (points crowd to its edges)
            p = np.sign(q) * abs(q) ** .5 * s if False else q * s
            inner = np.clip(p, -(s - r), s - r)
            d = p - inner
            l = np.linalg.norm(d, axis=-1, keepdims=True)
            p = inner + d / np.maximum(l, 1e-12) * r * (l > 1e-9)
            v, f = grid(p, False)
            w = v[f]
            if np.einsum('ij,ij->', w[:, 0], np.cross(w[:, 1], w[:, 2])) < 0:
                f = f[:, ::-1]
            vs.append(v)
            fs.append(f + m)
            m += len(v)
    return np.concatenate(vs) + c, np.concatenate(fs)


def squared(x, z, n, p=.42):
    """a ring of round corners"""
    a = (np.arange(n) + .5) / n * TAU
    g = lambda v: np.sign(v) * abs(v) ** p
    return np.stack([g(np.cos(a)) * x, np.zeros(n), g(np.sin(a)) * z], -1)


def handbag(mat, kind='tote'):
    """a leather bag, 31 cm wide: panels that give a little, piped edges, rolled handles on rings, metal feet and a lock"""
    hide, edge, gold = mat((206, 206, 206), .42, own=1), mat((38, 28, 24), .5), mat((214, 172, 92), .2, 1.)
    tote = kind == 'tote'
    H, W, D = (.215, .155, .062) if tote else (.17, .13, .04)
    out, n = [], 260
    wide = lambda t: W * (1 - (.17 if tote else .03) * t ** 1.5)
    deep = lambda t: D * (1 - (.72 if tote else .12) * t ** 1.7)
    def wall(t, a=None):
        q = squared(wide(t), deep(t), n, .36 if tote else .32)
        q[:, 1] = .012 + t * (H - .012)
        return q
    rows = [squared(W * k, D * k, n, .36 if tote else .32) + (0, .008 + .004 * k ** 6, 0) for k in np.linspace(.02, .96, 14)] + [wall(t) for t in np.linspace(0, 1, 90)]
    top = rows[-1]
    rows += [top * (1, 1, k) - (0, .004 * (1 - k), 0) for k in np.linspace(.93, .08, 10)]
    v, f = grid(np.array(rows))
    f = outward(v, f)
    m = smooth(v, f)
    # (soft: it sinks between its seams, creases by the handles, and has a grain)
    inside = np.clip(1 - (abs(v[:, 0]) / W) ** 4, 0, 1) * np.sin(np.clip((v[:, 1] - .01) / (H - .01), 0, 1) * np.pi)
    q = v * [1, .5, 1]
    v = v + m * (-.0035 * inside * (abs(m[:, 2]) > .6) + .0016 * noise(q, .038, 7) * inside + .00028 * noise(v, .0024, 5) + .00018 * noise(v, .0013, 6))[:, None]
    out.append(part(v, f, hide))
    # piping down the four edges and round its foot
    for sx in (-1, 1):
        for sz in (-1, 1):
            k = np.linspace(0, 1, 60)
            line = np.stack([sx * np.array([wide(t) for t in k]) * .925, .012 + k * (H - .012), sz * np.array([deep(t) for t in k]) * .965], -1)
            out.append(part(*tube(line, .0026, 10), edge))
    out.append(part(*tube(squared(W * .985, D * .985, 160, .36) + (0, .0125, 0), .0026, 10, True), edge))
    out.append(part(*tube(top * (1.002, 1, 1.02) + (0, .0005, 0), .0024, 10, True), edge))
    # the zip along the top
    if tote:
        out.append(part(*box((0, H - .001, 0), (wide(1) * 1.7, .003, .013), .0012), mat((30, 26, 24), .8)))
        out.append(part(*box((0, H + .0012, 0), (wide(1) * 1.62, .0022, .0052), .001), gold))
        out.append(part(*box((wide(1) * .84, H + .001, -.016), (.0075, .003, .026), .0014), gold))
    # its handles, or the flap and the strap
    for sz in ((-1, 1) if tote else ()):
        x0, y0, z0 = .073, H * .80, deep(.8)
        for s in (-1, 1):
            out.append(part(*box((s * x0, y0 - .014, sz * (z0 + .002)), (.026, .062, .0046), .0021, 8), hide))
            a = np.linspace(0, TAU, 40, False)
            out.append(part(*tube(np.stack([s * x0 + .0115 * np.cos(a), y0 + .022 + .0125 * np.sin(a), np.full(40, sz * (z0 + .0045))], -1), .0021, 12, True), gold))
            out.append(part(*ball(np.array((s * x0, y0 - .034, sz * (z0 + .0045))), .0036, 20), gold))
        a = np.linspace(0, np.pi, 70)
        line = np.stack([-x0 * np.cos(a) * (1 + .06 * np.sin(a)), y0 + .03 + .135 * np.sin(a) ** .72, sz * (z0 + .004 - .012 * np.sin(a))], -1)
        out.append(part(*tube(line, .0062 + .0006 * np.sin(np.linspace(0, np.pi, 70)), 20), hide))
    if not tote:
        # the flap, over the front to its middle
        z = np.linspace(-1, 1, 90)
        rows = []
        for t in np.linspace(0, 1, 70):
            back, over = .22, .34
            y, dz = (H + .004, D * (.95 - 1.9 * t / over)) if t < over else (H + .004 - (t - over) / (1 - over) * H * .62, -D * .97)
            k = np.clip((t - over) / .06, 0, 1) if t >= over else 0
            w = W * 1.0 * np.sqrt(np.clip(1 - np.clip((t - .72) / .28, 0, 1) ** 2.6 * .62, 0, 1))
            y -= .007 * k if t >= over else .007 * np.clip((t - over + .07) / .07, 0, 1) ** 2
            rows.append(np.stack([z * w, np.full(90, y), np.full(90, dz - (.0045 if t >= over else 0) - (.002 if t > .9 else 0))], -1))
        face = np.array(rows)
        under = face + np.where((np.arange(70) >= 24)[:, None, None], (0, 0, .0035), (0, -.0035, 0))
        v, f = grid(np.concatenate([face, under[::-1]]), False, True)
        f = outward(v, f)
        m = smooth(v, f)
        v = v + m * (.00026 * noise(v, .0024, 5) + .0008 * noise(v, .03, 8))[:, None]
        out.append(part(v, f, hide))
        out.append(part(*tube(np.concatenate([face[24:, 0], face[-1], face[24:, -1][::-1]]) + (0, 0, .0015), .0019, 8), edge))
        out.append(part(*box((0, H * .5, -D * .97 - .0085), (.034, .024, .005), .0024, 8), gold))
        out.append(part(*box((0, H * .5, -D * .97 - .013), (.008, .016, .006), .0026, 6), gold))
        # a chain that stands over it: a cord of links, all one piece
        a = np.linspace(-1, 1, 300)
        hang = np.stack([a * W * .93, H + .004 + .113 * (1 - a * a) ** .55, 0 * a], -1)
        out.append(part(*tube(hang, .0029 + .0013 * abs(np.sin(np.arange(300) * .55)), 10), gold))
    else:
        # a plate with the maker's star, and a leather tag that hangs
        out.append(part(*box((0, H * .50, -deep(.5) + .0008), (.04, .0125, .0036), .0016, 6), gold))
    out += [part(*ball(np.array((sx * W * .78, .0052, sz * D * .62)), .0056, 20), gold) for sx in (-1, 1) for sz in (-1, 1)]
    return out


def lamp(mat):
    """a table lamp, 52 cm: a thrown pot in its copy's glaze, a brass neck and foot, a linen shade in pleats that is lit from inside"""
    glaze, brass = mat((206, 206, 206), .16, own=1), mat((196, 158, 92), .28, 1.)
    turned = lambda prof, n=220, wob=None: outw(np.array([[(r * np.cos(a), y, r * np.sin(a)) for a in np.arange(n) / n * TAU] for y, r in prof]), wob)
    def outw(g, wob):
        v, f = grid(g)
        f = outward(v, f)
        if wob is not None:
            v = v + smooth(v, f) * wob(v)[:, None]
        return v, f
    y = np.linspace(.028, .285, 90)
    t = (y - .028) / .257
    r = .018 + .064 * np.sin(np.pi * np.clip(t * 1.02, 0, 1) ** .78) ** .9 + .02 * (1 - t) ** 3
    pot = [(.0275, .001), *zip(y, r), (.2855, .001)]
    out = [part(*turned(pot, wob=lambda v: .0009 * np.sin(v[:, 1] * 620) * (v[:, 1] > .035) + .0008 * noise(v * [1, 3, 1], .03, 2)), glaze)]
    out.append(part(*turned([(0, .001), (0, .066), (.004, .0675), (.010, .067), (.014, .060), (.0205, .050), (.0285, .047), (.029, .001)]), brass))
    out.append(part(*turned([(.283, .001), (.284, .021), (.290, .0225), (.295, .016), (.302, .0105), (.336, .0095), (.337, .0155), (.349, .0155), (.350, .001)]), brass))
    out.append(part(*tube([(0, .35, 0), (0, .528, 0)], .0022, 10), brass))
    out.append(part(*ball(np.array((0, .5335, 0)), .0078, 26), brass))
    # the shade: some ninety pleats, bound at both rims; seen from under too
    a = np.arange(1440) / 1440 * TAU
    pleat = .0021 * (2 * abs((a * 92 / TAU) % 1 - .5) - .5)
    at = lambda t, off=0.: np.stack([(.150 - .046 * t + pleat + off) * np.cos(a), np.full(len(a), .318 + .196 * t), (.150 - .046 * t + pleat + off) * np.sin(a)], -1)
    rows = [at(t) for t in np.linspace(0, 1, 30)]
    v, f = grid(np.array(rows + [at(t, -.0022) for t in np.linspace(1, 0, 6)]), True, True)
    f = f[:, ::-1] if np.einsum('ij,ij->', smooth(v, f)[:1440 * 30], v[:1440 * 30] * [1, 0, 1]) < 0 else f
    out.append(part(v, f, mat((250, 226, 184), .85, lit=.55)))
    b = np.arange(200) / 200 * TAU
    for t in (0, 1):
        q = .1505 - .046 * t
        ring = lambda h, o: np.stack([(q + o) * np.cos(b), np.full(200, .318 + .196 * t + h), (q + o) * np.sin(b)], -1)
        v, f = grid(np.array([ring(-.005, -.004), ring(-.005, .0014), ring(.006, .0014), ring(.006, -.004)]), True, True)
        out.append(part(v, f if np.einsum('ij,ij->', smooth(v, f)[200:600], v[200:600] * [1, 0, 1]) > 0 else f[:, ::-1], mat((236, 206, 158), .8, lit=.4)))
    return out


def zoned(v, f, which, looks):
    """one skin in several looks: `which` is asked of each triangle's middle"""
    n, k = smooth(v, f), which(v[f].mean(1))
    return [(v[f[k == i]], np.zeros(((k == i).sum(), 3, 2)), n[f[k == i]], look) for i, look in enumerate(looks) if (k == i).any()]


def scent(mat, kind='square'):
    """a bottle of scent, 11 cm: thick clear glass, what is in it in its copy's colour up to where it is filled, a paper label edged in gold, a metal collar and its cap"""
    glass, liquid, paper = mat((214, 222, 224), .05), mat((206, 206, 206), .05, own=1), mat((244, 240, 230), .6)
    gold, black = mat((214, 172, 92), .2, 1.), mat((20, 19, 22), .12)
    if kind == 'square':
        w, h, d = .056, .078, .030
        v, f = box((0, h / 2, 0), (w, h, d), .0042, 52)
        def which(c):
            x, y, z = abs(c[:, 0]), c[:, 1], c[:, 2]
            front = z < -d / 2 + .0006
            label = np.maximum(x - .0165, abs(y - .036) - .0135)
            side = np.where(abs(z) > d / 2 - .0012, x < w / 2 - .0048, abs(z) < d / 2 - .0045)
            full = side & (y > .0105) & (y < .0655) & (y < h - .001)
            return np.where(front & (label < -.0009), 2, np.where(front & (label < 0), 3, np.where(full, 1, 0)))
        out = zoned(v, f, which, (glass, liquid, paper, gold))
        out.append(part(*tube([(0, h - .001, 0), (0, h + .0055, 0)], .0082, 40), gold))
        out.append(part(*box((0, h + .0185, 0), (.0245, .025, .0225), .0022, 12), black))
        return out
    # round, on its edge like a coin
    r, d = .036, .026
    a, t = np.arange(260) / 260 * TAU, np.linspace(-1, 1, 130)
    rows = []
    for q in t:
        b = q * np.pi / 2
        e = r * abs(np.cos(b)) ** .32
        rows.append(np.stack([e * np.cos(a), np.maximum(.034 + e * np.sin(a), 0), np.full(260, d / 2 * np.sign(q) * abs(np.sin(b)) ** .55)], -1))
    v, f = grid(np.array(rows))
    f = outward(v, f)
    def which(c):
        e = np.hypot(c[:, 0], c[:, 1] - .034)
        front = c[:, 2] < -d / 2 + .0016
        return np.where(front & (e < .0140), 2, np.where(front & (e < .0152), 3, np.where((c[:, 1] < .053) & (c[:, 1] > .0085) & ((e < r - .0048) | (abs(c[:, 2]) < d / 2 - .0075)), 1, 0)))
    out = zoned(v, f, which, (glass, liquid, paper, gold))
    out.append(part(*tube([(0, .068, 0), (0, .076, 0)], .0068, 40), gold))
    return out + [part(*ball(np.array((0, .0885, 0)), .0128, 60), gold)]
