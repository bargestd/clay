"""Pack the street-life models into the game's compact files (public/data/v1/npc, generated, not in git).

    cd pipeline && uv run python ../tools/npc/pack_models.py [--vehicles | --people] [--spiderbench=/path/to/spiderbench]

Sources:
- Kobina's spiderbench (the people's rig and clips, the phone they hold, the dog, the truck and the bus):
  public/assets/city/npc/people.{json,bin}, public/assets/city/vehicles.glb with its atlas. The vertex data is copied
  as it is; what changes is the selection (the clips the game plays, the vehicles Accra has) and the container. Its
  people, its photo faces and (since 13 Oct 2026) its cars are not used.
- blender/npc/accra_vehicles.py -> public/data/v1/npc/src/accra_vehicles.glb: the trotro and the okada.
- tools/npc/cars.py: the saloon, the hatchback, the 4x4 and the pickup, made there (flat panels, a fifth of the
  triangles of the ones they replace).

Writes:
- vehicles.json + vehicles.bin (the middle and far levels of 8 models) and vehicles0.bin (the near level, fetched on
  the presets that draw it). A vertex is 20 bytes: position (3 x f32), normal (3 x i8) and part (u8), base colour
  (3 x u8, sRGB: the atlas sampled at the vertex, so those levels need no texture) and ambient occlusion (u8). The
  near level's is 24 bytes (`vertex0` in the json): the same and the atlas coordinate (2 x u16, normalised; 0, 0 =
  no texture here, the colour is the vertex's). Indices u16. At the near and middle levels a wheel's vertices have
  bit 128 of the part byte set and their axle in bits 32 and 64 (0 the front one): the game spins them about the
  axle and turns the front pair with the steering (`wheels` in the json, a level: the axles' x, the wheel's radius,
  the front wheels' centre from the middle, whether they steer).
- vehicles_atlas.webp (1024 x 1024, the presets with the near level): spiderbench's lamp lenses and grilles where
  its models look them up, and in place of everything that carried New York or brand text: Ghanaian-style number
  plates with invented numbers (four white, four yellow, a motorbike's), a plain box side for the truck, a blank
  destination board and roof band for the bus. Nothing else of the original is in it.
- people.json + people.bin (the middle and far levels of 8 people, the dog, the clips) and people0.bin (the near
  level, fetched on the presets that draw it). The people are made here, by tools/npc/people (their own bodies, heads,
  hair, clothes and footwear, on spiderbench's rig so that its clips play on them). A vertex is 32 bytes: position
  (3 x f32), normal (3 x i8) and region (u8), four bones (u8) and weights (u8), occlusion, optional-part bits, and the
  hairstyles it belongs to (u16, a bit each; 0 = everyone's), and 4 more: where it moves to on a child (3 x i8, half
  millimetres) and a spare. The clips are half floats: per frame per bone three RGBA
  texels (a 3 x 4 matrix by rows), and after the rig's bones one texel a bone for each other skeleton (Kobina's
  Sketchfab people, tools/npc/people/lowpoly.py: where its joints are, the clips retargeted); the walks, the jog and the run are baked from spiderbench's Spider-Man gait
  (tools/npc/gait_bake.mjs, run it first), the others are spiderbench's. Every person but the office worker carries a
  head load on optional-part bit 64 (a basin of goods, a heaped tray, a tied bundle or a sack: about 60, 30 and 15
  triangles at the three levels), made here: it rides on the head bone and is drawn for those the simulation gives one.
- people00.bin: the Sketchfab people's close level (Loop-subdivided, lowpoly.py), fetched by the presets that draw it
  (Quality.lifeClose).
- faces.webp (1280 x 1600: 4 x 5 faces of 320 px: eight men, eight women, two boys, two girls) and faces_n.webp (the
  same cells at 160 px: the surface's direction and how matt it is), painted by tools/npc/people/faces.py.
"""
from __future__ import annotations

