"""The main character's clothes (Kobina, 31 Oct 2026: "let's put some proper clothing on our man (not NPC clothing) ...
Use them. Reduce the clothing polygons if you can"), from models/clothing: the shirts (SHIRTS: four, one worn at a
time, chosen in the People window), the cargo pants, the Air Max pair (its grey and white colourway) and the bucket hat
(without its chin cord). Each is cut down in Blender (decimate.py, cached in pipeline/cache/npc/hero), set on him by his
measurements (a shirt by his neck and shoulders, his arms raised into its sleeves; the pants by his waist and ankles; a
shoe on each foot; the hat on his head), pushed out of his body, and his body under them marked hidden.

    from dress import dress; d = dress(body, joints, weights)   -> {"body", "shoes", "pants", <each shirt>, "hat"}

Everything in the game's metres, his frame (y up, +z forward, +x his left).
"""
from __future__ import annotations

import hashlib
import subprocess
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, identity
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[3]
CLOTHES = ROOT / "models" / "clothing"
CACHE = ROOT / "pipeline" / "cache" / "npc" / "hero"
BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender"
#: the garments: their file, units to metres, the share of their triangles kept, their texture
GARMENTS = {
    "pants": ("cargo pants.obj", 0.01, 1.0, None),
    # (the pack's one shoe pair in its grey and white colourway: Kobina, 1 Nov 2026, "replace them with the gray and white
    # ones")
    "shoes": ("Airmax - Nike Low Poly - Pack of 10/model_0.obj", 1.0, 1.0, "Airmax - Nike Low Poly - Pack of 10/Lowpoly_Shoes_BC_AO_01_1.png"),
    "hat": ("Bucket Hat/model_0.obj", 0.01, 0.5, "Bucket Hat/BowlerHat_Base_Triangles.png"),
    # (the shirts Kobina added on 1 Nov 2026, three draped as worn, one on a hanger: SHIRTS)
    "tee_colorblock": ("Men Color Block Fashion Tee/model_0.obj", 0.01, 0.35, "Men Color Block Fashion Tee/Image_0_2.png"),
    "tee_tiedye": ("Men Tie-Dye T-Shirt/model_0.obj", 0.01, 0.35, "Men Tie-Dye T-Shirt/Image_0_2.png"),
    "tee_vneck": ("Men V-Neck Chest Printed Long Sleeve Tee/model_0.obj", 0.01, 0.35, "Men V-Neck Chest Printed Long Sleeve Tee/Image_0_2.png"),
    "tee_plain": ("t-shirt_on_hanger.glb", 1.0, 1.0, None),
}
#: the shirts he can wear, in the order the People window steps through them (Kobina, 1 Nov 2026: "I've added 4 new
#: shirts ... use them and make the changable. previewable using left right chevrons in the clothing area"); the first
#: is the one he wears until one is chosen: its mesh (GARMENTS), its id (the world edits' settings.hero `shirt`; its
#: rings' ids end in @id), its title, its folds' picture (an occlusion map, over its colour), its colour where it has no
#: picture (sRGB). The first T-shirt (models/clothing/T-Shirt) is gone: "remove the old T"
SHIRTS = [
    ("tee_colorblock", "colorblock", "Colour block tee", "Men Color Block Fashion Tee/Image_1_1@channels=R.png", None),
    ("tee_tiedye", "tiedye", "Tie-dye tee", "Men Tie-Dye T-Shirt/Image_1_1@channels=R.png", None),
    ("tee_vneck", "vneck", "V-neck, long sleeves", "Men V-Neck Chest Printed Long Sleeve Tee/Image_1_1@channels=R.png", None),
    # (the grey tee on its hanger, left out for now: it was made lying flat on the hanger, its back panel short of his
    # shoulders and its collar shaped round the hook; fitted as the others, its collar stood up round his neck and its
    # sleeves tore. Its place here once it is reshaped:)
    # ("tee_plain", "plain", "Plain grey tee", None, (172, 172, 170)),
]
SHIRT_MESHES = [k for k, *_ in SHIRTS]
#: how far a garment stands off his skin at least, and off a garment it goes over (m)
GAP, GAP_OVER = 0.006, 0.008


def read_obj(path: Path) -> dict:
    """positions, UVs and triangles, a vertex for each place and UV a face corner uses (less the zero-area triangles a
    web viewer's rip strings its strips together with)"""
    v, vt, f = [], [], []
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("vt "):
            vt.append([float(x) for x in line.split()[1:3]])
        elif line.startswith("f "):
            c = [x.split("/") for x in line.split()[1:]]
            ids = [(int(a[0]) - 1, int(a[1]) - 1 if len(a) > 1 and a[1] else -1) for a in c]
            for k in range(1, len(ids) - 1):
                f.append([ids[0], ids[k], ids[k + 1]])
    v, vt = np.array(v), np.array(vt) if vt else np.zeros((1, 2))
    corners = np.array(f, np.int64).reshape(-1, 2)
    key, inv = np.unique(corners, axis=0, return_inverse=True)
    pos, tri = v[key[:, 0]], inv.reshape(-1, 3)
    area = np.linalg.norm(np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]), axis=1)
    m = {"pos": pos, "uv": vt[np.maximum(key[:, 1], 0)], "tri": tri}
    return keep(m, np.ones(len(pos), bool), area > 1e-12 * area.max())


def pieces(m: dict) -> np.ndarray:
    """each vertex's connected piece (welded by place)"""
    n = len(m["pos"])
    pid = np.unique(np.round(m["pos"] / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    t = pid[m["tri"]]
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]]]
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
    return lab[pid]


def keep(m: dict, sel: np.ndarray, tsel: np.ndarray | None = None) -> dict:
    """the mesh's triangles whose corners are all in `sel` (and that are in `tsel`), over the vertices they use"""
    t = m["tri"][sel[m["tri"]].all(1) & (True if tsel is None else tsel)]
    used = np.unique(t)
    remap = np.full(len(m["pos"]), -1)
    remap[used] = np.arange(len(used))
    out = {k: v[used] for k, v in m.items() if k != "tri" and len(v) == len(m["pos"])}
    out["tri"] = remap[t]
    return out


