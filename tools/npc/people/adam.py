"""Adam's street people (Adam: src/human, tools/human; its folders Clay's since 7 Dec 2026) for the game, an outfit at a time.

Kobina, 6 Dec 2026: "all NPCs and characters should now come from [Adam] ... this should get us to full transitioning
to proper people and people code we fully own. police should wear any police attire (police only)"; and then: "clothing
MUST be [Adam] clothing ... We're making a AAA game ... we need to implement streaming and optimistic windowing".

Adam's street packer (tools/human/wardrobe/street_pack.mjs) fits every outfit it makes from the Wardrobe
(`w.*`: every Bespoke garment the street can wear, on every body it is made for) and every style of the Ghana Police
Service's uniform (`police_*`, on the police's bodies alone) to its ten archetype bodies, and writes each (body, outfit)
as three street levels in Clay's 18 bones (dressed/<body>.<kind>.bin, "HDRS"), each body's skeleton in its street rest
(index.json `variants`). Since 6 Dec 2026 a fourth, Adam's LOD 0 (`close`), with each vertex's face row (Adam's
sixteen face presets, a table a body: <body>.faces.bin), its fabric and its place on the fabric. Here each (body, outfit) becomes files of the game's own, streamed by the game a few at a time
(src/npc/outfits.ts: a window of slots, each one outfit, one draw a level), never all in memory:

- **<body>.<kind>.bin** the middle and far levels, **<body>.<kind>.0.bin** the near (fetched only where the preset has
  a near level), **<body>.<kind>.c.bin** Adam's LOD 0 (drawn in the near level's place where Quality.humanClose is
  on), in the people's vertex (pack_models.py VERTEX) with 16-bit indices; the phone in the right palm and,
  on the grown civilians, the head load (the person's bits show them), as the built people have.
- **The shoes' stance baked in** (Adam's J5: each foot's pitch in its shoes, the hips' lift): the foot vertices
  turned about their joint by their foot's weight, the outfit lifted, so the game's clips stand it on its soles.
- **Its body's skeleton**: the clips retargeted to its joints as the Sketchfab people's are (pack_models.py
  lowpoly.retarget, hold_feet); its stride is its legs' against the rig's.
- **Colours by class**: Adam's classes are the people program's regions (rig.py), the base layer's knit white, the
  irises and lashes DARK, the eyes' whites WHITE. A civilian outfit's classes take the palettes its kind names (Adam's
  street palette, streetPalette.ts: Clay's palettes, the editor's clothing library); a police uniform its garments' own
  colours (their tint slots' defaults: navy, black, the camo's ground).
- **The occlusion** baked per outfit as the built people's is (ao.py): the hat (an optional part) shades nothing.
- **index.json**: the bodies (skeleton, stride, sex, age group, walk, load) and the outfits (body, kind, files, the
  levels' counts and offsets, the palettes or colours by class, how common, police, beach, hat, dressy, sport), and the
  largest level of each kind, which the game's slots are made to hold.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from . import fingers, rig
from .shins import LEFT, shins

DRESSED = Path(__file__).resolve().parents[3] / "public" / "data" / "v1" / "npc" / "human" / "dressed"
#: Adam's classes (dressed.ts DRESSED_CLASSES) as the people program's regions: SKIN, KNIT, TOP, BOTTOM, SHOES,
#: OUTER, ACC, DARK, WHITE, SOLE, GOLD. Its WHITE is the eyes' whites alone (street_pack.mjs), so they are the softer white
#: of an eye the Sketchfab people's are (SCLERA): the knit's white (0.72) read as lit dots at a few metres (6 Dec 2026)
REGION = np.array([rig.SKIN, rig.WHITE, rig.TOP, rig.BOTTOM, rig.SHOES, rig.OUTER, rig.ACC, rig.DARK, rig.SCLERA, rig.SOLE, rig.GOLD], np.uint8)
#: a body's age group, as the simulation has it (wasm/accra-sim ped.rs dress_human): a child, a teen, grown, older
AGE = {"child": 0, "teen": 1, "adult": 2, "older": 3}
#: Clay's palettes by Adam's keys (streetPalette.ts KIND_PALETTES' values; the simulation's P_*, ped.rs)
PALETTE = {"tops": 0, "bottoms": 1, "dresses": 2, "shirts": 3, "suits": 4, "bags": 5, "trainers": 6, "leather": 7, "flats": 8, "slides": 9, "jeans": 10, "chinos": 11}
#: the shoes' kinds (the simulation's var_shoe: 0 trainers, 1 leather, 2 flats)
SHOE = {"trainers": 0, "leather": 1, "flats": 2}
#: the sports' garments (street_pack.mjs W_SPORT): a runner wears them
SPORT = {"men-tank-sporty", "women-tank-sporty-aqua", "women-tank-sporty-pink", "women-tank-yoga", "women-sweatshirt-crop", "unisex-joggers", "men-shorts-jersey"}
#: the classes a person's colours go to (the people program's regions: TOP, BOTTOM, SHOES, OUTER)
CLASSES = ("TOP", "BOTTOM", "SHOES", "OUTER")
GARMENTS = DRESSED.parents[1] / "garments" / "index.json"
#: what each body carries on its head when the person's load bit is set (pack_models.py with_load): the grown people
LOADS = {"man-1": "sack", "man-2": "bundle", "woman": "basin", "older-woman-1": "tray", "older-woman-2": "basin", "older-man": "sack"}

ARRAYS = {"position": ("<f4", 3), "normal": ("i1", 4), "skinIndex": ("u1", 4), "skinWeight": ("u1", 4), "cls": ("u1", 1), "opt": ("u1", 1),
          "rowTri": ("<u2", 3), "rowBary": ("<u2", 2), "uv": ("<f4", 2), "fab": ("u1", 1), "face": ("<u2", 1), "index": ("<u4", 0)}
#: the game's order of a dressed file's levels (the game's level 0 near, 1 middle, 2 far, 3 close: Adam's LOD 0)
GAME_ORDER = ("near", "middle", "far", "close")
#: Adam's fabric library (the close level's `fab` is 1 + a place in it; 0 none)
FABRICS = DRESSED.parents[1] / "fabrics"
#: the fabrics the street's outfits wear, in the order first met (the game's fabric array's layers: a vertex's fabric is
#: 1 + its place here, the top bit set where the fabric is in its own colours)
FAB_USED: list[str] = []
FAB_OWN = 128
# a layer that is a model's own map (a shoe's look), read on its own UV as it is: no anti-tiling, it is no tile
FAB_ATLAS = 64
# the street pack's shoes with maps (street_pack.mjs SHOE_ATLAS): a close-level vertex's fabric 200 + its look
SHOE_MAP0 = 200
SHOES = DRESSED.parents[1] / "shoes"
SHOE_ATLAS = {"artist/airmax-model-0": "airmax"}


def read_hdrs(path: Path) -> list[dict]:
    """a dressed .bin's levels (close, near, middle, far): each a dict of its arrays (dressed.ts readDressed)"""
    b = path.read_bytes()
    assert b[:4] == b"HDRS", path
    ver, hl = np.frombuffer(b, "<u4", 2, 4)
    assert ver == 1, f"{path}: HDRS v{ver}"
    head = json.loads(b[12:12 + hl])
    pad = lambda x: (x + 3) & ~3
    off = pad(12 + int(hl))
    out = []
    for name, c in zip(head["levels"], head["counts"]):
        lv = {"name": name}
        for a in head["arrays"]:
            dt, k = ARRAYS[a]
            n = k * c["vertices"] if k else c["indices"]
            arr = np.frombuffer(b, dt, n, off)
            lv[a] = arr.reshape(-1, k) if k > 1 else arr
            off += pad(arr.nbytes)
        out.append(lv)
    return out


