# Wardrobe Phase H session (21 Nov 2026)

Phase H, the importer (H1–H8), runs from a model file to a packed garment. The pipeline is in
`src/human/wardrobe/import/`, the level cut in `wasm/accra-human/src/wardrobe/import/`, and the command line in
`tools/human/wardrobe/import*.mjs`. ADR-0024 records its decisions. No dependency was added. Clay was only read, and the
drive's files were only parsed. The phases run on without a stop.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `import/read.ts` | H1 | our own GLB, glTF, OBJ (with its MTL) and zip readers; a zip's escaping members, its size cap, FBX and macOS `._` sidecars refused with what to do; loose textures; packs listed and picked (`--pick`, `--part`) |
| `import/pipeline.ts` | H1–H6 | `prepare` (the weld, bowties split, units by the reference's regions, the frame by the body's, eyewear by the head's width), `suggestCategory`, `align` (the `.mhclo` placement, the coarse turn, ICP, the drop, the arms' seat, `check` mode, footwear's own), `detect` (openings, rigid parts, sides, heel, hinges, tint slots), the settle, `compute` (five levels, material groups, progress) |
| `wardrobe/import/reduce.rs` | H5 | a level by half-edge collapses ordered by quadric error on the file's own UVs: a level's vertices are the editor's, with their UVs; an opening keeps 8 edges, a piece 8 triangles |
| `wardrobe/import/tests.rs` | H5 | 4 tests: a sleeve cut keeping its openings, its UV seam and its UVs; the cut held close to the cloth; a button beside the cloth keeping its triangles and key; the same cut every time |
| `fit/bind.rs`, `fit/mod.rs`, `fit/refit.rs` | H4 | the binding's height along the cage's blended vertex normals (along the triangle's over a sharp fold), the same in the fit |
| `wardrobe/mod.rs` | H4–H5 | `WardrobeGarment.lod` over a level's split, UVs and triangles; `wardrobe_lod_placed`, a placed garment's level (`FLAG_PLACED`); `wardrobe_reduce` |
| `format/types.ts`, `manifest.ts`, `lod.ts`, `garment.schema.json` | H5, H7 | a level's material `groups`; the binding's meaning; `FLAG_PLACED` |
| `tools/human/wardrobe/import.mjs` | H1–H7 | the command: `--category`, `--bands`, `--template`, `--unit`, `--up`, `--yaw`, `--align auto|check|none`, `--push-out auto|none`, `--pick`, `--part`, the licence, `--force-with-report` |
| `import_ctx.mjs` | H2–H6 | the reference bodies, their cages and the wasm, once a band |
| `import_qa.mjs` | H6 | the QA try-on over §14's bodies at rest and the ROM (arms up 150°, elbows, squat, sprint): `report.json`, `report.txt`, `qa.png` |
| `import_pack.mjs` | H7 | `garment.json` and a `.hgld` a level, the licence gate, the failed-QA gate, the `ATTRIBUTION.md` line once |
| `footwear.mjs` | H2–H3 | shoes made on the reference's feet kept as made; a shoe's separate pieces all sole or none, by majority |
| `checks/h.mjs` | H1–H8 | the check, its pictures and the 25 artist garments |

## The check (`docs/adam/wardrobe/phase-h/`): 28 of 31

| | Result |
| --- | --- |
| H1 GLB, OBJ and an OBJ in a zip alike | 3232 vertices, 6472 triangles each, 0 m apart |
| H1 the zip's refusals | `../`, absolute and backslash members, and an archive over its cap, refused |
| H1 FBX | refused with what to do (W13), alone and in a zip |
| H1 units | the tee in cm, inches and mm found, 0 mm off |
| H1 axes | the tee written Z up turned back, 0 mm off as made |
| H1 a MakeHuman `.mhclo` | placed on the reference exactly; 1.73 % inside before the push-out |
| H2 the tee turned 20° and moved 7 cm | turned −19.9°, within 2.18 mm (median; p90 2.25) |
| H2 `--align check` | stops with the proposal |
| H2 a tee made on raised arms (90°) | the sleeves 53.3° off; p90 93.95 mm before, 8.13 mm after |
| H3–H8 the fixtures import | 36 of 36 in four bands, 447 ms each on average |
| H3 openings named | 36 of 36 |
| H3 rigid parts | 50 groups in 36 garments |
| H3 the category suggested first | 36 of 36 |
| H3 the bottoms sided | left and right alike in all 8 |
| H3 the heel as made | 4 of 4 within 2 mm (40.7–42.3 mm) |
| H3 the glasses' hinges | 4 of 4 |
| H4–H5 the levels | 125 of 180 within target, 55 held above it by the cut's rules (the most 148 for 24, the infant shorts' far) |
| H5 a level's vertices the editor's | 144 levels |
| H4 the progress events | 36 of 36 in order |
| H7 both readers byte for byte | 36 garments, 180 levels |
| H5 the UVs kept | the MakeHuman tee: 0 of 1552 render vertices not the editor's |
| **H6 every adult fixture passes or warns** | **5 of 9**: the vest, shorts, trousers and shoes fail |
| H6 each fixture failure an earlier phase's | 5 of 5: Phase D's deepest bends (vest arms up 2.12 %, shorts squat 3.83 %, trousers squat 2.72 %) and footwear's strain on the elderly (1.52 % past 0.5) |
| H6 the report | JSON, text and pictures in `qa-tee/` |
| H7 the tee packed | `garment.json` and five `.hgld` |
| H7 the gates | no licence refused; a failed QA refused unless forced |
| H7 `ATTRIBUTION.md` | its line once, under its heading |
| **H8 every artist garment imports** | **23 of 25**: Cap 5 and the sunglasses refused |
| **H8 every artist garment passes the QA** | **2 of 25**: the MakeHuman tee and fishing hat warn |
| H8 the fixtures end to end | 36 of 36 imported and round-tripped |
| §13.1's time | 19 096 vertices in 1.14 s (QA apart) |

The artist garments (each one's whole record is in `check.json`):

| Garment | From | Status | First failure |
| --- | --- | --- | --- |
| T-Shirt (zip) | `models/` | fail | strain 21 % past 0.5 (thin woman); 5.4 % in the elbows pose |
| Color Block Tee | `models/` | fail | strain 4.1 % (heavy man); 3.7 % sprinting |
| Tie-Dye T-Shirt | `models/` | fail | strain 4.5 % (muscular man); 5.2 % in the elbows pose |
| V-Neck Long Sleeve | `models/` | fail | strain 7.7 % (elderly woman); 7.3 % sprinting |
| cargo pants | `models/` | fail | strain 5.2 %; 5.1 % squatting; the left ankle not found |
| Bucket Hat | `models/` | fail | strain 0.62 % (elderly woman) |
| Hats Pack 4, model 4 | `models/` | fail | strain 0.86 % (elderly woman) |
| Airmax, model 0 | `models/` | fail | strain 43 %; 1.8 % at rest |
| sporty tee | drive | fail | strain 4.1 %; 5.9 % in the elbows pose |
| tank top | drive | fail | strain 1.1 %; 4.9 % squatting |
| zip-up hoodie (269k vertices) | drive | fail | strain 18 %; 1.5 % at rest |
| cargo shorts | drive | fail | strain 3.3 %; 4.7 % squatting |
| woven pant | drive | fail | strain 7.8 %; 4.2 % squatting |
| Cap 5 | drive | refused | its pick holds one of two touching caps; no unit fits |
| sunglasses pack, 0 | drive | refused | it lies flat (11.6 mm tall, 416k vertices): no temples behind the front |
| High Heel Shoes | drive | fail | strain 47 %; 2.7 % at rest |
| basic tee | MakeHuman | **warn** | strain 5.7 % past 0.25 |
| shirt and tie | MakeHuman | fail | strain 15 %; 6.4 % in the elbows pose |
| keyhole tank | MakeHuman | fail | strain 4.4 %; 5.2 % squatting |
| jean shorts | MakeHuman | fail | 13 % squatting |
| classic jeans | MakeHuman | fail | strain 0.55 %; 2.1 % squatting; the right ankle not found |
| fishing hat | MakeHuman | **warn** | strain 6.2 % past 0.25 |
| Sagerfrog glasses | MakeHuman | fail | the front 1.75 mm off the face (2 wanted); a temple 1 mm inside |
| oxford | MakeHuman | fail | strain 51 %; 5 % at rest |
| sneakers | MakeHuman | fail | strain 40 % |

The pictures:

- `import.png`: the tee moved and the tee on raised arms, each aligned; the fixtures as imported, with their QA.
- `qa-tee/`: the procedural tee's QA report and picture.
- `qa-mh-tee/`: the MakeHuman tee's.

## What the check caught, in order

1. **The shorts' leg openings went missing.** A 4-vertex sliver left by the weld counted as a loop. Loops under 8
   edges are now dropped, here and in the cut.
2. **The glasses came in at 0.52×.** Units were judged by a box the temples don't fill. Eyewear is now judged by its
   width against the head's.
3. **The cap was turned to −z up**, and its brim named `part.1`. A frame is now changed only past 3 cm off, by half for
   a hat, and a brim may be a closed piece.
4. **Two shoes' tint slots were both `sole`.** Slots are now named uniquely.
5. **The three-quarter tee was seated −12° off** (strain 6 %). The arms check now starts at 20°.
6. **The glasses' temples weren't found.** A temple made as a bar has as many vertices at its hinge as at its tip, so
   the vote tied. Pieces are now judged by the centre of their bounds.
7. **The fixture shoes moved 7.5 mm**, and then the young bands' came in upside down with 58–116 mm heels. Shoes whose
   box holds both of the reference's feet are now kept as made. A sole that split into sole and cloth is now held
   together: a separate piece is all sole or none.
8. **The wasm stopped (`unreachable`) in `hide`.** The check had picked `._t_shirt_basic_tucked.obj`, an empty macOS
   sidecar. The reader refuses `._` files, and `prepare` refuses a model with no triangles.
9. **ICP recovered only 13.7° of 20°.** A coarse turn (±30° in 5° steps) now goes first: 19.9°.
10. **The raised tee:** a 35° raise moved the sleeves only 19°, so the check raises 90°. Posing the reference by the
    sleeves' angle under-corrected (p90 68 mm); a search over the angle seats them (8.13 mm).
11. **Buttons welded to the shirt at one vertex.** The weld now splits a bowtie vertex, one a fan.
12. **The glasses were suggested as a hat.** A glasses-shaped box now tips the suggestion.
13. **The `.mhclo` test was wrong.** MakeHuman's OBJ isn't authored on the raw base (27 mm off after the offset). The
    check now tests the placement itself.
14. **The far levels missed their 24-triangle targets.** The cut's rules stop them (an opening's 8 edges, a piece's 8
    triangles). The check accepts a level held above target when every collapse left was refused for a rule.
15. **The UV check read the wrong vertices.** A level's split indexes its cloth list, not the editor's.

Earlier checks were run again against the new binding: see the commit's message for C–G's counts.

## Open

- **Fit strain at the body extremes.** Most artist tops fail on the thin woman, the muscular and heavy men and the
  elderly woman (4–21 % past 0.5). The procedural fixtures pass on the same bodies. The fit's detail transfer on a
  dense, loose garment wants a look in Phase K.
- **Phase D's deepest bends** (squat, elbows, arms up 150°) fail most bottoms and tops over the ROM.
- **Footwear's upper:** every artist shoe fails strain by 35–51 %. The push-out on the foot's coarse cage stretches it,
  and the upper's girth isn't fitted, only its length. A heel pose is also missing from the QA.
- **Openings missed:** the cargo pants' left ankle and the classic jeans' right. Each is one leg's loop merged with a
  seam, and the importer reports what it found.
- **Packs `--pick` can't split:** Cap 5's two touching caps. The sunglasses want their frame stood up and the remesh
  tool.
- **The Sagerfrog glasses** sit 1.75 mm off the face (2 wanted), with a temple 1 mm in. G4's solve on MakeHuman's
  frames wants a look.
- **The runtime (Phase J)** must decode the new binding, which needs the authoring cage's normals, and honour
  `FLAG_PLACED`.
