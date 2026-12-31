"""What the mall's shops sell, 28 Dec 2026 (Kobina: "you know we have products in our assets right?"): the city's own stock, one pack.

  uv run --no-project --with numpy --with pillow python tools/mall/goods.py [--sheet out.jpg]

From: the kiosks' stock table and its printed labels (tools/trade/shops/stock.py, labels.py), the drinks' outlines and labels (tools/trade/bottles), the market's
fruit (tools/trade/market), the shops' shoes and clothes (tools/trade/shops), and the laptop and the phone as Kobina's remesher left them
(pipeline/cache/mall/goods; docs/worklog/mall-session.md says how).
Out: public/textures/mall_goods.bin, mall_goods.ktx2 (4096), mall_goods_small.ktx2 (2048: Low, Medium), src/mall/goods.json (names, departments, sizes).

mall_goods.bin, little-endian: 'MGD1', u32 items, u32 meshes; an item is 16 texels of f32x4 (src/mall/goodsMaterial.ts reads them): 0 where its label lies (u, v from the
top, width, height), 1 where its picture from the front lies, 2 width, height, depth, how far one stands from the next, 3 roughness, metal, how it is made (KIND),
whether its lid is bare metal; 4 to 13 its outline (radius, height, normal out, normal up). Then a mesh, near and then far: u32 vertices, indices, positions f32x3, normals i8x4 (the
last: FINISH), uvs f32x2, tints u8x4 (the last: 1 takes its copy's colour), indices u32. three's axes, a thing's face to -z."""
import importlib.util
import json
import math
import random
import re
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
for p in ('trade', 'trade/shops', 'trade/bottles'):
    sys.path.insert(0, str(ROOT / 'tools' / p))
import drinks as dr  # noqa: E402
import stock  # noqa: E402
from common import read  # noqa: E402

TRADE, OWN = ROOT / 'pipeline/cache/trade', ROOT / 'pipeline/cache/mall/goods'
SIDE, PAD = 4096, 6
TIN, BOTTLE, BOX, POUCH, ROLL, LYING, CAN = range(7)     # KIND (a can: a bottle's outline, stacked as tins are)
MATT, GLOSS, METAL, SCREEN, CHROME = range(5)                    # FINISH
ROUND = {'tin', 'drum', 'jar', 'oil', 'can', 'bottle'}
ROUGH = {'tin': .38, 'drum': .4, 'jar': .25, 'oil': .2, 'can': .3, 'bottle': .28, 'box': .5, 'pouch': .33, 'flatpouch': .33, 'window': .35, 'roll': .4, 'flat': .35, 'hair': .35}
# the departments, as the aisles are named (src/mall/boards.ts), then the chillers, the freezers, the bottle shop, what hangs in a phone shop, its boxes, the drinks fridge
DEPT = [['rice', 'oil'], ['tins'], ['breakfast'], ['snacks'], ['drinks'], ['bath'], ['wash'], ['baking'], ['chill'], ['frozen'], ['spirits'], ['hang'], ['boxed'], ['phonebox'],
        ['toys'], ['makeup'], ['medicine'], ['hair'], ['books'], ['scent'], ['shoebox'], ['spines'], ['leaf'], ['lash']]
IN = {'paste-small': 'tins', 'paste-big': 'tins', 'milk-tin': 'tins breakfast', 'sardine': 'tins', 'mackerel': 'tins', 'corned': 'tins', 'drum': 'breakfast baking', 'tub': 'chill breakfast', 
      'soy': 'baking', 'cereal': 'breakfast', 'oats': 'breakfast', 'sugar': 'baking breakfast', 'tea': 'breakfast',
      'spaghetti': 'rice', 'biscuits': 'snacks', 'chips': 'snacks', 'milk-pouch': 'breakfast baking', 'tall-can': 'snacks', 'tissue': 'wash', 'soap': 'wash bath',
      'washing': 'wash', 'matches': 'wash', 'toothpaste': 'bath', 'cream-tub': 'bath', 'lotion': 'bath', 'shampoo': 'bath', 'relaxer': 'bath', 'spray': 'bath', 'gel': 'bath', 'soap-bar': 'bath', 'perfume': 'bath',
      'case': 'hang', 'charger': 'hang', 'cable': 'hang', 'earphones': 'hang', 'guard': 'hang', 'power': 'boxed hang', 'headset': 'boxed', 'phone-box': 'phonebox'}
DRINK = {'kola-can': 'drinks', 'malt-can': 'drinks', 'lager-can': 'spirits drinks', 'energy-can': 'drinks', 'water-500': 'drinks chill', 'water-1500': 'drinks', 'citro-500': 'drinks chill', 'kola-500': 'drinks', 'sika-330': 'drinks chill',
         'sobolo': 'drinks chill', 'ginger': 'chill', 'brukina': 'chill', 'yoghurt': 'chill', 'malt-glass': 'drinks', 'kola-glass': 'drinks', 'chale-lager': 'spirits', 'osu-stout': 'spirits', 'labadi-gold': 'spirits',
         'harmattan-cider': 'spirits', 'hb-bitters': 'spirits', 'hb-silver': 'spirits', 'hb-gin': 'spirits', 'hb-whisky': 'spirits', 'hb-tonic': 'spirits', 'hb-schnapps': 'spirits', 'hb-cream': 'spirits', 'hb-ginger': 'spirits', 'hb-lime': 'spirits', 'hb-cocoa': 'spirits', 'shito': 'baking oil',
         # (Kobina, 28 Dec 2026: "always look for options that can be reused": the rest of the bottles drawn for the bars and the kitchens, in place of plainer ones)
         'ketchup': 'baking', 'mayo': 'baking', 'hot-sauce': 'baking', 'veg-oil': 'oil', 'veg-oil-500': 'oil', 'palm-oil': 'oil', 'palm-oil-500': 'oil baking', 'citro-glass': 'drinks', 'lemon-glass': 'drinks', 'pineapple': 'chill', 'tigernut': 'chill',
         'asaana': 'chill', 'lamugin': 'chill', 'hb-flask': 'spirits', 'hb-bitters-375': 'spirits', 'hb-silver-200': 'spirits', 'hb-gin-pet': 'spirits', 'palm-wine': 'spirits', 'akpeteshie': 'spirits'}
R, G, B, Y, W, O, T, C, LB = stock.R, stock.G, stock.B, stock.Y, stock.W, stock.O, stock.T, stock.C, stock.LB
FROZEN = [('fish-fingers', 'Osuwa', 'fish fingers', (B, W, O), (.21, .045, .15)), ('chicken', 'Zongolo', 'chicken wings', (Y, R, W), (.24, .06, .19)), ('yam-chips', 'Tantriba', 'yam chips', (G, Y, W), (.24, .05, .19)),
          ('meat-pies', 'Bremfa', 'meat pies', (R, C, W), (.22, .055, .16)), ('ice-cream', 'Nsroma', 'vanilla ice', (LB, W, R), (.19, .1, .13)), ('mixed-veg', 'Adomila', 'mixed veg', (T, W, Y), (.23, .045, .17))]