def _stance(p: np.ndarray, n: np.ndarray, si: np.ndarray, sw: np.ndarray, h: np.ndarray, heel: dict | None) -> tuple[np.ndarray, np.ndarray]:
    """the kind's shoes' stance put into its rest: each foot's vertices turned about the foot's joint by the pitch (about
    the person's left, toes down), by how much they ride the foot. The hips' lift is not put in: the game lifts the
    person by it (the outfit's `lift`, the slot table's: src/npc/outfits.ts, ped.rs Slot), so what is fitted to the
    skeleton (the street's hairstyles, src/hair/scalp.ts) rises with them; it is 13 to 44 mm on one body"""
    if not heel:
        return p, n
    p, n = p.astype(np.float64).copy(), n.astype(np.float64).copy()
    for bone, pitch in ((rig.B["footL"], heel["pitch"][0]), (rig.B["footR"], heel["pitch"][1])):
        w = ((si == bone) * sw).sum(1) / 255.0
        on = w > 0
        if not on.any():
            continue
        c, s = np.cos(pitch), np.sin(pitch)
        R = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
        j = h[bone]
        q = (p[on] - j) @ R.T + j
        p[on] = p[on] * (1 - w[on, None]) + q * w[on, None]
        m = n[on] @ R.T
        n[on] = n[on] * (1 - w[on, None]) + m * w[on, None]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return p, n


