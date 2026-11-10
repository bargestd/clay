"""Flyovers built along routes laid by hand (pipeline viaducts.py INTERCHANGES -> blender/sites/<site>-routes.json):
each route a carriageway, its centre line every 2 m with the road's level and the ground's (metres over the anchor's
ground: the model's Z = 0) and its width. The road surface itself is the packs' (bare decks); this builds what carries
it: the deck's slab and wings, parapets and median barriers, the bents (columns and caps) where it is up, walled fill
where it is low, lamps.

Cross-sections are given across the route: t metres to the LEFT of the direction of travel, dz over the road surface.
"""
from __future__ import annotations

import math

import numpy as np

import accra as A
import cutting as C


class Route:
    def __init__(self, d: dict):
        a = np.asarray(d["route"], np.float64)
        self.xy, self.s, self.zr, self.zg, self.w = a[:, :2], a[:, 2], a[:, 3], a[:, 4], a[:, 5]
        t = np.gradient(self.xy, axis=0)
        self.t = t / np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
        self.L = float(self.s[-1])
        self.d = d

    def _i(self, s):
        return float(np.interp(s, self.s, np.arange(len(self.s))))

    def road(self, s: float) -> float:
        return float(np.interp(s, self.s, self.zr))

    def ground(self, s: float) -> float:
        return float(np.interp(s, self.s, self.zg))

    def width(self, s: float) -> float:
        return float(np.interp(s, self.s, self.w))

    def up(self, s: float) -> float:
        """the road's height over the ground under it"""
        return self.road(s) - self.ground(s)

    def tan(self, s: float):
        i = self._i(s)
        k = int(min(max(math.floor(i), 0), len(self.s) - 2))
        f = i - k
        tx, ty = self.t[k] * (1 - f) + self.t[k + 1] * f
        n = math.hypot(tx, ty) or 1.0
        return tx / n, ty / n

    def P(self, s: float, t: float, dz: float = 0.0, z: float | None = None):
        """the point `t` to the left of the centre line at `s`, `dz` over the road (or at height `z`)"""
        x = float(np.interp(s, self.s, self.xy[:, 0]))
        y = float(np.interp(s, self.s, self.xy[:, 1]))
        tx, ty = self.tan(s)
        return (x - ty * t, y + tx * t, (self.road(s) + dz) if z is None else z)

    def near(self, x: float, y: float) -> tuple[float, float]:
        """the chainage of the point of the centre line nearest (x, y), and the signed distance to it (left of the
        direction of travel positive)"""
        a, b = self.xy[:-1], self.xy[1:]
        ab = b - a
        l2 = np.maximum((ab ** 2).sum(axis=1), 1e-12)
        u = np.clip(((x - a[:, 0]) * ab[:, 0] + (y - a[:, 1]) * ab[:, 1]) / l2, 0.0, 1.0)
        fx, fy = a[:, 0] + ab[:, 0] * u, a[:, 1] + ab[:, 1] * u
        d2 = (fx - x) ** 2 + (fy - y) ** 2
        k = int(np.argmin(d2))
        s = float(self.s[k] + (self.s[k + 1] - self.s[k]) * u[k])
        side = ab[k, 0] * (y - a[k, 1]) - ab[k, 1] * (x - a[k, 0])
        return s, float(math.sqrt(d2[k])) * (1.0 if side >= 0 else -1.0)

    def stations(self, s0: float, s1: float, step: float) -> list[float]:
        s0, s1 = max(0.0, s0), min(self.L, s1)
        return C.frange(s0, s1, step) if s1 > s0 else []

    def runs(self, test, step: float = 2.0) -> list[tuple[float, float]]:
        """the stretches (s0, s1) where test(s) holds"""
        out, cur = [], None
        for s in self.stations(0.0, self.L, step):
            if test(s):
                cur = (cur[0], s) if cur else (s, s)
            elif cur:
                out.append(cur)
                cur = None
        if cur:
            out.append(cur)
        return [r for r in out if r[1] - r[0] > step]


def sweep(b: A.Builder, rt: Route, ss, section, mat, closed: bool = False, z_of=None) -> None:
    """a cross-section (a list of (t, dz) points, or a function of s giving one) swept along the stations, faces wound
    away from the section's middle; `z_of(s, t, dz)` may give a height instead of the road's + dz"""
    rings = []
    for s in ss:
        sec = section(s) if callable(section) else section
        rings.append([rt.P(s, t, dz) if z_of is None else rt.P(s, t, z=z_of(s, t, dz)) for t, dz in sec])
    if not rings:
        return
    m = len(rings[0])
    for i in range(len(rings) - 1):
        sec_m = [sum(p[k] for p in rings[i] + rings[i + 1]) / (2 * m) for k in range(3)]
        for k in range(m if closed else m - 1):
            k2 = (k + 1) % m
            C.out(b, [rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]], mat, sec_m)


def cap(b: A.Builder, rt: Route, s: float, section, mat, toward: float) -> None:
    """the end face of a swept section at s (looking away from s + toward)"""
    pts = [rt.P(s, t, dz) for t, dz in section]
    C.out(b, pts, mat, rt.P(s + toward, 0.0, -0.5))


