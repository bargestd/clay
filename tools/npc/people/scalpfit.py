"""An Adam head under the street's hairstyles (6 Dec 2026). The styles' cards and scalp maps are grown on two style
heads, the Sketchfab man's and woman's (tools/hair/bake.ts, from his head asset fitted to them: tools/hair/heads). A
Adam body's head is put on its sex's style head by a scale on each axis and a shift (`fit`: the crown on the crown,
the width and the depth matched, the height scaled by their mean), but its shape is its own: on the man-1 body four in
five of a buzz cut's short hairs over the top of the head were under its skin (2.6 mm at the middle, 8 mm at the most).
So each body also carries how far out its scalp lies from the style head's in every direction from the scalp map's
centre (`dr`), and the cards are moved out or in along that direction by it (src/hair/street.ts), each keeping its height
over the scalp it was grown on.

`dr` is an octahedral map as the scalp maps are (src/hair/slots.ts octDecode; SIZE as SCALP_SIZE), one byte a direction:
(dr / DR_STEP) + 128, so -25.6 .. +25.4 mm in 0.2 mm steps, read with bilinear filtering (src/hair/scalp.ts skelDr)."""
from __future__ import annotations

import base64
import re
import struct
from functools import lru_cache
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
#: as src/hair/scalp.ts STYLE_HEAD (the style heads' crown, and the width and depth of the skin wholly on the head bone)
STYLE_HEAD = {False: ((0.00025, 1.7483, 0.0076), 0.1932, 0.2088), True: ((0.0, 1.6907, -0.0023), 0.1818, 0.2066)}
#: as src/hair/slots.ts SCALP_SIZE
SIZE = 64
#: metres a step of `dr`
DR_STEP = 0.0002


def fit(head: list[float], female: bool) -> list[float]:
    """the body's head (crown x y z, width, depth) onto the style head: p * s + t, as [sx, sy, sz, tx, ty, tz]"""
    (sc, sw, sd), (cx, cy, cz, w, d) = STYLE_HEAD[female], head
    sx, sz = sw / w, sd / d
    sy = (sx + sz) / 2
    return [round(float(x), 6) for x in (sx, sy, sz, sc[0] - cx * sx, sc[1] - cy * sy, sc[2] - cz * sz)]


def oct_dirs(n: int = SIZE) -> np.ndarray:
    """the direction of each texel (row j, column i), as slots.ts octDecode"""
    i, j = np.meshgrid((np.arange(n) + 0.5) / n, (np.arange(n) + 0.5) / n)
    x, z = i * 2 - 1, j * 2 - 1
    y = 1 - np.abs(x) - np.abs(z)
    lo = y < 0
    ox = x.copy()
    x = np.where(lo, (1 - np.abs(z)) * np.where(ox >= 0, 1, -1), x)
    z = np.where(lo, (1 - np.abs(ox)) * np.where(z >= 0, 1, -1), z)
    d = np.stack([x, y, z], -1).reshape(-1, 3)
    return d / np.linalg.norm(d, axis=1, keepdims=True)


def _head_fit(sex: str) -> tuple[float, np.ndarray]:
    line = (ROOT / f"tools/hair/heads/{sex}/bake.txt").read_text()
    m = re.search(r"fit: scale ([\d.]+), offset \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)", line)
    return float(m.group(1)), np.array([float(m.group(k)) for k in (2, 3, 4)])


def centre(female: bool) -> np.ndarray:
    """the scalp maps' centre in the rest pose (bake.ts `centre`: his scalp map's, (0, -0.01, 0) in his head space)"""
    s, o = _head_fit("f" if female else "m")
    return (np.array([0.0, -0.01, 0.0]) - o) / s


@lru_cache(maxsize=2)
def style_radius(female: bool) -> np.ndarray:
    """how far from the centre each direction leaves the style head (m, rest pose), walked out along its distance field
    as bake.ts scalpCover does (the head's own field, not the bust's)"""
    sex = "f" if female else "m"
    raw = (ROOT / f"tools/hair/heads/{sex}/head_sdf.bin").read_bytes()
    _, nx, ny, nz = struct.unpack_from("<4I", raw, 0)
    mn = np.array(struct.unpack_from("<3f", raw, 16), np.float64)
    cell, scale = struct.unpack_from("<2f", raw, 28)
    vals = np.frombuffer(raw, "<i2", nx * ny * nz, 40).astype(np.float64).reshape(nz, ny, nx) * scale

    def sample(p: np.ndarray) -> np.ndarray:
        f = (p - mn) / cell
        hi = np.array([nx - 1, ny - 1, nz - 1], np.float64)
        out = np.linalg.norm(np.maximum(-f, 0) + np.maximum(f - hi, 0), axis=1) * cell
        f = np.clip(f, 0, hi)
        i0 = np.minimum(f.astype(np.int64), (hi - 1).astype(np.int64))
        t = f - i0
        acc = np.zeros(len(p))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                    acc += w * vals[i0[:, 2] + dz, i0[:, 1] + dy, i0[:, 0] + dx]
        return acc + out

    s, _ = _head_fit(sex)
    d = oct_dirs()
    c = np.array([0.0, -0.01, 0.0])
    t = np.full(len(d), 0.03)
    hit = np.zeros(len(d), bool)
    for _ in range(80):
        live = ~hit & (t < 0.3)
        if not live.any():
            break
        dist = sample(c + d[live] * t[live, None])
        done = dist > -1.5e-4
        idx = np.nonzero(live)[0]
        hit[idx[done]] = True
        t[idx[~done]] += np.maximum(-dist[~done] * 0.9, 3e-4)
    return np.where(hit, t / s, np.nan)