lin = lambda c: np.where(np.asarray(c) <= .04045, np.asarray(c) / 12.92, ((np.asarray(c) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(np.asarray(c) <= .0031308, np.asarray(c) * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
rgb = lambda h: [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
cells, items = {}, []


def cell(name, im):
    """a picture on the sheet"""
    cells[name] = im.convert('RGB')
    return name


def outline(q, H, n):
    """a dense outline (r, z) as `n` points, more where it bends, the last on the axis"""
    d = np.hypot(*np.diff(q, axis=0).T)
    t = np.gradient(q, axis=0)
    nn = np.stack([t[:, 1], -t[:, 0]], 1) / np.maximum(np.hypot(*t.T), 1e-9)[:, None]
    turn = np.arccos(np.clip((nn[1:] * nn[:-1]).sum(1), -1, 1))
    s = np.concatenate([[0], np.cumsum(d / d.sum() + 2.2 * turn / max(turn.sum(), 1e-9) + 1e-9)])
    at = np.linspace(0, s[-1], n - 1)
    f = lambda c: np.interp(at, s, c)
    m = np.stack([f(nn[:, 0]), f(nn[:, 1])], 1)
    m /= np.maximum(np.hypot(*m.T), 1e-9)[:, None]
    e = np.column_stack([f(q[:, 0]), f(q[:, 1]), m])
    return np.vstack([e, [0, H, 0, 1]])


def seen(im, rings, h, w):
    """a round thing from straight in front, its sides turned away darker, on the dark of a shelf"""
    W_, H_ = 80, max(24, min(260, round(80 * h / w)))
    a = np.asarray(im.convert('RGB'), float) / 255
    z = (np.arange(H_)[::-1] + .5) / H_ * h
    r = np.interp(z, rings[:-1, 1], rings[:-1, 0])
    x = ((np.arange(W_) + .5) / W_ - .5) * w
    k = x[None] / np.maximum(r[:, None], 1e-6)
    u = .5 + np.arcsin(np.clip(k, -1, 1)) / (2 * math.pi)
    px = a[np.clip(((1 - z / h) * a.shape[0]).astype(int), 0, a.shape[0] - 1)[:, None], np.clip((u * a.shape[1]).astype(int), 0, a.shape[1] - 1)]
    px = px * (.55 + .45 * np.sqrt(np.clip(1 - k * k, 0, 1)))[..., None]
    px[np.abs(k) > 1] = .1
    return Image.fromarray((px * 255).astype(np.uint8))


def item(id_, brand, what, size, kind, im, rough, metal, depts, rings=None, lid=0):
    w, h, d = size
    pic = im.resize((max(24, round(im.width * .6)), max(24, round(im.height * .6))), Image.LANCZOS) if kind != LYING else im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    cell(id_, pic)
    if rings is not None:
        cell(id_ + ':far', seen(im, rings, h, w))
    gap = .004 if kind in (BOX, LYING, ROLL) else .007
    items.append(dict(id=id_, brand=brand, what=what, w=round(w, 4), h=round(h, 4), d=round(d, 4), pitch=round(w + gap, 4), kind=kind, depts=depts, rough=rough, metal=metal, rings=rings, lid=lid))


def depts(names):
    return [i for i, d in enumerate(DEPT) if set(d) & set(names.split())]


SHAPES = np.load(TRADE / 'shops/src/shapes.npz')
for fam in (stock.PROVISIONS, stock.COSMETICS, stock.PHONES):
    for pid, shape, size, style, _, variants in fam:
        if pid not in IN:
            continue
        w, h, d = size
        rings, kind = None, BOX
        if style in ROUND or shape in ('tin', 'can', 'lidtub'):
            kind = TIN if shape in ('tin', 'can', 'lidtub') else BOTTLE
            if kind == TIN:
                r = w / 2
                rings = np.array([[r, 0, 1, 0], [r, h * (.68 if shape == 'lidtub' else .955), 1, 0], [r * (1.0 if shape == 'lidtub' else .95), h, .6, .8], [0, h, 0, 1]], float)
            else:
                P = SHAPES['p' + shape[5:]]
                P = (P - P.min(0)) / np.ptp(P, 0) * [w, d, h] - [w / 2, d / 2, 0]
                z = np.linspace(0, h, 90)
                r = np.array([np.abs(P[np.abs(P[:, 2] - q) < h / 45, 0]).max(initial=0) for q in z])
                ok = r > 0
                r = np.interp(z, z[ok], r[ok])
                # (a cap wider than the neck under it stands straight down from its edge: between the two there is no point to say so)
                upper = np.flatnonzero(z > h * .55)
                neck = upper[np.argmin(np.where(z[upper] < h * .97, r[upper], 9))]
                if r[neck + 1:].max(initial=0) > r[neck] * 1.12:
                    r[neck + 1:-1] = r[neck + 1:].max()
                rings = outline(np.stack([r, z], 1), h, 10)
        elif style in ('pouch', 'flatpouch') or (style == 'window' and shape != 'roll4'):
            kind = POUCH
        elif style == 'roll':
            kind = ROLL
        elif shape == 'roll4':
            kind = POUCH
        for k, (brand, what, _) in enumerate(variants):
            im = Image.open(TRADE / f'shops/src/labels/{pid}_{k}.png').convert('RGB')
            if pid == 'tub':                             # (a plastic pot printed to its rim, its lid in the brand's own colour: the label's picture leaves both white)
                a = np.asarray(im).copy()
                top = next(y for y in range(a.shape[0]) if np.ptp(a[y].astype(int), axis=1).mean() > 60)
                body, lid_ = np.median(a[top + 6:top + 14].reshape(-1, 3), axis=0), {0: (22, 118, 58), 1: (232, 122, 34)}[k]
                a[:top + 4] = body
                a[int(top * .42):int(top * .5)] = (250, 248, 240)
                a[:int(top * .42)] = lid_
                im = Image.fromarray(a.astype(np.uint8))
            item(f'{pid}-{k}', brand, what, size, kind, im, ROUGH.get(style, .45), 0, depts(IN[pid]), rings, int(kind == TIN and style in ('tin', 'drum') and pid != 'tub'))

FONT = lambda s, bold=True: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf', s)
# African Star's own phone in its box: the phone from the front, the logo over it
SVG = (OWN / 'african-star-logo.svg').read_text()
RINGS = [np.array(re.findall(r'([\d.]+) ([\d.]+)', ring), float) for ring in re.search(r' d="([^"]+)"', SVG).group(1).split('Z') if ring.strip()]
for k, (paper, ink, what) in enumerate((((246, 246, 244), (13, 28, 36), 'Star One'), ((16, 34, 44), (236, 240, 242), 'Star One 256'))):
    im = Image.new('RGB', (600, 1060), paper)
    g = ImageDraw.Draw(im)
    for ring in RINGS:
        g.polygon([(300 + (x - 512) * .17, 118 + (y - 512) * .17) for x, y in ring], fill=ink)
    g.text((300, 236), 'African Star', font=FONT(58), fill=ink, anchor='mm')
    face = Image.open(OWN / 'phone-screen.png').convert('RGB').transpose(Image.FLIP_TOP_BOTTOM).resize((282, 614), Image.LANCZOS)
    g.rounded_rectangle([146, 296, 454, 936], 40, fill=(70, 122, 150))
    m_ = Image.new('L', face.size, 0)
    ImageDraw.Draw(m_).rounded_rectangle([0, 0, 281, 613], 30, fill=255)
    im.paste(face, (159, 309), m_)
    g.text((300, 994), what, font=FONT(40, False), fill=ink, anchor='mm')
    item(f'star-one-{k}', 'African Star', what, (.09, .158, .045), BOX, im.resize((300, 530), Image.LANCZOS), .4, 0, depts('phonebox'))

# (by its path: the bottles have a labels.py too)
spec = importlib.util.spec_from_file_location('shop_labels', ROOT / 'tools/trade/shops/labels.py')
shop_labels = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shop_labels)
# (the noodles stand on their edge, face out: their shop label is the thin side of a packet lying down)
for i, (brand, what, c) in enumerate(next(p for p in stock.PROVISIONS if p[0] == 'noodles')[5]):
    item(f'noodles-{i}', brand, what, (.118, .095, .032), POUCH, shop_labels.make('noodles', (.118, .032, .095), 'box', brand, what, c, 60 + i * 7), ROUGH['pouch'], 0, depts('rice snacks'))
for i, (pid, brand, what, c, size) in enumerate(FROZEN):
    w, h, d = size
    im = shop_labels.make(pid, (w, d, h), 'box', brand, what, c, 90 + i * 7)
    item(pid, brand, what, size, LYING, im, .35, 0, depts('frozen'))

INK = json.loads((TRADE / 'bottles/labels.json').read_text())
SHEETS = [Image.open(TRADE / f'bottles/layer{k}_albedo.png').convert('RGBA') for k in range(4)]
LATER = list(DRINK)[list(DRINK).index('ketchup'):]
for id_, where in DRINK.items():
    q = dr.D[id_]
    line = dr.outline(q['shape'])
    # (its outside only, from the foot up: the punt under it is not seen)
    foot = int(np.argmin(line[:, 1] + 100 * (line[:, 0] < line[:, 0].max() * .55)))
    line = line[foot:]
    H = q['H']
    cap = q['cap']
    if cap:
        zs = np.linspace(0, max(H, cap[4]), 160)
        o = np.argsort(line[:, 1], kind='stable')
        r = np.interp(zs, line[o, 1], line[o, 0])
        r = np.where((zs >= cap[3]) & (zs <= cap[4]), np.maximum(r, cap[2]), r)
        H = zs[-1]
        line = np.stack([r, zs], 1)
    R_ = line[:, 0].max()
    k = .9 if id_ in LATER else 1.7                     # pixels a mm (near by they are the real bottles, not this picture)
    WW, HH = round(2 * math.pi * R_ * k), round(H * k)
    glass, (light, cloud, gives) = np.array(q['glass']), q['what']
    body = (1 - cloud) * .5 * glass * np.array(light) + cloud * .55 * glass * np.minimum(np.array(gives), 1)
    if min(light) > .9 and min(glass) > .9:
        body = np.array([.40, .48, .52])
    top = glass * (.34 if min(glass) > .9 else .5)
    # (coloured glass on a shelf: the light has gone in through it and come out again)
    if min(glass) < .6:
        body, top = body * glass, top * glass
    a = np.zeros((HH, WW, 3))
    z = (np.arange(HH)[::-1] + .5) / k
    a[:] = np.where(z[:, None] < q['fill'], body, top)[:, None]
    # (light through a bottle gathers up its middle)
    u = (np.arange(WW) + .5) / WW - .5
    a *= (1 + .5 * np.exp(-((np.abs(u) - .13) / .035) ** 2))[None, :, None] * (.92 + .16 * np.exp(-(u / .06) ** 2))[None, :, None]
    if cap:
        a[(z >= cap[3])] = lin(rgb(cap[1]))
        if len(cap) > 5:
            a[(z >= cap[3]) & (z < cap[3] + 2.4)] = lin(rgb(cap[5]))
    if q['glass'][0] < .02 or 'can' in id_:
        a[:] = lin([.75, .76, .78])
    im = Image.fromarray((np.clip(srgb(a), 0, 1) * 255).astype(np.uint8))
    for tag, part in (('', q['front']), ('-back', q['back']), ('-neck', q['neck'])):
        if not part or id_ + tag not in INK:
            continue
        L = INK[id_ + tag]
        s = SHEETS[L['layer']]
        x0, y0, ww, hh = [v * 2048 for v in L['uv']]
        lab = s.crop((round(x0), round(y0), round(x0 + ww), round(y0 + hh)))
        r_ = np.interp((part[1] + part[2]) / 2, line[:, 1], line[:, 0])
        # (a can's print goes round it twice)
        twice = 'can' in id_
        full = WW * (.5 if twice else min(1, part[0] / (2 * math.pi * r_)))
        lab = lab.resize((max(2, round(full)), max(2, round((part[2] - part[1]) * k))), Image.LANCZOS)
        cx = WW / 2 if tag != '-back' else 0
        for off in ((-WW / 2, 0, WW / 2) if twice else (0,) if tag != '-back' else (0, WW)):
            im.paste(lab, (round(cx - lab.width / 2 + off), round(HH - part[2] * k)), lab)
    rings = outline(line * 1e-3, H * 1e-3, 10)
    tin = 'can' in id_
    names = json.loads((ROOT / 'src/render/tradeBottles.json').read_text())
    im = im.resize((round(im.width / .6), round(im.height / .6)), Image.LANCZOS)       # (item() brings all of them down)
    item(id_, '', id_.replace('hb-', '').replace('-', ' '), (2 * R_ * 1e-3, H * 1e-3, 2 * R_ * 1e-3 * q['flat']), CAN if tin else BOTTLE, im, .3 if tin else .12, .3 if tin else 0, depts(where), rings)

# ---------------------------------------------------------------- things with a mesh of their own
meshes = []


def add(name, near, far):
    meshes.append((name, near, far))


class M:
    def __init__(self):
        self.p, self.n, self.u, self.t, self.i, self.c = [], [], [], [], [], 0

    def tris(self, p, uv, i, where, tint=(255, 255, 255, 0), finish=MATT, normals=None, turn=False):
        """uv 0..1 on the cell `where`, v from the top; `turn`: from facing +z to facing -z"""
        p, i = np.asarray(p, float).reshape(-1, 3), np.asarray(i, np.int64).reshape(-1)
        if normals is None:
            e = p[i].reshape(-1, 3, 3)
            f = np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])
            normals = np.zeros_like(p)
            for k in range(3):
                np.add.at(normals, i[k::3], f)
        normals = normals / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
        if turn:
            p, normals = p * [-1, 1, -1], normals * [-1, 1, -1]
        self.p.append(p), self.n.append(np.column_stack([np.round(normals * 127), np.full(len(p), finish)]))
        uv = np.zeros((len(p), 2)) + .5 if uv is None else np.asarray(uv, float).reshape(-1, 2)
        self.u.append((where, uv)), self.i.append(i + self.c)
        t = np.asarray(tint, float)
        self.t.append(np.broadcast_to(t, (len(p), 4)) if t.ndim == 1 else t)
        self.c += len(p)
        return self

    def box(self, x, y, z, w, h, d, tint, finish=GLOSS):
        """its foot's middle at x, y, z"""
        for ax in range(3):
            for s in (-1, 1):
                q = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]], float)
                p = np.zeros((4, 3))
                p[:, ax] = s
                p[:, (ax + 1) % 3], p[:, (ax + 2) % 3] = q[:, 0], q[:, 1]
                p = p * [w / 2, h / 2, d / 2] + [x, y + h / 2, z]
                self.tris(p, None, [0, 1, 2, 0, 2, 3] if s > 0 else [0, 2, 1, 0, 3, 2], 'white', (*tint, 0), finish)
        return self


