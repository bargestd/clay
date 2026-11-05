"""The bicycles the player rides (Kobina, 31 Oct 2026: "Let's add bicycle riding ... For the ones in a pack, use the red
and green. then the cyclist one, w/o the rider"), packed by pack_models.py --vehicles after the converted cars, in the
same 24- and 20-byte vertices, as vehicles of the role `bicycle` that the street never spawns (weight 0; the game does:
src/game/graphs, wasm/accra-phys vehicle.rs ROLE_BIKE).

Sources, in models/ (git-ignored):
- low_poly_bicycles.glb (EdwinRC, Sketchfab, CC BY 4.0): the red city bike (node Cylinder.004) and the green BMX
  (Cylinder.027). Their colours are the materials' (KHR_materials_pbrSpecularGlossiness diffuse); no textures.
- Low Poly Cyclist - Remastered (Incl. Rig).zip: the road bike, without its rider. It came as one OBJ a draw call with
  no materials and no texture coordinates, its rigged front end (fork, stem, bars and hoods) at its bones' origins:
  placed here (FRONT_END), and coloured here by piece (ROAD_COLOURS).

What moves, marked as the cars' wheels are (pack_models.py: bit 128 of the part, the axle above it), turned by the
near and middle programs (src/npc/materials.ts): the front wheel (axle 0: spun, and steered about the head tube), the
rear wheel (axle 1), the cranks and chainring (axle 2: turned by the crank's angle; a pedal, part PEDAL, is carried
round level), the fork, stem and bars (axle 3, the steering wheel's mark: turned about the head tube by the steering).
The wheels are found (every piece wholly inside a tyre's disc that is round about its axle or reaches its rim); the
rest is named per bike (BIKES), as the sources' pieces say little.

Each bike's `bike` record in vehicles.json (the rider's places, the vehicle's frame: x forward, y up, z right; m):
head [x, y, z, ax, ay, az] (the steering axis: a point on it and its way up), crank [x, y, length, angle] (the bottom
bracket, the pedals' circle and the left pedal's angle at rest, rad from +x towards +y), pedal (the pedals' half
spacing), saddle [x, y, z] (the rider's hip joint over it), grip [x, y, z] (the left hand's place; the right one's is
mirrored), ratio (the rear wheel's turns a crank turn), lean (the rider's trunk forward from upright, rad).

    cd pipeline && uv run python ../tools/npc/bikes.py [--check=<dir>]   (a picture of each, its pieces by mark,
                                                                        and turned: tools/npc/bikecheck.py)
"""
from __future__ import annotations

import json
import math
import zipfile
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import carpack

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "models" / "low_poly_bicycles.glb"
CYCLIST = ROOT / "models" / "Low Poly Cyclist - Remastered (Incl. Rig).zip"

#: the vehicle programs' parts (src/npc/materials.ts): plain, metal, a tyre, plastic, and a pedal (carried round by the
#: crank, level)
DEFAULT, CHROME, RUBBER, PLASTIC, PEDAL = 0, 2, 5, 6, 14
#: what turns: the front wheel, the rear one, the cranks, the bars (pack_models.py writes axle = mark - 1)
FRONT, REAR, CRANK, BARS = 1, 2, 3, 4

