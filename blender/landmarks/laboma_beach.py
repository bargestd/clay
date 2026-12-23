"""Laboma Beach, Accra: the row of deep narrow plots of bars and kiosks between the beach road and the sand, the two pool
terraces and the club on the car park, from Kobina's picture 10 (Dec 2026) and the satellite for the plan (look only).
Notes: docs/hero/la-labadi/laboma-beach.md; the plan: blender/lib/beach_plan.py; the parts: blender/lib/beach.py.
BEACH_LOW=1 writes the plain version Low and Medium draw. No real business is named: the lettering is invented.

The ground falls about 5 m from the road to the sand, so every plot steps down it: rooms on the road's side, open bars
in front, each floor on its own plinth. The furniture on the terraces and the sand is the beach layout's (tools/trade).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import bar_looks as BL  # noqa: E402
import beach as K  # noqa: E402
from beach import W, F, S  # noqa: E402
from beach_plan import LABOMA as PL, LABOMA_WALLS as WL  # noqa: E402

K.start("laboma-beach", "laboma")
G = K.on_ground


def rooms(b, wallm, roof, h=2.7, kind="gable", rise=0.9, doors=2, side="u", o=0.4, z=None, trim=None, under=None):
    """a plain block of rooms: doors and windows on its long front, a corrugated roof"""
    f = G(b) if z is None else F(b, z)
    K.plinth(f)
    n = max(1, round((f.w if side == "u" else f.d) / 2.9))
    L0, L1 = (f.u0, f.u1) if side == "u" else (f.v0, f.v1)
    step = (L1 - L0) / n
    hs = [(L0 + step * (i + 0.5) - 0.42, L0 + step * (i + 0.5) + 0.42, 0.0, 2.05) if i % doors == 0 else (L0 + step * (i + 0.5) - 0.55, L0 + step * (i + 0.5) + 0.55, 1.0, 2.0) for i in range(n)]
    t = trim or W.white
    # (its foot's paint and its doors', another at each of them)
    i_ = int(abs(b[0] * 7 + b[1] * 13)) % 6
    P_ = dict(foot=("#2f6f86", "#8a4a34", "#3f7a5a", "#5f4a78", "#b0702a", "#34526b")[i_], line=("#efe6d2", "#e9c04a")[i_ % 2], door=("peel", None, ("#c9762a", "#2f7f8f", "#b8402c", "#e0b23a", "#2f5f86", "#3f8f6a")[i_]))
    if side == "u":
        K.wall(f, "u", f.v0 + 0.09, f.u0, f.u1, 0, h, wallm, t=0.18, holes=hs, trim=t, pane=True, plain=P_)
        K.wall(f, "u", f.v1 - 0.09, f.u0, f.u1, 0, h, wallm, t=0.18, holes=[(a, b_, 1.3, 2.0) for a, b_, _, _ in hs[::2]], trim=t, pane=True, plain=P_)
        for u in (f.u0 + 0.09, f.u1 - 0.09):
            K.wall(f, "v", u, f.v0, f.v1, 0, h, wallm, t=0.18, plain=P_)
    else:
        for u in (f.u0 + 0.09, f.u1 - 0.09):
            K.wall(f, "v", u, f.v0, f.v1, 0, h, wallm, t=0.18, holes=hs if u < 0 else [(a, b_, 1.3, 2.0) for a, b_, _, _ in hs[::2]], trim=t, pane=True, plain=P_)
        for v in (f.v0 + 0.09, f.v1 - 0.09):
            K.wall(f, "u", v, f.u0, f.u1, 0, h, wallm, t=0.18, plain=P_)
    if kind == "gable":
        K.gable(f, f.u0, f.u1, f.v0, f.v1, h, rise, roof, side, under, o, wallm)
    elif kind == "hip":
        K.hip(f, f.u0, f.u1, f.v0, f.v1, h, rise, roof, under, o)
    else:
        K.shed(f, f.u0, f.u1, f.v0, f.v1, h + rise, h, roof, under, o)
        for u in (f.u0, f.u1):
            K.face(f, [(u, f.v0, h), (u, f.v1, h), (u, f.v0, h + rise)], wallm)
        K.wall(f, "u", f.v0 + 0.09, f.u0, f.u1, h, h + rise - 0.05, wallm, t=0.18, solid=False)
    return f


def cabanas(b, n, roofs, posts="cane", side="left", railing="cross", rise=0.45):
    """a strip of small shelters stepping down the slope, each open to the side"""
    for i, q in enumerate(K.split(b, n)):
        f = G(q)
        K.bar(f, h=2.25, back=0.0, posts=posts, railing=None, roof=("shed", roofs[i % len(roofs)]), rise=rise, under="cane" if posts == "cane" else "timber", steps=side,
              step_u=0.0, step_w=1.2, light=i % 2 == 0, roof_o=0.3, every=2.6)
        if railing:
            s = f.u1 - 0.12 if side == "left" else f.u0 + 0.12
            K.rail(f, [(s, f.v0 + 0.12), (s, f.v1 - 0.12)], 0, railing, 0.95)


# ------------------------------------------------------------------------------------------------ the west pool
f = F(PL["westpool"])
f.z = f.range(v0=0)[1] + 0.12
hole = (-5.6, 5.2, -2.0, 3.6)
K.terrace_with(f, (hole[0] - .35, hole[1] + .35, hole[2] - .35, hole[3] + .35), W.white, W.pave, slabs=dict(kind="cement", tint="#cfbf9f", cell=0.5))
K.pool(f, *hole, rim="#e6e3da", tiles="#7fc4e4")
WEST = f
for p, q in (((f.u0 + .1, f.v1), (f.u0 + .1, f.v0 + .1)), ((f.u0 + .1, f.v0 + .1), (0.2, f.v0 + .1)), ((3.6, f.v0 + .1), (f.u1 - .1, f.v0 + .1)), ((f.u1 - .1, f.v0 + .1), (f.u1 - .1, f.v1))):
    K.rail(f, [p, q], 0, "white", 0.85)
K.flight(f, 1.9, f.v0, 3.0, 0, W.conc, "front", rail=W.white)
f = G(PL["west1"])
K.bar(f, bid="salt-air", h=2.8, back=0.45, wallm=W.white, posts="white", railing="white", roof=("hip", "tan2"), rise=1.7, under="timber", counterm=W.bluew, fascia=W.white, text="SALT AIR", board=W.bnavy)
K.deck(S.bars[-1], WEST, (WEST.u0, WEST.u1, WEST.v0, WEST.v1), [hole], "loungers", [(0.1, 3.7, WEST.v0, hole[2])])
f = G(PL["west2"])
K.bar(f, bid="west2", name="WEST HUT", h=2.5, back=0.4, wallm=W.bamboo, posts="cane", railing="cross", roof=("gable", "paleblue"), rise=0.9, under="cane", counterm=W.bamboodk)

# ------------------------------------------------------------------------------------------------ the plots, west to east
rooms(PL["small5"], W.cream, W.rusty, kind="shed", rise=0.4)
f = G(PL["tan2"])
K.bar(f, bid="net-loft", h=2.8, back=0.4, wallm=W.cream, posts="timber", railing="timber", front_rail=True, roof=("gablev", "tan2"), rise=1.5, under="timber", counterm=W.orange, text="THE NET LOFT", board=W.dark)
f = G(PL["bamboo2"])
K.bar(f, bid="bamboo-hut", name="BAMBOO HUT", h=2.4, back=0.4, wallm=W.bamboo, posts="cane", railing="cane", roof=("thatch", "tan"), rise=1.7, counterm=W.bamboodk)
b = PL["dark"]
fr, bk = K.split(b, 2)
rooms(bk, W.block, W.grey, h=3.0, rise=1.3)
f = G(fr)
K.bar(f, bid="anchor-house", h=3.0, storeys=2, h2=2.6, back=0.4, back2=0.4, wallm=W.block, wall2=W.dark, posts="black", posts2="steel", railing="steel", roof=("gablev", "navy"), rise=1.3, under="timber", fascia=W.dark,
      counterm=W.orange, text="ANCHOR HOUSE", board=W.bnavy, fill=W.navy, every=3.4)
f = G(PL["darkfront"])
K.bar(f, h=3.35, back=0.0, posts="timber", railing="timber", roof=("shed", "paleblue"), rise=0.5, under="timber", every=3.0,   # (clear of heads on Anchor House's steps)
      clear=[(-2.7, 0.6, f.v1 - 2.6, f.v1)])                    # (the landing before them: no table there)
rooms(PL["tanback"], W.cream, W.tan, rise=1.4)
f = G(PL["yardbar"])
K.bar(f, bid="the-yard", h=2.7, back=0.5, wallm=W.pinkw, posts="timber", railing="timber", roof=("gable", "rusty"), rise=1.1, under="timber", counterm=W.pinkw, text="THE YARD", board=W.bred)
cabanas(PL["yardstrip"], 4, ("paleblue", "zinc", "tan2", "zincold"))
cabanas(PL["strip5"], 5, ("green", "greenold", "green", "zinc", "greenold"), posts="green", railing="timber")
f = G(PL["big"])
K.bar(f, bid="moonrise", h=3.0, storeys=2, h2=2.6, back=0.5, back2=0.45, wallm=W.white, wall2=W.pinkw, posts="white", railing="white", roof=("hip", "grey"), rise=1.6, under="timber", fascia=W.white,
      counterm=W.orange, counters=[(-6.5, 3.5)], text="MOONRISE", text2="FOOD   DRINKS   MUSIC", board=W.dark, every=3.6)
f = G(PL["bigkiosk"])
K.bar(f, bid="bigkiosk", name="THATCH KIOSK", h=2.4, back=0.45, wallm=W.bamboo, posts="cane", railing="cane", roof=("thatch", "tan"), rise=1.8, counterm=W.bamboo)
fr, bk = K.split(PL["tan7"], 2)
rooms(bk, W.cream, W.tan2, rise=1.0, side="u")
f = G(fr)
K.bar(f, bid="tan7", name="TAN BAR", h=2.8, back=0.4, wallm=W.cream, posts="timber", railing="cane", roof=("gablev", "tan"), rise=1.3, under="timber", counterm=W.bamboo)
f = G(PL["dark7"])
K.bar(f, bid="night-heron", h=2.6, back=0.4, wallm=W.dark, posts="timber", railing="timber", roof=("shed", "navy"), rise=0.5, under="timber", counterm=W.orange, text="NIGHT HERON", board=W.dark)
cabanas(PL["hut7a"], 2, ("tan", "rusty"))
cabanas(PL["hut7b"], 3, ("zinc", "paleblue", "tan2"), side="left")
fr, bk = K.split(PL["tan8"], 2)
rooms(bk, W.cream, W.tan2, rise=1.5, h=2.8)
f = G(fr)
K.bar(f, bid="seagrape", h=2.9, back=0.4, wallm=W.cream, posts="white", railing="white", front_rail=True, roof=("hip", "tan"), rise=1.7, under="timber", counterm=W.cream, counters=[(-5.5, 2.0)], text="SEAGRAPE", board=W.paint, every=3.8)
f = G(PL["hut8"])
K.bar(f, bid="hut8", name="CANE HUT", h=2.4, back=0.4, wallm=W.bamboo, posts="cane", railing="cross", roof=("gablev", "zincold"), rise=1.1, under="cane", counterm=W.bamboo, fill=W.bamboo)
fr, bk = K.split(PL["green9"], 2)
rooms(bk, W.white, W.greenold, rise=1.0, side="u")
f = G(fr)
K.bar(f, bid="green-turtle", h=2.8, back=0.4, wallm=W.white, posts="green", railing="timber", roof=("gablev", "greenold"), rise=1.0, under="timber", counterm=W.paint, fill=W.greenold, text="GREEN TURTLE", board=W.paint)
# the long red roof: a hall at the road, an open gallery under the same roof towards the sea
fr, md, bk = K.split(PL["red10"], 3)
rooms(bk, W.pinkw, W.red, h=3.0, rise=1.3, side="v", o=0.3)
f = G(md)
K.bar(f, bid="red-roof", name="RED ROOF", h=3.0, back=0.5, wallm=W.pinkw, posts="white", railing=None, side_walls=1.0, roof=("gablev", "red"), rise=1.3, under="timber", counterm=W.pinkw, steps=None, roof_o=0.3, fill=W.pinkw)
f2 = G(fr)
K.flight(f, 0, f.v0, 3.2, 0, W.floorg, "front", to=f2.z - f.z)
K.bar(f2, h=3.0, back=0.0, posts="white", railing="white", front_rail=True, roof=("gablev", "red"), rise=1.3, under="timber", roof_o=0.3, fill=W.red, text="RED ROOF", board=W.bred)
S.bars[-1]["lamps"] += S.cur["lamps"]
K.floor(S.bars[-1], f2.u0, f2.u1, f2.v0, f2.v1, 0.0, [(-0.8, 0.8, f2.v0, f2.v1), (-1.8, 1.8, f2.v1 - 1.9, f2.v1)], f=f2)

# ------------------------------------------------------------------------------------------------ the pool terrace of the picture
f = F(PL["poolterrace"])
f.z = f.range(v0=f.v1 - 6)[1] + 0.1
# a deep pool running back from the sand and to its left a small shallow one, wide blue-green copings, the terrace a
# rendered wall to the sand (their sizes read off Kobina's tenth picture with its camera worked out from its own lines:
# fence to board wall 23 m, here the 18 m of the satellite picture's terrace)
hole, small = (2.2, 7.2, -6.6, 5.8), (-3.0, 0.5, 1.4, 5.8)
RIM = 0.85
bays = dict(kind="cement", tint="#b0ab9f", cell=0.5, rough=0.85, vary=0.09)
K.terrace_with(f, (small[0] - RIM, hole[1] + RIM, hole[2] - RIM, hole[3] + RIM), K.A.op("render", "#b9aa92", rough=0.9, wear=0.6), W.floorg, slabs=bays)
K.pool(f, *hole, c=RIM, rim="#45a3a8", tiles="#127a4c")
K.pool(f, *small, depth=0.7, c=RIM, rim="#45a3a8", tiles="#1c7f55")
K.paved(f, [(small[0] - RIM, hole[0] - RIM, hole[2] - RIM, small[2] - RIM)], W.floorg, bays)
TERR = f
# the board fence along the sand and the west side, the red-brown board wall behind
P = lambda u, v: f.P(u, v)[:2]


TK = K.Kit(f, K.LOW, 977)


def boards(u0, v0, u1, v1, h, m, tint, gap, z=0.0):
    """boards laid flat between posts, on the terrace's own level, seen from both sides: each a board of the scan"""
    l = ((u1 - u0) ** 2 + (v1 - v0) ** 2) ** 0.5
    n = max(1, round(l / 2.1))
    at = lambda t, zz: (u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, z + zz)
    S.c.face([f.P(*at(0, 0)), f.P(*at(1, 0)), f.P(*at(1, h)), f.P(*at(0, h))], S.X)
    for i in range(n + 1):
        p = at(i / n, 0)
        K.sq_post(f, p[0], p[1], z, z + h + 0.05, 0.05, W.timber, solid=False)
    if K.LOW:
        K.face(f, [at(0, 0.05), at(1, 0.05), at(1, h), at(0, h)], m)
        return
    k = round(h / 0.215)
    side = ((v1 - v0) / l, (u0 - u1) / l, 0)
    for j in range(k):
        for i in range(n):
            TK.board(at(i / n, h / k * (j + 0.5) + 0.03), at((i + 1) / n, h / k * (j + 0.5) + 0.03), side, h / k - gap, 0.022, "grey", tint, ch=0.0, ends=False, back=True)


