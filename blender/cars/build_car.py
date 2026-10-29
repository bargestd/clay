"""Kobina's cars rebuilt in Blender by measure (21 Oct 2026, Kobina: "designed panels with crisp lines and real parts
(hinged doors, bonnet, boot, glass, lamps, grille, proper wheels), sized from each reference").

    cd pipeline && uv run python ../tools/models/carref.py <id>          # the reference and its landmarks
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/cars/build_car.py -- <id> [--level=0] [--render]

The converted model is only measured (rays cast at it, and tools/models/carref.py's landmarks: wheels, the side
windows' outlines, the screens, the lamps, the grille, the mirror); everything here is built new from the numbers:

- the shoulder ring: the line round the car where its sides turn into its top (the belt line under the side windows,
  the edges of the bonnet and the boot, the top of the nose and of the tail), measured all round and smoothed;
- the lower body: columns down from the ring all round the car (sides, corners, nose and tail), each measured by
  level rays from outside, down to the sill or the bumper's foot, or to the wheel arch, a circle about the axle, so
  the arches are exact;
- the top: from each column's ring point over the top to the car's middle (radial rays in that section), its rows
  laid by the car's own lines: the side window's top edge (or where the window runs under the A or C pillar),
  the pillar's inner edge, the middle; so each window, each screen, the pillars, the roof, the bonnet and the boot
  are whole sets of faces with straight, crisp edges, and nothing is cut;
- the left half is built and mirrored.
Parts are made from those faces: the glass (set back and sealed with black rubber), the doors, the bonnet and the boot
(objects of their own, their origins on their hinges, with a few millimetres of gap), and the wheels, lamps, grille,
mirrors, handles and plates (modelled here, placed by the measurements).

Axes (Blender): +X forward, +Y the car's left, +Z up; on the ground, its footprint centred.
Writes models/fit/<id>/<id>.blend, built.npz (tools/models/fitcheck.py) and with --render side.jpg (the reference
and the build side by side).
"""
from __future__ import annotations

import sys
from math import atan2, cos, pi, radians, sin, sqrt
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mathutils.geometry import delaunay_2d_cdt  # noqa: E402

from carlib import (FIT, GLASS, HEAD, METAL, MIRROR, PAINT, PLASTIC, RUBBER, SHOW, TAIL, TRIM, Ref, arc, at, clear_scene,  # noqa: E402
                    colour, median_filter, ref_object, render, smooth, write_npz)

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name: str, default=None):
    for a in ARGS:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
        if a == f"--{name}":
            return True
    return default


#: per level: the ring's spacing (m), rows of the lower body, rows of the top's bands (ring to the window's top edge,
#: that edge to the pillar's inner edge, that to the middle), sides of a wheel
LEVELS = {0: {"spacing": 0.085, "fence": 8, "bands": (5, 2, 8), "wheel": 40},
          1: {"spacing": 0.26, "fence": 3, "bands": (2, 1, 3), "wheel": 14}}
#: regions of the body's faces (a face attribute): which object each ends up in
R_BODY, R_GLASS, R_BONNET, R_BOOT, R_DOOR_F, R_DOOR_R, R_UNDER = 0, 1, 2, 3, 4, 5, 6