cell('white', Image.new('RGB', (8, 8), 'white'))
MARKET = Image.open(TRADE / 'market/layer1_albedo.png').split()
cell('market1', Image.merge('RGB', MARKET[:3]))
for name in ('oranges', 'mangoes', 'tomatoes', 'onions', 'cabbages', 'pawpaws', 'pineapples', 'bananas', 'plantain-ripe', 'watermelons', 'garden-eggs', 'peppers-red', 'peppers-green', 'okro', 'yams-low'):
    both = []
    for lod in ('near', 'mid'):
        p, n, uv, a, i = read(TRADE / f'market/{name}_{lod}.bin')
        i = i.reshape(-1, 3)
        i = i[a[i[:, 0], 1] != 1]                        # (without the basin the market sells it in)
        ks = np.unique(i)
        to = np.zeros(len(p), int)
        to[ks] = np.arange(len(ks))
        layer = int(a[ks[0], 0])
        u = uv[ks].astype(float)
        where = 'market1'
        if layer != 1:
            lo, hi = u.min(0), u.max(0)
            s = Image.open(TRADE / f'market/layer{layer}_albedo.png')
            s = Image.merge('RGB', s.split()[:3])
            where = cell(f'{name}:{lod}', s.crop(tuple(int(v) for v in (*np.floor(lo * s.width), *np.ceil(hi * s.width)))))
            u = (u - lo) / np.maximum(hi - lo, 1e-9)
        occ = a[ks, 2:3] / 255.0
        t = np.column_stack([255 * (a[ks, 4:7] / 255) ** 2.2 * (.35 + .65 * occ), np.zeros(len(ks))])
        q = p[ks].astype(float)
        q[:, 1] -= q[:, 1].min()
        both.append(M().tris(q, u, to[i], where, t, GLOSS, n[ks].astype(float)))
    add(name, *both)