#: Per bike: its source (a node of the pack, or the cyclist's OBJ), the tyre's real outside diameter (m: 26 x 1.95, a
#: BMX's 20 x 2.125, 700 x 25c), how far forward its rider's trunk leans (rad), the rear wheel's turns a crank turn,
#: and its pieces by name, in the source's units (a GLB piece is `material@x,y,z`, the nearest of that material's
#: pieces to the point; an OBJ piece is its file's number): the fork, stem and bars that steer, the cranks, the pedals,
#: the saddle, the grips; `head` two points on the steering axis (low, high) where its pieces do not show it plainly;
#: `cut` triangles of other pieces that steer (a quill stem moulded into the frame: all of a triangle's corners above y
#: and ahead of x); `drop` pieces left out (the rider's, the cyclist's own shadow cards)
BIKES = [
    {"name": "bike-city", "title": "City bike (red)", "src": "Cylinder.004", "tyre": 0.66, "lean": 0.32, "ratio": 2.4,
     "steer": ["Frame@2.45,-0.6,11.17", "material@1.96,1.95,11.15", "Handler_B@2.19,2.19,12.62", "Handler_B@2.2,2.19,9.69"],
     "cut": {"piece": "Frame@-0.76,-0.11,11.18", "y": 1.0, "x": 1.3},
     "head": [[1.80, 0.70, 11.17], [1.58, 1.35, 11.17]],
     "crank": ["Mat1@-0.75,-1.94,10.84", "material@-1.33,-1.95,10.78", "material@-0.22,-1.98,11.4"],
     "pedals": ["material_20@-1.82,-1.95,10.31", "material_20@0.29,-1.98,11.72"],
     "saddle": ["Seat@-1.92,1.48,11.17"], "grips": ["Handler_B@2.19,2.19,12.62", "Handler_B@2.2,2.19,9.69"],
     "credits": {"author": "EdwinRC (https://sketchfab.com/Edwin3D)", "licence": "CC-BY-4.0",
                 "source": "https://sketchfab.com/3d-models/low-poly-bicycles-c256e970e2874ad0ac04dcef730863af"}},
    {"name": "bike-bmx", "title": "BMX (green)", "src": "Cylinder.027", "tyre": 0.51, "lean": 0.42, "ratio": 2.2,
     "steer": ["BMX_Frame@2.79,-1.07,6.6", "BMX_HandleBar@2.32,1.37,6.64", "Handler_B@2.11,1.95,5.12", "Handler_B@2.11,1.94,8.15"],
     "crank": ["Gray@-0.52,-1.72,7.0", "Mat2@-0.89,-2.11,7.07", "Mat2@-0.07,-1.3,6.35"],
     "pedals": ["Handler_B@-1.28,-2.53,7.26", "Handler_B@0.34,-0.89,6.17"],
     "saddle": ["Seat@-1.6,0.93,6.59"], "grips": ["Handler_B@2.11,1.95,5.12", "Handler_B@2.11,1.94,8.15"],
     "credits": {"author": "EdwinRC (https://sketchfab.com/Edwin3D)", "licence": "CC-BY-4.0",
                 "source": "https://sketchfab.com/3d-models/low-poly-bicycles-c256e970e2874ad0ac04dcef730863af"}},
    {"name": "bike-road", "title": "Road bike", "src": "cyclist", "tyre": 0.67, "lean": 0.62, "ratio": 3.0,
     "steer": [2, 8, 9, 15, 28, 31, 12, 39], "head": [[0.456, 0.941, -0.05], [0.406, 1.156, -0.05]],
     "crank": [16, 13], "pedals": [29, 30], "saddle": [4], "grips": [12],
     # (the rider's, the shadow cards, two pieces of the front end that belong to no place found)
     "drop": [0, 1, 5, 11, 14, 36, 37, 38, 40, 41, 42, 43, 44],
     "credits": {"author": "(unknown: Kobina's download, 31 Oct 2026)", "licence": "unknown",
                 "source": "Low Poly Cyclist - Remastered (Incl. Rig)"}},
]

#: the road bike's rigged pieces put where they go (source units = m): the fork with its dropouts on the front hub, the
#: bars with their middle 10 cm ahead of the head tube and a little up, the stem between (shortened along its length)
_BARS = (0.598, 1.18, -0.05)
FRONT_END = {2: ((0.540, 0.747, -0.051), 1.0), 8: ((0.46, 1.175, -0.05), 0.65), **{i: (_BARS, 1.0) for i in (9, 12, 15, 28, 31, 39)}}

