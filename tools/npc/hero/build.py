"""The main character, built for the game (Kobina, 31 Oct 2026: "use the african among them as our main character";
"Put him in the game like this for now, we'll add skin texture later. remove his penis. let's put some proper clothing
on our man (not NPC clothing)"): his body standing (stand.py), the street's Sketchfab man fitted onto him for his
joints and skin weights (rig.py), his clothes (dress.py), then all of it moved bone by bone so his joints are skeleton
2's (the Sketchfab man's, whose clips the game plays: a bone's vertices go with its joint, by their weights). Packed
for src/npc/hero.ts:

    cd pipeline && uv run python ../tools/npc/hero/build.py     -> public/data/v1/npc/hero.json, hero0/1.bin, hero-<shirt>(-1k).webp
    cd pipeline && uv run python ../tools/npc/hero/build.py --obj=DIR  (an OBJ of the rest pose, to look at)

hero0.bin, hero1.bin: a level's attributes one after another (positions f32 x 3, normals i8 x 4, materials u8, UVs
u16 x 2 in the atlas, bones u8 x 4, weights u8 x 4, a garment's vertex's rings u8 x 4 and their shares u8 x 4: rings.py,
each from a 4-byte boundary), then its triangles (u16); hero.json says where, and where each ring stands.
Level 0 is everything; level 1 (Quality.hero 1) is a quarter of his body's triangles, half of his clothes', his eyes
cut down and no teeth, brows or lashes. Every shirt (dress.SHIRTS) is in both, a mesh each; the game draws the one he
wears (hero.json `shirts`: each one's mesh, rings and atlas). hero-<shirt>.webp (2048 x 1024) and hero-<shirt>-1k.webp
(half): one atlas of the clothes' pictures, that shirt's in the tee's slot, his eyes', brows' and lashes', and a swatch
for each plain colour (the pants, his teeth). His skin has
pictures of its own, on his own UVs (Kobina: "let's work on the texture"): hero-skin.webp (2048) and hero-skin-1k.webp,
his colour with its shine in the alpha; hero-skin-n.webp (1024), the surface's direction (tangent space).
Materials: 0 skin, 1 cloth, 2 shoe, 3 eye, 4 a hair card (cut where the atlas's alpha is under half), 5 teeth.
"""
from __future__ import annotations

import json
import subprocess
import sys
import zipfile
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import body as body_mod  # noqa: E402
import dress as dress_mod  # noqa: E402
import rig  # noqa: E402
import rings as rings_mod  # noqa: E402
import stand as stand_mod  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "public" / "data" / "v1" / "npc"
SKIN, CLOTH, SHOE, EYE, CARD, TEETH = range(6)
#: the plain colours, as sRGB bytes: his skin (the brown his render had), the cargo pants' charcoal grey (as Sketchfab
#: shows them: their own pictures are not in models/clothing; an olive here was a guess, and wrong), his teeth
SWATCH = {"skin": (96, 66, 50), "pants": (40, 42, 45), "teeth": (112, 102, 94)}
#: the atlas (2048 x 1024): each picture's place and size in it (x, y, width, height), from the top left
ATLAS = (2048, 1024)
SLOTS = {"tee": (0, 0, 1024, 1024), "shoes": (1024, 0, 512, 512), "hat": (1536, 0, 512, 512), "brows": (1024, 512, 256, 256),
         "eyes": (1280, 512, 256, 256), "lashes": (1536, 512, 128, 128), "skin": (1664, 512, 64, 64), "pants": (1728, 512, 64, 64),
         "teeth": (1792, 512, 64, 64)}
