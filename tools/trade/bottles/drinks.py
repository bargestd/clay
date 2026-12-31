"""Every drink and glass of the bars, stalls and shops as numbers (22 Dec 2026, Kobina: "the bottles look like trash. no
realistic looking plastic and glass bottles ... make new alcoholic beverages in plastic but mostly in glass bottles. AAA.
photorealitic platic and glass bottles up close. the city has has an alcoholic beverage brand. use it and mimic the drinks
kasapreko makes").

One row a drink: its outline, its glass, what is in it, its labels, its cap. One mesh draws them all (src/render/tradeBottles.ts):
its vertices read the outline from a table (pack.py), so a new drink is a row here and a label (labels.py). The low meshes
of the rows for the further levels are cut from the same outlines (pieces.py). Millimetres. Plain numpy.

The names are the city's own: HappyBrother (the poster in tools/ads), Royal Belvik, and invented ones."""
import math

import numpy as np

N, NH, NC = 128, 64, 32          # samples of the outline, of the radius by height, of the cap


def outline(pts, step=0.15):
    """a line through corners (r, y, fillet), each rounded by an arc of its fillet's radius: how a bottle is drawn"""
    P = [np.array(p[:2], float) for p in pts]
    F = [(p[2] if len(p) > 2 else 0.0) for p in pts]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        u, v = (a - b), (c - b)
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        u, v = u / lu, v / lv
        cos = float(np.clip(u @ v, -1, 1))
        half = math.acos(cos) / 2                      # half the angle between the two sides
        if F[i] <= 0 or half > math.pi / 2 - 1e-3:
            out.append(b)
            continue
        cut = min(F[i] / math.tan(half), lu * 0.499, lv * 0.499)
        r = cut * math.tan(half)
        p, q = b + u * cut, b + v * cut
        m = b + (u + v) / np.linalg.norm(u + v) * (r / math.sin(half))
        a0, a1 = math.atan2(*(p - m)[::-1]), math.atan2(*(q - m)[::-1])
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        n = max(3, int(abs(da) * r / step))
        out += [m + r * np.array([math.cos(a0 + da * t), math.sin(a0 + da * t)]) for t in np.linspace(0, 1, n)]
    out.append(P[-1])
    # (evenly, a point each `step`)
    q = np.array(out)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    keep = np.concatenate([[True], np.diff(s) > 1e-9])
    q, s = q[keep], s[keep]
    t = np.linspace(0, s[-1], max(8, int(s[-1] / step)))
    return np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1)


def pressed(q, ribs):
    """rings pressed into the wall: (from, to, apart, deep)"""
    q = q.copy()
    for a, b, apart, deep in ribs:
        y = q[:, 1]
        k = 0.5 - 0.5 * np.cos((y - a) / apart * 2 * math.pi)
        on = np.clip((y - a) / (apart * 0.4), 0, 1) * np.clip((b - y) / (apart * 0.4), 0, 1) * (q[:, 0] > 8)
        q[:, 0] -= deep * k ** 1.6 * on
    return q


def normals(q):
    t = np.gradient(q, axis=0)
    n = np.stack([t[:, 1], -t[:, 0]], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def sampled(q, n, bend=2.4):
    """`n` points of a dense outline, more of them where it bends"""
    nn = normals(q)
    ds = np.hypot(*np.diff(q, axis=0).T)
    turn = np.arccos(np.clip((nn[1:] * nn[:-1]).sum(1), -1, 1))
    w = ds / ds.sum() + bend * turn / max(turn.sum(), 1e-9) + 1e-9
    s = np.concatenate([[0], np.cumsum(w)]) / w.sum()
    t = np.linspace(0, 1, n)
    f = lambda c: np.interp(t, s, c)
    m = np.stack([f(nn[:, 0]), f(nn[:, 1])], 1)
    return np.column_stack([f(q[:, 0]), f(q[:, 1]), m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)])


FLINT, AMBER, GREEN, OLIVE = (0.965, 0.985, 0.975), (0.53, 0.225, 0.028), (0.20, 0.56, 0.17), (0.17, 0.26, 0.06)    # light left by 6 mm of it
PET = (0.99, 0.995, 0.995)
# what is in them: light left after 5 cm, how cloudy, the colour a cloudy one gives back
BITTERS, WHISKY, RUM = ((0.66, 0.17, 0.030), 0.03, (0.30, 0.08, 0.02)), ((0.88, 0.47, 0.10), 0.0, (0.5, 0.2, 0.05)), ((0.80, 0.33, 0.06), 0.0, (0.4, 0.15, 0.03))
CLEAR = ((0.985, 0.992, 0.995), 0.0, (0.9, 0.95, 0.96))
LAGER, STOUT, WINE = ((0.94, 0.635, 0.140), 0.02, (0.9, 0.6, 0.15)), ((0.10, 0.02, 0.004), 0.1, (0.05, 0.015, 0.005)), ((0.30, 0.012, 0.020), 0.03, (0.2, 0.01, 0.015))
# (just poured it is full of bubbles too fine to see, with a white head shining down into it: gold by itself. As clear as the bottled one
# it took the colour of what it stood on, and on a bar's teal terrazzo it was olive)
DRAWN = ((0.97, 0.575, 0.095), 0.12, (1.62, 0.86, 0.115))
# (whisky in a glass, a finger or two of it: amber on whatever it stands on)
DRAM = ((0.93, 0.43, 0.065), 0.06, (1.35, 0.60, 0.075))

# the closures: kind, colour, radius, from, to (heights), a second colour (a band, the liner), how many ridges
CROWN, SCREW, ROLLON, FOIL, LID, WOOD, COB = 1, 2, 3, 4, 5, 6, 7

D = {}


def drink(name, shape, H, glass, fill, what, cap=None, front=None, back=None, neck=None, wall=2.6, floor=6.0, flat=1.0, corner=2.0, ribs=(), pet=0, lobes=0, open_=0, foam=0.0, paper=0, **k):
    """`front`, `back`, `neck`: (width round it, from, to) in mm of a label of labels.py's `<name>`, `<name>-back`, `<name>-neck`;
    `paper` 0 paper, 1 film, 2 printed on the glass, 3 metal paper; `flat` its depth over its width, `corner` 2 round, more squarer"""
    D[name] = dict(shape=shape, H=H, glass=glass, fill=fill, what=what, cap=cap, front=front, back=back, neck=neck, wall=wall, floor=floor, flat=flat, corner=corner,
                   ribs=list(ribs), pet=pet, lobes=lobes, open=open_, foam=foam, paper=paper, **k)


