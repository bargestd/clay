"""public/data/v1/ways-edit.json (the editor's road index, version 2: roads.py write_edit_index) from what the last roads
run left, without running it. The ways are laid out as that run laid them out (roads.way_pieces over osm.pkl, with the
node edits and the stretches it baked: ways-baked.json "nodes" and "roads"), then:
  - the main roads, tertiaries and links take their lines and node ids from the stage's roads.pkl (as the stage left
    them: carriageways moved apart, welded at bridges); their surface from ways.json (tertiaries, links) or, as the
    stage gives the main roads, from their tags and class;
  - the minor roads take their class, width and surface from ways.json, and their lines and node ids as laid out (before
    the buildings beside them narrowed them; ways.json itself only has them simplified to 2 m).
The cross-sections are in neither file: `prof` is null. The next roads run writes the file itself, from every road as
it lays it out (with `prof`).

    cd pipeline && uv run python ../tools/editor/edit_index.py --out=<path> [--stage=<dir>] [--v1=<dir>]

--stage: where roads.pkl and osm.pkl are (default pipeline/cache/stage); --v1: where ways.json and ways-baked.json are
(default public/data/v1); --out: the index to write (default public/data/v1/ways-edit.json).
"""
import argparse
import json
import pickle
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
from accra_pipeline import roads  # noqa: E402
from accra_pipeline.fetch import CACHE  # noqa: E402
from accra_pipeline.frame import in_detail, region_geom  # noqa: E402

V1 = CACHE.parent.parent / "public" / "data" / "v1"
MINOR = (4, 9, 10, 11, 12, 13, 14)          # the classes of ways.json (roads.py write_way_index)

ap = argparse.ArgumentParser()
ap.add_argument("--out", default=str(V1 / "ways-edit.json"))
ap.add_argument("--stage", default=str(CACHE / "stage"))
ap.add_argument("--v1", default=str(V1))
args = ap.parse_args()
stage, v1 = Path(args.stage), Path(args.v1)

meta = pickle.load(open(stage / "roads.pkl", "rb"))["ways"]
osm = pickle.load(open(stage / "osm.pkl", "rb"))
minor = json.loads((v1 / "ways.json").read_text())["ways"]
baked = json.loads((v1 / "ways-baked.json").read_text()) if (v1 / "ways-baked.json").exists() else {}

# the ways as the run laid them out
stats = Counter()
osm_roads, _pts = osm["roads"], osm["points"]
nedits = roads.node_edits(baked.get("nodes", []))
if nedits:
    osm_roads, _pts = roads.apply_node_edits(osm_roads, _pts, nedits, stats)
    osm_roads, attached = roads.attach_ends(osm_roads, nedits, stats)
surf_by_hand = {int(r[0]): roads.OVERRIDE_TAG[r[1]] for r in baked.get("baked", []) if r[1] in roads.OVERRIDE_TAG}
pieces = list(roads.way_pieces(osm_roads, region_geom(150.0), roads.road_edits(baked.get("roads", [])), {}, stats))


def lanes(t: dict, cls: int, oneway: bool, ow: bool, edit) -> int:
    n = roads.lanes_of(t, cls, ow, roads.way_width(t, cls, oneway))
    return max(1, min(12, int(edit["lanes"]))) if edit and edit.get("lanes") else n


def major_mat(t: dict, cls: int, wid: int, edit) -> int:
    st = (t.get("surface") or "").split(";")[0]
    st = surf_by_hand.get(wid, st)
    if edit and edit.get("surface") in roads.OVERRIDE_TAG:
        st = roads.OVERRIDE_TAG[edit["surface"]]
    if st in roads.PAVED:
        return roads.paved_mat(st, cls, wid)
    if st in roads.UNPAVED:
        return roads.SURFACE_MAT.get(st, roads.M_LATERITE)
    # (an untagged tertiary or link is the classifier's call, known only from ways.json, which leaves out the short ones:
    # this is its call when paved, which most are; 61 of 64 such rows on 16 Oct 2026)
    return roads.asphalt_for(cls, wid)


# ways.json's rows are the minor pieces in the run's order, those of 12 m and more in the detail area
mat_of, rows = {}, iter(minor)
for wid, t, cls, whole, oneway, line, ids, edit, ta, tb, cut in pieces:
    if cls not in MINOR or line.length < 12:
        continue
    mid = line.interpolate(0.5, normalized=True)
    if not in_detail(mid.x, mid.y):
        continue
    r = next(rows, None)
    if r is None or r[0] != wid:
        sys.exit(f"ways.json does not follow the run's ways at way {wid} (its row: {r and r[:4]}): not from the same run?")
    mat_of[(wid, ta, tb)] = (r[3], r[2] / 10)

ways = []
by_id = defaultdict(list)
for w in meta:
    by_id[w["id"]].append(w)
taken = Counter()
for wid, t, cls, whole, oneway, line, ids, edit, ta, tb, cut in pieces:
    ow = edit["oneway"] if edit and isinstance(edit.get("oneway"), bool) else oneway
    base = {"id": wid, "cls": cls, "oneway": ow, "bridge": t.get("bridge") not in (None, "no"),
            "roundabout": t.get("junction") in ("roundabout", "circular"), "name": t.get("name"), "lit": t.get("lit") == "yes",
            **({"t0": ta, "t1": tb} if cut else {}), **({"edit": edit} if edit else {})}
    if cls in roads.MAJOR or cls in (4, 9):
        # the stage's own: the n-th piece of a way in roads.pkl is its n-th piece here
        got = by_id.get(wid, [])
        if taken[wid] >= len(got):
            stats["major_not_in_roads_pkl"] += 1
            continue
        m = got[taken[wid]]
        taken[wid] += 1
        mat = mat_of.get((wid, ta, tb), (major_mat(t, cls, wid, edit), 0))[0]
        ways.append({**base, "oneway": m["oneway"], "width": m["width"], "lanes": m["lanes"], "bridge": m["bridge"],
                     "roundabout": m["roundabout"], "line": m["line"], "ids": m["ids"], "mat": mat})
    elif (wid, ta, tb) in mat_of and cls in MINOR:
        mat, width = mat_of[(wid, ta, tb)]
        ways.append({**base, "width": width, "lanes": lanes(t, cls, oneway, ow, edit), "line": line,
                     "ids": [int(n) for n in ids], "mat": mat})
if stats:
    print(f"  {dict(stats)}", file=sys.stderr)
roads.write_edit_index(ways, Path(args.out), att=attached if nedits else None)
