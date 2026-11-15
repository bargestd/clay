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

import hashlib
import itertools
import json
import math
import os
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import police

ROOT = Path(__file__).resolve().parents[2]
CARS = ROOT / "public" / "data" / "v1" / "cars"
#: a part's usual colour (sRGB 0-255), which a surface the editor made that part takes (src/npc/partColours.json: the
#: editor reads it too, carMesh.ts withParts)
PART_COLOURS = {int(k): v for k, v in json.loads((ROOT / "src" / "npc" / "partColours.json").read_text()).items() if k != "_"}
ROLES = ["sedan", "hatch", "suv", "pickup", "trotro", "truck", "bus", "moto"]
#: more than this many vertices at the near level and a car stays out (past 65,535 the level has 32-bit indices: the
#: cars kept at their sources' full geometry, 21 Oct 2026)
MAX_VERTS = 3_000_000

DEFAULT, PAINT, CHROME, GLASS, RUBBER, PLASTIC, HEAD, TAIL, MIRROR, TRIM, PLATE, WINGS = 0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 23, 24
#: the police vehicles' (tools/npc/police.py): a light bar's lens, flashing on some; paint in the vehicle's own colour
SIREN, POLICE_PAINT = police.SIREN, police.POLICE_PAINT
#: the motorbikes' riders (blender/npc/riders.py: the okada's rider on each bike's seat, grips and pegs)
RIDERS = ROOT / "public" / "data" / "v1" / "npc" / "src" / "riders.npz"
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
#: (x, y, z for the front left, front right, rear left, rear right: wheel_moves below), `<id>:o` 0 left out of the game,
#: `<id>:b` its panels marked by triangle (edited_panels) and `<id>:l` its panels' outlines redrawn (panel_specs), `<id>:i`
#: where the hands go (grips: JSON, the steering wheel and each door's handles placed in the editor), `<id>:e` its
#: panels' hinges set in the editor (own_hinges: JSON by panel, where it turns about, how it is hung, how far it opens)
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


def edited_panels(cid: str, ids: np.ndarray, n_src: int, n_ids: int) -> np.ndarray | None:
    """per triangle the panel the editor marked it as (`<id>:b`, runs as the parts' are: PANEL_IDS' ids, 0 the body;
    255 as packed), or None where the car has no marks"""
    p = edits().get(cid, {}).get("b")
    if not p or int(p[0]) != n_src:
        return None
    out = np.full(max(n_ids, n_src), 255, np.uint8)
    for k in range(1, len(p) - 2, 3):
        a, c, v = int(p[k + 1]), int(p[k + 2]), int(p[k])
        if v in (0, 1, 2, 3, 5, 6, 7):
            out[max(0, a):min(len(out), a + c)] = v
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
                p3 = np.einsum("pc,pcx->px", w, pos[v])
                # (flat, and one colour and material: those of the point whose part it takes, as the editor has it (the
                # second's where the last two points share one, else the first's). Each corner its own point's, a face
                # joining the window's frame, its glass and the cabin drew a gradient: Kobina, 7 Nov 2026)
                fn = np.cross(p3[1] - p3[0], p3[2] - p3[0])
                fn = fn / max(np.linalg.norm(fn), 1e-12)
                k = 1 if prim[t[1]] == prim[t[2]] else 0
                c = np.einsum("c,cx->x", w[k], corner[t[k]].astype(np.float64))
                pos = np.concatenate([pos, p3])
                nrm = np.concatenate([nrm, np.repeat(fn[None], 3, 0)])
                tri = np.concatenate([tri, [[base, base + 1, base + 2]]])
                corner = np.concatenate([corner, np.repeat(c[None], 3, 0)[None].astype(corner.dtype)])
                prim = np.concatenate([prim, prim[t[k:k + 1]]])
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


class _Grid:
    """triangles by the cells (`h` across) their boxes meet: those near a box found from its cells, not from every
    triangle's box (a car's 27,000, for each chunk of rays, was most of the outside test's time)"""
    def __init__(self, tlo: np.ndarray, thi: np.ndarray, h: float = 0.1):
        self.h, self.tlo, self.thi = h, tlo, thi
        lo, hi = np.floor(tlo / h).astype(np.int64), np.floor(thi / h).astype(np.int64)
        cells: dict[tuple, list[int]] = {}
        for i, (a, b) in enumerate(zip(lo.tolist(), hi.tolist())):
            for x in range(a[0], b[0] + 1):
                for y in range(a[1], b[1] + 1):
                    for z in range(a[2], b[2] + 1):
                        cells.setdefault((x, y, z), []).append(i)
        self.cells = {k: np.array(v, np.int64) for k, v in cells.items()}

    def near(self, clo: np.ndarray, chi: np.ndarray) -> np.ndarray:
        a, b = np.floor(clo / self.h).astype(np.int64), np.floor(chi / self.h).astype(np.int64)
        got = [self.cells[k] for k in itertools.product(range(a[0], b[0] + 1), range(a[1], b[1] + 1), range(a[2], b[2] + 1)) if k in self.cells]
        if not got:
            return np.zeros(0, np.int64)
        ix = np.unique(np.concatenate(got))
        return ix[(self.thi[ix] >= clo).all(1) & (self.tlo[ix] <= chi).all(1)]


def _escapes(o: np.ndarray, d: np.ndarray, A: np.ndarray, B: np.ndarray, C: np.ndarray, grid: "_Grid", step: float = 0.15, chunk: int = 16) -> np.ndarray:
    """which rays (origins `o`, directions `d`, one each) cross none of the triangles A B C ahead of them, before they
    leave the triangles' box (Moller and Trumbore's test). Walked `step` at a time, the rays in chunks of their
    neighbours going the same way, each chunk against only the triangles near that stretch (`grid`): a ray from a
    cabin's inside meets a seat or a window in its first stretch. Against every triangle, the packing took 104 s, not 28"""
    blo, bhi = grid.tlo.min(0) - 0.01, grid.thi.max(0) + 0.01
    inv = 1.0 / np.where(np.abs(d) > 1e-12, d, 1e-12)
    out_t = np.clip(np.maximum((blo - o) * inv, (bhi - o) * inv).min(1), 0.0, None)
    octant = ((d > 0) * np.array([1, 2, 4])).sum(1)
    A32 = A.astype(np.float32)
    E1, E2 = (B - A).astype(np.float32), (C - A).astype(np.float32)
    hit = np.zeros(len(o), bool)
    t0 = 0.0
    while True:
        live = np.nonzero(~hit & (out_t > t0))[0]
        if not len(live):
            break
        t1 = np.minimum(t0 + step, out_t[live])
        s0, s1 = o[live] + d[live] * t0, o[live] + d[live] * t1[:, None]
        cell = np.floor(s0 / 0.15).astype(np.int64)
        order = np.lexsort((cell[:, 2], cell[:, 1], cell[:, 0], octant[live]))
        for s in range(0, len(live), chunk):
            j = order[s:s + chunk]
            ix = live[j]
            near = grid.near(np.minimum(s0[j], s1[j]).min(0), np.maximum(s0[j], s1[j]).max(0))
            if not len(near):
                continue
            a, e1, e2 = A32[near][None], E1[near][None], E2[near][None]
            oo, dd = o[ix, None, :].astype(np.float32), d[ix, None, :].astype(np.float32)
            pv = np.cross(dd, e2)
            det = (e1 * pv).sum(2)
            iv = 1.0 / np.where(np.abs(det) > 1e-12, det, np.inf)
            tv = oo - a
            u = (tv * pv).sum(2) * iv
            q = np.cross(tv, e1)
            v = (dd * q).sum(2) * iv
            t = (e2 * q).sum(2) * iv
            hit[ix] = ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > max(t0, 1e-4)) & (t <= t1[j, None] + 1e-6)).any(1)
        t0 += step
    return ~hit


#: what _seen_outside found, by a hash of the car's triangles and the ones asked about (a pack does again only the cars
#: whose shape changed: the test is a second or two a car); the newest OUTSIDE_KEEP kept
OUTSIDE_CACHE = ROOT / "models" / "cache" / "outside"
OUTSIDE_KEEP = 400


def _seen_outside(pos, tri, cen, fn, cand: np.ndarray, lean: float = 35.0) -> np.ndarray:
    """which of the triangles `cand` the car's outside shows: a ray from each, 3 mm off it, along its normal or leaning
    `lean` degrees off it to any of four sides, leaves the car crossing no triangle (the glass in the way too)"""
    P = pos[tri].astype(np.float32)
    key = hashlib.sha1(b"outside1" + np.float32(lean).tobytes() + P.tobytes() + np.asarray(cand, np.int64).tobytes()).hexdigest()
    path = OUTSIDE_CACHE / f"{key}.npy"
    if path.exists():
        got = np.load(path)
        if len(got) == len(cand):
            return got.astype(bool)
    seen = _seen_outside_now(pos, tri, cen, fn, cand, lean)
    try:
        OUTSIDE_CACHE.mkdir(parents=True, exist_ok=True)
        np.save(path, seen)
        old = sorted(OUTSIDE_CACHE.glob("*.npy"), key=lambda f: f.stat().st_mtime)
        for f in old[:max(0, len(old) - OUTSIDE_KEEP)]:
            f.unlink(missing_ok=True)
    except OSError:
        pass
    return seen


def _seen_outside_now(pos, tri, cen, fn, cand: np.ndarray, lean: float) -> np.ndarray:
    n = fn[cand]
    a = np.where(np.abs(n[:, 1:2]) < 0.9, np.array([[0.0, 1.0, 0.0]]), np.array([[1.0, 0.0, 0.0]]))
    t1 = np.cross(n, a); t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-12)
    t2 = np.cross(n, t1)
    c, sn = np.cos(np.radians(lean)), np.sin(np.radians(lean))
    P = pos[tri].astype(np.float64)
    A, B, C = P[:, 0], P[:, 1], P[:, 2]
    grid = _Grid(np.minimum(np.minimum(A, B), C), np.maximum(np.maximum(A, B), C))
    o = cen[cand] + 0.003 * n
    seen = np.zeros(len(cand), bool)
    for d in (n, c * n + sn * t1, c * n - sn * t1, c * n + sn * t2, c * n - sn * t2):
        left = ~seen
        if not left.any():
            break
        seen[left] = _escapes(o[left], d[left], A, B, C, grid)
    return seen


def _components(nv: int, tri: np.ndarray) -> np.ndarray:
    r = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2]])
    c = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0]])
    g = coo_matrix((np.ones(len(r), np.int8), (r, c)), shape=(nv, nv))
    return connected_components(g, directed=False)[1]


#: doors, bonnet, boot and bumpers that open, wind or fall (tools/npc/panels.json): per car, where each is as a polygon
#: in the side view (x forwards, y up, m, in this frame: footprint centred, on the ground) and how far across; the
#: packer cuts the triangles along it (cut_panels). A vertex says which it is with three bits: the part byte's 32 and 64
#: (free on every vertex that is not a wheel's) and the occlusion byte's lowest (one 255th of a guess) above them, so
#: the ids skip 4 (a panel's part bits are never 00, and carlod.mjs keeps every seam); the side is the vertex's own (z).
#: The game turns them (src/npc/materials.ts) by the hinges in vehicles.json (`panels`: hinges below)
PANEL_IDS = {"door": 1, "door2": 2, "bonnet": 3, "boot": 5, "bumper": 6, "bumper2": 7}
PANELS_FILE = Path(__file__).with_name("panels.json")
#: a hinge's kind in the table (materials.ts): turned about it, slid back (a van's side door), dropped about the
#: bumper's middle (a half hanging; gone at 2)
SWING, SLIDE, DROOP = 0, 1, 2


def base_cut_off(cid: str) -> bool:
    """(nothing to guess for a car with no outlines)"""
    return not panel_specs(cid)


def panel_specs(cid: str) -> dict:
    """a car's outlines: panels.json's, each panel as the editor redrew it where it did (`<id>:l`, the same shape as
    JSON; a panel set to null there is taken away)"""
    spec = dict(json.loads(PANELS_FILE.read_text()).get(cid, {})) if PANELS_FILE.exists() else {}
    own = edits().get(cid, {}).get("l")
    if own:
        try:
            for k, v in json.loads(own).items():
                if k in PANEL_IDS:
                    if v and len(v.get("at", [])) >= 3:
                        spec[k] = v
                    else:
                        spec.pop(k, None)
        except (ValueError, AttributeError):
            print(f"  {cid}: its outlines in the edits could not be read; panels.json's used")
    return spec


#: how each panel may be hung (src/editor/carPanels.ts HINGES)
HUNG = {"door": ("front",), "door2": ("front", "slide"), "bonnet": ("rear", "front"), "boot": ("front", "top", "bottom", "outer", "left", "right"),
        "bumper": ("droop",), "bumper2": ("droop",)}


def own_hinges(cid: str, regs: list[dict]) -> None:
    """a car's hinges as the editor set them (`<id>:e`, JSON by panel: `at` where it turns about (x, y, z; for a panel
    with a left and a right, z its distance out from the middle), `hinge` how it is hung, `deg` how far it opens), put
    in its regions over the outlines' (in place)"""
    own = edits().get(cid, {}).get("e")
    if not own:
        return
    try:
        own = json.loads(own)
    except ValueError:
        print(f"  {cid}: its hinges in the edits could not be read; the outlines' used")
        return
    names = {v: k for k, v in PANEL_IDS.items()}
    for g in regs:
        h = own.get(names.get(g["id"], ""))
        if not isinstance(h, dict):
            continue
        if h.get("hinge") in HUNG.get(names[g["id"]], ()):
            g["hinge"] = h["hinge"]
        if isinstance(h.get("deg"), (int, float)):
            g["deg"] = float(h["deg"])
        if isinstance(h.get("at"), list) and len(h["at"]) == 3:
            g["at"] = [float(v) for v in h["at"]]