# ---------------------------------------------------------------- HappyBrother: bitters and spirits
# the bottle of the poster: stout, round in the shoulder, a long ribbed yellow cap
drink('hb-bitters', [(0, 9), (20, 7, 14), (31, 0.6, 4), (34, 0, 1.5), (42, 0, 8), (42.4, 168, 36), (17.2, 187, 13), (15.2, 212, 8), (15.2, 246, 1.2), (14, 248, 0), (10, 248, 0)], 248, (0.80, 0.55, 0.30), 178, BITTERS,
      cap=(ROLLON, '#e3a90f', 17.2, 204, 250, '#b67f08', 90), front=(104, 26, 128), back=(70, 34, 118), wall=2.8, floor=8)
# the clear one: tall, straight, square-shouldered, a silver cap
drink('hb-silver', [(0, 14), (18, 12, 14), (29, 0.6, 4), (32, 0, 1.5), (37, 0, 5), (37, 190, 22), (14.8, 201, 11), (14.2, 226, 5), (14.2, 272, 1.2), (13, 274, 0), (10, 274, 0)], 274, FLINT, 208, CLEAR,
      cap=(ROLLON, '#c3c8cc', 16.0, 230, 276, '#1a1a1c', 84), front=(96, 34, 142), back=(66, 40, 130), wall=2.8, floor=9, paper=3)
# dry gin: a square bottle with its corners eased, faint green glass
drink('hb-gin', [(0, 8), (16, 7, 12), (28, 0.6, 4), (31, 0, 1.5), (36, 0, 6), (36, 158, 13), (15.6, 178, 13), (14.4, 202, 5), (14.4, 240, 1.2), (13, 242, 0), (10, 242, 0)], 242, (0.72, 0.90, 0.80), 176, CLEAR,
      cap=(ROLLON, '#0f4b32', 16.2, 206, 244, '#e9c45a', 84), front=(60, 30, 132), back=(56, 34, 124), corner=6.5, wall=3.0, floor=9)
# the whisky: broad and shallow, square, thick in the foot
drink('hb-whisky', [(0, 6), (22, 5, 12), (34, 0.6, 4), (38, 0, 1.5), (44, 0, 5), (45, 132, 15), (18, 156, 14), (14.8, 176, 6), (14.8, 216, 1.2), (13.6, 218, 0), (10, 218, 0)], 218, FLINT, 146, WHISKY,
      cap=(SCREW, '#151413', 17.6, 178, 221, '#caa042', 64), front=(74, 22, 104), back=(66, 26, 104), flat=0.74, corner=5.5, wall=3.4, floor=13)
# tonic wine: a wine bottle, deep in the punt, its neck in red foil
drink('hb-tonic', [(0, 30), (8, 29, 8), (24, 4, 8), (29, 0, 3), (37.2, 0, 5), (37.6, 176, 26), (15.2, 208, 24), (14.2, 236, 9), (14.2, 292, 0), (15.6, 292.5, 0.8), (15.6, 298, 0.8), (13.6, 300, 0), (10, 300, 0)], 300, OLIVE, 226, WINE,
      cap=(FOIL, '#7d0d16', 16.4, 224, 302, '#d6a93c', 0), front=(100, 40, 150), back=(70, 46, 136), wall=3.2, floor=7)
# aromatic schnapps: the old square case bottle, wider at the shoulder than the foot, green
drink('hb-schnapps', [(0, 9), (14, 7, 10), (25, 0.6, 4), (28, 0, 1.5), (31.5, 0, 5), (39.5, 164, 12), (16.5, 180, 10), (15.2, 196, 5), (15.2, 222, 0), (17.2, 223, 1), (17.2, 230, 1.5), (13.6, 232, 0), (10, 232, 0)], 232, (0.10, 0.44, 0.16), 176, CLEAR,
      cap=(FOIL, '#b01c1c', 18.0, 206, 235, '#e8c35a', 0), front=(62, 38, 128), back=(56, 44, 120), corner=7.0, wall=3.4, floor=9)
# the cream liqueur: a waisted bottle, the pink of strawberries in milk
drink('hb-cream', [(0, 10), (18, 8, 12), (28, 0.6, 4), (31, 0, 1.5), (36, 0, 9), (39.5, 66, 60), (35.5, 122, 50), (37.5, 150, 26), (16, 190, 30), (13.6, 214, 9), (13.6, 262, 1.2), (12.4, 264, 0), (9, 264, 0)], 264, FLINT, 196, ((0.60, 0.12, 0.12), 0.95, (0.90, 0.50, 0.50)),
      cap=(ROLLON, '#6d1230', 15.4, 220, 266, '#e7c0a0', 80), front=(92, 44, 124), wall=2.8, floor=8)
# ginger and honey liqueur: a flat flask in glass
drink('hb-ginger', [(0, 5), (22, 4, 10), (35, 0.6, 3), (38, 0, 1.5), (43, 0, 9), (45, 112, 26), (17, 142, 18), (14, 158, 6), (14, 188, 1.2), (12.8, 190, 0), (10, 190, 0)], 190, FLINT, 126, ((0.92, 0.62, 0.13), 0.10, (0.85, 0.5, 0.08)),
      cap=(SCREW, '#191512', 15.8, 160, 191, '#d9a437', 60), front=(66, 24, 98), back=(60, 28, 94), flat=0.52, corner=2.7, wall=2.8, floor=7)
# the 200 ml flask in plastic, the one carried in a pocket
drink('hb-flask', [(0, 5), (16, 4, 8), (26, 0.5, 3), (28, 0, 1), (33, 0, 7), (34, 96, 17), (15, 121, 10), (12.6, 126, 0), (12.6, 128, 0), (15.8, 128.4, 0.4), (15.8, 130, 0.4), (12.0, 130.6, 0), (12.0, 148, 0.8), (11, 149, 0), (9, 149, 0)], 149, PET, 112, BITTERS,
      cap=(SCREW, '#e3a90f', 14.4, 132, 151, '#b67f08', 72), front=(58, 18, 92), back=(50, 24, 88), flat=0.50, corner=2.6, wall=0.6, floor=1.2, pet=1, paper=1)

# ---------------------------------------------------------------- beers, in glass, crown corked
LONG = [(0, 8), (14, 7, 10), (23, 0.6, 3), (25.5, 0, 1.2), (30.3, 0, 6), (30.5, 112, 30), (15.6, 158, 34), (12.9, 212, 0), (13.8, 213, 0.6), (13.8, 218, 0.6), (12.9, 220, 0.6), (12.9, 228, 1.0), (11, 229, 0), (8, 229, 0)]
drink('chale-lager', [(0, 10), (16, 9, 12), (28, 0.6, 4), (31, 0, 1.5), (36.5, 0, 7), (36.8, 158, 36), (16.5, 214, 40), (13.2, 262, 0), (13.8, 263, 0.6), (13.8, 268, 0.6), (12.9, 270, 0.6), (12.9, 278, 1.0), (11, 279, 0), (8, 279, 0)], 279, AMBER, 228, LAGER,
      cap=(CROWN, '#c8951c', 16.0, 273.2, 280.2, '#7c1016', 21), front=(98, 44, 128), back=(62, 50, 122), neck=(60, 212, 242), wall=3.2, floor=8, scuff=1.0)
