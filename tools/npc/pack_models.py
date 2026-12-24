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
- vehicles0c.bin: the near levels of the converted cars (tools/npc/carpack.py: Kobina's Sketchfab and 3D Warehouse
  cars through tools/models/convert.mjs), whose records in vehicles.json come after the built eight with a `role`,
  a `weight` among the role's and two levels (near, middle: their far level is their role's); a near level of theirs
  has `f` 1 (this file).
- vehicles_atlas.webp (1024 x 1024, the presets with the near level): spiderbench's lamp lenses and grilles where
  its models look them up, and in place of everything that carried New York or brand text: Ghanaian-style number
  plates with invented numbers (four white, four yellow, a motorbike's), a plain box side for the truck, a blank
  destination board and roof band for the bus. Nothing else of the original is in it.
- people.json + people.bin (the middle and far levels of 8 people, the dog, the clips) and people0.bin (the near
  level, fetched on the presets that draw it). The people are made here, by tools/npc/people (their own bodies, heads,
  clothes and footwear, on spiderbench's rig so that its clips play on them; their heads are bald, the game draws its
  card hair on them, src/hair). A vertex is 32 bytes: position (3 x f32), normal (3 x i8) and region (u8), four bones
  (u8) and weights (u8), occlusion, optional-part bits, `hair` (u16: a part's kind in the high byte, a face part, a
  garment, a skirt; its low byte, which was the old hairstyles' mask, is 0 since 19 Nov 2026), and 4 more: where it
  moves to on a child (3 x i8, half millimetres) and a spare. The clips are half floats: per frame per bone three RGBA
  texels (a 3 x 4 matrix by rows), and after the rig's bones one texel a bone for each other skeleton (Kobina's
  Sketchfab people, tools/npc/people/lowpoly.py: where its joints are, the clips retargeted); the walks, the jog and the run are baked from spiderbench's Spider-Man gait
  (tools/npc/gait_bake.mjs, run it first), the others are spiderbench's (the standing ones with their feet held on the
  ground: tools/npc/stand_bake.mjs). Every person but the office worker carries a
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
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "v1" / "npc"
#: where the people pack is written (--out=: a staged one, tools/npc/clothes_stage.mjs); its sources stay in OUT/src
PEOPLE_OUT = Path(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--out=")), str(OUT)))
if not PEOPLE_OUT.is_absolute():
    PEOPLE_OUT = ROOT / PEOPLE_OUT
SB = Path(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--spiderbench=")), str(ROOT / "tools" / "spiderbench")))

# the simulation's vehicle roles, in its order (wasm/accra-sim/src/lib.rs M_*): name, source file, node
VEHICLES = [("sedan", "cars", "sedan"), ("hatch", "cars", "hatch"), ("suv", "cars", "suv"), ("pickup", "cars", "pickup"),
            ("trotro", "accra", "trotro"), ("truck", "sb", "truck"), ("bus", "sb", "bus"), ("moto", "accra", "moto")]
# where a role's own model is missing, the nearest thing that exists
FALLBACK = {"trotro": ("sb", "van")}
# the ones that work for a living carry yellow plates; a private car's are white (a taxi's turn yellow in the shader)
COMMERCIAL = {"trotro", "truck", "bus"}
# people: built here (tools/npc/people: bodies, heads, faces, clothes, footwear), on spiderbench's rig. What each
# carries on the head when optional-part bit 64 is set (the office worker carries nothing)
LOADS = {"m_tee": "sack", "f_dress": "basin", "m_shorts": "tray", "f_casual": "tray", "f_kaba": "basin", "m_shirt": "bundle", "f_skirt": "bundle",
         "lp_m_tee": "sack", "lp_f_casual": "tray", "lp_f_dress": "basin"}
# clips, in the simulation's order (ped.rs C_*). The walks, runs, starts, stops and turns are Mixamo's motion capture
# retargeted onto this rig (tools/npc/mixamo_bake.mjs -> src/mixamo.bin); the head-load walks are baked from spiderbench's
# Spider-Man gait (tools/npc/gait_bake.mjs -> src/gait.bin); the rest are spiderbench's own, as they are, but for the
# standing ones, whose feet are held on the ground (tools/npc/stand_bake.mjs -> src/stand.bin). A clip takes the first of
# those four that has it
CLIPS = ["walk", "walkF", "walkCarry", "walkBrisk", "walkStroll", "walkOld", "walkPhone", "run", "idle", "idleShift", "idleHip",
         "idlePockets", "idleCrossed", "talk", "talk2", "listen", "phone", "wave", "jog", "walkLoad",
         "walkStart", "walkStop", "walkStartF", "walkStopF", "walkTurn180", "walkTurnL", "walkTurnR", "walkPhoneF", "walkFQuick",
         "walkFBrisk", "runFast", "sprint", "runF", "runPlay", "walkHurry",
         # (7 Nov 2026, the street's manners: backing away from a vehicle facing it, startled by one looking right and
         # left, cowering before a hit; Mixamo's, tools/npc/mixamo_bake.mjs)
         "walkBack", "react", "reactL", "cower"]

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
#: a motorbike's plate (128 x 96 px, two lines; blue, white letters: Kobina, 7 Nov 2026), on a blue field of its own
A_MOTO = (0.5078125, 0.171875, 0.6328125, 0.265625)
#: the police's plates (GP and a number, black on white: Kobina, 7 Nov 2026), four tiles two by two as the others are,
#: low in the atlas (y < 0.5) so the shader never swaps them; a diplomat's (red, white letters) and the government's
#: (green, white letters) four each, placed so the shader reaches them from the white ones by one step (materials.ts)
A_POLICE = (0.5, 0.375)
A_CD = (0.0, 0.8125)
A_GV = (0.0, 0.6875)
#: the part id of a number plate at the near level (spiderbench's parts end at 22): the shader picks its tile
PART_PLATE = 23

PLATE_WHITE = (242, 242, 236)
PLATE_YELLOW = (244, 194, 20)
INK = (18, 18, 18)
# invented numbers in the real pattern (region, number, year)
PLATES_WHITE = ["GR 4827-21", "GT 7315-19", "GW 2096-23", "GE 5631-20"]
PLATES_YELLOW = ["GT 1948-18", "GR 8203-22", "GN 6472-17", "GS 3059-20"]
PLATE_MOTO = ("M-21-GR", "618")
PLATES_POLICE = ["GP 1408", "GP 2763", "GP 3519", "GP 4086"]
PLATES_CD = ["CD 214 18", "CD 377 21", "CD 105 19", "CD 462 23"]
PLATES_GV = ["GV 318-20", "GV 590-18", "GV 274-19", "GV 742-22"]
PLATE_BLUE = (30, 70, 160)
PLATE_RED = (206, 32, 56)
PLATE_TEAL = (30, 168, 164)
INK_WHITE = (250, 250, 248)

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
    "P": [[(0, 6), (0, 0), (3.2, 0), (4, 0.8), (4, 2.2), (3.2, 3), (0, 3)]],
    "C": [[(4, 0.9), (3.2, 0), (0.8, 0), (0, 0.8), (0, 5.2), (0.8, 6), (3.2, 6), (4, 5.1)]],
    "D": [[(0, 0), (2.6, 0), (4, 1.4), (4, 4.6), (2.6, 6), (0, 6), (0, 0)]],
    "V": [[(0, 0), (2, 6), (4, 0)]],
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


def plate_long(text: str, bg: tuple[int, int, int], ink=INK, flag_right: bool = False) -> Image.Image:
    """256 x 64: the flag box and GH at the left (a diplomat's and the government's at the right), the registration"""
    w, h, s = 256, 64, SS
    im = Image.new("RGB", (w * s, h * s), bg)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3 * s, 3 * s, (w - 3) * s - 1, (h - 3) * s - 1), radius=7 * s, outline=ink, width=round(2.2 * s))
    fx = (w - 39) * s if flag_right else 11 * s
    flag_box(d, fx, 11 * s, 28 * s, 24 * s)
    stroke_text(d, "GH", fx + 1.5 * s, 40 * s, 13 * s, 10.5 * s, 4.5 * s, 2.8 * s, fill=ink)
    cw, gap, th = 15.5 * s, 5.4 * s, 5.2 * s
    # (the longest numbers a little narrower, to fit beside the flag)
    room = (w - 53) * s
    if text_width(text, cw, gap) > room:
        k = room / text_width(text, cw, gap)
        cw, gap = cw * k, gap * k
    lo, hi = (7 * s, (w - 46) * s) if flag_right else (46 * s, (w - 7) * s)
    x0 = (lo + hi - text_width(text, cw, gap)) / 2
    stroke_text(d, text, x0, 13.5 * s, 37 * s, cw, gap, th, fill=ink)
    return im.resize((w, h), Image.LANCZOS)


