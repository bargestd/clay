"""Heaps (docs/worklog/markets-market.md), 19 Dec 2026: things dropped one by one on a round or square bed, each resting
on those under it; then only what can be seen of them is kept, each as the open side of its shape."""
import math

import numpy as np
from kit import TEX, Mesh


def pyramid(side, r, seed, hexa=True, layers=9):
    """a pyramid of rows, each ball in the hollow of those under it"""
    g = np.random.default_rng(seed)
    out = []
    for k in range(min(side, layers)):
        n = side - k
        for a in range(n):
            for b in range(n - a if hexa else n):
                if hexa:
                    x, z = (a + b / 2 - (n - 1) / 3 - (n - 1) / 6), (b * math.sqrt(3) / 2 - (n - 1) / 2 / math.sqrt(3))
                    y = k * math.sqrt(2 / 3)
                else:
                    x, z, y = a - (n - 1) / 2, b - (n - 1) / 2, k / math.sqrt(2)
                out.append((x * 2 * r, r + y * 2 * r, z * 2 * r, r * g.uniform(0.95, 1.02)))
    return np.array(out)


def mound(R, H, power=1.5, square=0.0):
    """a heap's form: how high its skin is at a place (the fruits' middles lie in it), and how far in from its edge.
    `square`: half its depth, for a heap in a box (R then half its width)"""
    if square:
        inside = lambda x, z: np.minimum(R - np.abs(x), square - np.abs(z))
        hgt = lambda x, z: H * (1 - np.clip(np.abs(x) / R, 0, 1) ** 2.4) * (1 - np.clip(np.abs(z) / square, 0, 1) ** 2.4)
    else:
        inside = lambda x, z: R - np.hypot(x, z)
        hgt = lambda x, z: H * (1 - np.clip(np.hypot(x, z) / R, 0, 1) ** power)
    return inside, hgt


def pack(R, H, r, seed, size=0.1, power=1.5, square=0.0, full=1.08, rough=0.2, count=None, hole=1.22):
    """fruit laid close over a mound's skin: they push each other apart until they lie as close as fruit does, some a
    little in, some a little out. (x, y, z, radius) and the way each looks"""
    g = np.random.default_rng(seed)
    inside, hgt = mound(R, H, power, square)
    e = 1e-3
    grad = lambda x, z: ((hgt(x + e, z) - hgt(x - e, z)) / (2 * e), (hgt(x, z + e) - hgt(x, z - e)) / (2 * e))
    D = square or R
    x, z = g.uniform(-R, R, 60000), g.uniform(-D, D, 60000)
    q = inside(x, z) > 0
    gx, gz = grad(x, z)
    w = np.sqrt(1 + gx ** 2 + gz ** 2) * q
    area = w.mean() * 4 * R * D
    n = count or int(round(area * full / (2 * math.sqrt(3) * r * r))) + 1
    k = g.choice(len(x), n, p=w / w.sum(), replace=False)
    P = np.stack([x[k], hgt(x[k], z[k]), z[k]], 1)
    rr = r * g.uniform(1 - size, 1 + size, n)
    even = math.sqrt(area / n * 2 / math.sqrt(3)) * 0.97 / r / 2
    for it in range(500):
        d = P[:, None] - P[None]
        l = np.linalg.norm(d, axis=-1) + np.eye(n)
        want = (rr[:, None] + rr[None]) * even
        f = np.clip(want - l, 0, None) * (1 - np.eye(n))
        P = P + (d / l[..., None] * f[..., None]).sum(1) * 0.35
        if square:
            P[:, 0] = np.clip(P[:, 0], -R, R)
            P[:, 2] = np.clip(P[:, 2], -D, D)
        else:
            ro = np.hypot(P[:, 0], P[:, 2])
            P[:, [0, 2]] *= np.minimum(1, R / np.maximum(ro, 1e-9))[:, None]
        P[:, 1] = hgt(P[:, 0], P[:, 2])
    gx, gz = grad(P[:, 0] * 0.97, P[:, 2] * 0.97)
    ax = np.stack([-gx, np.ones(n), -gz], 1)
    # (those at the foot look out, not up)
    o = np.clip(1 - inside(P[:, 0], P[:, 2]) / (1.2 * r), 0, 1)[:, None]
    far = P * [1, 0, 1] / np.maximum(np.linalg.norm(P * [1, 0, 1], axis=1, keepdims=True), 1e-9)
    ax = ax / np.linalg.norm(ax, axis=1, keepdims=True) + far * o * 0.9
    ax /= np.linalg.norm(ax, axis=1, keepdims=True)
    P = P + ax * (rr * g.uniform(-rough, rough, n) * (1 - o[:, 0]))[:, None]
    P[:, 1] += rr
    # (a hole between them shows the fruit under it: one is sunk into every hole, the widest first)
    q = np.nonzero(inside(x, z) > 0.25 * r)[0][:6000]
    S = np.stack([x[q], hgt(x[q], z[q]) + r, z[q]], 1)
    main = n
    for _ in range(n):
        gap = (np.linalg.norm(S[:, None] - P[None], axis=-1) / rr[None]).min(1)
        j = int(gap.argmax())
        if gap[j] < hole:
            break
        gx, gz = grad(S[j, 0], S[j, 2])
        a = np.array([-gx, 1, -gz])
        a = a / np.linalg.norm(a)
        P, ax, rr = np.vstack([P, S[j] - a * r * 0.55]), np.vstack([ax, a]), np.append(rr, r * 1.02)
    P[:, 1] = np.maximum(P[:, 1], rr * 0.9)
    return np.concatenate([P, rr[:, None]], 1), ax, (R, H, power, square, r, main)


