"""The National Petroleum Authority's head office at Dzorwulu junction on the N1 (George Walker Bush Highway), Accra: the
curved glass block of 2015 and the new block beside it.

References (looked at only; docs/hero/n1/npa-multichoice.md): Kobina's two pictures (12 Oct 2026: the west glass wall and the curved
front from the gate; an aerial rendering of the two blocks); Street View, Jul and Aug 2024, from the N1 (the convex
front) and from the west road (the west wall, the low bay on its columns; the new block then a bare frame under a
crane); the satellite, looked at only, for the plan of both blocks. Neither is named in OSM. Open Buildings has the
first block in four pieces under 44 to 51 m of height data, and houses where the new block stands.

Placed against the roads as the game draws them (the drive that loops round the first block, the road north-west of
the new one): the imagery leans and sits several metres off them.

The first block is an arc of six storeys, convex to the N1, 35 m in radius.
- The convex front: blue-grey curtain wall between silver panel bands. Over its eastern two thirds a two-storey glazed
  bay stands forward on blue columns, a terrace with a glass balustrade on top; two storeys of curtain wall above it;
  the top storey set back behind a terrace under a deep silver eave. The western third is a full-height bay of narrow
  panes between silver piers.
- The west wall: a flat curtain wall of square panes in a silver frame, its top rising to the south.
- The court side (not seen from any street; from the satellite): ribbon windows, and two lower wings with planted roofs.
The new block (five storeys; from the rendering and the satellite): white, a straight back to the road, a convex front
of dark glass in a white frame with a sunshade at each floor, tall slit windows in the end towards the first block,
and a glazed link between the two.
Conifers along the N1 front, cycads at the foot of the west wall. Signs and the sign pylon are left out.

Mullions, windows and trees repeat tens of times, not thousands, so they are drawn into the model's two meshes (walls,
glass) instead of standing as instances with a draw call each: the whole model is two draws.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()

SIL = A.op("acp", "#c6cace", rough=0.35, metal=0.55, wear=0.12)       # silver composite panel
SIL_D = A.op("acp", "#aeb3b8", rough=0.4, metal=0.55, wear=0.15)
MUL = A.op("metal", "#dfe3e6", rough=0.4, metal=0.5)                  # mullions
GLASS = A.gl("#58788f", 0.6)                                          # the curtain wall: blue-grey, reflective
GLASS_W = A.gl("#7393a8", 0.62)                                       # the west wall, paler
GLASS_D = A.gl("#25323d", 0.45)                                       # ground-floor and ribbon glazing
GLASS_B = A.gl("#9db4bd", 0.5)                                        # balustrades
BLUE = A.op("render", "#1e4d98", rough=0.5, wear=0.1)                 # the bay's columns
ROOF = A.op("concrete", "#b7b1a4", rough=0.9, wear=0.4)
MEMB = A.op("concrete", "#4b4e51", rough=0.9, wear=0.3)               # dark roofing on the court wings
GREEN = A.op("render", "#5c7b46", rough=0.95)                         # planted roofs
PLANT = A.op("render", "#a6a9aa", rough=0.7, wear=0.3)                # rooftop units
WHITE = A.op("render", "#eeeeea", rough=0.7, wear=0.25)               # the new block
GLASS_N = A.gl("#27384a", 0.5)                                        # its curtain wall
SOFFIT = A.op("render", "#d9dbdc", rough=0.8)
CONC = A.op("concrete", "#a9a59b", rough=0.9, wear=0.4)
CONIFER = A.op("render", "#3d6a33", rough=0.95)
CYCAD = A.op("render", "#4f7a36", rough=0.9)


class Face:
    """A wall line from p0 to p1: t along it, d out to the right of travel, z up."""

    def __init__(self, p0, p1):
        self.p0, self.p1 = p0, p1
        self.fr, self.L = A.frame_of(p0, p1)

    def pt(self, t, d, z):
        (o, tt, nn) = self.fr
        return (o[0] + tt[0] * t + nn[0] * d, o[1] + tt[1] * t + nn[1] * d, z)

    @property
    def heading(self):
        return math.atan2(self.fr[1][1], self.fr[1][0])

    def split(self, n, t0=0.0, t1=None):
        t1 = self.L if t1 is None else t1
        ps = [self.pt(t0 + (t1 - t0) * k / n, 0, 0)[:2] for k in range(n + 1)]
        return [Face(a, b) for a, b in zip(ps, ps[1:])]


def arc(c, r, a0, a1, n):
    """Chords of an arc from a0 to a1 (degrees): going anticlockwise they face away from the centre, clockwise towards it."""
    ps = [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), c[1] + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]
    return [Face(a, b) for a, b in zip(ps, ps[1:])]


def pol(c, r, a):
    return (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))


def stamp(bld, tris, mat, loc, heading, scale=(1.0, 1.0, 1.0)):
    """A small repeated shape drawn into a builder: its triangles scaled, turned about z and moved. These models repeat
    their parts tens of times, not thousands, so the parts ride in the model's two meshes instead of a draw each."""
    c, s = math.cos(heading), math.sin(heading)
    for t in tris:
        bld.face([(loc[0] + p[0] * scale[0] * c - p[1] * scale[1] * s, loc[1] + p[0] * scale[0] * s + p[1] * scale[1] * c, loc[2] + p[2] * scale[2]) for p in t], mat)


