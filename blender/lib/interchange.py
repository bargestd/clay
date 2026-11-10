"""Helpers for the interchanges built along hand-laid routes (pipeline viaducts.py INTERCHANGES -> blender/sites/
<site>-routes.json; blender/lib/flyover.py Route): first written for the Flower Pot Interchange (10 Nov 2026,
blender/landmarks/flowerpot.py), shared with the Kwame Nkrumah Interchange (circle.py). Sections are (t, dz): t metres
to the left of a route's direction, dz over its road.
"""
from __future__ import annotations

import math

import numpy as np

import cutting as C

SURF = -0.10                    # the game draws a bare deck's road this far under the pipeline's height (src/gen/roads.ts
                                # deckOf): a model is built on that surface, or its slab and barriers stand above the road
TOP_Z = -0.06                   # the slab's top beside and under the road, and the feet of what stands on it: 6 cm under
                                # the road (a ramp's road is sunk 3 cm under a deck's where they overlap, src/gen/deck.ts:
                                # at -0.03 the slab and that road were one plane and flickered through each other)
END_RAMP = 4.0                  # metres over which a parapet or barrier comes down at an end at grade


def along(b, rt, ss, section, mats, inside) -> None:
    """a section [(t, dz), ...] swept along the stations; its k-th segment in mats[k] (None: left out); every face
    wound away from inside(s) -> (t, dz), a point within the part"""
    rings = [[rt.P(s, t, dz) for t, dz in section(s)] for s in ss]
    for i in range(len(ss) - 1):
        sm = 0.5 * (ss[i] + ss[i + 1])
        ti, zi = inside(sm)
        pin = rt.P(sm, ti, zi)
        for k in range(len(rings[i]) - 1):
            if mats[k] is not None:
                C.out(b, [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]], mats[k], pin)


def strip(b, rt, ss, t0, t1, dz, mat) -> None:
    """a level strip from t0(s) to t1(s) at dz under the road, facing up"""
    for a, c in zip(ss, ss[1:]):
        C.up(b, [rt.P(a, t0(a), dz), rt.P(a, t1(a), dz), rt.P(c, t1(c), dz), rt.P(c, t0(c), dz)], mat)


def stations(rt, s0: float, s1: float, tol: float = 0.015, most: float = 10.0, least: float = 1.0, extra=(),
             ts=(0.0, 13.0, -6.5)) -> list[float]:
    """stations from s0 to s1 as far apart as the route allows: up to `most` metres where a chord between two stations
    stays within `tol` of the line (in plan and in height) at its middle and at the deck's edges, down to `least` on
    tight curves and crests; `extra` stations are put in too (where a section changes: an end ramping down, a depth)"""
    out, s = [s0], s0
    while s < s1 - 1e-6:
        step = min(most, s1 - s)
        while step > least:
            dev = 0.0
            for t in ts:
                a, c, m = rt.P(s, t), rt.P(s + step, t), rt.P(s + step / 2, t)
                dev = max(dev, max(abs(m[i] - 0.5 * (a[i] + c[i])) for i in range(3)))
            if dev <= tol:
                break
            step = max(least, step / 2)
        s = min(s1, s + step)
        out.append(s)
    for e in extra:
        if s0 + 0.2 < e < s1 - 0.2:
            out.append(e)
    out = sorted(out)
    return [v for i, v in enumerate(out) if i == 0 or v - out[i - 1] > 0.15]


def runs_of(rt, test, step: float = 1.0) -> list[tuple[float, float]]:
    """stretches where test(s) holds, found every `step` metres (short ones kept: a parapet may be short)"""
    out, cur = [], None
    for s in rt.stations(0.0, rt.L, step):
        if test(s):
            cur = (cur[0], s) if cur else (s, s)
        elif cur:
            out.append(cur)
            cur = None
    if cur:
        out.append(cur)
    return [r for r in out if r[1] - r[0] >= step]


def snap(deep: list, fill: list) -> list:
    """the fill's stretches run on to the span's where they meet (runs are found every metre: a fill could end up to a
    metre short of its abutment, leaving a slot between its walls and the abutment)"""
    out = []
    for f0, f1 in fill:
        for d0, d1 in deep:
            if 0.0 < d0 - f1 <= 1.5:
                f1 = d0
            if 0.0 < f0 - d1 <= 1.5:
                f0 = d1
        out.append((f0, f1))
    return out


def smooth(e0: float, e1: float, x: float) -> float:
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def ring(cx, cy, r, n, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * k / n), cy + r * math.sin(a0 + 2 * math.pi * k / n)) for k in range(n)]