def _inside(p2: np.ndarray, poly: np.ndarray) -> np.ndarray:
    """which of the points (n, 2) are inside the polygon (m, 2): crossings of a ray along +x"""
    x, y = p2[:, 0:1], p2[:, 1:2]
    a, b = poly, np.roll(poly, -1, 0)
    cross = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / np.where(b[:, 1] == a[:, 1], 1e-12, b[:, 1] - a[:, 1]))
    return cross.sum(1) % 2 == 1


def _near_inside(p2: np.ndarray, poly: np.ndarray, tol: float) -> np.ndarray:
    """which of the points (n, 2) are inside the polygon (m, 2) or within `tol` of its edges"""
    a, ab = poly, np.roll(poly, -1, 0) - poly
    t = np.clip(((p2[:, None, :] - a[None]) * ab[None]).sum(2) / np.maximum((ab * ab).sum(1), 1e-12)[None], 0.0, 1.0)
    d2 = ((p2[:, None, :] - (a[None] + t[..., None] * ab[None])) ** 2).sum(2).min(1)
    return _inside(p2, poly) | (d2 < tol * tol)


def _cut(pos, nrm, tri, corner, n, d, lo, hi, ok):
    """the triangles (where `ok`) whose box meets lo..hi and that cross the plane n.p = d, split along it: a new vertex on
    each edge it crosses (shared by the triangles of that edge), their colours at the corners between. Returns the mesh
    and each triangle's parent"""
    p = pos.astype(np.float64)
    s = p @ n - d
    s[np.abs(s) < 1e-6] = 0.0
    st = s[tri]
    tl, th = p[tri].min(1), p[tri].max(1)
    cand = ok & (st.min(1) < 0) & (st.max(1) > 0) & (tl <= hi).all(1) & (th >= lo).all(1)
    if not cand.any():
        return pos, nrm, tri, corner, np.arange(len(tri))
    P, N = list(pos), list(nrm)
    made: dict[tuple[int, int], int] = {}

    def at(i: int, j: int) -> int:
        k = (min(i, j), max(i, j))
        if k not in made:
            a, b = k
            t = s[a] / (s[a] - s[b])
            P.append((p[a] + t * (p[b] - p[a])).astype(pos.dtype))
            m = nrm[a] + t * (nrm[b] - nrm[a])
            N.append((m / max(np.linalg.norm(m), 1e-9)).astype(nrm.dtype))
            made[k] = len(P) - 1
        return made[k]

    out_t, out_c, parent = [], [], []
    for f in np.nonzero(cand)[0]:
        v, c, sv = tri[f], corner[f], st[f]
        # (turned so the lone vertex is first: the one on the plane, or the one alone on its side)
        z = np.nonzero(sv == 0)[0]
        up = sv > 0
        r = int(z[0]) if len(z) else int(np.nonzero(up if up.sum() == 1 else ~up)[0][0])
        o = [r, (r + 1) % 3, (r + 2) % 3]
        a, b, cc = (int(v[k]) for k in o)
        ca, cb, ccc = c[o[0]], c[o[1]], c[o[2]]
        sa, sb, sc = s[a], s[b], s[cc]
        if len(z):
            q = at(b, cc)
            tq = sb / (sb - sc)
            cq = cb + tq * (ccc - cb)
            out_t += [(a, b, q), (a, q, cc)]
            out_c += [np.stack([ca, cb, cq]), np.stack([ca, cq, ccc])]
            parent += [f, f]
        else:
            pb, pc = at(a, b), at(a, cc)
            tb, tc = sa / (sa - sb), sa / (sa - sc)
            cpb, cpc = ca + tb * (cb - ca), ca + tc * (ccc - ca)
            out_t += [(a, pb, pc), (pb, b, cc), (pb, cc, pc)]
            out_c += [np.stack([ca, cpb, cpc]), np.stack([cpb, cb, ccc]), np.stack([cpb, ccc, cpc])]
            parent += [f, f, f]
    keep = np.nonzero(~cand)[0]
    tri2 = np.concatenate([tri[keep], np.array(out_t, tri.dtype).reshape(-1, 3)])
    cor2 = np.concatenate([corner[keep], np.array(out_c, corner.dtype).reshape(-1, 3, corner.shape[2])])
    return np.array(P, pos.dtype), np.array(N, nrm.dtype), tri2, cor2, np.concatenate([keep, np.array(parent, np.int64)])


def _regions(spec: dict, pos, tri, part) -> list[dict]:
    """a car's panels as regions: id, side (-1 left, 1 right, 0 both), the side view's polygon, and across: doors
    beyond |z| `inner` on their side (by default 0.3 m inside the door's skin there: its door card comes with it, its
    seats stay), lids within |z| `w`, bumpers all of it (cut at z = 0, a half each)"""
    half = 0.5 * float(pos[:, 2].max() - pos[:, 2].min())
    cen, fn, area = _faces(pos, tri)
    out = []
    for name, pid in PANEL_IDS.items():
        s = spec.get(name)
        if not s:
            continue
        poly = np.array(s["at"], np.float64)
        if pid <= 2:
            for side in s.get("sides", "LR"):
                sg = -1 if side == "L" else 1
                # (its skin: where most of what faces its side inside its outline is, by area; not a mirror standing out of it)
                skin = (part != GLASS) & (fn[:, 2] * sg > 0.7) & (cen[:, 2] * sg > 0) & _inside(cen[:, :2], poly)
                zs = np.abs(cen[skin, 2])
                o = np.argsort(zs)
                mid = float(zs[o][np.searchsorted(np.cumsum(area[skin][o]), 0.5 * area[skin].sum())]) if skin.sum() > 3 else half
                inner = float(s["inner"]) if "inner" in s else mid - 0.3
                out.append({"id": pid, "side": sg, "poly": poly, "inner": inner, "hinge": s.get("hinge", "front"), "name": f"{name}{side}"}
                           | ({"seal": float(s["seal"])} if "seal" in s else {}))
        elif pid in (3, 5):
            out.append({"id": pid, "side": 0, "poly": poly, "w": float(s.get("w", 0.8 * half)), "hinge": s.get("hinge", "rear" if pid == 3 else "front"),
                        "name": name} | ({"deg": float(s["deg"])} if "deg" in s else {}) | ({"seal": float(s["seal"])} if "seal" in s else {}))
        else:
            out.append({"id": pid, "side": 0, "poly": poly, "name": name, "hinge": "droop"} | ({"seal": float(s["seal"])} if "seal" in s else {}))
    return out


def cut_panels(cid: str, pos, nrm, tri, corner, prim, part, ids, wheel, marks=None, cut=True):
    """the car's panels (panels.json) cut free of its body: per triangle its panel's id (0 none), the mesh with the
    cuts in it (its triangles' prim, part and ids those of the triangles they came from; new vertices turn with no
    wheel), and the regions, for the hinges. `marks` (per triangle, the editor's: edited_panels) are its panels where
    they are not 255, over every piece the cut made of that triangle; a panel marked that has no outline gets its
    kind's usual hinge. `cut` False: the outlines' guess on whole triangles (the editor's copy shows it). Last, how many
    triangles the seals added (the mesh's last ones: seal_panels)"""
    spec = panel_specs(cid)
    regs = _regions(spec, pos, tri, part) if spec else []
    have = {g["id"] for g in regs}
    if marks is not None:
        for pid in sorted({int(x) for x in np.unique(marks)} & {1, 2, 3, 5, 6, 7} - have):
            name = next(k for k, v in PANEL_IDS.items() if v == pid)
            if pid <= 2:
                regs += [{"id": pid, "side": sg, "poly": np.zeros((0, 2)), "inner": 9.0, "hinge": "front", "name": f"{name}{'L' if sg < 0 else 'R'}"} for sg in (-1, 1)]
            else:
                regs.append({"id": pid, "side": 0, "poly": np.zeros((0, 2)), "w": 0.0, "hinge": {3: "rear", 5: "front"}.get(pid, "droop"), "name": name})
    if not regs:
        return pos, nrm, tri, corner, prim, part, ids, wheel, np.zeros(len(tri), np.uint8), [], 0
    own_hinges(cid, regs)
    parent = np.arange(len(tri))
    # (only the shell and the glass are cut: the pieces with paint on them, or over a square metre (a livery's), and the
    # windows (a van's side glass is one piece along it); any other piece of its own (a door card, a handle, a lamp) goes
    # with a panel whole or not at all, below)
    def shell_of(tri_, part_, area_):
        c = _components(int(tri_.max()) + 1, tri_)[tri_[:, 0]]
        big = np.bincount(c, weights=area_) >= 1.0
        return np.isin(c, np.unique(c[np.isin(part_, (PAINT, WINGS))])) | big[c] | (part_ == GLASS), c
    shell0, c0 = shell_of(tri, part, _faces(pos, tri)[2])
    # (a piece of its own reaching out of a panel's outline, as a window's surround running on past the door, is cut along
    # it like the shell: whole, it would swing out with the door as a long sliver)
    nc0 = int(c0.max()) + 1
    clo, chi = np.full((nc0, 2), np.inf), np.full((nc0, 2), -np.inf)
    tp = pos[tri][:, :, :2].astype(np.float64)
    np.minimum.at(clo, c0, tp.min(1))
    np.maximum.at(chi, c0, tp.max(1))
    for g in regs:
        if not len(g["poly"]):
            g["cut"] = shell0
            continue
        plo, phi = g["poly"].min(0), g["poly"].max(0)
        meets = (chi >= plo).all(1) & (clo <= phi).all(1)
        out_of = (clo < plo - 0.05).any(1) | (chi > phi + 0.05).any(1)
        g["cut"] = shell0 | (meets & out_of)[c0]
    for g in (regs if cut else []):
        poly = g["poly"]
        # (a panel marked in the editor with no outline has no edge to cut along: its marked triangles go whole. Cutting
        # it threw, and the packer left the whole car out: Kobina's G-Class, 7 Nov 2026)
        if not len(poly):
            g["added"] = 0
            continue
        lo2, hi2 = poly.min(0) - 0.02, poly.max(0) + 0.02
        zlo, zhi = (-9.0, 9.0)
        if g["id"] <= 2:
            zlo, zhi = (-9.0, -g["inner"] + 0.02) if g["side"] < 0 else (g["inner"] - 0.02, 9.0)
        elif g["id"] in (3, 5):
            zlo, zhi = -g["w"] - 0.02, g["w"] + 0.02
        # (an edge's plane splits only what is near the edge, not all along its line through the panel's box)
        cuts = []
        for a, b in zip(poly, np.roll(poly, -1, 0)):
            nn = np.array([-(b[1] - a[1]), b[0] - a[0], 0.0])
            if np.linalg.norm(nn) > 1e-9:
                nn /= np.linalg.norm(nn)
                cuts.append((nn, float(nn[:2] @ a), np.r_[np.minimum(a, b) - 0.03, zlo], np.r_[np.maximum(a, b) + 0.03, zhi]))
        box_lo, box_hi = np.r_[lo2, zlo], np.r_[hi2, zhi]
        if g["id"] in (3, 5):
            cuts += [(np.array([0.0, 0.0, 1.0]), g["w"], box_lo, box_hi), (np.array([0.0, 0.0, 1.0]), -g["w"], box_lo, box_hi)]
        if g["id"] >= 6:
            cuts += [(np.array([0.0, 0.0, 1.0]), 0.0, box_lo, box_hi)]
        nt = len(tri)
        for nn, dd, blo, bhi in cuts:
            ok = (wheel[tri].max(1) == 0) & g["cut"][parent]
            pos, nrm, tri, corner, par = _cut(pos, nrm, tri, corner, nn, dd, blo, bhi, ok)
            parent = parent[par]
            wheel = np.concatenate([wheel, np.zeros(len(pos) - len(wheel), wheel.dtype)])
        g["added"] = len(tri) - nt
    prim, part, ids = prim[parent], part[parent], ids[parent]
    cen, fn, area = _faces(pos, tri)
    pid = np.zeros(len(tri), np.uint8)
    free = wheel[tri].max(1) == 0
    shell, tcomp = shell_of(tri, part, area)
    for g in regs:
        g.setdefault("tris", 0)
        if not len(g["poly"]):
            continue
        inp = _inside(cen[:, :2], g["poly"]) & free & (pid == 0)
        if g["id"] <= 2:
            # (its window: the glass facing the side, however far in it leans at the top; not the windscreen's corner)
            win = (part == GLASS) & (np.abs(fn[:, 2]) > 0.3) & (cen[:, 2] * g["side"] > 0.2)
            inp &= np.where(part == GLASS, win, cen[:, 2] * g["side"] > g["inner"])
            # (and every corner in it too, give or take 2 cm: by its middle alone a large triangle of the cabin (one of a
            # Range Rover's, 0.18 m2) went with the door and stood out of it as a spike when it opened)
            cn = pos[tri].astype(np.float64)
            allin = np.ones(len(tri), bool)
            for k in range(3):
                allin &= _near_inside(cn[:, k, :2], g["poly"], 0.02) & (cn[:, k, 2] * g["side"] > g["inner"] - 0.02)
            inp &= (part == GLASS) | allin
            # (a piece of its own inside (a door card, a handle), all of it or none of it: what is mostly in the door goes
            # with it, a seat reaching into it stays)
            nc = int(tcomp.max()) + 1
            fr = np.bincount(tcomp, weights=area * inp, minlength=nc) / np.maximum(np.bincount(tcomp, weights=area, minlength=nc), 1e-12)
            inp = np.where(~shell & ~g["cut"][parent], (fr[tcomp] >= 0.5) & free & (pid == 0) & (cen[:, 2] * g["side"] > 0), inp)
        elif g["id"] in (3, 5):
            inp &= np.abs(cen[:, 2]) < g["w"]
            # (a bonnet never takes the windscreen's foot, nor a boot lid the rear screen's; a tailgate takes its window)
            if g["id"] == 3 or g["hinge"] == "front":
                inp &= part != GLASS
        pid[inp] = g["id"]
        g["tris"] = int(inp.sum())
    if marks is not None:
        mk = marks[parent]
        on = (mk != 255) & free
        pid[on] = mk[on]
    if cut and SLIVERS:
        # (the cut's slivers and wedges go with the side that has most of the triangle they were cut from: a piece of a
        # triangle the outline cut that is under SLIVER[0] m high and SLIVER[1] of that triangle's area, not on the skin. Round a window
        # frame's corner the tip of a pillar's triangle went with the door and swung out with it, the rest stood on the
        # pillar as a jagged stump, Kobina's "funny extraneous parts" (12 Nov 2026). Nothing is dropped: the seam
        # between door and body stays one)
        P3 = pos[tri].astype(np.float64)
        a2 = np.linalg.norm(np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]), axis=1)
        L = np.max([np.linalg.norm(P3[:, (k + 1) % 3] - P3[:, k], axis=1) for k in range(3)], 0)
        alt = a2 / np.maximum(L, 1e-12)
        _, grp, cnt = np.unique(parent, return_inverse=True, return_counts=True)
        grp = grp.reshape(-1)
        pa2 = np.bincount(grp, weights=a2)
        # (each cut triangle's side: the panel with most of its area)
        by = np.zeros((len(pa2), 8))
        np.add.at(by, (grp, np.minimum(pid, 7)), a2)
        most = by.argmax(1)
        # (not the side's skin facing out: there the outline's straight cut is the seam)
        fz = np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0])[:, 2] / np.maximum(a2, 1e-12)
        skin_out = (fz * np.sign(P3[:, :, 2].mean(1)) > 0.7)
        sl = (cnt[grp] > 1) & (alt < SLIVER[0]) & (a2 < SLIVER[1] * pa2[grp]) & (wheel[tri].max(1) == 0) & (part != GLASS) & ~skin_out & (pid != most[grp])
        if sl.any():
            pid[sl] = most[grp[sl]]
            print(f"  {cid}: {int(sl.sum())} slivers of the cut put with the rest of their triangle")
    ns = 0
    if cut:
        # (a door's inside, turned however little to the cabin and behind its skin, is the cabin's in its trim's colour,
        # whatever the model painted it: a Range Rover's whole inside is its paint's material, and its door card below
        # the cabin's box and its faces turned down stayed paint, red and dark by turns when the door opened)
        tr = part == TRIM
        cc = (corner[tr].mean(1)[:, :3] * area[tr, None]).sum(0) / area[tr].sum() if area[tr].sum() > 0.3 else np.full(3, CABIN_GREY)
        for g in regs:
            if g["id"] > 2:
                continue
            d = (pid == g["id"]) & (cen[:, 2] * g["side"] > 0) & np.isin(part, (PAINT, WINGS))
            out = d & (fn[:, 2] * g["side"] > 0.7)
            if not out.any():
                continue
            sk = float(np.median(np.abs(cen[out, 2])))
            # (and below its window, a hand's breadth and more behind its skin, whichever way it faces: a card's
            # triangles wound the wrong way face out, and drawn from inside they were the paint's again)
            win = (pid == g["id"]) & (part == GLASS)
            belt = float(cen[win, 1].min()) if win.any() else np.inf
            inner = d & (np.abs(cen[:, 2]) < sk - 0.03) & ((fn[:, 2] * g["side"] < -0.05) | ((np.abs(cen[:, 2]) < sk - 0.12) & (cen[:, 1] < belt)))
            part[inner] = TRIM
            corner[inner, :, :3] = cc.astype(corner.dtype)
        pos, nrm, tri, corner, prim, part, ids, wheel, pid, ns = seal_panels(pos, nrm, tri, corner, prim, part, ids, wheel, pid, regs)
        if ns:
            print(f"  {cid}: the panels' edges sealed, {ns} triangles")
    return pos, nrm, tri, corner, prim, part, ids, wheel, pid, regs, ns


