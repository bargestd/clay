"""The street people's two bald heads (Kobina's Sketchfab man and woman, tools/npc/people/lowpoly.py) as glTF binaries,
for the hair system's head bake (tools/hair/vendor/scripts/bake-head.ts, his hair project's, copied as it is): the
hairstyles are grown on the head they are worn on, in the people's rest pose (metres, +Y up, facing +Z), so the cards
come out where the pack's head is.

A head is the skin above the neck (the face, the ears, the scalp drawn in from the model's cap of hair, and his face
under the beard drawn in as skin), welded where the pieces meet. The bake closes the holes (eyes, lips, the cut of the
neck) and fits it to the reference cranium the styles were designed on.

    cd pipeline && uv run python ../tools/hair/heads.py      (writes tools/hair/heads/{m,f}.glb and heads.json)
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "npc"))
from people import lowpoly  # noqa: E402
from people.rig import B, SKIN  # noqa: E402

OUT = HERE / "heads"


def glb(path: Path, p: np.ndarray, tri: np.ndarray) -> None:
    """a glTF binary of one mesh: positions (f32) and triangles (u32)"""
    pos = p.astype("<f4").tobytes()
    idx = tri.astype("<u4").ravel().tobytes()
    bin_ = pos + idx
    j = {
        "asset": {"version": "2.0", "generator": "accra tools/hair/heads.py"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "indices": 1}]}],
        "buffers": [{"byteLength": len(bin_)}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(pos), "target": 34962},
                        {"buffer": 0, "byteOffset": len(pos), "byteLength": len(idx), "target": 34963}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": len(p), "type": "VEC3",
                       "min": p.min(0).tolist(), "max": p.max(0).tolist()},
                      {"bufferView": 1, "componentType": 5125, "count": tri.size, "type": "SCALAR"}],
    }
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    bin_ += b"\0" * (-len(bin_) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(bin_), 0x004E4942) + bin_)


def head(m: lowpoly.Model) -> tuple[np.ndarray, np.ndarray, float]:
    """the bald head above the neck's cut, welded: (positions, triangles, the cut's height)"""
    scalp, shaven = lowpoly.head_skin(m)
    skin = m.parts["skin"]
    # (the skin from just above the neck's joint: the jaw, the throat and the nape whole; the bake closes the cut flat, and
    # the shoulders the hair rests on are the bake's own shapes about the skeleton: tools/hair/bake.ts)
    cut = float(m.h[B["neck"], 1] + 0.005)
    pieces = [skin, scalp] + ([shaven] if shaven is not None else [])
    P = np.concatenate([q["p"] for q in pieces])
    off = np.cumsum([0] + [len(q["p"]) for q in pieces])
    tri = np.concatenate([q["tri"] + off[k] for k, q in enumerate(pieces)])
    reg = np.concatenate([q["reg"] for q in pieces])
    keep = (P[tri][:, :, 1].min(1) > cut) & (reg[tri] == SKIN).all(1)
    tri = tri[keep]
    # (weld: the model's halves and the drawn-in pieces meet in seams of coincident points)
    _, w = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    w = w.reshape(-1)
    t = w[tri]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    used = np.unique(t)
    remap = np.full(w.max() + 1, -1, np.int64)
    remap[used] = np.arange(len(used))
    Pw = np.zeros((w.max() + 1, 3))
    Pw[w] = P
    return Pw[used], remap[t], cut


def main() -> None:
    OUT.mkdir(exist_ok=True)
    meta = {}
    for female in (False, True):
        m = lowpoly.Model(female)
        p, tri, cut = head(m)
        name = "f" if female else "m"
        glb(OUT / f"{name}.glb", p, tri)
        meta[name] = {"vertices": int(len(p)), "triangles": int(len(tri)), "cut": round(cut, 4),
                      # the head bone and where it turns, in the rest pose: the hair rides on it
                      "bone": int(B["head"]), "joint": [round(float(x), 5) for x in m.h[B["head"]]],
                      "centre": [round(float(x), 5) for x in m.head_c],
                      # the joints the shoulders are laid round (rest pose): neck, chest, the upper arms' heads
                      "neck": [round(float(x), 5) for x in m.h[B["neck"]]], "chest": [round(float(x), 5) for x in m.h[B["chest"]]],
                      "armL": [round(float(x), 5) for x in m.h[B["upperArmL"]]], "armR": [round(float(x), 5) for x in m.h[B["upperArmR"]]]}
        print(f"{name}: {len(p)} vertices, {len(tri)} triangles above y {cut:.3f}")
    (OUT / "heads.json").write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