honey = K.A.op("wood", "#c27a30", rough=0.65, wear=0.2)
boards(f.u0 + .1, f.v0 + .1, 12.1, f.v0 + .1, 1.75, honey, "#c9802f", 0.016)
boards(f.u0 + .1, f.v0 + .1, f.u0 + .1, f.v1 - .1, 1.75, honey, "#c9802f", 0.016)
rb = K.A.op("wood", "#8f3c0c", rough=0.7, wear=0.2)                    # (measured off the picture: (113, 39, 4); "#a8380f" came out red)
boards(f.u0 + .1, f.v1 - .1, 11.0, f.v1 - .1, 2.0, rb, "#8f3c0c", 0.004)
TK.done("terrace_boards")
K.box(f, 10.2, 12.5, 0.0, 0.6, 0.0, 1.2, W.dark, solid=True)                       # the waiters' dark brown counter
K.flight(f, f.u1, -7.3, 2.8, 0, W.conc, "right")
K.flight(f, f.u1, 6.9, 2.8, 0, W.conc, "right")
TZ = f.z
# before it on the sand a bamboo booth under pale blue zinc, and at the fence's corner a counter of old boards
f = F((110.75, -14.2, 2.0, 1.9, -14))
f.z = f.range()[1] + 0.02
k = K.plain_kit(f)
k.f = f
for u, v, h in ((-0.95, -0.9, 2.2), (0.95, -0.9, 2.2), (-0.95, 0.9, 2.55), (0.95, 0.9, 2.55)):
    K.sq_post(f, u, v, -0.5, h, 0.045, W.timber, solid=False)
