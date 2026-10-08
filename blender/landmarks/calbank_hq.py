"""CalBank head office, Independence Avenue, Accra.

Reference (looked at only; docs/hero/independence-ave/notes.md): Wikimedia Commons "CalBank Head Office.jpg" (Gradexx911,
CC BY-SA 4.0), the front and the north side at dusk; Street View at the entrance (Sept 2018, look only). A three-storey
podium wrapped in white bands that undulate across the glass; above it, set back on the north and the front, a tower of
blue glass whose gold bands draw the Nsaa adinkra on each face, dark louvred slots in its gaps; two white floors at the
top and a roof frame (Kobina, 8 Oct: "the yellow parts form the nsaa adinkra symbol"; Street View from Independence Ave,
Aug 2024, look only). Outline from OSM (blender/sites/calbank-hq.json): way/902213083
(Open Buildings has 76 m; the floors counted on Street View give about 60 m to the roof frame). Signage left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("calbank-hq")

WHITE = A.op("acp", "#eeeeeb", rough=0.35, metal=0.3, wear=0.2)
GOLD = A.op("acp", "#d9a320", rough=0.35, metal=0.45, wear=0.2)
GREY = A.op("acp", "#8c9196", rough=0.4, metal=0.5, wear=0.25)
LOUVRE = A.op("louvre", "#4b4f53", rough=0.45, metal=0.6)
ROOF = A.op("concrete", "#b8b5ae", rough=0.9, wear=0.5)
GLASS = A.gl("#3c6386", 0.5, rooms=True)
GLASS_LOBBY = A.gl("#4c6f87", 0.35)

ring = A.ccw(A.outline(S, "w902213083"))
cx = sum(p[0] for p in ring) / 4
cy = sum(p[1] for p in ring) / 4
# frame: u along the front (bearing 28), v out of the front (bearing 118, towards Independence Avenue)
u_ = (math.sin(math.radians(28)), math.cos(math.radians(28)))
v_ = (u_[1], -u_[0])
UV = lambda p: ((p[0] - cx) * u_[0] + (p[1] - cy) * u_[1], (p[0] - cx) * v_[0] + (p[1] - cy) * v_[1])
XY = lambda u, v: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v)
uv = [UV(p) for p in ring]
U0, U1 = min(p[0] for p in uv), max(p[0] for p in uv)
V0, V1 = min(p[1] for p in uv), max(p[1] for p in uv)

Z_POD, FH, TFL = 13.2, 3.3, 11   # 11 glazed floors: the face (31 m) is as wide as the glazing is tall (Street View)
Z_TOW = Z_POD + FH * TFL            # 66.4
Z_TOP = Z_TOW + 6.8                 # two white floors
TU0, TU1, TV0, TV1 = U0, U1, V0, V1 - 1.5           # the tower, set back a little from the podium's front


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])


b = A.Builder("calbank")
g = A.Builder("calbank_glass")

# ---------------------------------------------------------------- podium: glass behind white wave bands
pod = rect(U0, U1, V0, V1)
g.prism(pod, -0.5, Z_POD, GLASS_LOBBY)
b.polygon(pod, Z_POD, ROOF)
for i in range(4):
    a, c = pod[i], pod[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    (ox, oy), (tx, ty), (nx, ny) = fr
    P = lambda s, d, z: (ox + tx * s + nx * d, oy + ty * s + ny * d, z)
    n = max(8, int(l / 0.6))
    for zc, amp, ph in ((1.0, 0.35, 0.0), (4.9, 0.7, 1.3), (9.0, 0.8, 2.6), (12.6, 0.3, 0.7)):
        h = 0.8 if zc in (1.0, 12.6) else 1.4
        top = lambda s: zc + h / 2 + amp * math.sin(2 * math.pi * s / 15.0 + ph)
        bot = lambda s: zc - h / 2 + amp * math.sin(2 * math.pi * s / 15.0 + ph + 0.6)
        for k in range(n):
            s0, s1 = l * k / n, l * (k + 1) / n
            d = 0.6
            b.quad(P(s0, d, bot(s0)), P(s1, d, bot(s1)), P(s1, d, top(s1)), P(s0, d, top(s0)), WHITE)
            b.quad(P(s0, 0, top(s0)), P(s0, d, top(s0)), P(s1, d, top(s1)), P(s1, 0, top(s1)), WHITE)
            b.quad(P(s0, 0, bot(s0)), P(s1, 0, bot(s1)), P(s1, d, bot(s1)), P(s0, d, bot(s0)), WHITE)
    # mullions behind the bands
    for k in range(int(l / 1.5) + 1):
        s = l * k / int(l / 1.5)
        b.obox(fr, max(0, s - 0.05), min(l, s + 0.05), 0, 0.1, 0, Z_POD, GREY)
# entrance canopy on the front, north end
fr, l = A.frame_of(*[XY(U1, V1), XY(U0, V1)][::-1])
b.obox(fr, 2.0, 12.0, 0.0, 6.0, 5.6, 5.9, GREY, skip_bottom=False)

# ---------------------------------------------------------------- tower: blue glass behind the gold Nsaa
# Each face carries one Nsaa (the adinkra of excellence and authenticity), drawn in deep gold bands over the glass, as
# Street View from Independence Ave shows it (5.56398,-0.19455 h294, Aug 2024; Kobina's close-up of the same, 8 Oct):
# two full-width bands bound the middle square, with its own two verticals; the corner squares' outer edges and
# their top and bottom bands close them, but their inner edges stop halfway (hooks), so the symbol is drawn open, with
# the louvred slots in the top gap (up to the white top floors) and the bottom gap. On the side faces (north-north-east
# and south-south-west) the four corner squares are filled with gold. u: fraction of the face, left to right from
# outside; v: fraction of the glazed height, up.
V_TOP, V_MID_HI, V_MID_LO, V_BOT = 0.834, 0.572, 0.40, 0.138          # top band, the two full bands, bottom band
V_HOOK_TOP, V_HOOK_BOT = 0.713, 0.26                                  # where the inner edges stop
U_IN_L, U_IN_R = (0.335, 0.38), (0.60, 0.645)                         # the inner edges (hooks, middle verticals)
SLOTS = [(0.38, 0.60, V_HOOK_TOP, 1.0), (0.39, 0.60, 0.028, V_HOOK_BOT)]
BAND_H, BAND_W, BAND_D = 2.1, 1.4, 0.9


def nsaa(fr, l, filled):
    H = Z_TOW - Z_POD
    Z = lambda v: Z_POD + H * v
    hb = BAND_H / H
    ow = BAND_W / l
    S = lambda u: l * u + (-0.45 if u <= 0.0 else 0.45 if u >= 1.0 else 0.0)
    for u0, u1, v0, v1 in SLOTS:
        b.obox(fr, l * u0, l * u1, 0.02, 0.35, Z(v0), Z(v1), LOUVRE)
        for k in range(int((v1 - v0) * H / 0.45)):
            z = Z(v0) + 0.3 + k * 0.45
            b.obox(fr, l * u0, l * u1, 0.02, 0.5, z, z + 0.08, LOUVRE)
    bands = [
        # horizontals: the corner squares' tops and bottoms, the two full-width bands
        (0.0, U_IN_L[1], V_TOP - hb, V_TOP), (U_IN_R[0], 1.0, V_TOP - hb, V_TOP),
        (0.0, 1.0, V_MID_HI, V_MID_HI + hb), (0.0, 1.0, V_MID_LO - hb, V_MID_LO),
        (0.0, U_IN_L[1], V_BOT, V_BOT + hb), (U_IN_R[0], 1.0, V_BOT, V_BOT + hb),
        # verticals: the outer edges, the hooks, the middle square's sides
        (0.0, ow, V_BOT, V_TOP), (1.0 - ow, 1.0, V_BOT, V_TOP),
        (*U_IN_L, V_HOOK_TOP, V_TOP), (*U_IN_R, V_HOOK_TOP, V_TOP),
        (*U_IN_L, V_MID_LO, V_MID_HI), (*U_IN_R, V_MID_LO, V_MID_HI),
        (*U_IN_L, V_BOT, V_HOOK_BOT), (*U_IN_R, V_BOT, V_HOOK_BOT),
    ]
    for u0, u1, v0, v1 in bands:
        b.obox(fr, S(u0), S(u1), 0, BAND_D, Z(v0), Z(v1), GOLD, skip_bottom=False)
    if filled:
        # the fill stops at the hooks' line, so beside each filled square a dark strip stays open where its hook stops
        # short of the band
        for u0, u1, v0, v1 in ((0.0, U_IN_L[0], V_MID_HI, V_TOP), (U_IN_R[1], 1.0, V_MID_HI, V_TOP),
                               (0.0, U_IN_L[0], V_BOT, V_MID_LO), (U_IN_R[1], 1.0, V_BOT, V_MID_LO)):
            b.obox(fr, S(u0), S(u1), 0, 0.3, Z(v0), Z(v1), GOLD, skip_bottom=False)


tow = rect(TU0, TU1, TV0, TV1)
g.prism(tow, Z_POD, Z_TOW, GLASS)
for i in range(4):
    a, c = tow[i], tow[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    # glass mullions and floor lines
    for k in range(int(l / 1.4) + 1):
        s = l * k / int(l / 1.4)
        b.obox(fr, max(0, s - 0.04), min(l, s + 0.04), 0, 0.08, Z_POD, Z_TOW, GREY)
    for f in range(TFL + 1):
        z = Z_POD + f * FH
        b.obox(fr, 0, l, 0, 0.12, z - 0.15, z + 0.15, GREY)
    nx, ny = fr[2]
    bearing = math.degrees(math.atan2(nx, ny)) % 360
    side = min(abs((bearing - 28 + 180) % 360 - 180), abs((bearing - 208 + 180) % 360 - 180)) < 45
    nsaa(fr, l, filled=side)

# ---------------------------------------------------------------- the white top floors and the roof frame
top = rect(TU0 + 0.6, TU1 - 0.6, TV0 + 0.6, TV1 - 0.6)
b.prism(top, Z_TOW, Z_TOP, WHITE)
for i in range(4):
    a, c = top[i], top[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    n = int(l / 2.4)
    for k in range(n):
        s = (k + 0.5) * l / n
        for z in (Z_TOW + 1.0, Z_TOW + 4.4):
            g.obox(fr, s - 0.7, s + 0.7, 0.0, 0.05, z, z + 1.4, GLASS)
b.polygon(top, Z_TOP, ROOF)
b.obox(((cx, cy), u_, v_), TU0 + 0.6, TU1 - 0.6, TV0 + 0.6, TV1 - 0.6, Z_TOP, Z_TOP + 0.5, WHITE)
for uu in (TU0 + 2, TU1 - 2):
    for vv in (TV0 + 2, TV1 - 2):
        x, y = XY(uu, vv)
        b.box(x - 0.3, y - 0.3, Z_TOP, x + 0.3, y + 0.3, Z_TOP + 3.0, WHITE)
b.obox(((cx, cy), u_, v_), TU0 + 1.7, TU1 - 1.7, TV0 + 1.7, TV1 - 1.7, Z_TOP + 2.6, Z_TOP + 3.0, WHITE, skip_bottom=False)
b.done()
g.done()
A.export("calbank-hq")
