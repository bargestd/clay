"""The rubbish that lies along a wrack line (src/render/shore/strewn.ts, src/shore/lines.ts WRACK_PIECES), one of each,
in the city's own rubbish's shapes and pictures (tools/houses/refuse.py, refusetex.py): nothing new is downloaded or
painted. Water sachets, wrappers, bottles, caps, foam, film and cans, for plastic is about three quarters of what lies on
Accra's beaches (docs/research/sea-shore/02-sand-and-wet-shore.md); then a coconut's husk and sticks. Each lies on flat
sand at y 0, the sky each vertex sees baked in. Out: public/textures/wrack.bin, "BIN1" as refuse.bin.

  uv run --no-project --with numpy --with scipy --with trimesh --with embreex --with pillow python tools/shore/wrackbake.py
"""
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/houses'))
import refuse as R  # noqa: E402

R.rng = np.random.default_rng(2312)
rng, W = R.rng, np.array(R.WHITE, float)


def lie(p, sink=0.0):
    p.V[:, 1] -= p.V[:, 1].min() + sink
    return p


def cap():
    c = np.array([(40, 84, 172), (196, 44, 40), (236, 236, 232), (40, 130, 74)][rng.integers(4)])
    return R.lathe([(0.0145, 0), (0.0155, 0.002), (0.0155, 0.012), (0.0135, 0.0145), (0.001, 0.0145)], 10, 'plastic', lambda t: 0.3 + 0.3 * t, c, 120).xf(R.rot('x', rng.normal(0, 0.25)))


def bottle(col):
    """the city's bottle in clear plastic, never the brown one, which reads as a beer's glass"""
    while True:
        p = R.bottle(); b = np.all(p.C > 100, 1) & (p.G > 200)
        if b.any(): break
    p.C[p.G > 200] = col
    return p


def bit():
    """a broken corner of a takeaway pack"""
    n = 6; a = np.sort(rng.uniform(0, R.TAU, n)); r = rng.uniform(0.035, 0.065, n)
    P = np.stack([np.cos(a) * r, np.abs(np.cos(a * 1.0)) * 0.012, np.sin(a) * r], 1); top = P + [0, 0.006, 0]
    V = np.concatenate([P, top, [[0, 0.004, 0], [0, 0.011, 0]]])
    F = []
    for k in range(n):
        j = (k + 1) % n
        F += [(k, j, n + k), (j, n + j, n + k), (2 * n, j, k), (2 * n + 1, n + k, n + j)]
    return R.Part(V, R.tile('foam', 0.5 + V[:, 0] * 5, 0.5 + V[:, 2] * 5), F, W, 30)


def stick(L, r):
    """a piece of driftwood: bent, thinner to one end, greyed by the sun"""
    n, s = 7, 6; t = np.linspace(0, 1, n); a = np.arange(s + 1) / s * R.TAU
    c = np.stack([(t - 0.5) * L, 0.10 * L * np.sin(t * 2.6 + 0.3) * 0.4, 0.09 * L * np.sin(t * 4.1)], 1)
    V, T = [], []
    for k in range(n):
        q = r * (1 - 0.55 * t[k]) * (0.86 + 0.28 * rng.random()) * (0.25 if k in (0, n - 1) else 1)
        V.append(c[k] + np.stack([0 * a, np.cos(a) * q, np.sin(a) * q], 1)); T.append(R.tile('husk', a / R.TAU, np.full(s + 1, t[k])))
    return R.Part(np.concatenate(V), np.concatenate(T), R.grid(s + 1, n), (206, 196, 184), 14)


def film(w, h):
    """a bag of thin film, flat and rucked, half filled with sand"""
    p = R.sheet(w, h, 'plastic', 9, 8, 0.0, 0.035, (206, 210, 208), 150, (0.1, 0.1, 0.9, 0.9))
    p.V[:, 0] *= 1 - 0.35 * np.abs(p.V[:, 2] / h)
    return p


def husk():
    """half a coconut's husk that has been in the sea: longer than wide, its fibre outside and in, dry and brown, its rim torn"""
    n = 18; a = np.arange(n) / n * R.TAU; r = 0.095
    rag = 1 + 0.05 * np.sin(a * 2 + 0.7) + 0.035 * np.sin(a * 5 + 2.1) + rng.normal(0, 0.018, n)
    torn = 0.10 * np.sin(a * 3 + 1.0) + 0.07 * np.sin(a * 7) + rng.normal(0, 0.035, n)
    out = []
    for prof, col, k in (([(1.0, 0.0), (0.985, -0.26), (0.88, -0.55), (0.64, -0.82), (0.32, -0.96), (0.02, -1.0)], (196, 176, 150), 0), ([(1.0, 0.0), (0.86, 0.02), (0.76, -0.2), (0.6, -0.42), (0.34, -0.58), (0.02, -0.64)], (150, 122, 94), 1)):
        m = len(prof)
        V = np.concatenate([np.stack([np.cos(a) * q * (1 + (rag - 1) * q), y + torn * max(0.0, 1 + y * 2.2), np.sin(a) * q * (1 + (rag - 1) * q) * 1.35], 1) for q, y in prof]) * r
        # (the fibre runs from end to end; there and back, so that it meets itself)
        T = np.concatenate([R.tile('husk', np.abs(np.arange(n) / n * 2 - 1) * 0.9 + 0.05, np.full(n, 0.05 + 0.9 * j / (m - 1))) for j in range(m)])
        F = R.grid(n, m, True)
        out.append(R.Part(V, T, F if k == 0 else F[:, ::-1], np.array(col), 12))
    # (on its back, a little to one side)
    return R.join(out).xf(R.rot('y', rng.uniform(0, R.TAU)) @ R.rot('x', 0.42) @ R.rot('z', 0.16))


PIECES = [
    ('sachet', lambda: R.sheet(0.17, 0.10, 'sachet', 6, 4, 0.10, 0.018, W, 190)), ('sachet, torn', lambda: R.sheet(0.11, 0.10, 'sachet', 5, 4, 0.14, 0.022, W * 0.95, 190, (0.3, 0, 1, 1))),
    ('wrapper', lambda: R.sheet(0.10, 0.17, 'wrap1', 4, 6, 0.10, 0.014, W, 170)), ('wrapper 2', lambda: R.sheet(0.08, 0.12, 'wrap3', 4, 5, 0.12, 0.014, W * 0.94, 170)),
    ('bottle', lambda: bottle((226, 236, 240))), ('bottle 2', lambda: bottle((196, 222, 204))), ('cap', cap), ('foam', bit), ('film', lambda: film(0.30, 0.24)), ('can', R.can), ('husk', lambda: husk()),
    ('stick', lambda: stick(0.34, 0.011)), ('stick 2', lambda: stick(0.62, 0.017)),
]
out = []
for name, make in PIECES:
    p = lie(make(), 0.004)
    m = R.finish([p], ground=0.0, cull=False)
    # (what the sea and the sun have had for months: paler, and none of it shining like new)
    g = m.C.mean(1, keepdims=True); m.C = np.clip((m.C * 0.72 + g * 0.28) * 0.92 + 14, 0, 255); m.G = m.G * 0.6
    out.append(m)
    print(f'  {name:13s} {len(m.F):4d} triangles  {np.ptp(m.V[:, 0]) * 100:5.1f} x {np.ptp(m.V[:, 2]) * 100:5.1f} x {m.V[:, 1].max() * 100:4.1f} cm')
b = R.pack(out, [0] * len(out))
(R.OUT / 'wrack.bin').write_bytes(b)
print(f'wrack.bin: {len(out)} pieces, {len(b) // 1024} KB')
