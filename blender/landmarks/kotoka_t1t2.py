"""Kotoka International Airport, Accra: the old terminals north of Terminal 3. Terminal 2 (the international terminal
until Terminal 3 opened in September 2018, domestic since 8 Oct 2018, being refitted inside for domestic and
international flights in 2025), with its arrivals shed across the landside road and the old control tower at its south
end; and Terminal 1 (the first terminal, the domestic one until 2018, its ground floor let to McDan Aviation from
January 2019 as a private-jet and logistics base).

Built on 22 Oct 2026; the reference pass is docs/hero/landmarks/kotoka-t1t2.md.

References (looked at only): Street View on Airport Road (Feb 2016: the landside of Terminal 2 from the south-west, the
arrivals shed from the north-west and the west, Terminal 2's north end and Terminal 1's west face); Wikimedia Commons:
"Kotoka International Airport Apron 1/2.JPG" (Manuel Dohmen, 24 Aug 2009, CC BY-SA 3.0), the airside face and the
pavilion; "Kotoka International Airport, Accra, Ghana.JPG" (Rjruiziii, 26 Jun 2011, CC BY-SA 3.0), the terracotta front,
the stone box, the kente brick wall and the pavilion's roof; "Accra Kotoka International Airport.JPG" (Banku, 2 Sep
2011, CC BY-SA 3.0), the landside from the north-west roundabout; "Kotoka Air Traffic Control Tower.jpg" (Gq777, 19 Aug
2007, CC BY-SA 3.0); "Kotoka airport arrivals.jpg" (Masssly, 1 Sep 2017, CC BY-SA 4.0), under the arrivals shed;
"9GAAB-DGAA.jpg" (Sean Mendis, 19 Sep 2012, CC BY-SA 4.0), Terminal 1's airside canopy; Kobina's picture of Terminal 3's
departures curb (about 2024) for the tower's colour today; Google (2026) and Esri satellite imagery for the plan and the
roofs; Open Buildings 2.5D (2023) for relative heights. Facts: GACL, Graphic Online, Citi Newsroom (2018-2025).

Frame: the airport's own (Terminal 3's pier frame turned to this anchor): s along 22.8 deg (NNE), d out to the apron
(ESE), origin at the site's anchor. Every OSM outline here is square to it within half a metre. Plan from OSM: Terminal
2 way/369427338 (s -173 .. 34, d -25 .. 33), its landside block way/579949088, the arrivals shed way/369427337, the tower
block way/493875244, the low block out to the apron way/1218836852, the covered walk way/1218836853, Terminal 1
way/369427336 and the plant room way/579948584. The imagery is offset ~6 m north-west of OSM here and was read with that
taken out.

Terminal 2:
- The main hall (s -119 .. 34): a beige landside wall 14 m over the forecourt with a slim canopy over its doors and
  a lawn strip in front; a raised central bay with roof lights and a plant well; the airside bay, 10.5 m over the
  apron, with the airside face as in Dohmen's photos (a dark baggage floor under a ribbed canopy on posts, a glazed
  storey with piers every 7.8 m, a deep band over it that carried the letters, left blank; vent cowls on the roof); a
  gate box through the canopy; the white north block (16 m) with its ribbon windows.
- The landside block at its north end (14.5 m): the terracotta front, its north end rounded back to the cream stone
  box, with its sunshade-finned window ribbons and the framed window box over a glazed ground floor; the kente brick
  wall behind the stone box; on the block the pavilion: a kente box with a glazed clerestory under the square roof
  (26.5 x 24.5 m) whose eaves sag in the middle and sweep up to the corners, 19.5 m over the forecourt at the
  mid-sides and 21.9 m at the tips, a deep grey-green lip, dark beneath.
- The south-west block (23.5 m): dark grey, its big curtain wall to the landside (2016), its stair core and roof
  plant; the helipad block behind it (18 m over the apron, the ring and H on its roof); the low white block out to the apron (7.5
  m), stepped in three where the ground rises.
- The old control tower: a glazed ground floor and five storeys of white-framed windows between cantilevered slab
  bands (24 m), the shaft and the cab on top (36.5 m), the fire stair on its apron side, cream all over as it is now
  (terracotta in 2007).
- The arrivals shed: a flat roof 7.6 m high on round columns clad in blue to 4.4 m, a white room across its north end
  on a terracotta base (blue-framed windows, a blank billboard on its west end), the arrivals hall's
  shopfront under the roof, two kiosks.
- The forecourt: paving along the curb, under the landside canopy, in front of the south-west block and under the
  shed, the lawn strip, Terminal 1's footway; the trees and shrubs go to the game's vegetation.
Terminal 1: two white storeys (9 m), the ground floor in glazed bays, the upper floor's windows in groups, a low
metal roof behind the parapet, a few antennas, the tan corrugated canopy along its airside; the plant room between it
and Terminal 2; the covered walk from Terminal 2's north-east corner out to the apron. The marquee tent along its west
face in 2016 is not in the 2026 imagery and is left out.

Heights were set by laying renders over the Street View frames (the viewer's field is 120 deg across: its fov is
vertical) and Dohmen's apron photo, then checked against the 2.5D raster. Guessed: every height (+-1 to 2 m); the
airside face's colour today (cream: the photos of 2009 show it red-brown, and the tower has been repainted cream
since); the north block, the gate box and the low block (from the roofs and a far view); what is under the shed;
Terminal 1's airside; the pavilion's exact curve; the kente pattern (generated in brick colours).

Grounding: the game's terrain rises ~6 m from the landside south-west to the apron north-east here. Terminal 2 stands
rigid at the anchor's ground with its landside on the forecourt (FG, FGS at the south-west block) and its airside on
the apron (APRON, APN at the north end): the floors step as they do at Terminal 3. Its walls run to ZB. Terminal 1, the
shed, the tower and the three pieces of the low block are ground-mid groups (each on the mean ground under it); the
covered walk and the paving hug the terrain (drape_*).
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
from mathutils import Vector  # noqa: E402

LID = "kotoka-t1t2"
A.reset()
S = A.site(LID)

# ------------------------------------------------------------------------------------------------ the frame
_a = math.radians(22.8)
TX, TY = math.sin(_a), math.cos(_a)                   # s: NNE, along the terminals
NX, NY = TY, -TX                                      # d: ESE, out to the apron
TV, NV = Vector((TX, TY, 0.0)), Vector((NX, NY, 0.0))


def W(s, d, z=0.0):
    """frame -> site metres"""
    return (TX * s + NX * d, TY * s + NY * d, z)


def SD(p):
    return (p[0] * TX + p[1] * TY, p[0] * NX + p[1] * NY)


# ------------------------------------------------------------------------------------------------ levels (model z)
# z 0 is the game's terrain at the anchor (63.55 m). The terrain under Terminal 2 (pipeline terrain.npz, the runtime's
# bicubic): the landside along the main hall -1.0 .. -1.6, at the south-west block -1.9 .. -3.8, the apron along the
# airside face +1.2 .. +2.1, at the north end +2.0 .. +3.7.
FG = -1.3                                             # the forecourt along the main hall and the landside block
FGS = -3.0                                            # the forecourt at the south-west block
APRON = 1.6                                           # the apron along the airside face
APS = -0.8                                            # the apron at the south end
APN = 2.4                                             # the apron at the north end
FGN = 0.5                                             # the north block's floor
ZB = -6.5                                             # Terminal 2's walls run down to here
ZG = -3.0                                             # the groups' walls run this far under their ground

# ------------------------------------------------------------------------------------------------ looks
BEIGE = A.op("render", "#cbbc9e", rough=0.8, wear=0.3)            # Terminal 2's landside wall
CREAM = A.op("render", "#ddd4c0", rough=0.75, wear=0.3)           # the airside band, the helipad block
WHITE = A.op("render", "#e7e4dc", rough=0.75, wear=0.25)          # copings, the north block, the low block
STONE = A.op("stone", "#e0d2b2", rough=0.7, wear=0.2)             # the stone box
TERRA = A.op("acp", "#a85a2e", rough=0.55, metal=0.2, wear=0.15)  # the terracotta front
KENTE = [A.op("brick", c, rough=0.85, wear=0.2) for c in ("#b07656", "#cda07f", "#8a4c35")]
PAV_TOP = A.op("metal", "#7f9a94", rough=0.5, metal=0.5, wear=0.3)  # the pavilion roof: grey-green on top
PAV_LIP = A.op("metal", "#8aa8a2", rough=0.45, metal=0.5, wear=0.25)  # its thick curved edge
PAV_SOFF = A.op("panel", "#363c3a", rough=0.7, metal=0.2)          # dark beneath
PAV_RIM = A.op("metal", "#cdd2cc", rough=0.45, metal=0.5, wear=0.2)
ROOF = A.op("concrete", "#cfcac0", rough=0.85, wear=0.4)          # the flat roofs
ROOF_D = A.op("concrete", "#56595a", rough=0.85, wear=0.35)       # the helipad block's roof
ROOF_G = A.op("concrete", "#8a8d8a", rough=0.85, wear=0.4)        # the south-west block's roof
GREY_D = A.op("panel", "#4a4f4e", rough=0.6, metal=0.3, wear=0.2)  # the south-west block
GL_CW = A.gl("#2c3b3e", 0.5, rooms=True)                           # its curtain wall
GL = A.gl("#3c4b52", 0.45, rooms=True)                             # the windows
GL_DK = A.gl("#26302f", 0.4, rooms=True)                           # the ground floors' glazing
GL_CAB = A.gl("#3e5a50", 0.55)                                     # the tower's cab
GL_T = A.gl("#8fa3a8", 0.5, rooms=True)                            # the tower block's windows
MULL = A.op("metal", "#8f969b", rough=0.4, metal=0.7)
MULL_W = A.op("metal", "#e6e3da", rough=0.5, metal=0.3)
DARK = A.op("metal", "#2e3236", rough=0.6, metal=0.4)             # doors, openings, sign boards (blank)
BAG = A.op("render", "#3a3d3e", rough=0.9, wear=0.3)              # the baggage floor under the airside canopy
CANOPY = A.op("ribbed", "#b9bdb2", rough=0.6, metal=0.4, wear=0.3)  # the airside canopy's roof
RIB = A.op("ribbed", "#e3dccb", rough=0.6, metal=0.3, wear=0.25)  # its fascia
BLUE = A.op("panel", "#1e5aa8", rough=0.4, metal=0.3, wear=0.1)   # the shed's columns
BASE = A.op("render", "#a8532f", rough=0.8, wear=0.3)             # terracotta bases
SHED_ROOF = A.op("metal", "#5d6062", rough=0.6, metal=0.4, wear=0.3)
SHED_SOFF = A.op("concrete", "#d6cdb8", rough=0.85, wear=0.3)
TOWER_C = A.op("render", "#dccfb0", rough=0.8, wear=0.3)          # the tower, cream now
TOWER_S = A.op("concrete", "#e6dcc5", rough=0.75, wear=0.3)       # its slab bands
T1_WALL = A.op("render", "#e0ddd3", rough=0.8, wear=0.35)
T1_ROOF = A.op("metal", "#c9c6bd", rough=0.6, metal=0.4, wear=0.3)
T1_CAN = A.op("ribbed", "#b39c74", rough=0.65, metal=0.4, wear=0.4)  # Terminal 1's tan corrugated canopy
STEEL = A.op("metal", "#6d7377", rough=0.5, metal=0.6, wear=0.2)
AC = A.op("metal", "#b9bcbc", rough=0.5, metal=0.5, wear=0.3)
PAVE = A.op("tile", "#cdc6b8", rough=0.85, wear=0.4)
LAWN = A.op("lawn", "#6f8f45")
KIOSK_R = A.op("panel", "#b8322a", rough=0.5)
KIOSK_Y = A.op("panel", "#e2b322", rough=0.5)
MARK = A.op("render", "#f0eee8", rough=0.7)                       # the helipad's ring and H

walls = A.Builder("t12-walls")                        # Terminal 2, rigid at the anchor's ground
glass = A.Builder("t12-glass")
t1 = A.Builder("ground-midt1-walls")                  # Terminal 1 and the plant room
t1g = A.Builder("ground-midt1-glass")
sh = A.Builder("ground-midsh-walls")                  # the arrivals shed
shg = A.Builder("ground-midsh-glass")
tw = A.Builder("ground-midtw-walls")                  # the control tower
twg = A.Builder("ground-midtw-glass")
low = [(A.Builder(f"ground-midsl{k}-walls"), A.Builder(f"ground-midsl{k}-glass")) for k in "abc"]   # the low block
grounds = A.Builder("drape_t12-grounds")              # paving and lawn
walk = A.Builder("drape_t12-walk")                    # the covered walk


# ------------------------------------------------------------------------------------------------ helpers (s, d, z)
def face(b, pts, mat, out=None):
    """A face from (s, d, z) points; with `out` (ds, dd, dz) it is wound to face that way."""
    w = [Vector(W(*p)) for p in pts]
    if out is not None:
        n = Vector((0.0, 0.0, 0.0))
        for i in range(1, len(w) - 1):
            n += (w[i] - w[0]).cross(w[i + 1] - w[0])
        o = TV * out[0] + NV * out[1] + Vector((0, 0, out[2]))
        if n.dot(o) < 0:
            w = w[::-1]
    b.face([tuple(v) for v in w], mat)


def box(b, s0, s1, d0, d1, z0, z1, mat, top=True, bottom=False, skip=(), topmat=None):
    """A box in the frame; skip: sides left out ('-s', '+s', '-d', '+d')."""
    if "-s" not in skip:
        face(b, [(s0, d0, z0), (s0, d1, z0), (s0, d1, z1), (s0, d0, z1)], mat, (-1, 0, 0))
    if "+s" not in skip:
        face(b, [(s1, d0, z0), (s1, d1, z0), (s1, d1, z1), (s1, d0, z1)], mat, (1, 0, 0))
    if "-d" not in skip:
        face(b, [(s0, d0, z0), (s1, d0, z0), (s1, d0, z1), (s0, d0, z1)], mat, (0, -1, 0))
    if "+d" not in skip:
        face(b, [(s0, d1, z0), (s1, d1, z0), (s1, d1, z1), (s0, d1, z1)], mat, (0, 1, 0))
    if top:
        face(b, [(s0, d0, z1), (s1, d0, z1), (s1, d1, z1), (s0, d1, z1)], topmat or mat, (0, 0, 1))
    if bottom:
        face(b, [(s0, d0, z0), (s1, d0, z0), (s1, d1, z0), (s0, d1, z0)], mat, (0, 0, -1))


def wall_d(b, s0, s1, d, z0, z1, mat, out):
    """a wall in the plane d = const, facing out (+1: the apron side, -1: landside)"""
    face(b, [(s0, d, z0), (s1, d, z0), (s1, d, z1), (s0, d, z1)], mat, (0, out, 0))


def wall_s(b, d0, d1, s, z0, z1, mat, out):
    """a wall in the plane s = const, facing out (+1: north, -1: south)"""
    face(b, [(s, d0, z0), (s, d1, z0), (s, d1, z1), (s, d0, z1)], mat, (out, 0, 0))


def mull_d(b, s, d, out, z0, z1, mat, w=0.16, depth=0.18):
    """a mullion on a d-wall: its face and two flanks"""
    e = d + out * depth
    face(b, [(s - w / 2, e, z0), (s + w / 2, e, z0), (s + w / 2, e, z1), (s - w / 2, e, z1)], mat, (0, out, 0))
    for sgn in (-1, 1):
        x = s + sgn * w / 2
        face(b, [(x, d, z0), (x, e, z0), (x, e, z1), (x, d, z1)], mat, (sgn, 0, 0))


def mull_s(b, d, s, out, z0, z1, mat, w=0.16, depth=0.18):
    e = s + out * depth
    face(b, [(e, d - w / 2, z0), (e, d + w / 2, z0), (e, d + w / 2, z1), (e, d - w / 2, z1)], mat, (out, 0, 0))
    for sgn in (-1, 1):
        y = d + sgn * w / 2
        face(b, [(s, y, z0), (e, y, z0), (e, y, z1), (s, y, z1)], mat, (0, sgn, 0))


def band_d(b, s0, s1, d, out, z0, z1, mat, proj=0.3):
    """a band standing `proj` out of a d-wall (its face, top, bottom and ends)"""
    e = d + out * proj
    box(b, s0, s1, min(d, e), max(d, e), z0, z1, mat, bottom=True, skip=("-d",) if out > 0 else ("+d",))


def band_s(b, d0, d1, s, out, z0, z1, mat, proj=0.3):
    e = s + out * proj
    box(b, min(s, e), max(s, e), d0, d1, z0, z1, mat, bottom=True, skip=("-s",) if out > 0 else ("+s",))


def ribbon_d(b, g, s0, s1, d, out, z0, z1, pitch, mat_g=GL, mat_m=MULL_W, recess=0.12, mw=0.14):
    """a window ribbon laid on the face of a solid d-wall (no hole is cut): the glass just proud of it, mullions every
    `pitch` and a sill and a head standing `recess` out, so the glass reads set in its frame"""
    e = d + out * 0.03
    wall_d(g, s0, s1, e, z0, z1, mat_g, out)
    n = max(1, round((s1 - s0) / pitch))
    for k in range(n + 1):
        mull_d(b, s0 + (s1 - s0) * k / n, e, out, z0, z1, mat_m, w=mw, depth=recess)
    for za, zb in ((z0 - 0.1, z0), (z1, z1 + 0.1)):
        band_d(b, s0 - mw / 2, s1 + mw / 2, e, out, za, zb, mat_m, proj=recess)


def ribbon_s(b, g, d0, d1, s, out, z0, z1, pitch, mat_g=GL, mat_m=MULL_W, recess=0.12, mw=0.14):
    e = s + out * 0.03
    wall_s(g, d0, d1, e, z0, z1, mat_g, out)
    n = max(1, round((d1 - d0) / pitch))
    for k in range(n + 1):
        mull_s(b, d0 + (d1 - d0) * k / n, e, out, z0, z1, mat_m, w=mw, depth=recess)
    for za, zb in ((z0 - 0.1, z0), (z1, z1 + 0.1)):
        band_s(b, d0 - mw / 2, d1 + mw / 2, e, out, za, zb, mat_m, proj=recess)


def post(b, s, d, z0, z1, mat, w=0.3):
    box(b, s - w / 2, s + w / 2, d - w / 2, d + w / 2, z0, z1, mat, top=False)


def column(b, s, d, r, profile, seg=8):
    """a round column at (s, d): profile [(z, material for the band above), ..., (z_top, None)]"""
    x, y, _ = W(s, d)
    b.lathe(x, y, [(r, z, m) for z, m in profile[:-1]] + [(r, profile[-1][0], profile[-2][1])], seg=seg)


def units(b, s0, s1, d0, d1, z, ns, nd, size=(2.2, 1.5, 1.6), seed=3):
    """rows of air-conditioning units on a flat roof"""
    rng = random.Random(seed)
    for i in range(ns):
        for j in range(nd):
            if rng.random() < 0.2:
                continue
            sc = s0 + (s1 - s0) * (i + 0.5) / ns
            dc = d0 + (d1 - d0) * (j + 0.5) / nd
            box(b, sc - size[0] / 2, sc + size[0] / 2, dc - size[1] / 2, dc + size[1] / 2, z, z + size[2] * (0.8 + 0.4 * rng.random()), AC)


def parapet(b, s0, s1, d0, d1, z, h, mat, t=0.3, sides="-s+s-d+d"):
    """a parapet round a rectangle's edges (those named in `sides`), standing on z"""
    if "-d" in sides:
        box(b, s0, s1, d0, d0 + t, z, z + h, mat)
    if "+d" in sides:
        box(b, s0, s1, d1 - t, d1, z, z + h, mat)
    if "-s" in sides:
        box(b, s0, s0 + t, d0, d1, z, z + h, mat)
    if "+s" in sides:
        box(b, s1 - t, s1, d0, d1, z, z + h, mat)


