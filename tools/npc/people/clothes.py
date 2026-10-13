"""Clothes, fitted: a garment is laid over the body parts it covers. Seen from its own axis it lies on the outermost
of them, eased off by what the cut allows (a fitted bodice a few millimetres, a loose shirt a few centimetres); it
spans hollows as cloth under its own tension does (between the shoulder blades, across the bust, between the legs of
a skirt), and below whatever holds it out it hangs, plumb or tapering in by its cut. Openings have the cloth's
thickness turned in. Skin a garment covers is not made (cover(), used by build.py)."""
from __future__ import annotations

import numpy as np

from . import body as B_
from .body import J_HIP, J_KNEE, w_arm, w_leg, w_torso
from .rig import ACC, B, BOTTOM, DARK, NB, TOP, WHITE, side, smooth
from .tube import Above, Mirrored, Tube, envelope, hang, hull, smooth_grid


def w_skirt(P, s=None, th=None) -> np.ndarray:
    """a skirt goes with the hips at its top and with both thighs (then the shins) below, shared across the middle so
    the cloth between the legs follows both"""
    x, y = P[:, 0], P[:, 1]
    w = w_torso(P)
    t = smooth(0.96, 0.74, y)
    w *= (1 - t)[:, None]
    left = smooth(-0.07, 0.07, x)
    k = smooth(J_KNEE + 0.06, J_KNEE - 0.06, y)
    for name, share in (("L", left), ("R", 1 - left)):
        w[:, B["thigh" + name]] += t * share * (1 - k)
        w[:, B["shin" + name]] += t * share * k
    return w


def lay(name: str, parts, s0: float, s1: float, *, region: int, ease, axis=(0.0, 0.0), hull_k=0.0, hang_below: float | None = None, taper: float = 0.0,
        hang_up: bool = False, flare: float = 0.0, soft=(0.012, 0.12), step: float = 0.004, floor: float = 0.0, **kw) -> Tube:
    """`ease(s, th)`: metres off the body. `axis`: a point (x, z), or a tube whose centre line the garment follows.
    `hang_below`: from that height down the cloth falls rather than follows; `taper`: how fast it may come in (m/m)."""
    t = Tube(name, s0, s1, step=step, region=region, **kw)
    if isinstance(axis, Tube):
        t.C = axis.c(np.clip(t.S, axis.S[0], axis.S[-1]))
    else:
        t.C[:] = axis
    R = envelope(parts, t, rho_max=0.42, step=0.006)
    R = np.maximum(R, floor)
    if hull_k > 0:
        R = hull(R, hull_k)
    R = R + ease(t.S[:, None], t.TH[None, :])
    if hang_below is not None:
        if hang_up:
            k = t.S > hang_below
            R[k] = hang(R[k], step, taper, down=False)
        else:
            k = t.S < hang_below
            R[k] = hang(R[k], step, taper, down=True)
            R[k] += flare * (hang_below - t.S[k])[:, None]
    t.R = smooth_grid(R, soft[0], soft[1], step)
    return t


def ramp(s, s_lo, v_lo, s_hi, v_hi):
    return v_lo + (v_hi - v_lo) * smooth(s_lo, s_hi, s)


