"""The National Cathedral of Ghana (Adjaye Associates, design of 2018; works stopped in 2022 at the piling), on its site
in Ridge between Castle Road and Jomo Kenyatta Road, from Gamel Abdul Nasser Avenue to Haile Selassie Street. Built as
designed, not as it stands, on Kobina's word (21 Oct 2026: "even though it's not finished").

References (looked at only; docs/hero/landmarks/national-cathedral.md): Kobina's eight pictures of 21 Oct 2026, which are
the architects' renders and drawings: the dusk elevation from Castle Road (the panels, the plinth, the south-east end and
the bell tower), two aerial stills from the north-west and the south-east ends, the 2018 model, the site plan, the
landscape aerial with the parts named, a sketch of the south-east garden, and the front of the sanctuary; the satellite
(Esri and Google, 2026) for where the piling stands.

Sizes come from the site plan, scaled by the two cross streets it shows: Gamel Abdul Nasser Avenue and Haile Selassie
Street are 292 m apart along Castle Road, 1,417 px on the plan, so 0.2061 m a pixel (the cars on the drop-off, ~22 px,
agree). The roads 652 px apart on the plan are 136 m apart in OSM. That makes the roof 151 x 80 m in thirteen bands of
11.6 m, centred 125 m south-east of Gamel Abdul Nasser Avenue, where the piling is. Heights from the dusk elevation,
scaled by the nearest panel (its width is a band less the gap): plinth 8 m, panels 15.5 m on a 3 m arched base, the roof
at 26.5 m behind them.

Frame: u along the site, south-east positive (bearing 130.4 deg, Castle Road's line), v across, north-east positive, z
up from the podium's ground. The anchor is the roof's centre.

- The roof: thirteen bands across the site, each a catenary from the eave along the panels to the north-east edge,
  sagging deep at the ends (the concave fronts) and rising fuller towards the middle band, so the bands step up to the
  centre with glazed clerestories between them (lens-shaped: nothing at the south-west eave, ~4 m at mid-depth). The
  seven middle bands are broken across their depth into the plan's staggered cells, each a shallow scoop, whose joints
  make the "ascending series of pitched roofs". Copper-brown slats in two tones; white fascias at every band's front.
- The ends: the outer band is a porch over the plaza, its front a white catenary fascia on raking legs at the corners;
  under it the sanctuary's end wall is a screen of timber fins with doors at the foot.
- The south-west side (Castle Road): thirteen dark stone panels, one a band, on a white arched base; the stone plinth
  below, its north-western half a colonnade of brick-red piers before the glazed restaurant and events storey.
- The north-east side (Jomo Kenyatta Road): the offices, education spaces and music school in a low wing under the
  roof's high edge, and a dark pergola along the plazas.
- The plazas at both ends at the plinth's height, each with an oval pool, falling to the gardens in curved amphitheatre
  steps. The bell tower stands on the south-east plaza: a concrete shaft with the belfry open through it and a cross.
- The gardens beyond (gravel, an oval of sand, two flower beds, lawns), the double rows of trees along Castle Road and
  the palms go to the game's vegetation.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("national-cathedral")

# ------------------------------------------------------------------------------------------------ frame and sizes
T = (0.76121534, -0.6484992)         # along the site, south-east
N = (0.6484992, 0.76121534)          # across, north-east


def P(u, v, z):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v, z)


def XY(u, v):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v)


L2 = 75.6                            # half the roof's length
BW = 2 * L2 / 13                     # a band, 11.63 m
V0, V1 = -40.2, 40.2                 # the roof's south-west and north-east edges
PZ = 8.0                             # the plaza (the plinth's top)
ZE = 26.5                            # the south-west eave, the panels' top
ZB = -4.0                            # the podium's walls run this far below its ground
SEG = 24                             # segments across a band's depth

# ------------------------------------------------------------------------------------------------ looks
SLAT = A.op("panel", "#9a5a3b", rough=0.6, wear=0.25)                 # the roof's copper-brown slats, two tones
SLAT2 = A.op("panel", "#86492f", rough=0.6, wear=0.25)
SOFFIT = A.op("wood", "#a8714c", rough=0.7)                          # the porch's timber soffit
WHITE = A.op("concrete", "#ebe8e1", rough=0.75, wear=0.2)              # fascias, legs, fins, the arched base
PANEL = A.op("stone", "#5f6266", rough=0.6, wear=0.15)                 # the dark stone panels
PLINTH = A.op("stone", "#b9b5ac", rough=0.8, wear=0.3)                 # the plinth and the podium's walls
PIER = A.op("brick", "#8c4a38", rough=0.85, wear=0.2)                  # the colonnade's piers
PAVE = A.op("stone", "#d9d4c9", rough=0.85, wear=0.35)                 # the plazas
STEP = A.op("concrete", "#cdc8bd", rough=0.85, wear=0.3)
FIN = A.op("wood", "#8b5536", rough=0.7)                             # the end walls' timber fins
TOWER = A.op("concrete", "#d3cfc6", rough=0.8, wear=0.3)
CROSS = A.op("metal", "#d9d9d6", rough=0.35, metal=0.8)
BRONZE = A.op("metal", "#6d5434", rough=0.4, metal=0.85)
ROOFD = A.op("concrete", "#55595d", rough=0.9, wear=0.3)               # the wing's and pergola's dark roofs
WING = A.op("brick", "#9a5440", rough=0.85, wear=0.2)                  # the north-east wing's brick-red walls
GL_HALL = A.gl("#3a3834", 0.4, rooms=True)                              # the sanctuary's glazing (lit at night)
GL_CLR = A.gl("#4a4740", 0.45, rooms=True)                              # the clerestories
GL_WARM = A.gl("#5a4a3a", 0.35, rooms=True)                             # the restaurant and events storey
WATER = A.op("tile", "#4f8e98", rough=0.08)                            # the pools: water over pale tiles
GRAVEL = A.op("render", "#9e9282", rough=0.95, wear=0.2)
SAND = A.op("render", "#d8ccb3", rough=0.95)
BED = A.op("render", "#6f6248", rough=0.95)
LAWN = A.op("lawn", "#6e8c45")
PATH = A.op("stone", "#cfcac0", rough=0.85, wear=0.3)

ob = A.Builder("ground-midncg-cathedral")
gb = A.Builder("ground-midncg-glass")
db = A.Builder("drape_ncg-gardens")


def quad(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, bottom=False):
    """A box in the site's frame (u, v, z)."""
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else [])
    for f in faces:
        b.face([c[i] for i in f], mat)


