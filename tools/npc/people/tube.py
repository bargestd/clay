"""A body part or a garment as a tube: slices across an axis, each a closed curve given as a radius round the slice's
centre. One description serves three uses: a mesh at any level of detail (rings and sides are chosen, not decimated,
so every level keeps the silhouette), an inside test (which lets a garment be laid over whatever body parts it covers,
and lets covered skin be left out), and smooth normals taken from the fine surface whatever the mesh's density.

Frame: `d` the axis (slices are across it, `s` metres along it), `e1` and `e2` span a slice; the angle runs from e2
towards e1. The default is a standing part: d up, e1 the person's left, e2 forward, so angle 0 is the front."""
from __future__ import annotations

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.spatial import ConvexHull

from .rig import NB, SKIN

NT = 96
TAU = 2.0 * np.pi
THETA = np.arange(NT) * (TAU / NT)
UP = (np.array([0.0, 1.0, 0.0]), np.array([1.0, 0.0, 0.0]), np.array([0.0, 0.0, 1.0]))
#: a part lying along the ground, toes forward: slices across Z, the angle from up towards the left
ALONG = (np.array([0.0, 0.0, 1.0]), np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0]))


def superellipse(a, bf, bb, n, th=THETA):
    """radius of a rounded section: half-width a, depth bf ahead of the centre and bb behind, exponent n (2 = ellipse)"""
    a, bf, bb, n = (np.asarray(v, np.float64)[..., None] for v in (a, bf, bb, n))
    sn, cs = np.sin(th), np.cos(th)
    b = np.where(cs >= 0, bf, bb)
    return (np.abs(sn / a) ** n + np.abs(cs / b) ** n) ** (-1.0 / n)


