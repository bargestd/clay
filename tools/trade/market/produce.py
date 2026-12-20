"""Produce in heaps (docs/worklog/markets-market.md), 19 Dec 2026. Layer 1.

The skins are photographs: the crate scan of `market_stock.glb` seen flat from above (pineapple, orange, banana, pepper,
cabbage) and the CS2 pack's (onion, melon, courgette, potato, banana). Accra's own fruit that neither has (garden eggs,
okro, green oranges and peeled ones, mango, pawpaw, plantain, yam, cassava, coconut) wears the nearest photographed skin
brought to its colour, with its own marks: shoulders, calyx, pores, peel lines, stripes, scars.
"""
from kit import *
from pile import cap, heap, pack, pyramid, shown, tints, under
from raster import flat, spread as carry

L = Layer(1)
n = 120
K = {}


def polar(m=n):
    y, x = np.mgrid[0:m, 0:m]
    dx, dy = (x + 0.5) / m * 2 - 1, (y + 0.5) / m * 2 - 1
    return np.hypot(dx, dy), np.arctan2(dy, dx), dx, dy


def skin(patch, target, k=1.0, w=n, h=n, flatten=0.6):
    """a photographed skin brought to a colour: its marks and its changes of hue kept, its light left out"""
    p = np.maximum(size(patch, w, h), 1e-4)
    lum = p.mean(-1, keepdims=True)
    low = np.stack([ndi.gaussian_filter(lum[..., 0], w / 5, mode='nearest')], -1)
    p = p / (low / low.mean()) ** flatten
    return hexlin(target) * np.clip(p / p.mean((0, 1)), 0.2, 3) ** k


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return a * (1 - t) + b * t


def scan():
    f = SRC / 'crate_top.npz'
    if not f.exists():
        z = np.load(SRC / 'crate.npz')
        P, T = z['p'], z['t']
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        c, nn, d, k = flat(P, T, photo(SRC / 'crate_color.png'), (1, 0, 0), (0, 0, -1), (lo[0], -hi[2], hi[0], -lo[2]), 1200, 1200)
        np.savez_compressed(f, c=c.astype(np.float32), n=nn.astype(np.float32), k=k)
    z = np.load(f)
    return z['c'].astype(float), z['n'].astype(float)


def slab(q, w, h, pic):
    return quadpick(pic, q, w, h)


