"""Hair. Two kinds, and a style is one or both:

- cropped hair is paint on the head itself: a hairline (straight across the brow and squared at the temples as a
  barber lines it up, or soft and rounded where it is combed back), a fade up from the ear and the nape, and a grain
  (tight curls, waves round the crown, strands drawn back, rows of plaits). The shader draws it from the numbers in
  CROPS (src/npc/materials.ts reads them from people.json), so it costs no triangles at any level of detail;
- hair that stands off the head (an afro, a puff, plaits, a head tie) is a shape of its own round the head.

A style is a bit in a vertex's hair mask; a person has one style (wasm/accra-sim ped.rs gives it)."""
from __future__ import annotations

import numpy as np

from .body import w_head
from .head import cone, ell, head_sdf, smax, smin, sph
from .rig import GOLD, HAIR, O_BAND, O_CAP, O_JEWEL, TOP, ACC
from .tube import Field, Tube, envelope
from .faces import noise, sstep

# ---- cropped hair: (hairline's height at the middle of the brow, the temple's corner in degrees, how square that
# corner is (degrees over which the line falls), the sideburn's foot, the nape, how high the fade runs (m; 0 = none),
# how fully it covers the scalp, its grain (0 curls, 1 waves, 2 drawn back, 3 rows), the softness of its edge (m),
# and, where a barber has squared the temple, how far from the middle of the brow that edge runs straight down (m; 0:
# the temple is the corner's angle alone))
CROPS = {
    "shaved": (1.714, 52.0, 7.0, 1.622, 1.585, 0.030, 0.22, 0, 0.004, 0.0),
    "low": (1.713, 52.0, 5.0, 1.606, 1.580, 0.014, 0.88, 0, 0.0009, 0.0),
    "fade": (1.716, 74.0, 6.0, 1.634, 1.598, 0.046, 1.0, 0, 0.0012, 0.0700),
    "waves": (1.713, 52.0, 5.0, 1.612, 1.582, 0.022, 0.96, 1, 0.0009, 0.0),
    "sleek": (1.713, 60.0, 22.0, 1.632, 1.578, 0.0, 1.0, 2, 0.0035, 0.0),
    "rows": (1.712, 58.0, 18.0, 1.630, 1.578, 0.0, 1.0, 3, 0.003, 0.0),
    "none": (2.0, 52.0, 7.0, 2.0, 2.0, 0.0, 0.0, 0, 0.004, 0.0),
}


def hairline(th, crop) -> tuple[np.ndarray, np.ndarray]:
    """the lowest height hair grows at, round the head (th in radians from the front), and the width of its edge there"""
    hc, tt, sq, sb, nape, fade, _, _, soft = crop[:9]
    a = np.degrees(np.abs(th))
    L = hc + 0.0 * a                                           # straight across the brow
    k = sstep(tt, tt + sq, a)
    L = L * (1 - k) + sb * k
    ear = 1.648 + 0.005 * np.sin(np.pi * np.clip((a - 82.0) / 40.0, 0.0, 1.0))
    k = sstep(79.0, 87.0, a)
    L = L * (1 - k) + ear * k
    k = sstep(112.0, 126.0, a)
    L = L * (1 - k) + (nape + 0.010 * sstep(180.0, 135.0, a)) * k
    w = np.where(a < tt + sq * 0.5, soft, np.maximum(fade, soft))
    return L, w


def crop_cover(th, y, crop, x=None, z=None):
    """how fully the crop covers the head at an angle and a height (`x`, `z`: the place itself, for a squared temple)"""
    L, w = hairline(th, crop)
    c = sstep(L - 0.25 * w, L + w, y)
    if len(crop) > 9 and crop[9] > 0 and x is not None:
        # in front of the ear, outside the temple's edge, down to the sideburn's foot (which fades)
        side = sstep(crop[9] - crop[8], crop[9] + crop[8], np.abs(x)) * sstep(crop[3] - 0.25 * crop[5], crop[3] + crop[5], y) * (z > -0.012)
        c = np.maximum(c, side)
    return c * crop[6]


# ---- hair that stands off the head
def _above(P, crop, drop: float = 0.0):
    """how far above the style's hairline a point is (m), by its angle round the head"""
    L, _ = hairline(np.arctan2(P[..., 0], P[..., 2]), crop)
    return P[..., 1] - (L - drop)


def _lumps(P, size: float, amount: float, seed: int):
    k = 1.0 / size
    return amount * (noise(P[..., 0] * k + P[..., 1] * k * 0.7, P[..., 2] * k - P[..., 1] * k * 0.5, seed) - 0.5)