K.shed(f, -0.95, 0.95, -0.9, 0.9, 2.2, 2.55, K.A.op("zinc", "#6f949c", wear=0.3, rough=0.6, metal=0.2), W.timber, 0.35)
for v, n in ((-0.92, -1), (0.92, 1)):
    k.wall_boards(-0.9, 0.9, v, -0.1, 0.98, "pale", w=0.085, t=0.015, tint="#dcb958", n=(0, n, 0), gap=0.002)
for u, n in ((-0.97, -1), (0.97, 1)):
    k.wall_boards(-0.88, 0.88, u, -0.1, 0.98, "pale", w=0.085, t=0.015, tint="#d2ad50", n=(n, 0, 0), u_axis=False, gap=0.002)
k.top_boards(-1.12, 1.12, -1.14, -0.5, 1.03, "grey", w=0.16, tint="#33271f", over=0.03)
K.box(f, -1.0, 1.0, -1.0, 1.0, -0.3, 1.03, None, solid=True)
f = F((104.3, -19.0, 2.2, 1.1, 2))
f.z = f.range()[1] + 0.02
k.f = f
for v, n in ((-0.55, -1), (0.55, 1)):
    k.wall_boards(-1.1, 1.1, v, -0.15, 0.96, "grey", w=0.1, t=0.02, tint="#a08a6c", n=(0, n, 0))
