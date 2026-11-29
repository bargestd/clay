"""The people of the street, built: eight of them (four men, four women), each at three levels of detail, on
spiderbench's rig. tools/npc/pack_models.py calls variants() and writes what the game loads.

A person in the game is one of these, with a face, a skin, one of its two pairs of footwear, its own colours and prints,
and a build and height of its own (the simulation's choice, wasm/accra-sim ped.rs). Its hair is the game's card hair
(src/hair): the hairstyles made here went on 19 Nov 2026; the cap stayed (a hat, optional part O_CAP)."""
from __future__ import annotations

import numpy as np

from . import ao, body, clothes, extremities, head, rig, tube
from .rig import ACC, DARK, GOLD, O_BAG, O_BAND, O_CAP, O_GLASSES, O_JEWEL, TOP
from .tube import Field, Tube, envelope

# in the simulation's order: the first two are Low's, four Medium's, six High's, all eight Ultra's.
# `closed`: the closed shoe (the other pair is always a sandal); `walk`: its usual walk clip
VARIANTS = [
    {"name": "m_tee", "female": False, "outfit": "tee", "closed": "trainer", "walk": "walk"},
    {"name": "f_dress", "female": True, "outfit": "dress", "closed": "flat", "walk": "walkF"},
    {"name": "m_shorts", "female": False, "outfit": "shorts", "closed": "trainer", "walk": "walk"},
    {"name": "f_casual", "female": True, "outfit": "casual", "closed": "trainer", "walk": "walkF"},
    {"name": "f_kaba", "female": True, "outfit": "kaba", "closed": "flat", "walk": "walkF"},
    {"name": "m_shirt", "female": False, "outfit": "shirt", "closed": "leather", "walk": "walk"},
    {"name": "f_skirt", "female": True, "outfit": "skirt", "closed": "flat", "walk": "walkF"},
    {"name": "m_office", "female": False, "outfit": "office", "closed": "leather", "walk": "walkBrisk"},
]
# the simulation's eight hairstyles a sex, by name (people.json variants' `styles`: the editor's People library lists
# them). Nothing of them is made here: the game draws them as its card hair (src/hair)
STYLES_M = ["shaved", "low", "fade", "waves", "short", "hightop", "locs", "afro"]
STYLES_F = ["puff", "bun", "short", "braids", "rows", "wrap", "afro", "laid"]


def styles(female: bool) -> list[str]:
    return STYLES_F if female else STYLES_M


def _cap(female: bool) -> Tube:
    """A peaked cap (optional part O_CAP): its edge a line of its own round the head, its rings lying in the plane of
    that edge (higher on the brow than at the nape), so the edge is one clean ring with the cloth's thickness turned in
    under it, not the ragged line of two coarse surfaces crossing"""
    front, back, thick, top = 1.694, 1.664, 0.016, 0.11
    slope = (front - back) / 0.19
    y0 = front - slope * 0.092
    d = np.array([0.0, 1.0, -slope]) / np.hypot(1.0, slope)
    e2 = np.array([0.0, slope, 1.0]) / np.hypot(1.0, slope)
    skull = lambda P: head.head_sdf(P, female, "skull")
    visor = (0.0, y0 + slope * 0.118 + 0.006, 0.118)
    f = lambda P: head.smin(skull(P) - thick, head.ell(P, visor, (0.066, 0.006, 0.062), 2.6), 0.004)
    t = Tube("cap", -0.004, top, frame=(d, np.array([1.0, 0.0, 0.0]), e2), origin=(0.0, y0, 0.0), step=0.003, region=ACC, sides=(20, 8, 5),
             rings=(8, 4, 3), ends=("rim", "pole"), rim=thick + 0.002, weights=body.w_head, hair=0, opt=O_CAP, nt=192)
    t.R = envelope([Field(f)], t, rho_max=0.2, step=0.004)
    return t.trim()


def _jewels(b: dict, female: bool) -> list[tuple[Tube, bool]]:
    """a woman's gold: a hoop in each ear, a chain at the throat"""
    out: list[tuple[Tube, bool]] = []
    if not female:
        return out
    # a long strand of pearls from each ear (Kobina's reference): fine, with a bead at its foot
    ex, _, _, eh, _ = head.shape(True)["ear"][:5]
    x, top = ex + 0.0045, head.shape(True)["ear"][1] - eh + 0.004
    rows = [(top - 0.0560, 0.0010, 0.0010, 0.0010, x, -0.006, 2.0), (top - 0.0535, 0.0030, 0.0030, 0.0030, x, -0.006, 2.0), (top - 0.0490, 0.0030, 0.0030, 0.0030, x, -0.006, 2.0),
            (top - 0.0460, 0.0014, 0.0014, 0.0014, x, -0.006, 2.0), (top, 0.0013, 0.0013, 0.0013, x, -0.006, 2.0)]
    drop = Tube("drop", top - 0.0560, top, step=0.0015, region=rig.WHITE, sides=(5, 3, 0), rings=(5, 3, 0), keys=((top - 0.0535, top - 0.0490, top - 0.0460), (top - 0.0535, top - 0.0460), ()),
                weights=body.w_head, opt=O_JEWEL, levels=(0, 1)).profile(rows)
    drop.gap = 0.0
    out.append((drop, True))
    chain = clothes.lay("chain", [b["torso"], b["neck"]], 1.466, 1.476, region=GOLD, ease=lambda s, th: 0.003 + 0.0 * s * th, sides=(14, 8, 0), rings=(2, 2, 0),
                        ends=("open", "open"), weights=body.w_neck, opt=O_JEWEL, levels=(0, 1), step=0.002, soft=(0.0, 0.05))
    out.append((chain, False))
    return out