def solid(kind: str, female: bool):
    """The hair's own solid. A shape that lies on the head is the skull grown by a depth that runs out to nothing at
    its hairline, so its edge is where it meets the head and needs no cut."""
    skull = lambda P: head_sdf(P, female, "skull")
    line = CROPS["sleek" if female else "low"]
    deg = lambda P: np.degrees(np.abs(np.arctan2(P[..., 0], P[..., 2])))
    if kind == "short":            # close natural hair, two fingers deep
        return lambda P: skull(P) - 0.02 * sstep(0.0, 0.02, _above(P, line)) + _lumps(P, 0.012, 0.004, 3) * sstep(0.0, 0.02, _above(P, line))
    if kind == "afro":             # a full round afro
        def f(P):
            k = sstep(0.0, 0.045, _above(P, line, 0.004)) ** 0.75
            return skull(P) - (0.058 + 0.012 * sstep(1.62, 1.74, P[..., 1])) * k + _lumps(P, 0.02, 0.009, 5) * k
        return f
    if kind == "hightop":          # flat on top, the sides faded (paint)
        line = (1.713, 51.0, 5.0, 1.675, 1.668, 0.0, 1.0, 0, 0.001, 0.0)
        def f(P):
            k = sstep(0.0, 0.014, _above(P, line))
            return smin(skull(P) - 0.004 * k, ell(P, (0, 1.728, -0.004), (0.071, 0.052, 0.088), 4.0) + (1.0 - k) * 0.03, 0.012) + _lumps(P, 0.01, 0.0025, 7) * k
        return f
    if kind == "locs":             # short locs: a lumpy cap, falling a little over the brow and the ears
        def f(P):
            k = sstep(0.0, 0.016, _above(P, line, 0.012))
            return skull(P) - 0.026 * k + _lumps(P, 0.009, 0.009, 9) * k
        return f
    if kind == "bun":              # a neat bun low on the back of the head
        return lambda P: ell(P, (0, 1.632, -0.108), (0.043, 0.04, 0.036)) + _lumps(P, 0.012, 0.003, 13)
    if kind == "topknot":
        return lambda P: ell(P, (0, 1.765, -0.02), (0.045, 0.036, 0.045)) + _lumps(P, 0.012, 0.004, 15)
    if kind in ("braids", "bob"):  # hair hanging: plaits to the shoulder blades, or a bob to the jaw
        foot = 1.335 if kind == "braids" else 1.535
        def f(P):
            a = deg(P)
            cap = skull(P) - (0.013 if kind == "braids" else 0.016) * sstep(0.0, 0.012, _above(P, line))
            # the fall: behind the face, round the back and the sides, down to its foot
            hang = ell(P, (0, 1.60, -0.022), (0.098 if kind == "braids" else 0.094, 0.30, 0.088 if kind == "braids" else 0.082), 2.4)
            hang = smax(hang, foot - P[..., 1], 0.006)
            hang = smax(hang, (np.radians(60.0) - np.radians(a)) * 0.08, 0.012)         # not over the face
            hang = smax(hang, P[..., 1] - 1.70, 0.02)
            return smin(cap, hang, 0.012)
        return f
    if kind == "wrap":             # a head tie: cloth wound round the head, covering the hair, a fold standing on top
        def f(P):
            a = deg(P)
            h = P[..., 1] - (1.684 - 0.05 * sstep(40.0, 100.0, a) - 0.028 * sstep(100.0, 180.0, a))
            k = sstep(0.0, 0.006, h)
            d = skull(P) - 0.012 * k
            d = smin(d, ell(P, (0.006, 1.752, -0.02), (0.086, 0.05, 0.094)) + (1.0 - k) * 0.04, 0.02)
            d = smin(d, ell(P, (0.03, 1.775, 0.035), (0.05, 0.034, 0.034)) + (1.0 - k) * 0.04, 0.016)   # the knot, to one side at the front
            return d + 0.003 * np.sin(P[..., 1] * 260.0 + P[..., 0] * 90.0) * k
        return f
    if kind == "cap":              # a peaked cap
        def f(P):
            h = P[..., 1] - (1.690 - 0.03 * sstep(60.0, 180.0, deg(P)))
            d = skull(P) - 0.009 * sstep(0.0, 0.004, h)
            return smin(d, ell(P, (0, 1.693, 0.118), (0.066, 0.006, 0.062), 2.6), 0.004)
        return f
    raise ValueError(kind)


# a style's parts: (kind, region). Levels 1 and 2 use far fewer triangles; see `levels`
SIDES = {"short": (20, 8, 5), "afro": (20, 8, 5), "hightop": (20, 8, 5), "locs": (20, 8, 5), "bun": (10, 5, 4), "topknot": (10, 5, 4),
         "braids": (20, 8, 5), "bob": (20, 8, 5), "wrap": (20, 8, 5), "cap": (20, 8, 5)}