class Tube:
    def __init__(self, name: str, s0: float, s1: float, *, frame=UP, origin=(0.0, 0.0, 0.0), step: float = 0.0025, region: int = SKIN,
                 sides=(16, 8, 4), rings=(16, 7, 3), keys=((), (), ()), ends=("pole", "pole"), weights=None, opt: int = 0, hair: int = 0,
                 cut=None, regions=None, rim: float = 0.007, theta=None, levels=(0, 1, 2), shade: float = 1.0, nt: int = NT):
        self.name = name
        self.d, self.e1, self.e2 = (np.asarray(v, np.float64) for v in frame)
        self.o = np.asarray(origin, np.float64)
        ns = max(8, int(round((s1 - s0) / step)) + 1)
        self.S = np.linspace(s0, s1, ns)
        self.nt = nt
        self.TH = np.arange(nt) * (TAU / nt)
        self.R = np.zeros((ns, nt))
        self.C = np.zeros((ns, 2))
        self.region, self.sides, self.rings, self.keys, self.ends = region, sides, rings, keys, ends
        self.weights, self.opt, self.hair, self.cut, self.regions, self.rim, self.theta, self.levels = weights, opt, hair, cut, regions, rim, theta, levels
        self.shade = shade
        self.gap = 0.003
        self.show = None
        self.hide = None
        self.shoulders = (True, True, True)
        self.rim_levels = (0, 1)

    # ---- shape
    def profile(self, rows) -> "Tube":
        """rows of (s, half-width, depth ahead, depth behind, centre across, centre ahead, exponent), in any order of
        s; between them a monotone spline, so a row is a measurement and nothing overshoots it"""
        rows = np.array(sorted(rows), np.float64)
        f = PchipInterpolator(rows[:, 0], rows[:, 1:], extrapolate=True)
        v = f(np.clip(self.S, rows[0, 0], rows[-1, 0]))
        self.R = superellipse(np.maximum(v[:, 0], 1e-5), np.maximum(v[:, 1], 1e-5), np.maximum(v[:, 2], 1e-5), v[:, 5], self.TH)
        self.C = v[:, 3:5].copy()
        return self

    def bump(self, s0: float, th0: float, ds: float, dth: float, amount: float, both: bool = False) -> "Tube":
        """a rounded swelling (or, negative, a hollow) centred at (s0, th0); `both`: mirrored about the front too"""
        for t in ((th0, -th0) if both else (th0,)):
            da = (self.TH - t + np.pi) % TAU - np.pi
            self.R += amount * np.exp(-((self.S[:, None] - s0) / ds) ** 2 - (da[None, :] / dth) ** 2)
        return self

    def dome(self, at: int, length: float, power: float = 2.0) -> "Tube":
        """close an end to a point over `length`: 0 the low end, 1 the high"""
        t = (self.S - self.S[0]) / length if at == 0 else (self.S[-1] - self.S) / length
        k = np.clip(t, 0.0, 1.0)
        self.R *= ((1.0 - (1.0 - k) ** power) ** (1.0 / power))[:, None]
        return self

    def trim(self) -> "Tube":
        """end where the shape ends: rows of nothing beyond it would put a closed end's point out on a spike"""
        has = np.nonzero(self.R.max(1) > 5e-4)[0]
        if len(has):
            a, b = max(int(has[0]) - 1, 0), min(int(has[-1]) + 2, len(self.S))
            self.S, self.R, self.C = self.S[a:b], self.R[a:b], self.C[a:b]
        return self

    def soften(self, ds: float = 0.0, dth: float = 0.0) -> "Tube":
        step = self.S[1] - self.S[0]
        if dth > 0:
            self.R = gaussian_filter1d(self.R, dth / (TAU / self.nt), axis=1, mode="wrap")
        if ds > 0:
            self.R = gaussian_filter1d(self.R, ds / step, axis=0, mode="nearest")
        return self

    # ---- queries
    def _at(self, s):
        s = np.asarray(s, np.float64)
        f = np.clip((s - self.S[0]) / (self.S[-1] - self.S[0]) * (len(self.S) - 1), 0.0, len(self.S) - 1.000001)
        i = f.astype(np.int64)
        return i, f - i

    def r(self, s, th):
        i, t = self._at(s)
        g = (np.asarray(th, np.float64) % TAU) / (TAU / self.nt)
        j = g.astype(np.int64) % self.nt
        u = g - np.floor(g)
        j1 = (j + 1) % self.nt
        return (self.R[i, j] * (1 - u) + self.R[i, j1] * u) * (1 - t) + (self.R[i + 1, j] * (1 - u) + self.R[i + 1, j1] * u) * t

    def c(self, s):
        i, t = self._at(s)
        return self.C[i] * (1 - t)[..., None] + self.C[i + 1] * t[..., None]

    def point(self, s, th):
        s, th = np.broadcast_arrays(np.asarray(s, np.float64), np.asarray(th, np.float64))
        c, r = self.c(s), self.r(s, th)
        return (self.o + s[..., None] * self.d + (c[..., 0] + r * np.sin(th))[..., None] * self.e1 + (c[..., 1] + r * np.cos(th))[..., None] * self.e2)

    def normal(self, s, th):
        es, et = 0.004, 0.03
        lo, hi = self.S[0], self.S[-1]
        s = np.asarray(s, np.float64)
        ds = self.point(np.minimum(s + es, hi), th) - self.point(np.maximum(s - es, lo), th)
        dt = self.point(s, th + et) - self.point(s, th - et)
        n = np.cross(dt, ds) * np.sign(np.cross(self.e1, self.d) @ self.e2)
        ln = np.linalg.norm(n, axis=-1, keepdims=True)
        return n / np.maximum(ln, 1e-12)

    def local(self, P):
        """a point's place in this tube's terms: along, angle, distance from the slice's centre"""
        q = np.asarray(P, np.float64) - self.o
        s = q @ self.d
        c = self.c(np.clip(s, self.S[0], self.S[-1]))
        x1, x2 = q @ self.e1 - c[..., 0], q @ self.e2 - c[..., 1]
        return s, np.arctan2(x1, x2), np.hypot(x1, x2)

    def inside(self, P, grow: float = 0.0, trim=(0.0, 0.0)):
        """negative inside, by about the distance to the surface across the axis. `trim`: ends left off (an open
        garment covers nothing right at its opening)"""
        s, th, rho = self.local(P)
        v = rho - self.r(np.clip(s, self.S[0], self.S[-1]), th) - grow
        return np.where((s < self.S[0] + trim[0]) | (s > self.S[-1] - trim[1]), 1.0, v)

    # ---- mesh
    def pick_rings(self, level: int) -> np.ndarray:
        """the slices a level keeps: the ends, the keys (joints, hems), then whichever slice the straight lines between
        those already chosen miss by most, until the level's count is reached"""
        want = self.rings[level]
        probe = np.arange(0, self.nt, self.nt // 12)
        THETA = self.TH
        P = self.o + self.S[:, None, None] * self.d + (self.C[:, None, 0:1] + self.R[:, probe, None] * np.sin(THETA[probe])[None, :, None]) * self.e1 \
            + (self.C[:, None, 1:2] + self.R[:, probe, None] * np.cos(THETA[probe])[None, :, None]) * self.e2
        n = len(self.S)
        chosen = {0, n - 1} | {int(np.argmin(np.abs(self.S - k))) for k in self.keys[level]}
        # an end closed to a point needs a ring where it has swelled to its width, or the part is two cones
        mean = self.R.mean(1)
        for k, end in enumerate(self.ends):
            if end != "pole" or not self.shoulders[level]:
                continue
            ref = mean[n // 5] if k == 0 else mean[n - 1 - n // 5]
            # (and, at the near level, two more on the way in: a point is round, not a cone)
            for frac in ((0.78, 0.5, 0.25) if level == 0 else (0.78,)):
                idx = np.nonzero(mean >= frac * ref)[0]
                if len(idx):
                    i = int(idx[0] if k == 0 else idx[-1])
                    if 0 < i < n - 1:
                        chosen.add(i)
        while len(chosen) < want:
            idx = sorted(chosen)
            best, where = 0.0, -1
            for a, b in zip(idx[:-1], idx[1:]):
                if b - a < 2:
                    continue
                t = ((self.S[a + 1:b] - self.S[a]) / (self.S[b] - self.S[a]))[:, None, None]
                err = np.linalg.norm(P[a + 1:b] - (P[a] * (1 - t) + P[b] * t), axis=2).max(1)
                # not right beside a ring already there: two rings a millimetre apart shade as a crease
                err = np.where((self.S[a + 1:b] - self.S[a] < self.gap) | (self.S[b] - self.S[a + 1:b] < self.gap), 0.0, err)
                k = int(np.argmax(err))
                if err[k] > best:
                    best, where = float(err[k]), a + 1 + k
            if where < 0:
                break
            chosen.add(where)
        return self.S[sorted(chosen)]

    def mesh(self, level: int) -> dict | None:
        if level not in self.levels:
            return None
        ss = self.pick_rings(level)
        th = np.asarray(self.theta[level] if self.theta is not None else np.arange(self.sides[level]) * (TAU / self.sides[level]), np.float64)
        nr, nc = len(ss), len(th)
        S2, T2 = np.meshgrid(ss, th, indexing="ij")
        P, N = self.point(S2, T2), self.normal(S2, T2)
        pole = [self.ends[0] == "pole", self.ends[1] == "pole"]
        for k, row in ((0, 0), (1, nr - 1)):
            if pole[k]:
                c = self.c(ss[row])
                P[row] = self.o + ss[row] * self.d + c[0] * self.e1 + c[1] * self.e2
                N[row] = self.d * (-1.0 if k == 0 else 1.0)
        # the region of each cell, and whether it is there at all; a vertex is made once per region that uses it
        mid_s, mid_t = 0.5 * (S2[:-1] + S2[1:]), T2[:-1] + 0.5 * ((np.roll(T2, -1, 1)[:-1] - T2[:-1]) % TAU)
        mid_p = self.point(mid_s, mid_t)
        reg = np.full((nr - 1, nc), self.region, np.int64) if self.regions is None else np.asarray(self.regions(mid_p, mid_s, mid_t), np.int64)
        keep = np.ones((nr - 1, nc), bool) if self.cut is None else np.asarray(self.cut(mid_p, mid_s, mid_t), bool)
        if self.hide is not None:                              # a cell goes if any corner of it is hidden
            v = np.asarray(self.hide(P, S2, T2), bool)
            keep &= ~(v[:-1] | v[1:] | np.roll(v, -1, 1)[:-1] | np.roll(v, -1, 1)[1:])
        if self.show is not None:                              # a cell is there if any corner of it shows
            v = np.asarray(self.show(P, S2, T2), bool)
            keep &= v[:-1] | v[1:] | np.roll(v, -1, 1)[:-1] | np.roll(v, -1, 1)[1:]
        ids: dict = {}
        vp, vn, vr, vs, vt, tri = [], [], [], [], [], []

        def vid(i: int, j: int, g: int) -> int:
            if pole[0] and i == 0 or pole[1] and i == nr - 1:
                j = 0
            key = (i, j, g)
            if key not in ids:
                ids[key] = len(vp)
                vp.append(P[i, j]); vn.append(N[i, j]); vr.append(g); vs.append(ss[i]); vt.append(th[j])
            return ids[key]

        for i in range(nr - 1):
            for j in range(nc):
                if not keep[i, j]:
                    continue
                j1, g = (j + 1) % nc, int(reg[i, j])
                a, b, c_, d_ = vid(i, j, g), vid(i, j1, g), vid(i + 1, j1, g), vid(i + 1, j, g)
                if a == b:
                    tri.append((a, c_, d_))
                elif c_ == d_:
                    tri.append((a, b, c_))
                elif np.sin(mid_t[i, j]) >= 0:             # the diagonal mirrored on the other side, so both sides shade alike
                    tri += [(a, b, c_), (a, c_, d_)]
                else:
                    tri += [(a, b, d_), (b, c_, d_)]
        rim_from = 1 << 30
        # an open end with a rim: the cloth's thickness, turned in
        for k, row in ((0, 0), (1, nr - 1)):
            if self.ends[k] != "rim" or level not in self.rim_levels:
                continue
            inner = self.point(np.full(nc, ss[row]), th) - self.rim * (self.point(np.full(nc, ss[row]), th) - (self.o + ss[row] * self.d + self.c(ss[row])[0] * self.e1 + self.c(ss[row])[1] * self.e2)) \
                / np.maximum(self.r(np.full(nc, ss[row]), th)[:, None], 1e-6)
            base = len(vp)
            rim_from = min(rim_from, base)
            for j in range(nc):
                g = int(reg[min(row, nr - 2), j])
                vp.append(P[row, j]); vn.append(self.d * (-1.0 if k == 0 else 1.0)); vr.append(g); vs.append(ss[row]); vt.append(th[j])
                vp.append(inner[j]); vn.append(self.d * (-1.0 if k == 0 else 1.0)); vr.append(g); vs.append(ss[row]); vt.append(th[j])
            for j in range(nc):
                if not keep[min(row, nr - 2), j]:
                    continue
                a, b = base + 2 * j, base + 2 * ((j + 1) % nc)
                tri += [(a, b, b + 1), (a, b + 1, a + 1)] if k == 1 else [(a, b + 1, b), (a, a + 1, b + 1)]
        if not tri:
            return None
        p, n, t = np.array(vp), np.array(vn), np.array(tri, np.int64)
        # anticlockwise seen from outside, whichever way the frame turns
        g = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        flip = (g * (n[t[:, 0]] + n[t[:, 1]] + n[t[:, 2]])).sum(1) < 0
        t[flip] = t[flip][:, [0, 2, 1]]
        # normals from the mesh itself (one per place, whatever regions meet there): a coarse mesh shaded with the fine
        # surface's normals shows every small hollow a vertex happens to sit in
        body_v = np.arange(len(p)) < rim_from
        fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        _, inv = np.unique(np.round(p * 1e5).astype(np.int64), axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        acc = np.zeros((inv.max() + 1, 3))
        for k in range(3):
            ok = body_v[t[:, k]]
            np.add.at(acc, inv[t[ok, k]], fn[ok])
        mn = acc[inv]
        ln = np.linalg.norm(mn, axis=1, keepdims=True)
        n = np.where(body_v[:, None] & (ln > 1e-12), mn / np.maximum(ln, 1e-12), n)
        s_, t_ = np.array(vs), np.array(vt)
        w = self.weights(p, s_, t_) if self.weights is not None else np.zeros((len(p), NB))
        used = np.unique(t)
        remap = np.full(len(p), -1, np.int64)
        remap[used] = np.arange(len(used))
        return {"p": p[used], "n": n[used], "reg": np.array(vr, np.uint8)[used], "w": w[used], "opt": np.full(len(used), self.opt, np.uint8),
                "hair": np.full(len(used), self.hair, np.uint16), "tri": remap[t], "shade": np.full(len(used), self.shade)}


def mirror(m: dict | None, swap) -> dict | None:
    """a left part's mesh as the right's: `swap` maps each bone to its other side"""
    if m is None:
        return None
    o = dict(m)
    o["p"] = m["p"] * np.array([-1.0, 1.0, 1.0])
    o["n"] = m["n"] * np.array([-1.0, 1.0, 1.0])
    o["tri"] = m["tri"][:, [0, 2, 1]]
    o["w"] = m["w"][:, swap]
    return o


class Mirrored:
    """the right-hand twin of a left part, for the inside test"""
    def __init__(self, tube: Tube):
        self.t = tube

    def inside(self, P, grow: float = 0.0, trim=(0.0, 0.0)):
        return self.t.inside(np.asarray(P) * np.array([-1.0, 1.0, 1.0]), grow, trim)


class Field:
    """any solid given as a signed distance, for the inside test"""
    def __init__(self, fn):
        self.fn = fn

    def inside(self, P, grow: float = 0.0, trim=(0.0, 0.0)):
        return self.fn(np.asarray(P, np.float64)) - grow


class Above:
    """a part, but only what of it is above a height: the cap of a shoulder under a garment's yoke"""
    def __init__(self, part, y: float):
        self.part, self.y = part, y

    def inside(self, P, grow: float = 0.0, trim=(0.0, 0.0)):
        P = np.asarray(P, np.float64)
        return np.where(P[..., 1] < self.y, 1.0, self.part.inside(P, grow, trim))


def union(parts, P, grow: float = 0.0):
    v = np.full(np.asarray(P).shape[:-1], 1.0)
    for b in parts:
        v = np.minimum(v, b.inside(P, grow))
    return v


def envelope(parts, like: Tube, rho_max: float = 0.45, step: float = 0.006) -> np.ndarray:
    """the outermost surface of `parts` seen from `like`'s axis, as its radius grid: what a garment hung on that axis lies on"""
    ns, NT, THETA = len(like.S), like.nt, like.TH
    rho = np.arange(rho_max, 0.0, -step)
    base = like.o + like.S[:, None, None] * like.d + like.C[:, None, 0:1] * like.e1 + like.C[:, None, 1:2] * like.e2     # (ns, 1, 3)
    dirs = np.sin(THETA)[:, None] * like.e1 + np.cos(THETA)[:, None] * like.e2                                       # (NT, 3)
    out = np.zeros((ns, NT))
    for i0 in range(0, ns, 24):                               # in slabs: the samples are many
        b = base[i0:i0 + 24]
        P = b[:, :, None, :] + dirs[None, :, None, :] * rho[None, None, :, None]
        ins = union(parts, P) < 0
        first = np.argmax(ins, axis=2)
        hit = ins.any(axis=2)
        hi = rho[np.maximum(first - 1, 0)]
        lo = rho[first]
        for _ in range(7):
            mid = 0.5 * (hi + lo)
            m = union(parts, b + dirs[None] * mid[..., None]) < 0
            lo, hi = np.where(m, mid, lo), np.where(m, hi, mid)     # lo is inside, hi outside
        out[i0:i0 + 24] = np.where(hit & (first > 0), 0.5 * (hi + lo), np.where(hit, rho_max, 0.0))
    return out


def hull(R: np.ndarray, amount: float = 1.0) -> np.ndarray:
    """each slice towards its convex hull: cloth under its own tension spans a hollow instead of lining it"""
    out = R.copy()
    THETA = np.arange(R.shape[1]) * (TAU / R.shape[1])
    sn, cs = np.sin(THETA), np.cos(THETA)
    for i in range(len(R)):
        if R[i].max() < 1e-4:
            continue
        pts = np.stack([R[i] * sn, R[i] * cs], 1)
        try:
            h = ConvexHull(pts)
        except Exception:
            continue
        v = pts[h.vertices]
        a, b = v, np.roll(v, -1, 0)
        e = b - a
        den = sn[:, None] * e[None, :, 1] - cs[:, None] * e[None, :, 0]
        num = a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]
        with np.errstate(divide="ignore", invalid="ignore"):
            rho = num / den
            t = np.where(np.abs(e[None, :, 0]) > np.abs(e[None, :, 1]), (rho * sn[:, None] - a[None, :, 0]) / e[None, :, 0], (rho * cs[:, None] - a[None, :, 1]) / e[None, :, 1])
        ok = (np.abs(den) > 1e-12) & (rho > 0) & (t > -1e-6) & (t < 1 + 1e-6)
        best = np.where(ok, rho, 0.0).max(1)
        out[i] = R[i] + amount * (np.maximum(best, R[i]) - R[i])
    return out


def hang(R: np.ndarray, step: float, taper: float, down: bool = True) -> np.ndarray:
    """cloth falling from what holds it out: going down (or up) a slice is never further in than the one before it
    less `taper` metres per metre: 0 hangs plumb, a large value follows the body"""
    out = R.copy()
    rng = range(len(R) - 2, -1, -1) if down else range(1, len(R))
    for i in rng:
        prev = out[i + 1] if down else out[i - 1]
        out[i] = np.maximum(out[i], prev - taper * step)
    return out


def smooth_grid(R: np.ndarray, ds: float, dth: float, step: float) -> np.ndarray:
    return gaussian_filter(R, (ds / step, dth / (TAU / R.shape[1])), mode=("nearest", "wrap"))


def join(meshes: list[dict | None]) -> dict:
    ms = [m for m in meshes if m is not None]
    off = np.cumsum([0] + [len(m["p"]) for m in ms])
    out = {k: np.concatenate([m[k] for m in ms]) for k in ("p", "n", "reg", "w", "opt", "hair", "shade")}
    out["tri"] = np.concatenate([m["tri"] + o for m, o in zip(ms, off)])
    return out