#: his skin's pictures in the Men package (its three men share the normal and shine maps): his colour (grey, tinted here
#: to SWATCH's skin on average), the surface's direction, its shine
SKIN_TEX = ("Albedo.png", "NormalMale.png", "SpecularMan.png")
#: the pictures: the clothes' (dress.GARMENTS) and his face parts' (in the Men package)
FACE_TEX = {"brows": "AlbedoEyeBrown.png", "lashes": "EyelashesAlpha.png", "eyes": "EyeAlbedo.png"}
#: each mesh's picture and material
LOOK = {"body": ("own", SKIN), **{k: ("tee", CLOTH) for k in dress_mod.SHIRT_MESHES}, "pants": ("pants", CLOTH), "shoes": ("shoes", SHOE), "hat": ("hat", CLOTH),
        "brows": ("brows", CARD), "lashes_upper": ("lashes", CARD), "lashes_lower": ("lashes", CARD), "teeth": ("teeth", TEETH),
        "eyes": ("eyes", EYE)}
HEAD = 4


def model() -> dict:
    """every mesh of him in skeleton 2's rest pose: pos, nrm, uv, tri, si, sw"""
    st = stand_mod.stand()
    pos = st["pos"]
    used = np.unique(st["tri"])
    H, tp = rig.skeleton(), rig.template()
    x = rig.fit(pos[used], H, tp)
    _, R, P = rig.pose(x, H, tp)
    s, T = x[0], x[1:4]
    W = rig.weights(pos, st["tri"], x, H, tp)
    # (in the game's metres: the fit's scale and place taken out)
    J = (np.array(P) - T) / s
    b = {"pos": (pos - T) / s, "nrm": st["nrm"], "uv": st["uv"], "tri": st["tri"]}
    print(f"  his joints from skeleton {rig.SKEL}'s: {np.abs(J - H).max(1).round(3)} m")
    d = dress_mod.dress(b, J, W)
    meshes = {"body": dict(d["body"], W=W)}
    for name, m in d.items():
        if name != "body":
            meshes[name] = m
    for name, m in st["parts"].items():
        w = np.zeros((len(m["pos"]), 18))
        w[:, HEAD] = 1
        meshes[name] = {"pos": (m["pos"] - T) / s, "nrm": m["nrm"], "uv": m["uv"], "tri": m["tri"], "W": w}
    # each vertex onto skeleton 2's rest pose by its bones (onto), then his legs drawn up so his shoes' soles stand on its
    # ground
    for m in meshes.values():
        m["pos"], m["up"] = onto(m["pos"], m["W"], J, H)
    rise = SOLE - meshes["shoes"]["pos"][:, 1].min()
    print(f"  his legs and arms turned onto skeleton 2's, his legs drawn up {rise * 100:.1f} cm to stand on its ground")
    for name, m in meshes.items():
        m["pos"][:, 1] += rise * m.pop("up")
    # (each shirt once more off him as he finally stands: turned with his arms, its shoulders and sleeves go a little
    # otherwise than his skin under them)
    bd = meshes["body"]
    bn = smooth_normals(bd["pos"], bd["tri"])
    for key in dress_mod.SHIRT_MESHES:
        tee = meshes[key]
        tee["pos"] = dress_mod.push(tee["pos"], tee["tri"], [(bd["pos"], bn, bd["tri"], dress_mod.GAP, None)], rounds=8, spread=6, poke=bd["W"][:, 5:11].sum(1) <= 0.5)
    for name, m in meshes.items():
        m["si"], m["sw"] = rig.top4(m["W"])
        m["nrm"] = dress_mod.normals(m["pos"], m["tri"]) if name != "body" else smooth_normals(m["pos"], m["tri"])
    return meshes


#: his legs' bones (hip, knee, ankle) and arms' (shoulder, elbow, hand), and where his shoes' soles stand (m over
#: skeleton 2's ground)
LEGS = ((11, 12, 13), (14, 15, 16))
ARMS = ((5, 6, 7), (8, 9, 10))
SOLE = 0.002


