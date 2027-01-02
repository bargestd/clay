"""Every body with panels, written for wasm/accra-cabin/examples/mend.rs: its designated near level (tools/npc/designated.py) and its lids' rows, as src/npc/bodies.ts makes them.
   python tools/npc/bodybins.py <out.bin> [name,...]"""
import json, struct, sys
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parents[2]
NPC = ROOT / "public" / "data" / "v1" / "npc"

def rows(m: dict, own: dict) -> list[float]:
    """a lid's row: its panel (3 bonnet, 4 boot), whether it opens in two leaves, whether it has a back (2: one flat liner, a tailgate that drops)"""
    p, out = m["panels"], []
    for name, panel, at in (("bonnet", 3, 4), ("boot", 4, 6)):
        if not p: break
        a, b = p[at], p[at + 1]
        if any(a) or any(b):
            out += [panel, float(any(a) and any(b) and a[3] * b[3] < 0), float((own.get(name) or {}).get("back", name == "boot"))]
    g = own.get("badgeAt") or own.get("badge")
    return out + ([9.0, g[0], g[3] if len(g) > 3 else 0.0, 10.0, g[1], g[2] if len(g) > 2 else 0.0] if g else []) + ([12.0, own["mid"], 0.0] if own.get("mid") else []) + ([13.0, own["guard"], 0.0] if own.get("guard") else []) + ([14.0, *own["panes"]] if own.get("panes") else []) + ([15.0, own["shut"], 0.0] if own.get("shut") else []) + ([16.0, *own["dark"]] if own.get("dark") else [])

if __name__ == "__main__":
    d = json.loads((NPC / "vehicles0d.json").read_text()); b = (NPC / "vehicles0d.bin").read_bytes(); own = json.loads((ROOT / "src" / "npc" / "bodies.json").read_text())
    pick = sys.argv[2].split(",") if len(sys.argv) > 2 else None; out = []
    for name, g in d.items():
        if pick and name not in pick:
            continue
        m = {"name": name, "panels": g["panels"]}; wide = g.get("i32") or g["nv"] > 65535
        i = np.frombuffer(b, "<u4" if wide else "<u2", g["ni"], g["i"]).astype("<u4"); k = np.array(rows(m, own.get(m["name"], {})), "<f4"); n = m["name"].encode()
        out.append(struct.pack("<4I", len(n), g["nv"], g["ni"], len(k)) + n + b[g["v"]:g["v"] + g["nv"] * 24] + i.tobytes() + k.tobytes())
    Path(sys.argv[1]).write_bytes(struct.pack("<I", len(out)) + b"".join(out)); print(len(out), "bodies")
