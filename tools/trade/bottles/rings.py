"""How few triangles each drink can be drawn with (Kobina, 23 Dec 2026: "we need to remesh these meshes and reduce tri count
by a lot ... half the mesh like we do for the trees"). A bottle is a line turned about an axis, so no triangles are stored for
it: the vertex shader (src/render/tradeBottles.ts PLACE) lays a grid of columns and rings on that line. All drinks used one
grid, its rings spread alike, all the way round. Here each drink gets its own: for every size of grid (MESHES) the samples of
its outline where the rings lie best, how its columns stand, how far off its true shape that leaves it, and so from how near it
is good enough. Everything is worked out once, here; the game reads it from a small picture and a list (pack.py writes both
into trade_bottles.bin; wasm/accra-trade bottles.rs lays the picture out for the shader).

Only its shape is the mesh's: which way the skin looks is read from the outline pixel by pixel, whatever the mesh.

The picture, a row a drink, a byte each (r, g, b, a):
  HEAD texels, one a mesh: columns stand on so many even steps of its own turn (0: on none, they slide with the eye), on so many of
      them each side of the middle (the rest are spread over the far side), a crown cork's steps, 1 if the steps begin half a one on,
      and 2 if they do when all of them stand alike all the way round (its far side is seen: from over it, from under its foot)
  the wall's rings: 4 sets a mesh (its cap on, seen from over its foot and from under it; its cap off, the same two): the
      outline's sample, the least and the greatest rise of the faces a ring joins (how far round it is seen from above), 255
  the top's rings: 2 sets a mesh (cap on, cap off): the sample or how far along, 255 for a hem tucked in under it, 0, its part"""
import math

import numpy as np

import drinks as dr

# columns round the wall (the half towards the eye), rings along it; columns all round its top, rings along that: the cap, or an
# open glass's rim, inside and drink, or the lip and hole of a bottle whose cap is off. Fewer and fewer
MESHES = ((25, 38, 45, 12), (17, 22, 29, 9), (13, 14, 17, 7), (9, 9, 13, 6), (7, 6, 9, 5), (5, 4, 5, 4))
HEAD = len(MESHES)
WALL = sum(m[1] for m in MESHES)
TOP = sum(m[3] for m in MESHES)
WIDE = HEAD + 4 * WALL + 2 * TOP
# a place on the wall is off by e mm: seen as e / (0.8635 d) pixels at d metres (1,080 rows, a view 50 degrees high). So much is let go
PIXEL = 0.6
STEEP = 1000.0
NF = 32                                 # samples of `reach`, over 2.5 of its heights
FEET, SPAN = 0.032, 2.5                 # a plastic one's five feet end this high (m)


def crossed(P):
    """how far each stretch of a line runs off the straight way from its one end to its other (mm): (n, n)"""
    n = len(P)
    E = np.zeros((n, n))
    for i in range(n - 2):
        j = np.arange(i + 2, n)
        u = P[j] - P[i]
        L = np.hypot(*u.T)
        d = P[i + 1:n - 1] - P[i]
        off = np.abs(d[None, :, 0] * u[:, None, 1] - d[None, :, 1] * u[:, None, 0]) / np.maximum(L, 1e-6)[:, None]
        off = np.where(np.arange(i + 1, n - 1)[None] < j[:, None], off, 0)
        E[i, i + 2:] = np.where(L > 1e-6, off.max(1), 0)
    return E


def best(E, most):
    """the least worst places for 2..most rings, the first and last sample among them: [(rings, how far off)] by their number"""
    n = len(E)
    B, way = np.full((most, n), 1e9), np.zeros((most, n), int)
    B[0, 0] = 0
    for k in range(1, most):
        C = np.maximum(B[k - 1][:, None], E)
        C[np.tril_indices(n)] = 1e9
        way[k] = C.argmin(0)
        B[k] = C[way[k], np.arange(n)]
    out = {}
    for m in range(2, most + 1):
        k = int(np.argmin(B[1:m, n - 1])) + 1
        r, at = [n - 1], n - 1
        for q in range(k, 0, -1):
            at = way[q, at]
            r.append(at)
        r = r[::-1]
        out[m] = ([r[0]] * (m - len(r)) + [int(v) for v in r], float(B[k, n - 1]))
    return out


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def valley(o):
    """a plastic one's outline between two of its feet (mm), as PLACE bends it"""
    r, y = o[:, 0].copy(), o[:, 1].copy()
    k = step(4, 17, r)
    return np.stack([r - 4.2 * k * step(0, 8, y) * step(32, 12, y), y + 8 * k * step(22, 0, y)], 1)