def sector(c, r0, r1, a0, a1, n):
    """An annular sector as a counter-clockwise ring."""
    return A.ccw([pol(c, r1, a0 + (a1 - a0) * k / n) for k in range(n + 1)] + [pol(c, r0, a1 - (a1 - a0) * k / n) for k in range(n + 1)])


# a bar in the unit frame (x along the wall, out is -y, z up): its face and two sides
bar = []
for q in ([(0, -1, 0), (1, -1, 0), (1, -1, 1), (0, -1, 1)], [(0, 0, 0), (0, -1, 0), (0, -1, 1), (0, 0, 1)], [(1, -1, 0), (1, 0, 0), (1, 0, 1), (1, -1, 1)]):
    bar += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
# a window of the new block: a pane
win = []
for (x0, x1, z0, z1, y) in ((0, 1, 0, 1, 0.0), ):
    win += [[(x0, y, z0), (x1, y, z0), (x1, y, z1)], [(x0, y, z0), (x1, y, z1), (x0, y, z1)]]
# a conifer: a narrow cone on a short stem
cone = []
for k in range(6):
    a0, a1 = 2 * math.pi * k / 6, 2 * math.pi * (k + 1) / 6
    p0, p1 = (0.75 * math.cos(a0), 0.75 * math.sin(a0), 0.9), (0.75 * math.cos(a1), 0.75 * math.sin(a1), 0.9)
    q0, q1 = (0.5 * math.cos(a0 + 0.5), 0.5 * math.sin(a0 + 0.5), 3.6), (0.5 * math.cos(a1 + 0.5), 0.5 * math.sin(a1 + 0.5), 3.6)
    cone += [[p0, p1, q1], [p0, q1, q0], [q0, q1, (0.0, 0.0, 6.8)], [(0.0, 0.0, 0.2), p1, p0]]

ob = A.Builder("ground-midnpa-walls")
gb = A.Builder("ground-midnpa-glass")
ZB = -3.0


def mullions(faces, z0, z1, d=0.0, w=0.08, last=True, bld=None):
    """A vertical bar at the start of each face (and the end of the last)."""
    bld = bld or ob
    for i, f in enumerate(faces):
        x, y, _ = f.pt(-w / 2, d, 0)
        stamp(bld, bar, MUL, (x, y, z0), f.heading, (w, 0.07, z1 - z0))
    if last and faces:
        f = faces[-1]
        x, y, _ = f.pt(f.L - w / 2, d, 0)
        stamp(bld, bar, MUL, (x, y, z0), f.heading, (w, 0.07, z1 - z0))


