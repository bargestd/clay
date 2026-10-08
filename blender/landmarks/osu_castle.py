"""Osu Castle (Fort Christiansborg), Accra (17th century, much rebuilt).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Osu Castle (also known as Fort Christiansborg
or Christiansborg Castle) in Accra, Ghana.jpg" (the main block from the landward court), "Christiansborg Castle (also
known as Osu Castle) 2 (cropped).jpg" (the complex from afar), "Accra Christiansborg Castle (Osu Castle).jpg" (the
court arcades). Weathered whitewashed masonry; the fort's bastioned outline at about two storeys with crenellated
parapets; a taller keep with rows of arched windows under dark louvred hoods and a square corner turret with a small
dome. Outlines from OSM (blender/sites/osu-castle.json): way/557305325 (the fort) and way/557305326 (the keep).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("osu-castle")

WHITE = A.op("render", "#ece9e1", rough=0.9, wear=0.85)
WHITE_TOP = A.op("render", "#e2ded4", rough=0.9, wear=0.7)
ROOF = A.op("concrete", "#b9b4aa", rough=0.9, wear=0.6)
HOOD = A.op("metal", "#1e2022", rough=0.6, metal=0.3)
DOME = A.op("render", "#d9d4c8", rough=0.8, wear=0.6)


def arched(b, fr, s, z0, w, h):
    """Dark arched window with a sloping louvred hood: a recessed panel with a semicircular head."""
    (ox, oy), (tx, ty), (nx, ny) = fr
    r = w / 2
    pts = [(s - r, z0), (s + r, z0)]
    for k in range(9):
        a = math.pi * k / 8
        pts.append((s + r * math.cos(a), z0 + h - r + r * math.sin(a)))
    b.face([(ox + tx * u + nx * 0.03, oy + ty * u + ny * 0.03, z) for u, z in pts], HOOD)
    # the hood: a slanted plate projecting at the bottom of the arch's head
    b.quad((ox + tx * (s - r) + nx * 0.03, oy + ty * (s - r) + ny * 0.03, z0 + h - r),
           (ox + tx * (s + r) + nx * 0.03, oy + ty * (s + r) + ny * 0.03, z0 + h - r),
           (ox + tx * (s + r) + nx * 0.55, oy + ty * (s + r) + ny * 0.55, z0 + h - r - 0.9),
           (ox + tx * (s - r) + nx * 0.55, oy + ty * (s - r) + ny * 0.55, z0 + h - r - 0.9), HOOD)


def block(name, ring, top, floors, crenel=True, bay=3.4):
    b = A.Builder(name)
    ring = A.ccw(ring)
    b.prism(ring, -0.8, top, WHITE, top_mat=ROOF)
    # parapet
    b.prism(ring, top, top + 1.1, WHITE_TOP)
    for i in range(len(ring)):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        fr, l = A.frame_of(a, c)
        if l < 1.0:
            continue
        if crenel:
            n = int(l / 1.6)
            for k in range(n):
                s = (k + 0.5) * l / n
                b.obox(fr, s - 0.4, s + 0.4, -0.5, 0.0, top + 1.1, top + 1.8, WHITE_TOP)
        if l > bay + 0.1:
            nb = int(l / bay)
            for fl in range(floors):
                z0 = 1.2 + fl * 3.6
                if z0 + 2.4 > top - 0.4:
                    break
                for k in range(nb):
                    arched(b, fr, (k + 0.5) * l / nb, z0, 1.1, 2.2)
    b.done()


fort = A.outline(S, "w557305325")
keep = A.outline(S, "w557305326")
block("fort", fort, 8.5, 1, bay=7.5)   # the bastion walls are mostly blank
block("keep", keep, 18.0, 5, crenel=False)
# the square corner turret with its small dome on the keep's seaward corner (the corner farthest from the fort centre)
fx = sum(p[0] for p in fort) / len(fort)
fy = sum(p[1] for p in fort) / len(fort)
kc = max(A.ccw(keep), key=lambda p: (p[0] - fx) ** 2 + (p[1] - fy) ** 2)
kx = sum(p[0] for p in keep) / len(keep)
ky = sum(p[1] for p in keep) / len(keep)
tx, ty = kx + (kc[0] - kx) * 0.72, ky + (kc[1] - ky) * 0.72
t = A.Builder("turret")
t.box(tx - 2.6, ty - 2.6, 18.0, tx + 2.6, ty + 2.6, 23.0, WHITE)
t.box(tx - 2.9, ty - 2.9, 23.0, tx + 2.9, ty + 2.9, 23.5, WHITE_TOP)
t.lathe(tx, ty, [(2.2, 23.5, DOME), (2.0, 24.4, DOME), (1.4, 25.2, DOME), (0.6, 25.7, DOME), (0.0, 25.9, DOME)], seg=16)
for a in range(4):
    ang = a * math.pi / 2
    fr = ((tx + math.cos(ang) * 2.6 - math.sin(ang) * 0.6, ty + math.sin(ang) * 2.6 + math.cos(ang) * 0.6), (math.sin(ang), -math.cos(ang)), (math.cos(ang), math.sin(ang)))
    arched(t, fr, 0.6, 19.6, 0.9, 1.8)
t.done()
A.export("osu-castle")
