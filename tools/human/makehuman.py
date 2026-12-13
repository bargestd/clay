"""Readers for MakeHuman's CC0 assets: the hm08 base mesh (.obj) and morph targets (.target text, or a compiled
.npz). Written from the file formats, not from MakeHuman's or MPFB's code (AGPL/GPL; PROMPT.md §2.3).

The files are downloaded, untrusted data: .npz is opened with allow_pickle=False, text is parsed number by number.

Units and axes: MakeHuman models in decimetres, Y up, facing +Z. Clay's rig is metres, Y up, Z forward, X the
person's left (tools/npc/people/rig.py). TO_M converts; the X sign is checked against the eye helpers by the importer.
"""
from __future__ import annotations

import io
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

TO_M = 0.1  # decimetres -> metres


@dataclass
class Obj:
    pos: np.ndarray                      # (n, 3) float64, file units
    uv: np.ndarray                       # (m, 2)
    faces: list[list[int]]               # vertex indices per face (3 or 4)
    face_uv: list[list[int]]             # uv indices per face
    face_group: list[str]                # group name per face
    groups: list[str] = field(default_factory=list)  # names in first-seen order


def read_obj(path: str | Path) -> Obj:
    pos, uv, faces, fuv, fgroup, groups = [], [], [], [], [], []
    g = ""
    with io.StringIO(open_text(path)) as f:
        for line in f:
            if not line or line[0] == "#":
                continue
            parts = line.split()
            if not parts:
                continue
            tag = parts[0]
            if tag == "v":
                pos.append([float(parts[1]), float(parts[2]), float(parts[3])])
            elif tag == "vt":
                uv.append([float(parts[1]), float(parts[2])])
            elif tag in ("g", "o"):
                g = parts[1] if len(parts) > 1 else ""
                if g not in groups:
                    groups.append(g)
            elif tag == "f":
                vi, ti = [], []
                for c in parts[1:]:
                    s = c.split("/")
                    vi.append(int(s[0]) - 1)
                    ti.append(int(s[1]) - 1 if len(s) > 1 and s[1] else -1)
                faces.append(vi)
                fuv.append(ti)
                fgroup.append(g)
    return Obj(np.array(pos, np.float64), np.array(uv, np.float64).reshape(-1, 2), faces, fuv, fgroup, groups)


def read_target_text(raw: bytes | str) -> tuple[np.ndarray, np.ndarray]:
    """'index dx dy dz' lines (comments with #) -> (idx (n,), delta (n, 3)) in file units"""
    text = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else raw
    idx, d = [], []
    for line in io.StringIO(text):
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        p = line.split()
        if len(p) < 4:
            continue
        idx.append(int(p[0]))
        d.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, np.int64), np.array(d, np.float64).reshape(-1, 3)


def read_target_file(path: str | Path, cap: int = 64 << 20) -> tuple[np.ndarray, np.ndarray]:
    """a .target or .target.gz file (gzip capped at `cap` bytes unpacked) -> (idx, delta) in file units"""
    import gzip
    p = Path(path)
    if p.suffix == ".gz":
        with gzip.open(p, "rb") as f:
            raw = f.read(cap + 1)
        if len(raw) > cap:
            raise ValueError(f"{p}: unpacks past {cap} bytes")
    else:
        raw = p.read_bytes()
    return read_target_text(raw)


def open_text(path: str | Path, cap: int = 256 << 20) -> str:
    """a text file, or its .gz (capped)"""
    import gzip
    p = Path(path)
    if p.suffix == ".gz":
        with gzip.open(p, "rb") as f:
            raw = f.read(cap + 1)
        if len(raw) > cap:
            raise ValueError(f"{p}: unpacks past {cap} bytes")
        return raw.decode("utf-8", "replace")
    return p.read_text("utf-8", "replace")


def read_target_npz(path: str | Path) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """a compiled targets archive -> {name: (idx, delta)}; tolerant of the two layouts seen in the wild
    (name.index / name.vector pairs, or name -> structured array)"""
    out: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    with np.load(path, allow_pickle=False) as z:
        keys = list(z.keys())
        pairs = {k[: -len(".index")] for k in keys if k.endswith(".index")}
        for name in pairs:
            out[name] = (np.asarray(z[name + ".index"], np.int64), np.asarray(z[name + ".vector"], np.float64))
        for k in keys:
            if k.endswith(".index") or k.endswith(".vector"):
                continue
            a = z[k]
            if a.dtype.names and {"index", "vector"} <= set(a.dtype.names):
                out[k] = (np.asarray(a["index"], np.int64), np.asarray(a["vector"], np.float64))
    return out