def glass(faces, z0, z1, mat, d=0.0, lines=(), bars=True):
    """Curtain wall on a run of faces: a pane per face, a mullion at each joint, transoms at the heights in `lines`."""
    for f in faces:
        gb.quad(f.pt(0, d, z0), f.pt(f.L, d, z0), f.pt(f.L, d, z1), f.pt(0, d, z1), mat)
        for z in lines:
            ob.quad(f.pt(0, d + 0.03, z - 0.045), f.pt(f.L, d + 0.03, z - 0.045), f.pt(f.L, d + 0.03, z + 0.045), f.pt(0, d + 0.03, z + 0.045), MUL)
    if bars:
        mullions(faces, z0, z1, d)


def band(faces, z0, z1, mat, d0=0.0, d1=0.25, under=True):
    """A panel band standing d1 proud along a run of faces: its face, top and underside."""
    for f in faces:
        ob.quad(f.pt(0, d1, z0), f.pt(f.L, d1, z0), f.pt(f.L, d1, z1), f.pt(0, d1, z1), mat)
        ob.quad(f.pt(0, d1, z1), f.pt(f.L, d1, z1), f.pt(f.L, d0, z1), f.pt(0, d0, z1), mat)
        if under:
            ob.quad(f.pt(0, d0, z0), f.pt(f.L, d0, z0), f.pt(f.L, d1, z0), f.pt(0, d1, z0), SOFFIT)


def wall(faces, z0, z1, mat, d=0.0):
    for f in faces:
        ob.quad(f.pt(0, d, z0), f.pt(f.L, d, z0), f.pt(f.L, d, z1), f.pt(0, d, z1), mat)


# ================================================================================================ the first block
C1 = (1.5, -15.5)
R0, RI = 35.0, 19.0
AE, AW = 50.0, 150.0                       # the arc's east and west ends (degrees anticlockwise from east)
G, F = 4.2, 3.4
L = [G + F * k for k in range(6)]          # floor levels 1..5 and the roof slab (21.2)
TOP = L[5]
PA = pol(C1, R0, AW)                       # the west wall's north corner
WD = (0.57, -0.82)                         # along the west wall, north to south
PB = (PA[0] + WD[0] * 20.0, PA[1] + WD[1] * 20.0)
AB = math.degrees(math.atan2(PB[1] - C1[1], PB[0] - C1[0]))            # where the west wall meets the court side
plan = A.ccw([pol(C1, R0, AE + (AW - AE) * k / 40) for k in range(41)] + [PB] + [pol(C1, RI, AB - (AB - AE) * k / 40) for k in range(1, 41)])

# ---- the convex front
AT0, AT1 = 121.5, 148.5                    # the full-height bay of narrow panes
AB0, AB1 = 58.0, 116.0                     # the bay standing forward on columns
RB = 38.8
main = arc(C1, R0, AE, AT0 - 2.0, 30)
# ground storey: dark glazing back behind the columns
glass(arc(C1, R0 - 1.2, AE, AT0 - 2.0, 15), 0.0, G, GLASS_D, bars=False)
band(main, G - 0.5, G + 0.25, SIL, d0=-1.2, d1=0.2)
# storeys 1 and 2 where the bay does not cover them
for (a0, a1, n) in ((AE, AB0, 4), (AB1, AT0 - 2.0, 2)):
    fs = arc(C1, R0, a0, a1, n)
    glass(fs, G + 0.25, L[2] - 0.4, GLASS, lines=(L[1],))
    band(fs, L[2] - 0.4, L[2] + 0.3, SIL)
# storeys 3 and 4 over the whole run, a band and a glass balustrade at the top storey's terrace
glass(main, L[2] + 0.3, L[4] - 0.3, GLASS, lines=(L[3],))
band(main, L[4] - 0.3, L[4] + 0.15, SIL, d1=0.3)
for f in arc(C1, R0 + 0.2, AE, AT0 - 2.0, 15):
    gb.quad(f.pt(0, 0, L[4] + 0.15), f.pt(f.L, 0, L[4] + 0.15), f.pt(f.L, 0, L[4] + 1.15), f.pt(0, 0, L[4] + 1.15), GLASS_B)
