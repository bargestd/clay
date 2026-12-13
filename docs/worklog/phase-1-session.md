# Phase 1 session (20 Nov 2026)

Adam, Phase 1 of `docs/adam/PLAN.md` (asset tooling), under Kobina's approval of Phase 0: "approved. make
the best choices". Clay was read only. Its pipeline's Python ran with `--frozen --no-sync -I -B`, and nothing in this
session wrote into it (proof at the end).

## Sources (downloaded into `.cache/sources/<id>/`, git-ignored)

| Source | What | Downloaded | On disk |
|---|---|---|---|
| `makehuman-system-assets` | the CC0 system pack zip, extracted by `safe_unzip.py` | 268 MB | 554 MB with the extraction |
| `makehuman-repo` | MakeHuman's repository, sparse: `data/3dobjs/base.obj`, `data/targets/**`, `data/rigs/*` only (no code checked out), commit `a8bc2d54` | 130 MB (1,284 files) | 138 MB |
| `gnm-head-v3` | `gnm_head.npz`, checksums, README, LICENSE | 51 MB | 51 MB |

- **The downloads came to about 449 MB, not the about 270 MB the asset evaluation stated.** The system pack alone is
  268 MB. ICT-FaceKit (417 MB) was not downloaded; it waits for Phase 6, as PLAN.md decided.
- **The system pack holds no base mesh and no targets**, though the evaluation's research said it did. It holds
  clothes, brows, lashes, eyes, hair, proxies, skins, teeth and tongue. The base mesh and targets come from the
  repository's data folders instead. Their licence is the same: CC0 per the repository's `LICENSE.ASSETS.md` and
  `LICENSE.md`.
- Every download is untrusted:
  - each sits in its own folder;
  - zips pass `safe_unzip.py` (no absolute paths, `..`, links or devices; a 4 GiB cap; an empty destination);
  - npz files load with `allow_pickle=False`;
  - Python runs isolated (`-I`), so a planted module beside a script can't load.
- `tools/human/sources.json` pins each source by SHA-256 (the repository by commit and a digest over its files).
  `sources.py --check` passes.

## Built

- **Formats.**
  - `HBAS` v1 (the base: positions, quads, face UVs, UVs, groups, a checksum).
  - `HTGT` v1 (sparse targets: u16 indices, i16×3 deltas, one scale per target, the base's count and checksum in the
    header).
  - Writers and readers in Python (`hbas.py`, `htgt.py`); a zero-copy, checked reader in Rust
    (`wasm/accra-human/src/htgt.rs`).
  - The Rust tests read Python's fixture: `cargo test --locked`, 4 passed.
- **Importer** (`import_makehuman.py`, 5.9 s):
  - hm08 has 19,158 vertices, 13,380 of them body; the helpers are stripped and kept for tooling in
    `.cache/human/helpers.npz`.
  - All quads, 26,756 triangles, 1.666 m tall, feet on y = 0. X was checked against the eye helpers and kept.
  - 1,156 of the 1,280 targets are kept, in 21 bundles. Skipped: `expression` (102, bone-driven) and `genitals` (6).
  - 1.87 M helper-vertex moves were dropped.
- **No ethnic label ships:**
  - the 24 race targets are averaged into 8 `sexage-{sex}-{age}` targets (what MakeHuman's ⅓ default applies);
  - `forehead-nubian` ships as `forehead-vault-back`, after measuring what it moves (it lifts and lengthens the back of
    the skull vault, up to 59 mm);
  - `check_targets.py` fails on any race or ethnic word in a shipped name.
- **Size and error:** 32.66 MB raw, **21.44 MB gzip (budget 25 MB)**; the worst error is **0.0163 mm (bound 0.05 mm)**.
  The macro bundle is 19.30 MB of that: the universal sex × age × muscle × weight targets move most of the body. It is
  the place to save if the budget tightens.
- **Checks** (each writes numbers and pictures into `docs/adam/phase-1/`):
  - `check_targets.py`:
    - reads everything back through the binary readers;
    - edge median 5.62 mm, the head's 3.56 mm;
    - pictures `base.png`, `macros.png` (18 sex × age × build anchors at one scale) and `regional.png` (one target per
      face region as heat; the `l-` targets move the person's left).
  - `licences.py`: every packed file names `makehuman-repo`, which has its line in `ATTRIBUTION.md`.
- **Head topology** (`compare_heads.py`, ADR-0006):
  - GNM is 2.25–2.57× denser in the eyelids, lips and nostrils.
  - GNM's head is 24,820 triangles against hm08's 8,908.
  - A hybrid editor body comes to 52,276 triangles, over the 50k ceiling (recon conflict #21). That is the rule written
    before the run, so **the head is hm08's**.
  - GNM stays as the identity prior, carried onto hm08 by the wrap (away from the openings: 0.1 mm median, under
    0.8 mm at the 95th percentile).

## Mistakes and fixes on the way

- `picture.py`: a scalar heat colour indexed as a list (fixed with `reshape(3)`).
- The obj group test was clumsy; it is now `tag in ("g", "o")`.
- `compare_heads.py` took four passes before its numbers were right:
  1. a `cKDTree.query` result unpacked the wrong way round (indices read as distances);
  2. GNM's `hockey_mask` has holes for the eyes and mouth, so the face set needed the regions round them;
  3. selecting hm08's head by distance to GNM's skin lost hm08's cranium (more than 12 mm from GNM's), which undercounted
     its triangles; the head is now cut by topology at GNM's neck edge;
  4. a closest-point wrap onto GNM's whole skin pulled hm08's lips into GNM's mouth lining; it now lands on the outer
     skin only, and inward-facing vertices take no labels.
- The first triangle count used GNM's own eyes, teeth and tongue. The plan's are MakeHuman's (`sources.json`), and both
  are now counted: 9,608 and 10,504 triangles. Either way the hybrid is over 50k.
- An eyelid seal number at the neutral was tried and dropped: on GNM's sockets it read 0.6 mm and 5.2 mm in
  neighbouring 15° sectors. The §9 seal check is Phase 6's, with the real eye meshes.
- A shell `cat >` with no input hung a command for two minutes; it was stopped, and nothing was written.

## Clay untouched

- `node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`: IDENTICAL. That covers the status list,
  the diff's SHA-256 (`9e54c758…`), the untracked contents' SHA-256 (`51f3cd1f…`) and 52 ignored entries.
- HEAD is `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`.
- `find $CLAY_ROOT -newer clay-start-marker` (`.git` included) lists nothing.

## Commits

- `ba9f732` the body base mesh and morph targets, sparse quantised;
- `ae6c13f` the head topology measured; hm08's own head, GNM as the identity prior;
- this worklog.