SHOPS = Image.open(TRADE / 'shops/layer2_albedo.png')
cell('shops2', Image.merge('RGB', SHOPS.split()[:3]))
p, n, uv, a, i = read(TRADE / 'shops/shoe-rows_near.bin')
i = i.reshape(-1, 3)
i = i[a[i[:, 0], 1] == 0]
mid = p[i].mean(1)
KINDS = [4, 7, 3, 0, 4, 2, 7, 6, 3, 1, 4, 7, 2, 0, 6, 4, 3, 7, 1, 2]     # (tools/trade/shops/pieces.py rows)
col, row = np.round((mid[:, 0] + .58) / .29).astype(int), None
z = -mid[:, 2] if abs((-mid[:, 2]).min() + .56) < .06 else mid[:, 2]
row = np.round((z + .42) / .285).astype(int)
for kind, name in enumerate(('sneakers', 'suede', 'cebo', 'clogs', 'flip-flops', 'heels', 'leather', 'slides')):
    if kind not in KINDS:
        continue
    k = KINDS.index(kind)
    f = i[(row == k // 5) & (col == k % 5)]
    ks = np.unique(f)
    to = np.zeros(len(p), int)
    to[ks] = np.arange(len(ks))
    q = p[ks].astype(float)
    q -= [(q[:, 0].min() + q[:, 0].max()) / 2, q[:, 1].min(), (q[:, 2].min() + q[:, 2].max()) / 2]
    m = M().tris(q, uv[ks], to[f], 'shops2', (255, 255, 255, 0), GLOSS, n[ks].astype(float))
    add('shoe-' + name, m, m)

LOW, AT = np.load(TRADE / 'shops/src/low.npz'), json.loads((TRADE / 'shops/src/atlas.json').read_text())
for name in ('dress-wax', 'dress-wax2', 'jeans', 'khaki', 'kaba', 'tee-red', 'polo-stripe', 'shirt-wax2', 'tee-black', 'jersey'):
    m, at = M(), AT[name]
    for s, side in ((1, 'f'), (-1, 'b')):
        q = LOW[f'{name}-{side}'].astype(float).copy()
        f, nn = LOW[f'{name}-t'], int(LOW[f'{name}-n'][0])
        px = np.stack([at['ox'] + s * q[:, 0] * at['k'], at['oy'] - q[:, 2] * at['k']], 1)
        c = np.array([at['ox'], at['oy'] - (at['lo'][2] + at['hi'][2]) / 2 * at['k']])
        px = c + (px - c) * .985
        swell = np.where(np.arange(len(q)) >= nn, 1.0, np.where(q[:, 2] < q[:, 2].min() + .03, .5, 0)) * np.clip(1 - np.abs(q[:, 0]) / .24, 0, 1)
        q[:, 1] -= s * .03 * swell
        # (Blender's x, z, -y; its front, -y, to -z; hung with its hook's top at 0)
        q = np.stack([-q[:, 0], q[:, 2] - .1, q[:, 1]], 1)
        f = f if side == 'f' else f[:, ::-1]
        m.tris(q, px / 1024, f, 'shops2', (255, 255, 255, 0), MATT)
    far = M()
    far.__dict__.update({k: list(v) if isinstance(v, list) else v for k, v in m.__dict__.items()})
    m.box(0, -.1, 0, .006, .1, .006, (170, 172, 176), METAL).box(0, -.112, 0, .36, .018, .016, (90, 62, 40), MATT)
    add('wear-' + name, m, far)


def acm(name, px):
    b = (OWN / f'{name}.bin').read_bytes()
    nv, ni = struct.unpack('<II', b[4:12])
    f = np.frombuffer(b, '<f4', nv * 8, 12).astype(float)
    return f[:nv * 3].reshape(-1, 3), f[nv * 3:nv * 6].reshape(-1, 3), f[nv * 6:].reshape(-1, 2), np.frombuffer(b, '<u4', ni, 12 + nv * 32).astype(np.int64), Image.frombytes('RGBA', (px, px), (OWN / f'{name}_color.rgba').read_bytes()).convert('RGB')


def rounded(w, h, r, n=5):
    q = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n):
            a = math.radians(a0 + 90 * k / (n - 1))
            q.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a)))
    return np.array(q)


