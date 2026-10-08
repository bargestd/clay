"""Export every shipped building footprint (quantised exactly like the packs) for the native roof validator.

  cd pipeline && uv run python ../tools/export_footprints.py [out.fp]

Reads cache/stage/buildings_t.pkl (typology, M5) when present, else buildings_h.pkl. Output (little endian):
  "FPR1" | u32 count | per building:
    u32 key | u8 src | u8 type | u8 hsrc | u8 nrings | f32 height | f32 min_height | u16 ring_len[nrings] | f64 xy[...]
Coordinates are absolute local metres (x east, y north) on the 5 cm grid, outer ring CCW, holes CW.
"""
from __future__ import annotations

import pickle
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
from accra_pipeline.fetch import CACHE  # noqa: E402
from accra_pipeline.frame import QUANT  # noqa: E402


def quantise(coords) -> np.ndarray | None:
    c = np.asarray(coords, np.float64)
    if len(c) > 1 and np.allclose(c[0], c[-1]):
        c = c[:-1]
    q = np.round(c / QUANT).astype(np.int64)
    keep = np.ones(len(q), bool)
    keep[1:] = np.any(q[1:] != q[:-1], axis=1)
    q = q[keep]
    if len(q) > 1 and np.all(q[0] == q[-1]):
        q = q[:-1]
    return q if len(q) >= 3 else None


def main() -> None:
    stage = CACHE / "stage"
    src = stage / "buildings_t.pkl"
    if not src.exists():
        src = stage / "buildings_h.pkl"
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else stage / "footprints.fp"
    with open(src, "rb") as f:
        buildings = pickle.load(f)["buildings"]
    n = 0
    with open(out, "wb") as fo:
        fo.write(b"FPR1" + struct.pack("<I", 0))
        for b in buildings:
            p = b["poly"]
            rings = [quantise(p.exterior.coords)] + [quantise(r.coords) for r in p.interiors]
            if rings[0] is None:
                continue
            rings = [r for r in rings if r is not None]
            fo.write(struct.pack("<IBBBBff", b["key"] & 0xFFFFFFFF, b["src"], b["type"], b.get("hsrc", 0), len(rings),
                                 float(b["height"]), float(b.get("min_height", 0.0))))
            fo.write(np.array([len(r) for r in rings], "<u2").tobytes())
            for r in rings:
                fo.write((r.astype(np.float64) * QUANT).astype("<f8").tobytes())
            n += 1
        fo.seek(4)
        fo.write(struct.pack("<I", n))
    print(f"{n} footprints from {src.name} -> {out} ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