def read_glb(path: Path) -> dict:
    """the first mesh of a .glb (the hanger's shirt, without the hanger: its other meshes), as it lies in its file (z up,
    its front to -y: turned to y up, its front to +z)"""
    import json
    import struct
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    blob = b[20 + n + 8:]

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        dt = np.dtype({5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]])
        st = v.get("byteStride", k * dt.itemsize)
        raw = np.frombuffer(blob, np.uint8, a["count"] * st, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(a["count"], st)
        return raw[:, :k * dt.itemsize].copy().view(dt).reshape(a["count"], k)

    pr = j["meshes"][0]["primitives"][0]
    p = acc(pr["attributes"]["POSITION"]).astype(np.float64)
    uv = acc(pr["attributes"]["TEXCOORD_0"]).astype(np.float64)
    tri = acc(pr["indices"]).reshape(-1, 3).astype(np.int64)
    p = np.c_[p[:, 0] - (p[:, 0].min() + p[:, 0].max()) / 2, p[:, 2], -p[:, 1]]
    return {"pos": p, "uv": np.c_[uv[:, 0], 1 - uv[:, 1]], "tri": tri}


def source(name: str) -> dict:
    """a garment as it came, in metres, without what is not it: the tee's other levels, the hat's chin cord"""
    file, unit, _, _ = GARMENTS[name]
    m = read_glb(CLOTHES / file) if file.endswith(".glb") else read_obj(CLOTHES / file)
    m["pos"] = m["pos"] * unit
    lab = pieces(m)
    if name == "hat":
        # (its cord and the cord's toggles are pieces of their own: the hat is its biggest)
        m = keep(m, lab == np.bincount(lab).argmax())
    return m


def decimated(name: str) -> dict:
    """a garment cut down to its share of triangles (cached by its file and the share)"""
    file, unit, ratio, _ = GARMENTS[name]
    path = CLOTHES / file
    h = hashlib.sha1(f"{path.stat().st_size}-{path.stat().st_mtime_ns}-{ratio}-{unit}-v{3 if name in SHIRT_MESHES else 1}".encode()).hexdigest()[:12]
    CACHE.mkdir(parents=True, exist_ok=True)
    out = CACHE / f"{name}-{h}.npz"
    if not out.exists():
        m = source(name)
        src = CACHE / f"{name}-{h}-in.npz"
        extra = {}
        if name in SHIRT_MESHES:
            # (a shirt's seams kept: where its panels meet (a place with more than one UV) and its open edges)
            pid, _ = welded(m["pos"], m["tri"])
            extra["k0"] = (np.bincount(pid)[pid] > 1) | rim(m["pos"], m["tri"])
        np.savez(src, count=1, p0=m["pos"], t0=m["tri"], uv0=m["uv"], r0=ratio, **extra)
        subprocess.run([BLENDER, "--background", "--factory-startup", "--python", str(Path(__file__).with_name("decimate.py")), "--", str(src), str(out)],
                       check=True, capture_output=True)
        src.unlink()
    d = np.load(out)
    return {"pos": d["p0"], "uv": d["uv0"], "nrm": d["n0"], "tri": d["t0"]}


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def section(pos: np.ndarray, y: float, sel: np.ndarray | None = None, band: float = 0.006) -> np.ndarray:
    """the middle of his cross-section at height `y` (of the vertices in `sel`): x, z, then half its width and depth"""
    m = np.abs(pos[:, 1] - y) < band
    if sel is not None:
        m &= sel
    p = pos[m]
    lo, hi = p.min(0), p.max(0)
    return np.array([(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2, (hi[0] - lo[0]) / 2, (hi[2] - lo[2]) / 2])


def tee(g: dict, pos: np.ndarray, J: np.ndarray) -> np.ndarray:
    """the tee on him: its collar round the foot of his neck, its length to his hips (its sleeves as made: dress()
    raises his arms to them)"""
    p = g["pos"].copy()
    collar = p[p[:, 1] > p[:, 1].max() - 0.06]
    cy, cz = collar[:, 1].mean(), (collar[:, 2].min() + collar[:, 2].max()) / 2
    neck = section(pos, J[3, 1] + 0.02, np.abs(pos[:, 0]) < 0.09)
    # (from the foot of his neck to 9 cm below his hip joints, the tee's collar to its hem)
    top = J[3, 1] + 0.025
    sy = (top - (J[11, 1] - 0.09)) / (cy - p[:, 1].min())
    sx = sy * 0.95
    return np.c_[p[:, 0] * sx, top + (p[:, 1] - cy) * sy, neck[1] + (p[:, 2] - cz) * sx]


def raises(g: np.ndarray, J: np.ndarray) -> list[float]:
    """how far up each of his arms goes to lie along the tee's sleeve (rad, left then right): from his shoulder joint,
    the sleeve's end's middle against his elbow"""
    out = []
    for side, (s, e) in ((1, (5, 6)), (-1, (8, 9))):
        sh, el = J[s], J[e]
        on = g[:, 0] * side > 0
        cuff = g[on & (np.abs(g[:, 0]) > np.abs(g[on, 0]).max() - 0.04)].mean(0)
        a_s = np.arctan2(abs(cuff[0]) - abs(sh[0]), sh[1] - cuff[1])
        a_a = np.arctan2(abs(el[0]) - abs(sh[0]), sh[1] - el[1])
        out.append(a_s - a_a)
    return out


#: room round his trunk inside the tee (m, over its whole width and its whole depth)
TEE_ROOM = 0.03


def girth(p: np.ndarray, body: np.ndarray, trunk: np.ndarray, sleeve: np.ndarray, armpit: float) -> np.ndarray:
    """the tee let out round his trunk: at each height (2 cm apart, from its hem to 4 cm under his shoulder joints, where
    it is whole round him), as wide and as deep as his trunk there and TEE_ROOM more, never narrower than it is nor over
    1.4 times (his size there the most of 10 cm round it), smoothed up its length, eased back to none at its collar, its
    sleeves taking the armpits' (to 1.15). Placed by its height alone it lay inside his chest and belly (20 to 25% too shallow), and the push made it of
    his body: a shell, its folds and hems gone, his arm out through its side (Kobina, 1 Nov 2026: "fix the t shirt too.
    it's broken especially the sleeves")"""
    b = body[trunk]
    t = p[~sleeve]
    ys = np.arange(t[:, 1].min() + 0.01, armpit - 0.04, 0.02)
    rows = []
    for y in ys:
        bb, tt = b[np.abs(b[:, 1] - y) < 0.012], t[np.abs(t[:, 1] - y) < 0.012]
        if len(bb) < 8 or len(tt) < 8:
            continue
        rows.append((y, np.ptp(bb[:, 0]), np.ptp(bb[:, 2]), np.ptp(tt[:, 0]), np.ptp(tt[:, 2]), (tt[:, 0].min() + tt[:, 0].max()) / 2,
                     (tt[:, 2].min() + tt[:, 2].max()) / 2))
    ys, bw, bd, tw, td, cx, cz = (np.array(c) for c in zip(*rows))
    # (his trunk's size at each height the most of 10 cm round it, the tee's its own there; smoothed up its length only
    # upwards: never less room than a height needs, nor a roomy height made roomier for a tight one's sake)
    most = lambda v: np.lib.stride_tricks.sliding_window_view(np.pad(v, 2, mode="edge"), 5).max(1)
    sm = lambda v, k: np.convolve(np.pad(v, k // 2, mode="edge"), np.ones(k) / k, mode="valid")
    nx, nz = np.clip((most(bw) + TEE_ROOM) / tw, 1.0, 1.4), np.clip((most(bd) + TEE_ROOM) / td, 1.0, 1.4)
    kx, kz = np.maximum(nx, sm(nx, 3)), np.maximum(nz, sm(nz, 3))
    cx, cz = sm(cx, 5), sm(cz, 5)
    top = p[:, 1].max()
    # (above the last height, eased back to as made by the collar; a sleeve as its armpit, to 1.15)
    ease_ = np.clip((p[:, 1] - ys[-1]) / max(top - ys[-1], 1e-6), 0, 1)
    fx = np.where(sleeve, min(kx[-1], 1.15), 1 + (np.interp(p[:, 1], ys, kx) - 1) * (1 - ease_))
    fz = np.where(sleeve, min(kz[-1], 1.15), 1 + (np.interp(p[:, 1], ys, kz) - 1) * (1 - ease_))
    ox, oz = np.interp(np.minimum(p[:, 1], ys[-1]), ys, cx), np.interp(np.minimum(p[:, 1], ys[-1]), ys, cz)
    out = p.copy()
    out[:, 0] = ox + (p[:, 0] - ox) * fx
    out[:, 2] = oz + (p[:, 2] - oz) * fz
    print("    the tee let out round his trunk (height: wide, deep): " + ", ".join(f"{y:.2f}: {a:.2f} {c:.2f}" for y, a, c in zip(ys[::3], kx[::3], kz[::3])))
    return out


#: each side's arm bones (the rig's: upper arm, forearm, hand; the right hand's prop)
ARMS = ((1, 5, (5, 6, 7)), (-1, 8, (8, 9, 10, 17)))


def lift(v: np.ndarray, W: np.ndarray, J: np.ndarray, up: list[float], back: bool = False) -> np.ndarray:
    """`v` with his arms raised `up` (rad each, out to the side, about the shoulder joints), as weights `W` carry each
    point with them; or (`back`) a point of the raised pose brought down again (the inverse of its blended turn)"""
    M = np.tile(np.eye(3), (len(v), 1, 1))
    t = np.zeros((len(v), 3))
    for (side, sh, bones), a in zip(ARMS, up):
        c, s = np.cos(side * a), np.sin(side * a)
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        w = W[:, list(bones)].sum(1)
        M += w[:, None, None] * (R - np.eye(3))
        t += w[:, None] * (J[sh] - R @ J[sh])
    if back:
        return np.linalg.solve(M, (v - t)[:, :, None])[:, :, 0]
    return np.einsum("nij,nj->ni", M, v) + t


def pants(g: dict, pos: np.ndarray, J: np.ndarray) -> np.ndarray:
    """the pants on him: the waistband at his waist, each leg's middle along his (the crotch to the hem, a line each),
    as wide as his hips and his legs with room, the hem on his shoe"""
    p = g["pos"].copy()
    top, hem = p[:, 1].max(), p[:, 1].min()
    waist, foot = J[0, 1] + 0.065, 0.045
    sy = (waist - foot) / (top - hem)
    y = foot + (p[:, 1] - hem) * sy
    # (the pants' own crotch and knee: where their legs part, and a third of the way up from the hem)
    crotch = hem + 0.72 * (top - hem)
    ph = section(p, hem + 0.92 * (top - hem), band=0.012)
    bh = section(pos, foot + 0.92 * (waist - foot), np.abs(pos[:, 0]) < 0.17)
    kx, kz = bh[2] / ph[2] * 1.06, bh[3] / ph[3] * 1.06
    hip = np.c_[p[:, 0] * kx, y, bh[1] + (p[:, 2] - ph[1]) * kz]
    legs = hip.copy()
    for side in (1, -1):
        on = p[:, 0] * side > 0
        pt, pb = section(p, crotch - 0.05, on, 0.012), section(p, hem + 0.02, on, 0.012)
        yt, yb = foot + (crotch - 0.05 - hem) * sy, foot + 0.02 * sy
        ht = section(pos, yt, (pos[:, 0] * side > 0.005) & (np.abs(pos[:, 0]) < 0.17))
        hb = section(pos, max(yb, 0.12), (pos[:, 0] * side > 0.005))
        t = np.clip((p[:, 1] - (hem + 0.02)) / (crotch - 0.05 - hem - 0.02), 0, 1)[on]
        cp = np.outer(1 - t, pb[:2]) + np.outer(t, pt[:2])
        ch = np.outer(1 - t, hb[:2]) + np.outer(t, ht[:2])
        # (round the leg: as wide as his thigh with 25% to spare at the top, the hem as the pants have it)
        k = (1 - t) * 1.0 + t * (ht[2] / pt[2] * 1.25)
        legs[on, 0] = ch[:, 0] + (p[on, 0] - cp[:, 0]) * k
        legs[on, 2] = ch[:, 1] + (p[on, 2] - cp[:, 1]) * k
    # (the hips' fit above the crotch, the legs' below; and along the middle near the crotch, where the two legs' fits
    # would pull the fly and the seat apart, the hips')
    b = np.maximum(smooth((p[:, 1] - (crotch - 0.08)) / 0.12), (1 - smooth(np.abs(p[:, 0]) / 0.045)) * smooth((p[:, 1] - (crotch - 0.2)) / 0.1))[:, None]
    return b * hip + (1 - b) * legs


#: how far under his bare soles his shoes' soles are
SHOE_UNDER = 0.004


def shoes(g: dict, pos: np.ndarray, J: np.ndarray) -> np.ndarray:
    """a shoe on each foot: along his foot (heel to toe, as his feet turn out), 3 cm longer than it, its sole under his"""
    p = g["pos"].copy()
    out = p.copy()
    sole = pos[:, 1].min()
    for side in (1, -1):
        on = p[:, 0] * side > 0
        f = pos[(pos[:, 1] < sole + 0.035) & (pos[:, 0] * side > 0.03)]
        c = f[:, [0, 2]].mean(0)
        u, s_, vt = np.linalg.svd(f[:, [0, 2]] - c, full_matrices=False)
        ax = vt[0] if vt[0][1] > 0 else -vt[0]
        along = (f[:, [0, 2]] - c) @ ax
        heel, toe = along.min(), along.max()
        q = p[on]
        sc = q.mean(0)
        k = (toe - heel + 0.03) / (q[:, 2].max() - q[:, 2].min())
        lz = (q[:, 2] - q[:, 2].min()) * k - 0.02 + heel
        lx = (q[:, 0] - sc[0]) * k * 1.05
        across = np.array([ax[1], -ax[0]])
        xz = c + np.outer(lz, ax) + np.outer(lx, across)
        out[on] = np.c_[xz[:, 0], sole - SHOE_UNDER + (q[:, 1] - q[:, 1].min()) * k, xz[:, 1]]
        print(f"    a shoe {np.degrees(np.arctan2(ax[0], ax[1])) * side:.0f} degrees out, {k:.2f} times its size")
    return out


def hat(g: dict, pos: np.ndarray, J: np.ndarray) -> np.ndarray:
    """the hat on his head: its crown over the top of it, as wide and deep as his head where its brim begins"""
    p = g["pos"].copy()
    crown = p[:, 1].max()
    top = pos[:, 1].max()
    brim = p[:, 1].min() + 0.06
    hs = section(pos, top - (crown - brim) - 0.0, np.abs(pos[:, 0]) < 0.12)
    cs = section(p, brim + 0.03, band=0.008)
    kx, kz = (hs[2] + 0.012) / cs[2], (hs[3] + 0.012) / cs[3]
    return np.c_[p[:, 0] * kx, top + 0.008 + (p[:, 1] - crown), hs[1] + (p[:, 2] - cs[1]) * kz]


#: put on in this order, each over his body and those before it (the pants' hems over the shoes, the tee out over the
#: pants)
PLACE = {"shoes": shoes, "pants": pants, "tee": tee, "hat": hat}


def welded(pos: np.ndarray, tri: np.ndarray) -> tuple[np.ndarray, int]:
    pid = np.unique(np.round(pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    return pid, int(pid.max()) + 1


def normals(pos: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """smooth normals, across the UV seams"""
    pid, n = welded(pos, tri)
    t = pid[tri]
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    vn = np.zeros((n, 3))
    np.add.at(vn, t.ravel(), np.repeat(fn, 3, axis=0))
    vn = vn[pid]
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)


def rim(pos: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """the vertices on the mesh's open edges"""
    pid, n = welded(pos, tri)
    t = pid[tri]
    d = np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1)
    _, inv, cnt = np.unique(d, axis=0, return_inverse=True, return_counts=True)
    on = np.zeros(n, bool)
    on[d[cnt[inv.reshape(-1)] == 1].ravel()] = True
    return on[pid]


def closest(q: np.ndarray, pos: np.ndarray, tri: np.ndarray, nrm: np.ndarray, k: int = 12, which: bool = False):
    """for each point of `q`, the nearest point on the mesh and the mesh's normal there (its corners' blended), from the
    `k` triangles whose middles are nearest (`which`: and that triangle)"""
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    _, cand = cKDTree((a + b + c) / 3).query(q, k=min(k, len(tri)))
    best = np.full(len(q), np.inf)
    pt, nn = np.zeros_like(q), np.zeros_like(q)
    hit = np.zeros(len(q), np.int64)
    for j in range(cand.shape[1]):
        t = cand[:, j]
        A, B, C = a[t], b[t], c[t]
        # (the point in the triangle's plane, its barycentric place clamped onto the triangle)
        e0, e1, v = B - A, C - A, q - A
        d00, d01, d11 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1)
        d20, d21 = (v * e0).sum(1), (v * e1).sum(1)
        den = np.maximum(d00 * d11 - d01 * d01, 1e-18)
        w1 = np.clip((d11 * d20 - d01 * d21) / den, 0, 1)
        w2 = np.clip((d00 * d21 - d01 * d20) / den, 0, 1)
        sm = w1 + w2
        w1, w2 = w1 / np.maximum(sm, 1), w2 / np.maximum(sm, 1)
        p = A + e0 * w1[:, None] + e1 * w2[:, None]
        d = np.linalg.norm(q - p, axis=1)
        better = d < best
        best[better] = d[better]
        pt[better] = p[better]
        hit[better] = t[better]
        w0 = 1 - w1 - w2
        n = nrm[tri[t, 0]] * w0[:, None] + nrm[tri[t, 1]] * w1[:, None] + nrm[tri[t, 2]] * w2[:, None]
        nn[better] = n[better]
    nn = nn / (np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12)
    return (pt, nn, hit) if which else (pt, nn)


def push(g: np.ndarray, tri: np.ndarray, layers: list, rounds: int = 6, spread: int = 0, poke: np.ndarray | None = None) -> np.ndarray:
    """a garment's vertices that are inside what it goes over (each of `layers`: positions, normals, triangles, the gap
    to keep from it, and which of the garment's vertices it moves, or None for all) or closer to it than its gap moved
    out along its normal, and eased among their neighbours so the cloth does not crease where it was pushed. With
    `spread`, the moves themselves are eased over the cloth (that many steps a round, over more rounds) and the cloth's
    own shape kept: its hems, folds and seams move as one (eased positions made the tee's sleeves' hems ragged); and
    with `poke` (which of the first layer's points may) what comes out through the middle of its triangles too"""
    if spread:
        return push_spread(g, tri, layers, rounds, spread, poke)
    g = g.copy()
    pid, n = welded(g, tri)
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    moved = np.zeros(len(g), bool)
    for r in range(rounds):
        for lp, ln, lt, gap, which, *deep in layers:
            pt, nn = closest(g, lp, lt, ln)
            s = np.einsum("ij,ij->i", g - pt, nn)
            # (only what is near it, unless the layer says how deep: a point far inside is another part of him, or the
            # far side of a leg)
            under = (s < gap) & (s > -(deep[0] if deep else 0.06)) & (True if which is None else which)
            g[under] += (gap - s[under])[:, None] * nn[under]
            moved |= under
        if r < rounds - 1:
            pp = np.zeros((n, 3))
            pp[pid] = g
            near = np.zeros(n, bool)
            near[pid[moved]] = True
            near = near | (A @ near.astype(float) > 0)
            pp[near] = 0.5 * pp[near] + 0.5 * (A @ pp)[near] / deg[near, None]
            g = pp[pid]
    print(f"    {moved.sum()} of {len(g)} vertices pushed out")
    return g


#: how close each garment hangs: cloth further off his skin than `near` comes in by `pull` of the rest (it hangs; it does
#: not stand out stiff as the model's mannequin filled it)
DRAPE = {"tee": (0.04, 0.5), "pants": (0.035, 0.4)}


#: how firmly a garment keeps to its fitted shape against its own detail coming back (keep_detail)
HOLD = 0.08


def keep_detail(placed: np.ndarray, fitted: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """a garment fitted to him (draped, pushed out of him: both smooth it) with its own detail back: each vertex's place
    against its neighbours' as placed (its pocket flaps, buttons, seams and folds) kept, the whole as fitted (a
    least-squares fit: the uniform Laplacian of the placed mesh, held to the fitted one by HOLD). Without it the
    trousers came out as smooth as a sock (Kobina, 1 Nov 2026: "it lost a lot of detail")"""
    pid, n = welded(placed, tri)
    P, Fp = np.zeros((n, 3)), np.zeros((n, 3))
    P[pid], Fp[pid] = placed, fitted
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    r, c = A.nonzero()
    L = identity(n, format="csr") - coo_matrix(((1 / deg)[r], (r, c)), shape=(n, n)).tocsr()
    M = (L.T @ L + HOLD * identity(n, format="csr")).tocsc()
    D = L @ P
    X = np.column_stack([spsolve(M, L.T @ D[:, k] + HOLD * Fp[:, k]) for k in range(3)])
    out = X[pid]
    d = np.linalg.norm(out - fitted, axis=1)
    print(f"    its own detail back: {np.median(d) * 1000:.1f} mm from the fitted shape (median), {d.max() * 1000:.0f} mm at most")
    return out


def push_spread(g: np.ndarray, tri: np.ndarray, layers: list, rounds: int, spread: int, poke: np.ndarray | None = None) -> np.ndarray:
    """push, the cloth's own shape kept: each round what of it is inside a layer (or nearer than its gap) is moved out by
    a field of moves eased `spread` steps over the cloth from where they are needed, until nothing is (or `rounds`)"""
    pid, n = welded(g, tri)
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    P = np.zeros((n, 3))
    P[pid] = g
    moved = np.zeros(n, bool)
    left = 0
    edge = rim(g, tri)[tri].any(1)
    for r in range(rounds):
        cur = P[pid]
        need = np.zeros((n, 3))
        hit = np.zeros(n, bool)
        # (what of the first layer comes out through the middle of one of its triangles, too big for its corners to
        # feel: his shoulder through the tee's coarse top; those corners moved out, not where it is an open edge's (a
        # hand beside a hem); only the points `poke` names, his trunk: his arms would balloon the sleeves (through their
        # big triangles) and, down, the tee's sides beside them)
        gn = normals(cur, tri)
        if np.einsum("ij,ij->i", gn, cur - cur.mean(0)).mean() < 0:
            gn = -gn
        gtree = cKDTree(cur)
        for lp, ln, lt, gap, which, *deep in layers[:1] if poke is not None else []:
            near = (gtree.query(lp, distance_upper_bound=0.05)[0] < 0.05) & poke
            if not near.any():
                continue
            pt, nn, ti = closest(lp[near], cur, tri, gn, which=True)
            s = np.einsum("ij,ij->i", lp[near] - pt, nn)
            # (and facing the way the cloth over it does: not his arm beside the tee's side, a hand beside its hem)
            facing = np.einsum("ij,ij->i", ln[near], nn) > 0.3
            out_ = (s > -gap) & (s < 0.05) & ~edge[ti] & facing
            for k in np.flatnonzero(out_):
                mv = (s[k] + gap) * nn[k]
                for v in pid[tri[ti[k]]]:
                    if np.linalg.norm(mv) > np.linalg.norm(need[v]):
                        need[v] = mv
                    hit[v] = True
        for lp, ln, lt, gap, which, *deep in layers:
            pt, nn = closest(cur, lp, lt, ln)
            s = np.einsum("ij,ij->i", cur - pt, nn)
            under = (s < gap) & (s > -(deep[0] if deep else 0.06)) & (True if which is None else which)
            mv = np.zeros((len(cur), 3))
            mv[under] = (gap - s[under])[:, None] * nn[under]
            # (each welded place its largest move)
            big = np.zeros(n)
            np.maximum.at(big, pid, np.linalg.norm(mv, axis=1))
            take = np.linalg.norm(mv, axis=1) >= big[pid] - 1e-12
            need[pid[take & under]] = np.maximum(np.abs(need[pid[take & under]]), np.abs(mv[take & under])) * np.sign(mv[take & under])
            hit[pid[under]] = True
        left = int(hit.sum())
        if not left:
            break
        moved |= hit
        # (the moves eased over the cloth: where one is needed, it is kept at least that; round it, it fades)
        D = need.copy()
        for _ in range(spread):
            D = 0.5 * D + 0.5 * (A @ D) / deg[:, None]
            D[hit] = np.where(np.abs(D[hit]) > np.abs(need[hit]), D[hit], need[hit])
        P += D
    print(f"    {moved.sum()} of {n} places moved out, the moves eased over the cloth ({left} still in after {rounds} rounds)")
    return P[pid]


def drape(g: np.ndarray, body: np.ndarray, near: float, pull: float) -> np.ndarray:
    tree = cKDTree(body)
    d, k = tree.query(g)
    far = d > near
    v = g[far] - body[k[far]]
    g = g.copy()
    g[far] = body[k[far]] + v / d[far, None] * (near + (d[far, None] - near) * (1 - pull))
    return g


def under(body: np.ndarray, bn: np.ndarray, g: np.ndarray, tri: np.ndarray, reach: float = 0.07, both: bool = False) -> np.ndarray:
    """his vertices whose way out (their normal) runs into the garment within `reach`: the skin it covers (`both`: or
    whose way in does: what lies where the garment is, over or through it)"""
    return np.isfinite(hits(body, bn, g, tri, reach, both)[0])


def hits(body: np.ndarray, bn: np.ndarray, g: np.ndarray, tri: np.ndarray, reach: float = 0.07, both: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """as under: each vertex's nearest meeting with the garment along its normal within `reach`, its distance (inf: none;
    as far either way with `both`) and the garment's triangle met (-1)"""
    a, b, c = g[tri[:, 0]], g[tri[:, 1]], g[tri[:, 2]]
    cen = (a + b + c) / 3
    size = np.max(np.linalg.norm(np.stack([a, b, c], 1) - cen[:, None], axis=2), 1).max()
    near = cKDTree(cen).query_ball_point(body, reach + size)
    vi = np.repeat(np.arange(len(body)), [len(x) for x in near])
    ti = np.concatenate([np.array(x, np.int64) for x in near]) if len(vi) else np.zeros(0, np.int64)
    # (Moller-Trumbore, for every pair at once)
    e1, e2 = (b - a)[ti], (c - a)[ti]
    o, dvec = body[vi], bn[vi]
    pv = np.cross(dvec, e2)
    det = np.einsum("ij,ij->i", e1, pv)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    tv = o - a[ti]
    u = np.einsum("ij,ij->i", tv, pv) * inv
    qv = np.cross(tv, e1)
    v = np.einsum("ij,ij->i", dvec, qv) * inv
    t = np.einsum("ij,ij->i", e2, qv) * inv
    ok &= (u >= 0) & (v >= 0) & (u + v <= 1) & (t > (-reach if both else -0.01)) & (t < reach)
    d = np.abs(t[ok]) if both else np.maximum(t[ok], 0)
    # (the nearest written last)
    order = np.argsort(-d)
    dist = np.full(len(body), np.inf)
    face = np.full(len(body), -1)
    dist[vi[ok][order]] = d[order]
    face[vi[ok][order]] = ti[ok][order]
    return dist, face


def dress(b: dict, J: np.ndarray, W: np.ndarray) -> dict:
    """`b`: his standing body in the game's metres (pos, nrm, uv, tri); `J`: his joints (the rig's 18) there; `W`: his
    weights (rig.weights). Each garment comes back with its own weights (W), his where it lies: each shirt's (SHIRTS:
    shirt) from his body with his arms raised into its sleeves, the pants' and shoes' from his trunk (not his hands
    beside them), the hat's all his head's. Clothes keep off his arms only in a shirt's sleeves. What they hide of his
    body and of the pants' top is marked (`cond`, by triangles) and by which garment (`by`, by vertices: "other" the
    pants and shoes, else a shirt)"""
    out = {}
    pos, bn = b["pos"], b["nrm"]
    arm = W[:, 5:11].sum(1) > 0.5
    trunk = b["tri"][~arm[b["tri"]].any(1)]
    ti = np.flatnonzero(~arm)
    # (what he has on so far: his body, then each garment over it)
    layers = [(pos, bn, trunk, GAP, None)]
    covered = np.zeros(len(pos), bool)
    by = {}
    for name, place in PLACE.items():
        if name == "tee":
            # (each shirt on him alone, over his body; the pants' top in under each)
            for key in SHIRT_MESHES:
                out[key], by[key] = shirt(key, b, J, W, arm)
                tuck(out["pants"], out[key], key)
            continue
        g = decimated(name)
        print(f"  {name}: {len(g['tri'])} triangles")
        p = place(g, pos, J)
        placed = p
        if name in DRAPE:
            p = drape(p, pos[~arm], *DRAPE[name])
        if name == "hat":
            # (his scalp stays: the hat stands a little off it, and a cut edge would show under the brim)
            p = clear(p, pos, bn, b["tri"])
        elif name == "shoes":
            # (stiff: whole as shoes puts them, never pushed vertex by vertex as cloth is: pushed, their soles'
            # stripes zigzagged and their collars tore (Kobina, 1 Nov 2026: "the shoes are also completely broken").
            # Where his foot comes through one he sizes it by its rings: "if the foot pokes it I can adjust it with
            # manual sizing and positioning")
            covered |= under(pos, bn, p, g["tri"])
        else:
            p = push(p, g["tri"], layers)
            if name == "pants":
                p = keep_detail(placed, p, g["tri"])
            covered |= under(pos, bn, p, g["tri"])
        if name == "hat":
            gw = np.zeros((len(p), W.shape[1]))
            gw[:, 4] = 1
        else:
            gw = ease(W[ti[cKDTree(pos[ti]).query(p, k=4)[1]]].mean(1), p, g["tri"], 4)
        nrm = normals(p, g["tri"])
        # (a garment's own normals face out of it)
        if np.einsum("ij,ij->i", nrm, p - p.mean(0)).mean() < 0:
            nrm = -nrm
            g = dict(g, tri=g["tri"][:, ::-1])
        out[name] = {"pos": p, "nrm": nrm, "uv": g["uv"], "tri": g["tri"], "W": gw}
        if name == "pants":
            out[name].update(cond=np.zeros(len(g["tri"]), bool), by={})
        layers.append((p, nrm, g["tri"], GAP_OVER, None))
    out["pants"]["nrm"] = normals(out["pants"]["pos"], out["pants"]["tri"])
    # and all of him below the pants' waistband that his feet join: inside the pants and shoes
    pid, n = welded(pos, b["tri"])
    t = pid[b["tri"]]
    pl = np.zeros(n)
    pl[pid] = pos[:, 1]
    cut = out["pants"]["pos"][:, 1].max() - 0.04
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    e = e[(pl[e[:, 0]] < cut) & (pl[e[:, 1]] < cut)]
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
    covered |= (lab[pid] == lab[pid[np.argmin(pos[:, 1])]]) & (pos[:, 1] < cut)
    # (kept, marked: drawn only where an edit of the clothes uncovers it (Kobina, 31 Oct 2026: "keep the skin so it shows
    # beneath the clothing when it appears. with appropriate culling"))
    # (what each shirt covers, and what the pants and shoes do: the game tests each by its own garment, so a shirt not
    # worn uncovers what it alone covered)
    anyc = covered | np.any([by[k] for k in by], 0)
    cond = anyc[b["tri"]].all(1)
    print(f"  his body under them hidden: {len(b['tri'])} -> {(~cond).sum()} triangles drawn with nothing on, "
          + ", ".join(f"{k} {(~(covered | by[k])[b['tri']].all(1)).sum()}" for k in by))
    out["body"] = dict(b, cond=cond, by={"other": covered, **by})
    return out


def shirt(key: str, b: dict, J: np.ndarray, W: np.ndarray, arm: np.ndarray) -> tuple[dict, np.ndarray]:
    """a shirt on him (its mesh in GARMENTS, by SHIRTS' key), and which of his vertices it covers: placed (tee), let
    out round his trunk (girth) with his arms raised into its sleeves, hung (drape), pushed out of him (push, its own
    shape kept), brought down with his arms and pushed out of him again. Its weights are his body's with his arms raised
    (the sleeves his arms', its sides his trunk's); it covers his arms only above its sleeves' hems"""
    pos, bn = b["pos"], b["nrm"]
    g = decimated(key)
    print(f"  {key}: {len(g['tri'])} triangles")
    p = tee(g, pos, J)
    p = chest(p, g["tri"], pos, pos[~arm], J)
    up = raises(p, J)
    lp = lift(pos, W, J, up)
    # (let out round his trunk, then his arms raised again into its sleeves where they now are)
    sleeve = W[cKDTree(lp).query(p)[1], 5:11].sum(1) > 0.5
    p = girth(p, lp, ~arm, sleeve, J[5, 1])
    up = raises(p, J)
    print(f"    his arms raised {np.degrees(up[0]):.0f} and {np.degrees(up[1]):.0f} degrees into its sleeves")
    lp = lift(pos, W, J, up)
    ln = normals(lp, b["tri"])
    p = onto_arms(p, g["tri"], J, up)
    p = drape(p, lp, *DRAPE["tee"])
    # (over his body; not over the pants' top, which goes in under it after: pushed out of the pants too, its hem took a
    # tooth)
    p = push(p, g["tri"], [(lp, ln, b["tri"], GAP, None)], rounds=14, spread=6, poke=~arm)
    # (to 12 cm: a shirt hangs further off his back and sides than the pants do off his legs; the game tests each
    # covered vertex against the cloth over it anyway)
    covered = under(lp, ln, p, g["tri"], reach=0.12)
    gw = weights(p, g["tri"], lp, W, float(J[0][1]))
    p = lift(p, gw, J, up, back=True)
    # (brought down with his arms it goes with them a little otherwise than his skin under it, by its shoulders and
    # sleeves: eased out of him again)
    p = push(p, g["tri"], [(pos, bn, b["tri"], GAP, None)], rounds=10, spread=6, poke=~arm)
    # (never his arms below the sleeves)
    covered &= ~arm | (pos[:, 1] > p[gw[:, 5:11].sum(1) > 0.5, 1].min() + 0.02)
    nrm = normals(p, g["tri"])
    tri = g["tri"]
    if np.einsum("ij,ij->i", nrm, p - p.mean(0)).mean() < 0:
        nrm, tri = -nrm, tri[:, ::-1]
    return {"pos": p, "nrm": nrm, "uv": g["uv"], "tri": tri, "W": gw}, covered


def chest(p: np.ndarray, tri: np.ndarray, body: np.ndarray, trunk: np.ndarray, J: np.ndarray) -> np.ndarray:
    """a shirt widened to his shoulders (as wide as he is across his shoulders' tops, 4 cm under his shoulder joints,
    and 2 cm more) and deepened to his chest (front to back, 4 to 12 cm under them, TEE_ROOM more), all of it about its
    middle (its sleeves' panels widened alike but deepened to 1.6 times at most: deepened three times with a flat
    shirt's body they puffed out), and its middle there moved onto his: its own proportions are a slimmer man's than his, and scaled to his
    length the shirts lay 5 cm inside his chest and 3 cm inside his shoulders, which pushed out of him tore them. girth
    then lets each height out further where it needs it"""
    ys = J[5, 1] - np.array([0.04, 0.08, 0.12])
    band = lambda q, y: q[np.abs(q[:, 1] - y) < 0.012]
    mid = lambda v: (v.min() + v.max()) / 2
    kx = np.clip((np.ptp(band(body, ys[0])[:, 0]) + 0.02) / np.ptp(band(p, ys[0])[:, 0]), 1.0, 1.3)
    kz, dz = 1.0, []
    for y in ys:
        b, t = band(trunk, y), band(p, y)
        t = t[np.abs(t[:, 0] - mid(t[:, 0])) < np.ptp(b[:, 0]) / 2 + 0.02]
        kz = max(kz, (np.ptp(b[:, 2]) + TEE_ROOM) / np.ptp(t[:, 2]))
        dz.append(mid(b[:, 2]) - mid(t[:, 2]))
    # (a shirt laid flat, as the one on its hanger, up to three times its depth)
    kz = min(kz, 3.0)
    t = band(p, ys[1])
    cx, cz = mid(t[:, 0]), mid(t[:, 2])
    print(f"    widened {kx:.2f} to his shoulders, deepened {kz:.2f} to his chest and moved {np.mean(dz) * 100:.1f} cm forward")
    # (its sleeves' panels to 1.6 at most, eased into the body's along them)
    left, right = panels(p, tri)
    sl = left | right
    k = np.where(sl, min(kz, 1.6), kz)
    pid, _ = welded(p, tri)
    big = np.zeros(pid.max() + 1)
    np.maximum.at(big, pid, k)
    k = big[pid]
    for _ in range(6):
        k = np.where(sl & (k < kz), ease(k[:, None], p, tri, 1)[:, 0], k)
    z = cz + (p[:, 2] - cz) * k
    return np.c_[cx + (p[:, 0] - cx) * kx, p[:, 1], z + np.mean(dz)]


def panels(p: np.ndarray, tri: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """a shirt's sleeves, his left's and his right's: its own panels (a UV island of the cut mesh, a vertex for each place
    and UV) that keep to one side of him, their inner edges past 10 cm out"""
    n = len(p)
    e = np.r_[tri[:, [0, 1]], tri[:, [1, 2]]]
    isl = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
    lo, hi = np.full(isl.max() + 1, np.inf), np.full(isl.max() + 1, -np.inf)
    np.minimum.at(lo, isl, p[:, 0])
    np.maximum.at(hi, isl, p[:, 0])
    return lo[isl] > 0.1, hi[isl] < -0.1


def onto_arms(p: np.ndarray, tri: np.ndarray, J: np.ndarray, up: list[float]) -> np.ndarray:
    """each sleeve laid along his arm, raised `up` (rad, as lift): its line (from its armhole's middle, where it is sewn
    to the body's panels, to its cuff's, its open edge) turned and moved onto his arm's (shoulder, elbow, wrist; a
    sleeve's length along it as it has it), each point kept where it was round the line, by none at the armhole and all
    of it from 6 cm down the sleeve. The shirts were draped on a mannequin whose arms bend forward: a long sleeve hung
    beside his straight arm, not round it, and pushing cloth out of him cannot bring it round"""
    left, right = panels(p, tri)
    pid, _ = welded(p, tri)
    edge = rim(p, tri)
    out = p.copy()
    for side, sl, (sh, el, hand), a in ((1, left, (5, 6, 7), up[0]), (-1, right, (8, 9, 10), up[1])):
        if sl.sum() < 20:
            continue
        c, s_ = np.cos(side * a), np.sin(side * a)
        R = np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]])
        A = [J[sh], J[sh] + R @ (J[el] - J[sh]), J[sh] + R @ (J[hand] - J[sh])]
        # (its armhole: its points sewn to another panel; its cuff: its points on an open edge, the lowest loop's)
        seam = sl & np.isin(pid, pid[~sl])
        cuff = sl & edge & ~seam
        if seam.sum() < 4 or cuff.sum() < 4:
            continue
        top, end = p[seam].mean(0), p[cuff].mean(0)
        L = np.linalg.norm(end - top)
        u = (end - top) / L
        q = p[sl]
        t = (q - top) @ u
        r = q - top - np.outer(t, u)
        # (along his arm: from the point of his upper arm's line nearest the armhole's middle, by the sleeve's length)
        seg = A[1] - A[0]
        a0 = A[0] + seg * np.clip((top - A[0]) @ seg / (seg @ seg), -0.3, 1.0)
        l1, l2 = np.linalg.norm(A[1] - a0), np.linalg.norm(A[2] - A[1])
        d1, d2 = (A[1] - a0) / l1, (A[2] - A[1]) / l2
        tt = np.maximum(t, 0)
        on = np.where(tt[:, None] < l1, a0 + tt[:, None] * d1, A[1] + (tt - l1)[:, None] * d2)
        # (round the line: turned as the sleeve's line is onto the arm's there)
        Ra, Rb = build_align(u, d1), build_align(u, d2)
        rr = np.where((tt < l1)[:, None], r @ Ra.T, r @ Rb.T)
        target = on + rr + np.minimum(t, 0)[:, None] * d1
        f = smooth(t / 0.06)[:, None]
        out[sl] = q + f * (target - q)
        print(f"    a sleeve laid along his arm: {L * 100:.0f} cm long, turned {np.degrees(np.arccos(np.clip(u @ d1, -1, 1))):.0f} degrees, "
              f"its armhole {np.linalg.norm(a0 - top) * 100:.1f} cm off his arm's line")
    # (the sleeves' points as one at their seams: the panels' copies of a place moved alike)
    P = np.zeros((pid.max() + 1, 3))
    cnt = np.zeros(pid.max() + 1)
    np.add.at(P, pid, out)
    np.add.at(cnt, pid, 1)
    return P[pid] / cnt[pid, None]


def build_align(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """the least turn taking direction a onto direction b"""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def weights(p: np.ndarray, tri: np.ndarray, lp: np.ndarray, W: np.ndarray, low: float | None = None) -> np.ndarray:
    """a shirt's weights, his arms raised into it (`lp`): a sleeve's (panels) his arm's on that side, the rest his
    trunk's, each his 4 nearest such vertices', eased twice over the cloth (welded: across the armholes' seams). Taken
    from his nearest skin whatever it was, the back of a sleeve by the armpit took his back's, the arms came down
    through them, and eased more, the sleeves took half their weight from his trunk and followed his arms only half way
    when they were turned onto skeleton 2's. `low`: the height of his hips' joint"""
    left, right = panels(p, tri)
    out = np.zeros((len(p), W.shape[1]))
    for cloth, skin in ((left, W[:, 5:8].sum(1) > 0.5), (right, W[:, [8, 9, 10, 17]].sum(1) > 0.5), (~left & ~right, W[:, 5:11].sum(1) < 0.5)):
        if cloth.any():
            k = np.flatnonzero(skin)
            out[cloth] = W[k[cKDTree(lp[k]).query(p[cloth], k=4)[1]]].mean(1)
    print(f"    its sleeves' panels: {left.sum()} and {right.sum()} vertices")
    w = ease(out, p, tri, 2)
    if low is None:
        return w
    # (what hangs below his waist, over his hips and the tops of his thighs: eased thirty rounds more, so its hem goes with
    # his legs as one curve; taken vertex by vertex from the skin under it, a corner of the hem went with a thigh and
    # the cloth beside it with his hips, and stood out as a torn flap when he ran)
    k = (smooth((low + 0.10 - p[:, 1]) / 0.10) * (~left & ~right))[:, None]
    # (all the way with a thigh where the skin under it goes: held back to six tenths, the thigh came through the hem
    # as he ran)
    return w * (1 - k) + ease(w, p, tri, 30) * k


def tuck(pa: dict, te: dict, key: str) -> None:
    """the pants' top under a shirt: what of it is above the shirt's hem (its lowest in each of 36 ways round him, less 3
    cm) and stands out through it goes in under it, as a shirt hangs over the pants; and what of them is 2 cm or more
    over the hem is not drawn while that shirt covers it (their low triangles' big faces would cut through its curve):
    kept, marked (`cond`, and `by` the shirt), for the game to draw when an edit uncovers it or he wears another shirt
    (build.py level, rings.py cover)"""
    # (round the middle of the shirt's hem)
    c = te["pos"][te["pos"][:, 1] < te["pos"][:, 1].min() + 0.05][:, [0, 2]].mean(0)
    way = lambda q: ((np.arctan2(q[:, 2] - c[1], q[:, 0] - c[0]) + np.pi) / (2 * np.pi) * 36).astype(int) % 36
    hem = np.full(36, np.inf)
    np.minimum.at(hem, way(te["pos"]), te["pos"][:, 1])
    hem = np.minimum(hem, np.minimum(np.roll(hem, 1), np.roll(hem, -1)))
    up = pa["pos"][:, 1] > hem[way(pa["pos"])] - 0.03
    pt, nn = closest(pa["pos"][up], te["pos"], te["tri"], te["nrm"])
    # (the shirt's way out there is away from his middle: where one of its triangles is folded over its normal faces in,
    # the pants under it read as standing out of it, and were pushed out through it: a black tooth at his hip)
    rad = pt[:, [0, 2]] - c
    nn = np.where((nn[:, 0] * rad[:, 0] + nn[:, 2] * rad[:, 1] < 0)[:, None], -nn, nn)
    sd = np.einsum("ij,ij->i", pa["pos"][up] - pt, nn)
    out_ = sd > -GAP_OVER
    q = pa["pos"].copy()
    moved = q[up]
    moved[out_] -= (sd[out_] + GAP_OVER)[:, None] * nn[out_]
    q[up] = moved
    cen = q[pa["tri"]].mean(1)
    hid = cen[:, 1] >= hem[way(cen)] + 0.02
    pa["pos"] = q
    pa["cond"] = pa["cond"] | hid
    pa["by"][key] = np.isin(np.arange(len(q)), pa["tri"][hid])
    print(f"    {out_.sum()} of the pants' vertices under it taken in, {hid.sum()} of their triangles under it hidden")


def loose(name: str, pos: np.ndarray, si: np.ndarray, sw: np.ndarray, H: np.ndarray) -> np.ndarray:
    """how loose each vertex of a garment hangs, 0 .. 1, for the wind on it (src/npc/materials.ts heroMaterial): a
    shirt's trunk from nothing at his armpits to all at its hem, its sleeves from nothing at the shoulder to four tenths
    a forearm's length down (a long sleeve no more than that), his trouser legs from nothing at his hips to a quarter
    from mid thigh down; his shoes and hat none. `si`, `sw`: its vertices' bones and their shares; `H`: his joints"""
    n = len(pos)
    if name not in ("tee", "pants"):
        return np.zeros(n)
    y = pos[:, 1]
    if name == "pants":
        return 0.25 * smooth((H[0][1] - 0.08 - y) / 0.22)
    arm = (sw * (np.isin(si, (5, 6, 7, 8, 9, 10, 17)))).sum(1)
    pit = min(H[5][1], H[8][1]) - 0.10
    trunk = smooth((pit - y) / max(pit - y.min(), 0.05))
    off = np.minimum(np.linalg.norm(pos - H[5], axis=1), np.linalg.norm(pos - H[8], axis=1))
    sleeve = 0.4 * smooth((off - 0.05) / 0.22)
    a = smooth((arm - 0.2) / 0.5)
    return trunk * (1 - a) + sleeve * a


#: how far a shirt is kept off the pants under it (m): at 8 mm the pants' folds still came through it as he ran
GAP_HEM = 0.015


def over_pants(te: dict, pa: dict, log=print) -> None:
    """a shirt made to go with the pants under it. Below the pants' top each of its vertices takes the pants' weights
    at the nearest point of them (eased three rounds; twelve where it hangs 3 cm or more off them, so the cloth in front
    of his crotch goes with neither thigh alone) and is kept GAP_HEM outside them. With its weights from his skin and
    eased over its own uneven triangles, the shirt and the pants a few millimetres under it moved a little differently
    by his hips as he ran, and the pants came through the shirt in teeth all along its hem (Kobina, 19 Nov 2026:
    the "ragged hem")"""
    p, W = te["pos"].copy(), te["W"]
    pn = normals(pa["pos"], pa["tri"])
    pt, _, hit = closest(p, pa["pos"], pa["tri"], pn, which=True)
    T = pa["tri"][hit]
    A, B, C = pa["pos"][T[:, 0]], pa["pos"][T[:, 1]], pa["pos"][T[:, 2]]
    v0, v1, v2 = B - A, C - A, pt - A
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    b1, b2 = ((d11 * d20 - d01 * d21) / den).clip(0, 1), ((d00 * d21 - d01 * d20) / den).clip(0, 1)
    b0 = (1 - b1 - b2).clip(0, 1)
    wp = pa["W"][T[:, 0]] * b0[:, None] + pa["W"][T[:, 1]] * b1[:, None] + pa["W"][T[:, 2]] * b2[:, None]
    wp /= np.maximum(wp.sum(1, keepdims=True), 1e-9)
    dist = np.linalg.norm(p - pt, axis=1)
    sleeve = W[:, 5:11].sum(1) + W[:, 17] > 0.3
    k = (smooth((pa["pos"][:, 1].max() - 0.02 - p[:, 1]) / 0.06) * ~sleeve)[:, None]
    w = W * (1 - k) + wp * k
    far = smooth((dist - 0.012) / 0.02)[:, None]
    te["W"] = w * (1 - k) + (ease(w, p, te["tri"], 3) * (1 - far) + ease(w, p, te["tri"], 12) * far) * k
    low = k[:, 0] > 0
    c = pa["pos"][:, [0, 2]].mean(0)
    moved = np.zeros(len(p))
    for _ in range(4):
        pt, nn = closest(p[low], pa["pos"], pa["tri"], pn)
        # (the pants' way out is away from his middle)
        rad = pt[:, [0, 2]] - c
        nn = np.where((nn[:, 0] * rad[:, 0] + nn[:, 2] * rad[:, 1] < 0)[:, None], -nn, nn)
        need = (GAP_HEM - np.einsum("ij,ij->i", p[low] - pt, nn)).clip(0, None) * k[low, 0]
        p[low] += need[:, None] * nn
        moved[low] += need
    te["pos"] = p
    log(f"    {int(low.sum())} of its vertices over the pants go with them ({np.abs(te['W'] - W)[k[:, 0] > 0.99].sum(1).mean() / 2:.2f} of their weight changed), "
        f"{int((moved > 1e-4).sum())} let out to stand {GAP_HEM * 1000:.0f} mm off them ({moved.max() * 1000:.1f} mm at the most)")


def hem(pos: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """the lowest open edge's loop, in order (vertex ids, welded places)"""
    pid, n = welded(pos, tri)
    t = pid[tri]
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    key = np.sort(e, 1)
    u, cnt = np.unique(key, axis=0, return_counts=True)
    open_e = u[cnt == 1]
    first = np.zeros(n, int)
    first[pid[::-1]] = np.arange(len(pos))[::-1]
    nb: dict[int, list[int]] = {}
    for a, b in open_e:
        nb.setdefault(int(a), []).append(int(b))
        nb.setdefault(int(b), []).append(int(a))
    seen: set[int] = set()
    best: list[int] = []
    for s in nb:
        if s in seen:
            continue
        loop, stack = [], [s]
        while stack:
            v = stack.pop()
            if v in seen:
                continue
            seen.add(v)
            loop.append(v)
            stack += [x for x in nb[v] if x not in seen]
        if not best or pos[first[loop]][:, 1].mean() < pos[first[best]][:, 1].mean():
            best = loop
    # (in order round the loop)
    order, prev, cur = [best[0]], None, best[0]
    while True:
        nx = [x for x in nb[cur] if x != prev and x not in order[1:]]
        nx = [x for x in nx if x != order[0] or len(order) > 2]
        if not nx or nx[0] == order[0]:
            break
        prev, cur = cur, nx[0]
        order.append(cur)
    return first[np.array(order)]


def even_hem(te: dict, rounds: int = 12, log=print) -> None:
    """a shirt's hem made an even line: each point of its edge eased towards the middle of its two neighbours along the
    edge, `rounds` times (the places it shares across a seam moved as one). The meshes' hems are cut from uneven
    triangles and stood up to 3 cm off their own line in notches, which read as a torn edge"""
    p = te["pos"].copy()
    pid, _ = welded(p, te["tri"])
    h = hem(p, te["tri"])
    q = p[h]
    for _ in range(rounds):
        q = 0.5 * q + 0.25 * (np.roll(q, 1, 0) + np.roll(q, -1, 0))
    place = {int(pid[v]): k for k, v in enumerate(h)}
    on = np.array([place.get(int(x), -1) for x in pid])
    moved = np.linalg.norm(q - p[h], axis=1)
    p[on >= 0] = q[on[on >= 0]]
    te["pos"] = p
    # (and its weights along it, half as many times: two points side by side on the edge go the same way)
    w = te["W"][h]
    for _ in range(rounds // 2):
        w = 0.5 * w + 0.25 * (np.roll(w, 1, 0) + np.roll(w, -1, 0))
    te["W"] = te["W"].copy()
    te["W"][on >= 0] = w[on[on >= 0]]
    log(f"    its hem's {len(h)} points evened ({moved.mean() * 1000:.1f} mm each, {moved.max() * 1000:.1f} mm at the most)")


def clear(p: np.ndarray, body: np.ndarray, bn: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """a stiff garment (the hat) kept whole and moved off his head until none of it is in it or within GAP of it:
    where it meets his head from above it is lifted (3 mm a round), where from the side it is let out (2% a round, about
    its middle)"""
    lift, grow = 0.0, 1.0
    mid = p.mean(0)
    for _ in range(40):
        q = mid + (p - mid) * [grow, 1, grow] + [0, lift, 0]
        pt, nn = closest(q, body, tri, bn)
        sd = np.einsum("ij,ij->i", q - pt, nn)
        # (only what is near his surface: the crown's inside far over his head is not in it)
        bad = (sd < GAP) & (sd > -0.05)
        if not bad.any():
            break
        if (nn[bad, 1] > 0.6).any():
            lift += 0.003
        if (nn[bad, 1] <= 0.6).any():
            grow *= 1.02
    print(f"    lifted {lift * 100:.1f} cm and let out {(grow - 1) * 100:.0f}% to clear his head")
    return q


def folded(p: np.ndarray, tri: np.ndarray, t: np.ndarray, A, k: int, floor: float) -> np.ndarray:
    """which triangles of a cloth are folded over: facing more than `floor` (a cosine) away from the cloth round them
    (the area-weighted normals, spread six rings over the welded mesh)"""
    fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    vn = np.zeros((k, 3))
    np.add.at(vn, t.ravel(), np.repeat(fn, 3, axis=0))
    for _ in range(6):
        vn = vn + A @ vn
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    way = vn[t].sum(1)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-12
    return np.einsum("ij,ij->i", fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12), way) < floor


def unfold(p: np.ndarray, tri: np.ndarray, at: np.ndarray, reach: float, floor: float = 0.25, rings: int = 2, rounds: int = 30, log=print) -> np.ndarray:
    """a cloth with its wads laid flat round the places `at` (within `reach` of one: under each of his arms, where a
    shirt is wadded when his arms come down out of the pose it was fitted in): where its triangles are folded over
    there (folded), those vertices and `rings` rings round them go to the middle of their neighbours, again and again,
    until none is folded or no fewer are: the wad becomes the smooth cloth that spans its edge. Vertices on an open
    edge (a sleeve's hem) stay, and so does the cloth everywhere else: a collar's band and a hem's turn-up are folded
    over as they should be, and done to the whole shirt this frayed its collar and the edge between its panels.
    (Kobina, 19 Nov 2026: his clothes were broken: the wads showed as shards at the back of each armhole)"""
    n = len(p)
    pr = cKDTree(p).query_pairs(3e-4, output_type="ndarray")
    k, pid = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(n, n)), directed=False)
    t = pid[tri]
    live = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    al = np.sort(np.r_[t[live][:, [0, 1]], t[live][:, [1, 2]], t[live][:, [2, 0]]], 1)
    e, c = np.unique(al, axis=0, return_counts=True)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(k, k)).tocsr()
    deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    edge = np.zeros(k, bool)
    edge[np.unique(e[c == 1])] = True
    q = np.zeros((k, 3))
    cnt = np.zeros(k)
    np.add.at(q, pid, p)
    np.add.at(cnt, pid, 1)
    q /= np.maximum(cnt, 1)[:, None]
    q0 = q.copy()
    near = (np.linalg.norm(q[:, None] - np.asarray(at)[None], axis=2) < reach).any(1)
    there = near[t].all(1) & live
    first, best, kept, stuck = None, None, q.copy(), 0
    for it in range(rounds):
        bad = folded(q[pid], tri, t, A, k, floor) & there
        m = int(bad.sum())
        if first is None:
            first = m
        if best is None or m < best:
            best, kept, stuck = m, q.copy(), 0
        else:
            stuck += 1
        if m == 0 or stuck >= 4:
            break
        sel = np.zeros(k)
        sel[np.unique(t[bad])] = 1
        for _ in range(rings):
            sel = np.minimum(1, sel + A @ sel)
        sel = (sel > 0) & near & ~edge
        for _ in range(4):
            q[sel] = 0.5 * q[sel] + 0.5 * ((A @ q) / deg[:, None])[sel]
    moved = np.linalg.norm(kept - q0, axis=1)
    log(f"    {first} folded triangles under his arms laid flat ({best} left), {int((moved > 0.005).sum())} vertices moved 5 mm or more, {moved.max() * 100:.1f} cm at the most")
    # (each vertex by what its place moved: a seam's two sides, a hair apart, stay so)
    return p + (kept - q0)[pid]


def tied(p: np.ndarray, tri: np.ndarray, W: np.ndarray, near: float = 0.003, across: float = 0.02, log=print) -> tuple[np.ndarray, np.ndarray]:
    """a cloth with its knots tied: places joined by edges shorter than `near`, no more than `across` from end to end
    (where the garment was reduced a dozen vertices can be left within a centimetre: a knot of slivers at each side of
    a shirt's hem), are brought to the knot's middle and take its mean weights, so the knot is a point and moves as
    one. Left as they were, each with its own weights from the skin under it (one a thigh's, the next his hips'), the
    slivers showed as black chips in the cloth and were drawn out into long dark teeth as he ran. (A run of short
    edges longer than `across`, a hem's stitching, is no knot.) The positions and the weights"""
    pid, k = welded(p, tri)
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    q = np.zeros((k, 3))
    q[pid] = p
    e = e[np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1) < near]
    n, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(k, k)), directed=False)
    # (a knot: two places or more, its box's diagonal no more than `across`)
    lo, hi = np.full((n, 3), np.inf), np.full((n, 3), -np.inf)
    np.minimum.at(lo, lab, q)
    np.maximum.at(hi, lab, q)
    places = np.bincount(lab, minlength=n)
    knot = (places > 1) & (np.linalg.norm(hi - lo, axis=1) <= across)
    mid = np.zeros((n, 3))
    np.add.at(mid, lab, q)
    mid /= np.maximum(places, 1)[:, None]
    vl = lab[pid]
    size = np.bincount(vl, minlength=n)
    w = np.zeros((n, W.shape[1]))
    np.add.at(w, vl, W)
    w /= np.maximum(size, 1)[:, None]
    sel = knot[vl]
    pos, out = p.copy(), W.copy()
    pos[sel] = mid[vl[sel]]
    out[sel] = w[vl[sel]]
    log(f"    {int(knot.sum())} knots of {int(places[knot].sum())} places tied ({int((np.abs(out - W).sum(1) > 0.1).sum())} vertices' weights a tenth or more off their knot's)")
    return pos, out


def patched(p: np.ndarray, tri: np.ndarray, most: int = 6, log=print) -> np.ndarray:
    """a cloth's triangles with its small holes closed: an open edge that runs round `most` edges or fewer (a triangle
    or two lost when the garment was reduced: a dark slit in a shoulder) is closed with triangles over its own
    vertices, wound as the cloth beside them"""
    pid, k = welded(p, tri)
    t = pid[tri]
    # (each directed edge once: an open edge has no twin; the hole's rim runs against the triangles' own winding)
    d = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    own = np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]
    have = set(map(tuple, d.tolist()))
    nxt, rep = {}, {}
    for (a, b), (va, vb) in zip(d.tolist(), own.tolist()):
        if (b, a) not in have:
            nxt[b] = a
            rep[a], rep[b] = va, vb
    add, seen = [], set()
    for a0 in list(nxt):
        if a0 in seen:
            continue
        loop, a = [a0], nxt[a0]
        while a != a0 and a in nxt and len(loop) <= most:
            loop.append(a)
            a = nxt[a]
        seen.update(loop)
        if a == a0 and 3 <= len(loop) <= most:
            add += [[rep[loop[0]], rep[loop[i]], rep[loop[i + 1]]] for i in range(1, len(loop) - 1)]
    if add:
        log(f"    {len(add)} triangles closed its small holes")
        return np.r_[tri, np.array(add, tri.dtype)]
    return tri


def ease(W: np.ndarray, pos: np.ndarray, tri: np.ndarray, rounds: int) -> np.ndarray:
    """weights eased over a mesh (welded across its UV seams)"""
    pid, n = welded(pos, tri)
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    w = np.zeros((n, W.shape[1]))
    w[pid] = W
    for _ in range(rounds):
        w = 0.5 * w + 0.5 * (A @ w) / deg[:, None]
    return w[pid]
