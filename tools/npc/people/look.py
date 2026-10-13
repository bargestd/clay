"""How the people are coloured, in numpy: the rules the game's shader follows (src/npc/materials.ts), kept here in a
form the previews can run, so a model can be judged before it is in the game."""
from __future__ import annotations

import numpy as np

from . import rig

# an outfit for the previews: linear colours
DEFAULT = {
    "skin": (0.165, 0.085, 0.052), "hair": (0.012, 0.010, 0.009), "top": (0.82, 0.80, 0.74), "bottom": (0.03, 0.045, 0.09),
    "outer": (0.5, 0.2, 0.05), "acc": (0.05, 0.035, 0.02), "shoes": (0.02, 0.02, 0.022), "sole": (0.55, 0.53, 0.5),
}


def albedo(g: dict, look: dict | None = None, faces=None) -> tuple[np.ndarray, np.ndarray]:
    """`faces`: (colour sheet, form sheet, info) from faces.sheet(); the look's "face" picks the cell"""
    L = DEFAULT | (look or {})
    reg = g["reg"]
    sk = np.array(L["skin"])
    col = np.zeros(reg.shape + (3,))
    rough = np.full(reg.shape, 0.85)
    table = {
        rig.SKIN: (sk, 0.62), rig.FACE: (sk, 0.62), rig.PALM: (sk * 1.35 + 0.03, 0.6), rig.TOP: (L["top"], 0.85), rig.BOTTOM: (L["bottom"], 0.85),
        rig.SHOES: (L["shoes"], 0.5), rig.SOLE: (L["sole"], 0.7), rig.HAIR: (L["hair"], 0.5), rig.OUTER: (L["outer"], 0.8), rig.ACC: (L["acc"], 0.5),
        rig.DARK: ((0.012, 0.012, 0.012), 0.5), rig.WHITE: ((0.72, 0.72, 0.72), 0.6), rig.LIP: (sk * np.array([0.86, 0.62, 0.6]), 0.45),
        rig.EYE: ((0.6, 0.58, 0.55), 0.2), rig.GOLD: ((0.83, 0.56, 0.16), 0.3),
    }
    for r, (c, ro) in table.items():
        m = reg == r
        col[m] = c
        rough[m] = ro
    if faces is not None and "face" in L:
        # the painted face: the colour sheet (skin takes this person's own), and the form sheet, which gives the head's
        # pixels the sculpture's direction in place of the coarse mesh's (g["n"] is changed) and says how matt they are
        from . import faces as fc
        colour, form, info = faces
        m = reg == rig.FACE
        rest = g["rest"][m]
        th = np.arctan2(rest[:, 0], rest[:, 2])
        c, on = fc.sample(colour, info, L["face"], th, rest[:, 1])
        a = c[:, 3]
        ratio = sk / np.asarray(info["ref"])
        col[m] = np.where(on[:, None], c[:, :3] * (1.0 + (ratio - 1.0) * a[:, None]), sk)
        f, _ = fc.sample(form, info, L["face"], th, rest[:, 1])
        w = (fc.edge_weight(th, rest[:, 1]) * on)[:, None]
        n = g["n"][m] * (1 - w) + f[:, :3] * w
        g["n"][m] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        rough[m] = np.where(on, 0.62 * f[:, 3] * info["gloss"], 0.62)
    hc = np.array(L["hair"])
    if "crop" in L:
        # cropped hair, painted on the head: the same rule as the shader's
        from .hair import CROPS, crop_cover
        from .faces import noise
        cr = CROPS[L["crop"]]
        m = reg == rig.FACE
        rest = g["rest"][m]
        th = np.arctan2(rest[:, 0], rest[:, 2])
        cov = crop_cover(th, rest[:, 1], cr, rest[:, 0], rest[:, 2])
        grain = hair_grain(rest, th, int(cr[7]))
        if cr[7] == 3:                                            # between the rows the scalp shows
            cov = cov * (0.25 + 0.75 * np.clip(np.abs(np.sin(th * 7.0 + 0.4)) * 3.0, 0.0, 1.0))
        col[m] = col[m] * (1 - cov[:, None]) + hc * grain[:, None] * cov[:, None]
        rough[m] = rough[m] * (1 - cov) + 0.72 * cov
    m = reg == rig.HAIR
    if m.any():
        rest = g["rest"][m]
        col[m] = hc * hair_grain(rest, np.arctan2(rest[:, 0], rest[:, 2]), 0)[:, None]
        rough[m] = 0.78
    return col, rough


def hair_grain(rest: np.ndarray, th: np.ndarray, kind: int) -> np.ndarray:
    """how hair's colour varies over it: 0 tight curls, 1 waves round the crown, 2 strands drawn back, 3 plaited rows"""
    from .faces import noise
    x, y, z = rest[:, 0], rest[:, 1], rest[:, 2]
    curl = 0.65 + 0.7 * noise(x * 700.0 + y * 310.0, z * 700.0 - y * 420.0, 5) * noise(x * 260.0 - z * 90.0, y * 260.0 + z * 120.0, 6) * 2.0
    if kind == 1:
        d = np.sqrt(x * x + (z + 0.03) ** 2 + ((y - 1.745) * 1.3) ** 2)
        return curl * (0.8 + 0.35 * np.sin(d * 640.0 + 2.0 * noise(th * 6.0, y * 30.0, 8)))
    if kind == 2:
        return 0.7 + 0.6 * noise(th * 240.0 + y * 40.0, (y - 0.4 * z) * 26.0, 9)
    if kind == 3:
        return 0.75 + 0.5 * np.abs(np.sin((y - 0.5 * z) * 520.0 + np.floor(th * 7.0 / np.pi + 0.13) * 1.7))
    return curl
