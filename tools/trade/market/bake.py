"""The heaps' middle forms (19 Dec 2026): the near heap seen straight down, baked to a chart (its colour, its bumps, its
hollows), on a low lumpy mound of about fifty triangles. Low and Medium draw these at any distance, so they are looked at
close as well. Runs after every part, for the charts go where the layers are free.
"""
from kit import *
from raster import spread

HEAPS = ['tomatoes', 'tomatoes-b', 'onions', 'onions-b', 'garden-eggs', 'garden-eggs-b', 'oranges', 'oranges-b', 'oranges-peeled',
         'mangoes', 'mangoes-b', 'peppers-red', 'peppers-green', 'okro', 'cabbages', 'pawpaws', 'coconuts', 'watermelons', 'cassava',
         'charcoal', 'charcoal-b', 'charcoal-bed', 'spice-ring', 'husks', 'fish-tray', 'fish-heap', 'coconut-load']


def above(name, layers, w, h, turn=None):
    """the near piece from straight above: colour, normal, height, occlusion, rough, cover; and the place it covers"""
    p, n, t, at, idx = read(OUT / f'{name}_near.bin')
    if turn is not None:
        p, n = p @ turn.T, n @ turn.T
    x0, x1, z0, z1 = p[:, 0].min(), p[:, 0].max(), p[:, 2].min(), p[:, 2].max()
    X, Z = (p[:, 0] - x0) / (x1 - x0) * w, (p[:, 2] - z0) / (z1 - z0) * h
    top = np.full((h, w), -10.0)
    col, nrm, occ, rough = np.zeros((h, w, 3)), np.zeros((h, w, 3)), np.ones((h, w)), np.full((h, w), 0.8)
    for v in idx.reshape(-1, 3):
        x, y, c = X[v], Z[v], p[v]
        bx, ex, by, ey = max(0, int(x.min())), min(w, int(x.max()) + 2), max(0, int(y.min())), min(h, int(y.max()) + 2)
        det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(det) < 1e-9 or bx >= ex or by >= ey:
            continue
        gy, gx = np.mgrid[by:ey, bx:ex] + 0.5
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / det
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / det
        q = np.stack([a, b, 1 - a - b], -1)
        e = q @ c[:, 1]
        s = (slice(by, ey), slice(bx, ex))
        ok = (q.min(-1) >= -1e-3) & (e > top[s])
        if not ok.any():
            continue
        q = q[ok]
        top[s][ok] = e[ok]
        k = at[v[0]]
        cc, nn, oo, rr = q @ lin(at[v, 4:7] / 255.0), q @ n[v], q @ (at[v, 2] / 255.0), np.full(len(q), 1 - k[3] / 255)
        if k[1] in (TEX, BED):
            L = layers[int(k[0])]
            uv = np.clip(((q @ t[v]) * 1024).astype(int), 0, 1023)
            g = (uv[:, 1], uv[:, 0])
            cc, oo, rr = cc * L.col[g], oo * L.orm[g][:, 0], L.orm[g][:, 1]
            e1, e2, d1, d2 = c[1] - c[0], c[2] - c[0], t[v[1]] - t[v[0]], t[v[2]] - t[v[0]]
            dt = d1[0] * d2[1] - d2[0] * d1[1]
            if abs(dt) > 1e-12:
                T, B = (e1 * d2[1] - e2 * d1[1]) / dt, (e2 * d1[0] - e1 * d2[0]) / dt
                nn = nn + T / (np.linalg.norm(T) + 1e-12) * L.nrm[g][:, :1] - B / (np.linalg.norm(B) + 1e-12) * L.nrm[g][:, 1:]
        nn = nn * np.where(nn[:, 1:2] < 0, -1, 1)
        col[s][ok], nrm[s][ok], occ[s][ok], rough[s][ok] = cc, nn / np.linalg.norm(nn, axis=1, keepdims=True), oo, rr
    return col, nrm, top, occ, rough, top > -9, (x0, x1, z0, z1)


def slot(layers, w, h):
    for k in (2, 3, 1, 0):
        u = layers[k].used
        s = np.pad(np.cumsum(np.cumsum(u, 0), 1), ((1, 0), (1, 0)))
        for y in range(G, 1024 - h - G + 1, 8):
            for x in range(G, 1024 - w - G + 1, 8):
                a, b, c, d = y - G, y + h + G, x - G, x + w + G
                if s[b, d] - s[a, d] - s[b, c] + s[a, c] == 0:
                    return k, x, y
    raise SystemExit('no room for the middle forms')


