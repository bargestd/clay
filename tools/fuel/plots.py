"""The fuel stations' plots -> src/fuel/stations.gen.ts (Kobina, 1 Jan 2027; docs/research/fuel-stations/README.md).

Reads the stations as found (tools/fuel/found.json, by stations.py) with the building, road and wall stages, and decides for each, once:

  company  one of the city's twelve (src/fuel/atlas.ts COMPANIES): a real company's stations all go to the same one, those of no company to the smaller ones
  islands  as many as leave a car 5.6 m between them: 6.85 m from one to the next
  shop     the nearest existing footprint of a shop's size beside or behind the canopy, its front turned to the canopy; else a free rectangle there; else a
           cashier's cabin; else none. Walked into at the larger stations of the larger companies, stocked behind its glass at the rest, some shuttered
  ground   the canopy with room to drive round it, out to the carriageway's edge and round the shop, less every road, building, wall and railway
  kerbs    where the city has a kerb between it and the road, two stretches of it lowered

Run from pipeline/ (about a minute):  PYTHONPATH=. uv run python ../tools/fuel/plots.py
"""
from __future__ import annotations

import json
import math
import pickle
import re
from collections import Counter
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]
STAGE = ROOT / "pipeline/cache/stage"
OUT = ROOT / "src/fuel/stations.gen.ts"
SRC = {0: "w", 1: "r", 2: "ob", 3: "p"}
MAIN = {"goil": "boilmax", "total": "subtotal", "shell": "snail", "star": "onestar", "puma": "bushcat", "allied": "allegedly", "frimps": "skimps",
        "petrosol": "petrosorry", "gulf": "gulp", "zen": "zzzen", "topoil": "topup", "lucky": "goodluck"}
SMALL = ["allegedly", "skimps", "petrosorry", "gulp", "zzzen", "topup", "goodluck", "bushcat", "onestar"]
BIG = {"boilmax", "subtotal", "snail", "bushcat", "onestar", "gulp"}
PITCH = 6.85          # a lane of 5.6 m and an island of 1.25
ASPHALTS = (0, 1, 2, 3, 4, 8)


def seed(s: str) -> int:
    """src/fuel/seed.ts seedOf"""
    h = 2166136261
    for c in s:
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    return h


def axes(brg: float):
    t = math.radians(brg)
    return (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))