N = 90
_i = np.arange(N) + 0.5
_ph, _th = np.arccos(1 - 2 * _i / N), math.pi * (1 + 5 ** 0.5) * _i
BALL = np.stack([np.cos(_th) * np.sin(_ph), np.cos(_ph), np.sin(_th) * np.sin(_ph)], 1)
VIEW = np.array([(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)) for e, n in ((0.12, 10), (0.6, 8), (1.1, 5), (1.57, 1)) for a in np.arange(n) / n * 2 * math.pi])


def seen(balls, least=0.05):
    """for each ball how much of it is open to some eye, and which way its open side looks"""
    C, R = balls[:, :3], balls[:, 3]
    keep, axis, share = [], [], []
    for k in range(len(C)):
        p = C[k] + BALL * R[k]
        o = np.arange(len(C)) != k
        d = C[o][None] - p[:, None]                         # (points, others, 3)
        open_ = np.zeros(N)
        for v in VIEW:
            f = BALL @ v
            t = d @ v
            off2 = (d ** 2).sum(-1) - t ** 2
            hit = ((t > 0) & (off2 < (R[o][None] * 0.97) ** 2)).any(1)
            open_ += np.where((f > 0.15) & ~hit, f, 0)
        s = open_ / open_.max() if open_.max() > 0 else open_
        f = (open_ > 0.35).mean()
        ax = (BALL * open_[:, None]).sum(0)
        if f > least:
            keep.append(k)
            axis.append(ax / (np.linalg.norm(ax) or 1))
            share.append(f)
    return np.array(keep), np.array(axis), np.array(share)


def shown(balls, least=0.05):
    """a stack of balls as heap() takes them: those that show, and which way"""
    k, ax, _ = seen(balls, least)
    return balls[k], ax, None


def turn_to(v):
    """a frame whose y is v"""
    v = np.asarray(v, float) / np.linalg.norm(v)
    u = np.cross((0, 0, 1) if abs(v[2]) < 0.9 else (1, 0, 0), v)
    u /= np.linalg.norm(u)
    return np.stack([u, v, np.cross(u, v)], 1)               # columns x, y, z


def cap(m, c, axis, radii, r, seg=7, angs=(0, 48, 96), spin=0.0, tint=(255, 255, 255), dark=0.35, layer=1, long=None, lump=0.0, kind=TEX, reach=100, g=None):
    """the open side of a fruit: a dome of `seg` sides looking along `axis`; `radii` one number, or three for an egg whose
    long axis (y of the three) lies along `long`; its picture the disc chart `r`, the dome's top in its middle"""
    F = turn_to(axis)
    cs, sn = math.cos(spin), math.sin(spin)
    pos, nrm, uv, occ = [], [], [], []
    egg = np.ndim(radii) > 0
    if egg:
        rx, ry, rz = radii
        L = np.asarray(long, float)
        L = L / np.linalg.norm(L)
        E = np.outer(L, L) * (ry - rx) + np.eye(3) * rx       # stretched along `long`
        Ei = np.linalg.inv(E)
    lo = 1e9
    for j, a in enumerate(angs):
        a = math.radians(a)
        for e in range(1 if a == 0 else seg + 1):
            q = 2 * math.pi * (e % seg) / seg + j * math.pi / seg
            d = F @ np.array([math.sin(a) * math.cos(q), math.cos(a), math.sin(a) * math.sin(q)])
            if egg:
                p = E @ d
                n = Ei @ d
                n /= np.linalg.norm(n)
            else:
                p, n = d * radii, d
            if lump and a > 0:
                p = p * (1 + lump * math.sin(3 * q + spin * 7) * math.sin(a))
            pos.append(c + p)
            nrm.append(n)
            s = math.degrees(a) / reach
            q2 = 2 * math.pi * e / seg + j * math.pi / seg
            x, y = s * math.cos(q2), s * math.sin(q2)
            x, y = x * cs - y * sn, x * sn + y * cs
            uv.append(((r[0] + r[2]) / 2 + (r[2] - r[0]) / 2 * x, (r[1] + r[3]) / 2 + (r[3] - r[1]) / 2 * y))
            t = 0.5 + 0.5 * math.cos(a * 1.75)
            occ.append(255 * (dark + (1 - dark) * t) * (0.8 + 0.2 * max(0, d[1])))
    idx = []
    for e in range(seg):
        idx += [0, 1 + e + 1, 1 + e]
    for j in range(1, len(angs) - 1):
        a, b = 1 + (j - 1) * (seg + 1), 1 + j * (seg + 1)
        for e in range(seg):
            idx += [a + e, a + e + 1, b + e, a + e + 1, b + e + 1, b + e]
    P, I = np.array(pos), np.array(idx).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    flip = np.einsum('ij,ij->i', fn, np.array(nrm)[I].mean(1)) < 0
    I[flip] = I[flip][:, ::-1]
    k = len(m.a)
    m.add(P, nrm, np.clip(uv, 0, 1), I, layer=layer, kind=kind, colour=tint, occ=np.clip(occ, 0, 255))
    return m


