"""Import MakeHuman's CC0 hm08 base mesh and morph targets into Adam's runtime formats (PROMPT.md §4.1, §4.2).

    node tools/py.mjs tools/human/import_makehuman.py [--src .cache/sources/makehuman-repo/repo/makehuman/data]

Writes public/data/v1/npc/human/:
  base.bin              HBAS: the body only (helpers stripped), metres, Clay's axes, feet on y = 0
  targets/<bundle>.htgt HTGT: sparse quantised targets, one bundle per region; the macros in macro.htgt
  human.json            the manifest: groups, bundles, each target's name, region, factors and error; files' sources;
                        the controls (the DNA's record keys) and the targets each drives; placeholder face presets
and .cache/human/helpers.npz (tooling only: the helper geometry, for clothing fit later).

The "race" macro targets are never shipped (PROMPT.md §2.3): for each sex and age anchor the three are averaged into
one "sexage" target, which is exactly what MakeHuman's default (⅓ each) applies, and the race variables disappear.
No shipped name carries an ethnic label: the few source targets named after a people are renamed for the shape they
make (RENAMES; the source names stay here, in tooling, and never reach the pack).
Written from the file formats; no MakeHuman or MPFB code is used.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from hbas import write_base  # noqa: E402
from htgt import DROP, sparsify, write_bundle  # noqa: E402
from makehuman import TO_M, read_obj, read_target_file  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[sys.argv.index("--src") + 1]) if "--src" in sys.argv else ROOT / ".cache/sources/makehuman-repo/repo/makehuman/data"
OUT = ROOT / "public/data/v1/npc/human"
SOURCE_ID = "makehuman-repo"

# token -> (factor, value) for the names of macro-dependent targets
TOKENS = {
    **{g: ("gender", g) for g in ("female", "male")},
    **{a: ("age", a) for a in ("baby", "child", "young", "old")},
    **{f"{v}muscle": ("muscle", v) for v in ("min", "average", "max")},
    **{f"{v}weight": ("weight", v) for v in ("min", "average", "max")},
    **{f"{v}height": ("height", v) for v in ("min", "max")},
    **{f"{v}proportions": ("proportions", v) for v in ("uncommon", "regular", "ideal")},
    **{f"{v}cup": ("cup", v) for v in ("min", "average", "max")},
    **{f"{v}firmness": ("firmness", v) for v in ("min", "average", "max")},
    **{r: ("race", r) for r in ("african", "asian", "caucasian")},
}
# source name -> shipped name, for shape targets named after a people; named for what they move (measured 20 Nov:
# "nubian-incr" lifts and lengthens the back of the skull vault, centred 53 mm behind the head's centre, up to 59 mm)
RENAMES = {
    "forehead/forehead-nubian-decr": "forehead/forehead-vault-back-decr",
    "forehead/forehead-nubian-incr": "forehead/forehead-vault-back-incr",
}
SKIP_FOLDERS = {"expression", "genitals"}  # bone-driven expressions (not shapes); not part of the body

# ---- controls: what the DNA's records name (body.proportions, body.regionalShape, the face's placeholder space).
# A control is a value in -1..1: the negative side drives one target of a pair, the positive side the other; a shape
# target with no pair is one-sided (0..1). The person's left and right sides share one control (symmetry); the face's
# asymmetry is Phase 5's. Pairs, in the order (negative, positive):
PAIRS = [("decr", "incr"), ("down", "up"), ("in", "out"), ("backward", "forward"), ("concave", "convex"),
         ("compress", "uncompress")]
GROUP = {**{f: "face" for f in ("cheek", "chin", "ears", "eyebrows", "eyes", "forehead", "head", "mouth", "nose")},
         **{f: "proportions" for f in ("armslegs", "measure", "neck", "torso", "hip")},
         **{f: "regional" for f in ("breast", "buttocks", "stomach", "pelvis", "bodyshapes")}}
NO_CONTROL = {"asym/", "pelvis/bulge-"}  # asymmetry (Phase 5); genital-adjacent, like the skipped genitals folder
# a face control's region (the DNA's FaceRegion, for face.regionBlends); the head folder's are global only
FACE_REGION = {"cheek": "cheeks", "chin": "chin", "ears": "ears", "eyebrows": "brow", "forehead": "brow", "eyes": "eyes",
               "mouth": "mouth", "nose": "nose"}
JAW_WORDS = ("jaw", "prognathism")
# the asymmetry shapes' parts -> the face region they blend with
ASYM_REGION = {"brown": "brow", "temple": "brow", "eye": "eyes", "nose": "nose", "cheek": "cheeks", "mouth": "mouth",
               "jaw": "jaw", "ear": "ears", "top": None}
ASYM_PER_PRESET = 4
# GNM's identity components carried onto hm08 (tools/human/carry_gnm.py, ADR-0009): their own bundle, after every
# MakeHuman bundle so no MakeHuman target moves; moves under GNM_DROP left out (0.05 mm: 2.2 MB gzipped)
GNM_CARRIED = ROOT / ".cache/human/gnm-carried.npz"
GNM_SOURCE_ID = "gnm-head-v3"
GNM_DROP = 5e-5
GNM_RANGE = 5
GNM_LICENCE = ROOT / ".cache/sources/gnm-head-v3/download/LICENSE"
# Apache-2.0 §4: a derivative carries the licence and a notice of the changes (ATTRIBUTION.md)
GNM_NOTICE = """Adam ships a derivative of GNM Head v3 (gnm_head.npz, (c) Google LLC, Apache License 2.0;
huggingface.co/google/gnm-v3, github.com/google/GNM).