RINGS = {"short": (10, 4, 3), "afro": (12, 5, 3), "hightop": (10, 4, 3), "locs": (10, 4, 3), "bun": (6, 3, 3), "topknot": (6, 3, 3),
         "braids": (14, 5, 3), "bob": (11, 4, 3), "wrap": (12, 5, 3), "cap": (9, 4, 3)}
#: hair that adds little to an outline is left to its paint at the far level
LEVELS = {"short": (0, 1), "hightop": (0, 1), "locs": (0, 1)}
# where the shape's upright axis runs (x, z) and between what heights; a ball has its own
SPAN = {"short": (0.0, 0.0, 1.57, 1.775), "afro": (0.0, -0.01, 1.57, 1.83), "hightop": (0.0, 0.0, 1.63, 1.785), "locs": (0.0, 0.0, 1.56, 1.785),
        "bun": (0.0, -0.108, 1.59, 1.674), "topknot": (0.0, -0.02, 1.727, 1.803),
        "braids": (0.0, -0.01, 1.33, 1.765), "bob": (0.0, -0.008, 1.53, 1.77), "wrap": (0.0, -0.008, 1.59, 1.815), "cap": (0.0, 0.03, 1.655, 1.775)}


def volume(kind: str, female: bool, bit: int, region: int = HAIR, opt: int = 0, levels=None) -> Tube:
    cx, cz, s0, s1 = SPAN[kind]
    levels = levels or LEVELS.get(kind, (0, 1, 2))
    ball = kind in ("bun", "topknot")
    t = Tube("hair_" + kind, s0, s1, step=0.004, region=region, sides=SIDES[kind], rings=RINGS[kind], ends=("pole" if ball else "open", "pole"),
             weights=w_head, hair=bit, opt=opt, levels=levels, nt=192)
    t.C[:] = (cx, cz)
    f = solid(kind, female)
    R = envelope([Field(f)], t, rho_max=0.19, step=0.004)
    if ball:
        t.R = R
        return t.trim()
    # where there is no hair the surface lies just inside the head (below the skull: inside the neck); a cell is there
    # only if a corner of it stands clear
    head_r = envelope([Field(lambda P: head_sdf(P, female, "skull"))], t, rho_max=0.19, step=0.004)
    body_r = head_r
    shows = R > body_r + 0.0012
    t.R = np.where(shows, R, np.maximum(body_r - 0.004, 0.0))

    def show(P, s, th):
        i = np.clip(np.searchsorted(t.S, s), 0, len(t.S) - 1)
        j = np.round((th % (2 * np.pi)) / (2 * np.pi / t.nt)).astype(np.int64) % t.nt
        return shows[i, j]

    t.show = show
    return t.trim()


def puff(female: bool, bit: int) -> list[Tube]:
    """The hair gathered back into one great round mass (Kobina's reference): it rises from the band that runs from
    the brow's hairline to the top of each ear, stands out past the ears, is fullest behind the head and comes down to
    the nape, with the ears clear in front of it.
    Two pieces, each a rounded solid cut by planes and meshed about an axis inside it, so every cut is a clean face
    (cut cell by cell out of one shape, its edge at the temple was a staircase): the crown, whose rings lie in the
    band's own plane, and the fall behind the ears."""
    n = np.array([0.0, -0.6, 0.8])                                   # across the band's plane, forward and down
    e2 = np.array([0.0, 0.8, 0.6])
    # the mass: an egg leaning forward (its top is over the brow, its foot at the nape), narrower towards its foot.
    # Measured off the two reference pictures with the model laid over them (front: 230 mm wide, its top 80 mm above
    # the hairline; side: 250 mm from its front to its back)
    tilt = np.radians(28.0)
    u, v = np.array([0.0, np.cos(tilt), np.sin(tilt)]), np.array([0.0, -np.sin(tilt), np.cos(tilt)])
    c = np.array([0.0, 1.672, -0.025])

    def mass(P):
        q = P - c
        x = q[..., 0] / ((1.0 - 0.22 * sstep(1.665, 1.56, P[..., 1])) * (1.0 - 0.16 * sstep(1.735, 1.80, P[..., 1])))
        k = (np.abs(x / 0.118) ** 2.3 + np.abs((q @ u) / 0.135) ** 2.3 + np.abs((q @ v) / 0.105) ** 2.3) ** (1.0 / 2.3)
        return (k - 1.0) * 0.105 + _lumps(P, 0.045, 0.004, 11)

    plane = lambda P: (P - np.array([0.0, 1.655, 0.0])) @ n - 0.036
    crown = Tube("hair_puff", 0.0, 0.20, frame=(-n, np.array([1.0, 0.0, 0.0]), e2), origin=np.array([0.0, 1.655, 0.0]) + 0.036 * n + 0.035 * e2, step=0.004, region=HAIR,
                 sides=(28, 12, 6), rings=(11, 6, 4), keys=((0.004,), (0.004,), (0.03,)), ends=("pole", "pole"), weights=w_head, hair=bit, nt=192)
    crown.R = envelope([Field(lambda P: smax(smax(mass(P), plane(P), 0.035), 1.642 - P[..., 1], 0.012))], crown, rho_max=0.22, step=0.004)
    crown.trim()
    # (it runs up inside the crown: where the two met edge to edge, their rounded edges made a groove round the hair)
    back = Tube("hair_puffback", 1.542, 1.702, step=0.004, region=HAIR, sides=(22, 10, 6), rings=(8, 5, 4), keys=((1.697,), (1.697,), (1.66,)), ends=("pole", "pole"), weights=w_head,
                hair=bit, nt=192)
    back.C[:] = (0.0, -0.075)
    back.R = envelope([Field(lambda P: smax(smax(mass(P), P[..., 2] + 0.030, 0.012), P[..., 1] - 1.700, 0.006))], back, rho_max=0.2, step=0.004)
    back.trim()
    return [crown, back]