drink('osu-stout', [(0, 8), (14, 7, 10), (23, 0.6, 3), (25.5, 0, 1.2), (30.5, 0, 6), (30.7, 118, 24), (15, 160, 28), (12.9, 204, 0), (13.8, 205, 0.6), (13.8, 210, 0.6), (12.9, 212, 0.6), (12.9, 220, 1.0), (11, 221, 0), (8, 221, 0)], 221, (0.34, 0.085, 0.010), 176, STOUT,
      cap=(CROWN, '#111113', 16.0, 215.2, 222.2, '#e0b84a', 21), front=(84, 32, 106), back=(56, 38, 100), neck=(50, 172, 194), wall=3.0, floor=7, scuff=0.7)
drink('labadi-gold', LONG, 229, GREEN, 184, LAGER,
      cap=(CROWN, '#0d5a2f', 16.0, 223.2, 230.2, '#f0d070', 21), front=(82, 34, 104), back=(54, 40, 98), neck=(52, 180, 206), wall=2.9, floor=7, paper=3, scuff=0.3)
drink('harmattan-cider', LONG, 229, FLINT, 184, ((0.97, 0.62, 0.22), 0.0, (0.9, 0.5, 0.15)),
      cap=(CROWN, '#d0532a', 16.0, 223.2, 230.2, '#ffe6b0', 21), front=(80, 36, 100), back=(54, 40, 98), neck=(50, 182, 204), wall=2.9, floor=7)

# ---------------------------------------------------------------- soft drinks in returnable glass
drink('kola-glass', [(0, 7), (14, 6, 9), (21, 0.5, 3), (23.5, 0, 1.2), (28.5, 0, 6), (29.5, 34, 24), (25.5, 70, 32), (29.8, 104, 30), (28.0, 128, 24), (14.5, 176, 34), (12.9, 208, 0), (13.8, 209, 0.6), (13.8, 214, 0.6), (12.9, 216, 0.6), (12.9, 224, 1.0), (11, 225, 0), (8, 225, 0)], 225, (0.88, 0.96, 0.92), 184, ((0.23, 0.045, 0.008), 0.0, (0.06, 0.02, 0.006)),
      cap=(CROWN, '#c1121c', 16.0, 219.2, 226.2, '#ffffff', 21), front=(74, 84, 122), wall=3.4, floor=8, paper=2, flutes=(12, 66, 14, 1.0), scuff=1.0)
SOFT = [(0, 7), (14, 6, 9), (22, 0.5, 3), (24.5, 0, 1.2), (29.5, 0, 6), (29.8, 112, 26), (15, 158, 32), (12.9, 204, 0), (13.8, 205, 0.6), (13.8, 210, 0.6), (12.9, 212, 0.6), (12.9, 220, 1.0), (11, 221, 0), (8, 221, 0)]
drink('citro-glass', SOFT, 221, FLINT, 178, ((0.95, 0.38, 0.035), 0.62, (1.0, 0.44, 0.04)),
      cap=(CROWN, '#e8780f', 16.0, 215.2, 222.2, '#1c2f8e', 21), front=(78, 34, 96), wall=3.2, floor=8, paper=2, ribs=[(100, 124, 6.0, 0.5)], scuff=1.0)
drink('lemon-glass', SOFT, 221, (0.24, 0.63, 0.28), 178, ((0.96, 0.97, 0.80), 0.075, (0.8, 0.85, 0.5)),
      cap=(CROWN, '#e7d21a', 16.0, 215.2, 222.2, '#14642c', 21), front=(78, 34, 96), wall=3.2, floor=8, paper=2, ribs=[(100, 124, 6.0, 0.5)], scuff=1.0)
drink('malt-glass', [(0, 8), (14, 7, 10), (24, 0.6, 3), (27, 0, 1.2), (32.5, 0, 6), (32.7, 92, 24), (15, 134, 26), (12.9, 176, 0), (13.8, 177, 0.6), (13.8, 182, 0.6), (12.9, 184, 0.6), (12.9, 192, 1.0), (11, 193, 0), (8, 193, 0)], 193, AMBER, 152, ((0.16, 0.045, 0.010), 0.06, (0.08, 0.03, 0.01)),
      cap=(CROWN, '#6d3417', 16.0, 187.2, 194.2, '#f1cf87', 21), front=(88, 26, 86), neck=(48, 144, 166), wall=3.0, floor=7, scuff=0.8)


# ---------------------------------------------------------------- plastic
def finish(y, r=10.8):
    """a plastic bottle's neck: the ring it is carried by, the threads' wall (y: under the ring)"""
    return [(r + 1.7, y, 2), (r + 1.7, y + 1.4, 0), (r + 5.4, y + 1.9, 0.4), (r + 5.4, y + 3.4, 0.4), (r + 1.5, y + 4.0, 0), (r + 1.5, y + 20, 0.8), (r + 0.6, y + 21, 0), (r - 1.6, y + 21, 0)]


drink('water-500', [(0, 7), (10, 5, 8), (24, 0, 4), (28.5, 1.2, 5), (32.6, 10, 9), (32.6, 84, 1.2), (31.6, 86, 0.8), (31.6, 134, 0.8), (32.6, 136, 1.2), (32.6, 152, 22), (15, 188, 16), *finish(197)], 218, PET, 184, CLEAR,
      cap=(SCREW, '#1660c4', 15.0, 203.5, 219.5, '#1660c4', 96), front=(198.5, 86.4, 133.6), wall=0.35, floor=0.5, pet=1, lobes=5, ribs=[(20, 82, 10.6, 1.5), (138, 160, 9.0, 1.0)], paper=1)
drink('water-1500', [(0, 9), (14, 7, 10), (34, 0, 5), (39, 1.5, 6), (44, 13, 12), (44, 140, 1.5), (43, 142, 1), (43, 200, 1), (44, 202, 1.5), (44, 222, 30), (16, 276, 22), *finish(288)], 309, PET, 262, CLEAR,
      cap=(SCREW, '#1660c4', 15.0, 294.5, 310.5, '#1660c4', 96), front=(270, 142.6, 199.4), wall=0.35, floor=0.5, pet=1, lobes=5, ribs=[(26, 136, 14.0, 2.2), (206, 238, 11.0, 1.2)], paper=1)