# ================================================================================================ measuring
class Measure:
    """the numbers the car is built from"""

    def __init__(self, ref: Ref, cfg: dict):
        self.ref, self.cfg = ref, cfg
        lm = ref.lm
        wh = lm["wheels"]
        self.r, self.axles = wh["r"], wh["axles"]
        self.track, self.tyre_in, self.tyre_out = wh["track"], wh["inner"], wh["outer"]
        self.arches = [(xa, self.arch_radius(xa)) for xa in self.axles]
        ws, rs = lm.get("windscreen"), lm.get("rear_screen")
        # the screens' ends along the car: the windscreen's foot (the cowl) and top; the rear screen's foot (the boot's
        # front edge) and top
        self.cowl, self.ws_top = (ws["x"][1], ws["x"][0]) if ws else (None, None)
        self.deck, self.rs_top = (rs["x"][0], rs["x"][1]) if rs else (None, None)
        # side windows from the back to the front, and their ends along the car; between two of them a pillar at
        # least 7 cm wide (the reference's panes overlap where the pillar is a strip of black over them)
        self.wins = ref.windows
        self.win_x = [[float(w[:, 0].min()), float(w[:, 0].max())] for w in self.wins]
        self.pillars = []
        for a, b in zip(self.win_x[:-1], self.win_x[1:]):
            if b[0] - a[1] < 0.07:
                c = 0.5 * (a[1] + b[0])
                a[1], b[0] = c - 0.035, c + 0.035
            self.pillars.append((a[1], b[0]))

    def window_span(self, x: float, bottom: bool):
        """the side windows' lowest (or highest) edge at x and which window, within the windows' ends; None at a pillar
        or where there is no window"""
        k = next((i for i, (a, b) in enumerate(self.win_x) if a <= x <= b), None)
        if k is None:
            return None
        poly = self.wins[k]
        zs = []
        n = len(poly)
        for j in range(n):
            (x0, z0), (x1, z1) = poly[j], poly[(j + 1) % n]
            if (x0 - x) * (x1 - x) <= 0 and x0 != x1:
                zs.append(z0 + (z1 - z0) * (x - x0) / (x1 - x0))
        if not zs:
            return None
        return (min(zs) if bottom else max(zs), k)

    def arch_radius(self, xa: float) -> float:
        """the arch's radius: from the axle up to the fender's lip, just inside the flank"""
        hs = []
        for dy in (0.02, 0.05, 0.08):
            h = self.ref.hit((xa, self.ref.flank - dy, self.r), (0, 0, 1), 1.0)
            if h is not None:
                hs.append(h.z - self.r)
        R = float(np.median(hs)) if hs else self.r + 0.06
        return float(np.clip(R, self.r + 0.02, self.r + 0.12))

    def in_arch(self, x: float):
        for xa, R in self.arches:
            if abs(x - xa) < R:
                return xa, R
        return None

    # ---- the shoulder ring
    def ring(self):
        """the ring's left half from the tail's middle to the nose's middle: points (x, y, z), their outward plan
        normals, and which are on the side (the doors' and windows' columns)"""
        ref, H = self.ref, self.ref.H
        xm = 0.5 * (ref.front + ref.rear)
        # 1. the plan outline: the outermost of level rays at a few heights, radially from the middle
        phis = np.linspace(pi, 0.0, 721)                         # from straight back to straight ahead
        heights = np.linspace(0.5 * H, 0.75 * H, 7)
        rad = np.full(len(phis), np.nan)
        for k, ph in enumerate(phis):
            d = Vector((cos(ph), sin(ph), 0.0))
            best = 0.0
            for z in heights:
                h = ref.hit(Vector((xm, 0, z)) + d * 8.0, -d, 9.0)
                if h is not None:
                    best = max(best, (Vector((h.x, h.y, 0)) - Vector((xm, 0, 0))).length)
            rad[k] = best if best > 0 else np.nan
        ok = ~np.isnan(rad)
        rad = np.interp(np.arange(len(rad)), np.nonzero(ok)[0], rad[ok])
        rad = smooth(median_filter(rad, 12), 4.0)
        plan = np.stack([xm + rad * np.cos(phis), rad * np.sin(phis)], 1)
        plan[0, 1] = plan[-1, 1] = 0.0
        # 2. dense and even along its length
        plan = self._even(plan, 0.02)
        n = self._normals(plan)
        # 3. its height: the side windows' foot where there are windows beside it, elsewhere where the surface turns
        # from upright to lying (45 degrees) in the upright plane across the outline
        zr = np.zeros(len(plan))
        for k, (p, nn) in enumerate(zip(plan, n)):
            span = self.window_span(float(p[0]), True) if nn[1] > 0.85 else None
            zr[k] = span[0] if span else self.turn_height(p, nn)
        zr = smooth(median_filter(zr, 3), 2.0)
        # 4. the ring on the surface: level rays across the outline at that height
        pts = np.zeros((len(plan), 3))
        for k, (p, nn, z) in enumerate(zip(plan, n, zr)):
            o = Vector((p[0] + nn[0] * 0.6, p[1] + nn[1] * 0.6, z))
            h = ref.hit(o, Vector((-nn[0], -nn[1], 0.0)), 1.2)
            pts[k] = (h.x, h.y, z) if h is not None else (p[0], p[1], z)
        pts[:, :2] = smooth(median_filter(pts[:, :2], 3), 1.5)
        pts[0, 1] = pts[-1, 1] = 0.0
        # 5. the columns: even along it, with the car's own lines among them (the arches' ends, the windows' corners,
        # the screens' ends)
        return self._columns(pts)

    def turn_height(self, p, nn) -> float:
        """the height at which the outline in the upright plane across (p, along nn) leans more than 45 degrees inwards,
        above its widest point"""
        ref, H = self.ref, self.ref.H
        c = Vector((p[0] - nn[0] * 0.7, p[1] - nn[1] * 0.7, 0.42 * H))
        u = Vector((nn[0], nn[1], 0.0))
        out = []
        for th in np.linspace(radians(-25), radians(88), 160):
            d = u * cos(th) + Vector((0, 0, 1)) * sin(th)
            h = ref.hit(c + d * 3.0, -d, 3.2)
            if h is not None:
                out.append(((h - c).dot(u), h.z))
        if len(out) < 6:
            return 0.62 * H
        o = np.array(out)
        o[:, 0] = smooth(median_filter(o[:, 0], 3), 1.0)
        i_w = int(np.argmax(o[:, 0]))
        for k in range(i_w + 2, len(o) - 2):
            ds, dz = o[k + 2, 0] - o[k - 2, 0], o[k + 2, 1] - o[k - 2, 1]
            if -ds > abs(dz):
                return float(o[k, 1])
        return float(o[-1, 1])

    @staticmethod
    def _even(pts: np.ndarray, step: float) -> np.ndarray:
        s = arc(pts)
        m = max(2, int(round(s[-1] / step)) + 1)
        return np.array([at(pts, s, t) for t in np.linspace(0, s[-1], m)])

    @staticmethod
    def _normals(pts: np.ndarray) -> np.ndarray:
        t = np.gradient(pts[:, :2], axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        return np.stack([-t[:, 1], t[:, 0]], 1)               # left of the way from the tail to the nose: outwards

    def _columns(self, pts: np.ndarray):
        sp = self.cfg["spacing"]
        s = arc(pts[:, :2])
        n2 = self._normals(pts)
        side = n2[:, 1] > 0.9
        want = []
        for xa, R in self.arches:
            want += [xa - R, xa + R]
        for x0, x1 in self.win_x:
            want += [x0, x1]
        for v in (self.cowl, self.ws_top, self.deck, self.rs_top):
            if v is not None:
                want.append(v)
        # the arc positions of those x's on the side
        fixed = []
        si = np.nonzero(side)[0]
        for x in want:
            if not len(si):
                break
            k = si[np.argmin(np.abs(pts[si, 0] - x))]
            if abs(pts[k, 0] - x) < 0.05:
                fixed.append(float(s[k] + (x - pts[k, 0])))
        fixed = sorted(set(round(f, 4) for f in fixed))
        # even spacing between the fixed ones (and the ends)
        knots = [0.0] + [f for f in fixed if 0.05 < f < s[-1] - 0.05] + [float(s[-1])]
        ss = []
        for a, b in zip(knots[:-1], knots[1:]):
            m = max(1, int(round((b - a) / sp)))
            ss += list(np.linspace(a, b, m + 1)[:-1])
        ss.append(float(s[-1]))
        cols = np.array([at(pts, s, t) for t in ss])
        cols[0, 1] = cols[-1, 1] = 0.0
        nn = self._normals(cols)
        nn[0], nn[-1] = (-1.0, 0.0), (1.0, 0.0)
        side = nn[:, 1] > 0.85
        return cols, nn, side

    # ---- the lower body
    def depth(self, p, q, z: float):
        """how far in from the ring's plan point the surface is at height z, along the column's plan normal: the
        second outermost of five level rays a centimetre and a half apart (a grille's opening, a lamp's recess or a
        panel gap is not a dent); None where they find nothing near"""
        u = Vector((q[0], q[1], 0.0))
        t = Vector((-q[1], q[0], 0.0))
        ds = []
        for dt, dz in ((0, 0), (0.015, 0), (-0.015, 0), (0, 0.015), (0, -0.015)):
            o = Vector((p[0], p[1], z)) + t * dt + Vector((0, 0, dz)) + u * 0.6
            h = self.ref.hit(o, -u, 1.2)
            if h is not None:
                d = (Vector((p[0], p[1], h.z)) - h).dot(u)
                if abs(d) < 0.3:
                    ds.append(d)
        if len(ds) < 2:
            return None
        return sorted(ds)[1]

    def foot(self, p, nn) -> float:
        """the lowest height at which the body is near the ring's face here (the sill's or the bumper's foot)"""
        for z in np.arange(0.06, p[2], 0.02):
            o = Vector((p[0] + nn[0] * 0.6, p[1] + nn[1] * 0.6, z))
            h = self.ref.hit(o, Vector((-nn[0], -nn[1], 0.0)), 1.2)
            if h is not None and (Vector((p[0], p[1], 0)) - Vector((h.x, h.y, 0))).dot(Vector((nn[0], nn[1], 0))) < 0.15:
                return float(z)
        return float(p[2]) - 0.3

    def fence(self, cols, nn, side):
        """per column, the lower body's points from its foot (or its arch) up to the ring"""
        ref, nf = self.ref, self.cfg["fence"]
        nc = len(cols)
        feet = np.array([self.foot(p, q) for p, q in zip(cols, nn)])
        arch = np.zeros(nc, bool)
        for c in range(nc):
            a = self.in_arch(cols[c, 0]) if side[c] else None
            if a:
                xa, R = a
                feet[c] = self.r + sqrt(max(R * R - (cols[c, 0] - xa) ** 2, 0.0))
                arch[c] = True
        # (the feet away from the arches smoothed along the car)
        fs = smooth(median_filter(feet, 2), 1.5)
        feet = np.where(arch, feet, fs)
        G = np.zeros((nc, nf + 1, 3))
        for c in range(nc):
            p, q = cols[c], nn[c]
            for k in range(nf + 1):
                t = k / nf
                t = 0.5 - 0.5 * cos(pi * t)                     # closer together at the foot and at the ring
                z = feet[c] + (p[2] - feet[c]) * t
                if k == nf:
                    G[c, k] = p
                    continue
                d = self.depth(p, q, z)
                G[c, k] = (p[0] - q[0] * d, p[1] - q[1] * d, z) if d is not None else (p[0], p[1], z)
        # smoothed across the columns and up them, more round the nose and the tail (the ring and the arches' edges
        # stay where they are)
        Gs = smooth(smooth(G, 0.8, 0), 0.6, 1)
        Ge = smooth(smooth(G, 1.8, 0), 1.0, 1)
        ends = np.abs(nn[:, 0]) > 0.45
        Gs[ends] = Ge[ends]
        Gs[:, nf] = G[:, nf]
        Gs[arch, 0] = G[arch, 0]
        Gs[:, :, 2] = G[:, :, 2]
        Gs[0, :, 1] = Gs[-1, :, 1] = 0.0
        return Gs, feet, arch

    # ---- the top
    def top(self, cols, side):
        """per column, the top's points from the ring point over to the car's middle, in three bands: to the side
        window's top edge (where the column has a window beside it; elsewhere 10 cm in), to the pillar's inner edge, to
        the middle; and per column which window it has (-1 none)"""
        ref = self.ref
        b0, b1, b2 = self.cfg["bands"]
        R = b0 + b1 + b2 + 1
        nc = len(cols)
        T = np.zeros((nc, R, 3))
        win = np.full(nc, -1)
        for c in range(nc):
            x, y0, z0 = cols[c]
            if y0 < 0.03:
                T[c] = cols[c]
                T[c, :, 1] = np.linspace(y0, 0.0, R)
                continue
            greenhouse = side[c] and self.cowl is not None and self.deck is not None and self.deck - 0.02 <= x <= self.cowl + 0.02
            prof = [(y0, z0)]
            if greenhouse:
                # beside the cabin the top rises steeply (the side glass): rays fanning in the section from below it
                zc = z0 - 0.3
                th0 = atan2(z0 - zc, y0)
                for th in np.linspace(th0 + 0.01, pi / 2, 140):
                    d = Vector((0.0, cos(th), sin(th)))
                    h = ref.hit(Vector((x, 0, zc)) + d * 3.0, -d, 3.2)
                    if h is not None and h.y >= -0.01:
                        prof.append((h.y, h.z))
                prof.append((0.0, prof[-1][1]))
                P = np.array(prof)
                cc = np.array([0.0, zc])
                dv = P[1:-1] - cc
                rr = np.linalg.norm(dv, axis=1)
                if len(rr) > 6:
                    # (the distance from the section's middle median-filtered and smoothed: a gap or a badge is no dent)
                    rr = smooth(median_filter(rr, 3), 1.2)
                    P[1:-1] = cc + dv / np.linalg.norm(dv, axis=1, keepdims=True) * rr[:, None]
            else:
                # the bonnet, the boot and the ends lie low: straight down from above, across to the middle
                for yy in np.linspace(y0 - 0.01, 0.0, 60):
                    zs = []
                    for dx in (-0.012, 0.0, 0.012):
                        h = ref.hit((x + dx, yy, ref.H + 1.0), (0, 0, -1), ref.H + 2.0)
                        if h is not None:
                            zs.append(h.z)
                    if zs:
                        prof.append((yy, max(zs)))
                P = np.array(prof)
                if len(P) > 6:
                    P[1:, 1] = smooth(median_filter(P[1:, 1], 2), 1.2)
            s = arc(P)
            span = self.window_span(x, False) if side[c] else None
            if span and span[0] > z0 + 0.04:
                win[c] = span[1]
                k = int(np.argmax(P[:, 1] >= span[0])) if (P[:, 1] >= span[0]).any() else len(P) - 1
                s_rail = float(s[max(k, 1)])
                s_in = min(s_rail + 0.07, s_rail + 0.4 * (s[-1] - s_rail))
            else:
                s_rail = min(0.10, 0.25 * s[-1])
                s_in = s_rail + min(0.06, 0.2 * (s[-1] - s_rail))
            row = []
            for a, b, m in ((0.0, s_rail, b0), (s_rail, s_in, b1), (s_in, s[-1], b2)):
                row += [at(P, s, a + (b - a) * j / m) for j in range(m)]
            row.append(P[-1])
            T[c, :, 0] = x
            T[c, :, 1:] = np.array(row)
        # smoothed along the car, row by row (the ring row and the rows on the window's edges stay)
        Ts = smooth(T, 0.7, 0)
        keep = [0, b0, b0 + b1]
        for k in keep:
            Ts[:, k] = T[:, k]
        Ts[:, :, 0] = T[:, :, 0]
        Ts[:, R - 1, 1] = 0.0
        return Ts, win


# ================================================================================================ the body
class Mesh:
    """a growing mesh: vertices, faces with a part and a region each"""

    def __init__(self):
        self.v, self.f, self.part, self.region = [], [], [], []

    def add(self, p) -> int:
        self.v.append((float(p[0]), float(p[1]), float(p[2])))
        return len(self.v) - 1

    def face(self, idx, part: int, region: int = R_BODY) -> None:
        idx = [i for k, i in enumerate(idx) if i != idx[k - 1]]  # (a quad whose two corners are one is a triangle)
        if len(idx) >= 3 and len(set(idx)) == len(idx):
            self.f.append(tuple(idx))
            self.part.append(part)
            self.region.append(region)

    def object(self, name: str):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.validate(clean_customdata=False)
        a = me.attributes.new("part", "INT", "FACE")
        a.data.foreach_set("value", np.array(self.part, np.int32))
        b = me.attributes.new("region", "INT", "FACE")
        b.data.foreach_set("value", np.array(self.region, np.int32))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def body(m: Measure, cols, nn, side, F, feet, arch, T, win, role: str):
    """the left half's faces from the measured grids"""
    out = Mesh()
    nc, nf1, R = len(cols), F.shape[1], T.shape[1]
    b0, b1, b2 = m.cfg["bands"]
    fi = [[out.add(F[c, k]) for k in range(nf1)] for c in range(nc)]
    # the top's first row is the fence's last (the ring)
    ti = [[fi[c][nf1 - 1]] + [out.add(T[c, k]) for k in range(1, R)] for c in range(nc)]
    xs = cols[:, 0]

    def door_of(x0, x1):
        """which door a stretch of the side belongs to (the doors run between the windows' outer corners)"""
        xm = 0.5 * (x0 + x1)
        ws = sorted(m.win_x)
        if not ws:
            return R_BODY
        front = ws[-1]
        if front[0] - 0.01 <= xm <= front[1] + 0.01:
            return R_DOOR_F
        if len(ws) >= 2:
            rear = ws[-2]
            lo = rear[0]
            # (behind a fixed quarter window the rear door stops at the window's divider; it never runs over the arch)
            for xa, Rr in m.arches:
                if xa < rear[0] + 0.3:
                    lo = max(lo, xa + Rr + 0.03)
            if lo <= xm <= rear[1] + 0.01:
                return R_DOOR_R
        return R_BODY

    for c in range(nc - 1):
        x0, x1 = xs[c], xs[c + 1]
        sd = side[c] and side[c + 1]
        door = door_of(x0, x1) if sd else R_BODY
        # the lower body
        for k in range(nf1 - 1):
            out.face((fi[c][k], fi[c][k + 1], fi[c + 1][k + 1], fi[c + 1][k]), PAINT, door)
        # the top
        for k in range(R - 1):
            band = 0 if k < b0 else 1 if k < b0 + b1 else 2
            part, region = PAINT, R_BODY
            xm = 0.5 * (x0 + x1)
            if band == 0 and sd and win[c] >= 0 and win[c + 1] >= 0 and win[c] == win[c + 1]:
                part, region = GLASS, door if door != R_BODY else R_GLASS
            elif band == 0 and sd and any(a - 0.005 <= xm <= b + 0.005 for a, b in m.pillars):
                part = PLASTIC                                    # the pillar between the side windows: black
            elif band == 0 and sd and door != R_BODY:
                region = door
            elif band == 2 and m.cowl is not None and m.ws_top - 0.01 <= xm <= m.cowl + 0.01:
                part, region = GLASS, R_GLASS
            elif band == 2 and m.deck is not None and m.deck - 0.01 <= xm <= m.rs_top + 0.01:
                part, region = GLASS, R_GLASS
            if region == R_BODY and part == PAINT:
                if m.cowl is not None and xm > m.cowl + 0.01:
                    region = R_BONNET
                elif m.deck is not None and xm < m.deck - 0.01 and role == "sedan":
                    region = R_BOOT
            out.face((ti[c][k], ti[c][k + 1], ti[c + 1][k + 1], ti[c + 1][k]), part, region)
    # under the car: from the lower body's foot across to the middle, and the arches' liners
    for c in range(nc - 1):
        a, b = fi[c][0], fi[c + 1][0]
        pa, pb = F[c, 0], F[c + 1, 0]
        za, zb = (min(pa[2], 0.22) if not arch[c] else pa[2]), (min(pb[2], 0.22) if not arch[c + 1] else pb[2])
        ma = out.add((pa[0], 0.0, za)) if True else None
        mb = out.add((pb[0], 0.0, zb))
        out.face((a, b, mb, ma), PLASTIC, R_UNDER)
    return out


def finish(ob) -> None:
    """mirror the left half onto the right (the middle welded), normals out, smooth shading split at creases"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.mirror(bm, geom=geom, axis="Y", merge_dist=1e-4)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True


def split_regions(ob, gap: float = 0.0025):
    """the body's opening parts as objects of their own (doors, bonnet, boot), each a few millimetres smaller at its
    edges (the panel gap), its origin on its hinge; the glass set back into its openings with a rubber seal"""
    me = ob.data
    reg = np.zeros(len(me.polygons), np.int32)
    me.attributes["region"].data.foreach_get("value", reg)
    out = {}
    for region, name in ((R_DOOR_F, "door_front"), (R_DOOR_R, "door_rear"), (R_BONNET, "bonnet"), (R_BOOT, "boot")):
        for sgn, side in ((1, "left"), (-1, "right")) if region in (R_DOOR_F, R_DOOR_R) else ((0, ""),):
            sel = [p.index for p in me.polygons if reg[p.index] == region and (sgn == 0 or (p.center.y * sgn) > 0)]
            if not sel:
                continue
            nm = f"{name}_{side}" if side else name
            part_ob = separate(ob, sel, nm)
            shrink_edges(part_ob, gap)
            out[nm] = part_ob
            me = ob.data
            reg = np.zeros(len(me.polygons), np.int32)
            me.attributes["region"].data.foreach_get("value", reg)
    return out


def separate(ob, faces: list[int], name: str):
    """faces of an object moved to a new object"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    sel = set(faces)
    keep_bm = bm.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in sel], context="FACES")
    keep_bm.faces.ensure_lookup_table()
    bmesh.ops.delete(keep_bm, geom=[f for f in keep_bm.faces if f.index in sel], context="FACES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    keep_bm.to_mesh(ob.data)
    keep_bm.free()
    new = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(new)
    for p in me.polygons:
        p.use_smooth = True
    return new


def shrink_edges(ob, d: float) -> None:
    """the open edge of a panel pulled in along the surface by d (a panel gap)"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    moves = {}
    for v in bm.verts:
        if not v.is_boundary:
            continue
        inward = Vector()
        for e in v.link_edges:
            o = e.other_vert(v)
            if not o.is_boundary:
                inward += (o.co - v.co)
        if inward.length > 1e-9:
            moves[v] = inward.normalized() * d
    for v, mv in moves.items():
        v.co += mv
    bm.to_mesh(ob.data)
    bm.free()


def hinge(ob, origin: Vector, axis: Vector, angle: float) -> None:
    """the object's origin moved onto its hinge (its mesh stays where it is), and how it opens"""
    me = ob.data
    me.transform(Matrix.Translation(-origin))
    ob.location = origin
    ob["hinge_axis"] = list(axis.normalized())
    ob["open_degrees"] = angle


def set_glass(ob, depth: float = 0.008):
    """the glass faces set back into their openings by `depth`, joined to the opening's edge by black rubber"""
    me = ob.data
    part = np.zeros(len(me.polygons), np.int32)
    me.attributes["part"].data.foreach_get("value", part)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    pl = bm.faces.layers.int.get("part")
    rl = bm.faces.layers.int.get("region")
    glass = [f for f in bm.faces if f[pl] == GLASS]
    if not glass:
        bm.free()
        return
    edges = {e for f in glass for e in f.edges if any(g[pl] != GLASS for g in e.link_faces)}
    res = bmesh.ops.split_edges(bm, edges=list(edges))
    # the glass's own vertices: those used only by glass faces
    gv = {v for f in glass for v in f.verts}
    gv = {v for v in gv if all(f[pl] == GLASS for f in v.link_faces)}
    for v in gv:
        v.co -= v.normal * depth
    # the seal: each boundary edge of the glass bridged to the opening's edge at the same place
    bm.verts.ensure_lookup_table()
    kd = {}
    for v in bm.verts:
        if v not in gv and v.is_boundary:
            kd.setdefault((round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)), v)
    for f in glass:
        for e in f.edges:
            if not e.is_boundary:
                continue
            a, b = e.verts
            pa = a.co + a.normal * depth
            pb = b.co + b.normal * depth
            oa = kd.get((round(pa.x, 4), round(pa.y, 4), round(pa.z, 4)))
            ob_ = kd.get((round(pb.x, 4), round(pb.y, 4), round(pb.z, 4)))
            if oa is None or ob_ is None or oa is ob_:
                continue
            try:
                nf = bm.faces.new((oa, ob_, b, a))
            except ValueError:
                continue
            nf[pl] = RUBBER
            nf[rl] = f[rl]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    del res


