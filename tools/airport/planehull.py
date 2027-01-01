"""The shell of the regional jet (a CRJ-900) made ready for the game, from the model on Kobina's drive ("Airplane CRJ-900 Cityjet.zip", 31 Dec 2026).

  1. python tools/models/source.py <obj> <dir> crj --axes=x,z,-y --scale=9.927 --albedo=<its picture>      (36.24 m long, as the maker's data sheet says)
  2. python tools/airport/planehull.py split <dir>        its shell without the wheels, legs and small loose bits (made anew: wasm/accra-airport plane/gear.rs)
  3. node tools/models/keepuv.mjs <dir> shell <count>     a step of Kobina's remesher, its places in the picture kept; one a count, each from the source
  4. python tools/airport/planehull.py sheet <dir>        the one picture all levels share (2048): r how light the paint is, g how far inside a window,
                                                          b how far inside a door (half: on its edge; the whole range is 0.19 m), nothing of the airline's
  5. python tools/airport/planehull.py pack <dir> <near> <middle> <far>      public/models/planes/crj-shell.bin

Our axes: x to its left, y up, z forward, its nose on z 0; in the text and in Rust "aft" is -z."""
import json
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
WHAT, D = sys.argv[1], Path(sys.argv[2])
# what a corner is a part of, for the livery (src/airport/plane.ts)
HULL, FIN, NACELLE, WING, BARE = range(5)


def src(name):
    b = (D / f'{name}_src.bin').read_bytes()
    n, t = struct.unpack_from('<II', b, 4)
    o, out = 12, []
    for k, c, ty in ((n, 3, '<f4'), (n, 2, '<f4'), (t, 3, '<u4'), (t, 1, '<u4')):
        out.append(np.frombuffer(b, ty, k * c, o).reshape(-1, c))
        o += k * c * 4
    return *out, np.frombuffer((D / f'{name}_nrm.bin').read_bytes(), '<f4').reshape(-1, 3)


def pieces(p, i):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    u, inv = np.unique(np.round(p, 3), axis=0, return_inverse=True)
    g = inv.reshape(-1)[i]
    e = np.concatenate([g[:, :2], g[:, 1:]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(u),) * 2), False)[1][g[:, 0]]


def kind(lo, hi):
    """what a piece is, by its box; None: made anew"""
    size = hi - lo
    if size[2] > 30:
        return HULL
    if hi[1] < 2.0 and lo[1] < 1.4 and size.max() < 1.6 and (hi[2] > -3.2 or -20.8 < lo[2] < -19):
        if hi[1] < 1.95 and (hi[1] < 1.0 or lo[1] < 0.9):
            return None                         # wheels and legs
    if hi[1] > 6.9:
        return FIN
    if size[0] < 4 and abs(lo[0]) > 1.4 and size[2] > 3.9 and size[1] > 1.4:
        return NACELLE
    if size[0] > 1.4:
        return WING if size[0] > 3 else NACELLE
    if size.max() < 0.75 and hi[1] < 2:
        return None if size.max() < 0.6 else WING
    return WING


