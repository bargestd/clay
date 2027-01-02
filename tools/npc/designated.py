"""Every vehicle's near level with its panels exactly as they are designated in the vehicles editor (carpack.py WHOLE): whole triangles, no outline's slices.
The bodies wasm/accra-cabin mend.rs then opens the shut lines of. Written beside the live pack, which this never touches:
   cd pipeline && uv run python ../tools/npc/designated.py [--out=<folder>] [--cars=<name>,...] [--jobs=5]
<out>/vehicles0d.bin (the near vertex, vehicles0g.bin's) and vehicles0d.json {name: {nv, ni, v, i, i32, panels, marked}}; `marked`: how many triangles were
designated by hand, by panel id. A car alone (--cars) is put into the files there are."""
import json, os, struct, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; NPC = ROOT / "public" / "data" / "v1" / "npc"

def one(cid: str, out: Path) -> None:
    """a car of its own, in this process (carpreview.py does the packing)"""
    sys.path.insert(0, str(HERE)); import carpack, carpreview
    carpack.WHOLE = True; e = json.loads(carpack.EDITS.read_text())["settings"]["cars"]; f = out.with_suffix(".edits.json"); f.write_text(json.dumps(e))
    sys.argv = ["carpreview.py", cid, str(f), str(out)]; carpreview.main()

# our own models that have an inside: as they stand in the near pack, with no panels to open
OURS = {"bus": "vehicles0.bin"}

def ours(m: dict) -> tuple[dict, bytes]:
    g = m["lods"][0]; wide = g["nv"] > 65535; raw = (NPC / OURS[m["name"]]).read_bytes(); v = raw[g["v"]:g["v"] + g["nv"] * 24]
    return {"nv": g["nv"], "ni": g["ni"], "v": 0, "i": len(v), "i32": wide, "panels": None}, v + raw[g["i"]:g["i"] + g["ni"] * (4 if wide else 2)]

def marked(e: dict, cid: str) -> dict:
    b, n = e.get(cid + ":b") or [], {}
    for k in range(1, len(b) - 2, 3): n[str(int(b[k]))] = n.get(str(int(b[k])), 0) + int(b[k + 2])
    return n

if __name__ == "__main__":
    opt = {a[2:].split("=")[0]: (a.split("=", 1) + ["1"])[1] for a in sys.argv[1:] if a.startswith("--")}
    if "one" in opt: one(opt["one"], Path(opt["to"])); sys.exit()
    d = json.loads((NPC / "vehicles.json").read_text()); e = json.loads((ROOT / "public" / "edits" / "world.json").read_text())["settings"]["cars"]; to = Path(opt.get("out", NPC))
    names = [m["name"] for m in d["models"] if m and m.get("cabin") and (m.get("panels") and m.get("g") or m["name"] in OURS)]; by = {m["name"]: m for m in d["models"] if m}; pick = opt["cars"].split(",") if "cars" in opt else names
    have = {}; j, b = to / "vehicles0d.json", to / "vehicles0d.bin"
    if "cars" in opt and j.exists():
        old = b.read_bytes(); have = {n: (r, old[r["v"]:r["v"] + r["size"]]) for n, r in json.loads(j.read_text()).items()}
    with tempfile.TemporaryDirectory() as tmp:
        def run(n: str):
            if n in OURS: return n, ours(by[n]), ""
            f = Path(tmp) / f"{n}.bin"; p = subprocess.run([sys.executable, __file__, f"--one={n}", f"--to={f}"], capture_output=True, text=True, env=os.environ | {"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1"})
            if p.returncode: return n, None, (p.stdout + p.stderr)[-600:]
            return n, (json.loads(f.with_name(f.name + ".json").read_text()), f.read_bytes()), ""
        with ThreadPoolExecutor(int(opt.get("jobs", 5))) as ex:
            for n, got, why in ex.map(run, pick):
                if got is None: print(f"{n}: FAILED {why}"); continue
                have[n] = got
    out, at = {}, 0; parts = []
    for n in names:
        if n not in have: continue
        r, raw = have[n]; raw += b"\0" * (-len(raw) % 4); i = r["i"] - (r["v"] if "size" in r else 0)
        out[n] = {k: v for k, v in r.items() if k not in ("v", "i", "size", "marked")} | {"v": at, "i": at + i, "size": len(raw), "marked": marked(e, n)}; parts.append(raw); at += len(raw)
    b.write_bytes(b"".join(parts)); j.write_text(json.dumps(out)); print(f"{len(out)} vehicles, {at / 1e6:.1f} MB, {sum(r['ni'] for r in out.values()) // 3} triangles")
