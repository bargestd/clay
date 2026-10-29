"""Kobina's cars remade in Blender, fitted to the converted models (21 Oct 2026, Kobina: "remake them in blender ...
light weight models, high quality looks and more control (openable doors, bonnet, trunk)").

    cd pipeline && uv run python ../tools/models/carref.py <id>                    # the reference and its landmarks first
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/cars/fit_car.py -- <id> [--level=0]

The converted model (tools/models/convert.mjs) is only the reference: its shape is read by casting rays at it, and its
landmarks (tools/models/carref.py: wheels, window outlines, lamps, grille, mirror) say where the parts go. The car is
built new from those numbers, so its surfaces are clean and its parts are named:
- the body: sections across the car from the rear to the front, each the outline the rays find, laid out by its own
  lines (the sill, the belt line, the shoulder or roof rail, the middle of the roof), so rows of the mesh run along the
  car's lines; the ends are caps of rings closing on the middle of the front and of the back, read by rays from ahead
  and from behind. Built on the left (+Y) and mirrored, so it is symmetrical.
Axes (Blender): +X forward, +Y the car's left, +Z up; on the ground, its footprint centred (glTF: +X forward, +Y up, +Z
the car's right).

Writes models/fit/<id>/<id>[-l<level>].blend and built.npz (vertices, triangles, part per triangle: for
tools/models/fitcheck.py, which lays the result on the reference).
"""
from __future__ import annotations

import json
import sys
from math import cos, radians, sin
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
FIT = ROOT / "models" / "fit"
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name: str, default=None):
    for a in ARGS:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
        if a == f"--{name}":
            return True
    return default


# part ids, as src/npc/materials.ts shades them (blender/npc/accra_vehicles.py has the same)
BASE, PAINT, METAL, GLASS, RUBBER, PLASTIC, HEAD, TAIL, MIRROR = 0, 1, 2, 3, 5, 6, 7, 8, 9

#: per level: stations along the body, rows in each band of a section (under the car, sill to belt, belt to shoulder or
#: roof rail, shoulder to the middle of the top), rings of each end cap
LEVELS = {
    0: {"stations": 44, "bands": (2, 7, 8, 9), "rings": 5, "rays": 361},
    1: {"stations": 16, "bands": (1, 3, 3, 4), "rings": 2, "rays": 181},
}


class Ref:
    """the converted model's outside (no wheels, cabin or mirrors: tools/models/carref.py) and its landmarks"""

    def __init__(self, cid: str):
        z = np.load(FIT / cid / "ref.npz")
        self.P, self.T, self.part = z["P"], z["T"], z["part"]
        self.bvh = BVHTree.FromPolygons([tuple(map(float, p)) for p in self.P], [tuple(map(int, t)) for t in self.T], all_triangles=True)
        self.lm = json.loads((FIT / cid / "landmarks.json").read_text())
        s = self.lm["size"]
        self.front, self.rear, self.H, self.flank = s["front"], s["rear"], s["height"], s["flank"]

    def ray(self, o, d, far: float = 30.0):
        loc, nrm, i, _ = self.bvh.ray_cast(Vector(o), Vector(d).normalized(), far)
        return (loc, nrm, i) if loc is not None else (None, None, None)

    def top(self, x: float, y: float = 0.0) -> float | None:
        loc, _, _ = self.ray((x, y, 10.0), (0, 0, -1))
        return loc.z if loc else None

    def belt(self, x: float) -> float | None:
        """the side windows' lowest edge at x (the belt line), where there are windows"""
        zs = []
        for poly in self.lm.get("windows", []):
            n = len(poly)
            for k in range(n):
                (x0, z0), (x1, z1) = poly[k], poly[(k + 1) % n]
                if (x0 - x) * (x1 - x) <= 0 and x0 != x1:
                    zs.append(z0 + (z1 - z0) * (x - x0) / (x1 - x0))
        return min(zs) if zs else None