_fab_lib: list[dict] = []
_fab_map = np.zeros(256, np.uint8)


def _fabrics(fab: np.ndarray) -> np.ndarray:
    """Adam's fabric a vertex (1 + its place in the library, 0 none) as the game's (1 + its place in FAB_USED, the
    top bit where the fabric is in its own colours: drawn as it is, not dyed the person's colour)"""
    if not _fab_lib:
        _fab_lib.extend(json.loads((FABRICS / "index.json").read_text()))
    for f in np.unique(fab):
        if f == 0 or _fab_map[f]:
            continue
        if f >= SHOE_MAP0:
            # (a shoe's look: the airmax's, the one shoe with maps the street wears; in its own colours)
            FAB_USED.append(f"shoe:airmax:{int(f) - SHOE_MAP0}")
            assert len(FAB_USED) < FAB_ATLAS, "the game's fabrics: 63 at most"
            _fab_map[f] = len(FAB_USED) | FAB_OWN | FAB_ATLAS
            continue
        e = _fab_lib[int(f) - 1]
        FAB_USED.append(e["name"])
        assert len(FAB_USED) < FAB_ATLAS, "the game's fabrics: 63 at most"
        _fab_map[f] = len(FAB_USED) | (FAB_OWN if e.get("colour") else 0)
    return _fab_map[fab]


def _faces_at() -> dict:
    """each body's first row in the game's face table (faces.bin: the bodies one after another, in index.json's order)"""
    if not _face_off:
        at = 0
        for body, info in index()["variants"].items():
            _face_off[body] = at
            at += int(info["faces"]["rows"])
        assert at < 65535, f"{at} face rows: the game's aFace is 16 bits"
    return _face_off


_face_off: dict = {}