#: the road bike's colours (sRGB) by piece: a white frame and fork, black bars, saddle and tyres, silver drivetrain
_W, _K, _G, _S = (226, 226, 222), (22, 22, 24), (70, 72, 76), (168, 170, 174)
ROAD_COLOURS = {3: _W, 19: _W, 2: _W, 6: _K, 7: _K, 26: _G, 27: _G, 22: _S, 23: _S, 10: _K, 39: _K, 12: _K, 8: _K, 9: _G, 15: _G,
                28: _G, 31: _G, 34: _S, 16: _S, 13: _S, 29: _K, 30: _K, 4: _K, 33: _S, 17: _G, 18: _G, 20: _S, 21: _K, 35: _K, 24: _G,
                25: _G, 32: _S}
ROAD_PARTS = {6: RUBBER, 7: RUBBER, 22: CHROME, 23: CHROME, 34: CHROME, 16: CHROME, 13: CHROME, 20: CHROME, 33: CHROME, 32: CHROME,
              4: PLASTIC, 12: PLASTIC, 39: PLASTIC}


# ------------------------------------------------------------------------------------------------------------ sources
def _node_world(j: dict) -> list[np.ndarray]:
    par = {c: i for i, n in enumerate(j["nodes"]) for c in n.get("children", [])}

    def local(n: dict) -> np.ndarray:
        if "matrix" in n:
            return np.array(n["matrix"], float).reshape(4, 4).T
        m = np.eye(4)
        if "scale" in n:
            m = np.diag(list(n["scale"]) + [1]) @ m
        if "rotation" in n:
            x, y, z, w = n["rotation"]
            r = np.eye(4)
            r[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
            m = r @ m
        if "translation" in n:
            t = np.eye(4)
            t[:3, 3] = n["translation"]
            m = t @ m
        return m

    out = []
    for i in range(len(j["nodes"])):
        m, k = local(j["nodes"][i]), i
        while k in par:
            k = par[k]
            m = local(j["nodes"][k]) @ m
        out.append(m)
    return out


def _pieces_of(P: np.ndarray, T: np.ndarray) -> np.ndarray:
    """each triangle's connected piece (corners welded at 0.1 mm)"""
    key = np.round(P / 1e-4).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    t = inv.reshape(-1)[T]
    n = int(t.max()) + 1
    a = coo_matrix((np.ones(t.size), (np.r_[t[:, 0], t[:, 1], t[:, 2]], np.r_[t[:, 1], t[:, 2], t[:, 0]])), shape=(n, n))
    return connected_components(a, directed=False)[1][t[:, 0]]


def from_pack(node: str) -> dict:
    """a bike of the pack: vertices (source units), normals, triangles, each triangle's colour (sRGB) and piece, and
    the pieces' names (`material@centre`)"""
    j, b = carpack._glb(PACK)
    world = _node_world(j)
    root = next(i for i, n in enumerate(j["nodes"]) if n.get("name") == node)
    P, N, T, col, mat = [], [], [], [], []
    for c in j["nodes"][root]["children"]:
        W = world[c]
        for p in j["meshes"][j["nodes"][c]["mesh"]]["primitives"]:
            pos = carpack._acc(j, b, p["attributes"]["POSITION"])
            nrm = carpack._acc(j, b, p["attributes"]["NORMAL"])
            idx = carpack._acc(j, b, p["indices"]).reshape(-1, 3).astype(np.int64)
            m = j["materials"][p["material"]]
            d = m.get("extensions", {}).get("KHR_materials_pbrSpecularGlossiness", {}).get("diffuseFactor", [0.5, 0.5, 0.5, 1])
            T.append(idx + sum(len(x) for x in P))
            P.append((np.c_[pos, np.ones(len(pos))] @ W.T)[:, :3])
            n = nrm @ np.linalg.inv(W[:3, :3])
            N.append(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))
            col += [carpack._srgb8(np.array(d[:3]))] * len(idx)
            mat += [m["name"]] * len(idx)
    P, N, T, mat = np.concatenate(P), np.concatenate(N), np.concatenate(T), np.array(mat)
    # pieces: connected within one material
    piece = np.zeros(len(T), np.int64)
    names: list[str] = []
    for m in np.unique(mat):
        s = np.where(mat == m)[0]
        lab = _pieces_of(P, T[s])
        for k in np.unique(lab):
            v = P[T[s[lab == k]].reshape(-1)]
            c = 0.5 * (v.min(0) + v.max(0))
            piece[s[lab == k]] = len(names)
            names.append(f"{m}@{c[0]:.3f},{c[1]:.3f},{c[2]:.3f}")
    return {"P": P, "N": N, "T": T, "col": np.array(col, np.uint8), "piece": piece, "names": names, "part": np.zeros(len(T), np.uint8)}