def tints(g, n, base=(250, 250, 250), spread=14, warm=8):
    """a tint a fruit: lighter, darker, a little warmer or greener than its neighbour"""
    b = np.array(base) + g.uniform(-spread, 5, (n, 1)) + g.uniform(-warm, 4, (n, 3))
    return np.clip(b, 60, 255).astype(int)


def heap(packed, charts, seed, mid=False, seg=7, angs=(0, 46, 102), egg=None, base=(250, 250, 250), spread=16, warm=10, core=None, lump=0.0, layer=1, seg2=3):
    """a heap's mesh: each fruit the cap of it that shows. `egg` (across, along): long fruit, lying. `core`: the colour
    of what is under them"""
    g = np.random.default_rng(seed)
    balls, ax, form = packed
    main = form[5] if form else len(balls)                # (the sunk ones after it show only their tops)
    k = np.arange(len(balls))
    t = tints(g, len(k), base, spread, warm)
    m = Mesh()
    for q, (i, a) in enumerate(zip(k, ax)):
        if mid and i >= main:
            continue
        c, r = balls[i, :3], balls[i, 3]
        ch = charts[g.integers(len(charts))]
        radii, long = r, None
        if egg:
            # (it lies along the heap's skin, whichever way it rolled)
            f = turn_to(a)
            w = g.uniform(0, 2 * math.pi)
            long = f[:, 0] * math.cos(w) + f[:, 2] * math.sin(w)
            radii = (r * egg[0], r * egg[1], r * egg[0])
        cap(m, c, a, radii, ch, seg=seg2 if mid else seg, angs=(0, 90) if mid else angs if i < main else (0, 64), spin=g.uniform(0, 6.28), tint=t[q], long=long, lump=lump * (not mid), layer=layer, dark=0.5 if mid else 0.35)
    for p in m.p:
        p[:, 1] = np.maximum(p[:, 1], 0.0005)
    if core:
        under(m, form, core, 8 if not mid else 5, (0.5, 0.96) if not mid else (0.85,))
    return m


def under(m, form, core, k, at, deep=0.2, skin=None):
    """the mound under the fruit, `deep` of a fruit's radius beneath their middles' skin: what shows dark between two"""
    R, H, power, square, r = form[:5]
    inside, hgt = mound(R, H, power, square)
    ring = lambda q: [[(q * R * math.cos(a)) if not square else q * R * np.clip(1.3 * math.cos(a), -1, 1), 0, (q * R * math.sin(a)) if not square else q * square * np.clip(1.3 * math.sin(a), -1, 1)] for a in (np.arange(k) + 0.5) / k * 2 * math.pi]
    P = [[0, 0, 0]] + [p for q in at for p in ring(q)]
    P = np.array(P, float)
    P[:, 1] = np.maximum(hgt(P[:, 0], P[:, 2]) + r * (1 - deep), 0.002)
    P = np.vstack([P, P[-k:] * [0.82, 0, 0.82]])
    I = [v for e in range(k) for v in (0, 1 + (e + 1) % k, 1 + e)]
    for j in range(len(at)):
        for e in range(k):
            a, b, c, d = 1 + j * k + e, 1 + j * k + (e + 1) % k, 1 + (j + 1) * k + e, 1 + (j + 1) * k + (e + 1) % k
            I += [a, b, c, b, d, c]
    n = P - [0, -H, 0]
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    I = np.array(I).reshape(-1, 3)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    bad = np.einsum('ij,ij->i', fn, n[I].mean(1)) < 0
    I[bad] = I[bad][:, ::-1]
    if skin:                                                 # (a skin's chart laid over it from above: what is under is more of the same)
        q = P[:, [0, 2]] / (2.1 * R) + 0.5
        T = np.stack([skin[0] + (skin[2] - skin[0]) * q[:, 0], skin[1] + (skin[3] - skin[1]) * q[:, 1]], 1)
        return m.add(P, n, T, I, layer=1, kind=0, colour=core, occ=95, gloss=20)
    dark = '#' + ''.join(f'{int(int(core[k:k + 2], 16) * 0.55):02x}' for k in (1, 3, 5))      # (a gap between two fruit is nearly black)
    return m.add(P, n, None, I, colour=dark, occ=70, gloss=10)
