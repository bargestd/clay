"""Kaneshie Market Complex, Kaneshie, Accra (1970s; painted yellow since 2020).

References (looked at only; docs/hero/kaneshie/notes.md): Kobina's two photos of 9 Oct 2026 (the long front from the
station, and a panorama of 2024); Commons "Kaneshie market.jpg" (Kwameghana, 2014), "Kaneshie Market Accra.jpg"
(NanaYawBotar, 2020) and "Kaneshi market - 2.jpg" (Fquasie, 2021), CC BY-SA 4.0. Outline from OSM: way/276981508.

- Bays of about 6.7 m between bright yellow pilasters; in each, two storeys of white decorative concrete blocks (a
  screen with its pattern of openings) above a yellow band at every floor.
- Over the open stalls of the ground floor, a deep teal fascia band (its advertising and slogans left out); light
  grey columns and the dark stalls behind them.
- A tall yellow parapet whose top rises into a rounded crest over every bay, the low points over the pilasters.
- Behind each crest, a grey barrel vault of the roof, running back across the building.
Kobina asked for the yellow (the colour the building is known by now); the logos and slogans stay out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("kaneshie-market")

YELLOW = A.op("render", "#e8a300", rough=0.55, wear=0.15)
TEAL = A.op("acp", "#2d6a72", rough=0.5, metal=0.2)
SCREEN = A.op("concrete", "#ebe9e2", rough=0.8, wear=0.25)
HOLE = A.op("concrete", "#45484b", rough=0.9)
COLUMN = A.op("concrete", "#d6d2c9", rough=0.8, wear=0.3)
STALLS = A.op("concrete", "#3d3f41", rough=0.9)
VAULT = A.op("ribbed", "#8f9396", rough=0.5, metal=0.5, wear=0.3)
DECK = A.op("concrete", "#8a8780", rough=0.9, wear=0.4)

ring = A.ccw(A.outline(S, "w276981508"))
n = len(ring)
b = A.Builder("kaneshie_market")

G = 5.0             # the open ground floor
FASCIA = 6.6        # the teal band's top
MID = (10.4, 11.4)  # the yellow band between the two storeys of screens
SCR_TOP = 15.2      # the top of the upper screens
PAR = 17.2          # the parapet's height at the pilasters
CREST = 2.0         # how much higher it rises over the middle of each bay
BAY = 6.7
PIL = 1.15          # pilaster width
ROOF = 15.6
VAULT_Z = 16.8      # where the vaults spring


def inward(i):
    (o, t, nn), l = A.frame_of(ring[i], ring[(i + 1) % n])
    return (-nn[0], -nn[1])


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
        if s > 0.5 and 0.0 <= u <= 1.0:
            best = min(best, s)
    return best if best < 1e9 else 0.0


for i in range(n):
    fr, l = A.frame_of(ring[i], ring[(i + 1) % n])
    (o, t, nn) = fr
    P = lambda s, d, z: (o[0] + t[0] * s + nn[0] * d, o[1] + t[1] * s + nn[1] * d, z)
    if l < BAY:
        # short returns of the notches: plain yellow wall
        b.obox(fr, 0.0, l, -0.3, 0.0, 0.0, PAR + 0.4, YELLOW)
        continue
    nb = max(1, round(l / BAY))
    bw = l / nb
    # the ground floor: stalls in the dark behind light columns, a soffit, the teal fascia band
    b.obox(fr, 0.0, l, -3.2, -3.0, 0.0, G, STALLS)
    b.obox(fr, 0.0, l, -3.2, 0.0, G - 0.2, G, COLUMN, skip_bottom=False)
    b.obox(fr, 0.0, l, -0.1, 0.35, G, FASCIA, TEAL, skip_bottom=False)
    for k in range(nb + 1):
        s = k * bw
        b.obox(fr, max(0.0, s - 0.3), min(l, s + 0.3), -0.3, 0.3, 0.0, G, COLUMN)
    # the screens, the yellow bands and the pilasters
    for z0, z1 in ((FASCIA, MID[0]), (MID[1], SCR_TOP)):
        b.obox(fr, 0.0, l, -0.45, -0.25, z0, z1, SCREEN)
        for k in range(nb):
            s0, s1 = k * bw + PIL / 2, (k + 1) * bw - PIL / 2
            cols = max(1, int((s1 - s0) / 0.5))
            rows = max(1, int((z1 - z0 - 0.3) / 0.5))
            cw, rh = (s1 - s0) / cols, (z1 - z0 - 0.3) / rows
            for c in range(cols):
                for r in range(rows):
                    a0, a1 = s0 + c * cw + cw * 0.18, s0 + (c + 1) * cw - cw * 0.18
                    h0, h1 = z0 + 0.15 + r * rh + rh * 0.18, z0 + 0.15 + (r + 1) * rh - rh * 0.18
                    b.quad(P(a0, -0.24, h0), P(a1, -0.24, h0), P(a1, -0.24, h1), P(a0, -0.24, h1), HOLE)
    b.obox(fr, 0.0, l, -0.3, 0.2, MID[0], MID[1], YELLOW, skip_bottom=False)
    b.obox(fr, 0.0, l, -0.3, 0.2, FASCIA - 0.05, FASCIA + 0.25, YELLOW, skip_bottom=False)
    for k in range(nb + 1):
        s = k * bw
        b.obox(fr, max(0.0, s - PIL / 2), min(l, s + PIL / 2), -0.3, 0.35, FASCIA, PAR, YELLOW)
    # the parapet, cresting over every bay, and a vault behind each crest
    SEG = 10
    for k in range(nb):
        s0 = k * bw
        top = lambda q: PAR + CREST * math.sin(math.pi * q) ** 0.9
        for m in range(SEG):
            qa, qb = m / SEG, (m + 1) / SEG
            sa, sb = s0 + qa * bw, s0 + qb * bw
            for d in (0.35, -0.05):
                b.quad(P(sa, d, SCR_TOP), P(sb, d, SCR_TOP), P(sb, d, top(qb)), P(sa, d, top(qa)), YELLOW)
            b.quad(P(sa, 0.35, top(qa)), P(sb, 0.35, top(qb)), P(sb, -0.05, top(qb)), P(sa, -0.05, top(qa)), YELLOW)
        # the vault: a half barrel the bay's width, from behind the parapet back across the building
        mid = P(s0 + bw / 2, -0.6, 0.0)
        run = depth_from((mid[0], mid[1]), inward(i))
        if run > 4.0:
            run = min(run - 0.6, 90.0)
            R = bw / 2 - 0.2
            for m in range(SEG):
                a0, a1 = math.pi * m / SEG, math.pi * (m + 1) / SEG
                p0 = (s0 + bw / 2 - R * math.cos(a0), VAULT_Z + R * 1.1 * math.sin(a0))
                p1 = (s0 + bw / 2 - R * math.cos(a1), VAULT_Z + R * 1.1 * math.sin(a1))
                b.quad(P(p0[0], -0.6, p0[1]), P(p1[0], -0.6, p1[1]), P(p1[0], -0.6 - run, p1[1]), P(p0[0], -0.6 - run, p0[1]), VAULT)
            # the vault's end, filled under the arch
            pts = [P(s0 + bw / 2 - R * math.cos(math.pi * m / SEG), -0.6, VAULT_Z + R * 1.1 * math.sin(math.pi * m / SEG)) for m in range(SEG + 1)]
            b.face(pts, VAULT)

# the roof deck under the vaults, raised to their springing line
b.polygon(A.offset_ring(ring, -0.5), VAULT_Z, DECK)
b.done()
A.export("kaneshie-market")
