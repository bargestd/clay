"""The editor's wall and gate edits carried to a new build of the wall packs (Kobina, 29 Oct 2026: the walls laid out
again city-wide, after he had fixed some by hand). world.json keys them by index in their block: `blocks[k].walls.edits`
by the wall's place among the block's wall lines, `blocks[k].gates.edits` by the gate's place among its gates, both in
the wall pack's order, which any new layout changes. Drawn walls and placed gates (`added`) are kept as they are.

  a wall edit   goes to the new wall that runs along the same line (over 70 % of each within 1 m of the other). Where
                none does: a wall he reshaped (`pts`) becomes a drawn wall on his line, with the height and material it
                had; a wall he hid stays out (new walls that run mostly along it are hidden); anything else is listed.
  his lines     every new wall that runs mostly (50 %) within 3 m of a line he drew or reshaped is hidden, so his line
                is the only wall there
  a gate edit   goes to the new gate within 2 m of the old one (6 m of where he moved it); where none is, a gate he moved
                is placed where he put it (`gates.added`, as the editor places one); anything else is listed.

    python tools/walls/wallcarry.py plan OLD_DATA NEW_DATA [--edits=public/edits/world.json] [--out=wall-plan.json]
    python tools/walls/wallcarry.py apply wall-plan.json [--edits=public/edits/world.json]

DATA is a folder holding packs/ (public/data/v1, or a staging folder's v1). Apply the plan as the new packs go live,
with no editor tab open on the old file (a tab saves the whole file). The editor's bake carries them the same way as it
swaps wall packs (tools/editor/bakepacks.py: carry_blocks with bake=True).
"""
from __future__ import annotations

import gzip
import json
import math
import struct
import sys
import time
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point

DETAIL = (-20000.0, -10000.0, 38000.0, 24000.0)
CHUNK, CPP = 500.0, 4
DT = {"u8": "<u1", "i8": "<i1", "u16": "<u2", "i16": "<i2", "u32": "<u4", "i32": "<i4", "f32": "<f4"}
SAME, ALONG, NEAR = 0.7, 0.5, 3.0     # (1.5 m left new walls running beside his lines a few metres off: double walls)
GATE_H = 2.1                 # src/gen/walls.ts GATE_H: a city gate's height


def read_container(path: Path) -> tuple[dict, dict]:
    raw = gzip.decompress(path.read_bytes())
    assert raw[:4] == b"ACR1", path
    hl = struct.unpack("<I", raw[4:8])[0]
    meta = json.loads(raw[8:8 + hl])
    base = 8 + hl + ((-(8 + hl)) % 8)
    return meta, {k: np.frombuffer(raw[base + s["offset"]: base + s["offset"] + s["length"]], DT[s["dtype"]]) for k, s in meta["sections"].items()}