# the screens: four to a row, a copy says which
S = Image.new('RGB', (4 * 416, 264))
g = ImageDraw.Draw(S)
sky = [((24, 44, 92), (240, 150, 90)), ((12, 70, 80), (120, 210, 190)), ((60, 24, 84), (240, 110, 130)), ((14, 16, 28), (70, 90, 150))]
for k in range(4):
    x0, (a_, b_) = k * 416, sky[k]
    for y in range(264):
        t = y / 264
        g.line([(x0, y), (x0 + 415, y)], fill=tuple(int(p_ + (q_ - p_) * t) for p_, q_ in zip(a_, b_)))
    rnd = random.Random(k + 3)
    if k in (0, 2):                                      # (hills behind the bay, the sun going down)
        g.ellipse([x0 + 250, 90, x0 + 330, 170], fill=(255, 224, 150))
        for j, y in enumerate((160, 190, 222)):
            pts = [(x0 + i * 16, y + 18 * math.sin(i * .5 + j * 2 + k) * math.sin(i * .17 + j)) for i in range(27)]
            g.polygon([*[(min(px_, x0 + 415), py_) for px_, py_ in pts], (x0 + 415, 264), (x0, 264)], fill=tuple(int(v * (.5 - .14 * j)) for v in a_))
    elif k == 1:                                         # (a sheet of figures and its chart)
        g.rectangle([x0 + 26, 24, x0 + 390, 232], fill=(250, 250, 248)); g.rectangle([x0 + 26, 24, x0 + 390, 44], fill=(24, 110, 90)); g.text((x0 + 34, 27), 'Susu, December', font=FONT(13), fill='white')
        for j in range(8):
            g.line([(x0 + 26, 62 + j * 20), (x0 + 200, 62 + j * 20)], fill=(210, 214, 212)); g.rectangle([x0 + 34, 50 + j * 20, x0 + 34 + rnd.randrange(30, 70), 55 + j * 20], fill=(120, 126, 124)); g.rectangle([x0 + 130, 50 + j * 20, x0 + 130 + rnd.randrange(16, 44), 55 + j * 20], fill=(170, 176, 174))
            h_ = rnd.randrange(30, 140); g.rectangle([x0 + 218 + j * 20, 218 - h_, x0 + 232 + j * 20, 218], fill=[(24, 110, 90), (240, 176, 40)][j % 2])
    else:                                                # (the machine told of itself)
        g.text((x0 + 208, 96), 'Star Book', font=FONT(44), fill='white', anchor='mm'); g.text((x0 + 208, 138), 'African Star Engineering', font=FONT(19, False), fill=(220, 226, 240), anchor='mm'); g.rounded_rectangle([x0 + 158, 168, x0 + 258, 194], 13, fill=(240, 150, 60)); g.text((x0 + 208, 181), '₵28,999', font=FONT(13), fill='white', anchor='mm')
    g.rectangle([x0, 0, x0 + 415, 9], fill=(16, 18, 24))
    if k != 3:
        for j in range(9):
            g.rounded_rectangle([x0 + 118 + j * 20, 240, x0 + 133 + j * 20, 255], 4, fill=[(240, 90, 70), (80, 160, 240), (250, 200, 60), (90, 200, 120), (240, 240, 240)][(j + k) % 5])
