"""GNM Head v3's identity components carried onto hm08 (ADR-0006, ADR-0009): the face's prior until the face library.

    node tools/py.mjs tools/human/carry_gnm.py

GNM's head components (coefficients N(0, 1)) become hm08 targets, one per component, over the body and the helpers
the eyes, teeth, tongue and lashes hang from:

1. **Align.** hm08 onto GNM by the paired landmarks and the eyeball centres (landmarks.py): a rotation, one scale
   and a shift (Umeyama), then a thin-plate warp through the same points, so the eyes' corners, the mouth's and the
   nose's land on GNM's. The warp only finds where each hm08 vertex is on GNM; it moves nothing in the pack.
2. **Correspond.** Each warped hm08 skin vertex takes the closest point on GNM's skin that faces its way, within 8 mm
   (its triangle and barycentric weights). The eyeballs' helpers take GNM's eyeballs, the teeth's and tongue's
   helpers GNM's teeth and tongue, the lashes' helpers GNM's skin. Anything left (the mouth's lining past GNM's,
   joints' cubes, the hair's helper) takes a smooth average of the matched vertices round it.
3. **Carry.** A component's move at an hm08 vertex is GNM's at its point, turned and scaled back into hm08's frame.
   Below GNM's neck edge the moves fade to nothing over 50 mm, so the neck has no seam.
4. **Keep** the components that carry 99.5 % of GNM's head variance over the face (the rest move under 0.1 mm).

Writes .cache/human/gnm-carried.npz (the moves, for import_makehuman.py and rig.py), docs/adam/phase-5/gnm.json
and gnm.png (the first components at ±3 s.d. on both heads, and the landmarks' agreement over random faces).
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy import sparse  # noqa: E402
from scipy.sparse import linalg as splinalg  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from compare_heads import Surface, open_loops, outward, quads_to_tris, vertex_normals  # noqa: E402
from hbas import read_base  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
HELPERS = ROOT / ".cache/human/helpers.npz"
GNM = ROOT / ".cache/sources/gnm-head-v3/download/gnm_head.npz"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
OUT = ROOT / ".cache/human/gnm-carried.npz"
DOCS = ROOT / "docs/adam/phase-5"
KEEP_VARIANCE = 0.995
MATCH_M = 0.008  # a skin vertex matches GNM's skin this close, facing the same way
FILL_SIGMA_M, FILL_RADIUS_M = 0.010, 0.040  # the smooth average for unmatched vertices
FADE_M = (-0.050, 0.0)  # below GNM's neck edge: the moves fade from full (at the edge) to none (50 mm under)
SEED, SAMPLES = 11, 200


def umeyama(src: np.ndarray, dst: np.ndarray) -> tuple[np.ndarray, float, np.ndarray]:
    """R, s, t with dst ≈ s R src + t (least squares)"""
    ms, md = src.mean(0), dst.mean(0)
    a, b = src - ms, dst - md
    u, sv, vt = np.linalg.svd(b.T @ a / len(src))
    d = np.ones(3)
    if np.linalg.det(u @ vt) < 0:
        d[2] = -1
    r = u @ np.diag(d) @ vt
    s = float((sv * d).sum() / (a ** 2).sum(1).mean())
    return r, s, md - s * r @ ms


class ThinPlate:
    """a 3-D thin-plate warp through control points (kernel |r|, with an affine part)"""

    def __init__(self, src: np.ndarray, dst: np.ndarray, reg: float = 1e-6):
        n = len(src)
        k = np.linalg.norm(src[:, None] - src[None], axis=-1) + reg * np.eye(n)
        p = np.hstack([np.ones((n, 1)), src])
        a = np.block([[k, p], [p.T, np.zeros((4, 4))]])
        self.w = np.linalg.solve(a, np.vstack([dst - src, np.zeros((4, 3))]))
        self.src = src

    def __call__(self, x: np.ndarray) -> np.ndarray:
        k = np.linalg.norm(x[:, None] - self.src[None], axis=-1)
        p = np.hstack([np.ones((len(x), 1)), x])
        return x + k @ self.w[:-4] + p @ self.w[-4:]


def bary(q: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """barycentric weights of points q on triangles (a, b, c)"""
    v0, v1, v2 = b - a, c - a, q - a
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-30)
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    return np.stack([1 - v - w, v, w], 1)


def target_move(name: str, n_body: int) -> np.ndarray:
    """one pack target's move over the body (n_body, 3)"""
    from htgt import read_bundle
    man = json.loads((PACK / "human.json").read_text())
    for b in man["bundles"]:
        for t, (idx, d) in zip(b["targets"], read_bundle(PACK / b["file"])[1]) if any(t["name"] == name for t in b["targets"]) else []:
            if t["name"] == name:
                out = np.zeros((n_body, 3))
                out[idx] = d
                return out
    raise SystemExit(f"carry_gnm: no target {name}")


