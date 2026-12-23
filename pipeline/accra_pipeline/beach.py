"""Labadi (La Pleasure) and Laboma beaches' umbrellas, benches, tables, tents, loungers and grills (22 Dec 2026,
docs/worklog/beach-session.md): each vendor's block of rows in one pattern, laid where the satellite shows it (looked at only)
in the looks of Kobina's ten pictures. The stands are the city's own (public/data/v1/stands.bin), so each is picked, recoloured,
moved and taken out in the editor as every other is.

  cd pipeline && uv run python -m accra_pipeline.beach [--dry]     lays them into stands.bin (a second)
                                                             --fell too: the trees on the sand out of the plants' packs;
                                                             --people: who stands and walks by the water into traffic.bin;
                                                             --floors: the lots' concrete made sand and earth in ground.bin

`splice` takes the beach's rows out of a stands.bin and puts these in: trade.py calls it on what it writes, so a full run keeps
them. After the stations comes "LOOK", u32 how many, then u32 row, u32 A, B, C each (0xRRGGBB + 1, 0: its own by its place).
Then "HIGH", u32 how many, then u32 row, f32 z each: those on a bar's floor (blender/sites/beach-bars.json), not on the ground.
blender/sites/beach-keep.json is what the beach's buildings cover: nothing is laid on it.
"""
import collections
import json
import math
import random
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
import shapely

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public/data/v1"
CELL = 500.0
SHORE = math.radians(15)            # the shore runs this much north of east


def at_labadi(u, v):
    return 8789.4 + u * 0.20765, -5214.2 - v * 0.20765


def at_laboma(u, v):
    return 9577.5 + u * 0.20765, -4987.6 - v * 0.20765