def beam(b, p, q, w, d, mat):
    """A square-ended beam from p to q (u, v, z), w wide across, d deep up."""
    du, dv, dz = q[0] - p[0], q[1] - p[1], q[2] - p[2]
    L = math.sqrt(du * du + dv * dv + dz * dz)
    t = (du / L, dv / L, dz / L)
    a = (-t[1], t[0], 0.0)
    al = math.hypot(a[0], a[1]) or 1.0
    a = (a[0] / al, a[1] / al, 0.0)
    up = (t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0])
    def c(o, sa, su):
        return P(o[0] + a[0] * sa + up[0] * su, o[1] + a[1] * sa + up[1] * su, o[2] + a[2] * sa + up[2] * su)
    ring = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    for k in range(4):
        (s0, t0), (s1, t1) = ring[k], ring[(k + 1) % 4]
        b.quad(c(p, s0, t0), c(p, s1, t1), c(q, s1, t1), c(q, s0, t0), mat)
    b.face([c(q, s, t_) for s, t_ in ring], mat)


def fin(b, u0, u1, v0, v1, z0, z1, mat, out_u):
    """A thin fin standing out from a wall: its outer face (at out_u) and its flank on the high-v side, 4 triangles."""
    uo, ui = (u1, u0) if out_u > 0 else (u0, u1)
    quad(b, (uo, v0, z0), (uo, v1, z0), (uo, v1, z1), (uo, v0, z1), mat)
    quad(b, (ui, v1, z0), (uo, v1, z0), (uo, v1, z1), (ui, v1, z1), mat)


# ================================================================================================ the roof
# band i spans u in [-L2 + BW i, -L2 + BW (i + 1)]; its tier k counts from the ends (0) to the middle band (6)
def tier(i):
    return min(i, 12 - i)


def z_band(k, s):
    """The band's surface at s (0 at the south-west eave, 1 at the north-east edge): a catenary hung between its two
    corners, deep at the ends (11 m under the chord) and shallower towards the middle. The corners rise towards the
    middle band, 0.6 m a tier along the panels and 1 m a tier on the north-east side, so the middle band's north-east
    corner stands ~7 m over the panels (the dusk elevation's highest peak); at mid-depth the bands step up 2.2 m a tier,
    the clerestories between them lens-shaped as the plan's shadows are."""
    zsw = ZE + 0.6 * k
    zne = ZE + 1.0 + 1.0 * k
    sag = 11.0 - 1.4 * k
    return zsw + (zne - zsw) * s - sag * 4 * s * (1 - s)


# the plan's cells in the seven middle bands: joints across the depth (s from the south-west eave)
CELLS = {3: [0.333, 0.664], 4: [0.237, 0.5, 0.763], 5: [0.106, 0.368, 0.628, 0.891], 6: [0.237, 0.5, 0.763]}
SCOOP = 2.0                          # how deep a cell dips between its joints