def align(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """the least turn taking direction a onto direction b"""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def onto(pos: np.ndarray, W: np.ndarray, J: np.ndarray, H: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """a mesh onto skeleton 2's rest pose, each vertex by its bones' weights: a leg's thigh and shin turned about their
    joints onto skeleton 2's (his stand has his legs 7 to 10 degrees forward of its straight ones: slid, as the other
    bones are, they sheared at the knee and the ankle, which his shoes hid), the foot slid to its ankle (flat: turned
    with its shin it pointed its toes down); an arm's upper arm and forearm the same (5 to 10 degrees off: slid, they
    sheared at the elbow and the wrist), the hand turned with its forearm (the wrist straight); the rest slid (his head,
    straightened by hand, would turn 29 degrees off); and how much of the legs' rise each vertex takes (none at the hip,
    all of it from the ankle down, by the length along the leg)"""
    out = pos + W @ (H - J)
    up = np.zeros(len(pos))
    for sh, el, hand in ARMS:
        for b, (p, c) in ((sh, (sh, el)), (el, (el, hand)), (hand, (el, hand))):
            sel = W[:, b] > 0
            if not sel.any():
                continue
            R = align(J[c] - J[p], H[c] - H[p])
            out[sel] += W[sel, b][:, None] * ((pos[sel] - J[b]) @ R.T + H[b] - (pos[sel] + H[b] - J[b]))
    for hip, knee, ankle in LEGS:
        lt, ls = np.linalg.norm(J[knee] - J[hip]), np.linalg.norm(J[ankle] - J[knee])
        a = lt / (lt + ls)
        for b, (p, c), s0, s1 in ((hip, (hip, knee), 0.0, a), (knee, (knee, ankle), a, 1.0), (ankle, (ankle, None), 1.0, 1.0)):
            sel = W[:, b] > 0
            if not sel.any():
                continue
            w = W[sel, b]
            if c is None:
                up[sel] += w
                continue
            R = align(J[c] - J[p], H[c] - H[p])
            turned = (pos[sel] - J[b]) @ R.T + H[b]
            out[sel] += w[:, None] * (turned - (pos[sel] + H[b] - J[b]))
            seg = J[c] - J[p]
            t = np.clip((pos[sel] - J[p]) @ seg / (seg @ seg), 0, 1)
            up[sel] += w * (s0 + (s1 - s0) * t)
    return out, up


def smooth_normals(pos: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """normals welded across the UV seams (the body's are 0.2 mm apart in places: welded by distance)"""
    from scipy.sparse.csgraph import connected_components
    n = len(pos)
    pr = cKDTree(pos).query_pairs(2e-4, output_type="ndarray")
    k, pid = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(n, n)), directed=False)
    fn = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    vn = np.zeros((k, 3))
    np.add.at(vn, pid[tri].ravel(), np.repeat(fn, 3, axis=0))
    vn = vn[pid]
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12)


def compact(m: dict) -> dict:
    """the vertices its triangles use, alone"""
    used = np.unique(m["tri"])
    remap = np.full(len(m["pos"]), -1)
    remap[used] = np.arange(len(used))
    out = {k: v[used] for k, v in m.items() if k not in ("tri", "cond", "by") and hasattr(v, "__len__") and len(v) == len(m["pos"])}
    out["tri"] = remap[m["tri"]]
    if "cond" in m:
        out["cond"] = m["cond"]
        out["by"] = {k: v[used] for k, v in m["by"].items()}
    return out


