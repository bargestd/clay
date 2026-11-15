"""The editor's bake (tools/vite.world.ts): the road packs, or the wall packs, written again from what the stage left
(cache/stage/roads.pkl, walls.pkl) and only those that changed swapped into public/data/v1, each file written beside
the live one and renamed over it (a page loading packs meanwhile never sees half a file), with their entries in the
manifest; the rest of the manifest as it was. A whole `pack` run takes about two minutes (every building pack, the
terrain, the overview); this takes seconds.

    cd pipeline && uv run python ../tools/editor/bakepacks.py roads|walls [--v1=<dir>] [--dry]

The road packs list every chunk that has buildings, as a whole run writes them, so an unchanged pack comes out the same
file byte for byte: those chunks are read from the live building packs (their first two sections, chunk_ij and
chunk_n, decompressed only that far). A pack with roads but no building pack has no place in the manifest: it is told
and left for a whole run. --dry: write nothing live, only tell what would change.

The editor's edits keyed by index in the packs (world.json blocks[k]: kerbs, surfaces and furniture by their place among
the block's in its road pack; walls and gates in its wall pack) can be renumbered by a new build of a block: before the
packs are swapped, the edits in the blocks of the packs that change are carried from the live packs to the new ones.
Kerbs: tools/roads/kerbcheck.py carry_blocks (each to the new kerb lying along its old one; a hidden kerb that is gone
dropped, a reshaped or painted one that is gone kept as a drawn kerb, one that is now part of a longer kerb left out).
Surfaces and furniture: tools/roads/editcarry.py (each to the new surface covering the same ground, the new item of its
type within 0.5 m). Walls and gates: tools/walls/wallcarry.py (each to the new wall along the same line, the new gate
within 2 m; a reshaped wall that is gone kept as a drawn wall, a moved gate as a placed one). A block whose part reads
the same in both keeps its edits as they are; an edit with nothing to go to is left out and listed in
cache/bake/edits-by-hand.json. The plan (each carried block's parts as they will be) is written to
cache/bake/packs/edits-plan.json for tools/editor/carryapply.mjs, which the bake runs as the packs go live.

Last line on stdout, for the bake (which tells the open editors which packs to load again, and the edits):
    bakepacks {"kind": "roads", "changed": [[i, j], ...], "packs": n, "seconds": s,
               "edits": null | {"plan": path, "before": {"ci,cj": {part: as world.json had it}}, "byHand": n}}
"""
import argparse
import json
import os
import pickle
import shutil
import sys
import time
import zlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "roads"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "walls"))
import editcarry  # noqa: E402
import kerbcheck  # noqa: E402
import wallcarry  # noqa: E402
from accra_pipeline import pack  # noqa: E402
from accra_pipeline.fetch import CACHE  # noqa: E402
from accra_pipeline.frame import CHUNKS_PER_PACK  # noqa: E402

STAGE = CACHE / "stage"
WORK = CACHE / "bake" / "packs"
NP = {v: k for k, v in pack.DTYPES.items()}


def head_sections(path: Path, names: tuple[str, ...]) -> dict[str, np.ndarray]:
    """the named sections of a gzipped container (pack.py container), read from the start of the file as far as they
    reach"""
    d, buf, hdr, base, need = zlib.decompressobj(16 + zlib.MAX_WBITS), b"", None, 0, 8
    with open(path, "rb") as f:
        while hdr is None or len(buf) < need:
            if hdr is None and len(buf) >= 8:
                if buf[:4] != b"ACR1":
                    raise ValueError(f"{path}: not a container")
                hl = int(np.frombuffer(buf[4:8], "<u4")[0])
                if len(buf) >= 8 + hl:
                    hdr = json.loads(buf[8:8 + hl])
                    base = 8 + hl + (-(8 + hl)) % 8
                    need = base + max(hdr["sections"][n]["offset"] + hdr["sections"][n]["length"] for n in names)
                    continue
            c = f.read(1 << 16)
            if not c:
                raise ValueError(f"{path}: ends before its sections {names}")
            buf += d.decompress(c)
    out = {}
    for n in names:
        s = hdr["sections"][n]
        out[n] = np.frombuffer(buf, NP[s["dtype"]], s["count"], base + s["offset"])
    return out


def building_chunks(v1: Path, entries: list[dict]) -> set:
    """the chunks the live building packs have buildings in"""
    keys = set()
    for p in entries:
        s = head_sections(v1 / p["file"], ("chunk_ij", "chunk_n"))
        ij, n = s["chunk_ij"], s["chunk_n"]
        for k in range(len(n)):
            if n[k]:
                keys.add((p["i"] * CHUNKS_PER_PACK + int(ij[2 * k]), p["j"] * CHUNKS_PER_PACK + int(ij[2 * k + 1])))
    return keys