# the top storey set back: panel wall with a ribbon of glass in bays
topw = arc(C1, R0 - 1.8, AE, AT0 - 2.0, 15)
wall(topw, L[4], L[4] + 0.9, SIL)
wall(topw, L[4] + 2.6, TOP, SIL)
for i, f in enumerate(topw):
    gb.quad(f.pt(0.25, 0, L[4] + 0.9), f.pt(f.L - 0.25, 0, L[4] + 0.9), f.pt(f.L - 0.25, 0, L[4] + 2.6), f.pt(0.25, 0, L[4] + 2.6), GLASS_D)
    ob.quad(f.pt(-0.25, 0.02, L[4] + 0.9), f.pt(0.25, 0.02, L[4] + 0.9), f.pt(0.25, 0.02, L[4] + 2.6), f.pt(-0.25, 0.02, L[4] + 2.6), SIL)
ob.polygon(sector(C1, R0 - 1.8, R0 + 0.2, AE, AT0 - 2.0, 15), L[4], CONC)
# the deep eave over it, round to the west wall
eave = arc(C1, R0 + 1.3, AE, AW, 34)
band(eave, TOP - 0.3, TOP + 0.8, SIL, d0=-3.4, d1=0.0)

# the bay on columns: storeys 1 and 2, its soffit, its roof a terrace
bay = arc(C1, RB, AB0, AB1, 20)
band(bay, G, G + 0.7, SIL, d0=-0.1, d1=0.15)
glass(bay, G + 0.7, L[2] - 0.8, GLASS, lines=(L[1],))
band(bay, L[2] - 0.8, L[2], SIL, d0=-0.1, d1=0.2)
for a in (AB0, AB1):                                             # its ends
    e = Face(pol(C1, R0, a), pol(C1, RB, a)) if a == AB0 else Face(pol(C1, RB, a), pol(C1, R0, a))
    wall([e], G, L[2], SIL)
ob.polygon(sector(C1, R0 - 1.2, RB, AB0, AB1, 20), G, SOFFIT)
ob.polygon(sector(C1, R0, RB, AB0, AB1, 20), L[2], CONC)
for f in arc(C1, RB - 0.1, AB0, AB1, 20):
    gb.quad(f.pt(0, 0, L[2]), f.pt(f.L, 0, L[2]), f.pt(f.L, 0, L[2] + 1.05), f.pt(0, 0, L[2] + 1.05), GLASS_B)
for k in range(6):
    cx, cy = pol(C1, RB - 0.7, AB0 + 4.0 + (AB1 - AB0 - 8.0) * k / 5)
    ob.lathe(cx, cy, [(0.32, ZB, BLUE), (0.32, G, BLUE)], seg=8)

# the full-height bay at the west end of the front: narrow panes between silver piers
tower = arc(C1, R0 + 0.5, AT0, AT1, 20)
glass(tower, 0.5, TOP - 0.3, GLASS, lines=tuple(L[:5]))
band(tower, 0.0, 0.5, SIL, d1=0.1, under=False)
for (a0, a1) in ((AT0 - 2.0, AT0), (AT1, AW)):
    p = arc(C1, R0 + 0.7, a0, a1, 1)
    wall(p, 0.0, TOP + 0.8, SIL)
    for a, back in ((a0, True), (a1, False)):
        e = Face(pol(C1, R0 - 0.5, a), pol(C1, R0 + 0.7, a)) if back else Face(pol(C1, R0 + 0.7, a), pol(C1, R0 - 0.5, a))
        wall([e], 0.0, TOP + 0.8, SIL)

# ---- the west wall: square panes in a silver frame whose top rises to the south
FW = Face(PA, PB)
zt = lambda t: TOP + 1.2 + 5.2 * t / FW.L
T0, T1, Z0 = 1.2, FW.L - 1.8, 0.9
gb.face([FW.pt(T0, 0, Z0), FW.pt(T1, 0, Z0), FW.pt(T1, 0, zt(T1) - 1.3), FW.pt(T0, 0, zt(T0) - 1.3)], GLASS_W)
n = 10
for k in range(n + 1):
    t = T0 + (T1 - T0) * k / n
    x, y, _ = FW.pt(t - 0.035, 0.0, 0)
    stamp(ob, bar, MUL, (x, y, Z0), FW.heading, (0.09, 0.08, zt(t) - 1.3 - Z0))
