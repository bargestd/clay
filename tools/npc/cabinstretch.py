"""Where a designed inside's picture is pulled out of shape. For every triangle, how many dots of the sheet a metre of it takes along its picture's length and height
(their usual numbers are the region's own medians), and how far from those it is: long: pulled along one way, thin: too few dots for its size. By region, the worst
places with where they are on the vehicle.

    cargo run --release --example try -- <body.bin> <design> <light> out.bin      (in wasm/accra-cabin)
    python tools/npc/cabinstretch.py out.bin H1 [region ...]"""
import json, sys, struct, pathlib
import numpy as np
N = 2048
b = pathlib.Path(sys.argv[1]).read_bytes(); d = sys.argv[2]; only = sys.argv[3:]
nv, e0, e1, e2 = struct.unpack('<4I', b[:16])
v = np.frombuffer(b, np.uint8, nv * 24, 16).reshape(nv, 24); p = v[:, :12].copy().view('<f4').reshape(nv, 3).astype(float); uv = v[:, 20:24].copy().view('<u2').reshape(nv, 2) / 65535 * N
i = np.frombuffer(b, '<u4', e2, 16 + nv * 24).reshape(-1, 3)
R = {}
R = {'engine': (1408, 1584, 640, 464), 'lid': (1088, 1896, 320, 152), **{n: tuple(r) for n, r in json.loads((pathlib.Path(__file__).parents[2] / f'src/npc/cabins/{d}.json').read_text())['sheet'].items()}}
A, B, C = p[i[:, 0]], p[i[:, 1]], p[i[:, 2]]; a, bb = B - A, C - A; n = np.cross(a, bb); area = np.linalg.norm(n, axis=1) / 2
ex = a / np.maximum(np.linalg.norm(a, axis=1), 1e-9)[:, None]; ey = np.cross(n / np.maximum(2 * area, 1e-12)[:, None], ex)
P = np.stack([np.stack([(a * ex).sum(1), (a * ey).sum(1)], 1), np.stack([(bb * ex).sum(1), (bb * ey).sum(1)], 1)], 1); U = np.stack([uv[i[:, 1]] - uv[i[:, 0]], uv[i[:, 2]] - uv[i[:, 0]]], 1)
ok = area > 1e-5; J = np.zeros((len(i), 2, 2)); J[ok] = np.linalg.solve(P[ok], U[ok])          # d(uv)/d(surface): rows surface axes, columns u, v
at = (A + B + C) / 3; c = (uv[i[:, 0]] + uv[i[:, 1]] + uv[i[:, 2]]) / 3; flat = np.abs(U).max((1, 2)) < 1.5
print(f'{len(i)} triangles; {flat[ok].mean():.0%} one colour'); rows = []
for name, (x, y, w, h) in R.items():
    m = ok & ~flat & (c[:, 0] >= x) & (c[:, 0] < x + w) & (c[:, 1] >= y) & (c[:, 1] < y + h)
    if not m.any() or only and name not in only: continue
    j, s = J[m], area[m]; o = lambda q: max(1., float(np.interp(.5, np.cumsum(s[np.argsort(q)]) / s.sum(), np.sort(q))))
    mu, mv = o(np.linalg.norm(j[:, :, 0], axis=1)), o(np.linalg.norm(j[:, :, 1], axis=1))
    q = np.linalg.svd(np.nan_to_num(j) / np.array([mu, mv]), compute_uv=False); long = np.minimum(q[:, 0] / np.maximum(q[:, 1], 1e-3), 99); thin = q[:, 1]
    bad = (long > 1.8) & (thin < .62); print(f'{name:9s} {s.sum():6.2f} m2  {mu:5.0f} x {mv:5.0f} dots/m   pulled: {s[bad].sum() / s.sum():4.0%} = {s[bad].sum():.2f} m2')
    k = np.flatnonzero(m)[bad]; g = {}
    for t, l, z in zip(k, long[bad], thin[bad]): g.setdefault((*np.round(at[t][:2] / [.3, .3]).astype(int), round(abs(at[t][2]) / .5)), []).append((area[t], l, z, at[t][0], at[t][1], abs(at[t][2]), *((c[t] - (x, y)) / (w, h))))
    for r in g.values(): r = np.array(r); f = (r * r[:, :1]).sum(0) / r[:, 0].sum(); rows.append((r[:, 0].sum(), name, f))
print('the worst places, both sides together')
for a, name, f in sorted(rows, key=lambda r: -r[0])[:int(40)]: print(f'{a * 1e4:6.0f} cm2  {name:9s} {f[1]:5.1f} times too long, {f[2]:4.2f} of its dots   x {f[3]:5.2f} y {f[4]:5.2f} z {f[5]:5.2f}   picture {f[6]:.2f} {f[7]:.2f}')
