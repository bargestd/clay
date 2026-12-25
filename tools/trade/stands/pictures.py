"""The stands' three layers of pictures (docs/worklog/markets-stands.md), 19 Dec 2026, from the bakes of source.py and from
photographs: his corn, popcorn, straw hat, dispenser and popcorn cart's pictures, and the project's CC0 scans
(ambientCG PaintedMetal004, PaintedMetal006, Metal041B, PaintedWood007A, Planks023A, Fabric030, Plastic010; Poly Haven raw_plank_wall).

  layer 0  the fire: four cobs, husk, the drum, the bed of coals, soot, plantain, nuts, sacking, the fan
  layer 1  popcorn: the machine, its sign, the cart's front, popcorn, a bag of it, pine, painted metal, the wheel, steel
  layer 2  drinks: the juice machine's steel, grating, louvres, switches and labels, pine boards, the ice chest's body and lid, the painted board, cups, a fried mackerel
"""
import json
import sys

from kit import *  # noqa: F401,F403
from PIL import ImageDraw, ImageFont
from scipy import ndimage as ndi

PICS = SRC / 'pics'
ACG = TEXT / 'ambientcg'
scan = lambda n, m, linear=True: photo(ACG / n / f'{n}_1K-JPG_{m}.jpg', linear)
lum = lambda a: a @ np.array([0.2126, 0.7152, 0.0722])
mix = lambda a, b, t: np.asarray(a) * (1 - np.asarray(t)[..., None]) + np.asarray(b) * np.asarray(t)[..., None]
step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def detail(g, s=24):
    """a photograph's fine light and dark about its neighbourhood, 1 the mean"""
    return np.clip(g / np.maximum(ndi.gaussian_filter(g, s, mode='nearest'), 1e-4), 0.3, 2.2)


def baked(name, size, w, h):
    """a bake's colour, paint mask, normal and orm, brought to w x h"""
    rd = lambda k: np.frombuffer((SRC / f'{name}_{k}.rgba').read_bytes(), np.uint8).reshape(size, size, 4).astype(np.float64) / 255
    c, n, o = rd('color'), rd('normal'), rd('orm')
    z = lambda a: globals()['size'](a, w, h)
    return np.clip(z(lin(c[..., :3])), 0, 1), np.clip(z(c[..., 3]), 0, 1), np.clip(z(n[..., :2] * 2 - 1), -1, 1), np.clip(z(o[..., :3]), 0, 1)


def words(w, h, lines, k=4):
    """lettering as a mask: (text, font file, index, height px, middle x, middle y)"""
    im = Image.new('L', (w * k, h * k))
    d = ImageDraw.Draw(im)
    for t, f, i, px, x, y in lines:
        d.text((x * k, y * k), t, fill=255, font=ImageFont.truetype(f, int(px * k), index=i), anchor='mm')
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float64) / 255


def splat(w, h, ppm, shapes, floor=0.0):
    """a bed of things seen from above: each shape (triangles t x 3 x 3 in metres, number); the highest at every pixel.
    Back: height (m), which shape, and the shape's own normal up"""
    H = np.full(w * h, floor)
    who = np.full(w * h, -1)
    for tri, k in shapes:
        P = tri.reshape(-1, 3, 3)
        n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        up = n[:, 1] > 0
        P = P[up]
        area = np.linalg.norm(n[up], axis=1) / 2
        m = np.maximum((area * ppm * ppm * 5).astype(int), 3)
        t = np.repeat(np.arange(len(P)), m)
        g = np.random.default_rng(k)
        a, b = g.random(len(t)), g.random(len(t))
        f = a + b > 1
        a[f], b[f] = 1 - a[f], 1 - b[f]
        q = P[t, 0] + (P[t, 1] - P[t, 0]) * a[:, None] + (P[t, 2] - P[t, 0]) * b[:, None]
        x, y = np.floor(q[:, 0] * ppm).astype(int), np.floor(q[:, 2] * ppm).astype(int)
        ok = (x >= 0) & (y >= 0) & (x < w) & (y < h)
        at, z = y[ok] * w + x[ok], q[ok, 1]
        o = np.argsort(z)
        at, z = at[o], z[o]
        hi = z > H[at]
        H[at[hi]] = z[hi]
        who[at[hi]] = k
    return H.reshape(h, w), who.reshape(h, w)


def turned(g):
    q = g.normal(size=4)
    a, b, c, d = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (c * c + d * d), 2 * (b * c - a * d), 2 * (b * d + a * c)], [2 * (b * c + a * d), 1 - 2 * (b * b + d * d), 2 * (c * d - a * b)], [2 * (b * d - a * c), 2 * (c * d + a * b), 1 - 2 * (b * b + c * c)]])


wood = scan('PaintedWood007A', 'Color')
grain = detail(lum(wood), 30)                                  # runs along x
wood_n = scan('PaintedWood007A', 'NormalGL', False)[..., :2] * 2 - 1
green = scan('PaintedMetal006', 'Color')
rusty = step(green[..., 0] / np.maximum(green[..., 1], 1e-4), 0.75, 1.5)
green_n = scan('PaintedMetal006', 'NormalGL', False)[..., :2] * 2 - 1
streak = scan('Metal041B', 'Color')
streak_n = scan('Metal041B', 'NormalGL', False)[..., :2] * 2 - 1
chips = scan('PaintedMetal004', 'Color')
bare = step(chips[..., 1] / np.maximum(chips[..., 0], 1e-4), 0.12, 0.5)
fabric = scan('Fabric030', 'Color')
fabric_n = scan('Fabric030', 'NormalGL', False)[..., :2] * 2 - 1
part = lambda a, x, y, w, h: a[y:y + h, x:x + w]
Z = size

# ================================================================================================ layer 0: the fire
A = Layer(0)
for k, n in enumerate(('light', 'brown', 'charred', 'raw')):
    c, _, nn, o = baked(f'corn/{n}', 512, 184, 256)
    A.put(f'cob-{n}', 8 + 200 * k, 8, c, nn * 0.9, rough=o[..., 1], occ=o[..., 0])