def z_roof(i, s):
    k = tier(i)
    z = z_band(k, s)
    joints = CELLS.get(k)
    if joints:
        cuts = [0.0] + joints + [1.0]
        for a, b in zip(cuts, cuts[1:]):
            if a <= s <= b:
                t = (s - a) / (b - a)
                z -= SCOOP * 4 * t * (1 - t)
                break
    return z


def s_samples(i):
    """Sample points across a band's depth: even steps, plus every cell joint (where the surface has a crease)."""
    ss = {k / SEG for k in range(SEG + 1)}
    for j in CELLS.get(tier(i), []):
        ss.add(j)
    return sorted(ss)


TILT = 0.0                           # a band pitches up towards the middle by this share of the step to the next
RIDGE = 1.2                          # the middle band's ridge across the site


def zt(i, u, s):
    """The roof's top at u in band i: each band a pitched roof rising from its outer edge (towards the site's end)
    towards the middle, so the clerestory up to the next band is shorter than the step between their catenaries; the
    middle band a ridge."""
    uf = (u - (-L2 + BW * i)) / BW
    base = z_roof(i, s)
    if i < 6:
        return base + max(0.0, TILT * (z_roof(i + 1, s) - base)) * uf
    if i > 6:
        return base + max(0.0, TILT * (z_roof(i - 1, s) - base)) * (1 - uf)
    return base + RIDGE * (1 - abs(2 * uf - 1))


STRIPS = 5                           # slat strips along each band, two tones
for i in range(13):
    u0 = -L2 + BW * i
    ss = s_samples(i)
    us = [u0 + BW * k / STRIPS for k in range(STRIPS + 1)]
    if i == 6:
        us = sorted(set(us) | {u0 + BW / 2})
    for k, (ua, ub) in enumerate(zip(us, us[1:])):
        m = SLAT if k % 2 == 0 else SLAT2
        for sa, sb in zip(ss, ss[1:]):
            va, vb = V0 + (V1 - V0) * sa, V0 + (V1 - V0) * sb
            quad(ob, (ua, va, zt(i, ua, sa)), (ub, va, zt(i, ub, sa)), (ub, vb, zt(i, ub, sb)), (ua, vb, zt(i, ua, sb)), m)
        # the north-east edge: a white fascia down from the band's edge
        za, zb = zt(i, ua, 1.0), zt(i, ub, 1.0)
        quad(ob, (ua, V1, za - 1.4), (ub, V1, zb - 1.4), (ub, V1, zb), (ua, V1, za), WHITE)

# clerestories between neighbouring bands: glass from the lower band's edge up to a white fascia under the higher one,
# with white fins; the outer band's front is the porch's fascia (below)
FIN_EVERY = 2.0
for i in range(12):
    ub = -L2 + BW * (i + 1)
    lo_i, hi_i = (i, i + 1) if tier(i + 1) > tier(i) else (i + 1, i)
    ss = sorted(set(s_samples(i)) | set(s_samples(i + 1)))
    face_out = -1 if hi_i == i + 1 else 1             # the riser faces the lower band
    for sa, sb in zip(ss, ss[1:]):
        va, vb = V0 + (V1 - V0) * sa, V0 + (V1 - V0) * sb
        la, lb = zt(lo_i, ub, sa), zt(lo_i, ub, sb)
        ha, hb = zt(hi_i, ub, sa), zt(hi_i, ub, sb)
        fa, fb = max(la, ha - 1.2), max(lb, hb - 1.2)
        if ha - la > 0.05 or hb - lb > 0.05:
            gb.quad(P(ub, va, la), P(ub, vb, lb), P(ub, vb, fb), P(ub, va, fa), GL_CLR)
            quad(ob, (ub, va, fa), (ub, vb, fb), (ub, vb, hb), (ub, va, ha), WHITE)
    # fins every 2 m across the depth, out on the lower band's side
    n_f = int((V1 - V0) / FIN_EVERY)
    for f in range(1, n_f):
        s = f / n_f
        lo, hi = zt(lo_i, ub, s), zt(hi_i, ub, s) - 1.2
        if hi - lo < 0.4:
            continue
        v = V0 + (V1 - V0) * s
        fin(ob, min(ub, ub + face_out * 0.4), max(ub, ub + face_out * 0.4), v - 0.12, v + 0.12, lo, hi, WHITE, face_out)

