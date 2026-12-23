"""Labadi Beach (La Pleasure Beach), Accra: the bars along the back of the sand, from Kobina's pictures (Dec 2026) and
the satellite for the plan (look only). Notes: docs/hero/la-labadi/labadi-beach.md; the plan: blender/lib/beach_plan.py;
the parts: blender/lib/beach.py. BEACH_LOW=1 writes the plain version Low and Medium draw. No real business is named:
the lettering is invented.

The game's coast has a bluff of about 4 m behind this beach, where the real sand runs up to the bars' floors: the bars of
the middle stand along its edge on their own plinths and decks, with steps down it to the sand; the west end's stand on
the beach at its foot. The seating, umbrellas and tents on the sand are the beach layout's (tools/trade), not built here.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import beach as K  # noqa: E402
from beach import W, F, S  # noqa: E402
from beach_plan import LABADI as PL, LABADI_WALLS as WL  # noqa: E402

K.start("labadi-beach", "labadi")
G = K.on_ground

# ------------------------------------------------------------------------------------------------ the west end
# the long hall: tan sheets over steel trusses, blue ones over its west bay, open along the sand between white posts
f = G(PL["hall"], 0.16)
K.plinth(f, W.block, W.floorg)
u0, u1, v0, v1 = f.u0, f.u1, f.v0, f.v1
HB = u0 + 12.5                                               # the blue bay's end
for (a, b, m) in ((u0, HB, W.navy), (HB, u1, W.tan)):
    K.gable(f, a, b, v0, v1, 3.6, 2.5, m, "u", None, 0.35 if m is W.navy else 0.55, W.cream)
K.wall(f, "u", v1 - 0.1, u0, u1, 0, 3.6, W.cream, t=0.2, holes=[(u0 + 4 + i * 6.2, u0 + 5.4 + i * 6.2, 1.5, 2.5) for i in range(8)], trim=W.white, pane=True)
K.wall(f, "v", u0 + 0.1, v0, v1, 0, 3.6, W.cream, t=0.2, holes=[(-6, -4.4, 1.1, 2.4), (-1, 0.6, 1.1, 2.4), (4, 5.6, 1.1, 2.4)], trim=W.white, pane=True)
K.wall(f, "v", u1 - 0.1, v0, v1, 0, 3.6, W.cream, t=0.2, holes=[(-4, -1.6, 0.0, 2.6)], trim=W.white)
K.wall(f, "u", 3.4, u0, u1 - 9, 0, 3.6, W.cream, holes=[(-22, -21, 0.0, 2.1), (-7.6, -6.6, 0.0, 2.1), (6.9, 7.9, 0.0, 2.1), (14.75, 15.7, 0.0, 2.1)])
K.wall(f, "v", HB, 3.4, v1, 0, 3.6, W.cream); K.wall(f, "v", u1 - 9, 3.4, v1, 0, 3.6, W.cream)
K.posts_row(f, u0 + 0.15, u1 - 0.15, v0 + 0.15, 0, 3.6, "white", 4.15)
for i in range(1, 12, 2):                                    # (under every other truss: between them they carried nothing)
    K.post(f, u0 + 0.6 + (f.w - 1.2) * i / 12, -1.4, 0, 3.48, "steel")
for i in range(13):                                          # the trusses: chords, struts
    u = u0 + 0.6 + (f.w - 1.2) * i / 12
    if K.LOW:
        break
    K.beam(f, (u, v0 + 0.1, 3.52), (u, v1 - 0.1, 3.52), 0.05, W.steel)
    for s in (-1, 1):
        K.beam(f, (u, s * (f.d / 2 - 0.1), 3.55), (u, 0, 5.95), 0.045, W.steel)
        K.beam(f, (u, s * 4.4, 3.55), (u, s * 4.4, 4.72), 0.03, W.steel)
        K.beam(f, (u, s * 4.4, 3.55), (u, 0, 5.9), 0.03, W.steel)
if not K.LOW:
    for s in (-1, 1):
        for t in (0.12, 0.34, 0.56, 0.78, 0.96):
            v = s * (f.d / 2) * (1 - t)
            K.beam(f, (u0, v, 3.6 + 2.5 * t - 0.07), (u1, v, 3.6 + 2.5 * t - 0.07), 0.03, W.steel, 0.045)
rec = K.newbar(f, "sea-breeze", "SEA BREEZE GARDENS")
# (burnt clay tiles with pale joints, each its own firing: as one floated red floor its stains read as bare earth, 22 Dec)
K.BL.lay_floor(S.kit, K.BL.slabs("cement", "#c98a6c", cell=0.5, pick=1.3, rough=0.42, vary=(0.8, 0.9, 0.97, 1.0, 1.05, 1.14), joint=K.BL.Mat("render", "#b9ab97", 0.9, 0.0, 0.0), jw=0.006),
               u0 + 0.05, u1 - 0.05, v0 + 0.05, 3.3, 0.0)
for u in (-10.35, 2.07, 10.35):                              # the ways in between the posts
    if f.g(u, v0 - 0.5) < -0.22:
        K.flight(f, u, v0, 3.0, 0, W.conc, "front")
    rec["entrances"].append((f, u, v0 + 0.5, 0.0))
rec["kitchen"] = (HB + 0.1, u1 - 9.1, 3.5, v1 - 0.2)
rec["check"].update(kitchen=(f, 2, 6.2, 0.0), door=(f, 7.4, 3.4, 0.0))
K.floor(rec, u0, u1, v0, 3.3, 0.0, [(u - 0.6, u + 0.6, v0, 1.0) for u in (-10.35, 2.07, 10.35)] + [(-16.5, u1, -0.3, 3.3), (u0, -16.5, 2.2, 3.3), (u1 - 9, u1, -4.2, 3.3)])
for i, (a, b, m) in enumerate(((-15.5, -8.5, W.orange), (-1.5, 6, W.bamboo), (9.6, 14.0, W.orange))):
    K.relook("sea-breeze" + ("", "-2", "-3")[i])             # (each counter in a style of its own)
    K.counter(f, a, b, 1.6, 0, m)
    K.shelf(f, a + 0.3, b - 0.3, 3.32, 0, room_h=2.75)
    K.room(f, 3.3, [(a, b, 1.6)], (a + 0.3, b - 0.3), top=lambda u, v: 3.45, vb=3.395)
    K.pendants(f, a, b, 0.3, 2.4, lambda u, v: 3.5)
for u in (-20, -7, 6):                                       # the store rooms behind
    K.bulb(f, u, 6.4, 2.4, 3.5)
K.BL.store_fit(S, f, u0 + 0.2, HB - 0.08, 3.5, v1 - 0.2, -21.5)
K.BL.hall_walls(S, f, 3.325, [(-22, -21), (-7.6, -6.6), (6.9, 7.9), (14.75, 15.7)], [(a + 0.28, b - 0.28) for a, b in ((-15.5, -8.5), (-1.5, 6), (9.6, 14.0))],
                ([(-6, -4.4, 1.1, 2.4), (-1, 0.6, 1.1, 2.4), (4, 5.6, 1.1, 2.4)], [(u0 + 4 + i * 6.2, u0 + 5.4 + i * 6.2, 1.5, 2.5) for i in range(8)]))
for i in range(3):
    K.lights(f, u0 + 1, u1 - 1, v0 + 1 + i * 3.2, 3.4, 14)
K.sign(f, "SEA BREEZE GARDENS", 4, v0 - 0.62, 2.45, 9.5, 0.8, W.bnavy, W.letter)

f = G(PL["hallback"], 0.12)

K.plinth(f, W.block)
K.wall(f, "u", f.v0 + 0.1, f.u0, f.u1, 0, 2.8, W.cream, t=0.2, holes=[(f.u0 + 2 + i * 5.2, f.u0 + 3 + i * 5.2, 0.0 if i % 2 else 1.1, 2.1) for i in range(4)], trim=W.white, pane=True, plain=(BK := dict(foot="#7a4a34", line="#e9c04a", door=("peel", None, "#2f6f86"))))
K.wall(f, "u", f.v1 - 0.1, f.u0, f.u1, 0, 2.8, W.cream, t=0.2, holes=[(f.u0 + 3 + i * 4.4, f.u0 + 4.2 + i * 4.4, 1.2, 2.0) for i in range(5)], trim=W.white, pane=True, plain=BK)
for u in (f.u0 + 0.1, f.u1 - 0.1):
    K.wall(f, "v", u, f.v0, f.v1, 0, 2.8, W.cream, t=0.2, plain=BK)
K.gable(f, f.u0, f.u1, f.v0, f.v1, 2.8, 1.0, W.zincold, "u", W.timber, 0.4, W.cream)

f = G(PL["pyramid"])
K.plinth(f)
for ax, at, a, b in (("u", f.v0 + .08, f.u0, f.u1), ("u", f.v1 - .08, f.u0, f.u1), ("v", f.u0 + .08, f.v0, f.v1), ("v", f.u1 - .08, f.v0, f.v1)):
    K.wall(f, ax, at, a, b, 0, 2.5, W.white, holes=[(-0.45, 0.45, 0.0, 2.05)] if at == f.v0 + .08 else [(-0.4, 0.4, 1.2, 1.9)], trim=W.cream, pane=True, plain=dict(foot="#2f7a5a", line="#efe6d2", door=("peel", None, "#c9762a")))
K.hip(f, f.u0, f.u1, f.v0, f.v1, 2.5, 1.3, W.zinc, None, 0.35)

# the cream two-storey block with its roof terrace, the flat white block at the end
f = G(PL["cream"])
K.bar(f, bid="cream", name="CREAM HOUSE", h=2.9, storeys=2, h2=2.7, back=0.55, back2=0.55, wallm=W.cream, posts="white", railing="white", roof=("hip", "tan"), rise=1.2, under="timber", steps="front", counterm=W.white)
f = G(PL["white"])
K.bar(f, bid="white", name="WHITE BOX", h=3.0, back=0.5, wallm=W.white, posts="white", railing=None, side_walls=0.9, roof=("shed", "zinc"), rise=0.35, under="timber", counterm=W.bluew, fascia=W.white)

# ------------------------------------------------------------------------------------------------ the deep bars
# dark blue sheets over two storeys, an orange timber balcony on white posts along the sea
b = PL["navy"]
f = G((b[0], b[1], b[2], b[3] - 3.0, b[4]))
f = F((*F(b).P(0, 1.5)[:2], b[2], b[3] - 3.0, b[4]), f.z)
K.bar(f, bid="deck-house", h=2.9, storeys=2, h2=2.6, back=0.45, back2=0.5, balcony=2.6, wallm=W.blockw, wall2=W.bluew, posts="white", railing="timber", roof=("gablev", "navy"), rise=1.7,
      under="timber", fascia=W.white, counterm=W.orange, text="DECK HOUSE", board=W.bnavy, fill=W.navy, every=3.6)
K.outline(f, f.u0 - 0.6, f.u1 + 0.6, f.v0 - 3.2, f.v0)

# the long shed: rusted tan sheets, a green gable and green posts, lean-tos down its east side
f = G(PL["shed"])
g2 = F((*f.P(-1.8, 0)[:2], 10.4, f.d, f.a), f.z)
K.plinth(f)
K.bar(g2, bid="coconut-yard", h=3.1, back=0.3, wallm=W.blockw, posts="green", railing=None, roof=("gablev", "rusty"), rise=1.9, under="timber", fascia=W.paint, fill=W.greenold,
      counters=[(-4.4, 2.4)], counterm=W.paint, no_plinth=True, text="COCONUT YARD", board=W.paint, every=3.4)
lt = F((*f.P(5.2, 1.5)[:2], 3.6, f.d - 3, f.a), f.z)
q = [(lt.u1 + 0.3, lt.v0, 2.15), (lt.u1 + 0.3, lt.v1, 2.15), (lt.u0 - 0.1, lt.v1, 2.95), (lt.u0 - 0.1, lt.v0, 2.95)]
K.sheet(lt, q, W.tan)
K.frame_under(lt, q, W.timber, 2.2, 0.9)
for i in range(7):
    K.post(lt, lt.u1 - 0.05, lt.v0 + 0.1 + (lt.d - 0.2) * i / 6, 0, 2.12, "green")
K.rail(lt, [(lt.u1 - 0.05, lt.v0 + 0.1), (lt.u1 - 0.05, lt.v1 - 0.1)], 0, "cane")
K.pendants(lt, lt.v0 + 0.5, lt.v1 - 0.5, 0.0, 2.25, lambda u, v: 2.5, 5.0, "v")
S.bars[-1]["outline"] = [[round(S.site["anchor"][i] + p[i], 3) for i in (0, 1)] for p in (f.P(f.u0, f.v0), f.P(f.u1, f.v0), f.P(f.u1, f.v1), f.P(f.u0, f.v1))]
K.floor(S.bars[-1], lt.u0, lt.u1, lt.v0, lt.v1, 0.0, [(lt.u0, lt.u0 + 1.0, lt.v0, lt.v1)], f=lt)

f = G(PL["store"])
K.plinth(f)
for ax, at, a, bb, hh in (("u", f.v0 + .08, f.u0, f.u1, [(-4, -3, 0, 2.05), (0, 1, 1.1, 1.9), (3.4, 4.4, 0, 2.05)]), ("u", f.v1 - .08, f.u0, f.u1, []), ("v", f.u0 + .08, f.v0, f.v1, []), ("v", f.u1 - .08, f.v0, f.v1, [])):
    K.wall(f, ax, at, a, bb, 0, 2.4, W.block, holes=hh, trim=W.white, pane=True, plain=dict(foot="#3f5f78", line="#efe6d2", up="#e4dccb", door=("grey", None, None)))
K.gable(f, f.u0, f.u1, f.v0, f.v1, 2.4, 0.8, W.grey, "u", W.timber, 0.4, W.block)

f = G(PL["bluebar"])
K.bar(f, bid="blue-crab", h=2.5, back=0.4, wallm=W.bluew, posts="timber", railing="timber", roof=("gable", "blue"), rise=1.0, under="timber", fascia=W.white, counterm=W.blue, text="BLUE CRAB", board=W.bnavy)
f = G(PL["yardkiosk"])
K.bar(f, bid="yardkiosk", name="YARD KIOSK", h=2.3, back=0.55, wallm=W.tan2, posts="timber", railing=None, roof=("shed", "tan2"), rise=0.5, under="timber", counterm=W.tan2, counters=[(-1.6, 0.9)], window=False)
# a low block wall round the yard behind them
K.wall_run([(-97.5, -13.5), (-94.6, -25.5)], 1.6, W.block, W.conc)

# ------------------------------------------------------------------------------------------------ on the bluff, inside the lane's loop
f = G(PL["bamboo2"])
K.bar(f, bid="palm-line", h=2.8, storeys=2, h2=2.4, back=0.5, back2=0.45, wallm=W.block, wall2=W.bamboo, posts="conc", posts2="cane", railing="cane", roof=("gablev", "tan"), rise=1.0, under="cane",
      fascia=W.red, counterm=W.block, text="PALM LINE", board=W.dark, fill=W.bamboo)

# the great cone of thatch on two rings of posts, the round bar in the middle of it, a gallery half way up
f = G((PL["cone"][0], PL["cone"][1], 15, 15, 0))
R = PL["cone"][2]
x, y, _ = f.P(0, 0)
lo = min(f.range()[0], 0) - 0.6
N = 20
ring = [(x + (R - 1.0) * math.cos(2 * math.pi * k / N), y + (R - 1.0) * math.sin(2 * math.pi * k / N)) for k in range(N)]
S.b.prism(ring, f.z + lo, f.z, W.block, W.floor)
S.c.polygon(ring, f.z, S.L)
for k in range(10):
    a = 2 * math.pi * (k + 0.5) / 10
    K.round_post(f, 6.6 * math.cos(a), 6.6 * math.sin(a), 0, 3.3, 0.13, W.timber, foot=W.conc)
    if k % 2:
        K.round_post(f, 2.9 * math.cos(a), 2.9 * math.sin(a), 0, 7.12, 0.12, W.timber)
        if not K.LOW:                                        # (the ring they carry, under the rafters)
            b2 = a + 4 * math.pi / 10
            K.beam(f, (2.9 * math.cos(a), 2.9 * math.sin(a), 7.16), (2.9 * math.cos(b2), 2.9 * math.sin(b2), 7.16), 0.07, W.timber, 0.075)
    if not K.LOW:
        b2 = 2 * math.pi * (k + 1.5) / 10
        K.beam(f, (6.6 * math.cos(a), 6.6 * math.sin(a), 3.25), (6.6 * math.cos(b2), 6.6 * math.sin(b2), 3.25), 0.08, W.timber, 0.1)
K.thatch_cone(f, 0, 0, R + 0.2, 3.25, 6.6, straw=K.STRAW_OLD)
rec = K.newbar(f, "round-bar", "THE BIG THATCH")
for k in range(8):                                           # the round counter: eight sides, a gap on the land side
    if k == 2:
        continue
    a0, a1 = 2 * math.pi * k / 8, 2 * math.pi * (k + 1) / 8
    am = (a0 + a1) / 2
    p = [(r * math.cos(a), r * math.sin(a)) for r in (2.45, 3.05) for a in (a0, a1)]
    ring = [f.P(*q)[:2] for q in (p[0], p[2], p[3], p[1])]
    S.b.prism([f.P(q[0] * k_, q[1] * k_)[:2] for q, k_ in ((p[0], 1.02), (p[2], 0.975), (p[3], 0.975), (p[1], 1.02))], f.z, f.z + 1.0, W.dark, W.dark)
    S.c.prism(ring, f.z, f.z + 1.05, S.X, S.X)
    S.sol.append((ring, f.z, f.z + 1.05))
    c = 2.75 * math.cos(math.pi / 8)
    side = F((*f.P(c * math.cos(am), c * math.sin(am))[:2], 1, 1, math.degrees(am) + 90), f.z)      # (its own axes: the customers' side at -v)
    K.BL.round_side(S, side, k in (1, 3), 2.75 * math.cos(math.pi / 8))
    K.bulb(f, 4.0 * math.cos(am), 4.0 * math.sin(am), 2.4, 6.2)
    rec["counters"].append({"f": side, "at": (0, 0, 0), "length": round(2 * 2.45 * math.sin(math.pi / 8), 3), "depth": 0.55})
K.round_post(f, 0, 0, 0, 9.56, 0.17, W.timber)
K.BL.round_middle(S, f, [((R - 1.02) * math.cos(2 * math.pi * k / N), (R - 1.02) * math.sin(2 * math.pi * k / N)) for k in range(N)])      # shelves round the king post, the floor
K.box(f, -0.65, 0.65, -0.65, 0.65, 0, 1.75, None, solid=True)
K.sign(f, "THE BIG THATCH", 0, -(R + 0.3), 2.78, 7.0, 0.62, W.black, W.letter)
rec["counters"][-2]["shelf"] = {"at": (0.0, 0.0, 0.0), "length": 1.3, "height": 1.75}      # (set right below: the frame's middle)
rec["counters"][-2]["shelf"]["at"] = (0.0, 2.75 * math.cos(math.pi / 8), 0.0)
for k in range(10):                                          # a low cane balustrade between the outer posts, open to the sea and inland
    a0, a1 = 2 * math.pi * (k + 0.5) / 10, 2 * math.pi * (k + 1.5) / 10
    if k in (2, 7):
        continue
    K.rail(f, [(6.6 * math.cos(a0), 6.6 * math.sin(a0)), (6.6 * math.cos(a1), 6.6 * math.sin(a1))], 0, "cross", 0.9)
rec["entrances"] = [(f, 0.0, -6.4, 0.0), (f, 0.0, 6.4, 0.0)]
for way, v in (("front", -(R - 1.02)), ("back", R - 1.02)):
    if f.g(0, v * 1.06) < -0.22:
        K.flight(f, 0, v, 2.2, 0, W.conc, way)
K.floor(rec, -6.2, 6.2, -6.2, 6.2, 0.0, [(-0.7, 0.7, -6.2, 6.2), (-4.4, 4.4, -4.4, 4.4)])
rec["check"]["behind"] = (f, 0.0, 1.5, 0.0)

# the sail tent: three white peaks on masts, held down at its corners
f = G(PL["sail"], 0.02)
u0, u1, v0, v1 = f.u0, f.u1, f.v0, f.v1
K.box(f, u0 + 1.4, u1 - 1.4, v0 + 1.2, v1 - 1.2, min(f.range()[0], 0) - 0.5, 0.14, W.block, W.grid, ground=True, bottom=False)
NU, NV = (6, 4) if K.LOW else (24, 14)


def sail(i, j):
    u, v = u0 + (u1 - u0) * i / NU, v0 + (v1 - v0) * j / NV
    s, t = abs(2 * i / NU - 1), abs(2 * j / NV - 1)
    e = max(s, t)
    z = 2.35 + 0.5 * (1 - s * t)
    for (pu, pv, ph) in ((-3.1, 0, 3.6), (3.1, 0, 3.6), (0, 0, 1.0)):
        z += ph * math.exp(-(math.hypot(u - pu, (v - pv) * 1.05) / 1.45) ** 0.9 * 1.15)
    return (u * (1 - 0.1 * t * t), v * (1 - 0.13 * s * s), z - 0.55 * (s * t) ** 2)


for i in range(NU):
    for j in range(NV):
        S.b.face([f.P(*sail(*p)) for p in ((i, j), (i + 1, j), (i + 1, j + 1))], W.canvas)
        S.b.face([f.P(*sail(*p)) for p in ((i, j), (i + 1, j + 1), (i, j + 1))], W.canvas)
for pu in (-3.1, 3.1):
    K.round_post(f, pu, 0, 0, 6.19, 0.07, W.steelw)
for i, j in ((0, 0), (NU, 0), (NU, NV), (0, NV), (NU // 2, 0), (NU // 2, NV)):
    p = sail(i, j)
    K.round_post(f, p[0], p[1], 0, p[2], 0.05, W.steelw)
    if not K.LOW:
        K.beam(f, p, (p[0] * 1.12, p[1] * 1.16, f.g(p[0] * 1.12, p[1] * 1.16)), 0.012, W.steelw)

# ------------------------------------------------------------------------------------------------ the line of bars
# white walls edged in black, a great tan hipped roof, square black columns on a paved terrace
b = PL["open"]
f = G(b)
K.bar(f, bid="golden-hour", h=3.3, back=0.35, wallm=W.white, posts="black", railing=None, side_walls=0.95, roof=("hip", "tan"), rise=3.0, under="timber", roof_o=0.8, fascia=W.black, floor_m=W.pave,
      counterm=W.white, step_w=5.0, text="GOLDEN HOUR", text2="BAR  AND  GRILL", every=4.2)

# grey shingle over the back, bright green sheets over the front, a cane balcony over a dark signboard, canvas at the sides
b = PL["shingle"]
f = G(b)
fb = F((*f.P(0, f.d / 4 + 0.4)[:2], f.w, f.d / 2 - 0.8, f.a), f.z)
K.plinth(f, W.block, W.grid)
K.bar(f, bid="beach-bar", h=2.9, storeys=2, h2=2.5, back=0.45, back2=0.5, wallm=W.dark, wall2=W.bamboo, posts="timber", railing="cane", roof=("shed", "green"), rise=0.9, under="cane", steps=None,
      counterm=W.bamboo, counters=[(-3.6, 3.3)], text="BEACH BAR", text2="COLD DRINKS   GRILLED FISH", board=W.black, stair_at="left", no_plinth=True)
K.hip(fb, fb.u0, fb.u1, fb.v0, fb.v1, 6.35, 2.3, W.shingle, None, 0.5, cap=W.shingle)
for ax, at, a, c in (("u", fb.v0 + .08, fb.u0, fb.u1), ("v", fb.u0 + .08, fb.v0, fb.v1), ("v", fb.u1 - .08, fb.v0, fb.v1), ("u", fb.v1 - .08, fb.u0, fb.u1)):
    K.wall(fb, ax, at, a, c, 5.5, 6.35, W.bamboo, solid=False)
for u, o in ((f.u0 - 0.03, -1), (f.u1 + 0.03, 1)):            # striped canvas let down at the sides
    K.BL.tarp(K.plain_kit(f), f, u, f.v0 + 0.35, f.v0 + 6.5, 0.72, 2.62, beam=2.84, out=o)
# the boardwalk in front on its short posts, the steps down the bluff to the sand
d = F(PL["boardwalk"], f.z - 0.02)
K.box(d, d.u0, d.u1, d.v0, d.v1, -0.09, 0.0, W.timber, W.grid, ground=True)
if not K.LOW:
    n = int(d.d / 0.2)
    for i in range(n):                                       # the boards, each a line of its own
        K.box(d, d.u0, d.u1, d.v0 + 0.2 * i + 0.01, d.v0 + 0.2 * i + 0.19, 0.0, 0.022, W.grid, bottom=False)
for i in range(6):
    for v in (d.v0 + 0.15, 0, d.v1 - 0.15):
        u = d.u0 + 0.15 + (d.w - 0.3) * i / 5
        K.sq_post(d, u, v, d.g(u, v) - 0.4, -0.09, 0.08, W.dark, solid=False)
st = 1.4
K.rail(d, [(d.u0, d.v1), (d.u0, d.v0), (st - 1.3, d.v0)], 0.0, "cane")
K.rail(d, [(st + 1.3, d.v0), (d.u1, d.v0), (d.u1, d.v1)], 0.0, "cane")
K.flight(d, st, d.v0, 2.5, 0.0, W.grid, "front", rail=W.cane, open_=True)
K.floor(S.bars[-1], d.u0, d.u1, d.v0, d.v1, 0.02, [(st - 1.3, st + 1.3, d.v0, d.v1), (-0.6, st, d.v1 - 1.2, d.v1)], roofed=False, f=d, what="deck")

# the bamboo hut in two parts under green sheets
f = G(PL["greenhut"])
K.plinth(f)
fa, fb = [F(q, f.z) for q in K.split(PL["greenhut"], 2)]
K.bar(fa, h=2.4, back=0.0, posts="cane", railing="cross", front_rail=True, roof=("gable", "green"), rise=1.3, under="cane", no_plinth=True, fill=W.bamboo, step_w=1.6)
loose = S.cur["lamps"]
K.bar(fb, bid="greenhut", name="GREEN HUT", h=2.7, back=0.5, wallm=W.bamboo, posts="cane", railing="cross", roof=("gable", "green"), rise=1.4, under="cane", no_plinth=True, steps=None, counterm=W.bamboodk, light=False)
S.bars[-1]["lamps"] += loose
K.floor(S.bars[-1], fa.u0, fa.u1, fa.v0, fa.v1, 0.0, [(-0.6, 0.6, fa.v0, fa.v1)], f=fa)

# a narrow bar under rusted zinc, sheet walls painted yellow
f = G(PL["narrow"])
K.bar(f, bid="mamas-place", h=2.6, back=0.45, wallm=W.yellow, posts="timber", railing="timber", front_rail=True, roof=("gablev", "rusty"), rise=1.1, under="timber", counterm=W.yellow, text="MAMA'S PLACE", board=W.bred, step_w=1.5)

# a zinc kiosk on stilts over the edge of the bluff
b = PL["zinc"]
f = F(b); f.z = f.range(v0=1.0)[1] + 0.16
K.box(f, f.u0, f.u1, f.v0, f.v1, -0.12, 0.0, W.timber, W.grid, ground=True)
for i in range(4):
    for j in range(5):
        u, v = f.u0 + 0.2 + (f.w - 0.4) * i / 3, f.v0 + 0.2 + (f.d - 0.4) * j / 4
        if f.g(u, v) < -0.12:
            K.round_post(f, u, v, f.g(u, v) - 0.6, -0.1, 0.1, W.timber, solid=False)
        if j < 4 and i in (0, 3) and not K.LOW and f.g(u, v) < -1.0:
            v2 = v + (f.d - 0.4) / 4
            K.beam(f, (u, v, f.g(u, v) + 0.1), (u, v2, -0.2), 0.045, W.timber)
K.bar(f, bid="zinc", name="STILT BAR", h=2.4, back=0.4, wallm=W.zincold, posts="timber", railing="cane", front_rail=True, roof=("shed", "tan"), rise=0.7, under="timber", counterm=W.zinc, no_plinth=True, steps=None, step_w=1.4, step_u=1.6)
K.flight(f, 1.6, f.v0, 1.4, 0, W.grid, "front", rail=W.cane, open_=True)

# two storeys with a bamboo balustrade, its deck on stilts over the bluff
b = PL["tall"]
f = G(b)
K.bar(f, bid="the-canoe", h=2.9, storeys=2, h2=2.5, back=0.45, back2=0.45, wallm=W.pinkw, wall2=W.bamboo, posts="conc", posts2="cane", railing="cane", roof=("hip", "tan2"), rise=1.7, under="cane", steps=None,
      counterm=W.bamboo, text="THE CANOE", board=W.dark)
d = F(PL["talldeck"], f.z - 0.03)
K.box(d, d.u0, d.u1, d.v0, d.v1, -0.12, 0.0, W.timber, W.grid, ground=True)
for i in range(5):
    for j in range(4):
        u, v = d.u0 + 0.2 + (d.w - 0.4) * i / 4, d.v0 + 0.2 + (d.d - 0.4) * j / 3
        K.round_post(d, u, v, d.g(u, v) - 0.6, -0.1, 0.11, W.timber, solid=False)
        if i < 4 and j == 0 and not K.LOW:
            K.beam(d, (u, v, d.g(u, v) + 0.2), (u + (d.w - 0.4) / 4, v, -0.25), 0.045, W.timber)
K.rail(d, [(d.u0 + .06, d.v1), (d.u0 + .06, d.v0 + .06), (2.4, d.v0 + .06)], 0, "cane")
K.rail(d, [(4.4, d.v0 + .06), (d.u1 - .06, d.v0 + .06), (d.u1 - .06, d.v1)], 0, "cane")
K.flight(d, 3.4, d.v0, 1.9, 0, W.grid, "front", rail=W.cane, open_=True)
K.floor(S.bars[-1], d.u0, d.u1, d.v0, d.v1, 0.0, [(2.4, 4.4, d.v0, d.v1), (-3.6, 3.4, d.v1 - 1.2, d.v1)], roofed=False, f=d, what="deck")
K.thatch(d, d.u0 + 0.6, 0.2, d.v0 + 0.9, d.v1 - 1.4, 2.5, 1.5, 0.5)
for u in (d.u0 + 0.7, 0.1):
    for v in (d.v0 + 1.0, d.v1 - 1.5):
        K.round_post(d, u, v, 0, 2.36, 0.07, W.cane)          # (into the straw's back: at a corner, which is rounded, higher ones came out over it)

# rusted sheets over a wide low bar
f = G(PL["rusty"])
K.bar(f, bid="high-tide", h=2.6, back=0.4, wallm=W.cream, posts="timber", railing="timber", front_rail=True, roof=("gable", "rusty"), rise=1.9, under="timber", counterm=W.timber, fill=W.zincold,
      step_u=3.4, step_m=W.conc, text="HIGH TIDE", board=W.bnavy)

# the small white block under a tan pyramid, its polytanks, the red-tiled turret
f = G(PL["block"])
K.plinth(f)
for ax, at, a, bb, hh in (("u", f.v0 + .1, f.u0, f.u1, [(-3, -1.8, 1.0, 2.1), (-0.5, 0.5, 0.0, 2.1), (1.8, 3, 1.0, 2.1)]), ("u", f.v1 - .1, f.u0, f.u1, [(-2.5, -1.5, 1.4, 2.1), (1.5, 2.5, 1.4, 2.1)]),
                          ("v", f.u0 + .1, f.v0, f.v1, [(-1.6, 0, 1.0, 2.1)]), ("v", f.u1 - .1, f.v0, f.v1, [(-0.5, 0.5, 0.0, 2.1)])):
    K.wall(f, ax, at, a, bb, 0, 2.9, W.white, t=0.2, holes=hh, trim=W.cream, pane=True, plain=dict(foot="#8f3a2c", line="#efe6d2", door=("teak", 1, "#6b4630")))
K.hip(f, f.u0, f.u1, f.v0, f.v1, 2.9, 2.0, W.tan2, W.timber, 0.6, fascia=W.white)
f = G(PL["tanks"], 0.0)
K.tank_frame(f, 0, 0, min(f.range()[0], 0) - 0.4, 2.6, 2)
f = G(PL["turret"])
K.plinth(f)
for u in (f.u0 + .15, f.u1 - .15):
    for v in (f.v0 + .15, f.v1 - .15):
        K.sq_post(f, u, v, 0, 2.6, 0.15, W.white)
K.rail(f, [(f.u0 + .15, f.v0 + .15), (f.u0 + .15, f.v1 - .15), (f.u1 - .15, f.v1 - .15), (f.u1 - .15, f.v0 + .15)], 0, "white", 0.9)
K.hip(f, f.u0, f.u1, f.v0, f.v1, 2.6, 1.9, W.redtile, W.timber, 0.4, fascia=W.white, cap=W.redtile)

# the mast behind the line: three-sided lattice, blue and white by turns, guyed by its own weight on a block
f = F(PL["mast"], 0.0)
gz = K.H(f.x, f.y)
K.box(f, -0.9, 0.9, -0.9, 0.9, gz - 0.5, gz + 0.35, W.conc, solid=True)
TOP, SEC = 25.0, 10
tri = [(0.62, -0.36), (-0.62, -0.36), (0.0, 0.72)]
for k in range(SEC):
    z0, z1 = gz + 0.35 + (TOP - 0.35) * k / SEC, gz + 0.35 + (TOP - 0.35) * (k + 1) / SEC
    s0, s1 = 1 - 0.55 * k / SEC, 1 - 0.55 * (k + 1) / SEC
    m = (W.steelb, W.steelw)[k % 2]
    for i in range(3):
        p, q = tri[i], tri[(i + 1) % 3]
        K.beam(f, (p[0] * s0, p[1] * s0, z0), (p[0] * s1, p[1] * s1, z1), 0.045, m)
        K.beam(f, (p[0] * s0, p[1] * s0, z0), (q[0] * s1, q[1] * s1, z1), 0.022, m)
        if not K.LOW:
            K.beam(f, (q[0] * s0, q[1] * s0, z0), (p[0] * s1, p[1] * s1, z1), 0.022, m)
            K.beam(f, (p[0] * s0, p[1] * s0, z0), (q[0] * s0, q[1] * s0, z0), 0.022, m)
K.round_post(f, 0, 0, gz + TOP - 0.3, gz + TOP + 2.2, 0.03, W.steelw, solid=False)
for a in range(3):                                           # sector aerials
    c, s = math.cos(a * 2.094), math.sin(a * 2.094)
    K.beam(f, (0.42 * c, 0.42 * s, gz + TOP - 2.6), (0.42 * c, 0.42 * s, gz + TOP - 0.7), 0.13, W.steelw, 0.07)

# ------------------------------------------------------------------------------------------------ the octagonal pavilion
px, py, R = PL["pavilion"]
f = G((px, py, R * 1.9, R * 1.9, 17), 0.35)
oct_ = lambda r, k: (r * math.cos(math.pi / 8 + k * math.pi / 4), r * math.sin(math.pi / 8 + k * math.pi / 4))
lo = min(f.range()[0], 0) - 0.6
ring = [f.P(*oct_(R - 0.9, k))[:2] for k in range(8)]
S.b.prism(ring, f.z + lo, f.z, W.white, W.floor)
S.c.prism(ring, f.z + lo, f.z - 0.1, S.X, None); S.c.polygon(ring, f.z, S.L)
ZE, RI = 3.3, 2.75                                         # (a low, wide roof: Kobina's pictures 5 and 6)
under = lambda u, v: ZE + RI * min(1.0, max(0.0, (R - math.hypot(u, v)) / (R - 1.15))) - 0.2
for k in range(8):
    a, b_ = oct_(R - 1.15, k), oct_(R - 1.15, k + 1)
    K.sq_post(f, a[0], a[1], 0, ZE, 0.16, W.white)
    # the A-shaped struts beside each post
    for t in (0.16, ):
        for (p, q) in ((a, b_), (b_, a)):
            r = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            K.beam(f, (r[0], r[1], 0), (p[0] + (q[0] - p[0]) * 0.02, p[1] + (q[1] - p[1]) * 0.02, ZE - 0.2), 0.07, W.white)
    K.beam(f, (a[0], a[1], ZE), (b_[0], b_[1], ZE), 0.12, W.white, 0.16)
    if k not in (5, 1):                                       # open to the sea and inland
        K.rail(f, [a, b_], 0, "white", 0.85)
    e0, e1, i0, i1 = oct_(R + 0.1, k), oct_(R + 0.1, k + 1), oct_(1.15, k), oct_(1.15, k + 1)
    q = [(*e0, ZE - 0.12), (*e1, ZE - 0.12), (*i1, ZE + RI), (*i0, ZE + RI)]
    K.sheet(f, q, W.redtile, 0.1, fascia=W.white)
    K.frame_under(f, q, W.dark, 1.3, 1.1, fascia=W.white)
    if not K.LOW:
        K.beam(f, (*e0, ZE - 0.05), (*i0, ZE + RI + 0.05), 0.12, W.redtile, 0.05)
        # (the eaves boarded in from the fascia's foot to the beam over the posts)
        K.face(f, [(*e0, ZE - 0.3), (*e1, ZE - 0.3), (*b_, ZE - 0.1), (*a, ZE - 0.1)], W.white)
    # the lantern on top
    t0, t1 = oct_(1.0, k), oct_(1.0, k + 1)
    K.face(f, [(*t0, ZE + RI - 0.1), (*t1, ZE + RI - 0.1), (*t1, ZE + RI + 0.24), (*t0, ZE + RI + 0.24)], W.dark)
    t0, t1 = oct_(1.5, k), oct_(1.5, k + 1)
    K.face(f, [(*t0, ZE + RI + 0.2), (*t1, ZE + RI + 0.2), (0, 0, ZE + RI + 0.66)], W.redtile)
f8 = F((px, py, 1, 1, 17), f.z)
rec = K.newbar(f8, "pavilion", "THE PAVILION")
K.counter(f8, -2.6, 2.6, 1.95, 0, W.white)
K.box(f8, -2.6, 2.6, 3.5, 3.7, 0, 2.7, W.white, solid=True)
K.shelf(f8, -2.5, 2.5, 3.5, 0, room_h=2.66)
K.room(f8, 2.7, [(-2.6, 2.6, 1.95)], (-2.5, 2.5), top=under, vb=3.575, r=(-2.6, 2.6, -5.0, 3.7))
K.BL.pavilion(S, f8, [(q[0], q[1]) for q in (oct_(R - 0.93, k) for k in range(8))], 3.7)
for k in range(8):
    K.bulb(f, *oct_(4.6, k), 2.9, 5.2)
K.pendants(f8, -2.6, 2.6, 0.68, 2.4, under)
rec["outline"] = [[round(S.site["anchor"][i] + p[i], 3) for i in (0, 1)] for p in ring]
rec["entrances"] = [(f8, 0.0, -6.4, 0.0)]
K.sign(f8, "THE PAVILION", 0, -(R + 0.1) * math.cos(math.pi / 8) - 0.14, ZE - 0.3, 5.0, 0.62, W.black, W.letter)
K.floor(rec, -5.2, 5.2, -5.2, 5.2, 0.0, [(-0.8, 0.8, -5.2, 1.7), (-3.8, 3.8, 0.1, 3.7)])
a, b_ = oct_(R - 0.9, 5), oct_(R - 0.9, 6)
fr = math.degrees(math.atan2(b_[1] - a[1], b_[0] - a[0]))
e = f.P((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2)
f8 = F((e[0], e[1], 4, 0.2, 17 + fr), f.z)
K.flight(f8, 0, 0, 3.2, 0, W.conc, "front", rail=W.white)
a, b_ = oct_(R - 0.9, 1), oct_(R - 0.9, 2)
e = f.P((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2)
f8 = F((e[0], e[1], 4, 0.2, 17), f.z)
if f8.g(0, 0.6) < -0.2:
    K.flight(f8, 0, 0, 2.4, 0, W.conc, "back")

# ------------------------------------------------------------------------------------------------ the strip, stepping down the bluff
f = G(PL["stripup"])
K.bar(f, bid="strip-top", name="TOP OF THE STRIP", h=2.6, back=0.35, wallm=W.block, posts="green", railing="timber", front_rail=True, roof=("gablev", "greenold"), rise=0.9, under="timber", counterm=W.paint, fill=W.greenold, steps=None, step_u=0, step_w=2.2)
K.flight(f, 0, f.v0, 2.2, 0, W.conc, "front", rail=W.paint)
f = G(PL["striplow"])
K.bar(f, bid="last-stop", h=2.6, back=0.35, wallm=W.block, posts="green", railing="timber", roof=("gablev", "grey"), rise=0.9, under="timber", counterm=W.paint, fill=W.grey, text="LAST STOP", board=W.paint)

# ------------------------------------------------------------------------------------------------ the marquee among the trees
f = G(PL["marquee"], 0.2)
K.plinth(f, W.block, W.floorg)
u0, u1, v0, v1 = f.u0, f.u1, f.v0, f.v1
CG, CGB = K.A.clear("#c9d8d6", 0.2), K.A.Builder("labadi_clear")            # (clear: the hall inside is seen through it)
NB, NS = 10, (4 if K.LOW else 12)
ZE, RI = 3.4, 3.6
prof = [(v0 + (v1 - v0) * j / NS, ZE + RI * math.sin(math.pi * j / NS) ** 0.72) for j in range(NS + 1)]
bay = f.w / NB
for i in range(NB):
    a, b_ = u0 + bay * i, u0 + bay * (i + 1)
    for j in range(NS):
        (va, za), (vb, zb) = prof[j], prof[j + 1]
        K.face(f, [(a, va, za), (b_, va, za), (b_, vb, zb), (a, vb, zb)], W.canvas)
        S.c.face([f.P(a, va, za), f.P(b_, va, za), f.P(b_, vb, zb), f.P(a, vb, zb)], S.X)
for i in range(NB + 1):
    u = u0 + bay * i
    for v in (v0 + 0.1, v1 - 0.1):
        K.sq_post(f, u, v, 0, ZE, 0.11, W.white)
    if not K.LOW:
        for j in range(NS):                                  # the portal frames stand a little proud under the canvas
            (va, za), (vb, zb) = prof[j], prof[j + 1]
            K.beam(f, (u, va, za - 0.02), (u, vb, zb - 0.02), 0.07, W.white, 0.07)
for v, s in ((v0, -1), (v1, 1)):                             # glazed sides, their heads and sills; a scalloped valance
    pass
    for i in range(NB):
        a, b_ = u0 + bay * i + 0.12, u0 + bay * (i + 1) - 0.12
        if s < 0 and i in (3, 6):
            continue
        K.box(f, a, b_, v - s * 0.12, v - s * 0.08, 0.45, 2.85, CG, bld=CGB)
        K.box(f, a, b_, v - s * 0.16, v - s * 0.04, 0.0, 0.45, W.white, solid=True)
        K.box(f, a, b_, v - s * 0.14, v - s * 0.06, 2.85, ZE, W.canvas)
        if not K.LOW:
            K.sq_post(f, (a + b_) / 2, v - s * 0.1, 0.45, 2.85, 0.035, W.white, solid=False)
for u in (u0, u1):                                           # the ends: canvas over a glazed screen
    s = -1 if u == u0 else 1
    ring = [(u, v, z) for v, z in prof]
    for j in range(NS):
        (va, za), (vb, zb) = prof[j], prof[j + 1]
        K.face(f, [(u, va, 2.85), (u, vb, 2.85), (u, vb, zb), (u, va, za)], W.canvas)
    for k in range(4):
        a, b_ = v0 + f.d * k / 4 + 0.12, v0 + f.d * (k + 1) / 4 - 0.12
        K.box(f, u - 0.02, u + 0.02, a, b_, 0.0, 2.85, CG, bld=CGB)
        K.sq_post(f, u, b_ + 0.12, 0, 2.85, 0.1, W.white)
    S.c.face([f.P(u, v0, 0), f.P(u, v1, 0), f.P(u, v1, 3), f.P(u, v0, 3)], S.X)
if CGB.bm.faces:
    CGB.done()
for i in (3, 6):
    K.flight(f, u0 + bay * (i + 0.5), v0, bay - 0.4, 0, W.conc, "front")

# ------------------------------------------------------------------------------------------------ the hotel's beach terrace
f = G(PL["terrace"], 0.0)
f.z = max(f.range(v1=f.v1 - 4)[1] + 0.2, 0.3 + f.range()[0])
hole = (-8.4, 10.0, -3.6, 5.0)
K.terrace_with(f, (hole[0] - 0.35, hole[1] + 0.35, hole[2] - 0.35, hole[3] + 0.35), W.cream, W.pave, slabs=dict(kind="cement", tint="#cbb193", cell=0.6))
K.pool(f, *hole, rim="#ece8de", tiles="#92d2ec")
TERR = f
for (p, q) in (((f.u0 + .1, f.v1), (f.u0 + .1, f.v0 + .1)), ((f.u0 + .1, f.v0 + .1), (-2.2, f.v0 + .1)), ((2.2, f.v0 + .1), (f.u1 - .1, f.v0 + .1)), ((f.u1 - .1, f.v0 + .1), (f.u1 - .1, f.v1))):
    K.rail(f, [p, q], 0, "white", 0.8)
K.flight(f, 0, f.v0, 4.2, 0, W.pave, "front")
TZ = f.z
# the bar above it, its floor at the top of the bank, the bank held by a wall
f = G(PL["poolbar"])
K.bar(f, bid="poolbar", name="TERRACE BAR", h=3.0, back=0.45, wallm=W.cream, posts="white", railing="white", front_rail=True, roof=("hip", "redtile"), rise=2.0, under="timber", fascia=W.white, floor_m=W.pave, base=W.cream,
      counterm=W.cream, counters=[(-5.5, 1.5)], step_u=-6.0, every=3.4)
K.deck(S.bars[-1], TERR, (TERR.u0, TERR.u1, TERR.v0, TERR.v1), [hole], "loungers", [(-2.4, 2.4, TERR.v0, hole[2]), (-8.0, -4.0, hole[3], TERR.v1)])
t = F(PL["terracesteps"])
t.z = K.H(*t.P(0, t.v1)[:2]) + 0.05
print("steps down to the hotel's terrace: %.2f m" % (t.z - TZ))
if t.z - TZ > 0.3:                                           # (none where the sand between the two is level with it)
    K.flight(t, 0, t.v1 - 0.4, 2.4, 0, W.pave, "front", rail=W.white, to=TZ - t.z)
# east of it: a long low changing block, the tan and red-roofed buildings, the round blue-roofed bar
f = G(PL["sideeast"])
K.plinth(f)
SB = dict(foot="#2f7f8f", line="#e9a03a", door=("peel", None, "#c8502c"))
for u in (f.u0 + .1, f.u1 - .1):
    K.wall(f, "v", u, f.v0, f.v1, 0, 2.7, W.cream, t=0.2, holes=[(f.v0 + 1.2 + i * 2.8, f.v0 + 2.1 + i * 2.8, 0.0, 2.05) for i in range(6)] if u < 0 else [(f.v0 + 1.6 + i * 2.8, f.v0 + 2.4 + i * 2.8, 1.6, 2.2) for i in range(6)], trim=W.white, pane=True,
           plain=dict(SB, over=("sign-toilet", "sign-toilet", "sign-nosmoking", "sign-open", "sign-toilet", "sign-toilet")) if u < 0 else SB)
for v in (f.v0 + .1, f.v1 - .1):
    K.wall(f, "u", v, f.u0, f.u1, 0, 2.7, W.cream, t=0.2, plain=SB)
K.gable(f, f.u0, f.u1, f.v0, f.v1, 2.7, 1.0, W.greenold, "v", W.timber, 0.4, W.cream)
f = G(PL["tan"])
K.bar(f, bid="the-lookout", h=3.0, back=0.4, wallm=W.cream, posts="timber", railing="timber", roof=("hip", "tan2"), rise=2.6, under="timber", counterm=W.orange, text="THE LOOKOUT", board=W.dark, step_w=3.0, every=3.6)
f = G(PL["pink"])
fa, fb = K.split(PL["pink"], 2)
f = G(fa); K.bar(f, h=2.6, back=0.0, posts="cane", railing="cross", front_rail=True, roof=("gablev", "grey"), rise=1.2, under="cane", fill=W.bamboo)
ff, loose = f, S.cur["lamps"]
f = G(fb); K.bar(f, bid="pink", name="PINK BAR", h=2.7, back=0.5, wallm=W.pinkw, posts="cane", railing="cross", roof=("gablev", "red"), rise=1.2, under="cane", steps=None)
S.bars[-1]["lamps"] += loose
K.floor(S.bars[-1], ff.u0, ff.u1, ff.v0, ff.v1, 0.0, [(-0.6, 0.6, ff.v0, ff.v1)], f=ff)
if f.z - ff.z > 0.25:                                        # the back one stands higher: steps between the two
    K.flight(f, 0, f.v0, 1.8, 0, W.conc, "front", to=ff.z - f.z)
f = G(PL["creameast"])
K.bar(f, bid="cream-corner", name="CREAM CORNER", h=2.8, back=0.55, wallm=W.cream, posts="white", railing=None, side_walls=0.9, roof=("gablev", "tan2"), rise=1.2, under="timber", counterm=W.cream)
f = G(PL["purple"])
K.bar(f, bid="purple", name="THATCH HUT", h=2.5, back=0.45, wallm=W.bamboo, posts="cane", railing="cane", roof=("thatch", "tan"), rise=2.2, counterm=W.bamboodk)
x, y, R = PL["round"]
f = G((x, y, 7, 7, 15))
ring = [f.P(3.6 * math.cos(2 * math.pi * k / 12), 3.6 * math.sin(2 * math.pi * k / 12))[:2] for k in range(12)]
S.b.prism(ring, f.z - 1.2, f.z, W.block, W.floor); S.c.polygon(ring, f.z, S.L)
for k in range(12):
    a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
    q = [(R * math.cos(a0), R * math.sin(a0), 2.5), (R * math.cos(a1), R * math.sin(a1), 2.5), (0, 0, 4.4)]
    K.sheet(f, q, W.blue)
    if k % 2 == 0:
        K.post(f, 3.4 * math.cos(a0), 3.4 * math.sin(a0), 0, 2.85, "timber")
    if not K.LOW:
        K.beam(f, (R * 0.97 * math.cos(a0), R * 0.97 * math.sin(a0), 2.44), (0, 0, 4.32), 0.03, W.timber, 0.05)
rec = K.newbar(f, "blue-round", "THE BLUE ROUND")
K.counter(f, -1.5, 1.5, -0.2, 0, W.blue)
K.box(f, -1.5, 1.5, 1.4, 1.5, 0, 2.2, W.timber, solid=True)
K.shelf(f, -1.4, 1.4, 1.4, 0, room_h=2.45)
K.room(f, 2.6, [(-1.5, 1.5, -0.2)], (-1.4, 1.4), top=lambda u, v: 2.5 + 1.9 * (1 - math.hypot(u, v) / R), vb=1.475, r=(-2.5, 2.5, -2.6, 1.5))
K.BL.blue_round(S, f, [(3.57 * math.cos(2 * math.pi * k / 12), 3.57 * math.sin(2 * math.pi * k / 12)) for k in range(12)])
K.dress_posts()
K.bulb(f, 0, -1.5, 2.3, 3.6)
for a in (-150, -90, -30):
    K.bulb(f, 2.4 * math.cos(math.radians(a)), 2.4 * math.sin(math.radians(a)), 2.55, 2.9)
rec["entrances"] = [(f, 0.0, -3.0, 0.0)]
K.sign(f, "THE BLUE ROUND", 0, -R - 0.06, 2.3, 3.0, 0.5, W.black, W.letter)
if f.g(0, -3.9) < -0.22:
    K.flight(f, 0, -3.45, 1.8, 0, W.conc, "front")
K.floor(rec, -2.5, 2.5, -2.5, 2.5, 0.0, [(-2.5, 2.5, -2.5, 1.5)])

# ------------------------------------------------------------------------------------------------ the boundary wall along the trees
for pts in WL.values():
    K.wall_run(pts, 2.1, W.cream, W.conc, step=4.0)

K.finish()