for u, n in ((-1.1, -1), (1.1, 1)):
    k.wall_boards(-0.55, 0.55, u, -0.15, 0.96, "grey", w=0.1, t=0.02, tint="#94805f", n=(n, 0, 0), u_axis=False)
k.top_boards(-1.16, 1.16, -0.62, 0.62, 1.0, "grey", w=0.14, tint="#8a7458", over=0.04)
K.box(f, -1.1, 1.1, -0.55, 0.55, -0.3, 1.0, None, solid=True)
f = G(PL["poolbar"])
K.bar(f, bid="poolbar", name="POOL BAR", h=3.0, back=0.5, wallm=W.block, posts="conc", railing=None, roof=("gable", "grey"), rise=1.0, under="timber", counterm=W.block, counters=[(-9.5, -3.0), (2.0, 8.5)], every=3.8, steps=None, step_u=11.6, step_w=1.8, fill=W.block)
K.deck(S.bars[-1], TERR, (TERR.u0, TERR.u1, TERR.v0, TERR.v1), [hole, small], "tables", [(12.2, TERR.u1, TERR.v0, -6.0), (12.2, TERR.u1, 5.6, TERR.v1)], m=0.95, rim=0.2)
print("pool bar over its terrace", round(f.z - TZ, 2), "m, its steps", round(K.flight(f, 11.6, f.v0, 1.8, 0, W.conc, "front", to=TZ - f.z), 2), "m out of", round(f.v0 - F(PL["poolterrace"]).v1 + 13.7 - f.v0, 2))

# ------------------------------------------------------------------------------------------------ east of the pool
# bamboo kiosks under pale blue zinc, the dark two-storey bar of steel lattice behind them
q = K.split(PL["row12"], 3)
for i, b in enumerate(q[:2]):
    l, r = K.split(b, 2, "u")
    for j, k_ in enumerate((l, r)):
        x, y, w, d, a = k_
        f = G((x, y, w - 1.3, d - 2.4, a))
        K.bar(f, bid=f"kiosk-{i * 2 + j + 1}", name="KIOSK", h=2.25, back=0.35, wallm=W.bamboo, posts="cane", railing=None, roof=("shed", ("paleblue", "zinc")[(i + j) % 2]), rise=0.5, under="cane", counterm=W.bamboo,
              counters=[(f.u0, f.u1)], window=False, light=False, steps="front", step_w=1.2)
rooms(q[2], W.block, W.zincold, rise=0.5, kind="shed")
fr, bk = K.split(PL["grey12"], 2)
f = G(fr)
K.bar(f, bid="the-lattice", h=3.0, storeys=2, h2=2.7, back=0.4, back2=0.35, wallm=W.dark, wall2=W.black, posts="steel", railing="steel", roof=("shed", "tan2"), rise=0.7, under="timber", counterm=W.dark, text="THE LATTICE", board=W.black, every=2.8)
if not K.LOW:                                               # the lattice screens of its upper floor
    z = 3.12 + 1.75
    for i in range(8):
        for s in (-1, 1):
            u = f.u0 + 0.08 + (f.w - 0.16) * (i + 0.5) / 8
            K.beam(f, (u - s * 0.5, f.v0 + 0.08, z), (u + s * 0.5, f.v0 + 0.08, z + 0.85), 0.018, W.steel)
    K.beam(f, (f.u0, f.v0 + 0.08, z), (f.u1, f.v0 + 0.08, z), 0.025, W.steel)
