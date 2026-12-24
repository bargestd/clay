"""The road each city bridge carries, kept with the bridge (public/edits/world.json `bridges[].road.base`,
src/bridges/road.ts): what the road is made of in the city's index, read again from the one just baked. Kobina, 18 Dec
2026: "the bridge roads should be same as or inherit from regular roads not a special kind". Also, in the blocks' added
surfaces: the corners he filled by hand in the old packs' three asphalts ("Corner fill"): the city's one; and the raised
paving tools/roads/landingcarry.py (14 Nov 2026) laid over whole carriageways of a block, whose road surface it had taken
for a footway (`landing_*`, three quarters or more of it on the road): taken out. And the dropped kerbs laid at the zebras
(`zebra_*`) that took the direction of a median's end or a corner's kerb, running across their crossing: turned to the
road they are on (roads.py _tiles does so from 18 Dec on), unless changed by hand since.

  pipeline/.venv/bin/python tools/roads/onelook.py [--data=public/data/v1] [--dry]

A bridge's own look (set by hand) is never touched; a record already right is left as it is; safe to run again.
"""
import collections
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/roads"))
sys.path.insert(0, str(ROOT / "pipeline"))
from shapely import STRtree  # noqa: E402
from shapely.geometry import LineString, Point, Polygon  # noqa: E402

from bridgeseed import city_own  # noqa: E402
from editcarry import read_blocks  # noqa: E402

ASPHALTS = (0, 2)                      # the layers that are the city's asphalt now (1)
KEYS = ("class", "lanes", "laneWidth", "shoulderWidth", "oneWay", "base", "look", "surface", "sides", "furniture")   # road.ts ROAD_KEYS


def paved_roads(data, blocks):
    """the ids of the raised paving laid over the carriageways, by block"""
    keys = {k: [s for s in (b.get("surfaces") or {}).get("added") or [] if str(s.get("id", "")).startswith("landing_")] for k, b in blocks.items()}
    keys = {k: v for k, v in keys.items() if v}
    packs = read_blocks(data, {tuple(int(t) for t in k.split(",")) for k in keys})
    out = {}
    for k, ss in keys.items():
        pk = packs.get(tuple(int(t) for t in k.split(",")), {"surf": [], "kind": []})
        roads = [q for q, kind in zip(pk["surf"], pk["kind"]) if q is not None and kind == 0]
        for s in ss:
            p = Polygon(s["rings"][0], s["rings"][1:]).buffer(0)
            if sum(p.intersection(q).area for q in roads if q.intersects(p)) >= 0.75 * p.area:
                out.setdefault(k, {})[s["id"]] = p.area
    return out


def skewed_drops(idx, blocks):
    """(drop, its heading along the road) for each dropped kerb the pipeline laid at a zebra across its crossing"""
    rows = [r for r in idx["ways"] if r[8] >= 0 and r[2] >= 30 and len(r[9]) >= 4]
    lines = []
    for r in rows:
        x = y = 0
        pts = []
        for i in range(0, len(r[9]), 2):
            x, y = x + r[9][i], y + r[9][i + 1]
            pts.append((x * idx["q"], y * idx["q"]))
        lines.append(LineString(pts))
    tree = STRtree(lines)
    for b in blocks.values():
        for d in b.get("drops") or []:
            if d["id"] != f"zebra_{round(d['x'])}_{round(d['y'])}" or d.get("len") != 3 or d.get("slope") != 1.2:
                continue
            p = Point(d["x"], d["y"])
            # (the road whose edge it stands on: as far from its line as half its width)
            near = [(abs(lines[h].distance(p) - rows[h][2] / 20), h) for h in tree.query(p.buffer(12))]
            if not near or min(near)[0] > 1.5:
                continue
            g = lines[min(near)[1]]
            sd = g.project(p)
            q = g.interpolate(sd)
            a, c = g.interpolate(max(0.0, sd - 0.5)), g.interpolate(min(g.length, sd + 0.5))
            tx, ty = c.x - a.x, c.y - a.y
            n = math.hypot(tx, ty)
            if n < 1e-6:
                continue
            tx, ty = tx / n, ty / n
            if (d["x"] - q.x) * ty - (d["y"] - q.y) * tx < 0:         # (the road on its left)
                tx, ty = -tx, -ty
            h = math.radians(d["hd"])
            # (past a right angle it is another road's, between two close together: left as it is)
            if 0.0 < math.sin(h) * tx + math.cos(h) * ty < 0.906:
                yield d, round(math.degrees(math.atan2(tx, ty)) % 360.0, 1)


def main():
    opt = dict(a.lstrip("-").partition("=")[::2] for a in sys.argv[1:])
    data = ROOT / opt.get("data", "public/data/v1")
    idx = json.loads((data / "ways-edit.json").read_text())
    mats = collections.defaultdict(list)                             # way -> the layers of its pieces (src/editor/roadIndex.ts rows)
    for row in idx["ways"]:
        mats[row[0]].append(row[8])
    path = ROOT / "public/edits/world.json"
    raw = path.read_text()
    w = json.loads(raw)
    n = collections.Counter()
    for b in w["bridges"]:
        road = b.get("road")
        if road is None or not b["id"].startswith("city-"):
            continue
        look = road.get("look") or {}
        seeded = "base" not in road and list(look) == ["material"]      # (what it was made from, kept as its look until 18 Dec)
        have = collections.Counter(m for i in b.get("ways", []) for m in mats.get(i, ()) if m >= 0)
        if have:
            base = city_own(have.most_common(1)[0][0])
        else:                                                            # (a footbridge: no road of the index)
            was = road.get("base") or (look.get("material") if seeded else None)
            if was is None:
                continue
            base = "asphaltWorn" if was.startswith("asphalt") else was
        if not seeded and road.get("base") == base:
            continue
        n[f"{road.get('base') or look.get('material')} -> {base}"] += 1
        new = {**road, "base": base}
        if seeded:
            new.pop("look")
        b["road"] = {k: new[k] for k in KEYS if k in new} | {k: v for k, v in new.items() if k not in KEYS}
    for bl in w["blocks"].values():
        for s in ((bl.get("surfaces") or {}).get("added") or []):
            if s.get("name") == "Corner fill" and s.get("mat") in ASPHALTS:
                s["mat"] = 1
                n["corner fills"] += 1
    for k, gone in paved_roads(data, w["blocks"]).items():
        sf = w["blocks"][k]["surfaces"]
        sf["added"] = [s for s in sf["added"] if s.get("id") not in gone]
        n[f"m2 of raised paving over the roads of block {k}, {len(gone)} pieces"] += round(sum(gone.values()))
    for d, hd in list(skewed_drops(idx, w["blocks"])):
        if "list" in opt:
            print("   ", d["id"], d["hd"], "->", hd, "median" if d.get("level") else "side")
        d["hd"] = hd
        n["dropped kerbs turned to their road"] += 1
    for k, v in n.most_common():
        print(f"  {v:4d}  {k}")
    if not n:
        print("nothing to change")
    elif "dry" in opt:
        print("dry run: nothing written")
    else:
        if path.read_text() != raw:
            sys.exit("world.json changed while this ran: run it again")
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(w, indent=1, ensure_ascii=False) + "\n")
        tmp.replace(path)
        print("wrote", path.relative_to(ROOT))


if __name__ == "__main__":
    main()