drink('citro-500', [(0, 7), (10, 5, 8), (23.5, 0, 4), (28, 1.2, 5), (32.8, 11, 10), (32.6, 34, 18), (27.4, 62, 26), (32.8, 92, 14), (32.0, 97, 1), (32.0, 146, 1), (32.8, 151, 14), (30, 166, 18), (15, 194, 16), *finish(203)], 224, PET, 188, ((0.95, 0.38, 0.035), 0.70, (1.0, 0.45, 0.045)),
      cap=(SCREW, '#f07a12', 15.0, 209.5, 225.5, '#f07a12', 96), front=(201, 97.4, 145.6), wall=0.4, floor=0.5, pet=1, lobes=5, flutes=(24, 86, 12, 1.5), paper=1)
drink('kola-500', [(0, 7), (10, 5, 8), (22.5, 0, 4), (27, 1.2, 5), (31.4, 12, 12), (31, 34, 20), (26.4, 70, 34), (32.0, 106, 14), (31.6, 110, 1), (31.6, 150, 1), (32.0, 154, 12), (29, 172, 22), (14.6, 206, 20), *finish(215)], 236, PET, 200, ((0.23, 0.045, 0.008), 0.0, (0.06, 0.02, 0.006)),
      cap=(SCREW, '#d0161d', 15.0, 221.5, 237.5, '#d0161d', 96), front=(198.5, 110.4, 149.6), wall=0.4, floor=0.5, pet=1, lobes=5, flutes=(22, 100, 14, 1.4), paper=1)
drink('sika-330', [(0, 6), (9, 4.5, 7), (21, 0, 4), (25, 1.1, 5), (29.6, 10, 9), (29.4, 28, 1), (28.8, 30, 1), (28.8, 92, 1), (29.4, 94, 1), (29.4, 104, 22), (17.5, 146, 30), (14.4, 182, 12), *finish(188)], 209, PET, 176, ((0.86, 0.12, 0.030), 0.12, (0.8, 0.1, 0.03)),
      cap=(SCREW, '#d9a413', 15.0, 194.5, 210.5, '#d9a413', 96), front=(181, 30.4, 91.6), wall=0.4, floor=0.5, pet=1, lobes=5, ribs=[(140, 176, 8.4, 0.7)], paper=1)
# home made: what is cooked and bottled in the yard, in used plastic bottles, a slip of paper or nothing on them
HOME = [(0, 6), (9, 4.5, 7), (22, 0, 4), (27, 1.1, 5), (31.6, 10, 9), (31.6, 52, 6), (29.4, 62, 8), (29.4, 72, 8), (31.6, 82, 6), (31.6, 120, 24), (17, 156, 18), (15.6, 164, 0), *finish(166, 13.2)]
for n, w, c, lab in (('sobolo', ((0.62, 0.020, 0.075), 0.10, (0.50, 0.01, 0.05)), '#f2f0ea', True), ('pineapple', ((0.99, 0.67, 0.12), 0.78, (1.00, 0.540, 0.060)), '#f0c21c', False),
                     ('ginger', ((0.93, 0.70, 0.32), 0.76, (0.82, 0.53, 0.175)), '#2f7d3a', True), ('tigernut', ((0.95, 0.89, 0.77), 0.90, (0.90, 0.815, 0.665)), '#1b62b8', False),
                     ('asaana', ((0.62, 0.24, 0.05), 0.05, (0.35, 0.13, 0.03)), '#c22026', False)):
    drink(n, HOME, 187, PET, 150, w, cap=(SCREW, c, 17.4, 172.5, 188.5, c, 90), front=(70, 86, 118) if lab else None, wall=0.4, floor=0.5, pet=1, lobes=5, paper=1 if n == 'sobolo' else 0,
          settle=1.0 if n in ('pineapple', 'ginger', 'tigernut') else 0.0)


# ---------------------------------------------------------------- glasses and cups, a drink in them (`shape`: up the outside, over the rim, down the inside to its floor)
def vessel(name, out, inn, fill, what, glass=FLINT, **k):
    drink(name, out + inn[::-1], max(p[1] for p in out + inn), glass, fill, what, open_=1, inner=inn, **k)


CUP = [(0, 3), (24, 3, 0.6), (26, 0, 0.6), (28.4, 0.2, 0.8), (44.2, 104, 0.4), (46.4, 105.4, 0.9)], [(0, 4), (27.4, 4, 2), (43.6, 104.4, 0.4), (45.8, 106.6, 0.9)]
vessel('tot', [(0, 1.5), (14, 1.0, 4), (18.6, 0, 2), (24.0, 57.4, 0.8)], [(0, 11), (16.6, 11, 5), (22.2, 57.6, 0.8)], 47, BITTERS, wall=1.9, floor=11)
vessel('tumbler', [(0, 2), (22, 1.2, 4), (30, 0, 2.5), (38, 92.4, 0.8)], [(0, 9), (28, 9, 6), (36, 92.6, 0.8)], 68, DRAM, wall=2.0, floor=9)
vessel('beer-glass', [(0, 2), (20, 1.2, 4), (28.5, 0, 3), (33.4, 70, 120), (40.6, 148.4, 0.8)], [(0, 11), (26.4, 11, 7), (31.4, 70, 120), (38.8, 148.6, 0.8)], 125, DRAWN, wall=1.9, floor=10, foam=19)
vessel('wine-glass', [(0, 2.5), (30, 0.6, 1), (31.5, 0, 0.5), (32, 1.2, 0.5), (12, 5, 10), (4.0, 12, 10), (3.6, 74, 12), (22, 88, 26), (38, 118, 40), (31, 168.6, 0.4)], [(0, 90), (18, 92, 18), (36.8, 119, 38), (30, 168.8, 0.4)], 122, WINE, wall=1.1, floor=90)
vessel('cup-sobolo', *CUP, 84, ((0.62, 0.020, 0.075), 0.10, (0.50, 0.01, 0.05)), glass=PET, wall=0.5, floor=4, pet=1)
vessel('cup-juice', *CUP, 86, ((0.99, 0.66, 0.11), 0.77, (1.00, 0.525, 0.050)), glass=PET, wall=0.5, floor=4, pet=1)


# ---------------------------------------------------------------- the rest of the range (new rows go at the end: the game knows a drink by its row)
def again(name, like, k, **change):
    """a bottle once more at another size, with the same labels printed smaller"""
    d = dict(D[like])
    three = lambda q: q and tuple(v * k for v in q)
    c = d['cap']
    d.update(shape=[(p[0] * k, p[1] * k, *(v * k for v in p[2:])) for p in d['shape']], H=round(d['H'] * k, 2), fill=d['fill'] * k, front=three(d['front']), back=three(d['back']), neck=three(d['neck']),
             cap=(c[0], c[1], c[2] * k, c[3] * k, c[4] * k, c[5], round(c[6] * max(k, 0.7))), floor=d['floor'] * max(k, 0.6), wall=d['wall'] * max(k, 0.7), same=like)
    d.update(change)
    D[name] = d


