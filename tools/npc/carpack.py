"""The converted cars (tools/models/convert.mjs, then tools/models/publish.py -> public/data/v1/cars) as traffic models,
packed by pack_models.py --vehicles after the eight built ones, in the same 20- and 24-byte vertices.

Each car's near level is its converted LOD0 (about 15,000 triangles), its middle level the converted LOD2 (about 1,000,
the size of the built cars' middle level); its far level is its role's built one (the game draws all far vehicles in
one geometry, so a car of its own there would cost every far vehicle its vertices). What the game's programs need is
found here, from the triangles, since the sources' material names say little:
- the wheels: the pieces standing on the ground that are round, grouped into two axles; every piece wholly inside a
  wheel's cylinder turns with it (tyre, rim, hub, disc), and the tyre is the dark of it;
- glass: what is see-through (the material's alpha, or its texture's) or named so, above the lamps; a lamp lens is
  see-through or red at the ends of the car, low;
- paint: the material that covers most of the doors (flat sides at door height), and materials named as paint; the four
  corners below the belt line are a taxi's yellow wings; paint is white here, the vehicle's colour is the shader's;
- the door mirrors' glass: the faces looking back from the widest points of the car ahead of its middle;
- the cabin: what is inside the box the side windows, the windscreen and the rear screen bound (seats, dash, trim),
  which the finish lights only through the glass; the box itself goes to the shader as the built cars' does, and the
  driver sits where the built cars have them against their glass;
- the number plates where a material is named so (the atlas's white plates are mapped onto them).
Colours are the materials' (base colour times texture, sampled about each vertex and averaged, so a texture's detail
becomes its mean). The occlusion is a guess from height (no bake yet). The middle level takes each vertex's part and
colour from the nearest triangle of the near level's outside.
"""
from __future__ import annotations

import json
import math
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
CARS = ROOT / "public" / "data" / "v1" / "cars"
ROLES = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto"]
#: more than this many vertices at the near level and a car stays out (past 65,535 the level has 32-bit indices: the
#: cars kept at their sources' full geometry, 21 Oct 2026)
MAX_VERTS = 3_000_000

DEFAULT, PAINT, CHROME, GLASS, RUBBER, PLASTIC, HEAD, TAIL, MIRROR, TRIM, PLATE, WINGS = 0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 23, 24
#: set in the editor only (src/editor/vehiclePreview.ts PARTS; the game's shader: src/npc/materials.ts): turn signals
#: (amber, blinking on the side the vehicle steers to) and fog lamps (lit at night on some vehicles)
TURN, FOG = 4, 13

#: what the triangles cannot say: per car, `paint` False keeps its own colours (a livery), `mirror` True flips it side to
#: side (a right-hand-drive model made left-hand drive, as Ghana drives), `paint_light`: materials whose light parts are
#: the body's colour (a white car's panels in a textured atlas with its black trim), `glass`: materials that are the
#: windows though nothing about them says so
OVERRIDES: dict[str, dict] = {
    "mercedes-sprinter-dhl": {"paint": False},
    "toyota-corolla-2020": {"paint_light": ["index_1_1", "index_0_1"]},
    "2016-honda-civic-lx-sedan": {"paint_light": ["material_1"]},
    # (its windows are an opaque blue material)
    "2013-hyundai-i30-estate-car": {"glass": ["material.003"]},
    # (Kobina's low-poly picks that keep their liveries: tools/models/lowpoly/picks.json)
    **{cid: {"paint": False} for cid in ("lp-sprinter-ambulance", "lp-sprinter-police-van", "lp-sprinter-police-minibus", "lp-fire-engine",
                                          "lp-rubbish-truck", "lp-flatbed-tow-truck", "lp-ural-4320")},
}


#: the editor's changes to the cars (src/npc/carEdits.ts; the vehicles' viewer, src/editor/ui/VehiclesLibrary.tsx), in
#: the world edits' settings.cars: per car `<id>:p` what its triangles are where the guesses below were wrong (the
#: source's triangles, then runs of part, first id, count), `<id>:w` its wheels (front axle x, rear axle x, radius,
#: track, steers), `<id>:g` its triangles moved, turned, stretched, deleted, split or flipped (src/editor/carMesh.ts,
#: apply_ops below: the same, by the same ids), `<id>:n` its number plates (carMesh.ts plates), `<id>:v` its wheels moved
#: (x, y, z for the front left, front right, rear left, rear right: wheel_moves below), `<id>:o` 0 left out of the game
EDITS = ROOT / "public" / "edits" / "world.json"
_edits: dict | None = None


def edits() -> dict:
    """per car: {"p": parts runs, "w": wheels}, as saved"""
    global _edits
    if _edits is None:
        try:
            saved = json.loads(EDITS.read_text()).get("settings", {}).get("cars", {})
        except (OSError, ValueError):
            saved = {}
        _edits = {}
        for k, v in saved.items():
            cid, _, kind = k.rpartition(":")
            _edits.setdefault(cid, {})[kind] = v
    return _edits


def edited_parts(cid: str, ids: np.ndarray, n_src: int, n_ids: int) -> np.ndarray | None:
    """per triangle (`ids`: each one's id) the part the editor set (255: as guessed); None where there are no edits, or
    they were made on a model with another count of triangles (it was converted again: they no longer say which is
    which)"""
    p = edits().get(cid, {}).get("p")
    if not p:
        return None
    if int(p[0]) != n_src:
        print(f"  {cid}: its edited parts were made on {int(p[0])} triangles, it has {n_src} now; left out")
        return None
    out = np.full(max(n_ids, n_src), 255, np.uint8)
    for k in range(1, len(p) - 2, 3):
        a, c = int(p[k + 1]), int(p[k + 2])
        out[max(0, a):min(len(out), a + c)] = int(p[k])
    return out[ids]


def edited_mats(cid: str, ids: np.ndarray, n_src: int, n_ids: int) -> np.ndarray | None:
    """per triangle the material slot the editor gave it (`<id>:u`, runs as the parts' are; 0: none), or None"""
    p = edits().get(cid, {}).get("u")
    if not p or int(p[0]) != n_src:
        return None
    out = np.zeros(max(n_ids, n_src), np.uint8)
    for k in range(1, len(p) - 2, 3):
        a, c = int(p[k + 1]), int(p[k + 2])
        out[max(0, a):min(len(out), a + c)] = int(p[k])
    return out[ids]


def edited_wheels(cid: str, ids: np.ndarray, n_src: int, n_ids: int) -> np.ndarray | None:
    """per triangle the wheel the editor gave it (`<id>:j`, runs as the parts' are: 1 front left, 2 front right, 3 rear
    left, 4 rear right; 0 none), or None"""
    p = edits().get(cid, {}).get("j")
    if not p or int(p[0]) != n_src:
        return None
    out = np.zeros(max(n_ids, n_src), np.uint8)
    for k in range(1, len(p) - 2, 3):
        a, c = int(p[k + 1]), int(p[k + 2])
        out[max(0, a):min(len(out), a + c)] = int(p[k]) if 1 <= int(p[k]) <= 4 else 0
    return out[ids]


def mat_specs(cid: str) -> list[dict]:
    """the editor's materials for a car (`<id>:m`, JSON: src/render/surfaceMaterial.ts specsValue's short keys)"""
    v = edits().get(cid, {}).get("m")
    try:
        return json.loads(v) if isinstance(v, str) else []
    except ValueError:
        return []


def _linear(hexc: str) -> list[float]:
    h = hexc.lstrip("#")
    h = h if len(h) == 6 else "808080"
    return [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]


