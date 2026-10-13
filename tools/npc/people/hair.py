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
# how fully it covers the scalp, its grain (0 curls, 1 waves, 2 drawn back, 3 rows), the softness of its edge (m))
CROPS = {
    "shaved": (1.703, 52.0, 7.0, 1.622, 1.585, 0.030, 0.22, 0, 0.004),
    "low": (1.701, 52.0, 5.0, 1.606, 1.580, 0.014, 0.88, 0, 0.0009),
    "fade": (1.699, 51.0, 5.0, 1.630, 1.598, 0.046, 1.0, 0, 0.0009),
    "waves": (1.700, 52.0, 5.0, 1.612, 1.582, 0.022, 0.96, 1, 0.0009),
    "sleek": (1.704, 60.0, 22.0, 1.632, 1.578, 0.0, 1.0, 2, 0.0035),
    "rows": (1.703, 58.0, 18.0, 1.630, 1.578, 0.0, 1.0, 3, 0.003),
    "none": (2.0, 52.0, 7.0, 2.0, 2.0, 0.0, 0.0, 0, 0.004),
}


def hairline(th, crop) -> tuple[np.ndarray, np.ndarray]:
    """the lowest height hair grows at, round the head (th in radians from the front), and the width of its edge there"""
    hc, tt, sq, sb, nape, fade, _, _, soft = crop
    a = np.degrees(np.abs(th))
    L = hc - 0.005 * np.clip(a / tt, 0.0, 1.0) ** 2
    k = sstep(tt, tt + sq, a)
    L = L * (1 - k) + sb * k
    ear = 1.648 + 0.005 * np.sin(np.pi * np.clip((a - 82.0) / 40.0, 0.0, 1.0))
    k = sstep(79.0, 87.0, a)
    L = L * (1 - k) + ear * k
    k = sstep(112.0, 126.0, a)
    L = L * (1 - k) + (nape + 0.010 * sstep(180.0, 135.0, a)) * k
    w = np.where(a < tt + sq * 0.5, soft, np.maximum(fade, soft))
    return L, w


def crop_cover(th, y, crop):
    L, w = hairline(th, crop)
    return sstep(L - 0.25 * w, L + w, y) * crop[6]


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
        line = (1.699, 51.0, 5.0, 1.675, 1.668, 0.0, 1.0, 0, 0.001)
        def f(P):
            k = sstep(0.0, 0.014, _above(P, line))
            return smin(skull(P) - 0.004 * k, ell(P, (0, 1.728, -0.004), (0.071, 0.052, 0.088), 4.0) + (1.0 - k) * 0.03, 0.012) + _lumps(P, 0.01, 0.0025, 7) * k
        return f
    if kind == "locs":             # short locs: a lumpy cap, falling a little over the brow and the ears
        def f(P):
            k = sstep(0.0, 0.016, _above(P, line, 0.012))
            return skull(P) - 0.026 * k + _lumps(P, 0.009, 0.009, 9) * k
        return f
    if kind == "puff":             # drawn back smooth (paint) into a great round puff high on the back of the head
        return lambda P: ell(P, (0, 1.752, -0.058), (0.094, 0.082, 0.092)) + _lumps(P, 0.02, 0.009, 11)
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
SIDES = {"short": (20, 8, 5), "afro": (20, 8, 5), "hightop": (20, 8, 5), "locs": (20, 8, 5), "puff": (14, 7, 4), "bun": (10, 5, 4), "topknot": (10, 5, 4),
         "braids": (20, 8, 5), "bob": (20, 8, 5), "wrap": (20, 8, 5), "cap": (20, 8, 5)}
RINGS = {"short": (10, 4, 3), "afro": (12, 5, 3), "hightop": (10, 4, 3), "locs": (10, 4, 3), "puff": (9, 4, 3), "bun": (6, 3, 3), "topknot": (6, 3, 3),
         "braids": (14, 5, 3), "bob": (11, 4, 3), "wrap": (12, 5, 3), "cap": (9, 4, 3)}
#: hair that adds little to an outline is left to its paint at the far level
LEVELS = {"short": (0, 1), "hightop": (0, 1), "locs": (0, 1)}
# where the shape's upright axis runs (x, z) and between what heights; a ball has its own
SPAN = {"short": (0.0, 0.0, 1.57, 1.775), "afro": (0.0, -0.01, 1.57, 1.83), "hightop": (0.0, 0.0, 1.63, 1.785), "locs": (0.0, 0.0, 1.56, 1.785),
        "puff": (0.0, -0.058, 1.668, 1.838), "bun": (0.0, -0.108, 1.59, 1.674), "topknot": (0.0, -0.02, 1.727, 1.803),
        "braids": (0.0, -0.01, 1.33, 1.765), "bob": (0.0, -0.008, 1.53, 1.77), "wrap": (0.0, -0.008, 1.59, 1.815), "cap": (0.0, 0.03, 1.655, 1.775)}


def volume(kind: str, female: bool, bit: int, region: int = HAIR, opt: int = 0, levels=None) -> Tube:
    cx, cz, s0, s1 = SPAN[kind]
    levels = levels or LEVELS.get(kind, (0, 1, 2))
    ball = kind in ("puff", "bun", "topknot")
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
    """a band of beads over the head from behind one ear to behind the other, in front of a puff"""
    tilt = np.radians(-14.0)
    d = np.array([0.0, np.sin(tilt), np.cos(tilt)])                  # the band's plane leans back
    e2 = np.array([0.0, np.cos(tilt), -np.sin(tilt)])
    o = np.array([0.0, 1.655, 0.0])
    t = Tube("band", 0.014, 0.027, frame=(d, np.array([1.0, 0.0, 0.0]), e2), origin=o, step=0.001, region=GOLD, sides=(26, 10, 6), rings=(3, 2, 2),
             ends=("open", "open"), weights=w_head, hair=bit, opt=0, levels=(0, 1), nt=192)
    R = envelope([Field(lambda P: head_sdf(P, female, "skull"))], t, rho_max=0.16, step=0.004)
    bulge = np.sin(np.pi * (t.S - t.S[0]) / (t.S[-1] - t.S[0]))
    t.R = R + 0.0015 + 0.0055 * bulge[:, None]
    t.cut = lambda P, s, th: np.cos(th) > 0.22                       # over the head, down to behind the ears
    return t