again('hb-bitters-375', 'hb-bitters', 0.80)
again('hb-bitters-mini', 'hb-bitters', 0.47)
again('hb-silver-200', 'hb-silver', 0.66)
# gin in the pocket flask
drink('hb-gin-pet', D['hb-flask']['shape'], 149, PET, 112, CLEAR, cap=(SCREW, '#1c58a8', 14.4, 132, 151, '#143f7c', 72), front=(58, 18, 92), flat=0.50, corner=2.6, wall=0.6, floor=1.2, pet=1, paper=1)
# lime cordial: for the bar and for the water at a chop bar's table
drink('hb-lime', [(0, 12), (18, 10, 14), (29, 0.6, 4), (32, 0, 1.5), (36.5, 0, 6), (36.5, 172, 34), (15.4, 214, 18), (14.2, 238, 6), (14.2, 278, 1.2), (13, 280, 0), (10, 280, 0)], 280, FLINT, 204, ((0.80, 0.90, 0.16), 0.10, (0.62, 0.74, 0.10)),
      cap=(ROLLON, '#1f7a35', 16.0, 236, 282, '#e9d64a', 84), front=(96, 38, 138), wall=2.8, floor=8)
# the cocoa liqueur: a short round-shouldered jar of nearly black glass, a wooden top
drink('hb-cocoa', [(0, 8), (22, 7, 14), (35, 0.6, 5), (39, 0, 2), (45, 0, 9), (45, 104, 30), (16.5, 134, 12), (15.4, 146, 4), (15.4, 160, 0), (18, 160.6, 0.8), (18, 166, 1.2), (14, 167, 0), (10, 167, 0)], 167, (0.20, 0.075, 0.022), 112, ((0.20, 0.05, 0.012), 0.10, (0.10, 0.03, 0.01)),
      cap=(WOOD, '#9a6a3c', 19.5, 166.4, 191, '#c98d5a', 0), front=(92, 24, 88), wall=3.4, floor=9)
# palm wine, tapped in the morning, in a water bottle with its wrap pulled off: still working, a head on it
drink('palm-wine', D['water-1500']['shape'], 309, PET, 246, ((0.93, 0.90, 0.80), 0.90, (0.90, 0.86, 0.75)), cap=(SCREW, '#e9e7e0', 15.0, 294.5, 310.5, '#e9e7e0', 96), wall=0.35, floor=0.5, pet=1, lobes=5,
      ribs=[(26, 136, 14.0, 2.2), (206, 238, 11.0, 1.2)], foam=14, settle=0.6)
# akpeteshie: what the still gave, in a bottle that has been many things, no label, a corn cob for a cork
drink('akpeteshie', [(0, 9), (16, 7, 12), (28, 0.6, 4), (31, 0, 1.5), (36.5, 0, 6), (36.5, 158, 32), (15.5, 214, 22), (14.4, 252, 4), (15.6, 253, 0.8), (15.6, 259, 0.8), (13.6, 261, 0), (9.5, 261, 0)], 261, (0.90, 0.97, 0.94), 205, ((0.985, 0.965, 0.86), 0.0, (0.9, 0.9, 0.8)),
      cap=(COB, '#d8b878', 11.5, 259, 288, '#a8763a', 0), wall=3.0, floor=9, scuff=1.0)
drink('brukina', D['sika-330']['shape'], 209, PET, 176, ((0.88, 0.82, 0.70), 0.96, (0.80, 0.73, 0.59)), cap=(SCREW, '#e4e1d8', 15.0, 194.5, 210.5, '#e4e1d8', 96), front=(181, 30.4, 91.6), wall=0.4, floor=0.5, pet=1, lobes=5, ribs=[(140, 176, 8.4, 0.7)], paper=1, settle=0.5)
drink('yoghurt', D['sika-330']['shape'], 209, PET, 176, ((0.95, 0.66, 0.68), 0.975, (0.93, 0.56, 0.62)), cap=(SCREW, '#d8246a', 15.0, 194.5, 210.5, '#d8246a', 96), front=(181, 30.4, 91.6), wall=0.4, floor=0.5, pet=1, lobes=5, ribs=[(140, 176, 8.4, 0.7)], paper=1)
drink('lamugin', HOME, 187, PET, 150, ((0.88, 0.64, 0.38), 0.84, (0.80, 0.545, 0.29)), cap=(SCREW, '#2f7d3a', 17.4, 172.5, 188.5, '#2f7d3a', 90), wall=0.4, floor=0.5, pet=1, lobes=5, settle=1.0)


# cans: drawn from one sheet of aluminium, printed all round, a lid seamed on
def can(name, H, r, art):
    b, R = r - 7.5, 49.0
    q = b - 7                           # (its base is a dome, not a cone: the corners of the lines that touch it)
    drink(name, [(0, 10), (q / 6, 10, R), (q / 2, 10 - q * q / (9 * R), R), (5 * q / 6, 10 - q * q / (3 * R), R), (q + 1.5, 10 - q * (0.5 * q + 1.5) / R, 5), (b - 1.6, 0.5, 1.2), (b, 0, 0.8), (b + 1.2, 0.5, 1), (r, 9.5, 7), (r, H - 17, 7), (r - 5.4, H - 5.2, 2.5), (r - 4.2, H - 2.2, 0.8), (r - 4.2, H - 0.4, 0.8), (r - 5.2, H, 0.5), (r - 6.0, H - 0.4, 0)],
          H, (0.01, 0.01, 0.01), H - 14, STOUT, cap=(LID, '#d6d8da', r - 5.6, H - 6.5, H, '#ffffff', 0), front=(2 * math.pi * r, 6.0, H - 12.5), wall=0.3, floor=2, paper=3, can=1, art=art)


can('kola-can', 115, 33.1, 'kola')
can('malt-can', 115, 33.1, 'malt')
can('lager-can', 168, 33.1, 'lager')
can('energy-can', 134, 26.6, 'energy')
vessel('highball', [(0, 2), (24, 1.2, 4), (31, 0, 3), (34.6, 148.4, 0.8)], [(0, 14), (28, 14, 7), (32.7, 148.6, 0.8)], 122, ((0.99, 0.46, 0.07), 0.46, (1.00, 0.36, 0.022)), wall=1.9, floor=13)
vessel('cup-lager', *CUP, 78, DRAWN, glass=PET, wall=0.5, floor=4, pet=1, foam=11)