# ================================================================================================ the ends: porches
UE = L2 - BW                        # the sanctuary's end walls stand at u = +-UE, the porch's band beyond
for sgn in (-1, 1):
    uf = sgn * L2                    # the front
    uw = sgn * UE
    i_end = 0 if sgn < 0 else 12
    ss = s_samples(i_end)
    for sa, sb in zip(ss, ss[1:]):
        va, vb = V0 + (V1 - V0) * sa, V0 + (V1 - V0) * sb
        za, zb = zt(i_end, uf, sa), zt(i_end, uf, sb)
        wa, wb = zt(i_end, uw, sa), zt(i_end, uw, sb)
        # the white catenary fascia at the front, 1.6 m deep
        quad(ob, (uf, va, za - 1.6), (uf, vb, zb - 1.6), (uf, vb, zb), (uf, va, za), WHITE)
        # the timber soffit under the porch, 1.6 m under the slats
        quad(ob, (uf, va, za - 1.6), (uw, va, wa - 1.6), (uw, vb, wb - 1.6), (uf, vb, zb - 1.6), SOFFIT)
    # the end wall: glazing up to the soffit, timber fins in front, doors at the foot
    for sa, sb in zip(ss, ss[1:]):
        va, vb = V0 + (V1 - V0) * sa, V0 + (V1 - V0) * sb
        gb.quad(P(uw, va, PZ), P(uw, vb, PZ), P(uw, vb, zt(i_end, uw, sb) - 1.6), P(uw, va, zt(i_end, uw, sa) - 1.6), GL_HALL)
    n_fin = int((V1 - V0 - 2) / 0.95)
    for f in range(n_fin + 1):
        v = V0 + 1 + (V1 - V0 - 2) * f / n_fin
        s = (v - V0) / (V1 - V0)
        ztop = zt(i_end, uw + sgn * 0.85, s) - 1.6
        fu0, fu1 = sorted((uw + sgn * 0.15, uw + sgn * 0.85))
        z0 = PZ + (3.6 if f % 4 else 0.0)        # every fourth bay a door: its fin starts above the door head
        fin(ob, fu0, fu1, v - 0.09, v + 0.09, z0, ztop, FIN, sgn)
    # the door heads: a timber lintel over the foot of the screen
    lu0, lu1 = sorted((uw + sgn * 0.1, uw + sgn * 0.9))
    ubox(ob, lu0, lu1, V0 + 1, V1 - 1, PZ + 3.6, PZ + 4.1, FIN)
    # raking legs at the porch's corners: from the plaza, out beyond the front, up to the fascia's ends
    for vc, zc, vin in ((V0, zt(i_end, uf, 0.0), 1), (V1, zt(i_end, uf, 1.0), -1)):
        beam(ob, (uf + sgn * 3.5, vc + vin * 6.0, PZ), (uf, vc, zc - 0.8), 1.3, 1.9, WHITE)

# ================================================================================================ the south-west side
VP = -42.6                          # the panels' outer face
for i in range(13):
    uc = -L2 + BW * (i + 0.5)
    ubox(ob, uc - 5.2, uc + 5.2, VP, VP + 0.8, 11.0, ZE, PANEL, bottom=True)
# the arched base: a white beam under the panels, V struts at the joints, arches between them, glazing behind
ubox(ob, -L2, L2, VP - 0.2, VP + 1.4, 10.2, 11.0, WHITE, bottom=True)
for i in range(14):
    uj = -L2 + BW * i
    for du in (-2.6, 2.6):
        if -L2 <= uj + du <= L2:
            beam(ob, (uj, VP + 0.6, PZ), (uj + du, VP + 0.6, 10.3), 0.5, 0.5, WHITE)
for i in range(13):
    u0 = -L2 + BW * i + 2.6
    u1 = u0 + BW - 5.2
    # a shallow arch: the beam's soffit curves down to the struts' heads
    n = 6
    for k in range(n):
        a0, a1 = u0 + (u1 - u0) * k / n, u0 + (u1 - u0) * (k + 1) / n
        h0 = 10.2 - 0.9 * (1 - math.sin(math.pi * k / n))
        h1 = 10.2 - 0.9 * (1 - math.sin(math.pi * (k + 1) / n))
        quad(ob, (a0, VP - 0.2, h0), (a1, VP - 0.2, h1), (a1, VP - 0.2, 10.2), (a0, VP - 0.2, 10.2), WHITE)
gb.quad(P(-UE, VP + 2.0, PZ), P(UE, VP + 2.0, PZ), P(UE, VP + 2.0, ZE - 0.5), P(-UE, VP + 2.0, ZE - 0.5), GL_HALL)
# the roof's south-west edge behind the panels' tops
quad(ob, (-L2, VP + 0.8, ZE), (L2, VP + 0.8, ZE), (L2, V0, ZE), (-L2, V0, ZE), WHITE)
# and where a band's south-west corner rises over the panels' tops: glazing up to a white fascia at the band's edge
for i in range(13):
    u0 = -L2 + BW * i
    za, zb = zt(i, u0, 0.0), zt(i, u0 + BW, 0.0)
    if max(za, zb) - ZE < 0.1:
        continue
    fa, fb = max(ZE, za - 1.2), max(ZE, zb - 1.2)
    gb.quad(P(u0, V0, ZE), P(u0 + BW, V0, ZE), P(u0 + BW, V0, fb), P(u0, V0, fa), GL_CLR)
    quad(ob, (u0, V0, fa), (u0 + BW, V0, fb), (u0 + BW, V0, zb), (u0, V0, za), WHITE)

