"""Pesa Link (Link II, type 223M) for Ghana: unit 002, the two-car diesel unit on the Tema-Mpakadan line (Kobina,
30 Oct 2026: "a train for the train tracks that go from Tema - Accra-Central", then "both lines").

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/trains/pesa_link.py

Writes public/data/v1/rail/: pesa-car-g.glb and pesa-car-r.glb (the two cars: the green end and the red end, each
with its cab), their far versions (-far), and the bogies for each gauge (bogie-1435.glb, bogie-1067.glb). They are
read by the landmarks' reader (src/gen/landmark.ts) and drawn with the landmarks' materials (src/rail/trains.ts).

References (look only; scratchpad notes of 30 Oct 2026): Kobina's 15 photos of 002 at Tema and on test; Rynek
Kolejowy's photos of 002 (rynek-kolejowy.pl, Sept 2024); Pesa's side elevation of the two-car Link, scaled to the
published 43.73 m over couplers, for the bogie centres and every door and window. Width 2.88 m, height 4.28 m.
Livery: white body, a darker grey window band, a thin stripe along the top of the sides, green on one car and red on
the other from the cab to the door and gold from the door to the joint (the flag along the train); the nose's band of
the flag (red, gold with the black star, green) under the windscreen; yellow doors edged in green.

A car in its own axes: x along it towards its cab, its origin at the joint (the middle, Jacobs, bogie's centre), y to
its left, z up from the top of the rails. The second car is the first turned round: the runtime places each with its
joint on the joint bogie's point of the track and its x towards its own end bogie, 16.82 m along.
"""
import math
import os
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

OUT = A.ROOT / "public/data/v1/rail"
W = 1.44                      # half the body's width (2.88 m)
ZB = 0.78                     # the body's underside at the skirt
ZS = 3.50                     # the top of the side wall, where the roof starts to curve
ZR = 3.96                     # the roof's crown (its equipment to 4.28)
X_END = 0.25                  # the body's end at the gangway
X_BOGIE = 16.82               # the end bogie's centre
X_NOSE = 21.87                # the coupler face
X_CAB = 19.3                  # where the nose starts to narrow
X_DOOR = (8.68, 10.08)        # the passenger door (one a side)


def begin():
    A.reset()
    A._mats.clear()


def done(name):
    os.environ["ACCRA_LANDMARK_OUT"] = str(OUT)
    A.write_glb(name)


WHITE = lambda: A.op("render", "#eceeec", rough=0.35, metal=0.1, wear=0.05)
SKIRT = lambda: A.op("render", "#c4c8c8", rough=0.45, wear=0.1)
BAND = lambda: A.op("render", "#8c9294", rough=0.4, wear=0.05)
DARK = lambda: A.op("metal", "#2c2f32", rough=0.6, metal=0.4, wear=0.3)
GLASS = lambda: A.gl("#1e2a32", 0.5)
YELLOW = lambda: A.op("render", "#e8b818", rough=0.4, wear=0.05)
GREEN = lambda: A.op("render", "#1c7c3c", rough=0.4, wear=0.05)
GOLD = lambda: A.op("render", "#e4b420", rough=0.4, wear=0.05)
RED = lambda: A.op("render", "#c8202c", rough=0.4, wear=0.05)
BLACK = lambda: A.op("render", "#141414", rough=0.5)
ROOF_KIT = lambda: A.op("metal", "#d8dcdc", rough=0.45, metal=0.3, wear=0.15)
LAMP = lambda: A.op("render", "#f4f2e8", rough=0.2)