#: a child's shape for each sex of grown model (made once)
CHILD: dict = {}


class ChildShape:
    """What moves a grown person's vertices to a child's: the head and neck to a child's own (round the head's axis,
    by the difference of the two sculptures at the same height and angle, so the painted face still lies where it
    did), the collar in with the neck, the shoulders and arms in a little, a woman's bust flat. The game applies it to
    the people it draws as children (src/npc/materials.ts, attribute aChild)."""
    def __init__(self, female: bool):
        self.female = female
        self.mesh = [head.head_tube(female), head.head_tube(female, True)]

        def skull(child: bool) -> Tube:
            t = Tube("skull", 1.40, 1.80, step=0.004, nt=192)
            t.R = tube.envelope([tube.Field(lambda P: head.head_sdf(P, female, "skull", child))], t, rho_max=0.2, step=0.004)
            return t
        self.skull = [skull(False), skull(True)]

    def delta(self, m: dict) -> np.ndarray:
        p, reg, w = m["p"], m["reg"], m["w"]
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        th = np.arctan2(x, z)
        rad = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], 1)
        d = np.zeros_like(p)

        def radial(pair, yy):
            s = np.clip(yy, pair[0].S[0], pair[0].S[-1])
            return pair[1].r(s, th) - pair[0].r(s, th)
        headed = w[:, rig.B["head"]] > 0.5
        # the head's own mesh, feature for feature; what is worn on the head, by the skull under it
        face = (reg == rig.FACE) & (y >= head.BOTTOM - 1e-6)
        d[face] = (radial(self.mesh, y) [face])[:, None] * rad[face]
        other = headed & ~face
        d[other] = (radial(self.skull, y)[other])[:, None] * rad[other]
        # the neck's foot on the torso, and the collar round it
        low = ~face & ~headed & (y > 1.40) & (np.hypot(x, z) < 0.13)
        d[low] = (radial(self.skull, np.maximum(y, 1.44))[low] * rig.smooth(1.40, 1.45, y[low]) * rig.smooth(0.13, 0.09, np.hypot(x, z)[low]))[:, None] * rad[low]
        # narrower shoulders: the arms and the shoulders' slope come in
        body_ = ~headed & ~face
        d[body_, 0] -= np.sign(x[body_]) * 0.016 * rig.smooth(0.07, 0.16, np.abs(x[body_])) * rig.smooth(0.55, 0.95, y[body_]) * rig.smooth(1.50, 1.44, y[body_])
        if self.female:
            k = 0.030 * np.exp(-((y - 1.262) / 0.062) ** 2) * (1.0 - rig.smooth(0.5, 1.15, np.abs(th))) * (z > 0) * body_
            d -= k[:, None] * rad
        return d


