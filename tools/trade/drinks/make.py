"""What the bar and the street keep their drinks in, and where every bottle stands in it (docs/worklog/drinks-session.md),
22 Dec 2026: crates, an ice bath, a cool box, a glass-doored fridge, trays, a counter display, bitters by the sachet, sleeves
of cups, head pans, and the rows on a shelf. The bottles themselves are not meshes: a piece names a SET, a list of places,
each with the drinks it may hold, and src/render/tradeBottles.ts draws them there (wasm/accra-trade picks which).

  python tools/trade/drinks/art.py     its pictures
  uv run --no-project --with numpy --with pillow python tools/trade/drinks/make.py
  python tools/trade/common.py check drinks
  python tools/trade/pack.py

Writes pipeline/cache/trade/drinks/{*.bin, pieces.json, sets.json} and tools/trade/drinks/{recipes,kinds}.json.

A place (sixteen numbers, `put`): the list of drinks it picks from; x, y, z of the foot's middle in the piece's frame; its
turn, how much that differs, how far it may stand off its place; how far it leans and which way; how full, from and to (1: as
sold); how cold (-1: as the stand keeps them, -2: dry unless its record says how cold); cap off; its group (places of one group hold the same drink); the chance it is
there; whether its foot is seen (1: it stands on something and throws its shadow there). Drink -1 is a lump of ice."""
import functools
import importlib.util
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'bottles'))
from common import CACHE, CLEAR, CLOTH, GLOW, Mesh, PLAIN, ROOT, TEX, trp1  # noqa: E402
from art import AREA, uv  # noqa: E402
import drinks as dr  # noqa: E402

OUT = CACHE / 'drinks'
LABELS = json.loads((CACHE / 'bottles/labels.json').read_text())
SEEN = json.loads((Path(__file__).resolve().parent / 'seen.json').read_text())        # (seen.py)
WALL = np.array([.2664, .2346, .1946])                                               # (its wall, #8d857a)
D2 = math.radians
PIECES, SETS, LISTS, RECIPES = [], {}, {}, []


def tx(name, **k):
    return dict(layer=AREA[name][0], kind=TEX, **k)


def turned(R, p):
    return np.asarray(p, float) @ np.asarray(R, float).T


def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def lay(m, other, at=(0, 0, 0), R=np.eye(3)):
    p, n, t, a, i = other.arrays()
    m.p.append((turned(R, p) + np.asarray(at)).astype(np.float32))
    m.n.append(turned(R, n).astype(np.float32))
    m.t.append(t)
    m.a.append(a)
    m.i.append(i + m.nv)
    m.nv += len(p)
    return m


def face(m, c, want, uv_=None, **k):
    """a flat four-cornered face turned to look `want`; `uv_` as seen from there"""
    c = np.asarray(c, float)
    if np.cross(c[1] - c[0], c[2] - c[0]) @ np.asarray(want, float) < 0:
        c = c[[1, 0, 3, 2]]
    return m.quad(c, uv_, **k)


def spin(m, prof, segs, a0=0.0, a1=2 * math.pi, uv_=None, inside=False, planar=None, **k):
    """a profile (radius, height) from the foot up turned round y; sharp only where it bends hard; `planar` (name, metres
    across): the picture laid flat over it from above"""
    prof = np.asarray(prof, float)
    seg = np.diff(prof, axis=0)
    sn = np.stack([seg[:, 1], -seg[:, 0]], 1)
    sn /= np.maximum(np.linalg.norm(sn, axis=1, keepdims=True), 1e-9)
    run = np.concatenate([[0], np.cumsum(np.hypot(*seg.T))])
    run /= run[-1] or 1
    an = np.linspace(a0, a1, segs + 1)
    for s in range(len(seg)):
        P, N, T, I = [], [], [], []
        for j in (s, s + 1):
            o = s - 1 if j == s else s + 1
            q = sn[s]
            if 0 <= o < len(seg) and sn[s] @ sn[o] > 0.45:
                q = sn[s] + sn[o]
                q = q / np.linalg.norm(q)
            for e, a in enumerate(an):
                c, i = math.cos(a), math.sin(a)
                P.append((prof[j, 0] * c, prof[j, 1], prof[j, 0] * i))
                f = -1 if inside else 1
                N.append((f * q[0] * c, f * q[1], f * q[0] * i))
                if planar:
                    u = uv(planar[0])
                    T.append((u[0] + (u[2] - u[0]) * (0.5 - P[-1][0] / planar[1]), u[1] + (u[3] - u[1]) * (0.5 - P[-1][2] / planar[1])))
                elif uv_:
                    T.append((uv_[0] + (uv_[2] - uv_[0]) * e / segs, uv_[3] + (uv_[1] - uv_[3]) * run[j]))
        for e in range(segs):
            p0, p1, q0, q1 = e, e + 1, segs + 1 + e, segs + 2 + e
            t = ([p0, q1, p1] if prof[s, 0] > 1e-6 else []) + ([p0, q0, q1] if prof[s + 1, 0] > 1e-6 else [])
            I += t[::-1] if inside else t
        m.add(P, N, T if T else None, I, **k)
    return m


SIDES = (((0, -1), (-1, 0)), ((-1, 0), (0, 1)), ((0, 1), (1, 0)), ((1, 0), (0, -1)))


class Walls:
    """the four sides of a box with round corners: side 0 the front, then round by its right (-x), back, left"""

    def __init__(s, m, X, Z, r, n=3):
        s.m, s.X, s.Z, s.r, s.n = m, X, Z, r, n

    def half(s, k):
        return (s.X if k % 2 == 0 else s.Z) - s.r

    def at(s, k, a, y, o):
        (nx, nz), (tx_, tz) = SIDES[k]
        q = (s.Z if k % 2 == 0 else s.X) + o
        return nx * q + tx_ * a, y, nz * q + tz * a

    def flat(s, k, a0, a1, y0, y1, o0, o1=None, uv_=None, inside=False, **c):
        o1 = o0 if o1 is None else o1
        q = [s.at(k, a0, y0, o0), s.at(k, a1, y0, o0), s.at(k, a1, y1, o1), s.at(k, a0, y1, o1)]
        (nx, nz), _ = SIDES[k]
        f = -1 if inside else 1
        face(s.m, q, (nx * f, 0, nz * f), uv_, **c)

    def corner(s, k, y0, y1, o0, o1=None, inside=False, **c):
        o1 = o0 if o1 is None else o1
        (ax, az), (bx, bz) = SIDES[k][0], SIDES[(k + 1) % 4][0]
        cx, _, cz = s.at(k, s.half(k), 0, -s.r)
        P, N, I = [], [], []
        for y, o in ((y0, o0), (y1, o1)):
            for e in range(s.n + 1):
                t = e * math.pi / 2 / s.n
                d = (math.cos(t) * ax + math.sin(t) * bx, math.cos(t) * az + math.sin(t) * bz)
                P.append((cx + (s.r + o) * d[0], y, cz + (s.r + o) * d[1]))
                f = -1 if inside else 1
                N.append((f * d[0], 0, f * d[1]))
        for e in range(s.n):
            t = [e, e + 1, s.n + 2 + e, e, s.n + 2 + e, s.n + 1 + e]
            I += t[::-1] if inside else t
        # (from the front's right hand on: anticlockwise as seen from outside)
        p = np.asarray(P)
        f = np.cross(p[I[1]] - p[I[0]], p[I[2]] - p[I[0]])
        if f @ np.asarray(N[I[0]]) < 0:
            I = I[::-1]
        s.m.add(P, N, None, I, **c)

    def band(s, y0, y1, o0, o1=None, sides=(0, 1, 2, 3), inside=False, **c):
        for k in sides:
            s.flat(k, -s.half(k), s.half(k), y0, y1, o0, o1, inside=inside, **c)
        for k in range(4):
            s.corner(k, y0, y1, o0, o1, inside=inside, **c)

    def ring(s, y, o0, o1, up=True, **c):
        """a flat rim between two distances from the walls"""
        w = (0, 1 if up else -1, 0)
        for k in range(4):
            h = s.half(k)
            face(s.m, [s.at(k, -h, y, o0), s.at(k, h, y, o0), s.at(k, h, y, o1), s.at(k, -h, y, o1)], w, **c)
            (ax, az), (bx, bz) = SIDES[k][0], SIDES[(k + 1) % 4][0]
            cx, _, cz = s.at(k, h, 0, -s.r)
            q = lambda e, o: (cx + (s.r + o) * (math.cos(e * math.pi / 2 / s.n) * ax + math.sin(e * math.pi / 2 / s.n) * bx), y, cz + (s.r + o) * (math.cos(e * math.pi / 2 / s.n) * az + math.sin(e * math.pi / 2 / s.n) * bz))
            for e in range(s.n):
                if s.r + min(o0, o1) < 1e-5:
                    a, b, c_ = q(e, max(o0, o1)), q(e + 1, max(o0, o1)), (cx, y, cz)
                    t = np.array([a, b, c_])
                    if np.cross(t[1] - t[0], t[2] - t[0])[1] * w[1] < 0:
                        t = t[[1, 0, 2]]
                    s.m.add(t, [w] * 3, None, [0, 1, 2], **c)
                else:
                    face(s.m, [q(e, o0), q(e + 1, o0), q(e + 1, o1), q(e, o1)], w, **c)


# ================================================================ the places of the drinks
def lists(name, ids):
    LISTS[name] = ids.split()
    return name


lists('spirits', 'hb-whisky hb-gin hb-silver hb-schnapps hb-cocoa hb-lime hb-cream hb-tonic')
lists('bitters', 'hb-bitters hb-bitters-375 hb-bitters hb-ginger hb-bitters hb-tonic')
lists('beers', 'chale-lager labadi-gold osu-stout harmattan-cider chale-lager')
lists('soft', 'kola-glass citro-glass lemon-glass malt-glass')
lists('pet', 'water-500 kola-500 citro-500 sika-330 water-500 citro-500')
lists('home', 'sobolo pineapple ginger tigernut asaana lamugin sobolo brukina yoghurt')
lists('cans', 'kola-can malt-can energy-can kola-can')
lists('any', 'hb-bitters hb-whisky hb-gin kola-glass chale-lager malt-glass water-500 labadi-gold hb-silver citro-glass sobolo osu-stout')
lists('mini', 'hb-bitters-mini')
lists('flask', 'hb-flask hb-gin-pet hb-flask')
lists('tots', 'tot')
lists('bottle', 'hb-bitters hb-bitters-375 hb-gin')
lists('tumblers', 'tumbler highball')
lists('pints', 'beer-glass')
lists('stems', 'wine-glass')
# (a mug has its handle at +x: where one may stand, `turn` points that away from what is beside it)
lists('beer-pour', 'beer-glass cup-lager beer-glass mug')
lists('cups', 'cup-sobolo cup-juice cup-lager cup-sobolo')
lists('mixed-pour', 'highball tumbler wine-glass highball')
lists('straight', 'tumbler tot tumbler')
# (the one with the lime over its lip, and the ones a straw goes in: its place is made for them)
lists('lime-pour', 'highball')
lists('straw-pour', 'highball tumbler highball')
lists('mix-bottle', 'hb-whisky hb-tonic hb-gin hb-lime')
lists('water', 'water-500')
lists('big', 'water-1500 palm-wine')
lists('lager', 'chale-lager')
lists('stout', 'osu-stout')
lists('gold', 'labadi-gold')
lists('cold-beer', 'chale-lager labadi-gold osu-stout lager-can harmattan-cider malt-glass')
lists('cold-soft', 'kola-500 citro-500 water-500 malt-can kola-can sika-330 kola-glass energy-can')
lists('head', 'kola-500 citro-500 sika-330 malt-can kola-can energy-can')
for n in ('ketchup', 'mayo', 'hot-sauce', 'shito'):
    lists(n, n)
lists('oils', 'palm-oil veg-oil palm-oil-500 palm-oil veg-oil palm-oil-500')
lists('oils-big', 'palm-oil veg-oil palm-oil')
lists('oils-small', 'palm-oil-500')
lists('oils-yellow', 'veg-oil-500')
# (what a provision shop has on its shelves, tools/trade/shops/stock.py BOTTLES)
lists('shop-bitters', 'hb-bitters-375')
lists('shop-flasks', 'hb-flask hb-silver-200 hb-gin-pet')
lists('shop-cans', 'kola-can malt-can energy-can')
lists('shop-malt', 'malt-can')
lists('shop-ginger', 'hb-ginger hb-cocoa')
# (their crowns, in the same order: places of one group pick alike)
lists('crowns-beers', 'crown-chale-lager crown-labadi-gold crown-osu-stout crown-harmattan-cider crown-back')
lists('crowns-soft', 'crown-kola-glass crown-citro-glass crown-lemon-glass crown-malt-glass')
lists('crowns-lager', 'crown-chale-lager crown-back')
TANKS = ('sobolo', 'pine', 'ginger', 'tiger', 'orange', 'asaana', 'punch', 'lamugin')
for n in TANKS:
    lists(f'tank-{n}', f'tank-{n}')
ICE = -1


def put(what, x, y, z, turn=0.0, jt=9.0, jp=0.003, lean=0.0, to=0.0, fill=(0.97, 1.0), cold=-1.0, off=0.0, group=0, chance=1.0, foot=1.0):
    k = ICE if what == ICE else list(LISTS).index(what)
    return [k, x, y, z, D2(turn), D2(jt), jp, D2(lean), D2(to), fill[0], fill[1], cold, off, group, chance, foot]


def lump(x, y, z, size):
    """a lump of broken ice, `size` half its width (m)"""
    return [ICE, x, y, z, 0, math.pi, size * 0.3, 0, 0, size * 0.75, size * 1.25, 0, 0, 0, 0.9, 0]


def outer(name):
    """the widest any drink of a list is, up from its foot (m): (heights, radii)"""
    if name not in OUTER:
        lines = []
        for n in LISTS[name]:
            d = dr.D[n]
            q = np.array([p[:2] for p in (d['shape'][:-d['open']] if d['open'] else d['shape'])], float) / 1000
            lines.append((q[:, 1], q[:, 0], d['H'] / 1000))
        h = np.linspace(0, max(l[2] for l in lines), 24)
        OUTER[name] = h, np.max([np.where(h <= top + 1e-6, np.interp(h, y, r), 0) for y, r, top in lines], axis=0)
    return OUTER[name]


OUTER = {}


def fit(places, wall, top, floor=0.0045, slack=0.005):
    """the drinks of a set moved until they lie inside what holds them: `wall(y)` its inner radius there, or half its length
    and depth; no wall above `top`, where a neck may lean over the edge"""
    a = np.linspace(0, 2 * math.pi, 16, endpoint=False)
    for p in places:
        if p[0] == ICE:
            continue
        h, r = outer(list(LISTS)[int(p[0])])
        M = ry(p[8]) @ rx(p[7]) @ ry(-p[8])
        own = np.array([[r_ * math.cos(t), h_, r_ * math.sin(t)] for h_, r_ in zip(h, r) if r_ > 0 for t in a]) @ M.T
        for _ in range(60):
            q = own + p[1:4]
            up = floor - q[:, 1].min()
            if up > 1e-5:
                p[2] += up
                continue
            q = q[q[:, 1] <= top]
            if not len(q):
                break
            W = np.array([wall(y) for y in q[:, 1]])
            if W.ndim == 1:
                d = np.hypot(q[:, 0], q[:, 2])
                k = int(np.argmax(d - W))
                over = d[k] - W[k] + slack
                move = -q[k, [0, 2]] / max(d[k], 1e-6) * over
            else:
                d = np.abs(q[:, [0, 2]]) - W
                k, e = np.unravel_index(int(np.argmax(d)), d.shape)
                over = d[k, e] + slack
                move = np.zeros(2)
                move[e] = -np.sign(q[k, [0, 2][e]]) * over
            if over < 1e-5:
                break
            p[1] += move[0]
            p[3] += move[1]
    return places


def width(name):
    return max(2 * max(p[0] for p in dr.D[n]['shape']) for n in LISTS[name]) / 1000


# ---------------------------------------------------------------- as they are seen from far off: a few painted faces each
def srgb(c):
    """as src/render/trade.ts reads a colour back: by the power of 2.2"""
    return '#%02x%02x%02x' % tuple(int(round(255 * v ** (1 / 2.2))) for v in np.clip(np.asarray(c, float), 0, 1))


