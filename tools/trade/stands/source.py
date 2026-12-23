"""The stands' heavy sources (docs/worklog/markets-stands.md), 19 Dec 2026: Kobina's models read, remeshed and baked once.

  corn       his corn (Roasted Corn 001, 15 OBJ): the middle cob's 630 kernels, each given its own cell of a colour sheet
             (how roasted it is: the faces that lay to the coals, its crown before its foot), baked by his remesher's own
             bake (bake/) onto a low cob made from the kernels' measured outline. Four looks: light, brown, charred, raw
  coals      his charcoal lumps, one by one: as they are for the bed's height, four of them brought down to 20 triangles
  dispenser  the juice dispenser of his espresso_machine__juice_dispenser_low_poly.glb, its tanks and juices taken out
  machine    his popcorn_machine.glb without its glass, sign and loose switches

  pics       the parts of his photographs the layers are made with

  uv run --no-project --with numpy --with pillow python tools/trade/stands/source.py <dir of his models> <dir of built binremesh and standbake>

Out: pipeline/cache/trade/stands/src."""
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
from common import CACHE, ROOT, acs1  # noqa: E402
from glb import load, parts  # noqa: E402

HIS, BIN = Path(sys.argv[1]), Path(sys.argv[2])
ONLY = sys.argv[3:] or ['pics', 'corn', 'coals', 'dispenser', 'machine']
OUT = CACHE / 'stands/src'
OUT.mkdir(parents=True, exist_ok=True)
slot = lambda *a: subprocess.run([sys.executable, str(ROOT / 'tools/trade/slot.py'), *map(str, a)], check=True)
lin = lambda a: np.where(np.asarray(a, float) <= 0.04045, np.asarray(a, float) / 12.92, ((np.asarray(a, float) + 0.055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
hx = lambda c: lin([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def obj(path):
    L = path.read_text().splitlines()
    v = np.array([q.split()[1:4] for q in L if q.startswith('v ')], np.float64)
    t = np.array([q.split()[1:3] for q in L if q.startswith('vt ')], np.float64).reshape(-1, 2)
    f = np.array([[int(c.split('/')[0]) - 1 for c in q.split()[1:]] for q in L if q.startswith('f ')])
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]      # (strips' joining triangles)
    return v[f], t[f]


def raw(d, kind, k, a):
    """a layer the bakes read: s x s, RGBA"""
    a = np.asarray(a)
    (d / f'{kind}{k}.rgba').write_bytes(np.round(np.clip(a, 0, 255)).astype(np.uint8).tobytes())


def flat(d, k, col, rough, metal, alpha=1.0, s=16):
    raw(d, 'albedo', k, np.tile([*(srgb(np.array(col)) * 255), alpha * 255], (s, s, 1)))
    raw(d, 'normal', k, np.tile([128, 128, 255, 255], (s, s, 1)))
    raw(d, 'orm', k, np.tile([255, rough * 255, metal * 255, 255], (s, s, 1)))


def indexed(P, U):
    key = np.concatenate([np.round(P.reshape(-1, 3) * 1e5), np.round(U.reshape(-1, 2) * 1e5)], 1).astype(np.int64)
    _, a, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return P.reshape(-1, 3)[a], U.reshape(-1, 2)[a], inv.reshape(-1)


def remesh(d, name, P, U, layer, jobs):
    p, u, i = indexed(P, U)
    acs1(d / f'{name}_src.bin', p, u, i, layer)
    for tri, size, tag in jobs:
        slot(BIN / 'binremesh', d, name, tri, size, tag)


if 'corn' in ONLY:
    d = OUT / 'corn'
    d.mkdir(exist_ok=True)
    c = HIS / 'Roasted Corn 001'
    K = [obj(c / f'model_{k}.obj') for k in range(1, 13)]
    P, U = np.concatenate([q[0] for q in K]), np.concatenate([q[1] for q in K])
    stick = np.concatenate([np.full(len(q[0]), n == 11) for n, q in enumerate(K)])
    # (the middle cob lies along z at x 0, y 0.2486; his units: a cob 0.65 long)
    mid = np.abs(P.mean(1)[:, 0]) < 0.105
    P, U, stick = P[mid], U[mid], stick[mid]
    P = P - [0, 0.24856, 0]
    part = parts(P)
    n = part.max() + 1
    cen = np.stack([np.bincount(part, P.mean(1)[:, a], n) for a in range(3)], 1) / np.bincount(part)[:, None]
    core = np.bincount(part, stick, n) > 0
    keep = ~core & (np.hypot(cen[:, 0], cen[:, 1]) < 0.078)
    ids = np.where(keep)[0]
    print('kernels', len(ids), 'triangles', int(np.isin(part, ids).sum()))
    z0, z1 = P[..., 2].min(), P[..., 2].max()
    s = 0.215 / (z1 - z0)
    kz = P[np.isin(part, ids)][..., 2]
    # ---- the outline: the kernels' crowns, ring by ring
    q = P[np.isin(part, ids)].reshape(-1, 3)
    r = np.hypot(q[:, 0], q[:, 1])
    at = np.linspace(kz.min(), kz.max(), 7)
    at[1] = at[0] + (at[-1] - at[0]) * 0.07
    at[-2] = at[-1] - (at[-1] - at[0]) * 0.09
    rad = [np.percentile(r[np.abs(q[:, 2] - a) < 0.012], 93) for a in at]
    qs = P[np.isin(part, np.where(core)[0])].reshape(-1, 3)
    end = qs[qs[:, 2] > kz.max() - 0.004] if (z1 - kz.max()) > (kz.min() - z0) else qs[qs[:, 2] < kz.min() + 0.004]
    far = end[:, 2].max() if (z1 - kz.max()) > (kz.min() - z0) else end[:, 2].min()
    rs = np.percentile(np.hypot(end[:, 0], end[:, 1]), 80)
    prof = [(a, b) for a, b in zip(at, rad)]
    if far > at[-1]:
        prof = [(x, y) for x, y in prof]
        prof = [(prof[0][0] - 0.004, 0.012)] + prof + [(at[-1] + 0.006, rs), (far, rs * 0.95)]
    else:
        prof = [(far, rs * 0.95), (at[0] - 0.006, rs)] + prof + [(at[-1] + 0.004, 0.012)]
        prof = [(-a, b) for a, b in prof[::-1]]
        P = P * [1, -1, -1]                     # (turned, so its stalk is always at the far end)
        cen = cen * [1, -1, -1]
    prof = np.array(prof)
    print('outline', np.round(prof * s * 1000, 1).tolist())
    np.save(d / 'outline.npy', prof * s)
    # ---- the low cob for the bake: 16 sides, its uvs the whole square
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
    run /= run[-1]
    N, pos, nrm, uv, tri = 16, [], [], [], []
    for j, (a, b) in enumerate(prof):
        t = prof[min(j + 1, len(prof) - 1)] - prof[max(j - 1, 0)]
        t = t / np.hypot(*t)
        for e in range(N + 1):
            w = 2 * np.pi * e / N
            x, y = np.cos(w), np.sin(w)
            pos.append((b * x, b * y, a))
            nrm.append((t[0] * x, t[0] * y, -t[1]))
            uv.append((e / N, run[j]))
    for j in range(len(prof) - 1):
        for e in range(N):
            p = j * (N + 1) + e
            tri += [(p, p + 1, p + N + 2), (p, p + N + 2, p + N + 1)]
    pos, nrm, tri = np.array(pos), np.array(nrm), np.array(tri)
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    if (fn * nrm[tri].mean(1)).sum() < 0:
        tri = tri[:, ::-1]
    (d / 'low.bin').write_bytes(struct.pack('<II', len(pos), len(tri)) + pos.astype('<f4').tobytes() + nrm.astype('<f4').tobytes() + np.array(uv, '<f4').tobytes() + tri.astype('<u4').tobytes())
    # ---- every kernel its cell of the sheet
    G, C = 26, 40
    cell = np.full(n, -1)
    cell[ids] = np.arange(len(ids))
    on = np.isin(part, ids) | core[part]
    u2 = U.copy()
    ck = cell[part]
    k = ck >= 0
    u2[k, :, 0] = ((ck[k] % G)[:, None] + 0.06 + 0.88 * U[k][..., 0]) / G
    u2[k, :, 1] = ((ck[k] // G)[:, None] + 0.06 + 0.88 * (1 - U[k][..., 1])) / G
    u2[~k, :, 1] = 1 - U[~k][..., 1]
    p, u, i = indexed(P[on], u2[on])
    acs1(d / 'cob_src.bin', p, u, i, np.where(k[on], 0, 1))
    th = np.arctan2(cen[ids, 1], cen[ids, 0])
    zz = (cen[ids, 2] - cen[ids, 2].min()) / np.ptp(cen[ids, 2])
    stickpic = Image.open(c / 'CornStick.png').convert('RGB').resize((512, 512), Image.LANCZOS)
    sp = lin(np.asarray(stickpic) / 255.0)
    stops = np.array([0, 0.18, 0.4, 0.62, 0.82, 1.0])
    # (Accra's corn is pale: cream when raw, straw to brown on the coals, black where it touched the flame)
    ramp = np.array([hx(x) for x in ('#ead9a2', '#dfbd72', '#c98f3f', '#935423', '#4a2913', '#1d1410')])
    body = lambda L: np.stack([np.interp(L, stops, ramp[:, a]) for a in range(3)], -1)
    for name, base, amount, burn, seed in (('light', 0.13, 0.24, 0.30, 4), ('brown', 0.26, 0.34, 0.5, 9), ('charred', 0.36, 0.42, 0.85, 17), ('raw', 0.0, 0.05, 0.0, 23)):
        g = np.random.default_rng(seed)
        # patches: a few waves round and along, and the three faces it was turned on
        f = sum(g.uniform(0.4, 1) * np.sin(g.integers(1, 4) * th + g.uniform(2, 9) * zz + g.uniform(0, 6.3)) for _ in range(5)) / 2.4
        face = sum(np.exp(-((np.angle(np.exp(1j * (th - a))) / 0.5) ** 2)) * (0.45 + 0.55 * np.sin(zz * g.uniform(5, 11) + g.uniform(0, 6))) for a in np.arange(3) * 2.1 + g.uniform(0, 2))
        L = np.clip(base + amount * np.clip(f, -0.6, 1) + burn * np.clip(face, 0, 1) ** 1.5 + g.normal(0, 0.05, len(ids)), 0, 1)
        S = G * C
        col, orm = np.zeros((S, S, 3)), np.ones((S, S, 3))
        y = 1 - (np.arange(C) + 0.5) / C                                         # 1 at the crown
        for m in range(len(ids)):
            lv = np.clip(L[m] + (y - 0.45) * (0.10 + 0.35 * L[m]), 0, 1)
            foot = np.clip((0.35 - y) / 0.35, 0, 1)
            c1 = body(lv) * (1 - 0.55 * foot[:, None]) * g.uniform(0.9, 1.1) * [1, g.uniform(0.96, 1.03), g.uniform(0.9, 1.08)]
            a, b = m // G * C, m % G * C
            col[a:a + C, b:b + C] = c1[:, None]
            orm[a:a + C, b:b + C, 0] = np.interp(y, [0, 0.3, 0.75], [0.25, 0.6, 1])[:, None]
            orm[a:a + C, b:b + C, 1] = np.clip(0.42 + 0.45 * lv, 0, 0.9)[:, None]
        orm[..., 2] = 0
        # (the skin's own mottling, finer than a kernel)
        m = np.asarray(Image.fromarray((g.random((S // 5, S // 5)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)) / 255.0 - 0.5
        col *= (1 + 0.22 * m)[..., None]
        one = np.full((S, S, 1), 255.0)
        raw(d, 'albedo', 0, np.concatenate([srgb(col) * 255, one], -1))
        raw(d, 'normal', 0, np.tile([128, 128, 255, 255], (S, S, 1)))
        raw(d, 'orm', 0, np.concatenate([orm * 255, one], -1))
        tone = 1.0 if name == 'raw' else 0.62
        raw(d, 'albedo', 1, np.concatenate([srgb(sp * hx('#e6d3a8') / hx('#dcdc9a') * tone) * 255, np.full((512, 512, 1), 255.0)], -1))
        raw(d, 'normal', 1, np.tile([128, 128, 255, 255], (512, 512, 1)))
        raw(d, 'orm', 1, np.tile([200, 215, 0, 255], (512, 512, 1)))
        slot(BIN / 'standbake', d / 'low.bin', d / 'cob_src.bin', d, 512, 0.06, d / name)

if 'coals' in ONLY:
    d = OUT / 'coals'
    d.mkdir(exist_ok=True)
    P, U = obj(HIS / 'Roasted Corn 001/model_0.obj')
    part = parts(P)
    L = []
    for k in range(part.max() + 1):
        q = P[part == k]
        q = q - (q.reshape(-1, 3).min(0) + q.reshape(-1, 3).max(0)) / 2
        L.append(q * 0.36)                      # (his 0.10 to 0.16 units: lumps of 35 to 55 mm)
    L = [q for q in L if len(q) > 60]
    print(len(L), 'lumps,', [round(float(np.ptp(q.reshape(-1, 3), axis=0).max()) * 1000) for q in L[:12]], 'mm')
    np.savez(d / 'lumps.npz', **{f'a{k}': q for k, q in enumerate(L)})
    flat(d, 0, hx('#1c1b1a'), 0.8, 0)
    for k in range(5):
        q = L[k * 3 % len(L)]
        remesh(d, f'lump{k}', q, np.zeros((len(q), 3, 2)), np.zeros(len(q)), [(22, 64, 'low')])

if 'dispenser' in ONLY:
    d = OUT / 'dispenser'
    d.mkdir(exist_ok=True)
    o, j, pic = load(HIS / 'espresso_machine__juice_dispenser_low_poly.glb')
    P, N, U = [(q[3], q[4], q[5]) for q in o if q[1] == 1][0]
    part = parts(P)
    box = [(P[part == k].reshape(-1, 3).min(0), P[part == k].reshape(-1, 3).max(0)) for k in range(part.max() + 1)]
    inside = lambda b: b[0][1] > 0.35 and b[1][1] < 0.59        # the tanks and the juice in them
    cut = np.array([inside(b) for b in box])[part]
    tag = np.array([b[0][1] < 0.1 and b[1][1] < 0.15 and b[0][0] > -0.215 and b[1][0] < -0.12 and b[0][2] > -0.02 and b[1][2] < -0.01 for b in box])[part]
    print('tanks and juice', cut.sum(), "the maker's plate", tag.sum())
    whole = P.reshape(-1, 3)
    mid = (whole.min(0) + whole.max(0)) / 2
    k = 1.06                                   # 0.66 x 0.69 x 0.58 m: a three-tank one
    place = lambda p: (p - [mid[0], 0, mid[2]]) * [-k, k, -k]       # (its taps to -Z: half a turn)
    base = np.asarray(pic(0).convert('RGBA')).astype(float)
    mr = np.asarray(pic(1).convert('RGB').resize(base.shape[1::-1])).astype(float)
    nm = np.asarray(pic(3).convert('RGBA').resize(base.shape[1::-1])).astype(float)
    base[..., 3] = 255
    raw(d, 'albedo', 0, base)
    raw(d, 'normal', 0, nm)
    raw(d, 'orm', 0, np.concatenate([np.full(base.shape[:2] + (1,), 255.0), mr[..., 1:3], np.full(base.shape[:2] + (1,), 255.0)], -1))
    go = ~cut & ~tag
    remesh(d, 'body', place(P[go]), U[go], np.zeros(go.sum()), [(760, 512, 'near'), (150, 512, 'mid')])
    for nme, want in (('tank', lambda b: b[1][1] > 0.58), ('juice', lambda b: b[1][1] <= 0.58)):
        s = cut & np.array([want(b) for b in box])[part]
        np.savez(d / f'{nme}.npz', P=place(P[s]), part=part[s])
        print(nme, s.sum(), np.round(place(P[s]).reshape(-1, 3).min(0), 3), np.round(place(P[s]).reshape(-1, 3).max(0), 3))

if 'machine' in ONLY:
    d = OUT / 'machine'
    d.mkdir(exist_ok=True)
    o, j, pic = load(HIS / 'popcorn_machine.glb')
    k = 0.72                                   # 0.49 wide, 0.70 high: an 8-ounce one
    place = lambda p: p * [-k, k, -k]           # (its sign to -Z)
    P, U, L = [], [], []
    for nm, mesh, mt, p, n, u in o:
        if mesh in (3, 4, 5, 8) or mesh >= 11:
            continue
        print(nm, mesh, mt, len(p), np.round(place(p).reshape(-1, 3).min(0), 3), np.round(place(p).reshape(-1, 3).max(0), 3))
        y, part = p.mean(1)[:, 1], parts(p)
        lay = np.full(len(p), 1 if mt == 0 else 3 if mt == 1 else 2)
        if mesh == 0:
            # (the head and the tray's box in the stand's paint; the posts and the kettle's hanger steel)
            lay = np.where((y > 0.80) | (y < 0.125), 0, 1)
        P.append(place(p)); U.append(np.zeros((len(p), 3, 2))); L.append(lay)
    P, U, L = np.concatenate(P), np.concatenate(U), np.concatenate(L)
    flat(d, 0, [0.214] * 3, 0.42, 0.0, 1.0)      # painted
    flat(d, 1, hx('#b9bcbd'), 0.34, 0.9, 0.0)    # steel
    flat(d, 2, hx('#a7a8a6'), 0.45, 0.9, 0.0)    # the kettle
    flat(d, 3, hx('#1d1d1e'), 0.55, 0.0, 0.0)    # black plastic
    remesh(d, 'body', P, U, L, [(1050, 512, 'near'), (170, 512, 'mid')])
    for nm, mesh, mt, p, n, u in o:
        if mesh in (3, 4):
            print('glass' if mesh == 3 else 'sign', np.round(place(p).reshape(-1, 3).min(0), 3), np.round(place(p).reshape(-1, 3).max(0), 3))
            np.save(d / ('glass.npy' if mesh == 3 else 'sign.npy'), place(p))

if 'pics' in ONLY:
    d = OUT / 'pics'
    d.mkdir(exist_ok=True)
    Image.MAX_IMAGE_PIXELS = None
    rgb = lambda n: Image.open(HIS / n).convert('RGB')
    rgb('smoked-fish/Am151_052_color.png').crop((3400, 1850, 3680, 2600)).save(d / 'flesh.png')
    rgb('Straw Sun Hat/DefaultMaterial_Base_Color.png').crop((2300, 700, 3500, 1900)).resize((600, 600), Image.LANCZOS).save(d / 'weave.png')
    rgb('Roasted Corn 001/Metal_Texture_001.png').resize((512, 1024)).save(d / 'metal.png')
    _, _, pic = load(HIS / 'vintage_popcorn_cart.glb')
    pic(2).convert('RGB').crop((0, 0, 512, 225)).save(d / 'popcorn.png')
    pic(1).convert('RGB').save(d / 'wheel.png')