def mat_numbers(specs: list[dict]) -> list[float]:
    """sixteen numbers a material, as the game's shader reads them (src/render/surfaceMaterial.ts encode, the same):
    colour (linear), clarity; roughness, metal, coat, reflections; texture, its size, turn (radians), relief; contrast,
    glow"""
    out = []
    for m in specs[:15]:
        out += _linear(m.get("c", "#808080")) + [m.get("o", 1), m.get("r", 0.5), m.get("m", 0), m.get("k", 0), m.get("f", 0),
                                                m.get("t", 0), max(0.001, m.get("s", 0.01)), math.radians(m.get("a", 0)), m.get("b", 1),
                                                m.get("q", 1), m.get("g", 0), 0, 0]
    return [round(float(x), 5) for x in out]


# ---- the editor's operations on a car's triangles (src/editor/carMesh.ts, which draws what this makes): by id, in order.
# Those of its edges' and vertices' tools give a point as a triangle and its first two corners' weights (the third's the
# rest): add (new triangles from three points, numbered on), vmove and vset (corners moved, or merged at one place); its
# lines of its own (edge, unedge) are the editor's alone and left out here. Its shapes and push/pull's walls (shape: new
# triangles at places of their own, flat, each carrying what one point carries; src/editor/carShapes.ts)
OP_MOVE, OP_DELETE, OP_SPLIT, OP_FLIP, OP_ADD, OP_VMOVE, OP_VSET, OP_EDGE, OP_UNEDGE, OP_BACK, OP_SHAPE = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11


def ops_from(a, n_src: int) -> list[dict]:
    if not a or int(a[0]) != 1 or int(a[1]) != n_src:
        if a:
            print(f"  {n_src} triangles now, the edits were made on {int(a[1]) if len(a) > 1 else '?'}: left out")
        return []
    out, k = [], 2
    while k < len(a):
        op, nr = int(a[k]), int(a[k + 1])
        if op == OP_ADD:
            out.append({"op": op, "tris": np.array(a[k + 2:k + 2 + nr * 10], np.float64).reshape(nr, 10)})
            k += 2 + nr * 10
            continue
        if op == OP_SHAPE:
            out.append({"op": op, "tris": np.array(a[k + 2:k + 2 + nr * 13], np.float64).reshape(nr, 13)})
            k += 2 + nr * 13
            continue
        if op in (OP_VMOVE, OP_VSET):
            g = {"op": op, "corners": np.array(a[k + 2:k + 2 + nr * 2], np.int64).reshape(nr, 2)}
            k += 2 + nr * 2
            if op == OP_VMOVE:
                g["m"] = np.array(a[k:k + 12], np.float64).reshape(3, 4)
                k += 12
            else:
                g["at"] = np.array(a[k:k + 3], np.float64)
                k += 3
            out.append(g)
            continue
        if op in (OP_EDGE, OP_UNEDGE):
            k += 2 + nr * (6 if op == OP_EDGE else 1)
            continue
        runs = a[k + 2:k + 2 + nr * 2]
        k += 2 + nr * 2
        ids = np.concatenate([np.arange(int(runs[j]), int(runs[j]) + int(runs[j + 1])) for j in range(0, len(runs), 2)]) if nr else np.zeros(0, np.int64)
        g = {"op": op, "ids": np.unique(ids)}
        if op == OP_MOVE:
            g["m"] = np.array(a[k:k + 12], np.float64).reshape(3, 4)
            k += 12
        out.append(g)
    return out


def apply_ops(pos, nrm, tri, corner, prim, ops):
    """the triangles after the editor's operations, with each one's id (the source's first, then those made, in order)
    and the ids' count"""
    pos, nrm, tri, corner, prim = pos.astype(np.float64), nrm.astype(np.float64), tri.astype(np.int64), corner.copy(), prim.copy()
    alive = np.ones(len(tri), bool)
    unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)
    for g in ops:
        if g["op"] == OP_ADD:
            # (each point carries its triangle's corners by their weights; a point on an id not yet made leaves the
            # triangle out, its id kept)
            for row in g["tris"]:
                refs = row[1:].reshape(3, 3)
                t = refs[:, 0].astype(np.int64)
                if (t < 0).any() or (t >= len(alive)).any():
                    tri = np.concatenate([tri, np.zeros((1, 3), np.int64)])
                    corner = np.concatenate([corner, corner[:1]])
                    prim = np.concatenate([prim, prim[:1]])
                    alive = np.concatenate([alive, [False]])
                    continue
                w = np.stack([refs[:, 1], refs[:, 2], 1 - refs[:, 1] - refs[:, 2]], 1)          # (3 points, 3 corners)
                v = tri[t]                                                                    # (3 points, 3 corners)
                base = len(pos)
                pos = np.concatenate([pos, np.einsum("pc,pcx->px", w, pos[v])])
                nrm = np.concatenate([nrm, unit(np.einsum("pc,pcx->px", w, nrm[v]))])
                tri = np.concatenate([tri, [[base, base + 1, base + 2]]])
                corner = np.concatenate([corner, np.einsum("pc,pcx->px", w, corner[t].astype(np.float64))[None].astype(corner.dtype)])
                prim = np.concatenate([prim, prim[t[:1]]])
                alive = np.concatenate([alive, [True]])
            continue
        if g["op"] == OP_SHAPE:
            # (each triangle at its own places, flat, carrying what its point carries (corners, primitive); as an add's, a
            # point on an id not yet made leaves the triangle out, its id kept)
            for row in g["tris"]:
                t = int(row[1])
                if t < 0 or t >= len(alive):
                    tri = np.concatenate([tri, np.zeros((1, 3), np.int64)])
                    corner = np.concatenate([corner, corner[:1]])
                    prim = np.concatenate([prim, prim[:1]])
                    alive = np.concatenate([alive, [False]])
                    continue
                w = np.array([row[2], row[3], 1 - row[2] - row[3]])
                p3 = row[4:13].reshape(3, 3)
                fn = np.cross(p3[1] - p3[0], p3[2] - p3[0])
                fn = fn / max(np.linalg.norm(fn), 1e-12)
                base = len(pos)
                pos = np.concatenate([pos, p3])
                nrm = np.concatenate([nrm, np.repeat(fn[None], 3, 0)])
                tri = np.concatenate([tri, [[base, base + 1, base + 2]]])
                c = np.einsum("c,cx->x", w, corner[t].astype(np.float64))
                corner = np.concatenate([corner, np.repeat(c[None], 3, 0)[None].astype(corner.dtype)])
                prim = np.concatenate([prim, prim[[t]]])
                alive = np.concatenate([alive, [True]])
            continue
        if g["op"] in (OP_VMOVE, OP_VSET):
            cs = g["corners"]
            cs = cs[(cs[:, 0] >= 0) & (cs[:, 0] < len(alive)) & (cs[:, 1] >= 0) & (cs[:, 1] < 3)]
            cs = cs[alive[cs[:, 0]]]
            if not len(cs):
                continue
            uniq, inv = np.unique(tri[cs[:, 0], cs[:, 1]], return_inverse=True)
            base = len(pos)
            if g["op"] == OP_VMOVE:
                A, b = g["m"][:, :3], g["m"][:, 3]
                pos = np.concatenate([pos, pos[uniq] @ A.T + b])
                nrm = np.concatenate([nrm, unit(nrm[uniq] @ np.linalg.inv(A))])
            else:
                pos = np.concatenate([pos, np.repeat(g["at"][None], len(uniq), 0)])
                nrm = np.concatenate([nrm, nrm[uniq]])
            tri[cs[:, 0], cs[:, 1]] = base + inv.reshape(-1)
            continue
        if g["op"] == OP_BACK:
            # (each triangle copied facing the other way, its own new id in the order of the ids; one not there: its id unused)
            ids = np.unique(g["ids"])
            ok = (ids < len(alive))
            ok[ok] = alive[ids[ok]]
            for t, good in zip(ids, ok):
                if good:
                    base = len(pos)
                    v = tri[t][[0, 2, 1]]
                    pos = np.concatenate([pos, pos[v]])
                    nrm = np.concatenate([nrm, -nrm[v]])
                    tri = np.concatenate([tri, [[base, base + 1, base + 2]]])
                    corner = np.concatenate([corner, corner[t][[0, 2, 1]][None]])
                    prim = np.concatenate([prim, prim[[t]]])
                else:
                    tri = np.concatenate([tri, np.zeros((1, 3), np.int64)])
                    corner = np.concatenate([corner, corner[:1]])
                    prim = np.concatenate([prim, prim[:1]])
                alive = np.concatenate([alive, [bool(good)]])
            continue
        ids = g["ids"][g["ids"] < len(alive)]
        ids = ids[alive[ids]]
        if not len(ids):
            continue
        if g["op"] == OP_DELETE:
            alive[ids] = False
        elif g["op"] in (OP_MOVE, OP_FLIP):
            m = g.get("m", np.hstack([np.eye(3), np.zeros((3, 1))]))
            A, b = m[:, :3], m[:, 3]
            uniq, inv = np.unique(tri[ids].reshape(-1), return_inverse=True)
            n2 = unit(nrm[uniq] @ np.linalg.inv(A))          # (the normals by the inverse transpose)
            if g["op"] == OP_FLIP:
                n2 = -n2
            base = len(pos)
            pos = np.concatenate([pos, pos[uniq] @ A.T + b])
            nrm = np.concatenate([nrm, n2])
            tri[ids] = base + inv.reshape(-1, 3)
            if g["op"] == OP_FLIP:
                tri[ids] = tri[ids][:, [0, 2, 1]]
                corner[ids] = corner[ids][:, [0, 2, 1]]
        elif g["op"] == OP_SPLIT:
            a, b, c = tri[ids, 0], tri[ids, 1], tri[ids, 2]
            ends = np.stack([np.stack([a, b], 1), np.stack([b, c], 1), np.stack([c, a], 1)], 1)       # (k, 3 edges, 2)
            key = np.sort(ends, 2)
            uniq, inv = np.unique(key[..., 0] * (1 << 32) + key[..., 1], return_inverse=True)
            lo, hi = uniq >> 32, uniq & 0xFFFFFFFF
            base = len(pos)
            pos = np.concatenate([pos, (pos[lo] + pos[hi]) / 2])
            nrm = np.concatenate([nrm, unit(nrm[lo] + nrm[hi])])
            mid = base + inv.reshape(-1, 3)
            ab, bc, ca = mid[:, 0], mid[:, 1], mid[:, 2]
            c0, c1, c2 = corner[ids, 0], corner[ids, 1], corner[ids, 2]
            cab, cbc, cca = (c0 + c1) / 2, (c1 + c2) / 2, (c2 + c0) / 2
            tri[ids] = np.stack([a, ab, ca], 1)
            corner[ids] = np.stack([c0, cab, cca], 1)
            nt = np.stack([np.stack([ab, b, bc], 1), np.stack([ca, bc, c], 1), np.stack([ab, bc, ca], 1)], 1).reshape(-1, 3)
            nc = np.stack([np.stack([cab, c1, cbc], 1), np.stack([cca, cbc, c2], 1), np.stack([cab, cbc, cca], 1)], 1).reshape(-1, 3, corner.shape[2])
            tri = np.concatenate([tri, nt])
            corner = np.concatenate([corner, nc.astype(corner.dtype)])
            prim = np.concatenate([prim, np.repeat(prim[ids], 3)])
            alive = np.concatenate([alive, np.ones(len(nt), bool)])
    keep = np.nonzero(alive)[0]
    return pos.astype(np.float32), nrm.astype(np.float32), tri[keep], corner[keep], prim[keep], keep, len(alive)


