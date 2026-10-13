"""How shut in each vertex is (under a chin, in an armpit, under a hem), baked into the vertex. The model is looked at
from many directions; a vertex counts a direction as open if nothing of the model stands between it and that side.
Depths are splatted, not rasterised: points sown over every triangle closer together than a depth pixel."""
from __future__ import annotations

import numpy as np
from scipy.ndimage import maximum_filter


def _sphere(n: int) -> np.ndarray:
    i = np.arange(n) + 0.5
    y = 1.0 - 2.0 * i / n
    r = np.sqrt(1.0 - y * y)
    a = i * 2.399963229728653
    return np.stack([r * np.cos(a), y, r * np.sin(a)], 1)


def _sow_tris(p: np.ndarray, tri: np.ndarray, px: float) -> np.ndarray:
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
    edge = np.maximum(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1)), np.linalg.norm(a - c, axis=1))
    out = [p[np.unique(tri)]]
    for n in range(1, 9):
        k = (np.ceil(edge / (px * 0.8)) == n) if n < 8 else (np.ceil(edge / (px * 0.8)) >= n)
        if not k.any():
            continue
        m = n + 1
        for i in range(m + 1):
            for j in range(m + 1 - i):
                u, v = i / m, j / m
                out.append(a[k] * (1 - u - v) + b[k] * u + c[k] * v)
    return np.concatenate(out)


def occlusion(mesh: dict, group: np.ndarray | None = None, dirs: int = 120, px: float = 0.011, bias: float = 0.014) -> np.ndarray:
    """1 open .. 0 shut in, per vertex. `group` (per vertex, 0 = always there): a part that comes and goes (a hairstyle,
    a pair of shoes) is shaded by what is always there and by itself, and shades nothing else."""
    p, n, tri = mesh["p"], mesh["n"], mesh["tri"]
    group = np.zeros(len(p), np.int64) if group is None else group
    tg = group[tri].max(1)
    ids = [int(g) for g in np.unique(tg)]
    sown = {g: _sow_tris(p, tri[tg == g], px) for g in ids}
    allp = np.concatenate(list(sown.values()))
    lo, hi = allp.min(0) - 0.05, allp.max(0) + 0.05
    centre, rad = 0.5 * (lo + hi), 0.5 * np.linalg.norm(hi - lo)
    res = int(np.ceil(2 * rad / px))
    lit = np.zeros(len(p))
    tot = np.zeros(len(p))
    qv = p - centre
    for d in _sphere(dirs):
        e1 = np.cross(d, [0.0, 1.0, 0.0] if abs(d[1]) < 0.9 else [1.0, 0.0, 0.0])
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(d, e1)

        def splat(pts):
            q = pts - centre
            u = np.clip(((q @ e1 + rad) / px).astype(np.int64), 0, res - 1)
            v = np.clip(((q @ e2 + rad) / px).astype(np.int64), 0, res - 1)
            depth = np.full(res * res, -1e9)
            np.maximum.at(depth, v * res + u, q @ d)
            return maximum_filter(depth.reshape(res, res), 3)

        base = splat(sown[0]) if 0 in sown else np.full((res, res), -1e9)
        uu = np.clip(((qv @ e1 + rad) / px).astype(np.int64), 0, res - 1)
        vv = np.clip(((qv @ e2 + rad) / px).astype(np.int64), 0, res - 1)
        dv = qv @ d
        w = np.clip(n @ d, 0.0, 1.0) * (1.0 if d[1] > -0.2 else 0.45)       # less comes up from the ground
        for g in ids:
            k = group == g
            depth = base if g == 0 else np.maximum(base, splat(sown[g]))
            lit[k] += w[k] * (dv[k] >= depth[vv[k], uu[k]] - bias)
        tot += w
    return np.clip(lit / np.maximum(tot, 1e-6), 0.0, 1.0)
