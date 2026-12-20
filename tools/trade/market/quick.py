"""A fast look at the family's pieces without Blender (19 Dec 2026): each drawn flat-on from a side in numpy, its pictures,
its bumps, its occlusion, one sun and a sky; no cast shadows. For shapes and charts while making; render.py judges.

  python tools/trade/market/quick.py out.jpg "piece,piece,..." ["high front side back below"] [--mid] [--px=420] [--a=#hex --b=#hex --c=#hex]
"""
import json
import sys

from kit import *

VIEWS = {'front': (0, 12), 'high': (25, 42), 'side': (90, 12), 'back': (180, 15), 'below': (20, -30), 'top': (0, 89), 'close': (30, 22)}


def layers():
    out = {}
    for f in OUT.glob('layer*_albedo.png'):
        k = int(f.name[5])
        a = np.asarray(Image.open(f)).astype(float) / 255
        n = np.asarray(Image.open(OUT / f'layer{k}_normal.png')).astype(float) / 255
        o = np.asarray(Image.open(OUT / f'layer{k}_orm.png')).astype(float) / 255
        out[k] = (np.concatenate([lin(a[..., :3]), a[..., 3:]], -1), n, o)
    return out


LAY = layers()
SUN = np.array([-0.45, 0.75, -0.5]) / np.linalg.norm([-0.45, 0.75, -0.5])


def view(arrays, yaw, pitch, px, paints):
    p, n, t, at, idx = arrays
    a, e = math.radians(yaw), math.radians(pitch)
    out = np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])       # towards the eye
    right = np.cross([0, 1, 0], out)
    right = right / np.linalg.norm(right)
    up = np.cross(out, right)
    X, Y, Z = p @ right, p @ up, p @ out
    cx, cy = (X.min() + X.max()) / 2, (Y.min() + Y.max()) / 2
    s = px * 0.92 / max(np.ptp(X), np.ptp(Y))
    X, Y = (X - cx) * s + px / 2, px / 2 - (Y - cy) * s
    img = np.full((px, px, 3), 0.42)
    depth = np.full((px, px), -1e9)
    tri = idx.reshape(-1, 3)
    c = p[tri]
    fn = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
    half = SUN + out
    half = half / np.linalg.norm(half)
    order = np.argsort(at[tri[:, 0], 1] == CLEAR, kind='stable')
    for q in order:
        if abs(fn[q] @ out) < 1e-12:
            continue
        turn = 1 if fn[q] @ out > 0 else -1                    # (the game draws both sides of a face)
        v = tri[q]
        x, y = X[v], Y[v]
        x0, x1, y0, y1 = max(0, int(x.min())), min(px, int(x.max()) + 2), max(0, int(y.min())), min(px, int(y.max()) + 2)
        if x0 >= x1 or y0 >= y1:
            continue
        gy, gx = np.mgrid[y0:y1, x0:x1] + 0.5
        det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(det) < 1e-9:
            continue
        b0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / det
        b1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / det
        b = np.stack([b0, b1, 1 - b0 - b1], -1)
        z = b @ Z[v]
        sl = (slice(y0, y1), slice(x0, x1))
        ok = (b.min(-1) >= -1e-3) & (z > depth[sl])
        if not ok.any():
            continue
        b = b[ok]
        k = at[v[0]]
        nn = b @ n[v]
        ao = (b @ at[v, 2].astype(float)) / 255
        col = (b @ lin(at[v, 4:7] / 255.0))
        rough, metal = 1 - k[3] / 255, 0.0
        if k[1] in (TEX, CLOTH, BED) and k[0] in LAY:
            A, N, O = LAY[k[0]]
            uv = b @ t[v]
            hi, lo = [np.clip((uv * m).astype(int), 0, m - 1) for m in (1024, 512)]
            tx = A[hi[:, 1], hi[:, 0]]
            paint = paints.get(int(k[7]))
            c3 = tx[:, :3]
            if paint is not None:
                c3 = c3 * (1 - tx[:, 3:]) + c3 / GREY * paint * tx[:, 3:]
            col = col * c3
            o3 = O[lo[:, 1], lo[:, 0]]
            ao, rough, metal = ao * o3[:, 0], o3[:, 1:2], o3[:, 2:3]
            # (the bumps along the picture's own axes)
            e1, e2, d1, d2 = c[q, 1] - c[q, 0], c[q, 2] - c[q, 0], t[v[1]] - t[v[0]], t[v[2]] - t[v[0]]
            dt = d1[0] * d2[1] - d2[0] * d1[1]
            if abs(dt) > 1e-12:
                T, B = (e1 * d2[1] - e2 * d1[1]) / dt, (e2 * d1[0] - e1 * d2[0]) / dt
                T, B = T / (np.linalg.norm(T) + 1e-12), -B / (np.linalg.norm(B) + 1e-12)
                nm = N[lo[:, 1], lo[:, 0], :2] * 2 - 1
                nn = nn + T * nm[:, :1] + B * nm[:, 1:]
        elif k[7] and paints.get(int(k[7])) is not None:
            col = col * 0 + paints[int(k[7])]
        nn = nn * turn
        nn = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        sun = np.clip(nn @ SUN, 0, 1)[:, None]
        sky = (0.6 + 0.4 * nn[:, 1:2]) * ao[:, None]
        g = np.maximum(rough, 0.12)
        spec = np.clip(nn @ half, 0, 1)[:, None] ** (2 / g ** 4) * 0.06 / g ** 2.5
        lit = col * (1 - 0.5 * metal) * (2.0 * sun * (0.4 + 0.6 * ao[:, None]) + 0.75 * sky) + spec * (0.6 + 2 * metal * col) * sun
        if k[1] == CLEAR:
            img[sl][ok] = img[sl][ok] * (0.35 + 0.4 * col) + 0.35 * lit
        else:
            depth[sl][ok] = z[ok]
            img[sl][ok] = lit
    x = np.clip(img * 0.8, 0, None)
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)


if __name__ == '__main__':
    opt = {a.split('=')[0]: a.split('=')[-1] for a in sys.argv[1:] if a.startswith('--')}
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    px = int(opt.get('--px', 420))
    paints = {k: hexlin(opt.get(f'--{q}', d)) for k, q, d in ((1, 'a', '#2f6fae'), (2, 'b', '#c23a2c'), (3, 'c', '#d9b23a'))}
    rows = []
    from PIL import ImageDraw
    names = args[1].split(',')
    vs = (args[2] if len(args) > 2 else 'high front').split()
    for name in names:
        arr = read(OUT / f"{name}_{'mid' if '--mid' in opt else 'near'}.bin")
        rows.append(np.concatenate([view(arr, *VIEWS[v], px, paints) for v in vs], 1))
    cols = max(1, min(int(opt.get('--cols', 99)), len(rows)))
    W = max(1, round(math.sqrt(len(rows) * 1.5 / len(vs)))) if '--cols' not in opt else cols
    while len(rows) % W:
        rows.append(np.zeros_like(rows[0]))
    full = np.concatenate([np.concatenate(rows[i:i + W], 1) for i in range(0, len(rows), W)], 0)
    im = Image.fromarray((srgb(full) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for i, name in enumerate(names):
        d.text(((i % W) * px * len(vs) + 4, (i // W) * px + 4), name, fill=(255, 255, 255))
    im.save(args[0], quality=92)
    print(im.size)
