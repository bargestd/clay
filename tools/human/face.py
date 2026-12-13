"""The face's parts and data (Phase 5, ADR-0009): the eyes, teeth, tongue and lashes fitted to the body the way
MakeHuman fits its proxies, the landmarks, and the features the Transform tool moves.

    node tools/py.mjs tools/human/face.py

- **The parts** are MakeHuman's system assets (CC0): the high-poly eyes, the base teeth, the tongue and the four lash
  sets. Each vertex hangs from up to three hm08 vertices (weights, plus an offset scaled by three of the head's
  spans), as in MakeHuman's .mhclo files. Most of those are helper vertices, which the pack drops; their moves per pack
  target ride in face-parts.htgt (like the joints in rig-joints.htgt), so a part follows every target the body does,
  GNM's identity components included. The parts' skin weights are their reference vertices' (MakeHuman's own).
- **Checked:** each part fitted at the base against its own .obj: the tongue and lash sets 02-04 land on it exactly; the
  eyes' and teeth's .obj are stored at another size and place, so their shape is checked (a scale and shift per axis).

Writes into public/data/v1/npc/human/:
  face.json          landmarks, features, parts (counts, byte ranges, scale references, material, texture)
  face-parts.bin     per part: references, weights, offsets, UVs, triangles, skin (HWGT's layout)
  face-parts.htgt    the helper slots' moves per pack target (HTGT v1 over the slots, the pack's target order)
  face-*.jpg|png     the parts' textures, downscaled
and docs/adam/phase-5/parts.png.
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

from hbas import read_base  # noqa: E402
from htgt import Target, write_bundle  # noqa: E402
from makehuman import TO_M  # noqa: E402
from picture import render, sheet  # noqa: E402
from rig import pack_targets, quantise_weights  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
ASSETS = ROOT / ".cache/sources/makehuman-system-assets/x"
HELPERS = ROOT / ".cache/human/helpers.npz"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
MHW = ROOT / ".cache/sources/makehuman-repo/repo/makehuman/data/rigs/default_weights.mhw"
DOCS = ROOT / "docs/adam/phase-5"
SOURCE_ID = "makehuman-system-assets"
MAGIC, VERSION = b"HFPT", 1
SHAPE_MAX_MM = 6.0  # lashes-01 hangs a few tips from one helper each, 5.5 mm from where its .obj has them
REGION_MIN_M = 5e-5  # a vertex a region's controls move less than 0.05 mm is not in that region
# a region's landmarks as lines (the points between neighbours count too) and its reach from them, m
REGION_REACH = {
    "brow": ([["brow-outer-l", "brow-mid-l", "brow-inner-l", "glabella", "brow-inner-r", "brow-mid-r", "brow-outer-r"]], 0.018),
    "eyes": ([["eye-outer-l", "lid-upper-l", "eye-inner-l", "lid-lower-l", "eye-outer-l"],
              ["eye-outer-r", "lid-upper-r", "eye-inner-r", "lid-lower-r", "eye-outer-r"]], 0.014),
    "nose": ([["nasion", "nose-tip", "nose-wing-l", "subnasale", "nose-wing-r", "nose-tip"]], 0.016),
    "cheeks": ([["cheekbone-l", "cheek-l"], ["cheekbone-r", "cheek-r"]], 0.026),
    "mouth": ([["mouth-corner-l", "bow-peak-l", "upper-lip", "bow-peak-r", "mouth-corner-r", "lower-lip", "mouth-corner-l"], ["stomion"]], 0.014),
    "jaw": ([["jaw-angle-l", "jaw-mid-l", "chin", "jaw-mid-r", "jaw-angle-r"]], 0.022),
    "chin": ([["chin-fold", "chin", "menton"]], 0.020),
    "ears": ([["ear-top-l", "ear-lobe-l"], ["ear-top-r", "ear-lobe-r"]], 0.024),
}
REGION_SMOOTH = 4  # passes of the region labels' majority filter
SLOT_DROP = 1e-6  # m: a helper slot's move under a micrometre is left out of a target

# (part id, .mhclo, its texture, the texture's size, kind). Kinds: what the editor draws it with
PARTS = [
    ("eyes", "eyes/high-poly/high-poly.mhclo", "eyes/materials/brown_eye.png", 512, "eyes"),
    ("teeth", "teeth/teeth_base/teeth_base.mhclo", "teeth/teeth_base/teeth.png", 512, "teeth"),
    ("tongue", "tongue/tongue01/tongue01.mhclo", "tongue/tongue01/tongue01_diffuse.png", 256, "tongue"),
    ("lashes-01", "eyelashes/eyelashes01/eyelashes01.mhclo", "eyelashes/eyelashes01/eyelashes01.png", 256, "lashes"),
    ("lashes-02", "eyelashes/eyelashes02/eyelashes02.mhclo", "eyelashes/eyelashes02/eyelashes02.png", 256, "lashes"),
    ("lashes-03", "eyelashes/eyelashes03/eyelashes03.mhclo", "eyelashes/eyelashes03/eyelashes03.png", 256, "lashes"),
    ("lashes-04", "eyelashes/eyelashes04/eyelashes04.mhclo", "eyelashes/eyelashes04/eyelashes04.png", 256, "lashes"),
]

# the Transform tool's features: each moves, scales and turns its landmarks together (ADR-0009). "mirror": the
# feature's twin on the other side, moved mirrored while symmetry is on
FEATURES = [
    ("eye-l", "Eye", ["eye-inner-l", "eye-outer-l", "lid-upper-l", "lid-lower-l"], "eye-r"),
    ("eye-r", "Eye", ["eye-inner-r", "eye-outer-r", "lid-upper-r", "lid-lower-r"], "eye-l"),
    ("brow-l", "Brow", ["brow-inner-l", "brow-mid-l", "brow-outer-l"], "brow-r"),
    ("brow-r", "Brow", ["brow-inner-r", "brow-mid-r", "brow-outer-r"], "brow-l"),
    ("nose", "Nose", ["nasion", "nose-tip", "subnasale", "nose-wing-l", "nose-wing-r"], None),
    ("mouth", "Mouth", ["upper-lip", "stomion", "lower-lip", "mouth-corner-l", "mouth-corner-r", "bow-peak-l", "bow-peak-r"], None),
    ("chin", "Chin", ["chin-fold", "chin", "menton"], None),
    ("jaw", "Jaw", ["jaw-angle-l", "jaw-angle-r", "jaw-mid-l", "jaw-mid-r", "menton", "chin"], None),
    ("cheek-l", "Cheek", ["cheekbone-l", "zygoma-l", "cheek-l", "buccal-l"], "cheek-r"),
    ("cheek-r", "Cheek", ["cheekbone-r", "zygoma-r", "cheek-r", "buccal-r"], "cheek-l"),
    ("ear-l", "Ear", ["ear-top-l", "ear-lobe-l"], "ear-r"),
    ("ear-r", "Ear", ["ear-top-r", "ear-lobe-r"], "ear-l"),
    ("forehead", "Forehead", ["forehead", "glabella", "temple-l", "temple-r"], None),
]


def read_mhclo(path: Path) -> dict:
    """a proxy: its .obj, the three scale references and one reference line per .obj vertex"""
    out = {"scale": {}, "refs": [], "w": [], "off": []}
    in_verts = False
    for line in path.read_text().splitlines():
        t = line.split()
        if not t or t[0].startswith("#"):
            continue
        if in_verts:
            try:
                nums = [float(x) for x in t]
            except ValueError:
                pass  # a keyword line inside the section (MakeHuman reads them anywhere)
            else:
                if len(nums) == 1:
                    out["refs"].append([int(nums[0])] * 3)
                    out["w"].append([1.0, 0.0, 0.0])
                    out["off"].append([0.0, 0.0, 0.0])
                elif len(nums) == 9:
                    out["refs"].append([int(x) for x in nums[:3]])
                    out["w"].append(nums[3:6])
                    out["off"].append(nums[6:9])
                else:
                    raise SystemExit(f"{path.name}: a reference line of {len(nums)} numbers")
                continue
        if t[0] == "obj_file":
            out["obj"] = path.parent / t[1]
        elif t[0] in ("x_scale", "y_scale", "z_scale"):
            out["scale"][t[0][0]] = (int(t[1]), int(t[2]), float(t[3]))
        elif t[0] == "verts":
            in_verts = True
        elif t[0] == "delete_verts":
            raise SystemExit(f"{path.name}: delete_verts is not read")
    return out


def read_obj(path: Path) -> tuple[np.ndarray, np.ndarray, list[list[tuple[int, int]]]]:
    v, vt, faces = [], [], []
    for line in path.read_text().splitlines():
        t = line.split()
        if not t:
            continue
        if t[0] == "v":
            v.append([float(x) for x in t[1:4]])
        elif t[0] == "vt":
            vt.append([float(x) for x in t[1:3]])
        elif t[0] == "f":
            corners = []
            for c in t[1:]:
                a = c.split("/")
                corners.append((int(a[0]) - 1, int(a[1]) - 1 if len(a) > 1 and a[1] else 0))
            faces.append(corners)
    return np.array(v), np.array(vt), faces


def fit(P: np.ndarray, part: dict) -> np.ndarray:
    """MakeHuman's proxy fit: the weighted references plus the offset scaled by the head's spans now"""
    s = np.array([abs(P[a, k] - P[b, k]) / den for k, (a, b, den) in enumerate(part["spans"])])
    return (P[part["refs"]] * part["w"][..., None]).sum(1) + part["off"] * s


def main() -> None:
    t0 = time.time()
    man = json.loads((PACK / "human.json").read_text())
    sx = np.array([-1.0 if man["base"]["xFlipped"] else 1.0, 1.0, 1.0])
    hz = np.load(HELPERS, allow_pickle=False)
    full = hz["pos"].astype(np.float64)
    n_body = int(hz["n_body"])
    base = read_base(PACK / "base.bin")
    if np.abs(base["pos"] - full[:n_body]).max() > 1e-5:
        raise SystemExit("face.py: helpers.npz and base.bin disagree")
    rig = json.loads((PACK / "rig.json").read_text())
    bone_ix = {b["name"]: k for k, b in enumerate(rig["bones"])}
    mhw = json.loads(MHW.read_text())["weights"]
    vw: dict[int, dict[int, float]] = {}

    # ---- the parts
    parts = []
    for pid, clo, tex, size, kind in PARTS:
        c = read_mhclo(ASSETS / clo)
        v, vt, faces = read_obj(c["obj"])
        if len(v) != len(c["refs"]):
            raise SystemExit(f"{pid}: {len(v)} .obj vertices, {len(c['refs'])} reference lines")
        spans = [(c["scale"][k][0], c["scale"][k][1], c["scale"][k][2] * TO_M) for k in "xyz"]
        p = {"id": pid, "kind": kind, "refs": np.array(c["refs"], np.int64), "w": np.array(c["w"]),
             "off": np.array(c["off"]) * TO_M * sx, "spans": spans, "obj": v * TO_M * sx + [0.0, man["base"]["liftM"], 0.0],
             "uv": vt, "tex": tex, "size": size}
        if sx[0] < 0:
            faces = [list(reversed(f)) for f in faces]
        tris = []
        for f in faces:
            for k in range(1, len(f) - 1):
                tris.append([f[0], f[k], f[k + 1]])
        p["tris"] = np.array(tris, np.int64)  # (t, 3, 2): (vertex, uv) corners
        # the eyes' cornea shell is drawn see-through in MakeHuman (its texture's alpha is 0 there); saved as a jpg it
        # would be an opaque black lid over the eyeball, so it is left out: the eyeball's clearcoat gives the wet
        # highlight, and Phase 6 (eyes) brings a refracting cornea of its own
        p["seeThrough"] = 0
        if kind == "eyes":
            alpha = np.asarray(Image.open(ASSETS / tex).convert("RGBA"))[:, :, 3]
            uv = vt[p["tris"][:, :, 1]].mean(1)
            h, w = alpha.shape
            a = alpha[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
            p["seeThrough"] = int((a < 128).sum())
            p["tris"] = p["tris"][a >= 128]
        rest = fit(full, p)
        p["restErrMm"] = float(np.linalg.norm(rest - p["obj"], axis=1).max() * 1e3)
        # the eyes' and teeth's .obj are stored at another size and place (their spans are not 1 at the base): their
        # shape is checked instead, after a scale and shift per axis
        shape = 0.0
        for k in range(3):
            A = np.stack([p["obj"][:, k], np.ones(len(rest))], 1)
            sol = np.linalg.lstsq(A, rest[:, k], rcond=None)[0]
            shape = max(shape, float(np.abs(A @ sol - rest[:, k]).max()))
        p["shapeErrMm"] = shape * 1e3
        if p["shapeErrMm"] > SHAPE_MAX_MM:
            raise SystemExit(f"{pid}: fitted at the base, {p['shapeErrMm']:.2f} mm off its .obj's shape")
        parts.append(p)

    # ---- helper slots: every helper vertex a part hangs from (body vertices are read from the body)
    used = sorted({int(x) for p in parts for x in p["refs"].ravel() if x >= n_body}
                  | {a for p in parts for a, b, _ in p["spans"] if a >= n_body} | {b for p in parts for a, b, _ in p["spans"] if b >= n_body})
    slot = {v: k for k, v in enumerate(used)}
    ext = lambda x: x if x < n_body else n_body + slot[x]  # noqa: E731
    order = [t["name"] for b in man["bundles"] for t in b["targets"]]
    src = pack_targets(len(full), n_body, [np.array([v]) for v in used], float(sx[0]))
    missing = [n for n in order if n not in src]
    if missing:
        raise SystemExit(f"face.py: {len(missing)} pack targets have no source: {missing[:4]}")
    st = []
    for name in order:
        d = src[name][1]
        keep = np.abs(d).max(1) >= SLOT_DROP
        st.append(Target(np.flatnonzero(keep), d[keep]))
    info = write_bundle(PACK / "face-parts.htgt", st, len(used), man["base"]["check"])

    # ---- the skin: a part vertex's weights are its references' (MakeHuman's)
    need = {int(x) for p in parts for x in p["refs"].ravel()}
    for bone, items in mhw.items():
        for vtx, w in items:
            if vtx in need:
                vw.setdefault(vtx, {})[bone_ix[bone]] = vw.get(vtx, {}).get(bone_ix[bone], 0.0) + w

    blob = bytearray()
    rows = []
    for p in parts:
        n = len(p["refs"])
        acc = []
        for refs, ws in zip(p["refs"], p["w"]):
            d: dict[int, float] = {}
            for r, w in zip(refs, ws):
                for b, x in vw.get(int(r), {}).items():
                    d[b] = d.get(b, 0.0) + w * x
            # a reference weight outside 0..1 (some lash tips are extrapolated) can leave a bone a negative share:
            # only the positive shares are kept, as MakeHuman prunes them
            items = sorted(((b, x) for b, x in d.items() if x > 1e-6), key=lambda kv: (-kv[1], kv[0]))
            if not items:
                raise SystemExit(f"{p['id']}: a vertex with no weight")
            total = sum(x for _, x in items)
            q = quantise_weights(None, np.array([[x / total for _, x in items]]), len(items))[0]
            acc.append([(b, int(x)) for (b, _), x in zip(items, q) if x > 0])
        offsets = np.concatenate([[0], np.cumsum([len(a) for a in acc])]).astype("<u4")
        bones = np.array([b for a in acc for b, _ in a], np.uint8)
        wq = np.array([x for a in acc for _, x in a], "<u2")
        refs = np.vectorize(ext)(p["refs"]).astype("<u4")
        corners = sorted({(int(v), int(t)) for tri in p["tris"] for v, t in tri})
        sections = {
            "refs": refs.tobytes(), "weights": p["w"].astype("<f4").tobytes(), "offsets": p["off"].astype("<f4").tobytes(),
            "uv": p["uv"].astype("<f4").tobytes(), "tris": p["tris"].reshape(-1, 2).astype("<u4").tobytes(),
            "skinOffsets": offsets.tobytes(), "skinBones": bones.tobytes() + b"\0" * (-len(bones) % 4),
            "skinWeights": wq.tobytes() + b"\0" * (-2 * len(wq) % 4),
        }
        at = {}
        for k, b in sections.items():
            at[k] = [len(blob), len(b)]
            blob += b
        stem = Path(p["tex"]).stem
        img = Image.open(ASSETS / p["tex"])
        img.thumbnail((p["size"], p["size"]), Image.LANCZOS)
        if p["kind"] == "lashes":
            tex_name = f"face-{p['id']}.png"
            img.convert("RGBA").save(PACK / tex_name, optimize=True)
        else:
            tex_name = f"face-{p['kind']}.jpg"
            img.convert("RGB").save(PACK / tex_name, quality=88, optimize=True)
        rows.append({"id": p["id"], "kind": p["kind"], "vertices": n, "uvs": len(p["uv"]), "triangles": len(p["tris"]),
                     "renderVertices": len(corners), "spans": [[ext(a), ext(b), den] for a, b, den in p["spans"]],
                     "at": at, "texture": tex_name, "source": f"{Path(p['tex']).parent.as_posix()} ({stem})",
                     "restErrMm": round(p["restErrMm"], 4), "shapeErrMm": round(p["shapeErrMm"], 4),
                     "seeThroughLeftOut": p["seeThrough"]})
    # ---- each body vertex's face region (Blend's hover and pick, ADR-0009): the region whose landmarks are nearest,
    # each region's distance over its own reach, among the regions whose own face controls move the vertex at all
    regions = ["brow", "eyes", "nose", "cheeks", "mouth", "jaw", "chin", "ears"]
    lm_rows = json.loads(LANDMARKS.read_text())["landmarks"]
    lm_at = {r["id"]: full[r["vertex"]] for r in lm_rows}
    moved = np.zeros((len(regions), n_body))
    for c in man["controls"]:
        if c.get("region") in regions and c.get("kind") is None:
            k = regions.index(c["region"])
            for t in c["neg"] + c["pos"]:
                moved[k] = np.maximum(moved[k], np.linalg.norm(src[order[t]][0], axis=1))
    score = np.full((len(regions), n_body), np.inf)
    for k, r in enumerate(regions):
        lines, reach = REGION_REACH[r]
        pts = [lm_at[x] for line in lines for x in line]
        pts += [lm_at[a] + (lm_at[b] - lm_at[a]) * f for line in lines for a, b in zip(line, line[1:]) for f in (0.25, 0.5, 0.75)]
        d = np.min(np.linalg.norm(full[:n_body, None, :] - np.array(pts)[None], axis=2), axis=1)
        score[k] = np.where(moved[k] >= REGION_MIN_M, d / reach, np.inf)
    vregion = np.where(score.min(0) < 1.0, score.argmin(0), 255).astype(np.uint8)
    # the edges smoothed: a few passes of each vertex taking the label most of its ring has (itself counted twice), so
    # a region is one patch, not a ragged one (the labels pick and highlight a region; the blend is by control)
    ring: list[set[int]] = [set() for _ in range(n_body)]
    for f in base["faces"]:
        for a in f:
            ring[a].update(f)
    for _ in range(REGION_SMOOTH):
        nxt = vregion.copy()
        for v in range(n_body):
            if len(ring[v]) < 2:
                continue
            labels = [int(vregion[u]) for u in ring[v]] + [int(vregion[v])]
            vals, counts = np.unique(labels, return_counts=True)
            nxt[v] = vals[np.argmax(counts)] if counts.max() > 1 else vregion[v]
        vregion = nxt
    region_at = [len(blob), n_body]
    blob += vregion.tobytes() + b"\0" * (-n_body % 4)
    head = struct.pack("<4sHHII", MAGIC, VERSION, len(parts), n_body, man["base"]["check"] & 0xFFFFFFFF)
    (PACK / "face-parts.bin").write_bytes(head + bytes(blob))

    # ---- landmarks and features
    lm = json.loads(LANDMARKS.read_text())
    ids = [r["id"] for r in lm["landmarks"]]
    for fid, _, members, _ in FEATURES:
        missing = [m for m in members if m not in ids]
        if missing:
            raise SystemExit(f"face.py: feature {fid} names unknown landmarks {missing}")
    face = {
        "version": 1, "tool": "tools/human/face.py",
        "landmarks": [{"id": r["id"], "twin": r["twin"], "vertex": r["vertex"]} for r in lm["landmarks"]],
        "landmarkText": lm["what"],
        "features": [{"id": f, "title": t, "landmarks": m, "mirror": mi} for f, t, m, mi in FEATURES],
        "parts": rows,
        "regions": {"names": regions, "at": region_at, "none": 255,
                    "counts": {r: int((vregion == k).sum()) for k, r in enumerate(regions)}},
        "slots": {"count": len(used), "helpers": used, "base": [[round(float(x), 7) for x in full[v]] for v in used],
                  "file": "face-parts.htgt", "bytes": info["bytes"], "sha256": hashlib.sha256((PACK / "face-parts.htgt").read_bytes()).hexdigest(),
                  "targets": len(order)},
        "bin": {"file": "face-parts.bin", "magic": MAGIC.decode(), "version": VERSION, "header": 16,
                "sha256": hashlib.sha256((PACK / "face-parts.bin").read_bytes()).hexdigest()},
        "files": {name: {"sources": [SOURCE_ID]} for name in ["face-parts.bin", "face-parts.htgt"] + [r["texture"] for r in rows]},
    }
    face["files"]["face.json"] = {"sources": ["makehuman-repo", SOURCE_ID]}  # landmarks on hm08; the parts' fits
    face["files"]["face-parts.htgt"]["sources"] = [SOURCE_ID, "makehuman-repo"] + (["gnm-head-v3"] if any(n.startswith("gnm/") for n in order) else [])
    (PACK / "face.json").write_text(json.dumps(face, indent=1) + "\n")

    # ---- picture: the parts on a cutaway head at the base and on a moved face (GNM's first component +3, eyes
    # wider), front and side
    pics = []
    bq = np.array(base["faces"], np.int64)
    eye = full[[r["vertex"] for r in lm["landmarks"] if r["id"] == "eye-inner-l"][0]]
    c0 = np.array([0.0, eye[1] - 0.03, eye[2] - 0.02])
    frame = (c0 - [0.08, 0.08, 0.08], c0 + [0.08, 0.07, 0.08])
    moved = full.copy()
    for name, x in (("gnm/head-000", 3.0), ("eyes/l-eye-scale-incr", 1.0), ("eyes/r-eye-scale-incr", 1.0)):
        if name in src:
            moved[:n_body] += x * src[name][0]
            moved[used] += x * src[name][1]
    for label, P in (("base", full), ("moved", moved)):
        allp, allf = [P[:n_body]], [list(f) for f in bq if (np.linalg.norm(full[f] - c0, axis=1) < 0.12).all() and (full[f, 0] <= 1e-4).all()]
        off = n_body
        for p in parts:
            if p["kind"] == "lashes" and p["id"] != "lashes-01":
                continue
            q = fit(P, p)
            allp.append(q)
            allf += [[off + int(a), off + int(b), off + int(c)] for (a, _), (b, _), (c, _) in p["tris"]]
            off += len(q)
        pos = np.concatenate(allp)
        for view in ("front", "right", "34"):
            pics.append(render(pos, allf, view=view, size=420, frame=frame, label=f"{label}, {view} (the left half of the skin cut away)"))
    DOCS.mkdir(parents=True, exist_ok=True)
    sheet(pics, 3, "The face's parts: eyes, teeth, tongue, lashes (01) at the base and moved (GNM 0 +3, eyes larger)").save(DOCS / "parts.png")
    print(f"face.py: {len(parts)} parts ({sum(r['vertices'] for r in rows):,} vertices, {sum(r['triangles'] for r in rows):,} "
          f"triangles); at the base, off their .obj " + ", ".join(f"{r['id']} {r['restErrMm']:.2f}/{r['shapeErrMm']:.2f}" for r in rows)
          + f" mm (place/shape); {len(used)} helper slots, "
          f"{info['bytes']:,} B of moves over {len(order)} targets; face-parts.bin {len(blob) + 16:,} B; {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