z = Z0 + 1.7
while z < zt(T1) - 1.4:
    ta = T0 if z < zt(T0) - 1.3 else T0 + (z - (zt(T0) - 1.3)) * FW.L / 5.2
    ob.quad(FW.pt(ta, 0.03, z - 0.045), FW.pt(T1, 0.03, z - 0.045), FW.pt(T1, 0.03, z + 0.045), FW.pt(ta, 0.03, z + 0.045), MUL)
    z += 1.7
FD = 0.4                                                          # how far the frame stands out
ob.obox(FW.fr, 0.0, T0, -0.5, FD, ZB, zt(T0), SIL)
ob.obox(FW.fr, T1, FW.L, -0.5, FD, ZB, zt(FW.L), SIL)
ob.obox(FW.fr, T0, T1, -0.5, FD, ZB, Z0, SIL)
ob.quad(FW.pt(0, FD, zt(0) - 1.3), FW.pt(FW.L, FD, zt(FW.L) - 1.3), FW.pt(FW.L, FD, zt(FW.L)), FW.pt(0, FD, zt(0)), SIL)
ob.quad(FW.pt(0, FD, zt(0)), FW.pt(FW.L, FD, zt(FW.L)), FW.pt(FW.L, -0.5, zt(FW.L)), FW.pt(0, -0.5, zt(0)), SIL)
ob.quad(FW.pt(T0, 0.0, zt(T0) - 1.3), FW.pt(T1, 0.0, zt(T1) - 1.3), FW.pt(T1, FD, zt(T1) - 1.3), FW.pt(T0, FD, zt(T0) - 1.3), SOFFIT)
ob.quad(FW.pt(FW.L, -0.5, ZB), FW.pt(0, -0.5, ZB), FW.pt(0, -0.5, zt(0)), FW.pt(FW.L, -0.5, zt(FW.L)), SIL)      # its back, above the roof

# ---- the east end: panel, a glazed strip up its middle
FE = Face(pol(C1, RI, AE), pol(C1, R0, AE))
wall([FE], ZB, TOP + 0.8, SIL)
strip = FE.split(5, 4.5, 11.5)
glass(strip, G, TOP - 0.6, GLASS, d=0.05, lines=tuple(L[1:5]))

# ---- the court side: panel with a ribbon of glass at each floor; two lower wings with planted roofs
court = arc(C1, RI, AB, AE, 36)
wall(court, ZB, TOP + 0.8, SIL_D)
for k in range(6):
    z = (0.0 if k == 0 else L[k - 1]) + 1.0
    for f in court:
        gb.quad(f.pt(0, 0.03, z), f.pt(f.L, 0.03, z), f.pt(f.L, 0.03, z + 1.7), f.pt(0, 0.03, z + 1.7), GLASS_D)
for (r_in, a0, a1, h, green) in ((10.0, 62.0, 118.0, L[1], (66.0, 92.0)), (8.0, 126.0, AB - 4.0, L[2], (128.0, AB - 6.0))):
    inner = arc(C1, r_in, a1, a0, 10)
    wall(inner, ZB, h + 0.5, SIL_D)
    for k in range(round((h - G) / F) + 1):
        z = (0.0 if k == 0 else L[k - 1]) + 0.9
        for f in inner:
            gb.quad(f.pt(0, 0.03, z), f.pt(f.L, 0.03, z), f.pt(f.L, 0.03, z + 1.9), f.pt(0, 0.03, z + 1.9), GLASS_D)
    wall([Face(pol(C1, r_in, a0), pol(C1, RI, a0)), Face(pol(C1, RI, a1), pol(C1, r_in, a1))], ZB, h + 0.5, SIL_D)
    ob.polygon(sector(C1, r_in, RI, a0, a1, 10), h, MEMB)
    ob.polygon(sector(C1, r_in + 1.2, RI - 1.2, green[0], green[1], 8), h + 0.12, GREEN)