def from_cyclist(drop: list[int]) -> dict:
    """the cyclist's bike: its OBJ pieces (each file one), the rigged front end placed (FRONT_END), coloured by piece"""
    P, N, T, col, piece, part, names = [], [], [], [], [], [], []
    with zipfile.ZipFile(CYCLIST) as z:
        files = sorted((n for n in z.namelist() if n.endswith(".obj")), key=lambda s: int(s.split("_")[1].split(".")[0]))
        for f in files:
            k = int(f.split("_")[1].split(".")[0])
            if k in drop:
                continue
            v, vn, ft = [], [], []
            for line in z.read(f).decode().splitlines():
                if line.startswith("v "):
                    v.append([float(x) for x in line.split()[1:4]])
                elif line.startswith("vn "):
                    vn.append([float(x) for x in line.split()[1:4]])
                elif line.startswith("f "):
                    ft.append([int(x.split("/")[0]) - 1 for x in line.split()[1:4]])
            v, vn, ft = np.array(v), np.array(vn), np.array(ft, np.int64)
            if k in FRONT_END:
                (t, sx) = FRONT_END[k]
                c = 0.5 * (v.min(0) + v.max(0))
                v = (v - [c[0], 0, 0]) * [sx, 1, 1] + [c[0], 0, 0] + t
            T.append(ft + sum(len(x) for x in P))
            P.append(v)
            N.append(vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9))
            col += [ROAD_COLOURS.get(k, _G)] * len(ft)
            part += [ROAD_PARTS.get(k, DEFAULT)] * len(ft)
            piece += [len(names)] * len(ft)
            names.append(str(k))
    return {"P": np.concatenate(P), "N": np.concatenate(N), "T": np.concatenate(T), "col": np.array(col, np.uint8), "piece": np.array(piece),
            "names": names, "part": np.array(part, np.uint8)}


def _pick(names: list[str], want) -> int:
    """a piece by its name: a file's number, or `material@x,y,z` (the nearest of that material's pieces)"""
    if isinstance(want, int):
        return names.index(str(want))
    m, at = want.split("@")
    p = np.array([float(x) for x in at.split(",")])
    best = min((i for i, n in enumerate(names) if n.split("@")[0] == m),
               key=lambda i: np.linalg.norm(np.array([float(x) for x in names[i].split("@")[1].split(",")]) - p))
    return best


# --------------------------------------------------------------------------------------------------------------- pack
#: faces meeting at less than this (degrees) share their corner's normal (smooth); at more, the crease stays
SMOOTH = 50.0