def plate_panels(regs: list[dict], qp, qt) -> np.ndarray:
    """the panel each number plate's quad stands on (its middle in a lid's or a bumper's region), per vertex"""
    out = np.zeros(len(qp), np.uint8)
    for t in qt.reshape(-1, 6) if len(qt) else []:
        vs = np.unique(t)
        c = qp[vs].mean(0)
        for g in regs:
            if g["id"] in (3, 5, 6, 7) and _inside(c[None, :2].astype(np.float64), g["poly"])[0] and (g["id"] >= 6 or abs(c[2]) < g["w"]):
                out[vs] = g["id"]
                break
    return out


def _straighter(pts: np.ndarray, tol: float) -> list[int]:
    """which of a polyline's points to keep for it to stay within `tol` of itself (Douglas and Peucker's)"""
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        d = pts[j] - pts[i]
        L = np.linalg.norm(d)
        seg = pts[i + 1:j] - pts[i]
        dist = np.linalg.norm(np.cross(seg, d / L), axis=1) if L > 1e-9 else np.linalg.norm(seg, axis=1)
        k = int(np.argmax(dist))
        if dist[k] > tol:
            keep.add(i + 1 + k)
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return sorted(keep)


#: the cut's slivers and wedges put with the rest of the triangle they were cut from (cut_panels): pieces under SLIVER[0]
#: m high and SLIVER[1] of that triangle's area
SLIVERS, SLIVER = os.environ.get("CARPACK_SLIVERS", "1") == "1", (0.06, 0.35)
#: a door closed into a box below its window (seal_panels: the seal to its card, a plate behind the card); False packs
#: them as before 12 Nov 2026, for comparing
DOOR_BOX = True


def seal_panels(pos, nrm, tri, corner, prim, part, ids, wheel, pid, regs):
    """each panel's cut edge closed (Kobina, 29 Oct 2026: "there's usually space between the outer door panel and the
    inner plastic lining panel, we need to be able to seal it"): along the edge where a panel meets the body, a strip
    from the panel's skin inwards as deep as the panel is (`seal` m in its outline; by default a door's from its skin
    to its lining, 8 cm where it has none; a lid's and a bumper's none unless set), on the panel (it goes with the door), and the
    same on the body (the opening's jamb, there when it is open). Each strip the colour and part of the face beside it
    (glass's edge as trim). A door with a card below its window (DOOR_BOX) is closed into a box there: its seal goes to
    the card where the card is within reach of the seam, else to a plate of the card's trim just behind the card's face,
    over what the door's skin covers seen from the side (_plate), so nothing is seen through between skin and card.
    Returns the mesh with them, their triangles' parents and panels"""
    cen, fn, area = _faces(pos, tri)
    key = np.round(pos.astype(np.float64) / 1e-4).astype(np.int64)
    _, vid = np.unique(key, axis=0, return_inverse=True)
    vid = vid.reshape(-1)
    T = vid[tri]
    P, N, Tn, C, par, pan = [], [], [], [], [], []
    n0 = len(pos)
    for g in regs:
        sides = (g["side"],) if g["side"] else ((-1, 1) if g["id"] <= 2 else (0,))
        for side in sides:
            F = (pid == g["id"]) & ((cen[:, 2] * side > 0) if side else True)
            if F.sum() < 4:
                continue
            skin = F & (part != GLASS)
            if g["id"] <= 2:
                inward = np.array([0.0, 0.0, -float(side)])
                out_z = np.abs(cen[:, 2]) * (fn[:, 2] * side > 0.7)
                zs = np.abs(cen[skin & (fn[:, 2] * side > 0.7), 2])
                sk = float(np.median(zs)) if len(zs) else 0.0
                lining = skin & (np.abs(fn[:, 2]) > 0.7) & (np.abs(cen[:, 2]) < sk - 0.04)
                depth = g.get("seal", min(0.3, sk - float(np.median(np.abs(cen[lining, 2])))) if lining.sum() > 8 else 0.08)
                del out_z
                # (the door's own inside, points on its faces that face the cabin: each point of the seam is sealed as
                # deep as that is behind it, not all round as deep as the lining is on the whole)
                inn = skin & (fn[:, 2] * side < -0.5)
                lin = np.concatenate([cen[inn], pos[tri[inn]].reshape(-1, 3)]).astype(np.float64) if inn.any() and "seal" not in g else None
                # (below its window the door closed into a box (Kobina, 12 Nov 2026: "some cars come with inner panels but
                # cutting them with the doors leaves holes in between the outer and inner panel"): its seal goes from the
                # skin all the way in to its card, and a plate of the card's trim lies just behind the card over the
                # door's outline, so where the card does not reach the door's edges nothing is seen through between them)
                win = F & (part == GLASS)
                belt = float(cen[win, 1].min()) if win.any() else np.inf
                plate = None
                lb = lining & (cen[:, 1] < belt)
                if DOOR_BOX and lb.sum() > 8 and "seal" not in g:
                    # (the card's face: three quarters of its area below the window nearer the cabin than this)
                    lz, w = np.abs(cen[lb, 2]), area[lb]
                    o = np.argsort(lz)
                    face = float(lz[o][min(len(o) - 1, int(np.searchsorted(np.cumsum(w[o]) / w.sum(), 0.75)))])
                    # (the skin's least distance out below the window, by its faces near it: a card's faces wound outwards
                    # are not the skin)
                    low = skin & (fn[:, 2] * side > 0.7) & (cen[:, 1] < belt) & (np.abs(cen[:, 2]) > sk - 0.12)
                    smin = float(np.percentile(np.abs(cen[low, 2]), 5)) if low.sum() > 4 else sk
                    pz = min(face + 0.005, smin - 0.015)
                    # (none where the skin comes in so close it would stand in front of the card)
                    if pz > face - 0.02:
                        plate = pz
                        # (its shape the door's own skin seen from the side, not its outline: a door marked in the
                        # editor reaches where its marks do)
                        foot = skin & (fn[:, 2] * side > 0.7) & (np.abs(cen[:, 2]) > sk - 0.12)
                        plate_at = pos[tri[foot]][:, :, :2].astype(np.float64)
            else:
                m = (fn[skin] * area[skin, None]).sum(0)
                inward = -m / max(np.linalg.norm(m), 1e-9)
                depth = g.get("seal", 0.0)
                lin = None
                plate, belt = None, np.inf
            if depth <= 0.002:
                continue
            # (its edges: each triangle's three, welded by place; an edge of it once only is its border)
            fi = np.nonzero(F)[0]
            e = np.concatenate([T[fi][:, [0, 1]], T[fi][:, [1, 2]], T[fi][:, [2, 0]]])
            ef = np.concatenate([fi, fi, fi])
            ec = np.concatenate([T[fi][:, 2], T[fi][:, 0], T[fi][:, 1]])
            srt = np.sort(e, 1)
            u, inv, cnt = np.unique(srt, axis=0, return_inverse=True, return_counts=True)
            border = cnt[inv.reshape(-1)] == 1
            # (only where it meets the body: the panel's own holes, as a window's frame inside it, are its own)
            body_e = set(map(tuple, np.sort(np.concatenate([T[pid == 0][:, [0, 1]], T[pid == 0][:, [1, 2]], T[pid == 0][:, [2, 0]]]), 1)))
            meets = np.array([tuple(x) in body_e for x in srt], bool) if len(srt) else np.zeros(0, bool)
            sel = np.nonzero(border & meets)[0]
            if not len(sel):
                continue
            vpos = np.zeros((vid.max() + 1, 3))
            vpos[vid] = pos
            # (the seam as chains of its edges, each run nearly straight within 8 mm one segment: the cut leaves many
            # short edges in a line)
            nxt = {int(e[k, 0]): k for k in sel}
            seen = set()
            for k0 in sel:
                if k0 in seen:
                    continue
                chain, k = [], k0
                while k is not None and k not in seen:
                    seen.add(k)
                    chain.append(k)
                    k = nxt.get(int(e[k, 1]))
                pts = [int(e[chain[0], 0])] + [int(e[k, 1]) for k in chain]
                keep = _straighter(vpos[pts], 0.008)
                if len(keep) < 2:
                    continue
                O = vpos[[pts[i] for i in keep]]
                dep = _seal_depths(O, lin, depth) if lin is not None else np.full(len(O), depth)
                if plate is not None:
                    # (to the door's inside where it is within reach behind the seam; else, below the window, to the plate
                    # behind the card; nothing on the card's own edges, nor round the window's frame where nothing is
                    # behind it: strips there stood into the cabin as blades, Kobina's "funny extraneous parts", 12 Nov)
                    deep = np.abs(O[:, 2]) - plate
                    found = np.minimum(_seal_depths(O, lin, depth, frame=-1.0), depth) if lin is not None else np.full(len(O), -1.0)
                    dep = np.where(found > 0, found, np.where((O[:, 1] < belt + 0.01) & (deep > 0.01), deep, 0.0))
                    dep = np.where(np.abs(O[:, 2]) > face + 0.01, dep, 0.0)
                I = O + inward[None, :] * dep[:, None]
                # (which way the strip faces: out of the panel, across its first edge, from the face beside it)
                k1 = chain[keep[0]]
                qn = np.cross(O[1] - O[0], I[0] - O[0])
                flip = qn @ (0.5 * (O[0] + O[1]) - vpos[int(ec[k1])]) < 0
                # (each point's normal: the mean of its segments')
                segn = np.cross(O[1:] - O[:-1], I[:-1] - O[:-1])
                segn /= np.maximum(np.linalg.norm(segn, axis=1, keepdims=True), 1e-12)
                pn = np.zeros_like(O)
                pn[:-1] += segn; pn[1:] += segn
                pn /= np.maximum(np.linalg.norm(pn, axis=1, keepdims=True), 1e-12)
                if flip:
                    pn = -pn
                m = len(O)
                for jamb in (False, True):
                    base = n0 + len(P)
                    P += list(O) + list(I)
                    N += list(-pn if jamb else pn) * 2
                    for i in range(m - 1):
                        if dep[i] < 0.005 or dep[i + 1] < 0.005:
                            continue
                        kk = chain[keep[i]]
                        q = (base + i, base + i + 1, base + m + i + 1, base + m + i)
                        if flip != jamb:
                            q = (q[1], q[0], q[3], q[2])
                        Tn += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
                        col = corner[ef[kk]].mean(0)
                        C += [np.stack([col] * 3)] * 2
                        par += [ef[kk], ef[kk]]
                        pan += [0 if jamb else g["id"]] * 2
            if plate is not None:
                tris = _plate(plate_at, belt)
                if len(tris):
                    # (in the card's own trim where it has some, facing the cabin, the door's)
                    own = lining & (part == TRIM)
                    src = own if own.any() else lining
                    k0 = int(np.nonzero(src)[0][0])
                    col = (corner[src].mean(1) * area[src, None]).sum(0) / max(area[src].sum(), 1e-12)
                    for t in tris:
                        a, b, c = (np.array([x, y, side * plate]) for x, y in t)
                        if np.cross(b - a, c - a)[2] * side > 0:
                            b, c = c, b
                        base = n0 + len(P)
                        P += [a, b, c]
                        N += [np.array([0.0, 0.0, -float(side)])] * 3
                        Tn.append((base, base + 1, base + 2))
                        C.append(np.stack([col] * 3))
                        par.append(k0)
                        pan.append(g["id"])
    if not P:
        return pos, nrm, tri, corner, prim, part, ids, wheel, pid, 0
    par = np.array(par)
    pos2 = np.concatenate([pos, np.array(P, pos.dtype)])
    nrm2 = np.concatenate([nrm, np.array(N, nrm.dtype)])
    tri2 = np.concatenate([tri, np.array(Tn, tri.dtype)])
    cor2 = np.concatenate([corner, np.array(C, corner.dtype)])
    part2 = np.concatenate([part, np.where(part[par] == GLASS, TRIM, part[par]).astype(part.dtype)])
    return (pos2, nrm2, tri2, cor2, np.concatenate([prim, prim[par]]), part2, np.concatenate([ids, ids[par]]),
            np.concatenate([wheel, np.zeros(len(P), wheel.dtype)]), np.concatenate([pid, np.array(pan, pid.dtype)]), len(Tn))


