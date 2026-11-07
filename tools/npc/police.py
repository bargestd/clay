"""The Ghana Police Service's vehicles in the street (Kobina, 7 Nov 2026): a saloon, a pickup, an armoured car and a
motorbike, each in one colour always, dark blue with white lettering for the cars, white with dark blue lettering for
the motorbike; the crest (his picture of it, tools/npc/police/crest.png); light bars on the saloon's and the pickup's
roofs (the armoured car has its own), red and blue, flashing on some of them. Police personnel come later.

What tools/npc/carpack.py does with it, for the ids in LIVERY:
- the paint (PAINT and the taxi wings) becomes POLICE_PAINT (part 25), the vehicle's own colour (dark blue or white)
  with the paint's finish: src/npc/materials.ts does not take the street's colour for it;
- red and blue lamp lenses high on the body (the armoured car's light bar) become SIREN (part 20), as do the lenses of
  the light bar made here (`bar`): src/npc/materials.ts flashes them, red and blue by turns, on SIREN_SHARE of the
  vehicles; dark glass on the roof (the armoured car's light bar's housing) becomes plastic;
- the lettering and the crest are decals: a grid of quads a few millimetres off the body, laid on it by casting rays
  at it, with the atlas's cell (pack_models.py draws the cells into vehicles_atlas.webp: `draw`) on the near level and
  the cell's colours, blurred to the grid, on the middle one, which has no texture. A decal's background is the
  paint's colour as the shader makes it, so the cell's edge does not show; a decal vertex goes with the panel (a door)
  its ray hit.

Cost: the decals are a few hundred triangles a vehicle (12 x 3 quads each), the bar about 100; no new draw (they are
the vehicle's own geometry), no new program, one texture the near level fetches already (the atlas).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
CREST = HERE / "police" / "crest.png"
FONT = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")

#: the parts (src/npc/materials.ts): a light bar's lens, flashing on some police vehicles; numbers stencilled on the body
#: (the atlas's cell a mask: white paint over the body's own colour); paint in its own colour
SIREN, STENCIL, POLICE_PAINT = 20, 21, 25
#: the paints (sRGB, as a vertex's colour: the shader squares it): the cars' dark blue, the motorbike's white
NAVY = (22, 36, 84)
WHITE = (232, 234, 236)
INK_WHITE = (246, 246, 243)
INK_NAVY = NAVY
#: the light bar's lenses (sRGB): red on the driver's side (the model's -z: Ghana drives on the right), blue on the other
RED, BLUE, CLEAR = (230, 22, 18), (20, 70, 235), (225, 228, 232)
BAR_BASE = (24, 25, 27)

#: the atlas's cells (px of the 1024 atlas, x0 y0 x1 y1, v down): POLICE and the crest on the dark blue, then on white.
#: The free corner of the atlas (pack_models.py build_atlas: nothing else reads x < 512, y < 384)
N = 1024
REG_NAVY, REG_WHITE = (0, 0, 512, 184), (0, 192, 512, 376)
TEXT_NAVY, CREST_NAVY = (12, 12, 372, 98), (388, 12, 500, 124)
TEXT_WHITE, CREST_WHITE = (12, 204, 372, 290), (388, 204, 500, 316)
TEXT_ASPECT = (TEXT_NAVY[2] - TEXT_NAVY[0]) / (TEXT_NAVY[3] - TEXT_NAVY[1])
#: the stencilled numbers' masks (white on black) on a black field below the motorbike's plate (pack_models.py): the
#: police armoured car's (Kobina, 7 Nov 2026: GP and a number painted on it) and the army truck's (only numbers, a worn
#: stencil); the paint they are in (linear, as the shader mixes it: materials.ts STENCIL_INK)
REG_STENCIL = (512, 296, 1024, 384)
STENCIL_CELLS = {"gp": ((520, 304, 776, 368), "GP 2084"), "army": ((784, 304, 1016, 368), "48 517")}
STENCIL_INK = 0.78
STENCIL_FONT = Path("/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf")


def _lin(c):
    """sRGB u8 to linear, as the GPU decodes the atlas"""
    c = np.asarray(c, np.float64) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _srgb(lin):
    lin = np.clip(np.asarray(lin, np.float64), 0, 1)
    return np.round(np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055) * 255).astype(int)


def texel_of(paint) -> tuple:
    """the atlas texel that the GPU decodes to the colour the shader makes of a vertex coloured `paint` (it squares the
    vertex's colour, the atlas it decodes as sRGB): a decal's background, so its cell's edge does not show"""
    return tuple(int(v) for v in _srgb((np.asarray(paint, np.float64) / 255) ** 2))


def _text(w: int, h: int, bg, ink) -> Image.Image:
    s = 4
    im = Image.new("RGB", (w * s, h * s), bg)
    d = ImageDraw.Draw(im)
    word = "POLICE"
    if FONT.exists():
        size = int(h * s * 0.98)
        while True:
            f = ImageFont.truetype(str(FONT), size)
            # (a little tracking, as the lettering on the cars is spaced)
            track = size * 0.06
            widths = [d.textlength(ch, font=f) for ch in word]
            total = sum(widths) + track * (len(word) - 1)
            box = f.getbbox(word)
            if total <= w * s * 0.97 and box[3] - box[1] <= h * s * 0.86:
                break
            size -= 4
        x = (w * s - total) / 2
        top = (h * s - (box[3] - box[1])) / 2 - box[1]
        for ch, cw in zip(word, widths):
            d.text((x, top), ch, font=f, fill=ink)
            x += cw + track
    else:
        # (no font: block letters of rectangles)
        raise SystemExit(f"{FONT} is missing: the police lettering needs a bold sans font")
    return im.resize((w, h), Image.LANCZOS)


def _crest(size: int, bg, edge: bool) -> Image.Image:
    """the crest on `bg`, its white background taken away; on the dark blue edged in white, as a badge on the door"""
    src = Image.open(CREST).convert("RGBA")
    a = np.asarray(src).astype(np.int32)
    alpha = a[..., 3].astype(np.uint8)
    if alpha.min() == 255:
        # (a picture without transparency: the background is the white joined to its border, by flood fill)
        from scipy import ndimage
        lab, _ = ndimage.label(a[..., :3].min(2) > 235)
        border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        alpha = (~np.isin(lab, list(border))).astype(np.uint8) * 255
    a = a[..., :3].copy()
    # (the crest's inner circle is see-through in his picture and white on the badge: what the crest encloses is white)
    from scipy import ndimage
    solid = alpha > 127
    holes = ndimage.binary_fill_holes(solid) & ~solid
    a[holes] = 255
    alpha = np.where(holes, 255, alpha).astype(np.uint8)
    ys, xs = np.nonzero(alpha)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    side = max(y1 - y0, x1 - x0)
    pad = int(side * 0.06)
    S = side + 2 * pad
    work = 4 * size
    rgba = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    crop = Image.fromarray(np.dstack([a[y0:y1, x0:x1].astype(np.uint8), alpha[y0:y1, x0:x1]]), "RGBA")
    rgba.paste(crop, (pad + (side - (x1 - x0)) // 2, pad + (side - (y1 - y0)) // 2))
    rgba = rgba.resize((work, work), Image.LANCZOS)
    out = Image.new("RGBA", (work, work), (*bg, 255))
    if edge:
        m = rgba.getchannel("A").filter(ImageFilter.MaxFilter(2 * (work // 60) + 1))
        out.paste(Image.new("RGBA", (work, work), (*INK_WHITE, 255)), (0, 0), m)
    out.alpha_composite(rgba)
    return out.convert("RGB").resize((size, size), Image.LANCZOS)


def _stencil(text: str, w: int, h: int, seed: int) -> Image.Image:
    """a stencilled number, worn: condensed capitals with the stencil's bridges cut (the round ones' tops and bottoms),
    paint missing in blotches and specks; white on black, a mask"""
    s = 4
    W, Hh = w * s, h * s
    im = Image.new("L", (W, Hh), 0)
    d = ImageDraw.Draw(im)
    size = int(Hh * 1.05)
    while True:
        f = ImageFont.truetype(str(STENCIL_FONT), size)
        track = size * 0.08
        widths = [d.textlength(ch, font=f) for ch in text]
        total = sum(widths) + track * (len(text) - 1)
        box = f.getbbox(text)
        if total <= W * 0.96 and box[3] - box[1] <= Hh * 0.8:
            break
        size -= 4
    x = (W - total) / 2
    top = (Hh - (box[3] - box[1])) / 2 - box[1]
    gh = box[3] - box[1]
    for ch, cw in zip(text, widths):
        d.text((x, top), ch, font=f, fill=255)
        if ch not in " -1I":
            # (the bridges: a gap down the middle of the glyph's top and bottom)
            cx, bw = x + cw / 2, gh * 0.075
            d.rectangle((cx - bw / 2, top + box[1] - 2, cx + bw / 2, top + box[1] + gh * 0.2), fill=0)
            d.rectangle((cx - bw / 2, top + box[3] - gh * 0.2, cx + bw / 2, top + box[3] + 2), fill=0)
        x += cw + track
    m = np.asarray(im, np.float64) / 255
    rng = np.random.default_rng(seed)
    blot = np.asarray(Image.fromarray((rng.random((Hh // 10 + 1, W // 10 + 1)) * 255).astype(np.uint8)).resize((W, Hh), Image.BICUBIC), np.float64) / 255
    speck = rng.random((Hh, W))
    m *= np.clip((blot - 0.06) * 5, 0.35, 1.0) * np.where(speck < 0.025, 0.3, 1.0)
    return Image.fromarray(np.round(m * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS).convert("RGB")


_cells: dict | None = None


def cells() -> dict:
    """the cells' pictures, made once: {name: (box, image)}"""
    global _cells
    if _cells is None:
        bn, bw = texel_of(NAVY), texel_of(WHITE)
        tw, th = TEXT_NAVY[2] - TEXT_NAVY[0], TEXT_NAVY[3] - TEXT_NAVY[1]
        cs = CREST_NAVY[2] - CREST_NAVY[0]
        _cells = {"text_navy": (TEXT_NAVY, _text(tw, th, bn, INK_WHITE)), "crest_navy": (CREST_NAVY, _crest(cs, bn, True)),
                  "text_white": (TEXT_WHITE, _text(tw, th, bw, texel_of(INK_NAVY))), "crest_white": (CREST_WHITE, _crest(cs, bw, False))}
        for k, (box, text) in STENCIL_CELLS.items():
            _cells[f"stencil_{k}"] = (box, _stencil(text, box[2] - box[0], box[3] - box[1], len(_cells)))
    return _cells


def draw(at: Image.Image) -> None:
    """the cells into the vehicles' atlas (pack_models.py build_atlas), each on a field of its background"""
    d = ImageDraw.Draw(at)
    d.rectangle(REG_NAVY, fill=texel_of(NAVY))
    d.rectangle(REG_WHITE, fill=texel_of(WHITE))
    d.rectangle(REG_STENCIL, fill=(0, 0, 0))
    for box, im in cells().values():
        at.paste(im, box[:2])


# ---- the vehicles. Decals: (face, centre, height, cell); a face is the side the decal is seen from: "+z" (the right
# side: x reads forwards), "-z" (the left side: x reads backwards), "both" (each side), "top" (read from the front,
# the letters' tops towards the windscreen), "back" (read from behind). The centre is (x, y) on a side, (x, z) on top,
# (z, y) at the back, in the packer's frame (x forward, y up, z right; m). The height is the cell's (POLICE is
# TEXT_ASPECT times as wide). `bar`: the light bar's middle (x), its length across and its depth
LIVERY: dict[str, dict] = {
    "lp-police-saloon": {"paint": NAVY, "decals": [("both", (0.22, 0.55), 0.26, "text"), ("both", (-0.78, 0.67), 0.30, "crest"),
                                                   ("top", (1.68, 0.0), 0.22, "text")],
                         "bar": {"x": -0.30, "len": 0.98, "depth": 0.24}},
    "lp-police-pickup": {"paint": NAVY, "decals": [("both", (0.73, 0.94), 0.17, "text"), ("both", (-0.29, 0.98), 0.26, "crest"),
                                                   ("top", (2.05, 0.0), 0.22, "text")],
                         "bar": {"x": 0.25, "len": 1.12, "depth": 0.26}},
    "lp-police-armoured": {"paint": NAVY, "decals": [("both", (-1.05, 1.2), 0.32, "text"), ("both", (0.42, 1.05), 0.40, "crest"),
                                                     ("top", (1.95, 0.0), 0.25, "text"), ("back", (0.0, 1.22), 0.2, "text")]},
    "lp-police-motorbike": {"paint": WHITE, "bike": True, "decals": [("both", (-0.24, 0.665), 0.07, "text"), ("both", (0.18, 0.87), 0.065, "text")]},
}
#: the share of police vehicles whose light bars flash (src/npc/materials.ts SIREN_SHARE: keep in step)
SIREN_SHARE = 0.35
#: numbers stencilled on the body in place of plates (Kobina, 7 Nov 2026: "army vehicles and police armoured vehicle
#: number plate is just numbers written with grunge stencil text"): decals as above, the face "front" read from ahead,
#: (z, y), the cell's kind; on the front bumper and behind
STENCILS: dict[str, list] = {
    "lp-police-armoured": [("front", (0.0, 0.55), 0.10, "stencil_gp"), ("back", (-0.27, 0.84), 0.10, "stencil_gp")],
    "lp-ural-4320": [("front", (0.42, 1.03), 0.10, "stencil_army"), ("back", (0.0, 1.345), 0.09, "stencil_army")],
}
#: the police's plates (GP and a number, pack_models.py A_POLICE): every police vehicle that has plates (the vans from
#: before, Vladek's, too)
POLICE_PLATES = {"lp-police-saloon", "lp-police-pickup", "lp-sprinter-police-van", "lp-sprinter-police-minibus"}


def of(cid: str) -> dict | None:
    return LIVERY.get(cid)


def stencils(cid: str) -> list:
    return STENCILS.get(cid, [])


def repaint(cid: str, part: np.ndarray, col: np.ndarray) -> None:
    """the paint in the vehicle's own colour (in place: per vertex part and sRGB colour): its paint, and what the
    editor made police paint (part 25, whatever colour it had: Kobina, 7 Nov 2026, a pillar made police paint stayed
    white)"""
    L = LIVERY[cid]
    k = (part == 1) | (part == 24) | (part == POLICE_PAINT)
    part[k] = POLICE_PAINT
    col[k] = L["paint"]


def sirens(pos, tri, part, names_t: np.ndarray, rgb_t: np.ndarray, H: float) -> int:
    """the light bar's lenses a model has (lamps high on the body, red or blue) as SIREN, and the dark glass of its
    housing as plastic; per triangle, in place. How many lenses"""
    cen = pos[tri].mean(1)
    high = cen[:, 1] > 0.88 * H
    lamp = np.array([n.startswith("lamp_") for n in names_t]) & high
    red = (rgb_t[:, 0] > 0.3) & (rgb_t[:, 0] > 3 * rgb_t[:, 2])
    blue = (rgb_t[:, 2] > 0.3) & (rgb_t[:, 2] > 3 * rgb_t[:, 0])
    k = lamp & (red | blue)
    part[k] = SIREN
    part[high & (part == 3) & (cen[:, 1] > 0.95 * H)] = 6
    return int(k.sum())


def _box(c, hx, hy, hz):
    """a box's 12 triangles: positions, normals (flat)"""
    x0, x1, y0, y1, z0, z1 = c[0] - hx, c[0] + hx, c[1] - hy, c[1] + hy, c[2] - hz, c[2] + hz
    faces = [((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), (1, 0, 0)), ((x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (x0, y0, z0), (-1, 0, 0)),
             ((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (0, 1, 0)), ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (0, -1, 0)),
             ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0, 0, 1)), ((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (0, 0, -1))]
    P, Nn = [], []
    for a, b, c_, d, n in faces:
        P += [a, b, c_, a, c_, d]
        Nn += [n] * 6
    return np.array(P, np.float64), np.array(Nn, np.float64)


def bar(cid: str, pos: np.ndarray, tri: np.ndarray):
    """the light bar on the roof, as triangle corners: (positions, normals, parts, sRGB colours), or None. It stands
    on two feet on the roof's highest point at its x"""
    b = LIVERY[cid].get("bar")
    if not b:
        return None
    x, ln, dp = b["x"], b["len"] / 2, b["depth"] / 2
    near = (np.abs(pos[:, 0] - x) < dp + 0.05) & (np.abs(pos[:, 2]) < ln)
    roof = float(pos[near, 1].max())
    P, Nn, Pt, C = [], [], [], []

    def put(c, hx, hy, hz, part, col):
        p, n = _box(c, hx, hy, hz)
        P.append(p); Nn.append(n); Pt.append(np.full(len(p) // 3, part)); C.append(np.tile(col, (len(p), 1)))
    foot, body = 0.035, 0.05
    for s in (-1, 1):
        put((x, roof + foot / 2, s * (ln - 0.12)), 0.05, foot / 2 + 0.01, 0.035, 6, BAR_BASE)
    y = roof + foot + body
    put((x, roof + foot + 0.012, 0.0), dp, 0.012, ln, 6, BAR_BASE)                      # the base
    # the lenses: red on the left (-z), blue on the right, a clear one between; each a little short of the next
    seg = [(-ln, -0.12, RED), (-0.12, 0.12, CLEAR), (0.12, ln, BLUE)]
    for z0, z1, col in seg:
        put((x, y, (z0 + z1) / 2), dp - 0.008, body - 0.012, (z1 - z0) / 2 - 0.004, SIREN if col != CLEAR else 0, col)
    return np.concatenate(P), np.concatenate(Nn), np.concatenate(Pt), np.concatenate(C)


def _rays(o, d, A, B, C):
    """the nearest hit along each ray (origins o, one direction d) against triangles A B C: distance (inf: none), the
    triangle, and its barycentric u, v"""
    e1, e2 = B - A, C - A
    pv = np.cross(d, e2)
    det = (e1 * pv).sum(1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1), 0)
    best = np.full(len(o), np.inf); idx = np.full(len(o), -1); bu = np.zeros(len(o)); bv = np.zeros(len(o))
    for i, oi in enumerate(o):
        tv = oi - A
        u = (tv * pv).sum(1) * inv
        q = np.cross(tv, e1)
        v = (q * d).sum(1) * inv
        t = (q * e2).sum(1) * inv
        hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
        if hit.any():
            k = np.nonzero(hit)[0][np.argmin(t[hit])]
            best[i], idx[i], bu[i], bv[i] = t[k], k, u[k], v[k]
    return best, idx, bu, bv


#: a decal's grid (quads along, across) and how far off the body it stands (m: the plates' 4 mm)
GRID = (12, 3)
LIFT = 0.004
HANDLE = 0.035


def decals(cid: str, pos, nrm, tri, part, pan, vcol):
    """the vehicle's decals as vertices and triangles: (positions, normals, atlas coordinates, sRGB colours at the near
    level (a stencil's the body's under it, which the shader lays the mask over) and at the middle one (the cell blurred
    to the grid; a stencil's mixed into the body's colour), parts, panel per vertex, triangles); laid on the body by rays along the face's inward normal, onto its skin, so a decal over glass or
    off the body's edge loses those quads"""
    L = LIVERY.get(cid, {})
    # (laid on the body's skin: its paint, and what is flush with it in its own colour or plastic, as a pickup's black
    # body-line triangles; never on glass, a lamp, a mirror, the cabin or a wheel)
    on = np.isin(part[tri], (POLICE_PAINT, 0, 6)).all(1)
    A, B, Cc = pos[tri[on, 0]], pos[tri[on, 1]], pos[tri[on, 2]]
    other = ~on
    OA, OB, OC = pos[tri[other, 0]], pos[tri[other, 1]], pos[tri[other, 2]]
    onn = np.nonzero(on)[0]
    ink = "white" if L.get("bike") else "navy"
    P, Nn, UV, Col, Col0, Pt, Pan, T = [], [], [], [], [], [], [], []
    lo, hi = pos.min(0), pos.max(0)
    for face, (a, b), h, kind in L.get("decals", []) + stencils(cid):
        sides = ["+z", "-z"] if face == "both" else [face]
        sten = kind.startswith("stencil")
        box, im = cells()[kind if sten else f"{kind}_{ink}"]
        w = h * ((box[2] - box[0]) / (box[3] - box[1]) if kind != "crest" else 1.0)
        nu, nv = GRID if kind != "crest" else (6, 6)
        small = np.asarray(im.resize((nu + 1, nv + 1), Image.BOX), np.float64)
        for sd in sides:
            # (the decal's frame: right, up, and the way out of the body)
            if sd == "+z":
                U, V, O, c0 = np.array([1, 0, 0.]), np.array([0, 1, 0.]), np.array([0, 0, 1.]), np.array([a, b, hi[2] + 0.5])
            elif sd == "-z":
                U, V, O, c0 = np.array([-1, 0, 0.]), np.array([0, 1, 0.]), np.array([0, 0, -1.]), np.array([a, b, lo[2] - 0.5])
            elif sd == "top":
                U, V, O, c0 = np.array([0, 0, -1.]), np.array([-1, 0, 0.]), np.array([0, 1, 0.]), np.array([a, hi[1] + 0.5, b])
            elif sd == "front":
                U, V, O, c0 = np.array([0, 0, -1.]), np.array([0, 1, 0.]), np.array([1, 0, 0.]), np.array([hi[0] + 0.5, b, a])
            else:
                U, V, O, c0 = np.array([0, 0, 1.]), np.array([0, 1, 0.]), np.array([-1, 0, 0.]), np.array([lo[0] - 0.5, b, a])
            s = np.linspace(0, 1, nu + 1); t = np.linspace(0, 1, nv + 1)
            S_, T_ = np.meshgrid(s, t)
            S_, T_ = S_.ravel(), T_.ravel()
            org = c0[None] + (S_[:, None] - 0.5) * w * U + (0.5 - T_[:, None]) * h * V
            dist, k, bu, bv = _rays(org, -O, A, B, Cc)
            # (what the ray meets first must be paint, or something standing less than HANDLE off it (a door handle, a
            # seam's strip, which the decal goes under): glass or a mirror before it, and the corner is off)
            od, _, _, _ = _rays(org, -O, OA, OB, OC) if len(OA) else (np.full(len(org), np.inf),) * 4
            good = np.isfinite(dist) & (dist <= od + HANDLE)
            hitp = org - O * np.where(good, dist, 0.0)[:, None]
            ti = onn[np.maximum(k, 0)]
            n = (1 - bu - bv)[:, None] * nrm[tri[ti, 0]] + bu[:, None] * nrm[tri[ti, 1]] + bv[:, None] * nrm[tri[ti, 2]]
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            n = np.where((n * O).sum(1, keepdims=True) > 0.2, n, O)
            p = hitp + n * LIFT
            uv = np.stack([(box[0] + S_ * (box[2] - box[0])) / N, (box[1] + T_ * (box[3] - box[1])) / N], 1)
            jj, ii = (T_ * nv).round().astype(int), (S_ * nu).round().astype(int)
            # (the cell's colours as the shader would make them of a vertex's: linear, square-rooted; a stencil's, its
            # paint over the colour of the body under it as the shader mixes them)
            if sten:
                under = (vcol[tri[ti, 0]].astype(np.float64) / 255) ** 2
                mk = small[jj, ii, :1] / 255
                col = np.round(np.sqrt(under * (1 - mk) + STENCIL_INK * mk) * 255).astype(int)
                # (the near level's: the body's own, which the shader lays the mask's paint over)
                col0 = vcol[tri[ti, 0]].astype(int)
            else:
                col = col0 = np.round(np.sqrt(_lin(small[jj, ii])) * 255).astype(int)
            pv = pan[tri[ti, 0]] if pan is not None else np.zeros(len(p), np.uint8)
            base = sum(len(x) for x in P)
            for j in range(nv):
                for i in range(nu):
                    q = [j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i]
                    if not good[q].all() or len(set(pv[q].tolist())) > 1:
                        continue
                    # (wound to face out)
                    f = np.cross(p[q[1]] - p[q[0]], p[q[2]] - p[q[0]])
                    if (f * O).sum() > 0:
                        T += [(base + q[0], base + q[1], base + q[2]), (base + q[0], base + q[2], base + q[3])]
                    else:
                        T += [(base + q[0], base + q[2], base + q[1]), (base + q[0], base + q[3], base + q[2])]
            P.append(p); Nn.append(n); UV.append(uv); Col.append(col); Col0.append(col0); Pan.append(pv)
            Pt.append(np.full(len(p), STENCIL if sten else POLICE_PAINT, np.uint8))
    if not T:
        return None
    # (only the vertices the kept quads use: a ray that missed has no place on the body)
    T = np.array(T, np.int64)
    used, inv = np.unique(T, return_inverse=True)
    pick = lambda xs: np.concatenate(xs)[used]
    return (pick(P).astype(np.float32), pick(Nn).astype(np.float32), pick(UV).astype(np.float32),
            np.clip(pick(Col0), 0, 255).astype(np.uint8), np.clip(pick(Col), 0, 255).astype(np.uint8), pick(Pt), pick(Pan).astype(np.uint8), inv.reshape(-1, 3))