# ================================================================================================ the north-east wing
VW = 54.6                           # the wing's outer face, at the site's edge on Jomo Kenyatta Road
ZW = PZ + 12.5
# the wing's face: stone with tall glazed slots, three storeys
wf = [(-UE + 2 * UE * k / 22) for k in range(23)]
for ua, ubb in zip(wf, wf[1:]):
    um = (ua + ubb) / 2
    quad(ob, (ubb, VW, PZ), (ua, VW, PZ), (ua, VW, ZW), (ubb, VW, ZW), WING)
    gb.quad(P(um + 1.6, VW + 0.05, PZ + 1.0), P(um - 1.6, VW + 0.05, PZ + 1.0), P(um - 1.6, VW + 0.05, ZW - 1.2), P(um + 1.6, VW + 0.05, ZW - 1.2), GL_HALL)
for sgn in (-1, 1):
    quad(ob, (sgn * UE, V1, PZ), (sgn * UE, VW, PZ), (sgn * UE, VW, ZW), (sgn * UE, V1, ZW), WING)
ob.polygon([XY(-UE, V1), XY(UE, V1), XY(UE, VW), XY(-UE, VW)], ZW, ROOFD)
# above the wing, the sanctuary's north-east glazing up to the roof's edge
for i in range(1, 12):
    u0 = -L2 + BW * i
    za, zb = zt(i, u0, 1.0) - 1.4, zt(i, u0 + BW, 1.0) - 1.4
    gb.quad(P(u0 + BW, V1, ZW), P(u0, V1, ZW), P(u0, V1, za), P(u0 + BW, V1, zb), GL_HALL)
# the dark pergola along the plazas on the north-east side
for sgn in (-1, 1):
    ua, ubb = sorted((sgn * UE, sgn * 122.0))
    ubox(ob, ua, ubb, VW - 5.0, VW, PZ + 4.2, PZ + 4.7, ROOFD, bottom=True)
    n = int((ubb - ua) / 6.0)
    for k in range(n + 1):
        uu = ua + (ubb - ua) * k / n
        ubox(ob, uu - 0.15, uu + 0.15, VW - 0.4, VW - 0.1, PZ, PZ + 4.2, WHITE)

# ================================================================================================ the podium
UP = 128.0                          # the podium's outer ends (the steps' foot) at mid-depth
VS0, VS1 = -44.6, VW                # its south-west face and north-east edge
BULGE = 11.0                        # the steps' foot bows out this far at mid-depth
STEPS = 16
DEPTH = 24.0                        # the flight's run at mid-depth


def end_u(v, d):
    """The podium's end at depth v, d metres in from the steps' foot (positive u side; mirrored for the other)."""
    t = (v - (VS0 + VS1) / 2) / ((VS1 - VS0) / 2)
    return UP - BULGE * t * t - d


ARC = 20
vs = [VS0 + (VS1 - VS0) * k / ARC for k in range(ARC + 1)]
for sgn in (-1, 1):
    # the plaza (paving) between the sanctuary's end wall and the top step
    for va, vb in zip(vs, vs[1:]):
        ua_, ub_ = end_u(va, DEPTH), end_u(vb, DEPTH)
        quad(ob, (sgn * UE, va, PZ), (sgn * ua_, va, PZ), (sgn * ub_, vb, PZ), (sgn * UE, vb, PZ), PAVE) if sgn > 0 else \
            quad(ob, (sgn * ua_, va, PZ), (sgn * UE, va, PZ), (sgn * UE, vb, PZ), (sgn * ub_, vb, PZ), PAVE)
    # the amphitheatre steps: STEPS treads and risers down to the gardens
    for k in range(STEPS):
        d0, d1 = DEPTH * k / STEPS, DEPTH * (k + 1) / STEPS
        z_top = PZ * (1 - k / STEPS)          # tread k from the top: at the riser's top
        z_tread = PZ * (1 - (k + 1) / STEPS)
        for va, vb in zip(vs, vs[1:]):
            a0, b0 = end_u(va, DEPTH - d0), end_u(vb, DEPTH - d0)
            a1, b1 = end_u(va, DEPTH - d1), end_u(vb, DEPTH - d1)
            if sgn > 0:
                quad(ob, (a0, va, z_top), (a0, va, z_tread), (b0, vb, z_tread), (b0, vb, z_top), STEP)      # riser
                quad(ob, (a0, va, z_tread), (a1, va, z_tread), (b1, vb, z_tread), (b0, vb, z_tread), STEP)  # tread
            else:
                quad(ob, (-b0, vb, z_top), (-b0, vb, z_tread), (-a0, va, z_tread), (-a0, va, z_top), STEP)
                quad(ob, (-b0, vb, z_tread), (-b1, vb, z_tread), (-a1, va, z_tread), (-a0, va, z_tread), STEP)
    # the foot: a skirt down into the ground
    for va, vb in zip(vs, vs[1:]):
        a, b = end_u(va, 0.0), end_u(vb, 0.0)
        if sgn > 0:
            quad(ob, (a, va, 0.02), (a, va, ZB), (b, vb, ZB), (b, vb, 0.02), STEP)
        else:
            quad(ob, (-b, vb, 0.02), (-b, vb, ZB), (-a, va, ZB), (-a, va, 0.02), STEP)
    # the cheeks of the flight along both long sides: the plinth wall falling with the steps
    for vside, out in ((VS0, -1), (VS1, 1)):
        ut, uf_ = end_u(vside, DEPTH), end_u(vside, 0.0)
        ring = [(sgn * UE, PZ), (sgn * ut, PZ), (sgn * uf_, 0.0), (sgn * uf_, ZB), (sgn * UE, ZB)]
        pts = [P(u, vside, z) for u, z in ring]
        if (out > 0) == (sgn > 0):
            pts = pts[::-1]
        ob.face(pts, PLINTH)