def _plate(skin: np.ndarray, belt: float) -> list:
    """what a door's skin covers seen from the side (its triangles' x and y, n x 3 x 2; the slits between them closed)
    below its window's foot `belt`, in triangles ((x, y) x 3 each); none where nothing of it is left"""
    from shapely import box, constrained_delaunay_triangles, union_all
    from shapely.geometry import Polygon
    try:
        g = union_all([Polygon(t) for t in skin if abs((t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])) > 1e-9])
        g = g.buffer(0.004, join_style="mitre").buffer(-0.004, join_style="mitre").simplify(0.002)
        if np.isfinite(belt):
            g = g.intersection(box(-99.0, -99.0, 99.0, belt))
        if g.is_empty or g.area < 0.02:
            return []
        out = []
        for t in constrained_delaunay_triangles(g).geoms:
            c = np.asarray(t.exterior.coords)[:3]
            if abs((c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[1, 1] - c[0, 1]) * (c[2, 0] - c[0, 0])) > 1e-8:
                out.append([tuple(p) for p in c])
        return out
    except Exception:                                                   # (a broken outline: no plate, the seal as it is)
        return []


def _seal_depths(O, lin, most: float, reach: float = 0.1, frame: float = 0.05) -> np.ndarray:
    """per point of a door's seam (`O`), how deep its seal goes: to the nearest of the door's own faces towards the
    cabin behind it (`lin`, points on them) within `reach` of it across the door, at most `most`; where none is, a
    window frame's thickness (round its glass the door is a frame). One depth all round, as deep as the lining is on
    the whole, made a fin 0.28 m wide round a coupé's window frame and a slab 0.55 m into the cabin under its sill"""
    oz, lz = np.abs(O[:, 2])[:, None], np.abs(lin[:, 2])[None, :]
    near = ((O[:, None, :2] - lin[None, :, :2]) ** 2).sum(2) < reach * reach
    best = np.where(near & (lz < oz - 0.015) & (lz > oz - most - 0.02), lz, -np.inf).max(1)
    if frame < 0:
        # (asked which points have that inside behind them: those with a depth, the others -1)
        return np.where(np.isfinite(best), oz[:, 0] - best, -1.0)
    return np.clip(np.where(np.isfinite(best), oz[:, 0] - best, min(frame, most)), 0.02, most)


#: steps up to a driver's door whose sill is higher than STEP_SILL off the ground (a truck's: the player climbs them,
#: wasm/accra-phys board.rs; a van's or a G-class's half a metre is stepped up at once), each no more than STEP_RISE
#: above the last; the ones added are STEP_LONG along the car, stand STEP_OUT out from its side and are STEP_THICK
#: thick, plain metal on brackets (m)
STEP_SILL, STEP_RISE, STEP_LONG, STEP_OUT, STEP_THICK = 0.6, 0.42, 0.40, 0.20, 0.04
STEP_GREY = (46, 47, 49)
STEP_DOOR = 1.45


def steps_under(regs: list[dict], pos, tri, part, wmeta) -> dict | None:
    """the steps up to the driver's door (its outline's, panels.json) where its sill is high: the model's own (faces
    turned up near its side under the door, as the Ural's) and as many added between them as keep each rise under
    STEP_RISE, under the door's back part clear of the front wheel's arch (just ahead of the arch where it is under the
    door's back, as on a cab-over truck); their tops (y), where along (x0, x1), how far out their outer edge (|z|), the
    sill, the body's side there, and which were added. None where the sill is low or there is no driver's door."""
    g = next((r for r in regs if r["id"] == 1 and r["side"] < 0 and len(r["poly"])), None)
    if g is None:
        return None
    poly = np.asarray(g["poly"])
    bx, fx, sill = float(poly[:, 0].min()), float(poly[:, 0].max()), float(poly[:, 1].min())
    if sill <= STEP_SILL:
        return None
    # (the body's side under the door: its lower skin, not a mirror standing out of it)
    lower = (pos[:, 0] > bx) & (pos[:, 0] < fx) & (pos[:, 1] > 0.15) & (pos[:, 1] < sill + 0.2) & (pos[:, 2] < 0)
    side = float(np.percentile(-pos[lower, 2], 98)) if lower.sum() > 8 else float(-pos[:, 2].min())
    cen, fn, area = _faces(pos, tri)
    up = (fn[:, 1] > 0.85) & (cen[:, 2] < -(side - 0.3)) & (cen[:, 0] > bx - 0.15) & (cen[:, 0] < fx + 0.05) & (cen[:, 1] > 0.15) & \
        (cen[:, 1] < sill - 0.12) & ~np.isin(part, (GLASS, RUBBER, MIRROR))
    # (not a wing over a wheel: no one stands on the arch)
    for ax in (wmeta or {}).get("axles", []):
        up &= np.abs(cen[:, 0] - ax) > wmeta["r"] + 0.06
    own = []
    for b in np.unique(np.round(cen[up, 1] / 0.05).astype(int)):
        s = up & (np.round(cen[:, 1] / 0.05).astype(int) == b)
        # (out to the skin: a floor or a sill's top inside is not a step)
        if area[s].sum() >= 0.02 and -cen[s, 2].min() > side - 0.12:
            own.append({"y": float(np.average(cen[s, 1], weights=area[s])), "x": [float(cen[s, 0].min()), float(cen[s, 0].max())],
                        "z": float(-cen[s, 2].min())})
    # where the added ones go: under the own ones, else the door's back part, clear of the front wheel's arch
    if own:
        x0, x1 = min(o["x"][0] for o in own), max(o["x"][1] for o in own)
        if x1 - x0 < 0.25:
            x0, x1 = 0.5 * (x0 + x1) - 0.15, 0.5 * (x0 + x1) + 0.15
    else:
        x0, x1 = bx + 0.08, min(bx + 0.08 + STEP_LONG, fx - 0.1)
        for ax in (wmeta or {}).get("axles", []):
            a0, a1 = ax - wmeta["r"] - 0.08, ax + wmeta["r"] + 0.08
            if a0 < x1 and a1 > x0:
                x0, x1 = a1, min(a1 + STEP_LONG, fx - 0.08)
                # (no room ahead of it: behind it, at the cab's back corner)
                if x1 - x0 < 0.15:
                    x0, x1 = a0 - STEP_LONG, a0
        if x1 - x0 < 0.15:
            return None
    levels, added = [0.0] + sorted(o["y"] for o in own) + [sill], []
    ys = []
    for lo, hi in zip(levels[:-1], levels[1:]):
        k = int(np.ceil((hi - lo) / STEP_RISE - 1e-6)) - 1
        for j in range(1, k + 1):
            ys.append(lo + (hi - lo) * j / (k + 1)); added.append(True)
        if hi < sill:
            ys.append(hi); added.append(False)
    out = side + STEP_OUT - 0.02 if any(added) else max(o["z"] for o in own)
    return {"y": [round(y, 3) for y in ys], "x": [round(x0, 3), round(x1, 3)], "z": round(out, 3), "sill": round(sill, 3), "back": round(bx, 3),
            "side": round(side, 3), "added": added}


def step_mesh(st: dict, sill_body: float | None = None):
    """the added steps of `st` (steps_under) on both sides: each a tread, with a bracket at either end from the lowest
    tread's foot up to the sill; positions, normals, triangles (boxes, flat shaded)"""
    boxes = []
    x0, x1, zi, zo = st["x"][0], st["x"][1], st["side"] - 0.03, st["z"]
    for y, new in zip(st["y"], st["added"]):
        if new:
            boxes.append((x0, x1, y - STEP_THICK, y, zi, zo))
    if not boxes:
        return None
    lo = min(b[2] for b in boxes)
    top = st["sill"] if sill_body is None else sill_body
    for xa in (x0, x1 - 0.025):
        boxes.append((xa, xa + 0.025, lo, top, zi, zo))
    P, N, T = [], [], []
    for sgn in (-1.0, 1.0):
        for (a0, a1, b0, b1, c0, c1) in boxes:
            for axis in range(3):
                for hi_side in (0, 1):
                    n = np.zeros(3); n[axis] = 1.0 if hi_side else -1.0
                    r = [(a0, a1), (b0, b1), (c0, c1)]
                    u, v = [k for k in range(3) if k != axis]
                    q = []
                    for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0.0, 0.0, 0.0]
                        p[axis] = r[axis][hi_side]; p[u] = r[u][du]; p[v] = r[v][dv]
                        q.append(p)
                    q = np.array(q)
                    q[:, 2] *= sgn
                    nn = n.copy(); nn[2] *= sgn
                    base = len(P)
                    P += list(q); N += [nn] * 4
                    # (wound so the face's normal is its outside)
                    t = [[0, 1, 2], [0, 2, 3]]
                    e = np.cross(q[1] - q[0], q[2] - q[0])
                    if np.dot(e, nn) < 0:
                        t = [[0, 2, 1], [0, 3, 2]]
                    T += [[base + i for i in tt] for tt in t]
    return np.array(P, np.float32), np.array(N, np.float32), np.array(T, np.int64)


def hinges(regs: list[dict], vpos, vpart, vpan) -> list[list[float]] | None:
    """the table the game turns the panels by: per slot (id's order 1 2 3 5 6 7, then left, right) [kind, pivot x y z,
    full angle (rad, its sign the way out), axis x y z, the door's belt (its window closes down onto it; -1 none), slide
    x, z]: a door about its front edge upright, a van's side door slid out and back, barn doors about their outer edges
    (one back door about the side it is hung on: left, right), a bonnet about its rear edge, a boot lid about its front edge, a tailgate about its top (a pickup's about its foot),
    a bumper's half dropped about its middle"""
    if not regs:
        return None
    slots = [[0.0] * 11 for _ in range(12)]
    order = [1, 2, 3, 5, 6, 7]
    for g in regs:
        # (a bonnet or a boot lid turns as one: the same hinge in both its halves' slots)
        whole = g["id"] in (3, 5) and g["hinge"] != "outer"
        for side in ((g["side"],) if g["side"] else (-1, 1)):
            sel = (vpan == g["id"]) & (whole | ((vpos[:, 2] * side) > 0))
            if sel.sum() < 3:
                continue
            p = vpos[sel].astype(np.float64)
            glass = sel & ((vpart & 31) == GLASS)
            lo, hi = p.min(0), p.max(0)
            k = order.index(g["id"]) * 2 + (0 if side < 0 else 1)
            h = g["hinge"]
            kind, piv, ang, axis, belt, slide = SWING, [0.0, 0.0, 0.0], 0.0, [0.0, 1.0, 0.0], -1.0, [0.0, 0.0]
            if glass.sum() >= 3:
                belt = float(vpos[glass, 1].min())
            if h == "front":
                if g["id"] <= 2:
                    # a door: about the upright at its front edge, on its outside; the rear edge out
                    # (its skin there, not a mirror standing out of it)
                    near = p[:, 0] > hi[0] - 0.12
                    piv, ang = [hi[0], 0.0, side * float(np.percentile(np.abs(p[near, 2]), 75))], side * 1.15
                else:
                    # a boot lid: about its front edge, at its top; the tail up
                    near = p[:, 0] > hi[0] - 0.1
                    piv, ang, axis = [hi[0], float(p[near, 1].max()), 0.0], -1.1, [0.0, 0.0, 1.0]
            elif h == "slide":
                kind, slide = SLIDE, [-(hi[0] - lo[0]) - 0.04, side * 0.07]
                piv, ang = [hi[0], 0.0, side * float(np.abs(p[:, 2]).max())], 1.0
            elif h == "outer":
                # barn doors: about the outer edge at the back; the inner edge out and round
                piv, ang = [lo[0], 0.0, side * float(np.abs(p[:, 2]).max())], side * 1.75
            elif h in ("left", "right"):
                # one door across the back hinged at a side (a G-class's)
                hs = -1 if h == "left" else 1
                piv, ang = [lo[0], 0.0, hs * float(np.abs(p[:, 2]).max())], hs * 1.7
            elif h == "rear":
                near = p[:, 0] < lo[0] + 0.1
                piv, ang, axis = [lo[0], float(p[near, 1].max()), 0.0], 0.85, [0.0, 0.0, 1.0]
            elif h == "top":
                piv, ang, axis = [hi[0], hi[1], 0.0], -1.3, [0.0, 0.0, 1.0]
            elif h == "bottom":
                # a pickup's tailgate: about its foot, dropped back flat
                piv, ang, axis = [hi[0], lo[1], 0.0], 1.55, [0.0, 0.0, 1.0]
            elif h == "droop":
                kind, piv, ang, axis = DROOP, [0.5 * (lo[0] + hi[0]), hi[1], 0.0], side * 0.4, [1.0, 0.0, 0.0]
            if "deg" in g:
                # (its own angle where the usual is wrong for it: a rubbish truck's hopper)
                ang = math.copysign(math.radians(g["deg"]), ang)
            if "at" in g:
                # (where the editor put it: a sided panel's the same distance out on each side)
                piv = [g["at"][0], g["at"][1], g["at"][2] if whole else side * abs(g["at"][2])]
            slots[k] = [float(kind), *[round(float(v), 4) for v in piv], round(float(ang), 4), *axis, round(belt, 4), round(slide[0], 4), round(slide[1], 4)]
    return slots


