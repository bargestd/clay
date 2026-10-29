"""A converted car as the reference its Blender rebuild is fitted to (blender/cars/fit_car.py): its outside as triangles
with their parts, and the landmarks the rebuild is laid out by, in Blender's frame (+X forward, +Y the car's left,
+Z up; on the ground, its footprint centred).

    cd pipeline && uv run python ../tools/models/carref.py [ids...] [--sheet]

Reads models/converted/<id>/<id>-ref.glb (tools/models/convert.mjs --ref: the cleaned car before its levels of detail),
or else public/data/v1/cars (tools/models/publish.py), through tools/npc/carpack.py's reading and sorting of triangles.
Writes models/fit/<id>/ref.npz (P: vertices, T: triangles of the outside, part and sRGB colour per triangle) and
landmarks.json; with --sheet, landmarks.jpg: the reference from the side, the top and the front with the landmarks
drawn on it, to check them by eye before anything is built from them.

Landmarks
- size: length, the flank's half width at door height, the roof's height; the ends' x
- wheels: the axles' x, the radius, the tyres' inner and outer half track
- windows: the side glass of the left side seen from the side, as polygons (x, z) from the back to the front; the
  windscreen and the rear screen seen from above (x, y), their foot and top
- lamps: the head and tail lamps of the left side seen from the front and from the back (y, z), with their depth
- grille: the front's dark openings seen from the front (y, z)
- mirror: the left door mirror's box
- profile: the side view's top and bottom lines (z by x, every 2 cm), and the flank's half width by x and z
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "npc"))
import carpack  # noqa: E402
from carpack import CHROME, DEFAULT, GLASS, HEAD, MIRROR, PAINT, PLASTIC, PLATE, RUBBER, TAIL, TRIM, WINGS  # noqa: E402

OUT = ROOT / "models" / "fit"


def to_blender(p: np.ndarray) -> np.ndarray:
    """glTF's frame (x forward, y up, z right) to Blender's (x forward, y left, z up)"""
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1).astype(np.float32)


def polys(tris2d: np.ndarray, min_area: float, tol: float = 0.006) -> list[list[list[float]]]:
    """the union of 2D triangles as simplified outer rings, largest first"""
    if not len(tris2d):
        return []
    d1, d2 = tris2d[:, 1] - tris2d[:, 0], tris2d[:, 2] - tris2d[:, 0]
    ok = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) > 1e-9
    shapes = [Polygon(t) for t in tris2d[ok]]
    # (a hair of buffer joins triangles that only touch at a corner or a crack)
    u = unary_union([s.buffer(0.004, join_style=2) for s in shapes]).buffer(-0.004, join_style=2)
    parts = list(u.geoms) if isinstance(u, MultiPolygon) else [u]
    out = [p.simplify(tol) for p in parts if p.area >= min_area]
    out.sort(key=lambda p: -p.area)
    return [[[round(float(x), 4), round(float(y), 4)] for x, y in p.exterior.coords[:-1]] for p in out]


def reference(rec: dict) -> tuple[dict, dict]:
    # (the full cleaned car where the converter wrote one, --ref; else the near level, whose facets the rays then read)
    full = ROOT / "models" / "converted" / rec["id"] / f"{rec['id']}-ref.glb"
    r = carpack.load(rec, path=full if full.exists() else None)
    P = to_blender(r["pos"])
    T = r["tri"].astype(np.int32)
    part = r["part"].copy()
    wheel_t = r["wheel"][T].max(1) > 0
    col = carpack._srgb8(r["corner"].mean(1)[:, :3])
    cen = P[T].mean(1)
    e = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    area = 0.5 * np.linalg.norm(e, axis=1)
    fn = e / np.maximum(2 * area[:, None], 1e-12)
    lo, hi = P.min(0), P.max(0)
    H = float(np.percentile(P[:, 2], 99.7))
    lum = col.astype(np.float32) @ np.array([0.2126, 0.7152, 0.0722]) / 255

    # ---- the outside: no wheels, no cabin, no mirror (the rebuild makes its own)
    outside = ~wheel_t & ~np.isin(part, (TRIM, MIRROR))
    lm: dict = {"id": rec["id"], "role": rec["role"], "title": rec["title"]}
    band = (P[:, 2] > 0.3 * H) & (P[:, 2] < 0.55 * H)
    keep = np.unique(T[outside])
    flank = float(np.percentile(np.abs(P[np.intersect1d(np.nonzero(band)[0], keep), 1]), 98))
    lm["size"] = {"length": float(hi[0] - lo[0]), "front": float(hi[0]), "rear": float(lo[0]), "flank": flank, "height": H,
                  "width_mirrors": float(hi[1] - lo[1])}

    # ---- wheels (and everything in their cylinders out of the outside: a tyre the components did not find, the arch's
    # liner, the brakes)
    w = r["wmeta"]
    if w:
        tv = P[np.unique(T[wheel_t])]
        ay = np.abs(tv[:, 1])
        lm["wheels"] = {"axles": w["axles"], "r": w["r"], "track": w["track"], "inner": float(np.percentile(ay, 2)), "outer": float(np.percentile(ay, 98))}
        for xa in w["axles"]:
            outside &= ~(((cen[:, 0] - xa) ** 2 + (cen[:, 2] - w["r"]) ** 2 < (w["r"] + 0.03) ** 2) & (np.abs(cen[:, 1]) > lm["wheels"]["inner"] - 0.15))

    # ---- windows: the left side's glass from the side; the screens from above
    g = part == GLASS
    side = g & (fn[:, 1] > 0.45) & (cen[:, 1] > 0)
    # (a window is above the doors and tall enough to be one: a lamp's clear cover low on a corner is not)
    wins = [q for q in polys(P[T[side]][:, :, [0, 2]], 0.02)
            if min(p[1] for p in q) > 0.5 * H and max(p[1] for p in q) - min(p[1] for p in q) > 0.18]
    lm["windows"] = sorted(wins, key=lambda q: np.mean([p[0] for p in q]))
    high = cen[:, 2] > 0.6 * H
    for name, sel in (("windscreen", g & high & (fn[:, 0] > 0.3) & (cen[:, 0] > 0)), ("rear_screen", g & high & (fn[:, 0] < -0.3) & (cen[:, 0] < 0))):
        if sel.sum() < 2:
            continue
        # (the screen is the largest piece of that glass seen from above: a lamp's cover elsewhere is not part of it)
        top = polys(P[T[sel]][:, :, [0, 1]], 0.05)
        if not top:
            continue
        qx = np.array(top[0])
        x0, x1 = float(qx[:, 0].min()), float(qx[:, 0].max())
        v = P[np.unique(T[sel & (cen[:, 0] >= x0 - 0.01) & (cen[:, 0] <= x1 + 0.01)])]
        lm[name] = {"plan": top[0], "x": [x0, x1], "z": [float(np.percentile(v[:, 2], 2)), float(np.percentile(v[:, 2], 98))],
                    "half_width": float(np.abs(qx[:, 1]).max())}

    # ---- lamps (the left side's, seen from their end) and the grille
    for name, k, sgn in (("head", HEAD, 1), ("tail", TAIL, -1)):
        sel = (part == k) & (cen[:, 1] > -0.02)
        out = []
        for q in polys(P[T[sel]][:, :, [1, 2]], 0.002, 0.004)[:3]:
            inside = sel & (np.abs(cen[:, 1] - np.mean([p[0] for p in q])) < 0.5)
            out.append({"outline": q, "x": float(np.percentile(cen[inside, 0], 50 + 45 * sgn)) if inside.any() else float(hi[0] if sgn > 0 else lo[0])})
        lm[name] = out
    front = (cen[:, 0] > hi[0] - 0.45) & (fn[:, 0] > 0.35) & np.isin(part, (DEFAULT, PLASTIC, CHROME)) & (lum < 0.2) & outside & (cen[:, 2] < 0.75 * H)
    # (the grille as a whole, both halves: the union of what was found and its mirror)
    gt = P[T[front]][:, :, [1, 2]]
    lm["grille"] = polys(np.concatenate([gt, gt * np.array([-1.0, 1.0])]), 0.01, 0.01)[:3]

    # ---- the door mirrors: their box (the left one's), and out of the outside (the rebuild makes its own): what stands
    # out beyond the flank at mirror height ahead of the middle, on either side
    zone = lambda q: (np.abs(q[:, 1]) > flank + 0.012) & (q[:, 2] > 0.42 * H) & (q[:, 2] < 0.88 * H) & (q[:, 0] > lo[0] + 0.35 * (hi[0] - lo[0]))
    mir = zone(P) & (P[:, 1] > 0)
    if mir.sum() > 4:
        m = P[mir]
        lm["mirror"] = {"min": [float(v) for v in m.min(0)], "max": [float(v) for v in m.max(0)]}
        outside &= ~zone(cen)

    # ---- the side view's lines: the outside's top and bottom at each x (wheels out); the half width at each x and z
    o = P[np.unique(T[outside])]
    xs = np.arange(lo[0], hi[0] + 0.02, 0.02)
    k = np.clip(((o[:, 0] - lo[0]) / 0.02).astype(int), 0, len(xs) - 1)
    top = np.full(len(xs), np.nan); bot = np.full(len(xs), np.nan)
    np.fmax.at(top, k, o[:, 2]); np.fmin.at(bot, k, o[:, 2])
    lm["profile"] = {"x0": float(lo[0]), "dx": 0.02, "top": [round(float(v), 4) for v in top], "bottom": [round(float(v), 4) for v in bot]}

    ref = {"P": P, "T": T[outside], "part": part[outside].astype(np.uint8), "col": col[outside], "allT": T, "allpart": part.astype(np.uint8)}
    return lm, ref


def sheet(lm: dict, ref: dict, path: Path) -> None:
    """the reference from the side, from above and from the front, its landmarks over it"""
    from PIL import Image, ImageDraw
    P, T, col = ref["P"], ref["T"], ref["col"]
    S = 160                                              # pixels a metre
    L = lm["size"]["length"]
    W, Hh = 2 * max(1.1, lm["size"]["width_mirrors"] / 2), lm["size"]["height"] + 0.2
    views = [("side", 0, 2, L + 0.4, Hh, -1), ("top", 0, 1, L + 0.4, W, -1), ("front", 1, 2, W, Hh, 1)]
    ims = []
    for name, a, b, wv, hv, flip in views:
        im = Image.new("RGB", (int(wv * S), int(hv * S)), (236, 236, 232))
        d = ImageDraw.Draw(im)
        ca = 0.5 * (P[:, a].min() + P[:, a].max())
        to = lambda u, v: ((u - ca) * S + im.width / 2, im.height - (v + (0.1 if b == 2 else W / 2)) * S)
        # the far side first: triangles sorted by depth along the view
        depth = P[T].mean(1)[:, {("side"): 1, "top": 2, "front": 0}[name]]
        order = np.argsort(depth if name != "side" else -depth)
        for t in order[:: max(1, len(order) // 40000)]:
            q = [to(P[v, a], P[v, b]) for v in T[t]]
            d.polygon(q, fill=tuple(int(c) for c in col[t]))
        def line(pts, fill, w=3, closed=True):
            q = [to(u, v) for u, v in pts]
            if closed:
                q = q + q[:1]
            d.line(q, fill=fill, width=w)
        if name == "side":
            for poly in lm.get("windows", []):
                line(poly, (0, 120, 255))
            wh = lm.get("wheels")
            if wh:
                for xa in wh["axles"]:
                    c = to(xa, wh["r"]); rr = wh["r"] * S
                    d.ellipse([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], outline=(255, 0, 0), width=3)
            pr = lm["profile"]
            xs = pr["x0"] + pr["dx"] * np.arange(len(pr["top"]))
            line([(x, z) for x, z in zip(xs, pr["top"]) if z == z], (0, 160, 0), 2, False)
            line([(x, z) for x, z in zip(xs, pr["bottom"]) if z == z], (0, 160, 0), 2, False)
        if name == "top":
            for k in ("windscreen", "rear_screen"):
                if lm.get(k, {}).get("plan"):
                    line(lm[k]["plan"], (0, 120, 255))
            if lm.get("mirror"):
                m = lm["mirror"]; line([(m["min"][0], m["min"][1]), (m["max"][0], m["min"][1]), (m["max"][0], m["max"][1]), (m["min"][0], m["max"][1])], (255, 0, 255))
        if name == "front":
            for l in lm.get("head", []):
                line(l["outline"], (255, 200, 0))
            for l in lm.get("tail", []):
                line(l["outline"], (255, 0, 0))
            for g in lm.get("grille", []):
                line(g, (0, 200, 200))
        d.text((8, 8), f"{lm['title']}: {name}", fill=(0, 0, 0))
        ims.append(im)
    out = Image.new("RGB", (sum(i.width for i in ims) + 20 * len(ims), max(i.height for i in ims)), (255, 255, 255))
    x = 0
    for i in ims:
        out.paste(i, (x, 0)); x += i.width + 20
    out.save(path, quality=88)


def main() -> None:
    ids = [a for a in sys.argv[1:] if not a.startswith("--")]
    cat = json.loads((carpack.CARS / "cars.json").read_text())["cars"]
    for rec in cat:
        if ids and rec["id"] not in ids:
            continue
        lm, ref = reference(rec)
        d = OUT / rec["id"]
        d.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(d / "ref.npz", **ref)
        (d / "landmarks.json").write_text(json.dumps(lm, indent=1))
        if "--sheet" in sys.argv:
            sheet(lm, ref, d / "landmarks.jpg")
        print(f"{rec['id']}: {len(lm.get('windows', []))} side windows, {len(lm.get('head', []))} head and {len(lm.get('tail', []))} tail lamps, "
              f"{len(lm.get('grille', []))} grille openings, wheels {lm.get('wheels', {}).get('axles')}, flank {lm['size']['flank']:.2f} m")


if __name__ == "__main__":
    main()
