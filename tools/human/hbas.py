"""HBAS: the universal topology's base mesh, as the bake and the editor read it. Little-endian.

    header (24 bytes)
      0  char[4] "HBAS"   4 u16 version (1)   6 u16 flags (0)
      8  u32 vertex count n   12 u32 face count f   16 u32 uv count m   20 u32 check (htgt.lowbias32 of the positions)
    f32[3n]  positions, metres, Clay's axes (X the person's left, Y up, Z forward)
    u16[4f]  faces' vertex indices, counter-clockwise from the front; a triangle's 4th is 0xFFFF
    u16[4f]  faces' uv indices (the same 0xFFFF)
    f32[2m]  uvs
    u8[f]    face group (names in the manifest), padded to 4
  with flag 1 (the render order, written by tools/human/render_order.mjs after levels.py; write_base leaves it out):
    u32 r (render vertices: the body's, then the face's parts'), u32 the body's, u16[r] per render vertex the one it is
    in the numbering by first use (wasm bake.rs Topology::new), each a permutation of its own: the street's levels
    coarsest first, so each is one run. Readers that know nothing of it read the rest as before.

Faces are kept as quads: the bake triangulates (always the 0-2 diagonal) so the editor and the bake agree.
"""
from __future__ import annotations

import struct

import numpy as np

from htgt import lowbias32

MAGIC = b"HBAS"
HEADER = struct.Struct("<4sHHIIII")
NONE = 0xFFFF


def pack_faces(faces: list[list[int]]) -> np.ndarray:
    a = np.full((len(faces), 4), NONE, np.uint32)
    for k, f in enumerate(faces):
        if not 3 <= len(f) <= 4:
            raise ValueError(f"face {k} has {len(f)} corners")
        a[k, : len(f)] = f
    if a[a != NONE].max(initial=0) >= NONE:
        raise ValueError("index above u16")
    return a.astype("<u2")


def write_base(path, pos_m: np.ndarray, faces, face_uv, uv: np.ndarray, face_group: np.ndarray) -> dict:
    pos = np.ascontiguousarray(pos_m, "<f4")
    check = lowbias32(pos.view("<u4"))
    fv, ft = pack_faces(faces), pack_faces(face_uv)
    g = np.asarray(face_group, np.uint8)
    body = pos.tobytes() + fv.tobytes() + ft.tobytes() + np.ascontiguousarray(uv, "<f4").tobytes() + g.tobytes()
    body += b"\0" * (-len(body) % 4)
    raw = HEADER.pack(MAGIC, 1, 0, len(pos), len(fv), len(uv), check) + body
    with open(path, "wb") as f:
        f.write(raw)
    return {"bytes": len(raw), "check": check}


def read_base(path) -> dict:
    raw = open(path, "rb").read()
    magic, ver, _, n, f, m, check = HEADER.unpack_from(raw, 0)
    if magic != MAGIC or ver != 1:
        raise ValueError(f"{path}: not HBAS v1")
    p = HEADER.size
    pos = np.frombuffer(raw, "<f4", 3 * n, p).reshape(n, 3); p += 12 * n
    fv = np.frombuffer(raw, "<u2", 4 * f, p).reshape(f, 4); p += 8 * f
    ft = np.frombuffer(raw, "<u2", 4 * f, p).reshape(f, 4); p += 8 * f
    uv = np.frombuffer(raw, "<f4", 2 * m, p).reshape(m, 2); p += 8 * m
    g = np.frombuffer(raw, np.uint8, f, p)
    faces = [[int(i) for i in row if i != NONE] for row in fv]
    return {"pos": pos, "faces": faces, "faceUv": ft, "uv": uv, "group": g, "check": check}