# what stands by the food (22 Dec 2026): the squeezed and the shaken, cooking oil, and palm oil in bottles that held water
drink('ketchup', [(0, 5), (24, 4, 8), (35, 0.5, 4), (39, 0, 2), (41.5, 5, 6), (40.5, 60, 60), (41, 104, 26), (22, 128, 16), (15.4, 134, 3), (15.4, 146, 1), (14, 147, 0), (10, 147, 0)], 147, PET, 131, ((0.52, 0.022, 0.012), 0.988, (0.60, 0.040, 0.016)),
      cap=(SCREW, '#f1efe8', 17.6, 136, 166, '#f1efe8', 60), front=(76, 16, 96), back=(66, 20, 92), flat=0.62, corner=2.5, wall=0.9, floor=1.4, pet=1, paper=1)
drink('mayo', [(0, 5), (24, 4, 8), (33, 0.5, 4), (36.5, 0, 1.5), (39, 4, 5), (39, 92, 14), (34, 103, 6), (33, 106, 0), (33, 120, 1), (31, 121, 0), (27, 121, 0)], 121, FLINT, 101, ((0.96, 0.93, 0.80), 0.988, (0.94, 0.88, 0.70)),
      cap=(SCREW, '#1f4fa3', 36.0, 107, 124, '#1f4fa3', 110), front=(112, 14, 84), back=(74, 18, 80), wall=2.4, floor=6)
# shito, the black pepper sauce, cooked at home and spooned into a jam jar: the oil has come up through it
drink('shito', [(0, 5), (22, 4, 8), (30, 0.5, 4), (33, 0, 1.5), (36, 4, 5), (36, 70, 12), (31.5, 80, 6), (31, 83, 0), (31, 95, 1), (29, 96, 0), (26, 96, 0)], 96, FLINT, 76, ((0.16, 0.035, 0.006), 0.955, (0.090, 0.026, 0.009)),
      cap=(SCREW, '#b3161d', 33.6, 84, 98.5, '#b3161d', 90), front=(60, 22, 54), wall=2.6, floor=6)
drink('hot-sauce', [(0, 6), (12, 5, 8), (19, 0.5, 3), (21, 0, 1.2), (24, 0, 5), (24.2, 104, 22), (12.4, 134, 14), (11.0, 150, 0), (12.6, 151, 0.6), (12.6, 154, 0.6), (11, 156, 0), (11, 166, 1), (9.5, 167, 0), (7, 167, 0)], 167, FLINT, 132, ((0.86, 0.16, 0.018), 0.93, (0.80, 0.15, 0.014)),
      cap=(SCREW, '#1d7a3c', 13.6, 157, 180, '#1d7a3c', 60), front=(70, 22, 92), wall=2.2, floor=6)
drink('veg-oil', [(0, 8), (12, 6, 9), (30, 0, 5), (35, 1.4, 6), (40, 12, 11), (40, 58, 14), (36.4, 74, 22), (40, 92, 14), (39.4, 98, 1), (39.4, 178, 1), (40, 184, 14), (37, 204, 26), (17.5, 238, 18), *finish(246, 13.4)], 267, PET, 226, ((0.98, 0.715, 0.15), 0.0, (0.96, 0.66, 0.09)),
      cap=(SCREW, '#e8b21c', 17.6, 252.5, 269, '#e8b21c', 90), front=(247, 98.6, 177.4), wall=0.45, floor=0.6, pet=1, lobes=5, ribs=[(18, 54, 9.0, 1.2)], paper=1)
drink('palm-oil', D['water-1500']['shape'], 309, PET, 252, ((0.85, 0.150, 0.005), 0.27, (0.51, 0.068, 0.0035)), cap=(SCREW, '#d8d6cf', 15.0, 294.5, 310.5, '#d8d6cf', 96), wall=0.35, floor=0.5, pet=1, lobes=5,
      ribs=[(26, 136, 14.0, 2.2), (206, 238, 11.0, 1.2)], settle=-0.9)
drink('palm-oil-500', D['water-500']['shape'], 218, PET, 180, ((0.85, 0.150, 0.005), 0.27, (0.51, 0.068, 0.0035)), cap=(SCREW, '#2d62a8', 15.0, 203.5, 219.5, '#2d62a8', 96), wall=0.35, floor=0.5, pet=1, lobes=5, ribs=D['water-500']['ribs'], settle=-0.9)
# the juice machine's tanks: clear moulded plastic, square, standing on the cooler with a lid each (a cap of kind 0: no closure of its own,
# the colour of what covers it). The drinks as they are bottled, 26 cm of them to look through
TANK = [(0, 4), (62, 4, 4), (72, 0, 4), (80, 0, 9), (92.4, 13, 12), (92.4, 232, 12), (80, 245, 3), (76, 245, 0)]
for n, w, st in (('sobolo', ((0.60, 0.016, 0.060), 0.045, (0.22, 0.004, 0.017)), 0.0), ('pine', ((0.99, 0.67, 0.11), 0.66, (1.00, 0.535, 0.052)), 0.35), ('ginger', D['ginger']['what'], 0.35), ('tiger', D['tigernut']['what'], 0.25), ('orange', D['citro-500']['what'], 0.25),
                 ('asaana', D['asaana']['what'], 0.0), ('punch', ((0.74, 0.075, 0.040), 0.14, (0.34, 0.034, 0.022)), 0.0), ('lamugin', D['lamugin']['what'], 0.35)):
    drink(f'tank-{n}', TANK, 245, (0.985, 0.992, 0.990), 226, w, cap=(0, '#8c8f92', 80, 243, 245, '#8c8f92', 0), wall=3.0, floor=6, flat=1.432, corner=8.0, settle=st)
# crown corks by themselves, where they fell by a bottle: its own cap over a sliver of nothing, its own print on it; and one on its back
PUCK = [(0, 0.2), (10, 0.2, 0.5), (13.5, 0, 0.5), (13.8, 1.0, 0.5), (12.0, 4.8, 1), (0, 5.4)]
for n in ('chale-lager', 'osu-stout', 'labadi-gold', 'harmattan-cider', 'kola-glass', 'citro-glass', 'lemon-glass', 'malt-glass'):
    c = D[n]['cap']
    drink(f'crown-{n}', PUCK, 5.4, (0.01, 0.01, 0.01), 1.4, STOUT, cap=(CROWN, c[1], 16.0, 0.3, 7.2, c[5], 21), wall=0.6, floor=1.0, same=n)
drink('crown-back', PUCK[:3] + [(13.6, 0.6, 0.3), (0, 1.0)], 1.0, (0.01, 0.01, 0.01), 0.9, STOUT, cap=(CROWN, '#c9c8c2', 16.0, 6.8, 0.2, '#c9c8c2', 21), wall=0.3, floor=0.3)
# cooking oil by the half litre: what fits a kiosk's shelf
again('veg-oil-500', 'veg-oil', 0.80, ribs=[(14.4, 43.2, 7.2, 1.0)])