def face_table() -> tuple[bytes, dict]:
    """The bodies' faces (Adam's 16 face presets, street_pack.mjs faceTable) as the game's texture: a row a face
    vertex, 32 texels a row (each preset's move, then its normal's change: x, y, z, 0), half floats, 4096 texels a line;
    and each body's [first row, rows]"""
    off, out, rows = _faces_at(), [], {}
    for body, info in index()["variants"].items():
        f = info["faces"]
        b = (DRESSED / f["file"]).read_bytes()
        assert b[:4] == b"HFCE", f["file"]
        n, P = np.frombuffer(b, "<u4", 2, 8)
        assert P == 16 and n == f["rows"], f["file"]
        d = np.frombuffer(b, "<f4", int(n) * 16 * 6, 16).reshape(int(n), 16, 2, 3)
        t = np.zeros((int(n), 16, 2, 4), np.float16)
        t[..., :3] = d
        out.append(t.reshape(-1))
        rows[body] = [off[body], int(n)]
    data = np.concatenate(out)
    texels = len(data) // 4
    lines = -(-texels // 4096)
    data = np.concatenate([data, np.zeros(lines * 4096 * 4 - len(data), np.float16)])
    return data.tobytes(), {"rows": rows, "width": 4096, "height": lines, "presets": 16, "texels": 32}


def fabric_table(size: int) -> tuple[bytes, dict]:
    """The fabrics the street wears (FAB_USED) at `size` square, a layer each: their colour (sRGB) with the roughness in
    the alpha, then their normal's x and y; rows from the image's bottom (as three's images, flipped, sample them: a
    garment's UV as Adam's own view reads it). And per fabric whether it is in its own colours, its metres a tile"""
    from PIL import Image
    diff, nor, info = [], [], []
    for name in FAB_USED:
        if name.startswith("shoe:"):
            # a shoe's look: its colour map (the occlusion baked in), its roughness, its normal (shoe.json)
            _, model, look = name.split(":")
            d = SHOES / model
            sj = json.loads((d / "shoe.json").read_text())
            m = sj["materials"][0]
            files = {"diff": sj["looks"][int(look)]["maps"]["0"], "rough": m.get("roughnessMap"), "nor": m.get("normalMap")}
            img = lambda f, mode: np.asarray(Image.open(d / f).convert(mode).resize((size, size), Image.LANCZOS))[::-1]
            c = img(files["diff"], "RGB")
            r = img(files["rough"], "L") if files["rough"] else np.full((size, size), 160, np.uint8)
            n = img(files["nor"], "RGB") if files["nor"] else np.full((size, size, 3), 128, np.uint8)
            diff.append(np.concatenate([c, r[..., None]], -1))
            nor.append(np.ascontiguousarray(n[..., :2]))
            info.append({"name": name, "own": True, "atlas": True, "title": f"{sj.get('name', model)} {int(look) + 1:02d}"})
            continue
        d = FABRICS / name
        img = lambda f, mode: np.asarray(Image.open(d / f).convert(mode).resize((size, size), Image.LANCZOS))[::-1]
        c = img("diff.jpg", "RGB")
        r = img("rough.jpg", "L") if (d / "rough.jpg").exists() else np.full((size, size), 217, np.uint8)
        n = img("nor.jpg", "RGB") if (d / "nor.jpg").exists() else np.full((size, size, 3), 128, np.uint8)
        diff.append(np.concatenate([c, r[..., None]], -1))
        nor.append(np.ascontiguousarray(n[..., :2]))
        e = next(x for x in _fab_lib if x["name"] == name)
        info.append({"name": name, "own": bool(e.get("colour")), "title": e.get("title", name)})
    return np.stack(diff).tobytes() + np.stack(nor).tobytes(), {"size": size, "layers": len(FAB_USED), "fabrics": info}


# the brows' landmarks in hm08's UV (Adam's face.json landmarks on base.bin: the same on every body), inner, middle,
# outer; a side's mirror across the face's middle (v 0.48317)
BROW_UV = ((0.81563, 0.49829), (0.81292, 0.51646), (0.82097, 0.53287))
FACE_MID_V = 0.48317
UV_MM = 1045.8                                         # (mm of the face's island a UV unit, skin.json)


def _brows(uu: np.ndarray, vv: np.ndarray, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Both brows over the grid (uu, vv in hm08's UV): R their hair, short strands laid as a brow grows (up and out at
    the head, along it toward the tail over the body, the upper and lower rows meeting at its middle line), G how near
    the brow's middle line a texel is (1 on it, 0 at half again its half-width), so a person's brow is as thick as the
    G they keep (the shader's threshold). Adam grows its brows as strands (hair/grow.ts); the street's people have
    none, so they are drawn here, in the skin, at the close level only"""
    hair = np.zeros(uu.shape, np.float64)
    core = np.zeros(uu.shape, np.float64)
    step = (uu[1, 0] - uu[0, 0]) * UV_MM
    u0, v0 = uu[0, 0] * UV_MM, vv[0, 0] * UV_MM
    H, W = uu.shape
    for side in (1, -1):
        P = np.array([[u * UV_MM, (FACE_MID_V + side * (v - FACE_MID_V)) * UV_MM] for u, v in BROW_UV])
        # (a quadratic through the three, t 0 at the inner, 1 at the outer; run 0.1 short of the inner and 0.14 past the
        # outer: the landmarks sit inside the brow's ends)
        def at(t):
            t = np.asarray(t, np.float64)[..., None]
            return (1 - t) * (1 - 2 * t) * P[0] + 4 * t * (1 - t) * P[1] + t * (2 * t - 1) * P[2]
        ts = np.linspace(-0.1, 1.14, 400)
        C = at(ts)
        # the half-width along it, mm: a blunt head 4.6, the body 3.8, a tail of 0.8
        hw = np.interp(ts, [-0.1, -0.04, 0.15, 0.55, 0.9, 1.14], [2.6, 4.4, 4.6, 3.6, 2.0, 0.8])
        # (the nearest point of the line for every texel: brute force over the 400, in rows)
        X = np.stack([uu * UV_MM, vv * UV_MM], -1)
        best = np.full(uu.shape, 1e9); bt = np.zeros(uu.shape)
        for k in range(len(ts)):
            d = np.hypot(X[..., 0] - C[k, 0], X[..., 1] - C[k, 1])
            m = d < best
            best[m] = d[m]; bt[m] = ts[k]
        w = np.interp(bt, ts, hw)
        g = np.clip(1.0 - best / (1.5 * w), 0.0, 1.0)
        # (the ends rounded: past the line's ends the distance is to the end point, which the nearest-point search gives)
        core = np.maximum(core, g)
        # strands: rooted inside the brow, densest at its middle line
        n = 5200
        t = rng.uniform(-0.1, 1.14, n)
        across = rng.normal(0.0, 0.55, n).clip(-1.4, 1.4)
        c = at(t)
        tan = at(np.minimum(t + 0.01, 1.2)) - at(t - 0.01)
        tan /= np.linalg.norm(tan, axis=-1, keepdims=True)
        nor = np.stack([-tan[:, 1], tan[:, 0]], -1)
        if (nor[:, 0] > 0).mean() > 0.5: nor = -nor           # (the normal up the face: u falls up the face)
        wa = np.interp(t, ts, hw)
        root = c + nor * (across * wa)[:, None]
        # the direction: at the head straight up and a little out; along the body toward the tail, the rows above the
        # line tipped down onto it and those below up onto it
        head = np.clip((0.22 - t) / 0.22, 0.0, 1.0)[:, None]
        up = nor * 1.0 + tan * 0.35
        along = tan + nor * (-0.28 * np.sign(across))[:, None]
        d = up * head + along * (1 - head)
        d /= np.linalg.norm(d, axis=-1, keepdims=True)
        L = rng.uniform(3.0, 7.0, n) * (0.55 + 0.45 * (1 - np.abs(across) / 1.4))
        # splat each strand's points (0.1 mm apart) bilinearly, a strand's weight thinning to its tip
        for k in range(0, 60):
            f = k / 59.0
            q = root + d * (L * f)[:, None]
            x, y = (q[:, 0] - u0) / step, (q[:, 1] - v0) / step
            i0, j0 = np.floor(x).astype(int), np.floor(y).astype(int)
            fx, fy = x - i0, y - j0
            wgt = (1.0 - 0.7 * f) * 0.1 / step * 0.42
            for di, dj, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                ii, jj = i0 + di, j0 + dj
                ok = (ii >= 0) & (ii < H) & (jj >= 0) & (jj < W)
                np.add.at(hair, (ii[ok], jj[ok]), (ww * wgt)[ok])
    hair = 1.0 - np.exp(-hair * 1.6)
    return hair, core


def marks_table(mm: float = 0.25) -> tuple[bytes, dict]:
    """The face's marks the close level draws in its skin (hm08's UV, which its skin carries), over one box of that UV
    from the brows to the chin, a texel every `mm` millimetres, RGBA bytes: R the brows' hair and G how near their middle
    line (_brows), B the lips' vermilion (Adam's face masks' alpha, skin-face.png, the same on every body), A unused.
    x along hm08's u (down the face), y along its v (across it)"""
    from PIL import Image
    human = DRESSED.parent
    sk = json.loads((human / "skin.json").read_text())
    box = next(b for b in sk["face"]["boxes"] if b["v"][0] == 0.0)
    a = np.asarray(Image.open(human / sk["face"]["file"]).convert("RGBA"), np.float64)[..., 3] / 255.0
    Hh, Ww = a.shape
    lu0, lv0, lu1, lv1 = json.loads((human / "lips.json").read_text())["map"]["uv"]
    u0, v0, u1, v1 = 0.797, 0.424, lu1 + 4.0 / UV_MM, 0.5424
    step = mm / UV_MM
    nu, nv = int(np.ceil((u1 - u0) / step)), int(np.ceil((v1 - v0) / step))
    uu, vv = np.meshgrid(u0 + (np.arange(nu) + 0.5) * step, v0 + (np.arange(nv) + 0.5) * step, indexing="ij")
    out = np.zeros((nu, nv, 4), np.uint8)
    # the lips: the face masks' alpha where the lips' box is (and 3 mm round it), nothing elsewhere
    bu0, bv0, bu1, bv1 = box["uv"]
    ex, ey = (uu - bu0) / (bu1 - bu0), (vv - bv0) / (bv1 - bv0)
    tv = box["v"][0] + ey * (box["v"][1] - box["v"][0])
    # (the image's row 0 is the texture's v = 1: skin.ts img flips it)
    x, y = ex * Ww - 0.5, (1.0 - tv) * Hh - 0.5
    x0, y0 = np.clip(np.floor(x).astype(int), 0, Ww - 2), np.clip(np.floor(y).astype(int), 0, Hh - 2)
    fx, fy = np.clip(x - x0, 0, 1), np.clip(y - y0, 0, 1)
    lip = a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy) + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy
    m = 3.0 / UV_MM
    lip *= (uu > lu0 - m) & (uu < lu1 + m) & (vv > lv0 - m) & (vv < lv1 + m)
    hair, core = _brows(uu, vv, np.random.default_rng(7))
    out[..., 0] = np.round(np.clip(hair, 0, 1) * 255)
    out[..., 1] = np.round(np.clip(core, 0, 1) * 255)
    out[..., 2] = np.round(np.clip(lip, 0, 1) * 255)
    # (texel (i, j) at row j: x the u axis, y the v axis)
    return out.transpose(1, 0, 2).copy().tobytes(), {"box": [round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)], "width": nu, "height": nv}