#: the atlas's plates are 4:1 (tools/npc/pack_models.py A_TILE)
def plates_from(a) -> list[dict] | None:
    """the editor's number plates (carMesh.ts): front and rear, each on or off, its middle, its turn, its size"""
    if not a or len(a) < 20:
        return None
    return [{"on": a[o] > 0.5, "at": np.array(a[o + 1:o + 4], np.float64), "q": np.array(a[o + 4:o + 8], np.float64), "w": float(a[o + 8]), "h": float(a[o + 9])} for o in (0, 10)]


#: the editor's plate (src/editor/carMesh.ts PLATE_W, PLATE_H)
PLATE_W, PLATE_H = 0.52, 0.13


def default_plates(pos) -> list[dict]:
    """where the plates go when none are set, as the editor puts them (carMesh.ts defaultPlates): on the bumpers' faces
    within 25 cm of the middle, the front one 42 cm up, the rear one 60 cm up and turned half round"""
    c = pos[np.abs(pos[:, 2]) <= 0.25]
    f, r = c[(c[:, 1] > 0.3) & (c[:, 1] < 0.55)], c[(c[:, 1] > 0.45) & (c[:, 1] < 0.8)]
    fx, rx = (float(f[:, 0].max()) if len(f) else 2.0), (float(r[:, 0].min()) if len(r) else -2.0)
    return [{"on": True, "at": np.array([fx, 0.42, 0.0]), "q": np.array([0.0, 0, 0, 1]), "w": PLATE_W, "h": PLATE_H},
            {"on": True, "at": np.array([rx, 0.6, 0.0]), "q": np.array([0.0, 1, 0, 0]), "w": PLATE_W, "h": PLATE_H}]


def _qrot(q, v):
    x, y, z, w = q / max(np.linalg.norm(q), 1e-12)
    u = np.array([x, y, z])
    return v + 2 * np.cross(u, np.cross(u, v) + w * v)