# a husk: dried ribs along the leaf, green at its back, straw at its edge
w, h = 208, 256
g = Z(part(grain, 60, 200, 420, 620), h, w).T
f = Z(part(grain, 500, 100, 300, 900), h, w).T
rib = 0.5 + 0.5 * np.cos(np.arange(w) / w * 2 * np.pi * 15 + 0.6 * np.sin(np.arange(h) / 40)[:, None])
dry = np.clip(fbm(w, h, 60, 5) * 1.5 - 0.35 + 0.35 * np.abs(np.linspace(-1, 1, h))[:, None] ** 3, 0, 1)
col = mix(hexlin('#8f9f4c'), hexlin('#d3c48a'), dry) * (np.clip(g, 0.55, 1.5) * (0.8 + 0.2 * rib))[..., None] * (0.9 + 0.2 * f)[..., None]
A.put('husk', 808, 8, col, slope(rib * 1.2 + g * 2.0, 0.6), rough=0.72, occ=0.8 + 0.2 * rib)

# the half drum: u along it, v over it from lip to lip. An old oil drum's blue, most of it burnt off
w, h = 496, 432
r, p = Z(part(rusty, 0, 0, 1024, 900), w, h), Z(part(green, 0, 0, 1024, 900), w, h)
st = Z(np.rot90(part(streak, 0, 0, 900, 1024)), w, h)
v = np.abs(np.linspace(-1, 1, h))[:, None]                     # 1 at the lips, 0 underneath
u = np.linspace(0, 1, w)[None]
m = fbm(w, h, 110, 11)
burnt = np.clip(step(v + 0.55 * (m - 0.5), 0.25, 0.9) + 0.25 * step(m, 0.5, 0.75), 0, 1)
paint = mix(hexlin('#24486b'), hexlin('#31597c'), m) * detail(lum(p), 20)[..., None]
steel = mix(hexlin('#4a2c1e'), hexlin('#6f4126'), fbm(w, h, 26, 12)) * np.clip(detail(lum(st), 14), 0.5, 1.6)[..., None]
col = mix(paint, steel, np.clip(r + step(burnt, 0.35, 0.75), 0, 1))
soot = hexlin('#1b1817') * (0.8 + 0.5 * fbm(w, h, 9, 13))[..., None]
col = mix(col, soot, np.clip(burnt * (0.50 + 0.5 * fbm(w, h, 40, 14)) - 0.10, 0, 0.9))
# (a bright scoured lip where the tongs and the mesh rub, and white ash spilt over it)
ash = step(v + 0.16 * (fbm(w, h, 24, 15) - 0.5), 0.955, 1.0)
col = mix(col, hexlin('#6f675f'), ash * 0.35)
hoop = sum(np.exp(-(((u - a) * 0.88) / 0.011) ** 2) for a in (0.335, 0.665)) * np.ones((h, 1))
dent = fbm(w, h, 90, 16) * 5
nn = slope(hoop * 7 + dent, 0.9) + Z(part(green_n, 0, 0, 1024, 900), w, h) * 0.7
col *= (1 + 0.25 * hoop * (1 - burnt))[..., None]
A.put('drum', 8, 280, col, nn, rough=0.62 + 0.3 * burnt, metal=0.15 * (1 - burnt), occ=1 - 0.25 * (1 - hoop) * np.exp(-((np.minimum(np.abs(u - 0.335), np.abs(u - 0.665)) - 0.02) / 0.012) ** 2))

# the bed of coals: his lumps, thrown in and read from above
w, h, ppm = 496, 304, 496 / 0.87
L = np.load(SRC / 'coals/lumps.npz')
L = [L[k] for k in L.files]
g = np.random.default_rng(6)
shapes, info = [], {}
for k in range(1250):
    q = L[g.integers(len(L))] * g.uniform(0.55, 1.25)
    q = (q.reshape(-1, 3) @ turned(g).T) + [g.uniform(-0.01, 0.88), g.uniform(0.0, 0.036) * (0.4 + 0.6 * k / 1250), g.uniform(-0.01, 0.545)]
    shapes.append((q, k))
    info[k] = (g.random(), g.uniform(0.6, 1.5), g.uniform(0, 6))