#: The steering wheel's vertices turn with the steering (src/npc/materials.ts): marked as the fourth axle's wheel
#: (find_wheels' 4, which no model has: one with four axles would keep its steering wheel still)
WHEEL_TURNS = 4
#: a steering wheel's rim: its size (m), how near a corner lies to the circle to be on it (m, across and along its
#: axis), how much of the way round they reach, and how far behind and in front of the rim the hub and spokes that turn
#: with it go. Its face leans back no more than a bus's (46 degrees from upright); a car's 15 to 25.
RIM_R = (0.15, 0.28)
RIM_ON = (0.03, 0.025)
RIM_COVER = 0.6
RIM_SLAB = 0.04
#: where a door's handle is guessed where the model has none: in from its back edge and below its window's foot (m);
#: the inside one along the door from its back edge (its share of the length) and below the foot; a handle stands out
#: of the skin by at least HANDLE_OUT (m)
HANDLE_IN, HANDLE_DOWN = 0.10, 0.12
GRIP_ALONG, GRIP_DOWN = 0.42, 0.20
HANDLE_OUT = 0.006


def _rim(P: np.ndarray, rng, seat: np.ndarray) -> tuple | None:
    """the circle most of corners `P` lie on, facing back at the seat (a steering wheel's rim: ahead of the hips, above
    them, in line with them): (score, centre, axis, radius, on it) or None; RANSAC over circles through three corners, the
    score the corners on it times how far round they go"""
    best = None
    for _ in range(400):
        a, b, c = P[rng.choice(len(P), 3, replace=False)]
        u, v = b - a, c - a
        w = np.cross(u, v)
        if np.linalg.norm(w) < 1e-6:
            continue
        n = w / np.linalg.norm(w)
        # (its face looks back at the driver and up, as a column from the dash holds it)
        n = n if n[0] < 0 else -n
        if n[0] > -0.35 or n[1] < -0.05 or n[1] > 0.72 or abs(n[2]) > 0.25:
            continue
        ctr = a + (np.dot(v, v) * np.cross(w, u) + np.dot(u, u) * np.cross(v, w)) / (2 * np.dot(w, w))
        r = float(np.linalg.norm(a - ctr))
        d = ctr - seat
        if not RIM_R[0] < r < RIM_R[1] or not (-0.1 < d[0] < 0.6 and 0.0 < d[1] < 0.65 and abs(d[2]) < 0.25):
            continue
        q = P - ctr
        h = q @ n
        rr = np.linalg.norm(q - np.outer(h, n), axis=1)
        on = (np.abs(h) < RIM_ON[1]) & (np.abs(rr - r) < RIM_ON[0])
        if on.sum() < 8:
            continue
        e1 = u / np.linalg.norm(u)
        ang = np.arctan2(q[on] @ np.cross(n, e1), q[on] @ e1)
        cover = len(np.unique(np.floor((ang + np.pi) / (np.pi / 8)))) / 16
        # (a rim before a hub inside it: the larger of two rings on the same wheel)
        score = on.sum() * cover * min(1.0, r / 0.17) ** 2
        if cover >= RIM_COVER and (best is None or score > best[0]):
            best = (score, ctr, n, r, on)
    return best


def _pieces(pos, tri) -> np.ndarray:
    """per triangle the piece it is in: joined by corners at the same place (to 1 mm)"""
    _, wid = np.unique(np.round(pos / 0.001).astype(np.int64), axis=0, return_inverse=True)
    t = wid.reshape(-1)[tri]
    par = np.arange(t.max() + 1)

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for a, b, c in t:
        ra = find(a)
        par[find(b)] = ra
        par[find(c)] = ra
    return np.array([find(a) for a in t[:, 0]])


def grips(cid: str, vpos, vnrm, vtri, vpart, vpan, vwheel, regs, cab) -> tuple[dict, np.ndarray | None]:
    """Where the hands go (Kobina, 31 Oct 2026: "car designations like the doors, trunk etc for door handle(s) position,
    steering wheel position. door inner handle help to close it"): the steering wheel (its rim's centre, the way its
    face looks (back at the driver), its radius) and each door's handles (outside and inside, the door shut): as the
    editor placed them (`<id>:i`), else found. A wheel: the rim, a circle most of the corners of a piece ahead of the
    driver's seat lie on, round and of a wheel's size; a handle: what stands out of the door's skin below its window's
    back corner, else a place there on the skin; inside, the door's card where an armrest is. And the vertices that
    turn with the wheel (its rim, spokes and hub: of the pieces its rim is in, those in its slab) or None.
    The driver's seat goes across to the wheel's middle (the seat was a guess from the glass, 6 to 12 cm inboard)."""
    own = {}
    raw = edits().get(cid, {}).get("i")
    if raw:
        try:
            own = json.loads(raw) if isinstance(raw, str) else dict(raw)
        except ValueError:
            own = {}
    out: dict = {}
    turns = None
    rng = np.random.default_rng(7)
    vt = vtri.reshape(-1, 3)
    tpart = vpart[vt[:, 0]] & 31
    if cab:
        seat = np.array(cab["seat"], np.float64)
        cen = vpos[vt].mean(1) - seat
        box = (cen[:, 0] > -0.15) & (cen[:, 0] < 0.85) & (cen[:, 1] > -0.15) & (cen[:, 1] < 0.7) & (np.abs(cen[:, 2]) < 0.45) \
            & ~np.isin(tpart, (GLASS, MIRROR)) & (vwheel[vt[:, 0]] == 0) & (vpan[vt[:, 0]] == 0)
        ring = None
        lab = _pieces(vpos, vt[box]) if box.sum() >= 12 else np.zeros(0, np.int64)
        if isinstance(own.get("wheel"), list) and len(own["wheel"]) == 7:
            w = np.array(own["wheel"], np.float64)
            ring = (w[:3], w[3:6] / max(np.linalg.norm(w[3:6]), 1e-9), float(w[6]))
        elif len(lab):
            best = None
            for l in np.unique(lab):
                k = lab == l
                if k.sum() < 12:
                    continue
                b = _rim(vpos[np.unique(vt[box][k])].astype(np.float64), rng, seat)
                if b and (best is None or b[0] > best[0]):
                    best = b
            if best:
                ring = (best[1], best[2], best[3])
        if ring is not None:
            c, n, r = ring
            if n @ np.array([-1.0, 0.4, 0.0]) < 0:
                n = -n
            out["wheel"] = [round(float(x), 4) for x in (*c, *n, r)]
            cab["seat"][2] = round(float(c[2]), 4)
            # (what turns with it: the pieces its rim is in, within its slab and its radius)
            if len(lab):
                q = vpos.astype(np.float64) - c
                h = q @ n
                rr = np.linalg.norm(q - np.outer(h, n), axis=1)
                near_rim = (np.abs(h) < RIM_ON[1]) & (np.abs(rr - r) < RIM_ON[0])
                bt = vt[box]
                keep = np.zeros(len(vpos), bool)
                for l in np.unique(lab):
                    vs = np.unique(bt[lab == l])
                    if near_rim[vs].sum() >= 6:
                        keep[vs] = True
                turns = keep & (np.abs(h) < RIM_SLAB) & (rr < r + 0.04)
                if not turns.any():
                    turns = None
    # each door's handles (the slots of hinges: 0 front left, 1 front right, 2 rear left, 3 rear right)
    doors = []
    for k in range(4):
        pid, side = (1 if k < 2 else 2), (-1 if k % 2 == 0 else 1)
        g = next((g for g in regs or [] if g["id"] == pid and g["hinge"] == "front" and (g["side"] in (0, side))), None)
        sel = (vpan == pid) & (vpos[:, 2] * side > 0)
        if g is None or sel.sum() < 6:
            doors.append([])
            continue
        p = vpos[sel].astype(np.float64)
        nz = vnrm[sel, 2] * side
        glass = sel & ((vpart & 31) == GLASS)
        belt = float(vpos[glass, 1].min()) if glass.sum() >= 3 else float(np.percentile(p[:, 1], 70))
        # (its edges by most of it: a stray triangle given to the door is not its edge)
        back, front = float(np.percentile(p[:, 0], 2)), float(np.percentile(p[:, 0], 98))
        az = np.abs(p[:, 2])
        # outside: what stands out of the skin below the window's back corner, else the skin there
        reg = (p[:, 0] > back + 0.02) & (p[:, 0] < back + 0.45) & (p[:, 1] > belt - 0.32) & (p[:, 1] < belt - 0.02) & (nz > -0.2)
        hx, hy = back + HANDLE_IN, belt - HANDLE_DOWN
        hz = float(np.percentile(az[reg], 70)) if reg.sum() >= 4 else float(np.percentile(az, 90))
        if reg.sum() >= 8:
            skin = float(np.percentile(az[reg], 60))
            bump = reg & (az > skin + HANDLE_OUT)
            if 3 <= bump.sum() and np.ptp(p[bump, 0]) < 0.35 and np.ptp(p[bump, 1]) < 0.12:
                hx, hy, hz = float(p[bump, 0].mean()), float(p[bump, 1].mean()), float(az[bump].max())
        # inside: the card's inmost face where an armrest or a pull is, along the door and below the window
        ix, iy = back + (front - back) * GRIP_ALONG, belt - GRIP_DOWN
        inner = (nz < -0.5) & (p[:, 0] > back + 0.1) & (p[:, 0] < front - 0.1) & (p[:, 1] > belt - 0.4) & (p[:, 1] < belt - 0.02)
        iz = float(np.percentile(az[inner], 15)) if inner.sum() >= 4 else hz - 0.08
        hand = [hx, hy, side * hz, ix, iy, side * iz]
        for j, key in ((0, f"{k}o"), (3, f"{k}i")):
            if isinstance(own.get(key), list) and len(own[key]) == 3:
                hand[j:j + 3] = own[key]
        doors.append([round(float(x), 4) for x in hand])
    if any(doors):
        out["doors"] = doors
    if out:
        w = out.get("wheel")
        print(f"  {cid}: grips: wheel {w if w else 'not found'}{f', {int(turns.sum())} vertices turn' if turns is not None else ''}; "
              f"handles {[d[:3] for d in doors if d]}")
    return out, turns


def find_wheels(pos, tri, comp):
    """per vertex: 0, or the axle it turns with (1 the front, 2 the rear, 3 and 4 the axles between, as a truck's
    tandem); and the json's wheel record (axles: the front, the rearmost, then the ones between, front to back, so what
    reads the first two as the front and the rear axle has the wheelbase)"""
    nc = comp.max() + 1
    lo = np.full((nc, 3), np.inf); hi = np.full((nc, 3), -np.inf)
    np.minimum.at(lo, comp, pos); np.maximum.at(hi, comp, pos)
    ext = hi - lo
    # a tyre: on the ground, round from the side (as long as tall), 0.45 to 1.25 m across (a lorry's)
    tyre = (lo[:, 1] < 0.04) & (ext[:, 1] > 0.42) & (ext[:, 1] < 1.3) & (np.abs(ext[:, 0] - ext[:, 1]) < 0.12 * ext[:, 1]) & (ext[:, 2] < 0.45)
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
    if not 2 <= len(groups) <= 4:
        return np.zeros(len(pos), np.uint8), None
    groups = [groups[0], groups[-1], *groups[1:-1]]
    axles = [float(np.mean(0.5 * (lo[g, 0] + hi[g, 0]))) for g in groups]
    # (the radius is the height of the centre the wheels turn about: each axle's largest tyre's, since a rim's or a
    # sidewall's ring may be round and on the ground too, and a smaller one averaged in sets the centre low and the wheel
    # wobbles)
    r = float(np.mean([0.5 * (lo[t, 1] + hi[t, 1]) for t in (g[int(np.argmax(ext[g, 1]))] for g in groups)]))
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


#: a taxi's wings: the paint below the belt line beyond this share of the car's length either side of its middle
WING_X = 0.27