# ---- the roof and what stands on it
ob.polygon(plan, TOP + 0.45, ROOF)
for (a, r, w, d, h) in ((70.0, 27.0, 3.2, 2.2, 1.8), (88.0, 26.0, 2.4, 2.4, 2.4), (104.0, 27.5, 4.0, 2.0, 1.6), (128.0, 27.0, 3.0, 3.0, 2.6)):
    cx, cy = pol(C1, r, a)
    t = (-math.sin(math.radians(a)), math.cos(math.radians(a)))
    ob.obox(((cx, cy), t, (math.cos(math.radians(a)), math.sin(math.radians(a)))), -w / 2, w / 2, -d / 2, d / 2, TOP + 0.45, TOP + 0.45 + h, PLANT)
ob.done()
gb.done()

# ================================================================================================ the new block
nb = A.Builder("ground-midnpb-walls")
ng = A.Builder("ground-midnpb-glass")
WC = (-70.7, -38.7)                        # its west corner; u along the back wall, v out to the court
U, V = (0.69, 0.724), (0.724, -0.69)
Q = lambda u, v: (WC[0] + U[0] * u + V[0] * v, WC[1] + U[1] * u + V[1] * v)
NG, NF = 4.2, 3.6
NL = [NG + NF * k for k in range(5)]       # floor levels 1..4 and the roof (18.6)
NTOP = NL[4]
BL, DEP = 31.8, 0.92                       # the back wall's length; the depth drawn a little short of the imagery
E1, E2 = (41.4, 17.8 * DEP), (-8.1, 19.5 * DEP)                 # the front's two ends
CC = (15.65, -10.67 * DEP + 0.0)
RC = math.dist(CC, E1)
a1 = math.degrees(math.atan2(E1[1] - CC[1], E1[0] - CC[0]))
a2 = math.degrees(math.atan2(E2[1] - CC[1], E2[0] - CC[0]))
NFR = 22
front_uv = [(CC[0] + RC * math.cos(math.radians(a2 + (a1 - a2) * k / NFR)), CC[1] + RC * math.sin(math.radians(a2 + (a1 - a2) * k / NFR))) for k in range(NFR + 1)]
front_uv[0], front_uv[-1] = E2, E1
fpts = [Q(*p) for p in front_uv]           # from the south-west end to the north-east end
nplan = A.ccw([Q(0, 0), Q(BL, 0)] + fpts[::-1])
nb.prism(nplan, ZB, NTOP + 1.0, WHITE)
nb.polygon(nplan, NTOP + 0.2, ROOF)
# the front: travelling from the south-west end to the north-east one the court is on the right
ff = [Face(a, b) for a, b in zip(fpts, fpts[1:])]
mid = ff[2:-2]
for f in mid:
    ng.quad(f.pt(0, 0.12, NG + 0.3), f.pt(f.L, 0.12, NG + 0.3), f.pt(f.L, 0.12, NTOP - 0.5), f.pt(0, 0.12, NTOP - 0.5), GLASS_N)
    ng.quad(f.pt(0, 0.05, 0.3), f.pt(f.L, 0.05, 0.3), f.pt(f.L, 0.05, NG - 0.5), f.pt(0, 0.05, NG - 0.5), GLASS_D)
    for k in range(4):                                           # a sunshade at each floor
        z = NL[k]
        nb.quad(f.pt(0, 0.12, z), f.pt(f.L, 0.12, z), f.pt(f.L, 0.75, z), f.pt(0, 0.75, z), WHITE)
        nb.quad(f.pt(0, 0.75, z - 0.14), f.pt(f.L, 0.75, z - 0.14), f.pt(f.L, 0.75, z), f.pt(0, 0.75, z), WHITE)
    nb.quad(f.pt(0, 0.4, NTOP - 0.5), f.pt(f.L, 0.4, NTOP - 0.5), f.pt(f.L, 0.4, NTOP + 1.0), f.pt(0, 0.4, NTOP + 1.0), WHITE)     # the frame's head
    nb.quad(f.pt(0, 0.0, NTOP - 0.5), f.pt(f.L, 0.0, NTOP - 0.5), f.pt(f.L, 0.4, NTOP - 0.5), f.pt(0, 0.4, NTOP - 0.5), SOFFIT)