# behind it the frame of a building not finished: columns, two slabs, block infill in part
f = G(bk)
K.plinth(f)
for i in range(3):
    for j in range(4):
        u, v = f.u0 + .2 + (f.w - .4) * i / 2, f.v0 + .2 + (f.d - .4) * j / 3
        K.box(f, u - .16, u + .16, v - .16, v + .16, 0, 6.1 if j else 3.0, W.conc, solid=True)
        if j and not K.LOW:                                  # starter bars
            for k in range(4):
                K.beam(f, (u + (.1, -.1, -.1, .1)[k], v + (.1, .1, -.1, -.1)[k], 6.1), (u + (.12, -.1, -.13, .1)[k], v + (.1, .13, -.1, -.12)[k], 6.75), 0.009, W.steel)
K.box(f, f.u0, f.u1, f.v0, f.v1, 3.0, 3.18, W.conc, ground=True)
K.box(f, f.u0, f.u1, f.v0 + f.d / 3 - .1, f.v1, 5.95, 6.1, W.conc)
K.wall(f, "u", f.v1 - .2, f.u0, f.u1, 0, 3.0, W.block, t=0.18, holes=[(-2.6, -1.4, 1.0, 2.2), (1.0, 2.4, 0.0, 2.2)])
K.wall(f, "v", f.u1 - .2, f.v0, f.v1, 0, 3.0, W.block, t=0.18, holes=[(-3, -1.8, 1.0, 2.2), (2, 3.2, 1.0, 2.2)])
K.wall(f, "v", f.u0 + .2, 0.5, f.v1, 0, 3.0, W.block, t=0.18, holes=[(2, 3.2, 1.0, 2.2)])
K.wall(f, "u", f.v1 - .2, f.u0, f.u1, 3.18, 5.2, W.block, t=0.18, holes=[(-2.6, -1.4, 4.1, 5.2), (1.0, 2.4, 4.1, 5.2)])

f = G(PL["tilt1"])
K.bar(f, bid="cold-water", h=2.4, back=0.45, wallm=W.yellow, posts="timber", railing=None, roof=("shed", "zincold"), rise=0.5, under="timber", counterm=W.yellow, text="COLD WATER", board=W.bred)
f = G(PL["tilt2"])
K.bar(f, bid="tilt2", name="ROUND THE CORNER", h=2.5, back=0.4, wallm=W.bamboo, posts="cane", railing="cross", roof=("thatch", "tan"), rise=2.0, counterm=W.bamboodk)
rooms(PL["hutn1"], W.block, W.rusty, rise=0.8)
rooms(PL["hutn2"], W.cream, W.zincold, rise=0.4, kind="shed")
x, y, w, d, a = PL["white13"]                                  # (the front deep enough for the stair)
q = F(PL["white13"])
fr, bk = (*q.P(0, -d / 2 + 4.75)[:2], w, 9.5, a), (*q.P(0, d / 2 - 3.2)[:2], w, 6.4, a)
rooms(bk, W.white, W.zinc, rise=0.8, h=3.0)
f = G(fr)
K.bar(f, bid="palm-court", h=2.9, storeys=2, h2=2.6, back=0.45, back2=0.5, wallm=W.white, posts="white", railing="steel", roof=("shed", "zinc"), rise=0.4, under="timber", fascia=W.white, counterm=W.white, text="PALM COURT", board=W.bnavy)
fr, bk = K.split(PL["tan13"], 2)
rooms(bk, W.cream, W.tan, rise=1.1)
f = G(fr)
K.bar(f, bid="tan13", name="EAST BAR", h=2.8, back=0.45, wallm=W.cream, posts="timber", railing="cane", roof=("gablev", "tan2"), rise=1.2, under="timber", counterm=W.orange)
for i, b in enumerate(K.split(PL["cabins13"], 5)):          # a row of small cabins, each with its door to the side and its own roof
    x, y, w, d, a = b
    rooms((x, y, w, d - 0.9, a), (W.white, W.bluew, W.yellow, W.pinkw, W.white)[i], (W.zinc, W.tan2, W.grey, W.zinc, W.tan2)[i], h=2.4, rise=0.5, kind="shed", o=0.25, side="v")

