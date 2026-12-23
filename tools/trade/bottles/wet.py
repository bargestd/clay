"""Water on a cold bottle (22 Dec 2026): the fine mist, beads of every size, drops that hang and the tracks they leave as they
run, as one picture of 0.24 m that repeats, 2,048 px (0.117 mm each). One of these covers a whole bottle, and each bottle takes
its own piece of it, so no drop is seen twice.

  wet.png   red, green: which way the water's face leans (x to the right, y up; 128 none)
            blue: when the drop comes as the bottle gets colder (255 first, 1 last; 0: no drop here)
            alpha: how thick the mist lies between them (none in a track or close round a big drop)

  uv run --no-project --with numpy --with pillow python tools/trade/bottles/wet.py [--look out.png]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/bottles/wet.png'
N, MM = 2048, 240.0
PX = N / MM                                       # pixels a mm
rng = np.random.default_rng(5)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)


def smooth(cells, k=1.0, seed=0):
    """soft noise that repeats, -1..1, `cells` lumps across"""
    r = np.random.default_rng(1000 + cells * 7 + seed)
    g = r.normal(size=(cells, cells)).astype(np.float32)
    f = np.arange(N, dtype=np.float32) / N * cells
    i = np.floor(f).astype(int)
    t = f - i
    t = t * t * (3 - 2 * t)
    a = g[:, i % cells] * (1 - t) + g[:, (i + 1) % cells] * t
    return (a[i % cells] * (1 - t[:, None]) + a[(i + 1) % cells] * t[:, None]) * k


nx, ny = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
come = np.zeros((N, N), np.float32)
mist = np.clip(0.80 + 0.16 * smooth(9) + 0.10 * smooth(40) + 0.10 * smooth(160), 0, 1)


def lay(cell, there, lo, hi, first, last, lean, sag, warp=0.0, seed=0, halo=0.0):
    """one size of drop: a cell of `cell` px has one, `there` of them, `lo`..`hi` of the cell in radius; the bigger lie over
    the smaller"""
    global nx, ny, come, mist
    n = N // cell
    r = np.random.default_rng(seed)
    cx, cy = (np.arange(n)[None] + r.uniform(0.12, 0.88, (n, n))) * cell, (np.arange(n)[:, None] + r.uniform(0.12, 0.88, (n, n))) * cell
    rad = cell * r.uniform(lo, hi, (n, n)) * (r.random((n, n)) < there)
    tall = 1 + sag * r.uniform(0.3, 1.0, (n, n))
    when = r.uniform(first, last, (n, n))
    wx = X + warp * smooth(max(8, int(N / cell / 1.4)), 1, seed) if warp else X
    wy = Y + warp * smooth(max(8, int(N / cell / 1.4)), 1, seed + 1) if warp else Y
    i, j = (wx // cell).astype(np.int32), (wy // cell).astype(np.int32)
    best = np.full((N, N), 9.0, np.float32)
    dx_, dy_, w_, b_ = (np.zeros((N, N), np.float32) for _ in range(4))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            jj, ii = (j + b), (i + a)
            q = (jj % n, ii % n)
            R = rad[q].astype(np.float32)
            dx = wx - (cx[q] + (ii - ii % n) * cell).astype(np.float32)
            dy = wy - (cy[q] + (jj - jj % n) * cell).astype(np.float32)
            t = tall[q].astype(np.float32)
            # (narrower over its middle, full below: it hangs)
            up = np.clip(-dy / np.maximum(R * t, 1e-3), 0, 1)
            ex = dx / np.maximum(R * (1 - 0.30 * min(sag, 1.0) * up), 1e-3)
            ey = dy / np.maximum(R * np.where(dy < 0, t * 1.15, 0.92 + 0.08 * t), 1e-3)
            d = np.where(R > 0, np.hypot(ex, ey), 9.0)
            m = d < best
            best = np.where(m, d, best)
            dx_, dy_, w_, b_ = np.where(m, ex, dx_), np.where(m, ey, dy_), np.where(m, when[q].astype(np.float32), w_), np.where(m, R, b_)
    on = best < 1
    # its face: leaning more towards its edge, steeper at the foot than at the top
    s = np.where(dy_ > 0, lean * 1.12, lean * 0.92)
    nx, ny = np.where(on, dx_ * s, nx), np.where(on, -dy_ * s, ny)
    come = np.where(on, w_, come)
    if halo:
        # (a drop drinks the mist round it, and it lies under none)
        mist = mist * np.where(on, 0.42, np.clip((best - 1.0) / halo, 0.42, 1))


lay(4, 0.85, 0.22, 0.42, 0.60, 0.99, 0.30, 0.0, 0, 11)
lay(8, 0.42, 0.22, 0.46, 0.45, 0.92, 0.46, 0.1, 0.8, 12)
lay(16, 0.30, 0.22, 0.48, 0.34, 0.80, 0.70, 0.2, 1.6, 13, 0.45)
lay(32, 0.24, 0.20, 0.42, 0.20, 0.62, 0.78, 0.35, 3.0, 14, 0.45)
lay(64, 0.24, 0.18, 0.34, 0.08, 0.40, 0.82, 0.6, 5.0, 15, 0.45)

# the tracks: a drop that grew too heavy, wiping what lay in its way, small ones left behind it
for k in range(13):
    x0, y0, long = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(26, 120) * PX
    w, when = rng.uniform(0.75, 1.25) * PX, rng.uniform(0.05, 0.35)
    m = int(long)
    way = np.cumsum(np.convolve(rng.normal(size=m + 60), np.ones(60) / 60, 'valid')[:m] * 0.62)
    for t in range(0, m):
        yy = int(y0 + t) % N
        xc = x0 + way[t]
        r = w * min(1.0, 0.45 + t / (6 * PX))
        xs = np.arange(int(xc - 2.2 * r) - 1, int(xc + 2.2 * r) + 2)
        d = np.abs(xs - xc) / r
        c = xs % N
        wipe = d < 1
        come[yy, c[wipe]] = 0
        nx[yy, c[wipe]] = ny[yy, c[wipe]] = 0
        mist[yy, c] = np.minimum(mist[yy, c], np.clip((d - 0.9) / 1.0, 0.02, 1))

    def bead(px, py, r, tall, lean, when):
        ys, xs = np.arange(int(py - r * tall * 1.6) - 1, int(py + r * 1.3) + 2), np.arange(int(px - r) - 2, int(px + r) + 3)
        dy, dx = np.meshgrid(ys - py, xs - px, indexing='ij')
        up = np.clip(-dy / (r * tall * 1.5), 0, 1)
        ex, ey = dx / (r * (1 - 0.55 * up)), dy / np.where(dy < 0, r * tall * 1.5, r)
        on = np.hypot(ex, ey) < 1
        yy, xx = np.meshgrid(ys % N, xs % N, indexing='ij')
        nx[yy[on], xx[on]], ny[yy[on], xx[on]] = (ex * lean)[on], (-ey * lean)[on]
        come[yy[on], xx[on]] = when
        mist[yy[on], xx[on]] = 0.3
    t = 3 * PX
    while t < m - 3 * PX:
        bead(x0 + way[int(t)] + rng.normal() * 0.2 * w, y0 + t, rng.uniform(0.22, 0.55) * w, rng.uniform(0.9, 1.5), 0.68, min(0.95, when + rng.uniform(0.1, 0.5)))
        t += rng.uniform(0.9, 5.5) * PX
    bead(x0 + way[-1], y0 + m, w * rng.uniform(1.35, 1.75), rng.uniform(1.3, 1.9), 0.84, max(0.06, when))

im = np.dstack([nx * 127 + 128, ny * 127 + 128, come * 255, mist * 255])
OUT.write_bytes(b'') if not OUT.parent.exists() else None
Image.fromarray(np.clip(im + 0.5, 0, 255).astype(np.uint8)).save(OUT)
print('wet.png', im.shape, 'drops over', round(float((come > 0).mean()), 2))
if '--look' in sys.argv:
    # lit from above left, over grey
    nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
    l = np.clip(0.42 * mist * (come <= 0) + (come > 0) * (0.25 - 0.5 * ny * 0.5) + (come > 0) * np.clip(-0.45 * nx + 0.62 * ny + 0.64 * nz, 0, 1) ** 60 * 1.4, 0, 1)
    Image.fromarray((l[:1024, :1024] * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--look') + 1])