import json
import math
import re
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "v1" / "npc"
SB = Path(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--spiderbench=")), "/Users/kobina/WebstormProjects/spiderbench"))

# the simulation's vehicle roles, in its order (wasm/accra-sim/src/lib.rs M_*): name, source file, node
VEHICLES = [("sedan", "cars", "sedan"), ("hatch", "cars", "hatch"), ("suv", "cars", "suv"), ("pickup", "cars", "pickup"),
            ("trotro", "accra", "trotro"), ("truck", "sb", "truck"), ("bus", "sb", "bus"), ("moto", "accra", "moto")]
# where a role's own model is missing, the nearest thing that exists
FALLBACK = {"trotro": ("sb", "van")}
# the ones that work for a living carry yellow plates; a private car's are white (a taxi's turn yellow in the shader)
COMMERCIAL = {"trotro", "truck", "bus"}
# people: built here (tools/npc/people: bodies, heads, faces, hair, clothes, footwear), on spiderbench's rig. What each
# carries on the head when optional-part bit 64 is set (the office worker carries nothing)
LOADS = {"m_tee": "sack", "f_dress": "basin", "m_shorts": "tray", "f_casual": "tray", "f_kaba": "basin", "m_shirt": "bundle", "f_skirt": "bundle",
         "lp_m_tee": "sack", "lp_f_casual": "tray", "lp_f_dress": "basin"}
# clips, in the simulation's order (ped.rs C_*). The walks, the jog and the run are baked from spiderbench's Spider-Man
# gait for this rig (tools/npc/gait_bake.mjs -> src/gait.bin); the rest are spiderbench's own, as they are
CLIPS = ["walk", "walkF", "walkCarry", "walkBrisk", "walkStroll", "walkOld", "walkPhone", "run", "idle", "idleShift", "idleHip",
         "idlePockets", "idleCrossed", "talk", "talk2", "listen", "phone", "wave", "jog", "walkLoad"]

CT = {5126: ("<f4", 4), 5123: ("<u2", 2), 5125: ("<u4", 4), 5121: ("u1", 1), 5120: ("i1", 1), 5122: ("<i2", 2)}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


class Glb:
    def __init__(self, path: Path):
        d = path.read_bytes()
        n = struct.unpack_from("<I", d, 12)[0]
        self.j = json.loads(d[20:20 + n])
        self.bin = d[20 + n + 8:]

    def get(self, i: int) -> np.ndarray:
        a = self.j["accessors"][i]
        v = self.j["bufferViews"][a["bufferView"]]
        dt, size = CT[a["componentType"]]
        n = NC[a["type"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = v.get("byteStride", 0)
        if stride and stride != size * n:
            raw = np.frombuffer(self.bin, np.uint8, stride * a["count"], off).reshape(-1, stride)[:, :size * n]
            out = np.frombuffer(raw.tobytes(), dt).reshape(-1, n)
        else:
            out = np.frombuffer(self.bin, dt, a["count"] * n, off).reshape(-1, n)
        if a.get("normalized"):
            out = out.astype(np.float32) / float(np.iinfo(out.dtype).max)
        return out

    def mesh(self, name: str):
        node = next((x for x in self.j["nodes"] if x.get("name") == name and "mesh" in x), None)
        if node is None:
            return None
        p = self.j["meshes"][node["mesh"]]["primitives"][0]
        at = p["attributes"]
        return {k: self.get(v).astype(np.float32) for k, v in at.items()} | {"index": self.get(p["indices"]).reshape(-1).astype(np.uint32)}


def srgb8(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    return np.round(s * 255).astype(np.uint8)


# ---- the vehicle atlas. Coordinates below are the atlas's own (0 .. 1, v down), the same in spiderbench's 2048 px
# original and the 1024 px one written here. What its models look up, by part:
A_LAMPS = (0.0, 0.375, 0.5, 0.5)            # head lens, tail lens, honeycomb grille, chrome grille: kept as they are
A_PLATE = (0.0, 0.5, 0.125, 0.5625)         # the New York plate, front and rear of every model: moved to the new ones
A_PANEL = (0.5, 0.5, 1.0, 0.75)             # the truck's box side (a haulier's logo): plain here
A_BAND = (0.25, 0.609375, 0.5, 0.640625)    # the bus's roof band (the operator's name): plain
A_DEST = (0.0, 0.59375, 0.25, 0.625)        # the bus's destination board: blank
# and the new plates: 256 x 64 px each (a long plate, 4 : 1), two by two of a colour. A vehicle's own is the first
# of its colour; src/npc/materials.ts steps to one of the four by the vehicle, and from white to yellow on a taxi
A_WHITE = (0.5, 0.8125)
A_YELLOW = (0.5, 0.0)
A_TILE = (0.25, 0.0625)
A_MOTO = (0.5, 0.140625, 0.625, 0.234375)   # the okada's: 128 x 96 px, two lines
#: the part id of a number plate at the near level (spiderbench's parts end at 22): the shader picks its tile
PART_PLATE = 23

PLATE_WHITE = (242, 242, 236)
PLATE_YELLOW = (244, 194, 20)
INK = (18, 18, 18)
# invented numbers in the real pattern (region, number, year)
PLATES_WHITE = ["GR 4827-21", "GT 7315-19", "GW 2096-23", "GE 5631-20"]
PLATES_YELLOW = ["GT 1948-18", "GR 8203-22", "GN 6472-17", "GS 3059-20"]
PLATE_MOTO = ("M-22", "GR 6184")

# plate lettering without a font file: strokes on a 4 x 6 grid (x right, y down), drawn with round ends
GLYPHS = {
    "0": [[(0.7, 0), (3.3, 0), (4, 0.7), (4, 5.3), (3.3, 6), (0.7, 6), (0, 5.3), (0, 0.7), (0.7, 0)]],
    "1": [[(0.9, 1.3), (2.3, 0), (2.3, 6)]],
    "2": [[(0, 0.9), (0.8, 0), (3.2, 0), (4, 0.8), (4, 2.3), (0, 6), (4, 6)]],
    "3": [[(0, 0), (4, 0), (1.9, 2.6), (3.2, 2.6), (4, 3.4), (4, 5.2), (3.2, 6), (0.8, 6), (0, 5.2)]],
    "4": [[(3, 6), (3, 0), (0, 4.2), (4, 4.2)]],
    "5": [[(4, 0), (0, 0), (0, 2.6), (3.2, 2.6), (4, 3.4), (4, 5.2), (3.2, 6), (0.8, 6), (0, 5.2)]],
    "6": [[(3.6, 0), (1.7, 0), (0, 1.7), (0, 5.2), (0.8, 6), (3.2, 6), (4, 5.2), (4, 3.6), (3.2, 2.8), (0, 2.8)]],
    "7": [[(0, 0), (4, 0), (1.4, 6)]],
    "8": [[(0.8, 0), (3.2, 0), (4, 0.8), (4, 2), (3.2, 2.8), (0.8, 2.8), (0, 2), (0, 0.8), (0.8, 0)],
          [(0.8, 2.8), (0, 3.6), (0, 5.2), (0.8, 6), (3.2, 6), (4, 5.2), (4, 3.6), (3.2, 2.8)]],
    "9": [[(0.4, 6), (2.3, 6), (4, 4.3), (4, 0.8), (3.2, 0), (0.8, 0), (0, 0.8), (0, 2.4), (0.8, 3.2), (4, 3.2)]],
    "G": [[(4, 0.9), (3.2, 0), (0.8, 0), (0, 0.8), (0, 5.2), (0.8, 6), (3.2, 6), (4, 5.2), (4, 3.2), (2.2, 3.2)]],
    "R": [[(0, 6), (0, 0), (3.2, 0), (4, 0.8), (4, 2.2), (3.2, 3), (0, 3)], [(2, 3), (4, 6)]],
    "T": [[(0, 0), (4, 0)], [(2, 0), (2, 6)]],
    "W": [[(0, 0), (0.9, 6), (2, 2.4), (3.1, 6), (4, 0)]],
    "E": [[(4, 0), (0, 0), (0, 6), (4, 6)], [(0, 3), (3, 3)]],
    "S": [[(4, 0.8), (3.2, 0), (0.8, 0), (0, 0.8), (0, 2.2), (0.8, 3), (3.2, 3), (4, 3.8), (4, 5.2), (3.2, 6), (0.8, 6), (0, 5.2)]],
    "N": [[(0, 6), (0, 0), (4, 6), (4, 0)]],
    "M": [[(0, 6), (0, 0), (2, 3.4), (4, 0), (4, 6)]],
    "H": [[(0, 0), (0, 6)], [(4, 0), (4, 6)], [(0, 3), (4, 3)]],
    "-": [[(0.9, 3), (3.1, 3)]],
}
SS = 4   # plates are drawn at four times their size and reduced


def text_width(text: str, w: float, gap: float) -> float:
    return sum((w * 0.5 if ch == " " else w) + gap for ch in text) - gap


def stroke_text(d: ImageDraw.ImageDraw, text: str, x: float, y: float, h: float, w: float, gap: float, t: float, fill=INK) -> None:
    for ch in text:
        if ch == " ":
            x += w * 0.5 + gap
            continue
        for line in GLYPHS[ch]:
            pts = [(x + px / 4 * w, y + py / 6 * h) for px, py in line]
            d.line(pts, fill=fill, width=round(t), joint="curve")
            for px, py in pts:
                d.ellipse((px - t / 2, py - t / 2, px + t / 2, py + t / 2), fill=fill)
        x += w + gap


def flag_box(d: ImageDraw.ImageDraw, x: float, y: float, w: float, h: float) -> None:
    """red, gold and green with the black star"""
    for k, c in enumerate(((206, 17, 38), (252, 209, 22), (0, 107, 63))):
        d.rectangle((x, y + k * h / 3, x + w, y + (k + 1) * h / 3), fill=c)
    cx, cy, r = x + w / 2, y + h / 2, h / 6 * 0.92
    star = [(cx + (r if k % 2 == 0 else r * 0.4) * math.sin(k * math.pi / 5), cy - (r if k % 2 == 0 else r * 0.4) * math.cos(k * math.pi / 5)) for k in range(10)]
    d.polygon(star, fill=(0, 0, 0))


def plate_long(text: str, bg: tuple[int, int, int]) -> Image.Image:
    """256 x 64: the flag box and GH at the left, the registration in black"""
    w, h, s = 256, 64, SS
    im = Image.new("RGB", (w * s, h * s), bg)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3 * s, 3 * s, (w - 3) * s - 1, (h - 3) * s - 1), radius=7 * s, outline=INK, width=round(2.2 * s))
    flag_box(d, 11 * s, 11 * s, 28 * s, 24 * s)
    stroke_text(d, "GH", 12.5 * s, 40 * s, 13 * s, 10.5 * s, 4.5 * s, 2.8 * s)
    cw, gap, th = 15.5 * s, 5.4 * s, 5.2 * s
    x0 = (46 * s + (w - 7) * s - text_width(text, cw, gap)) / 2
    stroke_text(d, text, x0, 13.5 * s, 37 * s, cw, gap, th)
    return im.resize((w, h), Image.LANCZOS)


def plate_moto(lines: tuple[str, str], bg: tuple[int, int, int]) -> Image.Image:
    """128 x 96: two lines"""
    w, h, s = 128, 96, SS
    im = Image.new("RGB", (w * s, h * s), bg)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3 * s, 3 * s, (w - 3) * s - 1, (h - 3) * s - 1), radius=7 * s, outline=INK, width=round(2.2 * s))
    for k, text in enumerate(lines):
        cw, gap, th = 12.5 * s, 4.6 * s, 4.6 * s
        stroke_text(d, text, (w * s - text_width(text, cw, gap)) / 2, (12 + k * 39) * s, 32 * s, cw, gap, th)
    return im.resize((w, h), Image.LANCZOS)