def main() -> None:
    t0 = time.time()
    z = np.load(GNM, allow_pickle=False)
    gp = z["template_vertex_positions"].astype(np.float64)
    gq = z["quads"].astype(np.int64)
    G = {str(nm): z["vertex_groups"][k] > 0.5 for k, nm in enumerate(z["vertex_group_names"])}
    joint = {str(nm): p for nm, p in zip(z["joint_names"], z["template_joint_positions"].astype(np.float64))}
    names = [str(n) for n in z["identity_names"]]
    hidx = [k for k, n in enumerate(names) if n.startswith("head_")]
    basis = z["vertex_identity_basis"][hidx].astype(np.float64)  # (C, ng, 3)

    # ---- how many components: their variance over GNM's face
    face = G["hockey_mask"] & G["skin_exterior"]
    var = (basis[:, face] ** 2).sum((1, 2))
    cum = np.cumsum(var) / var.sum()
    K = int(np.searchsorted(cum, KEEP_VARIANCE) + 1)
    rms_mm = np.sqrt((basis[:K, face] ** 2).sum(2).mean(1)) * 1e3

    # ---- hm08, every vertex (body and helpers)
    hz = np.load(HELPERS, allow_pickle=False)
    hpos = hz["pos"].astype(np.float64)
    n_body = int(hz["n_body"])
    hfaces, hgroup = hz["faces"], hz["group"]
    base = read_base(PACK / "base.bin")
    if np.abs(base["pos"] - hpos[:n_body]).max() > 1e-5:
        raise SystemExit("carry_gnm: helpers.npz and base.bin disagree on the body")
    hq = np.array(base["faces"], np.int64)
    hn = vertex_normals(hpos[:n_body], quads_to_tris(hq), n_body)

    def helper(name: str) -> np.ndarray:
        v = np.unique(hfaces[hgroup == name])
        return v[v >= 0]

    lm = json.loads(LANDMARKS.read_text())["landmarks"]
    pairs = [r for r in lm if "gnm" in r]
    src = np.array([hpos[r["vertex"]] for r in pairs] + [hpos[helper("joint-l-eye")].mean(0), hpos[helper("joint-r-eye")].mean(0)])
    dst = np.array([r["gnm"] for r in pairs] + [joint["left_eye"], joint["right_eye"]])
    R, s, t = umeyama(src, dst)
    rigid = lambda x: s * x @ R.T + t  # noqa: E731
    fit_mm = np.linalg.norm(rigid(src) - dst, axis=1) * 1e3
    warp = ThinPlate(rigid(src), dst)
    near = np.linalg.norm(hpos - src.mean(0), axis=1) < 0.30  # the head and the neck: everything the warp needs
    W = np.zeros_like(hpos)
    W[near] = warp(rigid(hpos[near]))

    # ---- GNM's surfaces
    head_centre = gp[G["skin"]].mean(0)
    gq = outward(gq, gp, head_centre)
    in_all = lambda m: gq[m[gq].all(1)]  # noqa: E731
    skin_q = in_all(G["skin"])
    skin = Surface(gp, quads_to_tris(skin_q))
    s_tris = skin.tris
    neck = min(open_loops(skin_q, gp), key=lambda l: gp[l, 1].mean())
    nl = gp[neck]
    ncen = nl.mean(0)
    nn = np.linalg.svd(nl - ncen)[2][2]
    nn = nn if nn[1] > 0 else -nn
    above = lambda x: (x - ncen) @ nn  # noqa: E731

    # ---- correspondence: (GNM triangle soup, triangle, weights) per hm08 vertex, or nothing
    corr_tri = np.full(len(hpos), -1)
    corr_w = np.zeros((len(hpos), 3))
    corr_src = np.zeros(len(hpos), np.int8)  # 0 none, 1 skin, 2 a part
    tri_of = {}

    def match(verts: np.ndarray, surf: Surface, tris: np.ndarray, normals: np.ndarray | None, key: int, limit: float):
        q, d, j = surf.closest(W[verts])
        ok = d < limit
        if normals is not None:
            gnrm = np.cross(surf.b - surf.a, surf.c - surf.a)[j]
            gnrm /= np.maximum(np.linalg.norm(gnrm, axis=1, keepdims=True), 1e-12)
            hn_w = normals @ R.T
            ok &= (hn_w * gnrm).sum(1) > 0.3
        v = verts[ok]
        corr_tri[v] = j[ok]
        corr_w[v] = bary(q[ok], surf.a[j[ok]], surf.b[j[ok]], surf.c[j[ok]])
        corr_src[v] = key
        tri_of[key] = tris
        return int(ok.sum()), len(verts)

    head_body = np.flatnonzero(near[:n_body] & (above(W[:n_body]) > FADE_M[0] - 0.02))
    stats = {"skin": match(head_body, skin, s_tris, hn[head_body], 1, MATCH_M)}
    # the paired landmarks (but the ears', which move whole below) take GNM's own landmark points exactly
    pin = [r for r in pairs if not r["id"].startswith("ear-")]
    pv = np.array([r["vertex"] for r in pin])
    pq, _, pj = skin.closest(np.array([r["gnm"] for r in pin]))
    corr_tri[pv] = pj
    corr_w[pv] = bary(pq, skin.a[pj], skin.b[pj], skin.c[pj])
    corr_src[pv] = 1
    stats["landmarks"] = (len(pv), len(pv))
    parts = {
        "eyes": (["helper-l-eye", "helper-r-eye"], ["left_eye", "right_eye"]),
        "teeth": (["helper-upper-teeth", "helper-lower-teeth"], ["upper_teeth_and_gums", "lower_teeth_and_gums"]),
        "tongue": (["helper-tongue"], ["tongue"]),
    }
    key = 2
    for part, (hnames, gnames) in parts.items():
        for hname, gname in zip(hnames, gnames):
            sq = in_all(G[gname])
            surf = Surface(gp, quads_to_tris(sq))
            stats[hname] = match(helper(hname), surf, surf.tris, None, key, 0.05)
            key += 1
    lash = np.concatenate([helper(n) for n in ("helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2")])
    stats["lashes"] = match(lash, skin, s_tris, None, 1, 0.02)

    # ---- the moves: GNM's at each match, back in hm08's frame
    back = R / s  # a GNM move d becomes R^T d / s in hm08's frame (row vectors: d @ R / s)
    D = np.zeros((K, len(hpos), 3), np.float64)
    matched = np.flatnonzero(corr_tri >= 0)
    for v_key in np.unique(corr_src[matched]):
        v = matched[corr_src[matched] == v_key]
        tri = tri_of[int(v_key)][corr_tri[v]]
        g = (basis[:K][:, tri] * corr_w[v][None, :, :, None]).sum(2)  # (K, nv, 3)
        D[:, v] = g @ back

    # ---- the ears move whole: each component's move over GNM's ear, fitted as an affine map of position, laid over
    # hm08's ear (what ear-scale moves) and blended into the skin at the root. A closest point flips between an ear's
    # two thin sides
    ears = {}
    # GNM's ear group, softened over its mesh so the ear's own move hands over to the skin's at the root
    gm = z["vertex_groups"][list(map(str, z["vertex_group_names"])).index("ears")].astype(np.float64)
    ge = np.concatenate([skin_q[:, [0, 1]], skin_q[:, [1, 2]], skin_q[:, [2, 3]], skin_q[:, [3, 0]]])
    gadj = sparse.coo_matrix((np.ones(2 * len(ge)), (np.r_[ge[:, 0], ge[:, 1]], np.r_[ge[:, 1], ge[:, 0]])), shape=(len(gp), len(gp))).tocsr()
    gadj.data[:] = 1
    gdeg = np.maximum(np.asarray(gadj.sum(1)).ravel(), 1)
    for _ in range(4):
        gm = 0.5 * gm + 0.5 * (gadj @ gm) / gdeg
    body_near = np.flatnonzero(near[:n_body])
    q_e, d_e, j_e = skin.closest(W[body_near])
    wq = bary(q_e, skin.a[j_e], skin.b[j_e], skin.c[j_e])
    earness = np.zeros(n_body)
    earness[body_near] = np.where(d_e < 0.015, (gm[s_tris[j_e]] * wq).sum(1), 0.0)
    earness = np.clip((earness - 0.15) / 0.7, 0, 1)
    earness = earness * earness * (3 - 2 * earness)
    for side, sign in (("l", 1), ("r", -1)):
        gv = np.flatnonzero(G["ears"] & (sign * gp[:, 0] > 0))
        X = np.hstack([gp[gv], np.ones((len(gv), 1))])
        A = np.linalg.lstsq(X, basis[:K][:, gv].transpose(1, 0, 2).reshape(len(gv), -1), rcond=None)[0]
        hv = np.flatnonzero((earness > 0) & (sign * hpos[:n_body, 0] > 0))
        fitted = (np.hstack([W[hv], np.ones((len(hv), 1))]) @ A).reshape(len(hv), K, 3).transpose(1, 0, 2) @ back
        e = earness[hv][None, :, None]
        D[:, hv] = e * fitted + (1 - e) * D[:, hv]
        whole = hv[earness[hv] > 0.5]
        corr_src[whole] = 1  # held for the fill below
        corr_tri[whole] = 0
        ears[side] = int(len(whole))

    # ---- the rest of the body: harmonic along hm08's own surface, the matched vertices held, the body beyond the
    # head held still, so the lips' insides, the nostrils and the scalp follow their own skin, never the other lip's
    fixed = np.zeros(n_body, bool)
    fixed[corr_tri[:n_body] >= 0] = True
    fixed[~near[:n_body]] = True
    free = np.flatnonzero(~fixed)
    e = np.concatenate([hq[:, [0, 1]], hq[:, [1, 2]], hq[:, [2, 3]], hq[:, [3, 0]]])
    e = np.unique(np.sort(e, 1), axis=0)
    adj = sparse.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n_body, n_body)).tocsr()
    deg = np.asarray(adj.sum(1)).ravel()
    L = sparse.diags(deg) - adj
    Lff = L[free][:, free].tocsc()
    Lfb = L[free][:, np.flatnonzero(fixed)]
    rhs = -Lfb @ D[:, np.flatnonzero(fixed)].transpose(1, 0, 2).reshape(fixed.sum(), -1)
    solve = splinalg.factorized(Lff)
    sol = np.column_stack([solve(rhs[:, j]) for j in range(rhs.shape[1])])
    D[:, free] = sol.reshape(len(free), K, 3).transpose(1, 0, 2)
    filled = len(free)

    # ---- helpers not matched (joints' cubes, the hair's): a smooth average of the skin round them
    skin_m = np.flatnonzero(corr_tri[:n_body] >= 0)
    unmatched = np.flatnonzero(near & (corr_tri < 0) & (np.arange(len(hpos)) >= n_body))
    tree = cKDTree(hpos[skin_m])
    for v, js in zip(unmatched, tree.query_ball_point(hpos[unmatched], FILL_RADIUS_M)):
        if not js:
            continue
        js = np.array(js)
        w = np.exp(-np.linalg.norm(hpos[skin_m[js]] - hpos[v], axis=1) ** 2 / (2 * FILL_SIGMA_M ** 2))
        if w.sum() > 1e-6:
            D[:, v] = np.tensordot(w / w.sum(), D[:, skin_m[js]], axes=(0, 1))
            filled += 1
    h = above(W)
    fade = np.clip((h - FADE_M[0]) / (FADE_M[1] - FADE_M[0]), 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    fade[~near] = 0
    D *= fade[None, :, None]

    # ---- checks: random faces, the landmarks' moves on both heads (GNM's paired points, hm08's vertices)
    rng = np.random.default_rng(SEED)
    gl = np.array([r["gnm"] for r in pairs])
    gq_l, _, gj = skin.closest(gl)
    gw = bary(gq_l, skin.a[gj], skin.b[gj], skin.c[gj])
    lv = np.array([r["vertex"] for r in pairs])
    errs = []
    for _ in range(SAMPLES):
        c = rng.standard_normal(K)
        gmove = np.tensordot(c, (basis[:K][:, s_tris[gj]] * gw[None, :, :, None]).sum(2), 1) @ back
        hmove = np.tensordot(c, D[:, lv], 1)
        errs.append(np.linalg.norm(gmove - hmove, axis=1))
    errs = np.array(errs) * 1e3
    move_mm = np.sqrt((D[:, :n_body] ** 2).sum(2).max(0)).max() * 1e3

    np.savez_compressed(OUT, deltas=D.astype(np.float32), names=np.array([names[k] for k in hidx[:K]]),
                        n_body=n_body, variance=var[:K] / var.sum())
    report = {
        "tool": "tools/human/carry_gnm.py",
        "components": {"head": len(hidx), "kept": K, "variance": round(float(cum[K - 1]), 5),
                       "rmsMmFirst": [round(float(x), 3) for x in rms_mm[:6]], "rmsMmLast": round(float(rms_mm[-1]), 3)},
        "align": {"pairs": len(src), "scale": round(s, 5), "rigidFitMm": {"median": round(float(np.median(fit_mm)), 2),
                                                                            "max": round(float(fit_mm.max()), 2)}},
        "matched": {k: {"matched": a, "of": b} for k, (a, b) in stats.items()},
        "filled": filled,
        "earVertices": ears,
        "landmarkAgreementMm": {"samples": SAMPLES, "median": round(float(np.median(errs)), 3),
                                "p95": round(float(np.percentile(errs, 95)), 3), "max": round(float(errs.max()), 3),
                                "byLandmark": {r["id"]: round(float(np.percentile(errs[:, k], 95)), 3) for k, r in enumerate(pairs)}},
        "largestMoveMm": round(float(move_mm), 2),
    }
    DOCS.mkdir(parents=True, exist_ok=True)
    (DOCS / "gnm.json").write_text(json.dumps(report, indent=1) + "\n")

    # ---- picture: components 0-3 at -3 and +3 s.d., GNM above, hm08 below, front
    hf = [f for f in hq if near[f].all() and (hpos[f, 1] > src[:, 1].min() - 0.08).all()]
    gf = list(skin_q[G["skin_exterior"][skin_q].all(1)])
    pics = []
    gframe = (head_centre - [0.12, 0.17, 0.05], head_centre + [0.12, 0.13, 0.17])
    hc = src.mean(0)
    hframe = (hc - [0.12, 0.17, 0.12], hc + [0.12, 0.13, 0.10])
    for k in range(4):
        for sd in (-3, 3):
            pics.append(render(gp + sd * basis[k], gf, view="front", size=300, frame=gframe, label=f"GNM {k} {sd:+d}"))
    for k in range(4):
        for sd in (-3, 3):
            pics.append(render(hpos + sd * D[k], hf, view="front", size=300, frame=hframe, label=f"hm08 {k} {sd:+d}"))
    sheet(pics, 8, "GNM's first head components at ±3 s.d.: GNM's own (top), carried onto hm08 (bottom)").save(DOCS / "gnm.png")
    print(f"carry_gnm: {K} of {len(hidx)} components ({cum[K - 1] * 100:.2f} % of the face's variance; the last moves "
          f"{rms_mm[-1]:.3f} mm rms); scale {s:.4f}, rigid fit median {np.median(fit_mm):.2f} mm; matched "
          f"{ {k: a for k, (a, b) in stats.items()} }, filled {filled}; landmarks agree median {np.median(errs):.3f} mm, "
          f"p95 {np.percentile(errs, 95):.3f} mm; {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
