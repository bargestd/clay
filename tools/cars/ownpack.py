"""The cars for projects that are not the city (the Cars pack, src/player/packs/cars.ts): the city's own six built models as they are, out of
the game's vehicle pack, and nothing that came from outside. Their one picture is made new here: plain number plates with invented numbers
(the city's atlas has a police crest, a flag and pictures whose source is not cleared). The motorbike goes without its rider, who is not one
of Adam's people. Beside them a lane graph of one short road far away, so that the traffic's simulation has something to lay a project's own
roads over (wasm/accra-sim edits.rs).

    uv run --no-project --with numpy --with pillow python tools/cars/ownpack.py

reads public/data/v1/npc/vehicles{.json,.bin,0.bin} (tools/npc/pack_models.py), writes public/cars/own/; CREDITS.md there is written by hand."""
import gzip, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/npc"))
import pack_models as P  # noqa: E402  (its letters and where a plate lies in the picture)

SRC, OUT = ROOT / "public/data/v1/npc", ROOT / "public/cars/own"
KEEP = ["sedan", "hatch", "suv", "pickup", "trotro", "moto"]
RIDER = {16, 17, 18, 19, 26}   # skin, shirt, trousers, helmet, visor (blender/npc/accra_vehicles.py)
(OUT / "npc").mkdir(parents=True, exist_ok=True)
meta = json.loads((SRC / "vehicles.json").read_text())
src = {"vehicles0.bin": (SRC / "vehicles0.bin").read_bytes(), "vehicles.bin": (SRC / "vehicles.bin").read_bytes()}
out = {k: bytearray() for k in src}

def lod(L, f, size, bare):
    v = np.frombuffer(src[f], np.uint8, L["nv"] * size, L["v"]).reshape(-1, size)
    kind = "<u4" if L.get("i32") else "<u2"
    i = np.frombuffer(src[f], kind, L["ni"], L["i"]).astype(np.int64)
    if bare:
        t = i.reshape(-1, 3)
        i = t[~np.isin(v[t[:, 0], 15], list(RIDER))].reshape(-1)
        use, i = np.unique(i, return_inverse=True)
        v = v[use]
    b = out[f]
    at_v = len(b); b += v.tobytes()
    at_i = len(b); b += i.reshape(-1).astype(kind).tobytes()
    b += bytes(-len(b) % 4)
    return {**L, "nv": len(v), "ni": len(i), "v": at_v, "i": at_i}

models = []
for m in meta["models"]:
    if m["name"] not in KEEP or m["role"] != m["name"]:
        continue
    bare = m["name"] == "moto"
    lods = [lod(L, "vehicles.bin" if k else "vehicles0.bin", 20 if k else 24, bare) for k, L in enumerate(m["lods"])]
    models.append({**m, "lods": lods, **({"hgt": 1.15} if bare else {})})
assert [m["name"] for m in models] == KEEP

# ---- the picture: four plates of each colour, two by two, and the motorbike's
S = P.SS
def plate(text, bg, ink=P.INK, size=(256, 64)):
    w, h = size
    im = Image.new("RGB", (w * S, h * S), bg)
    d = P.ImageDraw.Draw(im)
    d.rounded_rectangle((2 * S, 2 * S, (w - 2) * S - 1, (h - 2) * S - 1), radius=5.4 * S, outline=ink, width=round(2 * S))
    H, cw, gap = h * 0.6 * S, 0.092 * w * S, 0.03 * w * S
    P.stroke_text(d, text, (w * S - P.text_width(text, cw, gap)) / 2, (h * S - H) / 2, H, cw, gap, 5 * S, fill=ink)
    return im.resize((w, h), Image.LANCZOS)
atlas = Image.new("RGB", (1024, 1024), (128, 128, 128))
for (u, v), bg, texts in ((P.A_WHITE, P.PLATE_WHITE, ["R48 27T", "T73 15S", "W20 96N", "E56 31P"]), (P.A_YELLOW, P.PLATE_YELLOW, ["T19 48R", "R82 03M", "N64 72S", "S30 59T"])):
    x, y = round(u * 1024), round(v * 1024)
    for k, t in enumerate(texts):
        atlas.paste(plate(t, bg), (x + k % 2 * 256, y + k // 2 * 64))
x0, y0, x1, y1 = (round(v * 1024) for v in P.A_MOTO)
atlas.paste(plate("M61 8", P.PLATE_BLUE, P.INK_WHITE, (x1 - x0, y1 - y0)), (x0, y0))
atlas.save(OUT / "npc/plates.webp", "WEBP", quality=88, method=6)

# ---- the lane graph (wasm/accra-sim graph.rs Graph::parse, version 1): two nodes, a track of 20 m, 60 km to the south-west
PAVED, NO_SIG = 16, 0xFFFF
at = -600000   # (0.1 m)
graph = struct.pack("<4s9I2f", b"ATRF", 1, 2, 1, 2, 0, 0, 0, 0, 0, 3.0, 2.0)
graph += struct.pack("<4f", at * 0.1, at * 0.1, at * 0.1 + 20, at * 0.1)
graph += struct.pack("<IIIHBBBBBBBBHHHHBB", 0, 1, 0, 2, 11, PAVED, 1, 1, 30, 0, 0, 0, NO_SIG, NO_SIG, 0, 0, 0, 3)
graph += struct.pack("<2i2h", at, at, 200, 0)
(OUT / "traffic.bin").write_bytes(gzip.compress(graph, 9, mtime=0))

(OUT / "npc/vehicles.json").write_text(json.dumps({"vertex": meta["vertex"], "vertex0": meta["vertex0"], "models": models, "atlas": {**meta["atlas"], "file": "plates.webp"}}, separators=(",", ":")))
for f, b in out.items():
    (OUT / "npc" / f).write_bytes(bytes(b))
for f in sorted((OUT / "npc").iterdir()):
    print(f.name, f.stat().st_size // 1024, "kB")