# ------------------------------------------------------------------------------------------------ sections
def section(ref: Ref, x: float, n_rays: int):
    """the outline across the car at x, from below its middle round the left side to the top of its middle: rays from
    outside towards an axis inside the body; (y, z) points in order, None where a ray finds nothing"""
    t = ref.top(x) or ref.H * 0.6
    zc = max(0.42, 0.5 * (t + 0.25))
    out = []
    for k in range(n_rays):
        th = radians(-89.0 + 179.0 * k / (n_rays - 1))
        d = (0.0, cos(th), sin(th))
        loc, nrm, _ = ref.ray((x, 4.0 * d[1], zc + 4.0 * d[2]), (0.0, -d[1], -d[2]))
        out.append((loc.y, loc.z) if loc is not None and loc.y > -0.02 else None)
    return out, zc


def _arc(pts):
    s = [0.0]
    for a, b in zip(pts[:-1], pts[1:]):
        s.append(s[-1] + ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5)
    return np.array(s)


def _at(pts, arc, s):
    """the point at arc length s along a polyline"""
    k = int(np.clip(np.searchsorted(arc, s) - 1, 0, len(pts) - 2))
    f = 0.0 if arc[k + 1] == arc[k] else (s - arc[k]) / (arc[k + 1] - arc[k])
    return (pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f)


def keys_of(ref: Ref, x: float, cfg: dict):
    """a section's outline and its lines: the sill (the side's foot), the belt (the windows' foot where there are
    windows, elsewhere 62% of the way up to the shoulder), the shoulder (where the outline first leans more than 45
    degrees inwards above the widest point: the roof rail beside the glass, the edge of the bonnet or the boot)"""
    raw, zc = section(ref, x, cfg["rays"])
    th = np.array([k for k, p in enumerate(raw) if p is not None])
    pts = [p for p in raw if p is not None]
    if len(pts) < 8:
        return None
    pts = np.array(pts)
    # (a ray that falls into a panel gap, or catches a handle or a badge, is a dent or a bump: each point's distance from
    # the axis is the median of its neighbours', then lightly smoothed)
    c = np.array([0.0, zc])
    d = pts - c
    r = np.linalg.norm(d, axis=1)
    u = d / np.maximum(r[:, None], 1e-9)
    h = 4
    rm = np.array([np.median(r[max(0, k - h):k + h + 1]) for k in range(len(r))])
    pts = c + u * smooth(rm, 1.2)[:, None]
    lowz = pts[:, 1] < 0.55 * ref.H
    ymax = pts[lowz, 0].max() if lowz.any() else pts[:, 0].max()
    side = np.nonzero((pts[:, 0] > 0.9 * ymax) & lowz)[0]
    if not len(side):
        side = np.nonzero(pts[:, 0] > 0.9 * pts[:, 0].max())[0]
    i_sill = int(side[np.argmin(pts[side, 1])])
    i_w = int(np.argmax(pts[:, 0]))
    i_sh = len(pts) - 1
    for k in range(max(i_w, i_sill) + 2, len(pts) - 2):
        dy, dz = pts[k + 2, 0] - pts[k - 2, 0], pts[k + 2, 1] - pts[k - 2, 1]
        if -dy > abs(dz):
            i_sh = k
            break
    arc = _arc(pts)
    zb = ref.belt(x)
    s_sill, s_sh = arc[i_sill], arc[i_sh]
    s_belt = None
    if zb is not None:
        for k in range(i_sill, i_sh):
            if (pts[k, 1] - zb) * (pts[k + 1, 1] - zb) <= 0 and pts[k + 1, 1] != pts[k, 1]:
                s_belt = arc[k] + (arc[k + 1] - arc[k]) * (zb - pts[k, 1]) / (pts[k + 1, 1] - pts[k, 1])
                break
    if s_belt is None or not (s_sill + 0.05 < s_belt < s_sh - 0.02):
        s_belt = s_sill + 0.62 * (s_sh - s_sill)
    return pts, arc, [_at(pts, arc, s) for s in (s_sill, s_belt, s_sh)]


