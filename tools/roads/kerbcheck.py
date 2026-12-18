"""Kerbs as the game gets them: read the road packs (r_*.bin) of a data folder, count the kerb lines per chunk and the
ones standing where no kerb should (Kobina, 24 Oct 2026: kerbs across carriageways), compare two folders, and carry the
editor's kerb edits (world.json blocks[k].kerbs.edits, keyed by the kerb's index among its chunk's lines) from one
build of the packs to another.

    python tools/roads/kerbcheck.py stats DATA [--top=20]
    python tools/roads/kerbcheck.py compare BEFORE AFTER [--top=20] [--json=out.json]
    python tools/roads/kerbcheck.py carry BEFORE AFTER [--edits=public/edits/world.json] [--out=carried.json]

DATA is a folder holding packs/ (public/data/v1, or a staging folder's v1). A kerb line runs with its carriageway on its
left; its stones stand 0.18 m to the right of the line (src/gen/roads.ts KERB_W). What is counted, in metres of kerb,
from points every 0.5 m tested 0.45 m to the right (past the stones):
  road     a paved carriageway there too: the kerb stands on the road (across a side road's mouth, in a merge, back to
           back with another carriageway over a gap too narrow for two kerbs)
  shoulder a laterite shoulder there: a kerb between a road and its shoulder (the motorways' outer edges)
  deckend  within a deck's end (the deck's width and as far along it): the cap of the road's surface left where the
           road goes up onto a bridge
and, not counted as wrong: dirt (an unpaved surface: a dirt road or yard beside a paved one), deck (any kerb under an
elevated deck: roads under bridges have kerbs). breaks: two kerb ends 0.1 to 2 m apart (a kerb that stops and starts
again, as where the zones of two ways meeting at a bend leave a wedge between them).
"""
from __future__ import annotations

import gzip
import json
import math
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

DETAIL = (-20000.0, -10000.0, 38000.0, 24000.0)
CHUNK, CPP, QUANT = 500.0, 4, 0.05
KERB_W, PROBE, STEP = 0.18, 0.45, 0.5
DT = {"u8": "<u1", "i8": "<i1", "u16": "<u2", "i16": "<i2", "u32": "<u4", "i32": "<i4", "f32": "<f4"}


def read_container(path: Path) -> tuple[dict, dict]:
    raw = gzip.decompress(path.read_bytes())
    assert raw[:4] == b"ACR1", path
    hl = struct.unpack("<I", raw[4:8])[0]
    meta = json.loads(raw[8:8 + hl])
    base = 8 + hl + (-(8 + hl)) % 8
    secs = {k: np.frombuffer(raw, DT[s["dtype"]], s["count"], base + s["offset"]) for k, s in meta["sections"].items()}
    return meta, secs


def _deltas(lo, hi, lens):
    """int16 planes -> per item (n, 2) int arrays (first point absolute, then deltas)"""
    v = (lo.astype(np.uint16) | (hi.astype(np.uint16) << 8)).view(np.int16).astype(np.int64).reshape(-1, 2)
    out, at = [], 0
    for n in lens:
        out.append(np.cumsum(v[at:at + n], axis=0))
        at += n
    return out


