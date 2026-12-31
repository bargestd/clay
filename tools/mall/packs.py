"""The restaurant and shop pieces of the three packs Kobina holds (28 Dec 2026: "I have all three"), each cut out of its room and made ready for the remesher:
Zeps3D's "Restaurant" and "Gas Station Convenience Store Interior", Eddie Ataberk's "Restaurant Booth".

  uv run --no-project --with numpy --with scipy --with pillow python tools/mall/packs.py <folder of the packs: restaurant, station, booth> [name ...]
  node tools/models/stepdown.mjs pipeline/cache/mall/packs <name> --steps=...

A room's file holds many things in one: its pieces are told apart by which triangles hang together, and a thing is the pieces that lie in a box. What the packs
leave plain (the makers' own colours are not in them) is coloured here. Out, in pipeline/cache/mall/packs: what tools/models/source.py writes (metres, y up,
standing on 0, its face to -z). The third picture's first channel says what takes its copy's colour: 0 does, 255 does not."""
import json
import struct
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[2]
IN, OUT = Path(sys.argv[1]), ROOT / 'pipeline/cache/mall/packs'
OUT.mkdir(parents=True, exist_ok=True)


@lru_cache(None)
def pieces(pack, n):
    """a file's real triangles (m; uv from the top), and which piece each is of"""
    v, t, f = [], [], []
    for line in (IN / pack / f'model_{n}.obj').read_text(errors='replace').splitlines():
        q = line.split()
        if not q:
            continue
        if q[0] == 'v':
            v.append([float(x) for x in q[1:4]])
        elif q[0] == 'vt':
            t.append([float(x) for x in q[1:3]])
        elif q[0] == 'f':
            c = [[int(x or 0) for x in (p.split('/') + ['0'])[:2]] for p in q[1:]]
            f += [(c[0], c[k], c[k + 1]) for k in range(1, len(c) - 1)]
    f = np.array(f)
    p = np.array(v)[f[..., 0] - 1] * (1 if pack == 'booth' else .01)
    u = np.array(t)[f[..., 1] - 1] if t else np.zeros((len(f), 3, 2))
    u = np.stack([u[..., 0], 1 - u[..., 1]], -1)
    real = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-9      # (a strip's joins)
    p, u = p[real], u[real]
    weld = lambda: np.unique(np.round(p.reshape(-1, 3) * 4000).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
    one = np.sort(np.unique(np.sort(weld(), 1), axis=0, return_index=True)[1])                 # (the same triangle twice)
    p, u = p[one], u[one]
    k = weld()
    n_ = k.max() + 1
    g = coo_matrix((np.ones(len(k) * 2), (np.r_[k[:, 0], k[:, 1]], np.r_[k[:, 1], k[:, 2]])), shape=(n_, n_))
    lab = np.unique(connected_components(g, directed=False)[1][k[:, 0]], return_inverse=True)[1]
    lo, hi = np.full((lab.max() + 1, 3), 1e9), np.full((lab.max() + 1, 3), -1e9)
    np.minimum.at(lo, lab, p.min(1))
    np.maximum.at(hi, lab, p.max(1))
    return p, u, lab, lo, hi


def cut(pack, n, box, most=9e9):
    """the pieces of file `n` that lie in `box`"""
    p, u, lab, lo, hi = pieces(pack, n)
    b = np.array(box, float)
    in_ = np.flatnonzero(((lo >= b[:3] - 2e-3) & (hi <= b[3:] + 2e-3)).all(1))
    keep = np.isin(lab, in_)
    if not keep.any():
        raise SystemExit(f'nothing of {pack} {n} in {box}')
    return p[keep], u[keep]


# ---------------------------------------------------------------- materials: a picture or a colour, how rough, how much of a metal, whether it takes its copy's colour
def mat(c, rough=.6, metal=0, own=False, lay=0, tone=1, dent=None):
    """`c`: a colour, or a picture's path; `lay`: metres one length of the picture covers, laid on from the six sides (a piece with no uvs of its own); `tone`: times
    this; `dent`: its normal picture and shaded corners, drawn into the colour (nothing the shops sell is drawn with a normal picture)"""
    if isinstance(c, tuple):
        a = np.full((8, 8, 3), c, float)
    else:
        a = np.asarray(Image.open(IN / c).convert('RGB').resize((1024, 1024), Image.LANCZOS), float)
        if own:
            a = np.clip(a / a.mean((0, 1)) * 205, 0, 255).mean(-1, keepdims=True).repeat(3, -1)
        a = np.clip(a * np.array(tone), 0, 255)
    if dent:
        nrm, ao = (np.asarray(Image.open(IN / q).convert('RGB').resize((1024, 1024), Image.LANCZOS), float) / 255 for q in dent)
        up = np.clip((nrm[..., 2] * 2 - 1), 0, 1) ** 1.5 * np.clip(1 + .35 * (nrm[..., 1] * 2 - 1), .6, 1.4)
        a = np.clip(a * (.35 + .65 * up[..., None]) * (.45 + .55 * ao[..., :1]), 0, 255)
    h, w = a.shape[:2]
    rgba = lambda q: np.dstack([np.broadcast_to(q, (h, w, 3)), np.full((h, w), 255.)]).round().astype(np.uint8)
    return dict(albedo=rgba(a), normal=rgba((128, 128, 255)), orm=rgba((0 if own else 255, rough * 255, metal * 255)), lay=lay)


R, S, B = 'restaurant', 'station', 'booth'
OAK = lambda: mat(f'{R}/wood_med_base_color.png', .5, lay=.55, tone=(1.25, 1.2, 1.12))
CLOTH = lambda: mat(f'{R}/Fabric_furniture_Base_Color.png', .9, own=True)
STEEL, BLACK, DARK = mat((186, 188, 192), .3, 1), mat((26, 27, 29), .35), mat((44, 45, 48), .5)
WHITE, IRON = mat((238, 236, 230), .3), mat((38, 38, 40), .4, 1)


def booth():
    """the bench: wood as it came, the padding in the colour of the shop"""
    p, u = cut(B, 0, (-.7, -.1, .3, .7, 1.1, 1))
    c = u.mean(1)
    pad = (c[:, 0] > .5) & (c[:, 1] < .6)
    dent = (f'{B}/BoothChair_01_normal.png', f'{B}/BoothChair_01_AO.png')
    wood, red = mat(f'{B}/BoothChair_01_albedo.png', .6, dent=dent), mat(f'{B}/BoothChair_01_albedo.png', .4, dent=dent)
    # (the red made grey, as bright all over as leather is, its seams kept)
    a = np.asarray(Image.open(IN / f'{B}/BoothChair_01_albedo.png').convert('RGB').resize((1024, 1024), Image.LANCZOS), float)
    g = np.clip(a[..., 0] / np.median(a[60:580, 540:1000, 0]), .5, 1.25) * 200
    shade = red['albedo'][..., 0].astype(float) / np.maximum(a[..., 0], 1)
    red['albedo'][..., :3] = np.clip(g * shade, 0, 255)[..., None].round().astype(np.uint8)
    red['orm'][..., 0] = 0
    return [(p[~pad], u[~pad], wood), (p[pad], u[pad], red)]


THINGS = {
    # name: (what it is made of, a quarter turns so its face is to -z, size)
    'booth': (booth, 0, 1),
    'slab': (lambda: [(*cut(B, 1, (-1, -.1, -1, 1, 1, 1)), mat(f'{B}/BoothTable_01_albedo.png', .5, dent=(f'{B}/BoothTable_01_normal.png', f'{B}/BoothTable_01_AO.png')))], 0, 1),
    'diner': (lambda: [(*cut(R, 3, (-4.66, 0, -4.6, -4.09, .9, -3.97)), OAK()), (*cut(R, 9, (-4.62, .4, -4.53, -4.1, .55, -3.95)), CLOTH())], 2, 1),
    'table': (lambda: [(*cut(R, 3, (-4.6, -.02, -3.68, -4.05, .82, -3.12)), IRON), (*cut(R, 6, (-4.83, .78, -3.9, -3.83, .85, -2.9)), mat(f'{R}/wood_med_base_color.png', .45))], 0, .9),
    'sofa': (lambda: [(*cut(R, 14, (-6.12, -.03, -4.6, -5.1, .95, -2.26)), CLOTH()), (*cut(R, 9, (-5.92, .4, -4.29, -5.5, .93, -2.6)), mat(f'{R}/fabric.png', .95)), (*cut(R, 10, (-5.84, .4, -2.75, -5.48, .9, -2.4)), mat((206, 150, 52), .95)), (*cut(R, 11, (-5.8, .4, -4.45, -5.45, .91, -4.1)), mat(f'{R}/fabric.png', .95))], 1, .86),
    'lounge': (lambda: [(*cut(R, 3, (4.05, .57, 10.3, 5.1, .62, 11.35)), WHITE), (*cut(R, 8, (4.28, 0, 10.53, 4.86, .6, 11.1)), BLACK)], 0, .8),
    'caddy': (lambda: [(*cut(R, 7, (-4.43, .82, -3.5, -4.17, .96, -3.24)), mat(f'{R}/wood_dark_base.png', .5)), (*cut(R, 0, (-4.43, .85, -3.5, -4.17, 1.06, -3.24)), mat((236, 234, 226), .9)), (*cut(R, 8, (-4.43, .9, -3.5, -4.17, 1.06, -3.24)), STEEL), (*cut(R, 3, (-4.3, .9, -3.46, -4.2, 1.0, -3.4)), mat((66, 48, 38), .4))], 0, .82),
    'bowl': (lambda: [(*cut(R, 0, (-1.16, 1.05, -6.03, -.83, 1.18, -5.7)), WHITE), (*cut(R, 12, (-1.16, 1.12, -6.03, -.83, 1.2, -5.7)), mat(f'{R}/food_base_color.png', .5))], 0, .95),
    'plates': (lambda: [(*cut(R, 0, (.52, .2, -5.95, .87, .42, -5.6)), WHITE)], 0, .85),
    'salad': (lambda: [(*cut(R, 8, (.5, .97, -6.2, 1.57, 1.62, -5.6)), STEEL), (*cut(R, 12, (.65, 1.03, -6.15, 1.5, 1.09, -5.6)), mat(f'{R}/food_base_color.png', .5))], 0, 1),
    'coffee': (lambda: [(*cut(S, 0, (7.28, 1.1, -5.42, 8.17, 1.87, -4.9)), BLACK), (*cut(S, 5, (7.28, 1.1, -5.42, 8.17, 1.87, -4.9)), STEEL)], 3, .85),
    'roller': (lambda: [(*cut(S, 5, (2.03, 1.2, -7.85, 3.35, 1.6, -7.1)), STEEL), (*cut(S, 8, (2.03, 1.3, -7.8, 3.35, 1.6, -7.1)), DARK), (*cut(S, 1, (2.1, 1.2, -7.8, 3.35, 1.4, -7.1)), BLACK), (*cut(S, 19, (2.03, 1.4, -7.8, 3.35, 1.55, -7.1)), mat((146, 62, 36), .3))], 0, .64),
    'press': (lambda: [(*cut(S, 5, (1.177, 1.2, -7.68, 1.756, 1.9, -7.15)), STEEL), (*cut(S, 0, (1.17, 1.2, -7.68, 1.76, 1.9, -7.15)), BLACK)], 0, .72),
    'micro': (lambda: [(*cut(S, 1, (.3, 1.07, -10.85, 1.36, 1.7, -10.1)), STEEL), (*cut(S, 7, (.3, 1.07, -10.85, 1.36, 1.7, -10.1)), DARK)], 2, .54),
    'squeeze': (lambda: [(*cut(S, 15, (3.64, 1.06, -10.72, 3.76, 1.45, -10.6)), mat((235, 235, 235), .35, own=True))], 0, .56),
    'donut': (lambda: [(*cut(S, 31, (7.6, 1.6, -4.74, 7.76, 1.69, -4.59)), mat(f'{S}/pastries_base_color.png', .6))], 0, .72),
    'sugared': (lambda: [(*cut(S, 31, (7.6, 1.6, -4.31, 7.76, 1.69, -4.15)), mat(f'{S}/pastries_base_color.png', .6))], 0, .72),
    'danish': (lambda: [(*cut(S, 31, (7.47, .93, -4.76, 7.68, 1.01, -4.53)), mat(f'{S}/pastries_base_color.png', .6))], 0, .62),
    'swirl': (lambda: [(*cut(S, 31, (7.51, 1.26, -4.74, 7.73, 1.37, -4.51)), mat(f'{S}/pastries_base_color.png', .6))], 0, .62),
}
# a face laid on another (a screen on its panel) is not the remesher's: two at one depth. Kept as it is, its uvs on the whole picture, for goods.py to add
LAID = {'coffee': (S, 14, (7.28, 1.1, -5.42, 8.17, 1.87, -4.9)), 'micro': (S, 14, (.3, 1.07, -10.85, 1.36, 1.7, -10.1))}


def picture(name, tag, k, a):
    (OUT / f'{name}_{tag}{k}.rgba').write_bytes(a.tobytes())
    return [a.shape[1], a.shape[0]]


for name in sys.argv[2:] or THINGS:
    make, turns, size = THINGS[name]
    parts, mats, P, U, L = make(), [], [], [], []
    for k, (p, u, m) in enumerate(parts):
        if m['lay']:
            n = np.abs(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]))
            ax = n.argmax(1)
            pick = np.array([[2, 1], [0, 2], [0, 1]])[ax]
            u = np.take_along_axis(p, np.broadcast_to(pick[:, None], (len(p), 3, 2)), 2) / m['lay']
        P.append(p), U.append(u), L.append(np.full(len(p), k, np.uint32))
        mats.append({t: picture(name, t, k, m[t]) for t in ('albedo', 'normal', 'orm')})
    p, u, l = np.concatenate(P), np.concatenate(U), np.concatenate(L)
    def turned(p):                                       # (a quarter turn: what faced +x faces -z)
        for _ in range(turns):
            p = np.stack([p[..., 2], p[..., 1], -p[..., 0]], -1)
        return p
    p = turned(p)
    lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
    stand = lambda p: (p - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * size
    p = stand(p)
    if name in LAID:
        a, b = cut(*LAID[name])
        np.savez(OUT / f'{name}_laid.npz', p=stand(turned(a)), uv=b)
    # (made smaller, some triangles come down to a line: a mesh with the same corner twice in a face crashes Blender)
    k = np.unique(np.round(p.reshape(-1, 3) * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 3)
    keep = (k[:, 0] != k[:, 1]) & (k[:, 1] != k[:, 2]) & (k[:, 2] != k[:, 0])
    p, u, l = p[keep], u[keep], l[keep]
    # its normals: smooth but for edges sharper than 40 degrees (the files' own are of no use)
    f = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    f1 = f / np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-15)
    w = np.unique(np.round(p.reshape(-1, 3) * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    of = np.repeat(np.arange(len(p)), 3)
    o = np.argsort(w, kind='stable')
    ends = np.flatnonzero(np.r_[True, np.diff(w[o]) > 0, True])
    nn = np.zeros((len(w), 3))
    for a, b in zip(ends[:-1], ends[1:]):
        c, t = o[a:b], of[o[a:b]]
        nn[c] = ((f1[t] @ f1[t].T) > .766) @ f[t]
    nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-15)
    v, at, i = np.unique(np.concatenate([np.round(p.reshape(-1, 3) * 1e5), np.round(u.reshape(-1, 2) * 1e5), np.round(nn * 1e3)], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    (OUT / f'{name}_nrm.bin').write_bytes(nn[at].astype('<f4').tobytes())
    q, t = p.reshape(-1, 3)[at].astype('<f4'), u.reshape(-1, 2)[at].astype('<f4')
    (OUT / f'{name}_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(q), len(l)) + q.tobytes() + t.tobytes() + i.reshape(-1).astype('<u4').tobytes() + l.astype('<u4').tobytes())
    box = [np.round(q.min(0), 4).tolist(), np.round(q.max(0), 4).tolist()]
    (OUT / f'{name}_src.json').write_text(json.dumps({'from': name, 'triangles': len(l), 'vertices': len(q), 'box': box, 'materials': mats}, indent=1))
    print(name, len(l), 'triangles', np.round(np.ptp(q, 0), 3).tolist())
