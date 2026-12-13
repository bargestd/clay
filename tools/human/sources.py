"""Record the downloaded third-party sources: where each came from, its licence, its bytes and SHA-256.

    node tools/py.mjs tools/human/sources.py            # hash .cache/sources/*/download, write tools/human/sources.json
    node tools/py.mjs tools/human/sources.py --check    # fail if a download no longer matches its recorded hash

Every source is downloaded by hand into .cache/sources/<id>/download/ (git-ignored), each in its own folder, only
after Kobina approved it (docs/adam/PLAN.md). Packed files name their source id; tools/human/licences.py checks
that every packed file's sources have a line in ATTRIBUTION.md.
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "sources"
OUT = ROOT / "tools" / "human" / "sources.json"

SOURCES = {
    "makehuman-repo": {
        "name": "MakeHuman base mesh, targets and default rig (data folders of the official repository only)",
        "url": "https://github.com/makehumancommunity/makehuman (sparse checkout: makehuman/data/3dobjs/base.obj, "
               "makehuman/data/targets/**/*.target, makehuman/data/rigs/*)",
        "git": "repo",  # .cache/sources/makehuman-repo/repo, pinned by its commit
        "globs": ["makehuman/data/3dobjs/base.obj", "makehuman/data/targets/**/*.target", "makehuman/data/rigs/*"],
        "licence": "CC0 1.0 (the assets; MakeHuman's code is AGPL and is neither checked out nor used)",
        "licenceUrl": "https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html",
        "credit": "MakeHuman Community (CC0; credit given though not required)",
        "use": "hm08 base mesh, macro and regional morph targets; helpers in tooling only; the default rig for Phase 3",
        "approved": "Kobina, 20 Nov 2026 (Phase 0 approval: MakeHuman's CC0 base mesh and targets)",
    },
    "makehuman-system-assets": {
        "name": "MakeHuman system assets (CC0 pack)",
        "url": "https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip",
        "page": "https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html",
        "licence": "CC0 1.0",
        "licenceUrl": "https://static.makehumancommunity.org/about/license.html",
        "credit": "MakeHuman Community (CC0; credit given though not required)",
        "use": "eyes, teeth, tongue, eyebrows, eyelashes (§9, later phases); CC0 clothes for the Wardrobe work. "
               "It holds no base mesh or targets (those come from makehuman-repo)",
        "approved": "Kobina, 20 Nov 2026 (Phase 0 approval)",
    },
    "gnm-head-v3": {
        "name": "Google GNM Head v3 (gnm_head.npz)",
        "url": "https://huggingface.co/google/gnm-v3/resolve/main/v3_0/gnm_head.npz",
        "page": "https://github.com/google/GNM",
        "licence": "Apache-2.0",
        "licenceUrl": "https://raw.githubusercontent.com/google/GNM/main/LICENSE",
        "credit": "GNM Head, Google LLC, Apache License 2.0",
        "use": "head topology comparison (Phase 1); identity prior until the face library exists",
        "approved": "Kobina, 20 Nov 2026 (Phase 0 approval)",
    },
    "muscular-man-aaronjolson": {
        "name": "Practice Muscular Man Anatomy Study, AaronJOlson (Sketchfab, GLB)",
        "url": "https://sketchfab.com/3d-models/practice-muscular-man-anatomy-study-90a65453592b40b6b3e90f0685e5ba7d",
        "page": "https://sketchfab.com/3d-models/practice-muscular-man-anatomy-study-90a65453592b40b6b3e90f0685e5ba7d",
        "licence": "CC BY 4.0",
        "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        "credit": "Practice Muscular Man Anatomy Study by AaronJOlson (sketchfab.com/aaolson817), CC BY 4.0; its relief "
                  "carried onto Adam's body",
        "use": "the muscle definition's relief (tools/human/definition.py): the mesh itself is not in the pack",
        "approved": "Kobina, 2 Dec 2026 (downloaded by Kobina for this)",
    },
    "ict-facekit-light": {
        "name": "ICT-FaceKit Light: the neutral mesh and its 53 expression shapes (FaceXModel/, the 100 identity "
               "modes left out)",
        "url": "https://github.com/ICT-VGL/ICT-FaceKit (raw files at the commit in download/COMMIT: LICENSE, CREDITS.md, "
               "README.md, FaceXModel/ less identity*.obj)",
        "tree": True,  # download/ hashed recursively, pinned by download/COMMIT
        "licence": "MIT (Copyright (c) 2020 USC Institute for Creative Technologies). The Full ICT Face Model is under "
                   "another USC licence and is not used",
        "licenceUrl": "https://github.com/ICT-VGL/ICT-FaceKit/blob/master/LICENSE",
        "credit": "ICT-FaceKit Light, USC Institute for Creative Technologies, MIT License",
        "use": "the ARKit-named expression shapes, wrapped once onto hm08's head (Phase 6, tools/human/expressions.py)",
        "approved": "Kobina, 20 Nov 2026 (Phase 0 approval: \"ICT-FaceKit Light (MIT, 417 MB) waits for Phase 6\")",
    },
    "lips-lite-todor-nikolov": {
        "name": "Free Lips Alpha Pack (lips_lite), Todor Nikolov (toshicg)",
        "url": "https://toshicg.gumroad.com (the free lite pack; the full pack is https://gum.co/zbrush_lips_alphas)",
        "page": "https://www.artstation.com/artwork/3owgVD",
        "licence": "Free download from the author's Gumroad, obtained by Kobina from the author; the pack states no "
                   "licence terms (yo_read_this.pdf)",
        "licenceUrl": "https://todornikolov.com/",
        "credit": "Todor Nikolov, https://todornikolov.com/ (twitter @toshicg): Free Lips Alpha Pack",
        "use": "the lips' line detail: lips05 main alphas (upper and lower, L, Mid, R) and transition alphas (tr1-3), "
               "baked into the face's skin maps",
        "approved": "Kobina, 21 Nov 2026 (\"I got the lips_lite pack from the owner for free on gumroad. use it\")",
    },
    # The Wardrobe's sources (docs/adam/wardrobe/phase-0.md). They are large, so they live on Kobina's external
    # drive, /Volumes/Arx 1T/clothing/_sources/<id>/download/, and .cache/sources/<id> is a symlink to that folder;
    # --check needs the drive mounted.
    "makehuman-clothes-cc0": {
        "name": "MakeHuman clothing asset packs released as CC0 (17 zips: shirts01, pants01, shoes01, underwear01/04, "
               "suits01/02/05, skirts01, dress01, gloves01, glasses01, hats01/02, jewelry01, clothes_materials01, "
               "system_clothes_materials01)",
        "url": "https://files.makehumancommunity.org/asset_packs/<pack>/<pack>_cc0.zip",
        "page": "https://static.makehumancommunity.org/assets/assetpacks/index.html",
        "licence": "CC0 1.0 (each pack page lists every asset's licence and author)",
        "licenceUrl": "https://static.makehumancommunity.org/about/license.html",
        "credit": "MakeHuman Community asset authors, per asset (CC0; credit given though not required)",
        "use": "Wardrobe garments, shoes and accessories (bound to the reference bodies, graded per age band) and their "
               "materials",
        "approved": "Kobina, 21 Nov 2026 (\"May I download MakeHuman's free clothing packs ...? Yes\")",
    },
    "makehuman-clothes-ccby": {
        "name": "MakeHuman clothing asset packs released as CC-BY (17 zips: shirts02/03, pants02/03, shoes02/03, "
               "underwear02/03, suits03/04, skirts02, dress02/03, glasses02, hats03/04, jewelry02; underwear02's zip "
               "is named _cc0, but its pack page lists all 28 assets as CC-BY, and the page is the licence of record)",
        "url": "https://files.makehumancommunity.org/asset_packs/<pack>/<pack>_ccby.zip (some packs end _cc-by.zip)",
        "page": "https://static.makehumancommunity.org/assets/assetpacks/index.html",
        "licence": "CC BY 4.0 (per asset; each pack page and each .mhclo names the author)",
        "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        "credit": "Per asset: \"<asset> by <author>, MakeHuman asset repository, CC BY 4.0\" in ATTRIBUTION.md for every "
                  "asset that is packed",
        "use": "Wardrobe garments, shoes and accessories, as the CC0 packs",
        "approved": "Kobina, 21 Nov 2026 (\"May I download MakeHuman's free clothing packs ...? Yes\")",
    },
    "polyhaven-fabrics": {
        "name": "Poly Haven textures in the fabric and leather categories (42; dirty_carpet left out): 2K JPG diffuse, "
               "OpenGL normal, roughness, AO and displacement, and each asset's info.json (authors, real size in mm)",
        "url": "https://api.polyhaven.com/assets?t=textures&c=fabric (and c=leather); files from dl.polyhaven.org",
        "page": "https://polyhaven.com/textures/fabric",
        "tree": True,  # download/<asset>/..., hashed recursively
        "licence": "CC0 1.0",
        "licenceUrl": "https://polyhaven.com/license",
        "credit": "Poly Haven (polyhaven.com), per asset's authors in its info.json (CC0; credit given though not "
                  "required)",
        "use": "tiling fabric and leather materials at real-world scale for Wardrobe garments",
        "approved": "Kobina, 21 Nov 2026 (\"... and the free Poly Haven and ambientCG fabrics? Yes\")",
    },
    "ambientcg-fabrics": {
        "name": "ambientCG Materials in the Fabric and Leather categories (2K-JPG zips) and the API listing "
               "(listing.json: tags and real size in cm)",
        "url": "https://ambientcg.com/api/v2/full_json?category=Fabric&type=Material (and Leather); "
               "https://ambientcg.com/get?file=<id>_2K-JPG.zip",
        "page": "https://ambientcg.com/list?category=Fabric",
        "licence": "CC0 1.0",
        "licenceUrl": "https://docs.ambientcg.com/license/",
        "credit": "ambientCG (ambientcg.com) (CC0; credit given though not required)",
        "use": "tiling fabric and leather materials at real-world scale for Wardrobe garments",
        "approved": "Kobina, 21 Nov 2026 (\"... and the free Poly Haven and ambientCG fabrics? Yes\")",
    },
    "binarycloth-fabrics": {
        "name": "Binary Cloth's fabric swatches (15 of the 29 SKUs on Kobina's drive, clothing/Fabric, that have their "
               "colour, normal and roughness maps), each cut into a tile by tools/human/bespoke/binarycloth.mjs: "
               "download/<SKU>/<SKU>_{diff,nor_gl,rough}_tile.jpg; the drive's originals are what Fab's 3D viewer saved "
               "(model_0.obj and its 4096 px maps)",
        "url": "Fab.com listings \"<KIND> Seamless Fabric Texture_<SKU>\" by Binary Cloth (paid, about GBP 4.57 each); "
               "saved from the listings' 3D viewer, not downloaded as bought",
        "page": "https://www.fab.com (Binary Cloth's listings)",
        "tree": True,  # download/<SKU>/..., hashed recursively
        "licence": "NONE STATED. Not free, not CC0: paid listings with no licence given, saved from the viewer",
        "licenceUrl": "",
        "credit": "Binary Cloth (via Fab.com), per SKU in ATTRIBUTION.md",
        "use": "tiling fabrics at real scale in the editor's fabric library (the picker, Make), each marked cc0: false",
        "approved": "Kobina, 27 Nov 2026, at their own risk (\"Add them anyway\", asked whether to add paid Binary Cloth "
                    "listings with no licence)",
    },
}

SKIP = {".DS_Store"}


def listed(p: Path) -> bool:
    """A file sources.py hashes: not macOS metadata (exFAT's ._ files) and not a partial download."""
    return p.is_file() and not p.name.startswith("._") and p.name not in SKIP and not p.name.endswith(".part")


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def collect() -> dict:
    import subprocess
    out = {"about": __doc__.strip().splitlines()[0], "sources": {}}
    for sid, meta in SOURCES.items():
        if "git" in meta:
            repo = CACHE / sid / meta["git"]
            commit = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
            paths = sorted({p for g in meta["globs"] for p in repo.glob(g) if p.is_file()})
            h = hashlib.sha256()
            total = 0
            for p in paths:
                h.update(p.relative_to(repo).as_posix().encode() + b"\0" + sha256(p).encode() + b"\n")
                total += p.stat().st_size
            out["sources"][sid] = {**meta, "commit": commit,
                                   "files": [{"file": f"{len(paths)} files", "bytes": total, "sha256": h.hexdigest()}]}
            continue
        d = CACHE / sid / "download"
        if meta.get("tree"):
            paths = sorted(p for p in d.rglob("*") if listed(p)) if d.exists() else []
            h = hashlib.sha256()
            for p in paths:
                h.update(p.relative_to(d).as_posix().encode() + b"\0" + sha256(p).encode() + b"\n")
            commit = (d / "COMMIT").read_text().strip() if (d / "COMMIT").exists() else ""
            out["sources"][sid] = {**meta, "commit": commit, "files": [
                {"file": f"{len(paths)} files", "bytes": sum(p.stat().st_size for p in paths), "sha256": h.hexdigest()}]}
            continue
        files = sorted(p for p in d.glob("*") if listed(p)) if d.exists() else []
        out["sources"][sid] = {**meta, "files": [{"file": p.name, "bytes": p.stat().st_size, "sha256": sha256(p)} for p in files]}
    return out


def main() -> None:
    now = collect()
    if "--check" in sys.argv:
        old = json.loads(OUT.read_text())
        bad = [(sid, f["file"]) for sid, s in old["sources"].items() for f in s["files"]
               if f not in now["sources"].get(sid, {}).get("files", [])]
        for sid, f in bad:
            print(f"CHANGED or missing: {sid}/{f}")
        print("sources: OK" if not bad else f"sources: {len(bad)} differ")
        sys.exit(1 if bad else 0)
    OUT.write_text(json.dumps(now, indent=1, ensure_ascii=False) + "\n")
    for sid, s in now["sources"].items():
        for f in s["files"]:
            print(f"{sid:26s} {f['file']:40s} {f['bytes'] / 1e6:9.2f} MB  {f['sha256'][:16]}…")


if __name__ == "__main__":
    main()