# (a vendor's block: its corners on the picture, sea side last: top left, top right, bottom right, bottom left; its kind and
# colours A, B, C; the share of its places in use, of its umbrellas shut)
BLUE, WHITE, CREAM = "#2a5fae", "#ece8de", "#efe9da"
LABADI = [
    ([(92, 572), (330, 494), (336, 526), (96, 604)], "beach-set-rings", ("#24509a", CREAM, "#24509a"), 0.97, 0.06),
    ([(98, 612), (338, 534), (340, 552), (120, 625)], "beach-set-wood", (BLUE, WHITE, None), 0.75, 0.75),
    ([(150, 640), (342, 575), (343, 580), (152, 645)], "beach-set-wood", ("#24509a", "#24509a", None), 0.95, 0.1),
    ([(322, 446), (398, 428), (412, 545), (347, 560)], "beach-set", ("#d8702a", WHITE, "#e9e5da"), 0.95, 0.05),
    ([(400, 415), (430, 405), (440, 522), (416, 530)], "beach-set", ("#9cc49a", WHITE, "#2f7d43"), 0.9, 0.1),
    ([(434, 392), (476, 384), (482, 506), (446, 516)], "beach-set-stripes", ("#5f9fd0", WHITE, "#d58d84"), 0.95, 0.05),
    ([(490, 392), (572, 372), (586, 474), (500, 490)], "beach-set", ("#cf6a5c", WHITE, "#a82a24"), 0.95, 0.05),
    ([(686, 288), (786, 268), (790, 300), (686, 320)], "beach-set-shut", ("#54382a", "#e9e0c8", None), 0.85, 0),
    ([(684, 330), (802, 306), (808, 382), (694, 402)], "beach-set-rings", (BLUE, CREAM, "#24509a"), 0.98, 0.04),
    ([(792, 270), (856, 256), (874, 366), (812, 378)], "beach-set", ("#e2c02c", WHITE, "#d9b32a"), 0.95, 0.06),
    ([(862, 238), (912, 224), (938, 396), (892, 404)], "beach-set-stripes", ("#c8257d", WHITE, "#5f9fd0"), 0.97, 0.03),
    ([(916, 224), (946, 218), (968, 388), (942, 394)], "beach-set", ("#5a3a8e", WHITE, "#6a3a8c"), 0.97, 0.03),
    ([(958, 222), (992, 212), (1012, 376), (976, 384)], "beach-set", ("#2f8a45", "#e2c02c", "#2f7d43"), 0.95, 0.05),
    ([(1000, 212), (1034, 204), (1050, 368), (1018, 376)], "beach-set-wood", ("#6d4a34", "#d8b98c", None), 0.92, 0.12),
    ([(1040, 204), (1074, 196), (1090, 360), (1058, 366)], "beach-set-ghana", (None, None, None), 0.95, 0),
    ([(1080, 206), (1110, 198), (1126, 350), (1098, 356)], "beach-set", ("#1f8f92", WHITE, "#e9e5da"), 0.92, 0.06),
    ([(1116, 196), (1146, 188), (1158, 320), (1132, 330)], "beach-set", ("#e7b91f", "#2a2a2c", "#d9b32a"), 0.9, 0.08),
    ([(1176, 220), (1268, 186), (1276, 290), (1184, 318)], "beach-set-wood", (WHITE, WHITE, None), 0.72, 0.12),
    ([(1286, 222), (1418, 196), (1430, 252), (1296, 280)], "beach-set", ("#e2b82a", "#e2b82a", "#d9b32a"), 0.96, 0.03),
    ([(1430, 196), (1478, 182), (1490, 254), (1440, 266)], "beach-set-rings", ("#2f7d43", "#e2c02c", "#24509a"), 0.95, 0.04),
]
LABOMA = [
    ([(90, 400), (205, 392), (214, 460), (92, 470)], "beach-set-rings", ("#2f7d43", "#e2c02c", "#2f7d43"), 0.8, 0.08),
    ([(92, 476), (176, 470), (174, 530), (100, 536)], "beach-set", ("#e2c02c", "#e2c02c", "#6b5a48"), 0.8, 0.1),
    ([(464, 444), (524, 436), (528, 490), (468, 496)], "beach-set", ("#c43a26", "#d8702a", "#a82a24"), 0.97, 0.03),
    ([(534, 436), (562, 432), (564, 488), (538, 494)], "beach-set-stripes", ("#c8257d", WHITE, "#d58d84"), 0.95, 0.05),
    ([(584, 442), (616, 440), (618, 490), (586, 494)], "beach-set", ("#2f7d43", WHITE, "#2f7d43"), 0.95, 0.05),
    ([(738, 402), (792, 396), (796, 478), (742, 486)], "beach-set-wood", ("#6d4a34", CREAM, None), 0.9, 0.15),
]
# (single things: kind, place on the picture, degrees its front turns from the sea, colours)
LAB_ONE = [
    *[("beach-plastic", (128 + 21 * q, 494 - 6.6 * q + (q % 2) * 14), 40 * q, ("#e9e7e0",) if q % 3 else ("#24509a",)) for q in range(9)],
    ("beach-tent-peak", (604, 352), 0, ("#f1efe9",)), ("beach-tent-peak", (626, 346), 0, ("#f1efe9",)),
    ("beach-tent", (1232, 116), 0, ("#2b2b2e",)), ("beach-tent", (1252, 110), 0, ("#2b2b2e",)), ("beach-tent", (1212, 150), 0, ("#8a9a3c",)),
    ("beach-tent-peak", (1300, 142), 0, ("#f1efe9",)), ("beach-tent-peak", (1322, 137), 0, ("#f1efe9",)), ("beach-tent", (1350, 128), 0, ("#5b2f68",)),
    *[("beach-plastic", p, 70 * q, ("#e9e7e0",)) for q, p in enumerate([(1186, 172), (1216, 178), (1244, 168), (1276, 170), (1300, 166), (1330, 160), (604, 356), (628, 350)])],
    ("beach-grill", (650, 330), 10, ("#e7b91f", "#2a2a2c", "#d9b32a")), ("beach-grill", (612, 470), -8, ("#2f8a45", "#e2c02c", "#a82a24")),
    ("beach-grill", (1160, 356), 12, ("#a82a24", WHITE, "#e9e5da")), ("beach-grill", (884, 424), 185, ("#1f8f92", WHITE, "#24509a")), ("beach-grill", (1500, 226), 80, ("#5a3a8e", WHITE, "#6a3a8c")),
    ("beach-tyres", (640, 420), 90, ()), ("beach-tyres", (662, 412), 90, ()),
    # the east end: loose white benches behind the last rows and beyond them, half-buried tyres out on the open sand (pictures 5, 6)
    *[("beach-seats", (1352 + 21 * q + 5 * (q % 3), 152 - 3.5 * q + 13 * (q % 2)), 37 * q, ("#e9e5da",)) for q in range(7)],
    *[("beach-seats" if q % 4 else "beach-seats-wood", (1512 + 23 * (q % 3) + 4 * (q % 2), 158 + 17 * (q // 3) + 5 * (q % 3)), 61 * q, ("#e9e5da",) if q % 4 else ()) for q in range(15)],
    ("beach-tyres", (1532, 262), 12, ()), ("beach-tyres", (1566, 244), 74, ()), ("beach-tyres", (1580, 214), -38, ()), ("beach-tyres", (1610, 238), 25, ()), ("beach-tyres", (1604, 196), 110, ()),
]
LMA_ONE = [
    *[("beach-seats-wood" if q % 3 else "beach-seats", (128 + 17.5 * q, 632 - 3.2 * q), 90, () if q % 3 else ("#d9b32a",)) for q in range(12)],
    *[("beach-seats-wood", (190 + 40 * q, 656 - 5 * q), 80, ()) for q in range(4)],
    *[("beach-plastic", (8 + 16 * q, 488 - (q % 3) * 12), 55 * q, ("#2f7d43",) if q % 2 else ("#d9b32a",)) for q in range(5)],
    *[("beach-plastic", p, 50 * q, ("#d9b32a",)) for q, p in enumerate([(56, 360), (52, 384), (62, 408), (168, 350), (170, 372), (166, 396)])],
    *[("beach-seats-wood", (1320 + 38 * q, 418 - 6 * q + (q % 2) * 6), 30 * q, ()) for q in range(5)],
    ("beach-grill", (236, 470), 0, ("#2f7d43", "#e2c02c", "#d9b32a")), ("beach-grill", (572, 512), 5, ("#a82a24", WHITE, "#24509a")),
    ("beach-tent-peak", (1030, 420), 0, ("#f1efe9",)), ("beach-tent", (1010, 424), 90, ("#5b2f68",)),
    # before the pool terrace, each where Kobina's tenth picture has it (its camera worked out from the terrace's own lines),
    # and as many again past the picture's edges: umbrellas of yellow and green rings over green benches, plain yellow ones
    # behind them over dark ones, the magenta and the blue canopies, dark benches along the fence
    *[("beach-set-rings", p, 0, ("#1c7a38", "#e2b400", "#1f5b3c")) for p in ((1193.7, 459.6), (1190.8, 480.2), (1189.7, 499), (1217.8, 480.7), (1217.5, 460.5), (1214.6, 496.5), (1246.9, 461.8),
                                                                              (1246.6, 484.1), (1165, 470), (1163, 491), (1273, 463), (1274, 486), (1300, 461), (1301, 484))],
    *[("beach-set", p, 0, ("#dda000", "#dda000", "#4a2219")) for p in ((1214.4, 390.9), (1213.9, 406.4), (1214.6, 428.6), (1191, 432), (1234.8, 410.5), (1237.8, 427.9), (1240, 443), (1233.1, 391), (1258, 398), (1260, 416), (1262, 434), (1283, 404), (1285, 424))],
    # (the magenta canopy 5 m before the picture's place: the satellite's kiosks stand there; a table under it)
    ("beach-tent-pop", (1182.8, 324.6), -10, ("#c81e78",)), ("bar-table", (1182.8, 324.6), 4, ("#2b2b2e",)), ("beach-tent", (1183, 214), 80, ("#1c78a8",)),
    ("food-case", (1153.0, 414.2), 14, ("#e4ecec",)),
    *[("beach-bench", p, t, ("#4a1f18",)) for p, t in (((1125.4, 394), 183), ((1135.5, 393.5), 176), ((1163.0, 421.5), 75))], ("beach-grill", (1148, 432), 200, ("#2a2a2c", "#d9b32a", "#1c78a8")),
    ("beach-chair", (1162.6, 324.5), 20, ("#e8b02c",)), ("beach-chair", (1200, 368), -60, ("#e8b02c",)),
]
CLOTH = 2.75                       # metres between two umbrellas' poles at least
PITCH_X, PITCH_Y = 3.15, 3.55      # metres between umbrellas along a row, and from one row to the next


KEEP = ROOT / "blender/sites/beach-keep.json"


def beach_kinds():
    return {k["id"]: i for i, k in enumerate(json.loads((ROOT / "src/render/tradeKinds.json").read_text())["kinds"]) if k.get("family") in ("beach", "drinks")}


def rgb(c):
    return int(c[1:], 16) + 1 if c else 0


def unfit():
    """whether a place is too steep to sit on (over 9 degrees across 4 m) or wet at high water (under 0.62 m): the ground as the
    game has it, the coast's profile, the gradings and the editor's sculpting in it (tools/trade/beach/ground.mjs, 4 s)"""
    f = ROOT / "pipeline/cache/trade/beach/ground.json"
    from_ = [DATA / "terrain.bin", DATA / "coast.bin", DATA / "grade.bin", ROOT / "public/edits/world.json"]
    if not f.exists() or any(p.exists() and p.stat().st_mtime > f.stat().st_mtime for p in from_):
        subprocess.run(["node", str(ROOT / "tools/trade/beach/ground.mjs")], check=True)
    grids = []
    for g in json.loads(f.read_text()).values():
        grids.append((g["x0"], g["y0"], g["step"], np.array(g["h"]).reshape(-1, g["w"])))

    def height(x, y):
        for x0, y0, s, h in grids:
            u, v = (x - x0) / s, (y - y0) / s
            i, j = int(u), int(v)
            if 0 <= u and 0 <= v and i < h.shape[1] - 1 and j < h.shape[0] - 1:
                u, v = u - i, v - j
                return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v
        return -99.0

    def bad(x, y):
        return bool(height(x, y) < 0.62 or math.hypot(height(x + 2, y) - height(x - 2, y), height(x, y + 2) - height(x, y - 2)) / 4 > math.tan(math.radians(9)))
    bad.h = height
    return bad


def blocks(kinds, keep, steep):
    """the stands: (kind number, x, y, heading, colours, feet)"""
    rnd, out, lost, cloths = random.Random(22), [], {}, []
    for to, name, rows, ones in ((at_labadi, "labadi", LABADI, LAB_ONE), (at_laboma, "laboma", LABOMA, LMA_ONE)):
        off = shapely.STRtree([shapely.Polygon(p).buffer(0) for p in keep.get(name, [])])
        out0 = len(out)

        def put(kind, x, y, h, cols, r=1.5):
            why = "building" if len(off.query(shapely.Point(x, y).buffer(r), predicate="intersects")) else "steep" if steep(x, y) else None
            if why:
                lost[why] = lost.get(why, 0) + 1
                return
            # (its umbrella stands to one side of its table: none comes within its own cloth of the next one's)
            if kind.startswith("beach-set"):
                ux, uy = x + 0.52 * math.cos(h), y - 0.52 * math.sin(h)
                if any(math.dist((ux, uy), c) < CLOTH for c in cloths):
                    lost["another's umbrella"] = lost.get("another's umbrella", 0) + 1
                    return
                cloths.append((ux, uy))
            # (nobody at a shut umbrella: bit 4 leaves the customer's place empty)
            out.append((kinds[kind], x, y, h % (2 * math.pi), [rgb(c) for c in (*cols, None, None, None)[:3]], 1 << 4 if kind == "beach-set-shut" else 0))
        for quad, kind, cols, used, shut in rows:
            q = np.array([to(*p) for p in quad])
            wide, deep = np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0])
            nx, ny = max(1, round(wide / PITCH_X) + 1), max(1, round(deep / PITCH_Y) + 1)
            row = q[1] - q[0]
            lie = math.atan2(row[1], row[0])
            for j in range(ny):
                back = math.pi if rnd.random() < 0.5 else 0   # (a row faces one way: its umbrellas keep their distance)
                for i in range(nx):
                    if rnd.random() > used:
                        continue
                    f, g = i / max(1, nx - 1), j / max(1, ny - 1)
                    p = (q[0] * (1 - f) + q[1] * f) * (1 - g) + (q[3] * (1 - f) + q[2] * f) * g
                    k, c = kind, cols
                    if rnd.random() < shut:
                        k, c = "beach-set-shut", (cols[0], cols[1], None)
                    # (its front to the sea or its back, the row a little out of line)
                    h = math.pi - lie + rnd.uniform(-0.05, 0.05) + back
                    put(k, p[0] + rnd.uniform(-0.12, 0.12), p[1] + rnd.uniform(-0.12, 0.12), h, c)
        for kind, p, turn, cols in ones:
            put(kind, *to(*p), math.pi - SHORE + math.radians(turn), cols, 2.2 if "tent" in kind else 1.0)
        print(f"  {name}: {len(out) - out0} stands")
    # the hotel's straw parasols, two loungers under each, their feet to the sea
    n0 = len(out)
    for j in range(5):
        for i in range(9):
            x, y = 9205.0 + 4.6 * i + 1.0 * j, -5196.0 + 1.2 * i - 5.0 * j
            if not steep(x, y) and rnd.random() < 0.95:
                out.append((kinds["beach-loungers"], x, y, math.pi - SHORE + rnd.uniform(-0.05, 0.05), [rgb("#efece4") if j % 2 else rgb("#2a6f9e"), 0, 0], 1 << 4))
    print(f"  the hotel's loungers: {len(out) - n0}; left out: {lost}")
    return out


BARS = ROOT / "blender/sites/beach-bars.json"
SIGNS = ROOT / "blender/sites/beach-signs.json"
# what is sat on in each bar, out of its own paint (blender/lib/bar_styles.py LOOKS): its chairs at the tables for four, and
# the wooden ones at the small tables, dealt among these
SEATS = {
    "sea-breeze": ("#e9e7e0", ("#b3261d", "#e0a81f", "#1f4f9a")), "cream": ("#6b4630", ("#8a9c86", "#ece4d2")),
    "white": ("#e9e7e0", ("#63c9c4", "#efece4")), "deck-house": ("#1f3a5f", ("#1f3a5f", "#efe9da", "#b5271e")),
    "coconut-yard": ("#1f7344", ("#b5271e", "#d79a1c", "#1f7344")), "blue-crab": ("#3f8fb0", ("#8fc0cf", "#d86a4a")),
    "yardkiosk": ("#1f4f9a", ("#e2b021", "#1f4f9a")), "palm-line": ("#c8714f", ("#c8714f", "#f0dfc4")),
    "round-bar": ("#7a4a2a", ("#a8542a", "#d8b06a")), "golden-hour": ("#285546", ("#d9a52a", "#285546")),
    "beach-bar": ("#d9b32a", ("#c8573a", "#d9b32a", "#2f8f9b")), "greenhut": ("#3f8f4a", ("#2f7d43", "#cfe0b0")),
    "mamas-place": ("#a8321f", ("#e0ad2e", "#2f6f86")), "zinc": ("#d9641f", ("#c9551f", "#8fa3a8")),
    "the-canoe": ("#2f8f9b", ("#2f8f9b", "#d8a02a", "#b5271e")), "high-tide": ("#3f9aa0", ("#e6dfcc", "#3f9aa0")),
    "pavilion": ("#2f8a86", ("#bcd9d1", "#efe9dc")), "strip-top": ("#a8281e", ("#a8281e", "#f0e9d8")),
    "last-stop": ("#23211f", ("#b5271e", "#d79a1c", "#1f7344")), "labadi-poolbar": ("#e9e7e0", ("#2f8fc0", "#efece4")),
    "the-lookout": ("#8a5d3f", ("#a9713f", "#ead9b8")), "pink": ("#d9668f", ("#f3e6da", "#8f2f55")),
    "cream-corner": ("#6b4a34", ("#ead9b2", "#b06a3c")), "purple": ("#6a3f86", ("#e0a81f", "#6a3f86")),
    "blue-round": ("#6fb0cc", ("#e8a0a8", "#f0d890", "#a0d0b0")), "west2": ("#c8a24a", ("#8a5230", "#c9ad82")),
    "salt-air": ("#2f7fa8", ("#efe9da", "#2f7fa8")), "bamboo-hut": ("#2f7d55", ("#8a4b24", "#d8b06a", "#2f7d55")),
    "net-loft": ("#e06a2a", ("#4f7f92", "#e06a2a")), "anchor-house": ("#24466b", ("#dcab2e", "#24466b")),
    "the-yard": ("#2f9a97", ("#e58fae", "#e2b021", "#2f9a97")), "moonrise": ("#5b3a78", ("#b06a3c", "#5b3a78")),
    "bigkiosk": ("#a9713f", ("#c8352a", "#c9ad82")), "tan7": ("#b8402c", ("#1f6b46", "#b8402c")),
    "night-heron": ("#2a2725", ("#c8743a", "#2a2725")), "seagrape": ("#5f9a78", ("#23513c", "#f0e6cc")),
    "hut8": ("#8a4b24", ("#d8b06a", "#efe6d0")), "green-turtle": ("#1f7f5a", ("#6fae8e", "#e2b021")),
    "red-roof": ("#c8352a", ("#f1e9dc", "#c8352a")), "laboma-poolbar": ("#d9b32a", ("#d9b32a", "#2f8fc0")),
    "kiosk-1": ("#c8352a", ("#e2b021", "#c8352a")), "kiosk-2": ("#2369a0", ("#efe9da", "#d8693a")),
    "kiosk-3": ("#1f7344", ("#d9641f", "#1f7344")), "kiosk-4": ("#d8568a", ("#2f9a97", "#f0c23a")),
    "the-lattice": ("#26262a", ("#6b4630", "#d8923a")), "cold-water": ("#1f6fb0", ("#e2b021", "#efe9da")),
    "tilt2": ("#d6be88", ("#b5502a", "#3f7f6a")), "palm-court": ("#2f6b55", ("#f0ebdf", "#2f6b55")),
    "tan13": ("#3f7f86", ("#8f7048", "#3f7f86")), "clubwest": ("#e9e7e0", ("#1f3150", "#e9e4d8")),
    "clubhall": ("#26232c", ("#5a3a9a", "#2b1c14")), "clubnorth": ("#1f4b38", ("#8a5a34", "#1f4b38")),
    "clubeast": ("#1f4f9a", ("#efe6cf", "#1f4f9a")),
}


# the furniture on their open terraces: the tables' paint, the loungers' cushions
DECK = {"tables": ("#e9ad22", "#e4a51c", "#edb83a"), "laboma-salt-air": ("#2f7fa8", "#efe9da"), "laboma-clubhall": ("#c4805c", "#efe6d2"), "labadi-poolbar": ("#efece4", "#2f6f8f", "#efece4")}

# ---- what each bar keeps (Kobina, 22 Dec 2026: "they all look alike and lack character"): the drinks session's rows
# (tools/trade/drinks/kinds.json), a letter half a metre of shelf
ROW = {"S": "spirits", "B": "bitters", "R": "beers", "M": "soft", "T": "pet", "H": "home", "X": "mixed", "C": "cans", "G": "glasses"}
# (a bar: its three boards from the counter's height up, each said again along the shelf; then its counter from the end one
# comes in by: b the barman with his drinks, f the snack case, c the juice machine, t an ice bath of beer and a stand of
# bitters, m an ice bath of minerals and cups, y a tray of tots and sachets, g glasses and a bottle poured, s clean glasses
# alone, p a beer tap (the model's own: blender/lib/bar_parts.py taps) with two beers poured. The bars whose
# shelves are fridges keep in each what is written over it: FRIDGES)
RANGE = {
    "sea-breeze": ("", "", "", "btfbm"), "sea-breeze-2": ("", "", "", "bPycpbg"), "sea-breeze-3": ("", "", "", "btb"),
    "cream": ("XSGB", "SSBS", "GSBX", "byc"), "white": ("RRGX", "SXSB", "BSGS", "bgb"), "deck-house": ("RMRB", "BSBS", "SBGX", "btyb"),
    "coconut-yard": ("HRHM", "BBHS", "HGBB", "cbmbt"), "blue-crab": ("MRRT", "BRSB", "GTBX", "fbt"), "yardkiosk": ("RM", "BC", "BT", "b"),
    "palm-line": ("RRMM", "SBXB", "BGSB", "bmb"), "round-bar": ("RB", "SB", "SG", ("b", "t", "b", "g", "b", "m", "b")), "golden-hour": ("XRSB", "SSBS", "BSGS", "bgbyt"),
    "beach-bar": ("RMTM", "BBRB", "SXHB", "tbcby"), "greenhut": ("HHRM", "HBSB", "BGBH", "bcy"), "mamas-place": ("MHMT", "BBHB", "BXHC", "fb"),
    "zinc": ("RRRR", "RBRC", "CGCB", "bPb"), "the-canoe": ("RMHR", "BSBX", "SBSG", "bftb"), "high-tide": ("TMRR", "XSBG", "SBTX", "bmyb"),
    "pavilion": ("XSGS", "SBSX", "GSBS", "bgPb"), "strip-top": ("RRMM", "BRBC", "CBCR", "bt"), "last-stop": ("RRHR", "BBSB", "HBBG", "by"),
    "labadi-poolbar": ("MTXG", "SSXS", "GSBT", "cbPgbm"), "the-lookout": ("RMXR", "SBSS", "BGXS", "bybtg"), "pink": ("MHTM", "XSXB", "GHSB", "bmg"),
    "cream-corner": ("HHMT", "SBGX", "BHXG", "bcy"), "purple": ("XRSC", "SSCS", "SBSG", "bgy"), "blue-round": ("MTHM", "XBRB", "GHTX", "bm"),
    "salt-air": ("TMRM", "HBSR", "GTXB", "btb"), "west2": ("RRMH", "BBSB", "HGBX", "bfy"), "net-loft": ("RBRR", "BSBR", "BGSB", "tbyb"),
    "bamboo-hut": ("HMHR", "BBBH", "SHGB", "bct"), "anchor-house": ("RRXR", "SSBS", "BSGR", "btpbgf"), "the-yard": ("RCRM", "BRSB", "CBGX", "tbmby"),
    "moonrise": ("XSSX", "SBSS", "GSSB", "bgPbytPbg"), "bigkiosk": ("MRMT", "BRBS", "HBGC", "bmy"), "tan7": ("RRBR", "BBSB", "XRGB", "fbt"),
    "night-heron": ("RRRR", "RRBR", "SRBR", "tbby"), "seagrape": ("HMHT", "HBHS", "GHBT", "cbmbyt"), "hut8": ("BRBM", "BBHB", "HBSB", "byt"),
    "green-turtle": ("HHTM", "XSBH", "GTHB", "bcm"), "red-roof": ("MMRR", "BMSB", "CGBM", "fbmb"),
    "laboma-poolbar": ("", "", "", "cbPmpb"), "laboma-poolbar-2": ("", "", "", "bPfby"),
    "kiosk-1": ("MMRR", "CBBC", "BRMB", "bt"), "kiosk-2": ("MTTM", "RRCC", "TBMC", "bm"), "kiosk-3": ("RRBB", "BSRB", "BHSB", "by"), "kiosk-4": ("HTHM", "CMCH", "HBTC", "bg"),
    "the-lattice": ("XSSR", "SSXS", "SGBS", "bPsb"), "cold-water": ("", "", "", "mbtb"), "tilt2": ("HRHM", "BSHB", "HGBH", "by"),
    "palm-court": ("MXTG", "SBSX", "BGHS", "bcg"), "tan13": ("RRRM", "RBBR", "GBCB", "tbPb"), "clubnorth": ("RRCR", "SRSB", "GSBR", "bPbypbg"),
    "clubeast": ("MTMR", "XBSB", "HGTB", "bcmb"), "clubwest": ("XGSX", "SSBS", "SBGS", "bgPb"), "clubhall": ("CXCR", "SSXS", "SGSB", "bgbtby"),
}
# (its shelves are boxes: a post in the middle of each bay)
BOXED = {"yardkiosk", "strip-top", "kiosk-1", "kiosk-2", "kiosk-3", "kiosk-4"}
# (strips of bitters sachets hung from the shelf, as the cheap spots do)
STRIPS = {"zinc", "strip-top", "last-stop", "mamas-place", "yardkiosk", "kiosk-1", "kiosk-3", "hut8", "tan7", "tan13", "blue-crab", "net-loft", "bamboo-hut", "coconut-yard", "greenhut", "west2"}
# the bars whose shelves are fridges: in each unit what is written over it, in the order the signs go along the model
# (blender/lib/bar_styles.py heads): c Chale, k kola, w Belvik
FRIDGES = {"sea-breeze": "cw", "sea-breeze-2": "ckw", "sea-breeze-3": "kc", "laboma-poolbar": "wck", "laboma-poolbar-2": "wck", "cold-water": "wk"}
# (a unit's boards from below, one of the drinks session's fridge rows at each of its two doors; the next unit of the same
# sign has the other set. big-water is 0.31 high: on the two lower boards alone)
COLD = {
    "c": ((("lager", "lager"), ("lager", "beers"), ("beers", "lager")), (("lager", "beers"), ("beers", "lager"), ("lager", "lager"))),
    "k": ((("plastic", "minerals"), ("minerals", "cans"), ("cans", "minerals")), (("minerals", "plastic"), ("plastic", "minerals"), ("minerals", "cans"))),
    "w": ((("big-water", "water"), ("water", "home"), ("water", "water")), (("water", "big-water"), ("home", "water"), ("water", "water"))),
}
# the low chillers under two bars' shelves (blender/lib/bar_parts.py base() "fridges"): their boards, and what is in each unit
LOW_BOARDS = (0.16, 0.55)
LOW = {
    "night-heron": ((("lager", "lager"), ("beers", "lager")), (("beers", "lager"), ("lager", "cans")), (("lager", "beers"), ("lager", "beers")), (("minerals", "water"), ("cans", "minerals"))),
    "the-lattice": ((("water", "minerals"), ("home", "cans")), (("lager", "beers"), ("beers", "lager")), (("minerals", "home"), ("cans", "water"))),
}
# (how wide each group on a counter is, and what is in it: its kind, how far along from its middle, how far from the
# counter's middle toward the barman)
GROUP = {
    "b": (1.42, [("bar-counter", 0.03, 0.0)]), "f": (1.25, [("bar-counter-food", 0.04, 0.0)]), "c": (1.25, [("bar-counter-cold", -0.05, 0.0)]),
    "t": (0.98, [("drinks-tub-beer", -0.25, 0.0), ("drinks-display", 0.28, 0.08)]),
    "m": (0.95, [("drinks-tub-soft", -0.24, 0.0), ("drinks-cups", 0.13, 0.1), ("drinks-straws", 0.3, 0.1), ("drinks-served-soft", 0.3, -0.12)]),
    "y": (0.95, [("drinks-tray", -0.27, -0.03), ("drinks-sachets", 0.02, 0.12), ("drinks-cups", 0.26, 0.1), ("drinks-served-cups", 0.27, -0.14)]),
    "g": (0.98, [("drinks-glasses-half", -0.245, 0.14), ("drinks-served-mixed", -0.225, -0.12), ("drinks-bitters-half", 0.245, 0.14), ("drinks-ice-bucket", 0.24, -0.12)]),
    "s": (0.5, [("drinks-glasses-half", 0.0, 0.14), ("drinks-ice-bucket", 0.0, -0.1)]), "p": (0.5, [("drinks-served-beer", 0.0, -0.14)]),
    # (a beer tap, clean mugs on their mat beside it, laid across the counter)
    "P": (0.66, [("drinks-served-beer", -0.135, -0.14), ("drinks-mugs-clean", 0.19, 0.0, 90)]),
}
# where in its group a beer tap stands
TAP = {"p": 0.0, "P": -0.135}


def look_of(b, q):
    """the name a bar's q-th counter goes by in RANGE (blender/lib/bar_styles.py LOOKS)"""
    site, _, name = b["id"].partition("-")
    if name == "round-bar":
        return name
    for k in (f"{site}-{name}-{q + 1}", f"{site}-{name}", f"{name}-{q + 1}", name) if q else (f"{site}-{name}", name):
        if k in RANGE:
            return k
    raise KeyError(b["id"])


def cold(shelf, units, boards, at):
    """chillers side by side, a row of bottles behind each of their doors on each board: `units(i)` what is in the i-th"""
    n = max(1, int(shelf["length"] / 1.06))                   # (blender/lib/bar_looks.py units)
    w = shelf["length"] / n
    for i in range(n):
        for z, doors in zip(boards, units(i)):
            for d, row in enumerate(doors):
                # (along the model is against the way `at` counts)
                at(f"fridge-{row}", shelf["length"] / 2 - w * (i + (d + 0.5) / 2), 0.0, z)


def stock(shelf, name, at):
    """a back shelf's boards, half a metre of one drink after another: `at` stands a kind so far along, out and up"""
    if name in FRIDGES:
        s = FRIDGES[name]
        return cold(shelf, lambda i: COLD[s[i % len(s)]][i // len(s) % 2], shelf["boards"], at)
    if name in LOW:
        cold(shelf, lambda i: LOW[name][i % len(LOW[name])], LOW_BOARDS, at)
    n = max(1, int(shelf["length"] / 1.06))                   # (its bays: blender/lib/bar_looks.py units)
    w = shelf["length"] / n
    for z, says in zip(shelf["boards"], RANGE[name]):
        for i in range(2 * n):
            c = -shelf["length"] / 2 + w * (i + 0.5) / 2
            row = f"drinks-{ROW[says[i % len(says)]]}"
            if w / 2 - 0.06 > 0.97:                           # (a bay with the room for a metre each side)
                at(row, c, 0.0, z)
                continue
            # (in a wide bay the two stand apart by what is left, cups or a box of sachets between them)
            side, spare = (-1 if i % 2 == 0 else 1), w / 2 - 0.045 - 0.48
            if name in BOXED or spare < 0.06:
                spare = 0.0
            if not spare and name not in BOXED and i % 2 == 0 and says[i % len(says)] == says[(i + 1) % len(says)] and w < 1.14:
                at(row, c + w / 4, 0.0, z)
                continue
            if not spare and i % 2 and name not in BOXED and says[(i - 1) % len(says)] == says[i % len(says)] and w < 1.14:
                continue
            at(row + "-half", c + side * spare * 0.45, 0.0, z)
        if name not in BOXED and w - 0.09 - 0.96 >= 0.26:
            for i in range(n):
                c = -shelf["length"] / 2 + w * (i + 0.5)
                if z == shelf["boards"][-1] and i % 2 == 0:
                    at("drinks-cups", c, 0.0, z)
                elif z == shelf["boards"][1] and i % 3 == 1:
                    at("drinks-sachets", c, -0.03, z)
    if name in STRIPS:
        for s in (-1, 1) if shelf["length"] > 3 else (1,):
            at("drinks-sachets-hung", s * (shelf["length"] / 2 - 0.26), -0.155, shelf["boards"][-1] - 0.045 - 0.475)


def bars(kinds):
    """what the bars are stocked and furnished with, as blocks() with the floor's height after: along each counter its
    goods, the barman at the first; bottles on its shelf; the kitchen's stove and fridge; tables on the free floor; and
    in the bars with the most room, loudspeakers and dancers (one Labadi has three of, Laboma two: MUSIC, which the
    music's own list is written from, public/data/v1/sound/bars.json)"""
    if not BARS.exists():
        return [], []
    out, music, signs, taps = [], [], {}, {}
    todo = json.loads(BARS.read_text())["bars"]
    size = lambda r: (math.dist(r[0], r[1]), math.dist(r[1], r[2]))
    room = lambda b: max([w * d for f in b["floors"] if f["roofed"] for r in f["free"] for w, d in [size(r)] if min(w, d) >= 3.2] or [0])
    loud = set()
    for site, n in (("labadi", 3), ("laboma", 2)):
        loud |= {id(b) for b in sorted((b for b in todo if b["site"] == site), key=room, reverse=True)[:n] if room(b)}

    def put(kind, x, y, z, h, cols=(), aside=True):
        # (the editor knows one of the city's by its place on the map: one above another stands half a metre aside; the rows
        # on a shelf's boards are known by their kind too)
        while aside and any(math.hypot(o[1] - x, o[2] - y) < 0.45 for o in out[-80:]):
            x, y = x + 0.5 * math.cos(h), y - 0.5 * math.sin(h)
        out.append((kinds[kind], x, y, h % (2 * math.pi), [rgb(c) for c in (*cols, None, None, None)[:3]], 0, z))

    def tables(r, z, colour, woods, rnd, some=1.0):
        """tables on the free rectangle `r` of a floor, in rows: for four where one goes in, else for two; `some` of them, one at least"""
        r0, u, v = np.array(r[0]), np.subtract(r[1], r[0]), np.subtract(r[3], r[0])
        w, d = float(np.hypot(*u)), float(np.hypot(*v))
        u, v = u / w, v / d
        # (a table with four chairs is 1.3 by 2.3 m, one for two 0.7 by 2.1; half a metre to walk between)
        aw, ad, au, av = (w, d, u, v) if d < w else (d, w, v, u)
        for kind, kw, kd in (("four", 1.3, 2.3), ("two", 0.75, 2.1)):
            nx, ny = int((aw + 0.55) / (kw + 0.55)), int((ad + 0.35) / (kd + 0.35))
            if nx and ny:
                break
        else:
            # (too shallow for a table's own depth: turned along it)
            au, av, aw, ad = av, au, ad, aw
            kind, kw, kd = "two", 0.75, 2.1
            nx, ny = int((aw + 0.55) / (kw + 0.55)), int((ad + 0.35) / (kd + 0.35))
            if not (nx and ny):
                return
        always = rnd.randrange(nx * ny) if some < 1.0 else 0
        for i in range(nx):
            for j in range(ny):
                if some < 1.0 and rnd.random() >= some and i * ny + j != always:
                    continue
                p = r0 + au * (i + 0.5) / nx * aw + av * (j + 0.5) / ny * ad
                put(("bar-table-food" if rnd.random() < 0.4 else "bar-table") if kind == "four" else "bar-table-two", p[0], p[1], z, math.atan2(av[0], av[1]) + rnd.uniform(-0.04, 0.04), [colour if kind == "four" else rnd.choice(woods)])
    for b in todo:
        rnd = random.Random(b["id"])                          # (its own: a change to one bar deals nothing anew in the others)
        colour, woods = SEATS.get(b["id"]) or SEATS[b["id"].partition("-")[2]]
        for q, c in enumerate(b["counters"]):
            h = math.radians(c["heading"])
            # (its front's way is (sin h, cos h); along it (cos h, -sin h))
            ax, ay = math.cos(h), -math.sin(h)
            name = look_of(b, q)

            def at(kind, along, deep, up, o=c, h=h, ax=ax, ay=ay):
                # (`deep` toward the wall: away from the way its front looks; `h` the way the thing itself looks)
                put(kind, o["x"] + ax * along + ay * deep, o["y"] + ay * along - ax * deep, o["z"] + up, h, aside=False)
            says = RANGE[name][3]
            says = says[q % len(says)] if isinstance(says, tuple) else says
            wide = [GROUP[g][0] for g in says]
            gap = (c["length"] - 0.06 - sum(wide)) / (len(wide) + 1)
            if gap < 0:
                raise SystemExit(f"{b['id']}: {sum(wide):.2f} m of goods on a counter of {c['length']}")
            t = -c["length"] / 2 + 0.03
            for g, w in zip(says, wide):
                t += gap
                if g in TAP:
                    if not c.get("taps"):
                        raise SystemExit(f"{b['id']}: a beer tap's place on a counter without taps (blender/lib/bar_styles.py LOOKS)")
                    taps.setdefault(b["id"], []).append([q, round(t + w / 2 + TAP[g], 3)])
                for kind, along, deep, *turn in GROUP[g][1]:
                    at(kind, t + w / 2 + along, deep, 0.0 if kind.startswith("bar-") else c["top"], h=h + math.radians(turn[0] if turn else 0))
                    if kind == "bar-counter":
                        signs.setdefault(b["id"], []).append([q, round(t + w / 2 + along, 3)])
                t += w
            for along in c.get("racks", {}).get("at", ()):        # wine glasses hung over it (blender/lib/bar_styles.py racks)
                at("drinks-rack", along, c["racks"]["deep"], c["racks"]["z"])
            if c["shelf"]:
                stock(c["shelf"], name, lambda kind, along, deep, up, o=c["shelf"], at=at: at(kind, along, deep, up, o))
        if b["kitchen"] and b["counters"]:
            # (along the wall farthest from the counter, its cook before it)
            c, k = b["counters"][0], np.array(b["kitchen"])
            h = math.radians(c["heading"])
            f, a = np.array([math.sin(h), math.cos(h)]), np.array([math.cos(h), -math.sin(h)])
            along, deep = k @ a, k @ f
            if np.ptp(along) >= 3.6 and np.ptp(deep) >= 1.7:
                p = a * (along.min() + along.max()) / 2 + f * (deep.min() + 0.5)
                # (in a kitchen with the room, a table to cut and season at on one side of the stove, the stores on the
                # other; with less one of the two, the stove moved along: a stand reaches 1.4 m each side, the stove 1.5)
                w_ = np.ptp(along)
                if w_ >= 8.9:
                    row = [("bar-kitchen", 0.0), ("bar-prep", -min(3.4, w_ / 2 - 1.5)), ("bar-stores", min(3.4, w_ / 2 - 1.5))]
                elif w_ >= 6.1:
                    row = [("bar-kitchen", -1.45), (rnd.choice(("bar-prep", "bar-stores")), 1.5)]
                else:
                    row = [("bar-kitchen", 0.0)]
                for kind, at in row:
                    q = p + a * at
                    put(kind, q[0], q[1], c["z"], h)
        best = max((r for f in b["floors"] if f["roofed"] for r in f["free"] if min(size(r)) >= 3.2), key=lambda r: size(r)[0] * size(r)[1], default=None) if id(b) in loud else None
        for f in b["floors"]:
            for r in f["free"]:
                r0, u, v = np.array(r[0]), np.subtract(r[1], r[0]), np.subtract(r[3], r[0])
                w, d = float(np.hypot(*u)), float(np.hypot(*v))
                u, v = u / w, v / d
                if r is best:
                    # (against the side farthest from the sea, facing it; where that is the middle of the floor, tables
                    # behind it, against the end farther from the counter)
                    face = np.array([math.sin(math.radians(b["counters"][0]["heading"])), math.cos(math.radians(b["counters"][0]["heading"]))]) if b["counters"] else -v
                    e = max(((u, w, d), (-u, w, d), (v, d, w), (-v, d, w)), key=lambda q: q[0] @ face)
                    mid = r0 + u * w / 2 + v * d / 2
                    if any(inside(mid - e[0] * (e[1] / 2 + t), o) for o in f["free"] if o is not r for t in (1.0, 2.0, 3.0)):
                        c0 = np.array([b["counters"][0]["x"], b["counters"][0]["y"]])
                        e = max((q for q in ((u, w, d), (-u, w, d), (v, d, w), (-v, d, w)) if abs(q[0] @ e[0]) < 0.5), key=lambda q: q[0] @ (c0 - mid))
                    p = r0 + u * w / 2 + v * d / 2 - e[0] * (e[1] / 2 - 0.35)
                    put("bar-music", p[0], p[1], f["z"], math.atan2(e[0][0], e[0][1]))
                    music.append({"id": b["id"], "name": b["name"], "x": round(float(p[0]), 2), "y": round(float(p[1]), 2), "z": round(f["z"] + 1.0, 2)})
                    # (small tables round the dance floor, which is 4.8 m along the wall and as much out from it; none by
                    # the wall behind the loudspeakers' sound, nor where one is left alone in the middle)
                    su = np.array([-e[0][1], e[0][0]])                     # along the wall the loudspeakers stand at
                    away, half = e[1], e[2] / 2
                    deep = max(1, int((half - 2.1) / 2.65)) if half - 2.4 > 1.15 else 0          # how many deep at each side
                    n = int((away - 0.5) / 1.75)
                    for t in ((a, c, i) for a in (-1, 1) for c in range(deep) for i in range(n)):
                        q = p + su * t[0] * (half - 1.1 - 2.65 * t[1]) + e[0] * (0.55 + (t[2] + 0.5) * (away - 0.75) / n)
                        put("bar-table-two", q[0], q[1], f["z"], math.atan2(su[0], su[1]) + rnd.uniform(-0.05, 0.05), [rnd.choice(woods)])
                    if away - 4.9 > 1.0:
                        span = 2 * (half - 2.65 * deep)
                        n = int(span / 2.6)
                        for i in range(n):
                            q = p + su * ((i + 0.5) / n - 0.5) * span + e[0] * (away - 0.95)
                            put("bar-table-two", q[0], q[1], f["z"], math.atan2(su[0], su[1]) + rnd.uniform(-0.05, 0.05), [rnd.choice(woods)])
                    continue
                tables(r, f["z"], colour, woods, rnd)
        # its open terrace by the water: tables and benches in rows (Laboma's pool terrace, all pale yellow: Kobina's tenth
        # picture), or loungers, their feet to the pool
        for d in b.get("decks", []):
            pools = [shapely.Polygon(p) for p in d["pools"]]
            for r in d["free"]:
                r0, u, v = np.array(r[0]), np.subtract(r[1], r[0]), np.subtract(r[3], r[0])
                w, l = float(np.hypot(*u)), float(np.hypot(*v))
                u, v = u / w, v / l
                aw, ad, au, av = (w, l, u, v) if l < w else (l, w, v, u)              # (the longer way, the shorter one)
                if d["what"] == "tables":
                    # (whichever way round more of them fit; close together by the pool's side, as on the picture, wider
                    # apart where there is the room)
                    gap = 0.25 if ad < 6 else 0.7
                    for kind, kw, kd in (("beach-seats-top", 1.45, 2.6), ("bar-table-two", 0.75, 2.1)):
                        nx, ny, aw, ad, au, av = max(((int((a + gap + 0.03) / (kw + gap)), int((e + gap + 0.03) / (kd + gap)), a, e, p, q) for a, e, p, q in ((aw, ad, au, av), (ad, aw, av, au))), key=lambda n: n[0] * n[1])
                        if nx * ny:
                            break
                    for i in range(nx):
                        for j in range(ny):
                            if rnd.random() < 0.95:
                                p = r0 + au * ((i + 0.5) / nx * aw + rnd.uniform(-0.07, 0.07)) + av * ((j + 0.5) / ny * ad + rnd.uniform(-0.05, 0.05))
                                put(kind, p[0], p[1], d["z"], math.atan2(av[0], av[1]) + rnd.uniform(-0.05, 0.05), [rnd.choice(DECK["tables"])])
                    continue
                # (a pair under a straw parasol where there is room for its shade, else one by one)
                pair = ad >= 2.3
                along, deep = (3.1, 2.9) if pair else (1.15 if ad >= 1.9 else 2.25, 2.0)          # (on a narrow strip head to foot)
                nx, ny = max(1, int((aw + 0.6) / along)), max(1, int((ad + 0.5) / deep))
                for i in range(nx):
                    for j in range(ny):
                        p = r0 + au * (i + 0.5) / nx * aw + av * (j + 0.5) / ny * ad
                        way = min((np.diff(shapely.shortest_line(shapely.Point(p), o).coords, axis=0)[0] for o in pools), key=lambda q: np.hypot(*q))
                        to = max((au, -au, av, -av) if ad >= 1.9 else (au, -au), key=lambda a: a @ way)
                        if rnd.random() < 0.9:
                            put("beach-loungers" if pair else "beach-lounger", p[0], p[1], d["z"], math.atan2(to[0], to[1]) + rnd.uniform(-0.05, 0.05), [rnd.choice(DECK[b["id"]])])
    # the open shelters between the bars: tables under them, in the colours of the bar nearest by
    seats = lambda b: SEATS.get(b["id"]) or SEATS[b["id"].partition("-")[2]]
    under = 0
    for hut in json.loads(BARS.read_text()).get("shelters", []):
        for f in hut["floors"]:
            mid = np.mean(f["outline"], 0)
            b = min((b for b in todo if b["site"] == hut["site"]), key=lambda b: shapely.Polygon(b["outline"]).distance(shapely.Point(mid)))
            rnd, n = random.Random(f"{mid[0]:.1f},{mid[1]:.1f}"), len(out)
            for r in f["free"]:
                if min(size(r)) >= 1.3:
                    tables(r, f["z"], *seats(b), rnd, 0.6)
            under += len(out) - n
    # (where the model puts each counter's own sign and its beer taps: blender/lib/bar_styles.py counter_signs)
    said = "{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in {"note": "written by pipeline/accra_pipeline/beach.py: each bar's places for a sign on its counters, [counter, metres along it from its middle], and for its beer taps", "taps": taps, **signs}.items()) + "\n}\n"
    if not SIGNS.exists() or SIGNS.read_text() != said:
        SIGNS.write_text(said)
        print("  the places of the signs or the taps on the counters changed: build the beaches again")
    # (for tools/look/beachcheck.py --stands: can one still walk between them?)
    ids = {v: k for k, v in kinds.items()}
    (ROOT / "pipeline/cache/barkit/stands.json").write_text(json.dumps([[ids[o[0]], round(o[1], 3), round(o[2], 3), round(o[6], 3), round(o[3], 4)] for o in out]))
    print(f"  the bars: {len(out)} stands in {len(todo)} bars ({under} under the shelters between them), music at {', '.join(m['id'] for m in music)}")
    return out, music


# how far apart the bulbs one light shines for may hang from their middle (m)
MERGE = 5.0


def inside(p, ring) -> bool:
    """is a point in a convex ring"""
    s = [(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) for a, b in zip(ring, ring[1:] + ring[:1])]
    return min(s) > 0 or max(s) < 0


PALE = 0.42                                                  # a top that throws back more of the light than this gets less of it


def along(p, c):
    """a point in the counter c's own plan (blender/sites/beach-bars.json): along it and out from it, m"""
    h = math.radians(c["heading"])
    e = (p[0] - c["x"], p[1] - c["y"])
    return e[0] * math.cos(h) - e[1] * math.sin(h), e[0] * math.sin(h) + e[1] * math.cos(h)


def beside(p, c):
    """how far in plan p is from the counter c, m"""
    u, v = along(p, c)
    return math.hypot(max(0.0, abs(u) - c["length"] / 2), v)


def write_lamps():
    """the bars' bulbs as real lights, landmarks/<site>-beach.lights.json ([x east, y north, z, reach m, candela, the
    source's radius m]; the bulbs themselves are the buildings'): strings of bulbs hang closer than a light's worth, so of
    those round one middle one shines for all, as wide a source as they are spread: a wall or a head right by it is not
    burnt white (src/render/lights/bars.ts). And landmarks/pools.json, where they and the floods light the ground, [x, y,
    radius m, how bright 0..1, kelvin, how far out it is at its full 0..1], for the city's painted night light (src/gen/nightPainter.ts): the beach at night
    past the real lights' reach, and all of it on Low, which has none. A bulb under an upper floor says how far above it
    that floor stops its light: a lamp of the game's throws no shadow"""
    pools = []
    for site in ("labadi", "laboma"):
        out = []
        for b in json.loads(BARS.read_text())["bars"] if BARS.exists() else []:
            if b["site"] == site:
                # (each light lit costs every pixel it reaches: 8.5 m of reach every 4.5 m had five on a floor's every
                # pixel, 4.5 ms of a night frame on High; at the middle of its bulbs one of 6.4 m does)
                kept, kitchens = [], []
                floor = b["counters"][0]["z"] if b["counters"] else 0.0
                # (upstairs a row of bulbs shines for itself, the ones over the tables and the string under the eaves: one
                # light between the two stood 5 m from the wall and left it black)
                up = min((q["z"] for q in b["floors"] if q["what"] == "upstairs"), default=math.inf)
                row = lambda p, q: p[2] < up or abs(along(p, b["counters"][0])[1] - along(q, b["counters"][0])[1]) < 1.6
                for l in b["lamps"]:
                    if b.get("kitchen") and l[2] - floor < 2.6 and inside(l, b["kitchen"]):      # (the kitchen's own: its walls keep it in)
                        kitchens.append(l)
                        continue
                    c = min((k for k in kept if abs(k[0][2] - l[2]) < 1.2 and row(l, k[0])), key=lambda k: math.dist(k[0][:2], l[:2]), default=None)
                    if c and math.dist(c[0][:2], l[:2]) < MERGE:
                        c[1].append(l)
                        c[0] = [sum(q[i] for q in c[1]) / len(c[1]) for i in range(3)]
                    else:
                        kept.append([list(l), [l]])
                # (a white marble top under them burnt out: over a pale counter hang weaker bulbs)
                dim = lambda at: min([min(1.0, PALE / c["pale"]) for c in b["counters"] if beside(at, c) < 1.4 and at[2] - c["z"] < 3.0], default=1.0)
                over = lambda at: [None, 0, 0, round(min(z) - 0.06 - at[2], 2)] if (z := [q["z"] for q in b["floors"] if q["z"] > at[2] + 0.1 and inside(at, q["outline"])]) else []
                out += [[*(round(v, 2) for v in at), 6.4, round(120 * min(len(of), 4) ** 0.6 * dim(at)), 0.8 if len(of) > 1 else 0.4, *over(at)] for at, of in kept]
                out += [[*(round(v, 2) for v in l), 5.0, 130, 0.4, *over(l)] for l in kitchens]
                # (the lamps in its pools: from under the water they light who and what stands round it, blue-white)
                for d in b.get("decks", []):
                    for p in np.array(d["pools"]):
                        u, v = p[1] - p[0], p[3] - p[0]
                        u, v = (u, v) if np.hypot(*u) >= np.hypot(*v) else (v, u)
                        n = max(1, round(np.hypot(*u) / 7))
                        out += [[*(round(float(t), 2) for t in p[0] + u * (i + 0.5) / n + v / 2), round(d["z"] - 0.5, 2), 7.5, 70, 1.4, None, 0, 9500] for i in range(n)]
                # (the swan necks over its name board: each lights the board under it and no more)
                out += [[*(round(v, 2) for v in l), 2.4, 44, 0.2] for l in b.get("signs", [])]
                # (the floods on it, a pair as one light: a cone over the sand and the seats before it, cooler than the
                # bulbs; the way it faces, the degrees it looks down (blender/lib/bar_looks.py FLOOD_TILT) and its kelvin)
                out += [[*(round(v, 2) for v in l[:3]), 46.0, 3600, 0.3, l[3], 30, 4800] for l in b.get("floods", [])]
                if kept:
                    at = [sum(k[0][i] for k in kept) / len(kept) for i in (0, 1)]
                    far = max(math.dist(k[0][:2], at) for k in kept)
                    pools.append([round(at[0], 1), round(at[1], 1), round(far + 7.0, 1), 1.0, 3300, round(far / (far + 7.0), 2)])
                for l in b.get("floods", []):
                    h = math.radians(l[3])
                    pools.append([round(l[0] + 15.0 * math.sin(h), 1), round(l[1] + 15.0 * math.cos(h), 1), 17.0, 0.6, 4800, 0.2])
        # (the open shelters between the bars, no bar's own: the bulbs under each roof as one light, or one to every MERGE of them)
        for hut in json.loads(BARS.read_text()).get("shelters", []) if BARS.exists() else []:
            if hut["site"] == site:
                kept = []
                for l in hut["lamps"]:
                    c = min(kept, key=lambda k: math.dist(k[0][:2], l[:2]), default=None)
                    if c and math.dist(c[0][:2], l[:2]) < MERGE:
                        c[1].append(l)
                        c[0] = [sum(q[i] for q in c[1]) / len(c[1]) for i in range(3)]
                    else:
                        kept.append([list(l), [l]])
                out += [[*(round(v, 2) for v in at), 6.4, round(120 * min(len(of), 4) ** 0.6), 0.8 if len(of) > 1 else 0.4] for at, of in kept]
                pools += [[round(at[0], 1), round(at[1], 1), 6.5, 0.8, 3300, 0.2] for at, _ in kept]
        (DATA / f"landmarks/{site}-beach.lights.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
        print(f"  {site}: {len(out)} lights")
    (DATA / "landmarks/pools.json").write_text(json.dumps(pools, separators=(",", ":")) + "\n")
    print(f"  {len(pools)} pools of light on the ground")


SHADE = 1.6                                                  # m, a cell of write_shade()


def write_shade():
    """where one stands under a bar's roof, for the eye to get used to it (src/render/eye.ts): landmarks/<site>-beach.shade.bin,
    six floats (x0, y0, the cell's side, w, h, the lowest roof m), then a byte a cell how far in it is (255 from 2 m in from
    the edge of the roofed floor, 0 outside), then a byte a cell the height of what is overhead (dm over the lowest)"""
    from matplotlib.path import Path as Poly
    for site in ("labadi", "laboma"):
        fs = [(np.array(f["outline"]), f["z"]) for b in json.loads(BARS.read_text())["bars"] if b["site"] == site for f in b["floors"] if f["roofed"]]
        lo, hi = np.min([o.min(0) for o, _ in fs], 0) - 2, np.max([o.max(0) for o, _ in fs], 0) + 2
        w, h = (int(v) for v in np.ceil((hi - lo) / SHADE))
        X, Y = np.meshgrid(lo[0] + (np.arange(w) + 0.5) * SHADE, lo[1] + (np.arange(h) + 0.5) * SHADE)
        P = np.c_[X.ravel(), Y.ravel()]
        deep, top = np.zeros(len(P)), np.zeros(len(P))
        for o, z in fs:
            a, d = o, np.roll(o, -1, 0) - o
            t = np.clip(((P[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
            e = np.hypot(*np.moveaxis(P[:, None] - a - t[..., None] * d, 2, 0)).min(1)
            on = Poly(o).contains_points(P)
            deep = np.where(on, np.maximum(deep, np.clip(e / 2, 0, 1)), deep)
            top = np.where(on, np.maximum(top, z + 3.4), top)
        base = top[top > 0].min()
        out = np.array([lo[0], lo[1], SHADE, w, h, base], "<f4").tobytes() + np.round(deep * 255).astype("u1").tobytes() + np.clip(np.round((top - base) * 10), 0, 255).astype("u1").tobytes()
        (DATA / f"landmarks/{site}-beach.shade.bin").write_bytes(out)
        print(f"  {site}: shade {w} x {h} cells, {len(out) / 1000:.1f} kB")


def splice(b, kinds=None):
    """stands.bin with the beach's rows as they are here"""
    kinds = kinds or beach_kinds()
    new = [(*s, math.nan) for s in blocks(kinds, json.loads(KEEP.read_text()) if KEEP.exists() else {}, unfit())]
    new += bars(kinds)[0]
    n, nc = struct.unpack("<II", b[4:12])
    head = np.frombuffer(b, np.dtype([("x", "<i2"), ("y", "<i2"), ("first", "<u4")]), nc, 12)
    o = 12 + nc * 8
    col = lambda t, at: np.frombuffer(b, t, n, o + at * n)
    # (TRD2: a byte a kind, its top bit a raised footway; TRD3: two)
    w = {b"TRD2": 1, b"TRD3": 2}[b[:4]]
    qx, qy, kind, turn, worn, feet = col("<u2", 0), col("<u2", 2), col("u1" if w == 1 else "<u2", 4).astype(int), col("u1", 4 + w), col("u1", 5 + w), col("<u2", 6 + w)
    if w == 1:
        kind = kind & 127 | (kind >> 7) << 15
    each = np.diff(np.r_[head["first"], n])
    cx, cy = np.repeat(head["x"], each).astype(int), np.repeat(head["y"], each).astype(int)
    tail = o + (8 + w) * n
    ns = struct.unpack("<I", b[tail:tail + 4])[0]
    stations = b[tail:tail + 4 + ns * 12]
    # (those on a bar's floor are this file's, whatever they are)
    high_ = np.zeros(n, bool)
    p_ = tail + 4 + ns * 12
    if b[p_:p_ + 4] == b"LOOK":
        p_ += 8 + 16 * struct.unpack("<I", b[p_ + 4:p_ + 8])[0]
    if b[p_:p_ + 4] == b"HIGH":
        high_[[struct.unpack("<I", b[p_ + 8 + 8 * i:p_ + 12 + 8 * i])[0] for i in range(struct.unpack("<I", b[p_ + 4:p_ + 8])[0])]] = True
    old = ~np.isin(kind & 0x7fff, [i for k, i in kinds.items() if not k.startswith("drinks-")]) & ~high_
    x, y = np.array([s[1] for s in new]), np.array([s[2] for s in new])
    nx, ny = np.floor(x / CELL).astype(int), np.floor(y / CELL).astype(int)
    q = lambda v, c: np.minimum(np.round((v - c * CELL) * 128), 65535).astype(int)
    join = lambda a, v: np.r_[a[old].astype(int), np.asarray(v, int)]
    rnd = random.Random(5)
    qx, qy, kind, feet, cx, cy = join(qx, q(x, nx)), join(qy, q(y, ny)), join(kind, [s[0] for s in new]), join(feet, [s[5] for s in new]), join(cx, nx), join(cy, ny)
    turn = join(turn, [int(round(s[3] / (2 * math.pi) * 256)) % 256 for s in new])
    worn = join(worn, [12 | rnd.randrange(3, 11) << 4 for _ in new])
    look = np.r_[np.zeros((int(old.sum()), 3), int), np.array([s[4] for s in new], int).reshape(-1, 3)]
    high = np.r_[np.full(int(old.sum()), math.nan), np.array([s[6] for s in new], float)]
    order = np.lexsort((qx, cx, cy))
    cell = np.stack([cx, cy], 1)[order]
    first = np.flatnonzero(np.r_[True, (np.diff(cell, axis=0) != 0).any(1)])
    head = np.zeros(len(first), head.dtype)
    head["x"], head["y"], head["first"] = cell[first, 0], cell[first, 1], first
    look = look[order]
    at = np.flatnonzero(look.any(1))
    high = high[order]
    up = np.flatnonzero(np.isfinite(high))
    floors = b"HIGH" + struct.pack("<I", len(up)) + b"".join(struct.pack("<If", int(k), float(high[k])) for k in up)
    p = lambda v, t: v[order].astype(t).tobytes()
    return (b"TRD3" + struct.pack("<II", len(order), len(first)) + head.tobytes() + p(qx, "<u2") + p(qy, "<u2") + p(kind, "<u2") + p(turn, "u1") + p(worn, "u1") + p(feet, "<u2")
            + stations + b"LOOK" + struct.pack("<I", len(at)) + np.c_[at, look[at]].astype("<u4").tobytes() + floors)


# the sand no tree stands on: from the bars' fronts to the sea
SAND = [[at_labadi(*p) for p in ((40, 520), (60, 430), (310, 370), (420, 345), (600, 300), (700, 250), (960, 190), (1340, 90), (1560, 60), (1560, 620), (40, 860))],
        [at_laboma(*p) for p in ((-90, 360), (230, 330), (430, 400), (1200, 370), (1600, 300), (1600, 900), (-90, 1050))]]


def treeless():
    """where vegetation.py plants nothing: the sand, and what the beaches' buildings cover"""
    keep = ROOT / "blender/sites/beach-keep.json"
    polys = [p for k in ("labadi", "laboma") for p in json.loads(keep.read_text()).get(k, [])] if keep.exists() else []
    return [shapely.Polygon(p) for p in SAND + OPEN] + [shapely.Polygon(p).buffer(0).buffer(1.0) for p in polys if len(p) > 2]


# open ground behind Laboma, no tree on it: the car park as far as the wood's edge in the satellite picture (x 9819), and
# the yard over the tar road that picture 10 looks across
OPEN = [[(9727, -4950), (9723, -4931), (9757, -4906), (9768, -4908), (9790, -4904), (9818, -4912), (9816, -4990), (9816, -5012), (9770, -5012), (9768, -4950)],
        [(9716, -4927), (9698, -4913), (9700, -4886), (9716, -4860), (9742, -4850), (9762, -4860), (9766, -4886), (9756, -4903)]]


# the woods behind the two beaches, as the satellite and Kobina's drone pictures have them: a solid green canopy from the
# wall at the bars' backs on (Labadi), and at the two back corners of Laboma's lot. (corners in local metres)
WOODS = {
    "labadi": [(8891, -5213), (8896, -5233), (8914, -5233.5), (8931, -5231.6), (8945, -5230), (8964, -5226), (8984, -5223.8), (9011, -5221.6), (9033, -5216),
               (9051, -5212.6), (9068, -5206), (9066, -5150), (8996, -5138), (8900, -5146), (8884, -5180)],
    "laboma-east": [(9816, -4990), (9862, -4996), (9912, -5003), (9964, -4990), (9964, -4918), (9826, -4918)],
    "laboma-west": [(9536, -5002), (9577, -5001), (9616, -4990), (9627, -4938), (9536, -4938)],
}


# round the woods, and in the hotel's garden and the lots behind: the trees that show behind the bars from the sand and the
# sea. Kobina's pictures have them a dark green; the city's one tree in six of coloured leaves is dealt elsewhere
VIEW = [(8560, -5260, 9330, -4960), (9330, -5110, 10150, -4600)]


class Deal:
    """what the game makes of a tree by where it stands: its colour and kind (src/veg/dealt.ts vegDealCity, vegDeal), so that
    these are laid where they come out green, and of the kinds the coast has"""

    def __init__(self):
        import re
        from .vegetation import SPECIES
        src = (ROOT / "src/veg/eden.gen.ts").read_text()
        self.pools = json.loads(re.search(r"VEG_TREE_POOLS[^=]*= (\{.*?\});", src).group(1))
        self.metres = [[float(v) for v in m.split(",")] for m in re.findall(r"metres: \[([^\]]*)\]", src)]
        self.ids = re.findall(r"\{ id: '(\w+)', label:", src)
        self.names = list(SPECIES)

    @staticmethod
    def hash(x):
        x = int(x) & 0xffffffff
        x ^= x >> 16
        x = x * 0x7feb352d & 0xffffffff
        x ^= x >> 15
        x = x * 0x846ca68b & 0xffffffff
        return x ^ x >> 16

    @staticmethod
    def own(qx, qy, ci, cj):
        """a plant's own hash (src/gen/vegetation.ts vegPlantHash)"""
        m = 0xffffffff
        return Deal.hash(((qx + 1) * 73856093 & m) ^ ((qy + 1) * 19349663 & m) ^ ((ci * 4096 + cj + 1) * 83492791 & m))

    def at(self, x, y, sp, tone, h, hp):
        """(green, its kind's name): whether the tree is a plain green one, and what it is"""
        m, px, py = 0xffffffff, math.floor(x / 70), math.floor(y / 70)
        base, own = (px * 73856093 & m) ^ (py * 19349663 & m), (h >> 5 & 7) == 0
        uc = self.hash(h ^ 0x6a09e667) if own else self.hash(base ^ ((sp * 8 + 5) * 83492791 & m) ^ 0x2545f491)
        if uc / 2**32 < 0.16 or self.hash(h ^ 0x5be0cd19) / 2**32 < 0.15:      # (a coloured one, or one in flower)
            return False, ""
        u = (self.hash(h ^ 0x3c6ef372) if own else self.hash(base ^ ((sp * 8 + tone + 7) * 83492791 & m))) / 2**32
        pool = self.pools[self.names[sp]]["green"]
        fit = [(k, w) for k, _, w in pool if min(self.metres[k]) / 1.45 <= hp <= max(self.metres[k]) * 1.45] or [(k, w) for k, _, w in pool]
        t, run = u * sum(w for _, w in fit), 0
        for k, w in fit:
            run += w
            if t < run:
                break
        return self.ids[k] != "aspen", self.ids[k]                       # (an aspen's leaves are golden)


HEIGHT = [10.6, 16.2, 12.5, 7.6, 14.3, 1, 15, 17.3]                 # (src/veg/dealt.ts VEG_SPECIES_H)
HC = [0.86, 1.0, 1.14, 1.3]                                         # (src/veg/species.ts VEG_HT)


def spot(x, y):
    """a place as the packs keep it: its chunk, and where in it"""
    from .frame import CHUNK, DETAIL
    ci, cj = math.floor((x - DETAIL[0]) / CHUNK), math.floor((y - DETAIL[1]) / CHUNK)
    return ci, cj, min(4095, int((x - DETAIL[0] - ci * CHUNK) / CHUNK * 4096)), min(4095, int((y - DETAIL[1] - cj * CHUNK) / CHUNK * 4096))


def sized(sp, hp, hc):
    """the size step that makes a species' tree `hp` m tall"""
    from .vegetation import S0, SSTEP
    return max(0, min(31, round(math.log(max(hp / (HEIGHT[sp] * HC[hc]), S0) / S0) / math.log(SSTEP))))


def wood():
    """the woods' trees as the packs keep them [chunk i, j, x, y in 4096ths, a, b]: neem, Indian almond, broadleaf, mango and
    rain tree 9 to 15 m tall, close enough that their crowns meet, lower ones along the edges, coconut palms along Labadi's
    wall towards the marquee; none in the lagoons, on the courts or by a building"""
    from .vegetation import ELM, PALM, PARK, SMALL, STREET
    rnd, out, deal = random.Random(41), [], Deal()
    solid = shapely.STRtree([f.buffer(2.5) for f in footprints_near(WOODS)] + bare_near(WOODS))
    want = [("neem", 30), ("almond", 26), ("broadleaf", 18), ("mango", 14), ("raintree", 12)]
    kinds = collections.Counter()
    for name, ring in WOODS.items():
        area, step = shapely.Polygon(ring), 6.6
        x0, y0, x1, y1 = area.bounds
        for j in range(int((y1 - y0) / (step * 0.866)) + 1):
            for i in range(int((x1 - x0) / step) + 2):
                x, y = x0 + (i + 0.5 * (j % 2)) * step + rnd.uniform(-1.7, 1.7), y0 + j * step * 0.866 + rnd.uniform(-1.7, 1.7)
                u = [rnd.random() for _ in range(5)]
                p = shapely.Point(x, y)
                if not area.contains(p) or len(solid.query(p, predicate="intersects")):
                    continue
                edge = area.exterior.distance(p)
                ci, cj, qx, qy = spot(x, y)
                hc = 1 if u[4] < 0.25 else 2 if u[4] < 0.8 else 3
                wide = round((0.98 + 0.3 * u[1] - 0.8) / 0.0714)
                if name == "labadi" and x > 8985 and y < -5178 and edge < 14 and u[2] < 0.62:
                    out.append((ci, cj, qx, qy, PALM << 5 | sized(PALM, 10 + 5 * u[0], hc), 3 << 5 | hc << 3))
                    kinds["palm"] += 1
                    continue
                hp = (5.5 + 3 * u[0]) if edge < 2.5 else 9.4 + 5.6 * u[0]
                t, k0 = u[3] * 100, want[-1][0]
                for k, w in want:
                    t -= w
                    if t < 0:
                        k0 = k
                        break
                found = None
                for n in range(24):                                 # (a tenth of a metre along till it comes out green)
                    q = min(4095, qx + n)
                    h = deal.own(q, qy, ci, cj)
                    for sp, tone in ((s, t) for s in (STREET, PARK, SMALL, ELM) for t in (0, 1, 2)):
                        ok, kind = deal.at(x, y, sp, tone, h, hp)
                        if ok and (kind == k0 or (n > 8 and kind in dict(want))):
                            found = (ci, cj, q, qy, sp << 5 | sized(sp, hp, hc), max(0, min(7, wide)) << 5 | hc << 3 | tone)
                            kinds[kind] += 1
                            break
                    if found:
                        break
                if found:
                    out.append(found)
    print("  the woods:", len(out), "trees,", dict(kinds))
    return out


def bare_near(areas):
    """water, courts and pools (osm), and the roads with their sides: no tree of the woods stands there"""
    import pickle
    with open(ROOT / "pipeline/cache/stage/osm.pkl", "rb") as f:
        osm = pickle.load(f)
    box = shapely.box(*shapely.union_all([shapely.Polygon(r) for r in areas.values()]).bounds).buffer(30)
    got = [g.buffer(1.2) for _, t, g in osm["areas"] if (t.get("natural") == "water" or t.get("leisure") in ("pitch", "swimming_pool")) and box.intersects(g)]
    for r in osm["roads"]:
        line = next((c for c in r if isinstance(c, np.ndarray) and c.ndim == 2 and len(c) > 1), None)
        if line is not None and box.intersects(shapely.box(*line.min(0)[:2], *line.max(0)[:2])):
            got.append(shapely.LineString(line[:, :2]).buffer(4.5))
    return got


def footprints_near(areas):
    """the city's own buildings by those areas"""
    import pickle
    with open(ROOT / "pipeline/cache/stage/buildings_t.pkl", "rb") as f:
        rows = pickle.load(f)["buildings"]
    box = shapely.box(*shapely.union_all([shapely.Polygon(r) for r in areas.values()]).bounds).buffer(30)
    return [b["poly"] for b in rows if box.intersects(b["poly"])]


# the ground of the bars' lots, which the map calls commercial land and the pipeline so lays as concrete (ground.py): sand, as
# the satellite shows them, and trodden earth on the car parks and under the woods
LOTS = [("SAND", [(8770, -5300), (8875, -5300), (8875, -5228), (8770, -5228)]), ("EARTH", [(8790, -5228), (8875, -5228), (8875, -5180), (8790, -5180)]),
        # (Labadi's east end, the strip of bars between the road and the sand)
        ("SAND", [(9060, -5300), (9310, -5230), (9310, -5160), (9060, -5160)]), ("EARTH", [(9060, -5160), (9310, -5160), (9310, -5128), (9060, -5128)]),
        ("SAND", [(9530, -5115), (9990, -5115), (9990, -4992), (9530, -4992)]), ("EARTH", [(9590, -4992), (9990, -4992), (9990, -4962), (9850, -4920), (9590, -4920)]),
        # (the shore from La Palm to Laboma: the wet sand the land cover took for red earth)
        ("SHORE", [(8380, -5520), (9100, -5330), (9990, -5160), (9990, -5060), (9100, -5230), (8380, -5380)]),
        # (the foot of La Palm's sea wall: 45 m of beach before its line, and 14 m behind it, under the hotel's own lawn, so
        # that no concrete shows through at the foot: blender/landmarks/la_palm.py SEA)
        ("SAND", [(8290, -5432), (8311, -5438), (8328, -5452), (8365, -5439), (8441, -5404), (8479, -5390), (8545, -5377), (8637, -5343), (8660, -5330), (8727, -5315),
                  (8740, -5372), (8680, -5388), (8655, -5398), (8558, -5435), (8492, -5448), (8460, -5460), (8385, -5495), (8327, -5517), (8290, -5470)]),
        *[("EARTH", r) for r in WOODS.values()],
        # (trodden earth whatever the map calls it: no grass on a car park, nor in a building yard)
        *[("BARE", r) for r in OPEN]]


def floors(dry=False):
    """those lots' concrete cells made what they are, in the ground's classes: the stage's (what a later run packs) and the
    game's own; every other cell, and what others have edited in it, as it is"""
    import os
    from .fetch import CACHE
    from .frame import DETAIL
    from .ground import CONCRETE, EARTH, LATERITE, SAND as SANDY, WATER
    from .pack import DATA_VERSION, container, write
    src, gb = CACHE / "stage/ground.npz", DATA / "ground.bin"
    with np.load(src) as z:
        d = {k: z[k] for k in z.files}
    g, res, (x0, _, _, y1) = d["ground"], float(d["res"]), [float(v) for v in d["bounds"]]
    n = 0
    for kind, ring in LOTS:
        area = shapely.Polygon(ring)
        a, b, c, e = area.bounds
        jj, ii = np.mgrid[int((y1 - e) / res):int((y1 - b) / res) + 1, int((a - x0) / res):int((c - x0) / res) + 1]
        was = g[jj, ii] & 15
        hit = shapely.contains_xy(area, x0 + (ii + 0.5) * res, y1 - (jj + 0.5) * res) & (~np.isin(was, (EARTH, SANDY, WATER)) if kind == "BARE" else was == (LATERITE if kind == "SHORE" else CONCRETE))
        g[jj[hit], ii[hit]] = (g[jj[hit], ii[hit]] & 0xF0) | (EARTH if kind in ("EARTH", "BARE") else SANDY)
        n += int(hit.sum())
    print(f"  {n} cells of concrete and red earth on the beaches made sand and earth")
    if dry or not n:
        return
    from .grassclear import CLASS_NAMES
    d["ground"], stats = g, json.loads(str(d["stats"]))
    stats["classes"] = {CLASS_NAMES[c]: int(((g & 15) == c).sum()) for c in range(10)}
    d["stats"] = np.array(json.dumps(stats))
    tmp = src.with_name("ground.tmp.npz")
    np.savez_compressed(tmp, **d)
    os.replace(tmp, src)
    meta = {"kind": "ground", "version": DATA_VERSION, "rowOrder": "north-first", "classes": CLASS_NAMES,
            "grids": {"ground": {"bounds": DETAIL, "shape": list(g.shape), "res": res}}, "packing": "class in the low nibble, building coverage 0..15 in the high nibble"}
    tmp = gb.with_name("ground.bin.tmp")
    size = write(tmp, container(meta, {"ground": g.astype(np.uint8)}))
    os.replace(tmp, gb)
    man = DATA / "manifest.json"
    m = json.loads(man.read_text())
    if isinstance(m.get("bytes"), dict):
        m["bytes"]["ground"] = size
        tmp = man.with_name("manifest.json.tmp")
        tmp.write_text(json.dumps(m, ensure_ascii=False, indent=1))
        os.replace(tmp, man)


def fell(dry=False):
    """the plants on the sand and in the buildings' places out of the packs already baked (public/data/v1/veg), the woods behind
    the beaches in (their own ground cleared of trees first: run again, it changes nothing), and no others: a run of
    vegetation.py on a pack would space all its trees anew"""
    import gzip
    from .frame import CHUNK, DETAIL, PACK
    from .pack import container, write
    from .vegetation import PARK, S0, SHRUB, SMALL, SSTEP, STREET, morton
    area, woods, add, deal = treeless(), [shapely.Polygon(r) for r in WOODS.values()], wood(), Deal()
    tree, wtree = shapely.STRtree(area), shapely.STRtree(woods)
    box = shapely.union_all(area + woods + [shapely.box(*v) for v in VIEW]).bounds
    A = np.array(add, np.int64).reshape(-1, 6)
    bad = np.zeros(len(A), bool)
    bad[tree.query(shapely.points(DETAIL[0] + A[:, 0] * CHUNK + (A[:, 2] + 0.5) * CHUNK / 4096, DETAIL[1] + A[:, 1] * CHUNK + (A[:, 3] + 0.5) * CHUNK / 4096), predicate="intersects")[0]] = True
    A, per = A[~bad], round(PACK / CHUNK)
    types = {"u8": "u1", "uint8": "u1", "u16": "<u2", "uint16": "<u2"}
    gone, come, stats = 0, 0, json.loads((DATA / "veg/stats.json").read_text())
    for pi in range(int((box[0] - DETAIL[0]) // PACK), int((box[2] - DETAIL[0]) // PACK) + 1):
        for pj in range(int((box[1] - DETAIL[1]) // PACK), int((box[3] - DETAIL[1]) // PACK) + 1):
            f = DATA / f"veg/v_{pi}_{pj}.bin"
            if not f.exists():
                continue
            b = gzip.decompress(f.read_bytes())
            hl = int(np.frombuffer(b, "<u4", 1, 4)[0])
            meta = json.loads(b[8:8 + hl])
            base = (8 + hl + 7) // 8 * 8
            sec = {k: np.frombuffer(b, types[v["dtype"]], v["count"], base + v["offset"]).copy() for k, v in meta.pop("sections").items()}
            q, nc = meta["q"], meta["cells"]
            ci, cj = (np.concatenate([np.full(c[3], c[k]) for c in meta["chunks"]]).astype(np.int64) for k in (0, 1))
            qx, qy = sec["x_lo"].astype(int) | (sec["x_hi"].astype(int) & 15) << 8, sec["y_lo"].astype(int) | (sec["y_hi"].astype(int) & 15) << 8
            at = shapely.points(DETAIL[0] + ci * CHUNK + (qx + 0.5) * CHUNK / q, DETAIL[1] + cj * CHUNK + (qy + 0.5) * CHUNK / q)
            out = np.zeros(len(at), bool)
            out[tree.query(at, predicate="intersects")[0]] = True
            inw = np.zeros(len(at), bool)
            inw[wtree.query(at, predicate="intersects")[0]] = True
            out |= inw & ((sec["a"] >> 5) != SHRUB)
            # the woods' own in this pack, and the coloured trees in view made plain green ones of the same height
            N = A[(A[:, 0] // per == pi) & (A[:, 1] // per == pj)]
            turned = 0
            X, Y = shapely.get_x(at), shapely.get_y(at)
            seen = np.zeros(len(at), bool)
            for x0, y0, x1, y1 in VIEW:
                seen |= (X > x0) & (X < x1) & (Y > y0) & (Y < y1)
            for k in np.flatnonzero(seen & ~out & ((sec["a"] >> 5) < SHRUB)):
                sp, hc, tone = int(sec["a"][k] >> 5), int(sec["b"][k] >> 3 & 3), int(sec["b"][k] & 3)
                hp = HEIGHT[sp] * S0 * SSTEP ** int(sec["a"][k] & 31) * HC[hc]
                if tone > 1:                                        # (a lighter or yellow-green stand)
                    tone -= 2
                    sec["b"][k] = int(sec["b"][k]) & ~7 | tone
                    turned += 1
                if deal.at(X[k], Y[k], sp, tone, deal.own(int(qx[k]), int(qy[k]), int(ci[k]), int(cj[k])), hp)[0]:
                    continue
                for n in range(1, 40):
                    q2 = min(4095, int(qx[k]) + n // 2) if qx[k] < 4000 else int(qx[k]) - n // 2
                    h = deal.own(q2, int(qy[k]), int(ci[k]), int(cj[k]))
                    s2 = next((s for s in (sp, STREET, PARK, SMALL) if deal.at(X[k], Y[k], s, tone, h, hp)[0]), None)
                    if s2 is not None:
                        qx[k] = q2
                        sec["a"][k] = s2 << 5 | sized(s2, hp, hc)
                        sec["x_lo"][k], sec["x_hi"][k] = q2 & 255, (sec["x_hi"][k] & 0xf0) | q2 >> 8
                        turned += 1
                        break
            if not out.any() and not len(N) and not turned:
                continue
            nci, ncj, nqx, nqy = N[:, 0], N[:, 1], N[:, 2], N[:, 3]
            new = {"x_lo": nqx & 255, "x_hi": nqx >> 8, "y_lo": nqy & 255, "y_hi": nqy >> 8, "a": N[:, 4], "b": N[:, 5]}
            all_ = {k: np.concatenate([v[~out], new[k].astype(v.dtype)]) for k, v in sec.items() if k != "cells"}
            ci, cj = np.concatenate([ci[~out], nci]), np.concatenate([cj[~out], ncj])
            qx, qy = np.concatenate([qx[~out], nqx]).astype(np.uint16), np.concatenate([qy[~out], nqy]).astype(np.uint16)
            cell = (qy // (q // nc)).astype(np.int64) * nc + (qx // (q // nc))
            o = np.argsort(((cj * 4096 + ci) * 16 + cell) * (1 << 24) + morton(qx, qy).astype(np.int64), kind="stable")
            ci, cj, cell = ci[o], cj[o], cell[o]
            ck = cj * 4096 + ci
            at0 = np.flatnonzero(np.r_[True, ck[1:] != ck[:-1]])
            ends = np.r_[at0[1:], len(ck)]
            chunks = [[int(ci[u]), int(cj[u]), int(u), int(v - u)] for u, v in zip(at0, ends)]
            meta["chunks"] = chunks
            cells = np.concatenate([np.bincount(cell[u:v], minlength=nc * nc).astype(np.uint16) for u, v in zip(at0, ends)])
            sec = {k: cells if k == "cells" else all_[k][o] for k in sec}
            gone += int(out.sum())
            come += len(N)
            print(f"  {f.name}: {int(out.sum())} of {len(out):,} plants out, {len(N)} in, {turned} coloured trees turned green")
            if not dry:
                size = write(f, container(meta, sec))
                for p in stats["packs"]:
                    if (p["i"], p["j"]) == (pi, pj):
                        p.update(bytes=size, plants=len(sec["a"]), species=np.bincount(sec["a"] >> 5, minlength=7).tolist())
                now = {(c[0], c[1]): c[3] for c in chunks}
                stats["chunks"] = [[i, j, now.get((i, j), n)] for i, j, n in stats["chunks"]]
    if (gone or come) and not dry:
        stats.update(plants=sum(p["plants"] for p in stats["packs"]), bytes=sum(p["bytes"] for p in stats["packs"]), bySpecies=np.sum([p["species"] for p in stats["packs"]], axis=0).tolist())
        (DATA / "veg/stats.json").write_text(json.dumps(stats, separators=(",", ":")))
        idx = json.loads((DATA / "veg/index.json").read_text())
        (DATA / "veg/index.json").write_text(json.dumps({**idx, "plants": stats["plants"], "bytes": stats["bytes"]}, separators=(",", ":")))
    print(f"  {gone} plants taken off the beaches, {come} in the woods behind them")


def people(b, stands, high):
    """traffic.bin (unpacked) with these beaches' wander points (kind 1: people in the beach's clothes who stand a while and
    walk on to a point linked to theirs) laid along the water: ankle deep, on the wet sand and above it, close together
    before the umbrellas and far apart beyond them. The points it had there go"""
    counts = list(struct.unpack("<11I", b[8:52]))
    nw, nl = counts[9], counts[10]
    # (after the links comes the activity map, then the junctions' section: the map's own size says where it starts)
    end = b.rindex(b"JNCT")
    at = next((end - 16 - 2 * w * h for w, h in ((160, 100), (290, 170)) if struct.unpack("<HH", b[end - 16 - 2 * w * h:][:4]) == (w, h)), None)
    if at is None:
        raise SystemExit("traffic.bin: no activity map found before its junctions")
    l0 = at - nl * 8
    w0 = l0 - nw * 12
    W = np.frombuffer(b, np.dtype([("x", "<i4"), ("y", "<i4"), ("k", "u1"), ("o", "u1", 3)]), nw, w0)
    L = np.frombuffer(b, "<u4", nl * 2, l0).reshape(-1, 2).astype(np.int64)
    assert L.max() < nw and W["k"].max() <= 4
    rnd, pts, links = random.Random(8), [], []
    taken = shapely.STRtree([shapely.Point(s[1], s[2]).buffer(1.9) for s in stands])
    gone = np.zeros(nw, bool)
    for x0, x1, busy, lo, hi in ((8650.0, 9310.0, (8740.0, 9110.0), -5450, -5085), (9450.0, 9950.0, (9560.0, 9800.0), -5220, -4965)):
        area = shapely.box(x0 - 20, lo, x1 + 20, hi)
        gone |= (W["k"] == 1) & shapely.contains_xy(area, W["x"] / 10, W["y"] / 10)
        # (a line a height: from the sea up, the first place as high)
        rows = {}
        for r, h in enumerate((0.02, 0.28, 0.5, 0.78)):
            x, last = x0, None
            while x < x1:
                y = lo
                while y < hi and high(x, y) < h:
                    y += 0.5
                inside = busy[0] < x < busy[1]
                step = (3.4 if inside else 13.0) * rnd.uniform(0.75, 1.3)
                p = (x, y + rnd.uniform(-0.8, 0.8))
                if y < hi - 5 and high(*p) > -0.5 and not len(taken.query(shapely.Point(p), predicate="intersects")):
                    rows.setdefault(r, []).append(len(pts))
                    if last is not None and math.dist(pts[last], p) < 26:
                        links.append((last, len(pts)))
                    last = len(pts)
                    pts.append(p)
                else:
                    last = None
                x += step
        for r in range(3):
            for i in rows.get(r, [])[::3]:
                j = min(rows.get(r + 1, [i]), key=lambda j: math.dist(pts[i], pts[j]))
                if i != j and math.dist(pts[i], pts[j]) < 16:
                    links.append((i, j))
    # (a straight walk that keeps off the benches)
    segs = shapely.linestrings([[pts[a], pts[c]] for a, c in links])
    hit = np.zeros(len(links), bool)
    hit[taken.query(segs, predicate="intersects")[0]] = True
    links = np.array(links)[~hit]
    new = np.zeros(len(pts), W.dtype)
    new["x"], new["y"], new["k"] = np.round(np.array(pts) * 10).T[0], np.round(np.array(pts) * 10).T[1], 1
    all_ = np.concatenate([W[~gone], new])
    of = np.full(nw, -1, np.int64)
    of[~gone] = np.arange(int((~gone).sum()))
    old = of[L]
    old = old[(old >= 0).all(1)]
    links = np.concatenate([old, links + int((~gone).sum())])
    # chunk order, as the stage writes them; each chunk's own order kept
    from .frame import CHUNK, DETAIL
    ck = np.floor((all_["y"] / 10 - DETAIL[1]) / CHUNK).astype(int) * 4096 + np.floor((all_["x"] / 10 - DETAIL[0]) / CHUNK).astype(int)
    o = np.argsort(ck, kind="stable")
    to = np.empty(len(o), np.int64)
    to[o] = np.arange(len(o))
    links = np.unique(np.sort(to[links], axis=1), axis=0)
    counts[9], counts[10] = len(all_), len(links)
    print(f"  people: {len(pts)} points by the water, {int(gone.sum())} of the old ones out; links {nl:,} -> {len(links):,}")
    # how busy it is on foot there: two beaches people come to from all over the city, not the houses round them
    tail = bytearray(b[at:])
    gw, gh, gx, gy, cell = struct.unpack("<HHfff", tail[:16])
    for x0, x1, y0, y1 in ((8740.0, 9110.0, -5350.0, -5250.0), (9560.0, 9800.0, -5150.0, -5060.0)):
        for j in range(int((y0 - gy) // cell), int((y1 - gy) // cell) + 1):
            for i in range(int((x0 - gx) // cell), int((x1 - gx) // cell) + 1):
                tail[16 + j * gw + i] = max(tail[16 + j * gw + i], 32)
    return b[:8] + struct.pack("<11I", *counts) + b[52:w0] + all_[o].tobytes() + links.astype("<u4").tobytes() + bytes(tail)


# ---- the car park behind Laboma: picture 10 looks over the pool bar at a hundred and more cars packed on the open ground
# between the tracks, two and three deep. Each part: the ground it may take, which way its rows run (degrees from north), how
# far each row's middle is from the part's first corner (across the rows), and how much of it is taken
PARKS = [
    # (east of the track to the shore, before the wood)
    ([(9777.6, -4992.0), (9773.6, -4918.0), (9799.0, -4912.0), (9806.0, -4992.0)], 356.6, (2.9, 8.2, 13.5, 23.3), 0.92),
    # (the club's back: the open triangle between the two tracks and the tar)
    ([(9731.0, -4949.0), (9727.6, -4932.0), (9756.5, -4909.6), (9764.6, -4915.0), (9767.6, -4950.0)], 356.6, (3.0, 8.3, 13.6, 23.4, 28.7, 34.0), 0.88),
    # (the open ground west of it, where the early ones keep to the shade of the tar road's trees)
    ([(9668.0, -4981.0), (9712.0, -4946.0), (9715.0, -4957.0), (9676.0, -4988.0)], 51.0, (2.8, 8.1), 0.55)]


def cars():
    """the car park's places: x, y, the way a car faces (radians from north) and how full its part is (of 255). None on a
    track, a building, a wall, a pole, a tree or where Kobina placed something, with room to walk round each"""
    from . import trade as T
    rings = [shapely.Polygon(p[0]) for p in PARKS]
    rnd, got = random.Random(21), []
    for ring, (corners, run, rows, full) in zip(rings, PARKS):
        r = math.radians(run)
        along, across = (math.sin(r), math.cos(r)), (math.cos(r), -math.sin(r))      # (along the row; to its right)
        o = corners[0]
        s = [(x - o[0]) * along[0] + (y - o[1]) * along[1] for x, y in corners]
        for k, d in enumerate(rows):
            at = min(s) + 1.4 + rnd.uniform(0, 1.2)
            while at < max(s) - 1.2:
                j = rnd.uniform(-0.18, 0.18)
                x, y = o[0] + along[0] * at + across[0] * (d + j), o[1] + along[1] * at + across[1] * (d + j)
                # (nose in or backed in; nobody has a line to park by)
                h = r + math.pi / 2 * (1 if (k % 2 == 0) == (rnd.random() < 0.68) else -1) + math.radians(rnd.gauss(0, 2.2))
                got.append((x, y, h % (2 * math.pi), round(full * 255)))
                at += 2.62 + rnd.uniform(-0.1, 0.22) + (rnd.uniform(1.0, 2.2) if rnd.random() < 0.06 else 0.0)
    c = np.array(got)
    t = np.stack([np.sin(c[:, 2]), np.cos(c[:, 2])], 1)
    body = T.rects(c[:, :2], t, np.stack([-t[:, 1], t[:, 0]], 1), 4.86, 2.2)
    roads, walls, blds, osm = (T.load(n) for n in ("roads", "walls", "buildings", "osm"))
    shapes, what = T.solid(roads, walls, blds, osm, T.streets(), T.Near(c[:, :2]))
    shapes = shapes[what != "parked"]
    trunks = [p.buffer(0.75) for p in trunks_near(shapely.union_all(rings).buffer(8))]
    keep = json.loads(KEEP.read_text()) if KEEP.exists() else {}
    own = [shapely.Polygon(q).buffer(0) for n in keep for q in keep[n] if len(q) > 2]
    every = np.concatenate([shapes, np.array(trunks + own, object)])
    bad = np.zeros(len(c), bool)
    bad[shapely.STRtree(every).query(body, predicate="intersects")[0]] = True
    bad |= ~np.any([shapely.contains(q.buffer(0.6), body) for q in rings], axis=0)
    # (and no two of one part and the next in one another)
    for i, j in zip(*shapely.STRtree(body).query(body, predicate="intersects")):
        if i < j and not bad[i]:
            bad[j] = True
    print(f"  the car park: {int((~bad).sum())} places of {len(c)} laid")
    return c[~bad], rings


def trunks_near(area):
    """the plants that stand in an area, shrubs left out: the game's own packs"""
    from .frame import CHUNK, DETAIL, PACK
    types, out, box = {"u8": np.uint8, "uint8": np.uint8, "u16": np.uint16, "uint16": np.uint16}, [], area.bounds
    import gzip
    for pi in range(int((box[0] - DETAIL[0]) // PACK), int((box[2] - DETAIL[0]) // PACK) + 1):
        for pj in range(int((box[1] - DETAIL[1]) // PACK), int((box[3] - DETAIL[1]) // PACK) + 1):
            f = DATA / f"veg/v_{pi}_{pj}.bin"
            if not f.exists():
                continue
            b = gzip.decompress(f.read_bytes())
            hl = int(np.frombuffer(b, "<u4", 1, 4)[0])
            meta = json.loads(b[8:8 + hl])
            base = (8 + hl + 7) // 8 * 8
            sec = {k: np.frombuffer(b, types[v["dtype"]], v["count"], base + v["offset"]) for k, v in meta["sections"].items()}
            ci, cj = (np.concatenate([np.full(c[3], c[k]) for c in meta["chunks"]]).astype(float) for k in (0, 1))
            qx, qy = sec["x_lo"].astype(int) | (sec["x_hi"].astype(int) & 15) << 8, sec["y_lo"].astype(int) | (sec["y_hi"].astype(int) & 15) << 8
            at = shapely.points(DETAIL[0] + (ci + (qx + 0.5) / meta["q"]) * CHUNK, DETAIL[1] + (cj + (qy + 0.5) / meta["q"]) * CHUNK)
            out += list(at[shapely.contains(area, at) & ((sec["a"] >> 5) < 6)])
    return out


def with_cars(b):
    """traffic.bin (unpacked) with the car park's places among the parked cars' (traffic.py's layout); those it had go"""
    from .frame import CHUNK, DETAIL
    counts = list(struct.unpack("<11I", b[8:52]))
    nk, nw, nl = counts[8], counts[9], counts[10]
    end = b.rindex(b"JNCT")
    at = next(end - 16 - 2 * w * h for w, h in ((160, 100), (290, 170)) if struct.unpack("<HH", b[end - 16 - 2 * w * h:][:4]) == (w, h))
    k0 = at - nl * 8 - nw * 12 - nk * 12
    of = np.dtype([("x", "<i4"), ("y", "<i4"), ("h", "u1"), ("z", "u1"), ("full", "u1"), ("o", "u1")])
    K = np.frombuffer(b, of, nk, k0)
    assert not K["z"].any() and not K["o"].any() and (K["x"] / 10 > DETAIL[0]).all() and (K["y"] / 10 < DETAIL[3]).all()
    c, rings = cars()
    gone = K["full"] > 0
    for r in rings:
        gone |= shapely.contains_xy(r, K["x"] / 10, K["y"] / 10)
    new = np.zeros(len(c), of)
    new["x"], new["y"], new["h"], new["full"] = np.round(c[:, 0] * 10), np.round(c[:, 1] * 10), np.round(c[:, 2] * 256 / (2 * math.pi)).astype(int) % 256, c[:, 3]
    all_ = np.concatenate([K[~gone], new])
    ck = np.floor((all_["y"] / 10 - DETAIL[1]) / CHUNK).astype(int) * 4096 + np.floor((all_["x"] / 10 - DETAIL[0]) / CHUNK).astype(int)
    all_ = all_[np.argsort(ck, kind="stable")]
    counts[8] = len(all_)
    print(f"  parked cars' places {nk:,} -> {len(all_):,}")
    return b[:8] + struct.pack("<11I", *counts) + b[52:k0] + all_.tobytes() + b[k0 + nk * 12:]


def with_people(b):
    keep = json.loads(KEEP.read_text()) if KEEP.exists() else {}
    return people(b, blocks(beach_kinds(), keep, unfit()), unfit().h)


def lay_people():
    import gzip
    f = DATA / "traffic.bin"
    z = gzip.compress(with_cars(with_people(gzip.decompress(f.read_bytes()))), 9, mtime=0)
    print(f"  traffic.bin {f.stat().st_size / 1e3:.1f} -> {len(z) / 1e3:.1f} KB")
    f.write_bytes(z)


def horses():
    """public/data/v1/animals/beach.json (docs/worklog/animals-session.md has the format): the ridden and led horses of the
    pictures, up and down the wet sand, and those waiting by the umbrellas"""
    high = unfit().h
    out = []

    def along(x0, x1, h, n=9):
        path = []
        for i in range(n):
            x, y = x0 + (x1 - x0) * i / max(1, n - 1), -5460.0 if x0 < 9400 else -5230.0
            while high(x, y) < h:
                y += 0.5
            path.append([round(x, 1), round(y, 1)])
        return path

    def horse(id, coat, path, do="path", **k):
        d = (path[1][0] - path[0][0], path[1][1] - path[0][1]) if len(path) > 1 else (1, 0.27)
        out.append({"id": id, "kind": "horse", "coat": coat, "x": path[0][0], "y": path[0][1], "heading": round(math.degrees(math.atan2(*d)) % 360), "do": do,
                    **({"path": path, "loop": "back"} if len(path) > 1 else {}), "tack": "saddle", **k})
    horse("labadi-pinto", "pinto", along(8890, 9010, 0.46), "led", rider=True, handler=True, cloth="#e0ad1c")
    horse("labadi-white", "white", along(9060, 8930, 0.52), "led", rider=True, handler=True, tail="#e8c21a", cloth="#a82a24")
    horse("labadi-bay", "bay", along(8790, 8960, 0.38), rider=True, gait="trot", cloth="#24509a")
    horse("labadi-dark", "darkbay", along(9120, 9010, 0.44), rider=True, cloth="#2f7d43")
    horse("labadi-wait-1", "bay", along(8921, 8922, 1.05, 1), "stand", cloth="#a82a24")
    horse("labadi-wait-2", "pinto", along(8925, 8926, 1.05, 1), "stand", cloth="#e0ad1c")
    horse("laboma-bay", "bay", along(9620, 9740, 0.46), "led", rider=True, handler=True, cloth="#24509a")
    horse("laboma-white", "white", along(9780, 9660, 0.40), rider=True, gait="canter", cloth="#e0ad1c")
    f = DATA / "animals/beach.json"
    f.parent.mkdir(exist_ok=True)
    f.write_text(json.dumps({"v": 1, "animals": out}, indent=1) + "\n")
    print(f"  {len(out)} horses")


def main(args):
    f = DATA / "stands.bin"
    b = f.read_bytes()
    out = splice(b)
    print(f"  stands.bin {len(b) / 1e3:.1f} -> {len(out) / 1e3:.1f} KB")
    if "--dry" not in args:
        f.write_bytes(out)
        write_lamps()
        write_shade()
        (DATA / "sound/bars.json").write_text(json.dumps({"v": 1, "bars": bars(beach_kinds())[1]}, indent=1) + "\n")
    if "--horses" in args:
        horses()
    if "--people" in args:
        lay_people()
    if "--fell" in args:
        fell("--dry" in args)
    if "--floors" in args:
        floors("--dry" in args)


if __name__ == "__main__":
    main(sys.argv[1:])
