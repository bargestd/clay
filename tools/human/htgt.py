"""HTGT: Adam's sparse, quantised morph-target bundle (PROMPT.md §4.2). One file per region bundle.

All little-endian. Offsets are from the start of the file.

    header (24 bytes)
      0  char[4]  magic "HTGT"
      4  u16      version (1)
      6  u16      flags (0)
      8  u32      base vertex count (the universal topology's; indices are below it)
     12  u32      base checksum (lowbias32 over the base positions' f32 bits, tools/human/base.py)
     16  u32      target count T
     20  u32      data offset D (= 24 + 12·T, rounded up to 4)
    table (T × 12 bytes, in the manifest's order)
      u32 count n   f32 scale s (metres per unit)   u32 offset (from D)
    data, per target at D + offset (4-aligned):
      u16[n]   vertex indices, strictly increasing
      (pad to 4)
      i16[3n]  deltas x0 y0 z0 x1 …; the delta in metres is q · s

Quantisation: s = max |component| / 32767, q = round(d / s); the error per component is at most s / 2. A vertex
whose largest component is under DROP metres is left out (its whole delta is the error then), so the bound on any
component of any target is max(s / 2, DROP) — checked by check_targets.py, written in the manifest.
Names, regions and the macro factors live in the JSON manifest beside the bundles, not in the binary.
"""
from __future__ import annotations

import struct
from dataclasses import dataclass

import numpy as np

MAGIC = b"HTGT"
VERSION = 1
DROP = 1e-5  # 0.01 mm: smaller moves are left out of a target
HEADER = struct.Struct("<4sHHIIII")
ROW = struct.Struct("<IfI")


@dataclass
class Target:
    """a sparse target: increasing vertex indices and float deltas in metres"""
    idx: np.ndarray  # (n,) int
    delta: np.ndarray  # (n, 3) float64


def lowbias32(x: np.ndarray) -> int:
    """order-dependent hash of u32 words (Clay's src/core/hash.ts lowbias32 folded over the words)"""
    h = np.uint32(0x9E3779B9)
    with np.errstate(over="ignore"):
        for w in np.asarray(x, np.uint32).ravel():
            v = np.uint32(h ^ w)
            v ^= v >> np.uint32(16)
            v = np.uint32(v * np.uint32(0x7FEB352D))
            v ^= v >> np.uint32(15)
            v = np.uint32(v * np.uint32(0x846CA68B))
            v ^= v >> np.uint32(16)
            h = v
    return int(h)


def sparsify(dense_or_sparse_idx: np.ndarray, delta: np.ndarray) -> Target:
    """drop moves under DROP and sort by vertex"""
    keep = np.abs(delta).max(axis=1) >= DROP
    idx = np.asarray(dense_or_sparse_idx)[keep]
    d = np.asarray(delta, np.float64)[keep]
    order = np.argsort(idx, kind="stable")
    idx, d = idx[order], d[order]
    if len(idx) and np.any(np.diff(idx) <= 0):
        raise ValueError("duplicate vertex index in a target")
    return Target(idx.astype(np.int64), d)


def quantise(t: Target) -> tuple[np.ndarray, np.ndarray, float]:
    """(u16 indices, i16 deltas (n, 3), scale)"""
    m = float(np.abs(t.delta).max()) if len(t.idx) else 0.0
    s = m / 32767.0 if m > 0 else 1.0
    q = np.rint(t.delta / s).astype(np.int64)
    assert np.abs(q).max(initial=0) <= 32767
    if len(t.idx) and t.idx.max() > 0xFFFF:
        raise ValueError("vertex index above u16")
    return t.idx.astype("<u2"), q.astype("<i2"), s


def write_bundle(path, targets: list[Target], base_count: int, base_check: int) -> dict:
    """write one bundle; returns per-target {count, scale, maxErr} in order"""
    rows, blobs, info, off = [], [], [], 0
    for t in targets:
        idx, q, s = quantise(t)
        body = idx.tobytes()
        body += b"\0" * (-len(body) % 4)
        body += q.tobytes()
        body += b"\0" * (-len(body) % 4)
        rows.append(ROW.pack(len(idx), s, off))
        blobs.append(body)
        off += len(body)
        err = float(np.abs(q * s - t.delta).max()) if len(t.idx) else 0.0
        info.append({"count": int(len(idx)), "scale": s, "quantErr": err})
    data_off = HEADER.size + ROW.size * len(targets)
    data_off += -data_off % 4
    head = HEADER.pack(MAGIC, VERSION, 0, base_count, base_check & 0xFFFFFFFF, len(targets), data_off)
    raw = head + b"".join(rows)
    raw += b"\0" * (data_off - len(raw))
    raw += b"".join(blobs)
    with open(path, "wb") as f:
        f.write(raw)
    return {"bytes": len(raw), "targets": info}


def read_bundle(path) -> tuple[dict, list[tuple[np.ndarray, np.ndarray]]]:
    """(header, [(indices, deltas in metres (n, 3) float32)])"""
    raw = open(path, "rb").read()
    magic, ver, flags, base_count, base_check, n_t, data_off = HEADER.unpack_from(raw, 0)
    if magic != MAGIC or ver != VERSION:
        raise ValueError(f"{path}: not an HTGT v{VERSION} file")
    out = []
    for k in range(n_t):
        n, s, off = ROW.unpack_from(raw, HEADER.size + ROW.size * k)
        p = data_off + off
        idx = np.frombuffer(raw, "<u2", n, p).astype(np.int64)
        p += 2 * n + (-(2 * n) % 4)
        q = np.frombuffer(raw, "<i2", 3 * n, p).reshape(n, 3)
        out.append((idx, q.astype(np.float32) * np.float32(s)))
    return {"version": ver, "flags": flags, "baseCount": base_count, "baseCheck": base_check, "targets": n_t}, out
