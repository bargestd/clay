"""The editor's surface and furniture edits carried to a new build of the road packs (the kerbs have their own:
kerbcheck.py carry, kerbapply.mjs). world.json keys them by index in their block: `blocks[k].surfaces.edits` by the
surface's place among the block's surface polygons, `blocks[k].furniture` by the item's place among the block's
furniture, both in the road pack's order, which any rebuild of that block's roads can change. Each edited surface is
matched to the new polygon that covers the same ground (overlap over 90 % both ways), each edited item to the new item
of the same type within 0.5 m. Unmatched edits are listed and left where they were (a look by hand). The editor's
bake carries them the same way as it swaps road packs (tools/editor/bakepacks.py: carry_blocks with bake=True).

    python tools/roads/editcarry.py plan OLD_DATA NEW_DATA [--edits=public/edits/world.json] [--out=plan.json]
    python tools/roads/editcarry.py apply plan.json [--edits=public/edits/world.json]

DATA is a folder holding packs/ (public/data/v1, or a staging folder's v1). Apply the plan as the new packs go live,
with no editor tab open on the old file (a tab saves the whole file); safe to run again on the same world.json only
before the editor saves over it.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kerbcheck import CHUNK, CPP, DETAIL, QUANT, _deltas, read_container  # noqa: E402


def read_blocks(data: Path, want: set) -> dict:
    """(ci, cj) -> {"surf": [Polygon | None by index], "furn": [(type, x, y) by index]} for the blocks in `want`"""
    out = {}
    packs = {(ci // CPP, cj // CPP) for ci, cj in want}
    for pi, pj in sorted(packs):
        f = data / "packs" / f"r_{pi}_{pj}.bin"
        if not f.exists():
            continue
        meta, s = read_container(f)
        ij = s["chunk_ij"].reshape(-1, 2)
        rings = _deltas(s["rs_lo"], s["rs_hi"], s["rs_rlen"])
        fq = s["fx_q"].astype(np.int64).reshape(-1, 2)
        ra = pa = fa = 0
        for c in range(len(ij)):
            ci, cj = pi * CPP + int(ij[c][0]), pj * CPP + int(ij[c][1])
            ox, oy = DETAIL[0] + (ci + 0.5) * CHUNK, DETAIL[1] + (cj + 0.5) * CHUNK
            ns, nf = int(s["rs_n"][c]), int(s["fx_n"][c])
            r = ra
            surf = []
            for p in range(ns):
                nr = int(s["rs_rings"][pa + p])
                rr = [rings[r + q] * QUANT + (ox, oy) for q in range(nr)]
                r += nr
                surf.append(shapely.make_valid(Polygon(rr[0], [h for h in rr[1:] if len(h) >= 3])) if len(rr[0]) >= 3 else None)
            furn = [(int(s["fx_type"][fa + k]), float(fq[fa + k][0] * QUANT + ox), float(fq[fa + k][1] * QUANT + oy)) for k in range(nf)]
            if (ci, cj) in want:
                out[(ci, cj)] = {"surf": surf, "furn": furn}
            ra = r
            pa += ns
            fa += nf
    return out


def match_surface(old, new: list) -> int | None:
    if old is None or old.is_empty:
        return None
    best, bi = 0.0, None
    for i, q in enumerate(new):
        if q is None or not q.intersects(old):
            continue
        a = old.intersection(q).area
        f = min(a / max(old.area, 1e-6), a / max(q.area, 1e-6))
        if f > best:
            best, bi = f, i
    return bi if best > 0.9 else None


def match_item(old, new: list) -> int | None:
    t, x, y = old
    best, bi = 0.5, None
    for i, (tt, xx, yy) in enumerate(new):
        d = float(np.hypot(xx - x, yy - y))
        if tt == t and d <= best:
            best, bi = d, i
    return bi


def same_part(part: str, a: list, b: list) -> bool:
    """whether a block's surfaces (or furniture) read the same from two builds"""
    if len(a) != len(b):
        return False
    if part == "furn":
        return a == b
    return all((p is None) == (q is None) and (p is None or p.equals_exact(q, 1e-6)) for p, q in zip(a, b))


