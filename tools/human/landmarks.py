"""Facial landmarks on hm08 and on GNM Head v3 (Phase 5, ADR-0009): the same named points on both heads.

    node tools/py.mjs tools/human/landmarks.py

- **hm08's** are base vertices, found three ways:
  - from what MakeHuman's own targets move: the mouth's corners are the skin `mouth-scale-horiz` moves furthest
    sideways, the nose's wings the skin `nose-nostrils-width` moves furthest out, and so on;
  - from its eyelash helpers, which run along the lids' edges: the eyes' corners and the lids' middles;
  - from the midline's front profile: the nose's tip is its most forward point between the eyes and the mouth, the
    nasion the deepest above it, and so on down to the chin.
- **GNM's** are points on its skin, found from its open eye and mouth edges (where its outer skin turns into the
  sockets), its region groups and the same profile rules. Only the points both heads define the same way are paired
  for the wrap (`pairs`); the rest are hm08's for sculpting.

Writes .cache/human/landmarks.json and docs/adam/phase-5/landmarks.png (both heads, front and side, every
landmark numbered).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from PIL import ImageDraw  # noqa: E402

from compare_heads import open_loops, outward, quads_to_tris, vertex_normals  # noqa: E402
from hbas import read_base  # noqa: E402
from htgt import read_bundle  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
HELPERS = ROOT / ".cache/human/helpers.npz"
GNM = ROOT / ".cache/sources/gnm-head-v3/download/gnm_head.npz"
OUT_JSON = ROOT / ".cache/human/landmarks.json"
OUT_PNG = ROOT / "docs/adam/phase-5/landmarks.png"

# the landmarks, in the order the editor numbers them. Side "m": on the midline; "l": the person's left (+x), with a
# mirrored "r" twin. `pair`: defined the same way on both heads, so it guides the wrap
LANDMARKS = [
    # (id, side, pair, what)
    ("forehead", "m", False, "the forehead's middle, 40 mm above the glabella"),
    ("glabella", "m", True, "the most forward point between the brows"),
    ("nasion", "m", True, "the deepest point at the nose's root"),
    ("nose-tip", "m", True, "the nose's most forward point (pronasale)"),
    ("subnasale", "m", True, "where the nose meets the upper lip"),
    ("upper-lip", "m", True, "the upper lip's most forward point (labrale superius)"),
    ("stomion", "m", True, "where the lips meet"),
    ("lower-lip", "m", True, "the lower lip's most forward point (labrale inferius)"),
    ("chin-fold", "m", True, "the deepest point between the lower lip and the chin (sublabiale)"),
    ("chin", "m", True, "the chin's most forward point (pogonion)"),
    ("menton", "m", True, "the chin's lowest point, where the profile turns under"),
    ("eye-inner", "l", True, "the eye's inner corner (endocanthion)"),
    ("eye-outer", "l", True, "the eye's outer corner (exocanthion)"),
    ("lid-upper", "l", True, "the upper lid's edge, over the eye's middle"),
    ("lid-lower", "l", True, "the lower lid's edge, under the eye's middle"),
    ("brow-inner", "l", False, "the brow's inner end"),
    ("brow-mid", "l", False, "the brow's middle"),
    ("brow-outer", "l", False, "the brow's outer end"),
    ("temple", "l", False, "the temple"),
    ("nose-wing", "l", True, "the nose's wing at its widest (alare)"),
    ("mouth-corner", "l", True, "the mouth's corner (cheilion)"),
    ("bow-peak", "l", False, "the cupid's bow's peak"),
    ("cheekbone", "l", True, "the cheekbone at its widest (zygion)"),
    ("cheek", "l", False, "the cheek's fullest point"),
    # (Kobina, 21 Nov 2026: "I want nodes in the areas marked green": the side of the face under the eye, and the
    # lower cheek between the cheek's fullest point and the jaw)
    ("zygoma", "l", False, "the side of the face under the eye's outer corner, on the zygomatic arch"),
    ("buccal", "l", False, "the lower cheek, level with the mouth, between the cheek's fullest point and the jaw's corner"),
    ("jaw-angle", "l", False, "the jaw's corner (gonion)"),
    ("jaw-mid", "l", False, "the jaw line between its corner and the chin"),
    ("ear-top", "l", True, "the ear's top"),
    ("ear-lobe", "l", True, "the ear lobe's lowest point"),
]


def names() -> list[tuple[str, str, bool]]:
    """every landmark with its side spelled out: (name, mirror twin, paired)"""
    out = []
    for lid, side, pair, _ in LANDMARKS:
        if side == "m":
            out.append((lid, lid, pair))
        else:
            out += [(f"{lid}-l", f"{lid}-r", pair), (f"{lid}-r", f"{lid}-l", pair)]
    return out


# ---- hm08
def hm08_landmarks() -> tuple[dict[str, int], np.ndarray, np.ndarray]:
    base = read_base(PACK / "base.bin")
    p = base["pos"].astype(np.float64)
    q = np.array(base["faces"], np.int64)
    nrm = vertex_normals(p, quads_to_tris(q), len(p))
    man = json.loads((PACK / "human.json").read_text())
    stored = {}
    for b in man["bundles"]:
        _, items = read_bundle(PACK / b["file"])
        for t, (idx, d) in zip(b["targets"], items):
            stored[t["name"]] = (idx, d)

    def delta(name: str) -> np.ndarray:
        idx, d = stored[name]
        out = np.zeros_like(p)
        out[idx] = d
        return out

    hz = np.load(HELPERS, allow_pickle=False)
    hpos, hfaces, hgroup = hz["pos"].astype(np.float64), hz["faces"], hz["group"]

    def helper(name: str) -> np.ndarray:
        v = np.unique(hfaces[hgroup == name])
        return hpos[v[v >= 0]]

    eye = helper("joint-l-eye").mean(0)
    face = (p[:, 1] > eye[1] - 0.16) & (p[:, 2] > eye[2] - 0.1)  # the head, front half
    left = face & (p[:, 0] > 1e-4)
    out: dict[str, int] = {}

    # the midline's outer front profile: forward- or down-facing midline skin, not the mouth's or nose's insides
    ml = np.flatnonzero(face & (np.abs(p[:, 0]) < 1e-5) & ((nrm[:, 2] > 0.15) | (nrm[:, 1] < -0.5)))
    ml = ml[p[ml, 2] > p[ml, 2].max() - 0.040]
    ml = ml[np.argsort(-p[ml, 1])]
    y, z = p[ml, 1], p[ml, 2]

    def pick(lo: float, hi: float, key, best=max) -> int:
        s = np.flatnonzero((y >= lo) & (y <= hi))
        if not len(s):
            raise SystemExit(f"landmarks: nothing on hm08's profile between y {lo:.4f} and {hi:.4f}")
        return int(ml[best(s, key=key)])
    tip = pick(eye[1] - 0.07, eye[1] - 0.01, lambda i: z[i])
    out["nose-tip"] = tip
    out["nasion"] = pick(p[tip, 1] + 0.01, eye[1] + 0.025, lambda i: z[i], min)
    out["glabella"] = pick(p[out["nasion"], 1], p[out["nasion"], 1] + 0.035, lambda i: z[i])
    out["forehead"] = pick(p[out["glabella"], 1] + 0.035, p[out["glabella"], 1] + 0.045, lambda i: -abs(y[i] - p[out["glabella"], 1] - 0.04))
    out["subnasale"] = pick(p[tip, 1] - 0.025, p[tip, 1] - 0.005, lambda i: z[i], min)
    out["upper-lip"] = pick(p[out["subnasale"], 1] - 0.020, p[out["subnasale"], 1] - 0.003, lambda i: z[i])
    sub_lip = p[out["upper-lip"], 1]
    out["lower-lip"] = pick(sub_lip - 0.025, sub_lip - 0.008, lambda i: z[i])
    out["stomion"] = pick(p[out["lower-lip"], 1], sub_lip, lambda i: z[i] if nrm[ml[i], 2] > 0 else 9, min)
    out["chin-fold"] = pick(p[out["lower-lip"], 1] - 0.025, p[out["lower-lip"], 1] - 0.004, lambda i: z[i], min)
    out["chin"] = pick(p[out["chin-fold"], 1] - 0.025, p[out["chin-fold"], 1] - 0.002, lambda i: z[i])
    under = np.flatnonzero((y < p[out["chin"], 1]) & (nrm[ml, 1] < -0.85))
    out["menton"] = int(ml[under[np.argmax(y[under])]])

    # the eyes, from the lashes' helpers (1 the lower, 2 the upper), on the skin nearest them
    lo_lash, up_lash = helper("helper-l-eyelashes-1"), helper("helper-l-eyelashes-2")
    lashes = np.concatenate([lo_lash, up_lash])
    skin_near = np.flatnonzero(left & (np.linalg.norm(p - eye, axis=1) < 0.035) & (nrm[:, 2] > 0.2))

    def nearest(pt: np.ndarray) -> int:
        return int(skin_near[np.argmin(np.linalg.norm(p[skin_near] - pt, axis=1))])
    out["eye-inner-l"] = nearest(lashes[np.argmin(lashes[:, 0])])
    out["eye-outer-l"] = nearest(lashes[np.argmax(lashes[:, 0])])
    mid_x = (p[out["eye-inner-l"], 0] + p[out["eye-outer-l"], 0]) / 2
    band = lambda h: h[np.abs(h[:, 0] - mid_x) < 0.004]  # noqa: E731
    out["lid-upper-l"] = nearest(band(up_lash)[np.argmax(band(up_lash)[:, 1])])
    out["lid-lower-l"] = nearest(band(lo_lash)[np.argmin(band(lo_lash)[:, 1])])

    # what targets move most, on the person's left
    def most(target: str, along, where=left) -> int:
        d = delta(target)
        s = np.flatnonzero(where)
        return int(s[np.argmax(along(d[s]))])
    out["nose-wing-l"] = most("nose/nose-nostrils-width-incr", lambda d: d[:, 0])
    out["mouth-corner-l"] = most("mouth/mouth-scale-horiz-incr", lambda d: d[:, 0])
    out["bow-peak-l"] = most("mouth/mouth-cupidsbow-incr", lambda d: d[:, 1], left & (p[:, 1] > p[out["stomion"], 1]))
    out["cheekbone-l"] = most("cheek/l-cheek-bones-incr", lambda d: d[:, 0])
    out["cheek-l"] = most("cheek/l-cheek-volume-incr", lambda d: np.linalg.norm(d, axis=1))
    out["ear-top-l"] = most("ears/l-ear-scale-vert-incr", lambda d: d[:, 1])
    out["ear-lobe-l"] = most("ears/l-ear-lobe-incr", lambda d: np.linalg.norm(d, axis=1))
    # the brows ride the brow ridge: over the eye's inner corner, middle and outer corner (5 mm past it), the most
    # forward skin 4 to 22 mm above the upper lid
    lid = p[out["lid-upper-l"], 1]
    ridge = left & (p[:, 1] > lid + 0.004) & (p[:, 1] < lid + 0.022) & (nrm[:, 2] > 0.2)
    for name, x in (("brow-inner-l", p[out["eye-inner-l"], 0]), ("brow-mid-l", mid_x),
                    ("brow-outer-l", p[out["eye-outer-l"], 0] + 0.005)):
        s = np.flatnonzero(ridge & (np.abs(p[:, 0] - x) < 0.003))
        out[name] = int(s[np.argmax(p[s, 2])])
    # the temple: what forehead-temple moves most, level with the brows and the eye
    out["temple-l"] = most("forehead/forehead-temple-incr", lambda d: np.abs(d[:, 0]),
                           left & (p[:, 1] > eye[1]) & (p[:, 1] < p[out["brow-outer-l"], 1] + 0.01))
    # the jaw's corner: where head-square (a square jaw) widens the face most; its middle the outermost skin halfway
    # from there to the chin
    out["jaw-angle-l"] = most("head/head-square", lambda d: np.linalg.norm(d, axis=1), left & (p[:, 1] < p[out["stomion"], 1]))
    half = (p[out["jaw-angle-l"]] + p[out["chin"]]) / 2
    cand = np.flatnonzero(left & (np.abs(p[:, 1] - half[1]) < 0.006) & (np.abs(p[:, 2] - half[2]) < 0.012))
    out["jaw-mid-l"] = int(cand[np.argmax(p[cand, 0])])
    # the side of the face under the eye: the outermost skin still facing forward (so the front view shows it), 55 %
    # of the way down from the eye's outer corner to the cheekbone, in front of the ear
    y0 = p[out["eye-outer-l"], 1] + 0.55 * (p[out["cheekbone-l"], 1] - p[out["eye-outer-l"], 1])
    s = np.flatnonzero(left & (np.abs(p[:, 1] - y0) < 0.002) & (nrm[:, 2] > 0.35) & (p[:, 2] > p[out["ear-top-l"], 2] + 0.02))
    out["zygoma-l"] = int(s[np.argmax(p[s, 0])])
    # the lower cheek (over the buccal fat and the masseter's front): the forward-facing skin nearest, seen from the
    # front, the point level with the mouth's corner halfway out from the cheek's fullest point to the jaw's corner
    # and 2 mm further
    x0 = p[out["cheek-l"], 0] + 0.5 * (p[out["jaw-angle-l"], 0] - p[out["cheek-l"], 0]) + 0.002
    y0 = p[out["mouth-corner-l"], 1] - 0.002
    s = np.flatnonzero(left & (nrm[:, 2] > 0.2) & (p[:, 2] > p[out["jaw-angle-l"], 2]))
    out["buccal-l"] = int(s[np.argmin((p[s, 0] - x0) ** 2 + (p[s, 1] - y0) ** 2)])

    # the right side: hm08 is symmetric, so each left landmark's twin is the vertex at its mirror image
    for k in [k for k in out if k.endswith("-l")]:
        m = p[out[k]] * [-1, 1, 1]
        twin = int(np.argmin(np.linalg.norm(p - m, axis=1)))
        if np.linalg.norm(p[twin] - m) > 1e-5:
            raise SystemExit(f"landmarks: {k}'s mirror on hm08 is {np.linalg.norm(p[twin] - m) * 1e3:.3f} mm off a vertex")
        out[k[:-2] + "-r"] = twin
    return out, p, q


# ---- GNM
def gnm_landmarks() -> tuple[dict[str, np.ndarray], np.ndarray, np.ndarray, dict]:
    z = np.load(GNM, allow_pickle=False)
    gp = z["template_vertex_positions"].astype(np.float64)
    gq = z["quads"].astype(np.int64)
    G = {str(nm): z["vertex_groups"][k] > 0.5 for k, nm in enumerate(z["vertex_group_names"])}
    joint = {str(nm): p for nm, p in zip(z["joint_names"], z["template_joint_positions"].astype(np.float64))}
    skin_q = outward(gq[G["skin"][gq].all(1)], gp, gp[G["skin"]].mean(0))
    nrm = vertex_normals(gp, quads_to_tris(skin_q), len(gp))
    ext = G["skin_exterior"]
    # the openings' rims: outer-skin vertices with a neighbour inside (the sockets, the mouth)
    e = np.concatenate([skin_q[:, [0, 1]], skin_q[:, [1, 2]], skin_q[:, [2, 3]], skin_q[:, [3, 0]]])
    rim = np.zeros(len(gp), bool)
    cross = ext[e[:, 0]] != ext[e[:, 1]]
    rim[e[cross].ravel()] = True
    rim &= ext
    neck = min(open_loops(skin_q, gp), key=lambda l: gp[l, 1].mean())
    rim[neck] = False
    eye = joint["left_eye"]
    out: dict[str, np.ndarray] = {}

    mirror = z["mirror_indices"]
    ml = np.flatnonzero((mirror == np.arange(len(gp))) & ext & (gp[:, 2] > eye[2] - 0.03)
                        & ((nrm[:, 2] > 0.15) | (nrm[:, 1] < -0.5)) & (gp[:, 1] > eye[1] - 0.16))
    ml = ml[gp[ml, 2] > gp[ml, 2].max() - 0.040]
    ml = ml[np.argsort(-gp[ml, 1])]
    y, zz = gp[ml, 1], gp[ml, 2]

    def pick(lo, hi, key, best=max) -> int:
        s = np.flatnonzero((y >= lo) & (y <= hi))
        if not len(s):
            raise SystemExit(f"landmarks: nothing on GNM's profile between y {lo:.4f} and {hi:.4f}")
        return int(ml[best(s, key=key)])
    v = {}
    v["nose-tip"] = pick(eye[1] - 0.07, eye[1] - 0.01, lambda i: zz[i])
    tip = gp[v["nose-tip"]]
    v["nasion"] = pick(tip[1] + 0.01, eye[1] + 0.025, lambda i: zz[i], min)
    v["glabella"] = pick(gp[v["nasion"], 1], gp[v["nasion"], 1] + 0.035, lambda i: zz[i])
    v["subnasale"] = pick(tip[1] - 0.025, tip[1] - 0.005, lambda i: zz[i], min)
    # the lips' rims on the midline: the upper lip's lower edge and the lower lip's upper edge
    mrim = np.flatnonzero(rim & (mirror == np.arange(len(gp))) & (gp[:, 1] < tip[1]) & (gp[:, 1] > tip[1] - 0.06)
                          & (gp[:, 2] > eye[2] - 0.03))
    top, bot = mrim[np.argmax(gp[mrim, 1])], mrim[np.argmin(gp[mrim, 1])]
    st = (gp[top] + gp[bot]) / 2
    v["upper-lip"] = pick(gp[top, 1], gp[v["subnasale"], 1] - 0.003, lambda i: zz[i])
    v["lower-lip"] = pick(gp[bot, 1] - 0.02, gp[bot, 1], lambda i: zz[i])
    v["chin-fold"] = pick(gp[v["lower-lip"], 1] - 0.025, gp[v["lower-lip"], 1] - 0.004, lambda i: zz[i], min)
    v["chin"] = pick(gp[v["chin-fold"], 1] - 0.025, gp[v["chin-fold"], 1] - 0.002, lambda i: zz[i])
    under = np.flatnonzero((y < gp[v["chin"], 1]) & (nrm[ml, 1] < -0.85))
    v["menton"] = int(ml[under[np.argmax(y[under])]])
    for k, i in v.items():
        out[k] = gp[i]
    out["stomion"] = st

    left = ext & (gp[:, 0] > 1e-4)
    erim = np.flatnonzero(rim & left & (np.linalg.norm(gp - eye, axis=1) < 0.03))
    out["eye-inner-l"] = gp[erim[np.argmin(gp[erim, 0])]]
    out["eye-outer-l"] = gp[erim[np.argmax(gp[erim, 0])]]
    mid_x = (out["eye-inner-l"][0] + out["eye-outer-l"][0]) / 2
    band = erim[np.abs(gp[erim, 0] - mid_x) < 0.003]
    out["lid-upper-l"] = gp[band[np.argmax(gp[band, 1])]]
    out["lid-lower-l"] = gp[band[np.argmin(gp[band, 1])]]
    lrim = np.flatnonzero(rim & left & (gp[:, 1] < tip[1]) & (gp[:, 1] > tip[1] - 0.06) & (gp[:, 2] > eye[2] - 0.03))
    out["mouth-corner-l"] = gp[lrim[np.argmax(gp[lrim, 0])]]
    sn = gp[v["subnasale"]]
    nose = np.flatnonzero(left & G["nose_region"] & (np.abs(gp[:, 1] - sn[1]) < 0.008))
    out["nose-wing-l"] = gp[nose[np.argmax(gp[nose, 0])]]
    zyg = np.flatnonzero(left & G["left_zygomatic_region"])
    out["cheekbone-l"] = gp[zyg[np.argmax(gp[zyg, 0])]]
    ears = np.flatnonzero(left & G["ears"])
    out["ear-top-l"] = gp[ears[np.argmax(gp[ears, 1])]]
    out["ear-lobe-l"] = gp[ears[np.argmin(gp[ears, 1])]]
    for k in [k for k in out if k.endswith("-l")]:
        out[k[:-2] + "-r"] = out[k] * [-1, 1, 1]
    return out, gp, skin_q, joint


def mark(img, pts, size_px: int, labels: list[str], frame, view: str) -> None:
    """numbers beside the landmarks (render() draws the dots)"""
    from picture import VIEWS, _rot
    r = _rot(VIEWS.get(view, 0.0), 0.0)
    c = np.array([[x, y, z] for x in (frame[0][0], frame[1][0]) for y in (frame[0][1], frame[1][1])
                  for z in (frame[0][2], frame[1][2])]) @ r.T
    lo, hi = c.min(0), c.max(0)
    span = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.06
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    d = ImageDraw.Draw(img)
    for pt, lab in zip(np.asarray(pts) @ r.T, labels):
        sx = (pt[0] - cx) / span * size_px + size_px / 2
        sy = size_px / 2 - (pt[1] - cy) / span * size_px
        d.text((sx + 4, sy - 12), lab, fill=(150, 20, 20))


def main() -> None:
    hm, hp, hq = hm08_landmarks()
    gn, gp, gq, joint = gnm_landmarks()
    order = names()
    missing = [n for n, _, _ in order if n not in hm]
    if missing:
        raise SystemExit(f"landmarks: hm08 is missing {missing}")
    rows = []
    for k, (name, twin, pair) in enumerate(order):
        row = {"id": name, "twin": twin, "vertex": hm[name], "hm08": [round(float(x), 6) for x in hp[hm[name]]]}
        if pair and name in gn:
            row["gnm"] = [round(float(x), 6) for x in gn[name]]
        rows.append(row)
    unpaired = [n for n, _, pair in order if pair and n not in gn]
    if unpaired:
        raise SystemExit(f"landmarks: GNM is missing {unpaired}")
    OUT_JSON.write_text(json.dumps({"tool": "tools/human/landmarks.py", "landmarks": rows,
                                    "what": {lid: what for lid, _, _, what in LANDMARKS}}, indent=1) + "\n")
    # pictures: each head's face, front and side, the landmarks numbered (1-based, the order above)
    pics = []
    hv = [hm[n] for n, _, _ in order]
    eye_h = hp[hm["eye-inner-l"]]
    for head, pos, faces, pts, labels in (
        ("hm08", hp, hq, hp[hv], [str(k + 1) for k in range(len(order))]),
        ("GNM", gp, gq, np.array([gn[n] for n, _, pr in order if pr]), [str(k + 1) for k, (n, _, pr) in enumerate(order) if pr]),
    ):
        c = pts.mean(0)
        frame = (c - [0.11, 0.12, 0.11], c + [0.11, 0.10, 0.11])
        near = np.linalg.norm(pos - c, axis=1) < 0.16
        fq = [f for f in faces if near[f].all()]
        for view in ("front", "left"):
            img = render(pos, fq, view=view, size=620, frame=frame, marks=list(pts), label=f"{head} {view}")
            mark(img, pts, 620, labels, frame, view)
            pics.append(img)
    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    sheet(pics, 2, "Landmarks: hm08 (all, numbered in the editor's order) and GNM (the paired ones)").save(OUT_PNG)
    print(f"landmarks: {len(order)} on hm08 ({sum(pr for _, _, pr in order)} paired with GNM); eye corner "
          f"{eye_h.round(4).tolist()}; wrote {OUT_JSON.relative_to(ROOT)} and {OUT_PNG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
