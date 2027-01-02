"""The hand-built places (src/hero/landmarks.gen.ts) whose bounds, and whose model's own box, reach a yard: their paving and planting are in no table
sites.py reads, so a pick is held against them here.  python3 tools/services/marks.py [workshops.json]"""
import gzip
import json
import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def boxes():
    t = (ROOT / "src/hero/landmarks.gen.ts").read_text()
    for m in re.finditer(r'"id": "([^"]+)",.*?"file": "([^"]+)",\s*"anchor": \[\s*([-\d.]+),\s*([-\d.]+)\s*\]', t, re.S):
        f = ROOT / "public/data/v1" / m[2]
        if not f.exists():
            continue
        b = f.read_bytes(); b = gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b
        if b[:4] != b"glTF":
            print("not read:", m[2]); continue
        j = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]]); ax, ay = float(m[3]), float(m[4])
        for n in j["nodes"]:
            if "mesh" not in n:
                continue
            t0, s0 = n.get("translation", [0, 0, 0]), n.get("scale", [1, 1, 1])
            for p in j["meshes"][n["mesh"]]["primitives"]:
                a = j["accessors"][p["attributes"]["POSITION"]]; lo, hi = a["min"], a["max"]
                yield m[1], ax + lo[0] * s0[0] + t0[0], ay - hi[2] * s0[2] - t0[2], ax + hi[0] * s0[0] + t0[0], ay - lo[2] * s0[2] - t0[2]


def near(x, y, all_, r=9.0):
    return sorted({b[0] for b in all_ if b[1] - r < x < b[3] + r and b[2] - r < y < b[4] + r})


if __name__ == "__main__":
    every = list(boxes()); print(len({b[0] for b in every}), "hand-built places")
    d = json.loads(Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else (ROOT / "tools/services/workshops.json").read_text())
    for s in d if isinstance(d, list) else d["workshops"]:
        print(s.get("id") or s["d"], s["x"], s["y"], ", ".join(near(s["x"], s["y"], every)) or "-")