def read_roads(data: Path, only: set | None = None) -> dict:
    """(ci, cj) -> {"kerbs": [(line index, kind, (n, 2) metres)], "surf": [(kind, mat, Polygon)], "decks": [Polygon]}"""
    out = {}
    for f in sorted((data / "packs").glob("r_*.bin")):
        pi, pj = (int(v) for v in f.stem.split("_")[1:])
        if only is not None and not any(ci // CPP == pi and cj // CPP == pj for ci, cj in only):
            continue
        meta, s = read_container(f)
        ij = s["chunk_ij"].reshape(-1, 2)
        lines = _deltas(s["ln_lo"], s["ln_hi"], s["ln_len"])
        rings = _deltas(s["rs_lo"], s["rs_hi"], s["rs_rlen"])
        blines = _deltas(s["br_lo"], s["br_hi"], s["br_len"]) if len(s["br_len"]) else []
        la = ra = pa = ba = 0
        for c in range(len(ij)):
            ci, cj = pi * CPP + int(ij[c][0]), pj * CPP + int(ij[c][1])
            ox, oy = DETAIL[0] + (ci + 0.5) * CHUNK, DETAIL[1] + (cj + 0.5) * CHUNK
            nl, ns, nb = int(s["ln_n"][c]), int(s["rs_n"][c]), int(s["br_n"][c])
            if only is None or (ci, cj) in only:
                ch = {"kerbs": [], "drains": [], "surf": [], "decks": [], "ends": []}
                for k in range(nl):
                    kind = int(s["ln_kind"][la + k])
                    if kind in (0, 1):
                        ch["kerbs"].append((k, kind, lines[la + k] * QUANT + (ox, oy)))
                    elif kind in (10, 11, 12):                       # (the drains: open, covered, ditch)
                        ch["drains"].append((k, kind, lines[la + k] * QUANT + (ox, oy)))
                r = ra
                for p in range(ns):
                    nr = int(s["rs_rings"][pa + p])
                    rr = [rings[r + q] * QUANT + (ox, oy) for q in range(nr)]
                    r += nr
                    if len(rr[0]) >= 3:
                        poly = shapely.make_valid(Polygon(rr[0], [h for h in rr[1:] if len(h) >= 3]))
                        ch["surf"].append((int(s["rs_kind"][pa + p]), int(s["rs_mat"][pa + p]), poly))
                for b in range(nb):
                    pts = blines[ba + b] * QUANT + (ox, oy)
                    if len(pts) >= 2:
                        hw = int(s["br_w"][ba + b]) / 20.0
                        ch["decks"].append(LineString(pts).buffer(hw, cap_style="flat"))
                        if int(s["br_kind"][ba + b]) < 3:            # (3, 4: railway bridges and banks)
                            for p0, p1 in ((pts[0], pts[1]), (pts[-1], pts[-2])):
                                t = (p1 - p0) / max(1e-6, float(np.hypot(*(p1 - p0))))
                                a, h = hw + 1.0, hw + 1.0
                                n = np.array([-t[1], t[0]])
                                ch["ends"].append(Polygon([p0 - n * a, p0 + n * a, p0 + n * a + t * h, p0 - n * a + t * h]))
                out[(ci, cj)] = ch
            la += nl; pa += ns; ba += nb
            ra += int(np.sum(s["rs_rings"][pa - ns:pa])) if ns else 0
    return out


def _probe(pts: np.ndarray):
    """points every STEP along a kerb, PROBE metres to its right; and the length each stands for"""
    seg = np.diff(pts, axis=0)
    ln = np.hypot(seg[:, 0], seg[:, 1])
    px, py, w = [], [], []
    for (x0, y0), (dx, dy), l in zip(pts[:-1], seg, ln):
        if l < 1e-6:
            continue
        n = max(1, int(math.ceil(l / STEP)))
        t = (np.arange(n) + 0.5) / n
        rx, ry = dy / l, -dx / l
        px.append(x0 + dx * t + rx * PROBE); py.append(y0 + dy * t + ry * PROBE); w.append(np.full(n, l / n))
    if not px:
        return np.zeros(0), np.zeros(0), np.zeros(0)
    return np.concatenate(px), np.concatenate(py), np.concatenate(w)


def chunk_stats(ch: dict) -> dict:
    road = [p for k, m, p in ch["surf"] if k in (0, 3) and m not in (6, 7)]
    dirt = [p for k, m, p in ch["surf"] if k == 0 and m in (6, 7)]
    shoulder = [p for k, m, p in ch["surf"] if k == 2]
    ru = shapely.union_all(road) if road else None
    su = shapely.union_all(shoulder) if shoulder else None
    du = shapely.union_all(ch["decks"]) if ch["decks"] else None
    eu = shapely.union_all(ch["ends"]) if ch["ends"] else None
    tu = shapely.union_all(dirt) if dirt else None
    for g in (ru, su, du, eu, tu):
        if g is not None:
            shapely.prepare(g)
    st = {"n": len(ch["kerbs"]), "m": 0.0, "road": 0.0, "shoulder": 0.0, "deckend": 0.0, "dirt": 0.0, "deck": 0.0, "breaks": 0, "bad": []}
    ends = np.array([p for j, kind, pts in ch["kerbs"] for p in (pts[0], pts[-1])]) if ch["kerbs"] else np.zeros((0, 2))
    if len(ends) > 1:
        d = np.hypot(*(ends[:, None, :] - ends[None, :, :]).transpose(2, 0, 1)) if len(ends) < 3000 else None
        if d is not None:
            iu = np.triu_indices(len(ends), 1)
            st["breaks"] = int(((d[iu] > 0.1) & (d[iu] < 2.0)).sum())
    for j, kind, pts in ch["kerbs"]:
        x, y, w = _probe(pts)
        st["m"] += float(w.sum())
        bad = 0.0
        for key, g in (("road", ru), ("shoulder", su), ("deckend", eu), ("dirt", tu), ("deck", du)):
            if g is None or not len(x):
                continue
            hit = shapely.contains_xy(g, x, y)
            v = float(w[hit].sum())
            st[key] += v
            if key in WRONG:
                bad = max(bad, v)
        if bad >= 2.0:
            st["bad"].append((j, round(bad, 1), [round(float(v), 1) for v in pts.mean(axis=0)]))
    return st


WRONG = ("road", "shoulder", "deckend")


def wrong(s: dict) -> float:
    return sum(s[k] for k in WRONG)


def city_stats(data: Path, only=None) -> dict:
    return {c: chunk_stats(ch) for c, ch in read_roads(data, only).items()}


def _tot(S: dict) -> dict:
    return {k: sum(s[k] for s in S.values()) for k in ("n", "m", "road", "shoulder", "deckend", "dirt", "deck", "breaks")}


def _fmt(t: dict) -> str:
    return (f"{t['n']:,} kerbs, {t['m'] / 1000:,.1f} km; wrong {wrong(t) / 1000:,.2f} km: on a carriageway {t['road'] / 1000:,.2f}, "
            f"beside a shoulder {t['shoulder'] / 1000:,.2f}, at a deck's end {t['deckend'] / 1000:,.2f}; "
            f"(beside dirt {t['dirt'] / 1000:,.2f}, under a deck {t['deck'] / 1000:,.2f}); {t['breaks']:,} breaks")


def cmd_stats(data: Path, top: int) -> None:
    S = city_stats(data)
    print(f"{data}: {_fmt(_tot(S))}")
    for c, s in sorted(S.items(), key=lambda kv: -wrong(kv[1]))[:top]:
        print(f"  {c[0]},{c[1]}: {s['n']} kerbs, road {s['road']:.0f} m, shoulder {s['shoulder']:.0f} m, deck end {s['deckend']:.0f} m")


def cmd_compare(a: Path, b: Path, top: int, out: str | None) -> None:
    A, B = city_stats(a), city_stats(b)
    ta, tb = _tot(A), _tot(B)
    print(f"before: {_fmt(ta)}\nafter:  {_fmt(tb)}")
    keys = sorted(set(A) | set(B))
    z = {"n": 0, "m": 0.0, "road": 0.0, "shoulder": 0.0, "deckend": 0.0, "dirt": 0.0, "deck": 0.0, "breaks": 0, "bad": []}
    rows = [(c, A.get(c, z), B.get(c, z)) for c in keys]
    ch = sum(1 for c, x, y in rows if x["n"] != y["n"])
    print(f"chunks: {len(keys)}, kerb count changed in {ch}")
    print(f"worst {top} chunks before (wrong metres: road + shoulder + deck end), and after:")
    for c, x, y in sorted(rows, key=lambda r: -wrong(r[1]))[:top]:
        print(f"  {c[0]},{c[1]}: kerbs {x['n']} -> {y['n']}, {x['m']:.0f} -> {y['m']:.0f} m; wrong {wrong(x):.0f} -> {wrong(y):.0f} m "
              f"(road {x['road']:.0f} -> {y['road']:.0f}, shoulder {x['shoulder']:.0f} -> {y['shoulder']:.0f}, deck end {x['deckend']:.0f} -> {y['deckend']:.0f})")
    if out:
        Path(out).write_text(json.dumps({"before": {f"{c[0]},{c[1]}": {k: v for k, v in s.items()} for c, s in A.items()},
                                         "after": {f"{c[0]},{c[1]}": {k: v for k, v in s.items()} for c, s in B.items()}},
                                        separators=(",", ":")))


# ------------------------------------------------------------------------------------------- carrying edits over
def _match(old: np.ndarray, cands: list, tol: float = 0.6):
    """the new kerb lying along `old` (most of each within tol of the other), else None; the share of old that the new
    kerbs cover at most, and the one that does"""
    lo = LineString(old)
    best, fit, share, cover = None, 0.5, 0.0, None
    for j, kind, pts in cands:
        ln = LineString(pts)
        if lo.distance(ln) > tol:
            continue
        a = lo.intersection(ln.buffer(tol, cap_style="flat")).length / max(lo.length, 1e-6)
        b = ln.intersection(lo.buffer(tol, cap_style="flat")).length / max(ln.length, 1e-6)
        if a > share:
            share, cover = a, j
        if min(a, b) > fit:                    # (both mostly along the other: the same kerb)
            best, fit = j, min(a, b)
    return best, share, cover


def _reshaped(old: np.ndarray, kind: int, cands: list, whole: bool, tol: float = 0.6) -> list[int]:
    """a kerb or drain whose line a road edit changed (Kobina, 18 Dec 2026: edits dropped after a road edit beside them):
    the new lines of its kind that lie mostly along it (80 % of theirs: it was cut short or cut in two) or that it lies
    mostly along (80 % of its, and no more than three times its length: it was lengthened). `whole`: the edit is one only
    a single line can take (its own points): the one sharing most with it"""
    lo = LineString(old)
    got = []
    for j, k, pts in cands:
        if k != kind:
            continue
        ln = LineString(pts)
        if lo.distance(ln) > tol:
            continue
        a = lo.intersection(ln.buffer(tol, cap_style="flat")).length / max(lo.length, 1e-6)
        b = ln.intersection(lo.buffer(tol, cap_style="flat")).length / max(ln.length, 1e-6)
        if b >= 0.8 or (a >= 0.8 and ln.length <= 3 * lo.length):
            got.append((a * lo.length + b * ln.length, j))
    if not got:
        return []
    got.sort(reverse=True)
    return [got[0][1]] if whole else sorted(j for _s, j in got)


def carry_blocks(a: Path, b: Path, blocks: dict, say=print) -> tuple[dict, list]:
    """blocks: {"ci,cj": world.json blocks[k].kerbs with edits}, from the packs of data folder `a` to those of `b`:
    ({"ci,cj": kerbs as they would be}, the edits left for a look by hand). Also the editor's bake
    (tools/editor/bakepacks.py), as its road packs go live."""
    only = {tuple(int(t) for t in k.split(",")) for k in blocks}
    A, B = read_roads(a, only), read_roads(b, only)
    plan, byhand = {}, []
    for key, kz in sorted(blocks.items()):
        c = tuple(int(t) for t in key.split(","))
        if c not in A:                    # (a pack BEFORE does not have: the same in both, so are its edits)
            plan[key] = kz
            say(f"  block {key}: not in BEFORE, its edits kept as they are")
            continue
        old = {j: pts for j, kind, pts in A.get(c, {}).get("kerbs", [])}
        okind = {j: kind for j, kind, pts in A.get(c, {}).get("kerbs", [])}
        new = B.get(c, {}).get("kerbs", [])
        nu = shapely.union_all([LineString(pts).buffer(0.6, cap_style="flat") for j_, k_, pts in new]) if new else None
        moved, added, rows = {}, [], []
        for js, ed in sorted(kz["edits"].items(), key=lambda kv: int(kv[0])):
            j = int(js)
            if j not in old:
                rows.append(f"    {j}: no such kerb in BEFORE (the edit already points nowhere)")
                continue
            to, share, cover = _match(old[j], new)
            if to is None and ed.get("pts"):
                to = _match(np.asarray(ed["pts"], np.float64), new)[0]     # (a new kerb lying where he drew it)
            lo = LineString(old[j])
            left = 0.0 if nu is None else lo.intersection(nu).length / max(lo.length, 1e-6)    # (of it, along any new kerb)
            what = "hidden" if ed.get("hidden") else "reshaped" if "pts" in ed else ",".join(ed)
            # (a line cut in two: a hidden or painted one's pieces all take it; one with its own points goes to one)
            more = [] if to is not None and "pts" in ed else _reshaped(old[j], okind[j], new, whole="pts" in ed)
            tos = sorted({t for t in ([to] if to is not None else []) + more if t == to or str(t) not in moved})
            if tos:
                for t in tos:
                    moved[str(t)] = ed
                rows.append(f"    {j} ({what}): -> {tos if len(tos) > 1 else tos[0]}" + ("" if tos == [j] else "  (index changed)")
                            + ("" if tos == [to] else "  (reshaped by the road edit)"))
            elif left >= 0.25:
                rows.append(f"    {j} ({what}): {left:.0%} of it still stands, in other lines ({share:.0%} along {cover}): by hand")
                byhand.append({"block": key, "was": j, "along": cover, "left": round(left, 2), "edit": ed})
            elif ed.get("hidden"):
                rows.append(f"    {j} (hidden): gone ({left:.0%} of it left): the edit is dropped")
            else:
                pts = ed.get("pts") or [[round(float(x), 2), round(float(y), 2)] for x, y in old[j]]
                added.append({"pts": pts, **({"paint": ed["paint"]} if "paint" in ed else {})})
                rows.append(f"    {j} ({what}): its kerb is gone ({left:.0%} left): his line kept as a drawn kerb")
        say(f"  block {key}: {len(kz['edits'])} edits, {len(old)} -> {len(new)} kerbs")
        say("\n".join(rows))
        nk = {"edits": moved}
        if kz.get("added") or added:
            nk["added"] = list(kz.get("added", [])) + added
        plan[key] = nk
    return plan, byhand


def carry_drains(a: Path, b: Path, blocks: dict, say=print) -> tuple[dict, list]:
    """blocks: {"ci,cj": world.json blocks[k].drains with edits} (the city's road drains changed in the editor:
    src/editor/modules/drains.tsx), carried as kerbs are: each to the new drain lying along its old one. A drain that is
    gone takes a hidden edit with it; any other edit of a gone drain is left for a look by hand."""
    only = {tuple(int(t) for t in k.split(",")) for k in blocks}
    A, B = read_roads(a, only), read_roads(b, only)
    plan, byhand = {}, []
    for key, dz in sorted(blocks.items()):
        c = tuple(int(t) for t in key.split(","))
        if c not in A:
            plan[key] = dz
            say(f"  block {key}: not in BEFORE, its drain edits kept as they are")
            continue
        old = {j: pts for j, kind, pts in A[c]["drains"]}
        okind = {j: kind for j, kind, pts in A[c]["drains"]}
        new = B.get(c, {}).get("drains", [])
        moved, rows = {}, []
        for js, ed in sorted(dz["edits"].items(), key=lambda kv: int(kv[0])):
            j = int(js)
            if j not in old:
                rows.append(f"    {j}: no such drain in BEFORE (the edit already points nowhere)")
                continue
            to = _match(old[j], new)[0]
            if to is None and ed.get("pts"):
                to = _match(np.asarray(ed["pts"], np.float64), new)[0]
            what = "hidden" if ed.get("hidden") else ",".join(ed)
            # (a line cut in two: a hidden or painted one's pieces all take it; one with its own points goes to one)
            more = [] if to is not None and "pts" in ed else _reshaped(old[j], okind[j], new, whole="pts" in ed)
            tos = sorted({t for t in ([to] if to is not None else []) + more if t == to or str(t) not in moved})
            if tos:
                for t in tos:
                    moved[str(t)] = ed
                rows.append(f"    {j} ({what}): -> {tos if len(tos) > 1 else tos[0]}" + ("" if tos == [j] else "  (index changed)")
                            + ("" if tos == [to] else "  (reshaped by the road edit)"))
            elif ed.get("hidden"):
                rows.append(f"    {j} (hidden): gone: the edit is dropped")
            else:
                rows.append(f"    {j} ({what}): its drain is gone: by hand")
                byhand.append({"kind": "drains", "block": key, "was": j, "edit": ed})
        say(f"  block {key}: {len(dz['edits'])} drain edits, {len(old)} -> {len(new)} drains")
        say("\n".join(rows))
        plan[key] = {"edits": moved} if moved else None
    return plan, byhand


def cmd_carry(a: Path, b: Path, edits: Path, out: str | None) -> None:
    W = json.loads(edits.read_text())
    blocks = {k: v["kerbs"] for k, v in W.get("blocks", {}).items() if isinstance(v, dict) and v.get("kerbs", {}).get("edits")}
    plan, byhand = carry_blocks(a, b, blocks)
    if out:
        Path(out).write_text(json.dumps({"blocks": plan, "by_hand": byhand}, indent=1))
        print(f"carried edits: {out} (blocks[k].kerbs as they would be; world.json itself is not touched)")


def main(argv: list[str]) -> None:
    opt = {a.split("=")[0][2:]: (a.split("=", 1)[1] if "=" in a else "1") for a in argv if a.startswith("--")}
    pos = [a for a in argv if not a.startswith("--")]
    top = int(opt.get("top", 20))
    if pos[0] == "stats":
        cmd_stats(Path(pos[1]), top)
    elif pos[0] == "compare":
        cmd_compare(Path(pos[1]), Path(pos[2]), top, opt.get("json"))
    elif pos[0] == "carry":
        cmd_carry(Path(pos[1]), Path(pos[2]), Path(opt.get("edits", "public/edits/world.json")), opt.get("out"))
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
