"""The shell of the four-engined jet made ready for the game ("Airplane Jet lowpoly" by 00amza, Sketchfab, CC BY 4.0; his drive's airplane_jet_lowpoly.glb, 31 Dec 2026).

  1. python tools/models/source.py <glb> <dir> raw --axes=-x,y,-z --stand
  2. python tools/airport/jumbohull.py split <dir>        turned straight (it stood 2.09 degrees askew), its nose on z 0; the fans painted on discs and the eight-sided wheels left out (ours stand there)
  3. node tools/models/keepuv.mjs <dir> shell <count>     a step of Kobina's remesher, its places in the picture kept; one a count, each from the source
  4. python tools/airport/jumbohull.py sheet <dir>        the picture all levels share (2048): r how light the paint is, its maker's airline taken off; g how far inside a window or
                                                          a pane, b how far inside a door (half: on its edge; the whole range is 24 of its pixels at 4096), and round each window a number of its own (0 to 50)
  5. python tools/airport/jumbohull.py pack <dir> <near> <middle> <far>      public/models/planes/jumbo-shell.bin

Axes as planehull.py: x to its left, y up, aft = -z."""
import json
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WHAT, D = sys.argv[1], Path(sys.argv[2])
HULL, FIN, NACELLE, WING, REST = range(5)
# (left edges and rows in the maker's picture, 1024 wide: windows 7 x 11, doors 30.2 x 53)
DOORS = [(16.8, 602.3), (300, 602.3), (251, 821.3), (500.6, 821.3), (817.7, 821.3), (406.4, 894)]
ROWS = ((612, 645, 0, 1000), (832, 866, 40, 1020), (905, 935, 240, 570))


def read(name):
    b = (D / f'{name}_src.bin').read_bytes()
    n, t = struct.unpack_from('<II', b, 4)
    o, out = 12, []
    for k, c, ty in ((n, 3, '<f4'), (n, 2, '<f4'), (t, 3, '<u4')):
        out.append(np.frombuffer(b, ty, k * c, o).reshape(-1, c).copy())
        o += k * c * 4
    return *out, np.frombuffer((D / f'{name}_nrm.bin').read_bytes(), '<f4').reshape(-1, 3).copy()


def pieces(p, i):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    u, inv = np.unique(np.round(p, 2), axis=0, return_inverse=True)
    g = inv.reshape(-1)[i]
    e = np.concatenate([g[:, :2], g[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(u),) * 2), False)[1][g[:, 0]]


def kind(lo, hi):
    """what a piece is, by its box"""
    size = hi - lo
    if size[2] > 40:
        return HULL
    if hi[1] > 15:
        return FIN
    if size[0] > 3 and size[1] > 3 and 4 < size[2] < 5:
        return NACELLE
    if lo[1] > 1.4 and size[2] > 5 or size[0] > 8:
        return WING
    return REST