# ================================================================================================ parts
def lathe(prof, n: int, axis_y: bool = True):
    """rings of a profile [(radius, across)] round the Y axis (a wheel's axle), as vertices and quads"""
    vs, fs = [], []
    for k in range(n):
        a = 2 * pi * k / n
        for (r, w) in prof:
            vs.append((r * cos(a), w, r * sin(a)))
    m = len(prof)
    for k in range(n):
        k2 = (k + 1) % n
        for j in range(m - 1):
            fs.append((k * m + j, k * m + j + 1, k2 * m + j + 1, k2 * m + j))
    return vs, fs


def wheel(name: str, m: Measure, sides: int, outward: float, rim_col):
    """a wheel: the tyre (tread, rounded shoulders, sidewalls with a little bulge), the rim (a barrel and a face of
    five twin spokes), the hub and a brake disc; its origin the hub, facing out along +Y (turned for the right side)"""
    r = m.r
    w = max(0.16, m.tyre_out - m.tyre_in)
    rr = r * 0.66                                                # the rim's radius (a 17-inch wheel on a 0.32 m tyre)
    hw = w / 2
    tyre = [(rr, -hw * 0.82), (rr + 0.012, -hw * 0.9), (r * 0.9, -hw * 1.0), (r - 0.012, -hw * 0.94), (r, -hw * 0.72), (r, hw * 0.72),
            (r - 0.012, hw * 0.94), (r * 0.9, hw * 1.0), (rr + 0.012, hw * 0.9), (rr, hw * 0.82)]
    out = Mesh()
    vs, fs = lathe(tyre, sides)
    base = len(out.v)
    for p in vs:
        out.add(p)
    for f in fs:
        out.face(tuple(base + i for i in f), RUBBER)
    # the rim's barrel (dark inside) and lip
    barrel = [(rr, hw * 0.82), (rr - 0.008, hw * 0.78), (rr - 0.01, -hw * 0.7), (rr * 0.5, -hw * 0.7)]
    vs, fs = lathe(barrel, sides)
    base = len(out.v)
    for p in vs:
        out.add(p)
    for f in fs:
        out.face(tuple(base + i for i in f), PLASTIC)
    # the face: a shallow dish, and five twin spokes over it
    face_y = hw * 0.74
    dish = [(rr - 0.01, face_y), (rr * 0.82, face_y - 0.03), (rr * 0.3, face_y - 0.03), (0.0, face_y - 0.03)]
    vs, fs = lathe(dish, sides)
    base = len(out.v)
    for p in vs:
        out.add(p)
    for f in fs:
        out.face(tuple(base + i for i in f), PLASTIC)
    nsp = 5
    for s in range(nsp):
        for twin in (-0.11, 0.11):
            a = 2 * pi * s / nsp + twin
            ca, sa = cos(a), sin(a)
            t = (-sa, ca)
            pts = []
            for (rad, half, yy) in ((0.055, 0.016, face_y + 0.004), (rr - 0.012, 0.022, face_y - 0.005)):
                for sgn in (-1, 1):
                    pts.append((ca * rad + t[0] * half * sgn, yy, sa * rad + t[1] * half * sgn))
            # a spoke: its face and its two sides
            i = [out.add(p) for p in pts]
            j = [out.add((p[0], p[1] - 0.025, p[2])) for p in pts]
            out.face((i[0], i[2], i[3], i[1]), METAL)
            out.face((i[1], i[3], j[3], j[1]), METAL)
            out.face((i[0], j[0], j[2], i[2]), METAL)
    # the hub
    hub = [(0.06, face_y + 0.006), (0.055, face_y + 0.012), (0.0, face_y + 0.014)]
    vs, fs = lathe(hub, max(10, sides // 3))
    base = len(out.v)
    for p in vs:
        out.add(p)
    for f in fs:
        out.face(tuple(base + i for i in f), METAL)
    # the brake disc behind the spokes
    disc = [(rr * 0.82, face_y - 0.05), (rr * 0.82, face_y - 0.07), (0.0, face_y - 0.07)]
    vs, fs = lathe(disc, max(12, sides // 2))
    base = len(out.v)
    for p in vs:
        out.add(p)
    for f in fs:
        out.face(tuple(base + i for i in f), METAL)
    ob = out.object(name)
    if outward < 0:
        ob.data.transform(Matrix.Scale(-1, 4, (0, 1, 0)))
        ob.data.flip_normals()
    for p in ob.data.polygons:
        p.use_smooth = True
    ob["rim_colour"] = list(rim_col)
    return ob


def overlay(name: str, ref: Ref, outline, view: str, part: int, lift: float = 0.003, border: float = 0.0, border_part: int = PLASTIC,
            spacing: float = 0.03):
    """a flat outline seen from an end of the car (`view` 'front' or 'rear': (y, z) points) laid on the body's
    surface: a lens, a grille, a plate; filled by a constrained triangulation with points inside, each put on the
    surface by a ray along the car and lifted off it; with a dark border round it if asked"""
    q = [tuple(p) for p in outline]
    if len(q) < 3:
        return None
    sgn = 1.0 if view == "front" else -1.0
    far = (ref.front + 2.0) if sgn > 0 else (ref.rear - 2.0)
    ys, zs = [p[0] for p in q], [p[1] for p in q]
    pts = list(q)
    # points inside, on a grid
    from mathutils.geometry import intersect_point_tri_2d  # noqa: F401
    poly = np.array(q)

    def inside(y, z):
        c = False
        n = len(poly)
        for a in range(n):
            (y0, z0), (y1, z1) = poly[a], poly[(a + 1) % n]
            if (z0 > z) != (z1 > z) and y < (y1 - y0) * (z - z0) / (z1 - z0) + y0:
                c = not c
        return c

    for y in np.arange(min(ys) + spacing / 2, max(ys), spacing):
        for z in np.arange(min(zs) + spacing / 2, max(zs), spacing):
            if inside(y, z):
                pts.append((float(y), float(z)))
    edges = [(k, (k + 1) % len(q)) for k in range(len(q))]
    vs, es, fs, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 1, 1e-6)
    out = Mesh()
    idx = []
    for v in vs:
        h, nrm, _ = ref.ray((far, v.x, v.y), (-sgn, 0, 0), 5.0)
        if h is None:
            idx.append(out.add((ref.front if sgn > 0 else ref.rear, v.x, v.y)))
        else:
            idx.append(out.add(h + nrm * lift if nrm.x * sgn > 0 else h + Vector((sgn * lift, 0, 0))))
    for f in fs:
        tri = [idx[i] for i in f]
        out.face(tri if sgn > 0 else tri[::-1], part)
    ob = out.object(name)
    # its winding to face out along the car
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def arch_tub(name: str, m: Measure, xa: float, R: float, y_out: float, sides: int = 20):
    """a wheel well's liner: the arch's circle swept in from the body's side to inside the tyre, and its inner wall,
    so the well is closed and dark"""
    y_in = m.tyre_in - 0.06
    out = Mesh()
    ring_o, ring_i = [], []
    for k in range(sides + 1):
        a = pi * k / sides
        x, z = xa + R * cos(a), m.r + R * sin(a)
        ring_o.append(out.add((x, y_out, z)))
        ring_i.append(out.add((x, y_in, z)))
    for k in range(sides):
        out.face((ring_o[k], ring_o[k + 1], ring_i[k + 1], ring_i[k]), PLASTIC)
    c = out.add((xa, y_in, m.r - 0.05))
    for k in range(sides):
        out.face((ring_i[k], ring_i[k + 1], c), PLASTIC)
    ob = out.object(name)
    return ob


def mirror_copy(ob, name: str):
    new = ob.copy()
    new.data = ob.data.copy()
    new.name = name
    bpy.context.scene.collection.objects.link(new)
    new.data.transform(Matrix.Scale(-1, 4, (0, 1, 0)))
    new.data.flip_normals()
    return new


def box(name: str, lo, hi, part: int, bevel: float = 0.01):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    c = (Vector(lo) + Vector(hi)) / 2
    s = Vector(hi) - Vector(lo)
    for v in bm.verts:
        v.co = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z)) + c
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(s) * 0.45), segments=2, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    a = me.attributes.new("part", "INT", "FACE")
    a.data.foreach_set("value", np.full(len(me.polygons), part, np.int32))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def mirror_part(m: Measure, lm: dict):
    """the left door mirror: a housing from the reference's box, its glass facing back, an arm to the door"""
    if "mirror" not in lm:
        return []
    lo, hi = Vector(lm["mirror"]["min"]), Vector(lm["mirror"]["max"])
    lo.y = max(lo.y, m.ref.flank + 0.01)
    house = box("mirror_left", lo, hi, PAINT, 0.02)
    glass = box("mirror_glass_left", (lo.x - 0.004, lo.y + 0.012, lo.z + 0.012), (lo.x + 0.003, hi.y - 0.012, hi.z - 0.012), MIRROR, 0.004)
    arm = box("mirror_arm_left", (lo.x + 0.02, m.ref.flank - 0.04, lo.z), (hi.x - 0.02, lo.y + 0.01, lo.z + 0.04), PLASTIC, 0.006)
    return [house, glass, arm]


