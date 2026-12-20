"""The shared hard pieces of the market family (docs/worklog/markets-market.md), 19 Dec 2026: tables, stool, chair, tray,
basins, basket, crate, sacks, bucket, olonka, tyre foot. Layer 0.

Their pictures: boards straightened out of the scanned crate of `market_stock.glb` (its nails, splits and sawn ends are the
scan's), long weathered boards from ambientCG's PaintedWood007A (CC0), metal from Metal032, Metal041B (CC0) and the corn
pack's scratched steel, rubber from Rubber004 (CC0), cloth from Fabric030 (CC0). The weaves (basket, jute, plastic sack) are
baked from their strands' own heights, with wood and cloth scans as the strands' colour.
"""
from kit import *

L = Layer(0)
A = TEXT / 'ambientcg'
amb = lambda n, k, linear=True: photo(next((A / n).glob(f'*_{k}.jpg')), linear)
ON = np.array([1.0, 1.0, 1.0])


def boards():
    col, nm = photo(SRC / 'crate_color.png'), photo(SRC / 'crate_normal.png', False) * 2 - 1
    # (corners in a picture twice as large; the first edge runs along the board's top)
    q = [[(232, 24), (676, 80), (666, 150), (230, 80)], [(16, 175), (78, 152), (292, 660), (238, 692)], [(1004, 462), (1424, 246), (1440, 290), (1026, 492)],
         [(426, 130), (412, 496), (350, 496), (352, 128)], [(1598, 190), (1638, 664), (1578, 668), (1550, 192)], [(1790, 250), (1776, 540), (1738, 540), (1744, 240)],
         [(532, 590), (588, 592), (552, 880), (500, 880)], [(1616, 100), (1886, 72), (1888, 130), (1618, 160)]]
    for k, c in enumerate(q):
        c = np.array(c, float) / 2
        if np.linalg.norm(c[1] - c[0]) < np.linalg.norm(c[2] - c[1]):
            c = c[[3, 0, 1, 2]]
        c = c.mean(0) + (c - c.mean(0)) * 0.94                                                          # (clear of what lies beside it)
        a, n = quadpick(col, c, 240, 56), quadpick(nm, c, 240, 56)[..., :2]
        d = (c[1] - c[0]) / np.linalg.norm(c[1] - c[0])
        n = n - np.stack([ndi.gaussian_filter(n[..., k], 9, mode='nearest') for k in (0, 1)], -1)      # (its bevels' tilt is not the wood's)
        # (the scan's normals turned with the board: x along it, y up the picture)
        nx, ny = n[..., 0], -n[..., 1]
        n = np.stack([nx * d[0] + ny * d[1], -(-nx * d[1] + ny * d[0])], -1)
        if k % 2:
            n *= -1
        g = a.mean(-1, keepdims=True)
        a = a * 0.65 + g * 0.35 * np.array([1.06, 1.0, 0.9])           # the scan's yellow taken down to old wawa
        L.put(f'b{k}', 504 + 256 * (k // 4), 8 + 72 * (k % 4), a * 0.95, n * 0.9, rough=0.86, occ=np.clip(0.75 + g[..., 0], 0, 1))
    # long boards: the weathered paint's wood and splits; its blue kept only as scraps
    c, n, r = amb('PaintedWood007A', 'Color'), amb('PaintedWood007A', 'NormalGL', False) * 2 - 1, amb('PaintedWood007A', 'Roughness', False)[..., 0]
    tones = [('#b3a282', 1), ('#9c9280', 2), ('#c0a678', 3), ('#8f8674', 4)]
    for k, (tone, s) in enumerate(tones):
        y = [20, 290, 540, 800][k]
        a, nn, rr = size(c[y:y + 120], 480, 56), size(n[y:y + 120, :, :2], 480, 56), size(r[y:y + 120], 480, 56)
        lum = a.mean(-1)
        lum = lum / ndi.gaussian_filter(lum, 24)
        blue = np.clip((a[..., 2] / np.maximum(a[..., 0], 1e-3) - 2.6) / 2, 0, 1)
        grain = 1 + 0.22 * (size(amb('Wood089', 'Color').mean(-1)[200 * k:200 * k + 110], 480, 56) / 0.2 - 1)
        grain = np.clip(grain, 0.6, 1.5)
        wood = hexlin(tone) * (np.clip(lum, 0.35, 1.5) ** 0.8 * grain * (0.85 + 0.3 * fbm(480, 56, 60, 40 + k)))[..., None]
        scrap = (fbm(480, 56, 70, 70 + k) > 0.62) * blue * (k in (1, 3)) * 0.55
        wood = wood * (1 - scrap[..., None]) + hexlin('#5d8390' if k == 1 else '#7c8f6a') * scrap[..., None] * lum[..., None]
        edge = np.minimum(np.arange(56), 55 - np.arange(56))[:, None]
        wood = wood * np.clip(0.6 + edge / 8, 0, 1)[..., None]
        L.put(f'p{k}', 8, 8 + 72 * k, wood, nn + slope(lum, 0.5), rough=0.8 + 0.12 * rr, occ=np.clip(0.7 + edge / 8, 0, 1))


def polar(n):
    y, x = np.mgrid[0:n, 0:n]
    dx, dy = (x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1
    return np.hypot(dx, dy), np.arctan2(dy, dx)


def metal():
    """spun aluminium: the corn pack's scratched steel and Metal032, its rings turned on, dents and food grime"""
    steel = photo(SRC / 'metal_scratched.png').mean(-1)
    steel = steel / ndi.gaussian_filter(steel, 40)
    n = 272
    r, th = polar(n)
    sc = size(steel[60:960, :], n, n)
    # (worn round: the same scratches taken at an angle and a radius, so they run with the spinning)
    sp = ndi.map_coordinates(steel, [(th / (2 * np.pi) + 0.5) * 900 + 60, np.clip(r, 0, 1) * 500], order=1, mode='nearest')
    ring = np.sin(r * 190) * 0.5 + np.sin(r * 83 + 1) * 0.5
    h = 0.18 * ring + 2.2 * fbm(n, n, 70, 5)
    for q, d in ((0.52, 1.2), (0.56, -1.0), (0.78, 1.4), (0.955, 1.0)):
        h += d * np.exp(-((r - q) / 0.012) ** 2)
    grime = np.clip(fbm(n, n, 40, 9) - 0.45, 0, 1) * 2
    a = (0.62 + 0.10 * (sp - 1) + 0.10 * (sc - 1) + 0.03 * ring)
    a = a * (1 - 0.28 * grime * np.clip(r * 1.3, 0, 1)) * (1 - 0.2 * np.exp(-((r - 0.56) / 0.03) ** 2))
    L.put('alu', 8, 304, a[..., None] * np.array([1.0, 1.0, 0.985]) * (1 - grime[..., None] * np.array([0.0, 0.04, 0.12])), slope(h, 0.5),
          rough=0.40 + 0.14 * grime + 0.06 * np.abs(ring), metal=0.6 * (1 - 0.35 * grime))
    w, hh = 440, 64
    b = size(steel[100:360, :].T[:, :], w, hh) if False else size(steel[100:400, 0:512], w, hh)
    y = np.arange(hh)[:, None]
    rr = 0.5 * np.sin(y * 1.5)
    dirt = np.clip(fbm(w, hh, 50, 12) - 0.4, 0, 1) * 1.6 + np.clip((y - 44) / 20, 0, 1) * 0.5
    a = 0.6 + 0.16 * (b - 1) + 0.02 * rr
    L.put('aluside', 296, 304, (a * (1 - 0.35 * np.clip(dirt, 0, 1)))[..., None] * np.array([1, 0.99, 0.96]), slope(0.16 * rr + 3 * fbm(w, hh, 60, 14), 0.5),
          rough=np.clip(0.42 + 0.2 * dirt, 0, 1), metal=0.6 * (1 - 0.4 * np.clip(dirt, 0, 1)))  # (dull, worked aluminium: all metal, it shows only the ground)
    # the olonka: a big food tin with its paper off: ribs, the seam, rust at the rims, a dull gold lacquer left in patches
    w, hh = 272, 96
    b = size(steel[300:600, 0:512], w, hh)
    y, x = np.mgrid[0:hh, 0:w]
    body = (y > 12) & (y < 84)
    rib = np.where(body, np.cos((y - 12) / 72 * 2 * np.pi * 9), 0) * 1.1
    bead = 1.6 * (np.exp(-((y - 4) / 2.0) ** 2) + np.exp(-((y - 91) / 2.0) ** 2))
    seam = np.exp(-((x - 20) / 1.6) ** 2)
    rust = np.clip(fbm(w, hh, 26, 21) - 0.52 + 0.28 * np.exp(-np.minimum(y, hh - 1 - y) / 5.0), 0, 1) * 2.4
    rust = np.clip(rust, 0, 1)
    a = (0.56 + 0.2 * (b - 1))[..., None] * np.array([1, 0.985, 0.95]) * (1 - 0.12 * np.where(body, 0.5 - 0.5 * rib / 1.1, 0))[..., None]
    rc = size(amb('Metal041B', 'Color')[200:330, 300:680], w, hh)
    a = a * (1 - rust[..., None]) + np.minimum(rc, hexlin('#9a5a34') * 1.3) * rust[..., None]
    L.put('tin', 296, 384, a, slope(rib + bead + seam, 0.7), rough=0.34 + 0.4 * rust, metal=1 - 0.9 * rust, occ=1 - 0.25 * np.where(body, 0.5 - 0.5 * rib / 1.1, 0))
    r, th = polar(96)
    h = 1.2 * np.exp(-((r - 0.9) / 0.05) ** 2) + 0.6 * np.sin(r * 26) * (r < 0.8)
    ru = np.clip(fbm(96, 96, 22, 23) - 0.45, 0, 1) * 1.6
    L.put('tinend', 584, 384, (0.5 * (1 - 0.2 * ru))[..., None] * np.array([1, 0.97, 0.92]), slope(h, 0.6), rough=0.4 + 0.3 * ru, metal=1 - 0.5 * ru)


def plastic():
    """moulded plastic for the paint: whitened where it is touched, scratched, its dirt in the corners"""
    n = 240
    steel = photo(SRC / 'metal_scratched.png').mean(-1)
    sc = size((steel / ndi.gaussian_filter(steel, 12))[:, :], n, n)
    p = fbm(n, n, 80, 31)
    g = GREY * (1 + 0.22 * (p - 0.5) + 0.16 * (sc - 1))
    dirt = np.clip(fbm(n, n, 34, 33) - 0.55, 0, 1)
    g = g * (1 - 0.8 * dirt)
    chalk = np.clip(fbm(n, n, 60, 35) - 0.5, 0, 1) * 0.5
    L.put('plastic', 768, 304, np.repeat(g[..., None], 3, 2) * (1 - chalk[..., None]) + chalk[..., None] * 0.4, slope(p * 3 + 0.4 * fbm(n, n, 6, 36), 0.25),
          rough=0.42 + 0.5 * dirt + 0.5 * chalk, alpha=1 - 0.9 * dirt - 0.5 * chalk)
    # a stool's top: the sunk round, the finger slot and eight drain slots
    n = 144
    r, th = polar(n)
    slot = np.clip(1 - np.abs((np.mod(th / (2 * np.pi) * 8, 1) - 0.5) * r * 4.2) * 3.2, 0, 1) * (np.abs(r - 0.56) < 0.2)
    slot = np.maximum(slot > 0.4, (np.abs(np.hypot((r * np.cos(th)) / 1.9, r * np.sin(th))) < 0.085) * 1.0)
    slot = ndi.gaussian_filter(slot.astype(float), 0.7)
    h = 1.6 * np.clip((r - 0.83) / 0.06, 0, 1) * np.clip((0.99 - r) / 0.05, 0, 1) - 3 * slot + 0.25 * np.sin(r * 95) * (r < 0.8)
    worn = np.clip(fbm(n, n, 40, 37) - 0.35, 0, 1) * np.clip(1.1 - r, 0, 1)
    g = GREY * (1 + 0.15 * (fbm(n, n, 30, 38) - 0.5)) * (1 - 0.88 * slot)
    L.put('seat', 768, 560, np.repeat(g[..., None], 3, 2) + 0.12 * worn[..., None] * (1 - slot[..., None]), slope(h, 0.6), rough=0.4 + 0.25 * worn, alpha=1 - 0.3 * worn, occ=1 - 0.7 * slot)


def weave(w, h, nx, ny, seed, under=0.35, jitter=0.12, ribs=False):
    """over-and-under strands: the height (0..1), which strand, how far across it. `ribs`: the uprights thick, set apart"""
    y, x = np.mgrid[0:h, 0:w]
    r = np.random.default_rng(seed)
    wob = (fbm(w, h, 40, seed + 1) - 0.5) * 0.5
    u, v = (x + 0.5) / w * nx + wob * 0.6, (y + 0.5) / h * ny + wob
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu - 0.5, v - iv - 0.5
    wu, wv = 1 + jitter * (r.random(nx + 3)[np.clip(iu, 0, nx + 2)] - 0.5), 1 + jitter * (r.random(ny + 3)[np.clip(iv, 0, ny + 2)] - 0.5)
    # (a weft row goes over the uprights of its turn; its height swells there)
    over = np.where((iu + iv) % 2 == 0, 1.0, -1.0)
    weft = np.sqrt(np.clip(1 - (fv / 0.5 * wv) ** 2, 0, 1)) * 0.55 + 0.30 * over * np.cos(np.pi * fu) + 0.1
    half = 0.22 if ribs else 0.5
    warp = np.sqrt(np.clip(1 - (fu / half * wu) ** 2, 0, 1)) * 0.5 - 0.22 * over * np.cos(np.pi * fv) + 0.02
    warp = np.where(np.abs(fu) < half, warp, 0)
    top = weft >= warp
    return np.clip(np.where(top, weft, warp), 0, 1), np.where(top, iv * 7 + 3, iu * 13 + 5), top, u, v


def woven():
    r = np.random.default_rng(8)
    # basket: split cane, 448 x 120 the half of its side
    h, who, top, u, v = weave(448, 120, 22, 15, 51, ribs=True)
    tone = r.random(600)[who % 600]
    wood = size(amb('Wood089', 'Color').mean(-1)[100:700, 100:900], 448, 120)
    wood = wood / wood.mean()
    cane = hexlin('#ab8956') * (0.55 + 0.75 * tone)[..., None] * (0.55 + 0.45 * wood)[..., None]
    cane = cane * np.clip(0.18 + h * 1.15, 0, 1.15)[..., None]
    age = np.clip(fbm(448, 120, 70, 54) - 0.4, 0, 1)[..., None]
    cane = cane * (1 - age) + cane * hexlin('#8a7a66') / hexlin('#b58a50') * age
    L.put('basket', 296, 496, cane, slope(h * 4.5, 0.6), rough=0.82, occ=hollow(h * 5, 6, 0.7), height=1.0)
    # jute and the plastic ribbon sack: Fabric030's threads for the colour, the weave's own height
    cloth = amb('Fabric030', 'Color').mean(-1)
    cloth = cloth / cloth.mean()
    n = 272
    h, who, top, u, v = weave(n, n, 62, 68, 61, jitter=0.5)
    crease = fbm(n, n, 90, 63) * 10 + np.abs(fbm(n, n, 60, 64) - 0.5) * 16
    tone = r.random(900)[who % 900]
    a = hexlin('#a98b5d') * ((0.62 + 0.5 * tone) * (0.45 + 0.65 * h) * (0.6 + 0.4 * size(cloth[:800, :800], n, n)))[..., None]
    dust = np.clip(fbm(n, n, 70, 66) - 0.35, 0, 1)[..., None] * 0.8 + np.clip((np.arange(n) / n - 0.75) * 2, 0, 0.5)[:, None, None]
    a = a * (1 - dust) + a * hexlin('#7c6a50') / hexlin('#a98b5d') * dust
    L.put('jute', 8, 592, a, slope(h * 1.3 + crease, 0.32), rough=0.95, occ=hollow(crease, 14, 0.5))
    h, who, top, u, v = weave(n, n, 54, 54, 71, jitter=0.3)
    h = np.clip(h * 1.2, 0, 0.8)
    crease = fbm(n, n, 80, 73) * 14 + np.abs(fbm(n, n, 50, 74) - 0.5) * 22
    tone = r.random(900)[who % 900]
    a = np.array([0.66, 0.65, 0.60]) * ((0.82 + 0.25 * tone) * (0.72 + 0.4 * h))[..., None]
    x = (np.arange(n) + 0.5) / n
    for at, wd, c in ((0.16, 0.013, '#3b6ea5'), (0.20, 0.006, '#3b6ea5'), (0.84, 0.013, '#b4443a'), (0.80, 0.006, '#b4443a')):
        s = (np.abs(x - at) < wd)[None, :, None] * np.clip(0.95 - 0.5 * fbm(n, n, 14, 77), 0, 1)[..., None]
        a = a * (1 - s) + hexlin(c) * 1.2 * (0.75 + 0.3 * h)[..., None] * s
    dust = np.clip(fbm(n, n, 60, 76) - 0.42, 0, 1)[..., None] * 1.3 + np.clip((np.arange(n) / n - 0.72) * 2, 0, 0.6)[:, None, None]
    a = a * (1 - dust) + a * hexlin('#9c8264') / 0.6 * dust
    L.put('ppsack', 296, 632, a, slope(h * 0.7 + crease, 0.3), rough=0.5 + 0.3 * dust[..., 0], occ=hollow(crease, 12, 0.5))


def rubber():
    """the tyre from above (bead, wall with its ribs and buttons, shoulder) round its cast concrete; the tread"""
    n = 224
    r, th = polar(n)
    rb = size(amb('Rubber004', 'Color').mean(-1), n, n)
    rb = rb / rb.mean()
    a = np.repeat((0.035 * (0.5 + 0.5 * rb))[..., None], 3, 2)
    dust = np.clip(fbm(n, n, 50, 81) - 0.3, 0, 1)[..., None] * 1.3
    a = a * (1 - dust) + hexlin('#8b7558') * 0.6 * dust
    h = sum(0.9 * np.exp(-((r - q) / 0.008) ** 2) for q in (0.70, 0.74, 0.92, 0.95)) + 0.8 * (np.sin(th * 90) > 0.2) * (np.abs(r - 0.965) < 0.025)
    h = h + 0.7 * ((np.sin(th * 6) > 0.8) & (np.abs(r - 0.83) < 0.035)) * (np.sin(th * 120) > -0.2)
    conc = photo(next((TEXT / 'polyhaven/dirty_concrete').glob('*diff*')))
    c = size(conc[100:700, 100:700], n, n) * 1.2
    cn = 5 * fbm(n, n, 40, 82) + 1.2 * fbm(n, n, 5, 83)
    inside = np.clip((0.665 - r) / 0.015, 0, 1)
    a = a * (1 - inside[..., None]) + c * inside[..., None]
    L.put('tyre', 584, 720, a, slope(h * (1 - inside) + cn * inside, 0.6), rough=0.88, occ=1 - 0.5 * np.exp(-((r - 0.665) / 0.03) ** 2))
    w, hh = 184, 64
    y, x = np.mgrid[0:hh, 0:w]
    zig = np.abs(np.mod(x / 13 + 0.5, 1) - 0.5) * 8
    g = sum(np.exp(-((y - q - zig) / 1.8) ** 2) for q in (10, 24, 38, 50)) + np.exp(-((np.mod(x + y * 0.6, 13) - 6) / 1.3) ** 2) * ((y < 12) | (y > 54))
    g = np.clip(g, 0, 1)
    rb = size(amb('Rubber004', 'Color').mean(-1)[:300], w, hh)
    a = np.repeat((0.04 * rb / rb.mean() * (1 - 0.7 * g))[..., None], 3, 2)
    dust = (np.clip(fbm(w, hh, 30, 85) - 0.25, 0, 1) * 0.8 + 0.25 * g)[..., None]
    L.put('tread', 824, 736, a * (1 - dust) + hexlin('#8b7558') * 0.55 * dust, slope(-g * 2.4, 0.6), rough=0.9, occ=1 - 0.6 * g)


def charts():
    boards()
    metal()
    plastic()
    woven()
    rubber()
    # old iron for nails, handles and legs
    c, r = amb('Metal041B', 'Color'), amb('Metal041B', 'Roughness', False)[..., 0]
    L.put('iron', 928, 560, size(c[0:500, 400:900], 88, 136) * 0.8, slope(size(c.mean(-1)[0:500, 400:900], 88, 136) * 3, 0.4), rough=size(r[0:500, 400:900], 88, 136), metal=0.4)


# ------------------------------------------------------------------------------------------------------------- pieces
T = dict(layer=0, kind=TEX)
P = lambda slot=1: dict(layer=0, kind=TEX, paint=slot)


def table(w, d, h, planks, seed, lv):
    r = np.random.default_rng(seed)
    m = Mesh()
    long = [L[f'p{k}'] for k in range(4)]
    short = [L[f'b{k}'] for k in range(8)]
    if lv:
        m.box((0, h - 0.015, 0), (w, 0.03, d), skip='y', uv={**{k: sub(long[1], 0, 0, 1, 0.4) for k in 'xXzZ'}, 'Y': long[0]}, **T)
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box((sx * (w / 2 - 0.07), (h - 0.03) / 2, sz * (d / 2 - 0.06)), (0.06, h - 0.03, 0.05), skip='yY' + ('X' if sx < 0 else 'x') + ('Z' if sz < 0 else 'z'), colour='#8d7f66', kind=PLAIN, gloss=15)
        return m
    step = d / planks
    for k in range(planks):
        z = -d / 2 + (k + 0.5) * step
        over = r.uniform(-0.012, 0.02, 2)
        lift, thin = r.uniform(0, 0.004), r.uniform(0.022, 0.026)
        t = long[(k + seed) % 4]
        a, b = sorted(r.choice([0.0, 0.12, 0.25], 2, replace=False)) if w < 1 else (0.0, 0.0)
        t = sub(t, a, 0, a + (0.62 if w < 1 else 1), 1)
        y = h - thin / 2 + lift - 0.002
        beam(m, [(-w / 2 - over[0], y, z + r.uniform(-0.003, 0.003)), (w / 2 + over[1], y + r.uniform(-0.003, 0.003), z)], (0, 0, 1), step - r.uniform(0.004, 0.012), thin, t, caps='01', **T)
    hy = h - 0.026
    lx, lz = w / 2 - 0.075, d / 2 - 0.05
    # legs of 50 x 40, each out of true by a finger; aprons under the top, low rails nailed to the legs' insides
    n = 0
    for sx in (-1, 1):
        for sz in (-1, 1):
            o = r.uniform(-0.012, 0.012, 2)
            beam(m, [(sx * lx + o[0], 0, sz * lz + o[1]), (sx * lx, hy, sz * lz)], (1, 0, 0), 0.055, 0.042, short[(n + seed) % 8], **T)
            n += 1
    for sz in (-1, 1):
        y = hy - 0.040
        beam(m, [(-lx - 0.05, y, sz * (lz + 0.031)), (lx + 0.05, y + r.uniform(-0.006, 0.006), sz * (lz + 0.031))], (0, 1, 0), 0.085, 0.02, sub(long[(2 + sz) % 4], 0, 0, 1 if w > 1 else 0.6, 1), caps='01', **T)
    for sx in (-1, 1):
        beam(m, [(sx * (lx + 0.037), hy - 0.045, -lz - 0.018), (sx * (lx + 0.037), hy - 0.045, lz + 0.018)], (0, 1, 0), 0.08, 0.018, short[(5 + sx) % 8], **T)
        beam(m, [(sx * (lx - 0.034), 0.2 + r.uniform(-0.03, 0.03), -lz - 0.02), (sx * (lx - 0.034), 0.2, lz + 0.02)], (0, 1, 0), 0.06, 0.02, short[(3 + sx) % 8], caps='01', **T)
    if w > 1:
        beam(m, [(-lx - 0.02, 0.215, 0.02), (lx + 0.02, 0.222, -0.02)], (0, 1, 0), 0.055, 0.02, long[3], caps='01', **T)
    return shade(m, lambda p: np.where(p[:, 1] > h - 0.03, 1, 0.45 + 0.5 * np.clip(1 - p[:, 1] / h, 0, 1)) * np.where(p[:, 1] < 0.02, 0.7, 1))


def stool(lv):
    m = Mesh()
    pl = L['plastic']
    if lv:
        m.lathe([(0.15, 0.40), (0.152, 0.45)], 6, uv=sub(pl, 0, 0, 1, 0.15), **P())
        disc(m, [(0.152, 0.45), (0, 0.45)], 6, L['seat'], [1, 0], **P())
        for e in range(4):
            a = math.pi / 4 + e * math.pi / 2
            c, s = math.cos(a), math.sin(a)
            beam(m, [(0.19 * c, 0, 0.19 * s), (0.125 * c, 0.42, 0.125 * s)], (-s, 0, c), 0.07, 0.02, pl, skip='dD', **P())
        return m
    disc(m, [(0.146, 0.45), (0.132, 0.4515), (0.0, 0.447)], 14, L['seat'], [1, 0.88, 0], **P())
    m.lathe([(0.163, 0.385), (0.157, 0.442), (0.146, 0.45)], 14, uv=sub(pl, 0, 0, 1, 0.2), **P())
    m.lathe([(0.157, 0.385), (0.15, 0.44), (0, 0.44)], 7, inside=True, uv=sub(pl, 0, 0.5, 1, 1), **P())
    for e in range(4):
        a = math.pi / 4 + e * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        # (each leg a trough that splays and narrows from a wide shoulder, so an arch stands between each two)
        rad, yy, half = [0.205, 0.178, 0.1475], [0, 0.22, 0.41], [0.026, 0.034, 0.082]
        for inner in (0, 1):
            g = 0.02 * inner
            rings, uv = [], []
            for q, (R, y, hw) in enumerate(zip(rad, yy, half)):
                row = []
                hw2 = hw - 0.006 * inner
                for k, (lat, dep) in enumerate(((-1, -0.028), (-0.55, 0), (0.55, 0), (1, -0.028))):
                    rr = R + dep * (1 if q < 2 else 1.1) - g * (abs(lat) < 1)
                    row.append((rr * c - lat * hw2 * s, y, rr * s + lat * hw2 * c))
                rings.append(row)
                uv.append([(pl[0] + (pl[2] - pl[0]) * (0.1 + 0.2 * e + 0.05 * k), pl[3] - (pl[3] - pl[1]) * y * 2) for k in range(4)])
            R, N = np.array(rings), len(m.p)
            loft(m, rings, uv, closed=False, **P())
            rad_dir = np.array([c, 0, s]) * (-1 if inner else 1)
            if (m.n[N] @ rad_dir).sum() < 0:
                m.n[N] = -m.n[N]
                m.i[N] = m.i[N].reshape(-1, 3)[:, ::-1].reshape(-1)
    # (the ring that ties the legs, 12 cm up)
    q = [(0.184 * math.cos(math.pi / 4 + e * math.pi / 2), 0.12, 0.184 * math.sin(math.pi / 4 + e * math.pi / 2)) for e in range(4)]
    for e in range(4):
        beam(m, [q[e], q[(e + 1) % 4]], (0, 1, 0), 0.026, 0.008, sub(pl, 0, 0.8, 1, 1), skip='D', **P())
    return shade(m, lambda p: np.where((np.hypot(p[:, 0], p[:, 2]) < 0.15) & (p[:, 1] < 0.4), 0.55, 1) * (0.75 + 0.25 * np.clip(p[:, 1] / 0.08, 0, 1)))


def chair(lv):
    """the one-piece armchair: flared legs, dished seat, five slats, arms that run into the front legs"""
    m = Mesh()
    pl = L['plastic']
    k = dict(**P())
    part = lambda a, b=0.12: sub(pl, 0.0, a, 1, a + b)
    if lv:
        m.quad([(-0.22, 0.42, 0.2), (0.22, 0.42, 0.2), (0.24, 0.43, -0.22), (-0.24, 0.43, -0.22)], uv=pl, **k)
        for s in (0, 1):
            q = [(0.2, 0.42, 0.2), (-0.2, 0.42, 0.2), (-0.23, 0.78, 0.28), (0.23, 0.78, 0.28)]
            m.quad(q[::-1] if s else q, uv=pl, **k)
        for sx in (-1, 1):
            beam(m, [(sx * 0.27, 0, -0.26), (sx * 0.27, 0.63, -0.2), (sx * 0.25, 0.66, 0.24)], (1, 0, 0), 0.05, 0.03, part(0.3), skip='dD', **k)
            beam(m, [(sx * 0.24, 0, 0.28), (sx * 0.21, 0.44, 0.2)], (1, 0, 0), 0.05, 0.03, part(0.5), skip='dD', **k)
        return m
    # seat: dished, its front edge rolled down
    xs, zs = np.linspace(-1, 1, 5), [0.215, 0.10, -0.06, -0.205, -0.242]
    top = []
    for j, z in enumerate(zs):
        w = 0.205 + 0.03 * (0.215 - z) / 0.45
        top.append([(x * w, 0.415 + 0.012 * (j == 0) + 0.018 * x * x - 0.012 * (1 - x * x) + (0.010 if j == 3 else 0.0 if j == 4 else 0), z) for x in xs])
    uv = [[(pl[0] + (pl[2] - pl[0]) * (0.1 + 0.2 * a), pl[1] + (pl[3] - pl[1]) * (0.1 + 0.2 * j)) for a in range(5)] for j in range(5)]
    for s in (0, 1):
        n = len(m.p)
        loft(m, np.array(top) - [0, 0.007 * s, 0], uv, closed=False, **k)
        if (m.n[n][:, 1].sum() < 0) != bool(s):
            m.n[n], m.i[n] = -m.n[n], m.i[n].reshape(-1, 3)[:, ::-1].reshape(-1)
    # back: two posts, a bowed top rail, five slats between
    lean = lambda y: 0.205 + (y - 0.42) * 0.24
    for sx in (-1, 1):
        beam(m, [(sx * 0.255, 0, 0.285), (sx * 0.222, 0.40, 0.212), (sx * 0.222, 0.60, lean(0.6)), (sx * 0.208, 0.785, lean(0.785))], (1, 0, 0), [0.05, 0.055, 0.04, 0.04], [0.04, 0.035, 0.022, 0.02], part(0.2 + 0.1 * sx), **k)
    rail = [(x, 0.765 + 0.022 * (1 - (x / 0.22) ** 2), lean(0.765) + 0.03 * (1 - (x / 0.22) ** 2)) for x in np.linspace(-0.2, 0.2, 5)]
    beam(m, rail, (0, 1, 0.2), 0.062, 0.016, part(0.5), caps='01', **k)
    for x in (-0.142, -0.071, 0, 0.071, 0.142):
        b = 0.03 * (1 - (x / 0.22) ** 2)
        beam(m, [(x * 0.95, 0.415, 0.212), (x, 0.60, lean(0.6) + b * 0.8), (x, 0.755, lean(0.755) + b)], (1, 0, 0), 0.044, 0.008, part(0.62), **k)
    for sx in (-1, 1):
        # front leg up, over and back along the arm to the post
        beam(m, [(sx * 0.272, 0, -0.275), (sx * 0.252, 0.36, -0.222), (sx * 0.262, 0.625, -0.212)], (1, 0, 0.0), [0.05, 0.055, 0.045], [0.04, 0.035, 0.03], part(0.05), **k)
        beam(m, [(sx * 0.262, 0.60, -0.245), (sx * 0.268, 0.63, -0.16), (sx * 0.262, 0.632, 0.06), (sx * 0.222, 0.612, lean(0.62) + 0.005)], (1, 0, 0), [0.05, 0.06, 0.055, 0.04], [0.03, 0.022, 0.018, 0.02], part(0.8), caps='0', **k)
        # the skirt under the seat's side
        beam(m, [(sx * 0.232, 0.392, -0.225), (sx * 0.214, 0.392, 0.21)], (0, 1, 0), 0.055, 0.008, part(0.35), skip='d', **k)
    beam(m, [(-0.235, 0.385, -0.236), (0.235, 0.385, -0.236)], (0, 1, 0), 0.05, 0.008, part(0.35), **k)
    return shade(m, lambda p: np.where((p[:, 1] < 0.40) & (np.abs(p[:, 0]) < 0.21), 0.6, 1) * (0.75 + 0.25 * np.clip(p[:, 1] / 0.1, 0, 1)))


def pan(prof, prof_in, sides, top, side, k):
    """a sheet vessel: its outside, and its inside as seen from above"""
    m = Mesh()
    m.lathe(prof, sides, uv=side, **k)
    r = max(p[0] for p in prof_in)
    disc(m, prof_in, sides, top, [p[0] / r for p in prof_in], **k)
    return m


def vessels():
    alu, side, t = L['alu'], L['aluside'], T
    #          outside (foot up, over the rim), inside (rim down to the middle)
    for n in ('near', 'mid'):
        s = 18 if n == 'near' else 8
        lo = n == 'mid'
        # (the tray's middle form is its inside alone: both sides of a face are drawn)
        tray = disc(Mesh(), [(0.285, 0.032), (0.24, 0.003), (0, 0.003)], 8, alu, [1.0, 0.84, 0.0], **t) if lo else pan([(0.24, 0.0), (0.285, 0.032)] if lo else [(0.235, 0.0), (0.262, 0.012), (0.292, 0.036)], [(0.285, 0.032), (0.24, 0.004), (0, 0.004)] if lo else [(0.292, 0.036), (0.278, 0.034), (0.250, 0.003), (0, 0.004)], s, alu, side, t)
        basin = pan([(0.18, 0.0), (0.305, 0.22)] if lo else [(0.17, 0.0), (0.20, 0.010), (0.255, 0.11), (0.276, 0.205), (0.302, 0.217), (0.304, 0.223), (0.295, 0.224)],
                    [(0.305, 0.22), (0.18, 0.012), (0, 0.012)] if lo else [(0.295, 0.224), (0.274, 0.206), (0.252, 0.11), (0.197, 0.014), (0.165, 0.006), (0, 0.008)], s, alu, side, t)
        shade(tray, lambda p: 0.8 + 0.2 * np.clip(p[:, 1] / 0.03, 0, 1))
        rim = lambda p, hh, r: np.where(np.hypot(p[:, 0], p[:, 2]) < r, 0.55 + 0.45 * np.clip(p[:, 1] / hh, 0, 1), 0.7 + 0.3 * np.clip(p[:, 1] / hh, 0, 1))
        shade(basin, lambda p: rim(p, 0.22, 0.28))
        pl, r5 = L['plastic'], L['plastic']
        pb = pan([(0.145, 0.0), (0.225, 0.16), (0.25, 0.17)] if lo else [(0.145, 0.0), (0.16, 0.006), (0.205, 0.085), (0.226, 0.160), (0.247, 0.166), (0.249, 0.158)][:6],
                 [(0.25, 0.17), (0.15, 0.01), (0, 0.01)] if lo else [(0.247, 0.166), (0.222, 0.160), (0.201, 0.085), (0.155, 0.010), (0, 0.010)], s, pl, sub(pl, 0, 0.1, 1, 0.6), P())
        shade(pb, lambda p: rim(p, 0.165, 0.23))
        bk = pan([(0.105, 0.0), (0.15, 0.30)] if lo else [(0.105, 0.0), (0.112, 0.004), (0.139, 0.235), (0.148, 0.236), (0.152, 0.285), (0.157, 0.288), (0.153, 0.296)],
                 [(0.15, 0.30), (0.105, 0.01), (0, 0.01)] if lo else [(0.153, 0.296), (0.146, 0.284), (0.108, 0.012), (0, 0.010)], 14 if not lo else 6, pl, sub(pl, 0, 0.2, 1, 1), P())
        shade(bk, lambda p: np.where(np.hypot(p[:, 0], p[:, 2]) < 0.1 + p[:, 1] * 0.13, 0.35 + 0.65 * np.clip(p[:, 1] / 0.3, 0, 1), 0.75 + 0.25 * np.clip(p[:, 1] / 0.1, 0, 1)))
        if not lo:
            # (its wire handle lies down on the rim, over to one side)
            q = [(0.158 * math.cos(a), 0.270 - 0.02 * math.sin(a), 0.16 * math.sin(a) + 0.004) for a in np.linspace(0, math.pi, 8)]
            beam(bk, q, (0, 1, 0), 0.005, 0.005, L['iron'], **T)
            beam(bk, q[3:5], (0, 1, 0), 0.022, 0.018, pl, caps='01', kind=PLAIN, colour='#e8e4da', gloss=90)
            for sx in (-1, 1):
                bk.box((sx * 0.155, 0.268, 0), (0.012, 0.026, 0.022), uv=sub(pl, 0, 0, 0.1, 0.1), **P())
        tin = Mesh().lathe([(0.0775, 0.0), (0.0775, 0.175)], 12 if not lo else 6, uv=L['tin'], **T)
        disc(tin, [(0.0775, 0.175), (0.074, 0.17), (0.074, 0.005), (0, 0.004)] if not lo else [(0.0775, 0.175), (0.074, 0.01), (0, 0.01)], 12 if not lo else 6, L['tinend'], [1, 0.95, 0.85, 0] if not lo else [1, 0.85, 0], **T)
        shade(tin, lambda p: np.where(np.hypot(p[:, 0], p[:, 2]) < 0.0745, 0.25 + 0.75 * np.clip(p[:, 1] / 0.175, 0, 1), 1))
        ty = Mesh()
        ts = 16 if not lo else 8
        if lo:
            ty.lathe([(0.29, 0.0), (0.29, 0.17)], ts, uv=L['tread'], **T)
            disc(ty, [(0.29, 0.17), (0.2, 0.185), (0, 0.16)], ts, L['tyre'], [1, 0.67, 0], **T)
        else:
            ty.lathe([(0.268, 0.004), (0.288, 0.034), (0.291, 0.095), (0.288, 0.156)], ts, uv=L['tread'], **T)
            disc(ty, [(0.288, 0.156), (0.270, 0.184), (0.225, 0.190), (0.195, 0.180), (0.192, 0.158), (0.03, 0.163), (0, 0.163)], ts, L['tyre'], [1, 0.95, 0.80, 0.70, 0.66, 0.1, 0], **T)
            ty.tube((0, 0.15, 0), (0, 0.23, 0), 0.026, sides=7, kind=PLAIN, colour='#7d7c78', gloss=90)
            ty.lathe([(0.026, 0.23), (0.0215, 0.23), (0.0215, 0.165)], 7, kind=PLAIN, colour='#5a5856', gloss=40)
        yield n, dict(tray=tray, basin=basin, **{'basin-plastic': pb}, bucket=bk, olonka=tin, **{'tyre-foot': ty})


def basket(lv):
    m = Mesh()
    b = L['basket']
    s = 18 if not lv else 8
    prof = [(0.145, 0.0), (0.185, 0.05), (0.212, 0.14), (0.222, 0.215)] if not lv else [(0.145, 0.0), (0.222, 0.22)]
    m.lathe(prof, s, uv=(b[0], b[1], b[0] + (b[2] - b[0]), b[3]), **T)
    inn = [(r - 0.012, max(y, 0.012)) for r, y in prof]
    m.lathe(inn, s, inside=True, uv=b, **T)
    m.lathe([(0.135, 0.012), (0, 0.012)], 8 if not lv else 5, uv=sub(b, 0, 0, 0.5, 0.4), **T)
    if not lv:
        # the plaited rim, two ears
        m.lathe([(0.210, 0.214), (0.217, 0.224), (0.226, 0.224), (0.228, 0.214), (0.222, 0.204)][::-1], s, uv=sub(b, 0, 0.0, 1, 0.14), **T)
        for sx in (-1, 1):
            q = [(sx * (0.222 + 0.045 * math.sin(a)), 0.205 + 0.03 * math.sin(a), 0.055 * math.cos(a)) for a in np.linspace(0, math.pi, 5)]
            beam(m, q, (0, 1, 0), 0.016, 0.012, sub(b, 0, 0.1, 0.4, 0.3), **T)
    r = lambda p: np.hypot(p[:, 0], p[:, 2])
    return shade(m, lambda p: np.where(r(p) < 0.135 + p[:, 1] * 0.34 - 0.004, 0.4 + 0.6 * np.clip(p[:, 1] / 0.22, 0, 1), 0.7 + 0.3 * np.clip(p[:, 1] / 0.1, 0, 1)))


def crate(lv):
    w, d, h = 0.5, 0.35, 0.3
    m = Mesh()
    b = [L[f'b{k}'] for k in range(8)]
    r = np.random.default_rng(3)
    if lv:
        n = 0
        for y in (0.07, 0.22):
            for a, bb, c in (((-w / 2, y, -d / 2), (w / 2, y, -d / 2), 0), ((w / 2, y, d / 2), (-w / 2, y, d / 2), 1), ((-w / 2, y, d / 2), (-w / 2, y, -d / 2), 2), ((w / 2, y, -d / 2), (w / 2, y, d / 2), 3)):
                beam(m, [a, bb], (0, 1, 0), 0.11, 0.012, b[n % 8], skip='dD', **T)
                n += 1
        m.quad([(-w / 2, 0.02, d / 2), (w / 2, 0.02, d / 2), (w / 2, 0.02, -d / 2), (-w / 2, 0.02, -d / 2)], uv=b[4], **T)
        return m
    n = 0
    for e, y in enumerate((0.052, 0.152, 0.250)):
        for s in (-1, 1):
            j = r.uniform(-0.004, 0.004, 4)
            beam(m, [(-w / 2, y + j[0], s * (d / 2 - 0.006)), (w / 2, y + j[1], s * (d / 2 - 0.006))], (0, 1, 0), 0.078, 0.011, b[n % 8], caps='01', **T)
            n += 3
            beam(m, [(s * (w / 2 - 0.018), y + j[2], -d / 2 + 0.012), (s * (w / 2 - 0.018), y + j[3], d / 2 - 0.012)], (0, 1, 0), 0.078, 0.011, b[n % 8], **T)
            n += 2
    for sx in (-1, 1):
        for sz in (-1, 1):
            beam(m, [(sx * (w / 2 - 0.042), 0.006, sz * (d / 2 - 0.028)), (sx * (w / 2 - 0.042), h, sz * (d / 2 - 0.028))], (1, 0, 0), 0.034, 0.03, b[(n := n + 1) % 8], caps='1', **T)
    for z in (-0.115, 0, 0.115):
        beam(m, [(-w / 2 + 0.024, 0.012, z), (w / 2 - 0.024, 0.012, z)], (0, 0, 1), 0.095, 0.01, b[(n := n + 1) % 8], skip='dD', **T)
    inside = lambda p: (np.abs(p[:, 0]) < w / 2 - 0.02) & (np.abs(p[:, 2]) < d / 2 - 0.008)
    return shade(m, lambda p: np.where(inside(p), 0.42 + 0.5 * np.clip(p[:, 1] / h, 0, 1), 0.8 + 0.2 * np.clip(p[:, 1] / 0.1, 0, 1)))


def bagged(m, levels, sides, r, seed, square=3.0, lump=0.02, **k):
    """a sack's skin: levels (height, half width, half depth); its picture once over the front and once, mirrored, behind"""
    rg = np.random.default_rng(seed)
    ph = rg.uniform(0, 6.28, (4, 2))
    rings, uv = [], []
    ys = np.array([v[0] for v in levels])
    run = np.concatenate([[0], np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(levels, levels[1:])])])
    run /= run[-1]
    for j, (y, w, d) in enumerate(levels):
        row, t = [], []
        for e in range(sides + 1):
            a = 2 * math.pi * (e % sides) / sides + math.pi * 0
            c, s = math.cos(a), math.sin(a)
            n = square
            q = (abs(c) ** n + abs(s) ** n) ** (-1 / n)
            bump = 1 + lump / max(w, 0.08) * (math.sin(2 * a + ph[0, 0] + y * 7) + 0.7 * math.sin(3 * a + ph[1, 0] - y * 11) + 0.5 * math.sin(5 * a + ph[2, 0] + y * 9)) * min(1, w / 0.1)
            row.append((w * q * c * bump, y + (0.004 * math.sin(4 * a + ph[3, 0]) if 0 < j else 0), d * q * s * bump))
            f = e / sides * 2
            t.append((r[0] + (r[2] - r[0]) * (f if f <= 1 else 2 - f), r[3] - (r[3] - r[1]) * run[j]))
        rings.append(row)
        uv.append(t)
    return loft(m, rings, uv, **k)


def sacks():
    for lv in (0, 1):
        s = 14 if not lv else 6
        pp, ju = L['ppsack'], L['jute']
        full = [(0.0, 0.20, 0.12), (0.05, 0.262, 0.168), (0.28, 0.276, 0.180), (0.55, 0.262, 0.170), (0.74, 0.215, 0.130), (0.82, 0.10, 0.06), (0.845, 0.05, 0.035), (0.90, 0.085, 0.04)]
        if lv:
            # (inside the near one: it casts the near one's shadow, and where it stood out it blotted it)
            full = [(0.0, 0.19, 0.112), (0.25, 0.240, 0.146), (0.66, 0.200, 0.118), (0.82, 0.040, 0.028)]
        res = {}
        for nm, t in (('sack', pp), ('sack-jute', ju)):
            m = bagged(Mesh(), full, s, t, 5 if nm == 'sack' else 9, **T)
            if not lv:
                # its mouth: gathered, tied with a strip
                m.lathe([(0.056, 0.835), (0.058, 0.855)], 7, kind=PLAIN, colour='#3d3a36', gloss=20, mid=(0, 0, 0))
                q = np.array(m.p[0][np.abs(m.p[0][:, 1] - 0.90) < 0.02])
                c = q.mean(0)
                idx = [x for e in range(len(q) - 1) for x in (0, e + 1, e + 2)]
                m.add(np.concatenate([[c - [0, 0.03, 0]], q]), np.tile([0, 1, 0], (len(q) + 1, 1)), [(t[0] + 0.02, t[1] + 0.02)] * (len(q) + 1), [x for e in range(len(q) - 1) for x in (0, e + 2, e + 1)], occ=90, **T)
            res[nm] = shade(m, lambda p: 0.6 + 0.4 * np.clip(p[:, 1] / 0.12, 0, 1))
        # the open one: jute, its mouth rolled down in a thick collar; its goods lie 4 cm under the collar (a `sack-*` bed)
        m = Mesh()
        body = [(0.0, 0.18, 0.16), (0.05, 0.225, 0.205), (0.25, 0.240, 0.222), (0.44, 0.232, 0.215)]
        roll = [(0.45, 0.218, 0.200), (0.44, 0.246, 0.229), (0.47, 0.258, 0.240), (0.505, 0.250, 0.232), (0.515, 0.228, 0.210), (0.50, 0.212, 0.195), (0.42, 0.205, 0.188)]
        if lv:
            body, roll = [(0.0, 0.185, 0.165), (0.44, 0.222, 0.205)], [(0.44, 0.243, 0.226), (0.505, 0.23, 0.212), (0.42, 0.205, 0.188)]
        bagged(m, body, s, sub(ju, 0, 0.25, 1, 1), 21, square=2.3, lump=0.012, **T)
        bagged(m, roll, s, sub(ju, 0, 0, 1, 0.3), 21, square=2.3, lump=0.012, **T)
        m.lathe([(0.232, 0.43), (0, 0.43)], 8 if not lv else 5, uv=sub(ju, 0, 0.3, 1, 0.6), occ=60, **T)
        res['sack-open'] = shade(m, lambda p: np.where((np.hypot(p[:, 0], p[:, 2]) < 0.225) & (p[:, 1] > 0.415), 0.5, 1) * (0.6 + 0.4 * np.clip(p[:, 1] / 0.1, 0, 1)))
        yield lv, res


def build():
    charts()
    src = {'table': 'market_stock.glb, PaintedWood007A (CC0)'}
    piece('table', table(1.2, 0.6, 0.75, 4, 2, 0), table(1.2, 0.6, 0.75, 4, 2, 1), src['table'])
    piece('table-small', table(0.6, 0.6, 0.65, 4, 5, 0), table(0.6, 0.6, 0.65, 4, 5, 1), src['table'])
    piece('stool', stool(0), stool(1), 'made; Kobina\'s bofrot picture')
    piece('chair', chair(0), chair(1), 'made')
    v = dict(vessels())
    for n in ('tray', 'basin', 'basin-plastic', 'bucket', 'olonka', 'tyre-foot'):
        piece(n, v['near'][n], v['mid'][n], 'made; Roasted Corn 001.zip (steel), ambientCG (CC0)')
    piece('basket', basket(0), basket(1), 'made; ambientCG Wood089 (CC0)')
    piece('crate', crate(0), crate(1), 'market_stock.glb')
    s = dict(sacks())
    for n in ('sack', 'sack-open', 'sack-jute'):
        piece(n, s[0][n], s[1][n], 'made; ambientCG Fabric030 (CC0)')
    return L
