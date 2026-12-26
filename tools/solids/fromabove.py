"""What Low and Medium draw of the hand-built models near the player, laid beside the models from straight above.

    uv run --no-project --with numpy --with pillow python tools/solids/fromabove.py [solids folder] [--png=folder] [--sides]

Run after every bake and paint. A line a model: how many m2 of what both draw differ in colour, where, and from which colour
to which; most lines should be under 30 m2. With --png, a picture of each model over 40 m2: the model, the solids, the
difference in red. It found, in nine seconds, stripes missing from the University's practice pitch, wedges in the conference
centre's terrace and two roundabouts gone at Jubilee House, after the pictures of the whole round had been passed. Seen from
beside and from 300 m up, the worse of the two: a layer is drawn nearer the eye the further off it is, and the University's
pitch came through its own stripes from the air only.
With --sides (a minute): from twelve sides, how many m2 have the model's colour beside the building and lose it far off,
where a layer comes through what stands before it. It should be under 20 m2 a side.
Reads pipeline/cache/solids (tools/solids/dump.mjs) and the .bin and .rgb of public/data/v1/solids.
"""
import collections, glob, json, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw

CACHE = 'pipeline/cache/solids/'
args = [a for a in sys.argv[1:] if not a.startswith('--')]
SOLIDS = args[0] if args else 'public/data/v1/solids'
PNG = next((a[6:] for a in sys.argv if a.startswith('--png=')), None)
SC = 2.0      # pixels a metre
APART = 75    # how far two colours are to count as different, over the three channels


# how much nearer the eye a layer is drawn, a rank (m; src/render/materials.ts, OPEN_NEAR): beside it, and from the air
LIFTS = (0.015, 0.25)


def draw(T, col, rank, box, lift=0.0):
    """the topmost colour and height of triangles over a box, from above, a layer drawn `lift` nearer a rank"""
    x0, y0, x1, y1 = box
    W, H = int((x1 - x0) * SC), int((y1 - y0) * SC)
    img, zb = np.full((H, W, 3), -1, np.int16), np.full((H, W), -1e9)
    P = np.stack([(T[:, :, 0] - x0) * SC, (y1 - T[:, :, 1]) * SC], 2)
    D = (P[:, 1, 1] - P[:, 2, 1]) * (P[:, 0, 0] - P[:, 2, 0]) + (P[:, 2, 0] - P[:, 1, 0]) * (P[:, 0, 1] - P[:, 2, 1])
    lo, hi = np.ceil(P.min(1) - .5).astype(int), np.floor(P.max(1) - .5).astype(int)
    for n in np.nonzero((np.abs(D) > 1e-6) & (hi >= lo).all(1) & (hi[:, 0] >= 0) & (hi[:, 1] >= 0) & (lo[:, 0] < W) & (lo[:, 1] < H))[0]:
        a, e = np.maximum(lo[n], 0)
        b, f = min(hi[n, 0] + 1, W), min(hi[n, 1] + 1, H)
        px, py, d = P[n, :, 0], P[n, :, 1], D[n]
        X, Y = np.arange(a, b) + .5, (np.arange(e, f) + .5)[:, None]
        u = ((py[1] - py[2]) * (X - px[2]) + (px[2] - px[1]) * (Y - py[2])) / d
        v = ((py[2] - py[0]) * (X - px[2]) + (px[0] - px[2]) * (Y - py[2])) / d
        w = 1 - u - v
        z = u * T[n, 0, 2] + v * T[n, 1, 2] + w * T[n, 2, 2] + rank[n] * lift
        m = (u >= 0) & (v >= 0) & (w >= 0) & (z > zb[e:f, a:b])
        zb[e:f, a:b][m] = z[m]
        img[e:f, a:b][m] = col[n]
    return img, zb


