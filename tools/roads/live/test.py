"""The live road preview's server driven as the dev server drives it: started, sent the edits file as it is and then
with test edits, its answers and times printed.

    python tools/roads/live/test.py '{"way": 478124463, "width": 10}' ['{"way": ..., ...}' ...]

Each argument is one more edit, sent as its own edit document after the ones before it, then all taken away again
(which must answer with no chunks): a city-edits.json "roads" row (t0 0, t1 1 and an id are added), or
'{"node": {...}}' (a "nodes" row: a move, {"id", "x", "y"}), or '{"surfaceRow": {...}}' (a "surfaces" row).
With --exact ROOT (a root made by root.make, its stage holding the whole city's osm.pkl and buildings.pkl): the
roads stage is run on the whole city with the last document, there, and each chunk the preview changed is compared
with it (the server keeps its chunk records: LIVE_KEEP).
"""
from __future__ import annotations

import json
import os
import pickle
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
TREE = HERE.parents[2]
PY = TREE / "pipeline" / ".venv" / "bin" / "python"
OUT = TREE / "pipeline" / "cache" / "live" / "out"

args = sys.argv[1:]
exact = None
if "--exact" in args:
    i = args.index("--exact")
    exact = Path(args[i + 1])
    del args[i:i + 2]
against = False
if "--against" in args:          # (compare with the whole-city run already in that root: same edits, no new run)
    i = args.index("--against")
    exact, against = Path(args[i + 1]), True
    del args[i:i + 2]
city = json.loads((TREE / "public" / "edits" / "city-edits.json").read_text())
world = json.loads((TREE / "public" / "edits" / "world.json").read_text())
bridges = world.get("bridges", [])
rows = []                       # (the file's part, the row)
for n, a in enumerate(args):
    e = json.loads(a)
    if "node" in e:
        rows.append(("nodes", e["node"]))
    elif "surfaceRow" in e:
        rows.append(("surfaces", e["surfaceRow"]))
    else:
        rows.append(("roads", {"t0": 0, "t1": 1, **e, "id": f"live_test_{n}"}))


def doc_of(k: int) -> dict:
    """the edits file with the first k test rows added"""
    d = {**city}
    for key in ("roads", "nodes", "surfaces"):
        d[key] = list(city.get(key) or [])
    for key, r in rows[:k]:
        d[key].append(r)
    return d

(TREE / "pipeline" / "cache" / "live").mkdir(parents=True, exist_ok=True)
t0 = time.time()
p = subprocess.Popen([str(PY), str(HERE / "serve.py")], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     stderr=open(TREE / "pipeline" / "cache" / "live" / "test.log", "w"), env={**os.environ, "LIVE_KEEP": "1", "ROADLIVE_WHO": "tools/roads/live/test.py"})


def answer(n: int) -> dict:
    while True:
        line = p.stdout.readline()
        if not line:
            sys.exit(f"the server stopped (see pipeline/cache/live/test.log)")
        m = json.loads(line)
        if m.get("event"):
            print(f"  [{time.time() - t0:6.1f} s] state {m.get('state')} {m.get('note') or ''}", flush=True)
            continue
        if m.get("id") != n:
            print(f"  (an answer to {m.get('id')}: {m})", flush=True)
            continue
        if m.get("partial"):
            print(f"  [{time.time() - t0:6.1f} s] partial: {sorted(m['chunks'])}", flush=True)
            continue
        return m


def send(n: int, doc: dict) -> dict:
    t = time.time()
    p.stdin.write((json.dumps({"id": n, "city": doc, "bridges": bridges}) + "\n").encode())
    p.stdin.flush()
    m = answer(n)
    print(f"document {n}: {time.time() - t:.1f} s -> {m.get('error') or ''}{sorted(m.get('chunks') or {})} (server {m.get('s')} s, "
          f"{m.get('areas')} areas{', the classifier moves' if m.get('classifier') else ''})", flush=True)
    return m


last = None
send(0, city)                                     # (as saved: what the live packs hold, or close)
for k in range(len(rows)):
    doc = doc_of(k + 1)
    last = (doc, send(k + 1, doc))
    send(100 + k, doc)                            # (the same again: from the kept results)
send(999, city)                                   # (taken away again)
p.stdin.close()
p.wait()

if exact and last:
    doc, m = last
    sys.path.insert(0, str(HERE))
    from diff import in_base_order, same_chunk, how_far
    from base import Base
    if not against:
        (exact / "public" / "edits" / "city-edits.json").write_text(json.dumps(doc))
        print("the whole city with the last document (about 5 minutes) ...", flush=True)
        t = time.time()
        subprocess.run([str(PY), "-m", "accra_pipeline.run", "roads"], cwd=str(exact / "pipeline"), check=True,
                       stdout=subprocess.DEVNULL, stderr=open(TREE / "pipeline" / "cache" / "live" / "test-exact.log", "w"))
        print(f"  {time.time() - t:.0f} s", flush=True)
    elif json.loads((exact / "public" / "edits" / "city-edits.json").read_text()) != doc:
        sys.exit("--against: that root's whole-city run was made with other edits")
    with open(exact / "pipeline" / "cache" / "stage" / "roads.pkl", "rb") as f:
        R = pickle.load(f)["chunks"]
    base = Base(TREE / "pipeline" / "cache" / "stage" / "roads.pkl", TREE / "pipeline" / "cache" / "live" / "base")
    runs = {v.split("/")[0] for v in m["chunks"].values()}
    mine = {}
    for r in runs:
        with open(OUT / r / "chunks.pkl", "rb") as f:
            mine.update(pickle.load(f))
    for cell, c in sorted(mine.items()):
        b = base.get(cell)
        full = in_base_order(R.get(cell) or {k: [] for k in (b or {})}, b)
        print(cell, "SAME as the whole-city run" if same_chunk(c, full) else how_far(c, full))
    # (and the chunks the preview left as they are: are they as they are in the whole-city run too?)
    near = {(ci + di, cj + dj) for ci, cj in mine for di in (-1, 0, 1) for dj in (-1, 0, 1)} - set(mine)
    for cell in sorted(near):
        b = base.get(cell)
        full = in_base_order(R.get(cell) or {k: [] for k in (b or {})}, b)
        if not same_chunk(full, b):
            print(cell, "LEFT AS IT WAS but the whole-city run changed it:", how_far(full, b))