def _project(pts, arc, q):
    """the arc length of the point of a polyline nearest q"""
    a, b = pts[:-1], pts[1:]
    d = b - a
    t = np.clip(((q - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
    c = a + d * t[:, None]
    k = int(np.argmin(((c - q) ** 2).sum(1)))
    return arc[k] + (arc[k + 1] - arc[k]) * t[k]


def smooth(a: np.ndarray, sigma: float, axis: int = 0) -> np.ndarray:
    """a Gaussian along one axis, the ends held (reflected)"""
    if sigma <= 0:
        return a
    r = int(3 * sigma + 0.5)
    w = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    w /= w.sum()
    a = np.moveaxis(a, axis, 0)
    pad = np.concatenate([a[r:0:-1], a, a[-2:-r - 2:-1]], 0)
    out = sum(w[k] * pad[k:k + len(a)] for k in range(2 * r + 1))
    return np.moveaxis(out, 0, axis)


def rows_of(pts, arc, keys, cfg: dict):
    """a section's points, laid out by its lines: under the car (flat, at the sill's height), the sill to the belt line,
    the belt to the shoulder, the shoulder to the middle of the top"""
    s_sill, s_belt, s_sh = sorted(_project(pts, arc, np.array(q)) for q in keys)
    nb = cfg["bands"]
    out = []
    ys, zs = _at(pts, arc, s_sill)
    for k in range(nb[0]):                                       # under the car: flat, from the middle to the sill
        out.append((ys * k / nb[0], zs))
    for a, b, n in ((s_sill, s_belt, nb[1]), (s_belt, s_sh, nb[2]), (s_sh, arc[-1], nb[3])):
        for k in range(n):
            out.append(_at(pts, arc, a + (b - a) * k / n))
    end = _at(pts, arc, arc[-1])
    out.append((0.0, end[1]))                                    # the middle of the top
    return out, {"sill": nb[0], "belt": nb[0] + nb[1], "shoulder": nb[0] + nb[1] + nb[2]}


# ------------------------------------------------------------------------------------------------ the body
#: the body's cage: stations along the car, rows in each band of a section (under the car, sill to belt, belt to
#: shoulder, shoulder to the middle of the top: the first and last the same, so each end's cap is a grid of quads),
#: rays a section, fitting rounds
CAGE = {"stations": 22, "bands": (4, 4, 4, 4), "rays": 361, "rounds": 10}


def cage(ref: Ref):
    """the body's control cage: sections at stations along the car (their points laid out by the car's lines, as
    rows_of does), the right half the left's mirror, and at each end a grid of quads closing the ring of the last
    section (a Coons patch of its four sides: the two corners, the top and the bottom); returns vertices, faces and per
    vertex what it is (row, whether it is on the middle line, whether it is under the car)"""
    cfg = CAGE
    lm = ref.lm
    L = ref.front - ref.rear
    ef, er = 0.20 * L / 4.6, 0.17 * L / 4.6
    x0, x1 = ref.rear + er, ref.front - ef
    n = cfg["stations"]
    u = np.linspace(0.0, 1.0, n)
    xs = x0 + (x1 - x0) * (0.55 * u + 0.45 * (0.5 - 0.5 * np.cos(np.pi * u)))
    found = []
    for x in xs:
        r = keys_of(ref, float(x), cfg)
        if r is None:
            raise SystemExit(f"no section at x = {x:.2f}")
        found.append(r)
    K = smooth(np.array([f[2] for f in found]), 0.8)
    secs, keys = [], None
    for (pts, arc, _), k in zip(found, K):
        rows, keys = rows_of(pts, arc, k, cfg)
        secs.append(rows)
    G = np.array(secs)
    wh = lm.get("wheels")
    if wh:
        Ra = wh["r"] + 0.07
        for xa in wh["axles"]:
            inside = np.nonzero(np.abs(xs - xa) < Ra)[0]
            if not len(inside) or inside[0] == 0 or inside[-1] == n - 1:
                continue
            a, b = inside[0] - 1, inside[-1] + 1
            for i in inside:
                f = (xs[i] - xs[a]) / (xs[b] - xs[a])
                G[i, : keys["belt"] + 1] = G[a, : keys["belt"] + 1] * (1 - f) + G[b, : keys["belt"] + 1] * f
    R = G.shape[1]
    js, jsh = keys["sill"], keys["shoulder"]
    verts, info = [], []

    zcs = 0.5 * (G[:, :, 1].min(1) + G[:, :, 1].max(1))

    station = []

    def V(p, row=-1, mid=False, under=False, way=None, st=-1):
        """`way`: the one direction the fit may move it in (out from the section's middle; along the car on a cap);
        `st`: its station (-1 on a cap)"""
        verts.append((float(p[0]), float(p[1]), float(p[2])))
        info.append((row, mid, under, way))
        station.append(st)
        return len(verts) - 1

    def radial(i, y, z):
        d = np.array([0.0, y, z - zcs[i]])
        return d / max(np.linalg.norm(d), 1e-9)

    # (held where they are, not fitted: what is under the car, and the side over the wheel arches up to the belt, which
    # is carried across them from either side: the arch is cut out of it later)
    arch = np.zeros(n, bool)
    if wh:
        for xa in wh["axles"]:
            arch |= np.abs(xs - xa) < wh["r"] + 0.12
    held = lambda i, j: j < js or (arch[i] and j <= keys["belt"])
    left = [[V((xs[i], 0.0 if j in (0, R - 1) else G[i, j, 0], G[i, j, 1]), j, j in (0, R - 1), held(i, j),
               radial(i, 0.0 if j in (0, R - 1) else G[i, j, 0], G[i, j, 1]), i) for j in range(R)] for i in range(n)]
    right = [[left[i][j] if j in (0, R - 1) else V((xs[i], -G[i, j, 0], G[i, j, 1]), j, False, held(i, j), radial(i, -G[i, j, 0], G[i, j, 1]), i)
              for j in range(R)] for i in range(n)]
    faces = []
    for i in range(n - 1):
        for j in range(R - 1):
            faces.append((left[i][j], left[i][j + 1], left[i + 1][j + 1], left[i + 1][j]))
            faces.append((right[i][j], right[i + 1][j], right[i + 1][j + 1], right[i][j + 1]))
    # the ends: a Coons patch over the ring of the last section; u across from the left to the right, v up from the
    # sill's row to the shoulder's
    for i_end, sgn in ((n - 1, 1.0), (0, -1.0)):
        ring = lambda side, j: (left if side > 0 else right)[i_end][j]
        M, Nv = 2 * js, jsh - js
        assert M == 2 * (R - 1 - jsh), "the cage's top and bottom bands must have as many rows"
        bottom = [ring(1, js - k) for k in range(js)] + [ring(-1, k) for k in range(0, js + 1)]
        top = [ring(1, jsh + k) for k in range(R - 1 - jsh)] + [ring(-1, R - 1 - k) for k in range(0, R - jsh)]
        sideL = [ring(1, js + v) for v in range(Nv + 1)]
        sideR = [ring(-1, js + v) for v in range(Nv + 1)]
        P = lambda k: np.array(verts[k])
        grid = [[None] * (Nv + 1) for _ in range(M + 1)]
        for uu in range(M + 1):
            grid[uu][0] = bottom[uu]
            grid[uu][Nv] = top[uu]
        for v in range(Nv + 1):
            grid[0][v] = sideL[v]
            grid[M][v] = sideR[v]
        c00, c10, c01, c11 = P(bottom[0]), P(bottom[M]), P(top[0]), P(top[M])
        for uu in range(1, M):
            for v in range(1, Nv):
                s_, t_ = uu / M, v / Nv
                q = ((1 - s_) * P(sideL[v]) + s_ * P(sideR[v]) + (1 - t_) * P(bottom[uu]) + t_ * P(top[uu])
                     - ((1 - s_) * (1 - t_) * c00 + s_ * (1 - t_) * c10 + (1 - s_) * t_ * c01 + s_ * t_ * c11))
                q[0] = xs[i_end] + sgn * 0.6 * (ef if sgn > 0 else er) * (1.0 - (2 * s_ - 1) ** 2) * (1.0 - (2 * t_ - 1) ** 2)
                if uu == M // 2:
                    q[1] = 0.0
                grid[uu][v] = V(q, -1, uu == M // 2, False, np.array([sgn, 0.0, 0.0]))
        for uu in range(M):
            for v in range(Nv):
                f = (grid[uu][v], grid[uu + 1][v], grid[uu + 1][v + 1], grid[uu][v + 1])
                faces.append(f if sgn > 0 else f[::-1])
    return verts, faces, info, {"stations": xs.tolist(), "rows": R, "keys": keys, "station": station, "n": n}


def limit(ob, n: int):
    """the subdivided surface's points over the cage's vertices, and their normals (Blender's subdivision puts the
    cage's own vertices first)"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    em = ev.to_mesh()
    co = np.zeros(len(em.vertices) * 3, np.float32)
    em.vertices.foreach_get("co", co)
    nr = np.zeros(len(em.vertices) * 3, np.float32)
    em.vertices.foreach_get("normal", nr)
    ev.to_mesh_clear()
    return co.reshape(-1, 3)[:n], nr.reshape(-1, 3)[:n]


def fit(ob, ref: Ref, info, rounds: int) -> float:
    """the cage moved until its subdivided surface lies on the reference: each round, from each cage vertex's point on
    the surface, rays along the one way it may move (out from its section's middle; along the car on a cap) find the
    reference, the second outermost of seven a few centimetres apart (a skin over openings and gaps, which one stray
    hit does not lift); the corrections are smoothed over each vertex's neighbours (a lone ray's error is shared out,
    and the shape is not shrunk, as smoothing the positions would); the middle line stays in the middle, and what is
    held (under the car, the side over the arches) stays where it was. Returns the median correction of the last round"""
    me = ob.data
    n = len(me.vertices)
    mid = np.array([i[1] for i in info])
    fixed = np.array([i[2] for i in info])
    ways = [i[3] for i in info]
    nb = [[] for _ in range(n)]
    for e in me.edges:
        a_, b_ = e.vertices
        nb[a_].append(b_); nb[b_].append(a_)
    left = 0.0
    for rnd in range(rounds):
        lim, _ = limit(ob, n)
        co = np.zeros(n * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        dval = np.zeros(n)
        hit = np.zeros(n, bool)
        for i in range(n):
            if fixed[i]:
                continue
            p, nv = Vector(lim[i]), Vector(ways[i]).normalized()
            t1 = nv.orthogonal().normalized()
            t2 = nv.cross(t1)
            ds = []
            for off in ((0, 0), (0.04, 0), (-0.04, 0), (0, 0.04), (0, -0.04), (0.03, 0.03), (-0.03, -0.03)):
                o = p + t1 * off[0] + t2 * off[1]
                loc, _, _ = ref.ray(o + nv * 0.35, -nv, 0.7)
                if loc is not None:
                    ds.append((loc - o).dot(nv))
            if len(ds) >= 4:
                dval[i] = float(np.clip(sorted(ds)[-2], -0.08, 0.08))
                hit[i] = True
        for _ in range(2):
            avg = np.array([dval[k].mean() if len(k) else dval[i] for i, k in enumerate(nb)])
            dval = np.where(hit, 0.5 * dval + 0.5 * avg, dval)
        for i in np.nonzero(hit)[0]:
            co[i] += np.array(ways[i]) * dval[i]
        co[mid, 1] = 0.0
        me.vertices.foreach_set("co", co.ravel())
        me.update()
        moves = np.abs(dval[hit])
        left = float(np.median(moves)) if len(moves) else 0.0
        print(f"  fit round {rnd + 1}: median correction {left * 1000:.1f} mm, largest {moves.max() * 1000 if len(moves) else 0:.0f} mm")
    return left


def body(ref: Ref):
    verts, faces, info, meta = cage(ref)
    me = bpy.data.meshes.new("body")
    me.from_pydata(verts, [], faces)
    me.validate(clean_customdata=False)
    ob = bpy.data.objects.new("body", me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    # creases where a body has an edge: along the sill (the side meets the floor), along the shoulder (the bonnet's and
    # the boot's side edges, the roof rail), and round each end where the sides and the top turn to the nose and the tail
    rows = np.array([i[0] for i in info])
    st = np.array(meta["station"])
    cr = me.attributes.new("crease_edge", "FLOAT", "EDGE")
    vals = np.zeros(len(me.edges), np.float32)
    ends = (0, meta["n"] - 1)
    for e in me.edges:
        a_, b_ = e.vertices
        if rows[a_] == rows[b_] >= 0 and st[a_] != st[b_]:
            if rows[a_] == meta["keys"]["sill"]:
                vals[e.index] = 1.0
            elif rows[a_] == meta["keys"]["shoulder"]:
                vals[e.index] = 0.7
        elif st[a_] == st[b_] and st[a_] in ends and rows[a_] >= meta["keys"]["sill"] and rows[b_] >= meta["keys"]["sill"]:
            vals[e.index] = 0.55
    cr.data.foreach_set("value", vals)
    sub = ob.modifiers.new("subd", "SUBSURF")
    sub.levels = sub.render_levels = 2
    sub.use_limit_surface = True
    lim, _ = limit(ob, len(verts))
    print(f"  cage {len(verts)} vertices, {len(faces)} quads; subdivided points off the cage by up to {np.abs(lim - np.array(verts)).max():.2f} m")
    fit(ob, ref, info, CAGE["rounds"])
    return ob, meta


#: viewport colours of the parts, for the renders
SHOW = {BASE: (0.35, 0.35, 0.35), PAINT: (0.62, 0.66, 0.72), METAL: (0.75, 0.75, 0.78), GLASS: (0.03, 0.04, 0.05), RUBBER: (0.03, 0.03, 0.03),
        PLASTIC: (0.06, 0.06, 0.06), HEAD: (0.92, 0.92, 0.95), TAIL: (0.6, 0.03, 0.03), MIRROR: (0.5, 0.5, 0.5)}


def colour(ob, rgb_per_face) -> None:
    """face colours as a corner colour attribute named Col (what the workbench shows with VERTEX colours)"""
    me = ob.data
    a = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    cols = np.zeros((len(me.loops), 4), np.float32)
    cols[:, 3] = 1.0
    for p, c in zip(me.polygons, rgb_per_face):
        cols[p.loop_start:p.loop_start + p.loop_total, :3] = c
    a.data.foreach_set("color", cols.ravel())


def ref_object(ref: Ref):
    me = bpy.data.meshes.new("reference")
    me.from_pydata([tuple(map(float, p)) for p in ref.P], [], [tuple(map(int, t)) for t in ref.T])
    ob = bpy.data.objects.new("reference", me)
    bpy.context.scene.collection.objects.link(ob)
    z = np.load(FIT / ref.lm["id"] / "ref.npz")
    colour(ob, [tuple(c) for c in (z["col"].astype(np.float32) / 255) ** 2.2])
    return ob


def render(cid: str, objs, ref_ob, path: Path) -> None:
    """the reference and the rebuild from the front left and the back right: the reference in its colours, the rebuild in
    its parts' colours, and the rebuild under a striped reflection (the stripes run smoothly where the surface is
    smooth, and kink where it is not)"""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    sh = scene.display.shading
    sh.show_backface_culling = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.82, 0.84, 0.87)
    W, H = 800, 480
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.image_settings.file_format = "PNG"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    L = max(o.dimensions.x for o in objs)
    cam.data.ortho_scale = L * 1.12
    rows = [("reference", [ref_ob], "STUDIO", "VERTEX"), ("rebuilt", objs, "STUDIO", "VERTEX"), ("stripes", objs, "MATCAP", "SINGLE")]
    tiles = []
    tmp = path.parent / "_tiles"
    tmp.mkdir(exist_ok=True)
    for view, (dx, dy) in enumerate([(1, 1), (-1, -1)]):
        d = Vector((dx * 0.8, dy * 1.0, 0.5)).normalized()
        cam.location = Vector((0, 0, 0.6)) + d * (L * 3)
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        for j, (name, show, light, ct) in enumerate(rows):
            for o in scene.objects:
                o.hide_render = o is not cam and o not in show
            sh.light = light
            sh.color_type = ct
            if light == "MATCAP":
                sh.studio_light = "check_reflection_horizontal.exr"
                sh.single_color = (0.8, 0.8, 0.8)
            else:
                sh.studio_light = "Default"
            p = tmp / f"{view}-{j}.png"
            scene.render.filepath = str(p)
            bpy.ops.render.render(write_still=True)
            tiles.append((view, j, p))
    sheet = np.ones((2 * H, len(rows) * W, 4), np.float32)
    for view, j, p in tiles:
        im = bpy.data.images.load(str(p))
        px = np.array(im.pixels[:], np.float32).reshape(H, W, 4)
        sheet[(1 - view) * H:(2 - view) * H, j * W:(j + 1) * W] = px
        bpy.data.images.remove(im)
        p.unlink()
    tmp.rmdir()
    img = bpy.data.images.new("sheet", len(rows) * W, 2 * H, alpha=False)
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = str(path)
    img.file_format = "JPEG"
    img.save()


def write_npz(path: Path, objs) -> None:
    """every object's triangles in the scene's frame, and their part (an integer custom property, or 1)"""
    P, T, part = [], [], []
    n0 = 0
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        v = np.array([tuple(ob.matrix_world @ x.co) for x in me.vertices], np.float32)
        t = np.array([tuple(lt.vertices) for lt in me.loop_triangles], np.int32)
        P.append(v); T.append(t + n0)
        part.append(np.full(len(t), int(ob.get("part", PAINT)), np.uint8))
        n0 += len(v)
    np.savez_compressed(path, P=np.concatenate(P), T=np.concatenate(T), part=np.concatenate(part))


def main() -> None:
    ids = [a for a in ARGS if not a.startswith("--")]
    level = int(arg("level", 0))
    for cid in ids:
        for ob in list(bpy.data.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        ref = Ref(cid)
        ob, info = body(ref)
        ob["part"] = PAINT
        # the levels: the subdivided surface once (close up), the cage on its surface (middle distance)
        ob.modifiers["subd"].levels = 2 if level == 9 else 1
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear()
        ob.data = me
        for p in me.polygons:
            p.use_smooth = True
        print(f"{cid} level {level}: body {len(me.polygons)} faces, {sum(len(p.vertices) - 2 for p in me.polygons)} triangles, {info['rows']} rows x {len(info['stations'])} stations")
        d = FIT / cid
        colour(ob, [SHOW[PAINT]] * len(me.polygons))
        if arg("render"):
            render(cid, [ob], ref_object(ref), d / ("render.jpg" if level == 0 else f"render-l{level}.jpg"))
        write_npz(d / ("built.npz" if level == 0 else f"built-l{level}.npz"), [ob])
        bpy.ops.wm.save_as_mainfile(filepath=str(d / (f"{cid}.blend" if level == 0 else f"{cid}-l{level}.blend")))


main()
