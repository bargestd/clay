"""Posters, flyers and banners pasted on a wall, as Accra's walls have them under its bridges (the East Legon underpass,
the Alajo bridge): mostly pale flyers with a coloured head band, a picture and lines of print, some printed all over in a
strong colour, banners white with a band and a picture, the pale remains of torn ones. Taken out of
blender/landmarks/cut_underpass.py unchanged (it still has its own copy).

    import posters as PO
    PMATS = PO.materials(A)          # four lists of materials: pale, strong, mid, ink
    PO.poster(builder, rng, [lower left, lower right, upper right, upper left], a point on the wall's inside, PMATS)
"""
import math

import cutting as C

POSTERS = (["#f1eee6", "#e8e3d5", "#f6f3ec", "#dcd9d0", "#ece4c8"],                       # pale: flyers' paper
           ["#c8261f", "#1d7f45", "#efc21b", "#27499a", "#5f2a80", "#161616", "#e57420", "#0e6874", "#9a1b2b", "#d84f86"],
           ["#7d6450", "#4f6a8a", "#a0815f", "#3e4a3a", "#8c5a46", "#6e7f96"],             # mid: photographs
           ["#1a1a1a", "#2b3f8c", "#a81e1e"])                                             # ink: lines of print


def materials(A):
    """the poster colours as materials (A: the accra module)"""
    return tuple([A.op("render", c, rough=0.75, wear=0.15) for c in g] for g in POSTERS)


def poster(b, rng, pts4, inside, mats, kind=None):
    """a poster, flyer or banner: four corners (lower left, lower right, upper right, upper left) on a wall face, set
    off it. As the walls have them: mostly pale flyers (a coloured head band, a picture, lines of print), some printed
    all over in a strong colour, banners white with a band and a picture. `mats`: (pale, strong, mid, ink). `kind`:
    "flyer", "print", "torn" or "banner" chosen by the caller (a torn remnant under fresh ones, a campaign's copies alike);
    None draws it from `rng` as before."""
    pale, strong, mid, ink = mats
    p0, p1, p2, p3 = pts4
    L = lambda a, c, k: tuple(a[i] + (c[i] - a[i]) * k for i in range(3))
    off = [(inside[i] - (p0[i] + p2[i]) / 2) for i in range(3)]
    n = math.sqrt(sum(o * o for o in off)) or 1.0
    lift = lambda p, k: tuple(p[i] - off[i] / n * 0.003 * k for i in range(3))

    def rect(u0, v0, u1, v1, m, k=1):
        """the part of the poster from u0 to u1 across and v0 to v1 up (0..1), k layers proud"""
        a, c = L(p0, p1, u0), L(p0, p1, u1)
        d, e = L(p3, p2, u0), L(p3, p2, u1)
        C.out(b, [lift(L(a, d, v0), k), lift(L(c, e, v0), k), lift(L(c, e, v1), k), lift(L(a, d, v1), k)], m, inside)

    wide = math.dist(p0, p1) > 1.5
    if kind is None:
        kind = "banner" if wide else rng.choices(("flyer", "print", "torn"), (0.55, 0.38, 0.07))[0]
    if kind == "torn":                               # the pale remains of one torn off
        rect(0, 0, 1, rng.uniform(0.3, 0.7), rng.choice(pale), 0)
        return
    body = rng.choice(pale) if kind != "print" else rng.choice(strong)
    rect(0, 0, 1, 1, body, 0)
    if kind == "banner":
        band = rng.choice(strong)
        if rng.random() < 0.5:
            rect(0, 0, 1, 0.22, band)
        else:
            rect(0, 0.78, 1, 1, band)
        rect(0.04, 0.28, 0.38, 0.74, rng.choice(mid))              # the picture: people, a building
        for k in range(3):
            v = 0.62 - k * 0.12
            rect(0.45, v, rng.uniform(0.75, 0.95), v + 0.06, rng.choice(ink) if k else band)
        return
    head = rng.choice(strong) if kind == "flyer" else rng.choice(pale)
    hb = rng.uniform(0.14, 0.26)
    rect(0, 1 - hb, 1, 1, head)
    if rng.random() < 0.75:                          # the picture
        rect(rng.uniform(0.08, 0.2), rng.uniform(0.32, 0.42), rng.uniform(0.8, 0.92), 1 - hb - 0.04, rng.choice(mid))
    for k in range(rng.randint(1, 3)):               # lines of print under it
        v = 0.08 + k * 0.08
        rect(0.1, v, rng.uniform(0.55, 0.9), v + 0.045, rng.choice(ink) if kind == "flyer" else rng.choice(pale))
