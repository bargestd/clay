"""The city's procedural bridges and flyovers made into bridges of nodes (src/bridges; Kobina, 12 Nov 2026: "the bridges
and interchanges that are not hand modelled ... almost all broken, have disconnected parts, stepped in places ... let's
fix it such that we can [make] it a path and nodes system too like roads").

Reads the roads stage's decks (roads.pkl: one record a road way a chunk, kind 0 a span on piers, 1 an approach on fill
between retaining walls; kind 2, the decks under hand-built models, and the railways' are left as they are), the roads'
and then the footways', paths', steps' and cycleways' (Kobina, 12 Nov 2026: "if they are bridges then designate them as
such and let me delete them"; not those under a footbridge's kit, nor those lying on a road bridge, whose footway the
road bridge carries), joins the pieces of each run into one line (pieces of one way across chunks, a span and its
approaches, ways that run on into each other where no other deck meets them), and writes each run as a bridge into
world.json `bridges`:
  - nodes where its shape needs them (3D Douglas-Peucker: 0.15 m in plan, 5 cm in height), where it goes from fill to
    open span and back, where a rail stops or starts, and along an open span every 28 m at most, each such node moved
    along the deck (up to 8 m) off the roads under it: a pier stands at each;
  - each node's height the deck's road surface (the pipeline's height, 10 cm down, as the game drew the decks), and
    `z0` the pipeline's height (the lanes' on it: the game knows the lanes and the old decks a bridge replaces by it);
  - width, lanes, one way, surface from the decks; the interchanges Street View shows with a parapet and steel railing
    (src/roads/interchange.ts EDGE) get that rail; portal piers under decks over 11 m wide, as the old decks had; a
    footway's: a parapet and railing, slender columns, no lamps, its heights as the stage laid them (steps climb);
  - each run of stretches on fill a retaining wall (`walls`, the nodes' `wall`), in the bridges' look until it is given
    its own in the editor.
With bridges on, the game draws none of the old decks of kinds 0 and 1 (src/gen/roads.ts deckOut): re-seed after a
roads rebuild.

    cd pipeline && uv run python ../tools/roads/bridgeseed.py [ROADS_PKL] [--world=../public/edits/world.json] [--dry]
    [--keep]   (keep bridges already in world.json that were drawn in the editor: ids not starting "city-")

A backup of world.json is written unless --dry: --backup=PATH (default beside it, world.json.before-bridges).
"""
from __future__ import annotations

import json
import pickle
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point, Polygon

ROOT = Path(__file__).resolve().parents[2]
PATHS = {15, 16, 17, 18, 19}
SNAP = 0.8          # ends this close (m) and
SNAP_Z = 1.0        # this close in height are the same point
PIER_EVERY = 28.0
PLAN_TOL, Z_TOL = 0.15, 0.05
BACKUP = ""
EDGE_RAIL = {"ic-circle", "ic-obetsebi", "ic-apenkwa", "ic-achimota"}


def args():
    pkl = ROOT / "pipeline/cache/stage/roads.pkl"
    world = ROOT / "public/edits/world.json"
    dry = keep = False
    for a in sys.argv[1:]:
        if a.startswith("--world="):
            world = Path(a[8:])
        elif a == "--dry":
            dry = True
        elif a.startswith("--backup="):
            global BACKUP
            BACKUP = a[9:]
        elif a == "--keep":
            keep = True
        else:
            pkl = Path(a)
    return pkl, world, dry, keep


def pieces(d, paths=False):
    """the deck records of the roads (or, `paths`, of the footways, paths, steps and cycleways): kinds 0 and 1"""
    out = []
    for ch in d["chunks"].values():
        for b in ch.get("bridges", []):
            cls = b["cls"]
            if not isinstance(cls, (int, np.integer)) and not str(cls).isdigit():
                continue
            if (int(cls) in PATHS) != paths or b["kind"] not in (0, 1):
                continue
            c = np.asarray(b["line"].coords, np.float64)[:, :2]
            out.append({"way": int(b["id"]), "xy": c, "z": np.asarray(b["z"], np.float64), "kind": int(b["kind"]),
                        "w": float(b["width"]), "lanes": int(b["lanes"]) & 127, "oneway": bool(b["oneway"]),
                        "mat": int(b["mat"]), "fl": np.asarray(b["flags"], np.uint8), "cls": int(cls)})
    return out