def _extra(lv: dict, n: int, body: str) -> dict:
    """a level's Adam-only data a vertex: its face row in the game's face table (0 none), its fabric (the game's,
    _fabrics) and its place on the fabric's tile"""
    face = np.zeros(n, "<u2")
    if "face" in lv:
        f = lv["face"].astype(np.int64)
        # (the file's is 1 + the body's own row: here 1 + the row in the game's table)
        face = np.where(f > 0, f + _faces_at()[body], 0).astype("<u2")
    fab = _fabrics(lv["fab"]) if "fab" in lv else np.zeros(n, np.uint8)
    uv = lv["uv"].astype("<f4") if "uv" in lv else np.zeros((n, 2), "<f4")
    return {"face": face, "fab": fab, "uv": uv}


_fab_mean: dict = {}


def fabric_mean(f: int) -> int:
    """a fabric's (the game's number, _fabrics) mean colour as the palettes' 0xRRGGBB: its scan's mean in linear light"""
    name = FAB_USED[(f & (FAB_ATLAS - 1)) - 1]
    if name not in _fab_mean:
        from PIL import Image
        if name.startswith("shoe:"):
            _, model, look = name.split(":")
            sj = json.loads((SHOES / model / "shoe.json").read_text())
            src = SHOES / model / sj["looks"][int(look)]["maps"]["0"]
        else:
            src = FABRICS / name / "diff.jpg"
        c = np.asarray(Image.open(src).convert("RGB").resize((64, 64), Image.BOX), np.float64) / 255.0
        lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
        _fab_mean[name] = _hex(lin)
    return _fab_mean[name]