# the sanctuary's floor over the podium (closes it under the porches and the hall)
ob.polygon([XY(-UE, VS0), XY(UE, VS0), XY(UE, VW), XY(-UE, VW)], PZ, PAVE)
# the long walls of the plinth
for vside, out in ((VS0, -1), (VS1, 1)):
    pts = [P(-UE, vside, ZB), P(UE, vside, ZB), P(UE, vside, PZ), P(-UE, vside, PZ)]
    ob.face(pts if out < 0 else pts[::-1], PLINTH)
# the colonnade along the plinth's north-western half on Castle Road: brick-red piers before the glazed storey
CU0, CU1 = -UE + 4.0, -6.0
n_bay = int((CU1 - CU0) / 5.8)
gb.quad(P(CU0, VS0 - 0.05, 0.3), P(CU1, VS0 - 0.05, 0.3), P(CU1, VS0 - 0.05, 6.0), P(CU0, VS0 - 0.05, 6.0), GL_WARM)
for k in range(n_bay + 1):
    uu = CU0 + (CU1 - CU0) * k / n_bay
    ubox(ob, uu - 0.9, uu + 0.9, VS0 - 1.2, VS0 - 0.05, 0.0, 6.0, PIER)
ubox(ob, CU0 - 1.0, CU1 + 1.0, VS0 - 1.4, VS0, 6.0, 6.6, PLINTH, bottom=True)
# the plaza's coping along Castle Road, from the top step at one end to the other's (the flights have their cheeks)
UC = end_u(VS0, DEPTH)
ubox(ob, -UC, UC, VS0 - 0.3, VS0 + 0.6, PZ, PZ + 1.1, PLINTH)

# the oval pools on the plazas (from the plan)
for uc, vc, a, b in ((-88.1, 20.1, 6.9, 17.5), (86.9, -10.8, 6.7, 19.5)):
    ring = [XY(uc + a * math.cos(2 * math.pi * k / 28), vc + b * math.sin(2 * math.pi * k / 28)) for k in range(28)]
    rim = [XY(uc + (a + 0.6) * math.cos(2 * math.pi * k / 28), vc + (b + 0.6) * math.sin(2 * math.pi * k / 28)) for k in range(28)]
    ob.polygon(A.ccw(ring), PZ + 0.12, WATER)
    ob.polygon_holes(A.ccw(rim), [A.ccw(ring)], PZ + 0.25, PLINTH)
    for k in range(28):
        p, q = rim[k], rim[(k + 1) % 28]
        ob.quad((q[0], q[1], PZ), (p[0], p[1], PZ), (p[0], p[1], PZ + 0.25), (q[0], q[1], PZ + 0.25), PLINTH)

