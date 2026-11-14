"""Grounds graded by hand: where a hand-built landmark stands level on ground that the heightmap has as a slope, its
script designs that ground and this stage lays it into the terrain (Accra Mall, Kobina 22 Oct 2026: "the accra mall is
well built but not seated on the correct ground shape").

A design is `blender/sites/<landmark>-ground.json` (written by the landmark's work, read here):
  anchor   [x, y] world metres: the site's origin; every other position is site metres from it
  datum    the heightmap's ground at the anchor when the design was made: every z is metres over it
  boundary the graded area as a ring
  feather  metres inside the boundary over which the design blends back into the ground round it
  pads     [{poly, z}]: level areas (under the blocks, the terraces' feet; one round the anchor fixes the datum)
  points   [[x, y, z]]: spot heights between them; the ground is linear on a Delaunay triangulation of the points and
           the pads' corners
  paves    (optional) true when the model draws every paved surface inside the boundary: the roads stage then leaves
           its own parking areas, squares and forecourts out there (they lay a second surface just under the model's)
  rim      (optional) "ground": the boundary's corners join the spot heights at the ground as it was there, so the
           design reaches every part of the boundary and meets the ground at it (without, the design holds only over
           the hull of its points and pads, the ground as it was beyond: where the hull lies inside the boundary by
           more than the feather, a step at the hull's edge)
It becomes one patch of grade.bin: the terrain is the design inside the boundary and the ground as it was outside, one
surface with no step (lo = hi). The terrain mesh is 7.8 m: anything sharper (kerbs, steps, retaining walls, a terrace's
edge) is the model's, the terrain carrying only the broad shape.

The runtime takes the first patch that holds a point, so a design's patch goes first in the list and carries over what
any patch it overlaps does there (Tetteh Quarshie's earthworks patch is a kilometre square that takes in Accra Mall):
outside the boundary nothing changes.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from scipy.interpolate import LinearNDInterpolator
from shapely.geometry import Polygon

from . import cuts
from .frame import DETAIL

ROOT = Path(__file__).resolve().parents[2]
RES = cuts.RES


def _prior(patches: list, px: np.ndarray, py: np.ndarray) -> np.ndarray:
    """what the patches already in the list add at points (the runtime's gradeAt: the first patch holding a point)"""
    out = np.zeros_like(px)
    done = np.zeros(px.shape, bool)
    fu, fv = (px - DETAIL[0]) / RES, (DETAIL[3] - py) / RES
    for p in patches:
        qx, qy = fu - p["i0"], fv - p["j0"]
        m = ~done & (qx >= 0) & (qy >= 0) & (qx <= p["w"] - 1) & (qy <= p["h"] - 1)
        if not m.any():
            continue
        hi, lo, sd = (cuts._tri(p[k].astype(np.float64), qx[m], qy[m]) / 100.0 for k in ("hi", "lo", "sd"))
        out[m] = np.where(sd >= 0, hi, lo)
        done |= m
    return out


def _smoothstep(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _designs() -> list[dict]:
    return [json.loads(f.read_text()) for f in sorted((ROOT / "blender" / "sites").glob("*-ground.json"))]


def boundary(landmark: str):
    """a design's boundary (world metres) as a polygon, or None when the landmark has no design"""
    f = ROOT / "blender" / "sites" / f"{landmark}-ground.json"
    if not f.exists():
        return None
    d = json.loads(f.read_text())
    ax, ay = d["anchor"]
    return shapely.make_valid(Polygon([(ax + p[0], ay + p[1]) for p in d["boundary"]]))


def paved_by_landmarks():
    """the boundaries (world metres) of the designs whose models pave everything inside them, as one geometry or None"""
    out = []
    for d in _designs():
        if d.get("paves"):
            ax, ay = d["anchor"]
            out.append(shapely.make_valid(Polygon([(ax + p[0], ay + p[1]) for p in d["boundary"]])))
    return shapely.union_all(out) if out else None


def build(cut: dict, dtm: np.ndarray) -> list[str]:
    """Lays every design found into the patches (each first in the list). Returns the landmarks graded."""
    G = lambda x, y: cuts.catmull(dtm, np.asarray(x, np.float64), np.asarray(y, np.float64))
    done = []
    for f in sorted((ROOT / "blender" / "sites").glob("*-ground.json")):
        d = json.loads(f.read_text())
        ax, ay = d["anchor"]
        datum = float(d["datum"])
        W = lambda pts: [(ax + p[0], ay + p[1]) for p in pts]
        bound = shapely.make_valid(Polygon(W(d["boundary"])))
        pads = [(shapely.make_valid(Polygon(W(p["poly"]))), float(p["z"])) for p in d.get("pads", [])]
        feather = float(d.get("feather", 10.0))

        # the design's spot heights: the points and every pad's corners
        sx, sy, sz = [], [], []
        for x, y, z in d.get("points", []):
            sx.append(ax + x); sy.append(ay + y); sz.append(z)
        for p in d.get("pads", []):
            for x, y in p["poly"]:
                sx.append(ax + x); sy.append(ay + y); sz.append(p["z"])
        if d.get("rim") == "ground":
            rx, ry = np.array([ax + p[0] for p in d["boundary"]]), np.array([ay + p[1] for p in d["boundary"]])
            rz = G(rx, ry) + _prior(cut["patches"], rx, ry)
            sx += rx.tolist(); sy += ry.tolist(); sz += (rz - datum).tolist()
        tin = LinearNDInterpolator(np.c_[sx, sy], np.asarray(sz, np.float64) + datum)

        # the patch: the boundary's box and two mesh cells round it
        x0, y0, x1, y1 = bound.bounds
        i0 = int(math.floor((x0 - DETAIL[0]) / RES)) - 2; i1 = int(math.ceil((x1 - DETAIL[0]) / RES)) + 2
        j0 = int(math.floor((DETAIL[3] - y1) / RES)) - 2; j1 = int(math.ceil((DETAIL[3] - y0) / RES)) + 2
        wN, hN = i1 - i0 + 1, j1 - j0 + 1
        gi, gj = np.meshgrid(np.arange(wN), np.arange(hN))
        px, py = (DETAIL[0] + (i0 + gi) * RES).ravel().astype(np.float64), (DETAIL[3] - (j0 + gj) * RES).ravel().astype(np.float64)
        base = G(px, py)
        was = base + _prior(cut["patches"], px, py)          # the ground as the game has it before this design

        design = tin(px, py)
        pts = shapely.points(px, py)
        for poly, z in sorted(pads, key=lambda q: -q[0].area):            # (where pads overlap, the smaller one holds)
            design = np.where(shapely.contains(poly, pts) | shapely.touches(poly, pts), datum + z, design)
        inside = shapely.contains(bound, pts)
        depth = np.where(inside, shapely.distance(bound.exterior, pts), 0.0)
        w = _smoothstep(depth / max(feather, 1e-6)) * np.isfinite(design)
        target = was + w * (np.nan_to_num(design, nan=0.0) - was) * np.isfinite(design)
        d_hi = target - base
        cm = lambda v: np.round(v * 100).astype(np.int64).reshape(hN, wN)
        patch = {"i0": i0, "j0": j0, "w": wN, "h": hN, "hi": cm(d_hi), "lo": cm(d_hi), "sd": np.full((hN, wN), 6000, np.int64)}
        cut["patches"].insert(0, patch)
        moved = (target - was)[inside]
        print(f"  ground {d['id']}: {wN} x {hN} vertices, {int(inside.sum())} inside; the ground raised up to "
              f"{max(0.0, float(moved.max())):.2f} m and cut up to {max(0.0, float(-moved.min())):.2f} m "
              f"({f.relative_to(ROOT)})", file=sys.stderr)
        done.append(d["id"])
    return done
