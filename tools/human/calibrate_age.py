"""Calibrate age: where each age in years sits among MakeHuman's four age shapes, and how tall a median person is.

    node tools/py.mjs tools/human/calibrate_age.py

MakeHuman's macro targets carry four age shapes: baby (1 year), child (11), young (25) and old (90). A person between
them is a mixture. This tool places nine anchors per sex (0, 1, 2.5, 6, 11, 15, 25, 50 and 90 years) on the path
through those shapes, then the bake (wasm/accra-human/src/morph.rs) interpolates between anchors in years:

- the path: u in [-0.5, 3]; 0 baby, 1 child, 2 young, 3 old, linear between them, and u < 0 runs past baby (baby
  weighted 1 - u, child u), for a newborn. Every macro target's age factor takes its weight from u.
- a child anchor's u is solved so the shape's heads-tall ratio (stature / head height) matches the canon below,
  scaled to MakeHuman's own adult ratio, so the growth curve is anchored to this mesh rather than to the drawing canon.
- the adult anchors are fixed: 25 years is young (u = 2), 90 is old (u = 3), and 50 is a quarter old (u = 2.25, a
  design choice: the old shape is 90 years, and a 50-year-old shows a little of it).
- stature: the bake scales the whole body about the floor to the median stature for the age and sex, and the DNA's
  height (0..1) is a z-score over +-3 standard deviations of 4.3 % of the median (about 7 cm for an adult), carried
  by MakeHuman's height targets so a tall person gets longer legs, not a bigger head.

Landmarks (fixed vertices of the universal topology, found by the rules below and shown in the picture):
  crown   the highest base vertex
  sole    the lowest base vertex (the floor)
  menton  the lowest point of the chin (menton(): below the chin's most forward point, before the throat)
Stature and head height are then linear in the target weights, so the bake can solve the height weight exactly.

Writes public/data/v1/npc/human/calibration.json (the pack's) and docs/adam/phase-2/{ages.json, ages.png}.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from hbas import read_base  # noqa: E402
from htgt import read_bundle  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
OUT = ROOT / "docs/adam/phase-2"

AGES = ("baby", "child", "young", "old")
# years, heads tall (the drawing canon's growth curve, used only as ratios to its adult 7.5), median stature in cm
# (female, male): approximate medians read from the CDC 2000 growth charts and NHANES adult tables (public domain),
# to about 1 cm; 90 years allows for the stature lost with age.
CANON = [
    (0.0, 3.9, 49.2, 50.0),
    (1.0, 4.2, 74.0, 76.0),
    (2.5, 4.8, 91.0, 92.0),
    (6.0, 5.7, 115.0, 116.0),
    (11.0, 6.6, 144.5, 143.5),
    (15.0, 7.1, 162.0, 170.0),
    (25.0, 7.5, 163.0, 176.0),
    (50.0, 7.5, 162.0, 175.0),
    (90.0, 7.4, 157.0, 170.0),
]
ADULT_U = {25.0: 2.0, 50.0: 2.25, 90.0: 3.0}
U_MIN = -0.5
STATURE_SD = 0.043  # one standard deviation of stature, as a share of the median
HEIGHT_SDS = 3.0  # the DNA's height 0..1 spans -3..+3 standard deviations


def age_weights(u: float) -> dict[str, float]:
    """the four age shapes' weights at u (the same rule as morph.rs's age_weights)"""
    if u <= 1.0:
        return {"baby": 1.0 - u, "child": u}
    if u <= 2.0:
        return {"child": 2.0 - u, "young": u - 1.0}
    return {"young": 3.0 - u, "old": u - 2.0}


def menton(pos: np.ndarray) -> int:
    """the lowest point of the chin: below the most forward point of the chin (pogonion, the most forward midline vertex
    21 to 25 cm below the crown, under the lips), the lowest midline vertex still within 3 cm of it front to back
    (further back is the throat)"""
    crown_y = pos[:, 1].max()
    mid = np.where(np.abs(pos[:, 0]) < 1e-4)[0]
    band = mid[(pos[mid, 1] < crown_y - 0.21) & (pos[mid, 1] > crown_y - 0.25)]
    pog = band[np.argmax(pos[band, 2])]
    near = mid[(pos[mid, 2] > pos[pog, 2] - 0.03) & (pos[mid, 1] <= pos[pog, 1]) & (pos[mid, 1] > crown_y - 0.30)]
    return int(near[np.argmin(pos[near, 1])])


def main() -> None:
    man = json.loads((PACK / "human.json").read_text())
    base = read_base(PACK / "base.bin")
    pos, faces = base["pos"].astype(np.float64), base["faces"]
    n = len(pos)
    mb = next(b for b in man["bundles"] if b["name"] == "macro")
    _, rows = read_bundle(PACK / mb["file"])
    shape: dict[tuple[str, str], np.ndarray] = {}
    for meta, (idx, d) in zip(mb["targets"], rows):
        f = meta.get("factors", {})
        avg = f.get("muscle") == "average" and f.get("weight") == "average"
        if set(f) == {"gender", "age"} or (set(f) == {"gender", "age", "muscle", "weight"} and avg):
            key = (f["gender"], f["age"])
            shape.setdefault(key, np.zeros((n, 3)))
            shape[key][idx] += d

    crown, sole, chin = int(np.argmax(pos[:, 1])), int(np.argmin(pos[:, 1])), menton(pos)

    def body(g: str, u: float) -> np.ndarray:
        p = pos.copy()
        for a, w in age_weights(u).items():
            p += w * shape[(g, a)]
        return p

    def measures(p: np.ndarray) -> tuple[float, float]:
        stature = p[crown, 1] - p[sole, 1]
        return stature, stature / (p[crown, 1] - p[chin, 1])

    grid = np.round(np.arange(U_MIN, 3.0 + 1e-9, 0.0025), 6)
    out = {"version": 1, "landmarks": {"crown": crown, "sole": sole, "menton": chin},
           "statureSd": STATURE_SD, "heightSds": HEIGHT_SDS, "uMin": U_MIN, "anchors": {}}
    numbers = {"landmarks": out["landmarks"], "curves": {}, "anchors": {}}
    for g, col in (("female", 2), ("male", 3)):
        heads = np.array([measures(body(g, u))[1] for u in grid])
        adult = measures(body(g, 2.0))[1]
        rising = bool(np.all(np.diff(heads[grid <= 2.0]) > 0))
        anchors = []
        for row in CANON:
            years, canon, cm = row[0], row[1], row[col]
            if years in ADULT_U:
                u = ADULT_U[years]
                target = None
            else:
                target = adult * canon / 7.5
                k = np.searchsorted(heads[grid <= 2.0], target)  # rising, so the first crossing
                if k == 0:
                    u = float(grid[0])
                else:
                    h0, h1 = heads[k - 1], heads[k]
                    u = float(grid[k - 1] + (target - h0) / (h1 - h0) * (grid[k] - grid[k - 1]))
            st, ht = measures(body(g, u))
            anchors.append({"years": years, "u": round(u, 4), "statureCm": cm})
            numbers["anchors"].setdefault(g, []).append({
                "years": years, "u": round(u, 4), "headsTallTarget": None if target is None else round(target, 3),
                "headsTall": round(ht, 3), "shapeStatureM": round(st, 4), "medianStatureCm": cm,
                "scale": round(cm / 100 / st, 4)})
        out["anchors"][g] = anchors
        numbers["curves"][g] = {"adultHeadsTall": round(adult, 3), "headsRisingToYoung": rising,
                                "headsAtUMin": round(float(heads[0]), 3), "headsAtBaby": round(measures(body(g, 0.0))[1], 3)}
        if not rising:
            raise SystemExit(f"{g}: heads-tall is not rising along the path to young; the solve would be ambiguous")

    (PACK / "calibration.json").write_text(json.dumps(out, indent=1) + "\n")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "ages.json").write_text(json.dumps(numbers, indent=1) + "\n")

    # the lineup at true scale: each anchor scaled to its median stature about the floor, one frame for all
    imgs = []
    for g in ("female", "male"):
        shapes = []
        for a in numbers["anchors"][g]:
            p = body(g, a["u"])
            p[:, 1] -= p[sole, 1]
            shapes.append((a, p * a["scale"]))
        allp = np.concatenate([p for _, p in shapes])
        lo, hi = allp.min(0) - 0.04, allp.max(0) + 0.04
        for a, p in shapes:
            imgs.append(render(p, faces, "front", 200, frame=(lo, hi),
                               label=f"{g[0]} {a['years']:g}y {a['medianStatureCm']:g}cm {a['headsTall']:.2f}h"))
        # the head of the youngest and the adult close up, with the landmarks' heights
        for a, p in (shapes[0], shapes[6]):
            hb = (p[chin] - [0.13, 0.03, 0.15], p[crown] + [0.13, 0.03, 0.05])
            hb = (np.array([hb[0][0], hb[0][1], hb[0][2]]), np.array([hb[1][0], hb[1][1], hb[1][2]]))
            imgs.append(render(p, faces, "left", 200, frame=hb, label=f"{g[0]} {a['years']:g}y crown, menton",
                               marks=[p[crown], p[chin]]))
    sheet(imgs, 11, "age anchors at true scale: female row, male row (heads tall = stature / crown-to-menton)").save(
        OUT / "ages.png")
    for g in ("female", "male"):
        print(g, numbers["curves"][g])
        for a in numbers["anchors"][g]:
            print("  ", a)
    print(f"landmarks {out['landmarks']}; wrote {PACK / 'calibration.json'} and {OUT}/ages.json, ages.png")


if __name__ == "__main__":
    main()