def rect(cx, cy, l, d, brg) -> Polygon:
    (ux, uy), (vx, vy) = axes(brg)
    return Polygon([(cx + ux * a * l / 2 + vx * b * d / 2, cy + uy * a * l / 2 + vy * b * d / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def obb(p):
    r = p.minimum_rotated_rectangle
    c = list(r.exterior.coords)[:4]
    e = [(c[1][0] - c[0][0], c[1][1] - c[0][1]), (c[2][0] - c[1][0], c[2][1] - c[1][1])]
    l = [math.hypot(*v) for v in e]
    k = 0 if l[0] >= l[1] else 1
    return r.centroid.x, r.centroid.y, l[k], l[1 - k], math.degrees(math.atan2(*e[k])) % 180


def islands(row) -> list[int]:
    L, D = row["L"], row["D"]
    if L <= 0:
        return [1, 1]
    if row["b"] == "boilmax":
        return [2 if D >= 16 else 1, max(1, min(6, int(L / PITCH)))]
    rows = max(1, min(4, int(D / PITCH)))
    per = max(1, round(L / 11))
    while per > 1 and L / per < 6:
        per -= 1
    return [rows, per]


def area_at(x: float, y: float, places: list[dict]) -> str | None:
    """the part of the city a point is in, as Accra names it: the nearest suburb (places.json type 0: Tabora, Abeka, Lapaz) within
    1.5 km, else the nearest smaller place (a village, a hamlet) within 1.5 km, else a suburb within 3 km, else (out at the
    city's edges) the nearest of any within 10 km"""
    for kinds, reach in (((0,), 1500), ((1, 2), 1500), ((0,), 3000), ((0, 1, 2), 10000)):
        d, n = min(((math.hypot(p["x"] - x, p["y"] - y), p["n"]) for p in places if p["t"] in kinds), key=lambda q: q[0], default=(math.inf, None))
        if d < reach:
            return n
    return None


def main() -> None:
    rows = json.loads((ROOT / "tools/fuel/found.json").read_text())
    world = json.loads((ROOT / "public/edits/world.json").read_text())
    places = json.loads((ROOT / "public/data/v1/places.json").read_text())
    byname = {p["n"].lower(): p["n"] for p in places if p["t"] <= 2}
    kept = set()
    for b in world["blocks"].values():
        kept |= set((b.get("buildings") or {}).keys())
    for f in (ROOT / "src/hero").rglob("*.ts"):
        if f.name != "names.gen.ts":
            kept |= set(re.findall(r"'((?:w|r|p)\d+|ob@-?[\d.]+,-?[\d.]+)'", f.read_text()))

    near = unary_union([Point(r["x"], r["y"]).buffer(70, 8) for r in rows])
    shapely.prepare(near)

    def tree(geoms):
        g = [q for q in geoms if q is not None and not q.is_empty]
        g = list(np.array(g, dtype=object)[shapely.intersects(near, np.array(g, dtype=object))]) if g else []
        return g, STRtree(g)

    def around(t, g):
        return [t[0][i] for i in t[1].query(g, predicate="intersects")]

    bt = pickle.load(open(STAGE / "buildings_t.pkl", "rb"))["buildings"]
    bp = np.array([b["poly"] for b in bt], dtype=object)
    hit = np.flatnonzero(shapely.intersects(near, bp))
    builds = [(bp[i], bt[i]) for i in hit]
    btree = STRtree([b[0] for b in builds])
    del bt
    fid = lambda b: SRC[b["src"]] + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
    rd = pickle.load(open(STAGE / "roads.pkl", "rb"))["chunks"]
    cells = {(int(math.floor(r["x"] / 500)) + i, int(math.floor(r["y"] / 500)) + j) for r in rows for i in (-1, 0, 1) for j in (-1, 0, 1)}
    some = [c for c in rd.values()]
    ways = tree([p for c in some for p, m in c["surfaces"] if m in ASPHALTS])
    earth = tree([p for c in some for p, m in c["surfaces"] if m not in ASPHALTS] + [p for c in some for p, *_ in c["shoulders"]])
    walks = tree([s[0] if isinstance(s, tuple) else s for c in some for s in c["sidewalks"]])
    kerbs = tree([k[0] for c in some for k in c["kerbs"]])
    rails = tree([(k[0] if isinstance(k, tuple) else k) for c in some for k in c["rails"]])
    decks = tree([(k[0] if isinstance(k, tuple) else k) for c in some for k in (*c["medians"],)])
    del rd, some
    wl = pickle.load(open(STAGE / "walls.pkl", "rb"))["walls"]
    first = shapely.points(np.array([w["xy"][0] for w in wl]))
    walls = tree([LineString(wl[i]["xy"]) for i in np.flatnonzero(shapely.intersects(near, first)) if len(wl[i]["xy"]) >= 2])
    del wl
    print(len(builds), "footprints,", len(ways[0]), "carriageways,", len(walks[0]), "pavements,", len(kerbs[0]), "kerbs,", len(walls[0]), "walls near the stations", flush=True)

    out, taken, stat, made = [], set(), Counter(), []
    mine = {f for r in rows for f in [r.get("fp"), *r.get("fx", [])] if f}
    for r in rows:
        sd = seed(r["id"])
        ed = (world.get("fuel") or {}).get(r["id"], {})
        b = MAIN.get(r["b"]) or SMALL[(sd if r["b"] == "generic" else seed(r["b"])) % len(SMALL)]
        row = {"id": r["id"], "b": b}
        # the place its own name says, where that is a place
        own = re.sub(r"\b(fuel|filling|service|gas|petrol|oil|energies|energy|station|stn|ltd|limited|company|ghana|goil|total|totalenergies|shell|star|puma|allied)\b", " ", r.get("n", ""), flags=re.I)
        words = re.sub(r"[^\w' ]+", " ", own).split()
        for n in range(len(words), 0, -1):
            m = next((byname[" ".join(words[a:a + n]).lower()] for a in range(len(words) - n + 1) if " ".join(words[a:a + n]).lower() in byname), None)
            if m and len(m) > 3:
                row["n"] = m
                break
        # (else the one it stands in: what it is called in Fly-to and on the map)
        if "n" not in row and (at := area_at(r["x"], r["y"], places)):
            row["n"] = at
        if "fp" in r:
            row["fp"] = r["fp"]
        fx = list(r.get("fx", []))
        for k in ("x", "y", "L", "D", "h", "H"):
            row[k] = r[k]
        row["H"] = max(r["H"], 4.7)
        row["i"] = islands(row)
        if b == "boilmax" and ((sd >> 4) % 5 < 2 or row["D"] < 6 or row["L"] < 7):
            row["f"] = "flat"
        at = {**row, **{k: v for k, v in ed.items() if k in ("x", "y", "L", "D", "h")}}
        x, y, L, D, h = at["x"], at["y"], at["L"] or 8 * row["i"][1], at["D"] or 7 * row["i"][0], at["h"]
        can = rect(x, y, L, D, h)
        c = Point(x, y)
        zone = c.buffer(70)
        road = unary_union(around(ways, zone)) if around(ways, zone) else Polygon()
        blds = [(builds[i][0], fid(builds[i][1]), builds[i][1]) for i in btree.query(zone, predicate="intersects")]
        mine_here = {row.get("fp"), *fx}
        # which way the road is
        q = shapely.shortest_line(c, road).coords[1] if not road.is_empty else (x, y + 30)
        dx, dy = q[0] - x, q[1] - y
        dr = math.hypot(dx, dy) or 1.0
        face = (dx / dr, dy / dr)

        # ---- the shop
        shop = None
        solid = [p for p, i, _ in blds if i not in mine_here]
        reach = lambda s: LineString([(x, y), (s.centroid.x, s.centroid.y)])
        # (a wall that stays between it and the pumps: those within 5 m of the canopy are taken out of the forecourt, the others are not)
        far_walls = [s for s in around(walls, zone) if s.distance(can) > 5]
        walled = lambda s: any(o.intersects(reach(s)) for o in far_walls)
        cand = []
        for p, i, meta in blds:
            if i in mine or i in taken or i in kept or not 26 <= p.area <= 240 or meta["height"] > 8 or p.area / p.minimum_rotated_rectangle.area < 0.8:
                continue
            sx, sy, sl, sdp, sh = obb(p)
            gap = p.distance(can)
            if not 4.2 <= gap <= 20 or sl > 22 or sdp < 3.6 or sl / sdp > 4 or road.intersects(reach(p)) or walled(p):
                continue
            # the side that looks at the canopy is its front
            best = max(((math.sin(math.radians(a)) * (x - sx) + math.cos(math.radians(a)) * (y - sy), a) for a in (sh, sh + 90, sh + 180, sh + 270)))[1] % 360
            w, d = (sl, sdp) if round((best - sh) / 90) % 2 == 1 else (sdp, sl)
            if w < 4.6 or any(o.intersection(rect(sx + math.sin(math.radians(best)) * (d / 2 + 2), sy + math.cos(math.radians(best)) * (d / 2 + 2), w * 0.7, 3.6, best)).area > 1.5 for o in solid):
                continue
            behind = -((sx - x) * face[0] + (sy - y) * face[1])
            cand.append((gap - 0.25 * behind, i, sx, sy, best, min(w, 16.0), min(d, 10.0)))
        if cand:
            _, i, sx, sy, sh, w, d = min(cand)
            shop = [sx, sy, sh, w, d]
            fx.append(i)
            taken.add(i)
            stat["shop from a footprint"] += 1
        else:
            near_walls = around(walls, zone)
            # (its back to a road, where the traffic would see nothing but its back wall, only where no size of it finds another place)
            last = None
            for w, d, gap in ((12.0, 7.0, 6.6), (9.0, 6.0, 6.2), (7.0, 5.0, 5.8), (3.0, 2.4, 4.6)):
                spots = []
                for k in range(4):
                    a = h + 90 * k
                    (sx, sy), _ = axes(a)
                    half = L / 2 if k % 2 == 0 else D / 2
                    (ox, oy), _ = axes(a + 90)
                    for off in (0.0, 3.0, -3.0, 6.0, -6.0):
                        px, py = x + sx * (half + gap + d / 2) + ox * off, y + sy * (half + gap + d / 2) + oy * off
                        g = rect(px, py, w, d, a + 90)
                        if (sx * face[0] + sy * face[1]) > 0.55 or any(o.distance(g) < 0.5 for o in solid) or road.distance(g) < 3 or any(o.distance(g) < 1.5 for o, *_ in made) or road.intersects(reach(g)) or walled(g):
                            continue
                        if any(s.intersects(g.buffer(0.4)) for s in near_walls) or any(s.distance(g) < 4 for s in around(rails, zone)):
                            continue
                        back = road.intersects(LineString([(px, py), (px + sx * (d / 2 + 16), py + sy * (d / 2 + 16))]).buffer(w * 0.3, cap_style="flat"))
                        spots.append((sx * face[0] + sy * face[1] + abs(off) * 0.05 + 4 * back, px, py, (a + 180) % 360))
                if spots and min(spots)[0] > 2.5:
                    last = last or (min(spots), w, d)
                    spots = []
                if not spots and last and w < 4:
                    spots, w, d = [last[0]], last[1], last[2]
                    stat["shop with its back to a road"] += 1
                if spots:
                    _, px, py, a = min(spots)
                    shop = [px, py, a, w, d]
                    stat["shop on free ground" if w > 4 else "cabin"] += 1
                    break
            else:
                stat["no shop"] += 1
        n_pumps = row["i"][0] * row["i"][1]
        if shop:
            w, d = shop[3], shop[4]
            kind = "kiosk" if w < 4.5 else "open" if b in BIG and w * d >= 50 and n_pumps >= 2 else "shut" if (sd >> 12) % 9 == 0 else "glass"
            if b in BIG and kind == "glass" and w * d >= 62:
                kind = "open"
            stat[kind] += 1
            row["s"] = [kind, round(shop[0], 1), round(shop[1], 1), round(shop[2], 1), round(w, 1), round(d, 1)]
        if fx:
            row["fx"] = fx

        # ---- the ground
        want = [can.buffer(5.6, join_style="mitre")]
        side = axes(h)
        along, across = (L / 2 + 5, D / 2 + 5)
        ext = abs(side[0][0] * -face[1] + side[0][1] * face[0]) * along + abs(side[1][0] * -face[1] + side[1][1] * face[0]) * across
        n2 = (-face[1], face[0])
        if dr < 45:
            want.append(Polygon([(x + n2[0] * ext, y + n2[1] * ext), (x - n2[0] * ext, y - n2[1] * ext), (q[0] - n2[0] * ext + face[0] * 6, q[1] - n2[1] * ext + face[1] * 6), (q[0] + n2[0] * ext + face[0] * 6, q[1] + n2[1] * ext + face[1] * 6)]))
        if shop:
            sr = rect(shop[0], shop[1], shop[3], shop[4], shop[2] + 90)
            want.append(unary_union([sr.buffer(1.2, join_style="mitre"), can]).convex_hull)
        g = unary_union(want)
        pave = [p for p in around(walks, g)]
        cut = [p.buffer(0.25, join_style="mitre") for p, i, _ in blds if i not in fx and i != row.get("fp")]
        cut += [s.buffer(0.3) for s in around(walls, g) if s.distance(can) > 5] + [s.buffer(3.2) for s in around(rails, g)] + [m for m in around(decks, g)] + pave + [m[1] for m in made if m[1].intersects(g)]
        cut = unary_union(cut)
        g = g.difference(unary_union([cut, road.buffer(0.02)]))
        # the piece the canopy is on, with no slivers
        g = g.buffer(-0.6, join_style="mitre").buffer(0.6, join_style="mitre")
        parts = list(g.geoms) if hasattr(g, "geoms") else [g]
        parts = [p for p in parts if p.area > 30 and p.intersects(can)]
        if parts:
            p = max(parts, key=lambda p: p.intersection(can).area)
            # (up to the road's own edge and a hand over it: a drawn surface cuts the road away under it, and a strip of soil left between the two shows. What is thinner than 1.8 m between them is paved)
            by = road.intersection(p.buffer(12))
            p = unary_union([p, by]).buffer(0.9).buffer(-0.9).difference(unary_union([cut, road.buffer(-0.12)])) if not by.is_empty else p
            p = p.buffer(-0.3, join_style="mitre").buffer(0.3, join_style="mitre")
            p = max(p.geoms, key=lambda q: q.intersection(can).area) if hasattr(p, "geoms") else p
            ring = Polygon(p.exterior).simplify(0.12)
            if ring.is_valid and ring.area > 60:
                pts = [[round(a, 1), round(e, 1)] for a, e in shapely.geometry.polygon.orient(ring).exterior.coords[:-1]]
                u = (sd >> 16) % 100
                mat = 5 if u < 45 else (8 if u < 55 else 3 if u < 68 else 4) if u < 80 else 1
                row["g"] = {"m": mat, "ring": pts}
                stat["ground"] += 1
                stat["corners"] += len(pts)
                made.append((rect(x, y, L, D, h), ring))
                # ---- the pavement let down at two places between it and the road
                if pave and dr < 45:
                    walk = unary_union(pave)
                    lower = []
                    for s in (-1, 1):
                        o = max(4.5, ext - 5.5)
                        a = (x + n2[0] * s * o, y + n2[1] * s * o)
                        ray = LineString([a, (a[0] + face[0] * 48, a[1] + face[1] * 48)])
                        over = ray.intersection(walk)
                        ks = [k for k in around(kerbs, ray.buffer(0.1))]
                        if over.is_empty or not ks:
                            continue
                        # the kerb nearest the road that the way out crosses, along which the road is on its left
                        hits = [(pt.distance(Point(a)), pt, k) for k in ks for pt in [k.intersection(ray)] if pt.geom_type == "Point"]
                        hits = [t for t in hits if t[1].distance(road) < 0.6]
                        if not hits:
                            continue
                        _, pt, k = min(hits, key=lambda t: t[0])
                        m = k.project(pt)
                        p0, p1 = k.interpolate(max(0, m - 1)), k.interpolate(min(k.length, m + 1))
                        lower.append([round(pt.x, 1), round(pt.y, 1), round(math.degrees(math.atan2(p1.x - p0.x, p1.y - p0.y)) % 360, 1), 7.0, round(min(6.0, over.length + 0.3), 1)])
                    if lower:
                        row["k"] = lower
                        stat["lowered kerbs"] += len(lower)
        else:
            stat["no ground"] += 1
        for k in ("t", "e"):
            if k in r:
                row[k] = r[k]
        stat[b] += 1
        out.append(row)
    print(dict(stat))
    body = ",\n".join("  " + json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in out)
    OUT.write_text("// Generated by tools/fuel/plots.py from the stations as OpenStreetMap has them (tools/fuel/found.json) and the building, road and wall stages: do not edit (what\n"
                   "// changes at one station goes in src/fuel/overrides.ts, or is made in the editor). The fields: src/fuel/types.ts StationRow.\n"
                   "import type { StationRow } from './types';\n\n"
                   f"export const STATIONS: StationRow[] = [\n{body},\n];\n")
    print(len(out), "stations,", round(OUT.stat().st_size / 1024), "KB ->", OUT)
    from sites import write
    write()


if __name__ == "__main__":
    main()