def flip(p):
    q = dict(p)
    q["xy"] = p["xy"][::-1].copy()
    q["z"] = p["z"][::-1].copy()
    fl = p["fl"][::-1].copy()
    # left and right change places
    q["fl"] = (fl & ~np.uint8(3)) | ((fl & 1) << 1) | ((fl & 2) >> 1)
    return q


def chains(ps):
    """runs of pieces joined end to end where exactly two ends meet and they run on into each other"""
    ends = []  # (piece, which end 0 start / 1 end)
    pts = []
    for i, p in enumerate(ps):
        for e in (0, 1):
            k = 0 if e == 0 else -1
            ends.append((i, e))
            pts.append((p["xy"][k][0], p["xy"][k][1], p["z"][k]))
    pts = np.asarray(pts)
    tree = shapely.STRtree([Point(x, y) for x, y, _ in pts])
    groups = []
    seen = set()
    for a in range(len(ends)):
        if a in seen:
            continue
        near = tree.query(Point(pts[a][0], pts[a][1]).buffer(SNAP))
        g = [b for b in near if abs(pts[b][2] - pts[a][2]) < SNAP_Z and np.hypot(*(pts[b][:2] - pts[a][:2])) < SNAP]
        for b in g:
            seen.add(b)
        groups.append(sorted(set(g) | {a}))

    def tangent(i, e):
        """the direction a piece leaves its end e, away from it"""
        xy = ps[i]["xy"]
        if e == 0:
            a, b = xy[0], xy[min(len(xy) - 1, 1)]
        else:
            a, b = xy[-1], xy[max(0, len(xy) - 2)]
        v = b - a
        return v / (np.hypot(*v) or 1)

    link = {}
    for g in groups:
        if len(g) != 2:
            continue
        (i, ei), (j, ej) = ends[g[0]], ends[g[1]]
        if i == j:
            continue
        a, b = ps[i], ps[j]
        if abs(a["w"] - b["w"]) > 1.5 or a["oneway"] != b["oneway"]:
            continue
        # (they run on: leaving the joint in opposite directions, within 40 degrees)
        if float(np.dot(tangent(i, ei), tangent(j, ej))) > -np.cos(np.radians(40)):
            continue
        link[(i, ei)] = (j, ej)
        link[(j, ej)] = (i, ei)

    used = set()
    out = []
    for s in range(len(ps)):
        if s in used:
            continue
        # walk back to an end of the run
        i, e = s, 0
        guard = 0
        while (i, e) in link and guard < len(ps):
            j, ej = link[(i, e)]
            if j == s:
                break
            i, e = j, 1 - ej
            guard += 1
        # now (i, e) is the run's start end: walk forward from it
        run = []
        cur, start = i, e
        while cur is not None and cur not in used:
            used.add(cur)
            run.append(ps[cur] if start == 0 else flip(ps[cur]))
            nxt = link.get((cur, 1 - start))
            if not nxt:
                break
            cur, start = nxt
        out.append(run)
    return out


def joined(run):
    """a run's pieces as one line: points, heights, flags per point, kind per segment"""
    xy, z, fl, kind = [], [], [], []
    for p in run:
        for k in range(len(p["xy"])):
            if xy and np.hypot(*(p["xy"][k] - xy[-1])) < 0.05:
                fl[-1] |= int(p["fl"][k])
                continue
            if xy:
                kind.append(p["kind"])
            xy.append(p["xy"][k].copy())
            z.append(float(p["z"][k]))
            fl.append(int(p["fl"][k]))
    return np.asarray(xy), np.asarray(z), np.asarray(fl, np.uint8), np.asarray(kind, np.uint8)


def dp(xy, z, keep):
    """Douglas-Peucker in plan and height between kept indices"""
    out = set(keep)
    ks = sorted(keep)
    for a, b in zip(ks, ks[1:]):
        stack = [(a, b)]
        while stack:
            i, j = stack.pop()
            if j - i < 2:
                continue
            p, q = xy[i], xy[j]
            d = q - p
            L2 = float(d @ d) or 1e-9
            worst, wk = 0.0, -1
            for k in range(i + 1, j):
                t = max(0.0, min(1.0, float((xy[k] - p) @ d) / L2))
                plan = np.hypot(*(xy[k] - (p + d * t)))
                # (heights by the distance along, as the game lays them)
                zz = abs(z[k] - (z[i] + (z[j] - z[i]) * t))
                e = max(plan / PLAN_TOL, zz / Z_TOL)
                if e > worst:
                    worst, wk = e, k
            if worst > 1:
                out.add(wk)
                stack += [(i, wk), (wk, j)]
    return sorted(out)