def own_colours(v: np.ndarray, fab: np.ndarray) -> list[int]:
    """Each of the person's colours (top, bottom, shoes, outer: CLASSES) that a fabric in its own colours sets: where
    most of a part's close-level cloth is in one, its mean colour (so the near, middle and far levels, which have no
    fabric, are the colour the close level's pattern averages to), else -1 (the palette's)"""
    out = []
    for k in CLASSES:
        on = (v["reg"][: len(fab)] == getattr(rig, k)) & (fab > 0)
        if not on.any():
            out.append(-1)
            continue
        vals, n = np.unique(fab[on], return_counts=True)
        f = int(vals[n.argmax()])
        out.append(fabric_mean(f) if f & FAB_OWN and n.max() * 2 > on.sum() else -1)
    return out


def pad_extra(x: dict, n: int) -> dict:
    """a level's extra data grown to `n` vertices with none (what is added after it: a phone, a head load, a cap)"""
    k = n - len(x["face"])
    if k <= 0:
        return x
    return {"face": np.concatenate([x["face"], np.zeros(k, "<u2")]), "fab": np.concatenate([x["fab"], np.zeros(k, np.uint8)]),
            "uv": np.concatenate([x["uv"], np.zeros((k, 2), "<f4")])}


def _vertices(VERTEX: np.dtype, lv: dict, h: np.ndarray, heel: dict | None, shade: bool, legs: bool = True) -> tuple[np.ndarray, np.ndarray]:
    """one kind's level in the game's vertex (pack_models.py VERTEX)"""
    from . import ao
    si, sw = lv["skinIndex"].astype(np.int64), lv["skinWeight"].astype(np.int64)
    # (a garment's corner on a foot's bone carried by the shin instead: a trouser leg's or a jogger's hem had up to 60%
    # of the foot in it, and as the heel came up off the ground the back of the hem swung up and out with it, a flap of
    # cloth behind the ankle at every level. Adam's classes: 2 the top, 3 the bottom, 5 the outer)
    cloth = np.isin(lv["cls"], (2, 3, 5))[:, None]
    for foot, shin in ((rig.B["footL"], rig.B["shinL"]), (rig.B["footR"], rig.B["shinR"])):
        si[cloth & (si == foot)] = shin
    p, n = _stance(lv["position"], lv["normal"][:, :3] / 127.0, si, sw, h, heel)
    v = np.zeros(len(p), VERTEX)
    v["p"], v["n"] = p, np.round(np.clip(n, -1, 1) * 127)
    v["reg"] = REGION[np.minimum(lv["cls"], len(REGION) - 1)]
    v["si"], v["sw"] = si, lv["skinWeight"]
    if legs:
        # (and cloth below the knee that went with the thigh goes with the shin: shins.py)
        a, w = v["si"].copy(), v["sw"].copy()
        shins(v["p"], lv["index"].astype(np.int64).reshape(-1, 3), v["reg"], a, w, h)
        v["si"], v["sw"] = a, w
    # (the hat: the person's cap bit shows it)
    v["opt"] = np.where(lv["opt"] > 0, rig.O_CAP, 0)
    v["hair"] = 0
    tri = lv["index"].astype(np.int64).reshape(-1, 3)
    v["ao"] = 255
    if shade and len(tri):
        open_ = ao.occlusion({"p": p, "n": n, "tri": tri}, group=(lv["opt"] > 0).astype(np.int64), dirs=96)
        v["ao"] = np.round(np.clip(open_, 0, 1) * 255)
    return v, tri.reshape(-1)


