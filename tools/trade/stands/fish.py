"""A fried mackerel for the food tables' tray, 22 Dec 2026: Kobina's smoked-fish scan (one headless mackerel, 56,000 triangles; the zip
holds it twice), its photographed skin fried browner, taken down by Kobina's remesher (remesh.mjs) and its look baked on what is left.

  uv run --no-project --with numpy --with pillow --with scipy python tools/trade/stands/fish.py
  -> pipeline/cache/trade/stands/src/fish_{near,mid}.bin and _{color,normal,orm}.rgba, for pictures.py and pieces.py

The tail towards -x and the cut end towards +x, one side up (+y); as long as LONG, its middle on 0."""
import subprocess

from kit import *  # noqa: F401,F403
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from common import acs1  # noqa: E402

FROM = CACHE / 'market/src'                                    # (source.py of the market: the scan as triangles, its pictures at 2,048)
LONG = 0.26
LEVELS = ('near:132:256', 'mid:30:128')                         # (triangles, its picture's side in px)


def scan():
    """one of the two: points, uvs, triangles"""
    z = np.load(FROM / 'fish.npz')
    P, T = z['p'].astype(np.float64).reshape(-1, 3), z['t'].astype(np.float64).reshape(-1, 2)
    m = P.mean(0)
    ax = np.linalg.svd(P[::37] - m, full_matrices=False)[2]     # (long, wide, thick; the two lie side by side)
    q = (P - m) @ ax.T
    tri = q.reshape(-1, 3, 3)
    y = np.sort(tri[:, :, 1].mean(1))                           # (the gap between them: the widest step near the middle)
    k = slice(len(y) // 4, 3 * len(y) // 4)
    at = np.argmax(np.diff(y[k])) + k.start
    cut = (y[at] + y[at + 1]) / 2
    on = (tri[:, :, 1] < cut).all(1)
    edge = np.linalg.norm(tri - np.roll(tri, 1, 1), axis=2).max(1)
    on &= edge < 12 * np.median(edge)                           # (slivers across the gap)
    p, t = tri[on].reshape(-1, 3), T.reshape(-1, 3, 2)[on].reshape(-1, 2)
    _, first, inv = np.unique(np.round(np.concatenate([p, t * 40], 1) * 2000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    i = inv.reshape(-1, 3)
    i = i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
    p, t = p[first], t[first]
    # (its biggest whole: by places, whatever the seams of its picture)
    _, w = np.unique(np.round(p * 2000).astype(np.int64), axis=0, return_inverse=True)
    w = w.reshape(-1)
    e = w[i]
    n = w.max() + 1
    lab = connected_components(coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 2]])), (n, n)), directed=False)[1]
    big = np.argmax(np.bincount(lab[e[:, 0]]))
    i = i[lab[e[:, 0]] == big]
    used = np.unique(i)
    to = np.zeros(len(p), int)
    to[used] = np.arange(len(used))
    return p[used], t[used], to[i]


def fried(c):
    """its photographed skin (linear) as it comes out of the oil: the gold gone brown and redder, the back near black, the thin edges burnt"""
    l = c.mean(-1, keepdims=True)
    warm = np.array([1.0, 0.62, 0.36])
    out = c * warm * 1.05
    # (a crust: lighter crumbs and darker pits, from the scan's own grain, not painted)
    fine = np.clip(l / np.maximum(ndi.gaussian_filter(l[..., 0], 9)[..., None], 1e-3), 0.5, 1.7)
    out *= fine ** 0.8
    return np.clip(out, 0.004, 0.8), fine[..., 0]


if __name__ == '__main__':
    p, t, i = scan()
    x = p[:, 0]
    s = LONG / np.ptp(x)
    # (its tail is the thin end)
    ends = [np.ptp(p[(x - x.min()) / np.ptp(x) > .9][:, 1]), np.ptp(p[(x - x.min()) / np.ptp(x) < .1][:, 1])]
    print('ends', np.round(ends, 2), 'box', np.round(np.ptp(p, axis=0) * s, 4), len(i), 'triangles')
    q = np.stack([(x - (x.min() + x.max()) / 2) * s, (p[:, 2] - p[:, 2].min()) * s, -(p[:, 1] - (p[:, 1].min() + p[:, 1].max()) / 2) * s], 1)
    # (the frame turned, not mirrored: the triangles' faces must still look out)
    a = q[i]
    vol = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum()
    if vol < 0:
        i = i[:, ::-1]
    acs1(SRC / 'fish_src.bin', q, t, i.reshape(-1), np.zeros(len(i)))
    c, crust = fried(photo(FROM / 'fish_color.png'))
    n = photo(FROM / 'fish_normal.png', False)
    H = len(c)
    put = lambda k, a: (SRC / f'fish_{k}.rgba').write_bytes(np.round(np.concatenate([np.clip(a, 0, 1), np.ones((H, H, 1))], -1) * 255).astype(np.uint8).tobytes())
    put('albedo', srgb(c))
    put('normal', n)
    put('orm', np.stack([np.ones((H, H)), np.clip(0.42 - 0.12 * (crust - 1), 0.2, 0.8), np.zeros((H, H))], -1))
    subprocess.run(['node', str(Path(__file__).with_name('remesh.mjs')), str(SRC), 'fish', *LEVELS], check=True)
    for f in ('src.bin', 'albedo.rgba', 'normal.rgba', 'orm.rgba'):
        (SRC / f'fish_{f}').unlink()                            # (what the remesher was handed: 18 MB, made again in two seconds)
