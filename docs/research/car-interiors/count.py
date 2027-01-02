"""How much of every street vehicle is its inside, today: triangles by part in the near level the game draws
(vehicles0g.bin, else 0c, else vehicles0.bin), and who has no seat, dash or trim at all.
  pipeline/.venv/bin/python docs/research/car-interiors/count.py [--md]"""
import json, sys
from pathlib import Path
import numpy as np
NPC = Path(__file__).resolve().parents[3] / "public/data/v1/npc"
D = json.loads((NPC / "vehicles.json").read_text())
V = np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("part", "u1"), ("c", "u1", 3), ("ao", "u1"), ("uv", "<u2", 2)])
raw = {}
def level(m):
    L0 = m["lods"][0]
    f, L = (D["near_g"], m["g"]) if L0.get("f") and m.get("g") else (D["near_c"], L0) if L0.get("f") else ("vehicles0.bin", L0)
    b = raw.setdefault(f, (NPC / f).read_bytes())
    v = np.frombuffer(b, V, L["nv"], L["v"])
    wide = L["nv"] > 65535
    return f, v, np.frombuffer(b, "<u4" if wide else "<u2", L["ni"], L["i"]).reshape(-1, 3)
rows, first = [], {}
for m in D["models"]:
    if m["role"] == "moto" or m.get("bike") or m.get("quad"): continue
    f, v, t = level(m)
    part = v["part"][t[:, 0]]
    c = v["c"][t[:, 0]].astype(float).mean(1)
    P = v["p"]
    kind, group = part & 31, part >> 5   # (the group: 0 the body, 1-3 doors and lids, 4-6 wheels, 7 the steering wheel)
    ins = np.isin(kind, (10, 11, 12)) & ((group < 4) | (group == 7))
    e = P[t[ins]]
    area = float(np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1).sum() / 2) if ins.any() else 0
    n = [int((ins & (kind == k) & (group == 0)).sum()) for k in (10, 11, 12)] + [int((ins & (group > 0) & (group < 4)).sum()), int((group == 7).sum())]
    rows.append((m["role"], m["name"], m.get("weight", 1), len(t), int(ins.sum()), *n, round(area, 1), round(float(c[ins].mean()))))
print("role | model | weight | triangles | inside | trim | seats | dash | on doors and lids | steering wheel | m2 | mean grey (0-255)")
for r in sorted(rows, key=lambda r: (r[0], -r[2])): print(*r, sep=" | ")