# ================================================================================================ the bell tower
TU, TV = 104.0, 31.0               # on the south-east plaza, by the north-east side
TW, TD = 5.0, 8.0                  # along u, along v
TH = PZ + 44.0                     # the shaft's top
BEL0, BEL1 = TH - 13.0, TH - 3.0   # the belfry, open through the shaft
# the shaft: four walls, the belfry cut through the long (v) faces and a slot down the short faces' upper half
t_u0, t_u1, t_v0, t_v1 = TU - TW / 2, TU + TW / 2, TV - TD / 2, TV + TD / 2
for (ua, va, ub_, vb, slot) in ((t_u0, t_v0, t_u1, t_v0, False), (t_u1, t_v0, t_u1, t_v1, True), (t_u1, t_v1, t_u0, t_v1, False), (t_u0, t_v1, t_u0, t_v0, True)):
    if slot:     # the short faces (across v... these run along v): the belfry opening through them
        quad(ob, (ua, va, PZ), (ub_, vb, PZ), (ub_, vb, BEL0), (ua, va, BEL0), TOWER)
        quad(ob, (ua, va, BEL1), (ub_, vb, BEL1), (ub_, vb, TH), (ua, va, TH), TOWER)
        m0 = ((ua + ub_) / 2, (va + vb) / 2)
        # the jambs either side of the opening (1.6 m each)
        for f0, f1 in ((0.0, 0.17), (0.83, 1.0)):
            pa = (ua + (ub_ - ua) * f0, va + (vb - va) * f0)
            pb = (ua + (ub_ - ua) * f1, va + (vb - va) * f1)
            quad(ob, (pa[0], pa[1], BEL0), (pb[0], pb[1], BEL0), (pb[0], pb[1], BEL1), (pa[0], pa[1], BEL1), TOWER)
    else:        # the narrow faces: a slot down the upper half
        quad(ob, (ua, va, PZ), (ub_, vb, PZ), (ub_, vb, TH * 0.55), (ua, va, TH * 0.55), TOWER)
        for f0, f1 in ((0.0, 0.42), (0.58, 1.0)):
            pa = (ua + (ub_ - ua) * f0, va + (vb - va) * f0)
            pb = (ua + (ub_ - ua) * f1, va + (vb - va) * f1)
            quad(ob, (pa[0], pa[1], TH * 0.55), (pb[0], pb[1], TH * 0.55), (pb[0], pb[1], TH), (pa[0], pa[1], TH), TOWER)
        pa = (ua + (ub_ - ua) * 0.42, va + (vb - va) * 0.42)
        pb = (ua + (ub_ - ua) * 0.58, va + (vb - va) * 0.58)
        quad(ob, (pa[0], pa[1], TH * 0.55), (pb[0], pb[1], TH * 0.55), (pb[0], pb[1], TH), (pa[0], pa[1], TH), A.op("concrete", "#2f3032", rough=0.9))
ob.polygon([XY(t_u0, t_v0), XY(t_u1, t_v0), XY(t_u1, t_v1), XY(t_u0, t_v1)], TH, TOWER)
# the belfry's floor and ceiling, and the bell
ob.polygon([XY(t_u0, t_v0), XY(t_u1, t_v0), XY(t_u1, t_v1), XY(t_u0, t_v1)], BEL0, TOWER)
cx, cy = XY(TU, TV)
ob.lathe(cx, cy, [(0.0, BEL1 - 0.6, BRONZE), (0.5, BEL1 - 0.8, BRONZE), (0.7, BEL1 - 2.0, BRONZE), (1.25, BEL1 - 3.4, BRONZE), (0.0, BEL1 - 3.4, BRONZE)], seg=10)
# the base: an open frame on a low plinth
ubox(ob, t_u0 - 1.2, t_u1 + 1.2, t_v0 - 1.2, t_v1 + 1.2, PZ, PZ + 0.6, TOWER)
# the cross
ubox(ob, TU - 0.22, TU + 0.22, TV - 0.22, TV + 0.22, TH, TH + 7.0, CROSS)
ubox(ob, TU - 0.22, TU + 0.22, TV - 1.6, TV + 1.6, TH + 4.6, TH + 5.05, CROSS)

# ================================================================================================ the gardens
# beyond each flight: a promenade at the steps' foot, then gravel with an oval of sand and two flower beds, lawns at the
# far side. On the ground (draped), cut into triangles of a few metres so they follow the terrain.
def fine_quad(b, a, c, d, e, mat, step=6.0):
    """A quad on the ground in (u, v), subdivided so no triangle is larger than `step` metres."""
    nu = max(1, int(math.ceil(max(math.dist(a, c), math.dist(e, d)) / step)))
    nv = max(1, int(math.ceil(max(math.dist(a, e), math.dist(c, d)) / step)))
    def at(fu, fv):
        p = (a[0] + (c[0] - a[0]) * fu, a[1] + (c[1] - a[1]) * fu)
        q = (e[0] + (d[0] - e[0]) * fu, e[1] + (d[1] - e[1]) * fu)
        return (p[0] + (q[0] - p[0]) * fv, p[1] + (q[1] - p[1]) * fv)
    for i in range(nu):
        for j in range(nv):
            p00, p10, p11, p01 = at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)
            b.quad(P(*p00, 0.05), P(*p10, 0.05), P(*p11, 0.05), P(*p01, 0.05), mat)