def pictures(shirt: str = dress_mod.SHIRT_MESHES[0]) -> Image.Image:
    """the atlas with shirt `shirt` in the tee's slot (each shirt has its own atlas: only the one he wears is drawn):
    each picture shrunk into its slot (its edge pixels spread 4 past it, so the mip levels do not bleed)"""
    atlas = Image.new("RGBA", ATLAS, (0, 0, 0, 0))
    files = {name: dress_mod.CLOTHES / g[3] for name, g in dress_mod.GARMENTS.items() if g[3]}
    _, _, _, folds, plain = next(s for s in dress_mod.SHIRTS if s[0] == shirt)
    for name, (x, y, w, h) in SLOTS.items():
        if name == "tee" and plain:
            atlas.paste(Image.new("RGBA", (w, h), plain + (255,)), (x, y))
            continue
        if name in SWATCH:
            atlas.paste(Image.new("RGBA", (w, h), SWATCH[name] + (255,)), (x, y))
            continue
        if name == "tee":
            im = Image.open(files[shirt]).convert("RGBA")
        elif name in files:
            im = Image.open(files[name]).convert("RGBA")
        else:
            with zipfile.ZipFile(body_mod.PACKAGE) as z:
                im = Image.open(BytesIO(z.read(FACE_TEX[name]))).convert("RGBA")
            if name in ("brows", "lashes"):
                # (their masks are white strokes on black: the strokes are the alpha, their colour his hair's)
                a = im.convert("L")
                im = Image.new("RGBA", im.size, (14, 10, 9, 255))
                im.putalpha(a)
        if name == "tee" and folds:
            # (the shirt's folds and seams: its occlusion picture over its colour)
            ao = Image.open(dress_mod.CLOTHES / folds).convert("RGB").getchannel("R").resize(im.size)
            rgb = Image.fromarray((np.asarray(im.convert("RGB"), np.float32) * (np.asarray(ao, np.float32)[:, :, None] / 255)).astype(np.uint8))
            im = rgb.convert("RGBA")
        atlas.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    # (edge padding: transparent pixels take their nearest opaque neighbour's colour, alpha left as it is)
    arr = np.asarray(atlas).copy()
    filled = arr[:, :, 3] > 0
    for _ in range(4):
        grow = filled.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(filled, dy, 0), dx, 1) & ~filled
            col = np.roll(np.roll(arr[:, :, :3], dy, 0), dx, 1)
            arr[src, :3] = col[src]
            grow |= src
        filled = grow
    return Image.fromarray(arr)


def spread(arr: np.ndarray, filled: np.ndarray, n: int) -> np.ndarray:
    """the filled pixels' colours spread `n` pixels into the empty ones round them (the mip levels do not bleed black
    into the seams)"""
    arr = arr.copy()
    for _ in range(n):
        grow = filled.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src = np.roll(np.roll(filled, dy, 0), dx, 1) & ~grow
            arr[src] = np.roll(np.roll(arr, dy, 0), dx, 1)[src]
            grow |= src
        filled = grow
    return arr


def skin_pictures() -> tuple[Image.Image, Image.Image]:
    """his skin: its colour tinted from the grey picture (the mean of its painted pixels, in linear light, to SWATCH's
    skin) with its shine in the alpha; and the surface's direction (both spread into the seams' gutters)"""
    with zipfile.ZipFile(body_mod.PACKAGE) as z:
        grey, nrm, spec = (np.asarray(Image.open(BytesIO(z.read(f))).convert("RGB"), np.float32) / 255 for f in SKIN_TEX)
    lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)
    g = lin(grey[..., 0])
    painted = grey[..., 0] > 8 / 255
    tint = lin(np.array(SWATCH["skin"], np.float32) / 255) / g[painted].mean()
    col = srgb(np.clip(g[..., None] * tint, 0, 1))
    rgba = np.concatenate([col, spec[..., :1]], 2)
    rgba = spread(rgba, painted, 16)
    nrm = spread(nrm, painted, 16)
    print(f"  his skin tinted by {tint.round(3)} (linear); {painted.mean() * 100:.0f}% of the picture painted")
    return Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA"), Image.fromarray((nrm * 255 + 0.5).astype(np.uint8), "RGB")


def atlas_uv(uv: np.ndarray, slot: str) -> np.ndarray:
    """a mesh's UVs (0..1, v up) into its slot of the atlas (0..1, v down, as the picture's rows); "own": his skin's
    UVs, into his skin's pictures (v down too)"""
    if slot == "own":
        return np.c_[np.clip(uv[:, 0], 0, 1), 1 - np.clip(uv[:, 1], 0, 1)]
    x, y, w, h = SLOTS[slot]
    u = (x + np.clip(uv[:, 0], 0, 1) * w) / ATLAS[0]
    v = (y + (1 - np.clip(uv[:, 1], 0, 1)) * h) / ATLAS[1]
    if slot in SWATCH:
        u = np.full(len(uv), (x + w / 2) / ATLAS[0])
        v = np.full(len(uv), (y + h / 2) / ATLAS[1])
    return np.c_[u, v]