# ------------------------------------------------------------------------------------------------ the club on the car park
f = G(PL["clubnorth"])
K.bar(f, bid="clubnorth", name="CLUB NORTH", h=3.1, back=0.5, wallm=W.white, posts="white", railing=None, roof=("hip", "tan2"), rise=1.7, under="timber", counterm=W.navy, counters=[(-5.0, 2.5)], fascia=W.white, every=3.2)
x, y, w, d, a = PL["clubeast"]
f = G((x, y, d, w, a - 90))
K.bar(f, bid="clubeast", name="CLUB EAST", h=3.0, back=0.5, wallm=W.cream, posts="white", railing=None, roof=("hip", "tan"), rise=1.5, under="timber", counterm=W.cream, fascia=W.white, every=3.2)
x, y, w, d, a = PL["clubwest"]
f = G((x, y, d, w, a + 90))
K.bar(f, bid="clubwest", name="CLUB WEST", h=2.8, back=0.45, wallm=W.cream, posts="white", railing=None, roof=("gable", "tan2"), rise=0.9, under="timber", counterm=W.cream, counters=[(-5.0, 0.0)], fascia=W.white, every=3.2)
x, y, w, d, a = PL["clubhall"]
f = G((x, y, w, d, a + 180))
K.bar(f, bid="clubhall", name="CLUB HALL", h=3.4, back=0.6, wallm=W.white, posts="white", railing=None, roof=("hip", "tan"), rise=2.4, under="timber", counterm=W.navy, fascia=W.white, every=3.4)
x, y, w, d, a = PL["clubpool"]
f = F((x, y, w + 2.4, d + 2.4, a))
f.z = f.range()[1] + 0.14
hole = (-2.0, 2.0, -3.1, 4.7)
K.terrace_with(f, (hole[0] - .35, hole[1] + .35, hole[2] - .35, hole[3] + .35), W.white, W.pave, slabs=dict(kind="terrazzo", tint="#d9c6a4", cell=0.6))
K.pool(f, *hole, rim="#c4805c", tiles="#8fd3de")
K.deck(S.bars[-1], f, (f.u0, f.u1, f.v0, f.v1), [hole], "loungers")
# (the court between the four halls, paved as the ground lies: under their plinths' feet a hand's width)
K.court(f, [(-9.85, f.u0, -9.7, 6.45), (f.u0, 3.97, -9.7, f.v0), (f.u0, 3.97, f.v1, 6.45)], dict(kind="cement", tint="#c4b79d", cell=0.5, vary=0.08), W.pave)
for i, b in enumerate(K.split(PL["clubcabins"], 4)):
    x, y, w, d, a = b
    rooms((x, y, w, d - 0.6, a), W.cream, (W.tan2, W.tan)[i % 2], h=2.4, rise=0.7, o=0.2, kind="shed", side="v")
# polytanks behind the plots
for (x, y, n) in ((-63, 16.6, 2), (28.5, 9.5, 1), (62, 8, 1), (108.5, 9.5, 2)):
    f = F((x, y, 3, 3, 0), K.H(x, y))
    K.tank_frame(f, 0, 0, min(f.range()[0], 0) - 0.4, 2.4, n)

# ------------------------------------------------------------------------------------------------ the yard behind the car park
# what closes picture 10's view over the cars: a block of flats left unfinished, four floors of frame and infill in bare
# cement plaster with a lower wing, a long planked shed before it, two dark containers by the tar road. Places and sizes
# from the picture with its camera; the track to the shore keeps the shed some metres west of where the picture has it.
CEM, CEMD = K.A.op("render", "#b3a78e", rough=0.92, wear=0.55), K.A.op("concrete", "#a89e8b", wear=0.3)


def cast(f, u0, u1, v0, v1, z, hole=None, t=0.18):
    """a cast floor, with a stair's hole (u0, u1, v0, v1) left in it"""
    parts = [(u0, u1, v0, v1)]
    if hole:
        a, b, c, d = hole
        parts = [(u0, a, v0, v1), (b, u1, v0, v1), (a, b, v0, c), (a, b, d, v1)]
    for a, b, c, d in parts:
        if b - a > 0.03 and d - c > 0.03:
            K.box(f, a, b, c, d, z - t, z, CEMD, W.floorg, ground=True)


def rawstair(f, u0, u1, vf, vt, z0, z1, over=False):
    """cast steps from floor to floor, no rail on them yet; nobody walks in under them. `over`: over another flight, whose
    head is under this one's: open at that end"""
    n = 6 if K.LOW else round((z1 - z0) / 0.172)
    run, r = vt - vf, (z1 - z0) / n
    for i in range(n):
        top = z0 + r * (i + 1)
        K.box(f, u0, u1, vf + run * i / n, vf + run * (i + 1) / n, max(z0, top - r - 0.17), top, CEMD)
    S.c.face([f.P(u0, vf, z0), f.P(u1, vf, z0), f.P(u1, vt, z1), f.P(u0, vt, z1)], S.L)
    for u in (u0, u1):
        K.solid_face(f, [(u, vf, z0), (u, vt, z0), (u, vt, z1 - 0.13)])
    if not over:
        K.solid_face(f, [(u0, vt, z0), (u1, vt, z0), (u1, vt, z1 - 0.13), (u0, vt, z1 - 0.13)])


def storey(f, r, z, h, holes, cols, hole=None, base=True):
    """one floor of it: its columns, its walls with the holes left in them (each side's: front, back, left, right), the beams
    over them and the slab they carry"""
    u0, u1, v0, v1 = r
    top = z + h
    for u, v in cols:
        K.box(f, u - 0.15, u + 0.15, v - 0.15, v + 0.15, z, top - 0.18, CEMD, solid=True)
    for side, (axis, at, a, b) in zip(("front", "back", "left", "right"), (("u", v0 + 0.13, u0, u1), ("u", v1 - 0.13, u0, u1), ("v", u0 + 0.13, v0, v1), ("v", u1 - 0.13, v0, v1))):
        q = holes.get(side)
        if q is not None:
            K.wall(f, axis, at, a, b, z, top - 0.5, CEM, t=0.2, holes=[(p, o, z + lo, z + hi) for p, o, lo, hi in q])
        if axis == "u":
            K.box(f, a, b, at - 0.12, at + 0.12, top - 0.5, top - 0.18, CEMD)
        else:
            K.box(f, at - 0.12, at + 0.12, a, b, top - 0.5, top - 0.18, CEMD)
    cast(f, u0 - 0.06, u1 + 0.06, v0 - 0.06, v1 + 0.06, top, hole)


def starters(f, u, v, z):
    """the bars left standing out of a column's head for the floor that never came"""
    if not K.LOW:
        for i, (a, b) in enumerate(((0.1, 0.1), (-0.1, 0.1), (-0.1, -0.1), (0.1, -0.1))):
            K.beam(f, (u + a, v + b, z), (u + a * (1.0 + 0.3 * (i % 2)), v + b * 1.15, z + 0.62 + 0.07 * i), 0.009, W.steel)