def carry_blocks(a: Path, b: Path, blocks: dict, say=print, bake: bool = False) -> tuple[dict, list]:
    """blocks: {"ci,cj": world.json blocks[k]} with surface or furniture edits, from the packs of data folder `a` to those
    of `b`: ({"ci,cj": {"surfaces": edits, "furniture": edits}}, the edits left for a look by hand). `bake` (the editor's
    bake, tools/editor/bakepacks.py, as its road packs go live): a block's surfaces or furniture that read the same in
    both keep their edits as they are, and an unmatched edit is left out (its old index names another surface or item
    now), not where it was."""
    want = {tuple(int(v) for v in k.split(",")) for k in blocks}
    A, B = read_blocks(a, want), read_blocks(b, want)
    plan, by_hand = {}, []
    moved = same = 0
    for key in sorted(blocks):
        v = blocks[key]
        ck = tuple(int(x) for x in key.split(","))
        pa, pb = A.get(ck, {"surf": [], "furn": []}), B.get(ck, {"surf": [], "furn": []})
        nb = {}
        for kind, part, pick in (("surfaces", "surf", match_surface), ("furniture", "furn", match_item)):
            src = v.get("surfaces", {}).get("edits", {}) if kind == "surfaces" else v.get("furniture", {})
            if not src:
                continue
            if bake and same_part(part, pa[part], pb[part]):
                nb[kind] = src
                same += len(src)
                continue
            m = {}
            for old_i, ed in src.items():
                j = int(old_i)
                if j < len(pa[part]) and pa[part][j] is not None:
                    ni = pick(pa[part][j], pb[part])
                else:
                    ni = None
                if ni is None or str(ni) in m:
                    by_hand.append({"block": key, "kind": kind, "index": j, "edit": ed})
                    if not bake:
                        m[old_i] = ed                     # (left where it was)
                    continue
                m[str(ni)] = ed
                if ni == j:
                    same += 1
                else:
                    moved += 1
            nb[kind] = m
        plan[key] = nb
    say(f"{same} edits keep their index, {moved} move to a new one, {len(by_hand)} unmatched ({'left out' if bake else 'left as they were'})")
    for h in by_hand:
        say(f"  by hand: block {h['block']} {h['kind']} #{h['index']}: {json.dumps(h['edit'])[:120]}")
    for key, nb in plan.items():
        for kind, m in nb.items():
            old = blocks[key]["surfaces"]["edits"] if kind == "surfaces" else blocks[key]["furniture"]
            ch = {o: n for o, n in zip(old, m) if o != n}
            if ch:
                say(f"  {key} {kind}: {ch}")
    return plan, by_hand


def block_after(block: dict, nb: dict) -> dict:
    """a block's surfaces and furniture (world.json blocks[k]) with the carried edits: {"surfaces": ..., "furniture": ...},
    None where nothing is left"""
    out = {}
    if "surfaces" in nb:
        s = {k: v for k, v in block.get("surfaces", {}).items() if k != "edits"}
        if nb["surfaces"]:
            s["edits"] = nb["surfaces"]
        out["surfaces"] = s or None
    if "furniture" in nb:
        out["furniture"] = nb["furniture"] or None
    return out


def cmd_plan(a: Path, b: Path, edits: Path, out: str | None) -> None:
    blocks = {k: v for k, v in json.loads(edits.read_text())["blocks"].items() if v.get("surfaces", {}).get("edits") or v.get("furniture")}
    plan, by_hand = carry_blocks(a, b, blocks)
    Path(out or "edit-plan.json").write_text(json.dumps({"blocks": plan, "by_hand": by_hand}, indent=1))


def cmd_apply(plan_file: Path, edits: Path) -> None:
    d = json.loads(edits.read_text())
    plan = json.loads(plan_file.read_text())
    n = 0
    for key, nb in plan["blocks"].items():
        b = d["blocks"].setdefault(key, {})
        if "surfaces" in nb:
            b.setdefault("surfaces", {})["edits"] = nb["surfaces"]
            n += len(nb["surfaces"])
        if "furniture" in nb:
            b["furniture"] = nb["furniture"]
            n += len(nb["furniture"])
    d["savedAt"] = int(time.time() * 1000)
    tmp = edits.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n")
    tmp.replace(edits)
    print(f"{edits}: {n} surface and furniture edits set in {len(plan['blocks'])} blocks")


def main(argv: list[str]) -> None:
    pos = [a for a in argv if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in argv if a.startswith("--") and "=" in a)
    edits = Path(opts.get("edits", Path(__file__).resolve().parents[2] / "public/edits/world.json"))
    if pos[:1] == ["plan"]:
        cmd_plan(Path(pos[1]), Path(pos[2]), edits, opts.get("out"))
    elif pos[:1] == ["apply"]:
        cmd_apply(Path(pos[1]), edits)
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