#: level 1: the share of each mesh's triangles kept (none: left out)
LEVEL1 = {"body": 0.3, **{k: 0.5 for k in dress_mod.SHIRT_MESHES}, "pants": 0.55, "shoes": 0.5, "hat": 0.5, "eyes": 0.2}


def reduced(meshes: dict) -> dict:
    """level 1: each mesh cut down in Blender (decimate.py), its weights carried and its four bones chosen again"""
    keep = {k: compact(meshes[k]) for k in LEVEL1}
    tmp = dress_mod.CACHE / "level1-in.npz"
    out = dress_mod.CACHE / "level1-out.npz"
    arrays = {"count": len(keep)}
    for i, (k, m) in enumerate(keep.items()):
        arrays.update({f"p{i}": m["pos"], f"t{i}": m["tri"], f"uv{i}": m["uv"], f"r{i}": LEVEL1[k], f"w{i}": m["W"]})
    np.savez(tmp, **arrays)
    subprocess.run([dress_mod.BLENDER, "--background", "--factory-startup", "--python", str(Path(__file__).with_name("decimate.py")), "--", str(tmp), str(out)],
                   check=True, capture_output=True)
    d = np.load(out)
    res = {}
    for i, k in enumerate(keep):
        W = d[f"w{i}"]
        si, sw = rig.top4(W)
        res[k] = {"pos": d[f"p{i}"], "uv": d[f"uv{i}"], "tri": d[f"t{i}"], "nrm": d[f"n{i}"], "W": W, "si": si, "sw": sw}
        # (what is hidden under the clothes: each triangle as the full level's nearest to its middle is)
        if "cond" in keep[k]:
            c0 = keep[k]["pos"][keep[k]["tri"]].mean(1)
            res[k]["cond"] = keep[k]["cond"][cKDTree(c0).query(res[k]["pos"][res[k]["tri"]].mean(1))[1]]
            # (and by which garment: as the full level's nearest hidden vertex is, which some garment covers)
            hv = np.unique(keep[k]["tri"][keep[k]["cond"]])
            near = hv[cKDTree(keep[k]["pos"][hv]).query(res[k]["pos"])[1]]
            res[k]["by"] = {g: v[near] for g, v in keep[k]["by"].items()}
    tmp.unlink()
    out.unlink()
    return res