def bake(name, layers, entry):
    p = read(OUT / f'{name}_near.bin')[0]
    wide, deep = np.ptp(p[:, 0]), np.ptp(p[:, 2])
    base = 112 if max(wide, deep) < 0.7 else 152
    w, h = (240, 128) if name == 'coconut-load' else (base, base)
    S = 3
    col, nrm, top, occ, rough, cover, (x0, x1, z0, z1) = above(name, layers, w * S, h * S)
    down = lambda a: a.reshape(h, S, w, S, -1).mean((1, 3)).squeeze()
    hgt = down(np.maximum(top, 0))
    part = down(cover * 1.0)
    solid = part > 0.5
    c = down(col * cover[..., None]) / np.maximum(part, 1e-3)[..., None]
    N = down(nrm * cover[..., None])
    N[~solid] = (0, 1, 0)
    N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-6)
    # the mound: the heap's own height, smoothed, what lies outside it at nothing
    mx, mz = (x1 - x0) / w, (z1 - z0) / h
    sig = 0.045 / mx
    smooth = ndi.gaussian_filter(hgt * solid, sig) / np.maximum(ndi.gaussian_filter(solid * 1.0, sig), 0.35)
    gz, gx = np.gradient(smooth, mz, mx)
    bx, bz = np.clip(-gx, -1.2, 1.2), np.clip(-gz, -1.2, 1.2)
    fx, fz = N[..., 0] / np.maximum(N[..., 1], 0.3), N[..., 2] / np.maximum(N[..., 1], 0.3)
    d = np.clip(np.stack([fx - bx, -(fz - bz)], -1), -1.6, 1.6)
    d = np.where(solid[..., None], d, 0)
    d = d / np.sqrt(1 + (d ** 2).sum(-1, keepdims=True))
    o = np.clip(down(occ) * hollow(hgt / mx, 5, 0.9), 0.1, 1)
    c, o, r, d = (spread(a, solid) for a in (c * (0.45 + 0.55 * o)[..., None], o, down(rough), d))
    out = ndi.distance_transform_edt(~solid)
    c = c * np.clip(1 - 0.12 * out, 0.35, 1)[..., None]
    k, px, py = slot(layers, w, h)
    r = np.clip(r + 0.2, 0.6, 1)                            # (a picture laid down a slope shines in streaks else)
    layers[k].put(f'mid:{name}', px, py, c, d, rough=r, occ=o)
    R = layers[k][f'mid:{name}']
    # its shape: rings out to its own outline, the lumps of the fruit on them
    dirs = 14 if name == 'coconut-load' else 11
    cx, cz = (w - 1) / 2, (h - 1) / 2
    yy, xx = np.nonzero(solid)
    ang = np.arctan2((yy - cz) / h, (xx - cx) / w)
    rad = np.hypot((yy - cz) / h, (xx - cx) / w)
    pts, uv, nn = [], [], []

    def at(a, q, lift):
        x, z = cx + math.cos(a) * q * w, cz + math.sin(a) * q * h
        i, j = int(np.clip(z, 0, h - 1)), int(np.clip(x, 0, w - 1))
        s = max(2, int(0.02 / mx))
        win = (slice(max(0, i - s), i + s + 1), slice(max(0, j - s), j + s + 1))
        v = hgt[win][solid[win]]
        y = float(np.percentile(v, 75)) * lift if len(v) else 0.0
        pts.append((x0 + (x + 0.5) * mx, y, z0 + (z + 0.5) * mz))
        uv.append((R[0] + (R[2] - R[0]) * x / (w - 1), R[1] + (R[3] - R[1]) * z / (h - 1)))
        v = np.array([bx[i, j], 1.0, bz[i, j]])
        nn.append(v / np.linalg.norm(v))

    at(0, 0, 1)
    edge = []
    for e in range(dirs):
        a = (e + 0.5) / dirs * 2 * math.pi
        near = np.abs((ang - a + math.pi) % (2 * math.pi) - math.pi) < math.pi / dirs
        edge.append(min(np.percentile(rad[near], 97), 0.5 / max(abs(math.cos(a)), abs(math.sin(a)))))
    for q, lift in ((0.46, 1.0), (0.82, 1.0), (1.0, 0.35)):
        for e in range(dirs):
            at((e + 0.5) / dirs * 2 * math.pi, edge[e] * q, lift)
    I = [v for e in range(dirs) for v in (0, 1 + (e + 1) % dirs, 1 + e)]
    for j in range(2):
        for e in range(dirs):
            a, b, f, g = 1 + j * dirs + e, 1 + j * dirs + (e + 1) % dirs, 1 + (j + 1) * dirs + e, 1 + (j + 1) * dirs + (e + 1) % dirs
            I += [a, b, f, b, g, f]
    P, I = np.array(pts), np.array(I).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    bad = np.einsum('ij,ij->i', fn, np.array(nn)[I].mean(1)) < 0
    I[bad] = I[bad][:, ::-1]
    m = Mesh()
    m.add(P, nn, uv, I, layer=k, kind=TEX)
    _, b = trp1(OUT / entry['mid'], m), len(I)
    return b


