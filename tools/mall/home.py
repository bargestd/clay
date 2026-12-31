"""Kobina's models for the shops (29 Dec 2026: "models in the external drive, that we should use in place of the toy-ish one we currently have"): beds, cookers, ovens, watches,
pots, a speaker, seats, a lift and more, each put together, cleaned of its maker's marks and made ready for the remesher.

  uv run --no-project --with numpy --with scipy --with pillow python tools/mall/home.py <folder of the models> [name ...]
  node tools/models/stepdown.mjs pipeline/cache/mall/home <name> --steps=...      (or all of them: node tools/mall/home.mjs)

Out, in pipeline/cache/mall/home: what tools/models/source.py writes (metres, y up, standing on 0, its face to -z), and a fourth picture a material, `mask`: red where
it takes its copy's colour, green where it is lit. The remesher bakes all four onto each step's own surface."""
import json
import struct
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/trade/stands'))
from glb import load  # noqa: E402

IN, OUT = Path(sys.argv[1]).resolve(), ROOT / 'pipeline/cache/mall/home'
OUT.mkdir(parents=True, exist_ok=True)
Image.MAX_IMAGE_PIXELS = None
TURN = {'half': ('-x', 'y', '-z'), 'x': ('z', 'y', '-x'), '-x': ('-z', 'y', 'x'), 'z': ('-x', 'y', '-z'), '-z': ('x', 'y', 'z')}      # what its face looks along
srgb = lambda a: np.where(np.asarray(a, float) <= .0031308, np.asarray(a, float) * 12.92, 1.055 * np.maximum(np.asarray(a, float), 1e-9) ** (1 / 2.4) - .055)


# ---------------------------------------------------------------- pictures
@lru_cache(None)
def pic(path, px=1024):
    im = Image.open(IN / path) if isinstance(path, str) else path
    im = im.convert('RGB')
    if im.width != px or im.height != px:
        im = im.resize((px, px), Image.LANCZOS)
    return np.asarray(im, float)