def read_blocks(data: Path, want: set) -> dict:
    """(ci, cj) -> {"walls": [(xy, h m, mat)], "gates": [(x, y, head, w)]} in pack order, for the blocks in `want`"""
    out = {}
    for pi, pj in sorted({(ci // CPP, cj // CPP) for ci, cj in want}):
        f = data / "packs" / f"w_{pi}_{pj}.bin"
        if not f.exists():
            continue
        meta, s = read_container(f)
        q = meta["quant"]
        v = (s["wl_lo"].astype(np.uint16) | (s["wl_hi"].astype(np.uint16) << 8)).view(np.int16).astype(np.int64).reshape(-1, 2)
        gq = s["gt_q"].astype(np.int64).reshape(-1, 2)
        ij = s["chunk_ij"].reshape(-1, 2)
        k = g = d = 0
        for c in range(len(ij)):
            ci, cj = pi * CPP + int(ij[c][0]), pj * CPP + int(ij[c][1])
            ox, oy = DETAIL[0] + (ci + 0.5) * CHUNK, DETAIL[1] + (cj + 0.5) * CHUNK
            walls, gates = [], []
            for _ in range(int(s["wl_n"][c])):
                n = int(s["wl_len"][k])
                walls.append((np.cumsum(v[d:d + n], axis=0) * q + (ox, oy), s["wl_h"][k] / 10.0, int(s["wl_mat"][k])))
                d += n
                k += 1
            for _ in range(int(s["gt_n"][c])):
                gates.append((gq[g][0] * q + ox, gq[g][1] * q + oy, s["gt_head"][g] / 256.0 * 2 * math.pi, s["gt_w"][g] / 10.0))
                g += 1
            if (ci, cj) in want:
                out[(ci, cj)] = {"walls": walls, "gates": gates}
    return out


def share(a: LineString, b: LineString, d: float) -> float:
    """The share of a that lies within d of b."""
    return a.intersection(b.buffer(d, cap_style="flat")).length / max(a.length, 1e-6)


def same_block(old: dict, new: dict) -> bool:
    """whether a block's walls and gates read the same from two builds"""
    return (len(old["walls"]) == len(new["walls"]) and len(old["gates"]) == len(new["gates"])
            and all(np.array_equal(p, q) and h == g and m == k for (p, h, m), (q, g, k) in zip(old["walls"], new["walls"]))
            and all(p == q for p, q in zip(old["gates"], new["gates"])))


def carry_blocks(a: Path, b: Path, blocks: dict, say=print, bake: bool = False) -> tuple[dict, list]:
    """blocks: {"ci,cj": world.json blocks[k]} with wall or gate edits or drawn walls, from the packs of data folder `a`
    to those of `b`: ({"ci,cj": {"walls": {"edits", "added"}, "gates": edits, "gates_added": [...]}}, the edits left
    for a look by hand). `bake` (the editor's bake, tools/editor/bakepacks.py, as its wall packs go live): a block whose
    walls and gates read the same in both is left as it is, and only new walls that run along no old one are hidden
    along his lines (a city wall he left standing beside his line stays)."""
    want = {tuple(int(x) for x in k.split(",")) for k in blocks}
    A, B = read_blocks(a, want), read_blocks(b, want)
    plan = {"blocks": {}, "by_hand": []}
    n = {"same": 0, "moved": 0, "drawn": 0, "hidden_gone": 0, "hid_new": 0, "gates": 0, "gates_placed": 0}
    for key in sorted(blocks):
        v = blocks[key]
        ck = tuple(int(x) for x in key.split(","))
        old, new = A.get(ck, {"walls": [], "gates": []}), B.get(ck, {"walls": [], "gates": []})
        if bake and same_block(old, new):
            continue
        nl = [LineString(xy) for xy, _h, _m in new["walls"]]
        if bake:
            ol = [LineString(xy) for xy, _h, _m in old["walls"]]
            tree = shapely.STRtree(ol)
            had = {i for i, ln in enumerate(nl)
                   if any(min(share(ln, ol[k], 1.0), share(ol[k], ln, 1.0)) > SAME for k in tree.query(ln, predicate="dwithin", distance=1.0))}
        edits_w, added = {}, list(v.get("walls", {}).get("added", []))
        his = [LineString(w["pts"]) for w in added if len(w.get("pts", [])) >= 2 and not w.get("hidden")]
        gone = []                                          # old lines he hid that found no new wall
        for old_i, ed in v.get("walls", {}).get("edits", {}).items():
            j = int(old_i)
            if j >= len(old["walls"]):
                plan["by_hand"].append({"block": key, "kind": "wall", "index": j, "edit": ed, "why": "no such wall in the old packs"})
                continue
            xy, h, mat = old["walls"][j]
            lo = LineString(xy)
            best, bi = 0.0, None
            for i, ln in enumerate(nl):
                if ln.distance(lo) > 1.0:
                    continue
                f = min(share(ln, lo, 1.0), share(lo, ln, 1.0))
                if f > best:
                    best, bi = f, i
            if bi is not None and best > SAME and str(bi) not in edits_w:
                edits_w[str(bi)] = ed
                n["same" if bi == j else "moved"] += 1
                if ed.get("pts") and not ed.get("hidden"):
                    his.append(LineString(ed["pts"]))
                continue
            if ed.get("hidden"):
                gone.append(lo)
                n["hidden_gone"] += 1
            elif ed.get("pts"):
                w = {"id": f"wall_carried_{key.replace(',', '_')}_{j}", "name": "Wall (your line)", "pts": ed["pts"],
                     "h": ed.get("h", round(float(h), 1)), "mat": ed.get("mat", mat)}
                if ed.get("colour"):
                    w["colour"] = ed["colour"]
                if not any(x.get("id") == w["id"] for x in added):
                    added.append(w)
                his.append(LineString(ed["pts"]))
                n["drawn"] += 1
            else:
                plan["by_hand"].append({"block": key, "kind": "wall", "index": j, "edit": ed, "why": "no new wall along it"})
        # new walls along his lines, or along a wall he took out, are hidden (his line is the wall there)
        for i, ln in enumerate(nl):
            if str(i) in edits_w or (bake and i in had):
                continue
            if any(share(ln, g, 1.0) > ALONG for g in gone) or any(share(ln, g, NEAR) > ALONG for g in his):
                edits_w[str(i)] = {"hidden": True}
                n["hid_new"] += 1
        edits_g, gates_added = {}, list(v.get("gates", {}).get("added", []))
        for old_i, ed in v.get("gates", {}).get("edits", {}).items():
            j = int(old_i)
            if j >= len(old["gates"]):
                plan["by_hand"].append({"block": key, "kind": "gate", "index": j, "edit": ed, "why": "no such gate in the old packs"})
                continue
            x, y, _hd, _w = old["gates"][j]
            at = [(x, y, 2.0)] + ([(ed["x"], ed["y"], 6.0)] if "x" in ed else [])
            hit = None
            for px, py, r in at:
                ds = [math.hypot(gx - px, gy - py) for gx, gy, _a, _b in new["gates"]]
                k = int(np.argmin(ds)) if ds else -1
                if k >= 0 and ds[k] <= r and str(k) not in edits_g:
                    hit = k
                    break
            if hit is None:
                if "x" in ed and not ed.get("hidden"):          # a gate he moved: placed where he put it, as the editor places one
                    g = {"id": f"gate_carried_{key.replace(',', '_')}_{j}", "name": "Gate (your place)", "x": ed["x"], "y": ed["y"],
                         "hd": ed.get("hd", round(math.degrees(_hd)) % 360), "w": ed.get("w", round(float(_w), 1)), "h": ed.get("h", GATE_H),
                         "style": ed.get("style", 0)}
                    for k2 in ("colour", "lamps"):
                        if k2 in ed:
                            g[k2] = ed[k2]
                    gates_added.append(g)
                    n["gates_placed"] += 1
                else:
                    plan["by_hand"].append({"block": key, "kind": "gate", "index": j, "edit": ed, "why": "no new gate near"})
                continue
            edits_g[str(hit)] = ed
            n["gates"] += 1
        plan["blocks"][key] = {"walls": {"edits": edits_w, "added": added}, "gates": edits_g,
                               "gates_added": [g for g in gates_added if not any(g is x for x in v.get("gates", {}).get("added", []))]}
    say(f"wall edits: {n['same']} keep their index, {n['moved']} move to a new one, {n['drawn']} become drawn walls on his line, "
        f"{n['hidden_gone']} hidden walls are gone; {n['hid_new']} new walls along his lines hidden; {n['gates']} gate edits carried, "
        f"{n['gates_placed']} moved gates placed where he put them; "
        f"{len(plan['by_hand'])} for a look by hand")
    for h in plan["by_hand"]:
        say(f"  by hand: block {h['block']} {h['kind']} #{h['index']} ({h['why']}): {json.dumps(h['edit'])[:120]}")
    return plan["blocks"], plan["by_hand"]


def block_after(block: dict, nb: dict) -> dict:
    """a block's walls and gates (world.json blocks[k]) with the carried edits, as cmd_apply sets them: {"walls": ...,
    "gates": ...}, None where nothing is left"""
    w = {k: nb["walls"][k] for k in ("edits", "added") if nb["walls"][k]}
    g = {k: v for k, v in block.get("gates", {}).items() if k != "edits"}
    if nb["gates"]:
        g["edits"] = nb["gates"]
    if nb.get("gates_added"):
        have = list(g.get("added", []))
        g["added"] = have + [x for x in nb["gates_added"] if not any(y.get("id") == x["id"] for y in have)]
    return {"walls": w or None, "gates": g or None}


def cmd_plan(a: Path, b: Path, edits: Path, out: str | None) -> None:
    blocks = {k: v for k, v in json.loads(edits.read_text())["blocks"].items() if v.get("walls") or v.get("gates", {}).get("edits")}
    plan, by_hand = carry_blocks(a, b, blocks)
    Path(out or "wall-plan.json").write_text(json.dumps({"blocks": plan, "by_hand": by_hand}, indent=1))


def cmd_apply(plan_file: Path, edits: Path) -> None:
    d = json.loads(edits.read_text())
    plan = json.loads(plan_file.read_text())
    nw = ng = 0
    for key, nb in plan["blocks"].items():
        b = d["blocks"].setdefault(key, {})
        w = {k: nb["walls"][k] for k in ("edits", "added") if nb["walls"][k]}
        if w:
            b["walls"] = w
        else:
            b.pop("walls", None)
        if nb["gates"]:
            b.setdefault("gates", {})["edits"] = nb["gates"]
        elif "gates" in b:
            b["gates"].pop("edits", None)
        if nb.get("gates_added"):
            have = b.setdefault("gates", {}).setdefault("added", [])
            have += [g for g in nb["gates_added"] if not any(x.get("id") == g["id"] for x in have)]
        if "gates" in b and not b["gates"]:
            del b["gates"]
        nw += len(nb["walls"]["edits"])
        ng += len(nb["gates"])
    d["savedAt"] = int(time.time() * 1000)
    tmp = edits.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n")
    tmp.replace(edits)
    print(f"{edits}: {nw} wall edits and {ng} gate edits set in {len(plan['blocks'])} blocks")


def main(argv: list[str]) -> None:
    pos = [x for x in argv if not x.startswith("--")]
    opts = dict(x[2:].split("=", 1) for x in argv if x.startswith("--") and "=" in x)
    edits = Path(opts.get("edits", Path(__file__).resolve().parents[2] / "public/edits/world.json"))
    if pos[:1] == ["plan"]:
        cmd_plan(Path(pos[1]), Path(pos[2]), edits, opts.get("out"))
    elif pos[:1] == ["apply"]:
        cmd_apply(Path(pos[1]), edits)
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