H, who = splat(w, h, ppm, shapes, -0.012)
H = ndi.grey_closing(ndi.median_filter(H, 3), 3)
hp = H * ppm
top = np.clip((H - np.percentile(H, 2)) / (np.percentile(H, 99.5) - np.percentile(H, 2)), 0, 1)
occ = hollow(hp, 9, 1.0)
nn = slope(hp, 0.8)
y, x = np.mgrid[0:h, 0:w]
hot = np.clip(1.5 - (np.hypot((x / w - 0.5) / 0.52, (y / h - 0.5) / 0.5)) ** 2 * 1.3 + 0.9 * (fbm(w, h, 70, 21) - 0.5), 0, 1)
tone = np.vectorize(lambda k: info[k][1] if k >= 0 else 0.6)(who)
lit = np.vectorize(lambda k: info[k][0] if k >= 0 else 1.0)(who)
gg = np.clip(Z(part(grain, 100, 100, 500, 300), w, h), 0.5, 1.8)
col = hexlin('#242120') * (tone * gg)[..., None]
burn = hot * step(lit, 0.25, 0.7)
up = np.sqrt(np.clip(1 - (nn ** 2).sum(-1), 0, 1))
ash = np.clip(burn * (0.35 + 1.0 * fbm(w, h, 7, 22)) * step(up, 0.35, 0.95) * 1.25, 0, 1) * step(top, 0.1, 0.5)
col = mix(col, hexlin('#8a8178') * (0.7 + 0.5 * fbm(w, h, 3, 23))[..., None], ash * 0.7)
# (it shows as heat in the cracks and along the lumps' undersides, not as a floor of fire)
glow = np.clip(burn * (step(1 - occ, 0.30, 0.80) * (0.35 + 0.9 * fbm(w, h, 26, 26)) + 0.5 * step(fbm(w, h, 10, 24), 0.60, 0.85) * (1 - ash) * step(up, 0.9, 0.5)), 0, 1)
ember = mix(hexlin('#7a1c08'), hexlin('#f2701c'), step(glow, 0.40, 1.0))
col = mix(col * (0.35 + 0.65 * occ)[..., None], ember, step(glow, 0.15, 0.75) * 0.9)
A.put('coals', 520, 280, col, nn * 0.9, rough=0.92, occ=0.45 + 0.55 * occ, height=top)
# (where the bed burns hottest: the grill stands its glowing lumps there)
gl = ndi.gaussian_filter(glow, 9)
spots = []
for k in np.argsort(gl.reshape(-1))[::-1]:
    q = np.array([k % w / w, k // w / h])
    if 0.08 < q[0] < 0.92 and 0.12 < q[1] < 0.88 and all(np.hypot(*((q - o) * [0.87, 0.53])) > 0.105 for o in spots):
        spots.append(q)
    if len(spots) == 8:
        break
np.save(SRC / 'coals/spots.npy', np.array(spots))
# the same coals cold: the charcoal bag's mouth
w, h = 240, 160
cs = (slice(0, 160), slice(0, 240))
cold = hexlin('#34302d') * (tone * gg)[..., None] * (0.12 + 0.88 * occ ** 1.5)[..., None]
cold = mix(cold, hexlin('#6b6660') * np.ones((304, 496, 1)), step(up, 0.6, 1) * step(fbm(496, 304, 9, 25), 0.5, 0.8) * 0.35)
A.put('char', 776, 856, cold[cs], nn[cs], rough=0.85, occ=(0.45 + 0.55 * occ)[cs], height=top[cs])

# sooty steel: the legs, the drum's inside, the pot
w, h = 240, 240
st, sn = Z(part(streak, 200, 60, 560, 560), w, h), Z(part(streak_n, 200, 60, 560, 560), w, h)
col = mix(st * hexlin('#8a7567'), hexlin('#1e1a18') * (0.7 + 0.6 * fbm(w, h, 8, 31))[..., None], np.clip(0.45 + 0.7 * (fbm(w, h, 50, 32) - 0.35), 0, 0.95))
A.put('soot', 520, 600, col, sn * 0.8, rough=0.8, metal=0.15)
# the coal pot's sheet: grey metal, rust in its seams, soot at the mouth (v down)
w, h = 240, 160
st, sn = Z(part(streak, 0, 480, 1000, 540), w, h), Z(part(streak_n, 0, 480, 1000, 540), w, h)
v = np.linspace(0, 1, h)[:, None]
s = np.clip(step(1 - v + 0.5 * (fbm(w, h, 40, 33) - 0.5), 0.45, 0.95) + 0.2 * fbm(w, h, 20, 34), 0, 0.92)
col = mix(st * hexlin('#b3aca4'), hexlin('#1f1b19') * np.ones((h, w, 1)), s)
A.put('pot', 520, 856, col, sn, rough=0.55 + 0.35 * s, metal=0.5 * (1 - s))
# roasted plantain: golden flesh, its fibres along the finger (the grain of Poly Haven's teak_veneer, CC0, softened), blackened where it lay on the wire
w, h = 240, 112
fl = Z(photo(TEXT / 'polyhaven2k/teak_veneer/teak_veneer_diff_2k.jpg')[900:1200, 200:1300], w, h)
fl = mix(fl, np.ones((h, w, 1)) * fl.mean((0, 1)), np.full((h, w), 0.45))
fl = fl / lum(fl).mean() * lum(hexlin('#cf9440')[None])[0]
fl = mix(fl, hexlin('#dba54e') * np.clip(detail(lum(fl), 12), 0.6, 1.5)[..., None], np.full((h, w), 0.45))
u = np.linspace(0, 1, w)[None]
mk = fbm(w, h, 34, 41) * 0.6 + fbm(w, h, 9, 42) * 0.4
# (the wire marks only here and there: it is turned and shifted all the while)
bars = np.clip(sum(np.exp(-((u + 0.05 * (fbm(w, h, 50, 49) - 0.5) - a) / t) ** 2) * step(fbm(w, h, 44, int(a * 100)), 0.5, 0.66) for a, t in ((0.2, 0.018), (0.43, 0.026), (0.71, 0.02))), 0, 1)
ends = np.exp(-((np.minimum(u, 1 - u)) / 0.05) ** 2)
brown = np.clip(step(mk, 0.45, 0.72) * 0.8 + 0.55 * bars + ends * 0.8, 0, 1)
black = np.clip(step(mk, 0.6, 0.74) * 0.8 + 0.6 * bars * step(mk, 0.40, 0.62) + ends * 0.5, 0, 0.92)
col = mix(mix(fl, hexlin('#7d4519') * detail(lum(fl), 8)[..., None], brown), hexlin('#1f1410') * np.ones((h, w, 1)), black)
A.put('plantain', 776, 600, col, slope(lum(fl) * 10 - 1.5 * black + 1.0 * mk, 0.9), rough=0.5 + 0.35 * black, occ=1 - 0.2 * black)


def ball(a, b, n=9):
    """an egg's triangles, a its half length, b its half width"""
    t, f = np.mgrid[0:n + 1, 0:n + 1]
    t, f = t / n * np.pi, f / n * 2 * np.pi
    p = np.stack([a * np.cos(t), b * np.sin(t) * np.cos(f), b * np.sin(t) * np.sin(f)], -1)
    q = np.concatenate([np.stack([p[:-1, :-1], p[1:, 1:], p[1:, :-1]], 2).reshape(-1, 3, 3), np.stack([p[:-1, :-1], p[:-1, 1:], p[1:, 1:]], 2).reshape(-1, 3, 3)])
    return np.concatenate([q, q[:, ::-1]])


# groundnuts, roasted in their skins, packed against a clear bag
w, h, ppm = 112, 112, 112 / 0.135
g = np.random.default_rng(8)
shapes, info = [], {}
for k in range(760):
    q = ball(g.uniform(0.0065, 0.0085), g.uniform(0.0042, 0.005)).reshape(-1, 3) @ turned(g).T + [g.uniform(0, 0.135), g.uniform(0, 0.010), g.uniform(0, 0.135)]
    shapes.append((q, k))
    info[k] = mix(hexlin('#8a4a2b'), hexlin('#c98d5a'), np.array(g.random() ** 1.5)) * g.uniform(0.8, 1.15) if g.random() > 0.2 else hexlin('#dcbd8c')
H, who = splat(w, h, ppm, shapes, -0.004)
H = ndi.median_filter(H, 3)
occ = hollow(H * ppm, 5, 0.9)
col = np.array([info.get(k, hexlin('#3a2216')) for k in who.reshape(-1)]).reshape(h, w, 3) * (0.3 + 0.7 * occ)[..., None] * (0.85 + 0.3 * fbm(w, h, 3, 43))[..., None]
crease = np.abs(fbm(w, h, 40, 44, 3) - 0.5)
sheen = np.exp(-(crease / 0.012) ** 2)
A.put('nuts', 776, 728, mix(col, np.ones(3) * 0.75, sheen * 0.35), slope(H * ppm * 0.6 + sheen * 2, 0.7), rough=0.3, occ=0.4 + 0.6 * occ)
# one lump's own face
w, h = 112, 112
gg = np.clip(Z(part(grain, 40, 620, 220, 220), w, h), 0.4, 2)
col = hexlin('#262322') * (gg * (0.7 + 0.6 * fbm(w, h, 20, 45)))[..., None]
col = mix(col, hexlin('#a09a92') * np.ones((h, w, 1)), step(fbm(w, h, 26, 46) + 0.25 * (fbm(w, h, 4, 47) - 0.5), 0.56, 0.78) * 0.75)
A.put('lump', 904, 728, col, slope(gg * 2 + fbm(w, h, 14, 48) * 8, 0.8), rough=0.9)
# sacking: woven plastic tape, dirty with charcoal, two blue stripes worn thin
w, h = 288, 288
fa, fn = Z(part(fabric, 0, 0, 400, 400), w, h), Z(part(fabric_n, 0, 0, 400, 400), w, h)
we = np.clip(detail(lum(fa), 12), 0.5, 1.7)
fold = fbm(w, h, 90, 51, 3) * 16 + fbm(w, h, 34, 52, 3) * 6
u, v = np.linspace(0, 1, w)[None], np.linspace(0, 1, h)[:, None]
col = np.ones((h, w, 1)) * hexlin('#cfc8b6') * we[..., None]
stripe = sum(np.exp(-((((u * 4) % 1) - a) / 0.03) ** 6) for a in (0.44, 0.56)) * np.ones((h, 1))
col = mix(col, hexlin('#3d6387') * we[..., None], stripe * 0.6 * step(fbm(w, h, 7, 53), 0.25, 0.5))
dirt = np.clip(0.15 + 0.6 * step(fbm(w, h, 60, 54), 0.42, 0.8) + 0.65 * np.exp(-v / 0.16) + 0.35 * np.exp(-(1 - v) / 0.1), 0, 0.9)
col = mix(col, hexlin('#3b3630') * we[..., None], dirt)
A.put('sack', 8, 728, col, slope(fold, 0.9) + fn * 0.8, rough=0.8, occ=hollow(fold, 12, 0.5))
# the fan: the straw hat's own weave, a bound edge, black where the fire caught it
w = h = 192
s = photo(PICS / 'weave.png')
s = Z(s, w, h)
y, x = np.mgrid[0:h, 0:w]
r = np.hypot(x - 95.5, y - 95.5) / 96
edge = step(r, 0.885, 0.91)
bind = 0.75 + 0.35 * np.cos(np.arctan2(y - 95.5, x - 95.5) * 46)
col = mix(s * hexlin('#d8c39c') / 0.6, hexlin('#a9824d') * bind[..., None], edge)
sc = step(np.hypot((x - 150) / 60, (y - 30) / 46) + 0.5 * (fbm(w, h, 16, 55) - 0.5), 1.05, 0.5)
col = mix(col * (0.75 + 0.4 * fbm(w, h, 50, 56))[..., None], hexlin('#2a1d14') * np.ones((h, w, 1)), sc * 0.8)
A.put('fan', 312, 728, col, slope(lum(s) * 9 * (1 - edge) + edge * (3 + bind * 2), 0.7), rough=0.75)
# wood of the fan's handle, the pot's knob, a stick
w, h = 192, 64
gg = np.clip(Z(part(grain, 0, 300, 800, 220), w, h), 0.5, 1.6)
A.put('stick', 312, 944, hexlin('#7a5c3b') * (gg * (0.7 + 0.5 * fbm(w, h, 30, 57)))[..., None], slope(gg * 2, 0.8), rough=0.7)
A.save()

# ================================================================================================ layer 1: popcorn
B = Layer(1)
F = '/System/Library/Fonts/'
metal = lin(np.asarray(Image.open(PICS / 'metal.png').convert('RGB')) / 255.0)
md = np.clip(detail(lum(metal), 40), 0.55, 1.6)
c, al, nn, o = baked('machine/body_near', 512, 512, 512)
d = md[200:712, 0:512]
c = c * (1 + (d - 1) * np.where(al > 0.5, 0.12, 0.5))[..., None]
fp = fbm(512, 512, 60, 61) * 0.6 + fbm(512, 512, 9, 62) * 0.4
c *= (1 - 0.22 * step(fp, 0.5, 0.75))[..., None]
B.put('machine', 8, 8, c, nn, rough=np.clip(o[..., 1] + 0.18 * (fp - 0.4) + 0.1 * (d - 1), 0.1, 1), metal=o[..., 2], occ=o[..., 0], alpha=al)


def painted(w, h, seed, worn=0.5, spot=(0, 0)):
    """sheet steel in the stand's paint: grey for the paint, its mask, where the steel shows, the relief"""
    q = Z(part(bare, spot[0], spot[1], 620, int(620 * h / w)), w, h)
    f = fbm(w, h, 80, seed)
    e = np.minimum.reduce([*np.mgrid[0:h, 0:w], w - 1 - np.mgrid[0:h, 0:w][1], h - 1 - np.mgrid[0:h, 0:w][0]])
    b = np.clip(q * step(f, 0.62 - 0.3 * worn, 0.9 - 0.3 * worn) + 0.8 * step(np.exp(-e / 5) + 0.6 * (fbm(w, h, 14, seed + 1) - 0.5), 0.62, 0.9) * worn, 0, 1)
    g = GREY * (0.88 + 0.24 * f) * np.clip(detail(Z(lum(part(green, spot[1], spot[0], 500, 500 * h // w)), w, h), 20), 0.75, 1.2)
    return g, b, slope(-b * 2 + fbm(w, h, 120, seed + 2) * 8, 0.8)


RUST = mix(hexlin('#6a3b22'), hexlin('#8d8a86'), np.array(0.35))


def board(w, h, seed, ink, under=None, worn=0.35, spot=(0, 0), colour='#f1e6c8'):
    g, b, nn = painted(w, h, seed, worn, spot)
    ink = ink * (1 - 0.75 * step(fbm(w, h, 10, seed + 5), 0.62, 0.8))
    col = np.repeat(g[..., None], 3, -1)
    a = (1 - b)
    if under is not None:
        col, a = mix(col, hexlin('#5f1410') * np.ones((h, w, 1)), under * (1 - ink)), a * (1 - 0.0 * under)
    col = mix(col, hexlin(colour) * (0.85 + 0.2 * fbm(w, h, 30, seed + 6))[..., None], ink)
    a = a * (1 - ink) * (1 - (0 if under is None else under))
    col = mix(col, RUST * np.ones((h, w, 1)), b)
    low = np.exp(-(1 - np.linspace(0, 1, h))[:, None] / 0.1) * fbm(w, h, 24, seed + 7)
    col = col * (1 - 0.45 * low)[..., None]
    return col, np.clip(a, 0, 1), nn, np.clip(0.38 + 0.4 * b + 0.2 * low, 0, 1), 0.5 * b


rock = F + 'Supplemental/Rockwell.ttc'
w, h = 472, 120
tx = words(w, h, [('POPCORN', rock, 2, 76, w / 2, h / 2 + 2)])
yy, xx = np.mgrid[0:h, 0:w]
e = np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx])
line = ((e > 7) & (e < 11)).astype(float)
sh = np.roll(tx, (3, 3), (0, 1))
col, a, nn, ro, me = board(w, h, 71, np.clip(tx + line, 0, 1), sh, 0.15)
B.put('sign', 536, 8, col, nn, rough=ro, metal=me, alpha=a)
w, h = 472, 376
tx = words(w, h, [('Fresh', F + 'Supplemental/Brush Script.ttf', 0, 92, w / 2 - 60, 92), ('POPCORN', rock, 2, 72, w / 2, 186), ('HOT & CRISPY', rock, 2, 34, w / 2, 262)])
yy, xx = np.mgrid[0:h, 0:w]
e = np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx])
line = ((e > 16) & (e < 21)).astype(float) + ((np.abs(yy - 296) < 2.5) & (np.abs(xx - w / 2) < 120)).astype(float)
col, a, nn, ro, me = board(w, h, 81, np.clip(tx + line, 0, 1), np.roll(tx, (3, 3), (0, 1)), 0.55, (200, 100))
B.put('front', 536, 144, col, nn, rough=ro, metal=me, alpha=a)
# popcorn, his cart's photograph
pc = photo(PICS / 'popcorn.png')



def closed(f, w, p):
    """a smooth noise `p` wider each side than `w`, made to close on itself round that width"""
    x = np.arange(f.shape[1])
    m = f[:, p:p + w]
    b = np.clip(np.abs(2 * (np.arange(w) + 0.5) / w - 1) * 2 - 1, 0, 1)
    b = b * b * (3 - 2 * b)
    m = m * (1 - b) + np.roll(m, w // 2, 1) * b
    return m[:, (x - p) % w]


def popped(w, h, ppm, seed, wrap=False):
    """popcorn heaped: every popped kernel a cluster of puffs, thrown in and read from above as the coals are; its colours out
    of the photograph (which is a small mirrored one: as a picture it turns to mush)"""
    g = np.random.default_rng(seed)
    px = pc.reshape(-1, 3)
    order = np.argsort(lum(px))
    pale, gold = px[order[int(len(px) * 0.55):int(len(px) * 0.97)]], px[order[int(len(px) * 0.12):int(len(px) * 0.35)]]
    W, D = w / ppm, h / ppm
    # (`wrap`: the picture closes on itself from side to side, for a bag; made with a margin and cut)
    p = 24 if wrap else 0
    w0, w = w, w + 2 * p
    shapes, info = [], {}
    for k in range(int(W * D / 0.019 ** 2 * 9)):
        at = np.array([g.uniform(0, W) if wrap else g.uniform(-.01, W + .01), g.uniform(0, 0.026), g.uniform(-.01, D + .01)])
        R, n, q = turned(g), int(g.integers(4, 7)), []
        for e in range(n):
            d = g.normal(size=3)
            d *= g.uniform(0.0045, 0.0078) / np.linalg.norm(d)
            q.append(ball(g.uniform(0.0042, 0.0066), g.uniform(0.0038, 0.0058), 6).reshape(-1, 3) @ turned(g).T + d)
        q = np.concatenate(q) @ R.T + at
        shapes += [(q + [x, 0, 0], k) for x in (p / ppm - W, p / ppm, p / ppm + W) if q[:, 0].max() + x > 0 and q[:, 0].min() + x < w / ppm] if wrap else [(q, k)]
        info[k] = (pale[g.integers(len(pale))], gold[g.integers(len(gold))], at[1], g.random())
    H, who = splat(w, h, ppm, shapes, -0.004)
    H = ndi.gaussian_filter(ndi.median_filter(H, 3), 0.5)
    hp = H * ppm
    occ = hollow(hp, 8, 1.1) * hollow(hp, 3, 0.7)
    f = fbm(w, h, 5, seed + 3)
    f = closed(f, w0, p) if wrap else f
    nn = slope(hp, 0.55)
    up = np.sqrt(np.clip(1 - (nn ** 2).sum(-1), 0, 1))
    flat = who.reshape(-1)
    light = np.array([info[k][0] if k >= 0 else gold[0] for k in flat]).reshape(h, w, 3)
    dark = np.array([info[k][1] if k >= 0 else gold[0] for k in flat]).reshape(h, w, 3)
    low = np.clip((np.array([info[k][2] if k >= 0 else 0 for k in flat]).reshape(h, w) + 0.008 - H) / 0.012, 0, 1)
    c = mix(light, dark, np.clip(0.16 * step(1 - occ, 0.3, 0.9) + 0.10 * low + 0.45 * step(f, 0.66, 0.85), 0, 1))
    # (a gap shows more popcorn in shade: cream, warm as it goes dark, never a hole)
    sh = (0.66 + 0.34 * occ) * (0.72 + 0.28 * up)
    c = c * np.stack([sh ** 0.8, sh, sh ** 1.5], -1)
    cut = slice(p, p + w0)
    return c[:, cut], nn[:, cut], occ[:, cut], np.clip((H - np.percentile(H, 2)) / np.ptp(np.percentile(H, [2, 99])), 0, 1)[:, cut]


w, h = 320, 240
col, nn, oc, ht = popped(w, h, 320 / 0.42, 105)
B.put('popcorn', 8, 536, col, nn, rough=0.75, occ=0.65 + 0.35 * oc, height=ht)
# the same in a clear bag: creases of light run from the knot down
w, h = 176, 240
col, nn, oc, ht = popped(w, h, 176 / 0.155, 106, True)
u, v = np.meshgrid(np.arange(w) / w, np.linspace(0, 1, h))
wav = closed(fbm(w, h, 46, 91, 3), w, 0) + 0.3 * np.sin(u * 8 * np.pi + 5 * closed(fbm(w, h, 60, 92), w, 0))
cr = np.exp(-(np.abs(wav - np.median(wav)) / 0.030) ** 2) + np.exp(-v / 0.12) * (0.5 + 0.5 * np.cos(u * 2 * np.pi * 22)) * 0.6
cr = np.clip(cr, 0, 1)
B.put('bagged', 344, 536, mix(col * 0.95, np.ones(3) * 0.86, cr * 0.32 + 0.03), nn * 0.7 + slope(wav * 12 + cr * 2, 0.5), rough=0.16 + 0.1 * fbm(w, h, 20, 93), occ=0.7 + 0.3 * oc)
# pine: one clean board of the scan, in the colour of his bofrot seller's box
w, h = 472, 160
pk, pkn = scan('Planks023A', 'Color'), scan('Planks023A', 'NormalGL', False)[..., :2] * 2 - 1
gg = np.clip(Z(part(detail(lum(pk), 40), 350, 606, 660, 150), w, h), 0.5, 1.6)
tone = np.clip(0.5 + 1.1 * (1 - gg) + 0.5 * (fbm(w, h, 90, 94) - 0.5), 0, 1)
col = mix(hexlin('#dcbf90'), hexlin('#b98a52'), tone) * (gg ** 0.7)[..., None]
col = mix(col, hexlin('#7b6246') * np.ones((h, w, 1)), step(fbm(w, h, 70, 95), 0.6, 0.95) * 0.22)
B.put('pine', 536, 536, col, Z(part(pkn, 350, 606, 660, 150), w, h) * 0.8, rough=0.66)
w, h = 224, 224
g, b, nn = painted(w, h, 101, 0.6, (360, 300))
B.put('paint', 536, 712, mix(np.repeat(g[..., None], 3, -1), RUST * np.ones((h, w, 1)), b), nn, rough=0.4 + 0.4 * b, metal=0.5 * b, alpha=1 - b)
# the cart's wheel, his photograph of it: tyre, rim, spokes
wh = lin(np.asarray(Image.open(PICS / 'wheel.png').convert('RGB')) / 255.0)
col = Z(wh, 232, 232)
col = mix(col, hexlin('#7a5a38') * np.ones((232, 232, 1)), 0.35 * step(fbm(232, 232, 40, 103), 0.45, 0.8))
# (between its spokes the cabinet's paint in shadow: far off the wheel is a flat disc)
gap = ndi.gaussian_filter((Z(wh, 232, 232).min(-1) > 0.55).astype(float), 0.8)
col = mix(col, np.full(3, GREY * 0.45), gap)
B.put('wheel', 776, 712, col, slope(ndi.gaussian_filter(lum(col), 1) * 4, 0.7), rough=0.6, alpha=gap)
w, h = 256, 224
d = Z(part(metal, 40, 300, 440, 385), w, h)
B.put('steel', 8, 792, d / lum(d).mean() * 0.5, slope(np.clip(Z(part(md, 40, 300, 440, 385), w, h), 0.6, 1.5) * 0.5, 0.8), rough=0.42 + 0.2 * fbm(w, h, 60, 104), metal=0.85)
B.save()

# ================================================================================================ layer 2: drinks
C = Layer(2)
# the juice machine's (pieces.py `dispenser`): 22 Dec 2026, in place of one 512 px bake of all of it, a blur at arm's length
SUPP = '/System/Library/Fonts/Supplemental/'
yx = lambda w, h: np.mgrid[0:h, 0:w].astype(float) + 0.5


def rbox(w, h, x0, y0, x1, y1, r):
    """how far inside a rounded box each pixel lies (px; less than 0 outside)"""
    y, x = yx(w, h)
    dx, dy = np.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r
    return r - (np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0))


# steel brushed along u: fine lines, a third of a millimetre each (laid on 9 cm a turn, there and back), and no mark that would be seen twice
w, h = 248, 248
lines = lambda n, sd: np.asarray(Image.fromarray(np.random.default_rng(sd).normal(size=(h, n)).astype(np.float32)).resize((w, h), Image.BICUBIC)).astype(np.float64)
br = 0.55 * lines(4, 113) + 0.50 * lines(10, 114) + 0.45 * lines(36, 115)
br = np.clip((br - ndi.gaussian_filter1d(br, 5, axis=0, mode='reflect')) / br.std(), -2.2, 2.2)
STEEL = np.array([0.365, 0.372, 0.385])
C.put('jd-steel', 136, 760, STEEL * (1 + 0.045 * br)[..., None], slope(br * 0.10, 0.5), rough=np.clip(0.31 + 0.030 * br, 0.12, 0.6), metal=1.0)

# the drip tray's grating: a steel plate of slots over a dark tray, a few drops dried on it
w, h = 152, 166
d = np.full((h, w), -9.0)
for r in range(2):
    for k in range(8):
        x = 11 + k * (w - 22) / 8 + (w - 22) / 16
        d = np.maximum(d, rbox(w, h, x - 4.6, 12 + r * 74, x + 4.6, 12 + r * 74 + 67, 4.6))
hole, lip = step(d, -0.5, 0.7), np.exp(-((d + 1.1) / 1.0) ** 2)
g = STEEL * (0.95 + 0.10 * fbm(w, h, 60, 116) + 0.05 * lines(6, 117)[:h, :w])[..., None]
dr, rnd = np.zeros((h, w)), np.random.default_rng(118)
for _ in range(16):
    q = rnd.uniform(1.0, 3.4) - np.hypot(yx(w, h)[1] - rnd.uniform(10, w - 10), yx(w, h)[0] - rnd.normal(h * 0.62, 26))
    dr = np.maximum(dr, step(q, -0.6, 0.6) * (0.35 + 0.65 * np.exp(-np.maximum(q, 0) / 0.8)) * rnd.uniform(0.3, 0.9))
dr *= 1 - hole
g = mix(g, hexlin('#6d1522') * np.ones((h, w, 1)), 0.55 * dr)
C.put('jd-grille', 360, 344, mix(g, np.full(3, 0.006), hole), slope(np.clip(d, -2, 1.5) * -1.0, 0.8), rough=0.34 + 0.35 * hole + 0.15 * dr, metal=(1 - hole) * (1 - 0.6 * dr), occ=np.clip(1 - 0.85 * hole + 0.1 * lip, 0, 1))

# louvres pressed out of the side's sheet
w, h = 168, 136
d, up = np.full((h, w), -9.0), np.zeros((h, w))
for k in range(8):
    y0 = 9 + k * 15.4
    d = np.maximum(d, rbox(w, h, 8, y0, w - 8, y0 + 4.4, 2.2))
    q = rbox(w, h, 5, y0 - 7.5, w - 5, y0 + 3, 4)
    up = np.maximum(up, step(q, 0, 2.5) * step(yx(w, h)[0], y0 - 8, y0 + 2))
hole = step(d, -0.4, 0.8)
C.put('jd-vent', 400, 760, mix(hexlin('#24272b') * np.ones((h, w, 1)) * (0.96 + 0.08 * fbm(w, h, 40, 119))[..., None], np.full(3, 0.002), hole), slope(up * 3.2 - 2 * hole, 0.8), rough=0.48 + 0.3 * hole, occ=1 - 0.8 * hole)

# its two switches in one bezel, cold and stir
w, h = 56, 44
c, z, rg = hexlin('#0d0e10') * np.ones((h, w, 1)), np.zeros((h, w)), np.full((h, w), 0.42)
for x0, cc in ((4, '#a3180f'), (30, '#12713a')):
    q = rbox(w, h, x0, 5, x0 + 22, 39, 2)
    on = step(q, 0, 1)
    c = mix(c, hexlin(cc) * np.ones((h, w, 1)) * (0.75 + 0.5 * step(yx(w, h)[0], 21, 24))[..., None], on)
    z += on * (1.4 + np.abs(yx(w, h)[0] - 22) * 0.12)
    ink = words(w, h, [('I', SUPP + 'Arial Bold.ttf', 0, 9, x0 + 11, 13), ('O', SUPP + 'Arial Bold.ttf', 0, 9, x0 + 11, 32)])
    c, rg = mix(c, np.full(3, 0.75), ink * 0.9), np.where(on > 0.5, 0.26, rg)
C.put('jd-switch', 136, 456, c, slope(z, 0.8), rough=rg)

# what it is run on: a silver label, its small print
w, h = 104, 64
c = np.ones((h, w, 1)) * STEEL * 0.95
ink = words(w, h, [('JUICE DISPENSER', SUPP + 'Arial Bold.ttf', 0, 9, w / 2, 11), ('3 x 18 L    R134a    220-240 V    50 Hz', SUPP + 'Arial.ttf', 0, 5, w / 2, 25), ('570 W    2.9 A    IP X1    No. 0417-226', SUPP + 'Arial.ttf', 0, 5, w / 2, 34),
                   ('Keep the vents clear. Clean the bowls daily.', SUPP + 'Arial.ttf', 0, 4.4, w / 2, 45), ('Unplug before cleaning.', SUPP + 'Arial.ttf', 0, 4.4, w / 2, 53)])
fr = np.exp(-((rbox(w, h, 0, 0, w, h, 4) - 3) / 0.7) ** 2)
C.put('jd-plate', 8, 456, mix(c, np.full(3, 0.02), np.clip(ink * 0.9 + fr * 0.8, 0, 1)), None, rough=0.42, metal=0.9 * (1 - ink))

# and what is in it: a sticker, printed, its film worn at the corners
w, h = 336, 96
y, x = yx(w, h)
c = mix(hexlin('#0a3f86') * np.ones((h, w, 1)), hexlin('#1b9ad6') * np.ones((h, w, 1)), np.clip(x / w * 0.8 + (1 - y / h) * 0.35, 0, 1))
c = mix(c, hexlin('#c9251d') * np.ones((h, w, 1)), step(y - 0.02 * x, 61, 62.5))
c = mix(c, np.full(3, 0.9), np.exp(-((y - 0.02 * x - 60.5) / 1.3) ** 2))
big = [('ICE COLD JUICE', SUPP + 'DIN Condensed Bold.ttf', 0, 62, w / 2 + 2, 35)]
sh = ndi.shift(words(w, h, big), (2, 2), order=1)
c = mix(mix(c, hexlin('#052a5c') * np.ones((h, w, 1)), sh * 0.85), np.array([0.93, 0.95, 0.97]), words(w, h, big))
c = mix(c, np.array([0.95, 0.93, 0.86]), words(w, h, [('SOBOLO     PINEAPPLE     TIGER NUT     GINGER', SUPP + 'DIN Condensed Bold.ttf', 0, 23, w / 2, 82)]))
q = rbox(w, h, 0.5, 0.5, w - 0.5, h - 0.5, 9)
tear = fbm(w, h, 9, 120, 3) * 7
on = step(q, 0, 1) * step(np.minimum(np.hypot(x - w - 3, y - h - 2) - 19, np.hypot(x + 4, y - 1) - 13) - tear, -0.5, 0.7)
C.put('jd-sticker', 8, 344, mix(STEEL * np.ones((h, w, 1)), c * (0.95 + 0.07 * fbm(w, h, 60, 121))[..., None], on), slope(on * 1.2, 0.7), rough=0.34 - 0.06 * on, metal=1 - on)

# pine boards at their own size (Poly Haven raw_plank_wall, CC0: 1,024 px a metre): the glass case's
RAW = TEXT / 'polyhaven2k/raw_plank_wall'
rc, rn, ra = photo(RAW / 'raw_plank_wall_diff_2k.jpg'), photo(RAW / 'raw_plank_wall_nor_gl_2k.jpg', False)[..., :2] * 2 - 1, photo(RAW / 'raw_plank_wall_arm_2k.jpg', False)
for k, (x0, y0, ht, h, y) in enumerate(((700, 268, 92, 80, 8), (694, 380, 98, 84, 104), (1090, 828, 92, 80, 204))):
    cut = lambda a: size(a[y0:y0 + ht, x0:x0 + 590], 504, h)
    C.put(f'pine{k}', 8, y, np.clip(cut(rc) * 1.12, 0, 1), cut(rn) * 0.9, rough=np.clip(cut(ra)[..., 1] * 0.9, 0.35, 0.9), occ=cut(ra)[..., 0])
# (its posts: two strips of a clean board, 3 cm each)
cut = lambda a: a[1402:1430, 1006:1510]
C.put('pine3', 8, 300, np.clip(cut(rc) * 1.12, 0, 1), cut(rn) * 0.9, rough=np.clip(cut(ra)[..., 1] * 0.9, 0.35, 0.9), occ=cut(ra)[..., 0])
pl = scan('Plastic010', 'Color')
pln = scan('Plastic010', 'NormalGL', False)[..., :2] * 2 - 1
scr = step(chips[..., 1] / np.maximum(chips[..., 0], 1e-4), 0.10, 0.45)


def plastic(w, h, seed, low=0.5):
    """a chest's hard plastic: the scan's grain, scuffs, earth low down (v down)"""
    g = np.clip(detail(Z(lum(part(pl, 0, 0, 1024, min(1024, 1024 * h // w))), w, h), 20), 0.85, 1.15)
    sc = Z(part(scr, 100, 100, 700, min(900, 700 * h // w)), w, h) * step(fbm(w, h, 60, seed), 0.5, 0.7)
    v = np.linspace(0, 1, h)[:, None]
    di = np.clip(low * np.exp(-(1 - v) / 0.22) * (0.4 + 0.9 * fbm(w, h, 26, seed + 1)) + 0.22 * step(fbm(w, h, 50, seed + 2), 0.5, 0.8), 0, 0.8)
    return g, sc, di


w, h = 1008, 208
g, sc, di = plastic(w, h, 121, 0.75)
gr = GREY * g * (0.94 + 0.12 * fbm(w, h, 160, 122))
yy, xx = np.mgrid[0:h, 0:w]
rib = sum(np.exp(-((yy / h - a) / 0.018) ** 2) for a in (0.16, 0.84)) * 3 + step(np.abs(yy / h - 0.5), 0.27, 0.255) * 2.2
col = mix(np.repeat(gr[..., None], 3, -1), np.ones(3) * 0.42, sc * 0.35)
col = mix(col, hexlin('#6f6353') * np.ones((h, w, 1)), di * 0.6)
C.put('chest', 8, 536, col, slope(rib + sc * 0.6, 0.8) + Z(part(pln, 0, 0, 1024, 212), w, h) * 0.5, rough=0.45 + 0.3 * di, alpha=(1 - sc * 0.35) * (1 - di * 0.6))
w, h = 472, 304
g, sc, di = plastic(w, h, 131, 0.0)
yy, xx = np.mgrid[0:h, 0:w]
e = np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx]).astype(float)
col = hexlin('#dcdad2') * (g * (0.92 + 0.12 * fbm(w, h, 90, 132)))[..., None]
col = mix(col, hexlin('#8a7a66') * np.ones((h, w, 1)), np.clip(di * 1.1 + sc * 0.3 + 0.35 * np.exp(-np.abs(e - 34) / 2.5), 0, 0.8))
C.put('lid', 536, 8, col, slope(step(e, 30, 38) * -3 + sc * 0.5, 0.8) + Z(part(pln, 0, 0, 1024, 660), w, h) * 0.5, rough=0.48 + 0.2 * di)
# the drinks board: plywood painted by hand
w, h = 472, 176
mk = F + 'MarkerFelt.ttc'
tw = words(w, h, [('ICE COLD', mk, 1, 62, w * 0.5, 46)])
tr = words(w, h, [('SOBOLO', mk, 1, 46, w * 0.26, 108), ('PINEAPPLE', mk, 1, 46, w * 0.71, 108)])
tb = words(w, h, [('GINGER', mk, 1, 42, w * 0.26, 150), ('WATER', mk, 1, 42, w * 0.71, 150)])
gg = np.clip(Z(part(grain, 0, 0, 1024, 382), w, h), 0.6, 1.5)
base = hexlin('#e9e2cf') * (np.clip(0.55 + 0.45 * gg, 0.85, 1.08) * (0.9 + 0.15 * fbm(w, h, 70, 141)))[..., None]
wear = step(fbm(w, h, 26, 142) + 0.3 * (gg - 1), 0.66, 0.8)
for t, cc in ((tw, '#1d4f91'), (tr, '#a3221c'), (tb, '#1f5f37')):
    br = t * (0.82 + 0.3 * fbm(w, h, 8, 143))
    base = mix(base, hexlin(cc) * np.ones((h, w, 1)), np.clip(br, 0, 0.97))
base = mix(base, hexlin('#9c7c55') * gg[..., None], wear * 0.85)
C.put('board', 536, 344, base, slope(gg * 2 - wear, 0.8), rough=0.62)
# a sleeve of cups: one rim on the next
w, h = 112, 256
v = np.arange(h)[:, None] * np.ones((1, w))
s = (v % 14) / 14
rimm = np.exp(-((s - 0.18) / 0.13) ** 2)
sh = 0.62 + 0.38 * step(np.abs(s - 0.62), 0.40, 0.05)
col = np.ones((h, w, 1)) * hexlin('#eceae4') * (np.clip(sh + 0.25 * rimm, 0, 1) * (0.95 + 0.06 * fbm(w, h, 20, 151)))[..., None]
C.put('cups', 8, 760, col, slope(rimm * 3, 0.9), rough=0.42, occ=np.clip(sh + 0.2, 0, 1))
# a fried mackerel (fish.py: the Fish Kit's through his remesher), near and in the middle distance
for n, x, s in (('near', 600, 256), ('mid', 880, 128)):
    c, _, nn, o = baked(f'fish_{n}', s, s, s)
    C.put(f'fish-{n}', x, 760, c, nn, rough=o[..., 1], occ=o[..., 0])
C.save()
(SRC / 'rects.json').write_text(json.dumps({k: [q.k, *map(float, v)] for q in (A, B, C) for k, v in q.rect.items()}))