def box_panel(w: int, h: int) -> Image.Image:
    """the side of a box truck with nothing written on it: panels, rivets along the rails, road dirt towards the sill"""
    rng = np.random.default_rng(7)
    img = np.empty((h, w, 3), np.float32)
    img[:] = (222, 220, 214)
    y = np.linspace(0, 1, h)[:, None]
    # streaks that run down from the top rail and dirt thrown up from the road
    streak = np.convolve(rng.random(w + 16), np.ones(9) / 9, "valid")[:w][None, :]
    img *= (1.0 - 0.07 * np.clip(streak * 2.2 - 0.9, 0, 1) * (1 - y) ** 0.6)[..., None]
    dirt = np.clip((y - 0.72) / 0.28, 0, 1) ** 1.6 * (0.55 + 0.45 * np.convolve(rng.random(w + 32), np.ones(17) / 17, "valid")[:w][None, :])
    img = img * (1 - 0.5 * dirt[..., None]) + np.array((150, 132, 108), np.float32) * 0.5 * dirt[..., None]
    for k in range(1, 8):                                  # panel joints
        x = round(k * w / 8)
        img[:, x - 1:x] *= 0.80
        img[:, x:x + 1] *= 1.05
    for yy in (6, h - 7):                                  # rivets on the top and bottom rails
        for x in range(8, w, 16):
            img[yy - 1:yy + 1, x - 1:x + 1] *= 0.78
    img[:3] *= 0.86
    img[-3:] *= 0.8
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def build_atlas(src: Image.Image) -> tuple[Image.Image, dict]:
    """The 1024 px atlas, and the flat colour that stands for each new tile at the levels that carry no texture."""
    n = 1024
    at = Image.new("RGB", (n, n), (232, 232, 228))
    px = lambda r: tuple(round(v * n) for v in r)
    # the lamp lenses and the grilles, from the original
    x0, y0, x1, y1 = A_LAMPS
    s = src.size[0]
    at.paste(src.crop((round(x0 * s), round(y0 * s), round(x1 * s), round(y1 * s))).resize((round((x1 - x0) * n), round((y1 - y0) * n)), Image.LANCZOS), px((x0, y0)))
    # the plates, each colour among its own so that reduced copies of the atlas do not mix the two
    d = ImageDraw.Draw(at)
    d.rectangle((512, 768, n, n), fill=PLATE_WHITE)
    d.rectangle((512, 0, n, 384), fill=PLATE_YELLOW)
    for k in range(4):
        off = (round(A_TILE[0] * n) * (k % 2), round(A_TILE[1] * n) * (k // 2))
        at.paste(plate_long(PLATES_WHITE[k], PLATE_WHITE), (round(A_WHITE[0] * n) + off[0], round(A_WHITE[1] * n) + off[1]))
        at.paste(plate_long(PLATES_YELLOW[k], PLATE_YELLOW), (round(A_YELLOW[0] * n) + off[0], round(A_YELLOW[1] * n) + off[1]))
    at.paste(plate_moto(PLATE_MOTO, PLATE_YELLOW), px(A_MOTO[:2]))
    # what was lettered, plain
    x0, y0, x1, y1 = px(A_PANEL)
    panel = box_panel(x1 - x0, y1 - y0)
    at.paste(panel, (x0, y0))
    band, dest = (236, 236, 232), (9, 9, 10)
    d.rectangle((256, 608, 511, 671), fill=band)
    d.rectangle((0, 592, 255, 655), fill=dest)
    flat = {"white": PLATE_WHITE, "yellow": PLATE_YELLOW, "panel": tuple(int(v) for v in np.asarray(panel).reshape(-1, 3).mean(0)),
            "band": band, "dest": dest, "ads": (214, 214, 210)}
    return at, flat


def inside(uv: np.ndarray, r: tuple[float, float, float, float]) -> np.ndarray:
    e = 1e-3
    return (uv[:, 0] >= r[0] - e) & (uv[:, 0] <= r[2] + e) & (uv[:, 1] >= r[1] - e) & (uv[:, 1] <= r[3] + e)


def sb_vertices(name: str, m: dict, old: np.ndarray, new: np.ndarray, flat: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """A spiderbench model's colour, occlusion, atlas coordinate (0, 0 where the colour is the vertex's) and part."""
    uv = m["TEXCOORD_0"]
    part = np.round(m["TEXCOORD_1"][:, 0]).astype(np.uint8)
    # the atlas at the vertex (its v runs down, as the file's does); COLOR_0.r is the baked occlusion
    at = lambda a: a[np.clip((uv[:, 1] * a.shape[0]).astype(int), 0, a.shape[0] - 1), np.clip((uv[:, 0] * a.shape[1]).astype(int), 0, a.shape[1] - 1)].astype(np.uint8)
    col = at(old)
    ao = np.round(np.clip(np.power(m["COLOR_0"][:, 0], 1 / 2.2), 0, 1) * 255).astype(np.uint8)
    out = np.zeros_like(uv)
    lamps = np.isin(part, (2, 6, 7, 8)) & inside(uv, A_LAMPS)
    out[lamps] = uv[lamps]
    col[lamps] = at(new)[lamps]
    plate = (part == 0) & inside(uv, A_PLATE)
    base = A_YELLOW if name in COMMERCIAL else A_WHITE
    out[plate] = np.stack([base[0] + (uv[plate, 0] - A_PLATE[0]) / (A_PLATE[2] - A_PLATE[0]) * A_TILE[0],
                           base[1] + (uv[plate, 1] - A_PLATE[1]) / (A_PLATE[3] - A_PLATE[1]) * A_TILE[1]], 1)
    col[plate] = flat["yellow" if name in COMMERCIAL else "white"]
    for key, rect, p in (("panel", A_PANEL, 0), ("band", A_BAND, 0), ("dest", A_DEST, 14)):
        k = (part == p) & inside(uv, rect) & ~plate
        out[k] = uv[k]
        col[k] = flat[key]
    col[part == 15] = flat["ads"]                              # the advertising frames on the bus: empty
    col[part == 1] = 255                                       # paint takes the vehicle's colour
    part = part.copy()
    part[plate] = PART_PLATE
    return col, ao, out, part


def accra_vertices(name: str, m: dict, flat: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """The trotro and the okada: vertex colours, and the plate rectangles (pale cream, part 0) given their plates."""
    pos, nrm = m["POSITION"], m["NORMAL"]
    part = np.round(m["TEXCOORD_1"][:, 0]).astype(np.uint8)
    lin = m["COLOR_0"][:, :3]
    col = srgb8(lin)
    ao = np.round(np.clip(m["COLOR_0"][:, 3] if m["COLOR_0"].shape[1] > 3 else np.ones(len(pos)), 0, 1) * 255).astype(np.uint8)
    uv = np.zeros((len(pos), 2), np.float32)
    cream = (part == 0) & (np.abs(lin - np.array([0.80, 0.78, 0.70], np.float32)).max(1) < 0.04)
    col[cream] = flat["yellow"]
    part = part.copy()
    for sign in (1, -1):                                       # the front plate, the rear one
        k = cream & (nrm[:, 0] * sign > 0.9)
        if not k.any():
            continue
        z, y = pos[k, 2], pos[k, 1]
        # read from outside: left to right is towards -Z from the front (the models face +X, their right is +Z)
        u = (z.max() - z) / (z.max() - z.min()) if sign > 0 else (z - z.min()) / (z.max() - z.min())
        v = (y.max() - y) / (y.max() - y.min())
        if name == "moto":
            uv[k] = np.stack([A_MOTO[0] + u * (A_MOTO[2] - A_MOTO[0]), A_MOTO[1] + v * (A_MOTO[3] - A_MOTO[1])], 1)
        else:
            uv[k] = np.stack([A_YELLOW[0] + u * A_TILE[0], A_YELLOW[1] + v * A_TILE[1]], 1)
            part[k] = PART_PLATE
    return col, ao, uv, part


#: the wheels of the trotro and the okada (blender/npc/accra_vehicles.py): axles, radius, the tyre's band across, steered
WHEELS = {"trotro": ([1.60, -1.29], 0.33, (0.64, 0.85), True), "moto": ([0.70, -0.57], 0.30, (0.0, 0.055), False)}


def find_wheels(name: str, pos: np.ndarray, part: np.ndarray) -> tuple[np.ndarray, dict]:
    """Which axle each vertex turns with (0 none, 1 the front one, 2 the rear) and where the wheels are. A model whose
    wheels are not listed has them found: its tyres are the rubber that stands on the ground."""
    if name in WHEELS:
        axles, r, band, steer = WHEELS[name]
    else:
        # an axle is over where its tyres meet the ground (mudflaps hang near them but do not touch it); the tyre's
        # radius is half its height there, and its band across is the rubber's
        rub = pos[part == 5]
        down = rub[rub[:, 1] < 0.02]
        xs = np.sort(down[:, 0])
        found = []
        for g in np.split(xs, np.nonzero(np.diff(xs) > 0.6)[0] + 1):
            xa = float(0.5 * (g.min() + g.max()))
            q = rub[np.abs(rub[:, 0] - xa) < 0.12]
            r_ = float(q[:, 1].max()) / 2
            tyre = rub[(rub[:, 0] - xa) ** 2 + (rub[:, 1] - r_) ** 2 <= (r_ * 1.04 + 0.004) ** 2]
            found.append((xa, r_, float(np.abs(tyre[:, 2]).min()), float(np.abs(tyre[:, 2]).max())))
        found.sort(reverse=True)
        assert len(found) == 2, f"{name}: {len(found)} axles found"
        axles, r = [found[0][0], found[1][0]], max(f[1] for f in found)
        # (hubs stand a little proud of their tyres)
        band, steer = (min(f[2] for f in found) - 0.02, max(f[3] for f in found) + 0.07), True
        front = (found[0][2], found[0][3])
    wheel = np.zeros(len(pos), np.uint8)
    az = np.abs(pos[:, 2])
    for k, xa in enumerate(axles):
        inside = ((pos[:, 0] - xa) ** 2 + (pos[:, 1] - r) ** 2 <= (r * 1.04 + 0.004) ** 2) & (az >= band[0]) & (az <= band[1])     # (a tyre of n sides: its corners stand out past half its height)
        wheel[inside] = k + 1
    track = 0.5 * (band[0] + band[1]) if name in WHEELS else 0.5 * (front[0] + front[1])
    return wheel, {"axles": [round(a, 4) for a in axles], "r": round(r, 4), "track": round(track, 4), "steer": int(steer)}


def pack_vehicles() -> None:
    import cars
    sb = Glb(SB / "public/assets/city/vehicles.glb")
    src = Image.open(SB / "public/assets/city/tex/vehicles_atlas2.webp").convert("RGB")
    atlas = np.asarray(src)
    new_img, flat = build_atlas(src)
    new_atlas = np.asarray(new_img)
    acc_path = OUT / "src" / "accra_vehicles.glb"
    accra = Glb(acc_path) if acc_path.exists() else None
    blob, near = bytearray(), bytearray()
    models = []
    for name, src_, node in VEHICLES:
        if src_ == "accra" and (accra is None or accra.mesh(node) is None):
            if name not in FALLBACK:
                print(f"  {name}: no model yet (run blender/npc/accra_vehicles.py); left out", file=sys.stderr)
                models.append({"name": name, "lods": []})
                continue
            src_, node = FALLBACK[name]
            print(f"  {name}: its own model is missing, using spiderbench's {node}", file=sys.stderr)
        g = sb if src_ == "sb" else accra
        lods, wheels = [], []
        dims = None
        for level, suffix in enumerate(("", "_l1", "_l2")):
            if src_ == "cars":
                d = cars.build(node, level)
                pos, nrm, uv, part, idx = d["p"], d["n"], d["uv"], d["part"], d["tri"].reshape(-1).astype(np.uint32)
                col, ao = srgb8(d["col"]), np.round(np.clip(d["ao"], 0, 1) * 255).astype(np.uint8)
                wheel, wmeta = d["wheel"], {k: (int(v) if k == "steer" else v) for k, v in d["wheels"].items()}
            else:
                m = g.mesh(node + suffix)
                if m is None:
                    raise SystemExit(f"{node}{suffix} is not in the {src_} file")
                pos, nrm, idx = m["POSITION"], m["NORMAL"], m["index"]
                col, ao, uv, part = sb_vertices(name, m, atlas, new_atlas, flat) if src_ == "sb" else accra_vertices(name, m, flat)
                wheel, wmeta = find_wheels(name, pos, part) if level < 2 else (np.zeros(len(pos), np.uint8), None)
            if dims is None:
                lo, hi = pos.min(0), pos.max(0)
                dims = [float(hi[0] - lo[0]), float(hi[2] - lo[2]), float(hi[1])]
            first = level == 0
            fields = [("p", "<f4", 3), ("n", "i1", 3), ("part", "u1"), ("c", "u1", 3), ("ao", "u1")] + ([("uv", "<u2", 2)] if first else [])
            v = np.zeros(len(pos), np.dtype(fields))
            # the plate's own part id is the near level's alone: the others keep a plain one
            part = (part if first else np.where(part == PART_PLATE, 0, part)).astype(np.uint8)
            assert part.max() < 32
            if level < 2:
                # a wheel's vertices say so, and which axle: the near and middle programs turn them
                part = np.where(wheel > 0, part | 128 | ((np.maximum(wheel, 1) - 1) << 5), part).astype(np.uint8)
                wheels.append(wmeta)
                t = wheel[idx.reshape(-1, 3)] > 0
                mixed = int((t.any(1) & ~t.all(1)).sum())
                if mixed:
                    print(f"  {name} level {level}: {mixed} triangles join a wheel to what does not turn", file=sys.stderr)
            v["p"], v["n"], v["part"], v["c"], v["ao"] = pos, np.round(np.clip(nrm, -1, 1) * 127), part, col, ao
            if first:
                v["uv"] = np.round(np.clip(uv, 0, 1) * 65535)
            assert len(pos) < 65536
            out = near if first else blob
            lods.append({"nv": len(pos), "ni": len(idx), "v": len(out), "i": len(out) + v.nbytes})
            out += v.tobytes() + idx.astype("<u2").tobytes()
            out += b"\0" * (-len(out) % 4)
        models.append({"name": name, "len": round(dims[0], 3), "wid": round(dims[1], 3), "hgt": round(dims[2], 3), "lods": lods, "wheels": wheels})
        print(f"  {name:7s} {dims[0]:.2f} x {dims[1]:.2f} x {dims[2]:.2f} m, triangles {[l['ni'] // 3 for l in lods]}", file=sys.stderr)
    (OUT / "vehicles.bin").write_bytes(blob)
    (OUT / "vehicles0.bin").write_bytes(near)
    new_img.save(OUT / "vehicles_atlas.webp", quality=90, method=6)
    (OUT / "vehicles.json").write_text(json.dumps({
        "v": 4, "vertex": 20, "vertex0": 24, "models": models,
        "atlas": {"file": "vehicles_atlas.webp", "size": new_img.size[0], "white": A_WHITE, "yellow": A_YELLOW, "tile": A_TILE, "platePart": PART_PLATE}},
        separators=(",", ":")))
    print(f"vehicles: {len(blob) / 1e6:.2f} MB (middle and far levels), near level {len(near) / 1e6:.2f} MB, "
          f"atlas {(OUT / 'vehicles_atlas.webp').stat().st_size / 1e3:.0f} kB", file=sys.stderr)


# ---- head loads: a few triangles on the crown, made here. Regions: ACC (6) is the basin or the tray, in the colour
# of the person's bag; OUTER (5) the goods, in the colour the simulation gives nobody else a use for (only the suit
# has an outer garment, and it carries nothing); TOP (1) cloth, which takes the person's top and its print; WHITE (8)
R_TOP, R_OUTER, R_ACC, R_WHITE = 1, 5, 6, 8
R_FACE = 13
VERTEX = np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("reg", "u1"), ("si", "u1", 4), ("sw", "u1", 4), ("ao", "u1"), ("opt", "u1"), ("hair", "<u2"),
                   ("child", "i1", 3), ("pad", "u1")])
#: a child's move is stored in these (m): half a millimetre, up to 6 cm
CHILD_UNIT = 0.0005
#: a Sketchfab person's hairstyle's place from the head's centre (m): 2.5 mm, up to 32 cm
HAIR_UNIT = 0.0025
#: and a skirt's drop from the waist: 5 mm, up to 63 cm
SKIRT_UNIT = 0.005
LOAD_BIT = 64
#: the top bit of a vertex's `hair`: a Sketchfab person's (its kind is the high byte's other seven)
OWN_BIT = 0x8000
HEAD_BONE = 4


def lathe(segs: list[tuple], n: int, sx: float = 1.0, sz: float = 1.0, phase: float = 0.0, smooth: bool = False,
          at: tuple[float, float] = (0.0, 0.0), lying: float | None = None) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Bands of a surface of revolution with `n` sides, stretched to an ellipse (or, with four sides, a rectangle).
    `segs`: (r0, y0, r1, y1, region, ao0, ao1), given from the underside outward, up the outside and in over the top;
    a radius of 0 closes the band to a fan. Faceted unless `smooth`. `lying`: the axis laid along the head (front to
    back) at that height, for a thing longer than it is tall. Returns positions, normals, regions, occlusion and
    triangles (anticlockwise seen from outside)."""
    P: list = []
    N: list = []
    R: list = []
    A: list = []
    T: list = []
    ang = phase + np.arange(n + 1) * (2 * math.pi / n)
    for r0, y0, r1, y1, reg, a0, a1 in segs:
        dr, dy = r1 - r0, y1 - y0
        ln = math.hypot(dr, dy) or 1.0
        nr, ny = dy / ln, -dr / ln                             # outward, for a profile that climbs the outside
        for k in range(n):
            quad = []
            for r, y, a in ((r0, y0, a0), (r1, y1, a1)):
                for t in ((ang[k], ang[k + 1]) if r > 0 else (0.5 * (ang[k] + ang[k + 1]),)):
                    tn = t if smooth else 0.5 * (ang[k] + ang[k + 1])
                    nn = np.array([nr * math.cos(tn) / sx, ny, nr * math.sin(tn) / sz])
                    quad.append(len(P))
                    P.append((at[0] + r * math.cos(t) * sx, y, at[1] + r * math.sin(t) * sz))
                    N.append(nn / (np.linalg.norm(nn) or 1.0))
                    R.append(reg)
                    A.append(a)
            if len(quad) == 4:
                T += [(quad[0], quad[1], quad[2]), (quad[1], quad[3], quad[2])]
            elif r0 > 0:                                       # closes above: two below, the point
                T.append((quad[0], quad[1], quad[2]))
            elif r1 > 0:                                       # opens from a point
                T.append((quad[0], quad[1], quad[2]))
    p, nrm, tri = np.array(P, np.float32), np.array(N, np.float32), np.array(T, np.int64)
    if lying is not None:                                      # a quarter turn about X: up becomes back, and back down
        p = np.stack([p[:, 0], lying - p[:, 2], p[:, 1]], 1)
        nrm = np.stack([nrm[:, 0], -nrm[:, 2], nrm[:, 1]], 1)
    # anticlockwise from outside, whatever order the band came in
    g = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    flip = (g * (nrm[tri[:, 0]] + nrm[tri[:, 1]] + nrm[tri[:, 2]])).sum(1) < 0
    tri[flip] = tri[flip][:, [0, 2, 1]]
    reg = np.array(R, np.uint8)
    if smooth:                                                 # one normal where bands of a region meet
        key = np.concatenate([np.round(p * 2000).astype(np.int64), reg[:, None].astype(np.int64)], 1)
        _, inv = np.unique(key, axis=0, return_inverse=True)
        acc = np.zeros((inv.max() + 1, 3), np.float32)
        np.add.at(acc, inv.reshape(-1), nrm)
        nrm = acc[inv.reshape(-1)]
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)
    # weld what is the same vertex
    key = np.concatenate([np.round(p * 2000), np.round(nrm * 60), reg[:, None], np.array(A)[:, None]], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return p[first], nrm[first], reg[first], np.array(A, np.uint8)[first], inv.reshape(-1)[tri]


def head_load(shape: str, level: int) -> list[tuple]:
    """The parts of a load at a level of detail (about 60, 30 and 14 triangles), heights from where it sits: each a
    (bands, sides, keyword arguments of `lathe`)."""
    S = 2 ** 0.5
    # the pad of rolled cloth between the crown and the load
    pad = ([(0.08, -0.04, 0.08, 0.006, R_TOP, 150, 200)], 6 if level == 0 else 4, {"smooth": True})
    if shape == "basin":                                       # a wide enamel basin heaped with goods
        if level == 0:
            return [([(0, 0, 0.15, 0, R_ACC, 110, 120), (0.15, 0, 0.255, 0.125, R_ACC, 140, 240),
                      (0.235, 0.123, 0.14, 0.205, R_OUTER, 215, 255), (0.14, 0.205, 0, 0.235, R_OUTER, 255, 255)], 8, {"smooth": True}), pad]
        if level == 1:
            return [([(0, 0, 0.15, 0, R_ACC, 110, 120), (0.15, 0, 0.255, 0.125, R_ACC, 140, 240), (0.235, 0.123, 0, 0.23, R_OUTER, 215, 255)], 6, {"smooth": True}), pad]
        return [([(0.15, 0, 0.255, 0.125, R_ACC, 140, 240), (0.235, 0.123, 0, 0.23, R_OUTER, 215, 255)], 5, {"smooth": True})]
    if shape == "tray":                                        # a broad flat tray, heaped
        if level == 0:
            return [([(0, 0, 0.24, 0, R_ACC, 110, 125), (0.24, 0, 0.275, 0.035, R_ACC, 150, 240),
                      (0.255, 0.033, 0.14, 0.095, R_OUTER, 210, 255), (0.14, 0.095, 0, 0.12, R_OUTER, 255, 255)], 8, {"smooth": True}), pad]
        if level == 1:
            return [([(0, 0, 0.24, 0, R_ACC, 110, 125), (0.24, 0, 0.275, 0.035, R_ACC, 150, 240), (0.255, 0.033, 0, 0.115, R_OUTER, 210, 255)], 6, {"smooth": True}), pad]
        return [([(0.24, 0, 0.275, 0.035, R_ACC, 150, 240), (0.255, 0.033, 0, 0.115, R_OUTER, 210, 255)], 5, {"smooth": True})]
    if shape == "bundle":                                      # cloth tied round what it holds, the knot on top
        kw = {"smooth": True, "sx": 1.06, "sz": 0.94}
        if level == 0:
            return [([(0.09, -0.03, 0.2, 0.07, R_TOP, 150, 210), (0.2, 0.07, 0.2, 0.17, R_TOP, 210, 250), (0.2, 0.17, 0.09, 0.25, R_TOP, 250, 235),
                      (0.09, 0.25, 0.04, 0.275, R_TOP, 235, 170), (0.04, 0.275, 0.085, 0.335, R_TOP, 170, 255), (0.085, 0.335, 0, 0.325, R_TOP, 255, 230)], 6, kw)]
        if level == 1:
            return [([(0.09, -0.03, 0.2, 0.08, R_TOP, 150, 215), (0.2, 0.08, 0.19, 0.18, R_TOP, 215, 250), (0.19, 0.18, 0.05, 0.27, R_TOP, 250, 190),
                      (0.05, 0.27, 0, 0.33, R_TOP, 190, 255)], 5, kw)]
        return [([(0.1, -0.03, 0.2, 0.12, R_TOP, 160, 235), (0.2, 0.12, 0, 0.3, R_TOP, 235, 255)], 4, kw)]
    if shape == "sack":                                        # a full sack laid along the head, its ends tied
        kw = {"smooth": True, "sz": 0.72, "lying": 0.07, "at": (0.0, 0.0), "phase": math.pi / 6}
        if level == 0:
            return [([(0, -0.31, 0.085, -0.27, R_WHITE, 110, 170), (0.085, -0.27, 0.13, -0.12, R_WHITE, 170, 215), (0.13, -0.12, 0.13, 0.12, R_WHITE, 215, 215),
                      (0.13, 0.12, 0.085, 0.27, R_WHITE, 215, 170), (0.085, 0.27, 0, 0.31, R_WHITE, 170, 110)], 6, kw)]
        if level == 1:
            return [([(0, -0.31, 0.1, -0.25, R_WHITE, 110, 175), (0.1, -0.25, 0.13, 0, R_WHITE, 175, 215), (0.13, 0, 0.1, 0.25, R_WHITE, 215, 175),
                      (0.1, 0.25, 0, 0.31, R_WHITE, 175, 110)], 5, kw | {"phase": math.pi / 10})]
        return [([(0, -0.3, 0.12, -0.2, R_WHITE, 130, 205), (0.12, -0.2, 0.12, 0.2, R_WHITE, 205, 205), (0.12, 0.2, 0, 0.3, R_WHITE, 205, 130)], 4, kw | {"phase": math.pi / 4})]
    raise ValueError(shape)


def phone_vertices(src: bytes, L: dict) -> tuple[np.ndarray, np.ndarray]:
    """spiderbench's phone (its screen and its case), which rides the prop bone: in the hand in the clips that hold
    one, folded away to nothing in the others. As it is."""
    nv = L["nv"]
    reg = np.frombuffer(src, "u1", nv, L["reg"])
    keep = (reg == 9) | (reg == 10)
    idx = np.frombuffer(src, "<u2", L["nt"] * 3, L["idx"]).reshape(-1, 3)
    tri = idx[keep[idx].all(1)]
    used = np.unique(tri)
    v = np.zeros(len(used), VERTEX)
    v["p"] = np.frombuffer(src, "<f4", nv * 3, L["pos"]).reshape(-1, 3)[used]
    v["n"] = np.round(np.clip(np.frombuffer(src, "<f4", nv * 3, L["nrm"]).reshape(-1, 3)[used], -1, 1) * 127)
    v["reg"], v["ao"] = reg[used], np.frombuffer(src, "u1", nv, L["ao"])[used]
    v["si"] = np.frombuffer(src, "u1", nv * 4, L["si"]).reshape(-1, 4)[used]
    v["sw"] = np.frombuffer(src, "u1", nv * 4, L["sw"]).reshape(-1, 4)[used]
    remap = np.zeros(nv, np.int64)
    remap[used] = np.arange(len(used))
    return v, remap[tri].reshape(-1)


def dog_vertices(src: bytes, L: dict) -> tuple[np.ndarray, np.ndarray]:
    nv = L["nv"]
    v = np.zeros(nv, VERTEX)
    v["p"] = np.frombuffer(src, "<f4", nv * 3, L["pos"]).reshape(-1, 3)
    v["n"] = np.round(np.clip(np.frombuffer(src, "<f4", nv * 3, L["nrm"]).reshape(-1, 3), -1, 1) * 127)
    v["reg"] = np.frombuffer(src, "u1", nv, L["reg"])
    v["ao"] = np.frombuffer(src, "u1", nv, L["ao"])
    v["si"] = np.frombuffer(src, "u1", nv * 4, L["si"]).reshape(-1, 4)
    v["sw"] = np.frombuffer(src, "u1", nv * 4, L["sw"]).reshape(-1, 4)
    return v, np.frombuffer(src, "<u2", L["nt"] * 3, L["idx"])


def person_vertices(m: dict) -> tuple[np.ndarray, np.ndarray]:
    """a built person (tools/npc/people/build.py) in the game's vertex. The Sketchfab people's (lowpoly.py) use `child`
    for a face part's offset from its centre and, in HAIR_UNIT steps, a hairstyle's from the head's centre, and the
    spare byte for how much of a hairstyle the hair library resizes (`ramp`)"""
    from people import rig
    v = np.zeros(len(m["p"]), VERTEX)
    v["p"], v["n"], v["reg"] = m["p"], np.round(np.clip(m["n"], -1, 1) * 127), m["reg"]
    v["si"], v["sw"] = rig.pack_weights(m["w"])
    v["ao"] = np.round(np.clip(m["shade"], 0, 1) * 255)
    v["opt"], v["hair"] = m["opt"], m["hair"]
    unit = (np.where(((m["hair"] & 255) > 0)[:, None], HAIR_UNIT, np.where(((m["hair"] >> 8) == 11)[:, None], SKIRT_UNIT, CHILD_UNIT))
            if "ramp" in m else CHILD_UNIT)
    v["child"] = np.clip(np.round(m["child"] / unit), -127, 127)
    if "ramp" in m:
        v["pad"] = np.round(np.clip(m["ramp"], 0, 1) * 255)
    return v, m["tri"].reshape(-1)


def crown(v: np.ndarray) -> tuple[float, float, float]:
    """Where a load sits: the top of the bare head in the rest pose."""
    p = v["p"][v["reg"] == R_FACE]
    top = float(p[:, 1].max())
    cap = p[p[:, 1] > top - 0.03]
    return float(cap[:, 0].mean()), top, float(cap[:, 2].mean())


def with_load(v: np.ndarray, idx: np.ndarray, shape: str, level: int, seat: tuple[float, float, float]) -> tuple[np.ndarray, np.ndarray, int]:
    assert not (v["opt"] & LOAD_BIT).any(), "optional-part bit 64 is taken in this model"
    vs, ts, base = [v], [idx.astype(np.int64)], len(v)
    for segs, n, kw in head_load(shape, level):
        p, nrm, reg, ao, tri = lathe(segs, n, **kw)
        a = np.zeros(len(p), VERTEX)
        # a little above the bare crown: on the hair, and what hair stands higher is inside the load
        a["p"] = p + np.array([seat[0], seat[1] + 0.02, seat[2]], np.float32)
        a["n"], a["reg"], a["ao"], a["opt"] = np.round(nrm * 127), reg, ao, LOAD_BIT
        a["si"][:, 0], a["sw"][:, 0] = HEAD_BONE, 255
        vs.append(a)
        ts.append(tri.reshape(-1) + base)
        base += len(p)
    assert base < 65536
    return np.concatenate(vs), np.concatenate(ts).astype("<u2"), sum(len(t) for t in ts[1:]) // 3


def pack_faces(faces) -> dict:
    """The painted faces (tools/npc/people/faces.py), as two sheets. faces.webp: colour, sRGB, its alpha the share of
    skin in each texel. faces_n.webp, at half the size (the forms are smooth; the paint is not): the way the surface
    faces in the rest pose (x, y, z as 0 .. 255 for -1 .. 1) and in alpha how matt it is."""
    # (what the sculpted heads give every face is kept between runs, outside what the game serves)
    colour, form, info = faces.sheet(ROOT / "pipeline" / "cache" / "npc")
    rgba = np.concatenate([srgb8(colour[..., :3]), np.round(np.clip(colour[..., 3:], 0, 1) * 255).astype(np.uint8)], -1)
    Image.fromarray(rgba, "RGBA").save(OUT / "faces.webp", quality=92, alpha_quality=100, method=6, exact=True)
    h, w = form.shape[:2]
    half = form.reshape(h // 2, 2, w // 2, 2, 4).mean((1, 3))
    n = half[..., :3] / np.maximum(np.linalg.norm(half[..., :3], axis=-1, keepdims=True), 1e-9)
    nrm = np.concatenate([np.round((n * 0.5 + 0.5) * 255), np.round(np.clip(half[..., 3:], 0, 1) * 255)], -1).astype(np.uint8)
    Image.fromarray(nrm, "RGBA").save(OUT / "faces_n.webp", quality=94, alpha_quality=100, method=6, exact=True)
    return {"file": "faces.webp", "forms": "faces_n.webp"} | info


def pack_people() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from people import build, faces, hair, rig
    meta = json.loads((SB / "public/assets/city/npc/people.json").read_text())
    src = (SB / "public/assets/city/npc/people.bin").read_bytes()
    far, near, close = bytearray(), bytearray(), bytearray()
    added: dict[str, list[int]] = {}
    phones = [phone_vertices(src, L) for L in next(v for v in meta["variants"] if v["name"] == "m_tee")["lods"]]

    def put(blob: bytearray, v: np.ndarray, idx: np.ndarray) -> dict:
        assert len(v) < 65536
        vb, ib = v.tobytes(), idx.astype("<u2").tobytes()
        rec = {"nv": len(v), "nt": len(idx) // 3, "v": len(blob), "i": len(blob) + len(vb)}
        blob.extend(vb + ib)
        blob.extend(b"\0" * (-len(blob) % 4))
        return rec

    walk_id = {c: k for k, c in enumerate(CLIPS)}
    variants = []
    for spec, meshes in build.variants():
        name, shape = spec["name"], LOADS.get(spec["name"])
        seat = None
        lods = []
        for k, m in enumerate(meshes):
            v, idx = person_vertices(m)
            seat = seat or crown(v)                              # one seat for the three levels, from the near one's head
            pv, pi = phones[k]
            v, idx = np.concatenate([v, pv]), np.concatenate([idx, pi + len(v)])
            if shape:
                v, idx, n = with_load(v, idx, shape, k, seat)
                added.setdefault(shape, [0, 0, 0])[k] = n
            lods.append(put(near if k == 0 else far, v, idx))
        kind = spec["outfit"]
        variants.append({"name": name, "female": bool(spec["female"]), "walk": walk_id[spec["walk"]], "load": shape, "lods": lods,
                         # what the simulation dresses by: the top is a dress, the bottom a skirt, both of one cloth,
                         # office wear, sports wear
                         "dress": kind == "dress", "skirt": kind in ("skirt", "kaba"), "suit": kind == "kaba", "formal": kind == "office", "sport": kind == "shorts", "print": kind == "shirt", "closed": spec["closed"],
                         "styles": [n for n, _, _ in build.styles(spec["female"])]})
        print(f"  {name:9s} triangles {[l['nt'] for l in lods]}, vertices {[l['nv'] for l in lods]}", file=sys.stderr)
    # Kobina's two Sketchfab people (tools/npc/people/lowpoly.py), on skeletons of their own: the clips are retargeted
    # to each (below), and they walk at their own stride
    from people import lowpoly
    skeletons = [rig.HEAD]
    for spec, meshes, h in lowpoly.variants():
        name, shape = spec["name"], LOADS.get(spec["name"])
        skel = next((k for k, x in enumerate(skeletons) if np.allclose(x, h)), None)
        if skel is None:
            skeletons.append(h)
            skel = len(skeletons) - 1
        lods = []
        hand = h[rig.B["handR"]] - rig.HEAD[rig.B["handR"]]
        for k, m in enumerate(meshes):
            v, idx = person_vertices(m)
            # the phone in this one's right hand (the close level has the near one's)
            pv, pi = phones[0 if k == 3 else k]
            pv = pv.copy()
            pv["p"] += hand.astype(np.float32)
            v, idx = np.concatenate([v, pv]), np.concatenate([idx, pi + len(v)])
            if shape:
                v, idx, n = with_load(v, idx, shape, 0 if k == 3 else k, lowpoly.crown(meshes[0], spec["female"]))
                got = added.setdefault(shape, [0, 0, 0])
                got += [0] * (k + 1 - len(got))
                got[k] = n
            # (every vertex of theirs carries the top bit of `hair`: the shader moves a Sketchfab head, and what it wears
            # and carries, by the face library's shapes: src/npc/headMorph.ts)
            v["hair"] |= OWN_BIT
            # (the close level, the fourth, in a file of its own: only the presets that draw it fetch it)
            lods.append(put(near if k == 0 else close if k == 3 else far, v, idx))
        kind = spec["outfit"]
        variants.append({"name": name, "female": bool(spec["female"]), "walk": walk_id[spec["walk"]], "load": shape, "lods": lods,
                         "dress": kind == "dress", "skirt": False, "suit": False, "formal": False, "sport": False, "print": kind == "tee", "closed": spec["closed"],
                         "styles": [n for n, _, _ in build.styles(spec["female"])],
                         # its own body (no child of it, no build put on it), its skeleton's clips, how far its stride
                         # carries it against the rig's, and whether it is worn at the beach only
                         "own": True, "skel": skel, "stride": round(lowpoly.stride_k(h), 4), "beach": bool(spec.get("beach"))})
        print(f"  {name:11s} triangles {[l['nt'] for l in lods]}, vertices {[l['nv'] for l in lods]}", file=sys.stderr)
    dog = {"lods": [put(far, *dog_vertices(src, L)) for L in meta["dog"]["lods"]], "parts": meta["dog"]["parts"], "pivots": meta["dog"]["pivots"]}
    # the clips the game plays, their rows renumbered: the gait's where it has one of the name
    nb = meta["nb"]
    anim = np.frombuffer(src, "<f4", meta["frames"] * nb * 12, meta["anim"]).reshape(meta["frames"], nb * 12)
    gj = json.loads((OUT / "src" / "gait.json").read_text())
    gait = np.frombuffer((OUT / "src" / "gait.bin").read_bytes(), "<f4").reshape(-1, nb * 12)
    baked = {c["name"]: c for c in gj["clips"]}
    rows, clips, at = [], [], 0
    for c in CLIPS:
        if c in baked:
            k, data = baked[c], gait
        else:
            k, data = meta["clips"][c], anim
        rows.append(data[k["row"]:k["row"] + k["len"]])
        clips.append({"name": c, "row": at, "len": k["len"], "stride": round(float(k.get("stride", 0)), 4), "gait": c in baked})
        at += k["len"]
    # The other skeletons' clips beside the rig's in each frame's row (the texture stays as tall as the clips are long):
    # retargeted, a bone turns as it does on the rig and only where it is differs, so of theirs only that is kept, one
    # RGBA texel a bone (the translation; the shader takes the turn from the rig's)
    rig_rows = np.concatenate(rows)
    extra = []
    for h in skeletons[1:]:
        t = lowpoly.retarget(rig_rows, rig.HEAD, h).reshape(len(rig_rows), nb, 3, 4)[..., 3]
        extra.append(np.concatenate([t, np.zeros((len(rig_rows), nb, 1), np.float32)], -1).reshape(len(rig_rows), nb * 4))
    a16 = np.concatenate([rig_rows] + extra, axis=1).astype("<f2")
    anim_off = len(far)
    far.extend(a16.tobytes())
    info = pack_faces(faces)
    # cropped hair, as the shader paints it: a row of numbers per style, men's eight then women's
    crops = [list(hair.CROPS[c]) for female in (False, True) for _, c, _ in build.styles(female)]
    (OUT / "people.bin").write_bytes(far)
    (OUT / "people0.bin").write_bytes(near)
    (OUT / "people00.bin").write_bytes(close)
    (OUT / "people.json").write_text(json.dumps({
        "v": 6, "skeletons": len(skeletons), "vertex": VERTEX.itemsize, "childUnit": CHILD_UNIT, "hairUnit": HAIR_UNIT, "skirtUnit": SKIRT_UNIT, "closeFile": "people00.bin", "nb": nb, "bones": meta["bones"], "legK": 1, "legY": 0.98,
        "regions": {k: getattr(rig, k) for k in ("SKIN", "TOP", "BOTTOM", "SHOES", "HAIR", "OUTER", "ACC", "DARK", "WHITE", "SCREEN", "PHONE", "LIP", "EYE", "FACE", "SOLE", "GOLD", "PALM", "SCLERA")},
        "variants": variants, "dog": dog, "clips": clips, "frames": at, "anim": anim_off, "faces": info, "crops": crops, "loadBit": LOAD_BIT,
        # the Sketchfab heads' landmarks, the man's and the woman's (lowpoly.landmarks), and the bit of `hair` that marks theirs
        "heads": lowpoly.heads(), "ownBit": OWN_BIT}, separators=(",", ":")))
    print(f"people: {len(far) / 1e6:.2f} MB (middle and far levels, dog, {at} frames of clips), near level {len(near) / 1e6:.2f} MB, close level {len(close) / 1e6:.2f} MB, "
          f"faces {(OUT / 'faces.webp').stat().st_size / 1e3:.0f} + {(OUT / 'faces_n.webp').stat().st_size / 1e3:.0f} kB; head-load triangles by level {added}", file=sys.stderr)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    # (--vehicles or --people: that half alone; the people take minutes)
    if "--people" not in sys.argv:
        pack_vehicles()
    if "--vehicles" not in sys.argv:
        pack_people()