f = G((26.8, 171.5, 13.3, 11.0, 23))
K.plinth(f, W.block, W.floorg)
SH, WELL = 3.1, (-6.2, -5.0, -2.4, 2.1)
grid = [(u, v) for u in (-6.45, -2.1, 2.1, 6.45) for v in (-5.3, 0.0, 5.3)]
for s in range(3):
    fr = [(-4.1, -3.3, 0.9, 2.45), (-0.6, 1.1, 0.0 if s == 0 else 0.3, 2.6), (3.3, 5.2, 0.55, 2.6)]
    storey(f, (f.u0, f.u1, f.v0, f.v1), s * SH, SH, {
        "front": fr, "back": [(-4.2, -2.9, 0.9, 2.3), (-0.8, 0.8, 0.9, 2.3), (3.2, 4.6, 0.9, 2.3)], "left": [(-4.4, -3.2, 0.9, 2.3), (2.6, 4.2, 0.9, 2.3)],
        "right": [(-1.6, -0.5, 0.0, 2.2)] if s else [(-1.6, -0.5, 0.0, 2.2), (2.4, 3.9, 0.9, 2.3)]}, grid, (WELL[0], WELL[1], WELL[2] + 0.5, WELL[3]))
    rawstair(f, *WELL, s * SH, (s + 1) * SH, s > 0)
    # (the rooms' walls: from outside no window is looked through to the other side)
    K.wall(f, "u", 0.7, -4.7, f.u1 - 0.24, s * SH, (s + 1) * SH - 0.18, W.block, t=0.16, holes=[(-3.9, -3.0, s * SH, s * SH + 2.1), (3.6, 4.5, s * SH, s * SH + 2.1)])
    K.wall(f, "v", 1.9, f.v0 + 0.24, f.v1 - 0.24, s * SH, (s + 1) * SH - 0.18, W.block, t=0.16, holes=[(-1.0, -0.1, s * SH, s * SH + 2.1), (1.3, 2.2, s * SH, s * SH + 2.1)])
# (its fourth floor over part of it, open at a corner; bars where the rest was to go up)
z = 3 * SH
storey(f, (-5.6, 5.1, f.v0, 2.6), z, 3.0, {"front": [(-5.3, -3.6, 0.0, 2.5), (-0.6, 1.1, 0.2, 2.5), (3.8, 4.8, 0.3, 2.5)], "back": [(-5.3, -3.6, 0.0, 2.3), (0.4, 2.0, 0.0, 2.2)], "right": [(-3.2, -1.4, 0.9, 2.3)]},
       [(u, v) for u in (-5.42, -2.1, 2.1, 4.92) for v in (f.v0 + 0.2, -1.4, 2.4)])
K.wall(f, "u", -1.4, -3.3, 4.8, z, z + 2.82, W.block, t=0.16, holes=[(2.6, 3.5, z, z + 2.1)])
for u, v in ((-6.45, 5.3), (-2.1, 5.3), (2.1, 5.3), (6.45, 5.3), (6.45, 0.0)):
    starters(f, u, v, z)
for u in (-5.42, -2.1, 2.1, 4.92):
    starters(f, u, f.v0 + 0.2, z + 3.0)
K.flight(f, 0.25, f.v0, 2.2, 0, W.conc, "front")
K.outline(f, f.u0 - 0.5, f.u1 + 0.5, f.v0 - 2.0, f.v1 + 0.5)
# the wing at its right, a floor lower
g = F((36.7, 175.4, 8.2, 9.0, 23), f.z)
K.plinth(g, W.block, W.floorg)
grid = [(u, v) for u in (0.2, 3.92) for v in (-4.3, 0.0, 4.3)]
for s in range(3):
    storey(g, (g.u0, g.u1, g.v0, g.v1), s * SH, SH, {"front": [(-3.8, -2.7, 1.1, 2.45), (0.6, 1.5, 0.3, 2.6)], "back": [(-3.2, -1.8, 0.9, 2.3), (1.0, 2.6, 0.9, 2.3)], "right": [(-3.0, -1.6, 0.9, 2.3), (1.4, 2.9, 0.9, 2.3)]}, grid)
    K.wall(g, "u", 0.3, g.u0 + 0.05, g.u1 - 0.24, s * SH, (s + 1) * SH - 0.18, W.block, t=0.16, holes=[(-1.6, -0.7, s * SH, s * SH + 2.1)])
for u, v in grid:
    starters(g, u, v, 3 * SH)
K.outline(g, g.u0, g.u1 + 0.5, g.v0 - 0.5, g.v1 + 0.5)
# blocks stacked by its door, what is left of a sand heap's boards
for u, v, w, d, h in ((-4.6, -7.4, 1.4, 0.9, 1.1), (-3.0, -7.6, 1.4, 0.9, 0.7), (4.4, -7.2, 0.95, 1.4, 0.9)):
    q = f.g(u, v)
    K.box(f, u - w / 2, u + w / 2, v - d / 2, v + d / 2, q - 0.1, q + h, W.block, solid=True)
