"""Check the imported base mesh and target bundles: numbers and pictures, never just "ok" (PROMPT.md §15).

    node tools/py.mjs tools/human/check_targets.py

Reads public/data/v1/npc/human/ back through the binary readers (not the importer's memory) and writes
docs/adam/phase-1/targets.json and pictures:
  base.png          the base mesh from four sides, and the head's topology close up
  macros.png        macro targets applied at their anchors (sex × age × build), one shared scale
  regional.png      where a few regional targets move, as heat on the base
Fails on: an error over 0.05 mm, the library over 25 MB compressed, a race target or an ethnic label in any shipped
name (PROMPT.md §2.3), a bundle whose base checksum isn't base.bin's, or a target index outside the base.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from hbas import read_base  # noqa: E402
from htgt import read_bundle  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
OUT = ROOT / "docs/adam/phase-1"
BOUND_M = 0.05e-3
BUDGET_GZ = 25e6

man = json.loads((PACK / "human.json").read_text())
base = read_base(PACK / "base.bin")
pos, faces = base["pos"].astype(np.float64), base["faces"]
n = len(pos)
fails = []
if base["check"] != man["base"]["check"]:
    fails.append("base.bin checksum differs from the manifest")

targets: dict[str, tuple[np.ndarray, np.ndarray]] = {}
for b in man["bundles"]:
    head, rows = read_bundle(PACK / b["file"])
    if head["baseCheck"] != base["check"] or head["baseCount"] != n:
        fails.append(f"{b['name']}: built against another base")
    if head["targets"] != len(b["targets"]):
        fails.append(f"{b['name']}: {head['targets']} targets, manifest says {len(b['targets'])}")
    for meta, (idx, d) in zip(b["targets"], rows):
        if len(idx) and idx.max() >= n:
            fails.append(f"{meta['name']}: index past the base")
        targets[meta["name"]] = (idx, d.astype(np.float64))
ETHNIC = re.compile(r"race|african|asian|caucasian|european|nubian|oriental|negro|mongol|semit|ethnic", re.I)
race = [t for t in targets if ETHNIC.search(t)] + [g for g in man["base"]["groups"] if ETHNIC.search(g)]
if race:
    fails.append(f"race or ethnic names in the pack: {race[:3]}")
worst = man["totals"]["maxErrM"]
if worst > BOUND_M:
    fails.append(f"worst error {worst * 1e3:.4f} mm over {BOUND_M * 1e3} mm")
if man["totals"]["gzipBytes"] > BUDGET_GZ:
    fails.append(f"library {man['totals']['gzipBytes'] / 1e6:.1f} MB gzip, over 25 MB")

# ---- numbers
tri = sum(len(f) - 2 for f in faces)
edges = {tuple(sorted((f[k], f[(k + 1) % len(f)]))) for f in faces for k in range(len(f))}
el = np.array([np.linalg.norm(pos[a] - pos[b]) for a, b in edges])
head_v = pos[:, 1] > man["base"]["heightM"] * 0.87
head_e = np.array([head_v[a] and head_v[b] for a, b in edges])
numbers = {
    "base": {"vertices": n, "faces": len(faces), "quads": sum(len(f) == 4 for f in faces), "triangles": tri,
             "heightM": man["base"]["heightM"], "edgeMedianMm": round(float(np.median(el)) * 1e3, 2),
             "headVertices": int(head_v.sum()), "headEdgeMedianMm": round(float(np.median(el[head_e])) * 1e3, 2)},
    "bundles": [{"name": b["name"], "targets": len(b["targets"]), "bytes": b["bytes"], "gzipBytes": b["gzipBytes"],
                 "movedVertices": sum(t["count"] for t in b["targets"])} for b in man["bundles"]],
    "totals": man["totals"], "boundMm": BOUND_M * 1e3, "budgetGzipMB": BUDGET_GZ / 1e6, "raceTargets": len(race),
    "fails": fails,
}
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "targets.json").write_text(json.dumps(numbers, indent=1) + "\n")


def apply(names_weights: dict[str, float]) -> np.ndarray:
    p = pos.copy()
    for name, w in names_weights.items():
        if name in targets:
            idx, d = targets[name]
            p[idx] += w * d
    return p


# ---- pictures
lo, hi = pos.min(0) - 0.05, pos.max(0) + 0.05
views = [render(pos, faces, v, 360, frame=(lo, hi), label=v) for v in ("front", "34", "left", "back")]
headbox = (np.array([pos[head_v, 0].min(), pos[head_v, 1].min(), pos[head_v, 2].min()]) - 0.01,
           np.array([pos[head_v, 0].max(), pos[head_v, 1].max(), pos[head_v, 2].max()]) + 0.01)
hv = [i for i, f in enumerate(faces) if all(head_v[j] for j in f)]
hf = [faces[i] for i in hv]
views += [render(pos, hf, v, 360, wire=True, frame=headbox, label=f"head {v} (wire)") for v in ("front", "34")]
sheet(views, 3, f"hm08 base: {n} vertices, {len(faces)} faces ({tri} triangles), {man['base']['heightM']:.3f} m").save(OUT / "base.png")

combos = []
for g in ("male", "female"):
    for a in ("young", "old", "child"):
        for m, w in (("average", "average"), ("max", "max"), ("min", "min")):
            name = f"macrodetails/universal-{g}-{a}-{m}muscle-{w}weight"
            if name in targets:
                combos.append((f"{g} {a} {m}/{w}", {name: 1.0, f"macrodetails/sexage-{g}-{a}": 1.0}))
shapes = [apply(c) for _, c in combos]
if shapes:
    allp = np.concatenate(shapes)
    box = (allp.min(0) - 0.05, allp.max(0) + 0.05)
    sheet([render(s, faces, "34", 300, frame=box, label=l) for (l, _), s in zip(combos, shapes)], 6,
          "macro anchors (universal + sexage at weight 1), one scale").save(OUT / "macros.png")

pick = []  # one target per face region, the person's left where there is a side
for region in ("nose", "mouth", "eyes", "chin", "cheek", "ears", "eyebrows", "forehead", "head"):
    names = sorted(t for t in targets if t.split("/")[0] == region)
    left = [t for t in names if "/l-" in t or t.split("/")[-1].startswith("l-")]
    if names:
        pick.append((left or names)[0])
heat_imgs = []
for t in pick:
    idx, d = targets[t]
    v = np.zeros(n); v[idx] = np.linalg.norm(d, axis=1)
    heat_imgs.append(render(pos, hf, "front", 300, values=v / max(v.max(), 1e-9), frame=headbox, label=t[:44]))
if heat_imgs:
    sheet(heat_imgs, 3, "regional targets: where each moves (heat = size of move)").save(OUT / "regional.png")

print(json.dumps({k: numbers[k] for k in ("base", "totals", "raceTargets")}, indent=1))
for b in numbers["bundles"]:
    print(f"  {b['name']:16s} {b['targets']:4d} targets  {b['bytes'] / 1e6:7.3f} MB  gzip {b['gzipBytes'] / 1e6:6.3f} MB  moved {b['movedVertices']}")
print("pictures:", ", ".join(p.name for p in sorted(OUT.glob("*.png"))))
print("check_targets:", "OK" if not fails else "FAILED: " + "; ".join(fails))
sys.exit(1 if fails else 0)
