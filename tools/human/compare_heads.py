"""Compare the two candidate head topologies: hm08's own head and Google's GNM Head v3 (PLAN.md Phase 1;
asset-evaluation.md §3 and §4.2). Numbers and pictures, not claims.

    node tools/py.mjs tools/human/compare_heads.py

Reads public/data/v1/npc/human/ (base.bin, the target bundles), .cache/human/helpers.npz (hm08's eyeballs) and
.cache/sources/gnm-head-v3/download/gnm_head.npz (loaded without pickle). Writes docs/adam/phase-1/heads.json
and heads.png.

Both heads are measured on the same surface. hm08 is aligned to GNM by its eyeball centres (a translation and one
scale). hm08's head is everything above GNM's open neck edge and inside its outline. Each outer hm08 head vertex (one
that faces the way GNM's skin faces where it lands, within 10 mm of it) moves to the closest point on GNM's outer skin
and takes GNM's region labels. Both meshes then carry the same face and only the vertex layout differs.
  density      outer skin vertices per cm² of GNM's region, and the median edge (each mesh's own), in the eyelids
               (orbital), lips, nostrils (nose), ears, brows, cheeks and the face mask, from GNM's own vertex groups;
               the whole head on each mesh's own surface.
  detail       five GNM identity samples (seed 7, the 170 head components, coefficients N(0, 1)). hm08's head is
               wrapped onto each sample. The measure is the distance from each GNM face vertex (the face mask, which
               has holes for the eyes and mouth, plus the eyelid, lip, nose, brow and cheek regions) to the wrapped hm08
               surface: how much of a face's shape hm08's vertex layout cannot carry. GNM carries its own exactly.
               Reported for every face vertex, and away from the eye and mouth openings, where a mismatch between the
               two heads' openings would otherwise count as lost detail.
  triangles    each head's own count, and the editor-level body each one gives (hm08's body below the neck seam, plus
               the head, eyes, teeth and tongue), against the 35–50k budget (PROMPT.md §11.1). The eyes, teeth and
               tongue are the plan's, MakeHuman's (sources.json); GNM's own are counted too.
  neck seam    the vertices on GNM's open neck edge, against the hm08 edges crossing it: what a stitch must bridge
  transfer     the hm08 targets that move the head, which a GNM head would need re-made on GNM's topology by a wrap

The rule was written before measuring: keep the default, GNM (PLAN.md), unless the hybrid editor body exceeds
50k triangles or GNM is not denser than hm08 in all three of the eyelids, lips and nostrils.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from hbas import read_base  # noqa: E402
from makehuman import read_obj  # noqa: E402
from htgt import read_bundle  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
HELPERS = ROOT / ".cache/human/helpers.npz"
GNM = ROOT / ".cache/sources/gnm-head-v3/download/gnm_head.npz"
MH_PARTS = ROOT / ".cache/sources/makehuman-system-assets/x"  # the plan's eyes, teeth and tongue (sources.json)
MH_SMALL = ["eyes/high-poly/high-poly.obj", "teeth/teeth_base/teeth_base.obj", "tongue/tongue01/tongue01.obj"]
OUT = ROOT / "docs/adam/phase-1"
SEED, SAMPLES = 7, 5
BUDGET = (35_000, 50_000)
HALF_WIDTH_M = 0.095  # the head and ears lie within this of the middle; hm08's shoulders lie outside it
LABEL_M = 0.010  # an hm08 vertex takes GNM's region labels when it lies this close to GNM's skin
OPENING_M = 0.004  # "away from the openings": this far from any open skin edge
REGIONS = {  # report name -> GNM vertex groups (union)
    "eyelids (orbital)": ["left_orbital_region", "right_orbital_region"],
    "lips (vermilion)": ["upper_lip", "lower_lip"],
    "lip regions": ["upper_lip_region", "lower_lip_region"],
    "nostrils (nose)": ["nose_region"],
    "ears": ["ears"],
    "brows": ["left_brow_region", "middle_brow_region", "right_brow_region"],
    "cheeks": ["left_cheek_region", "right_cheek_region"],
    "face mask": ["hockey_mask"],
    "whole head": ["skin_exterior"],
}
KEY = ("eyelids (orbital)", "lips (vermilion)", "nostrils (nose)")


# ---- geometry helpers
def closest_on_tris(p, a, b, c):
    """closest points on triangles (a, b, c) to p, elementwise (Ericson, Real-Time Collision Detection §5.1.5)"""
    ab, ac = b - a, c - a
    ap, bp, cp = p - a, p - b, p - c
    d1, d2 = (ab * ap).sum(-1), (ac * ap).sum(-1)
    d3, d4 = (ab * bp).sum(-1), (ac * bp).sum(-1)
    d5, d6 = (ab * cp).sum(-1), (ac * cp).sum(-1)
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2

    def safe(x):
        return np.where(np.abs(x) < 1e-30, 1e-30, x)
    den = safe(va + vb + vc)
    out = a + ab * (vb / den)[..., None] + ac * (vc / den)[..., None]  # inside the face
    # lowest priority first, so the vertex regions win, as in Ericson's order
    m = (va <= 0) & (d4 - d3 >= 0) & (d5 - d6 >= 0)
    out = np.where(m[..., None], b + (c - b) * ((d4 - d3) / safe((d4 - d3) + (d5 - d6)))[..., None], out)
    m = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
    out = np.where(m[..., None], a + ac * (d2 / safe(d2 - d6))[..., None], out)
    out = np.where(((d6 >= 0) & (d5 <= d6))[..., None], c, out)
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
    out = np.where(m[..., None], a + ab * (d1 / safe(d1 - d3))[..., None], out)
    out = np.where(((d3 >= 0) & (d4 <= d3))[..., None], b, out)
    out = np.where(((d1 <= 0) & (d2 <= 0))[..., None], a, out)
    return out


class Surface:
    """closest-point queries on a triangle soup"""

    def __init__(self, pos: np.ndarray, tris: np.ndarray):
        self.tris = tris
        self.a, self.b, self.c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
        self.tree = cKDTree((self.a + self.b + self.c) / 3)

    def closest(self, p: np.ndarray, k: int = 16):
        _, j = self.tree.query(p, k=k)
        q = closest_on_tris(p[:, None, :], self.a[j], self.b[j], self.c[j])
        d = np.linalg.norm(q - p[:, None, :], axis=-1)
        i = d.argmin(1)
        r = np.arange(len(p))
        return q[r, i], d[r, i], j[r, i]


def quads_to_tris(q: np.ndarray) -> np.ndarray:
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def edges_of(q: np.ndarray) -> np.ndarray:
    e = np.concatenate([q[:, [k, (k + 1) % 4]] for k in range(4)])
    return np.sort(e, 1)


def open_loops(q: np.ndarray, pos: np.ndarray) -> list[np.ndarray]:
    """the open edges of a quad mesh, grouped into connected loops (vertex index arrays)"""
    e, n = np.unique(edges_of(q), axis=0, return_counts=True)
    e = e[n == 1]
    parent = {}

    def find(x):
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for a, b in e:
        parent[find(int(a))] = find(int(b))
    groups: dict[int, list[int]] = {}
    for v in np.unique(e):
        groups.setdefault(find(int(v)), []).append(int(v))
    return [np.array(g) for g in groups.values()]


def vertex_area(pos: np.ndarray, tris: np.ndarray, n: int) -> np.ndarray:
    """a third of each incident triangle's area, per vertex (m²)"""
    ar = 0.5 * np.linalg.norm(np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]]), axis=1)
    out = np.zeros(n)
    for k in range(3):
        np.add.at(out, tris[:, k], ar / 3)
    return out