def loaf(name, layers, entry):
    """a stack of yams: its end pictured from the front, its back from above, on a block with the stack's own outline"""
    S, m, cuts = 3, Mesh(), 12
    p = read(OUT / f'{name}_near.bin')[0]
    H = p[:, 1].max()
    front = np.array([[-1, 0, 0], [0, 0, -1], [0, -1, 0]], float)                     # (its customers' side turned up)
    rect = {}
    for key, turn, w, h in (('front', front, 136, int(136 * H / np.ptp(p[:, 0]) + 0.5)), ('top', None, 112, 96)):
        col, nrm, top, occ, rough, cover, box = above(name, layers, w * S, h * S, turn)
        down = lambda a: a.reshape(h, S, w, S, -1).mean((1, 3)).squeeze()
        part = down(cover * 1.0)
        solid = part > 0.5
        d = down(np.stack([nrm[..., 0], -nrm[..., 2]], -1) * cover[..., None]) * 0.8
        deep = down(np.where(cover, top, top[cover].min()))
        o = np.clip(down(occ) * hollow(deep / (np.ptp(p[:, 0]) / w), 6, 0.6), 0.1, 1)
        c = down(col * cover[..., None]) / np.maximum(part, 1e-3)[..., None] * (0.4 + 0.6 * o)[..., None]
        c, o, r, d = (spread(a, solid) for a in (c, o, down(rough), d))
        k, x, y = slot(layers, w, h)
        layers[k].put(f'mid:{name}:{key}', x, y, c, d, rough=r, occ=o)
        rect[key] = (k, layers[k][f'mid:{name}:{key}'], box)
        if key == 'front':
            # its outline: how high it stands at each place across (the picture's x runs against the world's)
            rows = np.where(solid.any(0), solid.argmax(0), h - 1)
            line = [(-(box[0] + (q + 0.5) / w * (box[1] - box[0])), max(0.004, H * (1 - rows[min(w - 1, int(q))] / h))) for q in np.linspace(1, w - 2, cuts + 1)]
    line = np.array(line)
    z0, z1 = p[:, 2].min() + 0.05, p[:, 2].max() - 0.06
    k, r, b = rect['front']
    X = line[:, 0]
    for z, s in ((z0, -1.0), (z1, 1.0)):
        P = np.array([(x, y, z) for x, t in line for y in (0.0, t)])
        uv = [(r[0] + (r[2] - r[0]) * (-x - b[0]) / (b[1] - b[0]), r[3] - (r[3] - r[1]) * y / H) for x, y, _ in P]
        I = np.array([v for e in range(cuts) for v in (2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 1, 2 * e + 3, 2 * e + 2)]).reshape(-1, 3)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])[:, 2] * s < 0
        I[fn] = I[fn][:, ::-1]
        m.add(P, np.tile([0, 0, s], (len(P), 1)), uv, I, layer=k, kind=TEX)
    k, r, b = rect['top']
    P = np.array([(x, t, z) for x, t in line for z in (z0, z1)])
    uv = [(r[0] + (r[2] - r[0]) * (x - b[0]) / (b[1] - b[0]), r[1] + (r[3] - r[1]) * (z - b[2]) / (b[3] - b[2])) for x, _, z in P]
    g = np.gradient(line[:, 1], X)
    nn = np.repeat(np.stack([-np.clip(g, -2, 2), np.ones(len(g)), 0 * g], 1), 2, 0)
    I = np.array([v for e in range(cuts) for v in (2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 1, 2 * e + 3, 2 * e + 2)]).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])[:, 1] < 0
    I[fn] = I[fn][:, ::-1]
    m.add(P, nn / np.linalg.norm(nn, axis=1, keepdims=True), uv, I, layer=k, kind=TEX)
    return trp1(OUT / entry['mid'], clean(m))


def run(layers):
    by = {q['name']: q for q in PIECES}
    tot = [f'{n} {bake(n, layers, by[n])}' for n in sorted(HEAPS, key=lambda n: -(n == 'coconut-load') - 0.5 * (n in ('coconuts', 'watermelons', 'husks')))]
    tot += [f'{n} {loaf(n, layers, by[n])}' for n in ('yams', 'yams-low')]
    for L in layers.values():
        L.save()
    print('middle forms:', ', '.join(tot))
