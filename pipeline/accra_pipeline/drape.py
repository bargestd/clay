"""The ground as the game draws it, for the stages that lay roads on it (roads.py's elevated roads and decks, traffic.py's
lane heights): src/gen/terrainSampler.ts `unsculptedAt` without the grading (cuts.py adds that itself) and without the
editor's sculpting. Catmull-Rom on terrain.bin's detail heights as quantised there (pack.py write_terrain), then the
coast model (terrainSampler.ts coastHeight / coastModel, mirrored line for line, on the coast field as the GPU holds it).

Decks used to be set on a bilinear sample of the same heightmap: up to half a metre off the bicubic on curved ground,
and metres off along the shore, where the coast model reshapes the beach and the bluffs. A deck's end then stood
above the draped road it meets, or under it, and a lane's heights disagreed with the road drawn under the cars.

Not mirrored: the cross-fade to the ring heightmap in the last 600 m inside the detail box (no elevated road there)."""
from __future__ import annotations

import json

import numpy as np

from .cuts import catmull
from .pack import H_STEP, T_OFFSET

# terrainSampler.ts COAST
UP, DOWN, BEACH_IN, BEACH_OUT, EDGE, BLUFF_K, F_MIN, F_MAX = 0.06, 0.035, 20.0, 45.0, 300.0, 1.4, 8.0, 30.0
UNIT = (0.1, 0.1, 0.02, 0.02)          # pack.py: the coast channels' quantisation (dw, s, top, toe)


def _smoothstep(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def coast_model(base, dw, s, top, toe, fade):
    """terrainSampler.ts coastModel, on arrays"""
    wb = (1 - _smoothstep(BEACH_IN, BEACH_OUT, np.abs(dw))) * fade
    h = base + (np.where(dw > 0, dw * UP, dw * DOWN) - base) * wb
    rise = top - toe
    f = np.clip(BLUFF_K * rise, F_MIN, F_MAX)
    hb = toe + rise * _smoothstep(-0.5, 0.5, s / f)
    lo, hi = np.minimum(h, hb), np.maximum(h, hb)
    hs = lo + (hi - lo) * _smoothstep(-2, 2, s)
    w = (_smoothstep(1, 3, rise) * (1 - _smoothstep(f * 0.5 + 10, f * 0.5 + 70, s))
         * _smoothstep(-(f * 0.5 + 90), -(f * 0.5 + 40), s) * fade)
    return h + (hs - h) * w


class Ground:
    """`g(x, y)` for one point, `g.many(xs, ys)` for arrays: the drawn ground's height in metres."""

    def __init__(self, terr):
        dtm = np.asarray(terr["dtm"], np.float64)
        self.dtm = T_OFFSET + np.clip(np.round((dtm - T_OFFSET) / H_STEP), 0, 65535) * H_STEP
        self.coast = None
        if "coast" in terr.files:
            c = np.asarray(terr["coast"], np.float64).copy()
            far = np.abs(c[1]) >= 149.9
            c[2][far] = 0.0
            c[3][far] = 0.0
            for k in range(4):
                c[k] = np.clip(np.round(c[k] / UNIT[k]), -32768, 32767) * UNIT[k]
            self.coast = c.astype(np.float16).astype(np.float64)        # as the GPU texture's half floats hold it
            self.cb = [float(v) for v in terr["coast_bounds"]]
            self.cres = float(json.loads(str(terr["coast_info"]))["res"])

    def many(self, x, y) -> np.ndarray:
        x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
        h = catmull(self.dtm, x, y)
        if self.coast is None:
            return h
        c, (b0, b1, b2, b3), res = self.coast, self.cb, self.cres
        _, ch, cw = c.shape
        fx, fy = (x - b0) / res - 0.5, (b3 - y) / res - 0.5
        inside = (fx >= 0) & (fy >= 0) & (fx < cw - 1) & (fy < ch - 1)
        if not inside.any():
            return h
        fx, fy, xs, ys = fx[inside], fy[inside], x[inside], y[inside]
        i, j = np.floor(fx).astype(np.int64), np.floor(fy).astype(np.int64)
        tx, ty = fx - i, fy - j
        ch_ = [(c[k][j, i] * (1 - tx) + c[k][j, i + 1] * tx) * (1 - ty) + (c[k][j + 1, i] * (1 - tx) + c[k][j + 1, i + 1] * tx) * ty
               for k in range(4)]
        edge = np.minimum.reduce([xs - b0, b2 - xs, ys - b1, b3 - ys])
        out = h.copy()
        out[inside] = coast_model(h[inside], *ch_, _smoothstep(0, EDGE, edge))
        return out

    def __call__(self, x: float, y: float) -> float:
        return float(self.many(x, y)[0])