def seen(n, empty=False, out=False):
    """a drink's colour from thirty metres: its body through its bottle, its label's band, its cap (or None), linear. As seen.py
    photographed it, one before a plain wall, and then as it stands in the game's bars (22 Dec 2026: the same shelves drawn both ways on
    High and Low): one sees through a clear or a dark one into the next behind it, so its colour comes twice; a cloudy one
    is lit from all round and not from the front alone. In the open (`out`: on a table, in a tub, on somebody's head) a clear one has
    the ground and the sky behind it, and its colour once. A clean glass (`empty`) by a law of its glass"""
    d = dr.D[n]
    c = d['cap']
    cap = None if not c else ((np.array([int(c[1][i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2)
    if empty or n not in SEEN:
        return 0.20 * np.array(d['glass'], float) ** 2.17 + 0.008, None, cap
    if d.get('can'):
        # (a third of it each: its foot, its middle, its top; a little of the photograph is light laid on it, and the game lays its own)
        return tuple(np.minimum(np.array(q) * 0.85, 0.95) for q in SEEN[n])
    body, lab = (None if q is None else np.array(q) for q in SEEN[n])
    if n.startswith('tank-'):
        body = body * (1.35 if d['what'][1] > 0.2 else 1.1)        # (a hand and a half deep: it glows by itself)
    elif d['what'][1] > 0.2:
        body = body * (1.75 if out and d['open'] else 1.25)        # (in the open the sun is in it: measured on the beach's tables)
    elif d['open']:
        # (a glass of it stands by itself with light on every side: more what it lets through than what was photographed, a dark one less)
        what = np.array(d['what'][0], float)
        body = 0.6 * (what @ [0.2126, 0.7152, 0.0722] / 0.66) ** (0.3 if out else 0.6) * what + 0.3 * body
    else:
        body = (0.45 * np.minimum(body / WALL, 1) ** 1.2) if out else (0.29 * np.minimum(body / WALL, 1) ** 1.7)
    if d['open'] and d['foam']:
        lab = HEAD
    lab = lab if lab is None else np.minimum(lab * 1.12, 0.95)
    return np.minimum(body, 0.95), lab, cap


HEAD = np.array([0.78, 0.74, 0.63])      # the head on a glass of beer
METAL = np.array([0.42, 0.44, 0.47])     # a can's lid


def most(v):
    """what most of a label is, for a stretch too small for its picture: a gold band with a red stripe in it is gold, not the brown of
    both mixed. (Its three commonest colours; the mean where none is half of it)"""
    a = sheet(v['layer'])
    x, y, w, h = (q * s for q, s in zip(v['uv'], (a.shape[1], a.shape[0]) * 2))
    p = a[int(y):int(y + h), int(x):int(x + w)].reshape(-1, 3)
    by = np.argsort(p.sum(1), kind='stable')
    c = p[by[[int(q * (len(p) - 1)) for q in (0.1, 0.5, 0.9)]]]
    for _ in range(20):
        i = ((p[:, None] - c[None]) ** 2).sum(2).argmin(1)
        c = np.array([p[i == j].mean(0) if (i == j).any() else c[j] for j in range(3)])
    n = np.bincount(i, minlength=3) / len(p)
    return c[n.argmax()] if n.max() > 0.5 else p.mean(0)


sheet = functools.lru_cache(None)(lambda k: np.asarray(Image.open(CACHE / f'bottles/layer{k}_albedo.png').convert('RGB'), float))
NECKS = {k[:-5]: most(v) for k, v in LABELS.items() if k.endswith('-neck')}


def lit(n):
    """a drink's body in a lit fridge, the white wall close behind it: what comes through of that (the photograph's own light laid on
    its glass taken off), and of a cloudy one its own colour"""
    d = dr.D[n]
    body = seen(n)[0]
    if d.get('can') or n not in SEEN:
        return body
    if d['what'][1] > 0.2:
        return max(body) * (body / max(body)) ** 0.88     # (a little paler, for the light on its glass: an orange one in the shade was brick)
    return (0.8 if d['what'][1] > 0.09 else 0.95) * np.clip((np.array(SEEN[n][0]) - 0.024) / (WALL - 0.012), 0.006, 1)


def neck(n):
    """what shows of it between its shoulder and its cap in a lit fridge: its neck's label, or its glass with nothing in it, over the
    drink's level, the white wall behind it"""
    d = dr.D[n]
    return (np.array(NECKS[n]) / 255) ** 2.2 if n in NECKS else 0.68 * np.array(d['glass']) ** (min(d['wall'], 3.4) / 3)     # (its curved sides turn a part of that away)


def painted(n):
    """the parts a painted face may be of (`prism`): its body, its label's band, its cap, it as a clean glass, and its body in the open;
    in a fridge its neck (`neck`) and its body"""
    body, lab, cap = seen(n)
    return [srgb(c) for c in (body, body if lab is None else lab, body if cap is None else cap, seen(n, True)[0], seen(n, out=True)[0],
                              neck(n), lit(n))]


def on_it(n):
    """where the labels of one in a fridge lie, for the plain ones there: its own and its neck's, each twelve bytes for the page
    (src/render/trade.ts TRADE_LABELS): its place on the bottles' sheets (x, y, width, height of 2048, low bytes and high ones), how far
    round the bottle it goes (of 255; one picture, where it runs right round), its foot and top (mm), its sheet, 4 more if it runs round"""
    d, out = dr.D[n], []
    q = dr.outline(d['shape'])
    for key, name in (('front', n), ('neck', n + '-neck')):
        f, w = d.get(key), LABELS.get(name) or LABELS.get(d.get('same', '') + name[len(n):])
        if not f or not w:
            out.append([0] * 12)
            continue
        girth = 2 * math.pi * float(np.interp((f[1] + f[2]) / 2, q[int(np.argmin(q[:, 1])):, 1], q[int(np.argmin(q[:, 1])):, 0]))
        turns = max(1, round(f[0] / w['mm'][0])) if d['paper'] == 1 or d.get('can') else 1
        at = [int(round(v * 2048)) for v in w['uv']]
        assert max(at) < 2048 and w['layer'] < 4 and f[2] < 255.5, n
        out.append([v & 255 for v in at] + [v >> 8 for v in at] + [round(255 * f[0] / turns / girth), round(f[1]), round(f[2]), w['layer'] + 4 * (f[0] > 0.96 * girth)])
    return out


def told_round(a, y, spin=0.0):
    """the colour of a plain one's vertex, that it has no other use for: how far round from its front it is (its front looks along -z, turned
    by `spin`; up towards +x) and how high, in tenths of a millimetre"""
    k = ((a + math.pi / 2 - spin) / (2 * math.pi) + 0.5) % 1.0
    h = int(round(max(y, 0.0) * 10000))
    assert h < 40 * 256, y
    return (int(round(k * 255)), h >> 8, h & 255)


def typical(ids, group):
    """the drink of a list whose shape its places are painted in: another for each group, none much taller or lower than most, with a
    label if any of them has one (a drink without shows its own colour in the band). A bottle where bottles and cans stand among
    each other: to its shoulder it is a can (`prism`)"""
    H = {i: dr.D[i]['H'] for i in ids if not dr.D[i].get('can')} or {i: dr.D[i]['H'] for i in ids}
    mid = float(np.median(list(H.values())))
    ids = [i for i in ids if i in H]
    like = [i for i in ids if abs(H[i] - mid) <= 0.15 * mid] or ids
    like = [i for i in like if SEEN.get(i, [0, None])[1]] or like
    return like[(group * 7 + 1) % len(like)]


def told(place):
    """by part of a drink (body, label, cap, clean glass): the texture coordinates and layer that tell the page which place of which set a
    painted face is of: (the place's list, group, number in its set, chance)"""
    if not place:
        return {}
    li, group, k, chance = place
    assert li < 128 and group < 128 and k < 256, place
    v = (k | 1 << 15) / 65535
    return {q: dict(uv_=((li | q << 7 | group << 9) / 65535, v) * 2, layer=round(255 * min(chance, 1))) for q in range(4)}


# (the gloss of a painted face, that has no other use there, adds up: 1 a neck or a cap, gone where the stand has a can; 2 the tip of
# a crate's neck, a third cap, for the light mixes its colour far down the glass; 4 in the open; 8 a can's end, bare metal.
# 16 in a fridge, lit by it; 32 stays where the bottles before it are drawn one by one; 64 the white wall shows through it.
# src/render/trade.ts SEEN_GLSL)
NECK, TIP, OUT_, LID, FRIDGE, STAYS, LIT = 1, 2, 4, 8, 16, 32, 64


def prism(m, n, at, turn=0.0, R=None, sides=4, front=False, mates=False, empty=False, off=False, out=False, lid=False, place=None, level=1.0):
    """a bottle as painted faces: its body, its label's band, its neck and cap; `front`: only the faces towards -z;
    `mates`: others stand against it on both sides, so its body's own sides are never seen; `empty`: a clean glass; `lid`: a can may
    stand there: what closes it, where its neck is not; `place` (the
    place's list, group, number in its set, chance): told in the faces' unused texture coordinates and layer, so the page paints
    them as the drink that the stand has there (src/render/trade.ts; pack.py adds which of a stand's pieces it is); `level`: how full
    a glass of it is as a rule: its faces end there"""
    d = dr.D[n]
    r, H, fl = max(p[0] for p in d['shape']) / 1000, d['H'] / 1000, d['flat']
    body, lab, cap = seen(n, empty, out)
    B, L, C = (body, 3 if empty else 0), (lab, 1), (body if cap is None else cap, 2)
    if off:
        C = B
    code = told(place)
    on = OUT_ if out else 0
    f = d.get('front')
    bands = []
    top = level * d['fill'] / 1000 if d['open'] and not empty else H
    sh = 0.62 * H if not (d['open'] or d.get('can')) else top
    head = d['foam'] / 1000 if d['open'] and not empty and lab is not None else 0
    if d.get('can'):
        bands += [(k * sh / 3, (k + 1) * sh / 3, r, r, c) for k, c in enumerate((B, L, C))]
    elif head:
        q = r * (0.8 + 0.2 * (1 - head / sh))
        bands += [(0, sh - head, 0.8 * r, q, B), (sh - head, sh, q, r, L)]
    elif lab is not None and f and not d['open']:
        a, b = f[1] / 1000, min(f[2] / 1000, sh)
        # (the hand's breadth under the label is a pixel from there: the label's band takes it)
        a = 0.0 if mates and a < 0.026 else a
        bands += ([(0, a, r, r, B)] if a else []) + [(a, b, r * 1.01, r * 1.01, L)] + ([(b, sh, r, r, B)] if sh - b > 0.012 else [])
    else:
        bands += [(0, sh, r * (0.8 if d['open'] else 1), r, B)]
    if not d['open'] and not d.get('can'):
        bands += [(sh, 0.86 * H, r, 0.21 * r + 0.007, B), (0.84 * H, H, 0.016, 0.016, C)]
    o = Mesh()
    s_ = [(q[1] / 1000, q[0] / 1000) for q in d['shape'][:-len(d['inner']) or None]] if d['open'] else []
    foot = next((a[0] for a, b in zip(s_[::-1], s_[-2::-1]) if a[1] < 0.35 * r and b[1] < 0.35 * r), 0.0) if empty else 0.0
    if foot > 0.25 * H:
        # (a wine glass, clean: its bowl, and a stem and a foot no wider than they are)
        bands = [(foot, 0.5 * (foot + H), 0.55 * r, r, B), (0.5 * (foot + H), H, r, 0.86 * r, B)]
        for q in ((0.0042, 0, 0), (0, 0, 0.0042)):
            face(o, [(-q[0], 0, -q[2]), (q[0], 0, q[2]), (q[0], foot, q[2]), (-q[0], foot, -q[2])], (q[2], 0, q[0]), kind=PLAIN, colour=srgb(body), gloss=on, **code.get(B[1], {}))
    def bow():
        # (a mug's handle, three flat pieces, out at +x)
        y0, y1, over = (v / 1000 for v in d['handle'][:3])
        c = (seen(n, True)[0], 3)
        for a, b, w in zip([(0.95 * r, y0), (r + 0.9 * over, y0 + 0.010), (r + 0.9 * over, y1 - 0.010)], [(r + 0.9 * over, y0 + 0.010), (r + 0.9 * over, y1 - 0.010), (0.95 * r, y1)], [(0.4, -1, 0), (1, 0, 0), (0.4, 1, 0)]):
            face(o, [(*a, -0.0085), (*a, 0.0085), (*b, 0.0085), (*b, -0.0085)], w, kind=PLAIN, colour=srgb(c[0]), gloss=on, **code.get(c[1], {}))
    wide = 1.36 if front and sides == 4 else 1.12       # (one flat face has the bottle's whole width)
    ang = [math.pi / 4 + k * math.pi / 2 for k in range(5)] if sides == 4 else [math.pi / 2 + k * 2 * math.pi / sides for k in range(sides + 1)]
    for y0, y1, r0, r1, (c, part) in bands:
        for a, b in zip(ang[:-1], ang[1:]):
            mid = (a + b) / 2
            if front and math.sin(mid) > 0.3 or mates and y0 < 0.8 * H and abs(math.cos(mid)) > 0.7:
                continue
            neck = (NECK if not d['open'] and not d.get('can') and y0 >= sh else 0) + on
            q = [(wide * r0 * math.cos(a), y0, wide * r0 * fl * math.sin(a)), (wide * r0 * math.cos(b), y0, wide * r0 * fl * math.sin(b)), (wide * r1 * math.cos(b), y1, wide * r1 * fl * math.sin(b)), (wide * r1 * math.cos(a), y1, wide * r1 * fl * math.sin(a))]
            face(o, q, (math.cos(mid), 0.2 if r1 < r0 else 0, math.sin(mid)), kind=PLAIN, colour=srgb(c), gloss=neck, **code.get(part, {}))
    if d['open']:
        s = 0.7 * r
        face(o, [(-s, top, -s), (s, top, -s), (s, top, s), (-s, top, s)], (0, 1, 0), kind=PLAIN, colour=srgb(L[0] if head else body), gloss=on, **code.get(L[1] if head else B[1], {}))
    if lid and not front:
        # (its lid; and its foot, of one that lies)
        for y, up in ((sh, 1), (0.0, -1)) if R is not None and R[1][1] < 0.8 else ((sh, 1),):
            t = np.array([(wide * r * math.cos(a), y, wide * r * math.sin(a)) for a in ang[:-1]][::-up], float)
            o.add(t, np.tile((0.0, up, 0.0), (len(t), 1)), [code[1]['uv_'][:2] if code else (0, 0)] * len(t), [i for k in range(1, len(t) - 1) for i in (0, k, k + 1)],
                  layer=code[1]['layer'] if code else 0, kind=PLAIN, colour=srgb(METAL), gloss=LID)
    if d['open'] and not empty:
        # (light goes through a glass of it: the side turned from the sun is hardly darker than the other)
        o.n = [(q := 0.5 * np.asarray(n_, float) + (0.0, 0.87, 0.0)) / np.linalg.norm(q, axis=1, keepdims=True) for n_ in o.n]
    if d.get('handle'):
        bow()
    return lay(m, o, at, ry(turn) if R is None else R)


def prisms(places, keep=lambda p, k: True, front=False, sides=4, mates=lambda p, k: False, whole=False, out=False):
    """a set's bottles as such faces; `whole`: only the foremost are kept, and where one of those is gone the one behind it shows, so
    no place is ever empty"""
    m = Mesh()
    for k, p in enumerate(places):
        if p[0] == ICE or not keep(p, k):
            continue
        ids = LISTS[list(LISTS)[int(p[0])]]
        R = ry(p[4])
        if p[7]:
            R = ry(p[8]) @ rx(p[7]) @ ry(-p[8]) @ R
        prism(m, typical(ids, int(p[13])), p[1:4], R=R, front=front, sides=sides, mates=mates(p, k), empty=p[10] < 0.05, off=p[12] > 0.5, out=out, lid=any(dr.D[i].get('can') for i in ids), place=(int(p[0]), int(p[13]), k, 1.0 if whole else p[14]), level=(p[9] + p[10]) / 2)
    return m


def necks(places):
    """a crate's bottles from far off: a neck each over its rim, four triangles, of its glass at the foot and its cap at the tip"""
    m = Mesh()
    for k, p in enumerate(places):
        n, empty = typical(LISTS[list(LISTS)[int(p[0])]], int(p[13])), p[9] < 0.05
        H, r = dr.D[n]['H'] / 1000, max(q[0] for q in dr.D[n]['shape']) / 1000
        code = told((int(p[0]), int(p[13]), k, p[14]))
        glass, tip = (code[3 if empty else 0]['uv_'][:2], code[2]['uv_'][:2])
        y0, y1, b = p[2] + 0.58 * H, p[2] + 1.03 * H, 0.95 * r
        base = [(p[1] - b, y0, p[3] - b), (p[1] - b, y0, p[3] + b), (p[1] + b, y0, p[3] + b), (p[1] + b, y0, p[3] - b)]
        for i in range(4):
            t = np.array([base[i], base[(i + 1) % 4], (p[1], y1, p[3])], float)
            nn = np.cross(t[1] - t[0], t[2] - t[0])
            m.add(t, np.tile(nn / np.linalg.norm(nn), (3, 1)), [glass, glass, glass if p[12] > 0.5 else tip], [0, 1, 2], layer=code[0]['layer'], kind=PLAIN, colour=srgb(seen(n, empty, True)[0]), gloss=NECK + OUT_)
            if p[12] < 0.5:
                m.a[-1][2, 3] += TIP
    return m


def piece(name, near, mid, places=None, drinks=None, roof=True, behind=None, back=None, **k):
    """`drinks`: its bottles as painted faces for the middle level, told apart so the page can draw them one by one instead; `behind`,
    `back`: those that are never drawn so, for the near level and for the middle one"""
    e = {'name': name, 'source': 'own shape and picture', **k}
    if near is not None and near.nv:
        e['near'] = f'{name}_near.bin'
        trp1(OUT / e['near'], near)
    if mid is not None and mid.nv:
        e['mid'] = f'{name}_mid.bin'
        trp1(OUT / e['mid'], mid)
    if drinks is not None and drinks.nv:
        e['drinks'] = f'{name}_drinks.bin'
        trp1(OUT / e['drinks'], drinks)
    for lv, m in (('behind', behind), ('back', back)):
        if m is not None and m.nv:
            e[lv] = f'{name}_{lv}.bin'
            trp1(OUT / e[lv], m)
    if places:
        if roof:
            e['roof'] = roof                    # (2: with a pale wall close behind; 3: its place's own wall close behind, seen through clean glass; 4: in a lit fridge)
        e['set'] = name
        SETS[name] = places
    e['tri'] = [sum(q.triangles for q in w if q is not None) for w in ((near, behind), (mid, back), (drinks,))]
    PIECES.append(e)


# ================================================================ rows on a shelf
def row(name, what, length, gap=0.004, deep=(-0.052, 0.054), runs=(3, 2, 3, 3, 2), seed=0, cold=-2.0, **k):
    """bottles shoulder to shoulder, two deep, in runs of the same"""
    g = np.random.default_rng(100 + seed)
    w = width(what) + gap
    n = int((length + 0.5 * gap) / w)
    of, r, group = [], 0, 1
    while len(of) < n:
        of += [group] * int(runs[r % len(runs)])
        r, group = r + 1, group + 1
    ps = []
    for i in range(n):
        x = (i - (n - 1) / 2) * (length - w) / max(1, n - 1) if n > 1 else 0.0
        for j, z in enumerate(deep):
            # (the front one gone now and then: somebody drank it)
            ps.append(put(what, x + g.uniform(-.002, .002), 0, z + g.uniform(-.004, .004), group=of[i], chance=0.94 if j == 0 else 0.97, jt=11, cold=cold, **k))
    front = prisms(ps, lambda p, q: q % len(deep) == 0, front=True, mates=lambda p, q: 0 < q // len(deep) < n - 1, whole=True)
    piece(name, None, None, ps, front)


ROWS = [('spirits', 'spirits', 'Spirits', (3, 2, 3, 2)), ('bitters', 'bitters', 'Bitters', (4, 3, 2, 3)), ('beers', 'beers', 'Beers', (4, 3, 3, 4)), ('soft', 'soft', 'Minerals in glass', (4, 3, 5, 3)),
        ('pet', 'pet', 'Water and minerals in plastic', (4, 3, 3, 4)), ('home', 'home', 'Home-made drinks', (3, 3, 2, 4)), ('mixed', 'any', 'Mixed drinks', (2, 2, 1, 3)), ('cans', 'cans', 'Cans', (4, 3, 4, 3))]
for i, (nm, li, *_, runs) in enumerate(ROWS):
    row(f'row-{nm}', li, 1.0, runs=runs, seed=i)
    row(f'row-{nm}-half', li, 0.5, runs=runs[::-1], seed=20 + i)


def glasses(name, length, seed):
    """clean glasses on a shelf, by kind"""
    g = np.random.default_rng(seed)
    # (as many of each as the length holds, a hand's gap between two kinds and the same at both ends: a shelf's post stands there)
    kinds_ = [(li, w, n) for li, w, n in zip(('tumblers', 'pints', 'stems', 'tots'), (0.084, 0.090, 0.084, 0.058), (3, 2, 3, 4) if length > 0.75 else (2, 1, 1, 2))]
    gap = (length - sum(w * n for _, w, n in kinds_)) / (len(kinds_) + 1)
    assert gap > 0.004, (name, gap)
    ps, x = [], -length / 2 + gap
    for q, (li, w, n) in enumerate(kinds_):
        for i in range(n):
            for z in (-0.07, 0.015) + ((0.075,) if li == 'tots' else ()):
                ps.append(put(li, x + w / 2 + g.uniform(-.002, .002), 0, z + g.uniform(-.004, .004), jt=180, fill=(0, 0), cold=0, group=q + 1, chance=0.9))
            x += w
        x += gap
    piece(name, None, None, ps, prisms(ps, lambda p, q: p[3] < -0.05, front=True, whole=True), roof=3)


glasses('row-glasses', 1.0, 3)
glasses('row-glasses-half', 0.5, 4)


# ================================================================ crates
PL = dict(kind=PLAIN, paint=1, gloss=118)


def crate(art, cols, rows, pitch, H, win, mid=False):
    """a moulded crate: a foot, posts between its windows, a printed side, a rim to lift and stack it by, its cells"""
    m = Mesh()
    iw, il, t = cols * pitch / 2 + 0.002, rows * pitch / 2 + 0.002, 0.005
    b = Walls(m, iw + t, il + t, 0.016, 1 if mid else 3)
    base, rim = 0.026, H - 0.020
    if mid:
        for k in range(4):
            h = b.half(k)
            b.flat(k, -h, h, 0, win, 0.002, kind=PLAIN, paint=1, gloss=90, occ=150)
            b.flat(k, -h, h, win, H, 0.003, uv_=uv(art) if k % 2 == 0 else None, **(tx(art, paint=1) if k % 2 == 0 else PL))
            b.corner(k, 0, H, 0.003, **PL)
        b.ring(H, -t - 0.004, 0.003, **PL)
        b.band(H * 0.45, H, -t - 0.004, inside=True, kind=PLAIN, paint=1, gloss=60, occ=130)
        face(m, [(-iw, H * 0.45, -il), (iw, H * 0.45, -il), (iw, H * 0.45, il), (-iw, H * 0.45, il)], (0, 1, 0), kind=PLAIN, paint=1, gloss=40, occ=80)
        return m
    b.band(0, base, 0.003, **{**PL, 'occ': 225})
    b.ring(base, -t, 0.003, **PL)
    b.band(rim, H, 0.005, **PL)
    b.ring(rim, 0.0, 0.005, up=False, **{**PL, 'occ': 150})
    b.ring(H, -t - 0.003, 0.005, **PL)
    b.band(win, H, -t - 0.003, inside=True, **{**PL, 'occ': 165})
    for k in range(4):
        h, n = b.half(k), cols if k % 2 == 0 else rows
        b.corner(k, base, rim, 0.0, **PL)
        b.corner(k, base, win, -t, inside=True, **{**PL, 'occ': 140})
        # the side over the windows: the print, or the handle's hole
        if k % 2 == 0:
            b.flat(k, -h, h, win, rim, 0.0, uv_=uv(art), **tx(art, paint=1))
        else:
            a, y0, y1 = 0.046, H - 0.070, H - 0.038
            for q in ((-h, h, win, y0), (-h, h, y1, rim), (-h, -a, y0, y1), (a, h, y0, y1)):
                b.flat(k, *q, 0.0, **PL)
            (nx, nz), (ux, uz) = SIDES[k]
            for c, w in (([(-a, y0), (a, y0)], (0, 1, 0)), ([(-a, y1), (a, y1)], (0, -1, 0)), ([(-a, y0), (-a, y1)], (ux, 0, uz)), ([(a, y0), (a, y1)], (-ux, 0, -uz))):
                face(m, [b.at(k, *c[0], 0), b.at(k, *c[1], 0), b.at(k, *c[1], -t - 0.003), b.at(k, *c[0], -t - 0.003)], w, **{**PL, 'occ': 190})
        # the windows: a post at each cell's edge
        face(m, [b.at(k, -h, win, 0), b.at(k, h, win, 0), b.at(k, h, win, -t - 0.003), b.at(k, -h, win, -t - 0.003)], (0, -1, 0), **{**PL, 'occ': 130})
        first = -n * pitch / 2 + 0.013
        for q in ((-h, first), (-first, h)):
            b.flat(k, *q, base, win, 0.0, **PL)
            b.flat(k, *q, base, win, -t, inside=True, **{**PL, 'occ': 140})
        for j in range(1, n):
            a, w = -n * pitch / 2 + j * pitch, 0.0065
            b.flat(k, a - w, a + w, base, win, 0.003, **PL)
            b.flat(k, a - w, a + w, base, win, -t, inside=True, **{**PL, 'occ': 140})
            (ux, uz) = SIDES[k][1]
            for s in (-1, 1):
                face(m, [b.at(k, a + s * w, base, 0.003), b.at(k, a + s * w, win, 0.003), b.at(k, a + s * w, win, -t), b.at(k, a + s * w, base, -t)], (s * ux, 0, s * uz), **{**PL, 'occ': 190})
    # its cells
    hi, w = 0.56 * H, 0.0014
    C = {**PL, 'occ': 135}
    for j in range(1, cols):
        x = -cols * pitch / 2 + j * pitch
        for s in (-1, 1):
            face(m, [(x + s * w, 0.012, -il), (x + s * w, 0.012, il), (x + s * w, hi, il), (x + s * w, hi, -il)], (s, 0, 0), **C)
        face(m, [(x - w, hi, -il), (x + w, hi, -il), (x + w, hi, il), (x - w, hi, il)], (0, 1, 0), **PL)
    for j in range(1, rows):
        z = -rows * pitch / 2 + j * pitch
        for s in (-1, 1):
            face(m, [(-iw, 0.012, z + s * w), (iw, 0.012, z + s * w), (iw, hi, z + s * w), (-iw, hi, z + s * w)], (0, 0, s), **C)
        face(m, [(-iw, hi, z - w), (iw, hi, z - w), (iw, hi, z + w), (-iw, hi, z + w)], (0, 1, 0), **PL)
    face(m, [(-iw, 0.012, -il), (iw, 0.012, -il), (iw, 0.012, il), (-iw, 0.012, il)], (0, 1, 0), kind=PLAIN, paint=1, gloss=60, occ=90)
    return m


def cells(what, cols, rows, pitch, **k):
    return [put(what, (i - (cols - 1) / 2) * pitch, 0.013, (j - (rows - 1) / 2) * pitch, jt=180, jp=0.0015, foot=0, **k) for j in range(rows) for i in range(cols)]


for nm, art, li, dims in (('lager', 'lager', 'lager', (4, 3, 0.0775, 0.302, 0.126)), ('stout', 'stout', 'stout', (6, 4, 0.0650, 0.246, 0.100)),
                          ('gold', 'gold', 'gold', (6, 4, 0.0650, 0.252, 0.104)), ('kola', 'kola', 'soft', (6, 4, 0.0650, 0.246, 0.100))):
    c, r, p, *_ = dims
    full = cells(li, c, r, p, group=1, chance=0.97, cold=-2.0)
    near, mid = crate(art, *dims), crate(art, *dims, mid=True)
    piece(f'crate-{nm}', near, mid, full, necks(full), roof=False)
    if nm in ('lager', 'kola'):
        ps = cells(li, c, r, p, group=0, chance=0.66, fill=(0.0, 0.05), off=1.0, cold=0.0)
        piece(f'crate-{nm}-empties', near, mid, ps, necks(ps), roof=False)


# ================================================================ ice
def bed(m, X, Z, y, r=None, lift=0.03, seed=1, n=(8, 6), cuts=None):
    """a heap of broken ice filling an opening: `r` round, else X by Z"""
    g = np.random.default_rng(seed)
    P, T, I = [], [], []
    u = uv('ice')
    span = max(0.50, 2.06 * max(X, Z))
    tex = lambda x, z: (u[0] + (u[2] - u[0]) * (0.5 - x / span), u[1] + (u[3] - u[1]) * (0.5 - z / span))
    if r:
        segs, rings = n
        for q in range(rings + 1):
            for e in range(segs):
                a, rr = 2 * math.pi * e / segs, r * q / rings
                x, z = rr * math.cos(a), rr * math.sin(a)
                P.append((x, y + lift * (1 - (q / rings) ** 2) + (g.uniform(-.006, .006) if 0 < q < rings else 0), z))
                T.append(tex(x, z))
        for q in range(rings):
            for e in range(segs):
                f = (e + 1) % segs
                a, b, c, d = q * segs + e, q * segs + f, (q + 1) * segs + f, (q + 1) * segs + e
                I += ([a, b, c] if q else []) + [a, c, d]
    else:
        nx, nz = n
        for j in range(nz + 1):
            for i in range(nx + 1):
                x, z = X * (2 * i / nx - 1), Z * (2 * j / nz - 1)
                k = (1 - (x / X) ** 4) * (1 - (z / Z) ** 4)
                P.append((x, y + lift * k + g.uniform(-.007, .007) * k, z))
                T.append(tex(x, z))
        for j in range(nz):
            for i in range(nx):
                a = j * (nx + 1) + i
                I += [a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1]
    P, I = np.array(P), np.array(I).reshape(-1, 3)
    f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    I[f[:, 1] < 0] = I[f[:, 1] < 0][:, ::-1]
    keep = np.linalg.norm(f, axis=1) > 1e-9
    I, f = I[keep], np.abs(f[keep]) * np.sign(f[keep]) * np.where(f[keep][:, 1:2] < 0, -1, 1)
    N = np.zeros_like(P)
    for q in range(3):
        np.add.at(N, I[:, q], f)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    N[N[:, 1] < 0.1] = (0, 1, 0)
    m.add(P, N, T, I, **tx('ice', gloss=230))
    return m


def spread(n, X, Z, gap, seed, r=None, edge=0.0):
    """`n` places in an opening no nearer each other than `gap`, the best of many tries"""
    g = np.random.default_rng(seed)
    ps = []
    for _ in range(n):
        best = None
        for _ in range(200):
            if r:
                a, q = g.uniform(0, 2 * math.pi), (r - edge) * math.sqrt(g.uniform(0, 1))
                x, z = q * math.cos(a), q * math.sin(a)
            else:
                x, z = g.uniform(-X + edge, X - edge), g.uniform(-Z + edge, Z - edge)
            d = min([math.hypot(x - a_, z - b_) for a_, b_ in ps] + [9])
            if best is None or d > best[0]:
                best = (d, x, z)
        if best[0] < gap:
            break
        ps.append(best[1:])
    return ps


def tub(mid=False):
    """a galvanised bath, its rim rolled, two rings to carry it by, heaped with ice"""
    m = Mesh()
    s = 12 if mid else 24
    Z = tx('zinc', gloss=150)
    out = [(0.176, 0.0), (0.185, 0.005), (0.196, 0.060), (0.2015, 0.064), (0.203, 0.070), (0.2005, 0.076), (0.2095, 0.146), (0.215, 0.150), (0.2165, 0.156), (0.214, 0.162), (0.2215, 0.212)]
    if mid:
        out = [(0.180, 0.0), (0.2215, 0.212)]
    for h in range(2):
        a = uv('zinc', 0.0 if h == 0 else 1.0, 0, 1.0 if h == 0 else 0.0, 1)
        spin(m, out, s // 2, h * math.pi, (h + 1) * math.pi, a, **Z)
        rim = [(0.2215, 0.212), (0.2290, 0.2125), (0.2325, 0.2185), (0.2290, 0.2245), (0.2220, 0.2250), (0.2175, 0.2200), (0.2080, 0.150)] if not mid else [(0.2215, 0.212), (0.230, 0.219), (0.2175, 0.224), (0.2080, 0.150)]
        spin(m, rim, s // 2, h * math.pi, (h + 1) * math.pi, uv('zinc', 0, 0.80, 1, 0.98), **Z)
    if not mid:
        for sx in (-1, 1):
            face(m, [(sx * 0.2195, 0.170, -0.022), (sx * 0.2195, 0.170, 0.022), (sx * 0.2235, 0.200, 0.022), (sx * 0.2235, 0.200, -0.022)], (sx, 0, 0), uv('zinc', 0.1, 0.1, 0.2, 0.3), **Z)
            pts = [(sx * (0.226 + 0.004 * math.sin(t)), 0.186 - 0.052 * math.sin(t), 0.040 * math.cos(t)) for t in np.linspace(0, math.pi, 8)]
            for a, b in zip(pts, pts[1:] + pts[:1]):
                m.tube(a, b, 0.0036, 5, kind=PLAIN, colour='#9aa0a3', gloss=170)
    # (as many corners as the wall it lies in, or it comes out through its flats)
    bed(m, 0, 0, 0.160, 0.2100 if mid else 0.211, 0.034, n=(12, 2) if mid else (24, 5))
    return m


def in_ice(what, places, y, R, depth, cold=(0.85, 1.0), seed=0, stand=0.35, spill=26, **k):
    """drinks pushed into ice: most upright and turned outward a little, some laid over. `places`: where they come out of it"""
    g = np.random.default_rng(seed)
    ps = []
    for i, (x, z) in enumerate(places):
        far = math.hypot(x / R[0], z / R[1])
        lean = g.uniform(4, 10) + spill * far ** 2 * g.uniform(0.5, 1.0)
        to = math.degrees(math.atan2(x, z)) + g.uniform(-30, 30)
        down = depth * g.uniform(0.85, 1.1)
        off = down * math.tan(D2(lean))
        ps.append(put(what, x - off * math.sin(D2(to)), y - down, z - off * math.cos(D2(to)), turn=g.uniform(-180, 180), jt=60, lean=lean, to=to, cold=float(g.uniform(*cold)), group=i + 1, chance=0.95, foot=0, **k))
    return ps


def lumps(places, y, n, X, Z, seed, r=None, size=(0.011, 0.020), dome=0.03):
    """loose ice on the bed, none of it through the side (`r`, or `X` and `Z`: the wall)"""
    g = np.random.default_rng(seed)
    ps = []
    while len(ps) < n:
        h = g.uniform(*size)
        e = 1.75 * h
        if r:
            a, q = g.uniform(0, 2 * math.pi), (r - e) * math.sqrt(g.uniform(0, 1))
            x, z = q * math.cos(a), q * math.sin(a)
            k = 1 - (q / r) ** 2
        else:
            x, z = g.uniform(-X + e, X - e), g.uniform(-Z + e, Z - e)
            k = (1 - (x / X) ** 4) * (1 - (z / Z) ** 4)
        ps.append(lump(x, y + dome * k + 0.004, z, h))
    return places + ps


BATH = lambda y: float(np.interp(y, (0, 0.150, 0.220), (0.174, 0.207, 0.2165)))
for nm, li in (('beer', 'cold-beer'), ('soft', 'cold-soft')):
    ps = fit(in_ice(li, spread(9, 0, 0, 0.082, 11 if nm == 'beer' else 12, r=0.205, edge=0.034), 0.172, (0.2, 0.2), 0.115, seed=21 if nm == 'beer' else 22), BATH, 0.224)
    piece(f'tub-{nm}', tub(), tub(True), lumps(ps, 0.158, 110, 0, 0, 31, r=0.207, size=(0.009, 0.020)), prisms(ps, sides=3, out=True), roof=False)


def coolbox(mid=False):
    """a cool box with its lid thrown back: a moulded shell in the stand's colour, a white liner, ice"""
    m = Mesh()
    W = dict(kind=PLAIN, colour='#e9e7e0', gloss=150)
    n = 1 if mid else 3
    b = Walls(m, 0.300, 0.200, 0.036, n)
    b.band(0.012, 0.296, -0.016, 0.0, sides=(1, 2, 3), **PL)
    # the front: its maker's word
    h = b.half(0)
    o = lambda y: -0.016 + 0.016 * (y - 0.012) / 0.284
    a, y0, y1 = 0.210, 0.062, 0.245
    b.flat(0, -h, h, 0.012, y0, o(0.012), o(y0), **PL)
    b.flat(0, -h, h, y1, 0.296, o(y1), o(0.296), **PL)
    b.flat(0, -h, -a, y0, y1, o(y0), o(y1), **PL)
    b.flat(0, a, h, y0, y1, o(y0), o(y1), **PL)
    b.flat(0, -a, a, y0, y1, o(y0), o(y1), uv_=uv('cold'), **tx('cold', paint=1))
    b.ring(0.012, -0.036, -0.016, up=False, **{**PL, 'occ': 90})
    b.band(0.296, 0.322, 0.006, **W)
    b.ring(0.296, 0.0, 0.006, up=False, **{**W, 'occ': 150})
    b.ring(0.322, -0.030, 0.006, **W)
    b.band(0.215, 0.322, -0.034, -0.030, inside=True, **{**W, 'occ': 210})
    if not mid:
        for s in (-1, 1):
            m.box((s * 0.314, 0.262, 0), (0.020, 0.024, 0.120), **W)
            for z in (-0.052, 0.052):
                m.box((s * 0.306, 0.244, z), (0.016, 0.030, 0.014), skip='Y', **W)
        for x in (-0.2, 0.2):
            m.box((x, 0.318, 0.209), (0.050, 0.030, 0.012), **{**W, 'occ': 210})
    bed(m, 0.268, 0.168, 0.226, lift=0.022, n=(5, 3) if mid else (10, 7), seed=2)
    # the lid, hinged at the back
    q = Mesh()
    l = Walls(q, 0.303, 0.203, 0.036, n)
    l.band(0.0, 0.040, 0.0, -0.004, **PL)
    l.ring(0.040, -0.036, -0.004, **PL)
    s0, s1 = 0.303 - 0.036, 0.203 - 0.036
    face(q, [(-s0, 0.040, -s1), (s0, 0.040, -s1), (s0, 0.040, s1), (-s0, 0.040, s1)], (0, 1, 0), uv('plastic'), **tx('plastic', paint=1))
    l.ring(0.0, -0.034, 0.0, up=False, **W)
    l.band(0.0, 0.010, -0.034, inside=True, **{**W, 'occ': 190}) if not mid else None
    y = 0.010 if not mid else 0.0
    l.ring(y, -0.036, -0.034, up=False, **{**W, 'occ': 215})
    face(q, [(-s0, y, -s1), (s0, y, -s1), (s0, y, s1), (-s0, y, s1)], (0, -1, 0), **{**W, 'occ': 225})
    # (its hinge is its back lower edge)
    lay(m, lay(Mesh(), q, (0, 0, -0.203)), (0, 0.328, 0.212), rx(D2(104)))
    return m


BOX = lambda y: (0.268, 0.168)
ps = fit(in_ice('cold-soft', [(x, z) for z in (-0.085, 0.0, 0.085) for x in (-0.215, -0.13, -0.045, 0.045, 0.13, 0.215)], 0.236, (0.26, 0.16), 0.135, seed=23, spill=14), BOX, 0.322)
piece('cooler', coolbox(), coolbox(True), lumps(ps, 0.224, 150, 0.268, 0.168, 32, dome=0.022, size=(0.009, 0.020)), prisms(ps, sides=3, out=True), roof=False)
ps = in_ice('cold-beer', [(x + (0.03 if j % 2 else 0), z) for j, z in enumerate((-0.09, 0.0, 0.09)) for x in (-0.22, -0.13, -0.04, 0.05, 0.14, 0.205)], 0.236, (0.26, 0.16), 0.150, seed=24, spill=14)
fit(ps, BOX, 0.322)
piece('cooler-beer', coolbox(), coolbox(True), lumps(ps, 0.224, 150, 0.268, 0.168, 33, dome=0.022, size=(0.009, 0.020)), prisms(ps, sides=3, out=True), roof=False)


# ================================================================ on the counter
def tray(mid=False):
    m = Mesh()
    s = 12 if mid else 32
    T = tx('tray', gloss=210)
    spin(m, [(0.0, 0.0045), (0.154, 0.0045)][::-1], s, planar=('tray', 0.40), **T)
    spin(m, [(0.154, 0.0045), (0.166, 0.0065), (0.178, 0.019), (0.1835, 0.0205)] if not mid else [(0.154, 0.0045), (0.183, 0.020)], s, inside=True, planar=('tray', 0.40), **T)
    spin(m, [(0.150, 0.0), (0.168, 0.0035), (0.1805, 0.0165), (0.1845, 0.0190), (0.1835, 0.0205)] if not mid else [(0.150, 0.0), (0.184, 0.0195)], s, planar=('tray', 0.40), **T)
    return m


g = np.random.default_rng(8)
ps = [put('bottle', 0.0, 0.005, 0.030, turn=8, off=0.0, fill=(0.35, 0.8), group=1, cold=0)]
ps += [put('tots', 0.117 * math.cos(a), 0.005, 0.117 * math.sin(a), jt=180, fill=(0.0, 1.0) if i in (2, 6) else (0.78, 1.0), group=2, cold=0) for i, a in enumerate(np.linspace(0.35, 2 * math.pi + 0.35, 10)[:-1])]
piece('tray-tots', tray(), tray(True), ps, prisms(ps, out=True))


def pouch(m, at, R, n=(3, 5), back=True, w=0.060, h=0.095, fat=0.0052, wob=0.0, g=None):
    """a sachet, full: sealed flat at its head and foot, blown between"""
    nx, ny = n
    grid = lambda s: np.array([[(w * (i / nx - 0.5) * (1 - 0.05 * math.sin(math.pi * j / ny)), h * j / ny,
                                 s * (fat * math.sin(math.pi * min(1, max(0, (j / ny - 0.08) / 0.84))) ** 0.6 * math.cos(math.pi * (i / nx - 0.5) * 0.98) ** 0.7 + 0.0002) + wob * math.sin(j / ny * 5 + i))
                                for i in range(nx + 1)] for j in range(ny + 1)])
    for s, name in ((-1, 'sachet'), (1, 'sachet-back')):
        if s > 0 and not back:
            continue
        P = grid(s)
        du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
        N = np.cross(du, dv)
        N *= s * np.sign(N[..., 2:3] + 1e-12)
        N /= np.linalg.norm(N, axis=-1, keepdims=True)
        u = uv(name)
        T = [(u[0] + (u[2] - u[0]) * ((1 - i / nx) if s < 0 else i / nx), u[3] + (u[1] - u[3]) * j / ny) for j in range(ny + 1) for i in range(nx + 1)]
        I = []
        for j in range(ny):
            for i in range(nx):
                a = j * (nx + 1) + i
                q = [a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1]
                I += q if s > 0 else q[::-1]
        o = Mesh().add(P.reshape(-1, 3), N.reshape(-1, 3), T, I, **tx(name, gloss=200))
        lay(m, o, at, R)
    return m


def carton(mid=False):
    """fifty sachets in their box, its lid folded back to stand behind them"""
    m = Mesh()
    w, d, h, t = 0.152, 0.104, 0.068, 0.0016
    K = dict(kind=PLAIN, colour='#17130f', gloss=70)
    face(m, [(w / 2, 0, -d / 2), (-w / 2, 0, -d / 2), (-w / 2, h, -d / 2), (w / 2, h, -d / 2)], (0, 0, -1), uv('carton'), **tx('carton', gloss=90))
    face(m, [(w / 2, 0, d / 2), (-w / 2, 0, d / 2), (-w / 2, h * 2 + 0.004, d / 2 + 0.010), (w / 2, h * 2 + 0.004, d / 2 + 0.010)], (0, 0, 1), **K)
    face(m, [(w / 2, h + 0.004, d / 2 - 0.001), (-w / 2, h + 0.004, d / 2 - 0.001), (-w / 2, h * 2 + 0.004, d / 2 + 0.008), (w / 2, h * 2 + 0.004, d / 2 + 0.008)], (0, 0, -1), uv('carton'), **tx('carton', gloss=90))
    for s in (-1, 1):
        face(m, [(s * w / 2, 0, -d / 2), (s * w / 2, 0, d / 2), (s * w / 2, h, d / 2), (s * w / 2, h, -d / 2)], (s, 0, 0), **K)
        if not mid:
            face(m, [(s * (w / 2 - t), 0, -d / 2), (s * (w / 2 - t), 0, d / 2), (s * (w / 2 - t), h, d / 2), (s * (w / 2 - t), h, -d / 2)], (-s, 0, 0), kind=PLAIN, colour='#b9a888', gloss=30, occ=170)
    if mid:
        face(m, [(-w / 2, h * 1.2, -d / 2 + 0.01), (w / 2, h * 1.2, -d / 2 + 0.01), (w / 2, h * 1.35, d / 2), (-w / 2, h * 1.35, d / 2)], (0, 1, -0.3), kind=PLAIN, colour='#d9a52a', gloss=150)
        return m
    face(m, [(w / 2, 0, -d / 2 + t), (-w / 2, 0, -d / 2 + t), (-w / 2, h, -d / 2 + t), (w / 2, h, -d / 2 + t)], (0, 0, 1), kind=PLAIN, colour='#b9a888', gloss=30, occ=170)
    g = np.random.default_rng(14)
    for sx in (-1, 1):
        for i in range(8):
            z = -d / 2 + 0.014 + i * 0.0098
            pouch(m, (sx * 0.0375 + g.uniform(-.002, .002), 0.002 + g.uniform(0, 0.010) + 0.0012 * i, z), rx(D2(g.uniform(7, 13))) @ rz(D2(g.uniform(-3, 3))), n=(2, 4), back=i == 7, g=g)
    return m


piece('sachet-box', carton(), carton(True))


def hung(cols=6, rows=5, mid=False):
    """strips of sachets as they come off the roll, hung by their heads"""
    m = Mesh()
    g = np.random.default_rng(15)
    if mid:
        for c in range(cols):
            x = (c - (cols - 1) / 2) * 0.066
            u = uv('sachet')
            for s in (-1, 1):
                face(m, [(x + 0.029, 0, s * 0.004), (x - 0.029, 0, s * 0.004), (x - 0.029, rows * 0.095, s * 0.004), (x + 0.029, rows * 0.095, s * 0.004)], (0, 0, s), (u[0], u[1], u[2], u[3]), **tx('sachet', gloss=200))
        return m
    for c in range(cols):
        x, sway = (c - (cols - 1) / 2) * 0.066, g.uniform(-2.5, 2.5)
        off = g.uniform(-.006, .006)
        for r in range(rows):
            pouch(m, (x + math.sin(D2(sway)) * r * 0.095 * 0.4, r * 0.0935, off + 0.004 * math.sin(r * 1.7 + c)), ry(D2(g.uniform(-9, 9))) @ rx(D2(g.uniform(-2, 2))), n=(2, 3), back=True, g=g)
    m.tube((-cols * 0.033 - 0.02, rows * 0.0935 + 0.004, 0), (cols * 0.033 + 0.02, rows * 0.0935 + 0.004, 0), 0.0016, 4, kind=PLAIN, colour='#3a3a3c', gloss=140)
    return m


piece('sachets-hung', hung(), hung(mid=True))


def display(mid=False):
    """a stepped stand for the counter, its card over the top step"""
    m = Mesh()
    w, d, up, y0 = 0.38, 0.080, 0.060, 0.012
    WD = tx('wood', gloss=170)
    K = dict(kind=PLAIN, colour='#17130f', gloss=110)
    for s in range(3):
        y, z0, z1 = y0 + s * up, -0.120 + s * d, -0.120 + (s + 1) * d
        face(m, [(w / 2, y, z0), (-w / 2, y, z0), (-w / 2, y, z1), (w / 2, y, z1)], (0, 1, 0), uv('wood', 0, 0.02 + 0.3 * s, 1, 0.30 + 0.3 * s), **WD)
        face(m, [(w / 2, y - (up if s else y0), z0), (-w / 2, y - (up if s else y0), z0), (-w / 2, y, z0), (w / 2, y, z0)], (0, 0, -1), **{**K, 'occ': 200})
        if not mid:
            # a brass line along each step's edge
            face(m, [(w / 2, y - 0.006, z0 - 0.0008), (-w / 2, y - 0.006, z0 - 0.0008), (-w / 2, y, z0 - 0.0008), (w / 2, y, z0 - 0.0008)], (0, 0, -1), kind=PLAIN, colour='#d6a437', gloss=205)
        for sx in (-1, 1):
            face(m, [(sx * w / 2, 0, z0), (sx * w / 2, 0, z1), (sx * w / 2, y, z1), (sx * w / 2, y, z0)], (sx, 0, 0), **K)
    zb, t, hi = 0.120, 0.008, 0.440
    face(m, [(w / 2, 0, zb + t), (-w / 2, 0, zb + t), (-w / 2, hi, zb + t), (w / 2, hi, zb + t)], (0, 0, 1), **K)
    face(m, [(w / 2, y0 + 2 * up, zb), (-w / 2, y0 + 2 * up, zb), (-w / 2, hi - 0.154, zb), (w / 2, hi - 0.154, zb)], (0, 0, -1), **{**K, 'occ': 190})
    face(m, [(w / 2, hi - 0.154, zb), (-w / 2, hi - 0.154, zb), (-w / 2, hi, zb), (w / 2, hi, zb)], (0, 0, -1), uv('card'), **tx('card', gloss=140))
    for sx in (-1, 1):
        face(m, [(sx * w / 2, 0, zb), (sx * w / 2, 0, zb + t), (sx * w / 2, hi, zb + t), (sx * w / 2, hi, zb)], (sx, 0, 0), **K)
    face(m, [(-w / 2, hi, zb), (w / 2, hi, zb), (w / 2, hi, zb + t), (-w / 2, hi, zb + t)], (0, 1, 0), **K)
    return m


ps = [put('mini', (i - 3.5) * 0.0455, 0.012 + 0.060 * s, -0.080 + 0.080 * s, jt=7, group=1, chance=0.93, cold=0) for s in range(2) for i in range(8)]
ps += [put('flask', (i - 2) * 0.073, 0.132, 0.082, jt=5, group=2, chance=0.95, cold=0) for i in range(5)]
piece('display', display(), display(True), ps, prisms(ps, front=True))


# ---------------------------------------------------------------- what somebody is drinking: a round of it
def limes(m, places, n=12):
    """a slice of lime over a glass's lip: x, y, z, its turn; `n` corners round it, and under twelve no peel's edge"""
    for x, y, z, t in places:
        o = Mesh()
        for s in (-1, 1):
            r = 0.019
            P = [(0, 0, s * 0.0022)] + [(r * math.cos(a), r * math.sin(a), s * 0.0022) for a in np.linspace(0, 2 * math.pi, n + 1)]
            L = uv('lime')
            T = [(L[0] + (L[2] - L[0]) * (0.5 - s * q[0] / (2 * 0.0195)), L[1] + (L[3] - L[1]) * (0.5 - q[1] / (2 * 0.0195))) for q in P]
            I = [q for e in range(1, n + 1) for q in ((0, e, e + 1) if s > 0 else (0, e + 1, e))]
            o.add(P, [(0, 0, s)] * len(P), T, I, **tx('lime', gloss=170))
        if n < 12:
            lay(m, o, (x, y, z), ry(D2(t)) @ rz(D2(20)))
            continue
        P, N, I = [], [], []
        for e in range(13):
            a = 2 * math.pi * e / 12
            for s in (-1, 1):
                P.append((0.0196 * math.cos(a), 0.0196 * math.sin(a), s * 0.0023))
                N.append((math.cos(a), math.sin(a), 0))
        for e in range(12):
            I += [2 * e, 2 * e + 2, 2 * e + 3, 2 * e, 2 * e + 3, 2 * e + 1]
        o.add(P, N, None, I, kind=PLAIN, colour='#3f7f24', gloss=150)
        lay(m, o, (x, y, z), ry(D2(t)) @ rz(D2(20)))
    return m


def straws(m, places, r=0.0030, n=6):
    for x, y, z, tx_, tz, L, c in places:
        m.tube((x, y, z), (x + L * tx_, y + L * math.sqrt(max(0, 1 - tx_ * tx_ - tz * tz)), z + L * tz), r, n, kind=PLAIN, colour=c, gloss=120)
    return m


H = lambda n: dr.D[n]['H'] / 1000
# two beers, poured
ps = [put('lager', -0.135, 0, 0.055, turn=20, off=1, fill=(0.15, 0.55), group=1), put('beer-pour', -0.040, 0, -0.030, turn=100, jt=42, fill=(0.65, 1.0), group=2),
      put('lager', 0.125, 0, 0.070, turn=-25, off=1, fill=(0.35, 0.8), group=1), put('beer-pour', 0.060, 0, -0.045, turn=68, jt=40, fill=(0.35, 0.95), group=2)]
fallen = lambda li, x, z, group=0: put(li, x, 0, z, jt=180, jp=0.012, cold=0, group=group)
piece('served-beer', None, None, ps + [fallen('crowns-lager', -0.105, -0.085), fallen('crowns-lager', 0.055, 0.085)], prisms(ps, sides=4, out=True))
# a bottle between glasses, with ice and lime
# (and lighter for the middle mesh, which has them for every table there is: straws of three sides, a lime of six)
m, mid_ = (straws(limes(Mesh(), [(-0.158, H('highball') + 0.004, -0.050, 70)], 2 * n), [
    (-0.128, 0.018, -0.052, 0.10, 0.10, 0.205, '#d8343a'), (0.034, 0.018, 0.060, -0.12, 0.06, 0.205, '#2f7fd0')], n=n) for n in (6, 3))
ps = [put('mix-bottle', 0.115, 0, 0.055, turn=-15, off=1, fill=(0.3, 0.75), group=1), put('lime-pour', -0.125, 0, -0.045, jt=0, jp=0, fill=(0.7, 1.0), group=2, cold=0.5),
      put('straw-pour', 0.030, 0, 0.062, jt=0, jp=0, fill=(0.45, 0.9), group=2, cold=0.5), put('straight', 0.070, 0, -0.070, jt=180, fill=(0.3, 0.9), group=3)]
piece('served-mixed', m, mid_, ps, prisms(ps, out=True))
# cups
m, mid_ = (straws(Mesh(), [(-0.115, 0.012, 0.010, 0.16, 0.05, 0.185, '#f2f0ea'), (0.008, 0.012, -0.050, 0.10, -0.12, 0.185, '#d8343a'), (0.118, 0.012, 0.030, -0.14, 0.06, 0.185, '#f2f0ea')], n=n) for n in (6, 3))
ps = [put('cups', -0.110, 0, 0.012, jt=0, jp=0, fill=(0.55, 1.0), group=1, cold=0.45), put('cups', 0.0, 0, -0.045, jt=0, jp=0, fill=(0.3, 1.0), group=2, cold=0.45), put('cups', 0.110, 0, 0.034, jt=0, jp=0, fill=(0.6, 1.0), group=3, cold=0.45)]
piece('served-cups', m, mid_, ps, prisms(ps, out=True))
# minerals and water on a table
ps = [put('soft', -0.12, 0, 0.03, turn=30, off=1, fill=(0.3, 0.95), group=1), put('soft', 0.05, 0, -0.06, turn=-40, off=1, fill=(0.2, 0.9), group=2), put('water', 0.13, 0, 0.05, turn=12, fill=(0.5, 1.0), group=3)]
piece('served-soft', None, None, ps + [fallen('crowns-soft', -0.03, 0.05, 1)], prisms(ps, out=True))
# round a table of four, a drink before each of them
g = np.random.default_rng(77)
ps = []
for q, (x, z) in enumerate([(-0.34, 0.19), (0.32, 0.20), (-0.30, -0.19), (0.34, -0.20)]):
    s = 1 if z > 0 else -1
    li = ('beers', 'soft', 'beers', 'pet')[q]
    ps.append(put(li, x + 0.07, 0, z - s * 0.06, turn=float(g.uniform(-180, 180)), jt=40, off=0 if li == 'pet' else 1, fill=(0.1, 0.95), group=q + 1, chance=0.85))
    ps.append(put(('beer-pour', 'mixed-pour', 'cups', 'mixed-pour')[q], x - 0.03, 0, z, turn=-149, jt=60, fill=(0.15, 1.0), group=q + 5, chance=0.75))
piece('table-round', None, None, ps + [fallen('crowns-beers', -0.18, 0.06, 1), fallen('crowns-soft', 0.12, -0.04, 2)], prisms(ps, out=True))


def cupsleeves(mid=False):
    """plastic cups, nested, on their mouths; one by itself"""
    m = Mesh()
    s = 7 if mid else 16
    for x, z, n, t in ((-0.052, 0.02, 1.0, 0.3), (0.050, 0.028, 0.62, 1.1)):
        h = 0.290 * n
        v = uv('sleeve', 0, 1 - n, 1, 1)
        # (a leaning pile: no two are straight)
        o = Mesh()
        spin(o, [(0.0462, 0.0), (0.0455, h)], s, uv_=v, **tx('sleeve', gloss=190))
        spin(o, [(0.0445, h), (0.0305, h + 0.098), (0.0290, h + 0.1005), (0.0, h + 0.1005)] if not mid else [(0.0445, h), (0.030, h + 0.10), (0.0, h + 0.10)], s, kind=PLAIN, colour='#dfe7ea', gloss=205)
        lay(m, o, (x, 0, z), rz(D2(1.2 if x < 0 else -0.8)) @ ry(t))
    return m


ps = [put('cups', 0.012, 0, -0.072, jt=180, fill=(0, 0), cold=0, chance=0.8)]
piece('cups', cupsleeves(), cupsleeves(True), ps)

# straws in a glass, for the counter
g = np.random.default_rng(9)
m = Mesh()
for i in range(16):
    a, r = g.uniform(0, 2 * math.pi), 0.022 * math.sqrt(g.uniform(0, 1))
    straws(m, [(r * math.cos(a), 0.016, r * math.sin(a), 0.055 * math.cos(a) + g.uniform(-.03, .03), 0.055 * math.sin(a) + g.uniform(-.03, .03), 0.215, ['#d8343a', '#f2f0ea', '#2f7fd0', '#2e9a4c', '#e9b620'][i % 5])])
piece('straws', m, m, [put('tumblers', 0, 0, 0, jt=0, jp=0, fill=(0, 0), cold=0)])


# ================================================================ a fridge with a glass door
SHELF = (0.150, 0.472, 0.770, 1.062, 1.354)


def fridge(mid=False):
    m = Mesh()
    hx, hz = 0.300, 0.290
    W = dict(kind=PLAIN, colour='#f1f1ee', gloss=150)
    K = dict(kind=PLAIN, colour='#1b1d1f', gloss=130)
    b = Walls(m, hx, hz, 0.014, 1 if mid else 2)
    b.band(0.05, 1.90, 0.0, sides=(1, 2, 3), **PL)
    b.ring(1.90, -0.014, 0.0, **PL)
    face(m, [(-hx + 0.014, 1.90, -hz + 0.014), (hx - 0.014, 1.90, -hz + 0.014), (hx - 0.014, 1.90, hz - 0.014), (-hx + 0.014, 1.90, hz - 0.014)], (0, 1, 0), **PL)
    h = b.half(0)
    # its front: the grille, the door's frame, the lit head
    b.flat(0, -h, h, 0.05, 0.125, -0.004, **K)
    b.flat(0, -h, h, 1.640, 1.665, -0.002, **K)
    x0, x1, y0, y1 = -0.262, 0.262, 0.150, 1.615
    for q in ((-h, h, 0.125, y0), (-h, h, y1, 1.640), (-h, x0, y0, y1), (x1, h, y0, y1)):
        b.flat(0, *q, 0.004, **K)
    face(m, [(h, 1.665, -hz - 0.002), (-h, 1.665, -hz - 0.002), (-h, 1.895, -hz - 0.002), (h, 1.895, -hz - 0.002)], (0, 0, -1), uv('head'), layer=0, kind=TEX, gloss=190)
    # inside: white walls going back
    back = 0.210
    I = {**W, 'gloss': 110}
    face(m, [(x1, y0, back), (x0, y0, back), (x0, y1, back), (x1, y1, back)], (0, 0, -1), **{**I, 'occ': 205})
    for s in (-1, 1):
        face(m, [(s * x1, y0, -hz), (s * x1, y0, back), (s * x1, y1, back), (s * x1, y1, -hz)], (-s, 0, 0), **{**I, 'occ': 220})
    face(m, [(x0, y0 - 0.002, -hz), (x1, y0 - 0.002, -hz), (x1, y0 - 0.002, back), (x0, y0 - 0.002, back)], (0, 1, 0), **{**I, 'occ': 190})
    face(m, [(x0, y1, -hz), (x1, y1, -hz), (x1, y1, back), (x0, y1, back)], (0, -1, 0), **{**I, 'occ': 200})
    # a lamp down each side of the door
    for s in (-1, 1):
        face(m, [(s * 0.258, 0.20, -hz + 0.012), (s * 0.244, 0.20, -hz + 0.004), (s * 0.244, 1.57, -hz + 0.004), (s * 0.258, 1.57, -hz + 0.012)], (-s, 0, 0.6), kind=GLOW, colour='#f4fbff', gloss=90)
    # the shelves: wires, a rail at the front
    for y in SHELF[1:]:
        if mid:
            face(m, [(x0, y - 0.002, -hz + 0.03), (x1, y - 0.002, -hz + 0.03), (x1, y - 0.002, back), (x0, y - 0.002, back)], (0, 1, 0), **{**W, 'occ': 200})
            continue
        m.box((0, y - 0.006, -hz + 0.034), (0.520, 0.010, 0.006), skip='xX', **W)
        for i in range(15):
            x = (i - 7) * 0.0355
            face(m, [(x - 0.0016, y - 0.0015, -hz + 0.034), (x + 0.0016, y - 0.0015, -hz + 0.034), (x + 0.0016, y - 0.0015, back), (x - 0.0016, y - 0.0015, back)], (0, 1, 0), **W)
        face(m, [(x1, y - 0.030, -hz + 0.0295), (x0, y - 0.030, -hz + 0.0295), (x0, y - 0.004, -hz + 0.0295), (x1, y - 0.004, -hz + 0.0295)], (0, 0, -1), kind=PLAIN, colour='#b5161d', gloss=120)
    # the door's glass and its handle; its feet
    m.quad([(x1, y0, -hz - 0.002), (x0, y0, -hz - 0.002), (x0, y1, -hz - 0.002), (x1, y1, -hz - 0.002)], kind=CLEAR, colour='#dfeaee', gloss=246)
    if not mid:
        m.box((-0.281, 0.95, -hz - 0.030), (0.016, 0.46, 0.012), **{**K, 'gloss': 190})
        for y in (0.76, 1.14):
            m.box((-0.281, y, -hz - 0.014), (0.012, 0.018, 0.024), skip='zZ', **K)
        for j in range(3):
            b.flat(0, -0.24, 0.24, 0.064 + j * 0.018, 0.073 + j * 0.018, -0.0025, kind=PLAIN, colour='#050506', gloss=20)
        for x in (-0.25, 0.25):
            for z in (-0.24, 0.24):
                m.box((x, 0.026, z), (0.04, 0.052, 0.04), skip='yY', **K)
    return m


ps = []
for s, (y, li) in enumerate(zip(SHELF, ('beers', 'soft', 'pet', 'pet', 'cans'))):
    w = width(li) + 0.004
    n = int(0.505 / w)
    for i in range(n):
        for j, z in enumerate((-0.205, -0.125, -0.045)):
            ps.append(put(li, (i - (n - 1) / 2) * 0.505 / n, y + 0.0005, z, jt=14, group=s * 8 + i // 2 + 1, cold=0.42, chance=(0.86, 0.95, 0.98)[j], foot=0))
piece('fridge', fridge(), fridge(True), ps, prisms(ps, lambda p, k: k % 3 == 1, front=True, sides=3, whole=True), roof=2, replace=True)


# ================================================================ on a head, or on the ground by the road
def pan(mid=False, metal=True, Rt=0.232, Rb=0.165, H_=0.112):
    """a head pan: beaten aluminium, or plastic in the seller's colour"""
    m = Mesh()
    s = 12 if mid else 28
    K = tx('alu', gloss=170) if metal else dict(kind=PLAIN, paint=1, gloss=140)
    out = [(0.0, 0.0), (Rb - 0.012, 0.0), (Rb, 0.006), (Rt - 0.010, H_ - 0.006), (Rt + 0.006, H_ - 0.001), (Rt + 0.010, H_ + 0.003), (Rt + 0.006, H_ + 0.0055), (Rt - 0.012, H_)]
    ins = [(0.0, 0.0045), (Rb - 0.014, 0.0045), (Rb - 0.003, 0.010), (Rt - 0.012, H_)]
    if mid:
        out, ins = [(Rb, 0.0), (Rt + 0.008, H_)], [(0.0, 0.0045), (Rb - 0.01, 0.0045), (Rt + 0.008, H_)]
    spin(m, out, s, planar=('alu', 0.60) if metal else None, **K)
    spin(m, ins, s, inside=True, planar=('alu', 0.60) if metal else None, **({**K, 'occ': 215}))
    return m


def packed(what, r, y, seed, over, cold, pitch, H_, of=None, **k):
    """bottles standing close in a pan, and a few laid over them"""
    g = np.random.default_rng(seed)
    ps = []
    for j in range(-4, 5):
        for i in range(-4, 5):
            x, z = (i + 0.5 * (j % 2)) * pitch, j * pitch * 0.866
            q = math.hypot(x, z)
            if q <= r:
                ps.append(put(what, x + g.uniform(-.003, .003), y, z + g.uniform(-.003, .003), turn=g.uniform(-180, 180), jt=60, lean=13 * (q / r) ** 2 + g.uniform(0, 3), to=math.degrees(math.atan2(x, z)), cold=cold, group=len(ps) % (of or 99) + 1, chance=0.97, foot=0, **k))
    for i in range(over):
        a = 2 * math.pi * i / over + g.uniform(-.3, .3)
        # (lying, its neck to the middle: across the shoulders of those that stand)
        q = r * 0.86
        ps.append(put(what, q * math.sin(a), y + H_ + 0.030, q * math.cos(a), turn=0, jt=80, lean=84 + g.uniform(-5, 5), to=math.degrees(a) + 180 + g.uniform(-22, 22), cold=cold, group=(3 * i + 2) % (of or 99) + 1, chance=0.9, foot=0, **k))
    return ps


for nm, li, metal, H_, of, seed in (('load-water', 'water', False, 0.150, None, 61), ('load-drinks', 'head', True, 0.150, 5, 62)):
    ps = fit(packed(li, 0.150, 0.006, seed, 4 if nm == 'load-water' else 3, 0.75, 0.0685, H_, of), lambda y: float(np.interp(y, (0.0045, 0.010, 0.112), (0.151, 0.162, 0.220))), 0.116)
    piece(nm, pan(metal=metal), pan(True, metal), ps, prisms(ps, sides=3, out=True), roof=False, replace=True)

# ================================================================ the juice machine's three tanks (the machine: tools/trade/stands/pieces.py `dispenser`)
def tanks(name, what, seed):
    """each with one juice, to its own level; far off a box of it and, over that, the pale of an empty tank"""
    g = np.random.default_rng(seed)
    d = dr.D['tank-pine']
    r, deep, H_ = 0.0924, 0.0924 * d['flat'], d['H'] / 1000
    ps, far = [], Mesh()
    for x, n in zip((0.2056, 0.0053, -0.1990), what):
        f = float(g.uniform(0.62, 0.97))
        at = (x, 0.3729, -0.0418)
        ps.append(put(f'tank-{n}', *at, jt=0, jp=0, fill=(f, f), cold=0.58, foot=0))
        y = at[1] + d['fill'] / 1000 * f
        far.box((x, (at[1] + y) / 2, at[2]), (2 * r, y - at[1], 2 * deep), skip='yY', kind=PLAIN, colour=srgb(seen(f'tank-{n}')[0]), gloss=0)
        far.box((x, (y + at[1] + H_) / 2, at[2]), (2 * r, at[1] + H_ - y, 2 * deep), skip='yY', kind=PLAIN, colour='#b4bab6', gloss=200)
    piece(name, None, None, ps, far)


for i, (nm, what) in enumerate((('juice-berry', ('sobolo', 'punch', 'pine')), ('juice-orange', ('orange', 'pine', 'sobolo')), ('juice-sobolo', ('sobolo', 'ginger', 'lamugin')), ('juice-tiger', ('pine', 'tiger', 'asaana')))):
    tanks(nm, what, 50 + i)

# ================================================================ the old pieces' names, in the new bottles (recipes that ask for them, saved stands)
for nm, li, sd in (('bottle-row', 'home', 41), ('bottle-row-sobolo', 'home', 42), ('bottle-row-water', 'pet', 43)):
    g = np.random.default_rng(sd)
    n = 6
    ps = [put(li, (i - (n - 1) / 2) * 0.072, 0, g.uniform(-.008, .008), jt=30, group=1 + (i // 2 if nm != 'bottle-row-sobolo' else i // 3), chance=0.96) for i in range(n)]
    piece(nm, None, None, ps, prisms(ps, sides=3, out=True), replace=True)
piece('cup-stack', cupsleeves(), cupsleeves(True), [put('cups', 0.012, 0, -0.072, jt=180, fill=(0, 0), cold=0, chance=0.8)], replace=True)
# what stands by the food: the squeezed, the shaken, the jar from home; oil by the bottle, most of it palm oil in bottles that held water
ps = [put('ketchup', -0.125, 0, 0.0, jt=35, fill=(0.80, 1.0), cold=0, chance=0.95), put('mayo', -0.035, 0, 0.018, jt=40, fill=(0.70, 1.0), cold=0, chance=0.9),
      put('hot-sauce', 0.045, 0, -0.012, jt=60, fill=(0.35, 0.95), cold=0, chance=0.95), put('shito', 0.118, 0, 0.012, jt=50, fill=(0.55, 1.0), cold=0, chance=0.9)]
piece('sauce-bottles', None, None, ps, prisms(ps, out=True), replace=True)
g = np.random.default_rng(44)
ps = [put('oils', (i - 1.5) * 0.097 + g.uniform(-.005, .005), 0, (j - 0.5) * 0.10 + g.uniform(-.006, .006), jt=180, fill=(0.80, 1.0), cold=0, group=1 + j * 4 + i, chance=0.94) for j in range(2) for i in range(4)]
piece('oil-bottles', None, None, ps, prisms(ps), replace=True)
ps = [put(li, x + g.uniform(-.005, .005), 0, z + g.uniform(-.006, .006), jt=180, fill=(0.82, 1.0), cold=0, group=1 + i, chance=0.94)
      for i, (li, x, z) in enumerate((('oils-big', -0.105, 0.05), ('oils-small', -0.005, 0.055), ('oils-big', 0.10, 0.05), ('oils-small', -0.085, -0.055), ('oils-small', 0.0, -0.05), ('oils-small', 0.085, -0.055)))]
piece('oil-bottles-b', None, None, ps, prisms(ps), replace=True)


def shop_shelves():
    """the bottles, jars and cans of the provision shops' shelves, in the cells tools/trade/shops/pieces.py leaves open for them (the
    piece is that one's, only its set is made here)"""
    spec = importlib.util.spec_from_file_location('shops_stock', Path(__file__).resolve().parents[1] / 'shops/stock.py')
    st = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(st)
    cw, ch = st.SHELF_W / 4, st.SHELF_H / st.SHELF_ROWS
    for k, (nm, cells_) in enumerate(st.BOTTLES.items()):
        g, ps = np.random.default_rng(60 + k), []
        for q, ((r, c), (what, nx, nz)) in enumerate(cells_.items()):
            w = width(what)
            step = (cw - w - 0.008) / max(1, nx - 1)
            for i in range(nx):
                x = (c - 1.5) * cw + (i - (nx - 1) / 2) * step
                for j in range(nz):
                    # (seen from the front, the first cell is on the left: +x)
                    ps.append(put(what, -x, st.SHELF_H - (r + 1) * ch + st.SHELF_BOARD, 0.026 + w / 2 + j * (w + 0.006) + g.uniform(-.003, .003), jt=10, jp=0.0012, cold=0,
                                  group=1 + q * 4 + i // 2, chance=0.95 if j == 0 and nz > 1 else 0.98))
        SETS[nm] = ps


shop_shelves()

# ================================================================ what a bar mixes (Kobina, 22 Dec 2026: "Yes make them")
# The glass, the drink, its ice and what is sunk in it are traced (tools/trade/bottles/drinks.py). What stands over its rim is here, in the
# glass's own frame: the straw goes on where that one's ends, so its place has no turn of its own and the piece is turned as a whole.
MIXED = ('sunrise', 'mint-cooler', 'lagoon', 'sobolo-cooler', 'rocks', 'colada')
for n in MIXED:
    lists(f'mix-{n}', n)
lists('mugs', 'mug')
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
thin = lambda name, **k: dict(layer=AREA[name][0], kind=CLOTH, **k)        # (light comes through it: a slice, a leaf, paper)


def sweep(m, P, R, n=8, **k):
    """a tube along a line of points, `R` its radius at each, carried along without a twist"""
    P = np.asarray(P, float)
    R = np.broadcast_to(np.asarray(R, float), (len(P),))
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    T, dR = np.gradient(P, s, axis=0), np.gradient(R, s)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    u = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < 0.9 else (1, 0, 0))
    an = 2 * math.pi * np.arange(n) / n
    pos, nrm, idx = [], [], []
    for i in range(len(P)):
        u = unit(u - T[i] * (u @ T[i]))
        d = np.cos(an)[:, None] * u + np.sin(an)[:, None] * np.cross(T[i], u)
        pos.append(P[i] + R[i] * d)
        q = d - dR[i] * T[i]
        nrm.append(q / np.linalg.norm(q, axis=1, keepdims=True))
    for i in range(len(P) - 1):
        for e in range(n):
            a, b, f = i * n + e, i * n + (e + 1) % n, n
            idx += [a, b, b + f, a, b + f, a + f]
    return m.add(np.concatenate(pos), np.concatenate(nrm), None, idx, **k)


def grid(m, P, T=None, flip=False, **k):
    """a sheet of points (rows, columns, 3), smooth"""
    P = np.asarray(P, float)
    a, b = np.gradient(P, axis=0), np.gradient(P, axis=1)
    N = np.cross(a, b)
    l = np.linalg.norm(N, axis=2, keepdims=True)
    N /= np.maximum(l, 1e-12)
    r, c = P.shape[:2]
    for i, q in ((0, 1), (r - 1, r - 2)):           # (an end that comes to a point has no side of its own: it takes its neighbour's)
        N[i] = np.where(l[i] < 1e-9, N[q], N[i])
    I, F = [], P.reshape(-1, 3)
    for i in range(r - 1):
        for j in range(c - 1):
            q = i * c + j
            for t in ((q, q + c, q + c + 1), (q, q + c + 1, q + 1)):
                if np.linalg.norm(np.cross(F[t[1]] - F[t[0]], F[t[2]] - F[t[0]])) > 2e-10:
                    I += t
    if flip:
        N, I = -N, I[::-1]
    return m.add(P.reshape(-1, 3), N.reshape(-1, 3), None if T is None else np.asarray(T, float).reshape(-1, 2), I, **k)


def straw_top(m, name, over=0.062, bend=False, mid=False):
    """what stands over the rim of a drink's own straw; `bend`: the kind with a folded neck"""
    a, b, r, c, pitch = dr.D[name]['straw']
    a, b, r, pitch = np.array(a) / 1000, np.array(b) / 1000, r / 1000, pitch / 1000
    w, half = unit(b - a), np.linalg.norm(b - a) / 2
    n = 4 if mid else 10
    x = unit(np.cross(w, (0, 0, 1.0)))              # (tools/trade/bottles/pack.py `frame`: the axes its stripe is told by)
    z = np.cross(x, w)
    if bend:
        # (its neck: folds, a turn outwards, then the end for the mouth)
        out = unit(np.array([b[0], 0, b[2]]) - w * (np.array([b[0], 0, b[2]]) @ w))
        P, R, q, d = [b], [r], b + w * 0.016, w
        P.append(q.copy()), R.append(r)
        k = 3 if mid else 14
        for i in range(k):
            t = (i + 0.5) / k * D2(58)
            d = w * math.cos(t) + out * math.sin(t)
            q = q + d * 0.021 / k
            P.append(q.copy()), R.append(r if mid else r * (0.80 if i % 2 == 0 else 1.10))
        P.append(q + d * 0.004), R.append(r)
        P.append(q + d * 0.044), R.append(r)
        sweep(m, P, R, n, kind=PLAIN, colour=c, gloss=175)
        end, w = P[-1], d
        x = unit(np.cross(w, (0, 0, 1.0)))
        z = np.cross(x, w)
    else:
        end = b + w * over
        S, ph0 = uv('stripe'), -2 * math.pi * half / pitch if pitch else 0
        P, N, T, I = [], [], [], []
        for y in (0, over):
            for e in range(n + 1):
                f = ph0 + 2 * math.pi * e / n
                d = math.sin(f) * x + math.cos(f) * z
                P.append(b + w * y + r * d), N.append(d)
                T.append((S[0] + (S[2] - S[0]) * e / n, S[3] + (S[1] - S[3]) * y / (3 * pitch or 1)))
        for e in range(n):
            I += [e, n + 1 + e, n + 2 + e, e, n + 2 + e, e + 1]
        t = np.array([P[I[0]], P[I[1]], P[I[2]]])
        if np.cross(t[1] - t[0], t[2] - t[0]) @ N[0] < 0:
            I = I[::-1]
        m.add(P, N, T if pitch else None, I, **(tx('stripe', colour=c, paint=4) if pitch else dict(kind=PLAIN, colour=c, gloss=175)))
    if not mid:
        # its mouth: the edge of its wall, the dark of it
        ring = lambda R, y: np.array([end + w * y + R * (math.sin(f) * x + math.cos(f) * z) for f in 2 * math.pi * np.arange(n) / n])
        A, B, C = ring(r, 0), ring(0.84 * r, 0), ring(0.84 * r, -0.010)
        pale = '#dcd6c8' if pitch else c
        for e in range(n):
            f = (e + 1) % n
            face(m, [A[e], A[f], B[f], B[e]], w, kind=PLAIN, colour=pale, gloss=90)
            face(m, [B[e], B[f], C[f], C[e]], end - (B[e] + B[f]) / 2, kind=PLAIN, colour=pale, gloss=60, occ=70)
        m.add(C, np.tile(w, (n, 1)), None, [q for e in range(1, n - 1) for q in (0, e, e + 1)], kind=PLAIN, colour='#16130f', gloss=20, occ=40)
    return m


def fruit(art, R, t=0.0046, rind='#e27a0c', mid=False):
    """a slice, cut from its edge to its middle to sit on a lip (the cut is at its foot, -y)"""
    o, L = Mesh(), uv(art)
    n = 11 if mid else 26
    d = 0.0 if mid else math.asin(0.0012 / R)
    an = np.linspace(-math.pi / 2 + d, 1.5 * math.pi - d, n + 1)
    px = AREA[art][3] - AREA[art][1]
    wide = 2 * R * px / (px - 3)
    for s in (-1,) if mid else (-1, 1):
        P = [(0, 0, s * t / 2)] + [((R - 0.0005) * math.cos(a), (R - 0.0005) * math.sin(a), s * t / 2) for a in an]
        T = [(L[0] + (L[2] - L[0]) * (0.5 - s * q[0] / wide), L[1] + (L[3] - L[1]) * (0.5 - q[1] / wide)) for q in P]
        o.add(P, [(0, 0, s)] * len(P), T, [q for e in range(1, n + 1) for q in ((0, e, e + 1) if s > 0 else (0, e + 1, e))], **thin(art, gloss=170))
    P, N, I = [], [], []
    rows = ((-t / 2, R - 0.0005, -0.5), (t / 2, R - 0.0005, 0.5)) if mid else ((-t / 2, R - 0.0005, -0.6), (0.0, R, 0.0), (t / 2, R - 0.0005, 0.6))
    for a in an:
        for z, r, tilt in rows:
            P.append((r * math.cos(a), r * math.sin(a), z)), N.append(unit((math.cos(a), math.sin(a), tilt)))
    w = len(rows)
    for e in range(n):
        for j in range(w - 1):
            a, b = e * w + j, (e + 1) * w + j
            I += [a, b, b + 1, a, b + 1, a + 1]
    o.add(P, N, None, I, kind=PLAIN, colour=rind, gloss=150)
    if not mid:
        for a, s in ((an[0], -1), (an[-1], 1)):
            q = np.array([R * math.cos(a), R * math.sin(a)])
            face(o, [(0, 0, -t / 2), (*q, -t / 2), (*q, t / 2), (0, 0, t / 2)], (s, 0, 0), kind=PLAIN, colour=rind, gloss=140, occ=190)
    return o


def cherry(r=0.0088, mid=False, stem=True):
    """a cherry out of its jar, its foot at 0"""
    o = Mesh()
    k, n = (3, 6) if mid else (8, 14)
    P = [(r * math.sin(a), r * (1 - math.cos(a))) for a in np.linspace(0, math.pi * (1.0 if mid else 0.93), k + 1)]
    if not mid:
        P.append((0.0, P[-1][1] - 0.0012))          # (the dimple its stalk grew from)
    P[0] = (0.0, 0.0)
    spin(o, P, n, kind=PLAIN, colour='#a80c14', gloss=238)
    if stem and not mid:
        q = np.array([(0, 1.80, 0), (0.12, 2.9, 0.05), (0.42, 4.1, 0.15), (0.95, 5.1, 0.25)]) * r
        sweep(o, q, [0.0007, 0.0005, 0.0005, 0.0008], 4, kind=PLAIN, colour='#74682a', gloss=110)
    return o


def leaf(m, at, R, L=0.030, W=0.019, droop=55, rise=20, mid=False, wave=0.0, tone='#ffffff'):
    """a leaf of mint from its stalk (at 0) along +z, lifted by `rise` and bent down by `droop` on its way, creased along its rib, its edge cut in teeth"""
    M, rows, cols = uv('mint'), (3 if mid else 9), (2 if mid else 4)
    t = np.linspace(0, 1, rows + 1)
    w = np.sin(math.pi * np.clip(t, 0.0, 1.0) ** 0.70) ** 0.85
    if not mid:
        w[1:-1] *= 1 + 0.075 * (-1.0) ** np.arange(1, rows)
    w[0] = 0.10
    ang = D2(rise) - D2(droop) * t
    y, z = np.concatenate([[0], np.cumsum(np.sin(ang[:-1]))]) * L / rows, np.concatenate([[0], np.cumsum(np.cos(ang[:-1]))]) * L / rows
    s = np.linspace(-1, 1, cols + 1)
    P = np.zeros((rows + 1, cols + 1, 3))
    T = np.zeros((rows + 1, cols + 1, 2))
    for i in range(rows + 1):
        x = s * w[i] * W / 2
        P[i] = np.stack([x, y[i] + np.abs(x) * 0.42 - 9.0 * x * x + wave * np.sin(9 * t[i] + 2.5 * s) * w[i], np.full_like(x, z[i])], 1)
        T[i] = np.stack([np.full_like(x, M[2] + (M[0] - M[2]) * (0.02 + 0.97 * t[i])), M[1] + (M[3] - M[1]) * (0.52 + 0.02 * t[i] + 0.46 * s * min(1, w[i]))], 1)
    o = Mesh()
    grid(o, P, T, flip=True, **thin('mint', gloss=140, colour=tone))
    return lay(m, o, at, R)


def sprig(m, at, R, size=1.0, mid=False, seed=3):
    """the head of a stalk of mint: pairs of leaves, each across the one below, small ones shut at its tip"""
    g, o = np.random.default_rng(seed), Mesh()
    pairs = ((0.002, 0.038, 64, 2, 2), (0.012, 0.035, 60, 18, 2), (0.020, 0.029, 52, 34, 2), (0.026, 0.021, 34, 52, 2), (0.029, 0.013, 14, 68, 2)) if not mid else ((0.004, 0.037, 62, 6, 2), (0.016, 0.034, 54, 24, 2), (0.025, 0.023, 36, 46, 2))
    for i, (y, L, droop, rise, k) in enumerate(pairs):
        for j in range(k):
            a = i * 90 + j * 180 + g.uniform(-16, 16)
            leaf(o, (0.0012 * math.sin(D2(a)), y, 0.0012 * math.cos(D2(a))), ry(D2(a)) @ rz(D2(g.uniform(-10, 10))), L * g.uniform(0.9, 1.08), L * 0.74, droop + g.uniform(-10, 10), rise + g.uniform(-6, 6), mid, 0.0007, ('#ffffff', '#ffffff', '#f8fff0', '#f2ffdf', '#ecffd2')[i])
    o.tube((0, -0.030, 0), (0, 0.029, 0), 0.0016, 3 if mid else 6, r1=0.0010, kind=PLAIN, colour='#5c8040', gloss=120)
    o.p = [p * size for p in o.p]
    return lay(m, o, at, R)


def pineapple(m, at, R, r=0.050, t=0.009, mid=False):
    """a quarter of a slice, its heart at 0 and its skin away along +x and +y, with three blades of its crown"""
    o, L = Mesh(), uv('pine')
    n = 5 if mid else 14
    an = np.linspace(0, math.pi / 2, n + 1)
    rr = r * (np.ones(n + 1) if mid else 1 + 0.018 * np.cos(an * 22))
    at_ = lambda x, y: (L[0] + (L[2] - L[0]) * min(1, 0.97 * x / r * 152 / 164), L[3] + (L[1] - L[3]) * min(1, 0.97 * y / r))
    for s in (-1,) if mid else (-1, 1):
        P = [(0, 0, s * t / 2)] + [(q * math.cos(a), q * math.sin(a), s * t / 2) for q, a in zip(rr, an)]
        o.add(P, [(0, 0, s)] * len(P), [at_(q[0], q[1]) for q in P], [q for e in range(1, n + 1) for q in ((0, e, e + 1) if s > 0 else (0, e + 1, e))], **thin('pine', gloss=180))
    K = uv('pine', 0.75, 0.0, 1.0, 0.24)
    P, N, T, I = [], [], [], []
    for e, (q, a) in enumerate(zip(rr, an)):
        for j, z in enumerate((-t / 2, t / 2)):
            P.append((q * math.cos(a), q * math.sin(a), z)), N.append((math.cos(a), math.sin(a), 0)), T.append((K[0] + (K[2] - K[0]) * e / n, K[1] + (K[3] - K[1]) * j))
    for e in range(n):
        a, b = 2 * e, 2 * e + 2
        I += [a, b, b + 1, a, b + 1, a + 1]
    o.add(P, N, T, I, **tx('pine', gloss=90))
    for q, w in (((r, 0), (0, -1, 0)), ((0, r), (-1, 0, 0))):
        face(o, [(0, 0, -t / 2), (*q, -t / 2), (*q, t / 2), (0, 0, t / 2)], w, kind=PLAIN, colour='#e8bd45', gloss=190, occ=225)
    # (its crown: stiff grey-green blades folded along the middle)
    for a, tall, b in ((52, 0.050, -34), (62, 0.066, -20), (72, 0.054, -4))[1 if mid else 0:]:
        rows, B = (2 if mid else 5), Mesh()
        s = np.linspace(0, 1, rows + 1)
        w = 0.0056 * (1 - s ** 1.6) * (1 + 0.25 * np.sin(math.pi * s)) + 0.0002
        z = 0.016 * s ** 2 * (1 if b > 0 else -1)
        tone = np.stack([np.interp(s, (0, 0.18, 0.55, 0.9, 1), c) for c in ((176, 104, 78, 112, 150), (182, 136, 112, 124, 116), (112, 84, 70, 76, 70))], 1)
        for sx, k in ((-1, 1.10), (1, 0.90)):
            Q = np.stack([np.stack([np.zeros_like(s), s * tall, z], 1), np.stack([sx * w, s * tall, z + 0.35 * w], 1)], 1)
            grid(B, Q, flip=sx > 0, kind=PLAIN, colour=(tone[:, None] * np.array([[0.80], [1.16]]) * k).reshape(-1, 3), gloss=135)
        # (from the cut's own skin, so they come before it from neither side)
        lay(o, B, (0.965 * r * math.cos(D2(a)), 0.965 * r * math.sin(D2(a)), 0.0), rz(D2(b)))
    return lay(m, o, at, R)


def parasol(m, foot, top, r=0.043, mid=False):
    """a paper umbrella: its stick from `foot` to `top`, eight printed panels folded over eight ribs"""
    o, S = Mesh(), uv('parasol')
    foot, top = np.asarray(foot, float), np.asarray(top, float)
    w = unit(top - foot)
    R = np.stack([unit(np.cross(w, (0, 0, 1.0))), w, np.cross(unit(np.cross(w, (0, 0, 1.0))), w)], 1)
    h, n = 0.0155, 8 if mid else 16
    rings = (0.03, 1.0) if mid else (0.03, 0.55, 1.0)
    P, T, I = [], [], []
    for e in range(8):
        for k in range(n // 8):
            q = len(P)
            for f in (k, k + 1):
                a = 2 * math.pi * (e + f / (n / 8)) / 8
                for s in rings:
                    # (the paper sags between its ribs; a rib stands proud)
                    low = 0.0 if f % 2 == 0 or mid else 0.0032 * s
                    P.append((r * s * (1.0 if low == 0 else 0.985) * math.sin(a), h * (1 - s ** 1.35) - low, r * s * (1.0 if low == 0 else 0.985) * math.cos(a)))
                    T.append((S[0] + (S[2] - S[0]) * s, S[1] + (S[3] - S[1]) * f / (n / 8)))
            c = len(rings)
            for j in range(c - 1):
                I += [q + j, q + j + 1, q + c + j + 1, q + j, q + c + j + 1, q + c + j]
    P = np.array(P)
    N = np.zeros_like(P)
    for t in np.array(I).reshape(-1, 3):
        f = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]])
        N[t] += f
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    if N[:, 1].mean() < 0:
        N, I = -N, I[::-1]
    o.add(P, N, T, I, **thin('parasol', gloss=60, paint=1))
    if not mid:
        for e in range(8):
            a = 2 * math.pi * e / 8
            d, s = np.array([math.sin(a), 0, math.cos(a)]), np.array([math.cos(a), 0, -math.sin(a)])
            A, B = d * 0.004 + (0, h - 0.0010, 0), d * r * 0.98 + (0, -0.0008, 0)
            face(o, [A - s * 0.0008, A + s * 0.0008, B + s * 0.0006, B - s * 0.0006], (0, -1, 0), kind=PLAIN, colour='#c9a878', gloss=90)
            C = d * r * 0.42 + (0, h * 0.62, 0)
            face(o, [(0, -0.004, 0) - s * 0.0007, (0, -0.004, 0) + s * 0.0007, C + s * 0.0006, C - s * 0.0006], (0, -1, 0), kind=PLAIN, colour='#b89766', gloss=90)
        o.tube((0, -0.009, 0), (0, -0.002, 0), 0.0024, 7, caps=True, kind=PLAIN, colour='#d3b27e', gloss=100)
        spin(o, [(0.0, h - 0.002), (0.0022, h - 0.0005), (0.0022, h + 0.003), (0.0, h + 0.0052)], 7, kind=PLAIN, colour='#c8202c', gloss=190)
    L = np.linalg.norm(top - foot)
    o.tube((0, -L, 0), (0, h, 0), 0.0011, 3 if mid else 6, kind=PLAIN, colour='#d3b27e', gloss=100)
    return lay(m, o, top - w * h, R)


def rim(name):
    """a glass's lip: its height, and how far from the middle of it (m)"""
    d = dr.D[name]
    k = len(d['inner'])
    return d['H'] / 1000, (d['shape'][-k - 1][0] + d['shape'][-k][0]) / 2000


def seat(m, o, name, turn, up, lean=0.0, tip=0.0, out=0.0):
    """laid over a glass's lip `turn` degrees round from +x: `up` over it, turned `lean` in its own face and `tip` out of it"""
    H_, r = rim(name)
    a = D2(turn)
    return lay(m, o, ((r + out) * math.cos(a), H_ + up, -(r + out) * math.sin(a)), ry(a) @ rx(D2(tip)) @ rz(D2(lean)))


def pick_(m, name, turn, up, out=0.0, mid=False, beads=1, side=1):
    """a cherry held to the slice on a glass's lip by a wooden pick through both"""
    H_, r = rim(name)
    a = D2(turn)
    e, s = np.array([math.cos(a), 0, -math.sin(a)]), np.array([-math.sin(a), 0, -math.cos(a)]) * side
    c = e * (r + out) + (0, H_ + up, 0)
    lay(m, cherry(mid=mid, stem=False), c + s * 0.0108 - np.array([0, 0.0088, 0]), rx(0.0))
    if not mid:
        m.tube(c - s * 0.018 - (0, 0.004, 0), c + s * 0.034 + (0, 0.008, 0), 0.0010, 5, kind=PLAIN, colour='#d3b27e', gloss=100)
        lay(m, Mesh().join(spin(Mesh(), [(0, -0.0024), (0.0024, 0), (0, 0.0024)], 6, kind=PLAIN, colour='#d3b27e', gloss=120)), c + s * 0.034 + (0, 0.008, 0))
    return m


def peel(m, name, turn, mid=False):
    """a broad strip of orange peel over a lip: one end down in the glass, the other curled up outside"""
    H_, r = rim(name)
    n = 7 if mid else 18
    # (its way in the upright plane through the glass's middle: how far out, how high)
    K = np.array([(-0.024, -0.021), (-0.017, -0.010), (-0.008, 0.0015), (0.0, 0.0050), (0.0075, 0.0010), (0.0115, -0.0085), (0.0150, -0.0175), (0.0215, -0.0205), (0.0265, -0.0150)])
    q = np.linspace(0, len(K) - 1, n + 1)
    C = np.stack([np.interp(q, range(len(K)), K[:, k]) for k in (0, 1)], 1)
    for _ in range(1 if mid else 3):
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    s = np.linspace(0, 1, n + 1)
    w = 0.0078 * np.minimum(1, 0.55 + 3.5 * np.minimum(s, 1 - s)) * (1 + (0 if mid else 0.05) * np.sin(23 * s))
    a = 0.55 * np.sin(math.pi * (s - 0.35))                                 # (it twists on its way)
    P = np.stack([C[:, 0], C[:, 1], 0 * s], 1)
    A = np.stack([-T[:, 1] * np.sin(a), T[:, 0] * np.sin(a), np.cos(a)], 1)
    N = np.cross(np.stack([T[:, 0], T[:, 1], 0 * s], 1), A)
    N *= np.sign(N[n // 3, 1])
    o = Mesh()
    for side, c, gl in ((1, '#ee8010', 170), (-1, '#f2ddb0', 70)):
        Q = np.stack([P - A * w[:, None], P + A * w[:, None]], 1) + side * 0.0009 * N[:, None]
        f = np.cross(Q[1, 0] - Q[0, 0], Q[0, 1] - Q[0, 0]) @ N[0] * side < 0
        grid(o, Q, flip=bool(f), kind=PLAIN, colour=c, gloss=gl)
    t = D2(turn)
    return lay(m, o, (r * math.cos(t), H_, -r * math.sin(t)), ry(t))


def over_rim(name, mid=False):
    """what one of them has over its rim, in the glass's own frame"""
    m = Mesh()
    if name == 'sunrise':
        straw_top(m, name, mid=mid)
        seat(m, fruit('orange', 0.0310, mid=mid), name, 214, 0.0075, lean=4, tip=4)
        pick_(m, name, 214, 0.0205, 0.004, mid)
    elif name == 'mint-cooler':
        straw_top(m, name, mid=mid)
        sprig(m, (0.022, 0.150, -0.014), rz(D2(-20)) @ rx(D2(-9)), 1.0, mid)
    elif name == 'lagoon':
        straw_top(m, name, bend=True, mid=mid)
        seat(m, fruit('lemon', 0.0265, rind='#e6b91c', mid=mid), name, 62, 0.0060, lean=-6, tip=-5)
        pick_(m, name, 62, 0.0175, 0.002, mid, side=-1)
    elif name == 'sobolo-cooler':
        straw_top(m, name, bend=True, mid=mid)
        seat(m, fruit('lime', 0.0235, rind='#3f7f24', mid=mid), name, 120, 0.0050, lean=5, tip=3)
    elif name == 'rocks':
        peel(m, name, 205, mid)
    elif name == 'colada':
        straw_top(m, name, 0.050, mid=mid)
        H_, r = rim(name)
        seat(m, pineapple(Mesh(), (0, 0, 0), rz(D2(8)), mid=mid), name, 205, -0.0130, out=-0.012, tip=-3)
        parasol(m, (-0.004, H_ - 0.016, 0.002), (0.010, H_ + 0.050, 0.056), mid=mid)
        lay(m, cherry(mid=mid), (0.004, H_ - 0.0125, -0.0205), rx(D2(-12)))
    return m


for n in MIXED:
    ps = [put(f'mix-{n}', 0, 0, 0, jt=0, jp=0, fill=(0.96, 1.0), cold=0.55 if n != 'rocks' else 0.35)]
    piece(f'mix-{n}', over_rim(n), over_rim(n, True), ps, prisms(ps, sides=4, out=True))
# two together, as a table's or a counter's one choice (what a place may have instead of its beers cannot be two choices)
for nm, both in (('sunrise', (('colada', 20), ('sunrise', -35))), ('lagoon', (('lagoon', 150), ('mint-cooler', 75))), ('rocks', (('sobolo-cooler', 40), ('rocks', -60)))):
    m, mid_, ps = Mesh(), Mesh(), []
    for i, ((n, t), (x, z)) in enumerate(zip(both, ((-0.074, 0.014), (0.072, -0.020)))):
        lay(m, over_rim(n), (x, 0, z), ry(D2(t))), lay(mid_, over_rim(n, True), (x, 0, z), ry(D2(t)))
        ps.append(put(f'mix-{n}', x, 0, z, turn=t, jt=0, jp=0, fill=((0.72, 1.0), (0.45, 1.0))[i], cold=0.55 if n != 'rocks' else 0.35))
    piece(f'pair-{nm}', m, mid_, ps, prisms(ps, sides=4, out=True))


# ================================================================ mugs, on the mats that lie under them
def mat(m, x, z, r=0.0475, y=0.0014, turn=0.0, mid=False):
    """a round of board under a glass, the city's own bitters on it"""
    n = 16 if mid else 26
    a, L = np.linspace(0, 2 * math.pi, n + 1), uv('badge')
    P = [(x, y, z)] + [(x + r * math.cos(t), y, z + r * math.sin(t)) for t in a]
    q = lambda c, s: (L[0] + (L[2] - L[0]) * (0.5 - 0.497 * c), L[1] + (L[3] - L[1]) * (0.5 - 0.497 * s))
    T = [q(0, 0)] + [q(math.cos(t + turn), math.sin(t + turn)) for t in a]
    m.add(P, [(0, 1, 0)] * len(P), T, [i for e in range(1, n + 1) for i in (0, e + 1, e)], **tx('badge', gloss=70))
    if not mid:
        spin_ = spin(Mesh(), [(r, 0.0), (r, y)], n, kind=PLAIN, colour='#e6e0d0', gloss=40)
        lay(m, spin_, (x, 0, z))
    return m


MAT = 0.0014
PULLED = ((-0.072, 0.022, 35), (0.066, -0.020, 150))
m, mid_ = (Mesh() for _ in range(2))
for x, z, t in PULLED:
    mat(m, x, z, turn=t), mat(mid_, x, z, turn=t, mid=True)
ps = [put('mugs', x, MAT, z, turn=t, jt=25, jp=0.003, fill=f, cold=0.6, group=i + 1) for i, ((x, z, t), f) in enumerate(zip(PULLED, ((0.88, 1.0), (0.45, 1.0))))]
piece('mugs-drawn', m, mid_, ps, prisms(ps, out=True))


def barmat(w, d, mid=False):
    """the ribbed rubber a bar puts its washed glasses on"""
    m = Mesh()
    K = dict(kind=PLAIN, colour='#1c1b1a', gloss=95)
    b = Walls(m, w / 2, d / 2, 0.012, 1 if mid else 3)
    b.band(0.0, 0.009, 0.0, -0.001, **K)
    s0, s1 = w / 2 - 0.009, d / 2 - 0.009               # (its floor goes in under the lip)
    if mid:
        face(m, [(-w / 2, 0.009, -d / 2), (w / 2, 0.009, -d / 2), (w / 2, 0.009, d / 2), (-w / 2, 0.009, d / 2)], (0, 1, 0), **K)
        return m
    b.ring(0.009, -0.010, -0.001, **K)
    b.band(0.0045, 0.009, -0.010, inside=True, **{**K, 'occ': 170})
    face(m, [(-s0, 0.0045, -s1), (s0, 0.0045, -s1), (s0, 0.0045, s1), (-s0, 0.0045, s1)], (0, 1, 0), **{**K, 'occ': 150})
    for i in range(15):
        z = -s1 + (i + 0.5) * 2 * s1 / 15
        face(m, [(-s0, 0.0070, z - 0.0022), (s0, 0.0070, z - 0.0022), (s0, 0.0070, z + 0.0022), (-s0, 0.0070, z + 0.0022)], (0, 1, 0), **K)
        for q in (-1, 1):
            face(m, [(-s0, 0.0045, z + q * 0.0032), (s0, 0.0045, z + q * 0.0032), (s0, 0.0070, z + q * 0.0022), (-s0, 0.0070, z + q * 0.0022)], (0, 0.4, q), **{**K, 'occ': 190})
    return m


g = np.random.default_rng(91)
ps = [put('mugs', (i - 1) * 0.128 - 0.016, 0.0072, (j - 0.5) * 0.102, turn=float(g.uniform(-9, 9)), jt=7, jp=0.002, fill=(0, 0), cold=0, chance=0.88) for j in range(2) for i in range(3)]
piece('mugs-clean', barmat(0.41, 0.225), barmat(0.41, 0.225, True), ps, prisms(ps, out=True))


# ================================================================ ice for them, and what they are shaken in
# (what steel mirrors is told by its gloss, src/render/trade.ts vRoof: a bar round it from 0.88, that looks out along the piece's -z)
ROOFED = 230


def lathe(m, prof, segs, art='tray', band=(0.0, 0.10), **k):
    """steel turned on a lathe: the picture's rings run round it (from close to its middle line, where they lie flat), laid
    twice and turned about, so its two ends meet"""
    for h in range(2):
        spin(m, prof, segs // 2, h * math.pi, (h + 1) * math.pi, uv(art, 0.44 if h == 0 else 0.56, band[0], 0.56 if h == 0 else 0.44, band[1]), **tx(art, **{'gloss': ROOFED, **k}))
    return m


def steel(m, first, gloss=ROOFED):
    """all that was put into a mesh from its part `first` on, as steel"""
    for a, t in zip(m.a[first:], m.t[first:]):
        a[:, 0], a[:, 1], a[:, 3], a[:, 4:7] = AREA['tray'][0], TEX, gloss, 255
        t[:] = uv('tray', 0.5, 0.06)[:2]
    return m


def shone(m, first, gloss=205):
    """the same for a middle mesh, seen at arm's length where nothing mirrors (Low, Medium): what steel mirrors painted on it, the
    sky from above, the dark of the bar low on its sides, two bright windows down its length"""
    for a, n in zip(m.a[first:], m.n[first:]):
        az = np.arctan2(n[:, 0], -n[:, 2])
        win = np.maximum(np.cos(az - 0.6), 0) ** 6 + 0.55 * np.maximum(np.cos(az + 1.7), 0) ** 8 + 0.40 * np.maximum(np.cos(az - 2.9), 0) ** 6
        v = np.clip(0.17 + 0.62 * win + 0.24 * np.clip(n[:, 1], -0.5, 1), 0.02, 1.0)[:, None]
        a[:, 1], a[:, 3], a[:, 4:7] = PLAIN, gloss, np.clip(np.array([[40, 43, 46]]) * (1 - v) + np.array([[214, 219, 223]]) * v, 0, 255)
    return m


def strap(m, P, A, w, t, **k):
    """a flat bar along a line of points: `A` the way across it at each, `w` wide, `t` thick"""
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    A = np.broadcast_to(np.asarray(A, float), P.shape)
    A = A - T * np.sum(A * T, 1, keepdims=True)
    A = A / np.linalg.norm(A, axis=1, keepdims=True)
    N, w = np.cross(T, A), np.broadcast_to(np.asarray(w, float), (len(P),))
    C = [P + A * (a * w / 2)[:, None] + N * (n * t / 2) for a, n in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    U = uv('tray', 0.40, 0.02, 0.60, 0.30)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for i, want in enumerate((-N, A, N, -A)):
        Q = np.stack([C[i], C[(i + 1) % 4]], 1)
        q = np.stack([np.stack([np.full(len(P), U[0] + (U[2] - U[0]) * e), U[1] + (U[3] - U[1]) * s / s[-1]], 1) for e in (0, 1)], 1)
        f = np.cross(Q[1, 0] - Q[0, 0], Q[0, 1] - Q[0, 0]) @ want[0]
        grid(m, Q, q, flip=bool(f < 0), **k)
    for e, d in ((0, -T[0]), (-1, T[-1])):
        face(m, [c[e] for c in C], d, (U[0], U[1], U[0] + 0.004, U[1] + 0.004), **k)
    return m


def tongs(mid=False):
    """ice tongs: one strip of spring steel bent double, claws at its two ends (at 0), its bow up"""
    m, S = Mesh(), tx('tray', gloss=ROOFED)
    K = np.array([(0.0035, -0.001), (0.0125, 0.010), (0.0105, 0.026), (0.0140, 0.060), (0.0185, 0.105), (0.0180, 0.135), (0.0120, 0.153), (0.0, 0.160)])
    q = np.linspace(0, len(K) - 1, 6 if mid else 16)
    C = np.stack([np.interp(q, range(len(K)), K[:, k]) for k in (0, 1)], 1)
    for _ in range(0 if mid else 2):
        C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    C = np.concatenate([C, C[-2::-1] * (-1, 1)])
    P = np.stack([C[:, 0], C[:, 1], 0 * C[:, 0]], 1)
    w = np.interp(C[:, 1], (0, 0.012, 0.030, 0.10, 0.16), (0.016, 0.020, 0.0115, 0.013, 0.010))
    if mid:
        grid(m, np.stack([P - np.array([0, 0, 1]) * w[:, None] / 2, P + np.array([0, 0, 1]) * w[:, None] / 2], 1), np.full((len(P), 2, 2), uv('tray', 0.5, 0.1)[:2]), **S)
        return m
    strap(m, P, (0, 0, 1), w, 0.0012, **S)
    # (three teeth to a claw)
    for s in (-1, 1):
        for z in (-0.0058, 0.0, 0.0058):
            t = np.array([(s * 0.0038, 0.0, z - 0.0024), (s * 0.0038, 0.0, z + 0.0024), (s * 0.0004, -0.0055, z)])
            n = unit(np.cross(t[1] - t[0], t[2] - t[0]))
            m.add(t, [n] * 3, [uv('tray', 0.5, 0.1)[:2]] * 3, [0, 1, 2], **S)
    return m


def heap(n, r, y, dome, size, seed):
    """cubes heaped in a round vessel: a layer set out like a sunflower's seeds, a few more on top of it: (x, y, z, half as wide)"""
    g, o = np.random.default_rng(seed), []
    for k in range(n):
        q, a = r * math.sqrt((k + 0.5) / n), 2.39996 * k + g.uniform(-0.2, 0.2)
        o.append((q * math.cos(a), y + dome * (1 - (q / r) ** 2) + g.uniform(-0.003, 0.003), q * math.sin(a), g.uniform(*size)))
    for k in range(n // 3):
        q, a = 0.62 * r * math.sqrt((k + 0.5) / (n // 3)), 2.39996 * k + 1.3
        o.append((q * math.cos(a), y + dome + 0.013 - 0.012 * (q / r) + g.uniform(-0.003, 0.002), q * math.sin(a), g.uniform(*size)))
    return o


CUBES = heap(18, 0.0585, 0.119, 0.011, (0.0112, 0.0140), 93)


def bucket(mid=False):
    m = Mesh()
    s = 14 if mid else 36
    if mid:
        lathe(m, [(0.056, 0.0), (0.0765, 0.111), (0.0815, 0.138), (0.0850, 0.143), (0.0795, 0.147)], s)
        lathe(m, [(0.0725, 0.100), (0.0795, 0.147)], s, inside=True, occ=170)
        shone(m, 0)
    else:
        lathe(m, [(0.0, 0.0010), (0.051, 0.0010), (0.054, 0.0), (0.0565, 0.0020), (0.0570, 0.0065), (0.0560, 0.0095), (0.0572, 0.0120), (0.0640, 0.0480), (0.0652, 0.0495), (0.0652, 0.0525), (0.0644, 0.0540), (0.0752, 0.1080), (0.0764, 0.1095),
                  (0.0764, 0.1125), (0.0757, 0.1140), (0.0800, 0.1370), (0.0828, 0.1395), (0.0846, 0.1430), (0.0834, 0.1464), (0.0803, 0.1475), (0.0785, 0.1460)], s)
        lathe(m, [(0.0705, 0.094), (0.0785, 0.1460)], s, band=(0.10, 0.18), inside=True, occ=200)
        # its two ears: wire bent round, each end in a lug
        first = len(m.a)
        for q in (-1, 1):
            for z in (-0.021, 0.021):
                m.tube((q * 0.0755, 0.123, z), (q * 0.0835, 0.123, z), 0.0042, 7, r1=0.0036, caps=True, kind=PLAIN, colour='#a9afb1', gloss=205)
            P = [(q * (0.0800 + 0.0215 * math.sin(t)), 0.123 - 0.0075 * math.sin(t), -0.021 * math.cos(t)) for t in np.linspace(0, math.pi, 10)]
            sweep(m, P, 0.0021, 7, kind=PLAIN, colour='#b2b8ba', gloss=215)
        steel(m, first)
    bed(m, 0, 0, 0.104, 0.0728 if mid else 0.0720, 0.016, n=(14, 1) if mid else (30, 3), seed=5)
    if mid:
        # (its cubes, for where the lumps themselves are not drawn)
        for k, (x, y, z, h) in enumerate(CUBES[-11:]):
            R = ry(1.1 * k) @ rx(0.5 * math.sin(2.3 * k)) @ rz(0.5 * math.cos(1.7 * k))
            for w, u, c in (((0, 1, 0), (1, 0, 0), '#d3e2ea'), ((1, 0, 0), (0, 0, 1), '#8fa9b6'), ((-1, 0, 0), (0, 0, 1), '#a9c0cb'), ((0, 0, 1), (1, 0, 0), '#7f9aa8'), ((0, 0, -1), (1, 0, 0), '#b7ccd6')):
                w, u = np.array(w, float), np.array(u, float)
                v = np.cross(w, u)
                face(m, [turned(R, 0.92 * h * (w + a * u + b * v)) + (x, y, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], turned(R, w), kind=PLAIN, colour=c, gloss=215)
    lay(m, tongs(mid), (0.012, 0.128, -0.006), ry(D2(-18)) @ rz(D2(-33)) @ rx(D2(10)))
    return m


ps = [lump(*c) for c in CUBES]
piece('ice-bucket', bucket(), bucket(True), ps, None, roof=True)


def shaker(mid=False):
    """a shaker in three parts: its cup, the strainer over it, the cap"""
    m = Mesh()
    out = [(0.0, 0.0008), (0.031, 0.0008), (0.0335, 0.0), (0.0352, 0.0018), (0.0360, 0.0060), (0.0440, 0.1200), (0.0447, 0.1225), (0.0447, 0.1262), (0.0436, 0.1282), (0.0436, 0.1300), (0.0428, 0.1380), (0.0395, 0.1500), (0.0330, 0.1600),
           (0.0262, 0.1665), (0.0236, 0.1690), (0.0236, 0.1712), (0.0246, 0.1722), (0.0246, 0.1760), (0.0238, 0.1880), (0.0215, 0.1975), (0.0160, 0.2050), (0.0085, 0.2090), (0.0, 0.2102)]
    lathe(m, [(0.0345, 0.0), (0.0442, 0.120), (0.0447, 0.126), (0.0405, 0.148), (0.0246, 0.168), (0.0242, 0.187), (0.0165, 0.2045), (0.0, 0.2102)] if mid else out, 12 if mid else 28, gloss=235)
    return shone(m, 0, 220) if mid else m


piece('shaker', shaker(), shaker(True))


# ================================================================ glasses hung by the foot over a counter: its top at 0, so it goes under whatever carries it
RACK = (6, 0.092, 3, 0.094)                       # (rows, from one to the next; how many deep, from one to the next)


def rack(mid=False):
    """seven rails front to back, each with a lip either side for the feet to slide on, under two bearers"""
    m = Mesh()
    rows, pitch, *_ = RACK
    W, D_ = tx('wood', gloss=ROOFED), 0.150
    u = lambda i, a, b: uv('wood', 0.02 + 0.11 * (i % 4), a, 0.60 + 0.11 * (i % 4), b)
    for z in (-0.118, 0.118):
        for q, y in (((0, 0, -1), 0), ((0, 0, 1), 0)):
            face(m, [(-0.300, -0.022, z + q[2] * 0.012), (0.300, -0.022, z + q[2] * 0.012), (0.300, 0, z + q[2] * 0.012), (-0.300, 0, z + q[2] * 0.012)], q, u(1, 0.10, 0.28), **W)
        if not mid:
            face(m, [(-0.300, -0.022, z - 0.012), (0.300, -0.022, z - 0.012), (0.300, -0.022, z + 0.012), (-0.300, -0.022, z + 0.012)], (0, -1, 0), u(2, 0.40, 0.58), occ=180, **W)
            face(m, [(-0.300, 0, z - 0.012), (0.300, 0, z - 0.012), (0.300, 0, z + 0.012), (-0.300, 0, z + 0.012)], (0, 1, 0), u(2, 0.40, 0.58), **W)
            for x in (-0.300, 0.300):
                face(m, [(x, -0.022, z - 0.012), (x, -0.022, z + 0.012), (x, 0, z + 0.012), (x, 0, z - 0.012)], (x, 0, 0), uv('wood', 0.9, 0.3, 0.96, 0.5), **W)
    for i in range(rows + 1):
        x = (i - rows / 2) * pitch
        a, b, h = (0.030, 0.030, 0.0) if mid else (0.011, 0.031, 0.008)
        y0, y1 = -0.052, -0.022
        v = 0.06 + 0.13 * i
        along = lambda x0, ya, x1, yb, w, **k: face(m, [(x0, ya, -D_), (x0, ya, D_), (x1, yb, D_), (x1, yb, -D_)], w, uv('wood', 0.03 * i, v % 0.8, 0.03 * i + 0.55, v % 0.8 + 0.12), **{**W, **k})
        along(x - b, y0, x + b, y0, (0, -1, 0))
        for s in (-1, 1):
            if mid:
                along(x + s * b, y0, x + s * b, y1, (s, 0, 0))
                continue
            along(x + s * b, y0, x + s * b, y0 + h, (s, 0, 0))
            along(x + s * b, y0 + h, x + s * a, y0 + h, (0, 1, 0), occ=150)
            along(x + s * a, y0 + h, x + s * a, y1, (s, 0, 0), occ=160)
        for z in (-D_, D_):
            face(m, [(x - b, y0, z), (x + b, y0, z), (x + b, y0 + (h or y1 - y0), z), (x - b, y0 + (h or y1 - y0), z)], (0, 0, z), uv('wood', 0.88, 0.2, 0.96, 0.3), **W)
            if not mid:
                face(m, [(x - a, y0 + h, z), (x + a, y0 + h, z), (x + a, y1, z), (x - a, y1, z)], (0, 0, z), uv('wood', 0.88, 0.4, 0.93, 0.5), **W)
        along(x - (a if not mid else b), y1, x + (a if not mid else b), y1, (0, 1, 0), occ=150)
    return m


# (a foot lies on the lips at 14 mm from its middle, where it is 4.4 mm thick; pushed in to wherever the last hand left it)
g = np.random.default_rng(94)
rows, pitch, deep, step = RACK
ps = [put('stems', (i - (rows - 1) / 2) * pitch, -0.044 + 0.0044, (j - (deep - 1) / 2) * step + g.uniform(-.006, .006), turn=0, jt=180, jp=0.0016, lean=180, to=0, fill=(0, 0), cold=0, foot=0, chance=0.9) for i in range(rows) for j in range(deep)]
piece('rack', rack(), rack(True), ps, prisms(ps, out=True), hung=True)


# ================================================================ the kinds to set out (the editor's and pipeline/accra_pipeline/beach.py's); new ones go to the end
AMBER, RED, YEL = '#7a4a24', '#b3161d', '#d9a520'


# ================================================================ a shelf behind one door of a bar's fridge
# (Kobina, 22 Dec 2026, evening. The fridges are built with the bars, blender/lib/bar_parts.py `b_fridge`: 0.53 to 0.60 m behind
# each door, boards 0.27 m deep with 0.39, 0.36 and 0.31 m over them; two rows of half a metre a board left most of it bare.)
# One drink to a column, front to back, as a fridge is filled. The first two lines are drawn one by one; what stands behind them is
# seen between and over their necks, and is a mesh: no bottle more to draw than those two rows had
lists('kolas', 'kola-glass citro-glass lemon-glass kola-glass')
lists('malt', 'malt-glass')
lists('small-beers', 'labadi-gold osu-stout harmattan-cider osu-stout labadi-gold')
lists('pet-kola', 'kola-500 citro-500 kola-500')
lists('pet-small', 'sika-330')
lists('pet-water', 'water-500')
lists('big-water', 'water-1500')
lists('short-cans', 'kola-can malt-can kola-can')
lists('slim-cans', 'energy-can')
lists('home-pet', 'sobolo pineapple ginger sobolo asaana lamugin')
lists('milk-pet', 'yoghurt brukina yoghurt')
FRONT, ROOM = -0.134, 0.2505          # (where the first line's bottles begin, and how much of the board's depth is theirs)


def behind(m, n, at, place, lit=(0.42, 0.70, 0.92), body=True, turn=0.0, spin=0.0, first=False):
    """a bottle in the third or fourth line, seen from close by over the shoulders of the first two and through a clear one: round,
    the side of it that looks out, in the parts a painted face has (glass, label's band, cap). `lit`: how much of the light is left at
    its foot, its shoulder and its cap; `body`: whether anything of it is seen under its shoulder; `turn`: the side it shows turned
    from the front (rad): at a row's end it is seen from along the doors too; `spin`: how its label is turned. `first`: one of the first line in
    the middle mesh, that Low and Medium have a metre off where more stand near than are drawn one by one: with its foot's own round"""
    d, code = dr.D[n], told(place)
    H, can, bits = d['H'] / 1000, d.get('can'), FRIDGE + (0 if first else STAYS + LIT)
    q = dr.outline(d['shape']) / 1000
    q = q[int(np.argmin(q[:, 1])):]
    q = q[:int(np.argmax(q[:, 1] > H - 1e-4)) + 1]
    r = lambda y: float(np.interp(y, q[:, 1], q[:, 0]))
    R = max(q[:, 0])
    if can:
        k, top = [0.004, 0.034 * H / 0.115, 0.080 * H / 0.115, H - 0.0165, H - 0.004], H - 0.004
        rings = [(k[0], k[1], 0), (k[1], k[2], 1), (k[2], k[3], 2), (k[3], k[4], 2)]
        cap = None
    else:
        c = d['cap']
        cap = (c[2] / 1000, c[3] / 1000 - 0.0008, c[4] / 1000)
        s = q[(q[:, 1] < cap[1]) & (q[:, 1] > 0.3 * H)]
        a, b = (d['front'][1] / 1000, d['front'][2] / 1000) if d.get('front') else (0.4 * H, 0.4 * H)
        # (from where it draws in, five stretches up to its neck)
        y0 = max(b, float(s[np.argmax(s[:, 0] < 0.985 * R) if (s[:, 0] < 0.985 * R).any() else 0, 1]) if s[-1, 0] < 0.8 * R else b)
        s = s[s[:, 1] >= y0]
        up = [float(v) for v in dr.sampled(s, 5 if first else 6, 1.6)[:, 1]]
        up[0], up[-1] = y0, cap[1] if cap[1] - up[-1] < 0.002 else up[-1]      # (no slit where it meets its body and its cap)
        # (its neck's label by itself; without one, what of it is over the drink's level: clear glass)
        nk = d.get('neck') or ((0, d['fill'], cap[1] * 1000) if y0 + 0.006 < d['fill'] / 1000 < cap[1] - 0.006 else None)
        up = [v for v in up if not nk or not nk[1] / 1000 - 0.004 < v < nk[2] / 1000 + 0.004] + ([v / 1000 for v in nk[1:]] if nk else [])
        up = sorted(v for v in up if v <= cap[1])
        low = float(q[np.argmax(q[:, 0] > 0.985 * R), 1]) if first else 0.0
        rings = ([(0.0006, low, 0), (low, a, 0)] if 0.002 < low < a - 0.004 else [(0.003, a, 0)] if a > 0.004 else []) + ([(a, b, 1)] if b > a else []) + ([(b, y0, 0)] if y0 - b > 0.002 else []) + [(u, v, 3 if nk and u >= nk[1] / 1000 - 1e-6 and v <= nk[2] / 1000 + 1e-6 else 0) for u, v in zip(up[:-1], up[1:])]
    if not body:
        rings = [q_ for q_ in rings if q_[1] > 0.45 * H]
    an = [turn - math.pi / 2 + (k - 2.5) * math.pi / 4 for k in range(6)]
    dark = lambda y: float(np.interp(y / H, (0, 0.6, 1), lit)) * 255
    o = Mesh()

    def ring(y0, y1, r0, r1, part):
        nr, ny = y1 - y0, r0 - r1
        l = math.hypot(nr, ny) or 1
        P = [(r_ * math.cos(a), y, r_ * math.sin(a)) for y, r_ in ((y0, r0), (y1, r1)) for a in an]
        N = [(nr / l * math.cos(a), ny / l, nr / l * math.sin(a)) for _ in (0, 1) for a in an]
        I = [i for e in range(5) for i in (e, 6 + e, 7 + e, e, 7 + e, 1 + e)]
        f = np.cross(np.subtract(P[I[1]], P[I[0]]), np.subtract(P[I[2]], P[I[0]])) @ np.array(N[I[0]])
        o.add(P, N, [code[part]['uv_'][:2]] * 12, I if f > 0 else I[::-1], layer=255, kind=PLAIN, colour='#808080', occ=np.round([dark(y) for y in (y0, y1) for _ in an]).astype(int), gloss=bits + (LID if can and y0 >= k[3] else 0))
        if not (y0 >= k[3] if can else y0 >= cap[1] - 1e-6):
            o.a[-1][:, 4:7] = [told_round(a, y, spin) for y in (y0, y1) for a in an]

    for y0, y1, part in rings:
        ring(y0, y1, r(y0), r(y1), part)
    if cap:
        ring(cap[1], cap[2] - 0.0012, cap[0], cap[0] - 0.0016, 2)
        top, rt = cap[2] - 0.0012, cap[0] - 0.0016
    else:
        rt = r(top)
    t = np.array([(rt * math.cos(a), top, rt * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]][::-1])
    o.add(t, np.tile((0.0, 1.0, 0.0), (6, 1)), [code[2]['uv_'][:2]] * 6, [i for k in range(1, 5) for i in (0, k, k + 1)], layer=255, kind=PLAIN, colour=srgb(METAL), occ=round(dark(H)), gloss=bits + (LID if can else 0))
    return lay(m, o, at)


def tip(m, n, at, place, body=0, short=False, turn=0.0, spin=0.0):
    """the same bottle in the stand's middle mesh, that Low and Medium have at arm's length too: half of a six-sided shoulder, neck (its
    label, or clear glass over its drink) and cap, and the cap's top; of eight sides where it stands at a row's end. `body`: what shows of
    it under its shoulder, between the first ones (1) or through them, with its label (2); `short`: its neck's label goes up to its cap (a
    dark one on dark glass); `turn`, `spin`: as `behind` has them"""
    d, code, bits = dr.D[n], told(place), FRIDGE + STAYS
    H, q, f = d['H'] / 1000, dr.outline(d['shape']) / 1000, d.get('front')
    q = q[int(np.argmin(q[:, 1])):]
    q = q[:int(np.argmax(q[:, 1] > H - 1e-4)) + 1]
    r = lambda y: float(np.interp(y, q[:, 1], q[:, 0]))
    R = max(q[:, 0])
    if d.get('can'):
        y0, top = 0.66 * H, (H - 0.004, 0.94 * R)
        rings = [(y0, H - 0.0135, R, R, 2), (H - 0.0135, top[0], R, top[1], 2)]
    else:
        c, nk = [v / 1000 for v in d['cap'][2:5]], d.get('neck')
        s = q[(q[:, 1] < c[1]) & (q[:, 1] > 0.3 * H)]
        y0, top = float(s[np.argmax(s[:, 0] < 0.96 * R) if (s[:, 0] < 0.96 * R).any() else 0, 1]), (c[2], c[0] - 0.001)
        at_ = [y0, *([v / 1000 for v in nk[1:3 - short]] if nk else [min(max(d['fill'] / 1000, y0 + 0.02), c[1] - 0.008)]), c[1]]
        rings = [(u, v, R if u == y0 else r(u), r(min(v, c[1] - 0.002)), p) for u, v, p in zip(at_, at_[1:], (0, 3, 0))] + [(c[1], c[2], c[0], top[1], 2)]
    if body:
        a, b = (f[1] / 1000, min(f[2] / 1000, y0)) if body > 1 and f else (0.0, 0.0)
        a, b = a if a > 0.004 else 0.0, y0 if 0 < y0 - b < 0.004 else b
        rings += [(u, v, R, R, p) for u, v, p in ((0.0, a, 0), (a, b, 1), (b, y0, 0)) if v - u > 0.004]
    bare, plain = H - 0.0136 if d.get('can') else 9, 9 if d.get('can') else c[1] - 1e-6       # (from where up it is a can's bare metal; its cap)
    o, dark = Mesh(), lambda y: float(np.interp(y / H, (0, 0.6, 1), (0.55, 0.85, 1.0))) * 255
    e_ = 4 if turn else 3
    an = [turn - math.pi + k * math.pi / e_ for k in range(e_ + 1)]
    for a, b, ra, rb, part in rings:
        l = math.hypot(b - a, ra - rb)
        P = [(s_ * math.cos(t), y, s_ * math.sin(t)) for y, s_ in ((a, ra), (b, rb)) for t in an]
        N = [((b - a) / l * math.cos(t), (ra - rb) / l, (b - a) / l * math.sin(t)) for _ in (0, 1) for t in an]
        I = [i for e in range(e_) for i in (e, e_ + 1 + e, e_ + 2 + e, e, e_ + 2 + e, 1 + e)]
        w = np.cross(np.subtract(P[I[1]], P[I[0]]), np.subtract(P[I[2]], P[I[0]])) @ np.array(N[I[0]])
        o.add(P, N, [code[part]['uv_'][:2]] * len(P), I if w > 0 else I[::-1], layer=255, kind=PLAIN, colour='#808080', occ=np.round([dark(y) for y in (a, b) for _ in an]).astype(int), gloss=bits + (LID if a >= bare else 0))
        if a < min(bare, plain):
            o.a[-1][:, 4:7] = [told_round(t, y, spin) for y in (a, b) for t in an]
    t = np.array([(top[1] * math.cos(a), top[0], top[1] * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]][::-1])
    o.add(t, np.tile((0.0, 1.0, 0.0), (6, 1)), [code[2]['uv_'][:2]] * 6, [i for k in range(1, 5) for i in (0, k, k + 1)], layer=255, kind=PLAIN, colour=srgb(METAL), occ=255, gloss=bits + (LID if d.get('can') else 0))
    return lay(m, o, at)


def shelf(name, runs, seed, high=1, lines=4):
    """`runs`: from the reader's left, (list, columns); `high`: cans stand on each other. The first two lines are drawn one by one,
    the first alone where there is no near level (`line`: wasm/accra-trade drinks.rs), the others as they are seen over those"""
    g = np.random.default_rng(300 + seed)
    gap = 0.005
    x = -(sum((width(li) + gap) * n for li, n in runs) - gap) / 2
    assert x >= -0.2505, (name, x)
    first, second, fronts, close, far = [], [], Mesh(), Mesh(), Mesh()
    lean = np.random.default_rng(700 + seed)                # (how each plain one is turned: by itself, so no other draw moves)
    # (a reader's left is +x)
    for r, (li, n) in list(enumerate(runs))[::-1]:
        w, ids = width(li), LISTS[li]
        shape = typical(ids, r + 1)
        tall, clear_ = max(dr.D[i]['H'] for i in ids) / 1000 - 0.0035, min(dr.D[ids[0]]['glass']) > 0.9
        see = clear_ and dr.D[ids[0]]['what'][1] < 0.2 and min(dr.D[ids[0]]['what'][0]) > 0.5     # (water: the ones behind show through it)
        deep = min(lines, int((ROOM + 0.0015) / (w + 0.0015)))
        for i in range(n):
            # (a row's two ends are seen from along the doors as well: those behind have their whole bodies there, turned to that side)
            end = -1 if r == len(runs) - 1 and i == 0 else 1 if r == 0 and i == n - 1 else 0
            for j in range(deep):
                z = FRONT + w / 2 + j * (w + 0.0015)
                for s in range(high):
                    p = put(li, x + w / 2 + g.uniform(-.0014, .0014), 0.0004 + s * tall, z + g.uniform(-.0015, .0015) * (j < 2), jt=13, jp=0.0, group=r + 1, cold=0.36, foot=0,
                            chance=1.0 if s < high - 1 else (0.95, 0.985, 1, 1)[j])
                    place, spin = (int(p[0]), r + 1, 200 + j, 1.0), D2(lean.uniform(-13, 13))
                    if not j:
                        behind(fronts, shape, p[1:4], (int(p[0]), r + 1, len(first), 1.0), (0.9, 1.0, 1.0), turn=end * math.pi / 6, spin=spin, first=True)
                    if j < 2 and (s == high - 1 or j == 0):
                        (second if j else first).append(p)
                    else:
                        dim = (1.0, 1.0, 1.0, 0.92)[j]
                        behind(close, shape, p[1:4], place, tuple(v * dim for v in (0.42, 0.78, 1.0)), body=clear_ or s < high - 1 or end != 0, turn=end * math.pi / 6, spin=spin)
                    if j == 1 or j and (s == high - 1 or end):
                        tip(far, shape, p[1:4], place, body=(2 if see else 1) if j == 1 else int(see or end != 0), short=j > 1 and len(ids) > 1, turn=end * math.pi / 6, spin=spin)
            x += w + gap
    ps, k_ = first + second, len(first)
    piece(name, None, None, ps, fronts, roof=4, behind=close, back=far, line=k_)


SHELVES = [('lager', 'Chale Lager', (('lager', 6),), {}, 'lager beer', '#3f5a2c'), ('beers', 'Small beers and cider', (('small-beers', 3), ('small-beers', 2), ('small-beers', 2)), {}, 'gold stout cider beer', '#4a3a20'),
           ('minerals', 'Minerals in glass', (('kolas', 3), ('kolas', 2), ('malt', 2)), {}, 'kola orange lemon malt', '#6a2a20'), ('plastic', 'Minerals in plastic', (('pet-kola', 3), ('pet-kola', 2), ('pet-small', 2)), {}, 'kola orange plastic', '#8a4428'),
           ('water', 'Royal Belvik water', (('pet-water', 7),), {}, 'water plastic belvik', '#9db2ba'), ('big-water', 'Royal Belvik water, large', (('big-water', 5),), {'lines': 2}, 'water plastic belvik large', '#9db2ba'),
           ('cans', 'Cans, two high', (('short-cans', 2), ('slim-cans', 2), ('short-cans', 3)), {'high': 2}, 'kola malt energy cans', '#8c2c26'),
           ('home', 'Sobolo, juices and yoghurt', (('home-pet', 3), ('home-pet', 2), ('milk-pet', 2)), {}, 'sobolo pineapple ginger asaana yoghurt brukina', '#a86a3c')]
for i, (nm, _, runs, k, *_r) in enumerate(SHELVES):
    shelf(f'shelf-{nm}', runs, i, **k)


def kind(id, name, icon, tags, pieces, size, colour, a=(), names=None, solid=False, **k):
    """`size` along the shelf, high, deep (m)"""
    w, h, d = size
    r = {'id': id, 'name': name, 'icon': icon, 'tags': f'drinks bottles bar {tags}', 'colours': {'a': list(a), 'b': [], 'c': []}, 'pieces': pieces, 'customers': [],
         'solid': [[0, h / 2, 0, w, h, d]] if solid else [], 'far': [{'box': [0, h * 0.45, 0, w, h * 0.8, d * 0.6], 'colour': colour}], 'size': list(size), **k}
    if names:
        r['colourNames'] = names
    RECIPES.append(r)


pc = lambda piece, at=(0, 0, 0), **k: {'piece': piece, 'at': list(at), **k}
COL = {'spirits': '#8a6a3c', 'bitters': '#8a4a20', 'beers': '#3f5a2c', 'soft': '#6a2a20', 'pet': '#9db2ba', 'home': '#a86a3c', 'mixed': '#7a5a34', 'cans': '#8c2c26'}
TAG = {'spirits': 'gin whisky schnapps cream tonic wine', 'bitters': 'happybrother alomo tonic ginger', 'beers': 'lager stout cider', 'soft': 'minerals kola orange lemon malt glass', 'pet': 'water plastic minerals', 'home': 'sobolo pineapple ginger tigernut asaana lamugin brukina', 'mixed': 'all', 'cans': 'kola malt energy'}
for nm, li, title, _ in ROWS:
    for half in ('', '-half'):
        L = 0.5 if half else 1.0
        kind(f'drinks-{nm}{half}', f"{title}, {'half a metre' if half else 'a metre'} of shelf", '🍾', f'shelf row {TAG[nm]}', [pc(f'row-{nm}{half}')], (L, max(H(n) for n in LISTS[li]), 0.20), COL[nm])
for half in ('', '-half'):
    kind(f'drinks-glasses{half}', f"Clean glasses, {'half a metre' if half else 'a metre'} of shelf", '🥃', 'shelf row glasses tumblers tots', [pc(f'row-glasses{half}')], (0.471 if half else 0.957, H('wine-glass'), 0.23), '#b9c4c6')
kind('drinks-cups', 'Sleeves of plastic cups', '🥤', 'counter cups plastic', [pc('cups', jitter=[0.0, 25])], (0.21, 0.39, 0.23), '#dfe6e8')
kind('drinks-display', 'Counter display of bitters', '🍾', 'counter display happybrother bitters flask', [pc('display')], (0.38, 0.44, 0.25), '#2a2118')
kind('drinks-sachets', 'Bitters by the sachet', '🧴', 'counter box sachets happybrother bitters', [pc('sachet-box', jitter=[0.0, 12])], (0.152, 0.14, 0.12), '#c8951c')
kind('drinks-sachets-hung', 'Strips of bitters sachets, hung', '🧴', 'strips sachets hung happybrother bitters', [pc('sachets-hung')], (0.44, 0.48, 0.03), '#c8951c')
kind('drinks-tray', 'Tray of tots', '🥃', 'counter tray tots shots bitters', [pc('tray-tots', jitter=[0.0, 180])], (0.37, 0.27, 0.37), '#9a9da0')
kind('drinks-served-beer', 'Two beers, poured', '🍺', 'counter table beer glasses served', [pc('served-beer', jitter=[0.02, 25])], (0.35, 0.28, 0.24), '#b98a2c')
kind('drinks-served-mixed', 'A bottle and glasses, with ice', '🍸', 'counter table highball wine whisky served', [pc('served-mixed', jitter=[0.02, 25])], (0.36, 0.30, 0.24), '#b98a4c')
kind('drinks-served-cups', 'Three cups, filled', '🧃', 'counter table cups sobolo juice lager served', [pc('served-cups', jitter=[0.02, 25])], (0.33, 0.19, 0.20), '#b0343c')
kind('drinks-served-soft', 'Minerals and water, opened', '🥤', 'counter table minerals water served', [pc('served-soft', jitter=[0.02, 25])], (0.34, 0.23, 0.20), '#8c3a26')
kind('drinks-table', "A table's drinks, for four", '🍻', 'table drinks served', [pc('table-round', jitter=[0.02, 6])], (0.86, 0.29, 0.52), '#8c6a36')
kind('drinks-straws', 'Straws in a glass', '🥤', 'counter straws glass', [pc('straws', jitter=[0.0, 180])], (0.09, 0.23, 0.09), '#c06a5a')
for nm, title in (('beer', 'beers'), ('soft', 'minerals and water')):
    kind(f'drinks-tub-{nm}', f'Ice bath of {title}', '🧊', 'counter floor ice tub bath cold', [pc(f'tub-{nm}', jitter=[0.0, 180])], (0.46, 0.36, 0.46), '#8f999c')
SOLID = dict(solid=True)
CR = {'lager': ('Crate of Chale Lager', ['#d2920f', '#c98a12'], (0.324, 0.302, 0.247), 'lager beer'), 'stout': ('Crate of Osu Stout', ['#1c1a1c', '#241a18'], (0.404, 0.246, 0.274), 'stout beer'),
      'gold': ('Crate of Labadi Gold', ['#0f5a34', '#14663c'], (0.404, 0.252, 0.274), 'gold beer'), 'kola': ('Crate of minerals', ['#b3161d', '#c01a20', '#1f4fa0'], (0.404, 0.246, 0.274), 'kola minerals soft')}
for nm, (title, a, size, tg) in CR.items():
    kind(f'drinks-crate-{nm}', title, '🧺', f'crate floor {tg}', [pc(f'crate-{nm}', jitter=[0.01, 4])], size, a[0], a, ['Crate'], **SOLID)
kind('drinks-crates', 'Crates of beer and minerals, stacked', '🧺', 'crates stack floor beer minerals empties', [
    pc('crate-lager', (-0.43, 0, 0), jitter=[0.012, 4], paint={'a': '#d2920f'}), pc('crate-lager', (-0.43, 0.304, 0), jitter=[0.014, 5], paint={'a': '#c98a12'}), pc('crate-lager-empties', (-0.43, 0.608, 0), jitter=[0.016, 7], paint={'a': '#d2920f'}, chance=0.7),
    pc('crate-kola', (-0.01, 0, 0.01), jitter=[0.012, 4], paint={'a': '#b3161d'}), pc('crate-kola', (-0.01, 0.248, 0.01), jitter=[0.014, 5], paint={'a': '#b3161d'}), {'any': ['crate-gold', 'crate-kola-empties'], 'at': [-0.01, 0.496, 0.01], 'jitter': [0.016, 6], 'paint': {'a': '#1f4fa0'}},
    pc('crate-stout', (0.42, 0, 0), jitter=[0.014, 5], paint={'a': '#1c1a1c'}), pc('crate-gold', (0.42, 0.248, 0), jitter=[0.016, 8], paint={'a': '#0f5a34'}, chance=0.75)], (1.26, 0.91, 0.29), '#8c4a24', **SOLID)
kind('drinks-cooler', 'Cool box of minerals on ice', '🧊', 'cool box chest ice floor minerals water', [pc('cooler')], (0.62, 0.72, 0.52), 'A', ['#1f55a5', '#b3202a', '#1d7a4c', '#2a7f9c'], ['Box'], **SOLID)
kind('drinks-cooler-beer', 'Cool box of beer on ice', '🧊', 'cool box chest ice floor beer', [pc('cooler-beer')], (0.62, 0.72, 0.52), 'A', ['#b3202a', '#1f55a5', '#d2920f'], ['Box'], **SOLID)
kind('drinks-fridge', 'Drinks fridge, stocked', '🧊', 'fridge cold glass door floor', [pc('fridge')], (0.60, 1.90, 0.62), 'A', ['#f1f1ee', '#8a0f17', '#f1f1ee'], ['Case'], **SOLID)
kind('drinks-pan', 'Head pan of minerals, set down', '🥤', 'head pan street seller minerals', [pc('load-drinks', jitter=[0, 180])], (0.48, 0.25, 0.48), '#8c8c8c', **SOLID)
kind('drinks-pan-water', 'Basin of water bottles, set down', '💧', 'basin street seller water', [pc('load-water', jitter=[0, 180])], (0.48, 0.25, 0.48), 'A', ['#1f55a5', '#b3202a', '#1d7a4c', '#d9a520'], ['Basin'], **SOLID)
kind('table-sauces', 'Ketchup, mayonnaise, pepper sauce, shito', '🍅', 'counter table kitchen sauces ketchup mayonnaise pepper shito', [pc('sauce-bottles', jitter=[0.02, 20])], (0.33, 0.18, 0.08), '#b3261c')
kind('cooking-oil', 'Cooking oil and palm oil by the bottle', '🫙', 'kitchen shelf floor oil palm vegetable zomi', [pc('oil-bottles', jitter=[0.02, 8])], (0.40, 0.31, 0.20), '#c0500f')

# (what a bar pulls and mixes, 22 Dec 2026, evening)
kind('drinks-rack', 'Wine glasses hung in a rack', '🍷', 'rack stemware wine glasses hung upside down over counter', [pc('rack')], (0.60, 0.21, 0.30), '#8b8f8d')
RECIPES[-1]['far'] = [{'box': [0, -0.026, 0, 0.60, 0.052, 0.28], 'colour': '#4a2f1c'}, {'box': [0, -0.165, 0, 0.54, 0.085, 0.24], 'colour': '#8b8f8d'}]
PAPER = ['#d8246c', '#e0a312', '#1f8a86', '#d8481c', '#7a3aa8']
COCKTAILS = 'counter table cocktail mixed drinks colada sunrise mojito whisky ice straw umbrella served'
kind('drinks-cocktails', 'Mixed drinks, two', '🍹', COCKTAILS, [
    {'any': ['mix-colada', 'mix-sunrise', 'mix-lagoon'], 'at': [-0.075, 0, 0.012], 'jitter': [0.008, 180]},
    {'any': ['mix-mint-cooler', 'mix-rocks', 'mix-sobolo-cooler'], 'at': [0.070, 0, -0.018], 'jitter': [0.008, 180]}], (0.26, 0.29, 0.16), '#c98a4c', PAPER, ['Paper umbrella'])
kind('drinks-cocktail', 'A mixed drink', '🍹', COCKTAILS, [{'any': [f'mix-{n}' for n in ('sunrise', 'mint-cooler', 'colada', 'lagoon', 'rocks', 'sobolo-cooler')], 'at': [0, 0, 0], 'jitter': [0.01, 180]}], (0.11, 0.29, 0.11), '#c98a4c', PAPER, ['Paper umbrella'])
kind('drinks-mugs', 'Two mugs of beer, drawn', '🍺', 'counter table beer mug pint lager head served', [pc('mugs-drawn', jitter=[0.02, 180])], (0.30, 0.155, 0.16), '#c98f2a')
kind('drinks-mugs-clean', 'Clean beer mugs on a mat', '🍺', 'counter beer mug glasses clean mat', [pc('mugs-clean', jitter=[0.0, 5])], (0.42, 0.158, 0.23), '#9aa3a4')
kind('drinks-ice-bucket', 'Ice bucket with tongs, a shaker by it', '🧊', 'counter ice bucket tongs shaker steel cocktail', [pc('ice-bucket', (-0.045, 0, 0.0), turn=12, jitter=[0.006, 22]), pc('shaker', (0.112, 0, 0.022), jitter=[0.012, 20], chance=0.8)], (0.34, 0.25, 0.20), '#a5abad')

# (a shelf behind one door of a bar's fridge: its middle at the shelf's, 0.145 m behind the board's front edge)
for nm, title, runs, k, tg, colour in SHELVES:
    kind(f'fridge-{nm}', f'Fridge shelf: {title}', '🧊', f'fridge chiller shelf door cold {tg}', [pc(f'shelf-{nm}')], (0.50, max(H(n) for li, _ in runs for n in LISTS[li]) * k.get('high', 1), 0.25), colour, light=True)

OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'pieces.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(p) for p in PIECES) + '\n]\n')
(OUT / 'sets.json').write_text(json.dumps({'lists': LISTS, 'cans': [n for n, d in dr.D.items() if d.get('can')], 'cloudy': [n for n, d in dr.D.items() if d['what'][1] > 0.2], 'painted': {n: painted(n) for n in dict.fromkeys(i for l in LISTS.values() for i in l)}, 'labels': {n: on_it(n) for n in dict.fromkeys(i for _, _, runs, *_r in SHELVES for l, _ in runs for i in LISTS[l])}, 'sets': {k: [[round(float(x), 5) for x in p] for p in v] for k, v in SETS.items()}}))
here = Path(__file__).parent
(here / 'recipes.json').write_text('[\n' + ',\n'.join('  ' + json.dumps({k: v for k, v in r.items() if k != 'size'}, ensure_ascii=False) for r in RECIPES) + '\n]\n')
by = {p['name']: p for p in PIECES}
table = []
for r in RECIPES:
    names = [n for p in r['pieces'] for n in p.get('any', [p.get('piece')])[:1]]
    n = sum(sum(q[0] != ICE for q in SETS.get(by[x].get('set', ''), [])) for x in names)
    table.append({'id': r['id'], 'what': r['name'], 'along': r['size'][0], 'deep': r['size'][2], 'high': round(r['size'][1], 3), 'triangles': sum(by[x]['tri'][0] for x in names), 'drinks': n})
(here / 'kinds.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(t, ensure_ascii=False) for t in table) + '\n]\n')
for p in PIECES:
    s = SETS.get(p.get('set', ''), [])
    print(f"{p['name']:22} near {p['tri'][0]:5}  mid {p['tri'][1]:4}  drinks far {p['tri'][2]:4}   {sum(q[0] != ICE for q in s):3} drinks {sum(q[0] == ICE for q in s):3} ice")
print(len(PIECES), 'pieces', len(RECIPES), 'kinds', len(LISTS), 'lists')