def plate_moto(lines: tuple[str, str], bg: tuple[int, int, int], ink=INK_WHITE) -> Image.Image:
    """128 x 96: two lines, as Ghana's motorbikes have them (blue, white letters): the region and year above, a ring, the
    number and the flag box with GH below"""
    w, h, s = 128, 96, SS
    im = Image.new("RGB", (w * s, h * s), bg)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3 * s, 3 * s, (w - 3) * s - 1, (h - 3) * s - 1), radius=7 * s, outline=ink, width=round(2.2 * s))
    cw, gap, th = 11.5 * s, 3.6 * s, 4.6 * s
    top = lines[0]
    stroke_text(d, top, (w * s - text_width(top, cw, gap)) / 2, 10 * s, 32 * s, cw, gap, th, fill=ink)
    r = 6.5 * s
    d.ellipse((12 * s - r, 68 * s - r, 12 * s + r, 68 * s + r), outline=ink, width=round(1.6 * s))
    stroke_text(d, lines[1], 28 * s, 52 * s, 32 * s, 15 * s, 4.4 * s, th, fill=ink)
    flag_box(d, (w - 25) * s, 52 * s, 17 * s, 15 * s)
    stroke_text(d, "GH", (w - 25.5) * s, 71 * s, 11 * s, 7.6 * s, 2.4 * s, 2.2 * s, fill=ink)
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
    d.rectangle((512, 0, n, 152), fill=PLATE_YELLOW)
    # (the motorbike's plate on a blue field; the police's on white; the diplomats' and the government's each on its own
    # colour, so reduced copies of the atlas do not mix them)
    d.rectangle((512, 152, n, 296), fill=PLATE_BLUE)
    d.rectangle((512, 384, n, 512), fill=PLATE_WHITE)
    d.rectangle((0, 832, 512, n), fill=PLATE_RED)
    d.rectangle((0, 696, 512, 832), fill=PLATE_TEAL)
    for k in range(4):
        off = (round(A_TILE[0] * n) * (k % 2), round(A_TILE[1] * n) * (k // 2))
        at.paste(plate_long(PLATES_WHITE[k], PLATE_WHITE), (round(A_WHITE[0] * n) + off[0], round(A_WHITE[1] * n) + off[1]))
        at.paste(plate_long(PLATES_YELLOW[k], PLATE_YELLOW), (round(A_YELLOW[0] * n) + off[0], round(A_YELLOW[1] * n) + off[1]))
        at.paste(plate_long(PLATES_POLICE[k], PLATE_WHITE), (round(A_POLICE[0] * n) + off[0], round(A_POLICE[1] * n) + off[1]))
        at.paste(plate_long(PLATES_CD[k], PLATE_RED, INK_WHITE, True), (round(A_CD[0] * n) + off[0], round(A_CD[1] * n) + off[1]))
        at.paste(plate_long(PLATES_GV[k], PLATE_TEAL, INK_WHITE, True), (round(A_GV[0] * n) + off[0], round(A_GV[1] * n) + off[1]))
    at.paste(plate_moto(PLATE_MOTO, PLATE_BLUE), px(A_MOTO[:2]))
    # what was lettered, plain
    x0, y0, x1, y1 = px(A_PANEL)
    panel = box_panel(x1 - x0, y1 - y0)
    at.paste(panel, (x0, y0))
    band, dest = (236, 236, 232), (9, 9, 10)
    d.rectangle((256, 608, 511, 671), fill=band)
    d.rectangle((0, 592, 255, 655), fill=dest)
    # the police vehicles' lettering and crest (tools/npc/police.py), in the corner nothing else reads
    import police
    police.draw(at)
    # the quad bike's panels, wheel, tread and lamps (tools/npc/quad.py), in the blue field beside the motorbike's plate
    import quad
    quad.draw(at)
    flat = {"white": PLATE_WHITE, "yellow": PLATE_YELLOW, "moto": PLATE_BLUE, "panel": tuple(int(v) for v in np.asarray(panel).reshape(-1, 3).mean(0)),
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
    col[cream] = flat["moto" if name == "moto" else "yellow"]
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


#: where the lorry's and the bus's door mirrors' glass is (spiderbench's models: dark plastic facing back, out beyond the
#: body at the front): the least x of a face's middle
MIRROR_X = {"truck": 2.5, "bus": 6.0}


def mirror_glass(name: str, pos, nrm, uv, part, idx, col, ao, wheel):
    """The door mirrors' glass as a mirror (part 9): the trotro's own glass there; the lorry's and the bus's faces found
    by place and facing, given vertices of their own (theirs are shared with the housing's sides); then each mirror's
    normals leaned out from its middle, a convex mirror's wider view (the glass stays flat)."""
    import cabin
    part = part.copy()
    if name == "trotro":
        part[(part == 3) & (nrm[:, 0] < -0.7) & (pos[:, 0] > 2.0) & (np.abs(pos[:, 2]) > 0.9)] = cabin.MIRROR
    if name in MIRROR_X:
        t = idx.reshape(-1, 3).astype(np.int64)
        p = pos.astype(np.float64)
        fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        cen = p[t].mean(1)
        sel = (part[t[:, 0]] == 6) & (fn[:, 0] < -0.7) & (np.abs(cen[:, 2]) > 1.3) & (cen[:, 0] > MIRROR_X[name])
        if sel.any():
            vs = np.unique(t[sel])
            remap = np.full(len(pos), -1, np.int64)
            remap[vs] = len(pos) + np.arange(len(vs))
            t[sel] = remap[t[sel]]
            n_new = np.zeros((len(vs), 3))
            np.add.at(n_new, np.searchsorted(vs, idx.reshape(-1, 3)[sel].astype(np.int64)), fn[sel][:, None, :].repeat(3, 1))
            n_new /= np.maximum(np.linalg.norm(n_new, axis=1, keepdims=True), 1e-12)
            pos = np.concatenate([pos, pos[vs]])
            nrm = np.concatenate([nrm, n_new.astype(nrm.dtype)])
            uv = np.concatenate([uv, np.zeros((len(vs), 2), uv.dtype)])
            part = np.concatenate([part, np.full(len(vs), cabin.MIRROR, part.dtype)])
            col = np.concatenate([col, np.tile(srgb8(np.array([0.6, 0.6, 0.6])), (len(vs), 1))])
            ao = np.concatenate([ao, ao[vs]])
            wheel = np.concatenate([wheel, np.zeros(len(vs), wheel.dtype)])
            idx = t.reshape(-1).astype(idx.dtype)
    k = part == cabin.MIRROR
    nrm = nrm.copy()
    for side in (1.0, -1.0):
        s = k & (np.sign(pos[:, 2]) == side)
        if s.sum() < 3:
            continue
        c = pos[s].mean(0)
        n0 = nrm[s].mean(0)
        n0 = n0 / max(np.linalg.norm(n0), 1e-9)
        off = pos[s] - c
        off -= np.outer(off @ n0, n0)
        ext = max(float(np.linalg.norm(off, axis=1).max()), 1e-3)
        bent = nrm[s] + 0.4 * off / ext
        nrm[s] = bent / np.linalg.norm(bent, axis=1, keepdims=True)
    return pos, nrm, uv, part, idx, col, ao, wheel


def with_cabin(name: str, pos, nrm, uv, part, idx, col, ao, wheel):
    """A model's near level with its door mirrors' glass marked as a mirror (`mirror_glass`) and its cabin behind the
    glass (tools/npc/cabin.py: trim, seats, the dash and the wheel, its occlusion against the body without its glass)."""
    import cabin
    pos, nrm, uv, part, idx, col, ao, wheel = mirror_glass(name, pos, nrm, uv, part, idx, col, ao, wheel)
    d = cabin.interior(name)
    if d is None:
        return pos, nrm, uv, part, idx, col, ao, wheel
    occ = cabin.occlude(pos, idx.reshape(-1, 3).astype(np.int64), part, d)
    n0, nv = len(pos), len(d["p"])
    return (np.concatenate([pos, d["p"].astype(pos.dtype)]), np.concatenate([nrm, d["n"].astype(nrm.dtype)]),
            np.concatenate([uv, np.zeros((nv, 2), uv.dtype)]), np.concatenate([part, d["part"].astype(part.dtype)]),
            np.concatenate([idx.reshape(-1), (d["tri"].reshape(-1) + n0).astype(idx.dtype)]),
            np.concatenate([col, srgb8(d["col"])]), np.concatenate([ao, np.round(np.clip(occ, 0, 1) * 255).astype(np.uint8)]),
            np.concatenate([wheel, np.zeros(nv, wheel.dtype)]))


LAMP_PARTS = (7, 8, 4, 13)   # head, tail, turn signal, fog lamp (src/npc/reflectors.ts LAMP_PARTS)


def lamp_extents(pos: np.ndarray, part: np.ndarray, idx: np.ndarray) -> list[float] | None:
    """Where each of a model's lamps is in its lens's plane, for the reflectors seen through it (src/npc/reflectors.ts
    lampExtents, the same: the editor's viewer measures its edited mesh so): for head, tail, turn signal and fog lamp, at
    the front then the rear, [axis (0 none, 1 x, 2 y, 3 z), u from, u to, v from, v to] (m). The axis is forwards
    (backwards at the rear) wherever a fifth of the lamp's area faces that way, else the one it faces most along (by
    area, left and right as one); its extent is that of the largest patch of its triangles facing along it: facing x, u
    is |z| and v is y; facing z, u is x outwards and v is y; facing y, u is x outwards and v |z|. None without a lamp"""
    tri = idx.reshape(-1, 3)
    kind = np.full(len(tri), -1)
    p0 = part[tri[:, 0]] & 31
    for k, pt in enumerate(LAMP_PARTS):
        kind[p0 == pt] = k
    if (kind < 0).all():
        return None
    a, b, c = pos[tri[:, 0]].astype(np.float64), pos[tri[:, 1]].astype(np.float64), pos[tri[:, 2]].astype(np.float64)
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1)
    ok = (kind >= 0) & (area > 1e-12)
    g = kind * 2 + ((a[:, 0] + b[:, 0] + c[:, 0]) < 0)
    out = [0.0] * 40
    for gi in range(8):
        sel = ok & (g == gi)
        if not sel.any():
            continue
        f = np.abs(n[sel]).sum(0)
        axis = 1 if f[0] >= 0.2 * f.sum() else 3 if f[2] >= f[1] else 2
        facing = sel.copy()
        facing[sel] = np.abs(n[sel][:, axis - 1]) / area[sel] >= 0.2
        if not facing.any():
            continue
        v = pos[tri[facing].reshape(-1)].astype(np.float64)
        end = -1.0 if gi % 2 else 1.0
        u = np.abs(v[:, 2]) if axis == 1 else v[:, 0] * end
        w = np.abs(v[:, 2]) if axis == 2 else v[:, 1]
        out[gi * 5:gi * 5 + 5] = [axis] + [round(x, 4) for x in largest_patch(np.stack([u, w], 1).reshape(-1, 3, 2))]
    return out


def largest_patch(tri: np.ndarray) -> list[float]:
    """The extent [u from, u to, v from, v to] of the largest patch of triangles (n x 3 corners x (u, v)) in a plane:
    drawn into a grid of at most 128 cells a side (5 mm at least), its patches cells up to two apart (as
    src/npc/reflectors.ts largestPatch)"""
    U0, V0 = tri[..., 0].min(), tri[..., 1].min()
    U1, V1 = tri[..., 0].max(), tri[..., 1].max()
    c = max(0.005, max(U1 - U0, V1 - V0) / 128)
    nu, nv = int((U1 - U0) // c) + 1, int((V1 - V0) // c) + 1
    occ = np.zeros((nv, nu), bool)
    q = (tri - [U0, V0]) / c
    cen = np.floor(q.mean(1)).astype(int)
    occ[np.clip(cen[:, 1], 0, nv - 1), np.clip(cen[:, 0], 0, nu - 1)] = True
    for (ax, ay), (bx, by), (cx, cy) in q:
        if abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) < 1e-9:
            continue
        xs = np.arange(int(np.floor(min(ax, bx, cx))), int(np.floor(max(ax, bx, cx))) + 1)
        ys = np.arange(int(np.floor(min(ay, by, cy))), int(np.floor(max(ay, by, cy))) + 1)
        px, py = np.meshgrid(xs + 0.5, ys + 0.5)
        w0 = (bx - px) * (cy - py) - (by - py) * (cx - px)
        w1 = (cx - px) * (ay - py) - (cy - py) * (ax - px)
        w2 = (ax - px) * (by - py) - (ay - py) * (bx - px)
        inside = ((w0 >= 0) & (w1 >= 0) & (w2 >= 0)) | ((w0 <= 0) & (w1 <= 0) & (w2 <= 0))
        yy, xx = np.nonzero(inside)
        occ[np.clip(ys[yy], 0, nv - 1), np.clip(xs[xx], 0, nu - 1)] = True
    seen = np.zeros_like(occ)
    best, box = -1, (0, nu - 1, 0, nv - 1)
    for y0, x0 in zip(*np.nonzero(occ)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        stack, cnt, bx0, bx1, by0, by1 = [(y0, x0)], 0, nu, -1, nv, -1
        while stack:
            y, x = stack.pop()
            cnt += 1
            bx0, bx1, by0, by1 = min(bx0, x), max(bx1, x), min(by0, y), max(by1, y)
            for Y in range(max(0, y - 2), min(nv, y + 3)):
                for X in range(max(0, x - 2), min(nu, x + 3)):
                    if occ[Y, X] and not seen[Y, X]:
                        seen[Y, X] = True
                        stack.append((Y, X))
        if cnt > best:
            best, box = cnt, (bx0, bx1, by0, by1)
    return [float(max(U0, U0 + box[0] * c)), float(min(U1, U0 + (box[1] + 1) * c)), float(max(V0, V0 + box[2] * c)), float(min(V1, V0 + (box[3] + 1) * c))]


def pack_vehicles() -> None:
    import cars
    import cabin
    import carpack
    sb = Glb(SB / "public/assets/city/vehicles.glb")
    src = Image.open(SB / "public/assets/city/tex/vehicles_atlas2.webp").convert("RGB")
    atlas = np.asarray(src)
    new_img, flat = build_atlas(src)
    new_atlas = np.asarray(new_img)
    acc_path = OUT / "src" / "accra_vehicles.glb"
    accra = Glb(acc_path) if acc_path.exists() else None
    blob, near, near_c, near_e = bytearray(), bytearray(), bytearray(), bytearray()
    models = []
    lamps: dict[str, list[float] | None] = {}

    def put(name, level, pos, nrm, uv, part, idx, col, ao, wheel, wmeta, lods, wheels, conv=False, into=None, off=False, pan=None):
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
        if pan is not None:
            # a door's, a lid's or a bumper's vertex says which (tools/npc/carpack.py PANEL_IDS): bits 32 and 64 of the part,
            # and the occlusion's lowest bit above them
            on = (wheel == 0) & (pan > 0)
            part = np.where(on, part | ((pan & 3) << 5), part).astype(np.uint8)
            ao = np.where(on, (ao & 254) | (pan >> 2), ao).astype(np.uint8)
        v["p"], v["n"], v["part"], v["c"], v["ao"] = pos, np.round(np.clip(nrm, -1, 1) * 127), part, col, ao
        if first and into is None:
            lamps[name] = lamp_extents(pos, part, idx)
        # (a car the editor left out of the game: its near level in the editor's own file, which the game never fetches)
        if first and off:
            into = near_e
        if first:
            # (x at 65535 with y a slot, 1 to 15, is a material's mark (tools/npc/carpack.py; src/npc/materials.ts): a
            # coordinate of the atlas's own there, at its very corner, is moved a step in)
            q = np.round(np.clip(uv, 0, 1) * 65535)
            mark = (q[:, 0] == 65535) & (q[:, 1] >= 1) & (q[:, 1] <= 15)
            if not conv:
                q[mark, 0] = 65534
            v["uv"] = q
        # (a converted car's near level at its source's full geometry may pass 65,535 vertices: 32-bit indices, `i32`)
        wide = len(pos) >= 65536
        assert conv or not wide
        # (the converted cars' near levels in a file of their own, fetched only where they are drawn: `f` 1)
        out = into if into is not None else (near_c if conv else near) if first else blob
        lods.append({"nv": len(pos), "ni": len(idx), "v": len(out), "i": len(out) + v.nbytes} | ({"e": 1} if off and first else {"f": 1} if conv and first else {}) | ({"i32": 1} if wide else {}))
        out += v.tobytes() + idx.astype("<u4" if wide else "<u2").tobytes()
        out += b"\0" * (-len(out) % 4)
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
            if level == 0:
                # the cabin behind the near level's glass (the game draws it where the windows are see-through)
                pos, nrm, uv, part, idx, col, ao, wheel = with_cabin(name, pos, nrm, uv, part, idx, col, ao, wheel)
            if dims is None:
                lo, hi = pos.min(0), pos.max(0)
                dims = [float(hi[0] - lo[0]), float(hi[2] - lo[2]), float(hi[1])]
            put(name, level, pos, nrm, uv, part, idx, col, ao, wheel, wmeta, lods, wheels)
        models.append({"name": name, "role": name, "len": round(dims[0], 3), "wid": round(dims[1], 3), "hgt": round(dims[2], 3), "lods": lods, "wheels": wheels,
                       "cabin": cabin.spec(name)} | ({"lamps": lamps[name]} if lamps.get(name) else {}))
        print(f"  {name:7s} {dims[0]:.2f} x {dims[1]:.2f} x {dims[2]:.2f} m, triangles {[l['ni'] // 3 for l in lods]}", file=sys.stderr)
    # the converted cars (tools/npc/carpack.py), after the eight built ones: a near and a middle level each (their far
    # level is their role's), a role and how common they are in it
    for c in carpack.cars({"white": A_WHITE, "tile": A_TILE, "flat": flat["white"], "police": A_POLICE, "moto": A_MOTO, "flat_moto": flat["moto"]}):
        lods, wheels = [], []
        for level, d in enumerate(c["levels"]):
            put(c["name"], level, d["pos"], d["nrm"], d["uv"], d["part"], d["idx"], d["col"], d["ao"], d["wheel"], d["wmeta"], lods, wheels, True, off=bool(c.get("off")),
                pan=d.get("pan"))
        models.append({"name": c["name"], "role": c["role"], "weight": c["weight"], "title": c["title"], "len": round(c["len"], 3), "wid": round(c["wid"], 3),
                       "hgt": round(c["hgt"], 3), "lods": lods, "wheels": wheels, "cabin": c["cabin"]} | ({"mats": c["mats"]} if c.get("mats") else {})
                      | ({"lamps": lamps[c["name"]]} if lamps.get(c["name"]) else {}) | ({"off": 1} if c.get("off") else {})
                      | ({"panels": c["panels"]} if c.get("panels") else {}) | ({"outlines": c["outlines"]} if c.get("outlines") else {})
                      | ({"steps": c["steps"]} if c.get("steps") else {}) | ({"grips": c["grips"]} if c.get("grips") else {})
                      | ({"police": 1, "livery": c["livery"]} if c.get("police") else {}))
        if c.get("base"):
            # (the near level as it came, before the editor's operations on its triangles and its plates: the editor's
            # own copy, in a file the game never fetches: src/editor/vehiclePreview.ts)
            d, lb = c["base"], []
            put(c["name"], 0, d["pos"], d["nrm"], d["uv"], d["part"], d["idx"], d["col"], d["ao"], d["wheel"], d["wmeta"], lb, [], True, near_e, pan=d.get("pan"))
            models[-1]["base"] = lb[0] | {"e": 1}
        print(f"  {c['name']} ({c['role']}) {c['len']:.2f} x {c['wid']:.2f} x {c['hgt']:.2f} m, triangles {[l['ni'] // 3 for l in lods]}", file=sys.stderr)
    # the bicycles (tools/npc/bikes.py), after the cars: a near and a middle level each, the role `bicycle` (the street's
    # slots play them as okadas it never spawns, weight 0: src/npc/assets.ts), and the rider's places
    import bikes
    for c in bikes.bikes():
        lods, wheels = [], []
        for level, d in enumerate(c["levels"]):
            put(c["name"], level, d["pos"], d["nrm"], d["uv"], d["part"], d["idx"], d["col"], d["ao"], d["wheel"], d["wmeta"], lods, wheels, True,
                pan=d.get("pan"))
        models.append({"name": c["name"], "role": c["role"], "weight": c["weight"], "title": c["title"], "len": round(c["len"], 3), "wid": round(c["wid"], 3),
                       "hgt": round(c["hgt"], 3), "lods": lods, "wheels": wheels, "cabin": c["cabin"], "bike": c["bike"]})
    # the beaches' quad bike (tools/npc/quad.py), the last: three levels of its own, no role of the street's
    import quad
    for c in quad.quads():
        lods, wheels = [], []
        for level, d in enumerate(c["levels"]):
            put(c["name"], level, d["pos"], d["nrm"], d["uv"], d["part"], d["idx"], d["col"], d["ao"], d["wheel"], d["wmeta"], lods, wheels, True)
        models.append(quad.record(c, lods, wheels, lamps.get(c["name"])))
    # (each file written whole beside its old one and put in its place, so a page loading the vehicles meanwhile reads
    # the old file or the new, never half of one: the editor packs them while the game runs, tools/vite.world.ts)
    def whole(name: str, data: bytes) -> None:
        tmp = OUT / f"{name}.tmp"
        tmp.write_bytes(data)
        tmp.replace(OUT / name)
    whole("vehicles.bin", bytes(blob))
    whole("vehicles0.bin", bytes(near))
    whole("vehicles0c.bin", bytes(near_c))
    whole("vehicles0e.bin", bytes(near_e))
    webp = BytesIO()
    new_img.save(webp, format="WEBP", quality=90, method=6)
    whole("vehicles_atlas.webp", webp.getvalue())
    # (the hash of the cars' edits it is packed with, where the editor packed it: src/editor/carPack.ts editsHash)
    hashed = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--edits=")), None)
    whole("vehicles.json", json.dumps({
        "v": 5, "vertex": 20, "vertex0": 24, "near_c": "vehicles0c.bin", "near_e": "vehicles0e.bin", "models": models, "driver": cabin.driver(),
        **({"edits": hashed} if hashed else {}),
        "atlas": {"file": "vehicles_atlas.webp", "size": new_img.size[0], "white": A_WHITE, "yellow": A_YELLOW, "tile": A_TILE, "platePart": PART_PLATE}},
        separators=(",", ":")).encode())
    print(f"vehicles: {len(blob) / 1e6:.2f} MB (middle and far levels), near level {len(near) / 1e6:.2f} MB, the converted cars' {len(near_c) / 1e6:.2f} MB, "
          f"atlas {(OUT / 'vehicles_atlas.webp').stat().st_size / 1e3:.0f} kB", file=sys.stderr)
    # the converted cars' near level as the game draws it: each reduced until a surface would move 5 mm, in a file of the
    # game's own (vehicles0c.bin stays the source, the editor's); without it the game draws the source
    import subprocess
    subprocess.run(["node", str(ROOT / "tools" / "npc" / "carlod.mjs"), str(OUT)], check=True, cwd=ROOT, stdout=sys.stderr)


# ---- head loads: a few triangles on the crown, made here. Regions: ACC (6) is the basin or the tray, in the colour
# of the person's bag; OUTER (5) the goods, in the colour the simulation gives nobody else a use for (only the suit
# has an outer garment, and it carries nothing); TOP (1) cloth, which takes the person's top and its print; WHITE (8)
R_TOP, R_OUTER, R_ACC, R_WHITE = 1, 5, 6, 8
R_FACE = 13
VERTEX = np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("reg", "u1"), ("si", "u1", 4), ("sw", "u1", 4), ("ao", "u1"), ("opt", "u1"), ("hair", "<u2"),
                   ("child", "i1", 3), ("pad", "u1")])
#: a child's move is stored in these (m): half a millimetre, up to 6 cm
CHILD_UNIT = 0.0005
#: people.json `hairUnit`: was the step of a Sketchfab person's hairstyle vertex's place from the head's centre (m); none
#: is packed since 19 Nov 2026, but the game still draws the brows, the lashes and the beards' layers only where it is
#: above 0 (src/npc/materials.ts), so it stays
HAIR_UNIT = 0.0025
#: and a skirt's drop from the waist, or a tunic's from its top: 8.5 mm, up to 1.08 m (a skirt is made to the ankle)
SKIRT_UNIT = 0.0085
#: a tunic's rings' kind (tools/npc/people/lowpoly.py K_TUNIC)
TUNIC_KIND = 39
#: the garment pieces' kinds (lowpoly.K_GARMENT + 2 x a switch, + 1 worn with it on): from here to 32 more
GARMENT_KIND = 32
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


# ---- the phone, held (Kobina, 30 Oct 2026: "holding phones hold them awkwardly"). The rig has no fingers, so a hold is
# the hand's angle and the phone's place in it. spiderbench's phone rode the prop bone where his own model had it, and
# Mixamo's texting walks turned the hand with it: on these people it lay across an open palm like a ruler, stood edge-on
# between two flat hands, or showed its back to the eyes (pictures: docs/worklog/game-session.md). Now it lies in each
# model's own right palm in the rest pose (along the fingers, its screen out of the palm: phone_in_palm), and in the
# clips that hold it each holding hand is turned about its own length until its palm, and so the screen, faces the eyes,
# the forearm taking half the turn (grip_phones). The other clips fold the phone away as before.
#: the clips that hold the phone, and the hands that hold it (the phone is in the right; the left is turned with it)
PHONE_CLIPS = {"walkPhone": ("handR", "handL"), "walkPhoneF": ("handR",), "phone": ("handR",)}
#: the clips whose hands hold something, which grip it (a bit a hand: 1 the left, 2 the right): the phone's, and the
#: head load's right hand on its rim (Kobina, 12 Nov 2026: "some should use a grip, like the phone holding and things
#: carrying people")
GRIP_CLIPS = {"walkPhone": 2, "walkPhoneF": 2, "phone": 2, "walkLoad": 2}


def finger_parents() -> list[int]:
    """each finger bone's parent (tools/npc/people/lowpoly.py FINGERS order): a finger's first joint its hand, the next
    the joint before"""
    from people import lowpoly, rig
    out = []
    for side, hand in ((0, rig.B["handL"]), (1, rig.B["handR"])):
        for f in range(len(lowpoly.FINGERS)):
            for j in range(3):
                out.append(hand if j == 0 else rig.NB + side * 15 + f * 3 + j - 1)
    return out
#: the phone's middle this far from the palm's middle towards the fingers (m), and the most a hand is turned (rad)
PHONE_IN = 0.02
PHONE_TURN = 1.75
#: the eyes from the head's joint in the rest pose (m: up, forward)
EYES = np.array([0.0, 0.09, 0.09])


def hand_frame(v: np.ndarray, h: np.ndarray, hand: int, fore: int, ref: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """A hand's rest frame from a model's own vertices (`h` its joints): its way to the fingers (from its forearm's joint
    to its own), its palm's normal (the hand's thinnest way across that, on the side of its PALM vertices; or `ref`, the
    rig's, for a model in the rig's rest pose whose hand is not flat: a Sketchfab woman's relaxed fingers made her
    thinnest way run across her palm's edge) and the middle of its palm's surface."""
    from people import rig
    d = h[hand] - h[fore]
    d = d / np.linalg.norm(d)
    # (the hand with its fingers, which are bones of their own after the rig's: with_fingers)
    si = v["si"].astype(np.int64)
    si = np.where(si >= rig.NB, np.where(si < rig.NB + 15, rig.B["handL"], rig.B["handR"]), si)
    on = ((si == hand) * v["sw"]).sum(1) > 200
    P = v["p"][on].astype(np.float64)
    c = P.mean(0)
    Q = P - c
    Q -= np.outer(Q @ d, d)
    if ref is not None:
        n = ref - d * (ref @ d)
        return d, n / np.linalg.norm(n), c + n / np.linalg.norm(n) * np.percentile(Q @ (n / np.linalg.norm(n)), 90)
    e1 = np.cross(d, [0.0, 1.0, 0.0])
    e1 = e1 / np.linalg.norm(e1)
    e2 = np.cross(d, e1)
    x, y = Q @ e1, Q @ e2
    _, U = np.linalg.eigh(np.array([[x @ x, x @ y], [x @ y, y @ y]]))
    n = U[0, 0] * e1 + U[1, 0] * e2
    palm = on & (v["reg"] == rig.PALM)
    if palm.any() and (v["p"][palm].mean(0) - c) @ n < 0:
        n = -n
    return d, n, c + n * np.percentile(Q @ n, 90)


def phone_in_palm(pv: np.ndarray, d: np.ndarray, n: np.ndarray, palm: np.ndarray) -> np.ndarray:
    """the phone's vertices (phone_vertices) moved to lie in a palm (hand_frame): along the fingers, its back on the
    palm, its screen out of it"""
    from people import rig
    p = pv["p"].astype(np.float64)
    c = (p.min(0) + p.max(0)) / 2
    Q = p - c
    _, U = np.linalg.eigh(Q.T @ Q)                              # its thin way, its width, its length
    t, a = U[:, 0], U[:, 2]
    if (p[pv["reg"] == rig.SCREEN].mean(0) - c) @ t < 0:
        t = -t
    along = d - n * (d @ n)
    along /= np.linalg.norm(along)
    R = np.stack([along, np.cross(n, along), n], 1) @ np.stack([a, np.cross(t, a), t], 1).T
    out = pv.copy()
    out["p"] = (Q @ R.T + palm + n * (np.abs(Q @ t).max() + 0.003) + along * PHONE_IN).astype(np.float32)
    out["n"] = np.round(np.clip((pv["n"].astype(np.float64) / 127) @ R.T, -1, 1) * 127)
    return out


def axis_turn(u: np.ndarray, a: float) -> np.ndarray:
    """the turn by `a` radians about the unit axis `u`"""
    K = np.array([[0, -u[2], u[1]], [u[2], 0, -u[0]], [-u[1], u[0], 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * (K @ K)


def grip_phones(rows: np.ndarray, clips: list[dict], palms: dict) -> np.ndarray:
    """In the clips that hold the phone (PHONE_CLIPS), each holding hand turned about its own length until its palm
    (`palms`: the rig's rest way to the fingers and palm normal by hand) faces the eyes, as much as PHONE_TURN allows,
    smoothed over the clip; the forearm takes half the turn about its own length (the wrist stays where it is) and the
    prop bone, which carries the phone, goes with the right hand. `rows`: the rig's frames (bones x 12)."""
    from people import rig
    B, H = rig.B, rig.HEAD
    f = rows.reshape(len(rows), len(H), 3, 4).astype(np.float64)
    A, t = f[..., :3], f[..., 3]
    P = np.einsum("fbij,bj->fbi", A, H) + t
    head = B["head"]
    for c in clips:
        for hn in PHONE_CLIPS.get(c["name"], ()):
            hb, fb = B[hn], B["forearm" + hn[-1]]
            d0, n0 = palms[hn]
            span = np.arange(c["row"], c["row"] + c["len"])
            th = np.zeros(len(span))
            for i, fr in enumerate(span):
                d, n = A[fr, hb] @ d0, A[fr, hb] @ n0
                u = P[fr, head] + A[fr, head] @ EYES - (P[fr, hb] + d * 0.08)
                u -= d * (u @ d)
                m = n - d * (n @ d)
                th[i] = math.atan2(np.cross(m, u) @ d, m @ u)
            th = np.unwrap(th)
            k = np.ones(5) / 5
            th = np.clip(np.convolve(np.concatenate([th[-2:], th, th[:2]]), k, "valid"), -PHONE_TURN, PHONE_TURN)
            for i, fr in enumerate(span):
                df = P[fr, hb] - P[fr, fb]
                df /= np.linalg.norm(df)
                A[fr, fb] = axis_turn(df, th[i] * 0.5) @ A[fr, fb]
                t[fr, fb] = P[fr, fb] - A[fr, fb] @ H[fb]
                A[fr, hb] = axis_turn(A[fr, hb] @ d0, th[i]) @ A[fr, hb]
                t[fr, hb] = P[fr, hb] - A[fr, hb] @ H[hb]
                if hn == "handR":
                    pb = B["prop"]
                    A[fr, pb] = A[fr, hb]
                    t[fr, pb] = P[fr, hb] + A[fr, hb] @ (H[pb] - H[hb]) - A[fr, pb] @ H[pb]
    return np.concatenate([A, t[..., None]], -1).reshape(len(rows), -1).astype(np.float32)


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


def hold_feet(t: np.ndarray, rows: np.ndarray, h: np.ndarray) -> np.ndarray:
    """A standing clip on another skeleton (`t`: frames x bones x 3, each bone's translation as lowpoly.retarget left
    it; `rows`: the rig's frames, whose turns it plays) with its feet held as tools/npc/stand_bake.mjs holds the rig's:
    each ankle at its mean place over the clip, at this skeleton's ankle height. The rig's legs were solved for the
    rig's proportions, and the same turns slid these feet up to 25 mm. What the two feet share is taken out by moving
    the whole body; what is left (up to 5 mm, one foot against the other) by the knee and the ankle, the thigh and the
    shin lengthened or shortened by half of it each."""
    from people import rig
    B = rig.B
    P = np.einsum("fbij,bj->fbi", rows.reshape(len(rows), rig.NB, 3, 4)[..., :3].astype(np.float64), h) + t
    feet = [B["footL"], B["footR"]]
    goal = P[:, feet].mean(0)
    goal[:, 1] = h[feet, 1]
    off = P[:, feet] - goal
    out = t - off.mean(1)[:, None]
    for k, (shin, foot) in enumerate(((B["shinL"], B["footL"]), (B["shinR"], B["footR"]))):
        own = off[:, k] - off.mean(1)
        out[:, shin] -= own / 2
        out[:, foot] -= own
    return out


def with_fingers(w: np.ndarray, fw: np.ndarray | None) -> np.ndarray:
    """a level's weights with its finger joints as bones of their own after the rig's (tools/npc/people/lowpoly.py
    FINGERS: bone NB + k), each joint's share taken out of its hand's; as they are where it has none"""
    from people import rig
    if fw is None or not np.any(fw > 0.02):
        return w
    w = w.copy()
    half = fw.shape[1] // 2
    for side, hb in ((0, rig.B["handL"]), (1, rig.B["handR"])):
        f = fw[:, side * half:(side + 1) * half]
        take = np.minimum(f.sum(1), w[:, hb])
        k = np.where(f.sum(1) > 1e-9, take / np.maximum(f.sum(1), 1e-9), 0.0)
        fw[:, side * half:(side + 1) * half] = f * k[:, None]
        w[:, hb] -= take
    return np.concatenate([w, fw], 1)


def person_vertices(m: dict) -> tuple[np.ndarray, np.ndarray]:
    """a built person (tools/npc/people/build.py) in the game's vertex. The Sketchfab people's (lowpoly.py) use `child`
    for a face part's offset from its centre (a skirt's or a tunic's drop from its top), and the spare byte for `ramp`
    (where a beard comes down to the skin)"""
    from people import rig
    v = np.zeros(len(m["p"]), VERTEX)
    v["p"], v["n"], v["reg"] = m["p"], np.round(np.clip(m["n"], -1, 1) * 127), m["reg"]
    v["si"], v["sw"] = rig.pack_weights(with_fingers(m["w"], m.get("fw")))
    v["ao"] = np.round(np.clip(m["shade"], 0, 1) * 255)
    v["opt"], v["hair"] = m["opt"], m["hair"]
    # (a skirt's or a tunic's rings: their drop from its top, which the shader draws up to a person's length)
    hangs = np.isin(m["hair"] >> 8, (11, TUNIC_KIND))[:, None]
    unit = np.where(hangs, SKIRT_UNIT, CHILD_UNIT) if "ramp" in m else CHILD_UNIT
    v["child"] = np.clip(np.round(m["child"] / unit), -127, 127)
    if "ramp" in m:
        v["pad"] = np.round(np.clip(m["ramp"], 0, 1) * 255)
    if "uv" in m:
        # The Sketchfab people's face hair carries what the shader draws on it in the two spare bytes, `opt` and `pad`
        # (they have no optional parts): a brow's along it in `opt` (-0.25 .. 1.25) and across it in `pad` (quarters of
        # a millimetre about 128); a lash strip's along and out; a beard's height over the head in `opt` (quarters of a
        # millimetre, below)
        from people import facehair as H
        kind = m["hair"] >> 8
        u, w = m["uv"][:, 0], m["uv"][:, 1]
        k = kind == H.K_BROWS
        v["opt"][k] = np.round(np.clip((u[k] + 0.25) / 1.5, 0, 1) * 255)
        v["pad"][k] = np.clip(np.round(128 + w[k] * 4000), 0, 255)
        k = kind == H.K_LASHES
        v["opt"][k], v["pad"][k] = np.round(np.clip(u[k], 0, 1) * 255), np.round(np.clip(w[k], 0, 1) * 255)
    if "lift" in m:
        k = m["lift"] > 0
        v["opt"][k] = np.clip(np.round(m["lift"][k] / 0.00025), 1, 255)
    return v, m["tri"].reshape(-1)


def garment_switches(m: dict) -> int:
    """the switches a mesh's garment pieces follow, a bit each (tools/npc/people/lowpoly.py worn)"""
    kind = (m["hair"].astype(np.int64) >> 8) & 127
    g = kind[(kind >= GARMENT_KIND) & (kind < GARMENT_KIND + 32)] - GARMENT_KIND
    return int(np.bitwise_or.reduce(1 << np.unique(g // 2))) if len(g) else 0


def crown(v: np.ndarray) -> tuple[float, float, float]:
    """Where a load sits: the top of the bare head in the rest pose."""
    p = v["p"][v["reg"] == R_FACE]
    top = float(p[:, 1].max())
    cap = p[p[:, 1] > top - 0.03]
    return float(cap[:, 0].mean()), top, float(cap[:, 2].mean())


def with_load(v: np.ndarray, idx: np.ndarray, shape: str, level: int, seat: tuple[float, float, float]) -> tuple[np.ndarray, np.ndarray, int]:
    # (a Sketchfab person's face hair's and beards' `opt` is not an optional part: person_vertices; theirs are the body's)
    data = ((v["hair"] >> 8) & 127) > 0
    assert not (v["opt"][~data] & LOAD_BIT).any(), "optional-part bit 64 is taken in this model"
    vs, ts, base = [v], [idx.astype(np.int64)], len(v)
    for segs, n, kw in head_load(shape, level):
        p, nrm, reg, ao, tri = lathe(segs, n, **kw)
        a = np.zeros(len(p), VERTEX)
        # a little above the bare crown: on the hair (the game's cards), and what hair stands higher is inside the load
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
    Image.fromarray(rgba, "RGBA").save(PEOPLE_OUT / "faces.webp", quality=92, alpha_quality=100, method=6, exact=True)
    h, w = form.shape[:2]
    half = form.reshape(h // 2, 2, w // 2, 2, 4).mean((1, 3))
    n = half[..., :3] / np.maximum(np.linalg.norm(half[..., :3], axis=-1, keepdims=True), 1e-9)
    nrm = np.concatenate([np.round((n * 0.5 + 0.5) * 255), np.round(np.clip(half[..., 3:], 0, 1) * 255)], -1).astype(np.uint8)
    Image.fromarray(nrm, "RGBA").save(PEOPLE_OUT / "faces_n.webp", quality=94, alpha_quality=100, method=6, exact=True)
    return {"file": "faces.webp", "forms": "faces_n.webp"} | info


def pack_people() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from people import build, faces, rig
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
    # (the rig's right hand's way to the fingers and palm normal, from the first built person: the clips' turns are
    # worked out on it, and it says which side of a Sketchfab hand is its palm)
    rig_palm, palm_ref = None, None
    for spec, meshes in build.variants():
        name, shape = spec["name"], LOADS.get(spec["name"])
        seat = None
        lods = []
        for k, m in enumerate(meshes):
            v, idx = person_vertices(m)
            seat = seat or crown(v)                              # one seat for the three levels, from the near one's head
            # (the phone in the right palm, the near level's: one place for the three)
            if k == 0:
                frame = hand_frame(v, rig.HEAD, rig.B["handR"], rig.B["forearmR"])
                if palm_ref is None:
                    rig_palm, palm_ref = frame[:2], frame[1]
            pv, pi = phones[k]
            pv = phone_in_palm(pv, *frame)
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
                         "styles": build.styles(spec["female"])})
        print(f"  {name:9s} triangles {[l['nt'] for l in lods]}, vertices {[l['nv'] for l in lods]}", file=sys.stderr)
    # Kobina's two Sketchfab people (tools/npc/people/lowpoly.py), on skeletons of their own: the clips are retargeted
    # to each (below), and they walk at their own stride
    from people import fingers, lowpoly
    skeletons = [rig.HEAD]
    finger_rests = []
    for spec, meshes, h in lowpoly.variants():
        name, shape = spec["name"], LOADS.get(spec["name"])
        skel = next((k for k, x in enumerate(skeletons) if np.allclose(x, h)), None)
        if skel is None:
            skeletons.append(h)
            skel = len(skeletons) - 1
            finger_rests.append(lowpoly.FINGER_REST[bool(spec["female"])])
        lods = []
        frame = hand_frame(person_vertices(meshes[0])[0], h, rig.B["handR"], rig.B["forearmR"], palm_ref)
        for k, m in enumerate(meshes):
            v, idx = person_vertices(m)
            # the phone in this one's right palm (the close level has the near one's)
            pv, pi = phones[0 if k == 3 else k]
            pv = phone_in_palm(pv, *frame)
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
                         # (none is a print shirt: what they wear is the outfits' (wasm/accra-sim ped.rs), their garments below)
                         "dress": kind == "dress", "skirt": False, "suit": False, "formal": False, "sport": False, "print": False, "closed": spec["closed"],
                         "styles": build.styles(spec["female"]),
                         # its own body (no child of it, no build put on it), its skeleton's clips, how far its stride
                         # carries it against the rig's, and whether it is worn at the beach only
                         "own": True, "skel": skel, "stride": round(lowpoly.stride_k(h), 4), "beach": bool(spec.get("beach")),
                         # the garments it has for some to wear (a bit a switch: lowpoly.G_*, the simulation's G_*)
                         "garments": garment_switches(meshes[0])})
        print(f"  {name:11s} triangles {[l['nt'] for l in lods]}, vertices {[l['nv'] for l in lods]}", file=sys.stderr)
    # Adam's people (moved into Clay on 6 Dec 2026; Kobina: "all NPCs and characters should
    # now come from [Adam]", "clothing MUST be [Adam] clothing", "we need to implement streaming and optimistic
    # windowing"): every outfit Adam's street packer made from the Wardrobe and the police's uniforms, each in files
    # of its own (tools/npc/people/adam.py) under humans/, which the game streams a window of at a time
    # (src/npc/outfits.ts); its body's skeleton among the clips' as the Sketchfab people's are
    from people import adam, scalpfit
    HOUT = PEOPLE_OUT / "humans"
    HOUT.mkdir(parents=True, exist_ok=True)
    for old in HOUT.glob("*.bin"):
        old.unlink()
    # (the levels in the game's order: near, middle, far, and close, Adam's LOD 0)
    hbodies, houtfits, hbytes, hmax = {}, [], [0, 0, 0], [[0, 0], [0, 0], [0, 0], [0, 0]]

    def put_planar(blob: bytearray, v: np.ndarray, idx: np.ndarray, face: np.ndarray, uv: np.ndarray | None) -> dict:
        # (a level's attributes one after another as the game holds them, so a slot's outfit is copied into its buffers
        # whole, with no work a vertex on the page: src/npc/assets.ts HUMAN_PLANES; then the 16-bit index. After the
        # people's vertex, each vertex's face row (Adam's face presets: 0 none), and at the close level its place on
        # its fabric (its fabric in the vertex's last byte, aRA.w))
        assert len(v) < 65536 and len(face) == len(v) and (uv is None or len(uv) == len(v))
        ra = np.stack([v["reg"], v["ao"], v["opt"], v["pad"]], -1).astype("u1")
        planes = [v["p"].astype("<f4"), v["hair"].astype("<u2"), v["n"].astype("i1"), v["si"].astype("u1"), v["sw"].astype("u1"), ra, v["child"].astype("i1"), face.astype("<u2")]
        if uv is not None:
            planes.append(uv.astype("<f4"))
        vb, ib = b"".join(np.ascontiguousarray(x).tobytes() for x in planes), idx.astype("<u2").tobytes()
        assert len(vb) == len(v) * (VERTEX.itemsize + 2 + (8 if uv is not None else 0))
        rec = {"nv": len(v), "nt": len(idx) // 3, "v": len(blob), "i": len(blob) + len(vb), **({"uv": True} if uv is not None else {})}
        blob.extend(vb + ib)
        blob.extend(b"\0" * (-len(blob) % 4))
        return rec
    for body, b in adam.bodies().items():
        h = b["joints"]
        skel = next((k for k, x in enumerate(skeletons) if np.allclose(x, h)), None)
        if skel is None:
            skeletons.append(h)
            skel = len(skeletons) - 1
            finger_rests.append(np.array(fingers.rest(body)))
        hbodies[body] = {"female": b["female"], "age": b["age"], "minor": b["minor"], "skel": skel, "stride": round(lowpoly.stride_k(h), 4),
                         "walk": walk_id["walkF" if b["female"] else "walk"], "load": None if b["minor"] else adam.LOADS.get(body),
                         # (its rest joints, the rig's eighteen: a car's driver is posed on them, src/npc/driverPose.ts)
                         "joints": [round(float(x), 5) for x in np.asarray(h, np.float64).reshape(-1)[: rig.NB * 3]]}
    for rec, levels, extras in adam.outfits(VERTEX):
        body = hbodies[rec["body"]]
        if "fit" not in body:
            # (its head as the street's hairstyles are fitted to it, src/hair/scalp.ts: the skin wholly on the head bone at
            # the middle level, measured as the built and Sketchfab heads were: the crown (the middle of its width and
            # depth, its top) and the width and depth; put on its sex's style head by that (`fit`), and how far out its
            # scalp lies from the style head's in each direction, measured on the near level's skin and the close level's,
            # the outer of the two (`dr`): people/scalpfit.py)
            mv = levels[1][0]
            on = (mv["reg"] == rig.SKIN) & (mv["si"][:, 0] == HEAD_BONE) & (mv["sw"][:, 0] == 255)
            hp = mv["p"][on].astype(np.float64)
            lo, hi = hp.min(0), hp.max(0)
            head = [float((lo[0] + hi[0]) / 2), float(hi[1]), float((lo[2] + hi[2]) / 2), float(hi[0] - lo[0]), float(hi[2] - lo[2])]
            body["fit"] = scalpfit.fit(head, body["female"])
            nv, ni = levels[0]
            cv, ci = levels[3]
            body["dr"], st = scalpfit.head_dr(nv["p"], scalpfit.head_triangles(nv, ni, HEAD_BONE, rig.SKIN), body["fit"], body["female"],
                                              also=((cv["p"], scalpfit.head_triangles(cv, ci, HEAD_BONE, rig.SKIN)),))
            print(f"  {rec['body']}: head {', '.join(f'{x:.4f}' for x in head)}; its scalp from the style head's {st} mm", flush=True)
        if "eyes" not in body:
            # (its eyeballs, for the iris drawn per pixel: src/npc/eyes.ts. Adam's WHITE is the eyes' whites alone,
            # here SCLERA)
            body["eyes"] = scalpfit.eyes(levels[0][0], HEAD_BONE, rig.SCLERA)
        h = adam.bodies_cache[rec["body"]]["joints"]
        # (the phone in the right palm, on the rig's palm's side: its rest pose is the rig's; the head load on the bare
        # crown, a civilian's)
        frame = hand_frame(levels[0][0], h, rig.B["handR"], rig.B["forearmR"], palm_ref)
        seat = adam.crown(levels[0][0])
        load = None if rec["police"] else body["load"]
        # (the files: the near level, the middle and far, the close; the close level's phone and load the near level's)
        files, lods = [bytearray(), bytearray(), bytearray()], []
        for k, (v, idx) in enumerate(levels):
            lk = 0 if k == 3 else k
            pv, pi = phones[lk]
            pv = phone_in_palm(pv, *frame)
            v, idx = np.concatenate([v, pv]), np.concatenate([idx.astype(np.int64), pi + len(v)])
            if load:
                v, idx, n = with_load(v, idx, load, lk, seat)
                if k < 3:
                    added.setdefault(load, [0, 0, 0])[k] = n
            x = adam.pad_extra(extras[k], len(v))
            v["pad"] = x["fab"]
            lods.append(put_planar(files[(0, 1, 1, 2)[k]], v, idx, x["face"], x["uv"] if k == 3 else None))
            hmax[k] = [max(hmax[k][0], lods[-1]["nv"]), max(hmax[k][1], lods[-1]["nt"])]
        stem = f"{rec['body']}.{rec['kind']}"
        (HOUT / f"{stem}.0.bin").write_bytes(files[0])
        (HOUT / f"{stem}.bin").write_bytes(files[1])
        (HOUT / f"{stem}.c.bin").write_bytes(files[2])
        for k in range(3):
            hbytes[k] += len(files[k])
        houtfits.append({**{k: rec[k] for k in ("body", "kind", "police", "beach", "hat", "weight", "dressy", "sport", "palettes", "colours", "shoe", "lift")},
                         "load": bool(load), "file": stem, "lods": lods})
    # the faces (Adam's sixteen face presets, each body's own: the game's aFace is a row here) and the fabrics the
    # close level wears (its aRA.w a layer), at two sizes (Quality.humanCloth picks one)
    ftab, finfo = adam.face_table()
    (HOUT / "faces.bin").write_bytes(ftab)
    for body, (at, n) in finfo.pop("rows").items():
        hbodies[body]["face"] = [at, n]
    cloth = {}
    for size in (256, 512):
        tab, cinfo = adam.fabric_table(size)
        (HOUT / f"fabrics.{size}.bin").write_bytes(tab)
        cloth = {k: v for k, v in cinfo.items() if k != "size"}
        print(f"  Adam fabrics at {size}: {cinfo['layers']} layers, {len(tab) / 1048576:.1f} MB", file=sys.stderr)
    mtab, minfo = adam.marks_table()
    (HOUT / "marks.bin").write_bytes(mtab)
    (HOUT / "index.json").write_text(json.dumps({"v": 2, "bodies": hbodies, "outfits": houtfits, "max": hmax, "faces": {"file": "faces.bin", **finfo},
                                                 "marks": {"file": "marks.bin", **minfo},
                                                 "fabrics": {"files": {"256": "fabrics.256.bin", "512": "fabrics.512.bin"}, **cloth}}, separators=(",", ":")))
    print(f"  Adam: {len(hbodies)} bodies, {len(houtfits)} outfits ({sum(o['police'] for o in houtfits)} police); largest levels (vertices, triangles) {hmax}; "
          f"files {[round(b / 1048576, 1) for b in hbytes]} MB; faces {len(ftab) / 1048576:.1f} MB", file=sys.stderr)
    dog = {"lods": [put(far, *dog_vertices(src, L)) for L in meta["dog"]["lods"]], "parts": meta["dog"]["parts"], "pivots": meta["dog"]["pivots"]}
    # the clips the game plays, their rows renumbered: Mixamo's where it has one of the name, else the gait's
    nb = meta["nb"]
    anim = np.frombuffer(src, "<f4", meta["frames"] * nb * 12, meta["anim"]).reshape(meta["frames"], nb * 12)
    gj = json.loads((OUT / "src" / "gait.json").read_text())
    gait = np.frombuffer((OUT / "src" / "gait.bin").read_bytes(), "<f4").reshape(-1, nb * 12)
    baked = {c["name"]: c for c in gj["clips"]}
    mj = json.loads((OUT / "src" / "mixamo.json").read_text()) if (OUT / "src" / "mixamo.json").exists() else {"clips": []}
    mixamo = np.frombuffer((OUT / "src" / "mixamo.bin").read_bytes(), "<f4").reshape(-1, nb * 12) if mj["clips"] else None
    mocap = {c["name"]: c for c in mj["clips"]}
    sj = json.loads((OUT / "src" / "stand.json").read_text()) if (OUT / "src" / "stand.json").exists() else {"clips": []}
    stand = np.frombuffer((OUT / "src" / "stand.bin").read_bytes(), "<f4").reshape(-1, nb * 12) if sj["clips"] else None
    held = {c["name"]: c for c in sj["clips"]}
    rows, clips, at = [], [], 0
    for c in CLIPS:
        if c in mocap:
            k, data, made = mocap[c], mixamo, "mixamo"
        elif c in baked:
            k, data, made = baked[c], gait, "gait"
        elif c in held:
            # (still his clip: only the legs and the hips' height are new)
            k, data, made = held[c], stand, "spiderbench"
        else:
            k, data, made = meta["clips"][c], anim, "spiderbench"
        rows.append(data[k["row"]:k["row"] + k["len"]])
        # (a one-off clip's stride is how far it carries the body: mixamo_bake.mjs)
        clips.append({"name": c, "row": at, "len": k["len"], "stride": round(float(k.get("stride", 0)), 4), "gait": made == "gait", "made": made,
                      **({"kind": k["kind"]} if made == "mixamo" else {}), **({"turn": k["turn"]} if "turn" in k else {}),
                      **({"planted": True} if data is stand else {})})
        at += k["len"]
    # The other skeletons' clips beside the rig's in each frame's row (the texture stays as tall as the clips are long):
    # retargeted, a bone turns as it does on the rig and only where it is differs, so of theirs only that is kept, one
    # RGBA texel a bone (the translation; the shader takes the turn from the rig's)
    rig_rows = np.concatenate(rows)
    # (the phone held: the holding hands turned to the eyes; the rig's palms, the left the right's mirror)
    d0, n0 = rig_palm
    mirror = np.array([-1.0, 1.0, 1.0])
    rig_rows = grip_phones(rig_rows, clips, {"handR": (d0, n0), "handL": (d0 * mirror, n0 * mirror)})
    extra = []
    for h in skeletons[1:]:
        t = lowpoly.retarget(rig_rows, rig.HEAD, h).reshape(len(rig_rows), nb, 3, 4)[..., 3]
        for c in clips:
            if c.get("planted"):
                span = slice(c["row"], c["row"] + c["len"])
                t[span] = hold_feet(t[span], rig_rows[span], h)
        extra.append(np.concatenate([t, np.zeros((len(rig_rows), nb, 1), np.float32)], -1).reshape(len(rig_rows), nb * 4))
    a16 = np.concatenate([rig_rows] + extra, axis=1).astype("<f2")
    anim_off = len(far)
    far.extend(a16.tobytes())
    info = pack_faces(faces)
    (PEOPLE_OUT / "people.bin").write_bytes(far)
    (PEOPLE_OUT / "people0.bin").write_bytes(near)
    (PEOPLE_OUT / "people00.bin").write_bytes(close)
    (PEOPLE_OUT / "people.json").write_text(json.dumps({
        "v": 7, "skeletons": len(skeletons), "vertex": VERTEX.itemsize, "childUnit": CHILD_UNIT, "hairUnit": HAIR_UNIT, "skirtUnit": SKIRT_UNIT, "closeFile": "people00.bin", "humans": "humans/index.json", "nb": nb, "bones": meta["bones"], "legK": 1, "legY": 0.98,
        "regions": {k: getattr(rig, k) for k in ("SKIN", "TOP", "BOTTOM", "SHOES", "HAIR", "OUTER", "ACC", "DARK", "WHITE", "SCREEN", "PHONE", "LIP", "EYE", "FACE", "SOLE", "GOLD", "PALM", "SCLERA")},
        "variants": variants, "dog": dog, "clips": clips, "frames": at, "anim": anim_off, "faces": info, "loadBit": LOAD_BIT,
        # the finger bones (bones nb on, the Sketchfab people's near and close levels): their parents and each skeleton's
        # finger joints in the rest pose (null for the rig's, which has none), and which hands each clip holds something
        # in (a bit a hand: 1 the left, 2 the right): src/npc/fingers.ts
        "fingers": {"parents": finger_parents(), "rest": [None] + [None if f is None else [round(float(x), 5) for x in f.reshape(-1)] for f in finger_rests],
                    "grips": {c: GRIP_CLIPS[c] for c in GRIP_CLIPS},
                    # (and how each of Adam's bodies holds a glass and a bottle: people/fingers.py)
                    "holds": fingers.holds({b: x["skel"] for b, x in hbodies.items()}, 1 + len(finger_rests))},
        # the Sketchfab heads' landmarks, the man's and the woman's (lowpoly.landmarks), and the bit of `hair` that marks theirs;
        # what the shader needs of their brows (facehair.brow_info: {"m": {"brow": ...}, "f": {"brow": ...}})
        "heads": lowpoly.heads(), "ownBit": OWN_BIT, "hair": lowpoly.HAIR_INFO,
        # a tunic's and a skirt's lengths, as shares of the longest (the simulation picks one a person: ped.rs)
        "lengths": lowpoly.LENGTHS, "cloth": lowpoly.cloth_info()}, separators=(",", ":")))
    print(f"people: {len(far) / 1e6:.2f} MB (middle and far levels, dog, {at} frames of clips), near level {len(near) / 1e6:.2f} MB, close level {len(close) / 1e6:.2f} MB, "
          f"faces {(PEOPLE_OUT / 'faces.webp').stat().st_size / 1e3:.0f} + {(PEOPLE_OUT / 'faces_n.webp').stat().st_size / 1e3:.0f} kB; head-load triangles by level {added}; "
          f"Adam's outfits {hbytes[1] / 1e6:.2f} MB (middle and far), {hbytes[0] / 1e6:.2f} MB (near), in {len(houtfits)} of each", file=sys.stderr)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    # (--vehicles or --people: that half alone; the people take minutes)
    if "--people" not in sys.argv:
        pack_vehicles()
    if "--vehicles" not in sys.argv:
        pack_people()