cell('screens', S)
# what a till's screen shows, four as well: a sale, a cafe's keys, the stock, and the mall's own while nobody is served
S2 = Image.new('RGB', S.size, (238, 241, 243))
g = ImageDraw.Draw(S2)
SOLD = [('Volora oil 1 l', '46.00'), ('Bremfa tuna x4', '58.00'), ('Tantriba chips', '9.50'), ('Kofima tomato', '12.00'), ('Belvik 1.5 l x6', '30.00'), ('Fitaa roll x4', '27.50')]
KEYS = [('Jollof', 45), ('Waakye', 40), ('Banku', 55), ('Wings 6', 60), ('Kelewele', 25), ('Sobolo', 15), ('Kola', 12), ('Water', 6), ('Chips', 25), ('Coffee', 28), ('Meat pie', 18), ('Cake', 32)]
for k in range(4):
    x0 = k * 416
    g.rectangle([x0, 0, x0 + 415, 263], fill=[(238, 241, 243), (30, 34, 40), (246, 247, 248), (16, 52, 48)][k])
    if k == 0:
        g.rectangle([x0, 0, x0 + 415, 27], fill=(18, 96, 84)); g.text((x0 + 10, 5), 'Till 04    Akosua', font=FONT(15), fill='white'); g.text((x0 + 406, 5), '14:32', font=FONT(15), fill='white', anchor='ra')
        for j, (a_, b_) in enumerate(SOLD):
            g.rectangle([x0 + 8, 36 + j * 25, x0 + 262, 58 + j * 25], fill=[(255, 255, 255), (228, 236, 234)][j % 2]); g.text((x0 + 14, 39 + j * 25), a_, font=FONT(14, False), fill=(30, 36, 40)); g.text((x0 + 256, 39 + j * 25), b_, font=FONT(14), fill=(30, 36, 40), anchor='ra')
        g.rectangle([x0 + 8, 194, x0 + 262, 254], fill=(24, 30, 34)); g.text((x0 + 16, 204), 'TOTAL', font=FONT(16), fill=(170, 186, 184)); g.text((x0 + 254, 208), '₵183.00', font=FONT(27), fill=(120, 235, 170), anchor='ra')
        for j in range(12):
            q = (x0 + 274 + j % 3 * 46, 36 + j // 3 * 40); g.rounded_rectangle([*q, q[0] + 40, q[1] + 34], 5, fill=(208, 216, 218)); g.text((q[0] + 20, q[1] + 17), '789456123C0.'[j], font=FONT(17), fill=(30, 36, 40), anchor='mm')
        for j, (t_, c_) in enumerate((('CASH', (40, 150, 90)), ('MOMO', (238, 180, 30)))):
            g.rounded_rectangle([x0 + 274, 200 + j * 28, x0 + 406, 224 + j * 28], 5, fill=c_); g.text((x0 + 340, 212 + j * 28), t_, font=FONT(15), fill='white', anchor='mm')
    elif k == 1:
        for j, (t_, c_) in enumerate(KEYS):
            q = (x0 + 8 + j % 4 * 70, 34 + j // 4 * 74); g.rounded_rectangle([*q, q[0] + 64, q[1] + 68], 6, fill=[(196, 74, 48), (214, 140, 36), (52, 128, 90), (54, 96, 158)][(j * 5 + j // 4) % 4]); g.text((q[0] + 32, q[1] + 28), t_, font=FONT(12), fill='white', anchor='mm'); g.text((q[0] + 32, q[1] + 48), f'{c_}.00', font=FONT(11, False), fill=(255, 240, 220), anchor='mm')
        g.text((x0 + 10, 8), 'Orders', font=FONT(15), fill='white'); g.rectangle([x0 + 294, 8, x0 + 408, 254], fill=(248, 248, 244)); g.text((x0 + 351, 24), 'Order 118', font=FONT(14), fill=(30, 34, 40), anchor='mm')
        for j, t_ in enumerate(('2 Jollof', '1 Wings 6', '2 Sobolo', '1 Kelewele')):
            g.text((x0 + 302, 46 + j * 24), t_, font=FONT(13, False), fill=(50, 54, 60))
        g.rounded_rectangle([x0 + 300, 216, x0 + 402, 248], 5, fill=(52, 128, 90)); g.text((x0 + 351, 232), 'PAY 205', font=FONT(15), fill='white', anchor='mm')
    elif k == 2:
        g.rectangle([x0, 0, x0 + 415, 27], fill=(38, 58, 96)); g.text((x0 + 10, 5), 'Stock', font=FONT(15), fill='white'); g.rectangle([x0, 27, x0 + 86, 263], fill=(226, 231, 238))
        for j, t_ in enumerate(('Sales', 'Stock', 'Orders', 'Returns', 'Staff', 'Reports')):
            g.text((x0 + 12, 40 + j * 28), t_, font=FONT(13, j == 1), fill=(38, 58, 96))
        for j in range(10):
            g.line([(x0 + 96, 56 + j * 21), (x0 + 406, 56 + j * 21)], fill=(214, 219, 226)); g.text((x0 + 100, 38 + j * 21), f'{40217 + j * 37}', font=FONT(12, False), fill=(90, 98, 110)); g.text((x0 + 160, 38 + j * 21), ('Size S', 'Size M', 'Size L', 'Size XL')[j % 4] + ('  navy', '  black', '  white')[j % 3], font=FONT(12, False), fill=(40, 46, 56)); g.text((x0 + 330, 38 + j * 21), str((j * 7) % 19 + 1), font=FONT(12), fill=(40, 46, 56), anchor='ra'); g.rounded_rectangle([x0 + 350, 39 + j * 21, x0 + 400, 52 + j * 21], 5, fill=[(96, 180, 120), (236, 176, 60), (210, 80, 70)][(j * 5) % 7 % 3])
    else:
        g.text((x0 + 208, 104), 'Chale City Mall', font=FONT(36), fill=(244, 232, 200), anchor='mm'); g.text((x0 + 208, 144), 'Next, please', font=FONT(19, False), fill=(150, 206, 190), anchor='mm'); g.rectangle([x0 + 168, 168, x0 + 248, 171], fill=(232, 176, 60))
cell('pos', S2)
# the card beside a phone
card = Image.new('RGB', (160, 160), (250, 250, 247))
g = ImageDraw.Draw(card)
g.rectangle([0, 0, 159, 34], fill=(13, 28, 36)); g.text((80, 17), 'African Star', font=FONT(20), fill='white', anchor='mm'); g.text((80, 54), 'Star One', font=FONT(25), fill=(20, 24, 28), anchor='mm'); g.text((80, 80), '256 GB   5G', font=FONT(16, False), fill=(90, 96, 100), anchor='mm')
g.text((80, 114), '₵6,499', font=FONT(28), fill=(190, 40, 32), anchor='mm'); g.text((80, 142), 'or ₵542 a month', font=FONT(15, False), fill=(90, 96, 100), anchor='mm')
cell('card', card)
own = Image.open(OWN / 'phone-screen.png').convert('RGB').transpose(Image.FLIP_TOP_BOTTOM).resize((180, 392), Image.LANCZOS)
P4 = Image.new('RGB', (4 * 180, 392))
for k, mix in enumerate((None, (1.1, .86, .72), (.86, .8, 1.08), (.8, 1.05, .82))):
    a = np.asarray(own, float)
    P4.paste(Image.fromarray(np.clip(a * (mix or (1, 1, 1)), 0, 255).astype(np.uint8)), (k * 180, 0))
cell('phones', P4)

# the laptop: its base level, its screen a face of its own that shines, and on its lid the mark of the shop that sells it (no real maker's)
# African Star Engineering's (Kobina, 28 Dec 2026: "copy the shiny logo behind the phone and use it on the laptop"): cut out as its svg draws it, in chrome
def triangles(q):
    """a flat outline cut into triangles, an ear at a time"""
    q = np.asarray(q, float)
    x = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    left, t = list(range(len(q))), []
    if sum(x((0, 0), q[k - 1], q[k]) for k in left) < 0:
        left.reverse()
    while len(left) > 2:
        for k in range(len(left)):
            a, b, c = left[k - 1], left[k], left[(k + 1) % len(left)]
            if x(q[a], q[b], q[c]) > 0 and not any(min(x(q[a], q[b], q[v]), x(q[b], q[c], q[v]), x(q[c], q[a], q[v])) >= 0 for v in left if v not in (a, b, c)):
                t += [a, b, c]
                left.remove(b)
                break
        else:
            raise SystemExit('the logo does not come apart')
    return t


LOGO = [np.array(re.findall(r'([\d.]+) ([\d.]+)', ring), float) for ring in re.search(r' d="([^"]+)"', (OWN / 'african-star-logo.svg').read_text()).group(1).split('Z') if ring.strip()]
mid = (np.concatenate(LOGO).max(0) + np.concatenate(LOGO).min(0)) / 2
LOGO = [((q - mid) * (-1, -1) / np.ptp(np.concatenate(LOGO)[:, 1]), triangles(q)) for q in LOGO]    # (one tall, as seen from behind: x runs the other way)


def logo(m, put, tall):
    for q, t in LOGO:
        m.tris(put(q * tall), np.full((len(q), 2), .5), t[::-1], 'laptop2_1600', np.column_stack([(q + .5) * 255, np.full((len(q), 2), (255, 0))]), CHROME, None, True)       # (where on it: the shader domes it by that)
    return m


bl, br, tr, tl = np.array([[-.15985, .01196, .01048], [.15985, .01196, .01048], [.15845, .17529, .14753], [-.15845, .17529, .14753]])
out = np.cross(br - bl, tl - bl)
out /= np.linalg.norm(out)
rise = (tl + tr - bl - br) / 2
rise /= np.linalg.norm(rise)


def opened(p, o=None):
    """the model came with its lid half shut (64 degrees): swung back about its hinge to 108"""
    p = np.asarray(p, float)
    d = p - bl
    lid = (d @ rise > .004) & (d @ out < .003) & (d @ out > -.014)
    a = math.radians(44)
    ro = np.array([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]])
    v = d if o is None else o
    w = np.where(lid[:, None], v @ ro.T, v)
    return w + bl if o is None else w


laptop = []
for name, px, small in (('laptop2_1600', 1024, 1024), ('laptop2_320', 1024, 256)):
    p, n, u, i, im = acm(name, px)
    where = cell(name, im.resize((small, small), Image.LANCZOS))
    f = p[i].reshape(-1, 3, 3)
    c = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
    up = c[(c[:, 1] > .93 * np.linalg.norm(c, axis=1))].sum(0)
    if not laptop:
        ang = math.atan2(up[2], up[1]); print('laptop leans', round(math.degrees(ang), 1))
        spin = np.array([[1, 0, 0], [0, math.cos(ang), math.sin(ang)], [0, -math.sin(ang), math.cos(ang)]])
        q = opened(p) @ spin.T
        off = np.array([0, -q[:, 1].min(), -.115])
    put = lambda v: np.asarray(v) @ spin.T + off
    m = M().tris(put(opened(p)), u, i, where, (255, 255, 255, 0), METAL, opened(p, n) @ spin.T, True)
    m.tris(put(opened(np.array([bl + rise * .005, br + rise * .005, tr, tl]) + out * .0007)), [[0, 1], [.25, 1], [.25, 0], [0, 0]], [0, 1, 2, 0, 2, 3], 'screens', (0, 0, 0, 0), SCREEN, None, True)
    if small == 1024:
        # (it lies on the lid's own back, where that is under each corner: the lid is not flat to the screen)
        q = opened(p)[i].reshape(-1, 3, 3)
        face = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
        frame = opened(np.array([bl, br, tr, tl]))
        up_, in_ = (frame[2] + frame[3] - frame[0] - frame[1]) / 2, np.cross(frame[1] - frame[0], frame[3] - frame[0])
        up_, in_, mid_ = up_ / np.linalg.norm(up_), in_ / np.linalg.norm(in_), frame.mean(0)

        def on_lid(at):
            o = mid_ + at[0] * np.array([1, 0, 0]) + at[1] * up_
            h = []
            for t, c in zip(q, face):
                k = c @ in_
                if abs(k) < 1e-12:
                    continue
                d = ((t[0] - o) @ c) / k
                x = o + d * in_
                if -.03 < d < .001 and all(np.cross(t[(j + 1) % 3] - t[j], x - t[j]) @ c >= -1e-12 for j in range(3)):
                    h.append(d)
            return o + (min(h) - .0004) * in_
        logo(m, lambda v: put(np.array([on_lid(k) for k in v])), .046)
    laptop.append(m)
add('laptop', *laptop)

# the phone on its little stand, leaning back; its case takes the copy's colour
phone, plain = [], []
for name, small in (('phone_690', 512), ('phone_300', 128)):
    p, n, u, i, im = acm(name, 512)
    a = np.asarray(im, float) / 255
    case = np.median(a[(a[..., 2] > a[..., 0] + .12) & (a[..., 2] > .6)], axis=0)
    a = np.clip(srgb(lin(a) / lin(case) * .86), 0, 1)
    where = cell(name, Image.fromarray((a * 255).astype(np.uint8)).resize((small, small), Image.LANCZOS))
    lean = math.radians(20)
    ro = np.array([[1, 0, 0], [0, math.cos(lean), math.sin(lean)], [0, -math.sin(lean), math.cos(lean)]])
    for on in (True, False):
        # (lying on its back when not on the stand, its screen up)
        ro_ = ro if on else np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
        q = p @ ro_.T
        up = np.array([0, .012 if on else 0, 0]) - [0, q[:, 1].min(), 0]
        m = M().tris(q + up, u, i, where, (255, 255, 255, 1), GLOSS, n @ ro_.T, True)
        r = rounded(.0664, .1444, .0075, 5 if small > 200 else 2)
        s = np.column_stack([r, np.full(len(r), .0045)])
        m.tris(s @ ro_.T + up, np.column_stack([(r[:, 0] / .0664 + .5) * .25, .5 - r[:, 1] / .1444]), [v for k in range(1, len(r) - 1) for v in (0, k, k + 1)], 'phones', (255, 255, 255, 0), SCREEN, None, True)
        if small > 200:
            logo(m, lambda q: np.column_stack([q, np.full(len(q), -.00455)]) @ ro_.T + up, .026)
        if on:
            m.box(0, 0, .012, .05, .012, .08, (235, 236, 238)).box(-.062, 0, -.02, .042, .042, .003, (250, 250, 250), MATT)
            m.tris([[.0415, .0005, .0219], [.0825, .0005, .0219], [.0825, .0415, .0219], [.0415, .0415, .0219]], [[0, 1], [1, 1], [1, 0], [0, 0]], [0, 1, 2, 0, 2, 3], 'card', (255, 255, 255, 0), MATT, None, True)
        (phone if on else plain).append(m)
add('phone', *phone)
add('phone-flat', *plain)


# a trolley and a basket: "Super market for free" by dasy444 (Sketchfab, Free Standard), through the remesher; no picture of their own, a colour a part
def shop(name, steps, turn, size=1.0):
    out = []
    for n in steps:
        p, nn, u, i, im = acm(f'{name}_{n}', 512)
        t = i.reshape(-1, 3)
        a = np.asarray(im, float)
        mid = u[t].mean(1)
        c = a[np.clip((mid[:, 1] * 512).astype(int), 0, 511), np.clip((mid[:, 0] * 512).astype(int), 0, 511)]
        red, dark = (c[:, 0] > c[:, 2] + 50), (c.sum(1) < 210)
        lo, hi = p.min(0), p.max(0)
        q = (p - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * size
        if turn == 'long':       # (its long way is x: turned so that its handle, the highest of it, is at +z)
            s = np.sign(q[q[:, 1] > q[:, 1].max() - .03, 0].mean())
            q, nn = np.column_stack([-q[:, 2] * s, q[:, 1], q[:, 0] * s]), np.column_stack([-nn[:, 2] * s, nn[:, 1], nn[:, 0] * s])
        elif turn == 'side':
            q, nn = np.column_stack([-q[:, 2], q[:, 1], q[:, 0]]), np.column_stack([-nn[:, 2], nn[:, 1], nn[:, 0]])
        m = M()
        for on, tint, fin in ((red, (17, 138, 178, 0), GLOSS), (dark & ~red, (36, 36, 40, 0), GLOSS), (~red & ~dark, (186, 189, 194, 0), METAL)):
            if on.any():
                k, w = np.unique(t[on], return_inverse=True)
                m.tris(q[k], None, w.reshape(-1), 'white', (*(lin(np.array(tint[:3]) / 255) * 255), 0), fin, nn[k])
        out.append(m)
    return out


add('trolley', *shop('trolley', (2500, 1400), 'long'))
add('basket', *shop('basket', (850, 350), 'side'))
# a screen on a wall, one wide: it shows what the laptops do
panel = [M().tris([[-.5, 0, 0], [.5, 0, 0], [.5, .6, 0], [-.5, .6, 0]], [[0, 1], [.25, 1], [.25, 0], [0, 0]], [0, 1, 2, 0, 2, 3], 'screens', (0, 0, 0, 0), SCREEN, None, True) for _ in range(2)]
add('panel', *panel)


# the monitors on the counters (Kobina, 28 Dec 2026: "let's use them ... remove [the textures] and just paint it plain black"): the 24-inch by thethieme and the
# office one by DatSketch (both Sketchfab, CC BY 4.0), through the remesher; black, and a face of their own for what the screen shows
def monitor(name, shows, wide, side):
    out = []
    for tag in ('near', 'far'):
        b = (OWN / f'monitor_{name}_{tag}.bin').read_bytes()
        nv, ni = struct.unpack('<II', b[4:12])
        f = np.frombuffer(b, '<f4', nv * 8, 12)
        p, n, i = f[:nv * 3].reshape(-1, 3).astype(float), f[nv * 3:nv * 6].reshape(-1, 3).astype(float), np.frombuffer(b, '<u4', ni, 12 + nv * 32).astype(int)
        if side:                                         # (it came looking along x)
            p, n = np.column_stack([-p[:, 2], p[:, 1], p[:, 0]]), np.column_stack([-n[:, 2], n[:, 1], n[:, 0]])
        k = wide / np.ptp(p[:, 0])
        p = (p - [(p[:, 0].min() + p[:, 0].max()) / 2, p[:, 1].min(), 0]) * k
        t = p[i].reshape(-1, 3, 3)
        c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        a = np.linalg.norm(c, axis=1)
        front = (c[:, 2] > .97 * a) & (t[:, :, 1].max(1) > np.ptp(p[:, 1]) * .5)
        best = max(np.unique(np.round(t[front].mean(1)[:, 2], 3)), key=lambda z: a[front][np.abs(t[front].mean(1)[:, 2] - z) < .003].sum())
        q = t[front][np.abs(t[front].mean(1)[:, 2] - best) < .003].reshape(-1, 3)
        lo, hi, z = q.min(0), q.max(0), q[:, 2].max() + .0012
        rim = .012 if hi[0] - lo[0] > .97 * wide else .001
        lo, hi = lo + rim, hi - rim
        print('monitor', name, tag, len(i) // 3, 'screen', np.round(hi - lo, 3)[:2], 'at', np.round([lo[1], z], 3))
        m = M().tris(p, None, i, 'white', (3, 3, 3, 0), GLOSS, n, True)
        m.tris([[lo[0], lo[1], z], [hi[0], lo[1], z], [hi[0], hi[1], z], [lo[0], hi[1], z]], [[0, 1], [.25, 1], [.25, 0], [0, 0]], [0, 1, 2, 0, 2, 3], shows, (0, 0, 0, 0), SCREEN, None, True)
        out.append(m)
    return out


add('monitor-24', *monitor('a', 'pos', .558, False))
add('monitor-office', *monitor('b', 'pos', .54, True))
add('monitor-sale', *monitor('a', 'screens', .558, False))

# ---------------------------------------------------------------- what only the mall's own shops sell: on a second sheet (goods_shops.py)
FIRST = {k for k in cells if k.split(':')[0] not in LATER}     # (the last of the bottles go on the second sheet: the first is full)


"""the high-top table and its stool by cjpcpc (Sketchfab, Free Standard), through the remesher: table 108 triangles -> 90 near, 46 far; stool 124 -> 110, 54"""
def seats(name, turn):
    out = []
    for lod in ('near', 'far'):
        p, n, u, i, im = acm(f'{name}_{lod}', 256)
        p = p - [(p[:, 0].min() + p[:, 0].max()) / 2, p[:, 1].min(), (p[:, 2].min() + p[:, 2].max()) / 2]
        if turn:
            p, n = np.column_stack([p[:, 2], p[:, 1], -p[:, 0]]), np.column_stack([n[:, 2], n[:, 1], -n[:, 0]])
        out.append(M().tris(p, u, i, cell(f'{name}:{lod}', im.resize((128, 128), Image.LANCZOS)), (255, 255, 255, 0), MATT, n))
    return out


import goods_shops  # noqa: E402
goods_shops.make(item, cell, add, M, TRADE / 'shops/src/cloth', (BOX, POUCH, LYING, BOTTLE))
add('hightop', *seats('hightop', True))
add('stool', *seats('stool', False))
import goods_packs  # noqa: E402
goods_packs.make(item, cell, add, M, depts, read, TRADE, ROOT / 'pipeline/cache/mall/packs', {'BOX': BOX, 'TIN': TIN, 'POUCH': POUCH})

# ---------------------------------------------------------------- the sheet
def packed(names, layer):
    """the pictures onto a sheet of their own; where each is goes into `at`, a sheet on by a whole one across"""
    sheet, tall = Image.new('RGB', (SIDE, SIDE), (120, 120, 120)), 0
    free = [(0, 0, SIDE, SIDE)]                           # (each picture into the free place it fits closest: rows wasted a fifth of the sheet)
    for k in sorted(names, key=lambda k: (-cells[k].height, k)):
        im = cells[k]
        w, h = im.width + 2 * PAD, im.height + 2 * PAD
        fits = [(min(c - w, d - h), b_, a_) for a_, b_, c, d in free if c >= w and d >= h]
        if not fits:
            raise SystemExit(f'the sheet is full at {k}')
        _, y, x = min(fits)
        cut = []
        for a_, b_, c, d in free:
            if x >= a_ + c or x + w <= a_ or y >= b_ + d or y + h <= b_:
                cut.append((a_, b_, c, d))
                continue
            cut += [r_ for r_ in ((a_, b_, x - a_, d), (x + w, b_, a_ + c - x - w, d), (a_, b_, c, y - b_), (a_, y + h, c, b_ + d - y - h)) if r_[2] > 0 and r_[3] > 0]
        cut = list(dict.fromkeys(cut))
        free = [r_ for r_ in cut if not any(o_ != r_ and o_[0] <= r_[0] and o_[1] <= r_[1] and o_[0] + o_[2] >= r_[0] + r_[2] and o_[1] + o_[3] >= r_[1] + r_[3] for o_ in cut)]
        tall = max(tall, y + h)
        # (its edge drawn out all round, so nothing of a neighbour comes in with the smaller sizes)
        sheet.paste(im.resize((w, h), Image.NEAREST, (0, 0, im.width, im.height)), (x, y))
        sheet.paste(im.crop((0, 0, im.width, 1)).resize((im.width, PAD)), (x + PAD, y)); sheet.paste(im.crop((0, im.height - 1, im.width, im.height)).resize((im.width, PAD)), (x + PAD, y + h - PAD))
        sheet.paste(im.crop((0, 0, 1, im.height)).resize((PAD, im.height)), (x, y + PAD)); sheet.paste(im.crop((im.width - 1, 0, im.width, im.height)).resize((PAD, im.height)), (x + w - PAD, y + PAD))
        sheet.paste(im, (x + PAD, y + PAD))
        at[k] = (layer + (x + PAD + .5) / SIDE, (y + PAD + .5) / SIDE, (im.width - 1) / SIDE, (im.height - 1) / SIDE)
    print(len(names), 'pictures; sheet', layer, 'is full to', tall, 'of', SIDE)
    return sheet


at = {}
sheets = [packed(FIRST, 0), packed(set(cells) - FIRST, 1)]
rows = np.zeros((len(items), 16, 4), '<f4')
for r, q in zip(rows, items):
    r[0], r[1] = at[q['id']], at.get(q['id'] + ':far', at[q['id']])
    r[2], r[3] = (q['w'], q['h'], q['d'], q['pitch']), (q['rough'], q['metal'], q['kind'], q['lid'])
    if q['rings'] is not None:
        r[4:4 + len(q['rings'])] = q['rings']
        r[4 + len(q['rings']):14] = q['rings'][-1]
out = [b'MGD1', struct.pack('<II', len(items), len(meshes)), rows.tobytes()]
table = []
for name, *two in meshes:
    row = {'id': name}
    for tag, m in zip(('near', 'far'), two):
        p, n, t, i = np.concatenate(m.p), np.concatenate(m.n), np.concatenate(m.t), np.concatenate(m.i)
        u = np.concatenate([np.array(at[w][:2]) + uv * np.array(at[w][2:]) for w, uv in m.u])
        out.append(struct.pack('<II', len(p), len(i)) + p.astype('<f4').tobytes() + np.clip(n, -127, 127).astype('i1').tobytes() + u.astype('<f4').tobytes() + np.clip(np.round(t), 0, 255).astype('u1').tobytes() + i.astype('<u4').tobytes())
        row[tag] = len(i) // 3
    row['size'] = np.round(np.ptp(np.concatenate(two[0].p), axis=0), 3).tolist()
    table.append(row)
(ROOT / 'public/textures/mall_goods.bin').write_bytes(b''.join(out))
(ROOT / 'src/mall/goods.json').write_text(json.dumps({'screens': [at['screens'][2] / 4, at['phones'][2] / 4], 'phones': at['phones'][0], 'print': at['wax'][2] / 8, 'items': [{k: q[k] for k in ('id', 'brand', 'what', 'w', 'h', 'd', 'pitch', 'kind', 'depts')} for q in items], 'meshes': table}, separators=(',', ':')).replace('{"id"', '\n{"id"') + '\n')
print(len(items), 'products,', len(meshes), 'meshes', [(q['id'], q['near'], q['far'], q['size']) for q in table])
if '--sheet' in sys.argv:
    for k, sheet in enumerate(sheets):
        sheet.resize((2048, 2048), Image.LANCZOS).save(Path(sys.argv[sys.argv.index('--sheet') + 1]) / f'sheet{k}.jpg', quality=88)
for k, sheet in enumerate(sheets):
    sheet.save(OWN / f'sheet{k}.png')
    sheet.resize((2048, 2048), Image.LANCZOS).save(OWN / f'sheet{k}_small.png')
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
if '--geo' not in sys.argv:
    jobs = [subprocess.Popen([str(BASISU), '-ktx2', '-q', '255', '-comp_level', '2', '-srgb', '-mipmap', '-tex_type', '2darray', *(v for k in (0, 1) for v in ('-file', str(OWN / f'sheet{k}{a}.png'))), '-output_file', str(ROOT / 'public/textures' / b)], stdout=subprocess.DEVNULL) for a, b in (('', 'mall_goods.ktx2'), ('_small', 'mall_goods_small.ktx2'))]
    if any(j.wait() for j in jobs):
        raise SystemExit('not encoded')
    print([(b, (ROOT / 'public/textures' / b).stat().st_size // 1024) for b in ('mall_goods.bin', 'mall_goods.ktx2', 'mall_goods_small.ktx2')], 'KB')
