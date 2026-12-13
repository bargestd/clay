# ADR-0006: The head topology

Status: accepted (Phase 1 measurement, under the "make the best choices" approval). 20 Nov 2026. Overturns the Phase 0
default (GNM); can be reopened until Phase 3 authors skin weights on the topology.

## Context

- PLAN.md's default was GNM Head v3's topology (Apache-2.0) stitched to the hm08 body at the neck (asset evaluation §4.2,
  option b). Phase 1 was to measure hm08's head against it.
- `tools/human/compare_heads.py` measured both heads on the same surface:
  - hm08 is aligned to GNM by the eyeball centres (scale 1.0025);
  - hm08's head is cut by topology, everything above GNM's open neck edge;
  - each outer hm08 vertex is moved to the closest point on GNM's outer skin.
- Numbers are in `docs/adam/phase-1/heads.json`, pictures in `heads.png`.
- The rule was written in the script before the first run: keep GNM unless the hybrid editor body exceeds 50k
  triangles, or GNM is not denser than hm08 in all three of the eyelids, lips and nostrils.

| Measure | GNM | hm08 | |
|---|---|---|---|
| Eyelids (orbital), vertices / cm² | 44.3 | 19.7 | GNM 2.25× |
| Lips (vermilion), vertices / cm² | 27.1 | 11.2 | GNM 2.42× |
| Nostrils (nose), vertices / cm² | 28.6 | 11.1 | GNM 2.57× |
| Face mask, vertices / cm² | 11.8 | 4.5 | GNM 2.6× |
| Head triangles (GNM's coverage, down to the neck edge) | 24,820 | 8,908 | GNM 2.8× |
| Editor-level body: body + head + eyes, teeth and tongue (MakeHuman's) | 52,276 (hybrid) | 36,364 | budget 35–50k |
| … with GNM's own eyes, teeth and tongue | 53,172 (hybrid) | — | |

- **How much identity detail hm08's layout loses.** Five GNM identity samples (170 head components, N(0, 1), 3.4–5.4 mm
  RMS from the mean) were wrapped with hm08's head; the misses were measured away from the eye and mouth openings:
  - the face: median 0.10–0.13 mm, 95th percentile 0.56–0.76 mm;
  - eyelids: median 0.05–0.09 mm, 95th percentile 0.20–0.45 mm;
  - nostrils: median 0.08–0.12 mm, 95th percentile 0.44–0.93 mm;
  - lips: median 0.44–0.74 mm, 95th percentile 1.7–2.0 mm.
  - The largest single misses (up to 12.7 mm) are at the jaw edge and the mouth line. They come from a closest-point
    wrap without landmarks, not from the layout.
- What a GNM head would also cost:
  - **Targets:** 763 of the 1,156 targets move the head (343 move only the head, 30% of all moves). Each would need to
    be re-made on GNM's topology by a wrap.
  - **Neck seam:** GNM's open neck edge (110 vertices, 203 mm below the eyes, tilted 9°) against the 68 hm08 edges it
    crosses.
  - **UVs:** two UV layouts to merge into the single layout §4.1 asks for.
- Recon conflict #21 (accepted at Phase 0): the editor level stays ≤ 50k, and today's dressed main character is 52k.

## Decision

- **The head is hm08's own.** The hybrid is over the ceiling at 52.3k triangles before hair or clothes, so the rule
  keeps hm08. It is one mesh, all its targets are native, and it has no seam.
- **GNM stays as the identity prior** (PLAN.md Phase 4b: "GNM's identity space stands in"). Its 170 head components are
  carried onto hm08's head through this correspondence: closest point plus GNM's region labels. Away from the openings
  the loss is 0.1 mm median and under 0.8 mm at the 95th percentile. The landmark wrap of Phase 4 replaces the
  closest-point step.
- **Where hm08 is thin, it is thickened locally, not replaced.** The eyelids, lips and nostrils are 2.3–2.6× sparser
  than GNM, and the lips lose the most detail. Phase 6 (expressions) measures ARKit 52 and the §9 eyelid seal check on
  hm08. Where shots show the lids or lips fall short, refine those regions only, keeping correspondence: split the
  quads, carry the targets by interpolation, and fill the detail from GNM through the wrap. Budget room for this:
  50,000 − 36,364 = 13.6k triangles, less hair, lashes and brows.

## Consequences

- Nothing on the topology changes for Phases 2–3. The HTGT pack, the regressors and the skin weights are authored on
  hm08.
- The eyes, teeth and tongue are MakeHuman's (CC0), as `sources.json` already planned. Their 9.6k triangles are the
  next thing to trim: the teeth alone are 7,120.
- GNM is not shipped; it is used in tooling only, until the identity prior is baked into targets. `ATTRIBUTION.md`'s
  GNM line then moves to the shipped section.
- No eyelid seal number at the neutral is reported. A per-direction measure was tried and was too noisy on GNM's
  sockets (0.6 mm and 5.2 mm in neighbouring 15° sectors). The seal check belongs to Phase 6, with the real eye meshes.
