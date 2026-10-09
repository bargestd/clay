"""Kaneshie Market Complex, Kaneshie, Accra (1970s; painted yellow since 2020).

References (looked at only; docs/hero/kaneshie/notes.md): Kobina's photos of 9 Oct 2026 (the long front from the
station, a 2024 panorama, and a close-up of the screen blocks); Commons "Kaneshie market.jpg" (Kwameghana, 2014),
"Kaneshie Market Accra.jpg" (NanaYawBotar, 2020) and "Kaneshi market - 2.jpg" (Fquasie, 2021), CC BY-SA 4.0. Outline
from OSM: way/276981508; its long south-west side (the longest edge) faces the highway (Dr. Busia High Street).

- The roof is one wave: a row of parallel barrel vaults, one per bay of the highway front, running from the front to
  the back of the building.
- On the highway front only, the parapet is a wavy band of its own, standing in front of the pilasters, which run up
  behind it: its bottom is an arch over each bay with a cusp at each pilaster, and its top is the mirror image, a sharp
  peak over each pilaster sagging in a scallop over the bay, where the vault behind shows; the upper screens end in
  arched tops under it. The other sides have straight parapets.
- Bays of about 6.7 m between yellow pilasters. Each screen is made of concrete blocks, each with a slot round a
  tongue: in one row the tongue hangs from the top of the block (a U-shaped slot), in the row above it rises from the
  bottom (an arch-shaped slot), so each pair of tongues joins across the joint into one long bar. The slots are real
  openings onto the dark interior.
- On the front, a deep teal fascia band over the open stalls (its advertising and slogans left out); a yellow band
  between the storeys; the stair bays at the front's corners (the front's end bays and the side bays meeting them) solid
  yellow with one small barred window, closed below with a roller shutter on the side (Commons photos).
- On the sides (the older photo): a yellow fascia; the lower storey white below two rows of screen.
Kobina asked for the yellow (the colour the building is known by now); the logos and slogans stay out.
"""
import math
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("kaneshie-market")

YELLOW = A.op("render", "#e8a300", rough=0.55, wear=0.15)
TEAL = A.op("acp", "#2d6a72", rough=0.5, metal=0.2)
BLOCK = A.op("concrete", "#e4e1d8", rough=0.8, wear=0.3)
BACK = A.op("concrete", "#2b2d2f", rough=0.95)
WHITE = A.op("render", "#efede6", rough=0.7, wear=0.25)
COLUMN = A.op("concrete", "#d6d2c9", rough=0.8, wear=0.3)
STALLS = A.op("concrete", "#3d3f41", rough=0.9)
VAULT = A.op("ribbed", "#8f9396", rough=0.5, metal=0.5, wear=0.3)
DECK = A.op("concrete", "#8a8780", rough=0.9, wear=0.4)
RIM = A.op("metal", "#4a4e52", rough=0.5, metal=0.5)
WIN = A.gl("#2f3a40", 0.35)
BARS = A.op("metal", "#3b3d3f", rough=0.6, metal=0.4)
SHUTTER = A.op("ribbed", "#d8d2bf", rough=0.6, metal=0.3, wear=0.4)

ring = A.ccw(A.outline(S, "w276981508"))
n = len(ring)
FRONT = max(range(n), key=lambda i: math.dist(ring[i], ring[(i + 1) % n]))

b = A.Builder("kaneshie_market")
scr = A.Builder("kaneshie_market_screens")
PLACE = []                                                   # the blocks: (template, origin, heading, scale)
g = A.Builder("kaneshie_market_glass")

# heights
G = 5.0                    # the open ground floor
FAS = 6.3                  # the fascia band's top
BH = 0.78                  # a block's height
LOW0 = FAS                 # the lower storey's screens (front: four rows)
MID = (LOW0 + 4 * BH, 11.2)
UP0 = MID[1]               # the upper storey's screens
SPRING = UP0 + 4 * BH      # the front arches spring here (at the pilasters)
RISE = 1.1                 # the band's bottom: an arch over each bay, rising this much from the cusp at the pilaster
TOPC = SPRING + 3.1        # the band's top: a sharp peak over each pilaster ...
DROP = 0.8                 # ... sagging this much in a scallop over each bay (the bottom's mirror image)
DBAND = 0.45               # the band stands this far out of the screen plane, in front of the pilasters
VS, VR = 15.4, 2.2         # the vaults: springing and rise (the crowns fill the band's dips, 0.2 m over its peaks, as in the photos)
SIDE_TOP = 16.0            # the straight parapet on the other sides
BAY = 6.75
PIL = 1.0
BW = 0.64                  # a block's target width
W0 = 0.62                  # the template block's width (instances scale it to their facade's)
DPROUD = 0.37              # pilasters and bands stand this far out of the screen plane