# ---------------------------------------------------------------- what a bar pours for a table (Kobina, 22 Dec 2026: "Yes make them")
# the half litre mug: pressed glass, a hand's weight of it, thick in the foot, facets up its sides under a plain band for the lip.
# `handle`: from, to (heights of its ends' middles), how far it stands out, half as wide, half as thick, how square its bow is (2 round)
vessel('mug', [(0, 4), (27, 3, 5), (39.5, 0, 5), (43.4, 11, 9), (43.6, 147.0, 1.6)], [(0, 17.5), (35.4, 17.5, 10), (38.2, 32, 30), (39.4, 147.4, 1.4)], 112, DRAWN, wall=4.4, floor=17.5, foam=22, flutes=(20, 116, 12, 1.9), handle=(35, 113, 35, 8.8, 6.0, 2.9))
# mixed drinks, by what is in them and not by anybody's name for them. `ice`: how many lumps, half as wide (mm), whether they float
# (else they lie on the floor). `straw`: a place low on it and one high (x, y, z), half as thick, its colour, how far its stripe climbs
# in one turn (0: plain). `inside`: slices and leaves, (what, half as wide, half as long, how far round (degrees), how high).
# `under`: what has sunk under the rest: light left after 5 cm, cloud, colour given back, how high it reaches in the middle.
# pack.py finds the room for them all; the shader traces them; what stands over the rim is a mesh (tools/trade/drinks/make.py)
TALL = [(0, 3), (24, 2, 5), (31.0, 0, 4), (33.2, 5, 5), (36.4, 151.0, 0.9)], [(0, 14.5), (29.2, 14.5, 8), (34.3, 151.4, 0.8)]
vessel('sunrise', *TALL, 127, ((0.985, 0.60, 0.085), 0.76, (1.00, 0.47, 0.035)), wall=2.0, floor=14.5, ice=(6, 12.6, 1), straw=((-20, 16.5, 15), (15, 151, 26), 3.0, '#c81f2c', 26),
       under=((0.52, 0.010, 0.012), 0.55, (0.50, 0.012, 0.012), 46))
vessel('mint-cooler', *TALL, 126, ((0.93, 0.965, 0.80), 0.045, (0.70, 0.78, 0.50)), wall=2.0, floor=14.5, ice=(6, 11.6, 1), straw=((21, 16.5, 14), (-14, 151, 26), 3.0, '#2c7a3e', 26),
       inside=(('lime', 19, 1.9, -50, 88), ('lime', 19, 1.9, 118, 52), ('leaf', 9, 15, 20, 44), ('leaf', 8, 14, 175, 104)))
vessel('lagoon', *TALL, 127, ((0.055, 0.50, 0.90), 0.035, (0.03, 0.30, 0.70)), wall=2.0, floor=14.5, ice=(6, 12.6, 1), straw=((-22, 16.5, 12), (12, 151, 27), 3.0, '#f1efe8', 0), under=((0.60, 0.86, 0.74), 0.03, (0.3, 0.6, 0.6), 34))
vessel('sobolo-cooler', *TALL, 124, ((0.62, 0.020, 0.075), 0.10, (0.50, 0.01, 0.05)), wall=2.0, floor=14.5, ice=(6, 12.6, 1), straw=((20, 16.5, 15), (-17, 151, 25), 3.0, '#23211f', 0), inside=(('lime', 19, 1.9, 70, 84),))
vessel('rocks', [(0, 4), (28, 3, 5), (37.5, 0, 5), (41.4, 7, 7), (42.6, 87.0, 1.1)], [(0, 15), (36.0, 15, 9), (39.6, 34, 40), (40.4, 87.4, 1.0)], 50, DRAM, wall=2.4, floor=15, ice=(4, 14.8, 0))
vessel('colada', [(0, 3), (28, 1, 1.5), (33, 0, 0.6), (33.6, 1.3, 0.6), (15, 6.5, 9), (8, 15, 8), (8, 28, 10), (28, 52, 24), (33.4, 84, 40), (28.8, 122, 60), (36.6, 188.0, 0.7)],
       [(0, 40), (12, 41.5, 9), (26.2, 57, 22), (31.8, 84, 40), (27.2, 122, 60), (35.3, 188.4, 0.6)], 166, ((0.97, 0.90, 0.62), 0.975, (0.98, 0.875, 0.56)), wall=1.4, floor=40, foam=7, straw=((-8, 44, 6), (18, 188, -8), 3.4, '#e8b81e', 28))
# the water dispenser's bottle, 19 litres (30 Dec 2026, Kobina: "the dispenser bottle up close must look like the bottled water bottle up close"): the mall's own shape
# of it (tools/mall/home.py `bottle`), clear, two fat rings for the hands and one at the shoulder. `turned`: the same standing on its neck, its label printed to be read so
KEG = [(0, 12), (60, 10, 30), (92, 0, 8), (112, 0, 10), (128, 14, 14), (132.5, 38, 14), (134.5, 78, 10), (145.5, 94, 8), (145.5, 112, 8), (134, 126, 10), (134, 240, 10), (146, 254, 8), (146, 274, 8), (134, 288, 9), (134, 302, 9),
       (147, 316, 8), (147, 334, 14), (118, 362, 30), (68, 378, 40), (29, 392, 14), (27, 398, 4), (31.5, 406, 3), (31.5, 414, 3), (25, 419, 3), (25, 432, 3), (30.5, 436, 2), (30.5, 446, 1), (22, 446, 0)]
for n in ('water-keg', 'water-keg-turned'):
    drink(n, KEG, 446, (0.90, 0.965, 0.985), 352, CLEAR, cap=(SCREW, '#1660c4', 33.0, 405, 448, '#1660c4', 0), front=(290, 126, 238), wall=1.1, floor=1.6, pet=1, paper=1, same='water-1500', turned=n.endswith('turned'))
NAMES = list(D)
# how lively each is: bubbles on the wall, strings of them rising in a poured one
FIZZ = {'chale-lager': 0.5, 'osu-stout': 0.35, 'labadi-gold': 0.5, 'harmattan-cider': 0.7, 'kola-glass': 0.7, 'citro-glass': 0.4, 'lemon-glass': 0.8, 'malt-glass': 0.4, 'citro-500': 0.4, 'kola-500': 0.7, 'sika-330': 0.7, 'beer-glass': 1.0, 'palm-wine': 0.25, 'highball': 0.6, 'cup-lager': 0.9, 'mug': 1.0, 'mint-cooler': 0.8, 'lagoon': 0.6}
# what is pressed into the glass itself (labels.py draws it as relief alone): round it, from, to (mm), how often round
PRESS = {'hb-bitters': (84, 130.5, 141.5, 1), 'hb-silver': (30, 147, 173, 1), 'hb-gin': (58, 136, 146, 1), 'hb-whisky': (62, 107.5, 117, 1), 'hb-schnapps': (52, 133, 152, 1),
         'chale-lager': (0, 17, 25, 2), 'osu-stout': (0, 13, 20, 2), 'labadi-gold': (0, 13, 20.5, 2), 'citro-glass': (0, 13, 21, 2), 'lemon-glass': (0, 13, 21, 2), 'malt-glass': (0, 10.5, 18, 2)}