def charts():
    C, N = scan()
    cs = lambda k: photo(SRC / f'cs2/Image_{k}.png')
    box = lambda a, x0, y0, x1, y1: a[y0:y1, x0:x1]
    r, th, dx, dy = polar()
    pepper, pepperg = box(C, 70, 850, 240, 1050), cs(16)
    orange, orange2 = box(C, 415, 505, 550, 640), box(C, 628, 552, 715, 640)
    onion = cs(10)
    edge = np.clip((r - 0.75) / 0.3, 0, 1)
    grain = lambda s, c=8: fbm(n, n, c, s, 3) - 0.5

    def calyx(points, R, seed, wide=0.5, tone='#4d6a26', off=(0, 0)):
        """a dry green star and its stalk, cut out of the pepper's own green"""
        # (`off`: not in the middle of what shows, or every fruit looks at the buyer)
        r, th = np.hypot(dx - off[0], dy - off[1]), np.arctan2(dy - off[1], dx - off[0])
        squeeze = np.hypot(*off)
        r = np.hypot(r, squeeze * 0.9 * np.clip(((dx - off[0]) * off[0] + (dy - off[1]) * off[1]) / max(squeeze, 1e-6) * 1.4, -1, 1)) if squeeze else r
        a = np.mod(th / (2 * np.pi) * points + 0.15 * np.sin(3 * th + seed), 1) - 0.5
        reach = R * (0.35 + 0.65 * np.clip(1 - np.abs(a) / wide, 0, 1) ** 0.8) * (1 + 0.12 * np.sin(th * 2 + seed))
        m = ndi.gaussian_filter((r < reach).astype(float), 0.7)
        c = skin(pepperg, tone, 1.0) * (0.75 + 0.5 * (1 - np.abs(a) * 2))[..., None]
        c = mix(c, hexlin('#8a8350'), np.clip(1 - r / 0.1, 0, 1) * 0.8)
        return m, c, m * 2.2 + np.clip(1 - r / 0.1, 0, 1) * 4

    def put(name, k, col, h=0.0, rough=0.4, occ=1.0, st=0.5):
        h = np.broadcast_to(np.asarray(h, float), (n, n))
        K[name] = k
        L.put(name, 8 + 136 * (k % 7), 8 + 136 * (k // 7), np.clip(col, 0, 1), slope(h, st), rough=rough, occ=occ)

    # tomatoes: Navrongo's, ribbed at the shoulder, red over orange, some half ripe, dust on them
    for k, (tone, s) in enumerate((('#b32a18', 1), ('#c4421c', 2), ('#a92216', 3))):
        c = skin(pepper, tone, 0.8)
        rib = np.cos(th * 6 + 0.6 * np.sin(th * 2 + s)) * np.clip(1 - r, 0, 1) * np.clip(r * 2, 0, 1)
        turn = np.clip(fbm(n, n, 60, 10 + s) * 1.6 - 0.75, 0, 1) * (0.9 if k == 1 else 0.35)
        c = mix(c, hexlin('#d0882c') * (1 + 0.2 * grain(s))[..., None], turn)
        h = 3 * rib + 4 * fbm(n, n, 50, 20 + s)
        if k != 2:
            m, cc, hh = calyx(5, 0.30, s, 0.22, '#3f5522', ((0.5, 0.2), (-0.3, 0.55))[k])
            c = mix(c * (1 - 0.25 * np.exp(-(r / 0.4) ** 2))[..., None], cc, m)
            h = h + hh
        put(f'tomato{k}', k, c * (1 - 0.12 * np.clip(rib, -1, 0) * -1)[..., None], h, 0.26 + 0.25 * fbm(n, n, 30, 30 + s))
    # onions: the photograph taken round the neck, so its veins run from neck to root
    for k, (tone, s) in enumerate((('#a63d5f', 4), ('#b85a74', 5), ('#c07c68', 6))):
        u = (th / (2 * np.pi) + 0.5 + 0.02 * np.sin(r * 5)) * 150 + 45
        p = np.stack([ndi.map_coordinates(onion[..., q], [np.clip(r, 0, 1.2) * 50 + 85 + 10 * k, u], order=1, mode='mirror') for q in range(3)], -1)
        vein = ndi.gaussian_filter1d(np.random.default_rng(s).random(720), 1.4, mode='wrap')
        vein = (vein - vein.mean()) / vein.std()
        v = ndi.map_coordinates(vein, [(th / (2 * np.pi) + 0.5) * 719], order=1, mode='wrap')
        c = skin(p, tone, 0.9) * (1 + 0.13 * v * np.clip(r * 2, 0, 1))[..., None]
        c = mix(c, hexlin('#c9a487'), np.clip(fbm(n, n, 40, 40 + s) * 2 - 1.15, 0, 1) * 0.8)
        c = mix(c, hexlin('#a58763') * (0.7 + 0.6 * fbm(n, n, 8, 44 + s))[..., None], np.clip(1.2 - r / 0.13, 0, 1) if k != 1 else 0 * r)
        put(f'onion{k}', 3 + k, c, 0.35 * v * np.clip(r * 2, 0, 1) + (5 * np.clip(1 - r / 0.16, 0, 1) if k != 1 else 0) + 2 * fbm(n, n, 40, 48 + s), 0.38 + 0.2 * fbm(n, n, 30, 46 + s))
    # garden eggs: cream going yellow, a faint green run from the calyx
    cream = box(C, 445, 280, 520, 390)
    for k, (tone, s) in enumerate((('#d3c692', 7), ('#cfae58', 8), ('#dad0aa', 9))):
        c = skin(cream, tone, 0.45)
        stripe = np.clip(np.cos(th * 9 + np.sin(th * 4) + 2 * fbm(n, n, 30, s)) * 1.4 - 0.5, 0, 1) * np.clip(1.1 - r, 0, 1)
        c = mix(c, hexlin('#9fb25a'), stripe * (0.5 if k < 2 else 0.25))
        c = mix(c, hexlin('#b88a4a'), np.clip(fbm(n, n, 12, 60 + s) * 3 - 2.15, 0, 1) * 0.6)
        h = 2 * fbm(n, n, 50, 64 + s)
        if k != 2:
            m, cc, hh = calyx(5, 0.36, 5 + s, 0.36, '#4f6a2a', ((0.45, 0.3), (-0.6, 0.15))[k])
            c, h = mix(c, cc, m), h + hh
        put(f'gegg{k}', 6 + k, c, h, 0.2 + 0.12 * fbm(n, n, 30, 66 + s))
    # peppers: Scotch bonnets, creased into lobes
    for k, (tone, s, src) in enumerate((('#b41f14', 10, pepper), ('#5f7f22', 11, pepperg), ('#d9931c', 12, pepper))):
        lobe = np.abs(np.cos(th * 2 + 0.5 * np.sin(th + s))) ** 0.5
        c = skin(src, tone, 0.8 if k != 2 else 0.3) * (0.62 + 0.42 * lobe)[..., None]
        m, cc, hh = calyx(5, 0.27, s, 0.5, '#486820', ((0.4, 0.1), (-0.2, 0.45), (0.1, -0.5))[k])
        put(f'pep{k}', 9 + k, mix(c, cc, m), 9 * lobe * np.clip(r * 1.6, 0, 1) + 2 * fbm(n, n, 20, 70 + s) + hh, 0.24)
    # oranges as they come, green: the scan's peel and pores under their own green, yellow where the sun was
    pore = lambda s: np.clip(noise(n, n, 3.2, s) * 1.6 - 0.75, 0, 1)
    for k, (a, b, s) in enumerate((('#69762a', '#b79a2c', 13), ('#8d8a2c', '#d08a20', 14))):
        c = mix(skin(orange, a, 0.6), skin(orange2, b, 0.6), np.clip(fbm(n, n, 80, 80 + s) * 2.4 - 0.8, 0, 1))
        c = mix(c, hexlin('#7b6a45'), np.clip(fbm(n, n, 22, 84 + s) * 3.2 - 2.2, 0, 1) * 0.6)
        c = c * (1 - 0.22 * pore(s))[..., None]
        if k == 0:
            c = mix(c, hexlin('#6f7a44') * 0.8, np.clip(1.3 - r / 0.07, 0, 1))
        put(f'orange{k}', 12 + k, c, -1.5 * pore(s) + 2 * fbm(n, n, 50, 86 + s), 0.42)
    # and peeled for eating: the knife's spiral, thin green-gold lines left between its turns, the pith pale
    for k, s in enumerate((15, 16)):
        sp = r * 6.5 + th / (2 * np.pi) + 0.10 * np.sin(th * 5 + s) + 0.3 * (fbm(n, n, 30, 90 + s) - 0.5)
        f = np.mod(sp, 1)
        line = np.exp(-((f - 0.5) / 0.10) ** 2) * np.clip(fbm(n, n, 24, 92 + s) * 2.6 - 0.7, 0, 1)
        c = skin(orange, '#e3c887', 0.5) * (0.95 + 0.08 * f)[..., None] * (1 + 0.14 * grain(94 + s, 10))[..., None]
        c = mix(c, hexlin('#c99a35'), line * 0.4)
        put(f'peeled{k}', 14 + k, c, 0.9 * f + 0.5 * pore(96 + s), 0.6)
    # mangoes: green, blushing yellow and red to one side, pale pores
    for k, (a, b, c3, s) in enumerate((('#7d8f2f', '#d9a02c', '#b8482a', 17), ('#d7a22f', '#cf8a26', '#c25a2a', 18), ('#5f7c2c', '#8d9a35', '#a3702f', 19))):
        t = np.clip(0.5 + 0.55 * dx + 0.7 * (fbm(n, n, 60, 100 + s) - 0.5), 0, 1)
        c = mix(mix(skin(pepperg, a, 0.5), skin(orange2, b, 0.5), np.clip(t * 2 - 0.3, 0, 1)), skin(pepper, c3, 0.5), np.clip(t * 2.4 - 1.5, 0, 1) * 0.8)
        dots = np.clip(noise(n, n, 2.6, 104 + s) * 3 - 2.2, 0, 1)
        c = mix(c, hexlin('#d8cc8c'), dots * 0.22)
        c = mix(c, hexlin('#3b2c1c'), np.clip(fbm(n, n, 18, 106 + s) * 4 - 3.05, 0, 1) * 0.8)
        put(f'mango{k}', 16 + k, c, 2.5 * fbm(n, n, 60, 108 + s), 0.34)
    # coconuts in the husk: green and gone yellow-brown, scuffed grey
    bark = photo(next((BARK / 'palm_tree_bark').glob('*diff*')))
    zuc = cs(26)
    for k, (tone, s) in enumerate((('#7c8c38', 20), ('#a07a3e', 21))):
        c = skin(zuc[50:80, 20:100] if k == 0 else bark[200:900, 100:900], tone, 0.55)
        c = mix(c, hexlin('#8d7750') * (0.7 + 0.6 * fbm(n, n, 10, 114 + s))[..., None], np.clip(fbm(n, n, 34, 110 + s) * 2.6 - 1.45, 0, 1))
        tri = np.cos(th * 3 + s)
        if k == 0:
            r = np.hypot(dx - 0.45, dy - 0.15)
            m = np.clip(1.15 - r / (0.27 + 0.04 * np.cos(th * 3)), 0, 1)
            c = mix(c, hexlin('#9b8352') * (0.75 + 0.5 * fbm(n, n, 6, 118))[..., None], m)
        put(f'coco{k}', 19 + k, c, 5 * tri * np.clip(r, 0, 1) + 3 * fbm(n, n, 24, 112 + s) + (3 * np.exp(-((r - 0.27) / 0.04) ** 2) if k == 0 else 0), 0.5 + 0.3 * k)
    # watermelons: the CS2 photographs of one lying on its side (they show a ball, so the disc reads them by the sine)
    mel = cs(0)
    for k, (cx, cy, R) in enumerate(((67, 63.5, 62), (66.5, 191.5, 62))):
        q = np.sin(np.clip(r, 0, 1.15) * np.radians(62)) / np.sin(np.radians(68)) / np.maximum(r, 1e-6)
        c = np.stack([ndi.map_coordinates(mel[..., j], [cy + q * dy * R, cx + q * dx * R], order=1, mode='nearest') for j in range(3)], -1)
        put(f'melon{k}', 21 + k, c * 0.9, 1.5 * fbm(n, n, 50, 120 + k), 0.36)
    c = np.stack([ndi.map_coordinates(mel[..., j], [125.0 + dy * 65, 187.0 + dx * 65], order=1, mode='nearest') for j in range(3)], -1)
    # (its light cut line filled from the turned picture)
    c2 = np.rot90(c)
    glare = np.clip((np.minimum(c[..., 1], c[..., 2]) - 0.12) * 12, 0, 1) * (r < 0.82)
    c = mix(c, c2, ndi.gaussian_filter(glare, 1))
    put('cut', 23, c * 1.1, 1.2 * fbm(n, n, 8, 124), 0.3)
    for k, (cx, cy, R) in enumerate(((190, 515, 102), (985, 955, 104))):
        c = np.stack([ndi.map_coordinates(C[..., j], [cy + dy * R, cx + dx * R], order=1) for j in range(3)], -1)
        c = np.stack([ndi.median_filter(c[..., j], 3) for j in range(3)], -1)
        lum = c.mean(-1)
        # (the local white cabbage is paler than the scan's savoy)
        K[f'cabbage{k}'] = 24 + k
        c = mix(c, hexlin('#a9bd78') * (np.clip(lum / lum.mean(), 0.45, 1.8) ** 0.5)[..., None], 0.75)
        L.put(f'cabbage{k}', 8 + 136 * ((24 + k) % 7), 8 + 136 * ((24 + k) // 7), c, slope(ndi.gaussian_filter(lum / lum.mean(), 1.2) * 4, 0.6), rough=0.55, occ=np.clip(0.4 + 1.2 * lum / lum.mean() * 0.6, 0, 1))
    for k, (a, b, s) in enumerate((('#6f7f30', '#d39a30', 22), ('#d08a2a', '#b8a038', 23))):
        t = np.clip(fbm(n, n, 50, 130 + s) * 2.2 - 0.7 + 0.25 * np.cos(th * 5) * r, 0, 1)
        c = mix(skin(pepperg, a, 0.5), skin(orange2, b, 0.5), t)
        c = mix(c, hexlin('#5a4a28'), np.clip(fbm(n, n, 14, 134 + s) * 4 - 2.95, 0, 1) * 0.6)
        put(f'pawpaw{k}', 26 + k, c, 4 * np.cos(th * 5) * r + 2 * fbm(n, n, 40, 136 + s), 0.4)

    # ---- long things, their length along u
    def strip(name, x, y, col, h=0.0, rough=0.45, nrm=None, occ=1.0, st=0.6):
        hh, w = col.shape[:2]
        nn = slope(np.broadcast_to(np.asarray(h, float), (hh, w)), st) if nrm is None else nrm
        L.put(name, x, y, np.clip(col, 0, 1), nn, rough=rough, occ=occ)
    Y, X = lambda h, w: ((np.mgrid[0:h, 0:w][0] + 0.5) / h), lambda h, w: ((np.mgrid[0:h, 0:w][1] + 0.5) / w)
    # pineapple: the scan's body, u from base to crown, v the side that shows; and its leaves
    for k, (q, w, h) in enumerate(((((635, 505), (642, 345), (845, 378), (832, 480)), 200, 160), (((670, 530), (625, 400), (760, 362), (800, 510)), 200, 160))):
        q = np.array(q, float)
        q = q[[0, 1, 2, 3]]
        c, nn = quadpick(C, q, w, h), quadpick(N, q, w, h)
        d = (q[1] - q[0]) / np.linalg.norm(q[1] - q[0])
        nn = nn - np.stack([ndi.gaussian_filter(nn[..., j], 16, mode='nearest') for j in (0, 1)], -1)
        nx, ny = nn[..., 0], -nn[..., 1]
        nn = np.stack([nx * d[0] + ny * d[1], -(-nx * d[1] + ny * d[0])], -1)
        low = ndi.gaussian_filter(c.mean(-1), 30, mode='nearest')
        c = c / (low / low.mean())[..., None] ** 0.7
        lum = c.mean(-1)
        # (Ghana's sugarloaf and smooth cayenne: greener low down, gold where ripe)
        c = c * mix(np.array([1.12, 1.0, 0.75]) * np.ones((h, w, 3)), np.array([0.72, 0.92, 0.7]) * np.ones((h, w, 3)), np.clip((X(h, w) - 0.35) * 1.3, 0, 1) if k else 0.15 * np.ones((h, w)))
        # (the scan is soft at this size: its eyes cut again, eleven round what shows and nine along, offset like scales)
        a, b = X(h, w) * 9 + 0.25 * fbm(w, h, 40, 190 + k), Y(h, w) * 11 + 0.25 * fbm(w, h, 40, 192 + k)
        p, q_ = a + b / 2, a - b / 2
        eye = np.minimum(np.abs(np.mod(p, 1) - 0.5), np.abs(np.mod(q_, 1) - 0.5)) * 2
        rim = 1 - np.maximum(np.abs(np.mod(p, 1) - 0.5), np.abs(np.mod(q_, 1) - 0.5)) * 2
        dot = np.clip(1.25 - np.hypot(np.mod(p, 1) - 0.5, np.mod(q_, 1) - 0.5) / 0.13, 0, 1)
        c = c * (0.5 + 0.75 * np.clip(rim * 3, 0, 1))[..., None]
        c = mix(c, hexlin('#8a6a3c') * np.ones((h, w, 3)), dot * 0.7)
        c = mix(c, hexlin('#4b5230') * np.ones((h, w, 3)), np.clip(1 - rim * 5, 0, 1) * 0.6)
        nn = nn * 0.6 + slope(4 * np.sqrt(np.clip(rim, 0, 1)) + 2 * dot, 0.6)
        strip(f'pine{k}', 8 + 216 * k, 552, c, nrm=np.clip(nn, -0.85, 0.85), rough=0.5, occ=np.clip(0.35 + 0.9 * lum / lum.mean() * 0.7, 0, 1))
    leaf = quadpick(C, ((1070, 452), (1108, 558), (1101, 561), (1056, 458)), 160, 40)
    leaf2 = quadpick(C, ((829, 152), (783, 18), (779, 20), (817, 155)), 160, 40)
    for k, (a, tone) in enumerate(((leaf, '#6f8a5c'), (leaf2, '#86935f'))):
        lum = a.mean(-1) / a.mean()
        c = hexlin(tone) * np.clip(lum, 0.5, 1.6)[..., None] * (0.7 + 0.45 * np.abs(Y(40, 160) * 2 - 1))[..., None]
        c = mix(c, hexlin('#a08a5c'), np.clip(X(40, 160) * 3 - 2.35, 0, 1) * 0.7)
        strip(f'pleaf{k}', 440, 552 + 56 * k, c, 3 * np.abs(Y(40, 160) * 2 - 1), 0.5)
    # banana and plantain: the CS2 photograph, the scan's fingers; green, black at the tip and neck, angled edges
    ban = quadpick(C, ((702, 900), (715, 1058), (739, 1058), (738, 900)), 240, 56)
    v, u = Y(56, 240), X(56, 240)
    for k, (tone, s) in enumerate((('#d2a233', 30), ('#6f8a34', 31), ('#8c9838', 32))):
        c = skin(ban, tone, 0.75, 240, 56, 0.8)
        edge_ = np.exp(-((np.mod(v * 3 + 0.1 * np.sin(u * 5), 1) - 0.5) / 0.06) ** 2)
        c = c * (1 - 0.18 * edge_)[..., None] * (1 + 0.22 * (fbm(240, 56, 60, 140 + s) - 0.5))[..., None]
        spot = np.clip(fbm(240, 56, 12, 142 + s) * 3.6 - (2.45 if k == 0 else 2.7), 0, 1)
        c = mix(c, hexlin('#3a2a1a'), np.maximum(spot * 0.7, np.clip((u - 0.955) / 0.02, 0, 1)))
        c = mix(c, hexlin('#7a7a3c' if k else '#a58a3c'), np.clip((0.08 - u) / 0.05, 0, 1) * 0.7)
        strip(f'finger{k}', 624, 552 + 72 * k, c, 2.2 * edge_ + 2 * fbm(240, 56, 40, 146 + s), 0.42)
    # okro: the courgette's green, five ribs down it, fine hair
    zz = zuc[46:84, 14:112]
    v, u = Y(40, 160), X(40, 160)
    for k, tone in enumerate(('#68872f', '#7f9540')):
        rib = np.abs(np.mod(v * 3, 1) - 0.5) * 2
        c = skin(zz, tone, 0.6, 160, 40) * (0.72 + 0.4 * rib)[..., None]
        c = mix(c, hexlin('#4b5a26'), np.clip((0.13 - u) / 0.04, 0, 1))
        c = mix(c, hexlin('#544426'), np.clip((u - 0.95) / 0.03, 0, 1))
        strip(f'okro{k}', 880, 552 + 56 * k, c[:, :128], (4 * rib)[:, :128], 0.55)
    # yam and cassava: bark for their skins, the length of it; their ends where they were cut
    wil, pla, ced = (photo(next((BARK / b).glob('*diff*'))) for b in ('bark_willow_02', 'bark_platanus', 'chinese_cedar_bark'))
    soil = hexlin('#8a6a48')
    for k, (src, tone, s, x, y) in enumerate(((pla[100:900, 100:1500], '#6d5640', 40, 8, 728), (pla[1000:1800, 300:1700], '#7e6448', 41, 8, 816), (ced[200:700, 100:1300], '#6b4632', 42, 8, 904))):
        w, h = 280, 72
        a = np.swapaxes(src, 0, 1) if False else src
        c = skin(a, tone, 0.75, w, h, 0.7)
        f = fbm(w, h, 26, 150 + s)
        c = mix(c, soil * (0.8 + 0.5 * f)[..., None], np.clip(fbm(w, h, 50, 152 + s) * 2 - 0.85, 0, 1) * 0.7)
        ring = np.clip(np.sin(X(h, w) * (60 if k < 2 else 38) + 3 * f) * 3 - 2.2, 0, 1)
        if k == 2:                                             # cassava: skin knocked off in places, pink then white under it
            chip = np.clip(fbm(w, h, 24, 160) * 5 - 3.1, 0, 1)
            c = mix(c, hexlin('#c99f86'), chip * 0.8)
            c = mix(c, hexlin('#e4d9c4'), np.clip(chip * 2 - 1.2, 0, 1))
        lum = c.mean(-1)
        strip(f'root{k}', x, y, c * (1 - 0.3 * ring)[..., None], 8 * lum / lum.mean() * 0.35 + 3 * f - 1.2 * ring, 0.92, occ=np.clip(0.55 + 0.45 * lum / lum.mean(), 0, 1))
    m = 72
    r2, t2, _, _ = polar(m)
    for k, (tone, rim, s) in enumerate((('#b3a284', '#5c4835', 43), ('#7d6a50', '#4e3d2c', 44), ('#eee8da', '#7a4a38', 45))):
        c = hexlin(tone) * (0.85 + 0.3 * fbm(m, m, 10, 170 + s))[..., None]
        c = mix(c, hexlin('#8f8778'), np.clip(fbm(m, m, 26, 172 + s) * 2.4 - 1.1, 0, 1) * 0.55)     # (wood ash and dust on the cut)
        c = mix(c, hexlin(rim), np.clip((r2 - (0.90 if k < 2 else 0.84)) / 0.05, 0, 1))
        strip(f'end{k}', 312 + 88 * k, 728, c, 1.5 * fbm(m, m, 8, 174 + s), 0.9)
    # the dry leaves and sheet a heap on the ground lies on are the beds'


# ------------------------------------------------------------------------------------------------------------- shapes
T1 = dict(layer=1, kind=TEX)
disc_ = lambda R: (lambda x, z: R - np.hypot(x, z))


def pod(m, path, radii, r, sides=5, arc=300, up=(0, 1, 0), tip=True, flatv=1.0, start=0.0, tint=(255, 255, 255), occ=None, turn=0.0, ku=(0, 1), layer=1):
    """a long fruit along a path: its open side only (`arc` degrees of it, about `up`), drawn to a point at both ends when
    `tip`"""
    P = np.asarray(path, float)
    q = len(P)
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    u = np.broadcast_to(np.asarray(up, float), (q, 3))
    u = u - (u * t).sum(1, keepdims=True) * t
    u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
    s = np.cross(t, u)
    a = np.radians(np.linspace(-arc / 2, arc / 2, sides + 1)) + turn
    R = np.broadcast_to(radii, q)
    ring = P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] * flatv + np.sin(a)[None, :, None] * s[:, None])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    run = ku[0] + (ku[1] - ku[0]) * run / run[-1]
    uv = np.stack(np.broadcast_arrays(r[0] + (r[2] - r[0]) * run[:, None], r[1] + (r[3] - r[1]) * np.linspace(0.02, 0.98, sides + 1)[None]), -1)
    k = len(m.a)
    loft(m, ring, uv, closed=arc >= 359, colour=tint, layer=layer, kind=TEX)
    nrm = ring - P[:, None]
    nrm = nrm / np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-9)
    thin = R < 1e-6
    nrm[thin] = (t * np.where(np.arange(q) == 0, -1, 1)[:, None])[thin][:, None]
    # (its ends lean out along it)
    dr = np.gradient(R, run * (np.linalg.norm(np.diff(P, axis=0), axis=1).sum()) + np.arange(q) * 1e-9)
    nrm = nrm - t[:, None] * np.clip(dr, -2, 2)[:, None, None]
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    m.n[k] = nrm.reshape(-1, 3).astype(np.float32)
    i = m.i[k].reshape(-1, 3)
    f = np.asarray(m.p[k])
    b = i - i.min() if False else i - (m.nv - len(f))
    fn = np.cross(f[b[:, 1]] - f[b[:, 0]], f[b[:, 2]] - f[b[:, 0]])
    bad = np.einsum('ij,ij->i', fn, m.n[k][b].mean(1)) < 0
    i[bad] = i[bad][:, ::-1]
    m.i[k] = i.reshape(-1)
    lie = np.cos(a)
    o = (0.45 + 0.55 * np.clip((lie + 0.6) / 1.2, 0, 1))[None] * np.ones((q, 1))
    m.a[k][:, 2] = np.clip(o.reshape(-1) * (255 if occ is None else occ), 0, 255)
    return m


def finger(m, at, out, length, rad, r, bend, up, lv, g, tint, arc=330):
    """one banana: from its neck at `at` towards `out`, curling towards `up`"""
    out, up = np.asarray(out, float), np.asarray(up, float)
    out = out / np.linalg.norm(out)
    s = np.array([0, 0.12, 0.42, 0.78, 1.0]) if not lv else np.array([0, 0.45, 1.0])
    w = np.array([0.35, 0.75, 1.0, 0.85, 0.0]) if not lv else np.array([0.5, 1.0, 0.0])
    p = np.asarray(at)[None] + out[None] * (s * length)[:, None] + up[None] * (bend * length * (s ** 2 - 0.25 * s))[:, None]
    return pod(m, p, rad * w, r, 4 if not lv else 2, arc if not lv else 200, up=-up, tint=tint, turn=g.uniform(-0.3, 0.3))


def hand(m, at, down, out, fingers, length, rad, charts_, g, lv, spread=0.95, bend=0.30, rows=2):
    """a hand: fingers side by side from one crown, in two rows, curling up"""
    down, out = np.asarray(down, float), np.asarray(out, float)
    down, out = down / np.linalg.norm(down), out / np.linalg.norm(out)
    side = np.cross(down, out)
    n2 = fingers if not lv else max(2, fingers // 2)
    for k in range(n2):
        row = k % rows
        a = (k / (n2 - 1) - 0.5) * spread
        d = out * math.cos(a) + side * math.sin(a) + down * (0.25 * row + g.uniform(-0.05, 0.05))
        p = np.asarray(at) + side * (a / spread * 2) * rad * 2.6 + down * row * rad * 1.7
        finger(m, p, d, length * g.uniform(0.9, 1.05), rad * g.uniform(0.92, 1.05) * (1.5 if lv else 1), L[charts_[g.integers(len(charts_))]], bend, down, lv, g, tuple(tints(g, 1, spread=20)[0]), arc=300)
    return m


def bunch(g, lv, charts_, hands, fingers, length, rad, lie=True):
    """a whole bunch of plantain lying down, its stalk along x, its fingers out and up from it"""
    m = Mesh()
    S = 0.082
    LN = hands * S
    if not lv:
        m.tube((-LN / 2 - 0.10, 0.10, 0), (LN / 2 + 0.05, 0.10, 0), 0.022, sides=5, r1=0.012, caps=True, kind=PLAIN, colour='#6d6a3a', gloss=30)
    for h in range(hands):
        x = -LN / 2 + (h + 0.5) * S
        f = max(4, int(fingers * (1 - 0.35 * h / max(1, hands - 1))))
        for k in range(f if not lv else 3):
            a = (k + 0.5 * (h % 2)) / (f if not lv else 3) * 4.4 - 2.2 + g.uniform(-0.1, 0.1)       # round the stalk, from one side over to the other
            out = np.array([0.95, math.cos(a), math.sin(a)])
            at = np.array([x, 0.10, 0]) + np.array([0, math.cos(a), math.sin(a)]) * 0.022
            ln = length * g.uniform(0.88, 1.05) * (1 - 0.22 * h / hands)
            if at[1] + out[1] * ln / np.linalg.norm(out) < 0.03:
                out[1] = (0.03 - at[1]) / ln * 1.3
            finger(m, at, out, ln, rad * (1 if not lv else 1.7), L[charts_[g.integers(len(charts_))]], 0.16, (1, -0.4 * math.cos(a), -0.4 * math.sin(a)), lv, g, tuple(tints(g, 1, spread=24)[0]), arc=250)
    return m


def set_down(m, y=0.0):
    """stood with its lowest point on the bed"""
    low = min(p[:, 1].min() for p in m.p)
    for p in m.p:
        p[:, 1] += y - low
    return m


def pineapple(m, at, axis, length, rad, g, lv, spin):
    """the body: its open side as a barrel of the scan's skin; the crown: folded blades"""
    at, ax = np.asarray(at, float), np.asarray(axis, float)
    ax = ax / np.linalg.norm(ax)
    s = np.array([0, 0.07, 0.35, 0.72, 0.96, 1.0]) if not lv else np.array([0, 1.0])
    w = np.array([0.0, 0.72, 1.0, 0.92, 0.45, 0.2]) if not lv else np.array([0.98, 0.72])
    t = tuple(tints(g, 1, spread=26, warm=14)[0])
    pod(m, at + ax * (s * length)[:, None], rad * w, L[f'pine{g.integers(2)}'], 7 if not lv else 3, 359.9 if not lv else 240, tint=t, turn=spin, up=(0, 0, -1) if abs(ax[1]) > 0.9 else (0, 1, 0))
    top = at + ax * length * 0.97
    up = np.array([0, 1.0, 0]) - ax * ax[1]
    up /= np.linalg.norm(up) or 1
    sd = np.cross(ax, up)
    blades = 9 if not lv else 4
    for k in range(blades):
        a = k * 2.4 + g.uniform(-0.2, 0.2)
        q = (k + 0.5) / blades
        fan = 0.25 + 0.85 * (1 - q)
        d = ax * math.cos(fan) + (up * math.cos(a) + sd * math.sin(a)) * math.sin(fan)
        ln = rad * (1.5 + 0.9 * q) * g.uniform(0.85, 1.1) * (1.3 if lv else 1)
        wd = np.cross(d, ax)
        wd = wd / (np.linalg.norm(wd) or 1) * rad * (0.24 if not lv else 0.42)
        r = L[f'pleaf{k % 2}']
        tip = top + d * ln + (up * math.cos(a) + sd * math.sin(a)) * ln * 0.22 * (1 - q)
        mid_ = top + d * ln * 0.45
        nn = np.cross(wd, d)
        nn = nn / np.linalg.norm(nn)
        if nn @ (ax + 0.2 * up) < 0:
            nn = -nn
        # (a blade is a kite, seen from both its sides)
        P = np.array([top - wd * 0.8, top + wd * 0.8, mid_ + wd, tip, mid_ - wd])
        uv = [(r[0], r[1]), (r[0], r[3]), (r[0] + (r[2] - r[0]) * 0.45, r[3]), (r[2], (r[1] + r[3]) / 2), (r[0] + (r[2] - r[0]) * 0.45, r[1])]
        tri = [0, 1, 2, 0, 2, 4, 4, 2, 3] if not lv else [0, 1, 3]
        for sgn in (1, -1) if not lv and k % 2 else (1,):
            I = np.array(tri).reshape(-1, 3)
            fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
            I = np.where((fn @ (nn * sgn) < 0)[:, None], I[:, ::-1], I)
            m.add(P, np.tile(nn * sgn, (5, 1)), uv, I, colour=t, occ=[120, 120, 210, 255, 210], **T1)
    return m


def yamstack(g, lv, wide, courses, cr=('root0', 'root1'), ends=('end0', 'end1'), rad=0.055, length=0.55):
    """yams laid like logs, their ends to the buyer: each course in the hollows of the one under it, some shorter, some thick"""
    m = Mesh()
    y = rad
    for c in range(courses):
        k = int((wide - c * rad * 1.5) / (2 * rad * 1.04))
        for e in range(k):
            x = (e - (k - 1) / 2) * 2 * rad * 1.04 + g.uniform(-0.006, 0.006)
            rr = rad * g.uniform(0.84, 1.08)
            ln = length * g.uniform(0.78, 1.05)
            z0 = -length / 2 + g.uniform(-0.05, 0.06)
            edge = e in (0, k - 1) or c == courses - 1
            if not edge:
                ln = length * g.uniform(0.40, 0.52) - z0
            ch, ee = L[cr[g.integers(len(cr))]], L[ends[g.integers(len(ends))]]
            t = tuple(tints(g, 1, spread=34, warm=14)[0])
            lean = g.uniform(-0.012, 0.012)
            yy = y + g.uniform(-0.004, 0.004)
            s = np.array([0, 0.22, 0.8, 1.0]) if edge and not lv else np.array([0, 1.0])
            w = np.array([0.82, 1.0, 0.95, 0.7]) if edge and not lv else np.array([0.9, 0.9])
            if edge or c == courses - 1:
                pod(m, [(x + lean * q, yy, z0 + ln * q) for q in s], rr * w, ch, 5 if not lv else 2, 290 if not lv else 220, tint=t, up=(0.8 * np.sign(x) if e in (0, k - 1) else 0, 1, 0), occ=230)
            elif not lv:
                pod(m, [(x, yy, z0), (x, yy, z0 + 0.12)], rr * np.array([0.9, 1.0]), ch, 5, 359.9, tint=t, occ=120, ku=(0, 0.3))
                pod(m, [(x, yy, z0 + ln - 0.13), (x, yy, z0 + ln)], rr * np.array([1.0, 0.9]), ch, 4, 260, tint=t, occ=120, ku=(0, 0.3))
            # the end that looks at the buyer, and the other one where it shows
            for side in (-1, 1):
                if side > 0 and not edge and lv:
                    continue
                sides = (7 if side < 0 else 5) if not lv else 4 if side < 0 else 3
                zz = z0 if side < 0 else z0 + ln
                q = rr * (w[0] if side < 0 else w[-1]) * (1.02 if not lv else 1.2)
                a = np.arange(sides) / sides * 2 * np.pi + g.uniform(0, 1)
                P = np.stack([x + (lean if side > 0 else 0) + q * np.cos(a), yy + q * np.sin(a), np.full(sides, zz)], 1)
                P = np.vstack([[P[:, 0].mean(), yy, zz + side * 0.02], P])
                uv = [((ee[0] + ee[2]) / 2, (ee[1] + ee[3]) / 2)] + [((ee[0] + ee[2]) / 2 + (ee[2] - ee[0]) / 2 * math.cos(b), (ee[1] + ee[3]) / 2 + (ee[3] - ee[1]) / 2 * math.sin(b)) for b in a]
                I = [v for j in range(sides) for v in ((0, 1 + (j + 1) % sides, 1 + j) if side < 0 else (0, 1 + j, 1 + (j + 1) % sides))]
                lean_ = np.vstack([[0, 0, side], np.stack([0.5 * np.cos(a), 0.5 * np.sin(a), np.full(sides, side * 0.86)], 1)])
                m.add(P, lean_ / np.linalg.norm(lean_, axis=1, keepdims=True), uv, I, colour=t, occ=235 if side < 0 else 190, **T1)
        y += rad * 1.74
    # (what lies between their ends: dark)
    a, b, h = wide / 2 - rad * 1.6, wide / 2 - courses * rad * 0.8 - rad, y - rad * 1.9
    for z in (-length * 0.36, length * 0.33):
        m.add(np.array([(-a, 0.002, z), (a, 0.002, z), (b, h, z), (-b, h, z)]), np.tile([0, 0, np.sign(z) * 1.0], (4, 1)), None, [0, 2, 1, 0, 3, 2] if z < 0 else [0, 1, 2, 0, 2, 3], kind=PLAIN, colour='#2b2018', gloss=10)
    return m


def roots(g, lv, ch='root2', end='end2', rad=0.036, length=0.32):
    """long roots heaped on the ground: each lies along the heap's skin, the thick end often out"""
    m = Mesh()
    b, ax, form = pack(0.27, 0.15, 0.062, 141, 0.1, rough=0.35, full=0.95, hole=1.3)
    for i in range(0, len(b), 1 if not lv else 2):
        F = ax[i]
        down = np.array([b[i, 0], -0.3, b[i, 2]]) / max(np.hypot(b[i, 0], b[i, 2]), 0.05)
        d = np.cross(F, g.normal(size=3)) * 0.8 + (down - F * (down @ F)) * g.choice([-1, 1])
        d -= F * (d @ F)
        d /= np.linalg.norm(d)
        ln, rr = length * g.uniform(0.75, 1.1), rad * g.uniform(0.85, 1.15)
        s = np.array([0.0, 0.14, 0.55, 1.0]) if not lv else np.array([0, 0.45, 1.0])
        w = np.array([0.45, 0.95, 0.95, 0.2]) if not lv else np.array([0.6, 1.1, 0.2])
        pth = b[i, :3] - F * 0.012 + d * ((s - 0.5) * ln)[:, None] - F * (0.10 * (s - 0.5) ** 2)[:, None]
        pth[:, 1] = np.maximum(pth[:, 1], rr * w * 0.9)
        t = tuple(tints(g, 1, spread=30)[0])
        pod(m, pth, rr * w, L[ch], 4 if not lv else 3, 270 if not lv else 200, tint=t, up=F)
        if not lv:
            F2 = (pth[0] - pth[1]) / np.linalg.norm(pth[0] - pth[1])
            cap(m, pth[0], F2, rr * 0.46, L[end], seg=5, angs=(0, 90), tint=t)
            m.p[-1][:] = m.p[-1] - F2 * np.maximum((m.p[-1] - pth[0]) @ F2 - 0.004, 0)[:, None]
            m.n[-1][:] = F2
    under(m, form, '#4a2f22', 8 if not lv else 5, (0.5, 0.96) if not lv else (0.85,), deep=0.5)
    return m


def build():
    charts()
    G = lambda s: np.random.default_rng(s)
    src = 'market_stock.glb, free__fruits_and_vegetables_pack_cs2.glb'
    ch = lambda *q: [L[x] for x in q]
    C = {}

    def both(name, f, source=src):
        piece(name, f(0), f(1), source)
    # round heaps for a tray (their bed is the tray's floor, radius 0.2)
    for tag, s in (('', 1), ('-b', 2)):
        B = s == 2
        both('tomatoes' + tag, lambda lv: heap(pack(0.14, 0.115 if not B else 0.10, 0.032, s, 0.14), ch('tomato0', 'tomato1', 'tomato2', 'tomato2', 'tomato2'), s, lv, lump=0.03, spread=22, core='#4a130b'))
        both('onions' + tag, lambda lv: heap(pack(0.14, 0.115 if not B else 0.14, 0.034, 10 + s, 0.2), ch('onion0', 'onion1', 'onion2', 'onion1', 'onion0'), 10 + s, lv, spread=30, core='#3a1724'))
        both('garden-eggs' + tag, lambda lv: heap(pack(0.14, 0.105 if not B else 0.13, 0.0325, 20 + s, 0.12), ch('gegg0', 'gegg1', 'gegg2', 'gegg2'), 20 + s, lv, egg=(0.94, 1.22), spread=12, warm=5, core='#7d6f45'))
        both('oranges' + tag, lambda lv: heap(pack(0.15, 0.15 if not B else 0.12, 0.037, 30 + s, 0.07), ch('orange0', 'orange1', 'orange0'), 30 + s, lv, spread=20, core='#3a3814'))
        both('mangoes' + tag, lambda lv: heap(pack(0.155, 0.13 if not B else 0.10, 0.045, 40 + s, 0.12), ch('mango0', 'mango1', 'mango2'), 40 + s, lv, egg=(0.92, 1.25), seg=8, spread=16, core='#3c3614'))
    both('peppers-red', lambda lv: heap(pack(0.12, 0.075, 0.022, 51, 0.2, rough=0.35), ch('pep0', 'pep0', 'pep0', 'pep2'), 51, lv, seg=6, angs=(0, 45, 96), lump=0.12, spread=24, core='#5a120a'))
    both('peppers-green', lambda lv: heap(pack(0.115, 0.085, 0.022, 52, 0.2, rough=0.35), ch('pep1', 'pep1', 'pep2', 'pep1'), 52, lv, seg=6, angs=(0, 45, 96), lump=0.12, spread=24, core='#2c3c10'))
    def pith(m):
        # what shows between them: a pale stepped pyramid inside
        m.lathe([(0.135, 0.004), (0.105, 0.05), (0.0, 0.19)], 4, colour='#8f7c4c', occ=110, gloss=20, smooth=False)
        a = math.pi / 4
        p = m.p[-1]
        p[:] = p @ np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]], np.float32)
        m.n[-1][:] = m.n[-1] @ np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]], np.float32)
        return m
    peeled = pyramid(4, 0.036, 3, hexa=False) * [1, 1, 1, 1.05]
    both('oranges-peeled', lambda lv: heap(shown(peeled), ch('peeled0', 'peeled1'), 60, lv, seg=7, angs=(0, 50, 118), spread=12, warm=4, base=(250, 248, 242)) if lv else pith(heap(shown(peeled), ch('peeled0', 'peeled1'), 60, lv, seg=7, angs=(0, 50, 118), spread=12, warm=4, base=(250, 248, 242))))
    both('cabbages', lambda lv: heap(pack(0.22, 0.17, 0.085, 71, 0.1, full=1.3), ch('cabbage0', 'cabbage1'), 71, lv, seg=10, angs=(0, 34, 66, 98), spread=14, lump=0.02, core='#3c4a24'))
    both('pawpaws', lambda lv: heap(pack(0.2, 0.12, 0.066, 72, 0.12), ch('pawpaw0', 'pawpaw1'), 72, lv, seg=8, angs=(0, 34, 66, 98), egg=(0.88, 1.35), spread=16, core='#4a3f16'))
    both('coconuts', lambda lv: heap(pack(0.42, 0.2, 0.092, 73, 0.1, square=0.32), ch('coco0', 'coco0', 'coco0', 'coco0', 'coco1'), 73, lv, angs=(0, 44, 100), egg=(0.95, 1.12), spread=26, warm=14, core='#2c2a14'))
    both('watermelons', lambda lv: heap(pack(0.34, 0.24, 0.125, 74, 0.12), ch('melon0', 'melon1'), 74, lv, seg=10, angs=(0, 32, 64, 98), egg=(0.95, 1.22), spread=22, warm=6, core='#1c2812'))

    def cuts(lv):
        # a half leaning to the buyer, a half on its back, and a whole one behind
        m = Mesh()
        for (c, ax, rr) in (((-0.13, 0.112, -0.05), (0.15, 0.62, -0.78), 0.125), ((0.145, 0.10, -0.02), (-0.1, 0.96, -0.25), 0.118)):
            ax = np.array(ax) / np.linalg.norm(ax)
            cap(m, np.array(c), -ax, rr, L['melon0'], seg=10 if not lv else 5, angs=(0, 30, 60, 90) if not lv else (0, 90), dark=0.8)
            k = len(m.p)
            cap(m, np.array(c), ax, rr, L['cut'], seg=10 if not lv else 5, angs=(0, 90), reach=90, dark=1)
            m.p[k][:] = m.p[k] - ax * ((m.p[k] - np.array(c)) @ ax)[:, None] + ax * 0.0005
            m.n[k][:] = ax
            m.a[k][:, 2] = 250
            low = min(p[:, 1].min() for p in m.p[k - 1:])
            for p in m.p[k - 1:]:
                p[:, 1] -= low
        k = len(m.p)
        cap(m, np.array([0.02, 0.125, 0.23]), (0, 0.97, -0.25), (0.125, 0.16, 0.125), L['melon1'], seg=9 if not lv else 4, angs=(0, 38, 76, 118) if not lv else (0, 90), long=(1, 0, 0.1))
        low = min(p[:, 1].min() for p in m.p[k:])
        for p in m.p[k:]:
            p[:, 1] -= low
        return set_down(m)
    both('watermelon-cut', cuts)

    def okro(lv):
        g = G(80)
        b, ax, form = pack(0.125, 0.075, 0.0185, 80, 0.1, rough=0.5, full=1.0, hole=1.5)
        o = np.arange(len(b)) if not lv else np.arange(0, len(b), 2)
        m = Mesh()
        for i in o:
            c = b[i, :3]
            F = ax[i]
            d = np.cross(F, g.normal(size=3))
            d /= np.linalg.norm(d)
            ln = g.uniform(0.08, 0.115)
            s = np.array([0, 0.16, 0.55, 1.0]) if not lv else np.array([0, 0.3, 1.0])
            w = np.array([0.5, 1.0, 0.72, 0.0]) if not lv else np.array([0.8, 1.3, 0.0])
            p = c + d * ((s - 0.5) * ln)[:, None] + F * (0.004 - 0.03 * (s - 0.5) ** 2)[:, None]
            p[:, 1] = np.maximum(p[:, 1], 0.008)
            pod(m, p, 0.0125 * w, L[f'okro{g.integers(2)}'], 3 if not lv else 2, 200, up=F, tint=tuple(tints(g, 1, spread=24)[0]))
        under(m, form, '#3d4f20', 8 if not lv else 5, (0.5, 0.96) if not lv else (0.85,), deep=0.3)
        return set_down(m)
    both('okro', okro)

    def bananas(s, hands):
        def f(lv):
            g = G(90 + s)
            m = Mesh()
            for k in range(hands):
                x = (k - (hands - 1) / 2) * 0.175
                z = 0.05 * (k % 2)
                hand(m, (x, 0.12, z + 0.06), (0.1 * g.uniform(-1, 1), -1, 0.1), (0.12 * g.uniform(-1, 1), 0.05, -1), 9, 0.165, 0.0205, ['finger0', 'finger0', 'finger2'] if s == 1 else ['finger0'], g, lv)
                if not lv:
                    m.tube((x - 0.052, 0.104, z + 0.058), (x + 0.052, 0.108, z + 0.058), 0.024, sides=6, r1=0.021, caps=True, kind=PLAIN, colour='#6e6a30', gloss=25)
            return set_down(m)
        return f
    both('bananas', bananas(1, 3))
    both('plantain', lambda lv: set_down(bunch(G(101), lv, ['finger1', 'finger1', 'finger2'], 5, 9, 0.21, 0.0255)))
    both('plantain-ripe', lambda lv: set_down(bunch(G(102), lv, ['finger0', 'finger2', 'finger0'], 5, 8, 0.20, 0.024)))

    def pines(s, cols, rows, depth, step=0.135):
        def f(lv):
            g = G(110 + s)
            m = Mesh()
            for a in range(rows):
                for b in range(cols - (a % 2)):
                    x = (b - (cols - 1 - a % 2) / 2) * step + g.uniform(-0.008, 0.008)
                    # (laid back in a bank: base to the buyer, crown up and away)
                    pineapple(m, (x, 0.075 + a * depth[1], -0.12 + a * depth[0]), (g.uniform(-0.1, 0.1), depth[2], 1), 0.185 * g.uniform(0.9, 1.1), 0.062 * g.uniform(0.92, 1.06), g, lv, g.uniform(-0.6, 0.6))
            return set_down(m)
        return f
    both('pineapples', pines(1, 6, 2, (0.115, 0.095, 0.75)))
    both('pineapples-b', pines(2, 5, 2, (0.12, 0.09, 0.65)))

    def wall(lv):
        # the roadside's: standing pineapples in three steps, crowns up, the rows behind only their crowns and shoulders
        g = G(120)
        m = Mesh()
        for a in range(3):
            for b in range(5 - a % 2):
                pineapple(m, ((b - (4 - a % 2) / 2) * 0.155, 0.01 + 0.16 * a, 0.16 * a - 0.12), (g.uniform(-0.06, 0.06), 1, g.uniform(0.0, 0.18)), 0.19 * g.uniform(0.9, 1.1), 0.066, g, lv, g.uniform(-0.4, 0.4))
        # the steps they stand on: crate boards
        from hard import L as D
        if not D.rect:
            import hard
            hard.charts()
        for a in range(3):
            y, z = 0.16 * a, 0.16 * a - 0.12
            m.box((0, y - 0.005 - 0.08 * (a > 0), z + 0.01), (0.84, 0.03 + 0.16 * (a > 0), 0.16), skip='yZ' if a < 2 else 'y', uv={'Z': D['p1'], 'z': D['p1' if a % 2 else 'p2'], 'Y': D['p0'], 'x': sub(D['p3'], 0, 0, 0.3, 1), 'X': sub(D['p3'], 0, 0, 0.3, 1)}, layer=0, kind=TEX, occ=200)
        m.box((0, 0.0675, 0.21), (0.84, 0.175, 0.16), skip='yYz', uv={'Z': D['p2'], 'x': sub(D['p3'], 0, 0, 0.3, 1), 'X': sub(D['p3'], 0, 0, 0.3, 1)}, layer=0, kind=TEX, occ=170)
        return set_down(m)
    both('pineapple-wall', wall)
    both('yams', lambda lv: yamstack(G(130), lv, 0.86, 5))
    both('yams-low', lambda lv: yamstack(G(131), lv, 0.62, 3, rad=0.052, length=0.5))
    both('cassava', lambda lv: set_down(roots(G(140), lv)))
    return L
