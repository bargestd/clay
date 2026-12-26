"""The closed walls over open ground floors as Low and Medium draw them near the player, against the model seen straight on: how much of
its glass is missing on them and how much is drawn where it has none (a lattice drawn plain counts as that). Two seconds, after every paint.

  uv run --no-project --with numpy --with pillow python tools/solids/straighton.py [--data=public/data/v1/solids] [--cache=pipeline/cache/solids]
  ... --show=<footprint> --out=<picture>.jpg      # one building's walls: the model on the left, the panes laid on them on the right
"""
import glob, json, os, struct, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
opt = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
DATA = opt.get('data', f'{ROOT}/public/data/v1/solids')
CACHE = opt.get('cache', f'{ROOT}/pipeline/cache/solids')
GLASS = (60, 69, 77)          # dump.mjs's colour for it
PX = 6                        # a metre
RAIL, OUT, BEHIND = 1.4, 2.5, 20.0   # paint.rs: a clear balustrade's height, how far before the wall something hides it, how far behind it still shows


def panes():
    """each building's panes, by where it stands: corners (city metres) and colour"""
    out = {}
    for fn in glob.glob(f'{DATA}/*_*.bin'):
        b, c = open(fn, 'rb').read(), np.fromfile(fn[:-3] + 'rgb', '<u2')
        count, o, tris, items = struct.unpack_from('<I', b, 4)[0], 8, 0, []
        for _ in range(count):
            x, y, _cut, _top, parts, _ = struct.unpack_from('<ddffII', b, o)
            o += 32
            at = []
            for _ in range(parts):
                at.append(struct.unpack_from('<dd', b, o))
                _how, nv, walls, slabs = struct.unpack_from('<IIII', b, o + 32)
                o += 48 + ((nv * 6 + 3) & ~3) + (((walls + slabs) * 2 + 3) & ~3)
                tris += (walls + slabs) // 3
            items.append(((round(x, 1), round(y, 1)), at))
        k = tris + (tris + 7) // 8
        for key, at in items:
            n, k = int(c[k]), k + 1
            for w in c[k:k + n * 14].reshape(-1, 14):
                v, rgb = w[2:].astype('<i2').reshape(4, 3) / 100, int(w[1])
                out.setdefault(key, []).append((v + [*at[w[0]], 0], ((rgb >> 11) * 8, (rgb >> 5 & 63) * 4, (rgb & 31) * 8)))
            k += n * 14
    return out


def walls(job):
    """one building: its closed walls, the model's glass and the panes' as pictures; the sums, and the pictures if they are wanted"""
    kind, it, p, laid, keep = job
    foot, at = next(f for f in it['feet'] if f['id'] == p['foot']), np.array([it['x'], it['y']])
    tri = np.memmap(f'{CACHE}/{kind}.bin', '<f4').reshape(-1, 3, 3)
    rgb = np.memmap(f'{CACHE}/{kind}.rgb', 'u1').reshape(-1, 3)
    t, c = [], []
    for name, (a, n) in it['parts'].items():
        q = np.array(tri[a:a + n])
        on = (q[:, :, 2].max(1) > p['cut']) & ~((name == 'cl') & (np.ptp(q[:, :, 2], 1) < RAIL))
        t.append(q[on]); c.append(np.array(rgb[a:a + n])[on])
    t, c = np.concatenate(t), np.concatenate(c)
    glass = (c == GLASS).all(1)
    r = np.array(foot['rings'][0])
    side = 1 if np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]) > 0 else -1
    sums, rows = np.zeros(3), []
    for a, b in zip(r, np.roll(r, -1, 0)):
        l = np.hypot(*(b - a))
        if l < 2: continue
        u = (b - a) / l
        n = np.array([u[1], -u[0]]) * side
        size = (max(int(l * PX), 1), max(int((p['top'] - p['cut']) * PX), 1))
        along, out = (t[:, :, :2] - a) @ u, (t[:, :, :2] - a) @ n
        near = np.nonzero((out.max(1) < OUT) & (out.mean(1) > -BEHIND) & (along.max(1) > 0) & (along.min(1) < l))[0]
        at_px = lambda s, z: [(float(x) * PX, size[1] - float(h - p['cut']) * PX) for x, h in zip(s, z)]
        model, ours, seen = Image.new('L', size), Image.new('L', size), (Image.new('RGB', size, (150, 170, 200)), Image.new('RGB', size, (225, 225, 225)))
        d = [ImageDraw.Draw(i) for i in (model, ours, *seen)]
        for k in near[np.argsort(out[near].mean(1))]:
            q = at_px(along[k], t[k, :, 2])
            d[0].polygon(q, fill=255 if glass[k] else 0)
            if keep: d[2].polygon(q, fill=tuple(int(v) for v in c[k]))
        for v, col in laid:
            w = v[:, :2] - at - a
            if (w @ n).max() < 1.2 and (w @ n).min() > -0.3:
                q = at_px(w @ u, v[:, 2])
                if col[0] < 80: d[1].polygon(q, fill=255)
                if keep: d[3].polygon(q, fill=col)
        m, o = np.array(model) > 0, np.array(ours) > 0
        sums += [m.sum(), (m & ~o).sum(), (o & ~m).sum()]
        if keep: rows.append(seen)
    return p['id'], p['foot'], [round(v) for v in p['at'][:2]], p['cut'], p['top'], sums / PX / PX, rows


if __name__ == '__main__':
    laid, jobs = panes(), []
    for kind in ('landmark', 'spec'):
        items = {i['id']: i for i in json.load(open(f'{CACHE}/{kind}.json'))}
        for p in json.load(open(f'{CACHE}/pick-{kind}.json')):
            if p['cut'] > 0 and p['top'] - p['cut'] > 1 and opt.get('show', p['foot']) == p['foot']:
                jobs.append((kind, items[p['id']], p, laid.get((round(p['at'][0], 1), round(p['at'][1], 1)), []), 'show' in opt))
    with Pool(4) as pool: done = pool.map(walls, jobs, 2)
    if 'show' in opt:
        rows = [w for d in done for w in d[6]]
        sheet, y = Image.new('RGB', (max(a.width for a, _ in rows) * 2 + 8, sum(a.height + 8 for a, _ in rows))), 0
        for a, b in rows: sheet.paste(a, (0, y)); sheet.paste(b, (a.width + 8, y)); y += a.height + 8
        sheet.save(opt['out'], quality=90)
    total = sum(d[5] for d in done)
    print(f'{len(done)} buildings closed over their ground floor: {total[0]:.0f} m2 of glass seen straight on, {total[1]:.0f} missing, {total[2]:.0f} drawn where there is none')
    for d in sorted(done, key=lambda d: -d[5][1])[:12]:
        if d[5][1] > 2: print('  {:5.0f} m2 missing of {:5.0f}  {} {} at {}, {:.1f} to {:.1f} m'.format(d[5][1], d[5][0], d[0], '' if d[0] == d[1] else d[1], d[2], d[3], d[4]))
