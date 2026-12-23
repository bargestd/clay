"""The plan of the two beaches' hand-built sites (blender/landmarks/labadi_beach.py, laboma_beach.py): where every
building, deck, terrace, stair and wall run stands, read from the satellite (look only) and moved where the game's roads
and its bluff ask for it. Metres from the site's anchor (tools/hero/landmark_sites.py), x east, y north. A box is
(centre x, centre y, width along the shore, depth inland, degrees anticlockwise from east); a round one (x, y, radius);
a wall run a list of points.

  python3 blender/lib/beach_plan.py      writes blender/sites/beach-keep.json: every outline in absolute local metres,
                                         read by the beach's umbrella layout (tools/trade) to keep off them
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ANCHOR = {"labadi": (8993.0, -5256.0), "laboma": (9714.0, -5050.0)}

LABADI = {
    # the west end: the long hall and what stands beside it
    "hall": (-167.9, -45.2, 50, 18, 19), "hallback": (-164, -19.5, 22, 6, 19), "pyramid": (-185, -37.6, 3.4, 3.4, 19),
    "cream": (-206.3, -50, 8, 8.6, 19), "white": (-228, -68, 9, 7, 19),
    # the two deep bars and the store behind them, the blue bar, the yard's kiosk
    "navy": (-133.7, -27.5, 11, 22, 13), "shed": (-119.8, -28, 14, 25, 13), "store": (-124.5, -10.3, 12, 4.6, 10),
    "bluebar": (-96.5, -36, 8, 5.5, 14), "yardkiosk": (-106, -14, 4.2, 4.2, 10),
    # on the bluff, inside the lane's loop
    "bamboo2": (-80, 7, 8.5, 12, 14), "cone": (-64, -0.5, 8.2), "sail": (-48.3, -1.3, 12.6, 10, 12),
    # the line of bars
    "open": (-33.5, 5.5, 13, 18, 13), "shingle": (-19, 5.5, 11, 18, 13), "boardwalk": (-17.7, -6.13, 11, 5.9, 13),
    "boardsteps": (-15.6, -16.3, 3, 11, 8), "greenhut": (-6.3, 5, 7.6, 16, 13), "narrow": (3.5, 11.5, 6, 17, 13),
    "zinc": (14.3, 13.5, 8, 11, 13), "zincsteps": (17.4, 4.2, 2.4, 7.5, 13), "tall": (26, 23.5, 11, 13, 14),
    "talldeck": (28.5, 13.43, 11, 7.86, 14), "rusty": (38.5, 24.5, 10.5, 16, 14), "rustysteps": (43.5, 11.2, 2.6, 8, 14),
    "block": (51, 28, 8, 8, 14), "tanks": (55.6, 22.6, 3, 3, 14), "turret": (57, 33.6, 3.6, 3.6, 14), "mast": (46, 38.5, 1.8, 1.8, 14),
    "pavilion": (69, 30.5, 8.6), "pavsteps": (72.2, 17.3, 3.4, 9, 17),
    "stripup": (84.3, 36, 5.5, 11, 17), "striplow": (90.6, 15.4, 6, 13, 17), "stripsteps": (87.4, 26.2, 2.6, 9, 17),
    "marquee": (87, 76, 40, 17, 16),
    # the hotel's beach terrace and the buildings east of it
    "terrace": (157, 46, 31, 23, 17), "poolbar": (161.8, 71, 17, 8, 17), "terracesteps": (147, 60.5, 2.6, 8, 17),
    "sideeast": (181, 55.5, 5, 18, 17), "tan": (190.3, 64, 13, 13, 17), "pink": (208.5, 72, 7.5, 20, 15),
    "creameast": (217.6, 78.3, 8.5, 12, 15), "purple": (227.6, 70.5, 8, 7, 15), "round": (235.5, 84.5, 4.2),
}
LABADI_WALLS = {
    "back": [(-78, 25), (-45, 29.5), (-5, 36), (20, 40), (55, 44), (76, 47)],
}

LABOMA = {
    # the west pool's terrace and the kiosks behind it
    "westpool": (-113, -14.5, 21, 13, 14), "weststeps": (-111.2, -23.4, 3, 6, 14), "west1": (-107.5, 11, 9, 8.5, 8), "west2": (-126, 8, 9, 5, 14),
    "small5": (-82.5, 7, 5, 5, -4), "tan2": (-73, -10, 10.5, 11, -4), "bamboo2": (-77, -21.8, 9, 6, -4),
    "dark": (-58, -8.5, 13.5, 18, -5), "darkfront": (-57.4, -22.4, 12, 7, -5), "tanback": (-57, 8.5, 13, 10, -4),
    "yardbar": (-33, 4, 12, 9, -3), "yardstrip": (-22.8, -13, 5, 22, -3), "strip5": (-13, -14, 4.5, 26, -2),
    "big": (0.5, 3.5, 18, 11, 3), "bigkiosk": (8, -14, 7, 6, 3),
    "tan7": (21, -4, 8, 16, 3), "dark7": (21.5, -16.8, 11, 5, 5), "hut7a": (18.3, -27.2, 6.5, 11, 5), "hut7b": (27.5, -27.65, 4.5, 10.5, 5),
    "tan8": (36, -2, 16, 17, 3), "hut8": (43.5, -16.8, 7, 8, 5), "green9": (50.6, 0, 8.5, 19, 3), "red10": (71, 1.5, 11.5, 24, 1),
    # the pool terrace of Kobina's picture 10, the grey bar behind it
    "poolterrace": (91.5, -8.5, 27, 18, 2), "poolsteps1": (106.9, -15.3, 3.2, 3, 2), "poolsteps2": (106.4, -1.1, 3, 3, 2), "poolbar": (91.5, 6.3, 26, 9.5, 2),
    "row12": (116.5, 4, 11, 20, 9), "grey12": (129, 8, 8.5, 26, 8), "tilt1": (148.5, 8, 10, 5, -37), "tilt2": (165, 9, 6.5, 6, -38),
    "hutn1": (147, 33.5, 6, 6, -35), "hutn2": (137, 30, 5, 5, -30), "white13": (173.5, 32, 9, 16, 13), "tan13": (186, 35, 9.5, 16, 15),
    "cabins13": (202, 40, 9, 20, 15),
    # the club on the car park
    "clubnorth": (38, 76.5, 16, 8, -20), "clubeast": (44.5, 61, 8, 11, -20), "clubhall": (31, 51.5, 15, 12, -20), "clubwest": (25.2, 66.8, 5, 17, -20),
    "clubpool": (37.8, 65.6, 5, 9, -20), "clubcabins": (49, 45, 7, 14, -5),
}
LABOMA_WALLS = {
    "yardW": [(-40.2, 9), (-41.6, -39)], "yardS": [(-41.6, -39), (-26, -39.4)], "yardE": [(-26, -39.4), (-25.8, -25)],
    "bigW": [(-9.2, -4), (-6.4, -41.5)], "bigS": [(-6.4, -41.5), (2, -41)], "bigS2": [(6, -40.8), (13.4, -40.3)], "bigE": [(13.4, -40.3), (12.6, -4)],
    "p7S": [(14.2, -38), (22, -37.4)], "p8": [(30.4, -11), (32, -34)], "p9": [(47.5, -21.5), (49.5, -36)], "p10": [(65, -11.5), (67, -31.5)],
    "e12": [(135, 21), (138.5, -8)], "e12b": [(168, 16), (174, 0)], "e13": [(184.6, 25.4), (189.5, 4)], "e14": [(214, 48), (221, 26.5)],
}


def box(b):
    """a plan entry's outline, metres from the anchor"""
    if len(b) == 3:
        x, y, r = b
        return [(x + r * math.cos(k * math.pi / 8), y + r * math.sin(k * math.pi / 8)) for k in range(16)]
    x, y, w, d, a = b
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    return [(x + c * u - s * v, y + s * u + c * v) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


def run(pts, w=0.4):
    """a wall run's thin outline"""
    n = []
    for i in range(len(pts)):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        n.append((-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2))
    return [(p[0] + q[0], p[1] + q[1]) for p, q in zip(pts, n)] + [(p[0] - q[0], p[1] - q[1]) for p, q in zip(pts[::-1], n[::-1])]


def outlines():
    out = {}
    for key, plan, walls in (("labadi", LABADI, LABADI_WALLS), ("laboma", LABOMA, LABOMA_WALLS)):
        ax, ay = ANCHOR[key]
        rings = [box(b) for b in plan.values()] + [run(p) for p in walls.values()]
        out[key] = [[[round(ax + x, 2), round(ay + y, 2)] for x, y in r + r[:1]] for r in rings]
    return out


if __name__ == "__main__":
    f = ROOT / "blender/sites/beach-keep.json"
    o = outlines()
    f.write_text(json.dumps(o, separators=(",", ":")) + "\n")
    print(f"{f}: labadi {len(o['labadi'])}, laboma {len(o['laboma'])} outlines")