if WHAT == 'split':
    p, u, i, n = read('raw')
    a = np.radians(-2.0896)
    for v in (p, n):
        v[:, 0], v[:, 2] = v[:, 0] * np.cos(a) + v[:, 2] * np.sin(a), -v[:, 0] * np.sin(a) + v[:, 2] * np.cos(a)
    p[:, 0] -= (p[:, 0].min() + p[:, 0].max()) / 2
    p[:, 2] -= p[:, 2].max()
    c = u[i].mean(1) * 900
    f = p[i].mean(1)
    # (the same picture is at the engines' other end, seen up the pipe: that stays)
    fan = (np.hypot(c[:, 0] - 455, c[:, 1] - 441) < 42) & (f[:, 2] > np.where(abs(f[:, 0]) > 17, -34.5, -26))
    r, wheel, at = pieces(p, i), np.zeros(len(i), bool), []
    for q in np.unique(r):
        e = p[i[r == q].reshape(-1)]
        lo, hi = e.min(0), e.max(0)
        if lo[1] < 0.05 and hi[1] < 1.4 and 0.5 < hi[0] - lo[0] < 0.8:
            wheel |= r == q
            at.append(((lo + hi) / 2).round(3).tolist())
    print('left out: fans', int(fan.sum()), 'wheels', len(at), int(wheel.sum()), sorted(at))
    i = i[~fan & ~wheel]
    k, inv = np.unique(i.reshape(-1), return_inverse=True)
    p, u, n, i = p[k].astype('<f4'), u[k].astype('<f4'), n[k].astype('<f4'), inv.reshape(-1, 3).astype('<u4')
    (D / 'shell_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(p), len(i)) + p.tobytes() + u.tobytes() + i.tobytes() + np.zeros(len(i), '<u4').tobytes())
    (D / 'shell_nrm.bin').write_bytes(n.tobytes())
    for f in ('albedo0', 'normal0', 'orm0'):
        t = D / f'shell_{f}.rgba'
        if not t.exists():
            t.symlink_to((D / f'raw_{f}.rgba').resolve())
    r = pieces(p, i)
    t = np.zeros(len(i), int)
    for q in np.unique(r):
        e = p[i[r == q].reshape(-1)]
        t[r == q] = kind(e.min(0), e.max(0))
    print('shell', len(i), 'triangles', {q: int((t == q).sum()) for q in range(5)})
    # where a place in the picture lies on its left side
    for name, x, y in [('nose window', 70, 848), ('front row', 600, 848), ('rear row', 100, 628), ('last', 688, 628), ('upper', 300, 921), ('upper last', 549, 921)] + [(f'door {k}', *v) for k, d in enumerate(DOORS) for v in (d, (d[0] + 30.2, d[1] + 53))]:
        q = np.array([x, y]) / 1024
        A, B, C = (u[i[:, j]] for j in range(3))
        d = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1])
        d = np.where(abs(d) < 1e-12, 1e9, d)
        s = ((q[0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (q[1] - A[:, 1])) / d
        w = ((B[:, 0] - A[:, 0]) * (q[1] - A[:, 1]) - (q[0] - A[:, 0]) * (B[:, 1] - A[:, 1])) / d
        for h in np.nonzero((s >= 0) & (w >= 0) & (s + w <= 1))[0]:
            P = p[i[h, 0]] * (1 - s[h] - w[h]) + p[i[h, 1]] * s[h] + p[i[h, 2]] * w[h]
            print('  ', name, np.round([P[0], P[1], -P[2]], 2))

if WHAT == 'sheet':
    from PIL import Image, ImageDraw, ImageFilter
    from scipy.ndimage import distance_transform_edt, find_objects, label
    im = Image.open(D / 'img0.png').convert('RGB')
    a = np.asarray(im).astype(float)
    S, k = 4096, 4
    # the maker's airline off: its red is as light as the white under it, its birds are filled in
    red = (a[..., 0] - a[..., 1] > 45) & (a[..., 0] > 70)
    lum = np.where(red, np.clip(a[..., 0] * 1.12, 0, 242), a.mean(-1))
    e = 1024 / 900
    for box in ((655, 30, 810, 172), (88, 72, 148, 132), (88, 182, 148, 242)):
        x0, y0, x1, y1 = (int(v * e) for v in box)
        q = lum[y0:y1, x0:x1]
        bird = a[y0:y1, x0:x1].min(-1) > 60
        q[bird] = np.median(q[~bird])
    lum = np.asarray(Image.fromarray(lum.astype(np.uint8)).resize((S, S), Image.LANCZOS)).copy()
    src = np.asarray(im).max(-1)
    pic, door = Image.new('L', (S, S)), Image.new('L', (S, S))
    dr, dd, pl = ImageDraw.Draw(pic), ImageDraw.Draw(door), Image.fromarray(lum)
    d2 = ImageDraw.Draw(pl)
    clean = lum.copy()

    def over(x0, y0, x1, y1, by):
        # what is taken off is filled, a row at a time, with what lies on both sides of it
        x0, y0, x1, y1 = (int(v) for v in (x0, y0, x1, y1))
        for y in range(y0, y1):
            a_, b_ = (np.median(clean[max(y - 6, 0):y + 7, s:s + by]) for s in (x0 - by - 2, x1 + 2))
            a_, b_ = (a_, b_) if min(a_, b_) > 60 else (max(a_, b_),) * 2
            for x in range(x0, x1):
                d2.point((x, y), fill=int(a_ + (b_ - a_) * (x - x0) / (x1 - x0)))
    for x, y in DOORS:
        over(x * k - 5, y * k - 13, (x + 30.2) * k + 5, (y + 53) * k + 5, 10)
        dd.rounded_rectangle([x * k + 4, y * k + 2, (x + 30.2) * k - 4, (y + 53) * k - 2], 20, fill=255)
        d2.rounded_rectangle([(x + 9) * k, (y + 25) * k, (x + 14) * k, (y + 29) * k], 5, outline=120, width=3)       # (its handle's cup)
        d2.line([(x + 9.6) * k, (y + 27) * k, (x + 13.4) * k, (y + 27) * k], fill=90, width=4)
    own, cnt = Image.new('L', (S, S)), 0
    do = ImageDraw.Draw(own)
    for y0, y1, x0, x1 in ROWS:
        lab, _ = label(src[y0:y1, x0:x1] < 120)
        for s in find_objects(lab):
            w, h = s[1].stop - s[1].start, s[0].stop - s[0].start
            if 3 <= w <= 14 and 5 <= h <= 16:
                cx, cy = (x0 + (s[1].start + s[1].stop) / 2) * k, (y0 + (s[0].start + s[0].stop) / 2) * k
                if not any(x * k < cx < (x + 30.2) * k and y * k < cy < (y + 53) * k for x, y in DOORS):
                    over(cx - 21, cy - 30, cx + 21, cy + 30, 5)
                    do.rectangle([cx - 24, cy - 32, cx + 24, cy + 32], fill=1 + (cnt * 31) % 50)
                dr.rounded_rectangle([cx - 13, cy - 20, cx + 13, cy + 20], 10, fill=255)
                cnt += 1
    # the flight deck's panes: what is blue
    blue = Image.fromarray(np.clip((a[..., 2] - a[..., 0]) * 5, 0, 255).astype(np.uint8)).resize((S, S), Image.BICUBIC).filter(ImageFilter.GaussianBlur(5))
    pane = np.asarray(blue) > 110
    keep = np.zeros_like(pane)
    keep[int(735 * k):int(805 * k), int(530 * k):int(735 * k)] = True
    keep[int(890 * k):int(950 * k), int(15 * k):int(100 * k)] = True
    glass = (np.asarray(pic) > 0) | (pane & keep)
    print('windows', cnt, 'panes', int(label(pane & keep)[1]))

    def field(m):
        d = np.where(m, distance_transform_edt(m) - 0.5, 0.5 - distance_transform_edt(~m))
        return np.clip(127.5 + d / 12 * 127.5, 0, 255).astype(np.uint8)
    b = np.maximum(field(np.asarray(door) > 0), np.asarray(own))
    small = Image.fromarray(np.stack([np.asarray(pl), field(glass), b], -1)).resize((2048, 2048), Image.BOX)
    o = ROOT / 'public/models/planes/jumbo-sheet.png'
    small.save(o, optimize=True)
    small.resize((1100, 1100)).save(D / 'sheet.jpg')
    print('sheet', o.stat().st_size // 1024, 'KB')

if WHAT == 'pack':
    blob, levels = b'', []
    for c in sys.argv[3:]:
        b = (D / f'shell_own{c}.bin').read_bytes()
        n, m = struct.unpack_from('<II', b, 4)
        o = 12
        p = np.frombuffer(b, '<f4', n * 3, o).reshape(-1, 3); o += n * 12
        q = np.frombuffer(b, '<f4', n * 3, o).reshape(-1, 3); o += n * 12
        u = np.frombuffer(b, '<f4', n * 2, o).reshape(-1, 2); o += n * 8
        i = np.frombuffer(b, '<u4', m, o).reshape(-1, 3)
        r, t = pieces(p, i), np.zeros(len(i), int)
        for k in np.unique(r):
            e = p[i[r == k].reshape(-1)]
            t[r == k] = kind(e.min(0), e.max(0))
        print(c, {k: int((t == k).sum()) for k in range(5)})
        w = np.zeros(n, np.uint8)
        w[i.reshape(-1)] = np.repeat(t, 3)
        v = np.zeros(n, [('p', '<f4', 3), ('n', 'i1', 4), ('u', '<u2', 2)])
        v['p'], v['u'] = p, np.round(np.clip(u, 0, 1) * 65535)
        v['n'][:, :3], v['n'][:, 3] = np.round(q * 127), w
        levels.append({'corners': n, 'indices': m, 'at': len(blob)})
        blob += v.tobytes() + i.astype('<u2').tobytes()
        blob += b'\0' * (-len(blob) % 4)
    h = json.dumps({'levels': levels}).encode()
    h += b' ' * (-len(h) % 4)
    o = ROOT / 'public/models/planes/jumbo-shell.bin'
    o.write_bytes(b'PLN1' + struct.pack('<I', len(h)) + h + blob)
    print('packed', [q['indices'] // 3 for q in levels], o.stat().st_size // 1024, 'KB')