if WHAT == 'split':
    p, u, i, m, n = src('crj')
    r, keep, part = pieces(p, i), np.zeros(len(i), bool), np.zeros(len(i), int)
    for k in np.unique(r):
        t = r == k
        q = p[i[t].reshape(-1)]
        w = kind(q.min(0), q.max(0))
        if w is None:
            print('  left out', int(t.sum()), np.round(q.min(0), 2), np.round(q.max(0), 2))
        else:
            keep |= t
            part[t] = w
    # the glass laid over the cockpit (a second skin the hull pokes through: the panes are cut out of the hull by their outlines, plane/mod.rs), and the painted fans
    c = u[i].mean(1) * 1400
    lay = (c[:, 0] < 332) & (c[:, 1] > 684) & (c[:, 1] < 732)
    fan = (np.hypot(c[:, 0] - 100, c[:, 1] - 1031) < 93) | (np.hypot(c[:, 0] - 1299, c[:, 1] - 1031) < 93)
    print('  left out: glass over the cockpit', int(lay.sum()), 'painted fans', int(fan.sum()))
    keep &= ~lay & ~fan
    i, part = i[keep], part[keep]
    a, inv = np.unique(i.reshape(-1), return_inverse=True)
    p, u, n, i = p[a], u[a], n[a], inv.reshape(-1, 3).astype('<u4')
    (D / 'shell_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(p), len(i)) + p.tobytes() + u.tobytes() + i.tobytes() + np.zeros(len(i), '<u4').tobytes())
    (D / 'shell_nrm.bin').write_bytes(n.tobytes())
    np.savez(D / 'shell_parts.npz', at=p[i].mean(1), part=part)
    for f in ('albedo0', 'normal0', 'orm0'):
        t = D / f'shell_{f}.rgba'
        if not t.exists():
            t.symlink_to((D / f'crj_{f}.rgba').resolve())
    print('shell', len(i), 'triangles', {k: int((part == k).sum()) for k in range(5)})

if WHAT == 'sheet':
    from PIL import Image, ImageDraw, ImageFilter
    from scipy.ndimage import binary_closing, binary_fill_holes, binary_opening, distance_transform_edt, label
    im = Image.open(next((D / 'src').glob('*.png'))).convert('RGB')
    a = np.asarray(im).astype(int)
    S = 4096
    k = S / 1400                                 # (places below were read off the picture at 1400)
    blue = (a[..., 2] - a[..., 0] > 40) & (a[..., 2] > 90)
    win = np.zeros((S, S), bool)
    for y0, y1 in ((1480, 1660), (2290, 2470)):
        win[y0:y1] = binary_fill_holes(binary_closing(blue[y0:y1], iterations=3))
    win = binary_opening(win, iterations=4)
    lab, cnt = label(win)
    print('windows', cnt)
    # every window the same clean shape: a rounded rectangle at its middle (as the maker's data: 24 a side)
    pic = Image.new('L', (S, S))
    dr = ImageDraw.Draw(pic)
    for c in range(1, cnt + 1):
        y, x = np.nonzero(lab == c)
        cx, cy = (x.min() + x.max()) / 2, (y.min() + y.max()) / 2
        dr.rounded_rectangle([cx - 15.5, cy - 22.5, cx + 15.5, cy + 22.5], 11, fill=255)
    glass = np.asarray(pic) > 0
    door = Image.new('L', (S, S))
    dd = ImageDraw.Draw(door)
    for box in ((170, 785, 211, 858), (1188, 516, 1230, 587)):
        dd.rounded_rectangle([v * k for v in box], 26, fill=255)
    door = np.asarray(door) > 0
    far = 0.095 / 0.008681                       # (how far the range reaches, in its pixels)

    def field(m):
        d = np.where(m, distance_transform_edt(m) - 0.5, 0.5 - distance_transform_edt(~m))
        return np.clip(127.5 + d / far * 127.5, 0, 255).astype(np.uint8)

    # the paint: the airline's own gone, the body white; the lines of hatches and exits drawn again; engines, vents and the tail's cone as they were
    lum = np.asarray(im.convert('L')).copy()
    hull = np.zeros((S, S), bool)
    hull[int(400 * k):int(936 * k)] = True
    for b in ((60, 515, 122, 590), (1276, 798, 1334, 868)):      # (the tail's bare cone)
        hull[int(b[1] * k):int(b[3] * k), int(b[0] * k):int(b[2] * k)] = False
    lum[hull] = 255
    pp = Image.fromarray(lum)
    d2 = ImageDraw.Draw(pp)
    for b in ((665, 519, 689, 580), (706, 519, 730, 580), (668, 799, 691, 860), (710, 799, 733, 860), (374, 886, 418, 909), (506, 886, 550, 909), (997, 837, 1041, 874), (204, 908, 245, 930), (1153, 628, 1194, 650), (1188, 516, 1230, 587), (170, 785, 211, 858),
              (489, 605, 510, 621), (877, 881, 898, 902), (109, 738, 132, 776), (1265, 415, 1288, 497)):
        d2.rounded_rectangle([v * k for v in b], 18, outline=150, width=3)
    lum = np.asarray(pp).copy()
    out = np.stack([lum, field(glass), field(door)], -1)
    small = Image.fromarray(out).resize((2048, 2048), Image.BOX)
    o = ROOT / 'public/models/planes'
    o.mkdir(parents=True, exist_ok=True)
    small.save(o / 'crj-sheet.png', optimize=True)
    small.resize((1000, 1000)).save(D / 'sheet.jpg')
    print('sheet', (o / 'crj-sheet.png').stat().st_size // 1024, 'KB')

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
        # what each finished piece is, by its own box (the nearest triangle of the source is another part's where the hull's are long)
        r, t = pieces(p, i), np.zeros(len(i), int)
        for k in np.unique(r):
            e = p[i[r == k].reshape(-1)]
            t[r == k] = kind(e.min(0), e.max(0)) or 0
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
    o = ROOT / 'public/models/planes'
    o.mkdir(parents=True, exist_ok=True)
    (o / 'crj-shell.bin').write_bytes(b'PLN1' + struct.pack('<I', len(h)) + h + blob)
    print('packed', [q['indices'] // 3 for q in levels], (o / 'crj-shell.bin').stat().st_size // 1024, 'KB')
