"""The main character's body (Kobina, 31 Oct 2026: "use the african among them as our main character"), from his
"Men package" (models/Men package.zip, saved from a web viewer: an OBJ a draw call, no rig, no materials): the middle
man (model_0, his skin Albedo.png, his eyes model_1). He stands on his right leg, the left one bent back 100 degrees with
its foot up behind, his left hand on his left thigh: rig.py puts him on the rig and makes him symmetric from his right
half. Here: his mesh as it came, less the rip's 41,479 zero-area triangles (it strings its strips together with them)
and the vertices only they used. His frame: y up, +z forward, +x his left (as the rig's).

    from body import body; b = body()   -> positions, normals, uvs, triangles
"""
from __future__ import annotations

import zipfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
PACKAGE = ROOT / "models" / "Men package.zip"
#: his body, and his eyes (both eyeballs, model_1)
BODY, EYES = 0, 1


def read_obj(name: str) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """an OBJ of the package: positions, normals, uvs (a vertex each: the rip's indices are one a vertex) and triangles"""
    v, vn, vt, f = [], [], [], []
    with zipfile.ZipFile(PACKAGE) as z:
        for line in z.read(name).decode().splitlines():
            if line.startswith("v "):
                v.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("vn "):
                vn.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("vt "):
                vt.append([float(x) for x in line.split()[1:3]])
            elif line.startswith("f "):
                f.append([int(x.split("/")[0]) - 1 for x in line.split()[1:4]])
    v, f = np.array(v), np.array(f, np.int64)
    vt = np.array(vt) if vt else np.zeros((len(v), 2))
    vn = np.array(vn) if vn else np.zeros_like(v)
    return v, vn, vt, f


def clean(v: np.ndarray, vn: np.ndarray, vt: np.ndarray, f: np.ndarray) -> dict:
    """the triangles with area, over the vertices they use"""
    e = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f = f[np.linalg.norm(e, axis=1) > 1e-10]
    keep = np.unique(f)
    remap = np.full(len(v), -1)
    remap[keep] = np.arange(len(keep))
    n = vn[keep] / np.maximum(np.linalg.norm(vn[keep], axis=1, keepdims=True), 1e-9)
    return {"pos": v[keep], "nrm": n, "uv": vt[keep], "tri": remap[f]}


def body() -> dict:
    b = clean(*read_obj(f"model_{BODY}.obj"))
    b["eyes"] = clean(*read_obj(f"model_{EYES}.obj"))
    print(f"  his body: {len(b['pos'])} vertices, {len(b['tri'])} triangles; his eyes {len(b['eyes']['tri'])}")
    return b