def tube(p, q, r, n=6):
    """triangles of a tube of n sides from p to q (open ends)"""
    d = [q[i] - p[i] for i in range(3)]
    L = math.sqrt(sum(v * v for v in d)) or 1.0
    d = [v / L for v in d]
    a = [0.0, 0.0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0.0, 0.0]
    u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]]
    ul = math.sqrt(sum(v * v for v in u))
    u = [v / ul for v in u]
    w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    rp = lambda c, k: tuple(c[i] + r * (math.cos(2 * math.pi * k / n) * u[i] + math.sin(2 * math.pi * k / n) * w[i]) for i in range(3))
    tris = []
    for k in range(n):
        a0, a1, b0, b1 = rp(p, k), rp(p, k + 1), rp(q, k), rp(q, k + 1)
        tris += [(a0, a1, b1), (a0, b1, b0)]
    return tris


def frustum(r0, r1, z0, z1, n):
    """triangles of a round post from radius r0 at z0 to r1 at z1, its top closed"""
    tris = []
    for k in range(n):
        a, c = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0, p1 = (r0 * math.cos(a), r0 * math.sin(a), z0), (r0 * math.cos(c), r0 * math.sin(c), z0)
        q0, q1 = (r1 * math.cos(a), r1 * math.sin(a), z1), (r1 * math.cos(c), r1 * math.sin(c), z1)
        tris += [(p0, p1, q1), (p0, q1, q0), ((0.0, 0.0, z1), q0, q1)]
    return tris


def nj_both(c: float, h: float = 0.85) -> list[tuple[float, float]]:
    """a median barrier faced both ways, centred on t = c (closed profile); lower than 0.85 m it is the same shape
    squashed (an end ramping down)"""
    k = h / 0.85
    return [(c - 0.3, TOP_Z), (c - 0.3, 0.075 * k), (c - 0.13, 0.33 * k), (c - 0.08, h), (c + 0.08, h), (c + 0.13, 0.33 * k),
            (c + 0.3, 0.075 * k), (c + 0.3, TOP_Z)]


def f_shape(t0: float, outward: float, h: float = 1.1) -> list[tuple[float, float]]:
    """an F-shape parapet: its road face at t0, the back flush with the deck's edge 0.5 m out; lower than 1.1 m the
    same shape squashed"""
    o, k = outward, h / 1.1
    return [(t0, TOP_Z), (t0, 0.075 * k), (t0 + o * 0.12, 0.33 * k), (t0 + o * 0.22, h), (t0 + o * 0.5, h), (t0 + o * 0.5, TOP_Z)]


def end_ramp(s, s0, s1, low0: bool, low1: bool) -> float:
    """a parapet's height factor: full, coming down to a quarter over END_RAMP at an end that is at grade"""
    k = 1.0
    if low0:
        k = min(k, 0.25 + 0.75 * smooth(s0, s0 + END_RAMP, s))
    if low1:
        k = min(k, 0.25 + 0.75 * smooth(s1, s1 - END_RAMP, s))
    return k


def layout(s0: float, s1: float, valid, target: float, lo: float, hi: float, long_zone=None, step: float = 0.5,
           first: float | None = None) -> list[float]:
    """where the bents go between two supports at s0 and s1 (abutments, or a bent of another line): at positions where
    valid(s), every span between lo and hi (one span over `long_zone` (a, b), the motorway, up to 52 m), each as near
    `target` as can be: the bents laid evenly, not each nudged on its own"""
    cand = [float(s) for s in np.arange(s0 + lo, s1 - lo + 1e-6, step) if valid(float(s))]
    pts = [s0] + cand + [s1]
    big = 1e18
    cost, prev = [big] * len(pts), [-1] * len(pts)
    cost[0] = 0.0
    for j in range(1, len(pts)):
        for i in range(j - 1, -1, -1):
            sp = pts[j] - pts[i]
            if sp < lo:
                continue
            if sp > 52.0:
                break
            over = long_zone is not None and pts[i] <= long_zone[0] and pts[j] >= long_zone[1]
            if long_zone is not None and not over and pts[i] < long_zone[1] and pts[j] > long_zone[0]:
                continue                                 # (no bent inside the motorway's zone)
            if sp > hi and not over:
                continue
            c = cost[i] + ((sp - 44.0) ** 2 if over else (sp - target) ** 2)
            if c < cost[j]:
                cost[j], prev[j] = c, i
    if cost[-1] >= big:
        # (where no bent can stand, so the gaps longer than a span can be seen)
        bad, cur = [], None
        for v in np.arange(s0, s1, 1.0):
            if not valid(float(v)):
                cur = (cur[0], v) if cur else (v, v)
            elif cur:
                bad.append(cur)
                cur = None
        if cur:
            bad.append(cur)
        print(f"layout: no way to lay bents from {s0:.0f} to {s1:.0f}; none can stand over "
              + ", ".join(f"{a:.0f}-{c:.0f}" for a, c in bad if c - a >= 4.0))
        return []
    out, j = [], prev[-1]
    while j > 0:
        out.append(pts[j])
        j = prev[j]
    return sorted(out)


def on_surface(route: dict) -> dict:
    """a route with its road heights where the game draws the road (SURF under the pipeline's)"""
    out = dict(route)
    out["route"] = [r[:3] + [r[3] + SURF] + r[4:] for r in route["route"]]
    return out