def fine_poly(b, ring_uv, mat, z=0.08, step=5.0):
    """A convex ring on the ground as a fan of triangles, its rings subdivided so it follows the terrain."""
    cu = sum(p[0] for p in ring_uv) / len(ring_uv)
    cv = sum(p[1] for p in ring_uv) / len(ring_uv)
    r = max(math.dist((cu, cv), p) for p in ring_uv)
    nr = max(1, int(math.ceil(r / step)))
    for k in range(len(ring_uv)):
        p, q = ring_uv[k], ring_uv[(k + 1) % len(ring_uv)]
        for j in range(nr):
            f0, f1 = j / nr, (j + 1) / nr
            a0 = (cu + (p[0] - cu) * f0, cv + (p[1] - cv) * f0)
            b0 = (cu + (q[0] - cu) * f0, cv + (q[1] - cv) * f0)
            a1 = (cu + (p[0] - cu) * f1, cv + (p[1] - cv) * f1)
            b1 = (cu + (q[0] - cu) * f1, cv + (q[1] - cv) * f1)
            if j == 0:
                b.face([P(*a0, z), P(*a1, z), P(*b1, z)], mat)
            else:
                b.quad(P(*a0, z), P(*a1, z), P(*b1, z), P(*b0, z), mat)


def oval(uc, vc, a, b, n=24):
    return [(uc + a * math.cos(2 * math.pi * k / n), vc + b * math.sin(2 * math.pi * k / n)) for k in range(n)]


G_END = {-1: -204.0, 1: 162.0}     # the gardens' far ends: the plan's edge to the north-west, Haile Selassie Street to the south-east
plants = []
for sgn in (-1, 1):
    # the promenade: an 11 m band of paving round the steps' foot
    for va, vb in zip(vs, vs[1:]):
        a, b = end_u(va, 0.0), end_u(vb, 0.0)
        a2, b2 = a + 11.0, b + 11.0
        if sgn > 0:
            fine_quad(db, (a, va), (a2, va), (b2, vb), (b, vb), PATH)
        else:
            fine_quad(db, (-a2, va), (-a, va), (-b, vb), (-b2, vb), PATH)
    u_in = UP + 11.0               # the garden from the promenade's outer edge (at the ends of the depth: a little more)
    u_out = abs(G_END[sgn])
    if u_out - u_in < 8:
        continue
    # gravel over the garden's middle, lawn in strips along both long sides and at the far end
    gu0, gu1 = u_in, u_out
    lawn_w = 12.0
    for (va, vb, mat) in ((VS0, VS0 + lawn_w, LAWN), (VS0 + lawn_w, VS1 - lawn_w, GRAVEL), (VS1 - lawn_w, VS1, LAWN)):
        if sgn > 0:
            fine_quad(db, (gu0, va), (gu1, va), (gu1, vb), (gu0, vb), mat)
        else:
            fine_quad(db, (-gu1, va), (-gu0, va), (-gu0, vb), (-gu1, vb), mat)
    # the oval of sand and the two flower beds (the plan: 38 x 23 m and 30 x 16 m)
    gm = sgn * (gu0 + min(26.0, (gu1 - gu0) / 2))
    vm = (VS0 + VS1) / 2
    fine_poly(db, oval(gm, vm, min(19.0, (gu1 - gu0) / 2 - 1), 11.5), SAND, z=0.12)
    for vb in (vm + 25.0, vm - 25.0):
        fine_poly(db, oval(gm, vb, min(15.0, (gu1 - gu0) / 2 - 1), 8.0), BED, z=0.12)
        for k in range(5):
            plants.append(("shrub", *XY(gm + (k - 2) * 4.5, vb + (1.5 if k % 2 else -1.5)), 0.9))
    # trees and palms on the lawns
    nt = int((gu1 - gu0) / 9)
    for k in range(nt + 1):
        uu = sgn * (gu0 + 4 + (gu1 - gu0 - 8) * k / max(nt, 1))
        plants.append(("palm" if k % 2 else "tree", *XY(uu, VS0 + 6.0), 0.9 if k % 2 else 0.8))
        plants.append(("tree" if k % 2 else "palm", *XY(uu, VS1 - 6.0), 0.8 if k % 2 else 0.9))

# the double rows of trees along Castle Road, broken by the drop-off; palms in planters along Jomo Kenyatta Road
for row_v in (-48.5, -53.5):
    for k in range(43):
        uu = -125.0 + 6.0 * k
        if -28.0 < uu < 26.0:
            continue
        plants.append(("street", *XY(uu, row_v), 0.55))
for uu in (-27.0, -18.0, -9.0, 0.0, 9.0, 18.0, 25.0):
    plants.append(("palm", *XY(uu, -66.0), 0.8))
for uu in (-115.0, -98.0, -80.0, 80.0, 96.0, 112.0):
    plants.append(("palm", *XY(uu, VW + 2.5), 0.85))

ob.done()
gb.done()
db.done()
A.write_plants("national-cathedral", S, plants)
A.export("national-cathedral")