def plate_quads(plates: list[dict], atlas: dict):
    """the plates shown as the game's near level has them: four vertices a plate, part PLATE, the white plate's tile"""
    P, N, UV, T = [], [], [], []
    for p in plates:
        if not p["on"]:
            continue
        n = _qrot(p["q"], np.array([1.0, 0, 0]))
        k = len(P)
        for u, t in ((0, 0), (1, 0), (1, 1), (0, 1)):
            P.append(p["at"] + _qrot(p["q"], np.array([0.004, (0.5 - t) * p["h"], -(u - 0.5) * p["w"]])))
            N.append(n)
            UV.append((atlas["white"][0] + u * atlas["tile"][0], atlas["white"][1] + t * atlas["tile"][1]))
        T += [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    return np.array(P, np.float32).reshape(-1, 3), np.array(N, np.float32).reshape(-1, 3), np.array(UV, np.float32).reshape(-1, 2), np.array(T, np.int64).reshape(-1, 3)


# ---- reading a glb: every primitive, with its material and base colour texture
CT = {5126: ("<f4", 4), 5123: ("<u2", 2), 5125: ("<u4", 4), 5121: ("u1", 1), 5120: ("i1", 1), 5122: ("<i2", 2)}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def _glb(path: Path):
    d = path.read_bytes()
    n = struct.unpack_from("<I", d, 12)[0]
    return json.loads(d[20:20 + n]), d[20 + n + 8:]


def _acc(j, b, i: int) -> np.ndarray:
    a = j["accessors"][i]
    v = j["bufferViews"][a["bufferView"]]
    dt, size = CT[a["componentType"]]
    n = NC[a["type"]]
    off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = v.get("byteStride", 0)
    if stride and stride != size * n:
        raw = np.frombuffer(b, np.uint8, stride * a["count"], off).reshape(-1, stride)[:, :size * n]
        out = np.frombuffer(raw.tobytes(), dt).reshape(-1, n)
    else:
        out = np.frombuffer(b, dt, a["count"] * n, off).reshape(-1, n)
    if a.get("normalized"):
        out = out.astype(np.float32) / float(np.iinfo(out.dtype).max)
    return out.astype(np.float32) if dt != "<u2" and dt != "<u4" else out


def _lin(s: np.ndarray) -> np.ndarray:
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


def _srgb8(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    return np.round(s * 255).astype(np.uint8)


def _image(j, b, mat: dict) -> tuple[np.ndarray, int] | None:
    """the material's base colour texture, linear RGBA, at most 256 px (its detail is averaged away anyway)"""
    t = mat.get("pbrMetallicRoughness", {}).get("baseColorTexture")
    if t is None:
        return None
    tx = j["textures"][t["index"]]
    src = tx.get("source", tx.get("extensions", {}).get("EXT_texture_webp", {}).get("source"))
    if src is None:
        return None
    v = j["bufferViews"][j["images"][src]["bufferView"]]
    im = Image.open(BytesIO(b[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]])).convert("RGBA")
    im.thumbnail((256, 256), Image.BOX)
    a = np.asarray(im).astype(np.float32) / 255
    a[..., :3] = _lin(a[..., :3])
    return a, t.get("texCoord", 0)


def read(path: Path) -> list[dict]:
    j, b = _glb(path)
    node = next(x for x in j["nodes"] if "mesh" in x)
    out = []
    for p in j["meshes"][node["mesh"]]["primitives"]:
        at = p["attributes"]
        mat = j["materials"][p["material"]] if "material" in p else {}
        pb = mat.get("pbrMetallicRoughness", {})
        out.append({
            "pos": _acc(j, b, at["POSITION"]), "nrm": _acc(j, b, at["NORMAL"]),
            "uv": {k: _acc(j, b, at[f"TEXCOORD_{k}"]) for k in range(5) if f"TEXCOORD_{k}" in at},
            "col0": _acc(j, b, at["COLOR_0"]) if "COLOR_0" in at else None,
            "idx": _acc(j, b, p["indices"]).reshape(-1).astype(np.int64),
            "name": mat.get("name", ""), "factor": np.array(pb.get("baseColorFactor", [1, 1, 1, 1]), np.float32),
            # (where a texture says how metal it is, unknown here: not)
            "metal": float(pb.get("metallicFactor", 0.0 if "metallicRoughnessTexture" in pb else 1.0)),
            "blend": mat.get("alphaMode") == "BLEND", "img": _image(j, b, mat),
        })
    return out


def _sample(img: np.ndarray, uv: np.ndarray) -> np.ndarray:
    h, w = img.shape[:2]
    x = np.mod(uv[:, 0], 1.0) * w - 0.5
    y = np.mod(uv[:, 1], 1.0) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda yy, xx: img[np.mod(yy, h), np.mod(xx, w)]
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy


def merged(prims: list[dict]):
    """all primitives as one mesh, and per triangle: its colour at each corner (linear RGBA: base colour times texture,
    the texture sampled near the corner and at the middle), its primitive"""
    pos, nrm, tri, corner, prim = [], [], [], [], []
    n0 = 0
    for k, p in enumerate(prims):
        t = p["idx"].reshape(-1, 3)
        f = p["factor"]
        if p["img"] is not None and p["img"][1] in p["uv"]:
            img, set_ = p["img"]
            uv = p["uv"][set_][t]                                       # (T, 3, 2)
            mid = _sample(img, uv.mean(1))
            c = np.stack([0.5 * (_sample(img, 0.6 * uv[:, i] + 0.2 * (uv.sum(1) - uv[:, i])) + mid) for i in range(3)], 1)
            c = c * f
        elif p["col0"] is not None:
            c0 = p["col0"]
            c0 = np.concatenate([c0[:, :3], c0[:, 3:4] if c0.shape[1] > 3 else np.ones((len(c0), 1), np.float32)], 1)
            c = c0[t] * f
        else:
            c = np.broadcast_to(f, (len(t), 3, 4)).copy()
        pos.append(p["pos"]); nrm.append(p["nrm"]); tri.append(t + n0); corner.append(c.astype(np.float32))
        prim.append(np.full(len(t), k, np.int32))
        n0 += len(p["pos"])
    return np.concatenate(pos), np.concatenate(nrm), np.concatenate(tri), np.concatenate(corner), np.concatenate(prim)


def _faces(pos, tri):
    p = pos.astype(np.float64)
    e = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    area = 0.5 * np.linalg.norm(e, axis=1)
    fn = e / np.maximum(2 * area[:, None], 1e-12)
    return p[tri].mean(1), fn, area


def _components(nv: int, tri: np.ndarray) -> np.ndarray:
    r = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2]])
    c = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0]])
    g = coo_matrix((np.ones(len(r), np.int8), (r, c)), shape=(nv, nv))
    return connected_components(g, directed=False)[1]


def find_wheels(pos, tri, comp):
    """per vertex: 0, or the axle it turns with (1 the front, 2 the rear); and the json's wheel record"""
    nc = comp.max() + 1
    lo = np.full((nc, 3), np.inf); hi = np.full((nc, 3), -np.inf)
    np.minimum.at(lo, comp, pos); np.maximum.at(hi, comp, pos)
    ext = hi - lo
    # a tyre: on the ground, round from the side (as long as tall), 0.45 to 1.0 m across
    tyre = (lo[:, 1] < 0.04) & (ext[:, 1] > 0.42) & (ext[:, 1] < 1.05) & (np.abs(ext[:, 0] - ext[:, 1]) < 0.12 * ext[:, 1]) & (ext[:, 2] < 0.45)
    ids = np.nonzero(tyre)[0]
    if len(ids) < 2:
        return np.zeros(len(pos), np.uint8), None
    cx = 0.5 * (lo[ids, 0] + hi[ids, 0])
    order = np.argsort(-cx)
    groups, cur = [], [ids[order[0]]]
    for a, b in zip(order[:-1], order[1:]):
        if cx[a] - cx[b] > 0.6:
            groups.append(cur); cur = []
        cur.append(ids[b])
    groups.append(cur)
    if len(groups) != 2:
        return np.zeros(len(pos), np.uint8), None
    axles = [float(np.mean(0.5 * (lo[g, 0] + hi[g, 0]))) for g in groups]
    r = float(np.mean(np.concatenate([ext[g, 1] for g in groups]))) / 2
    inner = float(min(np.min(np.minimum(np.abs(lo[g, 2]), np.abs(hi[g, 2]))) for g in groups))
    outer = float(max(np.max(np.maximum(np.abs(lo[g, 2]), np.abs(hi[g, 2]))) for g in groups))
    front = groups[0]
    track = float(np.mean(np.abs(0.5 * (lo[front, 2] + hi[front, 2]))))
    # every piece wholly inside a wheel's cylinder and band turns with it
    wheel = np.zeros(len(pos), np.uint8)
    az = np.abs(pos[:, 2])
    for k, xa in enumerate(axles):
        inside = ((pos[:, 0] - xa) ** 2 + (pos[:, 1] - r) ** 2 <= (r * 1.04 + 0.01) ** 2) & (az >= inner - 0.12) & (az <= outer + 0.06)
        whole = np.ones(nc, bool)
        np.logical_and.at(whole, comp, inside)
        wheel[whole[comp] & inside] = k + 1
    return wheel, {"axles": [round(a, 4) for a in axles], "r": round(r, 4), "track": round(track, 4), "steer": 1}


def wheels_at(pos, comp, w) -> tuple[np.ndarray, dict]:
    """the wheels where the editor put them ([front axle x, rear axle x, radius, track, steers]): every piece wholly
    inside a wheel's cylinder, within 0.3 m of its track, turns with it, as find_wheels has it"""
    axles, r, track = [float(w[0]), float(w[1])], float(w[2]), float(w[3])
    nc = comp.max() + 1
    wheel = np.zeros(len(pos), np.uint8)
    az = np.abs(pos[:, 2])
    for k, xa in enumerate(axles):
        inside = ((pos[:, 0] - xa) ** 2 + (pos[:, 1] - r) ** 2 <= (r * 1.04 + 0.01) ** 2) & (np.abs(az - track) < 0.3)
        whole = np.ones(nc, bool)
        np.logical_and.at(whole, comp, inside)
        wheel[whole[comp] & inside] = k + 1
    return wheel, {"axles": [round(a, 4) for a in axles], "r": round(r, 4), "track": round(track, 4), "steer": int(w[4]) if len(w) > 4 else 1}


