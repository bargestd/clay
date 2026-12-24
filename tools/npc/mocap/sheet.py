"""Contact sheets of baked clips, to look at a motion without the game: reads what bake.mjs --dump wrote (a clip a file:
its frames as 18 joints in metres, its obstacles as boxes in the clip's own frame) and draws strips of a stick figure from
the side (walking to the right) and from the front, left limbs blue, right ones red, the obstacle grey, each cell's frame
number on it. `--world`: the figure where its travel takes it, on one long ground line (a jump, a vault), else each cell
about its own hips.

    cd pipeline && uv run python ../tools/npc/mocap/sheet.py DUMP_DIR OUT.png [--only=a,b] [--cols=14] [--world]
        [--scale=62 pixels a metre] [--w=120 --h=150, a cell's size]
"""
import json, os, sys
from PIL import Image, ImageDraw

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = {a[2:].split('=')[0]: (a.split('=') + ['1'])[1] for a in sys.argv[1:] if a.startswith('--')}
src, out = args[0], args[1]
only = opt.get('only')
cols = int(opt.get('cols', 14))
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
L, R = (30, 90, 200), (200, 40, 40)
COL = [(60, 60, 60)] * 5 + [L] * 3 + [R] * 3 + [L] * 3 + [R] * 3
names = only.split(',') if only else sorted(f[:-5] for f in os.listdir(src) if f.endswith('.json'))
S, CW, CH = int(opt.get('scale', 62)), int(opt.get('w', 120)), int(opt.get('h', 150))
rows = []
for n in names:
    d = json.load(open(os.path.join(src, n + '.json')))
    F = d['frames']
    if any(v is None for f in F for q in f for v in q):
        print(n, 'has no numbers in some frames, left out')
        continue
    if 'world' in opt:
        zs = [f[0][2] for f in F]
        rows.append((n, d, 'world', (max(zs) - min(zs))))
    else:
        rows.append((n, d, 'cells', 0))
W = cols * CW + 10
img = Image.new('RGB', (W, sum((CH + 34) if k == 'world' else (CH * 2 + 26) for _, _, k, _ in rows) + 10), 'white')
g = ImageDraw.Draw(img)

def fig(pts, X, Y, w=3):
    for b in range(1, 17):
        p = PARENT[b]
        g.line([X(pts[p]), Y(pts[p]), X(pts[b]), Y(pts[b])], fill=COL[b], width=w)
    x, y = X(pts[4]), Y(pts[4])
    g.ellipse([x - 5, y - 12, x + 5, y], outline=(60, 60, 60))
    for ft, kn in ((13, 12), (16, 15)):
        if len(pts) > 17 + (ft == 16):
            t = pts[17 + (ft == 16)]
            g.line([X(pts[ft]), Y(pts[ft]), X(t), Y(t)], fill=COL[ft], width=w)

y0 = 6
for n, d, kind, span in rows:
    F = d['frames']
    g.text((6, y0), f"{n}  {len(F)} frames  {d.get('note', '')}", fill=(0, 0, 0))
    y0 += 14
    if kind == 'world':
        s = min(S, (W - 140) / max(span, 0.5))
        zmin = min(f[0][2] for f in F)
        gy = y0 + CH - 12
        g.line([0, gy, W, gy], fill=(150, 150, 150))
        for o in d.get('obstacles', []):
            g.rectangle([50 + (o['z0'] - zmin) * s, gy - o['h'] * s, 50 + (o['z1'] - zmin) * s, gy], fill=(225, 225, 225), outline=(140, 140, 140))
        k = max(1, len(F) // cols)
        for i in range(0, len(F), k):
            fig(F[i], lambda p: 50 + (p[2] - zmin) * s, lambda p: gy - p[1] * s, 2)
            g.text((46 + (F[i][0][2] - zmin) * s, gy + 1), str(i), fill=(120, 120, 120))
        y0 += CH + 20
    else:
        for c in range(cols):
            i = round(c * (len(F) - 1) / max(1, cols - 1))
            f = F[i]
            cx = c * CW + CW / 2
            for row, ax in ((0, 2), (1, 0)):
                gy = y0 + CH * (row + 1) - 14
                g.line([c * CW + 3, gy, (c + 1) * CW - 3, gy], fill=(190, 190, 190))
                if row == 0:
                    for o in d.get('obstacles', []):
                        a, b = cx + (o['z0'] - f[0][2]) * S, cx + (o['z1'] - f[0][2]) * S
                        a, b = max(a, c * CW + 2), min(b, (c + 1) * CW - 2)
                        if b > a:
                            g.rectangle([a, gy - o['h'] * S, b, gy], fill=(228, 228, 228))
                # (from the front: their left on the right)
                fig(f, lambda p: cx + (p[ax] - f[0][ax]) * S, lambda p: gy - p[1] * S)
            g.text((c * CW + 4, y0), str(i), fill=(0, 0, 0))
        y0 += CH * 2 + 12
img.save(out)
print(out, img.size)