class Person:
    """a variant's tubes, made once and meshed at each level"""
    def __init__(self, v: dict):
        self.v = v
        f = v["female"]
        b = body.body(f)
        self.garments = clothes.outfit(v["outfit"], b, f)
        covered = clothes.cover(self.garments)
        g = {t.name: t for t, _ in self.garments}
        sleeve_hem = g["sleeve"].S[0]
        for name in ("torso", "neck", "arm", "leg"):
            b[name].cut = lambda P, s, th: ~covered(P)
        # of the torso only what stands above the neckline shows
        upper = g.get("top") or g.get("dress")
        neckline = upper.S[-1]
        b["torso"].cut = None
        b["torso"].hide = lambda P, s, th: P[..., 1] < neckline - 0.014
        b["torso"].keys = tuple(tuple(k) + ((neckline - 0.01,) if neckline - 0.01 < body.NECK_JOIN - 0.008 else ()) for k in b["torso"].keys)
        # a ring of the limb just inside each opening, and nothing of it beyond: a coarse sleeve does not hide a coarse arm
        b["arm"].cut = None
        b["arm"].hide = lambda P, s, th: P[..., 1] > sleeve_hem + 0.028
        b["arm"].keys = tuple(tuple(k) + (sleeve_hem + 0.022,) for k in b["arm"].keys)
        lower = g.get("trouser") or g.get("skirt") or g.get("dress")
        leg_top = lower.S[0] + 0.045
        b["leg"].cut = None
        b["leg"].hide = lambda P, s, th: P[..., 1] > leg_top + 0.006
        b["leg"].keys = tuple(tuple(k) + (leg_top,) for k in b["leg"].keys)
        for name in ("arm", "leg"):
            b[name].levels = (0, 1)
        if "seat" in g:
            g["seat"].levels = (0, 1)
        self.parts: list[tuple[Tube, bool]] = [(b["torso"], False), (b["neck"], False), (b["arm"], True), (b["leg"], True)]
        self.parts += [(t, True) for t in extremities.hands(b, f)] + [(b["hand"], True)]
        self.parts += [(t, True) for t in extremities.feet(b, f, v["closed"])]
        self.parts += self.garments
        self.parts.append((head.head_tube(f), False))
        self.parts.append((_cap(f), False))
        self.parts += _jewels(b, f)
        self.parts += self._far(b, g)
        if f not in CHILD:
            CHILD[f] = ChildShape(f)
        self.child = CHILD[f]

    @staticmethod
    def _far(b: dict, g: dict) -> list[tuple[Tube, bool]]:
        """the far level's limbs: an arm with its sleeve and hand as one piece, a leg with its trouser"""
        from .body import J_ELBOW, J_KNEE, J_WRIST, w_arm, w_leg
        from .rig import BOTTOM, SKIN
        out = []
        sleeve, trouser = g["sleeve"], g.get("trouser")
        hem = sleeve.S[0]
        arm = clothes.lay("far_arm", [b["arm"], b["hand"], sleeve], 0.70, 1.415, region=SKIN, axis=b["arm"], ease=lambda s, th: 0.0 * s * th, sides=(0, 0, 4), rings=(0, 0, 4),
                          keys=((), (), (J_WRIST - 0.01, max(J_ELBOW, hem))), ends=("pole", "open"), weights=w_arm, levels=(2,), soft=(0.004, 0.25),
                          regions=lambda P, s, th: np.where(s > hem, sleeve.region, SKIN))
        arm.shoulders = (False, False, False)
        out.append((arm, True))
        if "seat" in g:
            seat = clothes.lay("far_seat", [g["seat"]], 0.87, g["seat"].S[-1], region=g["seat"].region, ease=lambda s, th: 0.0 * s * th, sides=(0, 0, 6), rings=(0, 0, 2),
                               ends=("open", "open"), weights=body.w_torso, levels=(2,), soft=(0.004, 0.2))
            out.append((seat, False))
        skirt = g.get("skirt") or g.get("dress")
        top = 0.93 if trouser is not None else skirt.S[0] + 0.08
        if top < 0.3:                                                   # a skirt to the ankle: only the feet show
            return out
        cuff = trouser.S[0] if trouser is not None else 9.0
        leg = clothes.lay("far_leg", [b["leg"]] + ([trouser] if trouser is not None else []), 0.065, top, region=SKIN, axis=b["leg"], ease=lambda s, th: 0.0 * s * th,
                          sides=(0, 0, 4), rings=(0, 0, 3), keys=((), (), (min(J_KNEE, top - 0.05),)), ends=("open", "open"), weights=w_leg, levels=(2,), soft=(0.004, 0.25),
                          regions=lambda P, s, th: np.where(s > cuff, BOTTOM, SKIN))
        out.append((leg, True))
        return out

    def mesh(self, level: int, occlude: bool = True) -> dict:
        ms = []
        for t, both in self.parts:
            m = t.mesh(level)
            if m is None:
                continue
            if getattr(t, "inner", False):
                m["tri"] = m["tri"][:, [0, 2, 1]]
                m["n"] = -m["n"]
            ms.append(m)
            if both:
                ms.append(tube.mirror(m, body.SWAP))
        m = tube.join(ms)
        m["child"] = self.child.delta(m)
        if occlude:
            # what is worn on the head and feet comes and goes: each is shaded by the body and by itself only, or
            # everyone would carry the shadow of every cap and shoe
            key = m["hair"].astype(np.int64) * 256 + m["opt"]
            _, group = np.unique(key, return_inverse=True)
            group = group.reshape(-1) if key.min() == 0 else group.reshape(-1) + 1
            m["shade"] = ao.occlusion(m, group)
            # skin is shaded gently: where the neck meets the jaw and the collar two coarse surfaces cross, and a deep
            # shade there draws that crossing as a ragged line
            skin = np.isin(m["reg"], (rig.SKIN, rig.FACE, rig.PALM))
            m["shade"] = np.where(skin, 0.55 + 0.45 * m["shade"], m["shade"])
            # the head's own shadow on the foot of the neck and the collarbones (the faces' sheet shades the neck above)
            m["shade"] = np.where(np.isin(m["reg"], (rig.SKIN, rig.FACE)), m["shade"] * (1.0 - 0.6 * head.chin_shadow(m["p"], self.v["female"])), m["shade"])
        return m


def variants(levels=(0, 1, 2), occlude: bool = True, only: list[str] | None = None):
    for v in VARIANTS:
        if only and v["name"] not in only:
            continue
        p = Person(v)
        yield v, [p.mesh(k, occlude) if k in levels else None for k in range(3)]