def rimmed(kind: str, female: bool, bit: int, region: int, opt: int = 0) -> Tube:
    """A cap, or a head tie: something put on, whose edge is a line of its own round the head. Its rings lie in the
    plane of that edge (higher on the brow than at the nape), so the edge is one clean ring with the cloth's thickness
    turned in under it, not the ragged line of two coarse surfaces crossing."""
    front, back, thick, top = (1.694, 1.664, 0.016, 0.11) if kind == "cap" else (1.688, 1.612, 0.016, 0.20)
    slope = (front - back) / 0.19
    y0 = front - slope * 0.092
    d = np.array([0.0, 1.0, -slope]) / np.hypot(1.0, slope)
    e2 = np.array([0.0, slope, 1.0]) / np.hypot(1.0, slope)
    skull = lambda P: head_sdf(P, female, "skull")
    if kind == "cap":
        visor = (0.0, y0 + slope * 0.118 + 0.006, 0.118)
        f = lambda P: smin(skull(P) - thick, ell(P, visor, (0.066, 0.006, 0.062), 2.6), 0.004)
    else:
        def f(P):
            dd = skull(P) - thick
            dd = smin(dd, ell(P, (0.006, 1.752, -0.02), (0.086, 0.05, 0.094)), 0.02)
            dd = smin(dd, ell(P, (0.03, 1.775, 0.035), (0.05, 0.034, 0.034)), 0.016)        # the knot, to one side at the front
            return dd + 0.003 * np.sin(P[..., 1] * 260.0 + P[..., 0] * 90.0)
    t = Tube("hair_" + kind, -0.004, top, frame=(d, np.array([1.0, 0.0, 0.0]), e2), origin=(0.0, y0, 0.0), step=0.003, region=region, sides=(20, 8, 5),
             rings=(10, 4, 3) if kind == "wrap" else (8, 4, 3), ends=("rim", "pole"), rim=thick + 0.002, weights=w_head, hair=bit, opt=opt, nt=192)
    t.R = envelope([Field(f)], t, rho_max=0.2, step=0.004)
    return t.trim()


def band(female: bool, bit: int) -> Tube:
    """a band of pearls along the hairline, from in front of one ear over the brow to the other (Kobina's reference):
    where a plane leaning forward through the hairline and the temples cuts the head"""
    from .rig import WHITE
    d = np.array([0.0, -0.6, 0.8])                                   # across the plane
    e2 = np.array([0.0, 0.8, 0.6])
    t = Tube("band", 0.0362, 0.0412, frame=(d, np.array([1.0, 0.0, 0.0]), e2), origin=np.array([0.0, 1.655, 0.0]), step=0.001, region=WHITE, sides=(30, 12, 6),
             rings=(3, 2, 2), ends=("open", "open"), weights=w_head, hair=bit, opt=0, levels=(0, 1), nt=192)
    R = envelope([Field(lambda P: head_sdf(P, female, "skull"))], t, rho_max=0.16, step=0.004)
    bulge = np.sin(np.pi * (t.S - t.S[0]) / (t.S[-1] - t.S[0]))
    t.R = R + 0.0034 + 0.0040 * bulge[:, None]            # (clear of the head's coarser middle level too: sunk in it, the band was dashes)
    t.cut = lambda P, s, th: P[..., 1] > 1.628                       # down to the top of the ear
    return t