def turned(d, o, body):
    """the outline (mm) of one that is not round as it runs down its front and down its corners: how deep and how square it is grows
    with its width, so where its side runs straight those bend"""
    r, y = o.T
    k = step(0.50 * body, 0.92 * body, r)
    b, n = 1 + (d['flat'] - 1) * k, 2 + (d['corner'] - 2) * k
    return [np.stack([r * b, y], 1), np.stack([r * 0.5 ** (1 / n) * np.hypot(1, b), y], 1)]


def under(d, o):
    """how high the wall has to go with its cap on (mm): a little way up its skirt, the more so the wider that stands off it. The
    rest is never seen"""
    c = d['cap']
    if not c or c[0] in (0, dr.LID, dr.WOOD, dr.COB) or d['H'] < 20:
        return 1e9
    y = c[3] + 1.0
    body = o[np.abs(o[:, 1] - y) < max(1.5, np.abs(o[:, 1] - y).min() + 0.01), 0].max()
    return c[3] + float(np.clip(1.2 * (c[2] - body), 1.0, 4.0))


def section(d, a, top=False):
    """its cross-section where it is widest, `a` round it, by half its width"""
    s, c, e = np.sin(a), -np.cos(a), 2 / max(d['corner'], 2.0)
    return np.stack([np.sign(s) * np.abs(s) ** e, np.sign(c) * np.abs(c) ** e * d['flat']], 1)


def cut_into(d, n, r, half=0.0):
    """how far off a cross-section cut into n even steps of its turn is (mm), the first of them `half` a step on"""
    a = (np.arange(n * 24 + 1) / 24 + half) * 2 * math.pi / n
    if d['lobes']:
        v = step(0.30, 0.98, 0.5 - 0.5 * np.cos(d['lobes'] * a))
        q = (0.9 * r - 4.2 * v)[:, None] * np.stack([np.sin(a), -np.cos(a)], 1)
    else:
        q = section(d, a) * r
    w = 0
    for i in range(n):
        g = q[i * 24:i * 24 + 25]
        u, k = g[-1] - g[0], g - g[0]
        w = max(w, float(np.abs(k[:, 0] * u[1] - k[:, 1] * u[0]).max() / max(np.hypot(*u), 1e-6)))
    return w


def all_round(d, m, r):
    """m columns alike all the way round it (one more than its steps): 1 if they stand better half a step on, how far off (mm)"""
    n = m - 1
    if d['corner'] < 2.05 and d['flat'] > 0.999:
        return 0, r * (1 - math.cos(math.pi / n))
    e = [cut_into(d, n, r, 0.5 * h) for h in (0, 1)]
    return int(e[1] < e[0] - 1e-6), min(e)


cuts = {}


def columns(d, m, r):
    """how m columns stand round the half towards the eye: (even steps all round or 0, how many of them each side, half a step on),
    how far off (mm)"""
    round_ = 0.35 * r * (1 - math.cos(math.radians(90 / (m - 1))))
    if d['corner'] < 2.05 and d['flat'] > 0.999 and not d['lobes']:
        # (they slide with the eye and end where the round turns away from it: what is left is seen at a slant)
        return (0, 0, 0), round_
    if d['lobes'] and m < 9:            # (its feet are too small to see: a round foot)
        return (0, 0, 0), max(round_, 2.6)
    key = (d['corner'], d['flat'], d['lobes'], r, m)
    if key in cuts:
        return cuts[key]
    out = None
    for n in range(4, 61):
        if d['lobes'] and n % d['lobes']:
            continue
        for half in (0,) if d['lobes'] else (0, 1):
            # (all the way round, or as far as it is seen and the rest spread over the far side, which shows from high up only)
            if n % 2 == 0 and m >= n + 1:
                side, far = n // 2, 0.0
            else:
                side = math.ceil(n / 4 + 0.5)
                if 2 * side + 3 > m:
                    continue
                far = 0.18 * r * (1 - math.cos((math.pi - side * 2 * math.pi / n) / ((m - 1) / 2 - side) / 2))
            e = max(cut_into(d, n, r, 0.5 * half) * (0.55 if d['lobes'] else 1.0), far)
            if out is None or e < out[1] - 1e-6:
                out = ((n, side, half), e)
    cuts[key] = out
    return out


def rise(p, q):
    """how much a face between two rings leans to the sky: its normal's part up over its part out (a lid's: STEEP)"""
    dr_, dy = q[0] - p[0], q[1] - p[1]
    if abs(dr_) + abs(dy) < 1e-7:
        return None
    if dy <= 1e-6:
        return STEEP if dr_ < 0 else -STEEP
    return float(np.clip(-dr_ / dy, -STEEP, STEEP))


