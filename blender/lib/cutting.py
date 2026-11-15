"""Shared parts for the cuttings (blender/landmarks/cut_*.py): a through road dug down between retaining walls under a
roundabout that stands on the ground as it was (pipeline cuts.py lays the site out and writes blender/sites/cut-<id>.json).

A site's frame: the centre line of the road below with stations along it (s, metres; 0 at the ring's middle) and offsets
to its left (t). Heights in the site file are above the ring's level; the model's Z = 0 is the ground at the anchor, which
is the floor of the cutting there (`datum`), so `Site.z(h)` turns one into the other.
"""
from __future__ import annotations

import math

import numpy as np

import accra as A


class Site:
    def __init__(self, sid: str):
        self.d = A.site(sid)
        ax = np.asarray(self.d["axis"], np.float64)
        self.p = ax[:, :2]
        seg = np.diff(self.p, axis=0)
        ln = np.hypot(seg[:, 0], seg[:, 1])
        self.tan = seg / ln[:, None]
        self.cum = np.concatenate([[0.0], np.cumsum(ln)])
        self.g, self.f = ax[:, 2], ax[:, 3]                 # service level and floor along the centre line
        self.s0 = 0.0
        self.s0 = float(self.st(0.0, 0.0)[0])               # stations are measured from the ring's middle
        self.datum = float(self.d["datum"])
        self.ring_r = float(self.d["ring_r"])
        wl = np.asarray(self.d["walls"]["left"], np.float64)
        wr = np.asarray(self.d["walls"]["right"], np.float64)
        self.walls = {1: wl, -1: wr}
        # the walls' offsets at the ring, and the stations they run between
        self.tw = {sgn: abs(float(self.st(*w[len(w) // 2, :2])[1])) for sgn, w in self.walls.items()}
        self.s_from = float(self.st(*wl[0, :2])[0])
        self.s_to = float(self.st(*wl[-1, :2])[0])

    # ---- the frame
    def at(self, s: float, t: float = 0.0) -> tuple[float, float]:
        q = s + self.s0
        i = int(np.clip(np.searchsorted(self.cum, q, side="right") - 1, 0, len(self.tan) - 1))
        f = q - self.cum[i]
        tx, ty = self.tan[i]
        return (float(self.p[i, 0] + tx * f - ty * t), float(self.p[i, 1] + ty * f + tx * t))

    def st(self, x: float, y: float) -> tuple[float, float]:
        best = (1e18, 0.0, 0.0)
        last = len(self.tan) - 1
        for i in range(len(self.tan)):
            ax, ay = self.p[i]
            tx, ty = self.tan[i]
            u = (x - ax) * tx + (y - ay) * ty
            uc = min(max(u, -1e18 if i == 0 else 0.0), 1e18 if i == last else self.cum[i + 1] - self.cum[i])
            d = math.hypot(x - (ax + tx * uc), y - (ay + ty * uc))
            if d < best[0]:
                best = (d, self.cum[i] + uc - self.s0, d if (x - ax) * -ty + (y - ay) * tx >= 0 else -d)
        return best[1], best[2]

    def z(self, h: float) -> float:
        """a height above the ring's level -> the model's Z"""
        return h - self.datum

    def level(self, s: float) -> float:
        """the service level at a station (model Z): the top of the walls there"""
        return self.z(float(np.interp(s + self.s0, self.cum, self.g)))

    def floor(self, s: float) -> float:
        return self.z(float(np.interp(s + self.s0, self.cum, self.f)))

    def P(self, s: float, t: float, z: float) -> tuple[float, float, float]:
        x, y = self.at(s, t)
        return (x, y, z)

    def ring_line(self) -> list[tuple[float, float]]:
        """the ring's centre line as one closed loop (its ways joined end to end), counter-clockwise"""
        segs = [[tuple(p) for p in r["line"]] for r in self.d["roads"] if r["ring"]]
        loop = segs.pop(0)
        while segs:
            for k, sg in enumerate(segs):
                if math.dist(sg[0], loop[-1]) < 1.0:
                    loop += sg[1:]; segs.pop(k); break
                if math.dist(sg[-1], loop[-1]) < 1.0:
                    loop += sg[::-1][1:]; segs.pop(k); break
            else:
                break
        if math.dist(loop[0], loop[-1]) < 1.0:
            loop = loop[:-1]
        return A.ccw(loop)

    def ring_width(self) -> float:
        return float(next(r["width"] for r in self.d["roads"] if r["ring"]))


def offset_loop(loop, d: float):
    """a closed loop moved d metres outwards (counter-clockwise loops; negative: inwards), mitred"""
    n, out = len(loop), []
    for i in range(n):
        a, b, c = loop[i - 1], loop[i], loop[(i + 1) % n]
        def nrm(p, q):
            dx, dy = q[0] - p[0], q[1] - p[1]
            l = math.hypot(dx, dy) or 1.0
            return (dy / l, -dx / l)
        n1, n2 = nrm(a, b), nrm(b, c)
        mx, my = n1[0] + n2[0], n1[1] + n2[1]
        ml = math.hypot(mx, my) or 1.0
        mx, my = mx / ml, my / ml
        k = d / max(mx * n1[0] + my * n1[1], 0.5)
        out.append((b[0] + mx * k, b[1] + my * k))
    return out


def resample_loop(loop, step: float):
    """points about every `step` metres round a closed loop"""
    out = []
    n = len(loop)
    for i in range(n):
        a, b = loop[i], loop[(i + 1) % n]
        m = max(1, int(math.ceil(math.dist(a, b) / step)))
        out += [(a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m) for k in range(m)]
    return out


def _normal(pts):
    """Newell normal of a polygon"""
    n = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        a, c = pts[i], pts[(i + 1) % len(pts)]
        n[0] += (a[1] - c[1]) * (a[2] + c[2]); n[1] += (a[2] - c[2]) * (a[0] + c[0]); n[2] += (a[0] - c[0]) * (a[1] + c[1])
    return n


def up(b: A.Builder, pts, mat, down: bool = False) -> None:
    """a face wound so its normal points up (or down). The runtime draws landmarks double-sided, but shadows are
    biased along the stored normal: a ground face with its normal down is striped with its own shadow."""
    pts = list(pts)
    if (_normal(pts)[2] < 0) != down:
        pts = pts[::-1]
    b.face(pts, mat)


def out(b: A.Builder, pts, mat, inside) -> None:
    """a face wound so its normal points away from the point `inside`"""
    pts = list(pts)
    n = _normal(pts)
    c = [sum(p[k] for p in pts) / len(pts) for k in range(3)]
    if sum(n[k] * (c[k] - inside[k]) for k in range(3)) < 0:
        pts = pts[::-1]
    b.face(pts, mat)


def strip(b: A.Builder, pts_a, pts_b, mat) -> None:
    """quads between two 3D polylines of equal length (a on the left of travel faces up / towards the viewer on its left)"""
    for i in range(len(pts_a) - 1):
        b.quad(pts_a[i], pts_a[i + 1], pts_b[i + 1], pts_b[i], mat)


def sweep_st(b: A.Builder, site: Site, stations, t_of, section, mat, z_of, cap: bool = True) -> None:
    """A section (offsets outwards `o` from t_of(s), heights `h` above z_of(s)) swept along stations: the section's points
    in order, faces between neighbours; `t_of(s)` signed, outwards = away from the centre line."""
    rings = []
    for s in stations:
        t0 = t_of(s)
        sgn = 1.0 if t0 >= 0 else -1.0
        z0 = z_of(s)
        rings.append([site.P(s, t0 + sgn * o, z0 + h) for o, h in section])
    m = len(section)
    mid = [[sum(p[k] for p in r) / m for k in range(3)] for r in rings]
    for i in range(len(rings) - 1):
        inside = [(mid[i][k] + mid[i + 1][k]) / 2 for k in range(3)]
        for k in range(m - 1):
            out(b, [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]], mat, inside)
    if cap and len(rings) > 1:
        out(b, rings[0], mat, mid[1])
        out(b, rings[-1], mat, mid[-2])


def frange(a: float, b: float, step: float) -> list[float]:
    """a .. b in equal steps of at most `step`"""
    n = max(1, int(math.ceil(abs(b - a) / step)))
    return [a + (b - a) * k / n for k in range(n + 1)]


def box_tris(x0, y0, z0, x1, y1, z1, bottom: bool = False):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else [])
    tris = []
    for f in faces:
        p = [v[i] for i in f]
        tris += [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]
    return tris


def walls(b: A.Builder, site: Site, mat, top_mat, back: float, top_lift: float = 0.07, foot: float = 0.4, step_min: float = 0.05,
          bare=lambda s: False, floor: bool = True) -> None:
    """The two retaining walls: the face from below the floor up to the service level, and the strip on top of it from
    the face back `back` metres (the terrain's own edge lies under that strip, cuts.py EDGE), except where `bare(s)`
    (under a bridge's slab). With `floor`, the floor between them a few centimetres under the ground's: from a few
    hundred metres off the terrain's coarser mesh cannot follow a cutting's floor and leaves it out there
    (src/render/terrain.ts CUT_DROP), and this is what shows under the roads."""
    for sgn, w in site.walls.items():
        face_lo, face_hi, back_hi, stn = [], [], [], []
        for x, y, g, f in w:
            s, t = site.st(x, y)
            stn.append(s)
            zt, zb = site.z(g) + top_lift, site.z(f) - foot
            face_lo.append((x, y, zb)); face_hi.append((x, y, zt))
            bx, by = site.at(s, t + sgn * back)
            back_hi.append((bx, by, zt))
        for i in range(len(w) - 1):
            if max(w[i][2] - w[i][3], w[i + 1][2] - w[i + 1][3]) < step_min:
                continue
            a0, a1, c0, c1 = face_lo[i], face_lo[i + 1], face_hi[i], face_hi[i + 1]
            out(b, [a0, a1, c1, c0], mat, back_hi[i])          # the face looks into the cutting
            if not bare((stn[i] + stn[i + 1]) / 2):
                up(b, [c0, c1, back_hi[i + 1], back_hi[i]], top_mat)
    if floor:
        wl, wr = site.walls[1], site.walls[-1]
        for i in range(min(len(wl), len(wr)) - 1):
            if max(wl[i][2] - wl[i][3], wl[i + 1][2] - wl[i + 1][3]) < step_min:
                continue
            up(b, [(x, y, site.z(f) - 0.04) for x, y, g, f in (wl[i], wl[i + 1], wr[i + 1], wr[i])], mat)


def railing(b: A.Builder, posts: list, post, pts3, mat, rails=(0.55, 1.07), every: float = 2.0) -> None:
    """A steel post-and-rail fence along a polyline of (x, y, z at its foot): the rails as thin strips in `b`, the posts
    appended to `posts` as placements of the template mesh `post` (for accra.instances)."""
    for a, c in zip(pts3, pts3[1:]):
        L = math.dist(a[:2], c[:2])
        if L < 0.2:
            continue
        for zc in rails:
            b.face([(a[0], a[1], a[2] + zc - 0.025), (c[0], c[1], c[2] + zc - 0.025), (c[0], c[1], c[2] + zc + 0.025), (a[0], a[1], a[2] + zc + 0.025)], mat)
        m = max(1, round(L / every))
        hd = math.atan2(c[1] - a[1], c[0] - a[0])
        for k in range(m):
            posts.append((post, (a[0] + (c[0] - a[0]) * k / m, a[1] + (c[1] - a[1]) * k / m, a[2] + (c[2] - a[2]) * k / m), hd, (1.0, 1.0, 1.0)))