def lerp_table(t, table):
    for (t0, v0), (t1, v1) in zip(table, table[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
    return table[-1][1]


def nose_dims(x):
    """the nose's section at x: half-width, side top, crown, underside"""
    t = max(0.0, min(1.0, (x - X_CAB) / (X_NOSE - X_CAB)))
    zr = lerp_table(t, [(0, ZR), (0.15, 3.92), (0.35, 3.58), (0.78, 2.18), (0.92, 1.6), (1.0, 1.25)])
    w = lerp_table(t, [(0, W), (0.5, 1.41), (0.8, 1.27), (0.95, 1.02), (1.0, 0.8)])
    zb = lerp_table(t, [(0, ZB), (0.8, 0.7), (1.0, 0.62)])
    zs = min(ZS, zr - max(0.12, 0.44 * (zr - 1.2) / (ZR - 1.2)))
    return w, zs, zr, zb


def profile(w, zs, zr, zb):
    """a section, counter-clockwise seen from the cab (y left, z up): underside, right side, roof, left side"""
    roof = [(w, zs), (w * 0.93, zs + (zr - zs) * 0.45), (w * 0.78, zs + (zr - zs) * 0.78), (w * 0.5, zr - (zr - zs) * 0.05), (0.0, zr)]
    return [(w, zb), (-w, zb)] + [(-y, z) for y, z in roof] + roof[::-1][1:]


def body(b, end_mat, cab=True):
    """the shell: the straight body from the gangway to the nose, then the nose lofted to the coupler face"""
    white, skirt = WHITE(), SKIRT()
    xs = [X_END, X_CAB] + [X_CAB + (X_NOSE - X_CAB) * k / 14 for k in range(1, 15)]
    rings = []
    for x in xs:
        w, zs, zr, zb = nose_dims(x) if x >= X_CAB else (W, ZS, ZR, ZB)
        rings.append([(x, y, z) for y, z in profile(w, zs, zr, zb)])
    glass, red, gold, green, band = GLASS(), RED(), GOLD(), GREEN(), BAND()
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(n):
            a, c = r0[k], r0[(k + 1) % n]
            d, e = r1[(k + 1) % n], r1[k]
            cx = (a[0] + c[0] + d[0] + e[0]) / 4
            cy = (a[1] + c[1] + d[1] + e[1]) / 4
            cz = (a[2] + c[2] + d[2] + e[2]) / 4
            w = nose_dims(cx)[0] if cx >= X_CAB else W
            m = white
            if cz < ZB + 0.05 and abs(cy) < w - 0.05:
                m = skirt                                             # the underside
            elif cx > X_CAB:
                t = (cx - X_CAB) / (X_NOSE - X_CAB)
                if 0.33 < t < 0.8 and cz > 2.2 and abs(cy) < w - 0.1:
                    m = glass                                         # the windscreen
                elif t > 0.55 and 1.44 < cz < 2.18:
                    m = red if cz > 1.94 else gold if cz > 1.69 else green  # the flag across the nose
                elif t > 0.5 and cz < 1.2:
                    m = skirt
            b.quad(a, c, d, e, m)
    # the end wall at the gangway and the nose's face (closed)
    b.face(rings[0][::-1], white)
    b.face(rings[-1], skirt)
    # the star on the gold of the band, at the nose's middle
    x_star = X_NOSE - 0.24
    star = A.star_points(0.0, 1.815, 0.13, 0.055)
    b.face([(x_star, y, z) for y, z in star], BLACK())
    # four slanted black bars on the gold near each end of the band, the headlights in black surrounds, the tail lamps
    for sgn in (-1, 1):
        for j in range(4):
            y0 = sgn * (0.42 + j * 0.07)
            b.face([(x_star - 0.05, y0, 1.71), (x_star - 0.05, y0 + sgn * 0.03, 1.71), (x_star - 0.05, y0 + sgn * 0.07, 1.92),
                    (x_star - 0.05, y0 + sgn * 0.04, 1.92)][::sgn], BLACK())
        y0 = sgn * 0.62
        x_l = X_NOSE - 0.32
        b.face([(x_l, y0 - 0.22, 1.28), (x_l, y0 + 0.22, 1.28), (x_l, y0 + 0.22, 1.48), (x_l, y0 - 0.22, 1.48)][::sgn], BLACK())
        b.face([(x_l + 0.01, y0 - 0.16, 1.32), (x_l + 0.01, y0 + 0.02, 1.32), (x_l + 0.01, y0 + 0.02, 1.44), (x_l + 0.01, y0 - 0.16, 1.44)][::sgn], LAMP())
        b.face([(x_l + 0.01, y0 + 0.06, 1.32), (x_l + 0.01, y0 + 0.18, 1.32), (x_l + 0.01, y0 + 0.18, 1.44), (x_l + 0.01, y0 + 0.06, 1.44)][::sgn], RED())
    # the anticlimbers flanking the coupler pocket
    for sgn in (-1, 1):
        b.box(X_NOSE - 0.25, sgn * 0.75 - 0.22, 0.75, X_NOSE + 0.05, sgn * 0.75 + 0.22, 1.12, WHITE(), skip_bottom=False)
    b.box(X_NOSE - 0.2, -0.3, 0.72, X_NOSE + 0.02, 0.3, 1.0, DARK(), skip_bottom=False)


def side(b, sgn, end_mat):
    """one side's paint and openings, a few millimetres proud of the body"""
    y = sgn * (W + 0.012)

    def panel(x0, x1, z0, z1, m, dy=0.0):
        yy = y + sgn * dy
        pts = [(x0, yy, z0), (x1, yy, z0), (x1, yy, z1), (x0, yy, z1)]
        b.face(pts if sgn < 0 else pts[::-1], m)

    gold, glass, band = GOLD(), GLASS(), BAND()
    # the stripe along the top: the end's colour from the cab back to the door, gold from there to the joint
    xd = sum(X_DOOR) / 2
    panel(X_END + 0.05, xd, 3.27, 3.39, gold)
    panel(xd, X_CAB + 0.4, 3.27, 3.39, end_mat)
    # the window band, the skirt
    panel(X_END + 0.9, X_DOOR[0] - 0.15, 1.52, 3.05, band)
    panel(X_DOOR[1] + 0.15, X_CAB - 0.1, 1.52, 3.05, band)
    panel(X_END + 0.05, X_CAB, ZB + 0.01, 1.02, SKIRT())
    # windows (Pesa's elevation, metres from the coupler face)
    for d0, d1, z0, z1 in ((5.06, 5.53, 2.05, 2.95), (6.07, 7.17, 2.05, 2.95), (7.86, 8.97, 2.05, 2.95), (9.68, 10.79, 2.05, 2.95),
                           (13.69, 14.82, 1.62, 2.72), (15.53, 16.66, 1.62, 2.72), (17.35, 18.48, 1.62, 2.72),
                           (19.12, 20.25, 1.86, 2.86), (20.76, 21.25, 1.86, 2.86)):
        panel(X_NOSE - d1, X_NOSE - d0, z0, z1, glass, 0.008)
    # the cab's side window
    panel(X_NOSE - 2.95, X_NOSE - 2.0, 2.15, 3.15, glass, 0.008)
    # the door: yellow leaves edged in green, a window in each
    x0, x1 = X_DOOR
    panel(x0 - 0.06, x1 + 0.06, 0.66, 3.06, GREEN(), 0.004)
    panel(x0, x1, 0.7, 3.0, YELLOW(), 0.008)
    xm = (x0 + x1) / 2
    panel(xm - 0.015, xm + 0.015, 0.7, 3.0, GREEN(), 0.012)
    for a, c in ((x0 + 0.17, xm - 0.17), (xm + 0.17, x1 - 0.17)):
        panel(a, c, 1.75, 2.75, glass, 0.012)


def roof(b):
    kit = ROOF_KIT()
    for x0, x1 in ((2.4, 6.6), (10.4, 13.6)):
        b.box(x0, -0.95, ZR - 0.08, x1, 0.95, 4.26, kit, skip_bottom=True)
    # the powerpack's exhaust and silencers over the end bogie, a small box beside them
    for y0 in (-0.42, 0.42):
        b.sweep([(14.4, y0, 4.12), (16.0, y0, 4.12)], [(math.cos(a) * 0.26, math.sin(a) * 0.26) for a in
                                                       [2 * math.pi * k / 8 for k in range(8)]], kit)
    b.box(16.4, -0.7, ZR - 0.08, 18.0, 0.7, 4.16, kit)


def underframe(b):
    dark = DARK()
    b.box(1.9, -1.18, 0.32, 7.6, 1.18, ZB + 0.02, dark)
    b.box(10.9, -1.2, 0.26, 15.3, 1.2, ZB + 0.02, dark)
    b.box(18.4, -1.3, 0.42, X_NOSE - 0.3, 1.3, ZB + 0.02, A.op("render", "#b8bcbc", rough=0.5))


def car(name, end, far=False):
    begin()
    b = A.Builder(name)
    end_mat = {"g": GREEN, "r": RED}[end]()
    if far:
        # far: the shell's box and the nose's taper, the window band and the stripe painted on
        white, band = WHITE(), BAND()
        for sgn in (-1, 1):
            y = sgn * W
            pts = [(X_END, y, ZB), (X_CAB, y, ZB), (X_CAB, y, ZS), (X_END, y, ZS)]
            b.face(pts if sgn < 0 else pts[::-1], white)
            pts = [(X_END + 0.9, y * 1.004, 1.52), (X_CAB, y * 1.004, 1.52), (X_CAB, y * 1.004, 3.05), (X_END + 0.9, y * 1.004, 3.05)]
            b.face(pts if sgn < 0 else pts[::-1], band)
            xd = sum(X_DOOR) / 2
            for x0, x1, m in ((X_END, xd, GOLD()), (xd, X_CAB, end_mat)):
                pts = [(x0, y * 1.006, 3.25), (x1, y * 1.006, 3.25), (x1, y * 1.006, 3.4), (x0, y * 1.006, 3.4)]
                b.face(pts if sgn < 0 else pts[::-1], m)
            pts = [(X_CAB, y, ZB), (X_NOSE, y * 0.6, 0.65), (X_NOSE - 0.6, y * 0.85, 2.2), (X_CAB, y, ZS)]
            b.face(pts if sgn < 0 else pts[::-1], white)
        b.quad((X_END, -W, ZS), (X_CAB, -W, ZS), (X_CAB, 0, ZR), (X_END, 0, ZR), white)
        b.quad((X_END, 0, ZR), (X_CAB, 0, ZR), (X_CAB, W, ZS), (X_END, W, ZS), white)
        b.quad((X_CAB, -W, ZS), (X_NOSE - 0.6, -W * 0.85, 2.2), (X_NOSE - 0.6, W * 0.85, 2.2), (X_CAB, W, ZS), GLASS())
        b.quad((X_NOSE - 0.6, -W * 0.85, 2.2), (X_NOSE, -W * 0.6, 0.65), (X_NOSE, W * 0.6, 0.65), (X_NOSE - 0.6, W * 0.85, 2.2), white)
        b.quad((X_END, W, ZB), (X_END, -W, ZB), (X_END, -W, ZS), (X_END, W, ZS), white)
        b.box(1.9, -1.18, 0.3, 15.3, 1.18, ZB, DARK())
    else:
        body(b, end_mat)
        for sgn in (-1, 1):
            side(b, sgn, end_mat)
        roof(b)
        underframe(b)
        if end == "g":
            # the gangway's bellows between the cars (drawn once, on this car)
            b.box(-X_END, -1.12, 0.92, X_END, 1.12, 3.45, DARK(), skip_bottom=False)
    b.done()
    done(name)


def bogie(gauge):
    """a bogie on its centre: two wheelsets 2.3 m apart (the end bogies' 2.1 m and the joint's 2.6 m), frame, springs"""
    begin()
    b = A.Builder(f"bogie-{gauge}")
    dark, steel = DARK(), A.op("metal", "#6c7074", rough=0.4, metal=0.8, wear=0.3)
    g = gauge / 1000 / 2
    R = 0.425
    for xa in (-1.15, 1.15):
        for sgn in (-1, 1):
            y0, y1 = sgn * (g + 0.01), sgn * (g + 0.14)
            ring = [(xa + R * math.cos(2 * math.pi * k / 12), R + R * math.sin(2 * math.pi * k / 12)) for k in range(12)]
            for k in range(12):
                (xa0, z0), (xa1, z1) = ring[k], ring[(k + 1) % 12]
                b.quad((xa0, y0, z0), (xa1, y0, z1), (xa1, y1, z1), (xa0, y1, z0), steel)
            for yy in (y0, y1):
                pts = [(x, yy, z) for x, z in ring]
                b.face(pts if (yy > 0) == (yy == y1) else pts[::-1], steel)
        b.sweep([(xa, -g, R), (xa, g, R)], [(0.07, 0.07), (-0.07, 0.07), (-0.07, -0.07), (0.07, -0.07)], dark)
    for sgn in (-1, 1):
        yc = sgn * (g + 0.24)
        b.box(-1.75, yc - 0.1, 0.36, 1.75, yc + 0.1, 0.72, dark, skip_bottom=False)
        for xa in (-1.15, 1.15):
            b.box(xa - 0.22, yc - 0.13, 0.28, xa + 0.22, yc + 0.13, 0.52, steel, skip_bottom=False)
    b.box(-0.35, -g - 0.24, 0.42, 0.35, g + 0.24, 0.7, dark, skip_bottom=False)
    b.done()
    done(f"bogie-{gauge}")


for end in ("g", "r"):
    car(f"pesa-car-{end}", end)
    car(f"pesa-car-{end}-far", end, far=True)
for gauge in (1435, 1067):
    bogie(gauge)