def coded(q, up):
    """a rise in a byte: q / (1 + |q|), never less of it than there is"""
    t = q / (1 + abs(q)) * 127
    return int(np.clip(math.ceil(t) if up else math.floor(t), -127, 127)) + 128


uncoded = lambda b: (lambda t: t / max(1 - abs(t), 1e-3))((b - 128) / 127)

done = {}


def rings_of(P, a, b, most):
    """`best` for a stretch a..b of lines that share their samples, by how the worst of them comes out"""
    key = b''.join(np.round(p, 4).tobytes() for p in P)
    if key not in done:
        done[key] = np.max([crossed(p) for p in P], 0)
    sub = key, a, b, most
    if sub not in done:
        done[sub] = best(done[key][a:b + 1, a:b + 1], most)
    return done[sub]


def open_top(d, k):
    """an open glass's top in k rings: a hem inside the wall, whose corners are not the rim's; over the rim, down the inside to the
    drink, across the drink"""
    if k <= 4:
        return [(0.0, 2), (0.149, 2), (0.0, 3), (1.0, 3)], 0.9
    # (from the wall's own height only where that is seen: further off it is over the rim straight from the hem)
    rim = [0.0, 0.0375, 0.075, 0.1125, 0.149] if k >= 11 else [0.0, 0.05, 0.10, 0.149] if k >= 9 else [0.075, 0.149] if k >= 7 else [0.149]
    n = k - len(rim) - 3
    y = np.linspace(d['H'], max(d['fill'], d['floor']), 96)
    inn = dr.outline(d['shape'][-len(d['inner']):])[::-1]
    inn = inn[np.maximum.accumulate(inn[:, 1]) <= inn[:, 1] + 1e-6]
    r = np.interp(y, inn[:, 1], inn[:, 0])
    w, e = rings_of([np.stack([r, y], 1)], 0, 95, 12)[n + 1]
    return [(0.0, 2)] + [(s, 2) for s in rim] + [(0.15 + 0.85 * i / 95, 2) for i in w[1:]] + [(0.0, 3), (1.0, 3)], max(0.7 * e, {5: 0.06, 4: 0.12, 2: 0.28, 1: 0.6}[len(rim)])