# the road on a bridge: a drawn road's data (src/bridges/road.ts roadFromSettings: the class by its lanes and width,
# lanes within the class's, the width shared out between them, what it is made of by the deck's surface layer, no
# sides), in the order the editor keeps its keys (src/bridges/road.ts ROAD_KEYS)
CLASS_LANES = {"track": (1, 2), "lane": (1, 2), "residential": (1, 4), "arterial": (2, 6)}
MATERIAL_OF_LAYER = {0: "asphalt", 1: "asphaltWorn", 2: "asphaltDusty", 3: "concrete", 4: "concreteOld", 5: "pavers", 6: "laterite", 7: "gravel"}
NO_SIDE = {"on": {"curb": False, "footway": False, "drain": False, "plants": False}}


def city_own(mat):
    """what the road a bridge carries is made of, as its record keeps it (src/bridges/road.ts `base`: what the deck is made
    of until its own look says otherwise); every asphalt is the city's one (src/roads/look.ts CITY_ASPHALT)"""
    m = MATERIAL_OF_LAYER.get(mat, "asphaltWorn")
    return "asphaltWorn" if m.startswith("asphalt") else m


def road_of(width, lanes, oneway, mat, footway):
    cls = "track" if footway or width < 4 else "arterial" if lanes >= 4 else "lane" if lanes <= 1 else "residential"
    lo, hi = CLASS_LANES[cls]
    n = min(hi, max(lo, int(lanes)))
    return {"class": cls, "lanes": n, "laneWidth": round(width / n, 3), "shoulderWidth": 0, "oneWay": bool(oneway),
            "base": city_own(mat), "sides": {"l": NO_SIDE, "r": NO_SIDE}}


def footbridge_zones():
    """the footbridges' zones (src/roads/structures.ts zones: a footbridge's footprint padded 30 m, where its kit stands
    and the pipeline's footway decks give way; a moved one's OSM site too; a hidden one none)"""
    sites = []
    for line in (ROOT / "src/roads/footbridges.gen.ts").read_text().splitlines():
        m = re.match(r"\s*(\{\"id\": \"fb-.*\}),?\s*$", line)
        if m:
            sites.append(json.loads(m.group(1)))
    edits = {}
    try:
        for e in json.loads((ROOT / "public/edits/city-edits.json").read_text()).get("structures", []):
            edits[e["id"]] = e
    except FileNotFoundError:
        pass

    def foot(st, x, y, heading, pad=30.0, su=1.0):
        us = [u * su for u, _ in st["path"]] + [st["main"][0] * su, st["main"][1] * su]
        vs = [v for _, v in st["path"]]
        u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
        ch, sh = np.cos(heading), np.sin(heading)
        return Polygon([(x + u * ch - v * sh, y + u * sh + v * ch) for u, v in ((u0 - pad, v0 - pad), (u1 + pad, v0 - pad), (u1 + pad, v1 + pad), (u0 - pad, v1 + pad))])

    out = []
    for st in sites:
        e = edits.get(st["id"], {})
        x, y, h = e.get("x", st["x"]), e.get("y", st["y"]), e.get("heading", st["heading"])
        if not e.get("hidden"):
            out.append(foot(st, x, y, h, 30, (e.get("scale") or [1])[0]))
        if (x, y, h) != (st["x"], st["y"], st["heading"]):
            out.append(foot(st, st["x"], st["y"], st["heading"]))
    return out


def road_decks(bridges):
    """the road bridges' decks as the game knows them: stations with their heights now and as made (z0), half widths"""
    sys.path.insert(0, str(ROOT / "pipeline"))
    from accra_pipeline import bridgepaths as bp
    out = []
    for b in bridges:
        t = bp.stations(b["nodes"])
        t["z0"] = bp.stations([{**n, "z": n.get("z0", n["z"])} for n in b["nodes"]])["z"]
        t["hw"] = b["road"]["lanes"] * b["road"]["laneWidth"] / 2
        out.append(t)
    lines = [shapely.LineString(np.c_[t["x"], t["y"]]) for t in out]
    return out, shapely.STRtree(lines)