def solids():
    """by a footprint's middle (mm): its parts' triangles, colours, layers, whether drawn, cut and top"""
    out = collections.defaultdict(list)
    for name in sorted(glob.glob(SOLIDS + '/*_*.bin')):
        b, c, o, k, rows = open(name, 'rb').read(), np.fromfile(name[:-3] + 'rgb', '<u2'), 8, 0, []
        for _ in range(struct.unpack_from('<I', b, 4)[0]):
            x, y, cut, top, parts, _pad = struct.unpack_from('<ddffII', b, o)
            o += 32
            for _ in range(parts):
                ax, ay = struct.unpack_from('<dd', b, o)
                nv, walk, solid = struct.unpack_from('<III', b, o + 36)
                room = (nv * 6 + 3) & ~3
                v = np.frombuffer(b, '<i2', nv * 3, o + 48).reshape(-1, 3) / 100
                i = np.frombuffer(b, '<u2', walk + solid, o + 48 + room).reshape(-1, 3)
                o += 48 + room + (((walk + solid) * 2 + 3) & ~3)
                rows.append(((round(x * 1000), round(y * 1000)), cut, top, v[i] + [ax, ay, 0], k))
                k += len(i)
        for key, cut, top, t, f in rows:
            cc, g = c[f:f + len(t)].astype(int), np.arange(f, f + len(t))
            rank = (c[k + g // 8].astype(int) >> (g % 8 * 2)) & 3
            out[key].append((t, np.stack([(cc >> 11) * 255 // 31, (cc >> 5 & 63) * 255 // 63, (cc & 31) * 255 // 31], 1), rank, cc != 0, cut, top))
    return out


def core(m):
    """without its edge: one a pixel wide is the drawing's own"""
    return m[1:-1, 1:-1] & m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:]


def side(k):
    """from side `k` of twelve (eight level, four from 30 degrees up): what is right from beside the building and wrong from afar"""
    a, h = (k % 8) * np.pi / 4 + (np.pi / 8 if k > 7 else 0), .5 if k > 7 else 0.
    eye, right = np.array([np.cos(a) * (1 - h * h)**.5, np.sin(a) * (1 - h * h)**.5, h]), np.array([-np.sin(a), np.cos(a), 0])
    R, have, out = np.stack([right, np.cross(eye, right), eye]), solids(), []
    for kind in ('landmark', 'spec'):
        tri = np.memmap(CACHE + kind + '.bin', '<f4').reshape(-1, 3, 3)
        rgb = np.memmap(CACHE + kind + '.rgb', 'u1').reshape(-1, 3)
        for it in json.load(open(CACHE + kind + '.json')):
            q = [x for f in it['feet'] if f.get('at') for x in have.get((round(f['at'][0] * 1000), round(f['at'][1] * 1000)), []) if len(x[0])]
            if not q:
                continue
            t, col, rank, shown = (np.concatenate([x[i] for x in q])[np.concatenate([x[3] for x in q])] for i in range(4))
            if not (rank > 0).any():
                continue
            t = (t - [it['x'], it['y'], 0]) @ R.T
            box = (*(t.reshape(-1, 3).min(0)[:2] - 1), *(t.reshape(-1, 3).max(0)[:2] + 1))
            model, zm = draw(np.concatenate([np.array(tri[a:a + n], float) for a, n in it['parts'].values()]) @ R.T,
                             np.concatenate([np.array(rgb[a:a + n]) for a, n in it['parts'].values()]), np.zeros(sum(n for _, n in it['parts'].values())), box)
            (near, zn), (far, _) = draw(t, col, rank, box), draw(t, col, rank, box, 0.16)
            off = [np.abs(model - x).sum(2) for x in (near, far)]
            lost = core((model[..., 0] >= 0) & (near[..., 0] >= 0) & (np.abs(zm - zn) < .3) & (off[1] > off[0] + 25)).sum() / SC**2
            if lost > 1:
                out.append((lost, it['id']))
    return k, sorted(out, reverse=True)


def above():
    """every model from straight above, near and far, the worse of the two"""
    have, rows = solids(), []
    tri = np.memmap(CACHE + 'landmark.bin', '<f4').reshape(-1, 3, 3)
    rgb = np.memmap(CACHE + 'landmark.rgb', 'u1').reshape(-1, 3)
    for it in json.load(open(CACHE + 'landmark.json')):
        mine = [(f, have.get((round(f['at'][0] * 1000), round(f['at'][1] * 1000)))) for f in it['feet'] if f.get('at')]
        q = [x for _, r in mine if r for x in r]
        if not q:
            continue
        T = np.concatenate([np.array(tri[a:a + n], float) for a, n in it['parts'].values()]) + [it['x'], it['y'], 0]
        B = np.concatenate([np.array(rgb[a:a + n]) for a, n in it['parts'].values()])
        t, col, rank, shown = (np.concatenate([x[k] for x in q]) for k in range(4))
        p = t.reshape(-1, 3)
        box = (*(p.min(0)[:2] - 2), *(p.max(0)[:2] + 2))
        a, _ = draw(T, B, np.zeros(len(T)), box)
        seen = [draw(t[shown], col[shown], rank[shown], box, l) for l in LIFTS]
        # (a closed block, or the one over a cut, covers what is under its top)
        im = Image.new('F', (a.shape[1], a.shape[0]), -9.)
        dr = ImageDraw.Draw(im)
        for f, r in mine:
            top = f['top'] if not r else max(r[0][5], r[0][4] + .5) if r[0][4] > 0 else None
            if top is not None:
                for k, g in enumerate(f['rings']):
                    dr.polygon([((x + it['x'] - box[0]) * SC, (box[3] - y - it['y']) * SC) for x, y in g], fill=float(top) if k == 0 else -9.)
        block = np.array(im)
        for d, dz in seen:
            d[(block > dz) & (block > 0)] = -1
        # (the worse of the two)
        worst = lambda d: ((a[..., 0] >= 0) & (d[..., 0] >= 0) & (np.abs(a - d).sum(2) > APART)).sum()
        d = max((d for d, _ in seen), key=worst)
        both = (a[..., 0] >= 0) & (d[..., 0] >= 0)
        off = both & (np.abs(a - d).sum(2) > APART)
        ys, xs = np.nonzero(core(off))
        kinds = collections.Counter((tuple(int(v) // 16 * 16 for v in a[y + 1, x + 1]), tuple(int(v) // 16 * 16 for v in d[y + 1, x + 1])) for y, x in zip(ys, xs))
        where = (round(box[0] + (xs.mean() + 1) / SC), round(box[3] - (ys.mean() + 1) / SC)) if len(xs) else ''
        rows.append((len(xs) / SC**2, both.sum() / SC**2, it['id'], where, '; '.join(f'{m} -> {s} {n / SC**2:.0f}' for (m, s), n in kinds.most_common(3))))
        if PNG and rows[-1][0] > 40:
            Image.fromarray(np.concatenate([np.where(a < 0, [255, 0, 255], a), np.where(d < 0, [255, 0, 255], d),
                                            np.where(off[..., None], [255, 40, 40], np.where(both[..., None], a // 3, 0))], 1).astype(np.uint8)).save(f'{PNG}/{it["id"]}.png')
    for off, of, name, where, kinds in sorted(rows, reverse=True):
        print(f'{off:6.0f} m2 of {of:6.0f}  {name} {where} {kinds}')
    print(f'{sum(r[0] for r in rows):.0f} m2 of {sum(r[1] for r in rows):.0f} differ, {len(rows)} models')


if __name__ == '__main__':
    if '--sides' in sys.argv:
        with ProcessPoolExecutor(4) as pool:
            for k, out in pool.map(side, range(12)):
                print(f'{k * 45 if k < 8 else k * 45 - 337:4d} deg{"" if k < 8 else ", 30 up"}: {sum(m for m, _ in out):.0f} m2 lost far off', '; '.join(f'{n} {m:.0f}' for m, n in out[:5]))
    else:
        above()