def _ray_first(c: np.ndarray, dirs: np.ndarray, p: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """the nearest crossing of each ray from c with the triangles (m), NaN where none"""
    v0, e1, e2 = p[tri[:, 0]], p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]
    out = np.full(len(dirs), np.nan)
    for a in range(0, len(dirs), 512):
        D = dirs[a:a + 512][:, None, :]
        h = np.cross(D, e2[None])
        det = (e1[None] * h).sum(-1)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        sv = c - v0
        u = (sv[None] * h).sum(-1) * inv
        q = np.cross(sv, e1)
        v = (D * q[None]).sum(-1) * inv
        tt = (e2 * q).sum(-1)[None] * inv
        good = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (tt > 1e-4)
        tt = np.where(good, tt, np.inf)
        m = tt.min(1)
        out[a:a + 512] = np.where(np.isfinite(m), m, np.nan)
    return out


def _fill(a: np.ndarray, n: int = SIZE) -> np.ndarray:
    """the directions with nothing (the neck's opening, the eyes' and the mouth's) from their neighbours', grown in"""
    g = a.reshape(n, n).copy()
    for _ in range(4 * n):
        miss = np.isnan(g)
        if not miss.any():
            break
        p = np.pad(g, 1, constant_values=np.nan)
        nb = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
        cnt = (~np.isnan(nb)).sum(0)
        mean = np.where(cnt > 0, np.nansum(nb, 0) / np.maximum(cnt, 1), np.nan)
        g = np.where(miss & (cnt > 0), mean, g)
    return np.nan_to_num(g, nan=0.0).reshape(-1)


def head_dr(p: np.ndarray, tri: np.ndarray, f: list[float], female: bool, also: tuple = ()) -> tuple[str, dict]:
    """`dr` for a head: its skin's triangles `tri` over the rest-pose places `p` (the near level's: what is drawn under the
    cards), fitted by `f`; base64 of SIZE x SIZE bytes, and what it came to (mm). `also`: the same head's other levels
    drawn under the cards, (places, triangles) each: in each direction the outermost of them is taken (Adam's close
    level, its LOD 0, lies up to 3 mm outside the near level's facets over the crown, and a buzz cut's stubble fitted to
    the near level was under its skin there, 6 Dec 2026)"""
    c = centre(female)
    d = oct_dirs()
    r = None
    for pp, tt in ((p, tri), *also):
        q = pp.astype(np.float64) * np.array(f[:3]) + np.array(f[3:])
        rk = _ray_first(c, d, q, tt)
        r = rk if r is None else np.where(np.isnan(r), rk, np.where(np.isnan(rk), r, np.maximum(r, rk)))
    dr = r - style_radius(female)
    up = d[:, 1] > -0.3
    stats = {"hit": int((~np.isnan(dr)).sum()), "p5": round(float(np.nanpercentile(dr[up], 5) * 1000), 2),
             "p50": round(float(np.nanpercentile(dr[up], 50) * 1000), 2), "p95": round(float(np.nanpercentile(dr[up], 95) * 1000), 2)}
    # (where no hair grows the two heads are not alike: under the jaw, the mouth and the neck's opening the rays meet
    # different things, 5 to 11 cm apart on man-1. There the scalp's own values are grown in, so long hair hanging past
    # is moved as the nape and the sides under it are, never pulled in)
    dr[(d[:, 1] < -0.6) | (np.abs(dr) > 0.02)] = np.nan
    stats["kept"] = int((~np.isnan(dr)).sum())
    dr = _fill(dr)
    # (a light blur: the near level is facetted, and the cards are not to follow every facet's crease)
    for _ in range(2):
        g = np.pad(dr.reshape(SIZE, SIZE), 1, mode="edge")
        dr = (4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]).reshape(-1) / 8
    b = np.round(dr / DR_STEP) + 128
    stats["clipped"] = int(((b < 0) | (b > 255)).sum())
    return base64.b64encode(np.clip(b, 0, 255).astype(np.uint8).tobytes()).decode(), stats


def head_triangles(v: np.ndarray, idx: np.ndarray, head_bone: int, skin: int) -> np.ndarray:
    """a level's triangles of the head's skin: all three corners on the head bone more than half, no optional part"""
    hw = ((v["si"] == head_bone) * v["sw"]).sum(1) / 255.0
    ok = (hw > 0.5) & (v["reg"] == skin) & (v["opt"] == 0)
    t = np.asarray(idx, np.int64).reshape(-1, 3)
    return t[ok[t].all(1)]


def eyes(v: np.ndarray, head_bone: int, white: int) -> list[float]:
    """An Adam body's eyeballs, for the iris drawn per pixel on the street (src/npc/eyes.ts, 6 Dec 2026): each eye's
    whites (region `white`, on the head bone more than half) fitted with a sphere (Adam's eyeballs fit one within
    0.65 mm). The left eye's centre (x > 0) and the radius, the mean of both eyes mirrored: [cx, cy, cz, r]. The gaze is
    straight ahead (+z), as the street pack (Adam street_pack.mjs) classes the iris"""
    p = v["p"].astype(np.float64)
    hw = ((v["si"] == head_bone) * v["sw"]).sum(1) / 255.0
    whites = p[(v["reg"] == white) & (hw > 0.5)]
    out = []
    for s in (1.0, -1.0):
        q = whites[whites[:, 0] * s > 0]
        a = np.c_[2 * q, np.ones(len(q))]
        x = np.linalg.lstsq(a, (q ** 2).sum(1), rcond=None)[0]
        c = x[:3]
        out.append((c * [s, 1, 1], float(np.sqrt(x[3] + c @ c))))
    (c0, r0), (c1, r1) = out
    return [round(float(x), 5) for x in (*((c0 + c1) / 2), (r0 + r1) / 2)]