def on_road_deck(p, decks, tree):
    """whether a footway's deck lies on a road bridge's (src/bridges/build.ts claimed, a narrow record: any of three
    points along it on the deck, at its height within 1.2 m now or as made): the road bridge carries it"""
    L = shapely.LineString(p["xy"])
    s = along(p["xy"])
    for f in (0.25, 0.5, 0.75):
        q = L.interpolate(f, normalized=True)
        pz = float(np.interp(f * s[-1], s, p["z"]))
        for k in tree.query(q.buffer(20)):
            t = decks[k]
            d = np.hypot(t["x"] - q.x, t["y"] - q.y)
            i = int(np.argmin(d))
            if d[i] <= t["hw"] + 1.5 and min(abs(t["z"][i] - pz), abs(t["z0"][i] - pz)) < 1.2:
                return True
    return False


GRADE = 0.08      # no climb steeper than this between nodes, where the ends allow
SAG_MAX = 120.0   # a dip in the deck shorter than this (m) is the data's, not the bridge's: filled level
RAISE_MAX = 4.0   # a node is raised this much at most


def cleaned(s, z):
    """A bridge's node heights made drivable, its ends kept (they meet roads or other decks): dips under SAG_MAX long
    filled level (a short bridge that sagged into the valley under it: the solver's ground-following), then low points
    raised so nothing climbs steeper than GRADE (the old decks did it at run time, makeDeck relax, and left the lanes
    on the steps). Returns the new heights."""
    z = np.asarray(z, np.float64).copy()
    n = len(z)
    if n < 3:
        return z
    orig = z.copy()
    # dips: runs of interior nodes under both their neighbours' levels
    i = 1
    while i < n - 1:
        if z[i] < z[i - 1] - 0.05:
            a = i - 1
            j = i
            while j < n - 1 and z[j] < z[a] - 0.05 and not (z[j + 1] >= z[a] - 0.05):
                j += 1
            # j + 1 is the first node back up to a's level (or the end)
            b = j + 1
            if b < n and z[b] >= z[a] - 0.05 and s[b] - s[a] <= SAG_MAX:
                lvl_a, lvl_b = z[a], z[b]
                for k in range(a + 1, b):
                    f = (s[k] - s[a]) / max(1e-9, s[b] - s[a])
                    z[k] = max(z[k], lvl_a + (lvl_b - lvl_a) * f)
            i = b
        else:
            i += 1
    # grades: where two nodes climb more than GRADE between them, the excess shared out (the lower node up three
    # quarters of it, the higher down a quarter: a deck keeps its clearance over what it crosses), the ends never moved;
    # repeated, so a climb too steep spreads along the line instead of piling up at a fixed end (raising low points
    # alone, as the old decks did at run time, left a cliff at the foot of a ramp). Where the ends themselves are too
    # far apart in height for GRADE, the line's own average climb is the limit
    G = max(GRADE, abs(z[-1] - z[0]) / max(1e-6, s[-1] - s[0]) * 1.05)
    for _ in range(600):
        worst = 0.0
        for k in range(n - 1):
            d = z[k + 1] - z[k]
            ex = abs(d) - G * (s[k + 1] - s[k])
            if ex <= 1e-4:
                continue
            worst = max(worst, ex)
            lo, hi = (k, k + 1) if d > 0 else (k + 1, k)
            fixed_lo, fixed_hi = lo in (0, n - 1), hi in (0, n - 1)
            if fixed_lo and fixed_hi:
                continue
            up = ex if fixed_hi else 0.0 if fixed_lo else 0.75 * ex
            z[lo] += up
            z[hi] -= ex - up
        if worst < 1e-3:
            break
    return np.clip(z, orig - RAISE_MAX, orig + RAISE_MAX)


def along(xy):
    return np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])


def at(xy, z, s, d):
    """point and height at distance d along"""
    i = int(np.clip(np.searchsorted(s, d) - 1, 0, len(s) - 2))
    f = (d - s[i]) / max(1e-9, s[i + 1] - s[i])
    f = min(1.0, max(0.0, f))
    return xy[i] + (xy[i + 1] - xy[i]) * f, z[i] + (z[i + 1] - z[i]) * f, i