def _wing_zone(pos, nrm, tri, cab, lines=None):
    """per triangle, whether it is where a taxi's wings are: below the belt line, towards either end, facing sideways
    (the bonnet's and the boot's tops stay the car's colour, as a taxi's do); and those lines (x at the rear, x at the
    front, the belt's y). Facing by its corners' normals, the surface as it is shaded: a low-poly wing's folds have
    thin triangles facing up across it (the Focus's crossed its wings with stripes of paint)"""
    cen = _faces(pos, tri)[0]
    up = nrm[tri][:, :, 1].mean(1)
    if lines is None:
        lo, hi = pos.min(0), pos.max(0)
        L, H = hi[0] - lo[0], float(np.percentile(pos[:, 1], 99.7))
        xm = 0.5 * (lo[0] + hi[0])
        lines = (float(xm - WING_X * L), float(xm + WING_X * L), float((cab["box"][4] if cab else 0.55 * H) - 0.02))
    x0, x1, yb = lines
    return (cen[:, 1] < yb) & ((cen[:, 0] < x0) | (cen[:, 0] > x1)) & (up < 0.55), lines


def cut_wings(pos, nrm, tri, corner, prim, part, ids, wheel, cab):
    """a taxi's wings with straight edges (Kobina, 30 Oct 2026, made the Golf, the Focus and the Mini the taxis; their
    wings were whole triangles, the Golf's rear one a ragged patch): the paint's triangles across a wing's edges (a line
    across the car towards either end, and the belt line) split along them, each piece then a wing or paint by where it
    is. A triangle the editor made a wing elsewhere stays one. The mesh, and per triangle its prim, part and id"""
    zone, (x0, x1, yb) = _wing_zone(pos, nrm, tri, cab)
    # (the triangles whose part is the rule's: paint, and wings where the rule puts them)
    ruled = (part == PAINT) | ((part == WINGS) & zone)
    parent = np.arange(len(tri))
    big = 9.0
    for n, d, lo, hi in ((np.array([1.0, 0.0, 0.0]), x0, np.array([-big, -big, -big]), np.array([big, yb + 0.05, big])),
                         (np.array([1.0, 0.0, 0.0]), x1, np.array([-big, -big, -big]), np.array([big, yb + 0.05, big])),
                         (np.array([0.0, 1.0, 0.0]), yb, np.array([-big, -big, -big]), np.array([x0 + 0.05, big, big])),
                         (np.array([0.0, 1.0, 0.0]), yb, np.array([x1 - 0.05, -big, -big]), np.array([big, big, big]))):
        ok = ruled[parent] & (wheel[tri].max(1) == 0) & (nrm[tri][:, :, 1].mean(1) < 0.55)
        pos, nrm, tri, corner, par = _cut(pos, nrm, tri, corner, n, d, lo, hi, ok)
        parent = parent[par]
        wheel = np.concatenate([wheel, np.zeros(len(pos) - len(wheel), wheel.dtype)])
    part = part[parent].copy()
    r = ruled[parent]
    part[r] = np.where(_wing_zone(pos, nrm, tri, cab, (x0, x1, yb))[0][r], WINGS, PAINT)
    return pos, nrm, tri, corner, prim[parent], part, ids[parent], wheel


#: a cabin's colour (linear) where a car has no trim of its own to take it from: the converted cars' dark grey
CABIN_GREY = 0.015


def classify(cid: str, pos, tri, corner, prim, prims, wheel, wmeta, ids=None, n_src=None, n_ids=None, nrm=None) -> tuple[np.ndarray, dict]:
    """per triangle: its part; and the cabin's box and seat (a cabin made of the paint's material given a trim's colour
    in `corner`, in place)"""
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
        # (a motorbike's small wheels have deep tyres: a scooter's ten-inch rim is half the wheel; its tyre is the dark of it)
        if hi[2] - lo[2] < 1.0:
            part[wt & (rad > 0.45 * wmeta["r"]) & (lum < 0.06)] = RUBBER
    see = ((alpha < 0.72) | tag("glass", "window", "windshield", "windscreen", "vidro")) & ~wt
    if OVERRIDES.get(cid, {}).get("glass"):
        see |= tag(*OVERRIDES[cid]["glass"]) & ~wt
    # (a lamp by its material's name only where the material is small: the 2016 Civic's whole body is "revlights1")
    small = (np.bincount(prim, weights=area, minlength=len(prims)) < 0.8)[prim]
    lampish = tag("light", "lamp", "lens", "led_", "signal", "brk", "revl", "indicator", "blinker") & ~wt & small
    ends = (cen[:, 0] > hi[0] - 0.75) | (cen[:, 0] < lo[0] + 0.75)
    red = (rgb[:, 0] > 0.08) & (rgb[:, 0] > 3.0 * rgb[:, 1]) & (rgb[:, 0] > 3.0 * rgb[:, 2])
    low = cen[:, 1] < 0.62 * H
    # (a motorbike's lamps stand high on it: its headlamp is at the bars)
    if hi[2] - lo[2] < 1.0:
        low[:] = True
    # (what is see-through is a lens only below the side windows' foot and in a piece of its own the size of a lamp's: a
    # van's rear door windows are low for its height, and a lorry's windscreen comes down below its side windows)
    sg = see & (np.abs(fn[:, 2]) > 0.6) & ~ends
    under = cen[:, 1] < (float(np.percentile(pos[np.unique(tri[sg])][:, 1], 4)) if sg.sum() > 4 else np.inf)
    pc = _components(len(pos), tri)[tri[:, 0]]
    piece = np.bincount(pc, weights=np.where(see, area, 0.0))[pc]
    # glass above the lamps; a lens at the ends of the car, low (red at the back is a tail lamp whatever it is made of)
    lens = ((see & under & (piece < 0.3)) | lampish) & ends & low
    part[see & ~lens] = GLASS
    part[lens & (cen[:, 0] > 0) & ~red] = HEAD
    # (not on a car that keeps its livery: a fire engine's red, an ambulance's stripe, is its body, and its lamps are
    # named so)
    livery = not OVERRIDES.get(cid, {}).get("paint", True)
    part[(lens | (red & ends & low & ~wt & (not livery))) & (cen[:, 0] < 0)] = TAIL
    # (a red lens at the front is no tail lamp: a lorry's small reddish lamps there are its indicators; and the lamps named
    # as signals are indicators wherever they are (the capture packs' signal_lamp batches): amber, blinking with the
    # steering)
    part[lens & (cen[:, 0] > 0) & red] = TURN
    part[tag("signal", "indicator", "blinker", "turn_") & ~wt & small & ends] = TURN
    # paint: the material covering most of the doors, and any named as paint
    # (facing out: a panel's inner skin, often a dark material of its own, faces in)
    door = (fn[:, 2] * np.sign(cen[:, 2]) > 0.75) & (cen[:, 1] > 0.3 * H) & (cen[:, 1] < 0.55 * H) & (np.abs(cen[:, 0]) < 0.22 * L) & (part == DEFAULT)
    ov = OVERRIDES.get(cid, {})
    # (the outer skin only: within 12 cm of the flank, the body's widest at door height; the inner panels, whatever way
    # their faces point, lie further in)
    band = (pos[:, 1] > 0.3 * H) & (pos[:, 1] < 0.55 * H)
    flank = float(np.percentile(np.abs(pos[band, 2]), 98)) if band.any() else 0.85 * hi[2]
    door &= np.abs(cen[:, 2]) > flank - 0.12
    paint_prims: set[int] = set()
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
    # (a police vehicle's light bar of its own: its red and blue lenses flash, tools/npc/police.py)
    if police.of(cid):
        n = police.sirens(pos, tri, part, names[prim], rgb, H)
        if n:
            print(f"  {cid}: {n} triangles of its light bar's lenses")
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
        # (and a face turned to the cabin, short of the flank: a door's inside, which the box's side (from the windows,
        # which lean in) ran through, so a Range Rover's door card was paint and cabin by turns, a zigzag when it opened)
        towards = (fn[:, 2] * np.sign(cen[:, 2]) < -0.5) & (np.abs(cen[:, 2]) < flank - 0.04)
        inside = (cen[:, 0] < cowl - 0.02) & (cen[:, 0] > deck + 0.04) & (cen[:, 1] > floor) & (cen[:, 1] < roof) & ((np.abs(cen[:, 2]) < w - 0.02) | towards)
        k = inside & ~np.isin(part, (GLASS, MIRROR)) & ~wt
        # (but not the outside's: the box's corners took in a boxy car's pillars beside its rear screen, which then drew in
        # the trim's colour, black triangles on a white G63 (Kobina, 7 Nov 2026). A face near the box's walls turned away
        # from its middle that the outside shows (_seen_outside: a ray from it leaves the car unhindered) is the body's)
        mid = np.array([(cowl + deck) / 2, (floor + roof) / 2, 0.0])
        wall = np.minimum(np.minimum(cen[:, 0] - deck, cowl - cen[:, 0]), np.minimum(w - np.abs(cen[:, 2]), roof - cen[:, 1]))
        cand = np.nonzero(k & (((cen - mid) * fn).sum(1) > 0) & (wall < 0.15) & (area > 0))[0]
        if len(cand):
            out = cand[_seen_outside(pos, tri, cen, fn, cand)]
            k[out] = False
            if len(out):
                print(f"  {cid}: {len(out)} triangles in the cabin's box the outside shows ({area[out].sum():.2f} m2) left the body's")
        part[k] = TRIM
    # a taxi's wings: the paint of the four corners below the belt line, by triangle (a vertex between two colours would
    # blend them across the panel; cut_wings splits the triangles across their edges first)
    if nrm is not None:
        part[(part == PAINT) & _wing_zone(pos, nrm, tri, cab)[0]] = WINGS
    if ed is not None:
        # (paint set in the editor too, over the cabin's trim: Kobina, 7 Nov 2026, "I should be able to fix these manually
        # and the packer has to follow what I have done"; where a taxi's wings are, they stay its wings)
        k = (ed != 255) & ~((ed == PAINT) & (part == WINGS))
        part[k] = ed[k]
    # (a cabin made of the paint's material, as the Range Rover's, the G-Class's and the Mini's whole insides are: the
    # paint's white stands for the body's colour, which the cabin does not take, so it drew white; it is the car's own
    # trim's colour instead, or a dark grey. In `corner`, in place)
    own = (part == TRIM) & np.isin(prim, list(paint_prims))
    if own.any():
        other = (part == TRIM) & ~np.isin(prim, list(paint_prims))
        c = (col[other, :3] * area[other, None]).sum(0) / area[other].sum() if area[other].sum() > 0.3 else np.full(3, CABIN_GREY, np.float32)
        corner[own, :, :3] = c.astype(corner.dtype)
        print(f"  {cid}: its cabin of the paint's material ({area[own].sum():.1f} m2) in its trim's colour")
    # (a part the editor set takes its usual colour, as the editor shows it (Kobina, 7 Nov 2026: "yes set it"); paint and
    # police paint take theirs later, white and the livery)
    if ed is not None:
        for p, rgb in PART_COLOURS.items():
            k = (ed == p) & (part == p)
            if k.any():
                corner[k, :, :3] = _lin(np.asarray(rgb, np.float64) / 255.0).astype(corner.dtype)
    return part, cab