def interior(m: Measure, cols, T):
    """a dark cabin seen through the glass, between the windscreen's foot and the rear screen's: the floor, the dash
    under the windscreen, two front seats, the rear bench and the parcel shelf"""
    if not m.win_x:
        return []
    front = m.cowl - 0.08 if m.cowl else max(b for _, b in m.win_x)
    back = m.deck + 0.08 if m.deck else min(a for a, _ in m.win_x)
    spans = [m.window_span(x, True) for x in np.linspace(back + 0.2, front - 0.2, 9)]
    belt = float(np.median([s[0] for s in spans if s] or [0.9]))
    w = m.ref.flank - 0.12
    # (the dash's top under the windscreen: the screen's line from its foot to its top, a few centimetres below it)
    ws_z0 = m.ref.lm["windscreen"]["z"][0] if "windscreen" in m.ref.lm else belt
    dash_top = min(belt - 0.02, ws_z0 + 0.06)
    shelf_top = min(belt - 0.03, (m.ref.lm["rear_screen"]["z"][0] if "rear_screen" in m.ref.lm else belt) - 0.04)
    win_front = max(b for _, b in m.win_x)
    seat_x = win_front - 0.95
    rb = seat_x - 0.85
    parts = [box("cabin_floor", (back, -w, 0.28), (front, w, 0.33), TRIM, 0.0),
             box("cabin_dash", (front - 0.5, -w, belt - 0.3), (front, w, dash_top), TRIM, 0.04)]
    for y in (-0.37, 0.37):
        nm = "left" if y > 0 else "right"
        parts.append(box(f"seat_{nm}", (seat_x - 0.25, y - 0.25, 0.33), (seat_x + 0.25, y + 0.25, 0.55), TRIM, 0.05))
        parts.append(box(f"seatback_{nm}", (seat_x - 0.32, y - 0.24, 0.5), (seat_x - 0.2, y + 0.24, belt + 0.25), TRIM, 0.04))
    parts.append(box("bench", (rb - 0.25, -w + 0.05, 0.33), (rb + 0.25, w - 0.05, 0.58), TRIM, 0.05))
    parts.append(box("benchback", (rb - 0.36, -w + 0.05, 0.5), (rb - 0.22, w - 0.05, belt + 0.12), TRIM, 0.04))
    if rb - 0.36 > back + 0.05:
        parts.append(box("shelf", (back, -w, shelf_top - 0.04), (rb - 0.36, w, shelf_top), TRIM, 0.0))
    return parts