def _smoothed(P: np.ndarray, T: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """each triangle corner's smoothing group (corners at one place whose faces turn less than SMOOTH from each other
    share one: a number, the same for them) and its normal (their faces' area-weighted mean)"""
    pid = np.unique(np.round(P / 1e-4).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    e = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    fn = e / np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-12)
    corner_p = pid[T.reshape(-1)]
    corner_f = np.repeat(np.arange(len(T)), 3)
    order = np.argsort(corner_p, kind="stable")
    group = np.zeros(len(corner_p), np.int64)
    normal = np.zeros((len(corner_p), 3))
    lim = math.cos(math.radians(SMOOTH))
    starts = np.r_[0, np.flatnonzero(np.diff(corner_p[order])) + 1, len(order)]
    g = 0
    for a, b in zip(starts[:-1], starts[1:]):
        cs = order[a:b]
        n = fn[corner_f[cs]]
        w = np.linalg.norm(e[corner_f[cs]], axis=1)
        left = np.ones(len(cs), bool)
        while left.any():
            seed = int(np.argmax(left))
            take = left & (n @ n[seed] > lim)
            take[seed] = True                                            # (a degenerate face's normal is nothing)
            m = (n[take] * w[take, None]).sum(0)
            m = m / np.linalg.norm(m) if np.linalg.norm(m) > 1e-12 else n[seed]
            group[cs[take]] = g
            normal[cs[take]] = m
            g += 1
            left &= ~take
    return group, normal


def build(spec: dict) -> dict:
    """a bike as carpack.pack makes a car: its near level's vertices (placed: its footprint centred, on the ground,
    facing +x, m), parts, colours, marks, and its `bike` record"""
    s = from_cyclist(spec.get("drop", [])) if spec["src"] == "cyclist" else from_pack(spec["src"])
    P, N, T, col, piece, names, part = s["P"], s["N"], s["T"], s["col"], s["piece"], s["names"], s["part"]
    pick = lambda w: _pick(names, w)
    # (the pack's parts by material: tyres rubber, the dark metal and greys chrome-ish, the saddles and grips plastic)
    if spec["src"] != "cyclist":
        mats = np.array([n.split("@")[0] for n in names])[piece]
        part = np.where(mats == "Tire", RUBBER, part)
        part = np.where(np.isin(mats, ["Mat2", "Chain", "Gray", "material_20", "Blue_BikePedalChain"]), CHROME, part)
        part = np.where(np.isin(mats, ["Seat", "Saddle", "Handler_B", "BlueBike_Saddle"]), PLASTIC, part)
        part = part.astype(np.uint8)
    # the scale: the tyres are the two largest round pieces of rubber
    sizes = []
    for k in range(len(names)):
        sel = piece == k
        if not sel.any():
            continue
        v = P[T[sel].reshape(-1)]
        ext = v.max(0) - v.min(0)
        if (part[sel] == RUBBER).all() and abs(ext[0] - ext[1]) < 0.05 * ext[0]:
            sizes.append((ext[0], k, 0.5 * (v.min(0) + v.max(0))))
    tyres = sorted(sizes, key=lambda x: -x[0])[:2]
    if len(tyres) < 2:
        raise SystemExit(f"{spec['name']}: its tyres were not found")
    sc = spec["tyre"] / float(np.mean([t[0] for t in tyres]))
    lo, hi = P.min(0), P.max(0)
    shift = np.array([0.5 * (lo[0] + hi[0]), lo[1], 0.5 * (lo[2] + hi[2])])
    put = lambda p: (np.asarray(p, float) - shift) * sc
    P = put(P)
    # the wheels: each tyre's disc, and every piece wholly inside it that is round about its axle or reaches its rim
    mark = np.zeros(len(T), np.uint8)
    wheels = []
    for _, k, c in tyres:
        c = put(c)
        r = 0.5 * spec["tyre"]
        wheels.append((c, r))
    wheels.sort(key=lambda w: -w[0][0])                                # front (+x) first
    for wi, (c, r) in enumerate(wheels):
        for k in range(len(names)):
            sel = piece == k
            if not sel.any() or mark[sel].any():
                continue
            v = P[T[sel].reshape(-1)]
            d = np.hypot(v[:, 0] - c[0], v[:, 1] - c[1])
            if d.max() > 1.03 * r or np.abs(v[:, 2] - c[2]).max() > 0.12:
                continue
            mid = 0.5 * (v.min(0) + v.max(0))
            if np.hypot(mid[0] - c[0], mid[1] - c[1]) < 0.15 * r or d.max() > 0.6 * r:
                mark[sel] = FRONT if wi == 0 else REAR
    # the steering: its pieces, and a quill's triangles cut from the frame
    steer = [pick(w) for w in spec["steer"]]
    mark[np.isin(piece, steer) & (mark == 0)] = BARS
    if "cut" in spec:
        cut = spec["cut"]
        k = pick(cut["piece"])
        src_y = P[T][:, :, 1] / sc + shift[1]
        src_x = P[T][:, :, 0] / sc + shift[0]
        mark[(piece == k) & (src_y > cut["y"]).all(1) & (src_x > cut["x"]).all(1)] = BARS
    crank = [pick(w) for w in spec["crank"]]
    pedals = [pick(w) for w in spec["pedals"]]
    mark[np.isin(piece, crank + pedals)] = CRANK
    part = np.where(np.isin(piece, pedals), PEDAL, part).astype(np.uint8)

    def centre(ks: list[int]) -> np.ndarray:
        v = P[T[np.isin(piece, ks)].reshape(-1)]
        return 0.5 * (v.min(0) + v.max(0))

    # the head tube's axis: from `head`, or along the fork's legs (their longest way, up) through the fork's top
    if "head" in spec:
        a, b = put(spec["head"][0]), put(spec["head"][1])
        axis = (b - a) / np.linalg.norm(b - a)
    else:
        fv = P[T[piece == steer[0]].reshape(-1)]
        axis = np.linalg.svd(fv - fv.mean(0))[2][0]
        axis = axis * np.sign(axis[1])
        a = fv[fv[:, 1] > fv[:, 1].max() - 0.03].mean(0)
    # the cranks: the pedals' middle is the bottom bracket; the left pedal (-z) at rest
    pc = [centre([k]) for k in pedals]
    left, right = (pc[0], pc[1]) if pc[0][2] < pc[1][2] else (pc[1], pc[0])
    bb = 0.5 * (left + right)
    clen = float(np.hypot(left[0] - bb[0], left[1] - bb[1]))
    a0 = float(np.arctan2(left[1] - bb[1], left[0] - bb[0]))
    # the saddle's top: the hip joint a hand over it, a little behind its middle
    sv = P[T[np.isin(piece, [pick(w) for w in spec["saddle"]])].reshape(-1)]
    smid = 0.5 * (sv.min(0) + sv.max(0))
    hip = np.array([smid[0] - 0.03, sv[:, 1].max() + 0.08, 0.0])
    # the left grip: the grips' pieces (or the hoods) on the left, their middle (the road bike's hoods: their top)
    gv = P[T[np.isin(piece, [pick(w) for w in spec["grips"]])].reshape(-1)]
    gl = gv[gv[:, 2] < 0.0]
    grip = 0.5 * (gl.min(0) + gl.max(0)) if spec["src"] != "cyclist" else np.array([np.percentile(gl[:, 0], 60), gl[:, 1].max() - 0.015, gl[:, 2].mean()])
    # vertices of their own for each triangle's part, mark and smoothing group (corners welded within them: the pack's
    # bikes come flat-shaded, a vertex a corner, 37,700 for the city bike's 16,800 triangles; a tube's or a tyre's
    # facets are smoothed across, a crease of more than SMOOTH kept)
    # (the road bike's OBJ has its own smooth normals, a vertex shared by its faces: kept)
    sid, cn = (T.reshape(-1), N[T.reshape(-1)]) if spec["src"] == "cyclist" else _smoothed(P, T)
    key = np.c_[sid, np.repeat(part, 3), np.repeat(mark, 3)]
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    first = np.zeros(len(uniq), np.int64)
    first[inv[::-1]] = np.arange(len(inv))[::-1]
    vpos = P[T.reshape(-1)[first]].astype(np.float32)
    vnrm = cn[first].astype(np.float32)
    vpart, vwheel = uniq[:, 1].astype(np.uint8), uniq[:, 2].astype(np.uint8)
    vcol = np.zeros((len(uniq), 3))
    np.add.at(vcol, inv, np.repeat(col, 3, axis=0).astype(float))
    cnt = np.bincount(inv, minlength=len(uniq))
    vcol = np.round(vcol / np.maximum(cnt, 1)[:, None]).astype(np.uint8)
    vtri = inv.reshape(-1, 3)
    H = float(vpos[:, 1].max())
    ao = np.round(np.clip(0.62 + 0.38 * np.clip(vpos[:, 1] / 0.9, 0, 1), 0, 1) * 255).astype(np.uint8)
    wmeta = {"axles": [round(float(wheels[0][0][0]), 4), round(float(wheels[1][0][0]), 4)], "r": round(spec["tyre"] / 2, 4), "track": 0.0, "steer": 0}
    near = {"pos": vpos, "nrm": vnrm, "uv": np.zeros((len(vpos), 2), np.float32), "part": vpart, "idx": vtri.reshape(-1).astype(np.uint32),
            "col": vcol, "ao": ao, "wheel": vwheel, "wmeta": wmeta, "pan": np.zeros(len(vpos), np.uint8)}
    # the middle level: the near one reduced until a surface would move 1 cm (a frame's tubes are 2 to 4 cm)
    keep_v, mtri = carpack.middle_level(vpos, vnrm, vcol, vpart, vwheel, vtri, err=0.01)
    mid = {"pos": vpos[keep_v], "nrm": vnrm[keep_v], "uv": np.zeros((len(keep_v), 2), np.float32), "part": vpart[keep_v],
           "idx": mtri.reshape(-1).astype(np.uint32), "col": vcol[keep_v], "ao": ao[keep_v], "wheel": vwheel[keep_v], "wmeta": wmeta}
    lo, hi = vpos.min(0), vpos.max(0)
    r3 = lambda v: [round(float(x), 4) for x in v]
    bike = {"head": r3(a) + r3(axis), "crank": r3([bb[0], bb[1], clen, a0]), "pedal": round(float(abs(left[2] - right[2]) / 2), 4),
            "saddle": r3(hip), "grip": r3(grip), "ratio": spec["ratio"], "lean": spec["lean"]}
    print(f"  {spec['name']}: {len(vpos)} vertices, {len(vtri)} / {len(mtri)} triangles, {hi[0] - lo[0]:.2f} x {hi[2] - lo[2]:.2f} x {H:.2f} m, "
          f"turning: front {int((vwheel == FRONT).sum())}, rear {int((vwheel == REAR).sum())}, cranks {int((vwheel == CRANK).sum())}, "
          f"bars {int((vwheel == BARS).sum())}; {bike}")
    return {"name": spec["name"], "role": "bicycle", "weight": 0.0, "title": spec["title"], "levels": [near, mid],
            "len": float(hi[0] - lo[0]), "wid": float(hi[2] - lo[2]), "hgt": H,
            # (the rider's hips: the game's seat; the cabin's box as the okada's, a plain box)
            "cabin": {"box": [0.4, -0.4, 0.4, -0.4, 0.5, 1.2, 0.3], "seat": r3(hip), "bow": 0}, "bike": bike, "credits": spec["credits"]}


def bikes() -> list[dict]:
    out = []
    for spec in BIKES:
        try:
            out.append(build(spec))
        except Exception as e:                                          # (one bad bike does not stop the others)
            print(f"  {spec['name']}: {type(e).__name__}: {e}; left out")
    return out


if __name__ == "__main__":
    import sys
    chk = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--check=")), None)
    got = bikes()
    if chk:
        Path(chk).mkdir(parents=True, exist_ok=True)
        for b in got:
            d = b["levels"][0]
            np.savez(Path(chk) / f"{b['name']}.npz", **{k: v for k, v in d.items() if isinstance(v, np.ndarray)})
            (Path(chk) / f"{b['name']}.json").write_text(json.dumps({"bike": b["bike"], "wheels": d["wmeta"]}))