# ------------------------------------------------------------------------------------------------ cross-sections
def nj_profile(t0: float, outward: float, h: float = 0.81) -> list[tuple[float, float]]:
    """a New Jersey barrier standing at t0, its road face toward -outward: (t, dz) from the road face's toe over the top
    to the back"""
    o = outward
    return [(t0, 0.0), (t0, 0.075), (t0 + o * 0.175, 0.33), (t0 + o * 0.45 - o * 0.3, h), (t0 + o * 0.45, h), (t0 + o * 0.6, 0.0)]


def f_profile(t0: float, outward: float, h: float = 1.1) -> list[tuple[float, float]]:
    """an F-shape parapet at a deck's edge: its road face at t0, the back flush with the deck's edge 0.5 m out"""
    o = outward
    return [(t0, 0.0), (t0, 0.075), (t0 + o * 0.12, 0.33), (t0 + o * 0.22, h), (t0 + o * 0.5, h), (t0 + o * 0.5, -0.05)]


def deck_section(hl: float, hr: float, depth: float, wing: float, edge: float = 0.35) -> list[tuple[float, float]]:
    """a slab with sloped wings, closed, under the road: hl, hr its half widths to the left and right (to the edges)"""
    return [(hl, -0.03), (hl, -edge), (hl - wing, -depth), (-hr + wing, -depth), (-hr, -edge), (-hr, -0.03)]


# ------------------------------------------------------------------------------------------------ parts
def deck(b: A.Builder, rt: Route, s0: float, s1: float, out_l: float, out_r: float, depth: float, wing: float,
         side_mat, soffit_mat, step: float = 4.0) -> None:
    """the deck under the road from s0 to s1: its slab's edges and wings (`side_mat`), soffit (`soffit_mat`); out_l,
    out_r how far the deck runs beyond the carriageway's edges (for the parapets)"""
    ss = rt.stations(s0, s1, step)
    if len(ss) < 2:
        return
    sec = lambda s: deck_section(rt.width(s) / 2 + out_l, rt.width(s) / 2 + out_r, depth, wing)
    # the sides and wings (the open section from the left top edge round under to the right) and the soffit apart
    sweep(b, rt, ss, lambda s: sec(s)[:3], side_mat)
    sweep(b, rt, ss, lambda s: sec(s)[3:], side_mat)
    sweep(b, rt, ss, lambda s: sec(s)[2:4], soffit_mat)
    # the strips of slab beside the carriageway (under the parapets)
    for a_, c_ in ((lambda s: rt.width(s) / 2, lambda s: rt.width(s) / 2 + out_l), (lambda s: -rt.width(s) / 2 - out_r, lambda s: -rt.width(s) / 2)):
        sweep(b, rt, ss, lambda s, a_=a_, c_=c_: [(c_(s), -0.03), (a_(s), -0.03)], side_mat)


def parapet(b: A.Builder, rt: Route, s0: float, s1: float, side: int, mat, kind: str = "f", h: float | None = None,
            off: float = 0.0, step: float = 4.0) -> None:
    """a parapet along the carriageway's left (side 1) or right (side -1) edge, `off` metres beyond it"""
    ss = rt.stations(s0, s1, step)
    if len(ss) < 2:
        return
    prof = (lambda t0: f_profile(t0, side, h or 1.1)) if kind == "f" else (lambda t0: nj_profile(t0, side, h or 0.81))
    sweep(b, rt, ss, lambda s: prof(side * (rt.width(s) / 2 + off)), mat)
    for s_, tw in ((ss[0], 1.0), (ss[-1], -1.0)):
        cap(b, rt, s_, prof(side * (rt.width(s_) / 2 + off)), mat, tw)


def solid_wall(b: A.Builder, rt: Route, s0: float, s1: float, side: int, mat, off: float, thick: float = 0.4,
               h_over: float = 1.05, step: float = 4.0) -> None:
    """a plain upright wall along an edge (the low version's parapet, the collision's): `h_over` over the road"""
    ss = rt.stations(s0, s1, step)
    if len(ss) < 2:
        return
    sec = lambda s: [(side * (rt.width(s) / 2 + off), 0.0), (side * (rt.width(s) / 2 + off), h_over),
                     (side * (rt.width(s) / 2 + off + thick), h_over), (side * (rt.width(s) / 2 + off + thick), -0.4)]
    sweep(b, rt, ss, sec, mat)


def fill_walls(b: A.Builder, rt: Route, s0: float, s1: float, out_l: float, out_r: float, mat, step: float = 4.0) -> None:
    """walled fill under a low stretch: the retaining walls from below the ground up to the deck's edges, each facing
    out from the road"""
    ss = rt.stations(s0, s1, step)
    if len(ss) < 2:
        return
    for side, o in ((1, out_l), (-1, out_r)):
        t_of = lambda s, side=side, o=o: side * (rt.width(s) / 2 + o)
        for a, c in zip(ss, ss[1:]):
            lo_a, lo_c = rt.P(a, t_of(a), z=rt.ground(a) - 0.4), rt.P(c, t_of(c), z=rt.ground(c) - 0.4)
            hi_a, hi_c = rt.P(a, t_of(a), -0.03), rt.P(c, t_of(c), -0.03)
            C.out(b, [lo_a, lo_c, hi_c, hi_a], mat, rt.P((a + c) / 2, 0.0, -1.0))