# the long shed of planks, cream posts down it
f = G((34.0, 160.0, 18.4, 5.0, 23), 0.08)
K.plinth(f, W.conc, W.floorg)
PLANK, POSTC = K.A.op("wood", "#5d4231", rough=0.8, wear=0.35), K.A.op("render", "#d8c79c", rough=0.8, wear=0.4)
K.wall(f, "u", f.v0 + 0.06, f.u0, f.u1, 0, 2.45, PLANK, t=0.08, holes=[])
K.wall(f, "u", f.v1 - 0.06, f.u0, f.u1, 0, 2.7, PLANK, t=0.08, holes=[(-6.2, -5.1, 0.0, 2.05)])
for u in (f.u0 + 0.06, f.u1 - 0.06):
    K.wall(f, "v", u, f.v0, f.v1, 0, 2.45, PLANK, t=0.08)
    K.face(f, [(u, f.v0, 2.45), (u, f.v1, 2.45), (u, f.v1, 2.7)], PLANK)
n = 10 if K.LOW else 20
for i in range(n + 1):
    u = f.u0 + 0.08 + (f.w - 0.16) * i / n
    for v, h in ((f.v0 + 0.0, 2.46), (f.v1 - 0.0, 2.7)):
        if not (v > 0 and -6.3 < u < -5.0):
            K.box(f, u - 0.07, u + 0.07, v - 0.035, v + 0.035, 0, h, POSTC, bottom=False)
K.shed(f, f.u0, f.u1, f.v0, f.v1, 2.5, 2.75, K.A.op("zinc", "#7a6350", wear=0.45, rough=0.6, metal=0.2), W.timber, 0.35)
K.outline(f, f.u0 - 0.4, f.u1 + 0.4, f.v0 - 0.4, f.v1 + 0.4)


def container(box, colour):
    """a 20 foot steel box: corrugated sides between its frame, two doors with their rods at one end"""
    f = G(box, 0.1)
    m, e = K.A.op("ribbed", colour, wear=0.45, rough=0.6, metal=0.2), K.A.op("metal", colour, rough=0.6, metal=0.2, wear=0.4)
    a, b, h = 3.03, 1.22, 2.59
    K.box(f, -a + 0.05, a - 0.05, -b + 0.05, b - 0.05, -0.25, h - 0.06, m, solid=True)
    for u in (-a, a - 0.14):
        for v in (-b, b - 0.14):
            K.box(f, u, u + 0.14, v, v + 0.14, -0.3, h, e)
        for z in (0.0, h - 0.13):
            K.box(f, u, u + 0.14, -b, b, z, z + 0.13, e)
    for v in (-b, b - 0.09):
        for z in (0.0, h - 0.11):
            K.box(f, -a, a, v, v + 0.09, z, z + 0.11, e)
    K.box(f, a - 0.05, a - 0.02, -b + 0.14, b - 0.14, 0.13, h - 0.13, e)
    if not K.LOW:
        for v in (-0.85, -0.3, 0.3, 0.85):
            K.beam(f, (a + 0.01, v, 0.16), (a + 0.01, v, h - 0.16), 0.018, W.steelw)
        K.box(f, a - 0.03, a - 0.005, -0.012, 0.012, 0.13, h - 0.13, W.black)
    K.outline(f, -a - 0.4, a + 0.4, -b - 0.4, b + 0.4)


container((15.5, 140.5, 6.1, 2.5, 36), "#26313f")
container((25.6, 147.8, 6.1, 2.5, 38), "#2d2f33")



def lightpole(x, y, ways, h=7.4):
    """a steel pole with a flood or two on a short arm, `ways` the compass degrees they face: the cars have light at night"""
    f = G((x, y, 0.5, 0.5, 0))
    K.box(f, -0.24, 0.24, -0.24, 0.24, -0.5, 0.16, W.conc, solid=True)
    K.round_post(f, 0, 0, 0.1, h, 0.062, W.steelw, seg=10)
    K.outline(f, -0.5, 0.5, -0.5, 0.5)
    t = math.radians(BL.FLOOD_TILT)
    for way in ways:
        q = F((x, y, 0.5, 0.5, 180 - way), f.z)
        K.box(q, -0.035, 0.035, -0.42, 0.04, h - 0.07, h, W.steelw, bottom=True)
        k = K.plain_kit(q)
        BL.floodlight(k, 0, -0.36, h)
        S.bars[-1]["floods"].append((q, 0, -0.52, h + 0.17))
        # (the same head as one lit face and its back, for afar and for Low: just inside the fitting's own box)
        c = (0.0, -0.46 - 0.05 * math.cos(t), h + 0.17 - 0.05 * math.sin(t))
        at = lambda u, b, d: (c[0] + u, c[1] + b * -math.sin(t) - d * math.cos(t), c[2] + b * math.cos(t) - d * math.sin(t))
        for d, m, w in ((-0.004, BL.FLOOD_LIT, 1), (-0.05, W.black, -1)):
            K.face(q, [at(-0.145 * w, -0.11, d), at(0.145 * w, -0.11, d), at(0.145 * w, 0.11, d), at(-0.145 * w, 0.11, d)], LAMPM if m is BL.FLOOD_LIT else m)


LAMPM = K.A.op("lamp", "#f2f5ff")
lightpole(62.4, 58.5, (40, 325))
lightpole(60.2, 116.2, (135, 250))
lightpole(34.6, 99.7, (352, 205))

# ------------------------------------------------------------------------------------------------ the fences between the plots
for k_, pts in WL.items():
    if k_ in ("yardW", "bigW", "e12b", "e14"):
        K.wall_run(pts, 1.7, W.block, W.conc, step=2.4)
    elif k_ in ("yardS", "yardE", "bigS", "bigS2", "p7S"):
        K.fence(pts, 1.15, "bamboo")
    elif k_ in ("p8", "p10", "e13"):
        K.fence(pts, 1.7, "zinc")
    else:
        K.fence(pts, 1.6, "board")
K.finish()