def fitted(name, T):
    """a drink's row of the picture, its reach (F below) with its cap on and off, from how far each mesh is good enough (m)"""
    d = dr.D[name]
    row = np.zeros((WIDE, 4), np.uint8)
    row[:, 3] = 255
    o, c = T[1, :, :2].astype(float) * 1000, T[2, :dr.NC, :2].astype(float) * 1000
    low, high = stands_on(o), len(o) - 1
    kind = d['cap'][0] if d['cap'] else 0
    lid = min(high, int(np.argmax(o[:, 1] >= under(d, o))) or high)
    if kind == dr.LID:                  # (a can's wall ends at the widest of its seam: the rest is the lid's)
        lid = high = can_seam(o)
    wide = o[low:, 0].max()
    reach = np.full((2, NF), 1e9)
    e_at = np.linspace(0, SPAN * d['H'], NF)
    most = np.zeros(2)
    need = np.zeros((3, HEAD))          # (its cap on, its cap off, from right over it)
    at, top_at = HEAD, HEAD + 4 * WALL
    metres = lambda e: e / (PIXEL * 0.8635)
    for k, (mw, rw, mt, rt) in enumerate(MESHES):
        (n, side, half), e_col = columns(d, mw, wide)
        half_, e_all = all_round(d, mw, wide)
        row[k] = n, side, 42 if kind == dr.CROWN and mt >= 29 else 0, half + 2 * half_
        lines = [o, valley(o)] if d['lobes'] and n else [o] if d['corner'] < 2.05 and d['flat'] > 0.999 else [o, *turned(d, o, wide)]
        for case, (a, b) in enumerate(((low, lid), (0, lid), (low, high), (0, high))):
            r, e = rings_of(lines, a, b, max(m[1] for m in MESHES))[rw]
            far = metres(max(e * (0.7 if d['ribs'] else 1.0), e_col))
            r = [a + i for i in r]
            for j, i in enumerate(r):
                q = [v for v in (rise(o[r[j - 1]], o[i]) if j else None, rise(o[i], o[r[j + 1]]) if j + 1 < rw else None) if v is not None]
                lo, hi = coded(min(q, default=0), False), coded(max(q, default=0), True)
                row[at + case * WALL + j] = i, lo, hi, 255
                if case in (0, 2):
                    # (the far side of a small ledge on a neck is behind the neck: the columns need not go round for it)
                    ledge = case == 2 and o[i, 0] < 0.55 * wide and i > lid
                    for v in ((lo, hi) if not ledge else ()):
                        reach[case // 2] = np.minimum(reach[case // 2], o[i, 0] + uncoded(v) * (o[i, 1] - e_at))
                    most[case // 2] = max(most[case // 2], 0 if ledge else uncoded(hi))
            # (one under a ledge or a rolled rim looks down all the way round: seen from over it its columns would all wait right in front,
            # and the faces from the neck under it out to there would look up, through the glass or across a cup. It waits no sooner than
            # the narrower one it hangs over; so too one on top of a ledge, seen from below)
            w = row[at + case * WALL:][:rw].astype(int)
            for j in range(1, rw):
                # (a can's seam stands straight on its shoulder: the faces from there to a seam that waits would cross its lid)
                if r[j] > low and o[r[j - 1], 0] < o[r[j], 0] + (0.1 if kind == dr.LID and o[r[j], 1] > 0.9 * d['H'] else 0):
                    w[j, 2] = max(w[j, 2], w[j - 1, 2])
            for j in range(rw - 2, -1, -1):
                if r[j] > low and o[r[j + 1], 0] < o[r[j], 0]:
                    w[j, 1] = min(w[j, 1], w[j + 1, 1])
            row[at + case * WALL:][:rw] = w
            if case in (0, 2):
                need[case // 2, k] = far
        # (looked at from the side, its top at a slant; from right over it that is seen whole, and round it its body, all the way, if that
        # is the wider: wasm/accra-trade drinks.rs `over`, `round_it`)
        round_top = lambda r, part=0.75: r * (1 - math.cos(math.radians(part * 180 / (mt - 1))))
        top = max(d['cap'][2] if kind else 0, o[high, 0])
        need[2, k] = metres(max(e_all if wide > top + 1 else 0, round_top(top, 1.0)))
        if d['open']:
            tops, e_top = open_top(d, rt)
            need[:, k] = np.maximum(need[:, k], metres(max(e_top, round_top(wide))))
            for case in range(2):
                for j, (s, part) in enumerate(tops):
                    row[top_at + case * TOP + j] = round(s * 255), 0 if j else 255, 0, part
        else:
            if kind:
                r, e = rings_of([c], 0, dr.NC - 1, max(m[3] for m in MESHES))[rt]
                # (its grooves are half a millimetre: seen by how they are lit, hardly as a shape)
                need[0 if kind != dr.LID else slice(None), k] = np.maximum(need[0 if kind != dr.LID else slice(None), k], metres(max(0.5 * e, round_top(d['cap'][2]), 0.26 if kind == dr.CROWN and mt < 45 else 0)))
                for case in range(2):
                    for j, i in enumerate(r):
                        row[top_at + case * TOP + j] = i, 0, 0, 1
            if kind != dr.LID:          # (its cap off: over the lip and into the neck; the hole)
                lip = [(0.0, 2), (1 / 3, 2), (1.0, 2), (0.0, 3), (1.0, 3)] if rt >= 5 else [(0.0, 2), (1 / 3, 2), (0.0, 3), (1.0, 3)]
                if rt >= 7:
                    lip = [(0.0, 2), (1 / 6, 2), *lip[1:]]
                # (the far side of its lip is seen from just over it. One with corners stands its columns alike all round for that,
                # one with feet has the rest of them there)
                far = 0.5 * o[high, 0] * (1 - math.cos((math.pi - side * 2 * math.pi / n) / max(mw // 2 - side, 1) / 2)) if d['lobes'] and n else e_all if n else 0
                need[1, k] = max(need[1, k], metres(max(round_top(o[high, 0]), far)))
                hem = rt - len(lip)
                for j, (s, part) in enumerate([lip[0]] * hem + lip):
                    row[top_at + TOP + j] = round(s * 255), 255 if j < hem else 0, 0, part
        at, top_at = at + rw, top_at + rt
    return row, reach / 1000, np.minimum(most, STEEP), np.maximum.accumulate(need, 1)


def stands_on(o):
    """the sample of an outline (mm) it stands on the ground by"""
    return int(np.argmin(o[:, 1] - 1e-4 * o[:, 0]))


def can_seam(o):
    """the sample of a can's outline where its seam is widest"""
    k = stands_on(o)
    neck = k + int(np.argmax((o[k:, 1] > 0.9 * o[:, 1].max()) & (np.gradient(o[k:, 0]) > -1e-3)))
    return neck + int(np.argmax(o[neck:, 0] - 1e-3 * o[neck:, 1]))