def vertex_normals(pos: np.ndarray, tris: np.ndarray, n: int) -> np.ndarray:
    fn = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
    vn = np.zeros((n, 3))
    for k in range(3):
        np.add.at(vn, tris[:, k], fn)
    return vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)


def outward(q: np.ndarray, pos: np.ndarray, centre: np.ndarray) -> np.ndarray:
    """reverse the winding if most faces point inward (the renderer wants counter-clockwise fronts)"""
    t = quads_to_tris(q)
    n = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
    c = pos[t].mean(1) - centre
    return q if np.mean(np.sum(n * c, 1) > 0) >= 0.5 else q[:, ::-1].copy()


def stats_mm(d: np.ndarray) -> dict:
    if len(d) == 0:
        return {"n": 0}
    return {"n": int(len(d)), "median": round(float(np.median(d)) * 1e3, 3), "p95": round(float(np.percentile(d, 95)) * 1e3, 3),
            "max": round(float(d.max()) * 1e3, 3)}


def main() -> None:
    # ---- GNM
    z = np.load(GNM, allow_pickle=False)
    gp = z["template_vertex_positions"].astype(np.float64)
    gq = z["quads"].astype(np.int64)
    G = {str(nm): z["vertex_groups"][k] > 0.5 for k, nm in enumerate(z["vertex_group_names"])}
    joint = {str(nm): p for nm, p in zip(z["joint_names"], z["template_joint_positions"].astype(np.float64))}
    ng = len(gp)
    in_all = lambda mask, q: mask[q].all(1)  # noqa: E731
    head_centre = gp[G["skin"]].mean(0)
    gq = outward(gq, gp, head_centre)
    comp = {}
    for nm in [str(c) for c in z["mesh_component_names"]]:
        m = in_all(G[nm], gq)
        comp[nm] = {"vertices": int(G[nm].sum()), "quads": int(m.sum()), "triangles": int(2 * m.sum())}
    skin_q = gq[in_all(G["skin"], gq)]
    g_loops = open_loops(skin_q, gp)
    neck_loop = min(g_loops, key=lambda l: gp[l, 1].mean())
    ext = G["skin_exterior"]
    se = edges_of(skin_q)
    margin = np.zeros(ng, bool)
    margin[se[ext[se[:, 0]] != ext[se[:, 1]]].ravel()] = True
    g_open = np.unique(np.concatenate([np.flatnonzero(margin & ext)] + [l for l in g_loops if l is not neck_loop]))

    # ---- hm08, aligned to GNM by the eyeball centres
    base = read_base(PACK / "base.bin")
    hraw = base["pos"].astype(np.float64)
    if any(len(f) != 4 for f in base["faces"]):
        sys.exit("hm08 base is expected to be all quads")
    hq = np.array(base["faces"], np.int64)
    nh = len(hraw)
    hz = np.load(HELPERS, allow_pickle=False)
    hpos, hfaces, hgroup = hz["pos"].astype(np.float64), hz["faces"], hz["group"]

    def helper_verts(name: str) -> np.ndarray:
        v = np.unique(hfaces[hgroup == name])
        return v[v >= 0]
    h_l, h_r = hpos[helper_verts("joint-l-eye")].mean(0), hpos[helper_verts("joint-r-eye")].mean(0)
    g_l, g_r = joint["left_eye"], joint["right_eye"]
    scale = float(np.linalg.norm(g_l - g_r) / np.linalg.norm(h_l - h_r))
    shift_from, shift_to = (h_l + h_r) / 2, (g_l + g_r) / 2

    def align(p):
        return (p - shift_from) * scale + shift_to
    hp = align(hraw)  # hm08's winding is already counter-clockwise (base.png)

    # ---- hm08's head, cut by topology: everything above GNM's open neck edge and inside its outline, so the cranium
    # counts however far hm08's skull sits from GNM's
    nl = gp[neck_loop]
    ncen = nl.mean(0)
    normal = np.linalg.svd(nl - ncen)[2][2]
    normal = normal if normal[1] > 0 else -normal
    ax1 = np.cross(normal, [0.0, 0.0, 1.0])
    ax1 /= np.linalg.norm(ax1)
    ax2 = np.cross(normal, ax1)

    def polar(p):
        r = p - ncen
        x, y = r @ ax1, r @ ax2
        return np.arctan2(y, x), np.hypot(x, y), r @ normal
    la, lr, _ = polar(nl)
    o = np.argsort(la)
    ha_, hr_, hh_ = polar(hp)
    inside = hr_ < np.interp(ha_, la[o], lr[o], period=2 * np.pi) * 1.02
    is_head = (hh_ > 0) & (inside | (np.abs(hp[:, 0] - ncen[0]) < HALF_WIDTH_M))  # the outline only cuts the shoulders
    head_q = hq[is_head[hq].all(1)]
    head_t = quads_to_tris(head_q)
    used = np.unique(head_q)

    # ---- hm08's outer head on GNM's outer skin. A vertex is labelled (given GNM's regions) when it faces the same way
    # as GNM's skin where it lands and lies within LABEL_M of it: hm08's mouth lining and the back of its sockets stay out
    ext_q = skin_q[in_all(ext, skin_q)]
    ext_t = quads_to_tris(ext_q)
    g_ext = Surface(gp, ext_t)
    wrap, dist, tri = g_ext.closest(hp[used])
    hn = vertex_normals(hp, quads_to_tris(hq), nh)[used]
    gn = np.cross(g_ext.b - g_ext.a, g_ext.c - g_ext.a)[tri]
    gn /= np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-12)
    keep = (np.sum(hn * gn, 1) > 0.3) & (dist < LABEL_M)
    lab = used[keep]
    is_lab = np.zeros(nh, bool)
    is_lab[lab] = True
    ext_idx = np.flatnonzero(ext)
    near = np.full(nh, -1)
    near[lab] = ext_idx[cKDTree(gp[ext_idx]).query(wrap[keep])[1]]
    hw = hp.copy()
    hw[lab] = wrap[keep]  # hm08's outer head on GNM's surface
    g_varea = vertex_area(gp, ext_t, ng)

    # ---- density by region: both counts over the same GNM area (hm08's labelled vertices lie on that surface)
    g_edges = edges_of(ext_q)
    h_edges = edges_of(head_q)
    density = {}
    for name, groups in REGIONS.items():
        R = np.zeros(ng, bool)
        for g in groups:
            R |= G[g]
        R &= ext
        if name == "whole head":  # each on its own surface
            ga = float(g_varea[R].sum())
            ha = float(vertex_area(hp, head_t, nh)[used].sum())
            hR = is_head.copy()
        else:
            hR = is_lab & (near >= 0) & R[np.maximum(near, 0)]
            ga = ha = float(g_varea[R].sum())
        ge = g_edges[R[g_edges].all(1)]
        he = h_edges[hR[h_edges].all(1)]
        gl = np.linalg.norm(gp[ge[:, 0]] - gp[ge[:, 1]], axis=1)
        hl = np.linalg.norm(hp[he[:, 0]] - hp[he[:, 1]], axis=1)
        density[name] = {
            "gnm": {"vertices": int(R.sum()), "areaCm2": round(ga * 1e4, 2), "perCm2": round(R.sum() / (ga * 1e4), 2),
                    "edgeMedianMm": round(float(np.median(gl)) * 1e3, 2) if len(gl) else None},
            "hm08": {"vertices": int(hR.sum()), "areaCm2": round(ha * 1e4, 2),
                     "perCm2": round(hR.sum() / (ha * 1e4), 2) if ha else None,
                     "edgeMedianMm": round(float(np.median(hl)) * 1e3, 2) if len(hl) else None},
        }
        d = density[name]
        d["ratio"] = round(d["gnm"]["perCm2"] / d["hm08"]["perCm2"], 2) if d["hm08"]["perCm2"] else None

    # ---- detail: five GNM identities, hm08 wrapped onto each
    names = [str(n) for n in z["identity_names"]]
    hidx = [k for k, n in enumerate(names) if n.startswith("head_")]
    basis = z["vertex_identity_basis"][hidx].astype(np.float64)
    rng = np.random.default_rng(SEED)
    face = G["hockey_mask"].copy()  # a goalie's mask: holes for the eyes and mouth, so add the regions round them
    for name in ("eyelids (orbital)", "lip regions", "lips (vermilion)", "nostrils (nose)", "brows", "cheeks"):
        for g in REGIONS[name]:
            face |= G[g]
    face &= G["skin_exterior"]
    d_open, _ = cKDTree(gp[g_open]).query(gp)
    away = face & (d_open > OPENING_M)
    lab_t = quads_to_tris(head_q[is_lab[head_q].all(1)])
    detail, heat_samples = [], []
    for s in range(SAMPLES):
        coef = rng.standard_normal(len(hidx))
        S = gp + np.tensordot(coef, basis, 1)
        hs = hw.copy()
        hs[lab] = Surface(S, ext_t).closest(hw[lab])[0]
        h_surface = Surface(hs, lab_t)
        dv = np.zeros(ng)
        dv[face] = h_surface.closest(S[face])[1]
        row = {"sample": s, "rmsFromMeanMm": round(float(np.sqrt(((S - gp)[G["skin"]] ** 2).sum(1).mean())) * 1e3, 2),
               "face": stats_mm(dv[face]), "awayFromOpenings": stats_mm(dv[away])}
        for name in KEY:
            R = np.zeros(ng, bool)
            for g in REGIONS[name]:
                R |= G[g]
            row[name] = stats_mm(dv[R & away])
        detail.append(row)
        heat_samples.append((S, hs, dv))

    # ---- triangles and the editor-level body
    hm_tris = 2 * len(hq)
    hm_head_tris = 2 * len(head_q)
    gnm_small = sum(comp[k]["triangles"] for k in comp if k != "skin")
    mh_small = {f: sum(len(q) - 2 for q in read_obj(MH_PARTS / f).faces) for f in MH_SMALL}
    small = sum(mh_small.values())
    gnm_head_tris = comp["skin"]["triangles"]
    hybrid = hm_tris - hm_head_tris + gnm_head_tris + small
    hm_only = hm_tris + small
    triangles = {
        "gnmTotal": int(len(z["triangles"])), "gnmComponents": comp, "gnmSkin": gnm_head_tris,
        "hm08Body": hm_tris, "hm08HeadOnGnmCoverage": hm_head_tris, "hm08HeadVertices": int(len(used)),
        "smallParts": {"makehuman": mh_small, "makehumanTotal": small, "gnmTotal": gnm_small},
        "editorBody": {"hm08": hm_only, "hybridGnmHead": hybrid, "hybridWithGnmSmallParts": hybrid - small + gnm_small,
                       "budget": list(BUDGET), "hybridWithinBudget": bool(hybrid <= BUDGET[1])},
    }

    # ---- the neck seam
    he_all = edges_of(hq)
    side_a = (hp[he_all[:, 0]] - ncen) @ normal
    side_b = (hp[he_all[:, 1]] - ncen) @ normal
    mid = (hp[he_all[:, 0]] + hp[he_all[:, 1]]) / 2
    radius = np.linalg.norm((nl - ncen) - np.outer((nl - ncen) @ normal, normal), axis=1).max()
    rad_mid = np.linalg.norm((mid - ncen) - np.outer((mid - ncen) @ normal, normal), axis=1)
    crossing = (np.sign(side_a) != np.sign(side_b)) & (rad_mid < radius * 1.3)
    neck = {"gnmNeckEdgeVertices": int(len(neck_loop)), "hm08EdgesCrossing": int(crossing.sum()),
            "heightBelowEyesMm": round(float((g_l[1] + g_r[1]) / 2 - ncen[1]) * 1e3, 1),
            "tiltDeg": round(float(np.degrees(np.arccos(abs(normal[1])))), 1)}

    # ---- the targets a GNM head would need re-made
    head_mask = is_head
    man = json.loads((PACK / "human.json").read_text())
    moves_head, moves_only_head, head_moves, all_moves = 0, 0, 0, 0
    for b in man["bundles"]:
        _, rows = read_bundle(PACK / b["file"])
        for idx, _ in rows:
            h = head_mask[idx]
            moves_head += bool(h.any())
            moves_only_head += bool(len(idx) and h.all())
            head_moves += int(h.sum())
            all_moves += len(idx)
    transfer = {"targets": man["totals"]["targets"], "touchHead": moves_head, "headOnly": moves_only_head,
                "headShareOfMoves": round(head_moves / max(all_moves, 1), 3)}

    # ---- decision, by the rule in the docstring
    denser = {k: bool(density[k]["ratio"] and density[k]["ratio"] > 1) for k in KEY}
    keep_gnm = all(denser.values()) and hybrid <= BUDGET[1]
    decision = {"rule": "keep GNM unless the hybrid editor body exceeds 50k triangles or GNM is not denser in eyelids, "
                        "lips and nostrils", "gnmDenser": denser, "hybridTriangles": hybrid,
                "head": "GNM" if keep_gnm else "hm08",
                "because": ([] if hybrid <= BUDGET[1] else [f"the hybrid editor body is {hybrid} triangles, over {BUDGET[1]}"])
                + [f"GNM is not denser in {k}" for k, v in denser.items() if not v]}

    result = {"alignment": {"by": "eyeball centres", "scale": round(scale, 4)}, "labelMm": LABEL_M * 1e3, "hm08LabelledVertices": int(len(lab)),
              "density": density, "detail": detail, "triangles": triangles, "neck": neck,
              "transfer": transfer, "decision": decision}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "heads.json").write_text(json.dumps(result, indent=1) + "\n")

    # ---- pictures
    g_faces = skin_q
    eye_parts = gq[in_all(G["left_eye"], gq)]

    def box(centre, half):
        return np.asarray(centre) - half, np.asarray(centre) + half

    def crop(q, pos, b):
        lo, hi = b
        inside = ((pos[q] >= lo) & (pos[q] <= hi)).all(2).any(1)
        return q[inside]
    head_box = (gp[G["skin"]].min(0) - 0.005, gp[G["skin"]].max(0) + 0.005)
    eye_box = box(joint["left_eye"] + [0, 0, 0.012], np.array([0.024, 0.018, 0.02]))
    lips = gp[G["upper_lip"] | G["lower_lip"]]
    mouth_box = box(lips.mean(0), np.array([0.034, 0.022, 0.025]))
    nose = gp[G["nose_region"]]
    nose_box = box(nose.mean(0) + [0, -0.008, 0], np.array([0.026, 0.026, 0.03]))
    S1 = 300
    views = [("front", 0, head_box, "front"), ("34", 0, head_box, "34"), ("34", 0, eye_box, "left eye"),
             ("front", 0, mouth_box, "mouth"), ("front", -40, nose_box, "nostrils, from below")]
    imgs = []
    for who, pos, faces, extra in (("GNM", gp, g_faces, eye_parts), ("hm08", hp, hq, None)):
        for view, pitch, b, label in views:
            q = crop(faces, pos, b) if b is not head_box else faces
            if who == "hm08" and b is head_box:
                q = head_q
            if label == "left eye" and extra is not None:
                q = np.concatenate([q, crop(extra, pos, b)])
            imgs.append(render(pos, q, view, S1, wire=True, frame=b, pitch=pitch, label=f"{who} {label}"))
    top = 2e-3  # heat scale: 0..2 mm
    for s, (S, hs, dv) in enumerate(heat_samples[:3]):
        imgs.append(render(S, g_faces, "front" if s != 1 else "34", S1, values=dv / top, frame=head_box,
                           label=f"sample {s}: hm08 misses (0-2 mm)"))
    S, hs, dv = heat_samples[0]
    imgs.append(render(S, crop(g_faces, gp, eye_box), "34", S1, values=dv / top, frame=eye_box, label="sample 0 eye"))
    imgs.append(render(S, crop(g_faces, gp, mouth_box), "front", S1, values=dv / top, frame=mouth_box, label="sample 0 mouth"))
    sheet(imgs, 5, "head topology: GNM (row 1) and hm08 aligned to it (row 2); row 3, how far each GNM sample's face "
                   "lies from hm08 wrapped onto it").save(OUT / "heads.png")

    # ---- print
    print(f"aligned by the eyeball centres, scale {scale:.4f}; hm08 head {len(used)} vertices, {hm_head_tris} triangles")
    print(f"{'region':20s} {'GNM v':>7s} {'/cm²':>6s} {'edge':>6s} | {'hm08 v':>7s} {'/cm²':>6s} {'edge':>6s} | ratio")
    for name, d in density.items():
        g, h = d["gnm"], d["hm08"]
        print(f"{name:20s} {g['vertices']:7d} {g['perCm2']:6.1f} {g['edgeMedianMm'] or 0:6.2f} | {h['vertices']:7d} "
              f"{h['perCm2'] or 0:6.1f} {h['edgeMedianMm'] or 0:6.2f} | {d['ratio']}")
    for row in detail:
        print(f"sample {row['sample']} (rms {row['rmsFromMeanMm']} mm from the mean): face {row['face']}, away "
              f"{row['awayFromOpenings']}; " + "; ".join(f"{k.split()[0]} {row[k]}" for k in KEY))
    print("triangles:", json.dumps(triangles["editorBody"]), "GNM skin", gnm_head_tris, "small parts", small, "(GNM's", gnm_small, ")")
    print("neck:", neck)
    print("transfer:", transfer)
    print("decision:", decision["head"], "because" if decision["because"] else "", "; ".join(decision["because"]))


if __name__ == "__main__":
    main()