def _split(pos, nrm, tri, part, corner, mat=None, wh=None, pan=None):
    """vertices of their own for each part (and material, wheel the editor gave and panel: `mat`, `wh`, `pan`, per
    triangle) they are in, each with the mean colour of its corners in that part; then each vertex's material, wheel
    and panel"""
    m = np.zeros(len(tri), np.int64) if mat is None else mat.astype(np.int64)
    w8 = np.zeros(len(tri), np.int64) if wh is None else wh.astype(np.int64)
    p8 = np.zeros(len(tri), np.int64) if pan is None else pan.astype(np.int64)
    key = (((tri.astype(np.int64) * 32 + part[:, None]) * 8 + p8[:, None]) * 16 + m[:, None]) * 8 + w8[:, None]
    uniq, inv = np.unique(key.reshape(-1), return_inverse=True)
    v = uniq // 32768
    vp = ((uniq // 1024) % 32).astype(np.uint8)
    c = np.zeros((len(uniq), 4))
    w = np.zeros(len(uniq))
    np.add.at(c, inv, corner.reshape(-1, 4))
    np.add.at(w, inv, 1.0)
    return pos[v], nrm[v], inv.reshape(-1, 3), vp, c / w[:, None], v, ((uniq // 8) % 16).astype(np.uint8), (uniq % 8).astype(np.uint8), \
        ((uniq // 128) % 8).astype(np.uint8)


#: how far a surface of the middle level may stand from the near level's (m): about a pixel of 1080p at the near
#: range's end on High (42 m, the game's 62 degrees), a third of one at Ultra's (65 m)
MID_ERR = 0.05
#: the cabin's parts (src/npc/assets.ts CABIN_PARTS: TRIM, then tools/npc/cabin.py's seats, dash and wheel)
CABIN = (TRIM, 11, 12)


def middle_level(pos, nrm, col, part, wheel, tri, err: float = MID_ERR):
    """a middle level made of the near one (Kobina, 30 Oct 2026: "the swap should be imperceptible"; the converted LOD2
    it was had a shape and colours of its own: a Sprinter's windows white, a Focus without its lamps, a Mini without its
    stripes): its triangles reduced by meshoptimizer (tools/npc/midlod.mjs) until a surface would move more than MID_ERR,
    every vertex where two parts meet held (`err`: another bound, the bicycles' 1 cm: tools/npc/bikes.py). The vertices
    kept (indices into the near level's) and the triangles over them"""
    import subprocess
    import tempfile
    n, t = len(pos), np.ascontiguousarray(tri, np.uint32).reshape(-1)
    key = (part.astype(np.uint16) + 32 * wheel.astype(np.uint16)).astype(np.uint8)
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "near.bin", Path(tmp) / "mid.bin"
        head = np.array([n, len(t)], np.uint32).tobytes() + pos.astype("<f4").tobytes() + nrm.astype("<f4").tobytes() \
            + np.ascontiguousarray(col[:, :3], np.uint8).tobytes() + key.tobytes()
        src.write_bytes(head + bytes((4 - len(head) % 4) % 4) + t.astype("<u4").tobytes())
        subprocess.run(["node", str(ROOT / "tools" / "npc" / "midlod.mjs"), str(src), str(dst), str(err)], check=True, cwd=ROOT)
        kept = np.frombuffer(dst.read_bytes(), "<u4").astype(np.int64)
    keep_v, inv = np.unique(kept, return_inverse=True)
    return keep_v, inv.reshape(-1, 3)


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
    part_t, cab = classify(cid, pos, tri, corner, prim, prims, wheel, wmeta, ids, n_src, n_ids, nrm)
    if cab is None:
        print(f"  {cid}: its glass does not bound a cabin; no cabin light, no driver")
    # (a car that may be a taxi: its wings cut straight, not in the editor's own copy, whose triangles are the source's)
    if geo and rec.get("role") in ("sedan", "hatch") and (part_t == WINGS).any():
        n0 = len(tri)
        pos, nrm, tri, corner, prim, part_t, ids, wheel = cut_wings(pos, nrm, tri, corner, prim, part_t, ids, wheel, cab)
        print(f"  {cid}: its wings cut straight, {len(tri) - n0} triangles added")
    # (its doors, bonnet, boot and bumpers cut free: not in the editor's own copy, whose triangles are the source's)
    pan, regs, seals = None, [], 0
    if geo:
        n0 = len(tri)
        marks = edited_panels(cid, ids, n_src, n_ids)
        pos, nrm, tri, corner, prim, part_t, ids, wheel, pan, regs, seals = cut_panels(cid, pos, nrm, tri, corner, prim, part_t, ids, wheel, marks)
        if marks is not None:
            print(f"  {cid}: panels marked in the editor on {int((marks != 255).sum())} triangles, over the outlines' cut")
        if regs:
            print(f"  {cid}: panels (triangles, added by its cut) {', '.join('%s %d %d' % (g['name'], g['tris'], g.get('added', 0)) for g in regs)}; the cuts added "
                  f"{len(tri) - n0} triangles")
    elif not base_cut_off(cid):
        # (the editor's own copy: the outlines' guess on whole triangles, uncut, which it shows and the marks go over)
        pan, regs = cut_panels(cid, pos, nrm, tri, corner, prim, part_t, ids, wheel, cut=False)[8:10]
        pan = pan if regs else None
    # (the materials the editor gave its surfaces: each triangle's slot)
    mat_t = edited_mats(cid, ids, n_src, n_ids) if geo else None
    wh_t = edited_wheels(cid, ids, n_src, n_ids) if geo else None
    if wh_t is not None and wh_t.any():
        print(f"  {cid}: {int((wh_t > 0).sum())} triangles given to a wheel by the editor")
    return {"wheelt": wh_t,"pos": pos, "nrm": nrm, "tri": tri, "corner": corner, "prim": prim, "prims": prims, "wheel": wheel, "wmeta": wmeta,
            "part": part_t, "cab": cab, "place": place, "ids": ids, "n_src": n_src, "mat": mat_t, "pan": pan, "regs": regs, "seals": seals}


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


#: a tyre's round: segments about its axle (a 2.1 mm chord on a 0.34 m tyre, under a pixel at 4 m, with smooth normals)
TYRE_SIDES = 28


def round_tyres(pos, tri, wheel, wmeta, sides: int = TYRE_SIDES):
    """the model's own tyres (`tri`: their triangles) remade round: per axle and side a lathed tyre fitted to what it
    replaces (its outer and inner radius about the wheel's centre, its inner and outer face), the profile a bead, a
    bulging sidewall, rounded shoulders and a flat tread, with smooth normals; as (pos, nrm, part, axle per vertex,
    triangles, colour per vertex: a dark grey, the tread a little greyer than the sidewalls, as worn rubber is, so its
    grooves show), or None where a wheel's tyre cannot be measured"""
    V = np.unique(tri)
    P, N, Pt, A, T, C = [], [], [], [], [], []
    shade = [38, 40, 44, 50, 50, 44, 40, 38]
    for ai, xa in enumerate(wmeta["axles"]):
        for sg in (-1.0, 1.0):
            v = V[(wheel[V] == ai + 1) & (np.sign(pos[V, 2]) == sg)]
            if len(v) < 12:
                return None
            q = pos[v].astype(np.float64)
            rho = np.hypot(q[:, 0] - xa, q[:, 1] - wmeta["r"])
            a = np.abs(q[:, 2])
            ro, ri = float(np.percentile(rho, 99.5)), float(np.percentile(rho, 1))
            ai_, ao = float(np.percentile(a, 0.5)), float(np.percentile(a, 99.5))
            h, w = ro - ri, ao - ai_
            if h < 0.03 or w < 0.05:
                return None
            # (radius, across: from the inner face round the tread to the outer one, which meets the rim's lip)
            prof = [(ri + 0.04 * h, ai_ + 0.05 * w), (ri + 0.55 * h, ai_), (ro - 0.06 * h, ai_ + 0.08 * w), (ro, ai_ + 0.3 * w),
                    (ro, ao - 0.3 * w), (ro - 0.06 * h, ao - 0.08 * w), (ri + 0.5 * h, ao), (ri + 0.02 * h, ao - 0.06 * w)]
            pr = np.array(prof)
            mid = pr.mean(0)
            # (each profile point's normal: across the profile's tangent, away from the section's middle)
            tg = np.gradient(pr, axis=0)
            n2 = np.stack([tg[:, 1], -tg[:, 0]], 1)
            n2 *= np.where(((pr - mid) * n2).sum(1) < 0, -1.0, 1.0)[:, None]
            n2 /= np.linalg.norm(n2, axis=1, keepdims=True)
            base, m = len(P), len(prof)
            for k in range(sides):
                t = 2 * np.pi * k / sides
                c, s_ = np.cos(t), np.sin(t)
                for (rr, aa), (nr, na), g in zip(prof, n2, shade):
                    P.append((xa + rr * c, wmeta["r"] + rr * s_, sg * aa))
                    N.append((nr * c, nr * s_, sg * na))
                    Pt.append(RUBBER)
                    A.append(ai + 1)
                    C.append((g, g, g + 1))
            for k in range(sides):
                k2 = (k + 1) % sides
                for j in range(m - 1):
                    a0, b0, c0, d0 = base + k * m + j, base + k * m + j + 1, base + k2 * m + j + 1, base + k2 * m + j
                    T += [(a0, c0, b0), (a0, d0, c0)] if sg > 0 else [(a0, b0, c0), (a0, c0, d0)]
    return (np.array(P, np.float32), np.array(N, np.float32), np.array(Pt, np.uint8), np.array(A, np.uint8), np.array(T, np.int64),
            np.array(C, np.uint8))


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


def bike_tyres(pos, tri, wheel, wmeta, sides: int = TYRE_SIDES):
    """a motorbike's tyres made round (round_tyres is a car's: a tyre each side of the middle): per axle one lathed tyre
    across the bike's middle, fitted to the triangles it replaces (`tri`), as round_tyres returns them"""
    V = np.unique(tri)
    P, N, Pt, A, T, C = [], [], [], [], [], []
    shade = [38, 40, 44, 50, 50, 44, 40, 38]
    for ai, xa in enumerate(wmeta["axles"]):
        v = V[wheel[V] == ai + 1]
        if len(v) < 12:
            return None
        q = pos[v].astype(np.float64)
        rho = np.hypot(q[:, 0] - xa, q[:, 1] - wmeta["r"])
        zc = float(np.median(q[:, 2]))
        ro, ri = float(np.percentile(rho, 99.5)), float(np.percentile(rho, 1))
        hw = float(np.percentile(np.abs(q[:, 2] - zc), 99.5))
        h = ro - ri
        if h < 0.02 or hw < 0.02:
            return None
        prof = [(ri + 0.04 * h, -0.75 * hw), (ri + 0.55 * h, -hw), (ro - 0.1 * h, -0.85 * hw), (ro, -0.4 * hw),
                (ro, 0.4 * hw), (ro - 0.1 * h, 0.85 * hw), (ri + 0.55 * h, hw), (ri + 0.04 * h, 0.75 * hw)]
        pr = np.array(prof)
        mid = pr.mean(0)
        tg = np.gradient(pr, axis=0)
        n2 = np.stack([tg[:, 1], -tg[:, 0]], 1)
        n2 *= np.where(((pr - mid) * n2).sum(1) < 0, -1.0, 1.0)[:, None]
        n2 /= np.linalg.norm(n2, axis=1, keepdims=True)
        base, m = len(P), len(prof)
        for k in range(sides):
            t = 2 * np.pi * k / sides
            c, s_ = np.cos(t), np.sin(t)
            for (rr, aa), (nr, na), g in zip(prof, n2, shade):
                P.append((xa + rr * c, wmeta["r"] + rr * s_, zc + aa))
                N.append((nr * c, nr * s_, na))
                Pt.append(RUBBER)
                A.append(ai + 1)
                C.append((g, g, g + 1))
        for k in range(sides):
            k2 = (k + 1) % sides
            for j in range(m - 1):
                a0, b0, c0, d0 = base + k * m + j, base + k * m + j + 1, base + k2 * m + j + 1, base + k2 * m + j
                T += [(a0, c0, b0), (a0, d0, c0)]
    return (np.array(P, np.float32), np.array(N, np.float32), np.array(Pt, np.uint8), np.array(A, np.uint8), np.array(T, np.int64),
            np.array(C, np.uint8))


def moto_plate(vpos, vpart, A_MOTO):
    """a motorbike's plate, the okada's (two lines, blue: pack_models.py A_MOTO), under its tail lamp, facing back:
    (positions, normals, atlas coordinates, triangles), or None"""
    t = vpos[vpart == TAIL]
    if not len(t):
        return None
    x, y = float(t[:, 0].min()), float(t[:, 1].mean()) - 0.13
    w, h = 0.20, 0.15
    behind = (np.abs(vpos[:, 2]) < w / 2) & (np.abs(vpos[:, 1] - y) < h / 2)
    x = min(x, float(vpos[behind, 0].min())) - 0.005 if behind.any() else x - 0.005
    P = [(x, y + h / 2, -w / 2), (x, y + h / 2, w / 2), (x, y - h / 2, w / 2), (x, y - h / 2, -w / 2)]
    # (read from behind, the bike's left (-z) on the left: the plate's left edge, u 0, at -z)
    UV = [(A_MOTO[0], A_MOTO[1]), (A_MOTO[2], A_MOTO[1]), (A_MOTO[2], A_MOTO[3]), (A_MOTO[0], A_MOTO[3])]
    return np.array(P, np.float32), np.tile(np.array([[-1.0, 0, 0]], np.float32), (4, 1)), np.array(UV, np.float32), np.array([(0, 2, 1), (0, 3, 2)], np.int64)


_riders = None


def rider(cid: str, level: int):
    """a motorbike's rider (blender/npc/riders.py), welded: (positions, normals, parts, sRGB colours, occlusion u8,
    triangles), or None"""
    global _riders
    if _riders is None:
        _riders = dict(np.load(RIDERS)) if RIDERS.exists() else {}
    k = f"{cid}:{level}:"
    if k + "p" not in _riders:
        return None
    p, n, c, a, t = (_riders[k + x] for x in "pncat")
    part = np.repeat(t, 3)
    key = np.concatenate([np.round(p * 2e4), np.round(n * 1e3), part[:, None], np.round(c * 255), np.round(a * 255)[:, None]], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return (p[first], n[first], part[first].astype(np.uint8), _srgb8(c[first]), np.round(a[first] * 255).astype(np.uint8),
            inv.reshape(-1, 3).astype(np.int64))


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
    # (a motorbike: its plate the okada's, behind, made below; no car's plates)
    bike = rec.get("role") == "moto"
    # (Kobina's low-poly picks have no plates of their own: where the editor set none, its default places; none where
    # numbers are stencilled on the body instead, the army's and the police armoured car's: tools/npc/police.py)
    stn = police.stencils(cid)
    if plates is None and cid.startswith("lp-") and not bike and not stn:
        plates = default_plates(pos)
    if stn:
        plates = None
    wheel, wmeta, part_t, cab, place = r["wheel"], r["wmeta"], r["part"], r["cab"], r["place"]
    # (a motorbike's wheels in its middle: it steers about its fork, not about a car's wheel's upright)
    if bike and wmeta:
        wmeta = {**wmeta, "track": 0.0}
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
    # the model's own tyres out and round ones in (Kobina's low-poly picks, whose tyres are faceted; not in the editor's
    # copy, whose triangles are the source's)
    keep_t, lathe = np.ones(len(tri), bool), None
    if wmeta and not base and cid.startswith("lp-"):
        drop = (part_t == RUBBER) & (wheel[tri].max(1) > 0)
        lathe = (bike_tyres if bike else round_tyres)(pos, tri[drop], wheel, wmeta) if drop.any() else None
        if lathe is not None:
            keep_t = ~drop
            print(f"  {cid}: its {int(drop.sum())} tyre triangles made round, {len(lathe[4])} triangles")
        else:
            print(f"  {cid}: its tyres could not be measured; left as they are")
    kept = lambda a: None if a is None else a[keep_t]
    vpos, vnrm, vtri, vpart, vcol, src, vmat, vwh, vpan = _split(pos, nrm, tri[keep_t], part_t[keep_t], corner[keep_t], kept(mat_t), kept(r.get("wheelt")),
                                                                 kept(r.get("pan")))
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
    # (a police vehicle's paint in its own colour, always: tools/npc/police.py)
    pol = police.of(cid)
    if pol:
        police.repaint(cid, vpart, col)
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
    if wmeta is None:
        # (a model without wheels, as the i30's: wheels of our own under its arches)
        wmeta = arches(pos, tri)
        if wmeta:
            tp, tn, tpart, tax, tt = tyres(wmeta, 28)
            n0 = len(vpos)
            vpos = np.concatenate([vpos, tp]); vnrm = np.concatenate([vnrm, tn]); vpart = np.concatenate([vpart, tpart])
            vtri = np.concatenate([vtri.reshape(-1, 3), tt + n0])
            vwheel = np.concatenate([vwheel, tax])
            vpan = np.concatenate([vpan, np.zeros(len(tp), np.uint8)])
            tc = np.where(tpart[:, None] == RUBBER, np.array([[26, 26, 27]], np.uint8), np.array([[150, 152, 156]], np.uint8))
            col = np.concatenate([col, tc]); uv = np.concatenate([uv, np.zeros((len(tp), 2), np.float32)])
            print(f"  {cid}: wheels made under its arches: {wmeta}")
    if lathe is not None:
        tp, tn, tpart, tax, tt, tc = lathe
        n0 = len(vpos)
        vpos = np.concatenate([vpos, tp]); vnrm = np.concatenate([vnrm, tn]); vpart = np.concatenate([vpart, tpart])
        vtri = np.concatenate([vtri.reshape(-1, 3), tt + n0])
        vwheel = np.concatenate([vwheel, tax.astype(vwheel.dtype)])
        vpan = np.concatenate([vpan, np.zeros(len(tp), np.uint8)])
        col = np.concatenate([col, tc]); uv = np.concatenate([uv, np.zeros((len(tp), 2), np.float32)])
    if not base:
        vpos, wmeta = wheel_moves(cid, vpos, vwheel, wmeta)
    if plates and not base:
        # (a police vehicle's: GP and a number, the police's tiles: tools/npc/police.py POLICE_PLATES)
        qp, qn, quv, qt = plate_quads(plates, {**atlas, "white": atlas["police"]} if cid in police.POLICE_PLATES and "police" in atlas else atlas)
        n0 = len(vpos)
        vpos = np.concatenate([vpos, qp]); vnrm = np.concatenate([vnrm, qn]); vpart = np.concatenate([vpart, np.full(len(qp), PLATE, vpart.dtype)])
        vtri = np.concatenate([vtri.reshape(-1, 3), qt + n0])
        vwheel = np.concatenate([vwheel, np.zeros(len(qp), vwheel.dtype)])
        vpan = np.concatenate([vpan, plate_panels(r["regs"], qp, qt)])
        col = np.concatenate([col, np.tile(np.array(atlas["flat"], np.uint8)[:3], (len(qp), 1))]); uv = np.concatenate([uv, quv])
    # steps up to a high driver's door where the model has none (steps_under): plain metal, on both sides
    st = None if base else steps_under(r["regs"], pos, tri, part_t, wmeta)
    sm = step_mesh(st) if st else None
    if sm is not None:
        sp, sn, stt = sm
        n0 = len(vpos)
        vpos = np.concatenate([vpos, sp.astype(vpos.dtype)]); vnrm = np.concatenate([vnrm, sn.astype(vnrm.dtype)])
        vpart = np.concatenate([vpart, np.full(len(sp), PLASTIC, vpart.dtype)]); vtri = np.concatenate([vtri.reshape(-1, 3), stt + n0])
        vwheel = np.concatenate([vwheel, np.zeros(len(sp), vwheel.dtype)])
        vpan = np.concatenate([vpan, np.zeros(len(sp), np.uint8)])
        col = np.concatenate([col, np.tile(np.array(STEP_GREY, np.uint8), (len(sp), 1))]); uv = np.concatenate([uv, np.zeros((len(sp), 2), np.float32)])
        print(f"  {cid}: steps up to its doors at {st['y']} (added {st['added']}), {len(stt)} triangles")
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
        vpan = np.concatenate([vpan, np.zeros(nv, np.uint8)])
        col = np.concatenate([col, _srgb8(np.asarray(cb["col"], np.float64)[:, :3])]); uv = np.concatenate([uv, np.zeros((nv, 2), np.float32)])
        print(f"  {cid}: a cabin of the packer's, {len(cb['tri'])} triangles (rows behind: {len(rows)})")
    # where the hands go: the steering wheel (its vertices turning with the steering) and the doors' handles
    grip, turns = ({}, None) if base else grips(cid, vpos, vnrm, vtri, vpart, vpan, vwheel, r["regs"], cab)
    if turns is not None:
        vwheel = np.where(turns, WHEEL_TURNS, vwheel).astype(vwheel.dtype)

    # what is laid on it: a motorbike's plate; a police vehicle's light bar (part of the body, reduced with it at the
    # middle level), then its decals and a motorbike's rider (`extra`: the middle level has them as they are, its own
    # rider's level, tools/npc/police.py, blender/npc/riders.py)
    def add(p, n, pt, c, u=None, pn=None, t=None):
        nonlocal vpos, vnrm, vpart, vtri, vwheel, vpan, col, uv
        n0 = len(vpos)
        vpos = np.concatenate([vpos, p.astype(vpos.dtype)]); vnrm = np.concatenate([vnrm, n.astype(vnrm.dtype)])
        vpart = np.concatenate([vpart, np.asarray(pt, vpart.dtype)]); vtri = np.concatenate([vtri.reshape(-1, 3), t + n0])
        vwheel = np.concatenate([vwheel, np.zeros(len(p), vwheel.dtype)])
        vpan = np.concatenate([vpan, np.zeros(len(p), np.uint8) if pn is None else pn.astype(np.uint8)])
        col = np.concatenate([col, np.asarray(c, np.uint8).reshape(-1, 3)])
        uv = np.concatenate([uv, np.zeros((len(p), 2), np.float32) if u is None else u.astype(np.float32)])
        return n0
    if bike and not base:
        mp = moto_plate(vpos, vpart, atlas["moto"])
        if mp is not None:
            add(mp[0], mp[1], np.zeros(4, np.uint8), np.tile(np.array(atlas["flat_moto"], np.uint8), (4, 1)), mp[2], None, mp[3])
    if pol and not base:
        b = police.bar(cid, vpos, vtri.reshape(-1, 3))
        if b is not None:
            bp, bn, bt, bc = b
            add(bp, bn, np.repeat(bt, 3), bc, t=np.arange(len(bp)).reshape(-1, 3))
            print(f"  {cid}: a light bar on its roof, {len(bp) // 3} triangles")
    n_body = len(vtri.reshape(-1, 3))
    dec_v, dec_mid = (len(vpos), len(vpos)), None
    if (pol or stn) and not base:
        d = police.decals(cid, vpos, vnrm, vtri.reshape(-1, 3), vpart, vpan, col)
        if d is not None:
            dp, dn, duv, dc, dcm, dpt, dpan, dt = d
            n0 = add(dp, dn, dpt, dc, duv, dpan, dt)
            dec_mid = dcm
            dec_v = (n0, len(vpos))
            print(f"  {cid}: decals, {len(dt)} triangles")
    rd_ao = None
    rd = rider(cid, 0) if bike and not base else None
    if rd is not None:
        n0 = add(rd[0], rd[1], rd[2], rd[3], t=rd[5])
        rd_ao = (n0, rd[4])
        print(f"  {cid}: its rider, {len(rd[5])} triangles")
    ao = _occlusion(vpos, vnrm, vpart, H)
    if rd_ao is not None:
        ao[rd_ao[0]:rd_ao[0] + len(rd_ao[1])] = rd_ao[1]
    near = {"pos": vpos.astype(np.float32), "nrm": vnrm.astype(np.float32), "uv": uv, "part": vpart, "idx": vtri.reshape(-1).astype(np.uint32),
            "col": col, "ao": ao, "wheel": vwheel, "wmeta": wmeta, "pan": vpan}
    if base:
        return {"base": near}

    # the middle level: the near one, without the cabin (behind glass this level draws closed) and the panels' seals
    # (seen only with a panel open, which this level never is), reduced to MID_ERR (middle_level)
    vt = vtri.reshape(-1, 3)
    out = np.zeros(len(vt), bool)
    if r["seals"]:
        # (the seals are the cut mesh's last triangles, its tyres' taken out before them: the source's triangles come
        # first in the near level, then what the packer adds)
        ns, nk = int(keep_t[len(tri) - r["seals"]:].sum()), int(keep_t.sum())
        out[nk - ns:nk] = True
    out |= (np.isin(vpart[vt[:, 0]], CABIN) & (vwheel[vt[:, 0]] == 0)) | (vwheel[vt[:, 0]] == WHEEL_TURNS)
    # (the decals and the rider: the decals as they are, the rider at its own middle level)
    out[n_body:] = True
    # (a motorbike's at 2 cm: its tyres stay round and its spokes and fork thin, and it is small already)
    keep_v, mtri = middle_level(vpos, vnrm, col, vpart, vwheel, vt[~out], 0.02 if bike else MID_ERR)
    if dec_v[1] > dec_v[0]:
        dtri = vt[(vt[:, 0] >= dec_v[0]) & (vt[:, 0] < dec_v[1])]
        mtri = np.concatenate([mtri.reshape(-1, 3), dtri - dec_v[0] + len(keep_v)])
        keep_v = np.concatenate([keep_v, np.arange(dec_v[0], dec_v[1])])
    mpart = vpart[keep_v].copy()
    mpart[mpart == MIRROR] = CHROME
    mid = {"pos": vpos[keep_v].astype(np.float32), "nrm": vnrm[keep_v].astype(np.float32), "uv": np.zeros((len(keep_v), 2), np.float32), "part": mpart,
           "idx": mtri.reshape(-1).astype(np.uint32), "col": col[keep_v], "ao": ao[keep_v],
           # (its wheels the near level's: they turn and steer as they do there)
           "wheel": vwheel[keep_v], "wmeta": wmeta}
    # (the decals at the end: their middle level's colours, the cells blurred, stencils mixed into the body's colour)
    if dec_mid is not None:
        mid["col"] = mid["col"].copy()
        mid["col"][len(keep_v) - len(dec_mid):] = dec_mid
    r1 = rider(cid, 1) if bike else None
    if r1 is not None:
        n0 = len(mid["pos"])
        for k, v in (("pos", r1[0]), ("nrm", r1[1]), ("part", r1[2]), ("col", r1[3]), ("ao", r1[4])):
            mid[k] = np.concatenate([mid[k], v.astype(mid[k].dtype)])
        mid["uv"] = np.concatenate([mid["uv"], np.zeros((len(r1[0]), 2), np.float32)])
        mid["wheel"] = np.concatenate([mid["wheel"], np.zeros(len(r1[0]), mid["wheel"].dtype)])
        mid["idx"] = np.concatenate([mid["idx"], (r1[5] + n0).reshape(-1).astype(np.uint32)])
    mats = mat_numbers(specs) if vmat is not None else None
    cabin = {"box": [round(v, 3) for v in cab["box"]], "seat": [round(v, 3) for v in cab["seat"]], "bow": 0.14} if cab else \
        {"box": [0.4, -0.4, 0.4, -0.4, 0.5, 1.2, 0.3], "bow": 0.14}
    counts = np.bincount(part_t, weights=_faces(pos, tri)[2], minlength=32)
    share = {n: round(float(counts[p] / counts.sum()), 3) for n, p in (("paint", PAINT), ("wings", WINGS), ("glass", GLASS), ("rubber", RUBBER), ("chrome", CHROME),
                                                                      ("head", HEAD), ("tail", TAIL), ("mirror", MIRROR), ("trim", TRIM), ("plate", PLATE))}
    print(f"  {cid}: {len(vpos)} vertices, {len(vtri)} / {len(mtri)} triangles, wheels {wmeta}, area shares {share}")
    table = hinges(r["regs"], vpos, vpart, vpan)
    # (a truck's front doors, with steps under them, open wider (83 degrees, as a cab's do): clear of the one climbing)
    if st and table:
        for k in (0, 1):
            if table[k][0] == SWING and abs(abs(table[k][4]) - 1.15) < 1e-3:
                table[k][4] = round(math.copysign(STEP_DOOR, table[k][4]), 4)
    # (its outlines as panels.json has them, for the editor to show and redraw: `<id>:l` goes over them)
    drawn = json.loads(PANELS_FILE.read_text()).get(cid) if PANELS_FILE.exists() else None
    return {"name": cid, "role": rec["role"], "weight": rec["weight"], "title": rec["title"], "levels": [near, mid],
            "len": L, "wid": W, "hgt": H, "cabin": cabin} | ({"mats": mats} if mats else {}) | ({"off": 1} if edits().get(cid, {}).get("o") == 0 else {}) \
        | ({"panels": table} if table else {}) | ({"outlines": drawn} if drawn else {}) \
        | ({"steps": {k: st[k] for k in ("y", "x", "z", "sill", "back")}} if st else {}) | ({"grips": grip} if grip else {}) \
        | ({"police": 1, "livery": [int(x) for x in police.LIVERY[cid]["paint"]]} if pol else {})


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
            # (and a car with panels: the cut reorders its triangles, and the editor edits by the source's)
            if p and (ed.get("g") or ed.get("n") or moved(ed.get("v")) or p.get("panels")):
                p["base"] = pack(rec, atlas, base=True)["base"]
        except Exception as e:                                          # (one bad file does not stop the others)
            print(f"  {rec['id']}: {type(e).__name__}: {e}; left out")
            p = None
        if p:
            out.append(p)
    return out
