"""Audit of the roads stage's output against the things that stand beside roads (Kobina, 14 Oct 2026: "check all the
roads"). Reads cache/stage/roads.pkl, buildings_t.pkl (with clear.pkl applied when it exists), signals.json; prints
counts, and with --out writes the worst cases of each kind as JSON (local metres) for looking at them in the game.

    cd pipeline && uv run python ../tools/roads/audit.py [--out=/path/audit.json]

What it counts:
  buildings   a footprint over a carriageway: "in" = its middle is on the road or half of it is; "on" = it reaches
              more than DEEP into the road and covers over 1 m2 of it. By source (OSM, Open Buildings) and by paved
              or unpaved road. The same for sidewalks.
  guards      metres of guardrail and median barrier lying on a carriageway
  furniture   poles, lights, signs, kiosks and boards standing on a carriageway, by type
  signals     sites, approaches, heads, approaches with no head of their own
  medians     median islands, their area; zebra crossings, and how many end on a paved place to stand
"""
from __future__ import annotations

import json
import pickle
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
from accra_pipeline import roads as R  # noqa: E402

DEEP = 0.6            # metres into the carriageway before a footprint counts as standing on it
UNPAVED = {R.M_LATERITE, R.M_GRAVEL}


def main() -> None:
    out_path = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--out=")), None)
    t0 = time.time()
    with open(R.STAGE / "roads.pkl", "rb") as f:
        rs = pickle.load(f)
    with open(R.STAGE / "buildings_t.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    clear_p = R.STAGE / "clear.pkl"
    if clear_p.exists():
        with open(clear_p, "rb") as f:
            cl = pickle.load(f)
        kept = []
        for b in B:
            a = cl["buildings"].get(R.clearance.uid(b))
            if a is None:
                kept.append(b)
            elif a is not False:
                kept.append({**b, "poly": a})
        print(f"clear.pkl: {len(B) - len(kept)} buildings dropped, {sum(1 for v in cl['buildings'].values() if v is not False)} cut back")
        B = kept
    chunks = rs["chunks"]
    surf, surf_m, sw = [], [], []
    guards, furn, marks, medians = [], [], [], []
    for tl in chunks.values():
        for g, m in tl["surfaces"]:
            surf.append(g); surf_m.append(m)
        sw += [g for g, m in tl["sidewalks"]]
        guards += list(tl.get("guards", []))
        furn += [f for f in tl.get("furniture", []) if isinstance(f[0], int) and f[0] >= 0]
        marks += list(tl.get("marks", []))
        medians += list(tl.get("medians", []))
    surf_m = np.asarray(surf_m)
    paved = ~np.isin(surf_m, list(UNPAVED))
    print(f"{len(B)} buildings, {len(surf)} surface polygons ({paved.sum()} paved), {len(sw)} sidewalk polygons ({time.time() - t0:.0f} s)")
    worst: dict[str, list] = defaultdict(list)

    # ---- buildings on carriageways and sidewalks
    polys = np.asarray([b["poly"] for b in B], dtype=object)
    src = np.asarray([b["src"] for b in B])
    area = shapely.area(polys)
    for name, geoms, pv in (("carriageway", surf, paved), ("sidewalk", sw, None)):
        tree = shapely.STRtree(geoms)
        bi, gi = tree.query(polys, predicate="intersects")
        inter = shapely.area(shapely.intersection(polys[bi], np.asarray(geoms, dtype=object)[gi]))
        deep = shapely.area(shapely.intersection(polys[bi], shapely.buffer(np.asarray(geoms, dtype=object)[gi], -DEEP, quad_segs=2)))
        for label, sel in (("paved", pv[gi] if pv is not None else np.ones(len(gi), bool)), ("unpaved", ~pv[gi] if pv is not None else None)):
            if sel is None:
                continue
            a = np.zeros(len(B)); d = np.zeros(len(B))
            np.add.at(a, bi[sel], inter[sel]); np.add.at(d, bi[sel], deep[sel])
            cen = shapely.centroid(polys)
            # a footprint "in" the road: half of it, or its middle
            inside = np.zeros(len(B), bool)
            ci, cg = tree.query(cen, predicate="intersects")
            inside[ci[(pv[cg] if label == "paved" else ~pv[cg]) if pv is not None else np.ones(len(cg), bool)]] = True
            isin = (a > 0.5 * area) | (inside & (a > 1.0))
            ison = ~isin & (d > 0.0) & (a > 1.0)
            for s, sn in ((0, "osm way"), (1, "osm relation"), (2, "open buildings"), (3, "osm part")):
                m = src == s
                if (isin & m).sum() or (ison & m).sum():
                    print(f"  buildings {name:11s} {label:7s} {sn:14s}: in {int((isin & m).sum()):6d}   on {int((ison & m).sum()):6d}   "
                          f"(area on the road {a[(isin | ison) & m].sum() / 1e4:.2f} ha)")
            print(f"  buildings {name:11s} {label:7s} all           : in {int(isin.sum()):6d}   on {int(ison.sum()):6d}")
            order = np.argsort(-a)[:60]
            worst[f"buildings_{name}_{label}"] = [{"key": str(B[i]["key"]), "src": int(src[i]), "x": round(float(cen[i].x), 1), "y": round(float(cen[i].y), 1),
                                                   "area": round(float(area[i]), 1), "on": round(float(a[i]), 1)} for i in order if a[i] > 1.0]

    # ---- guardrails and barriers on carriageways
    tree = shapely.STRtree(surf)
    if guards:
        gl = np.asarray([g[0] for g in guards], dtype=object)
        gi, si = tree.query(gl, predicate="intersects")
        on = shapely.length(shapely.intersection(gl[gi], shapely.buffer(np.asarray(surf, dtype=object)[si], -0.3, quad_segs=2)))
        per = np.zeros(len(gl)); np.add.at(per, gi, on)
        typ = np.asarray([g[1] for g in guards])
        for t in sorted(set(typ.tolist())):
            m = typ == t
            print(f"  guards type {t}: {int(m.sum())} lines, {shapely.length(gl[m]).sum() / 1000:.1f} km, {per[m].sum():.0f} m on a carriageway in {int((per[m] > 1).sum())} lines")
        for i in np.argsort(-per)[:40]:
            if per[i] > 1:
                c = gl[i].interpolate(0.5, normalized=True)
                worst["guards"].append({"x": round(c.x, 1), "y": round(c.y, 1), "m": round(float(per[i]), 1), "type": int(typ[i])})
    # ---- furniture on carriageways
    if furn:
        names = {v: k for k, v in R.F.items()}
        pts = shapely.points([f[1] for f in furn], [f[2] for f in furn])
        hit = np.zeros(len(furn), bool)
        pi, _ = tree.query(shapely.buffer(pts, 0.15, quad_segs=2), predicate="intersects")
        hit[pi] = True
        cnt, tot = Counter(), Counter()
        for f, h in zip(furn, hit):
            tot[f[0]] += 1
            if h:
                cnt[f[0]] += 1
                if len(worst["furniture"]) < 200:
                    worst["furniture"].append({"type": names.get(f[0], f[0]), "x": round(f[1], 1), "y": round(f[2], 1)})
        print("  furniture on a carriageway: " + ", ".join(f"{names.get(k, k)} {v}/{tot[k]}" for k, v in sorted(cnt.items(), key=lambda kv: -kv[1])) if cnt else "  furniture on a carriageway: none")
    # ---- signals
    sig_p = R.CACHE.parent.parent / "public" / "data" / "v1" / "signals.json"
    if sig_p.exists():
        sg = json.loads(sig_p.read_text())
        na = sum(len(s["approaches"]) for s in sg["sites"]); nh = sum(len(s["heads"]) for s in sg["sites"])
        bare = [(s, i) for s in sg["sites"] for i in range(len(s["approaches"])) if not any(h["a"] == i for h in s["heads"])]
        print(f"  signals: {len(sg['sites'])} sites, {na} approaches, {nh} heads; {len(bare)} approaches with no head")
        worst["signals_bare"] = [{"x": s["approaches"][i]["x"], "y": s["approaches"][i]["y"], "site": s["id"]} for s, i in bare[:60]]
    # ---- medians and crossings
    if medians:
        print(f"  medians: {len(medians)} island polygons, {sum(g[0].area for g in medians) / 1e4:.1f} ha")
    else:
        print("  medians: no island polygons in the stage")
    zeb = [m for m in marks if m[1] == R.MK_ZEBRA]
    if zeb:
        stand = shapely.STRtree(sw + [g[0] for g in medians] + [g[0] for tl in chunks.values() for g in tl.get("landings", [])])
        ends = [Point(c) for z in zeb for c in (z[0].coords[0], z[0].coords[-1])]
        ei, _ = stand.query(shapely.buffer(np.asarray(ends, dtype=object), 1.6, quad_segs=2), predicate="intersects")
        ok = np.zeros(len(ends), bool); ok[ei] = True
        both = ok[0::2] & ok[1::2]
        print(f"  zebra crossings (in chunks): {len(zeb)}; both ends on a paved place to stand {int(both.sum())}, one {int((ok[0::2] ^ ok[1::2]).sum())}, neither {int((~ok[0::2] & ~ok[1::2]).sum())}")
        for z, b in zip(zeb, both):
            if not b and len(worst["zebras"]) < 60:
                c = z[0].interpolate(0.5, normalized=True)
                worst["zebras"].append({"x": round(c.x, 1), "y": round(c.y, 1)})
    print(f"({time.time() - t0:.0f} s)")
    if out_path:
        Path(out_path).write_text(json.dumps(worst, indent=1))
        print("worst cases ->", out_path)


if __name__ == "__main__":
    main()