def kerbs_after(key: str, nk: dict) -> dict | None:
    """a block's kerbs as kerbcheck carried them (drawn kerbs given ids as tools/roads/kerbapply.mjs gives them)"""
    k = {}
    if nk.get("edits"):
        k["edits"] = nk["edits"]
    added = [x if x.get("id") else {"id": f"kerb_carried_{key.replace(',', '_')}_{i}", "name": "Kerb (your line)", **x}
             for i, x in enumerate(nk.get("added", []))]
    if added:
        k["added"] = added
    return k or None


#: one bake lays the dropped kerbs at the zebra crossings (the roads stage's tl["drops"]) into world.json, as the
#: editor's own (Kobina, 14 Nov 2026): while this file is there; it is renamed .done once they are laid, so a dropped kerb
#: he deletes later is not laid again
ZEBRA_TODO = WORK.parent / "zebra-drops.todo"
zebra_laid = False


def carry_edits(kind: str, v1: Path, new: Path, packs: set, edits: Path, R: dict | None = None) -> dict | None:
    """the index-keyed edits in the blocks of these packs carried from the live packs (v1) to the new ones; None when
    none moves. With ZEBRA_TODO there, the dropped kerbs the roads stage made at the crossings join the blocks' own"""
    global zebra_laid
    W = json.loads(edits.read_text())
    blocks = {}
    for k, v in W.get("blocks", {}).items():
        ci, cj = (int(t) for t in k.split(","))
        if isinstance(v, dict) and (ci // CHUNKS_PER_PACK, cj // CHUNKS_PER_PACK) in packs:
            blocks[k] = v
    rows, after, byhand = [], {}, []
    if kind == "roads":
        kb = {k: v["kerbs"] for k, v in blocks.items() if v.get("kerbs", {}).get("edits")}
        if kb:
            plan, bh = kerbcheck.carry_blocks(v1, new, kb, say=rows.append)
            for k, nk in plan.items():
                after.setdefault(k, {})["kerbs"] = kerbs_after(k, nk)
            byhand += [{"kind": "kerbs", **x} for x in bh]
        db = {k: v["drains"] for k, v in blocks.items() if v.get("drains", {}).get("edits")}
        if db:
            plan, bh = kerbcheck.carry_drains(v1, new, db, say=rows.append)
            for k, nd in plan.items():
                after.setdefault(k, {})["drains"] = nd
            byhand += bh
        sf ={k: v for k, v in blocks.items() if v.get("surfaces", {}).get("edits") or v.get("furniture")}
        if sf:
            plan, bh = editcarry.carry_blocks(v1, new, sf, say=rows.append, bake=True)
            for k, nb in plan.items():
                after.setdefault(k, {}).update(editcarry.block_after(blocks[k], nb))
            byhand += bh
        if R is not None and ZEBRA_TODO.exists():
            allb, laid = W.get("blocks", {}), 0
            for (ci, cj), tl in sorted(R.items()):
                ds = tl.get("drops") or []
                if not ds:
                    continue
                k = f"{ci},{cj}"
                cur = (allb.get(k) or {}).get("drops") or []
                have = {d.get("id") for d in cur}
                add = [d for d in ds if d["id"] not in have]
                if add:
                    blocks.setdefault(k, allb.get(k) or {})
                    after.setdefault(k, {})["drops"] = cur + add
                    laid += len(add)
            zebra_laid = True
            print(f"  dropped kerbs at the zebra crossings: {laid} laid in {sum(1 for f in after.values() if 'drops' in f)} blocks", file=sys.stderr)
    else:
        wb = {k: v for k, v in blocks.items() if v.get("walls") or v.get("gates", {}).get("edits")}
        if wb:
            plan, bh = wallcarry.carry_blocks(v1, new, wb, say=rows.append, bake=True)
            for k, nb in plan.items():
                after.setdefault(k, {}).update(wallcarry.block_after(blocks[k], nb))
            byhand += bh
    same = lambda x, y: json.dumps(x, sort_keys=True) == json.dumps(y, sort_keys=True)  # noqa: E731
    plan = {k: {f: r for f, r in fs.items() if not same(r, blocks[k].get(f))} for k, fs in after.items()}
    plan = {k: fs for k, fs in plan.items() if fs}
    n = sum(len(fs) for fs in plan.values())
    print(f"  edits by index in {len(after)} blocks of the packs that change: {n} parts of {len(plan)} blocks carried, "
          f"{len(byhand)} edits left for a look by hand", file=sys.stderr)
    if not plan and not byhand:
        return None
    for r in rows:
        print(r, file=sys.stderr)
    if byhand:
        log = WORK.parent / "edits-by-hand.json"
        try:
            had = json.loads(log.read_text())
        except (OSError, ValueError):
            had = []
        log.write_text(json.dumps(had + [{"at": time.strftime("%Y-%m-%d %H:%M:%S"), **x} for x in byhand], indent=1))
    if not plan:
        return {"plan": None, "before": {}, "byHand": len(byhand)}
    path = WORK / "edits-plan.json"
    path.write_text(json.dumps({"blocks": plan, "by_hand": byhand}, indent=1))
    return {"plan": str(path), "before": {k: {f: blocks[k].get(f) for f in fs} for k, fs in plan.items()}, "byHand": len(byhand)}


def swap(src: Path, dst: Path) -> None:
    tmp = dst.with_name(dst.name + ".tmp")
    shutil.copyfile(src, tmp)
    os.replace(tmp, dst)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=("roads", "walls"))
    ap.add_argument("--v1", default=str(CACHE.parent.parent / "public" / "data" / "v1"))
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--edits", default=str(CACHE.parent.parent / "public" / "edits" / "world.json"))
    a = ap.parse_args()
    t0, v1 = time.time(), Path(a.v1)
    manifest = json.loads((v1 / "manifest.json").read_text())
    live = manifest["packs"]
    # (written where the bake keeps its work, never over the live files: pack.OUT is where write_* write)
    out = WORK / a.kind
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    pack.OUT = out
    file_key, bytes_key = ("roads", "roadBytes") if a.kind == "roads" else ("walls", "wallBytes")
    if a.kind == "roads":
        with open(STAGE / "roads.pkl", "rb") as f:
            R = pickle.load(f)["chunks"]
        bkeys = building_chunks(v1, live)
        print(f"  roads.pkl and {len(bkeys)} chunks with buildings read in {time.time() - t0:.1f} s", file=sys.stderr)
        made, _ = pack.write_packs([], R, bkeys)
        new = {(p["i"], p["j"]): p for p in made}
    else:
        with open(STAGE / "walls.pkl", "rb") as f:
            W = pickle.load(f)
        print(f"  walls.pkl read in {time.time() - t0:.1f} s", file=sys.stderr)
        # the median barriers laid afresh from the roads stage's (plots.median_walls: the rule's, the roads read off
        # Street View, Kobina's own left to him), after every other wall as the plots stage lays them, and kept in
        # walls.pkl so the lane graph and the next bake read the same
        from accra_pipeline import plots
        with open(STAGE / "roads.pkl", "rb") as f:
            med = plots.median_walls(pickle.load(f))
        was = sum(1 for w in W["walls"] if w.get("src") == plots.MEDIAN_SRC)
        W["walls"] = [w for w in W["walls"] if w.get("src") != plots.MEDIAN_SRC] + med
        if not a.dry:
            tmp = STAGE / "walls.pkl.tmp"
            with open(tmp, "wb") as f:
                pickle.dump(W, f, protocol=pickle.HIGHEST_PROTOCOL)
            tmp.replace(STAGE / "walls.pkl")
        print(f"  median walls {was} -> {len(med)} ({time.time() - t0:.1f} s)", file=sys.stderr)
        made = [{"i": p["i"], "j": p["j"]} for p in live]
        pack.write_walls(W, made)
        new = {(p["i"], p["j"]): p for p in made}
    have = {(p["i"], p["j"]) for p in live}
    for k, p in sorted(new.items()):
        if k not in have and file_key in p:
            print(f"  pack {k} has {a.kind} but no building pack: left for a whole run (npm run data -- pack)", file=sys.stderr)
    changed, swaps = [], []
    for p in live:
        q = new.get((p["i"], p["j"]), {})
        if file_key in q:
            src, dst = out / q[file_key], v1 / q[file_key]
            same = p.get(file_key) == q[file_key] and dst.exists() and dst.read_bytes() == src.read_bytes()
            if same:
                continue
            swaps.append((src, dst))
            p[file_key], p[bytes_key] = q[file_key], q[bytes_key]
        elif file_key in p:
            # (its file stays where it is, as a whole run's would: nothing reads it once the manifest has no entry)
            del p[file_key]
            p.pop(bytes_key, None)
        else:
            continue
        changed.append([p["i"], p["j"]])
    # (the edits are carried reading the live packs as they were: before the swap)
    carried = carry_edits(a.kind, v1, out, {(i, j) for i, j in changed}, Path(a.edits), R if a.kind == "roads" else None) if changed else None
    if not a.dry:
        for src, dst in swaps:
            swap(src, dst)
        if zebra_laid:
            os.replace(ZEBRA_TODO, ZEBRA_TODO.with_suffix(".done"))
    if changed and not a.dry:
        manifest["bytes"][f"{a.kind[:-1]}Packs"] = sum(p.get(bytes_key, 0) for p in live)
        tmp = v1 / "manifest.json.tmp"
        tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        os.replace(tmp, v1 / "manifest.json")
    dt = time.time() - t0
    print(f"  {a.kind}: {len(changed)} of {sum(1 for q in new.values() if file_key in q)} packs changed{' (dry: nothing written)' if a.dry else ''} in {dt:.1f} s", file=sys.stderr)
    print("bakepacks " + json.dumps({"kind": a.kind, "changed": changed, "packs": len(new), "seconds": round(dt, 1), "edits": carried}), flush=True)


if __name__ == "__main__":
    main()