def roof(b, s0, s1, d0, d1, z, mat):
    face(b, [(s0, d0, z), (s1, d0, z), (s1, d1, z), (s0, d1, z)], mat, (0, 0, 1))


def pattern(b, plane, fixed, a0, a1, z0, z1, out, mats, cell=(0.9, 0.6), off=0.02):
    """the kente brick wall: bands of buff and red-brown with a stepped check, runs of one colour as one face"""
    nu = max(1, round(abs(a1 - a0) / cell[0]))
    nv = max(1, round((z1 - z0) / cell[1]))
    du, dv = (a1 - a0) / nu, (z1 - z0) / nv
    f = fixed + out * off

    def colour(i, j):
        k = j % 8
        if k in (0, 4):
            return 2                                  # the dark courses
        if k in (1, 2, 3):
            return 1 if (i + (k - 1) * (1 if (j // 8) % 2 else -1)) % 6 < 2 else 0
        return 1 if (i // 3 + j // 8) % 2 else 0

    for j in range(nv):
        i = 0
        while i < nu:
            c = colour(i, j)
            k = i
            while k + 1 < nu and colour(k + 1, j) == c:
                k += 1
            u0, u1 = a0 + du * i, a0 + du * (k + 1)
            za, zb = z0 + dv * j, z0 + dv * (j + 1)
            if plane == "d":
                face(b, [(u0, f, za), (u1, f, za), (u1, f, zb), (u0, f, zb)], mats[c], (0, out, 0))
            else:
                face(b, [(f, u0, za), (f, u1, za), (f, u1, zb), (f, u0, zb)], mats[c], (out, 0, 0))
            i = k + 1


# ================================================================================================ Terminal 2: main hall
# The landside wall (d -19.4, s -119.2 .. -35.9): the doors under a slim canopy, beige render to 14 m over the
# forecourt, a few square windows, a white coping. Street View, Feb 2016 (a1, a5).
LS0, LS1, LD = -119.2, -35.9, -19.4
Z_LW = 12.8
wall_d(walls, LS0, LS1, LD, ZB, FG + 0.3, BEIGE, -1)
wall_d(glass, LS0 + 1.0, LS1 - 1.0, LD - 0.25, FG + 0.3, FG + 3.6, GL_DK, -1)
for k in range(int((LS1 - LS0 - 2.0) / 2.4) + 1):
    mull_d(walls, LS0 + 1.0 + 2.4 * k, LD - 0.25, -1, FG + 0.3, FG + 3.6, DARK, w=0.14, depth=0.12)
for s0, s1 in ((LS0, LS0 + 1.0), (LS1 - 1.0, LS1)):
    wall_d(walls, s0, s1, LD, FG + 0.3, FG + 3.6, BEIGE, -1)
wall_d(walls, LS0, LS1, LD, FG + 3.6, Z_LW - 0.5, BEIGE, -1)
for sc in (-108.0, -92.0, -64.0, -50.0):              # the square windows high up
    ribbon_d(walls, glass, sc - 1.1, sc + 1.1, LD, -1, 7.6, 9.8, 2.2, recess=0.2)
band_d(walls, LS0, LS1, LD, -1, Z_LW - 0.5, Z_LW, WHITE, proj=0.25)
# the landside canopy over the doors (a white fascia on slim posts)
CD0 = -24.6
box(walls, LS0 + 0.7, LS1 - 0.6, CD0, LD, FG + 4.4, FG + 5.0, WHITE, bottom=True, skip=("+d",))
for k in range(11):
    column(walls, LS0 + 2.0 + (LS1 - LS0 - 4.0) * k / 10, CD0 + 0.5, 0.13, [(ZB, WHITE), (FG + 4.4, None)], seg=6)
# roof behind the landside wall, the parapet's top
roof(walls, LS0, 20.0, LD, -16.0, Z_LW - 0.4, ROOF)

# the raised central bay (d -16 .. 12) from the south-west block to the north block, roof lights and the plant well
CB0, CB1, Z_CB = -16.0, 12.0, 13.6
box(walls, LS0, 20.0, CB0, CB1, Z_LW - 0.4, Z_CB, CREAM, skip=("+s",), topmat=ROOF)
parapet(walls, LS0, 20.0, CB0, CB1, Z_CB, 0.4, WHITE, sides="-s-d+d")
for sc in (-104.0, -97.0, -73.0, -69.0, -53.0, -49.0, -39.0, -35.0, -15.0, -11.0, -4.0):
    box(walls, sc - 0.7, sc + 0.7, -0.2, 1.2, Z_CB, Z_CB + 0.45, DARK)
box(walls, -91.0, -81.0, -2.0, 9.0, Z_CB - 1.6, Z_CB, DARK, top=False)         # the well's walls (inner)
roof(walls, -91.0, -81.0, -2.0, 9.0, Z_CB - 1.6, ROOF_D)
units(walls, -90.0, -82.0, -1.0, 8.0, Z_CB - 1.6, 3, 2, seed=5)
box(walls, -110.0, -100.0, -19.0, -15.2, Z_LW - 0.4, Z_LW + 0.3, DARK)      # a skylight by the landside

# the airside bay (d 12 .. 33.3, and 27.5 at the north end) at 10.5 m over the apron
Z_AB = APRON + 10.5
ring = [(-143.0, 3.0), (33.7, 3.0), (33.7, 27.5), (2.8, 27.5), (-3.7, 33.3), (-143.0, 33.3)]
walls.polygon(A.ccw([W(s, d)[:2] for s, d in ring]), Z_AB, ROOF)
# the gutter line between the central bay and the airside roof
box(walls, -143.0, 20.0, 12.0, 12.6, Z_AB, Z_AB + 0.25, DARK, top=True)
# vent cowls along the airside roof (the 2009 photos)
for k in range(15):
    sc = -138.0 + 9.5 * k
    box(walls, sc - 0.5, sc + 0.5, 16.6, 17.6, Z_AB, Z_AB + 0.9, CREAM)
    box(walls, sc - 0.75, sc + 0.75, 16.35, 17.85, Z_AB + 0.9, Z_AB + 1.1, DARK, bottom=True)

# the airside face (d 33.3, s -143 .. -3.7): the baggage floor under the canopy, the glazed storey, the band
AS0, AS1, AD = -143.0, -3.7, 33.3
Z_G0, Z_G1, Z_F1 = APRON + 5.0, APRON + 8.5, Z_AB      # glazing, band
wall_d(walls, AS0, AS1, AD, ZB, APRON, CREAM, 1)
for k in range(18):                                   # bays of the baggage floor: dark openings between piers
    s0 = AS0 + (AS1 - AS0) * k / 18
    s1 = AS0 + (AS1 - AS0) * (k + 1) / 18
    wall_d(walls, s0 + 0.6, s1 - 0.6, AD - 0.6, APRON, Z_G0 - 0.4, BAG, 1)
    for x, o in ((s0 + 0.6, 1), (s1 - 0.6, -1)):
        face(walls, [(x, AD, APRON), (x, AD - 0.6, APRON), (x, AD - 0.6, Z_G0 - 0.4), (x, AD, Z_G0 - 0.4)], CREAM, (o, 0, 0))
    wall_d(walls, s0, s0 + 0.6, AD, APRON, Z_G0, CREAM, 1)
    wall_d(walls, s1 - 0.6, s1, AD, APRON, Z_G0, CREAM, 1)
    wall_d(walls, s0 + 0.6, s1 - 0.6, AD, Z_G0 - 0.4, Z_G0, CREAM, 1)
    face(walls, [(s0 + 0.6, AD, Z_G0 - 0.4), (s1 - 0.6, AD, Z_G0 - 0.4), (s1 - 0.6, AD - 0.6, Z_G0 - 0.4), (s0 + 0.6, AD - 0.6, Z_G0 - 0.4)], CREAM, (0, 0, -1))
wall_d(glass, AS0, AS1, AD - 0.15, Z_G0, Z_G1, GL, 1)
n = round((AS1 - AS0) / 1.3)
for k in range(n + 1):
    s = AS0 + (AS1 - AS0) * k / n
    heavy = k % 6 == 0
    mull_d(walls, s, AD - 0.15, 1, Z_G0, Z_G1, CREAM if heavy else MULL, w=0.6 if heavy else 0.1, depth=0.35 if heavy else 0.15)
box(walls, AS0, AS1, AD - 0.15, AD + 0.12, Z_G0 + 1.6, Z_G0 + 1.72, MULL, skip=("-d",))   # the transom
band_d(walls, AS0, AS1, AD, 1, Z_G1, Z_F1, CREAM, proj=0.35)
box(walls, AS0, AS1, AD - 0.2, AD + 0.45, Z_F1, Z_F1 + 0.25, WHITE)          # the coping (the letters' plinth)
# the north-east part of the face: the diagonal and d 27.5 to the north end
face(walls, [(AS1, AD, ZB), (2.8, 27.5, ZB), (2.8, 27.5, Z_AB), (AS1, AD, Z_AB)], CREAM, (1, 1, 0))
NS0, ND = 2.8, 27.5
wall_d(walls, NS0, 33.7, ND, ZB, APN + 0.4, CREAM, 1)
wall_d(walls, NS0, 33.7, ND, APN + 0.4, APN + 3.6, BAG, 1)
for k in range(5):
    wall_d(walls, NS0 + 6.2 * k + 1.2, NS0 + 6.2 * k + 2.0, ND + 0.05, APN + 0.4, APN + 3.6, CREAM, 1)
wall_d(walls, NS0, 33.7, ND, APN + 3.6, APN + 4.6, CREAM, 1)
ribbon_d(walls, glass, NS0, 33.7, ND, 1, APN + 4.6, Z_AB - 1.6, 1.3, mat_m=MULL)
band_d(walls, NS0, 33.7, ND, 1, Z_AB - 1.6, Z_AB, CREAM, proj=0.35)
# the south end of the airside bay (s -143, d 24 .. 33.3)
wall_s(walls, 24.0, AD, AS0, ZB, Z_AB, CREAM, -1)

# the airside canopy (d 33.3 .. 39, s -142 .. -4): ribbed roof falling to a cream ribbed fascia, posts
CN0, CN1, CE = -142.0, -4.5, 39.0
zc0, zc1 = APRON + 5.0, APRON + 4.6
face(walls, [(CN0, AD, zc0), (CN1, AD, zc0), (CN1, CE, zc1), (CN0, CE, zc1)], CANOPY, (0, 0, 1))
face(walls, [(CN0, AD, zc0 - 0.25), (CN1, AD, zc0 - 0.25), (CN1, CE, zc1 - 0.25), (CN0, CE, zc1 - 0.25)], BAG, (0, 0, -1))
box(walls, CN0, CN1, CE - 0.15, CE, zc1 - 1.7, zc1 + 0.1, RIB, bottom=True)
for s in (CN0, CN1):
    face(walls, [(s, AD, zc0 - 0.25), (s, CE, zc1 - 0.25), (s, CE, zc1), (s, AD, zc0)], RIB)
for k in range(19):
    post(walls, CN0 + 0.6 + (CN1 - CN0 - 1.2) * k / 18, CE - 0.5, ZB, zc1 - 1.7, WHITE, w=0.28)

# the gate box through the canopy at s -68 (the satellite's light strip over the airside roof)
GS0, GS1 = -70.5, -65.5
box(walls, GS0, GS1, AD, CE + 0.2, ZB, Z_AB + 0.5, CREAM, skip=("-d",), topmat=ROOF)
wall_d(glass, GS0 + 0.6, GS1 - 0.6, CE + 0.25, APRON + 0.3, Z_AB - 0.8, GL, 1)
for sc in (GS0 + 0.6, (GS0 + GS1) / 2, GS1 - 0.6):
    mull_d(walls, sc, CE + 0.25, 1, APRON + 0.3, Z_AB - 0.8, MULL, w=0.12, depth=0.1)
box(walls, GS0 + 0.4, GS1 - 0.4, 16.0, AD, Z_AB, Z_AB + 0.5, WHITE)

# ================================================================================================ the north block
# s 20 .. 33.7: white, 15 m, a ribbon window high on its landside and north faces (a4, Banku 2011)
NB0, NB1, Z_NB = 20.0, 33.7, 15.0
box(walls, NB0, NB1, LD, CB1, ZB, Z_NB, WHITE, skip=("-s",), topmat=ROOF)
wall_s(walls, LD, CB1, NB0, Z_LW - 0.4, Z_NB, WHITE, -1)
parapet(walls, NB0, NB1, LD, CB1, Z_NB, 0.4, WHITE)
for (a0, a1, pl, fx, o) in ((LD + 1.5, CB1 - 1.5, "s", NB1, 1), (NB0 + 1.5, NB1 - 1.5, "d", LD, -1)):
    if pl == "s":
        ribbon_s(walls, glass, a0, a1, fx, o, 10.8, 12.8, 1.6)
        ribbon_s(walls, glass, a0 + 3.0, a1 - 3.0, fx, o, FGN + 4.6, FGN + 6.4, 1.6)
    else:
        ribbon_d(walls, glass, a0, a1, fx, o, 10.8, 12.8, 1.6)
        ribbon_d(walls, glass, a0 + 1.0, a1 - 1.0, fx, o, FGN + 0.2, FGN + 3.2, 2.2, mat_g=GL_DK, mat_m=DARK)
box(walls, NB0 + 0.5, NB1 - 0.5, LD - 2.0, LD, FGN + 3.4, FGN + 3.8, WHITE, bottom=True, skip=("+d",))   # its entrance canopy
units(walls, NB0 + 2.0, NB1 - 2.0, LD + 3.0, CB1 - 3.0, Z_NB, 3, 4, seed=9)
# its north face's airside part (d 12 .. 25.6) and the roof over the NE part
wall_s(walls, CB1, ND, NB1, ZB, Z_AB, CREAM, 1)
ribbon_s(walls, glass, CB1 + 1.5, ND - 1.5, NB1, 1, APN + 4.6, Z_AB - 1.6, 1.6, mat_m=MULL)

# ================================================================================================ the landside block
# s -35.9 .. 10.5, d -40 .. -19.4: the terracotta front, the stone box, the kente wall (Rjruiziii 2011, a4, a6)
PB0, PB1, PD0, Z_PB = -35.9, 10.5, -40.0, 13.2
TF0, TF1 = PB0, 1.0                                   # the terracotta front's ends
# the south end, beige like the landside wall
wall_s(walls, PD0, LD, PB0, ZB, Z_PB + 0.4, BEIGE, -1)
# the terracotta front: convex in plan, rounded into the stone box at its north end; a glazed ground floor under it


def tf(s):
    """the terracotta front's line (d) at s: straight, 0.8 m proud, its north end rounding back (radius 6 m) to the
    stone box (Rjruiziii 2011)"""
    if s <= TF1 - 6.0:
        return PD0 - 0.8
    a = math.acos(min(1.0, (s - (TF1 - 6.0)) / 6.0))
    return PD0 - 0.8 + 6.0 * (1.0 - math.sin(a))


TS = [TF0, TF1 - 6.0] + [TF1 - 6.0 + 6.0 * math.sin(math.pi / 2 * k / 7) for k in range(1, 8)]
Z_T0 = FG + 3.4
for sa, sb in zip(TS, TS[1:]):
    da, db = tf(sa), tf(sb)
    curved = sa >= TF1 - 6.01
    z0 = ZB if curved else Z_T0                       # (the rounded end runs down to the ground)
    face(walls, [(sa, da, z0), (sb, db, z0), (sb, db, Z_PB + 0.4), (sa, da, Z_PB + 0.4)], TERRA, (-0.3, -1, 0))
    if not curved:
        face(walls, [(sa, da, Z_PB + 0.4), (sb, db, Z_PB + 0.4), (sb, PD0, Z_PB + 0.4), (sa, PD0, Z_PB + 0.4)], TERRA, (0, 0, 1))
        face(walls, [(sa, da, Z_T0), (sb, db, Z_T0), (sb, PD0 + 0.6, Z_T0), (sa, PD0 + 0.6, Z_T0)], TERRA, (0, 0, -1))
face(walls, [(TF0, PD0, Z_T0), (TF0, tf(TF0), Z_T0), (TF0, tf(TF0), Z_PB + 0.4), (TF0, PD0, Z_PB + 0.4)], TERRA, (-1, 0, 0))
# the block's roof, its edge following the rounded end; the parapet along the straight part
S_C = TF1 - 6.0 + 6.0 * math.cos(math.asin(5.2 / 6.0))      # where the curve crosses d -40
rr = [(PB0, PD0), (S_C, PD0)] + [(s_, tf(s_)) for s_ in TS if s_ > S_C] + [(TF1, -31.0), (4.0, -31.0), (4.0, LD), (PB0, LD)]
walls.polygon(A.ccw([W(a, b)[:2] for a, b in rr]), Z_PB, ROOF)
parapet(walls, PB0, S_C, PD0, LD, Z_PB, 0.4, WHITE, sides="-s-d")
wall_d(walls, PB0, TF1 - 6.0, PD0 + 0.6, ZB, FG + 0.2, BEIGE, -1)
wall_d(glass, PB0 + 0.5, TF1 - 6.0, PD0 + 0.6, FG + 0.2, Z_T0, GL_DK, -1)
for k in range(13):
    mull_d(walls, PB0 + 0.5 + (TF1 - 6.0 - PB0 - 0.5) * k / 12, PD0 + 0.6, -1, FG + 0.2, Z_T0, DARK, w=0.14, depth=0.12)
# its windows: the ribbon high up under sunshade fins, the framed window box, the low finned ribbon at the south end


def on_front(s, z, out=0.0):
    return (s, tf(s) - out, z)


for s0, s1, z0, z1 in ((-33.0, -3.0, Z_PB - 2.9, Z_PB - 1.7), (-34.0, -23.5, FG + 5.2, FG + 6.3)):
    n = int((s1 - s0) / 1.6)
    for k in range(n):
        a, c = s0 + 1.6 * k + 0.25, s0 + 1.6 * k + 1.35
        face(glass, [on_front(a, z0, 0.02), on_front(c, z0, 0.02), on_front(c, z1, 0.02), on_front(a, z1, 0.02)], GL, (0, -1, 0))
    # the fin over the ribbon, 0.8 m out
    for sa, sb in zip([s0 + (s1 - s0) * k / 8 for k in range(9)][:-1], [s0 + (s1 - s0) * k / 8 for k in range(9)][1:]):
        face(walls, [on_front(sa, z1 + 0.2), on_front(sb, z1 + 0.2), on_front(sb, z1 + 0.2, 0.8), on_front(sa, z1 + 0.2, 0.8)], MULL_W, (0, 0, 1))
        face(walls, [on_front(sa, z1 + 0.2, 0.8), on_front(sb, z1 + 0.2, 0.8), on_front(sb, z1 + 0.05, 0.8), on_front(sa, z1 + 0.05, 0.8)], MULL_W, (0, -1, 0))
# the framed window box
WB0, WB1, WZ0, WZ1, WP = -19.5, -12.0, FG + 7.0, FG + 9.4, 1.0
dm = min(tf(WB0), tf(WB1))
box(walls, WB0, WB1, dm - WP, dm + 0.3, WZ0, WZ1, TERRA, bottom=True, skip=("+d",))
wall_d(glass, WB0 + 0.35, WB1 - 0.35, dm - WP - 0.02, WZ0 + 0.35, WZ1 - 0.35, GL, -1)
for sc in (WB0 + 2.8, WB1 - 2.8):
    mull_d(walls, sc, dm - WP - 0.02, -1, WZ0 + 0.35, WZ1 - 0.35, MULL_W, w=0.1, depth=0.05)

# the stone box (s 1 .. 10.5, d -41 .. -31), a little taller than the terracotta
SB0, SB1, Z_SB = 1.0, PB1, Z_PB + 1.4
box(walls, SB0, SB1, -41.0, -31.0, ZB, Z_SB, STONE)
for z in (FG + 4.0, FG + 8.0, FG + 12.0):                 # its panel joints, as shallow grooves
    band_d(walls, SB0, SB1, -41.0, -1, z, z + 0.06, DARK, proj=0.01)
wall_d(glass, 3.0, 8.5, -41.03, FG + 0.2, FG + 3.0, GL_DK, -1)          # its doors
# the kente brick wall: the block's north face behind the stone box, full height
box(walls, 4.0, PB1, -31.0, LD, ZB, Z_SB + 0.6, KENTE[0], topmat=ROOF)
pattern(walls, "s", PB1, -31.0, LD, FG - 0.5, Z_SB + 0.6, 1, KENTE)
pattern(walls, "d", -31.0, 4.0, PB1, Z_SB, Z_SB + 0.6, -1, KENTE)
box(walls, 4.0 - 0.05, PB1 + 0.3, -31.0 - 0.3, LD, Z_SB + 0.6, Z_SB + 0.9, WHITE)
roof(walls, SB0, PB1, -41.0, -31.0, Z_SB, ROOF)
# a low service box in the notch by the kente wall (an Open Buildings block, ob@5379.1,-250.3, dropped for it)
box(walls, PB1, 14.5, -37.0, -30.0, ZB, FG + 3.6, CREAM, skip=("-s",), topmat=ROOF)
wall_d(walls, 11.5, 13.5, -37.03, FG + 0.1, FG + 2.4, DARK, -1)
# the low annex in the notch (s 10.5 .. 19.8, d -24.7 .. -19.4)
box(walls, PB1, 19.8, -24.7, LD, ZB, FG + 8.0, CREAM, skip=("-s",), topmat=ROOF)
ribbon_d(walls, glass, PB1 + 1.0, 18.8, -24.7, -1, FG + 0.3, FG + 3.0, 1.8, mat_g=GL_DK, mat_m=DARK)
ribbon_s(walls, glass, -23.7, -20.4, 19.8, 1, FG + 4.4, FG + 6.6, 1.6)

# ================================================================================================ the pavilion
# A kente box through the roofs, a glazed clerestory, and the square roof (26.5 x 24.5 m, OSM-corrected satellite)
# whose eaves sag in the middle of each side and sweep up to the corners: grey-green on top, dark beneath (Dohmen 2009,
# Rjruiziii 2011, Street View 2016).
PC_S, PC_D, PH_S, PH_D = -6.75, -21.75, 13.25, 12.25
KB0, KB1, KD0, KD1 = -17.0, 3.5, -31.0, -12.5
Z_K1, Z_GL = 15.2, 17.6
for (plane, fx, a0, a1, o, zb) in (("d", KD0, KB0, KB1, -1, Z_PB), ("d", KD1, KB0, KB1, 1, Z_CB),
                                   ("s", KB0, KD0, KD1, -1, Z_LW - 0.2), ("s", KB1, KD0, KD1, 1, Z_LW - 0.2)):
    pattern(walls, plane, fx, a0, a1, zb - 0.4, Z_K1, o, KENTE)
roof(walls, KB0, KB1, KD0, KD1, Z_GL + 0.2, PAV_SOFF)
for (plane, fx, a0, a1, o) in (("d", KD0, KB0, KB1, -1), ("d", KD1, KB0, KB1, 1), ("s", KB0, KD0, KD1, -1), ("s", KB1, KD0, KD1, 1)):
    if plane == "d":
        ribbon_d(walls, glass, a0, a1, fx, o, Z_K1, Z_GL, 1.5, mat_m=DARK, recess=0.05, mw=0.1)
    else:
        ribbon_s(walls, glass, a0, a1, fx, o, Z_K1, Z_GL, 1.5, mat_m=DARK, recess=0.05, mw=0.1)


def pav(u, v):
    """the roof's top over its square (u, v in -1 .. 1): each edge a parabola from 18.2 at its middle to 20.6 at the
    corners (Dohmen 2009: the tips ~2 m over the middle), a slight crown"""
    return 18.2 + 0.25 * (1 - max(u * u, v * v)) + 2.4 * u * u * v * v


NG = 12
G = [[(PC_S + PH_S * (2 * i / NG - 1), PC_D + PH_D * (2 * j / NG - 1), pav(2 * i / NG - 1, 2 * j / NG - 1)) for i in range(NG + 1)] for j in range(NG + 1)]
TH = 0.45
for j in range(NG):
    for i in range(NG):
        a, b, c, d = G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]
        face(walls, [a, b, c, d], PAV_TOP, (0, 0, 1))
        face(walls, [(p[0], p[1], p[2] - TH) for p in (a, b, c, d)], PAV_SOFF, (0, 0, -1))
edge = [G[0][i] for i in range(NG + 1)] + [G[j][NG] for j in range(1, NG + 1)] + [G[NG][i] for i in range(NG - 1, -1, -1)] + [G[j][0] for j in range(NG - 1, 0, -1)]
for p, q in zip(edge, edge[1:] + edge[:1]):       # the edge: a deep lip turned down, pale on top
    face(walls, [(p[0], p[1], p[2] - 0.75), (q[0], q[1], q[2] - 0.75), (q[0], q[1], q[2] - 0.05), (p[0], p[1], p[2] - 0.05)], PAV_LIP)
    face(walls, [(p[0], p[1], p[2] - 0.05), (q[0], q[1], q[2] - 0.05), (q[0], q[1], q[2] + 0.06), (p[0], p[1], p[2] + 0.06)], PAV_RIM)
for sc, dc in ((KB0, KD0), (KB1, KD0), (KB0, KD1), (KB1, KD1)):    # the posts at the box's corners
    u, v = (sc - PC_S) / PH_S, (dc - PC_D) / PH_D
    post(walls, sc, dc, Z_K1, pav(u, v) - TH, DARK, w=0.4)

# ================================================================================================ the south-west block
# s -173 .. -119.2, d -25.5 .. 2: dark grey, the big curtain wall to the landside, the stair core at its north end,
# a band of clerestory glazing under the roof (Street View Feb 2016, a1 and a5)
SW0, SW1, SD0, SD1, Z_SW = -173.0, -119.2, -25.5, 2.0, 20.5
box(walls, SW0, SW1, SD0, SD1, ZB, Z_SW, GREY_D, skip=("-d", "+s"), topmat=ROOF_G)
wall_s(walls, -17.0, SD1, SW1, Z_LW - 0.5, Z_SW, GREY_D, 1)
# its landside face: the stair core (s -136 .. -119.2) proud and taller; the curtain wall in a dark frame
SC0 = -136.0
box(walls, SC0, SW1, SD0 - 0.6, -17.0, ZB, Z_SW + 2.0, GREY_D, topmat=ROOF)
ribbon_d(walls, glass, SC0 + 3.0, SW1 - 3.0, SD0 - 0.6, -1, FGS + 0.3, FGS + 3.2, 2.0, mat_g=GL_DK, mat_m=DARK)
CW0, CW1, CZ0, CZ1 = -167.0, -138.0, FGS + 3.6, 16.0
wall_d(walls, SW0, SC0, SD0, ZB, FGS + 0.3, GREY_D, -1)
wall_d(glass, SW0 + 1.0, SC0 - 0.5, SD0 - 0.1, FGS + 0.3, CZ0 - 0.4, GL_DK, -1)
wall_d(walls, SW0, SC0, SD0, CZ0 - 0.4, CZ0, GREY_D, -1)
wall_d(walls, SW0, CW0, SD0, CZ0, Z_SW, GREY_D, -1)
wall_d(walls, CW1, SC0, SD0, CZ0, Z_SW, GREY_D, -1)
wall_d(walls, CW0, CW1, SD0, CZ1, Z_SW, GREY_D, -1)
wall_d(glass, CW0, CW1, SD0 + 0.25, CZ0, CZ1, GL_CW, -1)
n = round((CW1 - CW0) / 1.5)
for k in range(n + 1):
    mull_d(walls, CW0 + (CW1 - CW0) * k / n, SD0 + 0.25, -1, CZ0, CZ1, MULL, w=0.12, depth=0.25)
for z in [CZ0 + (CZ1 - CZ0) * k / 4 for k in range(1, 4)]:
    box(walls, CW0, CW1, SD0 + 0.05, SD0 + 0.25, z - 0.06, z + 0.06, MULL, skip=("+d",))
for s, o in ((CW0, -1), (CW1, 1)):                  # the frame's jambs, proud
    box(walls, s - 0.8 if o < 0 else s, s if o < 0 else s + 0.8, SD0 - 0.5, SD0, CZ0, CZ1 + 1.0, GREY_D)
box(walls, CW0 - 0.8, CW1 + 0.8, SD0 - 0.5, SD0, CZ1, CZ1 + 1.0, GREY_D, bottom=True)
ribbon_d(walls, glass, SW0 + 1.5, SC0 - 1.0, SD0, -1, Z_SW - 2.8, Z_SW - 1.0, 2.4, mat_m=MULL)
# its south face, a slot of windows
ribbon_s(walls, glass, SD0 + 3.0, SD0 + 5.0, SW0, -1, FGS + 3.0, Z_SW - 2.0, 1.0, mat_m=MULL)
# its roof: the penthouse, plant
box(walls, -168.0, -150.0, -12.0, 0.0, Z_SW, Z_SW + 3.0, GREY_D, topmat=ROOF_D)
units(walls, -148.0, -138.0, -20.0, -2.0, Z_SW, 3, 4, seed=21)
parapet(walls, SW0, SW1, SD0, SD1, Z_SW, 0.6, WHITE, sides="-s-d")

# ================================================================================================ the helipad block
HB0, HB1, HD0, HD1, Z_HB = -173.0, -135.0, SD1, 24.0, 17.5
box(walls, HB0, HB1, HD0, HD1, ZB, Z_HB, CREAM, skip=("-d",), topmat=ROOF_D)
parapet(walls, HB0, HB1, HD0, HD1, Z_HB, 0.8, WHITE)
for z0 in (APS + 4.2, APS + 8.2, APS + 12.2):
    ribbon_d(walls, glass, HB0 + 1.5, -143.5, HD1, 1, z0, z0 + 1.7, 1.4, mat_m=MULL)
    ribbon_s(walls, glass, HD0 + 2.0, HD1 - 2.0, HB0, -1, z0, z0 + 1.7, 1.4, mat_m=MULL)
ribbon_d(walls, glass, HB0 + 1.5, -143.5, HD1, 1, APS + 0.3, APS + 2.8, 2.0, mat_g=GL_DK, mat_m=DARK)
# the helipad: a white ring and an H
hx, hy, _ = W(-151.0, 15.0)
ring_o = [(hx + 4.6 * math.cos(2 * math.pi * k / 20), hy + 4.6 * math.sin(2 * math.pi * k / 20)) for k in range(20)]
ring_i = [(hx + 4.0 * math.cos(2 * math.pi * k / 20), hy + 4.0 * math.sin(2 * math.pi * k / 20)) for k in range(20)]
walls.polygon_holes(ring_o, [ring_i], Z_HB + 0.03, MARK)
for (s0, s1, d0, d1) in ((-153.0, -152.3, 13.0, 17.0), (-149.7, -149.0, 13.0, 17.0), (-152.3, -149.7, 14.7, 15.3)):
    roof(walls, s0, s1, d0, d1, Z_HB + 0.03, MARK)
# the link between the south-west block and the main hall's airside bay (s -135 .. -119.2, d 2 .. 3)
box(walls, -135.0, SW1, SD1, 3.0, ZB, Z_AB, CREAM, skip=("-d", "+d"), topmat=ROOF)

# ================================================================================================ the arrivals shed
# ground-midsh: a flat roof on round columns clad in blue to 5.8 m (a4, a5, Masssly 2017), an enclosed white room at
# its north end on a terracotta base, the arrivals hall's shopfront under it, two kiosks
H0, H1, HD_0, HD_1 = -63.0, -15.0, -102.0, -60.0
Z_SOF, Z_SR = 6.9, 7.6
roof(sh, H0, H1, HD_0, HD_1, Z_SR, SHED_ROOF)
face(sh, [(H0, HD_0, Z_SOF), (H1, HD_0, Z_SOF), (H1, HD_1, Z_SOF), (H0, HD_1, Z_SOF)], SHED_SOFF, (0, 0, -1))
for (s0, s1, d0, d1) in ((H0, H1, HD_0, HD_0 + 0.25), (H0, H1, HD_1 - 0.25, HD_1), (H0, H0 + 0.25, HD_0, HD_1), (H1 - 0.25, H1, HD_0, HD_1)):
    box(sh, s0, s1, d0, d1, Z_SOF - 0.3, Z_SR, WHITE, top=False, bottom=True)
for dd in (-92.0, -81.0, -70.0):                   # the downstand beams
    box(sh, H0 + 0.25, H1 - 0.25, dd - 0.25, dd + 0.25, Z_SOF - 0.5, Z_SOF, SHED_SOFF, top=False, bottom=True)
for s in [-57.0 + 7.8 * k for k in range(6)]:
    for dd in (-97.5, -87.0, -76.5, -66.0):
        if s > -24.0:
            continue
        column(sh, s, dd, 0.42, [(ZG, BLUE), (4.4, WHITE), (Z_SOF - 0.5, None)], seg=8)
# the white room across the north end (s -19.5 .. -15.8): terracotta base, blue-framed windows
NR0, NR1 = -19.5, -15.8
box(sh, NR0, NR1, HD_0 + 1.0, HD_1 - 1.0, ZG, Z_SOF, WHITE, top=False)
band_d(sh, NR0, NR1, HD_0 + 1.0, -1, ZG, 1.4, BASE, proj=0.05)            # its west end, white with the billboard
for (pl, fx, a0, a1, o) in (("s", NR1, HD_0 + 1.0, HD_1 - 1.0, 1), ("d", HD_1 - 1.0, NR0, NR1, 1), ("s", NR0, HD_0 + 1.0, -77.0, -1)):
    if pl == "d":
        band_d(sh, a0, a1, fx, o, ZG, 1.4, BASE, proj=0.05)
        ribbon_d(sh, shg, a0 + 1.0, a1 - 1.0, fx, o, 2.2, 3.8, 1.4, mat_m=BLUE)
    else:
        band_s(sh, a0, a1, fx, o, ZG, 1.4, BASE, proj=0.05)
        ribbon_s(sh, shg, a0 + 2.0, a1 - 2.0, fx, o, 2.2, 3.8, 1.6, mat_m=BLUE)
box(sh, NR0 + 0.3, NR1 - 0.3, HD_0 + 0.6, HD_0 + 1.0, 2.4, 6.0, DARK)   # a billboard frame (blank)
# the arrivals hall: its shopfront to the west under the roof, white to the road with a terracotta base
AH0, AH1, AHD0, AHD1, Z_AH = -58.0, NR0, -76.0, -61.0, 4.6
box(sh, AH0, AH1, AHD0, AHD1, ZG, Z_AH, WHITE, skip=("-d", "+s"), topmat=ROOF)
band_d(sh, AH0, AH1, AHD1, 1, ZG, 1.4, BASE, proj=0.05)
wall_d(shg, AH0 + 0.5, AH1 - 0.5, AHD0, 0.0, 3.4, GL_DK, -1)
for k in range(13):
    mull_d(sh, AH0 + 0.5 + (AH1 - AH0 - 1.0) * k / 12, AHD0, -1, 0.0, 3.4, MULL_W, w=0.12, depth=0.1)
wall_d(sh, AH0, AH1, AHD0, 3.4, Z_AH, DARK, -1)                        # the dark band of signs (blank)
wall_d(sh, AH0, AH1, AHD0, ZG, 0.0, WHITE, -1)
# the kiosks at the south-west corner
box(sh, -52.0, -44.5, -101.0, -96.0, ZG, 2.6, KIOSK_R)                 # the pizza kiosk (a5), its fascia blank
box(sh, -52.2, -44.3, -101.2, -95.8, 2.6, 3.4, KIOSK_Y)
box(sh, -43.0, -37.0, -100.0, -95.0, ZG, 0.4, WHITE)                    # the glazed kiosk
for (pl, fx, a0, a1, o) in (("d", -100.0, -43.0, -37.0, -1), ("s", -43.0, -100.0, -95.0, -1), ("s", -37.0, -100.0, -95.0, 1)):
    if pl == "d":
        ribbon_d(sh, shg, a0, a1, fx, o, 0.4, 2.6, 1.3, mat_g=GL, recess=0.02)
    else:
        ribbon_s(sh, shg, a0, a1, fx, o, 0.4, 2.6, 1.3, mat_g=GL, recess=0.02)
box(sh, -43.2, -36.8, -100.2, -94.8, 2.6, 2.9, WHITE, bottom=True)

# ================================================================================================ the control tower
# ground-midtw: OSM's block (way/493875244), six storeys of cantilevered slab bands with ribbon windows, the shaft and the
# cab (Gq777 2007; Kobina's picture about 2024: cream, the cab's glazing dark green), the fire stair on the apron side
TWR = A.ccw([W(s, d)[:2] for s, d in ((-204.4, -4.6), (-203.1, 24.5), (-176.7, 23.5), (-178.0, -5.6))])
SLABS = [4.5, 8.2, 11.9, 15.6, 19.3, 23.0]          # the ground floor, five floors and the roof (Street View 2016, k19)
inner = A.offset_ring(TWR, -0.25)
tw.prism(inner, ZG, 0.0, TOWER_C)
twg.prism(A.offset_ring(TWR, -0.9), 0.0, SLABS[0], GL_DK)
for z0, z1 in zip(SLABS, SLABS[1:]):
    sill, head = z0 + 0.7 + 0.8, z1 - 0.3
    tw.prism(inner, z0 + 0.7, sill, WHITE)
    tw.prism(inner, head, z1, WHITE)
    twg.prism(A.offset_ring(TWR, -0.4), sill, head, GL_T)
    for a, b in zip(inner, inner[1:] + inner[:1]):        # white mullions every 1.5 m
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        m = int(L / 1.5)
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        for k in range(1, m):
            x, y = a[0] + ux * L * k / m, a[1] + uy * L * k / m
            ox, oy = uy * 0.05, -ux * 0.05                  # outward (the ring is counter-clockwise)
            tw.face([(x - ux * 0.08 + ox, y - uy * 0.08 + oy, sill), (x + ux * 0.08 + ox, y + uy * 0.08 + oy, sill),
                     (x + ux * 0.08 + ox, y + uy * 0.08 + oy, head), (x - ux * 0.08 + ox, y - uy * 0.08 + oy, head)], MULL_W)
for k, z in enumerate(SLABS):                              # the slab bands, 1.6 m out (the roof's deeper)
    last = k == len(SLABS) - 1
    tw.prism(A.offset_ring(TWR, 2.4 if last else 2.0), z, z + (0.9 if last else 0.7), TOWER_S, top_mat=TOWER_S, bottom=True)
# the shaft and the cab
TSC, TDC, TSH = -190.5, 8.0, 4.3
Z_T, Z_C0, Z_C1, Z_C2 = SLABS[-1] + 0.9, 33.3, 33.8, 36.2
box(tw, TSC - TSH, TSC + TSH, TDC - TSH, TDC + TSH, Z_T, Z_C0, TOWER_C, top=False)
wall_d(twg, TSC - 0.5, TSC + 0.5, TDC - TSH - 0.03, Z_T + 1.5, Z_C0 - 1.5, GL_DK, -1)      # the slot on its landside
box(tw, TSC - 4.9, TSC + 4.9, TDC - 4.9, TDC + 4.9, Z_C0, Z_C1, TOWER_S, bottom=True)
box(twg, TSC - 4.5, TSC + 4.5, TDC - 4.5, TDC + 4.5, Z_C1, Z_C2, GL_CAB, top=False)
for k in range(9):
    for (pl, fx, o) in (("d", TDC - 4.5, -1), ("d", TDC + 4.5, 1), ("s", TSC - 4.5, -1), ("s", TSC + 4.5, 1)):
        a = -4.5 + 9.0 * k / 8
        if pl == "d":
            mull_d(tw, TSC + a, fx, o, Z_C1, Z_C2, MULL_W, w=0.12, depth=0.06)
        else:
            mull_s(tw, TDC + a, fx, o, Z_C1, Z_C2, MULL_W, w=0.12, depth=0.06)
box(tw, TSC - 5.3, TSC + 5.3, TDC - 5.3, TDC + 5.3, Z_C2, Z_C2 + 0.55, WHITE, bottom=True)
box(tw, TSC - 1.5, TSC + 1.5, TDC - 1.5, TDC + 1.5, Z_C2 + 0.55, Z_C2 + 1.6, TOWER_C)
post(tw, TSC + 0.8, TDC + 0.8, Z_C2 + 1.6, Z_C2 + 6.5, STEEL, w=0.15)
post(tw, -184.0, 18.0, Z_T, Z_T + 7.0, STEEL, w=0.15)                  # masts on the block's roof
post(tw, -199.0, 0.5, Z_T, Z_T + 5.0, STEEL, w=0.12)
# the fire stair on the apron side, at the south end
FS0, FS1, FD0, FD1 = -203.0, -197.0, 24.4, 27.2
for (s, d) in ((FS0, FD0), (FS1, FD0), (FS0, FD1), (FS1, FD1)):
    post(tw, s, d, ZG, SLABS[-1] + 1.0, STEEL, w=0.18)
for z in SLABS[:-1] + [SLABS[-1]]:
    box(tw, FS0, FS1, FD0, FD1, z, z + 0.12, STEEL, bottom=True)
for za, zb in zip([0.0] + SLABS[:-1], SLABS):
    tw.sweep([W(FS0 + 0.4, (FD0 + FD1) / 2, za + 0.1), W(FS1 - 0.4, (FD0 + FD1) / 2, zb)], [(-0.5, -0.05), (0.5, -0.05), (0.5, 0.05), (-0.5, 0.05)], STEEL)

# ================================================================================================ the low block to the apron
# way/1218836852 (s -172.9 .. -158.3, d 24 .. 84.6): two white storeys with ribbon windows (Kobina's k12, about 2019),
# a dark strip down the roof's middle; stepped in three as the ground rises 3.4 m along it
LB0, LB1 = -172.9, -158.3
for (bw, bg), (d0, d1) in zip(low, ((24.0, 44.2), (44.2, 64.4), (64.4, 84.6))):
    Z_L = 7.5
    box(bw, LB0, LB1, d0, d1, ZG, Z_L, WHITE, topmat=ROOF)
    roof(bw, LB0 + 4.5, LB1 - 4.5, d0 + 0.3, d1 - 0.3, Z_L + 0.02, ROOF_D)
    parapet(bw, LB0, LB1, d0, d1, Z_L, 0.5, WHITE, sides="-s+s" + ("+d" if d1 > 80 else ""))
    for s, o in ((LB0, -1), (LB1, 1)):
        ribbon_s(bw, bg, d0 + 1.0, d1 - 1.0, s, o, 4.3, 6.2, 1.5, mat_m=MULL)
        for k in range(3):
            ribbon_s(bw, bg, d0 + 2.0 + 6.4 * k, d0 + 4.4 + 6.4 * k, s, o, 1.0, 2.8, 1.2, mat_m=MULL)
    if d1 > 80:
        ribbon_d(bw, bg, LB0 + 2.0, LB1 - 2.0, d1, 1, 4.3, 6.2, 1.5, mat_m=MULL)

# ================================================================================================ Terminal 1
# ground-midt1: OSM's outline (way/369427336) in two white storeys; the ground floor in glazed bays, the upper floor a
# band of windows in groups (Street View Feb 2016, a7, a8), a low metal roof behind the parapet; the tan corrugated
# canopy along the airside (Mendis 2012; the satellite); the radio masts at the north end; the plant room
T1R = [(54.6, -10.2), (54.6, -2.0), (47.3, -2.0), (47.3, 12.5), (116.0, 12.5), (116.0, -10.2)]     # OSM's, squared
Z1F, Z1U, Z1P = 4.2, 8.0, 9.0
t1.prism(A.ccw([W(s, d)[:2] for s, d in T1R]), ZG, Z1P, T1_WALL)
# the low gable behind the parapet, ridge along d 1
for (da, db) in ((-10.2, 1.0), (1.0, 12.4)):
    za, zb = (Z1U + 0.3, Z1U + 1.4) if da < 0 else (Z1U + 1.4, Z1U + 0.3)
    face(t1, [(48.0, da, za), (115.5, da, za), (115.5, db, zb), (48.0, db, zb)], T1_ROOF, (0, 0, 1))
for s, o in ((48.0, -1), (115.5, 1)):
    face(t1, [(s, -10.2, Z1U + 0.3), (s, 12.4, Z1U + 0.3), (s, 1.0, Z1U + 1.4)], T1_WALL, (o, 0, 0))
# the facades: (d of the face, s0, s1, out)
for (fd, s0, s1, o) in ((-10.2, 56.0, 115.0, -1), (12.5, 48.5, 115.0, 1)):
    band_d(t1, s0 - 0.8, s1 + 0.8, fd, o, Z1F - 0.3, Z1F + 0.1, T1_WALL, proj=0.4)
    band_d(t1, s0 - 0.8, s1 + 0.8, fd, o, Z1P - 0.35, Z1P, T1_WALL, proj=0.25)
    ng = int((s1 - s0) / 7.0)
    for k in range(ng):
        a = s0 + (s1 - s0) * k / ng
        c = s0 + (s1 - s0) * (k + 1) / ng
        ribbon_d(t1, t1g, a + 0.8, c - 0.8, fd, o, 4.9, 6.5, 1.35, mat_m=DARK if o < 0 else MULL)
        if o < 0:
            ribbon_d(t1, t1g, a + 0.6, c - 0.6, fd, o, 0.2, 3.5, 1.8, mat_g=GL_DK, mat_m=DARK)
        else:
            wall_d(t1, a + 0.9, c - 0.9, fd + 0.03, 0.0, 3.4, DARK, 1)        # the openings under the canopy
for (fs, d0, d1, o) in ((116.0, -10.0, 11.5, 1), (47.5, -1.2, 12.0, -1)):
    ribbon_s(t1, t1g, d0 + 1.5, d1 - 1.5, fs, o, 4.9, 6.5, 1.35, mat_m=DARK)
    ribbon_s(t1, t1g, d0 + 3.0, d0 + 7.0, fs, o, 0.2, 3.0, 1.4, mat_g=GL_DK, mat_m=DARK)
# the notch at the south end (s 47.3 .. 54.6 on the landside): its doors
ribbon_d(t1, t1g, 48.3, 53.6, -2.0, -1, 0.2, 3.2, 1.8, mat_g=GL_DK, mat_m=DARK)
# the radio masts at the north end (a7)
for (s, d, h) in ((72.0, -6.0, 4.0), (92.0, -7.0, 5.5), (104.0, -6.5, 3.5), (111.0, 5.0, 6.0)):
    post(t1, s, d, Z1U + 0.8, Z1U + 0.8 + h, STEEL, w=0.14)
units(t1, 60.0, 100.0, -7.0, -2.0, Z1U + 0.9, 5, 1, seed=31)
# the airside canopy: tan corrugated, falling from the wall to the apron, on posts
C10, C11, CD1 = 42.5, 113.0, 26.0
zt0, zt1 = 7.2, 4.9
face(t1, [(C10, 12.9, zt0), (C11, 12.9, zt0), (C11, CD1, zt1), (C10, CD1, zt1)], T1_CAN, (0, 0, 1))
face(t1, [(C10, 12.9, zt0 - 0.15), (C11, 12.9, zt0 - 0.15), (C11, CD1, zt1 - 0.15), (C10, CD1, zt1 - 0.15)], STEEL, (0, 0, -1))
box(t1, C10, C11, CD1 - 0.25, CD1, zt1 - 0.6, zt1, STEEL, bottom=True)
for s in (C10, C11):
    face(t1, [(s, 12.9, zt0 - 0.15), (s, CD1, zt1 - 0.15), (s, CD1, zt1), (s, 12.9, zt0)], STEEL)
for k in range(11):
    s = C10 + 0.4 + (C11 - C10 - 0.8) * k / 10
    post(t1, s, CD1 - 0.4, ZG, zt1 - 0.6, STEEL, w=0.26)
    t1.sweep([W(s, CD1 - 0.4, zt1 - 0.3), W(s, 12.9, zt0 - 0.3)], [(-0.1, -0.15), (0.1, -0.15), (0.1, 0.15), (-0.1, 0.15)], STEEL)
# the plant room between the terminals (way/579948584)
box(t1, 35.3, 42.4, 0.4, 16.6, ZG, 3.4, GREY_D, topmat=ROOF)
units(t1, 36.0, 41.6, 1.5, 15.5, 3.4, 2, 4, seed=37)

# ================================================================================================ the covered walk
# way/1218836853 (s 19.4 .. 24.3, d 27.5 .. 83): a flat white roof on posts, from Terminal 2's north-east corner out
# to the apron (drape: heights over the ground under it)
for k in range(6):
    d0 = 27.6 + (83.0 - 27.6) * k / 6
    d1 = 27.6 + (83.0 - 27.6) * (k + 1) / 6
    box(walk, 19.4, 24.3, d0, d1, 3.0, 3.3, WHITE, bottom=True, skip=() if k in (0, 5) else ("-d", "+d"))
    for s in (19.7, 24.0):
        post(walk, s, d1 - 0.3, -1.0, 3.0, WHITE, w=0.18)

# ================================================================================================ the grounds
# (drape) paving along Terminal 2's landside and under the shed, the lawn strip, Terminal 1's west footway, in pieces of
# at most 10 m so they follow the terrain


def tiles(s0, s1, d0, d1, z, mat, step=10.0):
    ns, nd = max(1, math.ceil((s1 - s0) / step)), max(1, math.ceil((d1 - d0) / step))
    for i in range(ns):
        for j in range(nd):
            a, c = s0 + (s1 - s0) * i / ns, s0 + (s1 - s0) * (i + 1) / ns
            e, f = d0 + (d1 - d0) * j / nd, d0 + (d1 - d0) * (j + 1) / nd
            face(grounds, [(a, e, z), (c, e, z), (c, f, z), (a, f, z)], mat, (0, 0, 1))


tiles(-173.0, 10.5, -44.5, -40.0, 0.08, PAVE)           # the footway along the curb
tiles(-173.0, -119.2, -40.0, SD0, 0.08, PAVE)           # the drop-off in front of the south-west block
tiles(LS0, LS1, -40.0, -33.0, 0.08, PAVE)
tiles(LS0, LS1, -33.0, CD0 - 0.4, 0.06, LAWN)           # the lawn strip
tiles(LS0, LS1, CD0 - 0.4, LD, 0.08, PAVE)              # under the landside canopy
tiles(H0, H1, HD_0 - 4.5, HD_1, 0.1, PAVE)              # under the shed and its west footway
tiles(47.0, 116.0, -14.0, -9.4, 0.08, PAVE)             # Terminal 1's west footway

# ------------------------------------------------------------------------------------------------ planting
# The vegetation stage plants nothing else inside the site: what stands here, from the satellite and Street View.
plants = []
for sc in (-73.0, -67.0, -61.0, -55.0):                 # small trees in the lawn strip
    plants.append(("small", *W(sc, -29.0)[:2], 0.9))
plants.append(("tree", *W(17.0, -31.0)[:2], 1.1))       # the big tree in the notch by the kente wall
for k in range(11):                                     # the clipped shrubs along the shed's west footway (a5)
    plants.append(("shrub", *W(-60.0 + 4.3 * k, -104.8)[:2], 0.8))
plants.append(("conifer", *W(-12.5, -103.0)[:2], 0.8))  # the bed at the shed's north-west corner (a4)
plants.append(("palm", *W(-10.5, -98.0)[:2], 0.7))
for k in range(4):
    plants.append(("shrub", *W(-12.0, -94.0 + 3.0 * k)[:2], 0.9))
A.write_plants(LID, S, plants)

walls.done()
glass.done()
for b in (t1, t1g, sh, shg, tw, twg, grounds, walk):
    b.done()
for bw, bg in low:
    bw.done()
    bg.done()
A.export(LID)