def main():
    pkl, world, dry, keep = args()
    with open(pkl, "rb") as f:
        d = pickle.load(f)
    names = {}
    for w in d.get("ways", []):
        if w.get("name"):
            names[int(w["id"])] = w["name"]
    ps = pieces(d)
    print(f"deck pieces: {len(ps)} (kinds 0/1, roads)")
    # roads on the ground: piers keep off them
    polys = [s[0] for ch in d["chunks"].values() for s in ch.get("surfaces", []) if isinstance(s, tuple) and s[1] in (0, 3)]
    rtree = shapely.STRtree(polys)

    def in_road(x, y, r=1.0):
        g = Point(x, y).buffer(r, 8)
        return any(polys[k].intersects(g) for k in rtree.query(g))

    # the interchanges whose railings are a parapet with steel rails
    kit_zones = []
    gen = (ROOT / "src/roads/interchanges.gen.ts").read_text()
    for line in gen.splitlines():
        m = re.match(r"\s*(\{\"id\":\"(ic-[^\"]+)\".*\}),?\s*$", line)
        if m and m.group(2) in EDGE_RAIL:
            site = json.loads(m.group(1))
            kit_zones.append(Polygon([(site["x"] + u, site["y"] + v) for u, v in site["zone"]]))

    stats = defaultdict(int)
    bridges = make(chains(ps), False, names, in_road, kit_zones, stats)
    # the footways', paths', steps' and cycleways' decks (Kobina, 12 Nov 2026, of one beside a bridge: "why can't I
    # select and delete it ... if they are bridges then designate them as such and let me delete them"): those under a
    # footbridge's kit and those lying on a road bridge (its footway, which the road bridge carries) left out
    zones = footbridge_zones()
    decks, dtree = road_decks(bridges)
    pp = []
    for p in pieces(d, True):
        line = shapely.LineString(p["xy"])
        if p["w"] <= 6.5 and any(z.intersects(line) for z in zones):
            stats["footways under footbridges"] += 1
            continue
        if on_road_deck(p, decks, dtree):
            stats["footways on road bridges"] += 1
            continue
        pp.append(p)
    print(f"footway deck pieces: {len(pp)} of their own")
    bridges += make(chains(pp), True, names, in_road, kit_zones, stats)
    print(dict(stats))
    write(world, bridges, dry, keep)