def bent(b: A.Builder, rt: Route, s: float, cols: list[float], col_r: float, cap_len: float, cap_w: float, cap_d: float,
         under: float, col_mat, cap_mat, flare: float = 0.6, segs: int = 12) -> None:
    """a bent at s: round columns at the offsets `cols` from the ground to under a flared cap (an upside-down truncated
    pyramid, its top `cap_len` across the route and `cap_w` along it, `flare` narrower at its foot) under the deck,
    whose soffit is `under` metres under the road"""
    z_top = rt.road(s) - under
    z_cap0 = z_top - cap_d
    z_g = rt.ground(s) - 0.3
    tx, ty = rt.tan(s)
    nx, ny = -ty, tx
    cx, cy, _ = rt.P(s, sum(cols) / len(cols))
    # the cap: four sloped faces, a top and a bottom
    def corner(u, v, z):
        return (cx + nx * u + tx * v, cy + ny * u + ty * v, z)
    top = [corner(-cap_len / 2, -cap_w / 2, z_top), corner(cap_len / 2, -cap_w / 2, z_top), corner(cap_len / 2, cap_w / 2, z_top),
           corner(-cap_len / 2, cap_w / 2, z_top)]
    # (across the deck the foot narrows less: a wide flare along the cap would otherwise cross its faces)
    bl, bw = cap_len / 2 - flare, max(cap_w * 0.3, cap_w / 2 - flare * 0.4)
    bot = [corner(-bl, -bw, z_cap0), corner(bl, -bw, z_cap0), corner(bl, bw, z_cap0), corner(-bl, bw, z_cap0)]
    mid = (cx, cy, (z_top + z_cap0) / 2)
    for k in range(4):
        C.out(b, [bot[k], bot[(k + 1) % 4], top[(k + 1) % 4], top[k]], cap_mat, mid)
    C.up(b, bot, cap_mat, down=True)
    # the columns
    for c in cols:
        px, py, _ = rt.P(s, c)
        ring = [(px + col_r * math.cos(2 * math.pi * k / segs), py + col_r * math.sin(2 * math.pi * k / segs)) for k in range(segs)]
        for k in range(segs):
            a, d = ring[k], ring[(k + 1) % segs]
            C.out(b, [(a[0], a[1], z_g), (d[0], d[1], z_g), (d[0], d[1], z_cap0 + 0.05), (a[0], a[1], z_cap0 + 0.05)], col_mat, (px, py, z_g))


def clear_of(roads: list[dict], x: float, y: float, r: float) -> bool:
    """whether (x, y) stands at least r beyond every ground road's edge (the routes file's `roads`)"""
    for rd in roads:
        if rd.get("up"):
            continue
        line = rd["line"]
        for (ax, ay), (cx, cy) in zip(line, line[1:]):
            dx, dy = cx - ax, cy - ay
            l2 = dx * dx + dy * dy or 1e-9
            t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / l2))
            if math.hypot(ax + dx * t - x, ay + dy * t - y) < rd["hw"] + r:
                return False
    return True


def bent_stations(rt: Route, s0: float, s1: float, span: float, roads: list[dict], cols: list[float], col_r: float,
                  min_up: float = 4.5, nudge: float = 8.0) -> list[float]:
    """where the bents go between s0 and s1: every `span` metres where the deck is `min_up` up, each moved up to
    `nudge` metres along the route to stand clear of the roads below (none if no place is clear)"""
    out = []
    s = s0 + span / 2
    while s < s1 - span / 4:
        best = None
        for d in sorted(np.arange(-nudge, nudge + 0.01, 1.0), key=abs):
            q = s + d
            if q < s0 or q > s1 or rt.up(q) < min_up:
                continue
            if all(clear_of(roads, *rt.P(q, c)[:2], col_r + 0.6) for c in cols):
                best = q
                break
        if best is not None:
            out.append(best)
        s += span
    return out


def lamps(placements: list, tmpl, rt: Route, s0: float, s1: float, side: int, every: float, off: float, rot0: float = 0.0) -> None:
    """lamp posts along an edge every `every` metres (placements for A.instances), arms reaching over the road"""
    for s in rt.stations(s0 + every / 2, s1 - every / 2, every):
        x, y, z = rt.P(s, side * (rt.width(s) / 2 + off), 1.1)
        tx, ty = rt.tan(s)
        ang = math.atan2(ty, tx) + (-math.pi / 2 if side > 0 else math.pi / 2) + rot0
        placements.append((tmpl, (x, y, z), ang, (1.0, 1.0, 1.0)))