Files that carry it: targets/gnm.htgt, rig-joints.htgt and face-parts.htgt.

Changes made by Adam (tools/human/carry_gnm.py, 20 Nov 2026):
- kept the first {k} of GNM's {total} head identity components ({pct:.2f} % of the face's variance), as moves
  (deltas) only;
- carried them from GNM's head mesh onto MakeHuman's hm08 topology: a rigid fit by landmarks, a thin-plate warp,
  closest-point matching, an affine fit of the ears, a harmonic fill of the rest, and a fade below the neck;
- moved the eyes, teeth and tongue with GNM's own, and the joints and the face's parts with the carried skin;
- quantised them into Adam's sparse target format (moves under {drop:.2f} mm left out).

GNM's licence follows in full.

"""
# placeholder face presets until the face library (Phase 4b): seeded, sparse, tagged so nothing mistakes them for faces
PRESET_COUNT, PRESET_CONTROLS, PRESET_AMPLITUDE, PRESET_SEED = 16, 14, 0.6, 20261120
PRESET_EXCLUDE = {"head/head-age"}  # an age shape: identity must not carry age (PROMPT.md §3)


def make_controls(names: list[str]) -> tuple[list[dict], dict[str, list[str]]]:
    """controls from the regional target names (index = the target's place in the manifest, bundle by bundle), and the
    aliases: a name that once drove several pairs at once (nose-trans: down, backward and in against up, forward and
    out) is now one control per pair, and the old name drives them all, so a DNA saved with it bakes as it did"""
    sides = {p: k for k, pair in enumerate(PAIRS) for p in pair}
    found: dict[tuple[str, int], dict] = {}
    for gid, name in enumerate(names):
        if name is None or any(name.startswith(p) for p in NO_CONTROL):
            continue
        folder, stem = name.split("/", 1)
        if folder not in GROUP:
            continue
        side = ""
        if stem[:2] in ("l-", "r-"):
            side, stem = stem[0], stem[2:]
        head, _, last = stem.rpartition("-")
        if last in sides and head:
            key, pair, sign = f"{folder}/{head}", sides[last], -1 if PAIRS[sides[last]][0] == last else 1
        else:
            key, pair, sign = f"{folder}/{stem}", -1, 1
        c = found.setdefault((key, pair), {"name": key, "group": GROUP[folder], "neg": [], "pos": [], "sides": ""})
        (c["neg"] if sign < 0 else c["pos"]).append(gid)
        if side and side not in c["sides"]:
            c["sides"] += side
    pairs_of: dict[str, list[int]] = defaultdict(list)
    for key, pair in found:
        pairs_of[key].append(pair)
    out: dict[str, dict] = {}
    aliases: dict[str, list[str]] = {}
    for (key, pair), c in found.items():
        if len(pairs_of[key]) > 1 and pair >= 0:  # each pair named by its + end; the plain name is only the alias
            c["name"] = f"{key}-{PAIRS[pair][1]}"
            aliases.setdefault(key, [])
        out[c["name"]] = c
    for key in aliases:
        aliases[key] = sorted(c["name"] for (k, _), c in found.items() if k == key)
    for c in out.values():
        c["range"] = [-1, 1] if c["neg"] else [0, 1]
        c["sides"] = "".join(sorted(c["sides"]))
        folder = c["name"].split("/", 1)[0]
        if c["group"] == "face" and folder in FACE_REGION:
            c["region"] = "jaw" if any(w in c["name"] for w in JAW_WORDS) else FACE_REGION[folder]
    return [out[k] for k in sorted(out)], dict(sorted(aliases.items()))


def asym_controls(names: list[str]) -> list[dict]:
    """the face's asymmetry shapes (asym/): one-sided, one side each, driven only through a preset's asymmetry and the
    DNA's face.asymmetry (ADR-0009). The breast's and trunk's are the body's, not the face's"""
    out = []
    for gid, name in enumerate(names):
        if name is None or not name.startswith("asym/asym-"):
            continue
        part = name.split("/", 1)[1].split("-")[1]
        c = {"name": name, "group": "face", "kind": "asym", "neg": [], "pos": [gid], "sides": name[-1], "range": [0, 1]}
        if ASYM_REGION.get(part):
            c["region"] = ASYM_REGION[part]
        out.append(c)
    return out


def gnm_controls(names: list[str]) -> list[dict]:
    """GNM's carried identity components (ADR-0009): linear, coefficients in standard deviations"""
    return [{"name": n, "group": "face", "kind": "identity", "neg": [], "pos": [gid], "sides": "", "range": [-GNM_RANGE, GNM_RANGE],
             "linear": True} for gid, n in enumerate(names) if n is not None and n.startswith("gnm/")]


def make_presets(controls: list[dict], aliases: dict[str, list[str]], asym: list[dict]) -> list[dict]:
    """placeholder face presets: each sets a few face controls, seeded (numpy's PCG64, the same on every machine). Drawn
    over the controls as they were before the pairs were split, so the 16 faces stay the faces they were; a value on a
    split name goes to every pair it names (exactly what it drove). Each then gets an asymmetry: a few asymmetry
    shapes, seeded apart"""
    split_of = {n: k for k, v in aliases.items() for n in v}
    legacy = sorted({split_of.get(c["name"], c["name"]) for c in controls if c["group"] == "face" and c.get("kind") is None})
    lo_of = {c["name"]: c["range"][0] for c in controls}
    for k, v in aliases.items():
        lo_of[k] = min(lo_of[n] for n in v)
    face = [n for n in legacy if n not in PRESET_EXCLUDE]
    rng = np.random.default_rng(PRESET_SEED)
    arng = np.random.default_rng(PRESET_SEED + 1)
    names = [c["name"] for c in asym]
    out = []
    for k in range(PRESET_COUNT):
        pick = sorted(rng.choice(len(face), PRESET_CONTROLS, replace=False))
        vals = {}
        for i in pick:
            v = round(float(rng.uniform(lo_of[face[i]], 1.0) * PRESET_AMPLITUDE), 4)
            for n in aliases.get(face[i], [face[i]]):
                vals[n] = v
        a = sorted(arng.choice(len(names), ASYM_PER_PRESET, replace=False))
        asymmetry = {names[i]: round(float(arng.uniform(0.25, 0.8)), 4) for i in a}
        out.append({"id": f"placeholder-{k + 1:02d}", "tags": ["placeholder"], "controls": dict(sorted(vals.items())),
                    "asymmetry": asymmetry})
    return out


def factors(stem: str) -> tuple[dict, list[str]]:
    f, rest = {}, []
    for tok in stem.split("-"):
        if tok in TOKENS and TOKENS[tok][0] not in f:
            k, v = TOKENS[tok]
            f[k] = v
        else:
            rest.append(tok)
    return f, rest


def find_one(patterns: list[str]) -> Path:
    for pat in patterns:
        hits = sorted(SRC.glob(pat))
        if hits:
            return hits[0]
    sys.exit(f"not found under {SRC}: {patterns}")


def main() -> None:
    t0 = time.time()
    base_path = find_one(["**/3dobjs/base.obj", "**/3dobjs/base.obj.gz", "**/base.obj", "**/base.obj.gz"])
    obj = read_obj(base_path)
    is_body = np.array([not (g.startswith("helper") or g.startswith("joint")) for g in obj.face_group])
    body_faces = [f for f, b in zip(obj.faces, is_body) if b]
    body_uv = [t for t, b in zip(obj.face_uv, is_body) if b]
    used = np.unique(np.concatenate([np.array(f) for f in body_faces]))
    n_body = int(used.max()) + 1
    if len(used) != n_body:
        sys.exit(f"body vertices are not 0..{n_body - 1} ({len(used)} used)")
    body_groups = sorted({g for g, b in zip(obj.face_group, is_body) if b})
    print(f"base {base_path.relative_to(SRC)}: {len(obj.pos)} vertices ({n_body} body), {len(obj.faces)} faces "
          f"({len(body_faces)} body), groups {len(obj.groups)} ({len(body_groups)} body: {', '.join(body_groups[:6])})")

    # axes: X must be the person's left, as Clay's rig; MakeHuman names the person's left eye "l-eye"
    def centre(name_part: str) -> np.ndarray | None:
        idx = [i for f, g in zip(obj.faces, obj.face_group) if name_part in g for i in f]
        return obj.pos[np.unique(idx)].mean(0) if idx else None
    l_eye, r_eye = centre("l-eye"), centre("r-eye")
    flip = bool(l_eye is not None and r_eye is not None and l_eye[0] < r_eye[0])
    sx = np.array([-1.0 if flip else 1.0, 1.0, 1.0])
    pos = obj.pos[:n_body] * TO_M * sx
    lift = -pos[:, 1].min()
    pos[:, 1] += lift
    faces = [list(reversed(f)) for f in body_faces] if flip else body_faces
    fuv = [list(reversed(t)) for t in body_uv] if flip else body_uv
    gid = np.array([body_groups.index(g) for g, b in zip(obj.face_group, is_body) if b], np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "targets").mkdir(exist_ok=True)
    base_info = write_base(OUT / "base.bin", pos, faces, fuv, obj.uv, gid)
    height = float(pos[:, 1].max())
    print(f"axes: X {'flipped' if flip else 'kept'} (l-eye x {None if l_eye is None else round(float(l_eye[0]), 3)}), "
          f"lifted {lift:.4f} m; height {height:.3f} m; base.bin {base_info['bytes']} bytes")

    helpers = ROOT / ".cache/human/helpers.npz"
    helpers.parent.mkdir(parents=True, exist_ok=True)
    hf = [(f, g) for f, g, b in zip(obj.faces, obj.face_group, is_body) if not b]
    np.savez_compressed(helpers, pos=(obj.pos * TO_M * sx + [0, lift, 0]).astype(np.float32),
                        faces=np.array([f + [-1] * (4 - len(f)) for f, _ in hf], np.int32),
                        group=np.array([g for _, g in hf]), n_body=n_body)

    # ---- targets
    files = sorted([p for p in SRC.glob("**/targets/**/*") if p.name.endswith((".target", ".target.gz"))])
    by_bundle: dict[str, list] = defaultdict(list)
    race: dict[tuple, list] = defaultdict(list)
    skipped, helper_moves = defaultdict(int), 0
    for p in files:
        rel = p.relative_to(next(q for q in p.parents if q.name == "targets"))
        folder = rel.parts[0] if len(rel.parts) > 1 else "misc"
        stem = p.name.removesuffix(".gz").removesuffix(".target")
        if folder in SKIP_FOLDERS:
            skipped[folder] += 1
            continue
        idx, d = read_target_file(p)
        keep = idx < n_body
        helper_moves += int((~keep).sum())
        idx, d = idx[keep], d[keep] * TO_M * sx
        f, rest = factors(stem)
        name = "/".join(rel.with_name(stem).parts)
        name = RENAMES.get(name, name)
        if "race" in f:
            race[(f.get("gender"), f.get("age"))].append((idx, d))
            continue
        bundle = "macro" if folder == "macrodetails" else folder
        by_bundle[bundle].append({"name": name, "region": folder, "factors": f, "rest": rest, "idx": idx, "d": d})
    for (g, a), parts in sorted(race.items()):
        dense = np.zeros((n_body, 3))
        for idx, d in parts:
            dense[idx] += d / len(parts)
        moved = np.flatnonzero(np.abs(dense).max(1) > 0)
        by_bundle["macro"].append({"name": f"macrodetails/sexage-{g}-{a}", "region": "macrodetails",
                                   "factors": {"gender": g, "age": a}, "rest": ["sexage"],
                                   "idx": moved, "d": dense[moved], "averageOf": len(parts)})
    print(f"targets: {len(files)} files, {sum(len(v) for v in by_bundle.values())} kept in {len(by_bundle)} bundles; "
          f"race {sum(len(v) for v in race.values())} -> {len(race)} sexage; skipped {dict(skipped)}; "
          f"{helper_moves} helper-vertex moves dropped")

    manifest = {
        "version": 1, "formats": {"base": "HBAS v1", "targets": "HTGT v1"}, "units": "m",
        "axes": "X the person's left, Y up, Z forward; feet on y = 0", "generated": time.strftime("%Y-%m-%d"),
        "tool": "tools/human/import_makehuman.py", "sourceFile": base_path.relative_to(SRC).as_posix(),
        "base": {"file": "base.bin", "vertices": n_body, "faces": len(faces), "uvs": len(obj.uv), "check": base_info["check"],
                 "groups": body_groups, "heightM": round(height, 4), "xFlipped": flip, "liftM": round(lift, 5)},
        "dropMetres": DROP, "bundles": [], "files": {"base.bin": {"sources": [SOURCE_ID]}},
    }
    total, total_gz, worst = base_info["bytes"], len(gzip.compress((OUT / "base.bin").read_bytes(), 9)), 0.0
    for bundle in sorted(by_bundle):
        items = sorted(by_bundle[bundle], key=lambda t: t["name"])
        sp = [sparsify(t["idx"], t["d"]) for t in items]
        path = OUT / "targets" / f"{bundle}.htgt"
        info = write_bundle(path, sp, n_body, base_info["check"])
        raw = path.read_bytes()
        gz = len(gzip.compress(raw, 9))
        total += info["bytes"]; total_gz += gz
        rows = []
        for t, s, meta in zip(items, sp, info["targets"]):
            dense = np.zeros((n_body, 3)); dense[t["idx"]] = t["d"]
            back = np.zeros((n_body, 3)); back[s.idx] = s.delta
            err = max(float(np.abs(dense - back).max(initial=0)), meta["quantErr"])
            worst = max(worst, err)
            row = {"name": t["name"], "region": t["region"], "count": meta["count"], "scale": meta["scale"],
                   "maxErrM": err, "maxMoveM": float(np.abs(t["d"]).max(initial=0))}
            if t["factors"]:
                row["factors"] = t["factors"]
            if t.get("averageOf"):
                row["averageOf"] = t["averageOf"]
            rows.append(row)
        manifest["bundles"].append({"name": bundle, "file": f"targets/{bundle}.htgt", "bytes": info["bytes"], "gzipBytes": gz,
                                    "sha256": hashlib.sha256(raw).hexdigest(), "targets": rows})
        manifest["files"][f"targets/{bundle}.htgt"] = {"sources": [SOURCE_ID]}
        print(f"  {bundle:16s} {len(items):4d} targets {info['bytes'] / 1e6:7.3f} MB (gzip {gz / 1e6:6.3f})")
    if GNM_CARRIED.exists():
        gz_in = np.load(GNM_CARRIED, allow_pickle=False)
        if int(gz_in["n_body"]) != n_body:
            sys.exit(f"{GNM_CARRIED.name} was carried onto another base ({int(gz_in['n_body'])} body vertices)")
        deltas = gz_in["deltas"].astype(np.float64)[:, :n_body]
        items, sp = [], []
        for k, gname in enumerate(gz_in["names"]):
            d = deltas[k]
            keep = np.abs(d).max(1) >= GNM_DROP
            items.append({"name": f"gnm/{str(gname).replace('_', '-')}", "region": "gnm", "d": d})
            sp.append(sparsify(np.flatnonzero(keep), d[keep]))
        path = OUT / "targets" / "gnm.htgt"
        info = write_bundle(path, sp, n_body, base_info["check"])
        raw = path.read_bytes()
        gz = len(gzip.compress(raw, 9))
        total += info["bytes"]; total_gz += gz
        rows = []
        for t, sv, meta in zip(items, sp, info["targets"]):
            back = np.zeros((n_body, 3)); back[sv.idx] = sv.delta
            err = max(float(np.abs(t["d"] - back).max()), meta["quantErr"])
            rows.append({"name": t["name"], "region": "gnm", "count": meta["count"], "scale": meta["scale"], "maxErrM": err,
                         "maxMoveM": float(np.abs(t["d"]).max())})
        manifest["bundles"].append({"name": "gnm", "file": "targets/gnm.htgt", "bytes": info["bytes"], "gzipBytes": gz,
                                    "sha256": hashlib.sha256(raw).hexdigest(), "targets": rows, "dropMetres": GNM_DROP,
                                    "variance": [round(float(v), 6) for v in gz_in["variance"]]})
        manifest["files"]["targets/gnm.htgt"] = {"sources": [GNM_SOURCE_ID, SOURCE_ID]}
        notice = GNM_NOTICE.format(k=len(items), total=int(gz_in["total"]) if "total" in gz_in.files else 170,
                                   pct=100 * float(gz_in["variance"].sum()), drop=GNM_DROP * 1e3)
        (OUT / "LICENSE-GNM.txt").write_text(notice + GNM_LICENCE.read_text())
        manifest["files"]["LICENSE-GNM.txt"] = {"sources": [GNM_SOURCE_ID]}
        print(f"  {'gnm':16s} {len(items):4d} targets {info['bytes'] / 1e6:7.3f} MB (gzip {gz / 1e6:6.3f}); worst drop "
              f"{max(r['maxErrM'] for r in rows) * 1e3:.3f} mm (GNM's moves under {GNM_DROP * 1e3:.2f} mm left out)")
    manifest["totals"] = {"bytes": total, "gzipBytes": total_gz, "maxErrM": worst,
                          "targets": sum(len(b["targets"]) for b in manifest["bundles"])}
    names = [None if t.get("factors") else t["name"] for b in manifest["bundles"] for t in b["targets"]]
    controls, aliases = make_controls(names)
    asym = asym_controls(names)
    manifest["controls"] = sorted(controls + asym + gnm_controls(names), key=lambda c: c["name"])
    manifest["aliases"] = aliases
    manifest["presets"] = make_presets(controls, aliases, asym)
    print(f"controls: {len(manifest['controls'])} (" + ", ".join(
        f"{g} {sum(c['group'] == g for c in manifest['controls'])}" for g in ("face", "proportions", "regional")) + ")")
    (OUT / "human.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"total {total / 1e6:.2f} MB, gzip {total_gz / 1e6:.2f} MB (budget 25 MB); worst error {worst * 1e3:.4f} mm; "
          f"{time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