def make(runs, paths, names, in_road, kit_zones, stats):
    """the runs as bridges: a road's (its width, lanes, rails as its decks had) or a footway's (narrow, a parapet and
    railing, slender columns, no lamps); each stretch on fill a retaining wall's, a wall a run of them"""
    bridges = []
    for run in runs:
        xy, z, fl, kind = joined(run)
        if len(xy) < 2:
            continue
        s = along(xy)
        if s[-1] < 4:
            stats["short"] += 1
            continue
        # nodes it must have: ends, fill/span boundaries, rail changes
        keep = {0, len(xy) - 1}
        for k in range(1, len(kind)):
            if kind[k] != kind[k - 1]:
                keep.add(k)
        for k in range(1, len(fl)):
            if (fl[k] & 3) != (fl[k - 1] & 3):
                keep.add(k)
        idx = dp(xy, z, keep)
        nodes = [{"s": float(s[k]), "xy": xy[k], "z": float(z[k]), "k": k, "pier": None} for k in idx]
        # piers: along open spans every PIER_EVERY at most, off the roads under them
        out = []
        for a, b in zip(nodes, nodes[1:]):
            out.append(a)
            seg_kind = kind[min(a["k"], len(kind) - 1)]
            if seg_kind != 0:
                continue
            L = b["s"] - a["s"]
            m = int(np.ceil(L / PIER_EVERY - 1e-6))
            for q in range(1, m):
                d0 = a["s"] + L * q / m
                put = None
                for off in (0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8):
                    dd = d0 + off
                    if dd < a["s"] + 4 or dd > b["s"] - 4:
                        continue
                    p, zz, i = at(xy, z, s, dd)
                    if not in_road(p[0], p[1]):
                        put = {"s": dd, "xy": p, "z": float(zz), "k": i, "pier": None}
                        break
                if put:
                    out.append(put)
                else:
                    stats["pier blocked"] += 1
        out.append(nodes[-1])
        # a shape node standing in a road under an open span: no pier there
        for n in out[1:-1]:
            k = min(n["k"], len(kind) - 1)
            if kind[k] == 0 and in_road(n["xy"][0], n["xy"][1], 0.6):
                n["pier"] = {"off": True}
                stats["pier off"] += 1
        p0 = run[0]
        W = float(np.median([p["w"] for p in run]))
        line = shapely.LineString(xy)
        rail = "parapet" if any(zn.intersects(line) for zn in kit_zones) else "fshape"
        # heights made drivable (the road surface: the pipeline's, 10 cm down, as the game drew it)
        sn = np.asarray([n["s"] for n in out])
        # (a footway's as the pipeline laid it: no car climbs it, and steps climb steeply)
        zc = np.asarray([n["z"] - 0.1 for n in out]) if paths else cleaned(sn, [n["z"] - 0.1 for n in out])
        moved = np.abs(zc - (np.asarray([n["z"] for n in out]) - 0.1))
        if moved.max() > 0.01:
            stats["bridges eased"] += 1
            stats["nodes eased"] += int((moved > 0.01).sum())
            stats["most eased cm"] = max(stats["most eased cm"], int(moved.max() * 100))
        recs = []
        for ni, n in enumerate(out):
            k = min(n["k"], len(kind) - 1)
            # (the run from this node to the next: its kind and rails as at its first original point)
            k0 = n["k"]
            rec = {"x": round(float(n["xy"][0]), 2), "y": round(float(n["xy"][1]), 2), "z": round(float(zc[ni]), 3), "z0": round(n["z"], 3)}
            rec["fill"] = bool(kind[k] == 1)
            f = int(fl[min(k0, len(fl) - 1)])
            if f & 1:
                rec["noL"] = True
            if f & 2:
                rec["noR"] = True
            if n["pier"]:
                rec["pier"] = n["pier"]
            recs.append(rec)
        # (the last node's run is none: its fill and rails mean nothing)
        for key in ("fill", "noL", "noR"):
            recs[-1].pop(key, None)
        # each run of stretches on fill a retaining wall (in the bridges' look until it is given its own)
        walls = []
        for k, rec in enumerate(recs[:-1]):
            if rec.pop("fill", False):
                if not (k > 0 and recs[k - 1].get("wall")):
                    walls.append({"id": f"w{len(walls) + 1}"})
                rec["wall"] = walls[-1]["id"]
        if paths:
            settings = {"railL": "parapet", "railR": "parapet", "lights": 0, "deck": {"kind": "slab", "depth": 0}, "pierMin": 1.5,
                        "pier": {"shape": "column", "width": 0.7, "thick": 0.7, "capStyle": "box", "cap": 0.5, "reach": 0.6, "bearings": False}}
        else:
            settings = {"railL": rail, "railR": rail}
            if W > 11:
                settings["pier"] = {"shape": "portal", "capStyle": "box", "columns": 2, "reach": 0.6, "cap": 1.6, "width": 1.3, "thick": 1.3}
            if W < 5.5:
                settings["lights"] = 0
        road = road_of(W, 1 if paths else max(1, p0["lanes"]), bool(p0["oneway"]), int(p0["mat"]), paths)
        ways = []
        for p in run:
            if p["way"] not in ways:
                ways.append(p["way"])
        name = next((names[w] for w in ways if w in names), None)
        has_span = bool((kind == 0).any())
        bid = f"city-{ways[0]}"
        while any(b["id"] == bid for b in bridges):
            bid += "b"
        what = ("Footway bridge" if has_span else "Footway ramp") if paths else ("Bridge" if has_span else "Ramp")
        b = {"id": bid, "name": f"{what}{': ' + name if name else ''}", "nodes": recs, "settings": settings, "road": road, "ways": ways}
        if walls:
            b["walls"] = walls
        bridges.append(b)
        stats["footway bridges" if paths else "bridges"] += 1
        stats["nodes"] += len(recs)
        stats["metres"] += int(s[-1])
    return bridges


def write(world, bridges, dry, keep):
    if dry:
        return
    text = world.read_text()
    w = json.loads(text)
    backup = Path(BACKUP) if BACKUP else world.parent / "world.json.before-bridges"
    backup.write_text(text)
    print(f"backup: {backup}")
    had = w.get("bridges", [])
    mine = [b for b in had if not str(b.get("id", "")).startswith("city-")] if keep else []
    w["bridges"] = bridges + mine
    # (as the editor writes it: JSON.stringify(data, null, 1), so a later save changes nothing else)
    import subprocess
    subprocess.run(["node", "-e", "const fs=require('fs');const p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')),null,1)+'\\n')", str(world)],
                   input=json.dumps(w, ensure_ascii=False), text=True, check=True)
    print(f"wrote {len(bridges)} city bridges (+{len(mine)} kept) into {world}")


if __name__ == "__main__":
    main()