def classify(cid: str, pos, tri, corner, prim, prims, wheel, wmeta, ids=None, n_src=None, n_ids=None) -> tuple[np.ndarray, dict]:
    """per triangle: its part; and the cabin's box and seat"""
    cen, fn, area = _faces(pos, tri)
    col = corner.mean(1)
    rgb, alpha = col[:, :3], col[:, 3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lo, hi = pos.min(0), pos.max(0)
    L, H = hi[0] - lo[0], float(np.percentile(pos[:, 1], 99.7))
    names = np.array([p["name"].lower() for p in prims])
    tag = lambda *ws: np.array([any(w in n for w in ws) for n in names])[prim]
    part = np.full(len(tri), DEFAULT, np.uint8)
    wt = wheel[tri].max(1) > 0
    # wheels: the tyre is the ring outside 0.72 of the radius, the rest chrome (rims, hubs, discs)
    if wmeta:
        ax = np.array(wmeta["axles"])[np.maximum(wheel[tri].max(1), 1) - 1]
        rad = np.hypot(cen[:, 0] - ax, cen[:, 1] - wmeta["r"])
        part[wt] = np.where(rad[wt] > 0.72 * wmeta["r"], RUBBER, CHROME)
    see = ((alpha < 0.72) | tag("glass", "window", "windshield", "windscreen", "vidro")) & ~wt
    if OVERRIDES.get(cid, {}).get("glass"):
        see |= tag(*OVERRIDES[cid]["glass"]) & ~wt
    # (a lamp by its material's name only where the material is small: the 2016 Civic's whole body is "revlights1")
    small = (np.bincount(prim, weights=area, minlength=len(prims)) < 0.8)[prim]
    lampish = tag("light", "lamp", "lens", "led_", "signal", "brk", "revl", "indicator", "blinker") & ~wt & small
    ends = (cen[:, 0] > hi[0] - 0.75) | (cen[:, 0] < lo[0] + 0.75)
    red = (rgb[:, 0] > 0.08) & (rgb[:, 0] > 3.0 * rgb[:, 1]) & (rgb[:, 0] > 3.0 * rgb[:, 2])
    low = cen[:, 1] < 0.62 * H
    # glass above the lamps; a lens at the ends of the car, low (red at the back is a tail lamp whatever it is made of)
    lens = (see | lampish) & ends & low
    part[see & ~lens] = GLASS
    part[lens & (cen[:, 0] > 0) & ~red] = HEAD
    part[(lens | (red & ends & low & ~wt)) & (cen[:, 0] < 0)] = TAIL
    part[lens & (cen[:, 0] > 0) & red] = TAIL
    # paint: the material covering most of the doors, and any named as paint
    # (facing out: a panel's inner skin, often a dark material of its own, faces in)
    door = (fn[:, 2] * np.sign(cen[:, 2]) > 0.75) & (cen[:, 1] > 0.3 * H) & (cen[:, 1] < 0.55 * H) & (np.abs(cen[:, 0]) < 0.22 * L) & (part == DEFAULT)
    ov = OVERRIDES.get(cid, {})
    # (the outer skin only: within 12 cm of the flank, the body's widest at door height; the inner panels, whatever way
    # their faces point, lie further in)
    band = (pos[:, 1] > 0.3 * H) & (pos[:, 1] < 0.55 * H)
    flank = float(np.percentile(np.abs(pos[band, 2]), 98)) if band.any() else 0.85 * hi[2]
    door &= np.abs(cen[:, 2]) > flank - 0.12
    if ov.get("paint", True):
        by = np.bincount(prim[door], weights=area[door], minlength=len(prims))
        paint_prims = {int(np.argmax(by))} | {k for k, n in enumerate(names) if ("paint" in n or n in ("body", "car_paint")) and not any(w in n for w in ("black", "matte", "static", "painted"))}
        pt = np.isin(prim, list(paint_prims)) & (part == DEFAULT)
        part[pt] = PAINT
        if ov.get("paint_light"):
            part[tag(*ov["paint_light"]) & (part == DEFAULT) & (lum > 0.3)] = PAINT
    # chrome and dark trim by what is left
    rest = part == DEFAULT
    part[rest & (np.array([p["metal"] for p in prims])[prim] > 0.5) & (lum > 0.12)] = CHROME
    part[rest & tag("chrome", "alumin", "steel", "metal_chrome", "chrom")] = CHROME
    part[(part == DEFAULT) & (lum < 0.012)] = PLASTIC
    part[(part == DEFAULT) & tag("licen", "plate") & (np.abs(fn[:, 0]) > 0.7)] = PLATE
    # the door mirrors' glass: looking back from beyond the body's sides, ahead of the middle, at mirror height
    body_w = np.percentile(np.abs(cen[door, 2]), 95) if door.any() else 0.85 * hi[2]
    mir = (fn[:, 0] < -0.55) & (np.abs(cen[:, 2]) > body_w + 0.03) & (cen[:, 1] > 0.42 * H) & (cen[:, 1] < 0.85 * H) & (cen[:, 0] > lo[0] + 0.35 * L) & ~wt & (part != GLASS)
    part[mir] = MIRROR
    # what the editor set, before the cabin is found from the glass (and again at the end, over the cabin's trim and the
    # wings; paint set there stays the wings' where a taxi's are)
    ed = edited_parts(cid, np.arange(len(tri)) if ids is None else ids, len(tri) if n_src is None else n_src, len(tri) if n_ids is None else n_ids)
    if ed is not None:
        part[ed != 255] = ed[ed != 255]
        print(f"  {cid}: {int((ed != 255).sum())} triangles as the editor set them")
    # the cabin's box from the glass: the side windows' foot (the belt) and their inside, the windscreen and rear screen
    g = part == GLASS
    side = g & (np.abs(fn[:, 2]) > 0.6)
    fw = g & (fn[:, 0] > 0.3) & (cen[:, 0] > 0)
    rw = g & (fn[:, 0] < -0.3) & (cen[:, 0] < 0)
    cab = None
    if side.sum() > 4 and fw.sum() > 1:
        vs = lambda m: pos[np.unique(tri[m])]
        # (no rear screen, as a pickup with a solid back or the Cybertruck's: the cabin ends with the side windows)
        sv, fv = vs(side), vs(fw)
        belt = float(np.percentile(sv[:, 1], 4))
        roof = float(np.percentile(vs(g)[:, 1], 98)) - 0.07
        w = float(np.median(np.abs(sv[:, 2]))) - 0.06
        cowl, rf = float(np.percentile(fv[:, 0], 98)), float(np.percentile(fv[:, 0], 2))
        if rw.sum() > 1:
            rv = vs(rw)
            deck, rr = float(np.percentile(rv[:, 0], 2)), float(np.percentile(rv[:, 0], 98))
        else:
            deck = rr = float(np.percentile(sv[:, 0], 2))
        floor = max(0.12, belt - 0.65)
        cab = {"box": [cowl, deck, rf, rr, belt, roof, w], "floor": floor,
               # (where the built cars seat their drivers against their glass: tools/npc/cabin.py SEATS)
               "seat": [rf - 0.18, belt - 0.40, -0.49 * w]}
        inside = (cen[:, 0] < cowl - 0.02) & (cen[:, 0] > deck + 0.04) & (cen[:, 1] > floor) & (cen[:, 1] < roof) & (np.abs(cen[:, 2]) < w - 0.02)
        k = inside & ~np.isin(part, (GLASS, MIRROR)) & ~wt
        part[k] = TRIM
    # a taxi's wings: the paint of the four corners below the belt line, by triangle (a vertex between two colours would
    # blend them across the panel)
    belt = cab["box"][4] if cab else 0.55 * H
    # (the wings face sideways: the bonnet's and the boot's tops stay the car's colour, as a taxi's do)
    part[(part == PAINT) & (cen[:, 1] < belt - 0.02) & (np.abs(cen[:, 0] - 0.5 * (lo[0] + hi[0])) > 0.27 * L) & (fn[:, 1] < 0.55)] = WINGS
    if ed is not None:
        k = (ed != 255) & (ed != PAINT)
        part[k] = ed[k]
    return part, cab


def _split(pos, nrm, tri, part, corner, mat=None, wh=None):
    """vertices of their own for each part (and material, and wheel the editor gave: `mat`, `wh`, per triangle) they
    are in, each with the mean colour of its corners in that part; then each vertex's material and wheel"""
    m = np.zeros(len(tri), np.int64) if mat is None else mat.astype(np.int64)
    w8 = np.zeros(len(tri), np.int64) if wh is None else wh.astype(np.int64)
    key = ((tri.astype(np.int64) * 32 + part[:, None]) * 16 + m[:, None]) * 8 + w8[:, None]
    uniq, inv = np.unique(key.reshape(-1), return_inverse=True)
    v = uniq // 4096
    vp = ((uniq // 128) % 32).astype(np.uint8)
    c = np.zeros((len(uniq), 4))
    w = np.zeros(len(uniq))
    np.add.at(c, inv, corner.reshape(-1, 4))
    np.add.at(w, inv, 1.0)
    return pos[v], nrm[v], inv.reshape(-1, 3), vp, c / w[:, None], v, ((uniq // 8) % 16).astype(np.uint8), (uniq % 8).astype(np.uint8)


def _occlusion(pos, nrm, part, H):
    """a guess until there is a bake: darker low down, under the car and in the cabin"""
    y = np.clip(pos[:, 1] / max(0.4 * H, 0.2), 0, 1)
    ao = 0.55 + 0.45 * y * y * (3 - 2 * y)
    ao = np.where(nrm[:, 1] < -0.5, 0.42, ao)
    ao = np.where(part == TRIM, 0.75 * ao, ao)
    return np.round(np.clip(ao, 0, 1) * 255).astype(np.uint8)


def load(rec: dict, level: int = 0, path: Path | None = None, geo: bool = True) -> dict:
    """a car from the catalogue as one mesh, placed (its footprint centred, on the ground, at the catalogue's length),
    with the editor's operations on its triangles (not with `geo` False: the editor's own copy of it as it came), its
    triangles sorted into parts, its wheels and its cabin (tools/models/carref.py reads it too); `place` puts the car's
    other levels the same way"""
    cid = rec["id"]
    prims = read(path or CARS / cid / rec["levels"][level]["file"])
    pos, nrm, tri, corner, prim = merged(prims)
    # (a car whose near level is not the catalogue's length: the converter measured it with a piece the levels then
    # dropped, as the ix35's, 0.9 m of something ahead of it; its footprint centred, standing on the ground)
    lo0, hi0 = pos.min(0), pos.max(0)
    sc = rec["size"][0] / float(hi0[0] - lo0[0])
    sc = sc if abs(sc - 1) > 0.04 else 1.0
    if sc != 1.0:
        print(f"  {cid}: {hi0[0] - lo0[0]:.2f} m long at the near level, {rec['size'][0]:.2f} m in the catalogue: scaled by {sc:.3f}")
    shift = np.array([0.5 * (lo0[0] + hi0[0]), lo0[1], 0.5 * (lo0[2] + hi0[2])], np.float32)
    place = lambda p: ((p - shift) * sc).astype(np.float32)
    pos = place(pos)
    if OVERRIDES.get(cid, {}).get("mirror"):
        pos = pos * np.array([1, 1, -1], np.float32); nrm = nrm * np.array([1, 1, -1], np.float32); tri = tri[:, ::-1].copy()
    n_src = len(tri)
    ops = ops_from(edits().get(cid, {}).get("g"), n_src) if geo and level == 0 else []
    if ops:
        pos, nrm, tri, corner, prim, ids, n_ids = apply_ops(pos, nrm, tri, corner, prim, ops)
        print(f"  {cid}: {len(ops)} edits to its triangles, {len(tri)} of {n_ids} ids drawn")
    else:
        ids, n_ids = np.arange(n_src), n_src
    comp = _components(len(pos), tri)
    w = edits().get(cid, {}).get("w")
    wheel, wmeta = wheels_at(pos, comp, w) if w and len(w) >= 4 else find_wheels(pos, tri, comp)
    if w and len(w) >= 4:
        print(f"  {cid}: wheels where the editor put them, {int((wheel > 0).sum())} vertices turn")
    if wmeta is None:
        print(f"  {cid}: no wheels found; its wheels will not turn")
    part_t, cab = classify(cid, pos, tri, corner, prim, prims, wheel, wmeta, ids, n_src, n_ids)
    if cab is None:
        print(f"  {cid}: its glass does not bound a cabin; no cabin light, no driver")
    # (the materials the editor gave its surfaces: each triangle's slot)
    mat_t = edited_mats(cid, ids, n_src, n_ids) if geo else None
    wh_t = edited_wheels(cid, ids, n_src, n_ids) if geo else None
    if wh_t is not None and wh_t.any():
        print(f"  {cid}: {int((wh_t > 0).sum())} triangles given to a wheel by the editor")
    return {"wheelt": wh_t,"pos": pos, "nrm": nrm, "tri": tri, "corner": corner, "prim": prim, "prims": prims, "wheel": wheel, "wmeta": wmeta,
            "part": part_t, "cab": cab, "place": place, "ids": ids, "n_src": n_src, "mat": mat_t}


def moved(mv) -> bool:
    return bool(mv) and len(mv) >= 12 and any(float(x) != 0 for x in mv[:12])


def wheel_moves(cid: str, vpos, vwheel, wmeta):
    """the wheels the editor moved (`<id>:v`: x, y, z for the front left, front right, rear left, rear right; the left at
    -z): each wheel's vertices (its axle 1 the front, 2 the rear, its side by z) moved, and the centre it turns and steers
    about in the wheel record (`at`, which src/npc/materials.ts reads; src/editor/vehiclePreview.ts movedCentres the
    same)"""
    mv = edits().get(cid, {}).get("v")
    if not wmeta or not moved(mv):
        return vpos, wmeta
    mv = [float(x) for x in mv[:12]]
    vpos, right = vpos.copy(), vpos[:, 2] > 0
    for i in range(4):
        d = np.array(mv[i * 3:i * 3 + 3], np.float32)
        if d.any():
            vpos[(vwheel == (i >> 1) + 1) & (right == bool(i & 1))] += d
    at = [[round(wmeta["axles"][i >> 1] + mv[i * 3], 4), round(wmeta["r"] + mv[i * 3 + 1], 4), round((1 if i & 1 else -1) * wmeta["track"] + mv[i * 3 + 2], 4)] for i in range(4)]
    print(f"  {cid}: wheels moved by the editor, turning about {at}")
    return vpos, dict(wmeta, at=at)


def arches(pos, tri) -> dict | None:
    """a wheelless model's wheels, from its arches: the body's flank seen from the side, its lowest edge along the car;
    the two runs where that edge rises past 0.32 m are the arches, an axle under each, the tyre's radius half the arch's
    height less a gap"""
    cen = pos[tri].mean(1)
    flank = float(np.percentile(np.abs(cen[:, 2]), 97))
    side = (np.abs(cen[:, 2]) > 0.8 * flank) & (cen[:, 1] < 0.9)
    if side.sum() < 50:
        return None
    x0, x1 = float(pos[:, 0].min()), float(pos[:, 0].max())
    bins = np.arange(x0, x1 + 0.02, 0.02)
    k = np.clip(((cen[side, 0] - x0) / 0.02).astype(int), 0, len(bins) - 1)
    low = np.full(len(bins), np.inf)
    np.minimum.at(low, k, cen[side, 1])
    low = np.where(np.isinf(low), np.nan, low)
    up = np.nan_to_num(low, nan=1.0) > 0.32
    runs, start = [], None
    for i, u in enumerate(np.append(up, False)):
        if u and start is None:
            start = i
        elif not u and start is not None:
            if (i - start) * 0.02 >= 0.4 and start > 0 and i < len(bins) - 1:      # (not the overhangs at the ends)
                runs.append((start, i))
            start = None
    if len(runs) != 2:
        return None
    axles, rs = [], []
    for a, b in sorted(runs, key=lambda r: -r[0]):
        axles.append(float(bins[(a + b) // 2]))
        # (the axle stands a tyre's radius up and the arch clears the tyre by a few centimetres: top = 2 r + gap)
        rs.append((float(np.nanmax(low[a:b])) - 0.06) / 2)
    r = float(np.clip(np.mean(rs), 0.30, 0.4))
    return {"axles": [round(v, 4) for v in axles], "r": round(r, 4), "track": round(flank - 0.16, 4), "steer": 1}


def tyres(w: dict, sides: int):
    """wheels for a model that has none: per wheel a tyre (tread, rounded shoulders, sidewalls) and a rim's face, as
    (pos, nrm, part, axle per vertex, triangles)"""
    r, hw = w["r"], 0.105
    rr = 0.66 * r
    prof = [(rr, -hw * 0.8, RUBBER), (r * 0.92, -hw, RUBBER), (r, -hw * 0.7, RUBBER), (r, hw * 0.7, RUBBER), (r * 0.92, hw, RUBBER),
            (rr, hw * 0.85, RUBBER), (rr, hw * 0.85, CHROME), (rr * 0.85, hw * 0.65, CHROME), (rr * 0.25, hw * 0.75, CHROME), (0.0, hw * 0.78, CHROME)]
    P, N, Pt, A, T = [], [], [], [], []
    for ai, xa in enumerate(w["axles"]):
        for sg in (1.0, -1.0):
            zc = sg * w["track"]
            base = len(P)
            m = len(prof)
            for k in range(sides):
                t = 2 * np.pi * k / sides
                for j, (rad, ww, part) in enumerate(prof):
                    P.append((xa + rad * np.cos(t), r + rad * np.sin(t), zc + sg * ww))
                    # (the normal: out of the tread, or along the axle on the faces)
                    nz = sg * (1.0 if j >= 5 else -1.0 if j == 0 else 0.0)
                    n = np.array([np.cos(t) * (1 - abs(nz)), np.sin(t) * (1 - abs(nz)), nz])
                    N.append(n / max(np.linalg.norm(n), 1e-9))
                    Pt.append(part)
                    A.append(ai + 1)
            for k in range(sides):
                k2 = (k + 1) % sides
                for j in range(m - 1):
                    if j == 5:
                        continue                                               # (the seam between the tyre and the rim)
                    a, b, c, d = base + k * m + j, base + k * m + j + 1, base + k2 * m + j + 1, base + k2 * m + j
                    T += [(a, c, b), (a, d, c)] if sg > 0 else [(a, b, c), (a, c, d)]
    return (np.array(P, np.float32), np.array(N, np.float32), np.array(Pt, np.uint8), np.array(A, np.uint8), np.array(T, np.int64))


def pack(rec: dict, atlas: dict, base: bool = False) -> dict | None:
    """a car from the catalogue: its near and middle levels as pack_models.py writes them (pos, nrm, uv, part, idx, col,
    ao, wheel, wheel record), its size and its cabin; None (and why, printed) when it cannot be. `base`: the near level
    alone, without the editor's operations on its triangles and its plates, for the editor to do them to (`base`)"""
    cid = rec["id"]
    d = CARS / cid
    r = load(rec, geo=not base)
    # (the editor's plates in place of what the model calls its plates, which keep their own colours)
    plates = plates_from(edits().get(cid, {}).get("n"))
    pos, nrm, tri, corner, prim, prims = r["pos"], r["nrm"], r["tri"], r["corner"], r["prim"], r["prims"]
    # (Kobina's low-poly picks have no plates of their own: where the editor set none, its default places)
    if plates is None and cid.startswith("lp-"):
        plates = default_plates(pos)
    wheel, wmeta, part_t, cab, place = r["wheel"], r["wmeta"], r["part"], r["cab"], r["place"]
    # the editor's materials: a surface's colour is its material's (which the middle level takes from it too), and its
    # vertices are marked (1, slot) in the atlas coordinate, which the near programs read the table by
    mat_t, specs = r.get("mat"), ([] if base else mat_specs(cid))
    if mat_t is not None and specs:
        mat_t = np.where(mat_t <= len(specs), mat_t, 0).astype(np.uint8)
        corner = corner.copy()
        for k, m in enumerate(specs[:15]):
            sel = (mat_t == k + 1) & ~np.isin(part_t, (PAINT, WINGS))
            corner[sel, :, :3] = np.array(_linear(m.get("c", "#808080")), corner.dtype)
        print(f"  {cid}: {len(specs)} materials of the editor's on {int((mat_t > 0).sum())} triangles")
    else:
        mat_t = None
    vpos, vnrm, vtri, vpart, vcol, src, vmat, vwh = _split(pos, nrm, tri, part_t, corner, mat_t, r.get("wheelt"))
    vmat = vmat if mat_t is not None else None
    if len(vpos) > MAX_VERTS:
        print(f"  {cid}: {len(vpos)} vertices at the near level, more than u16 indices hold; left out")
        return None
    vwheel = wheel[src]
    # (the triangles the editor gave a wheel: their own vertices, that wheel's axle: 1 the front, 2 the rear)
    if vwh.any():
        vwheel = np.where(vwh > 0, np.where(vwh <= 2, 1, 2), vwheel).astype(vwheel.dtype)
    lo, hi = vpos.min(0), vpos.max(0)
    # (the height without an aerial)
    L, W, H = float(hi[0] - lo[0]), float(hi[2] - lo[2]), float(np.percentile(vpos[:, 1], 99.7))
    col = _srgb8(vcol[:, :3])
    col[np.isin(vpart, (PAINT, WINGS))] = 255
    # (a tyre is black whatever its material says: the Veloster's is white, its colour lost with a texture)
    col[vpart == RUBBER] = np.minimum(col[vpart == RUBBER], 34)
    # number plates: the atlas's white tile, read from outside
    uv = np.zeros((len(vpos), 2), np.float32)
    for sign in (() if plates else (1, -1)):
        k = (vpart == PLATE) & (vnrm[:, 0] * sign > 0.7)
        if k.sum() < 3:
            continue
        z, y = vpos[k, 2], vpos[k, 1]
        u = (z.max() - z) / max(z.max() - z.min(), 1e-4) if sign > 0 else (z - z.min()) / max(z.max() - z.min(), 1e-4)
        v = (y.max() - y) / max(y.max() - y.min(), 1e-4)
        uv[k] = np.stack([atlas["white"][0] + u * atlas["tile"][0], atlas["white"][1] + v * atlas["tile"][1]], 1)
        col[k] = atlas["flat"]
    vpart[(vpart == PLATE) & (uv.sum(1) == 0)] = DEFAULT
    if vmat is not None:
        uv[vmat > 0] = np.stack([np.ones(int((vmat > 0).sum())), vmat[vmat > 0] / 65535.0], 1)
    made = None
    if wmeta is None:
        # (a model without wheels, as the i30's: wheels of our own under its arches)
        wmeta = arches(pos, tri)
        if wmeta:
            tp, tn, tpart, tax, tt = tyres(wmeta, 28)
            n0 = len(vpos)
            vpos = np.concatenate([vpos, tp]); vnrm = np.concatenate([vnrm, tn]); vpart = np.concatenate([vpart, tpart])
            vtri = np.concatenate([vtri.reshape(-1, 3), tt + n0])
            vwheel = np.concatenate([vwheel, tax])
            tc = np.where(tpart[:, None] == RUBBER, np.array([[26, 26, 27]], np.uint8), np.array([[150, 152, 156]], np.uint8))
            col = np.concatenate([col, tc]); uv = np.concatenate([uv, np.zeros((len(tp), 2), np.float32)])
            print(f"  {cid}: wheels made under its arches: {wmeta}")
            made = wmeta
    if not base:
        vpos, wmeta = wheel_moves(cid, vpos, vwheel, wmeta)
    if plates and not base:
        qp, qn, quv, qt = plate_quads(plates, atlas)
        n0 = len(vpos)
        vpos = np.concatenate([vpos, qp]); vnrm = np.concatenate([vnrm, qn]); vpart = np.concatenate([vpart, np.full(len(qp), PLATE, vpart.dtype)])
        vtri = np.concatenate([vtri.reshape(-1, 3), qt + n0])
        vwheel = np.concatenate([vwheel, np.zeros(len(qp), vwheel.dtype)])
        col = np.concatenate([col, np.tile(np.array(atlas["flat"], np.uint8)[:3], (len(qp), 1))]); uv = np.concatenate([uv, quv])
    # a cabin of the packer's where the editor asked for one (`<id>:c`: on, trim, front seats, rear seats, dash and
    # wheel, the floor's height, the rear seats' place; tools/npc/cabin.py build), for a model without its own, from the
    # cabin its glass bounds; in the editor's copy too, after the source's triangles, so the viewer shows it
    want = edits().get(cid, {}).get("c")
    if want and len(want) >= 5 and want[0] and cab:
        import cabin as cabin_mod
        dy = float(want[5]) if len(want) > 5 else 0.0
        dx = float(want[6]) if len(want) > 6 else 0.0
        box, seat = cab["box"], cab["seat"]
        rows = [seat[0] - 0.92 + dx] if box[1] < seat[0] - 1.05 + dx else []
        cb = cabin_mod.build({"box": box, "seat": seat, "floor": cab["floor"] + dy, "rows": rows, "dash": box[0],
                             "want": {"trim": want[1], "front": want[2], "rear": want[3], "dash": want[4]}})
        n0, nv = len(vpos), len(cb["p"])
        vpos = np.concatenate([vpos, cb["p"].astype(vpos.dtype)]); vnrm = np.concatenate([vnrm, cb["n"].astype(vnrm.dtype)])
        vpart = np.concatenate([vpart, cb["part"].astype(vpart.dtype)]); vtri = np.concatenate([vtri.reshape(-1, 3), cb["tri"].reshape(-1, 3) + n0])
        vwheel = np.concatenate([vwheel, np.zeros(nv, vwheel.dtype)])
        col = np.concatenate([col, _srgb8(np.asarray(cb["col"], np.float64)[:, :3])]); uv = np.concatenate([uv, np.zeros((nv, 2), np.float32)])
        print(f"  {cid}: a cabin of the packer's, {len(cb['tri'])} triangles (rows behind: {len(rows)})")
    ao = _occlusion(vpos, vnrm, vpart, H)
    near = {"pos": vpos.astype(np.float32), "nrm": vnrm.astype(np.float32), "uv": uv, "part": vpart, "idx": vtri.reshape(-1).astype(np.uint32),
            "col": col, "ao": ao, "wheel": vwheel, "wmeta": wmeta}
    if base:
        return {"base": near}

    # the middle level: the converted LOD2, each vertex as the nearest outside triangle of the near level
    mp = read(d / rec["levels"][2]["file"])
    mpos, mnrm, mtri, _, _ = merged(mp)
    mpos = place(mpos)
    if OVERRIDES.get(cid, {}).get("mirror"):
        mpos = mpos * np.array([1, 1, -1], np.float32); mnrm = mnrm * np.array([1, 1, -1], np.float32); mtri = mtri[:, ::-1].copy()
    cen, _, _ = _faces(pos, tri)
    outside = ~np.isin(part_t, (TRIM,))
    tree = cKDTree(cen[outside])
    tcol = corner.mean(1)[outside]
    tpart = part_t[outside]
    _, near_t = tree.query(mpos)
    mpart = tpart[near_t].copy()
    mpart[mpart == PLATE] = DEFAULT
    mpart[mpart == MIRROR] = CHROME
    mcol = _srgb8(tcol[near_t, :3])
    mcol[np.isin(mpart, (PAINT, WINGS))] = 255
    if made:
        # (the wheels made for a wheelless model, coarser, at this level too)
        tp, tn, tpart, _, tt = tyres(made, 10)
        n0 = len(mpos)
        mpos = np.concatenate([mpos, tp]); mnrm = np.concatenate([mnrm, tn]); mpart = np.concatenate([mpart, tpart])
        mtri = np.concatenate([mtri.reshape(-1, 3), tt + n0])
        mcol = np.concatenate([mcol, np.where(tpart[:, None] == RUBBER, np.array([[26, 26, 27]], np.uint8), np.array([[150, 152, 156]], np.uint8))])
    mid = {"pos": mpos.astype(np.float32), "nrm": mnrm.astype(np.float32), "uv": np.zeros((len(mpos), 2), np.float32), "part": mpart,
           "idx": mtri.reshape(-1).astype(np.uint32), "col": mcol, "ao": _occlusion(mpos, mnrm, mpart, H),
           # (a shell's wheels are of a piece with its body: they stay still at this level)
           "wheel": np.zeros(len(mpos), np.uint8), "wmeta": {k: v for k, v in wmeta.items() if k != "at"} | {"steer": 0} if wmeta else None}
    mats = mat_numbers(specs) if vmat is not None else None
    cabin = {"box": [round(v, 3) for v in cab["box"]], "seat": [round(v, 3) for v in cab["seat"]], "bow": 0.14} if cab else \
        {"box": [0.4, -0.4, 0.4, -0.4, 0.5, 1.2, 0.3], "bow": 0.14}
    counts = np.bincount(part_t, weights=_faces(pos, tri)[2], minlength=32)
    share = {n: round(float(counts[p] / counts.sum()), 3) for n, p in (("paint", PAINT), ("wings", WINGS), ("glass", GLASS), ("rubber", RUBBER), ("chrome", CHROME),
                                                                      ("head", HEAD), ("tail", TAIL), ("mirror", MIRROR), ("trim", TRIM), ("plate", PLATE))}
    print(f"  {cid}: {len(vpos)} vertices, {len(vtri)} / {len(mtri)} triangles, wheels {wmeta}, area shares {share}")
    return {"name": cid, "role": rec["role"], "weight": rec["weight"], "title": rec["title"], "levels": [near, mid],
            "len": L, "wid": W, "hgt": H, "cabin": cabin} | ({"mats": mats} if mats else {}) | ({"off": 1} if edits().get(cid, {}).get("o") == 0 else {})


def cars(atlas: dict) -> list[dict]:
    cat = CARS / "cars.json"
    if not cat.exists():
        return []
    out = []
    for rec in json.loads(cat.read_text())["cars"]:
        if rec["role"] not in ROLES:
            continue
        try:
            p = pack(rec, atlas)
            # (a car whose triangles, plates or wheels' places the editor changed: its near level as it came too, for the
            # editor, which does them to it as they are edited)
            ed = edits().get(rec["id"], {})
            if p and (ed.get("g") or ed.get("n") or moved(ed.get("v"))):
                p["base"] = pack(rec, atlas, base=True)["base"]
        except Exception as e:                                          # (one bad file does not stop the others)
            print(f"  {rec['id']}: {type(e).__name__}: {e}; left out")
            p = None
        if p:
            out.append(p)
    return out
