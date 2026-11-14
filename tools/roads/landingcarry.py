"""Kobina's edits a bake could not carry, put back on the new pieces (14 Nov 2026: first the landings raised, then the
junctions welded).

The roads stage used to cut the footway, the median and the kerb round every crossing's landing (a flush paved patch
at a zebra's end); now the landing is raised with the footway and the kerb runs on along it (pipeline roads.py
LANDINGS_RAISED). So a kerb or a pavement the editor had edited can be one piece of a longer one now, which the bake's
carry (tools/roads/kerbcheck.py, editcarry.py) leaves "for a look by hand". This puts each such edit on the new piece:

- a kerb: the new kerb is made of the old pieces lying along it (and the stretch across each crossing). All of them
  deleted: the new one is deleted. Otherwise, with none deleted: the new kerb takes the line they make together (each
  as the editor left it: reshaped, or as the city had it), across the crossings. With some deleted: the new kerb is
  deleted and a kerb of the editor's own takes its place (as Break apart makes one), in parts where the deleted pieces
  were.
- a pavement: the new one is made of the old pieces it covers (and the landing). All deleted: the new one is deleted.
  Otherwise the new one is deleted and the pieces left, as the editor left them, with the landing where it touches one
  of them, become pavements of the editor's own (a merged one where they touch).
- a kerb or a pavement that is one piece still, only moved (a junction welded moves a kerb up to a few metres, more than
  the bake's carry looks): its edit goes to it, found within MOVED m.
- street furniture (a light, a sign taken out or moved): to the new item of its kind nearest where the old one stood,
  within 8 m when the next of its kind is at least twice as far, that has no edit of its own; a road drain: to the new drain lying along the old one, within MOVED m.

    cd pipeline && uv run python ../tools/roads/landingcarry.py OLD_V1 BAKESTATE.json [--blocks=39,17,43,6] [--write]

OLD_V1: a data folder with the road packs as they were (packs/r_*.bin), BAKESTATE.json: GET /__bake as the bake left
it (its swap's edits before and after for each block). Without --write it tells what it would do.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
import editcarry  # noqa: E402
import kerbcheck  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
TOL = 0.6
#: how far a piece may have moved (m) and still be the one an edit was on (a welded junction moves a kerb's end up to 3 m)
MOVED = 3.5
M32 = 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    return ((a & M32) * (b & M32)) & M32


def hash32(x: int) -> int:
    """src/core/hash.ts hash32"""
    x &= M32
    x ^= x >> 16
    x = _imul(x, 0x7FEB352D)
    x ^= x >> 15
    x = _imul(x, 0x846CA68B)
    x ^= x >> 16
    return x


def rand01(seed: int, salt: int) -> float:
    return hash32((seed ^ _imul((salt + 0x9E3779B9) & M32, 0x85EBCA6B)) & M32) / 4294967296


def city_paint(pts, kind: int) -> int:
    """how the game paints a city kerb as built (src/gen/roads.ts, src/editor/modules/kerbs.tsx cityPaint): 0 bare,
    1 black and yellow, 2 black and white"""
    jr = lambda v: int(np.floor(float(v) + 0.5))   # noqa: E731  (Math.round)
    hk = hash32(_imul(jr(pts[0][0]), 73856093) ^ _imul(jr(pts[0][1]), 19349663))
    painted = (kind == 1 or rand01(hk, 17) < 0.2) and LineString(pts).length >= 12
    return (1 if rand01(hk, 19) < 0.55 else 2) if painted else 0


def along_share(a: LineString, b: LineString, tol: float = TOL) -> float:
    """how much of a lies within tol of b"""
    return a.intersection(b.buffer(tol, cap_style="flat")).length / max(a.length, 1e-6)


def kerb_plan(key: str, old: dict, kinds: dict, new: dict, before: dict, after: dict, lost: set, say) -> dict:
    """the block's kerb edits (new numbering) and kerbs of the editor's own to add"""
    eds_old = {int(k): v for k, v in (before or {}).get("edits", {}).items()}
    eds_new = {int(k): v for k, v in (after or {}).get("edits", {}).items()}
    added = []
    # the new kerb each old edited kerb lies along (most of it)
    homes: dict[int, list[int]] = {}
    tol_of: dict[int, float] = {}
    for j in eds_old:
        if j not in old:
            continue
        lo = LineString(old[j])
        for tol in ((TOL, MOVED) if j in lost else (TOL,)):
            best, share = None, 0.5
            for n, pts in new.items():
                s = along_share(lo, LineString(pts), tol)
                if s > share:
                    best, share = n, s
            if best is not None:
                homes.setdefault(best, []).append(j)
                tol_of[best] = max(tol_of.get(best, TOL), tol)
                break
    for n, js in sorted(homes.items()):
        K = LineString(new[n])
        tol = tol_of.get(n, TOL)
        pieces = sorted((K.project(Point(pts[0])), K.project(Point(pts[-1])), j) for j, pts in old.items() if along_share(LineString(pts), K, tol) > 0.5)
        if not any(j in lost for _, _, j in pieces):
            continue                           # (every edit on it was carried: as the carry left it)
        if len(pieces) == 1:
            # (one piece, only moved: its edit goes over)
            j = pieces[0][2]
            if n not in eds_new and eds_old.get(j):
                eds_new[n] = eds_old[j]
                say(f"  kerb {n} ({K.length:.1f} m) was {j}, moved: its edit {','.join(eds_old[j])}")
            continue
        st = [(j, eds_old.get(j)) for _, _, j in pieces]
        hidden = [bool(e and e.get("hidden")) for _, e in st]
        say(f"  kerb {n} ({K.length:.1f} m) was {[j for j, _ in st]}: " + ", ".join(
            f"{j} {'deleted' if (e or {}).get('hidden') else 'reshaped' if e and 'pts' in e else 'as built' if not e else ','.join(e)}" for j, e in st))
        if all(hidden):
            eds_new[n] = {"hidden": True}
            continue
        # the line they make together: each as the editor left it, deleted ones as gaps; painted as the first piece left
        # showed
        first = next(((j, e) for (j, e), h in zip(st, hidden) if not h))
        paint = first[1]["paint"] if first[1] and "paint" in first[1] else city_paint(old[first[0]], kinds[first[0]])
        pts, gaps = [], []
        for (j, e), h in zip(st, hidden):
            if h:
                if pts and (not gaps or gaps[-1] != len(pts) - 1):
                    gaps.append(len(pts) - 1)
                continue
            line = [list(map(float, p)) for p in (e["pts"] if e and "pts" in e else old[j])]
            if pts and gaps and gaps[-1] == len(pts) - 1:
                pts += line
            else:
                # (across the crossing: on from the last piece; a node within 15 cm is the same node)
                if pts and np.hypot(pts[-1][0] - line[0][0], pts[-1][1] - line[0][1]) < 0.15:
                    line = line[1:]
                pts += line
        while gaps and gaps[-1] >= len(pts) - 1:
            gaps.pop()
        pts = [[round(x, 2), round(y, 2)] for x, y in pts]
        if len(pts) < 2:
            eds_new[n] = {"hidden": True}
            continue
        if not any(hidden):
            eds_new[n] = {"pts": pts, "paint": paint}
        else:
            eds_new[n] = {"hidden": True}
            added.append({"id": f"kerb_landing_{key.replace(',', '_')}_{n}", "name": "Kerb (your line)", "pts": pts,
                          **({"gaps": gaps} if gaps else {}), **({"paint": paint} if paint else {})})
    out = {}
    if eds_new:
        out["edits"] = {str(k): v for k, v in sorted(eds_new.items())}
    if (after or {}).get("added") or added:
        have = {a.get("id") for a in (after or {}).get("added", [])}
        out["added"] = list((after or {}).get("added", [])) + [a for a in added if a["id"] not in have]
    return out


def surf_plan(key: str, old: list, olds: list, new: list, before: dict, after: dict, lost: set, say) -> dict:
    """the block's surface edits (new numbering) and surfaces of the editor's own to add"""
    eds_old = {int(k): v for k, v in (before or {}).get("edits", {}).items()}
    eds_new = {int(k): v for k, v in (after or {}).get("edits", {}).items()}
    added = list((after or {}).get("added", []))
    have = {a.get("id") for a in added}
    homes: dict[int, list[int]] = {}
    for j in eds_old:
        if j >= len(old) or old[j] is None:
            continue
        best, share = None, 0.5
        for n, p in enumerate(new):
            if p is None:
                continue
            s = old[j].intersection(p).area / max(old[j].area, 1e-6)
            if s > share:
                best, share = n, s
        if best is not None:
            homes.setdefault(best, []).append(j)
    for n, js in sorted(homes.items()):
        S = new[n]
        pieces = [j for j, p in enumerate(old) if p is not None and p.intersection(S).area > 0.5 * p.area]
        if not any(j in lost for j in pieces):
            continue
        if len(pieces) == 1:
            # (one piece, reshaped by the change round it: its edit goes over)
            j = pieces[0]
            if n not in eds_new and eds_old.get(j):
                eds_new[n] = eds_old[j]
                say(f"  surface {n} ({S.area:.1f} m2) was {j}, reshaped: its edit {','.join(eds_old[j])}")
            continue
        st = [(j, eds_old.get(j)) for j in pieces]
        hidden = [bool(e and e.get("hidden")) for _, e in st]
        # (a crossing's landing could not be picked before: it goes with the pavements round it when he deleted them all)
        landing_of = lambda j: j < len(olds) and olds[j][0] == 0 and olds[j][1] == 5 and old[j].area < 30  # noqa: E731
        if all(h or landing_of(j) for (j, _), h in zip(st, hidden)) and any(hidden):
            hidden = [True] * len(st)
        say(f"  surface {n} ({S.area:.1f} m2) was {pieces}: " + ", ".join(
            f"{j} {'deleted' if (e or {}).get('hidden') else 'reshaped' if e and 'rings' in e else 'as built' if not e else ','.join(e)}" for j, e in st))
        if all(hidden):
            eds_new[n] = {"hidden": True}
            continue
        landing = shapely.make_valid(S.difference(shapely.union_all([old[j] for j in pieces]).buffer(0.02)))
        keep = []
        for (j, e), h in zip(st, hidden):
            if h:
                continue
            if e and e.get("rings"):
                r = e["rings"]
                keep.append(shapely.make_valid(Polygon(r[0], [q for q in r[1:] if len(q) >= 3])))
            else:
                keep.append(old[j])
        u = shapely.union_all(keep)
        # (the landing where it touches what is kept)
        for g in getattr(landing, "geoms", [landing]):
            if g.geom_type == "Polygon" and g.area > 0.5 and g.distance(u) < 0.05:
                u = shapely.union_all([u, g])
        u = shapely.make_valid(u.buffer(0.01, join_style="mitre").buffer(-0.01, join_style="mitre"))
        look = next((e for _, e in st if e and ("mat" in e or "pave" in e)), {}) or {}
        eds_new[n] = {"hidden": True}
        for i, g in enumerate(q for q in getattr(u, "geoms", [u]) if q.geom_type == "Polygon" and q.area > 0.5):
            g = shapely.geometry.polygon.orient(g.simplify(0.01), 1.0)
            rec = {"id": f"landing_{key.replace(',', '_')}_{n}_{i}", "rings": [[[round(x, 2), round(y, 2)] for x, y in list(g.exterior.coords)[:-1]]]
                   + [[[round(x, 2), round(y, 2)] for x, y in list(h.coords)[:-1]] for h in g.interiors],
                   "mat": look.get("mat", 5), "raised": True, **({"pave": look["pave"]} if "pave" in look else {}), "name": "Pavement (your shape)"}
            if rec["id"] not in have:
                added.append(rec)
    out = {}
    if eds_new:
        out["edits"] = {str(k): v for k, v in sorted(eds_new.items())}
    if added:
        out["added"] = added
    return out


def furn_plan(key: str, old: list, new: list, cur: dict | None, lost: dict, say) -> dict | None:
    """the block's furniture edits (new numbering) with the lost ones put on the new item of their kind nearest where the
    old one stood (within 4 m, without an edit of its own)"""
    out = dict(cur or {})
    for i, ed in sorted(lost.items()):
        if i >= len(old):
            continue
        t, x, y = old[i]
        # (the nearest of its kind within 8 m, when the next is at least twice as far: a light a welded junction moved)
        near = sorted((math.hypot(x2 - x, y2 - y), j) for j, (t2, x2, y2) in enumerate(new) if t2 == t and str(j) not in out)
        best, bd = (near[0][1], near[0][0]) if near and near[0][0] < 8.0 and (len(near) < 2 or near[1][0] >= 2 * near[0][0]) else (None, 0.0)
        if best is not None:
            out[str(best)] = ed
            say(f"  furniture {best} (kind {t}) was {i}, {bd:.1f} m off: its edit {','.join(ed)}")
        else:
            say(f"  furniture {i} (kind {t}): none of its kind near (within 8 m and clear of the next), its edit left out")
    return out or None


def drain_plan(key: str, old: dict, new: dict, cur: dict | None, lost: dict, say) -> dict | None:
    """the block's road drain edits (new numbering) with the lost ones put on the new drain lying along the old one"""
    out = json.loads(json.dumps(cur or {}))
    eds = out.setdefault("edits", {})
    for j, ed in sorted(lost.items()):
        if j not in old:
            continue
        lo = LineString(old[j])
        best, share = None, 0.5
        for n, pts in new.items():
            s = along_share(lo, LineString(pts), MOVED)
            if s > share and str(n) not in eds:
                best, share = n, s
        if best is not None:
            eds[str(best)] = ed
            say(f"  drain {best} was {j}: its edit {','.join(ed)}")
    if not eds:
        out.pop("edits")
    return out or None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("old_v1")
    ap.add_argument("bakestate")
    ap.add_argument("--blocks", default="")
    ap.add_argument("--edits", default=str(ROOT / "public" / "edits" / "world.json"))
    ap.add_argument("--byhand", default=str(ROOT / "pipeline" / "cache" / "bake" / "edits-by-hand.json"))
    ap.add_argument("--at", default="", help="the bake's time in edits-by-hand.json (its latest when none)")
    ap.add_argument("--new", default=str(ROOT / "public" / "data" / "v1"), help="the data folder with the packs as they are now")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args()
    st = json.loads(Path(a.bakestate).read_text())
    swap = [s for s in st["swaps"] if s.get("edits")][-1]
    carried = swap["edits"]["blocks"]
    want = [k for k in (a.blocks.split(";") if a.blocks else carried)]
    W = json.loads(Path(a.edits).read_text())
    # the edits that bake left by hand (the old pieces they were on)
    bh = json.loads(Path(a.byhand).read_text())
    at = a.at or max(x.get("at", "") for x in bh)
    lostk, losts, lostf, lostd = {}, {}, {}, {}
    for x in bh:
        if x.get("at") != at:
            continue
        if x.get("kind") == "kerbs":
            lostk.setdefault(x["block"], set()).add(int(x["was"]))
        elif x.get("kind") == "surfaces":
            losts.setdefault(x["block"], set()).add(int(x["index"]))
        elif x.get("kind") == "furniture":
            lostf.setdefault(x["block"], {})[int(x["index"])] = x["edit"]
        elif x.get("kind") == "drains":
            lostd.setdefault(x["block"], {})[int(x["was"])] = x["edit"]
    if not a.blocks:
        want = sorted(set(lostk) | set(losts) | set(lostf) | set(lostd))
    keys = {tuple(int(t) for t in k.split(",")) for k in want}
    OLDk, NEWk = kerbcheck.read_roads(Path(a.old_v1), keys), kerbcheck.read_roads(Path(a.new), keys)
    OLDs, NEWs = editcarry.read_blocks(Path(a.old_v1), keys), editcarry.read_blocks(Path(a.new), keys)
    changed = 0
    for key in want:
        c = tuple(int(t) for t in key.split(","))
        before, after = carried.get(key, {}).get("before", {}), carried.get(key, {}).get("after", {})
        b = W["blocks"].setdefault(key, {})
        print(f"block {key}")
        if key in lostf:
            fs = furn_plan(key, OLDs.get(c, {}).get("furn", []), NEWs.get(c, {}).get("furn", []), b.get("furniture"), lostf[key], print)
            if json.dumps(fs, sort_keys=True) != json.dumps(b.get("furniture"), sort_keys=True):
                b["furniture"] = fs
                changed += 1
        if key in lostd:
            old = {j: pts for j, kind, pts in OLDk.get(c, {}).get("drains", [])}
            new = {j: pts for j, kind, pts in NEWk.get(c, {}).get("drains", [])}
            ds = drain_plan(key, old, new, b.get("drains"), lostd[key], print)
            if json.dumps(ds, sort_keys=True) != json.dumps(b.get("drains"), sort_keys=True):
                b["drains"] = ds
                changed += 1
        if before.get("kerbs") and key in lostk:
            old = {j: pts for j, kind, pts in OLDk.get(c, {}).get("kerbs", [])}
            kinds = {j: kind for j, kind, pts in OLDk.get(c, {}).get("kerbs", [])}
            new = {j: pts for j, kind, pts in NEWk.get(c, {}).get("kerbs", [])}
            ks = kerb_plan(key, old, kinds, new, before["kerbs"], b.get("kerbs"), lostk.get(key, set()), print)
            if json.dumps(ks, sort_keys=True) != json.dumps(b.get("kerbs"), sort_keys=True):
                b["kerbs"] = ks
                changed += 1
        if before.get("surfaces") and key in losts:
            ss = surf_plan(key, OLDs.get(c, {}).get("surf", []), OLDk.get(c, {}).get("surf", []), NEWs.get(c, {}).get("surf", []), before["surfaces"], b.get("surfaces"),
                           losts.get(key, set()), print)
            if json.dumps(ss, sort_keys=True) != json.dumps(b.get("surfaces"), sort_keys=True):
                b["surfaces"] = ss
                changed += 1
        if not b:
            del W["blocks"][key]
    print(f"{changed} parts changed")
    if a.write and changed:
        import time
        W["savedAt"] = int(time.time() * 1000)
        tmp = Path(a.edits).with_suffix(".json.tmp")
        tmp.write_text(json.dumps(W, indent=1) + "\n")
        tmp.replace(a.edits)
        print(f"written {a.edits}")


if __name__ == "__main__":
    main()