def index() -> dict:
    return json.loads((DRESSED / "index.json").read_text())


def _tints() -> dict:
    """each garment's tint slots' default colours by class (sRGB 0..1), from Adam's garment index"""
    g = json.loads(GARMENTS.read_text())["garments"]
    out = {}
    for x in g:
        d = {}
        for t in x.get("tintSlots", []):
            d.setdefault(t["class"], t.get("default"))
        out[x["id"]] = d
    return out


def _hex(rgb) -> int:
    """a tint's default (linear, as Adam's materials take it) as the palettes' 0xRRGGBB (sRGB)"""
    enc = lambda c: 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    r, g, b = (int(round(max(0.0, min(1.0, enc(max(0.0, c)))) * 255)) for c in rgb)
    return (r << 16) | (g << 8) | b


bodies_cache: dict = {}


def bodies() -> dict:
    """the bodies the game dresses: id -> (sex, age group, minor, joints (18 x 3))"""
    if bodies_cache:
        return bodies_cache
    ix = index()
    out = bodies_cache
    for body, info in ix["variants"].items():
        out[body] = {"female": info["sex"] == "f", "age": AGE[info["band"]], "minor": bool(info["minor"]),
                     "joints": np.array(info["joints"], np.float64).reshape(-1, 3)[: rig.NB]}
    return out