def tile(a, n):
    """the picture `n` times each way, at the size it came"""
    if n == 1:
        return a
    h, w = a.shape[:2]
    s = np.asarray(Image.fromarray(a.round().astype(np.uint8)).resize((w // n, h // n), Image.LANCZOS), float)
    return np.pad(np.tile(s, (n, n, 1)), ((0, h - h // n * n), (0, w - w // n * n), (0, 0)), 'wrap')


def mat(c, rough=.6, metal=0., normal=None, shut=None, own=0, lit=0, tone=1., grey=False, times=1, px=1024, flip=False):
    """`c`, `rough`, `metal`, `normal`, `shut` (its shaded corners): a colour or a number, or a picture; `own`: it takes its copy's colour (its own is made grey); `times`:
    a woven or grained picture laid so many times over; `flip`: a normal picture whose green runs down"""
    get = lambda q, n=times: tile(pic(q, px), n)
    a = get(c) if isinstance(c, str) else np.array(c, float).reshape(1, 1, 3) if isinstance(c, tuple) else np.asarray(c, float)
    one = lambda q, n=times: get(q, n)[..., :1] / 255 if isinstance(q, str) else np.asarray(q, float).reshape(1, 1, 1) if np.ndim(q) == 0 else np.asarray(q, float)
    r, m, s, o, l = one(rough), one(metal), one(1. if shut is None else shut, 1), one(own), one(lit)
    n = np.array((128., 128, 255)).reshape(1, 1, 3) if normal is None else get(normal) if isinstance(normal, str) else normal
    if flip:
        n = n * [1, -1, 1] + [0, 255, 0]
    if grey or np.max(o) > 0:
        g = a.mean(-1, keepdims=True)
        g = np.broadcast_to(g, np.broadcast_shapes(g.shape, np.shape(o)))
        # (as bright as undyed cloth is, its weave kept)
        a = np.where(o > .5, np.clip(g / max(np.median(g[np.broadcast_to(o, g.shape) > .5]) if np.max(o) > 0 else np.median(g), 1) * 205, 0, 255), a) if np.max(o) > 0 else np.repeat(g, 3, -1)
    a = np.clip(a * np.array(tone), 0, 255)
    def rgba(*q):
        h, w = (max(8, *(np.shape(x)[k] for x in q)) for k in (0, 1))
        x = np.concatenate([np.broadcast_to(x, (h, w, np.shape(x)[2])) for x in q], -1)
        return np.dstack([x, np.full((h, w), 255.)]).round().clip(0, 255).astype(np.uint8)
    z = np.zeros((1, 1, 1))
    return dict(albedo=rgba(a), normal=rgba(n), orm=rgba(s * 255, r * 255, m * 255), mask=rgba(o * 255, l * 255, z))


# ---------------------------------------------------------------- shapes: (positions t x 3 x 3, uvs from the top, normals or None, its look)
def real(p, *q):
    d = np.ptp(p.reshape(-1, 3), 0).max()
    k = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-10 * d * d        # (a strip's joining triangles have no size)
    return [p[k], *(None if a is None else a[k] for a in q)]


def loose(p):
    """which piece each triangle is of (those that hang together)"""
    d = np.ptp(p.reshape(-1, 3), 0).max()
    k = np.unique(np.round(p.reshape(-1, 3) / d * 5e4).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
    n = k.max() + 1
    g = coo_matrix((np.ones(len(k) * 2), (np.r_[k[:, 0], k[:, 1]], np.r_[k[:, 1], k[:, 2]])), shape=(n, n))
    lab = np.unique(connected_components(g, directed=False)[1][k[:, 0]], return_inverse=True)[1]
    lo, hi = np.full((lab.max() + 1, 3), 1e18), np.full((lab.max() + 1, 3), -1e18)
    np.minimum.at(lo, lab, p.min(1))
    np.maximum.at(hi, lab, p.max(1))
    return lab, lo, hi


@lru_cache(None)
def obj(d, k):
    v, vt, vn, f = [], [], [], []
    for line in (IN / d / f'model_{k}.obj').read_text(errors='replace').splitlines():
        q = line.split()
        if not q:
            continue
        if q[0] == 'v':
            v.append(q[1:4])
        elif q[0] == 'vt':
            vt.append(q[1:3])
        elif q[0] == 'vn':
            vn.append(q[1:4])
        elif q[0] == 'f':
            c = [[int(x or 0) for x in (s.split('/') + ['0', '0'])[:3]] for s in q[1:]]
            f += [(c[0], c[i], c[i + 1]) for i in range(1, len(c) - 1)]
    f = np.array(f)
    p, u = np.array(v, float)[f[..., 0] - 1], np.array(vt, float)[f[..., 1] - 1] if vt else np.zeros((len(f), 3, 2))
    n = np.array(vn, float)[f[..., 2] - 1] if vn else None
    return real(p, np.stack([u[..., 0], 1 - u[..., 1]], -1), n)


def of(d, k, m, box=None, not_=None):
    """one file of a model in many; `box`: the pieces that lie in it alone"""
    p, u, n = obj(d, k)
    if box is not None or not_ is not None:
        lab, lo, hi = loose(p)
        b = np.array(box if box is not None else not_, float)
        in_ = ((lo >= b[:3] - 1e-3 * abs(b).max()) & (hi <= b[3:] + 1e-3 * abs(b).max())).all(1)
        keep = in_[lab] == (box is not None)
        assert keep.any(), (d, k, box)
        p, u, n = p[keep], u[keep], None if n is None else n[keep]
    return p, u, n, m


@lru_cache(None)
def opened(file):
    return load(IN / file)


def look(file, k, **over):
    """a .glb's own material as it came"""
    _, j, get = opened(file)
    x = j['materials'][k]
    img = lambda e: None if not e else np.asarray(get(j['textures'][e['index']]['source']).convert('RGB').resize((1024, 1024), Image.LANCZOS), float)
    sg, b = x.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness'), x.get('pbrMetallicRoughness', {})
    if sg:                                               # (its shine as a colour: a metal where that is strong)
        a, s = img(sg.get('diffuseTexture')), sg.get('specularGlossinessTexture')
        a = np.full((8, 8, 3), 255.) if a is None else a
        if s:
            q = np.asarray(get(j['textures'][s['index']]['source']).convert('RGBA').resize((1024, 1024), Image.LANCZOS), float)
            metal = np.clip((q[..., :3].max(-1, keepdims=True) / 255 - .25) / .3, 0, 1)
            args = dict(c=a * (1 - metal) + q[..., :3] * metal, rough=np.clip(1 - q[..., 3:] / 255 * sg.get('glossinessFactor', 1), .12, 1), metal=metal)
        else:
            args = dict(c=a, rough=1 - sg.get('glossinessFactor', 1), metal=0.)
    else:
        c, a, mr = np.array(b.get('baseColorFactor', [1, 1, 1, 1]), float)[:3], img(b.get('baseColorTexture')), img(b.get('metallicRoughnessTexture'))
        a = srgb(c).reshape(1, 1, 3) * 255 if a is None else a * srgb(c)
        args = dict(c=a, rough=(1 if mr is None else mr[..., 1:2] / 255) * np.full((1, 1, 1), b.get('roughnessFactor', 1)), metal=(1 if mr is None else mr[..., 2:3] / 255) * np.full((1, 1, 1), b.get('metallicFactor', 1)))
        if mr is not None and x.get('occlusionTexture', {}).get('index') == b['metallicRoughnessTexture']['index']:
            args['shut'] = mr[..., :1] / 255
    n = img(x.get('normalTexture'))
    if n is not None:
        args['normal'] = n
    args.update({k: v(args) if callable(v) else v for k, v in over.items()})
    return mat(**args)


def glb(file, only=None, look_=None, keep=None, **over):
    """a .glb's parts; `only`: the materials taken; `look_`: {material: a look in place of its own}; `keep(node, lo, hi of a piece)`: which pieces"""
    out, seen = [], {}
    list_, j, _ = opened(file)
    for name, _, m, p, n, u in list_:
        if only is not None and m not in only:
            continue
        if m not in seen:
            seen[m] = (look_ or {}).get(m) or look(file, m, **over)
        s = j['materials'][m].get('pbrMetallicRoughness', {}).get('baseColorTexture', {}).get('extensions', {}).get('KHR_texture_transform', {}).get('scale', [1, 1])
        p, u, n = real(p, u * s, n)
        if keep:
            lab, lo, hi = loose(p)
            q = np.array([bool(keep(name or '', a, b)) for a, b in zip(lo, hi)])[lab]
            if not q.any():
                continue
            p, u, n = p[q], u[q], n[q]
        out.append((p, u, n, seen[m]))
    return out


def turned(parts, axes, s=1, at=(0, 0, 0)):
    ax = [('xyz'.index(a[-1]), -1 if a[0] == '-' else 1) for a in (TURN.get(axes) or axes)]
    s = np.broadcast_to(np.array(s, float), 3)
    flip = np.linalg.det(np.array([[g if a == k else 0 for k in range(3)] for a, g in ax], float)) < 0
    out = []
    for p, u, n, m in parts:
        p, n = np.stack([p[..., a] * g for a, g in ax], -1) * s + at, None if n is None else np.stack([n[..., a] * g for a, g in ax], -1) / s
        if flip:
            p, u, n = p[:, ::-1], u[:, ::-1], None if n is None else n[:, ::-1]
        out.append((p, u, n, m))
    return out


def blank(a, *boxes, by=None):
    """writing taken off a picture: each box (parts of its width and height) filled from its left and right edges (or its top and bottom: by='y')"""
    a = a.copy()
    h, w = a.shape[:2]
    for x0, y0, x1, y1 in boxes:
        x0, x1, y0, y1 = round(x0 * w), round(x1 * w), round(y0 * h), round(y1 * h)
        if by == 'y':
            t = np.linspace(0, 1, y1 - y0)[:, None, None]
            a[y0:y1, x0:x1] = a[y0 - 3:y0, x0:x1].mean(0) * (1 - t) + a[y1:y1 + 3, x0:x1].mean(0) * t
        else:
            t = np.linspace(0, 1, x1 - x0)[None, :, None]
            if x1 > w - 4:                               # (writing that runs off the picture's edge: from its left alone)
                a[y0:y1, x0:] = np.median(a[y0:y1, x0 - 3:x0], axis=(0, 1))
                continue
            a[y0:y1, x0:x1] = a[y0:y1, x0 - 3:x0].mean(1, keepdims=True) * (1 - t) + a[y0:y1, x1:x1 + 3].mean(1, keepdims=True) * t
    return a


# ---------------------------------------------------------------- the things
STEEL, IRON, BLACK, CHROME, OAKY = mat((196, 197, 200), .3, 1), mat((30, 30, 32), .55), mat((22, 22, 24), .35), mat((210, 210, 214), .12, 1), 'upholstered-bed/Wood_4K_Color.png'


def bed02():
    d, k = 'bed-02', 2.1 / 9700
    b = lambda n, **q: mat(f'{d}/{n}_BaseColor.png', f'{d}/{n}_Roughness.png', f'{d}/{n}_Metallic.png', f'{d}/{n}_Normal.png', px=2048, **q)
    # (the quilt comes in two parts, patches of one cloth: one material for both, or the remesher holds every join between them as an edge and has few triangles left for the shape)
    cloths = b('Mattress')
    frame, bed = [of(d, 1, b('Bed'))], [np.concatenate(q) for q in list(zip(of(d, 2, cloths), of(d, 3, cloths)))[:3]]
    keep = ~walls(bed[0])
    return proud(turned(frame, ('x', 'z', '-y'), k) + sunk(turned([(bed[0][keep] + [-2677, 5356, 1500], bed[1][keep], bed[2][keep], cloths)], ('x', 'z', '-y'), k)))


def walls(p):
    """which triangles are rags in a seam: a cushion's front and back are sewn with hundreds of scraps of two triangles, and four triangles meet at every edge there.
    The remesher never closes such an edge, so the seam keeps all it has and what stands beside it is brought down to nothing. Front and back meet without them"""
    d = np.ptp(p.reshape(-1, 3), 0).max()
    k = np.unique(np.round(p.reshape(-1, 3) / d * 5e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
    e = np.sort(np.concatenate([k[:, [0, 1]], k[:, [1, 2]], k[:, [2, 0]]]), 1)
    _, i, c = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    i, t = i.ravel(), np.tile(np.arange(len(p)), 3)
    seam = c[i] > 2
    # sides: the triangles that hang together over edges of two
    o = np.argsort(i[~seam], kind='stable')
    a, w = t[~seam][o], i[~seam][o]
    pair = np.flatnonzero(w[1:] == w[:-1])
    side = connected_components(coo_matrix((np.ones(len(pair)), (a[pair], a[pair + 1])), shape=(len(p), len(p))), directed=False)[1]
    area = np.bincount(side, np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1))
    # the sides that meet at one seam: the large ones are the thing's own
    out = np.zeros(side.max() + 1, bool)
    at = np.unique(side[t[seam]])
    if len(at):
        g = connected_components(coo_matrix((np.ones(seam.sum()), (side[t[seam]], side.max() + 1 + i[seam])), shape=(side.max() + 1 + i.max() + 1,) * 2), directed=False)[1]
        for q in np.unique(g[at]):
            meet = at[g[at] == q]
            out[meet[area[meet] < .1 * area[meet].max()]] = True
    return out[side]


def sunk(parts):
    """the gilt bed's sheet, 4 cm lower where the quilt lies on it (from 8 cm in from the quilt's edge): it touches the quilt's folds, and showed through them"""
    ((p, *r),) = parts
    p, (lab, a, b) = p.copy(), loose(p)
    size, cell, lo = b - a, .02, p.reshape(-1, 3).min(0)
    sheet = next(i for i in range(len(a)) if size[i][0] > 1.5 and size[i][2] > 1.9 and size[i][1] < .25)
    at = lambda q: tuple(np.moveaxis(np.floor((q[..., [0, 2]] - lo[[0, 2]]) / cell).astype(int) + 1, -1, 0))
    over = np.zeros(tuple(v.max() + 3 for v in at(p)), bool)
    over[at(p[lab == np.argmax(np.bincount(lab))].mean(1))] = True
    for _ in range(4):
        e = over.copy()
        e[1:] &= over[:-1]; e[:-1] &= over[1:]; e[:, 1:] &= over[:, :-1]; e[:, :-1] &= over[:, 1:]
        over = e
    t = lab == sheet
    q = p[t]
    q[..., 1] -= .04 * over[at(q)]
    p[t] = q
    return [(p, *r)]


def proud(parts):
    """the gilt bed's pads stand 9 mm out of their board, less than a light level is off by, and went under it: out as far again"""
    (p, *r), *rest = parts
    p, (lab, a, b) = p.copy(), loose(p)
    size = b - a
    boards = [j for j in range(len(a)) if size[j][0] > 1.5 and size[j][2] < .08]
    for i in (i for i in range(len(a)) if size[i][2] < .03 and size[i][1] > .2):
        j = min(boards, key=lambda j: abs(a[j][2] + b[j][2] - a[i][2] - b[i][2]))
        way = 1 if b[i][2] > b[j][2] else -1
        z = way * (p[lab == i][..., 2] - (b if way > 0 else a)[j][2])
        p[lab == i, :, 2] += way * np.where(z > 0, z * 1.2, 0)
    return [(p, *r), *rest]


def bed04():
    d, k = 'bed-04', .065
    b = lambda n, **q: mat(f'{d}/{n}_BaseColor.png', f'{d}/{n}_Roughness.png', 0., f'{d}/{n}_Normal.png', px=2048, **q)
    return turned([of(d, 1, b('Bed'))], ('x', 'z', '-y'), k) + turned([(p + [0, 0, -1.23], u, n, m) for p, u, n, m in [of(d, 2, b('Mattress'))]], ('x', 'z', '-y'), k)


U = 'upholstered-bed'
cloth = lambda n, times, ao, **q: mat(f'{U}/Fabric{n}_4K_Color.png' if n != '03' else (205, 200, 190), f'{U}/Fabric{n}_4K_Roughness.png', 0., f'{U}/Fabric{n}_4K_NormalGL.png' if n != '03' else None, f'{U}/{ao}_ambient_occlusion.png', times=times, px=2048, **q)
wood = lambda ao, times=2, **q: mat(OAKY, f'{U}/Wood_4K_Roughness.png', 0., f'{U}/Wood_4K_NormalGL.png', f'{U}/{ao}_ambient_occlusion.png' if ao else None, times=times, px=2048, **q)


def tucked(parts, under, over, by=.035):
    """a part drawn in by `by` (metres) where others lie on it: a sheet that touches the duvet's folds shows through them once the two are brought down"""
    from scipy.spatial import cKDTree
    p, u, n, m = parts[under]
    scale = np.ptp(np.concatenate([q[0].reshape(-1, 3) for q in parts]), 0).max() / 2.231      # (the bed is 2.231 m long)
    at, i = np.unique(np.round(p.reshape(-1, 3) / scale, 5), axis=0, return_inverse=True)
    i = i.ravel()
    out = np.stack([np.bincount(i, n.reshape(-1, 3)[:, k], len(at)) for k in range(3)], 1)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    far = cKDTree(np.concatenate([parts[k][0].mean(1) for k in over]) / scale).query(at)[0]
    t = np.clip((.08 - far) / .04, 0, 1)
    q = p.reshape(-1, 3) - (out * (by * scale * t * t * (3 - 2 * t))[:, None])[i]
    parts[under] = (q.reshape(p.shape), u, n, m)
    return parts


def quilted():
    parts = [of(U, 5, cloth('01', 6, 'bed_frame')), of(U, 14, wood('bed_legs')), of(U, 11, mat((238, 236, 230), .85, shut=f'{U}/bed_sheet_ambient_occlusion.png', px=2048)),
             of(U, 9, cloth('05', 8, 'bed_duvet_top_side', own=1)), of(U, 10, cloth('05', 8, 'bed_duvet_bottom_side', own=1))]      # (its two sides lie on each other: of one cloth, or the one shows through the other)
    parts += [of(U, k, cloth(f, 3, f'pillow_{i}', **q)) for i, (k, f, q) in enumerate(((4, '05', {}), (6, '05', {}), (7, '02', dict(tone=1.5)), (12, '04', dict(tone=1.4))), 1)]
    # (the sheet and the duvet's two sides lie face to face: their shaded corners were black there, and came through on top in patches)
    for k, least in ((2, 150), (3, 150), (4, 255)):
        parts[k][3]['orm'][..., 0] = np.maximum(parts[k][3]['orm'][..., 0], least)
    return tucked(tucked(turned(parts, ('x', 'z', '-y')), 2, (3, 4)), 0, (3, 4), .02)


H = 'home_appliances1a.glb'
three = lambda x0, x1: glb(H, keep=lambda n, a, b: a[0] > x0 and b[0] < x1)
W = 'oven_microwave_and_winecooler.glb'
GREY = mat((58, 59, 62), .35, .6)


def oven(node):
    """its glass left out (the shop lays its own over it), and its maker's name; its clock and keys are lit"""
    def keep(n, a, b):
        return node in n and not (a[2] > .3 and b[2] < .3085 and (b[0] - a[0]) < .3 and (b[1] - a[1]) < .02 and (b[1] - a[1]) > .001)
    shown = lambda k: look(W, k, lit=lambda q: np.clip(q['c'].max(-1, keepdims=True) / 255 * 1.4, 0, 1), rough=.12, metal=0.)
    return glb(W, only=(0, 1, 3, 4, 5, 6), keep=keep, look_={0: mat((168, 169, 172), .28, 1), 1: mat((9, 9, 10), .08), 3: shown(3), 4: GREY, 6: shown(6)})


def ranger():
    d = 'gas-stove-with-oven'
    a, b, c = (f'{d}/{n}' for n in ('649e9fd9-49e1-45ba-aabd-4cede5508951_2.png', '68004673-5c38-4070-aaf3-4a7556cd9f88_0.png', 'f46cf24e-955d-4b0e-a4f9-eceff1bcc72f_4.png'))
    front = pic(a, 1024)
    steel = lambda q: (np.clip((q.mean(-1, keepdims=True) - 120) / 60, 0, 1))
    top = pic(b, 1024)
    side = pic(c, 1024)
    return [of(d, 0, IRON), of(d, 1, mat(top, .32, steel(top))), of(d, 2, IRON), of(d, 3, mat(front, .28, steel(front))), of(d, 4, mat(side, .45)), of(d, 5, GREY), of(d, 6, STEEL)]


J = 'jbl-speaker-professional-1x1'


def speaker(top):
    """the box of the two that stands on a pole, or the big one under it; its name taken off (the shop's goes on)"""
    lo, hi = ((-1, 1.1, -1), (1, 1.6, 1)) if top else ((-1, -.01, -1), (1, .54, 1))
    paint = mat((24, 24, 26), .62, 0., f'{J}/Asphalt027A_1K_NormalDX.png', flip=True)
    grille = mat(pic(f'{J}/TexturesCom_Metal_Grid_1K_alpha_tif.png') * .12 + 4, .45, 0., f'{J}/TexturesCom_Metal_Grid_1K_normal.png')
    foam, plate = mat((8, 8, 9), .95), mat((16, 16, 17), .5)
    m = {8: paint, 26: grille, 27: grille, 7: foam, 21: foam, 0: plate, 20: plate, 5: plate, 18: grille}
    skip = {9, 10, 14, 15, 19}
    out = []
    for k in range(28):
        if k in skip:
            continue
        p, u, n = obj(J, k)
        lab, a, b = loose(p)
        name = (k == 6) & (b - a < .03).all(1) & (abs(a[:, 0]) < .03) & (a[:, 1] < .12)        # (its maker's letters)
        q = ((a > lo).all(1) & (b < hi).all(1) & ~name)[lab]
        if top and k == 27:                               # (letters pressed into the grille's own mesh: that square out, a flat plate in)
            c = p.mean(1)
            q &= ~((abs(c[:, 0]) < .0293) & (abs(c[:, 1] - 1.307) < .0276) & (c[:, 2] > -.07))
        if top and k == 8:                                # (its box came inside out: only its far walls would be drawn)
            p, u, n = p[:, ::-1], u[:, ::-1], None if n is None else -n[:, ::-1]
        if q.any():
            out.append((p[q], u[q], None if n is None else n[q], m.get(k, IRON)))
    if top:
        out.append((block((-.0296, 1.2793, -.05), (.0296, 1.3348, -.0434)), np.zeros((12, 3, 2)), None, mat((14, 14, 15), .4)))
    return out


def block(a, b):
    x, y, z = zip(a, b)
    f = []
    for ax in range(3):
        for e in (0, 1):
            q = []
            for s, t in ((0, 0), (1, 0), (1, 1), (0, 1)) if e else ((0, 0), (0, 1), (1, 1), (1, 0)):
                i = [0, 0, 0]
                i[ax], i[(ax + 1) % 3], i[(ax + 2) % 3] = e, s, t
                q.append((x[i[0]], y[i[1]], z[i[2]]))
            f += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    return np.array(f, float)


def bench():
    d = 'public-bench-001/Public-Chair-001_Mat'
    a = pic(f'{d}_BaseColor.png', 1024)
    blue = np.clip((a[..., 2:] - a[..., :1] - 10) / 40, 0, 1)      # (a mall's is not rusty: the paint whole, in the shop's colour, the legs bare steel)
    seat = np.asarray(Image.fromarray((blue[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(41)).filter(ImageFilter.MinFilter(33)), float)[..., None] / 255
    return [of('public-bench-001', 0, mat(seat * np.array((205., 205, 205)) + (1 - seat) * np.array((190., 191, 194)), seat * .42 + (1 - seat) * .3, 1 - seat, None, f'{d}_AmbientOcclusion.png', own=seat))]


def seats():
    """five in a row: black powder-coated steel in polished frames (Kobina, 30 Dec 2026, from a photograph of the real ones: "the waiting seats need material textures"); their
    holes, too small for a picture, are cut by the material (src/mall/home.ts `pierced`), so none are drawn here"""
    d = 'public-seat/chair'
    a, m = pic(f'{d}_BaseColor.png', 2048), pic(f'{d}_Metallic.png', 2048)[..., :1] / 255
    own = (m < .5).astype(float) * (a.sum(-1, keepdims=True) > 20)
    return [of('public-seat', 1, mat(np.where(own > .5, np.array((30., 31, 33)), np.array((214., 215, 217))), np.where(own > .5, .42, .1), 1 - own, px=2048))]


def dive():
    f = 'dive_watch.glb'
    a = look(f, 0)['albedo'][..., :3].astype(float)
    a = blank(a, (.355, .80, .425, .925), by='y')                 # (its maker's name on the dial)
    q = look(f, 0)
    q['albedo'][..., :3] = a.round().astype(np.uint8)
    b = look(f, 1)
    b['albedo'][..., :3] = blank(b['albedo'][..., :3].astype(float), (.72, .42, .81, .5), by='y').round().astype(np.uint8)
    return turned(glb(f, look_={0: q, 1: b}, keep=lambda n, lo, hi: 'glass' not in n), 'x', .00105)


def casio(gold, shut):
    f = 'casio_watch_gold_and_silver_lowpoly.glb'
    x = {(1, 1): (-.47, -.4), (1, 0): (-.55, -.475), (0, 1): (-.65, -.575), (0, 0): (-.72, -.645)}[gold, shut]
    m = 0 if gold else 1
    q = look(f, m)
    a = q['albedo'][..., :3].astype(float)
    q['albedo'][..., :3] = a.round().astype(np.uint8)
    p = glb(f, only=(m,), look_={m: q}, keep=lambda n, lo, hi: lo[0] > x[0] and hi[0] < x[1])
    return turned(p, ('x', 'z', '-y') if shut else 'half', .6)


def bed01():
    f = 'bed_01.glb'
    lamp = look(f, 2, lit=lambda q: (q['c'].sum(-1, keepdims=True) > 330).astype(float))
    return turned(glb(f, look_={2: lamp, 3: mat((178, 128, 40), .25, 1)}), 'x', .263)


def cloth_bed(f, **q):
    return glb(f, **q)


K = 'kitchen-model-room/gltf_embedded_'
kitchen = lambda: [of('kitchen-model-room', 1, mat(f'{K}3.png', f'{K}4@channels=G.png', f'{K}4@channels=B.png', f'{K}5.png', f'{K}4@channels=R.png', px=2048)),
                   of('kitchen-model-room', 0, mat(f'{K}7.png', f'{K}8@channels=G.png', f'{K}8@channels=B.png', f'{K}9.png', f'{K}8@channels=R.png', px=2048), not_=(-1.1, -.8, -.3, 1.1, .9, -.18))]
E_ = 'elevator.glb'
BRUSHED = lambda: mat((176, 177, 181), .3, 1)
D_ = 'automatic-doors'
doors = lambda *box: [of(D_, 0, mat((172, 174, 178), .34, 1, f'{D_}/Automatic_Door_Normal.TGA.png', f'{D_}/Automatic_Door_AO.TGA.png', px=2048), b) for b in box]      # (its own paint had black smears: bare aluminium)

def beanie():
    q = look('beanie.glb', 0, own=1.)
    q['albedo'][..., :3] = (q['albedo'][..., :3] * .45 + 105).round().astype(np.uint8)
    return q


def enamel():
    """the microwave: its red case in the copy's colour"""
    def own(q):
        c = q['c']
        return ((c[..., :1] > 140) & (c[..., 1:].max(-1, keepdims=True) < 90)).astype(float)
    return glb('microwave_oven.glb', look_={0: look('microwave_oven.glb', 0, own=own)})


CLOTHES = ROOT / 'pipeline/cache/trade/shops/src/garments'
SHOES = ROOT / 'public/data/v1/npc/shoes'


def cloth_of(name):
    """one of the clothes the shops hang (tools/trade/shops/garments.py: cut out, sewn and let fall in a cloth simulation), on a wooden hanger with a steel hook"""
    z = np.load(CLOTHES / f'{name}.npz')
    im = Image.open(CLOTHES / f'{name}.png').convert('RGB')
    a = np.asarray(im.resize((2048, round(2048 * im.height / im.width)), Image.LANCZOS), float)
    p, f, u = z['pos'].astype(float), z['faces'], z['uv'].astype(float)
    weave, uv, kind = tile(pic('upholstered-bed/Fabric01_4K_NormalGL.png'), 4) * .5 + np.array((64., 64, 127.5)), np.stack([u[..., 0], 1 - u[..., 1]], -1)[f], name.split('-')[0]
    # (the one picture is on both halves, the first half of the points its front: behind, no print, pocket or fly; a jersey's number the right way round)
    behind = f.min(1) >= len(p) // 2
    b = blank(a, *{'tee': [(.34, .22, .66, .32)], 'polo': [(.46, .12, .54, .26)], 'jeans': [(.47, .04, .55, .23), (.24, .1, .4, .2), (.6, .1, .76, .2)], 'khaki': [(.47, .04, .55, .23), (.24, .1, .4, .2), (.6, .1, .76, .2)]}.get(kind, [(.47, .1, .53, .8), (.54, .19, .7, .33)] if name == 'shirt-white' else []))
    if kind == 'jersey':
        uv[behind, :, 0] = 1 - uv[behind, :, 0]
    out = [(p[f[w]], uv[w], None, mat(c, .88 if kind != 'jeans' else .8, 0., weave)) for w, c in ((~behind, a), (behind, b))]
    top = p[:, 2].max()
    if name.split('-')[0] in ('jeans', 'khaki', 'shorts', 'skirt'):
        bars, h = [((-.21, 0, top + .012), (.21, 0, top + .012), .008)], top + .012
        bars += [((x, 0, top + .014), (x, 0, top - .035), .012) for x in (-.15, .15)]
    else:
        bars, h = [((0, 0, top + .012), (s * .19, 0, top - .035), .011) for s in (-1, 1)], top + .012
    wood_ = mat((138, 96, 58), .45)
    for q, r, t in bars:
        out.append((tube([q, r], t, 6), None, None, wood_))
    turn_ = [(.022 * np.sin(k), 0, h + .058 - .022 * np.cos(k)) for k in np.linspace(0, 4.2, 8)]
    out.append((tube([(0, 0, h), (0, 0, h + .036), *turn_], .0026, 5), None, None, CHROME))
    return turned([(p, np.zeros((len(p), 3, 2)) if u is None else u, n, m) for p, u, n, m in out], ('x', 'z', '-y'))


def tube(line, r, n):
    line = np.array(line, float)
    rings = []
    for k, c in enumerate(line):
        d = line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]
        d /= np.linalg.norm(d)
        a = np.cross(d, (0, 1, .01))
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        t = np.arange(n) / n * 2 * np.pi
        rings.append(c + r * (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b))
    f = [q for i in range(len(rings) - 1) for k in range(n) for q in ((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n]), (rings[i][k], rings[i + 1][(k + 1) % n], rings[i + 1][k]))]
    f += [(line[e], rings[e][k if e else (k + 1) % n], rings[e][(k + 1) % n if e else k]) for e in (0, -1) for k in range(n)]
    return np.array(f)


def shoe(model, own=0., plain=False):
    """one of Adam's own shoes, the left, as it was made; `own`: in the copy's colour; `plain`: its picture's maker's marks left out"""
    d = SHOES / model
    j = json.loads((d / 'shoe.json').read_text())
    s, b = j['sides'][0], (d / 'mesh.bin').read_bytes()
    nv, nt, a = s['vertices'], s['triangles'], s['at']
    p, u, i = np.frombuffer(b, '<f4', nv * 3, a['pos']).reshape(-1, 3).astype(float), np.frombuffer(b, '<f4', nv * 2, a['uv']).reshape(-1, 2) * (1., -1) + (0, 1), np.frombuffer(b, '<u4', nt * 3, a['index']).reshape(-1, 3)
    p = p * (.28 / np.ptp(p[:, 2]))
    q = p[i]
    if np.einsum('ij,ij->i', q[:, 0], np.cross(q[:, 1], q[:, 2])).sum() < 0:
        i = i[:, ::-1]
    one = lambda n: None if not n else np.asarray(Image.open(d / n).convert('RGB').resize((1024, 1024), Image.LANCZOS), float)
    out, low = [], p[:, 1].min()
    marks = {'skate-shoes': ((.378, .79, .408, .875), (.62, .806, .6415, .868))}.get(model)       # (the maker's name on its heel and its side)
    for g in s['groups']:
        m, f = j['materials'][g['material']], i[g['first']:g['first'] + g['count']]
        c, n, r, e = one(m.get('map')), one(m.get('normalMap')), one(m.get('roughnessMap')), one(m.get('metalnessMap'))
        if marks:
            c, n = blank(c, *marks), None if n is None else blank(n, *marks)
        k = np.array(m.get('color', [1, 1, 1]), float) * 255
        base = dict(rough=m.get('roughness', 1) * (1 if r is None else r[..., 1:2] / 255), metal=0. if e is None else e[..., 2:3] / 255 * m.get('metalness', 1), normal=n)
        skin = (205., 205, 205) if plain else tuple(k) if c is None else c * (k / 255)
        sole = p[f][..., 1].mean(1) < low + .03 if plain else np.zeros(len(f), bool)
        for w, look_ in ((~sole, mat(skin, own=own, **base)), (sole, mat((226, 222, 212), .6))):
            if w.any():
                out.append((p[f[w]], u[f[w]], None, look_))
    return out


def folded():
    """a shirt folded for a shelf: its round folds in front, three layers showing at the sides, the collar's band over the top"""
    out, w, d = [], .29, .36
    weave = mat('upholstered-bed/Fabric03_4K_Roughness.png', .9, 0., 'upholstered-bed/Fabric01_4K_NormalGL.png', own=1, times=6)
    def layer(z0, h, in_, wob):
        n, m = 12, 24
        a = np.linspace(-np.pi / 2, np.pi / 2, n)
        prof = [(d / 2 - in_, z0 + .001)] + [(-d / 2 + h / 2 - h / 2 * np.cos(t) + in_ * .4, z0 + h / 2 + h / 2 * np.sin(t)) for t in a] + [(y, z0 + h) for y in np.linspace(-d / 2 + h, d / 2 - in_, 14)]
        x = np.linspace(-.5, .5, m)
        edge = 1 - np.abs(2 * x) ** 9                     # (its sides are folds too: they go down round)
        g = np.array([[(q * (w - 2 * in_), y + .004 * np.sin(5 * q + wob * 7) , z0 + (z - z0) * (.45 + .55 * e) + (z > z0 + h * .9) * (.0022 * np.sin(11 * q + 9 * y * 3 + wob * 5) + .0016 * np.sin(23 * y + wob * 3 + 6 * q))) for y, z in prof] for q, e in zip(x, edge)])
        t = np.array([[(q + .5, k / (len(prof) - 1) * 1.3) for k in range(len(prof))] for q in x])
        f, v = [], []
        for i in range(m - 1):
            for k in range(len(prof) - 1):
                for c in (((i, k), (i + 1, k), (i + 1, k + 1)), ((i, k), (i + 1, k + 1), (i, k + 1))):
                    f.append([g[q] for q in c]), v.append([t[q] for q in c])
        for i, way in ((0, 1), (m - 1, -1)):              # (its sides closed: left open they come out of the remesher torn)
            c, r = g[i].mean(0), list(range(len(prof))) + [0]
            for a_, b_ in zip(r, r[1:]):
                f.append([c, g[i][a_], g[i][b_]][::way]), v.append([(.5, .5), t[i][a_], t[i][b_]][::way])
        out.append((np.array(f), np.array(v), None, weave))
    for k in range(3):
        layer(k * .013, .015, .002 * (k % 2), k * 1.7 + 1)
    # (the neck: its ribbed band lying on the top fold, open towards the front)
    ring = tube([(.07 * np.sin(t), -.09 - .042 * np.cos(t), 0) for t in np.linspace(-np.pi, np.pi, 25)], .0085, 8)
    ring[..., 2] = .0435 + ring[..., 2] * .3
    out.append((ring, None, None, weave))
    return turned([(p, np.zeros((len(p), 3, 2)) if u is None else u, n, m) for p, u, n, m in out], ('x', 'z', '-y'))


def cabinet(ax, *parts):
    """a cabinet with loose flat sheets in it, `ax` the way it is deep: a drawer's front, a back (some inside out; the remesher drops them): each made a board of 6 mm"""
    out = []
    for p, u, n, m in parts:
        lab, lo, hi = loose(p)
        deep = np.ptp(p[..., ax])
        flat = np.flatnonzero((hi - lo)[:, ax] < 1e-3 * deep)
        keep, P, V = ~np.isin(lab, flat), [], []
        for k in flat:
            q, v = p[lab == k], u[lab == k]
            a, b = lo[k].copy(), hi[k].copy()
            way = 1 if a[ax] > (p[..., ax].min() + p[..., ax].max()) / 2 else -1
            a[ax], b[ax] = sorted((a[ax], a[ax] - way * .015 * deep))
            # (its picture run through it: where a corner of the board is over the sheet)
            A = np.column_stack([np.delete(q.reshape(-1, 3), ax, 1), np.ones(q.shape[0] * 3)])
            fit = np.linalg.lstsq(A, v.reshape(-1, 2), rcond=None)[0]
            r = block(a, b)
            P.append(r), V.append((np.column_stack([np.delete(r.reshape(-1, 3), ax, 1), np.ones(r.shape[0] * 3)]) @ fit).reshape(-1, 3, 2))
        out.append((np.concatenate([p[keep], *P]), np.concatenate([u[keep], *V]), None, m))
    return out


# ---------------------------------------------------------------- the sports shop's dumbbells, the photo shop's cameras
def bell(part, **q):
    """a side of the dumbbell, blank (homepack.py STAMPS writes its weight on), or its bar: one side does for every weight, its size going with the weight's cube root"""
    t = lambda n: pic(f'dumb-bell/Dumb bell_{n}.tga.png', 1024)
    c, shut = blank(t('Albedo'), (.115, .43, .225, .61), (.115, .75, .225, .935)), t('Occlusion')[..., :1]
    # (where the bar went in is painted black, and a side made larger would show the edge of it)
    hole = c.mean(-1) < 24
    c[hole], shut[hole] = np.median(c[~hole], 0), 235
    p, u, n = obj('dumb-bell', 0)
    lab, lo, hi = loose(p)
    k = lab == next(i for i in range(len(lo)) if (lo[i][0] > 0) == (part == 'side') and (abs(lo[i][0] + hi[i][0]) < 1) == (part != 'side'))
    return [(p[k], u[k], None if n is None else n[k], mat(c if part == 'side' else (158, 161, 166), shut=np.maximum(shut / 255, .55), **q))]


def ringed(a, words, x, y, r, tall, start, colour=(226, 228, 230)):
    """a lens's own words round its rim, clockwise from `start` degrees past the top: x, y, r and the letters' height in parts of the picture, whose top is its foot"""
    from PIL import ImageDraw, ImageFont
    h = 4 * len(a)
    im, font = Image.new('L', (h, h)), ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', round(tall * h * 1.35))
    at = np.radians(start)
    for w in words:
        half = font.getlength(w) / 2 / (r * h)
        at += half
        q = Image.new('L', (font.size * 2, font.size * 2))
        ImageDraw.Draw(q).text((font.size, font.size), w, font=font, fill=255, anchor='mm')
        q = q.rotate(-np.degrees(at), Image.BICUBIC)
        c = (x * h + np.sin(at) * r * h, (1 - y) * h - np.cos(at) * r * h)
        im.paste(255, (round(c[0]) - font.size, round(c[1]) - font.size), q)
        at += half * 1.12
    m = np.asarray(im.resize((len(a), len(a)), Image.LANCZOS), float)[::-1, :, None] / 255
    return a * (1 - m) + np.array(colour, float) * m


def rim(a, x, y, r0, r1, fill=None):
    """a ring of a picture made one, whatever is written there: each spot takes what is usual at its own distance from the middle"""
    a = a.copy()
    j, i = np.mgrid[:len(a), :len(a)] / len(a)
    d = np.hypot(i - x, j - y)
    for q in np.arange(r0, r1, 1 / len(a)):
        k = (d >= q) & (d < q + 1 / len(a))
        a[k] = np.percentile(a[k], 30, axis=0) if fill is None else fill
    return a


def rid(file, m, boxes, rims=(), **over):
    """a .glb's material with its maker's writing taken out of every picture it is in"""
    def do(k, flat=None):
        def f(q):
            a = np.asarray(q[k], float)
            if a.ndim < 3 or len(a) < 64:
                return a
            a = blank(a, *boxes)
            for r in rims:
                a = rim(a, *r, fill=flat)
            return a
        return f
    return look(file, m, **{**dict(c=do('c'), rough=do('rough'), metal=do('metal'), normal=do('normal', (128., 128, 255))), **over})


def slr():
    f = 'camera_canon_eos_400d.glb'
    # (its pictures call the plastic nearly half metal, and its edges mirrored the hall: the ring its lens sits on is the only steel)
    steel = lambda q: (np.asarray(q['metal'], float) > .8) * 1.
    body = rid(f, 0, [(.82, 0, 1, .048), (.885, .378, .925, .415), (.47, .262, .513, .3), (.622, .447, .685, .504), (.03, .08, .13, .19)], metal=steel)
    ring = lambda q: ringed(rim(blank(np.asarray(q['c'], float), (.46, .055, .56, .0765), (.54, .32, .6, .35)), .742, .735, .158, .195), 'AFRICAN STAR  ZOOM  18-55mm  1:3.5-5.6', .742, .735, .175, .0155, -20)
    barrel = rid(f, 1, [(.46, .055, .56, .0765), (.54, .32, .6, .35)], [(.742, .735, .163, .19)], c=ring, metal=0.)
    # (its glass was clear, over a cone and a small lens behind: those are what is seen)
    return glb(f, only=(0, 1, 3, 4, 5, 6), look_={0: body, 1: barrel, 3: mat((34, 32, 38), .16, .4), 4: mat((58, 40, 74), .07)})


def rangefinder():
    f, at = 'photo_camera_fed-1.glb', [(.075, .745, .203, .862), (.205, .8, .3, .855)]
    # (its lens's glass was clear, over nothing)
    return glb(f, look_={0: rid(f, 0, at), 1: mat((20, 25, 34), .06)})


def zoom():
    f, x, y = 'style_dslr_camera.glb', .873, .658
    at = [(.25, .742, .296, .788), (.004, .752, .068, .776)]
    j, i = np.mgrid[:1024, :1024] / 1024
    # (its glasses were left white and in flat colours, to be seen through clear ones: painted as dark coated glass, and its foot as the barrel is)
    eye = ((np.hypot(i - x, j - y) < .052) | ((i > .64) & (i < .81) & (j < .155)))[..., None]
    foot = ((i > .5) & (j < .245))[..., None]
    ring = lambda q: np.where(eye, (20., 26, 40), np.where(foot, (34., 34, 36), ringed(rim(blank(np.asarray(q['c'], float), *at), x, y, .094, .122), 'AFRICAN STAR   ZOOM  35-80mm  1:4-5.6', x, y, .107, .0125, -80)))
    return [q for q in glb(f, only=(0,), look_={0: rid(f, 0, at, c=ring, metal=0., rough=lambda q: np.where(eye, .16, np.maximum(q['rough'], .42)))})]


# ---------------------------------------------------------------- the bank's (29 Dec 2026)
def cut(parts, axis, least):
    """what lies past a plane alone (`axis` 0 to 2, from `least` up): the triangles across it are cut there, their pictures with them"""
    out = []
    for p, u, n, m in parts:
        n = np.zeros_like(p) if n is None else n
        v = np.concatenate([p, u, n], -1)
        side = p[..., axis] - least
        keep = [v[(side >= 0).all(1)]]
        for q, s in zip(v[(side >= 0).any(1) & (side < 0).any(1)], side[(side >= 0).any(1) & (side < 0).any(1)]):
            ring = []
            for i in range(3):
                j = (i + 1) % 3
                if s[i] >= 0:
                    ring.append(q[i])
                if (s[i] >= 0) != (s[j] >= 0):
                    ring.append(q[i] + (q[j] - q[i]) * s[i] / (s[i] - s[j]))
            keep.append(np.array([[ring[0], ring[i], ring[i + 1]] for i in range(1, len(ring) - 1)]))
        v = np.concatenate(keep)
        if not len(v):
            continue
        out.append((*real(v[..., :3], v[..., 3:5], v[..., 5:]), m))
    return out


def seen(parts, ways, px=700, least=.06):
    """the triangles some of the `ways` (looked from, a direction each) show; what is shut inside a thing goes. Spots thrown over all of it, the nearest in each cell kept.
    One that is seen from its back alone is turned round (an ATM's screen and a cooler's edge had come so: they are not drawn at all where backs are left out)"""
    p = np.concatenate([q[0] for q in parts])
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
    cell = np.linalg.norm(np.ptp(p.reshape(-1, 3), 0)) / px
    rnd = np.random.default_rng(7)
    of_ = np.repeat(np.arange(len(p)), np.maximum(6, np.ceil(area / cell ** 2 * 6)).astype(int))
    a, b = rnd.random((2, len(of_), 1))
    a, b = np.where(a + b > 1, 1 - a, a), np.where(a + b > 1, 1 - b, b)
    at = p[of_, 0] + a * (p[of_, 1] - p[of_, 0]) + b * (p[of_, 2] - p[of_, 0])
    count, best, fore, aft = np.bincount(of_, minlength=len(p)), *np.zeros((3, len(p)))
    face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    face /= np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-20)
    for w in ways:
        w = np.array(w, float) / np.linalg.norm(w)
        r = np.cross(w, (0, 1, 0) if abs(w[1]) < .9 else (1, 0, 0))
        r /= np.linalg.norm(r)
        x, y, z = (at @ r / cell), (at @ np.cross(r, w) / cell), -(at @ w)
        i = (np.floor(x - x.min()).astype(np.int64) * 4096 + np.floor(y - y.min()).astype(np.int64))
        near = np.full(i.max() + 1, 1e9)
        np.minimum.at(near, i, z)
        shown = np.bincount(of_, z <= near[i] + 2 * cell, len(p)) / count
        best, d = np.maximum(best, shown), face @ w
        fore, aft = fore + shown * np.maximum(d, 0), aft + shown * np.maximum(-d, 0)
    keep, back, o, out = best > least, aft > 3 * fore, 0, []
    for q, u, n, m in parts:
        k, b = keep[o:o + len(q)], back[o:o + len(q)]
        o += len(q)
        q, u, n = q.copy(), u.copy(), None if n is None else n.copy()
        for v in (q, u, n):
            if v is not None:
                v[b] = v[b][:, ::-1]
        if n is not None:                                # (its normals too, where they looked in with it)
            f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
            n[(f * n.sum(1)).sum(1) < 0] *= -1
        if k.any():
            out.append((q[k], u[k], None if n is None else n[k], m))
    return out


def rimmed(parts, deep=.012):
    """a rim going back from every loose sheet of one or two triangles (an ATM's screen, a panel's edge): the remesher takes such a sheet for a stray and leaves it out"""
    out = []
    for p, u, n, m in parts:
        lab, k = loose(p)[0], np.unique(np.round(p.reshape(-1, 3) * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
        P, U_, N = [p], [u], [np.zeros_like(p) if n is None else n]
        for i in np.flatnonzero(np.bincount(lab) <= 2):
            t = np.flatnonzero(lab == i)
            f = np.cross(p[t, 1] - p[t, 0], p[t, 2] - p[t, 0]).sum(0)
            back = -f / np.linalg.norm(f) * deep
            edges = [(a, b) for a in t for b in range(3)]
            for a, b in edges:
                x, y = k[a, b], k[a, (b + 1) % 3]
                if any(k[c, d] == y and k[c, (d + 1) % 3] == x for c, d in edges):
                    continue
                q, w, uq, uw = p[a, b], p[a, (b + 1) % 3], u[a, b], u[a, (b + 1) % 3]
                P.append(np.array([[w, q, q + back], [w, q + back, w + back]]))
                U_.append(np.array([[uw, uq, uq], [uw, uq, uw]]))
                N.append(np.zeros((2, 3, 3)))
        out.append((*(np.concatenate(v) for v in (P, U_, N)), m))
    return out


def round_(up=(-20, 5, 30, 60, 85), turn=range(0, 360, 30)):
    return [(np.cos(np.radians(e)) * np.sin(np.radians(a)), np.sin(np.radians(e)), np.cos(np.radians(e)) * np.cos(np.radians(a))) for e in up for a in turn]


def atm():
    """the front of it alone: it stands in a wall, so its back, its sides and all that is inside it are left out"""
    f = 'atm_cabinet_-_free_3d_model.glb'
    return rimmed(seen(cut(glb(f, keep=None, look_={1: mat((236, 242, 252), .5, lit=1)}), 2, .0), round_((-15, 5, 25, 45, 65), range(-75, 76, 15))))


def cooler():
    """without the bottle it came with (the 20 litre one stands on it), nor the panel inside it just behind its front: three faces met at that panel's edges, and the
    remesher, which keeps two, left the cabinet's side out"""
    p, u, n, m = zip(*glb('game_ready_water_cooler__brochure_stand.glb', keep=lambda n, a, b: 'Object_6' in n and b[1] < 1.3))
    p, u, n = (np.concatenate(q) for q in (p, u, n))
    k = ~((abs(p[..., 2] - .0565) < .002).all(1) & (np.ptp(p[..., 1], 1) > 1))
    assert (~k).sum() == 2, (~k).sum()
    return rimmed(seen([(p[k], u[k], n[k], m[0])], round_()))


def bottle():
    """its outside: what is behind it is seen through it (home.ts CLEAR), so its inner wall is not missed. It came in two halves that share every edge: joined first, or
    the remesher tears them apart along it"""
    p = glb('20l_blue_water_dispenser_bottle.glb', look_={0: mat((176, 208, 232), .06)})
    return seen([(*(np.concatenate(q) for q in list(zip(*p))[:3]), p[0][3])], round_((-85, -50, -20, 5, 30, 60, 85)), px=500, least=.12)


def pot(name, **over):
    """one of the drive's fired pots (CC0), as big as a shop sells them (unpacked first: tools/mall/unpack.mjs)"""
    return seen(glb(ROOT / f'pipeline/cache/mall/plain/{name}.glb', **over), round_())


sys.path.insert(0, str(Path(__file__).parent))
import soft  # noqa: E402

THINGS = {
    'toy-bear': (lambda: soft.bear(mat), '-z', 1), 'football': (lambda: soft.football(mat), '-z', 1), 'bag-tote': (lambda: soft.handbag(mat), '-z', 1), 'bag-flap': (lambda: soft.handbag(mat, 'flap'), '-z', 1),
    'lamp-table': (lambda: soft.lamp(mat), '-z', 1),
    'scent-square': (lambda: soft.scent(mat), '-z', 1), 'scent-round': (lambda: soft.scent(mat, 'round'), '-z', 1),
    'pot-jug': (lambda: pot('ceramic-26-terracotta-jug'), 'z', 1.75), 'pot-beaker': (lambda: pot('ceramic-37-brown-beaker'), 'z', 2.3), 'pot-violet': (lambda: pot('ceramic-38-violet-vase', own=1), 'z', 2.0), 'pot-green': (lambda: pot('ceramic-45-green-beaker'), 'z', 2.3),
    **{f'bell-{kg}': (lambda: bell('side', rough=.62, own=1), '-z', .00065 * (kg / 9) ** (1 / 3)) for kg in (2, 5, 10, 20)},
    'bell-bar': (lambda: bell('bar', rough=.2, metal=1.), '-z', .00065), 'bell-grip': (lambda: bell('bar', rough=.5, own=1), '-z', .00065),
    'camera-slr': (slr, 'z', .0379), 'camera-old': (rangefinder, 'z', .6), 'lens-zoom': (zoom, ('x', '-y', '-z'), 1),
    # name: (its parts, what its face looks along in the file, size or its height in metres)
    'bed-quilt': (quilted, '-z', 1), 'bed-gilt': (bed02, '-z', 1), 'bed-stripe': (bed04, '-z', 1), 'bed-ribbed': (bed01, '-z', 1),
    'bed-grey': (lambda: cloth_bed('bed.glb'), '-z', .97),
    'bed-satin': (lambda: glb('bed-with-more-pillows.glb', keep=lambda n, a, b: not n.startswith(('Pillow_2.002', 'Plane.002'))), 'z', .0085),
    'bedside': (lambda: turned(cabinet(1, of(U, 0, wood('Bedside')), of(U, 2, wood('Bedside'))), ('x', 'z', '-y')), '-z', 1),
    'dresser': (lambda: turned(cabinet(0, of(U, 1, wood('Dresser_1')), of(U, 13, wood('Dresser_1'))), ('x', 'z', '-y')), '-x', 1),
    'dresser-2': (lambda: turned(cabinet(0, of(U, 8, wood('Dresser_2')), of(U, 3, wood('Dresser_2'))), ('x', 'z', '-y')), '-x', 1),
    'stand-gilt': (lambda: turned([of('bed-02', 0, mat('bed-02/End_Table_BaseColor_02.png', 'bed-02/End_Table_Roughness.png', 'bed-02/End_Table_Metallic.png', 'bed-02/End_Table_Normal.png', px=2048), (-1800, -700, -2600, 800, 1400, 150)), of('bed-02', 4, mat((255, 240, 214), .5, lit=1), (-700, -700, 100, 700, 700, 1200))], ('x', 'z', '-y'), 2.1 / 9700), '-z', 1),
    'stand-round': (lambda: turned([of('bed-04', 3, mat('bed-04/Side_Table_BaseColor.png', 'bed-04/Side_Table_Roughness.png', 'bed-04/Side_Table_Metallic.png', 'bed-04/Side_Table_Normal.png', px=2048), (14, 6, 0, 23, 15, 8))], ('x', 'z', '-y'), .065), '-z', 1),
    'hob': (lambda: glb('universal-home-327-collection7-cc0.glb'), 'z', 1),
    'range': (ranger, 'z', (.0056, .0076, .006)), 'oven': (lambda: oven('OFEN'), 'z', .715), 'oven-small': (lambda: oven('MIRKO'), 'z', .715), 'wine': (lambda: oven('WINE'), 'z', .715),
    'microwave': (enamel, '-x', .25),
    'washer': (lambda: three(-2.6, -.8), 'z', .44), 'fridge': (lambda: three(-.8, .8), 'z', .47),
    'casserole': (lambda: glb('cooking_pot.glb'), 'z', .115), 'saucepan': (lambda: glb('pot.glb', look_={0: STEEL, 1: BLACK}), 'z', .088),
    'keyboard': (lambda: glb('keyboard.glb'), 'x', .415), 'pallet': (lambda: glb('epal_pallet.glb'), 'z', .487),
    'speaker': (lambda: speaker(1), 'z', 1), 'sub': (lambda: speaker(0), 'z', 1),
    'cinema': (lambda: glb('cinema_seat.glb'), 'z', .655), 'bench': (bench, 'z', .0082), 'seats': (seats, 'z', .0098),
    'watch-strap': (lambda: glb('ambassador_heritage_1863_watch_-_2048px2.glb', keep=lambda n, a, b: not (a[1] > .00535 and b[0] - a[0] > .03)), 'x', 1), 'watch-dive': (dive, '-z', 1),
    'watch-gold': (lambda: casio(1, 1), '-z', 1), 'watch-silver': (lambda: casio(0, 1), '-z', 1), 'watch-gold-flat': (lambda: casio(1, 0), '-z', 1), 'watch-silver-flat': (lambda: casio(0, 0), '-z', 1),
    'kitchen': (kitchen, 'z', 1.55),
    # (the lift's cabin without its board of buttons, which was a photograph of six floors the mall does not have: ours is made in wasm/accra-mall lift.rs)
    'lift': (lambda: glb(E_, only=(0, 2, 4, 5), look_={0: BRUSHED(), 2: mat((255, 250, 240), .5, lit=1), 4: mat((66, 67, 70), .3, 1), 5: mat((150, 154, 158), .1, 1)}, keep=lambda n, a, b: b[0] < -.02 and a[2] > -1.6 and b[2] < 1.6 and not (a[0] > -.12) and not (b[2] < -1.36 and a[1] > 1.2)), 'x', .75),
    'door-leaf': (lambda: doors((-7.3, -.5, .2, -3.3, 233, 100)), '-x', .01), 'door-head': (lambda: doors((-11.3, 232, -385, 4, 276, 385)), '-x', .01), 'door-eye': (lambda: doors((4, 230, -13.5, 11.2, 239, 13.5)), 'x', .01),
    'hat-bucket': (lambda: glb('bucket_hat.glb', look_={0: mat(pic('upholstered-bed/Fabric02_4K_Color.png') * .25 + 150, .9, 0., 'upholstered-bed/Fabric02_4K_NormalGL.png', own=1, times=2)}), 'z', .00125),
    'hat-beanie': (lambda: glb('beanie.glb', look_={0: beanie()}), 'z', .66), 'folded': (folded, 'z', 1),
    **{f'wear-{n}': ((lambda n=n: cloth_of(n)), 'z', 1) for n in ('dress-wax', 'dress-wax2', 'jeans', 'khaki', 'kaba', 'tee-red', 'polo-stripe', 'shirt-wax2', 'tee-black', 'jersey', 'shirt-white', 'shirt-check', 'smock', 'skirt-wax', 'shorts', 'kids-dress', 'dress-plain', 'jeans-dark')},
    'atm': (atm, 'z', 1), 'cooler': (cooler, 'z', 1), 'bottle': (bottle, 'z', .72),
    'chair-task': (lambda: seen(glb('office_chair.glb'), round_()), 'z', .92),
    'shoe-sneakers': (lambda: shoe('sneakers', 1., True), 'z', 1), 'shoe-suede': (lambda: shoe('suede-sneaker', 1., True), 'z', 1), 'shoe-clogs': (lambda: shoe('clogs', 1., True), 'z', 1),
    'shoe-flip-flops': (lambda: shoe('flip-flops'), 'z', 1), 'shoe-heels': (lambda: shoe('high-heels'), 'z', 1), 'shoe-leather': (lambda: shoe('leather-shoes', 1., True), 'z', 1), 'shoe-slides': (lambda: shoe('slides', 1., True), 'z', 1),
    'shoe-skate': (lambda: shoe('skate-shoes', 1.), 'z', 1), 'shoe-derby': (lambda: shoe('police-derby-shoes'), 'z', 1), 'shoe-janes': (lambda: shoe('mary-janes'), 'z', 1), 'shoe-boots': (lambda: shoe('police-combat-boots'), 'z', 1),
}


def picture(name, tag, k, a):
    (OUT / f'{name}_{tag}{k}.rgba').write_bytes(a.tobytes())
    return [a.shape[1], a.shape[0]]


def ready(name):
    make, face, size = THINGS[name]
    parts = turned(make(), face, size)
    looks, P, U_, N, L = [], [], [], [], []
    for p, u, n, m in parts:
        k = next((i for i, q in enumerate(looks) if q is m), len(looks))
        if k == len(looks):
            looks.append(m)
        P.append(p), U_.append(u), N.append(np.zeros_like(p) if n is None else n), L.append(np.full(len(p), k, np.uint32))
    p, u, n, l = (np.concatenate(q) for q in (P, U_, N, L))
    lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
    p = p - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    # (made smaller, some triangles come down to a line: a mesh with the same corner twice in a face crashes Blender)
    unit = 1e5 if np.ptp(p.reshape(-1, 3), 0).max() > .3 else 1e6
    k = np.unique(np.round(p.reshape(-1, 3) * unit).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
    keep = (k[:, 0] != k[:, 1]) & (k[:, 1] != k[:, 2]) & (k[:, 2] != k[:, 0])
    p, u, n, l, k = p[keep], u[keep], n[keep], l[keep], k[keep]
    # its normals: the file's own, or smooth but for edges sharper than 40 degrees
    f = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    f1 = f / np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-18)
    flat = n.reshape(-1, 3)
    size_ = np.linalg.norm(flat, axis=1)
    bad = (size_ < 1e-6).reshape(-1, 3).any(1)
    if bad.any():
        w, own = k.ravel(), np.repeat(np.arange(len(p)), 3)
        o = np.argsort(w, kind='stable')
        ends = np.flatnonzero(np.r_[True, np.diff(w[o]) > 0, True])
        nn = np.zeros((len(w), 3))
        for a, b in zip(ends[:-1], ends[1:]):
            c, t = o[a:b], own[o[a:b]]
            nn[c] = ((f1[t] @ f1[t].T) > .766) @ f[t]
        flat = np.where(np.repeat(bad, 3)[:, None], nn, flat)
    flat = flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-18)
    n = flat.reshape(-1, 3, 3)
    key = np.concatenate([np.round(p.reshape(-1, 3) * unit), np.round(u.reshape(-1, 2) * 1e5), np.round(flat * 1e3)], 1).astype(np.int64)
    _, at, i = np.unique(key, axis=0, return_index=True, return_inverse=True)
    q, t = p.reshape(-1, 3)[at].astype('<f4'), u.reshape(-1, 2)[at].astype('<f4')
    (OUT / f'{name}_nrm.bin').write_bytes(flat[at].astype('<f4').tobytes())
    (OUT / f'{name}_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(q), len(l)) + q.tobytes() + t.tobytes() + i.reshape(-1).astype('<u4').tobytes() + l.astype('<u4').tobytes())
    mats = [{t: picture(name, t, i, m[t]) for t in ('albedo', 'normal', 'orm', 'mask')} for i, m in enumerate(looks)]
    box = [np.round(q.min(0), 4).tolist(), np.round(q.max(0), 4).tolist()]
    (OUT / f'{name}_src.json').write_text(json.dumps({'from': name, 'triangles': len(l), 'vertices': len(q), 'box': box, 'materials': mats}, indent=1))
    return f'{name} {len(l)} triangles {np.round(np.ptp(q, 0), 3).tolist()} {len(looks)} looks'


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[2:] or list(THINGS)
    with ProcessPoolExecutor(5) as e:
        for r in [e.submit(ready, n) for n in names]:
            try:
                print(r.result(), flush=True)
            except Exception as x:
                print('FAILED', repr(x), flush=True)