for _n, (_w, _a, _b, _t) in PRESS.items():
    D[_n]['press'] = (_w or 2 * math.pi * max(p[0] for p in D[_n]['shape']) / _t, _a, _b)
    D[_n]['press_times'] = _t
for _n, _k in (('hb-bitters-375', 0.80), ('hb-bitters-mini', 0.47), ('hb-silver-200', 0.66)):
    D[_n]['press'], D[_n]['press_times'] = tuple(v * _k for v in D[D[_n]['same']]['press']), 1


def table(name):
    """a drink's outline as the page reads it: (N of (r, y, nr, ny)), (NH of (outer r, inner r, nr, ny) by height), all in metres"""
    d = D[name]
    if d['open']:
        k = len(d['inner'])
        out, inn = outline(d['shape'][:-k]), outline(d['shape'][-k:])
        # (up the outside to the rim, over it, down the inside: the two halves meet at the middle sample)
        top, over = out[-1], inn[0]
        m = (top + over) / 2 + np.array([0, 0.5 * np.linalg.norm(top - over)])
        P = np.vstack([sampled(np.vstack([out, [m]]), N // 2), sampled(np.vstack([[m], inn]), N // 2)])
        wall = out
    else:
        wall = pressed(outline(d['shape']), d['ribs'])
        P = sampled(wall, N)
    # by height: the outermost of the wall there, and the inside of it
    H = d['H']
    y = np.linspace(0, H, NH)
    nn = normals(wall)
    low = int(np.argmin(wall[:, 1] - 1e-4 * wall[:, 0]))
    up, un = wall[low:], nn[low:]
    k = np.maximum.accumulate(up[:, 1]) <= up[:, 1] + 1e-6
    up, un = up[k], un[k]
    ro = np.interp(y, up[:, 1], up[:, 0])
    nr, ny = np.interp(y, up[:, 1], un[:, 0]), np.interp(y, up[:, 1], un[:, 1])
    if d['open']:
        inn = outline(d['inner'])
        ri = np.interp(y, inn[:, 1], inn[:, 0])
    else:
        ri = np.maximum(ro - d['wall'] * (1 + 0.5 * (ro < ro.max() * 0.55)), 2.0)
    P = P.copy()
    P[:, :2] /= 1000
    return P, np.column_stack([ro / 1000, ri / 1000, nr, ny])


def cap(name):
    """a closure's outline from under its skirt to the middle of its top, metres"""
    c = D[name]['cap']
    if not c or not c[0]:
        return np.zeros((NC, 4))
    kind, _, r, a, b = c[:5]
    if kind == CROWN and a > b:   # (on its back: up its outside, over its teeth, down into it)
        q = [(10.0, b), (13.4, b + 0.1, 1.5), (r - 0.2, a - 0.2), (r - 0.5, a, 0.1), (r - 3.0, b + 1.6, 1.6), (0, b + 1.3)]
    elif kind == CROWN:
        q = [(r - 0.4, a - 0.2), (r, a, 0.3), (r - 1.4, a + 4.0, 3), (r - 2.6, b - 0.3, 2.2), (0, b)]
    elif kind == SCREW:
        q = [(r - 1.2, a), (r, a + 0.1, 0.3), (r, a + 2.0, 0.2), (r - 0.35, a + 2.2, 0), (r - 0.35, a + 2.7, 0), (r, a + 2.9, 0.2), (r - 0.4, b - 0.1, 1.2), (0, b)]
    elif kind == ROLLON:
        q = [(r - 0.8, a), (r - 0.2, a + 0.1, 0.3), (r - 0.2, a + 11, 0.4), (r - 0.9, a + 11.8, 0.4), (r - 0.2, a + 12.6, 0.4), (r - 0.2, b - 15.5, 0.5), (r - 1.0, b - 14.6, 0.5), (r, b - 13.4, 0.5), (r, b - 0.1, 1.4), (0, b)]
    elif kind == LID:           # (a can's: over the seam from its widest, down inside it, up again to a flat end. It starts a hair inside the wall)
        q = [(r + 1.2, b - 1.9), (r + 1.4, b - 1.1, 0.2), (r + 1.4, b, 0.8), (r - 0.35, b, 0.5), (r - 0.4, b - 1.2, 0.5), (r - 1.7, a - 0.2, 0.7), (r - 3.0, a - 0.2, 0.6), (r - 3.9, a + 1.6, 0.6), (0, a + 1.6)]
    elif kind == WOOD:          # (a turned stopper)
        q = [(r - 1.2, a), (r, a + 0.8, 0.8), (r, b - 2.4, 2.2), (r - 2.4, b, 2.2), (0, b)]
    elif kind == COB:           # (a bit of corn cob, pushed in)
        q = [(r - 2.4, a - 1.0), (r - 0.6, a + 3.5, 3), (r, a + 14, 9), (r - 1.4, b - 2.0, 5), (r - 4.0, b, 2.2), (0, b - 0.6)]
    else:                       # (a foil: over the neck, a lip where the glass has its ring)
        w = outline(D[name]['shape'])
        w = w[(w[:, 1] >= a) & (w[:, 0] > 9)]
        y = np.linspace(a, b - 2.5, 60)
        s = [(float(w[abs(w[:, 1] - v) < 0.8][:, 0].max(initial=r - 0.6)) + 0.45, float(v)) for v in y]
        q = [(s[0][0] - 0.3, a - 0.1), *s, (s[-1][0], b - 0.1, 1.2), (0, b)]
    P = sampled(outline(q, 0.05), NC, 1.2)
    P[:, :2] /= 1000
    return P


if __name__ == '__main__':
    for n in NAMES:
        P, h = table(n)
        ri = h[:, 1]
        d = D[n]
        y = np.linspace(0, d['H'], NH) / 1000
        on = (y >= d['floor'] / 1000) & (y <= d['fill'] / 1000)
        area = math.pi * ri ** 2 * d['flat'] * (1.0 if d['corner'] < 2.1 else 1.12 if d['corner'] < 4 else 1.22)
        print(f"{n:13} {d['H']:4} mm  {P[:, 0].max() * 2000:5.1f} wide  {np.trapezoid(np.where(on, area, 0), y) * 1e6:6.0f} ml")