def arch(q):
    return math.sin(math.pi * min(1.0, max(0.0, q))) ** 0.8


def frame_P(fr):
    (o, t, nn) = fr
    return lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)


def depth_from(p, d):
    """How far the ray from p along d stays inside the outline."""
    best = 1e9
    for i in range(n):
        a, c = ring[i], ring[(i + 1) % n]
        ex, ey = c[0] - a[0], c[1] - a[1]
        den = d[0] * ey - d[1] * ex
        if abs(den) < 1e-9:
            continue
        s = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den
        u = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den
        if s > 0.05 and -1e-6 <= u <= 1.0 + 1e-6:
            best = min(best, s)
    return best if best < 1e9 else 0.0


# ------------------------------------------------------------------------------------------------ the screen blocks
_templates = {}


def block_template(w, h, up):
    """A block's face as triangles in its own (s, z) frame: the square with its slot. `up`: the tongue rises from the
    bottom (an arch-shaped slot); otherwise it hangs from the top (a U-shaped slot)."""
    key = (round(w, 3), round(h, 3), up)
    if key in _templates:
        return _templates[key]
    # proportions from Kobina's close-up: a thick frame, a fat tongue reaching most of the way, narrow slots
    m = 0.12 * w
    x0, x1, y0, y1 = m, w - m, m, h - m
    c = 0.11 * w
    tw = 0.42 * w
    xl, xr = w / 2 - tw / 2, w / 2 + tw / 2
    tc = tw * 0.35
    yb = y1 - 0.8 * (y1 - y0)                                # the tongue's end (hanging from the top)
    hole = [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (xr, y1), (xr, yb + tc), (xr - tc, yb),
            (xl + tc, yb), (xl, yb + tc), (xl, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]
    if up:
        hole = [(x, h - z) for x, z in hole][::-1]
    # the corners on the joint where the tongues meet are cut back, so the four blocks there leave a small dark
    # opening (the dots of the photo); the other joint is plain
    dd = 0.08 * w
    if up:
        outer = [(dd, 0.0), (w - dd, 0.0), (w, dd), (w, h), (0.0, h), (0.0, dd)]
    else:
        outer = [(0.0, 0.0), (w, 0.0), (w, h - dd), (w - dd, h), (dd, h), (0.0, h - dd)]
    loops = [[Vector((x, z, 0.0)) for x, z in outer], [Vector((x, z, 0.0)) for x, z in hole]]
    flat = [v for loop in loops for v in loop]
    tris = []
    for tri in tessellate_polygon(loops):
        a, bb, cc = (flat[i] for i in tri)
        if (bb - a).cross(cc - a).z < 0:
            bb, cc = cc, bb
        tris.append(((a.x, a.y), (bb.x, bb.y), (cc.x, cc.y)))
    _templates[key] = tris
    return tris


def screen(fr, s0, s1, z0, rows, top=None):
    """A panel of blocks from s0 to s1, `rows` rows up from z0 (rows alternate: U-shaped slots, then arch-shaped).
    `top(s)`: an arched top; blocks reaching above it are left solid (the band in front hides them). Returns the
    panel's top."""
    P = frame_P(fr)
    (o, t, nn) = fr
    heading = math.atan2(t[1], t[0])                         # the template's x along the facade, its -y outwards
    cols = max(1, round((s1 - s0) / BW))
    w = (s1 - s0) / cols
    zt = z0 + rows * BH
    for r in range(rows):
        za = z0 + r * BH
        for k in range(cols):
            sa = s0 + k * w
            if top is not None and za + BH > min(top(sa), top(sa + w)) - 0.05:
                scr.quad(P(sa, 0.0, za), P(sa + w, 0.0, za), P(sa + w, 0.0, za + BH), P(sa, 0.0, za + BH), BLOCK)   # hidden
                continue
            PLACE.append((r % 2 == 1, P(sa, 0.0, za), heading, (w / W0, 1.0, 1.0)))
    # the dark interior seen through the slots
    b.quad(P(s0, -0.6, z0), P(s1, -0.6, z0), P(s1, -0.6, zt), P(s0, -0.6, zt), BACK)
    return zt


def band(fr, s0, s1, z0, z1, mat):
    b.obox(fr, s0, s1, -0.1, DPROUD, z0, z1, mat, skip_bottom=False)


def stair_window(fr, sm, z0):
    """The small barred window of a stair bay (photos: one, on the lower storey, towards the bay's outer side)."""
    P = frame_P(fr)
    g.quad(P(sm - 0.65, 0.07, z0), P(sm + 0.65, 0.07, z0), P(sm + 0.65, 0.07, z0 + 1.15), P(sm - 0.65, 0.07, z0 + 1.15), WIN)
    b.obox(fr, sm - 0.75, sm + 0.75, 0.05, 0.12, z0 - 0.1, z0, WHITE)                    # the sill
    for k in range(6):
        x = sm - 0.6 + k * 0.24
        b.obox(fr, x - 0.02, x + 0.02, 0.07, 0.1, z0, z0 + 1.15, BARS)


def corner_bay(i, k, nb):
    """The stair bays at the front's two corners: the front's end bays and the side bays that meet them."""
    return ((i == FRONT and k in (0, nb - 1)) or (i == (FRONT + 1) % n and k == 0) or
            (i == (FRONT - 1) % n and k == nb - 1))


# ------------------------------------------------------------------------------------------------ the facades
for i in range(n):
    fr, l = A.frame_of(ring[i], ring[(i + 1) % n])
    P = frame_P(fr)
    front = i == FRONT
    # the ground floor: stalls in the dark behind light columns, a soffit
    b.obox(fr, 0.0, l, -3.2, -3.0, 0.0, G, STALLS)
    b.obox(fr, 0.0, l, -3.2, 0.0, G - 0.2, G, COLUMN, skip_bottom=False)
    nb = max(1, round(l / BAY))
    bw = l / nb
    for k in range(nb * 2 + 1):
        s = k * bw / 2
        b.obox(fr, max(0.0, s - 0.25), min(l, s + 0.25), -0.25, 0.25, 0.0, G, COLUMN)
    for k in range(nb):                                       # under the stair bays the ground floor is closed
        if corner_bay(i, k, nb):
            a0, a1 = k * bw + 0.25, (k + 1) * bw - 0.25
            b.obox(fr, a0, a1, -0.3, 0.05, -0.5, G - 0.2, YELLOW)
            if not front:                                     # a roller shutter on the side
                sm = (a0 + a1) / 2
                b.obox(fr, sm - 1.4, sm + 1.4, 0.05, 0.12, 0.0, 3.2, SHUTTER)
    band(fr, 0.0, l, G, FAS, TEAL if front else YELLOW)
    band(fr, 0.0, l, MID[0], MID[1], YELLOW)
    if l < 4.0:
        b.obox(fr, 0.0, l, -0.1, DPROUD, FAS, SIDE_TOP, YELLOW)
        continue
    for k in range(nb):
        a0, a1 = k * bw + PIL / 2, (k + 1) * bw - PIL / 2
        if corner_bay(i, k, nb):
            # the stairs: solid yellow, one small barred window on the lower storey towards the outer side
            b.obox(fr, a0, a1, -0.1, 0.05, FAS, (SPRING + 2.5) if front else SIDE_TOP, YELLOW)
            outer = a0 + 0.3 * (a1 - a0) if k == 0 else a0 + 0.7 * (a1 - a0)
            stair_window(fr, outer, FAS + 1.6)
            continue
        if front:
            screen(fr, a0, a1, LOW0, 4)
            screen(fr, a0, a1, UP0, 5, top=lambda s, k=k: SPRING + RISE * arch((s - k * bw) / bw))
        else:
            b.obox(fr, a0, a1, -0.1, 0.05, FAS, MID[0] - 2 * BH, WHITE)
            screen(fr, a0, a1, MID[0] - 2 * BH, 2)
            screen(fr, a0, a1, UP0, 4)
    # pilasters
    for k in range(nb + 1):
        s = k * bw
        # on the front they run on up behind the band, which covers their tops
        b.obox(fr, max(0.0, s - PIL / 2), min(l, s + PIL / 2), -0.1, DPROUD, FAS, SPRING + 2.5 if front else SIDE_TOP, YELLOW)
    if not front:
        band(fr, 0.0, l, UP0 + 4 * BH, SIDE_TOP, YELLOW)
        continue
    # the wavy parapet over the front, a band of its own in front of the pilasters: its bottom an arch over each bay
    # with a cusp at each pilaster, its top the mirror image, a sharp peak over each pilaster sagging over the bay
    SEG = 12
    for k in range(nb):
        for m in range(SEG):
            qa, qb = m / SEG, (m + 1) / SEG
            sa, sb = (k + qa) * bw, (k + qb) * bw
            la, lb = SPRING + RISE * arch(qa), SPRING + RISE * arch(qb)
            ua, ub = TOPC - DROP * arch(qa), TOPC - DROP * arch(qb)
            b.quad(P(sa, DBAND, la), P(sb, DBAND, lb), P(sb, DBAND, ub), P(sa, DBAND, ua), YELLOW)              # face
            b.quad(P(sa, DBAND, ua), P(sb, DBAND, ub), P(sb, 0.02, ub), P(sa, 0.02, ua), YELLOW)                # top
            b.quad(P(sa, 0.02, la), P(sb, 0.02, lb), P(sb, DBAND, lb), P(sa, DBAND, la), YELLOW)                # soffit
            b.quad(P(sb, 0.02, lb), P(sa, 0.02, la), P(sa, 0.02, ua), P(sb, 0.02, ub), YELLOW)                  # back

# ------------------------------------------------------------------------------------------------ the roof: one wave
fr, l = A.frame_of(ring[FRONT], ring[(FRONT + 1) % n])
P = frame_P(fr)
(o, t, nn) = fr
inward = (-nn[0], -nn[1])
nb = max(1, round(l / BAY))
bw = l / nb
SEG = 8
FRONT_SET = 0.3                                              # the vaults start right behind the band
vz = lambda q: VS + VR * math.sin(math.pi * q) ** 0.75
for k in range(nb):
    depth = min(depth_from(P((k + q) * bw, -0.01, 0.0)[:2], inward) for q in (0.08, 0.5, 0.92))
    d1 = depth - 0.6
    if d1 - FRONT_SET < 2.0:
        continue
    prof = [((k + m / SEG) * bw, vz(m / SEG)) for m in range(SEG + 1)]
    for m in range(SEG):
        (sa, za), (sb, zb) = prof[m], prof[m + 1]
        b.quad(P(sa, -FRONT_SET, za), P(sb, -FRONT_SET, zb), P(sb, -d1, zb), P(sa, -d1, za), VAULT)
    b.face([P(s, -FRONT_SET, z) for s, z in prof][::-1], VAULT)          # the end behind the band
    for m in range(SEG):                                                 # its dark rim, the edge of the roof sheets
        (sa, za), (sb, zb) = prof[m], prof[m + 1]
        b.quad(P(sa, -FRONT_SET + 0.02, za - 0.14), P(sb, -FRONT_SET + 0.02, zb - 0.14), P(sb, -FRONT_SET + 0.02, zb + 0.02), P(sa, -FRONT_SET + 0.02, za + 0.02), RIM)
    b.face([P(s, -d1, z) for s, z in prof], VAULT)                       # the end at the back
b.polygon(A.offset_ring(ring, -0.5), VS - 0.05, DECK)

b.done()
scr.done()
g.done()
# the blocks: two shapes (the U-shaped and the arch-shaped slot) stored once, every block an instance of one of them,
# scaled to its facade's block width
TEMPLATE = {up: A.template_mesh(f"kaneshie_block_{'up' if up else 'down'}",
                                [[(x, 0.0, z) for x, z in tri] for tri in block_template(W0, BH, up)], BLOCK)
            for up in (False, True)}
A.instances("kaneshie_market_blocks", [(TEMPLATE[up], loc, rot, scale) for up, loc, rot, scale in PLACE])
print(f"{len(PLACE)} blocks")
A.export("kaneshie-market", gpu_instances=True)
