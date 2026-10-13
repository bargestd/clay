"""Hands with fingers, and what is worn on the feet.

Hands: near, a palm, four fingers a little curled and a thumb; further off, the fingers are one piece.
Feet: two sets on every person, of which the simulation shows one (optional-part bits O_OPEN and O_CLOSED): the bare
foot on a sandal's sole with a strap across it, or a closed shoe (a trainer, a leather shoe, a woman's flat, by the
variant). The far level has one plain foot, coloured as shoe or as skin by the shader."""
from __future__ import annotations

import numpy as np

from .body import w_foot, w_hand
from .rig import O_CLOSED, O_OPEN, PALM, SHOES, SKIN, SOLE
from .tube import ALONG, Tube


def _unit(v):
    v = np.asarray(v, np.float64)
    return v / np.linalg.norm(v)


def _rod(name: str, a, b, r0: float, r1: float, *, flat: float = 1.0, sides=(6, 4, 3), rings=(4, 2, 2), levels=(0,), region=SKIN, weights=w_hand, tip: float = 0.008, opt: int = 0) -> Tube:
    """a rounded rod from a to b (a finger, a strap): radius r0 to r1, `flat` its thickness against its width"""
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    d = _unit(b - a)
    e1 = _unit(np.cross(d, [0.0, 0.0, 1.0]) if abs(d[2]) < 0.9 else np.cross(d, [1.0, 0.0, 0.0]))
    e2 = np.cross(d, e1)
    L = float(np.linalg.norm(b - a))
    t = Tube(name, 0.0, L, frame=(d, e1, e2), origin=a, step=0.002, region=region, sides=sides, rings=rings, ends=("open", "pole"), weights=weights, levels=levels, opt=opt)
    t.profile([(0.0, r0 * flat, r0, r0, 0, 0, 2.0), (L, r1 * flat, r1, r1, 0, 0, 2.0)])
    t.dome(1, tip)
    return t


def hands(b: dict[str, Tube], female: bool) -> list[Tube]:
    """the left hand's parts (the right is mirrored). `b`: the body, whose one-piece hand serves the further levels"""
    k = 0.88 if female else 1.0
    hand = b["hand"]
    hand.levels = (1, 2)
    rows = [(0.880, 0.020 * k, 0.028 * k, 0.026 * k, 0.228, -0.005, 2.3), (0.848, 0.018 * k, 0.040 * k, 0.034 * k, 0.2295, 0.000, 2.6),
            (0.812, 0.016 * k, 0.043 * k, 0.037 * k, 0.230, 0.004, 3.0), (0.795, 0.013 * k, 0.040 * k, 0.034 * k, 0.230, 0.005, 3.0)]
    palm = Tube("palm", 0.795, 0.880, sides=(10, 6, 4), rings=(5, 3, 2), ends=("pole", "open"), weights=w_hand, levels=(0,),
                regions=lambda P, s, th: np.where((np.sin(th) < -0.35) & (s < 0.86), PALM, SKIN)).profile(rows).dome(0, 0.012)
    out = [palm]
    # fingers: from the knuckles, hanging, curled a little towards the palm (which faces the thigh) and forward
    for name, z, ln, r in (("index", 0.030, 0.074, 0.0085), ("middle", 0.011, 0.082, 0.0088), ("ring", -0.008, 0.076, 0.0083), ("little", -0.025, 0.060, 0.0074)):
        a = np.array([0.2305, 0.806, 0.004 + z * k])
        d = _unit([-0.26 - 0.1 * (0.03 - z) / 0.055, -1.0, 0.16 + 0.5 * z])
        out.append(_rod("finger_" + name, a, a + d * ln * k, r * k, r * k * 0.8, sides=(6, 4, 3), rings=(4, 2, 2), levels=(0,)))
    out.append(_rod("thumb", (0.2265, 0.856, 0.030 * k), (0.2135, 0.783 + 0.01 * (1 - k), 0.060 * k), 0.0115 * k, 0.0085 * k, sides=(6, 4, 3), rings=(4, 2, 2), levels=(0, 1)))
    return out