# ================================================================================================ the build
def build(cid: str, level: int):
    clear_scene()
    ref = Ref(cid)
    cfg = LEVELS[level]
    m = Measure(ref, cfg)
    role = ref.lm.get("role", "sedan")
    cols, nn, side = m.ring()
    F, feet, arch = m.fence(cols, nn, side)
    T, win = m.top(cols, side)
    print(f"  ring {len(cols)} columns ({int(side.sum())} on the side), arches r {[round(a[1], 3) for a in m.arches]}, windows {len(m.wins)}")
    half = body(m, cols, nn, side, F, feet, arch, T, win, role)
    ob = half.object("body")
    finish(ob)
    set_glass(ob)
    panels = split_regions(ob)
    # hinges: the doors at their front edges, the bonnet at the cowl, the boot at its front edge
    for nm, p in panels.items():
        bb = [Vector(c) for c in p.bound_box]
        lo = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        hi = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        if nm.startswith("door"):
            y = hi.y if "left" in nm else lo.y
            hinge(p, Vector((hi.x - 0.02, y - 0.03 * np.sign(y), 0.5 * (lo.z + hi.z))), Vector((0, 0, 1 if "left" in nm else -1)), 65.0)
        elif nm == "bonnet":
            hinge(p, Vector((lo.x + 0.02, 0.0, lo.z + 0.02)), Vector((0, -1, 0)), 55.0)
        elif nm == "boot":
            hinge(p, Vector((hi.x - 0.02, 0.0, hi.z - 0.01)), Vector((0, 1, 0)), 70.0)
    objs = [ob] + list(panels.values())
    for (xa, R), nm in zip(m.arches, ("front", "rear")):
        t = arch_tub(f"arch_{nm}_left", m, xa, R, m.ref.flank + 0.01)
        objs += [t, mirror_copy(t, f"arch_{nm}_right")]
    # wheels
    rim = (0.05, 0.05, 0.055)
    for xa, nm in zip(m.axles, ("front", "rear")):
        for sgn, side_nm in ((1, "left"), (-1, "right")):
            w = wheel(f"wheel_{nm}_{side_nm}", m, cfg["wheel"], sgn, rim)
            w.location = (xa, sgn * 0.5 * (m.tyre_in + m.tyre_out), m.r)
            objs.append(w)
    # lamps, grille
    lm = ref.lm
    for k, l in enumerate(lm.get("head", [])):
        o = overlay(f"head_{k}", ref, l["outline"], "front", HEAD)
        if o:
            objs += [o, mirror_copy(o, f"head_{k}_r")]
    for k, l in enumerate(lm.get("tail", [])):
        o = overlay(f"tail_{k}", ref, l["outline"], "rear", TAIL)
        if o:
            objs += [o, mirror_copy(o, f"tail_{k}_r")]
    for k, g in enumerate(lm.get("grille", [])):
        o = overlay(f"grille_{k}", ref, g, "front", PLASTIC, 0.002)
        if o:
            objs.append(o)
    mp = mirror_part(m, lm)
    objs += mp + [mirror_copy(o, o.name.replace("left", "right")) for o in mp]
    objs += interior(m, cols, T)
    return ref, objs


def main() -> None:
    ids = [a for a in ARGS if not a.startswith("--")]
    level = int(arg("level", 0))
    for cid in ids:
        ref, objs = build(cid, level)
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
        print(f"{cid} level {level}: {len(objs)} objects, {tris} triangles")
        d = FIT / cid
        for o in objs:
            me = o.data
            pa = me.attributes.get("part")
            if pa is None:
                continue
            vals = np.zeros(len(me.polygons), np.int32)
            pa.data.foreach_get("value", vals)
            colour(o, [SHOW.get(int(v), SHOW[PAINT]) for v in vals])
        write_npz(d / ("built.npz" if level == 0 else f"built-l{level}.npz"), objs)
        if arg("render"):
            rob = ref_object(ref)
            render([([rob], "STUDIO", "VERTEX"), (objs, "STUDIO", "VERTEX"), (objs, "MATCAP", "SINGLE")],
                   d / ("side.jpg" if level == 0 else f"side-l{level}.jpg"))
            bpy.data.objects.remove(rob, do_unlink=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(d / (f"{cid}.blend" if level == 0 else f"{cid}-l{level}.blend")))


main()