def level(meshes: dict, shirts: dict) -> tuple[dict, int, int, int, int, list[dict]]:
    """one level's attributes (structure of arrays) and triangles; a garment's vertices with their rings (rings.py); what
    is hidden under the clothes (his skin, the pants' top: dress.py) apart, its triangles in `cidx`, its vertices' cover
    (rings.py cover) for the game to draw only what an edit uncovers; and each mesh's vertices and triangles in them (the
    game leaves a garment out when he has it off, and every shirt but the one he wears). `shirts`: each shirt's rings
    (rings.define), the tee's round it"""
    cols = {k: [] for k in ("pos", "nrm", "mat", "uv", "si", "sw", "ri", "rw", "idx", "cv", "cg", "ct", "ce", "cs", "cidx")}
    ms = {name: compact(m) for name, m in meshes.items()}
    rings = shirts[dress_mod.SHIRT_MESHES[0]]
    for name in ("pants", "shoes", "hat"):
        ms[name]["ri"], ms[name]["rw"] = rings_mod.bind(name, ms[name], rings)
    for key in dress_mod.SHIRT_MESHES:
        ms[key]["ri"], ms[key]["rw"] = rings_mod.bind("tee", ms[key], shirts[key])
    # (each mesh's first vertex in the level: a cover names a garment's vertex by it)
    offsets = dict(zip(ms, np.cumsum([0] + [len(m["pos"]) for m in ms.values()])[:-1].tolist()))
    n0, t0, c0 = 0, 0, 0
    parts = []
    for name, m in ms.items():
        slot, mat = LOOK[name]
        n = len(m["pos"])
        cols["pos"].append(m["pos"].astype("<f4"))
        nn = np.zeros((n, 4), np.int8)
        nn[:, :3] = np.round(np.clip(m["nrm"], -1, 1) * 127)
        cols["nrm"].append(nn)
        cols["mat"].append(np.full(n, mat, np.uint8))
        cols["uv"].append(np.round(atlas_uv(m["uv"], slot) * 65535).astype("<u2"))
        cols["si"].append(m["si"].astype(np.uint8))
        sw = np.round(m["sw"] * 255)
        sw[:, 0] += 255 - sw.sum(1)
        cols["sw"].append(sw.astype(np.uint8))
        cols["ri"].append(m["ri"] if "ri" in m else np.zeros((n, 4), np.uint8))
        cols["rw"].append(m["rw"] if "rw" in m else np.zeros((n, 4), np.uint8))
        cond = m.get("cond")
        if cond is not None and cond.any():
            # (a record for each group of garments over a vertex: the pants and shoes, and each shirt; each tested by its
            # own rings, a shirt's by its own)
            for grp, sel in m["by"].items():
                if not sel[np.unique(m["tri"][cond])].any():
                    continue
                if grp == "other":
                    c = rings_mod.cover(name, m, ms, offsets, rings, ("pants", "shoes"), sel)
                else:
                    c = rings_mod.cover(name, m, {"tee": ms[grp]}, {"tee": offsets[grp]}, shirts[grp], ("tee",), sel)
                cols["cv"].append(c["cv"] + n0)
                for k in ("cg", "ct", "ce", "cs"):
                    cols[k].append(c[k])
            cols["idx"].append(m["tri"][~cond] + n0)
            cols["cidx"].append(m["tri"][cond] + n0)
            nt, nct = int((~cond).sum()), int(cond.sum())
        else:
            cols["idx"].append(m["tri"] + n0)
            nt, nct = len(m["tri"]), 0
        parts.append({"name": name, "garment": "tee" if name in dress_mod.SHIRT_MESHES else name, "v0": n0, "nv": n, "t0": t0, "nt": nt, "c0": c0, "nct": nct})
        n0, t0, c0 = n0 + n, t0 + nt, c0 + nct
    out = {k: np.concatenate(v) for k, v in cols.items()}
    it = "<u2" if n0 < 65536 else "<u4"
    # (a cover of no garment: the type's largest)
    out["cg"][out["cg"] < 0] = 0xFFFF if n0 < 65535 else 0xFFFFFFFF
    for k in ("idx", "cidx", "cv", "cg"):
        out[k] = out[k].astype(it)
    return out, n0, len(out["idx"]), len(out["cv"]), len(out["cidx"]), parts