def feet(b: dict[str, Tube], female: bool, closed: str) -> list[Tube]:
    """the left foot's parts. `closed`: trainer, leather or flat"""
    k = 0.92 if female else 1.0
    out = []
    # ---- open: the bare foot lifted by a sole's thickness, the strap of a slide across it, the sole
    SOLE_H = 0.012
    rows = [(-0.088 * k, 0.014, 0.020, 0.016, 0.100, 0.030, 2.2), (-0.070 * k, 0.030 * k, 0.040, 0.027, 0.100, 0.040, 2.4), (-0.040 * k, 0.034 * k, 0.052, 0.029, 0.100, 0.042, 2.6),
            (-0.010 * k, 0.036 * k, 0.045, 0.027, 0.101, 0.040, 2.8), (0.030 * k, 0.040 * k, 0.031, 0.024, 0.102, 0.037, 3.0), (0.070 * k, 0.046 * k, 0.021, 0.021, 0.1025, 0.034, 3.2),
            (0.110 * k, 0.048 * k, 0.014, 0.017, 0.1025, 0.030, 3.4), (0.142 * k, 0.043 * k, 0.011, 0.014, 0.1015, 0.027, 3.2), (0.166 * k, 0.03 * k, 0.009, 0.011, 0.099, 0.024, 2.6)]
    strap = (0.028 * k, 0.082 * k)
    foot = Tube("foot_bare", rows[0][0], rows[-1][0], frame=ALONG, sides=(12, 6, 4), rings=(11, 5, 3), keys=((strap[0], strap[1], 0.11 * k), (strap[0], strap[1]), ()),
                weights=w_foot, opt=O_OPEN, levels=(0, 1),
                regions=lambda P, s, th: np.where((s > strap[0]) & (s < strap[1]) & (np.cos(th) > -0.45), SHOES, SKIN)).profile(rows)
    foot.R += 0.003 * ((foot.S > strap[0]) & (foot.S < strap[1]))[:, None] * (np.cos(foot.TH) > -0.45)[None, :]
    foot.dome(0, 0.022).dome(1, 0.02)
    out.append(foot)
    srows = [(-0.094 * k, 0.016, SOLE_H / 2, SOLE_H / 2, 0.100, SOLE_H / 2, 4.0), (-0.07 * k, 0.034 * k, SOLE_H / 2, SOLE_H / 2, 0.100, SOLE_H / 2, 4.0),
             (0.0, 0.040 * k, SOLE_H / 2, SOLE_H / 2, 0.1015, SOLE_H / 2, 4.0), (0.09 * k, 0.052 * k, SOLE_H / 2, SOLE_H / 2, 0.1025, SOLE_H / 2, 4.0),
             (0.15 * k, 0.046 * k, SOLE_H / 2, SOLE_H / 2, 0.1015, SOLE_H / 2, 4.0), (0.174 * k, 0.03 * k, SOLE_H / 2, SOLE_H / 2, 0.099, SOLE_H / 2, 4.0)]
    sole = Tube("sandal_sole", srows[0][0], srows[-1][0], frame=ALONG, region=SOLE, sides=(8, 4, 4), rings=(5, 3, 2), weights=w_foot, opt=O_OPEN, levels=(0, 1)).profile(srows)
    sole.dome(0, 0.012, 4.0).dome(1, 0.014, 4.0)
    out.append(sole)
    # ---- closed. (z, half-width, height above its middle, below, centre x, centre y, exponent)
    if closed == "trainer":
        rows = [(-0.097 * k, 0.016, 0.03, 0.03, 0.100, 0.034, 2.6), (-0.078 * k, 0.034 * k, 0.050, 0.040, 0.100, 0.040, 3.0), (-0.045 * k, 0.039 * k, 0.068, 0.042, 0.100, 0.042, 3.0),
                (-0.012 * k, 0.041 * k, 0.062, 0.040, 0.101, 0.040, 3.0), (0.030 * k, 0.045 * k, 0.046, 0.034, 0.102, 0.034, 3.0), (0.075 * k, 0.050 * k, 0.034, 0.030, 0.1025, 0.030, 3.2),
                (0.118 * k, 0.051 * k, 0.027, 0.027, 0.1025, 0.027, 3.2), (0.152 * k, 0.045 * k, 0.022, 0.024, 0.1015, 0.024, 3.0), (0.178 * k, 0.03 * k, 0.018, 0.02, 0.0995, 0.022, 2.6)]
        band = 0.026
    elif closed == "leather":
        rows = [(-0.095 * k, 0.016, 0.028, 0.028, 0.100, 0.030, 2.6), (-0.076 * k, 0.033 * k, 0.046, 0.036, 0.100, 0.036, 3.0), (-0.045 * k, 0.037 * k, 0.062, 0.037, 0.100, 0.037, 3.0),
                (-0.012 * k, 0.039 * k, 0.056, 0.035, 0.101, 0.035, 3.0), (0.030 * k, 0.043 * k, 0.040, 0.030, 0.102, 0.030, 3.0), (0.075 * k, 0.047 * k, 0.028, 0.026, 0.1025, 0.026, 3.0),
                (0.120 * k, 0.046 * k, 0.021, 0.022, 0.1025, 0.022, 2.8), (0.160 * k, 0.038 * k, 0.016, 0.018, 0.1015, 0.018, 2.6), (0.186 * k, 0.022 * k, 0.012, 0.014, 0.1005, 0.015, 2.4)]
        band = 0.012
    else:                          # a flat: low at the sides, the top of the foot showing
        rows = [(-0.092 * k, 0.015, 0.024, 0.024, 0.100, 0.026, 2.6), (-0.074 * k, 0.032 * k, 0.044, 0.030, 0.100, 0.030, 2.8), (-0.042 * k, 0.036 * k, 0.062, 0.032, 0.100, 0.032, 2.8),
                (-0.010 * k, 0.038 * k, 0.054, 0.030, 0.101, 0.030, 2.9), (0.030 * k, 0.042 * k, 0.037, 0.026, 0.102, 0.026, 3.0), (0.072 * k, 0.047 * k, 0.026, 0.023, 0.1025, 0.023, 3.1),
                (0.112 * k, 0.048 * k, 0.019, 0.020, 0.1025, 0.020, 3.2), (0.146 * k, 0.042 * k, 0.015, 0.017, 0.1015, 0.017, 3.0), (0.172 * k, 0.026 * k, 0.012, 0.014, 0.0995, 0.015, 2.6)]
        band = 0.007

    def regions(P, s, th):
        r = np.where(P[..., 1] < band, SOLE, SHOES)
        if closed == "flat":       # the opening: over the instep, back to the ankle
            r = np.where((s > -0.03 * k) & (s < 0.085 * k) & (np.cos(th) > 0.42) & (P[..., 1] >= band), SKIN, r)
        return r

    shoe = Tube("shoe", rows[0][0], rows[-1][0], frame=ALONG, region=SHOES, sides=(12, 6, 4), rings=(11, 5, 3),
                keys=((-0.045 * k, 0.03 * k, 0.085 * k, 0.12 * k), (0.03 * k,), ()), weights=w_foot, opt=O_CLOSED, levels=(0, 1), regions=regions).profile(rows)
    shoe.dome(0, 0.02, 3.0).dome(1, 0.022, 2.5)
    out.append(shoe)
    # ---- far: one plain foot, a shoe or bare by the shader
    far = Tube("foot_far", rows[0][0], rows[-1][0], frame=ALONG, region=SHOES, sides=(4, 4, 4), rings=(4, 4, 4), weights=w_foot, levels=(2,)).profile(rows)
    far.dome(0, 0.02, 3.0).dome(1, 0.022, 2.5)
    out.append(far)
    return out