mullions(mid, NG + 0.3, NTOP - 0.5, d=0.12, w=0.07, bld=nb)
for f in (ff[1], ff[-2]):                                        # the frame's two legs
    nb.obox(f.fr, 0.0, f.L, 0.0, 0.4, ZB, NTOP + 1.0, WHITE)
for k in range(5):                                               # the south-west end bay: a square window a floor
    f = ff[0]
    z = (0.0 if k == 0 else NL[k - 1]) + 1.2
    x, y, _ = f.pt(f.L / 2 - 0.6, 0.02, 0)
    stamp(ng, win, GLASS_D, (x, y, z), f.heading, (1.2, 1.0, 1.2))
# the end towards the first block: three tall slits; the other end and the back: windows a floor
fne = Face(fpts[-1], Q(BL, 0))
for t in (5.0, 9.0, 13.0):
    x, y, _ = fne.pt(t, 0.02, 0)
    stamp(ng, win, GLASS_D, (x, y, NG + 1.0), fne.heading, (1.1, 1.0, NTOP - NG - 2.6))
x, y, _ = fne.pt(4.0, 0.02, 0)
stamp(ng, win, GLASS_D, (x, y, 0.3), fne.heading, (11.0, 1.0, NG - 1.0))
fsw = Face(Q(0, 0), fpts[0])
fbk = Face(Q(BL, 0), Q(0, 0))
for f, ts in ((fsw, (4.0, 9.5, 15.0)), (fbk, tuple(2.2 + 3.45 * k for k in range(9)))):
    for k in range(5):
        z = (0.0 if k == 0 else NL[k - 1]) + 1.1
        for t in ts:
            x, y, _ = f.pt(t - 0.9, 0.02, 0)
            stamp(ng, win, GLASS_D, (x, y, z), f.heading, (1.8, 1.0, 1.4))
# on the roof: two boxes
for (u, v, w, d, h) in ((10.0, 9.0, 5.0, 4.0, 3.0), (25.0, 12.0, 4.0, 3.5, 2.4)):
    nb.obox((Q(u, v), U, V), -w / 2, w / 2, -d / 2, d / 2, NTOP + 0.2, NTOP + 0.2 + h, WHITE)
# the glazed link to the first block, over the drive
la, lb = Q(BL + 4.0, 9.0), (PB[0] - 1.5, PB[1] + 1.5)
lf = Face(la, lb)
nb.obox(lf.fr, 0.0, lf.L, -1.8, 1.8, NL[0] - 0.3, NL[0], SIL)
nb.obox(lf.fr, 0.0, lf.L, -1.8, 1.8, NL[2], NL[2] + 0.4, SIL)
for d in (-1.8, 1.8):
    ng.quad(lf.pt(0, d, NL[0]), lf.pt(lf.L, d, NL[0]), lf.pt(lf.L, d, NL[2]), lf.pt(0, d, NL[2]), GLASS_N)
    for k in range(int(lf.L / 1.5) + 1):
        t = min(lf.L - 0.06, k * 1.5)
        x, y, _ = lf.pt(t if d > 0 else t + 0.07, d + (0.0 if d > 0 else 0.0), 0)
        stamp(nb, bar, MUL, (x, y, NL[0]), lf.heading if d > 0 else lf.heading + math.pi, (0.07, 0.12, NL[2] - NL[0]))
nb.done()
ng.done()

# ================================================================================================ planting
tr = A.Builder("ground-midnpa-trees")
for k in range(22):                                              # conifers along the N1 front
    a = AE + 4.0 + (AW - AE - 8.0) * k / 21
    x, y = pol(C1, R0 + 7.0 + (0.4 if k % 2 else 0.0), a)
    s = 0.75 + 0.25 * ((k * 7) % 5) / 4
    stamp(tr, cone, CONIFER, (x, y, 0.0), k * 1.3, (s, s, s))
tr.done()

A.export("npa-office")