def outfit(kind: str, b: dict[str, Tube], female: bool) -> list[tuple[Tube, bool]]:
    """a variant's garments: (tube, mirrored too). `b`: the body's tubes."""
    arm, leg, torso = b["arm"], b["leg"], b["torso"]
    legs = [leg, Mirrored(leg)]
    # a garment's shoulder runs out over the top of the arm in one piece; its sleeve comes from under that
    YOKE = 1.34
    caps = [Above(arm, YOKE), Above(Mirrored(arm), YOKE)]
    out: list[tuple[Tube, bool]] = []

    def top(hem: float, ease_chest: float, ease_hem: float, *, taper: float, hull_k: float = 0.7, collar: float = 1.47, region: int = TOP, name: str = "top", peplum: float = 0.0):
        under = [g for g, _ in out if g.name in ("seat", "skirt")]      # worn out over these (made first)
        under += [h for g, _ in out if g.name == "trouser" for h in (g, Mirrored(g))]
        t = lay(name, [torso] + under + caps, hem, collar, region=region, ease=lambda s, th: ramp(s, 1.0, ease_hem, 1.3, ease_chest) + 0.0 * th, hull_k=hull_k,
                hang_below=1.24 if female else 1.2, taper=taper, flare=peplum, sides=(22, 10, 6), rings=(17, 7, 4), keys=((1.09, 1.25, YOKE - 0.012, YOKE + 0.02, 1.40, 1.432), (1.09, YOKE - 0.012, 1.40), (1.40,)),
                ends=("rim", "rim"), weights=w_torso)
        out.append((t, False))

    def sleeve(hem: float, ease_top: float, ease_hem: float, *, region: int = TOP, long: bool = False):
        rings = (11, 5, 3) if long else (6, 3, 2)
        keys = ((B_.J_ELBOW + 0.035, B_.J_ELBOW, B_.J_ELBOW - 0.035, 1.30), (B_.J_ELBOW, 1.30), (B_.J_ELBOW,)) if long else ((1.30,), (), ())
        # the sleeve's head goes up under the garment's shoulder, close to the arm there (laid over the shoulder's edge
        # instead, as a sleeve is sewn on, it read as a band round the arm)
        ease = lambda s, th: ramp(s, hem, ease_hem, max(1.30, hem + 0.03), ease_top) * (1.0 - 0.75 * smooth(YOKE - 0.035, YOKE + 0.01, s)) + 0.0 * th
        t = lay("sleeve", [arm], hem, YOKE + 0.045, region=region, axis=arm, ease=ease, hang_below=1.28 if not long else None, taper=1.2, sides=(12, 6, 4), rings=rings,
                keys=keys, ends=("rim", "open"), weights=w_arm, soft=(0.006, 0.12))
        t.levels = (0, 1)
        out.append((t, True))

    def trousers(hem: float, ease_thigh: float, ease_hem: float, *, taper: float, waist: float = 1.03, region: int = BOTTOM):
        seat = lay("seat", [torso] + legs, 0.80, waist, region=region, ease=lambda s, th: 0.012 + 0.0 * s * th, hull_k=0.85, sides=(20, 10, 6), rings=(7, 3, 2),
                   ends=("pole", "rim"), weights=w_torso, soft=(0.01, 0.1))
        seat.dome(0, 0.055)
        out.append((seat, False))
        long_ = hem < J_KNEE - 0.1
        t = lay("trouser", [leg], hem, 0.955, region=region, axis=leg, ease=lambda s, th: ramp(s, hem, ease_hem, 0.8, ease_thigh) + 0.0 * th,
                hang_below=0.80, taper=taper, sides=(14, 7, 4), rings=(15, 6, 3) if long_ else (7, 3, 2),
                keys=((J_KNEE + 0.045, J_KNEE, J_KNEE - 0.045, 0.87), (J_KNEE, 0.87), (J_KNEE,)) if long_ else ((0.87,), (), ()), ends=("rim", "pole"), weights=w_leg, soft=(0.01, 0.1))
        t.dome(1, 0.06)
        t.levels = (0, 1)
        out.append((t, True))

    def skirt(hem: float, waist: float, ease_hip: float, *, taper: float, flare: float, region: int, name: str = "skirt"):
        t = lay(name, [torso] + legs, hem, waist, region=region, ease=lambda s, th: ease_hip + 0.0 * s * th, hull_k=1.0, hang_below=0.90, taper=taper, flare=flare,
                sides=(20, 10, 6), rings=(11, 5, 3), keys=((0.90, J_KNEE), (0.90,), ()), ends=("rim", "rim"), weights=w_skirt, soft=(0.012, 0.14), floor=0.05)
        out.append((t, False))

    if kind == "tee":              # a T-shirt and trousers
        trousers(0.095, 0.016, 0.03, taper=0.18)
        top(0.855, 0.014, 0.022, taper=0.22)
        sleeve(1.215, 0.012, 0.02)
    elif kind == "shirt":          # a loose short-sleeved shirt worn out, and trousers
        trousers(0.095, 0.018, 0.034, taper=0.12)
        top(0.83, 0.02, 0.026, taper=0.1, collar=1.472)
        sleeve(1.17, 0.016, 0.03)
    elif kind == "shorts":         # a jersey and shorts to the knee
        trousers(0.50, 0.024, 0.03, taper=0.05)
        top(0.85, 0.016, 0.024, taper=0.15)
        sleeve(1.20, 0.014, 0.026)
    elif kind == "office":         # a long-sleeved shirt tucked in, belt, trousers
        top(1.0, 0.012, 0.006, taper=0.6, collar=1.472)
        sleeve(0.885, 0.012, 0.012, long=True)
        trousers(0.095, 0.016, 0.03, taper=0.18, waist=1.035)
        belt = lay("belt", [torso], 1.012, 1.045, region=DARK, ease=lambda s, th: 0.017 + 0.0 * s * th, hull_k=0.85, sides=(20, 10, 6), rings=(2, 2, 2), ends=("rim", "rim"),
                   weights=w_torso, levels=(0, 1))
        out.append((belt, False))
    elif kind == "dress":          # a dress to the knee: fitted above the waist, falling full from the hip
        t = lay("dress", [torso] + legs + caps, 0.50, 1.464, region=TOP, ease=lambda s, th: ramp(s, 0.95, 0.016, 1.12, 0.006) + 0.0 * th, hull_k=0.9, hang_below=0.90, taper=0.0,
                flare=0.16, sides=(22, 10, 6), rings=(22, 9, 5), keys=((0.90, 1.10, 1.27, YOKE - 0.012, YOKE + 0.02, 1.40, 1.432, J_KNEE + 0.1), (0.90, 1.10, YOKE - 0.012, 1.40), (1.10, 1.40)), ends=("rim", "rim"),
                weights=w_skirt, soft=(0.012, 0.13), floor=0.05)
        out.append((t, False))
        sleeve(1.30, 0.010, 0.016)
    elif kind == "kaba":           # kaba and slit: a fitted top flaring over the hip, a long straight skirt to the ankle
        skirt(0.115, 1.0, 0.012, taper=0.16, flare=0.0, region=BOTTOM)
        top(0.915, 0.007, 0.012, taper=0.0, hull_k=0.9, peplum=0.13, collar=1.464)
        sleeve(1.27, 0.012, 0.03)
    elif kind == "casual":         # a fitted top and slim jeans
        trousers(0.10, 0.009, 0.014, taper=0.6)
        top(0.90, 0.007, 0.010, taper=0.5, hull_k=0.8, collar=1.458)
        sleeve(1.25, 0.008, 0.012)
    elif kind == "skirt":          # a blouse tucked into a skirt to the knee
        top(0.98, 0.014, 0.004, taper=0.5, hull_k=0.8, collar=1.462)
        sleeve(1.22, 0.014, 0.03)
        skirt(0.47, 1.03, 0.012, taper=0.0, flare=0.11, region=BOTTOM)
    else:
        raise ValueError(kind)
    return out


def cover(garments: list[tuple[Tube, bool]]):
    """a test for the body's cells: is this point of skin under cloth, and far enough from an opening not to be seen"""
    solids = []
    for t, both in garments:
        trim = (0.035 if t.ends[0] == "rim" else 0.0, 0.035 if t.ends[1] == "rim" else 0.0)
        solids.append((t, trim))
        if both:
            solids.append((Mirrored(t), trim))

    def covered(P):
        v = np.zeros(P.shape[:-1], bool)
        for t, trim in solids:
            v |= t.inside(P, -0.003, trim) < 0
        return v

    return covered