def outfits(VERTEX: np.dtype, shade: bool = True):
    """(record, [(vertices, index) per level: near, middle, far, close], [each level's extra data, _extra]) for each
    outfit the game wears: the Wardrobe's and the police's (Adam's own kinds from Clay's old outfit list, which the
    Wardrobe's replace, left out), in the game's vertex (`VERTEX`: pack_models.py's). The close level is Adam's LOD 0
    (Kobina, 6 Dec 2026: "LOD 0 at near as is been made in [Adam]")"""
    ix, bs, tints = index(), bodies(), _tints()
    for c in ix["combos"]:
        police = bool(c.get("police"))
        if not (c.get("wardrobe") or police):
            continue
        body = bs[c["variant"]]
        lvs = {lv["name"]: lv for lv in read_hdrs(DRESSED / c["file"])}
        assert set(GAME_ORDER) <= set(lvs), f"{c['file']}: levels {list(lvs)} (street_pack.mjs makes close, near, middle, far)"
        levels, extras = [], []
        for name in GAME_ORDER:
            lv = lvs[name]
            v, idx = _vertices(VERTEX, lv, body["joints"], c.get("heel"), shade, not LEFT.search(c["kind"]))
            if name in ("near", "close"):
                fingers.put(c["variant"], v["p"], v["si"], v["sw"])
            assert len(v) < 65536, f"{c['file']}: {len(v)} vertices (the game's index is 16 bits)"
            levels.append((v, idx.astype("<u2")))
            extras.append(_extra(lv, len(v), c["variant"]))
        if police and len(levels) > 1:
            # (a hat is drawn at the near level alone: the painted levels cannot paint what stands off the body,
            # street_pack.mjs. A police cap is carried to the middle level as it is, so it does not come off where the near
            # level ends; a civilian's cap is not worn on the street yet: src/npc/outfits.ts)
            nv, ni = levels[0]
            tri = ni.astype(np.int64).reshape(-1, 3)
            ht = tri[((nv["opt"] & rig.O_CAP) > 0)[tri].all(1)]
            if len(ht):
                keep = np.unique(ht)
                at = np.full(len(nv), -1, np.int64)
                at[keep] = np.arange(len(keep))
                mv, mi = levels[1]
                levels[1] = (np.concatenate([mv, nv[keep]]), np.concatenate([mi, (at[ht] + len(mv)).reshape(-1).astype("<u2")]))
                extras[1] = pad_extra(extras[1], len(levels[1][0]))
        rids = [g["id"].split("/")[-1] for g in c["garments"]]
        look = c.get("look", {})
        rec = {"body": c["variant"], "kind": c["kind"], "police": police, "beach": bool(c.get("beach")),
               "lift": round(float((c.get("heel") or {}).get("lift", 0.0)), 4),
               "hat": any(g["optional"] for g in c["garments"]), "weight": float(c.get("weight", 1.0)),
               "dressy": look.get("BOTTOM") == "suits" or look.get("TOP") == "shirts", "sport": any(r in SPORT for r in rids),
               "garments": [g["id"] for g in c["garments"]]}
        if police:
            # (the uniform's own colours: the first garment that has the class, its tint's default)
            fixed = {}
            for g in c["garments"]:
                for k, col in tints.get(g["id"], {}).items():
                    if k in CLASSES and k not in fixed and col:
                        fixed[k] = _hex(col)
            # (and where a part is in a fabric in its own colours, a camouflage, that fabric's mean: own_colours)
            rec["colours"] = [o if o >= 0 else fixed.get(k, -1) for k, o in zip(CLASSES, own_colours(levels[3][0], extras[3]["fab"]))]
            rec["palettes"] = [PALETTE["tops"], PALETTE["bottoms"], PALETTE["leather"], PALETTE["suits"]]
            rec["shoe"] = SHOE["leather"]
        else:
            # (a part in a fabric in its own colours is that fabric's mean colour on everyone who wears it: own_colours)
            rec["colours"] = own_colours(levels[3][0], extras[3]["fab"])
            rec["palettes"] = [PALETTE[look.get("TOP", "tops")], PALETTE[look.get("BOTTOM", "bottoms")], PALETTE[look.get("SHOES", "trainers")], PALETTE[look.get("OUTER", "tops")]]
            rec["shoe"] = SHOE.get(look.get("SHOES", "trainers"), 0)
        yield rec, levels, extras


def crown(v: np.ndarray) -> tuple[float, float, float]:
    """where a head load sits: the top of the bare head (the head bone's skin, no hat) in the rest pose"""
    head = (v["si"][:, 0] == rig.B["head"]) & (v["sw"][:, 0] > 200) & (v["reg"] == rig.SKIN) & (v["opt"] == 0)
    p = v["p"][head]
    top = float(p[:, 1].max())
    cap = p[p[:, 1] > top - 0.03]
    return float(cap[:, 0].mean()), top, float(cap[:, 2].mean())