def pack(meshes: dict) -> None:
    """hero.json, hero.bin and the atlases, into public/data/v1/npc"""
    shirts = {k: rings_mod.define(meshes, k) for k in dress_mod.SHIRT_MESHES}
    levels = [meshes, reduced(meshes)]
    meta = []
    OUT.mkdir(parents=True, exist_ok=True)
    for lv in levels:
        cols, nv, nt, nc, nct, parts = level(lv, shirts)
        blob = bytearray()
        at = {"file": f"hero{len(meta)}.bin"}
        for k in ("pos", "nrm", "mat", "uv", "si", "sw", "ri", "rw", "idx", "cv", "cg", "ct", "ce", "cs", "cidx"):
            while len(blob) % 4:
                blob.append(0)
            at[k] = len(blob)
            blob += cols[k].tobytes()
        (OUT / at["file"]).write_bytes(bytes(blob))
        meta.append({"nv": nv, "nt": nt, "nc": nc, "nct": nct, "index": "u16" if nv < 65536 else "u32", **at, "parts": parts})
        print(f"  level {len(meta) - 1}: {nv} vertices, {nt} triangles drawn, {nct} hidden under the clothes ({nc} vertices)")
    # (an atlas for each shirt, its picture in the tee's slot: the game fetches the one he wears; a shirt's rings' ids end
    # in its id, so each keeps its own edits)
    worn = []
    for key, sid, title, _, _ in dress_mod.SHIRTS:
        im = pictures(key)
        im.save(OUT / f"hero-{sid}.webp", quality=90, method=6)
        im.resize((ATLAS[0] // 2, ATLAS[1] // 2), Image.LANCZOS).save(OUT / f"hero-{sid}-1k.webp", quality=90, method=6)
        rs = [dict(r, id=f"{r['id']}@{sid}", shirt=sid) for r in shirts[key] if r["garment"] == "tee"]
        worn.append({"id": sid, "part": key, "title": title, "atlas": [f"hero-{sid}-1k.webp", f"hero-{sid}.webp"], "rings": rs})
    for f in ("hero.webp", "hero-1k.webp"):
        (OUT / f).unlink(missing_ok=True)
    rings = [r if r["garment"] != "tee" else None for r in shirts[dress_mod.SHIRT_MESHES[0]]]
    tee_rings = iter(worn[0]["rings"])
    rings = [r or next(tee_rings) for r in rings]
    skin, nrm = skin_pictures()
    skin.save(OUT / "hero-skin.webp", quality=90, method=6)
    skin.resize((1024, 1024), Image.LANCZOS).save(OUT / "hero-skin-1k.webp", quality=90, method=6)
    nrm.resize((1024, 1024), Image.LANCZOS).save(OUT / "hero-skin-n.webp", quality=92, method=6)
    (OUT / "hero.json").write_text(json.dumps({"version": 4, "skeleton": rig.SKEL, "levels": meta, "atlas": worn[0]["atlas"], "shirts": worn,
                                               "skin": ["hero-skin-1k.webp", "hero-skin.webp"], "skinNormal": "hero-skin-n.webp",
                                               "materials": ["skin", "cloth", "shoe", "eye", "card", "teeth"], "rings": rings}, indent=1))
    sizes = {f: (OUT / f).stat().st_size for f in ("hero0.bin", "hero1.bin", *worn[0]["atlas"], "hero-skin.webp", "hero-skin-1k.webp", "hero-skin-n.webp")}
    print("  wrote " + ", ".join(f"{f} {v / 1e6:.2f} MB" for f, v in sizes.items()))


def obj(meshes: dict, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    pictures().save(out / "hero.png")
    meshes = {k: m for k, m in meshes.items() if k not in dress_mod.SHIRT_MESHES[1:]}
    with open(out / "hero.obj", "w") as o, open(out / "hero.mtl", "w") as mt:
        o.write("mtllib hero.mtl\n")
        n0 = 0
        for name, m in meshes.items():
            m = compact(m)
            slot, mat = LOOK[name]
            mt.write(f"newmtl {name}\nKd 1 1 1\nmap_Kd hero.png\n")
            uv = atlas_uv(m["uv"], slot)
            o.write(f"o {name}\n")
            o.write("".join(f"v {p[0]:.5f} {p[1]:.5f} {p[2]:.5f}\n" for p in m["pos"]))
            o.write("".join(f"vt {u:.5f} {1 - v:.5f}\n" for u, v in uv))
            o.write("".join(f"vn {p[0]:.4f} {p[1]:.4f} {p[2]:.4f}\n" for p in m["nrm"]))
            o.write(f"usemtl {name}\n")
            # (as drawn with no edit: what is hidden under the clothes left out)
            tri = m["tri"][~m["cond"]] if "cond" in m else m["tri"]
            o.write("".join(f"f {a}/{a}/{a} {b}/{b}/{b} {c}/{c}/{c}\n" for a, b, c in tri + 1 + n0))
            n0 += len(m["pos"])
    print(f"  wrote {out / 'hero.obj'}")


def main() -> None:
    args = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
    meshes = model()
    for name, m in meshes.items():
        print(f"  {name}: {len(np.unique(m['tri']))} vertices, {len(m['tri'])} triangles")
    if "obj" in args:
        obj(meshes, Path(args["obj"]))
        return
    pack(meshes)


if __name__ == "__main__":
    main()
