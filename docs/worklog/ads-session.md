# Adverts, posters and signs: session log and handover (16 Dec 2026)

Kobina's request (16 Dec 2026), and his two follow-ups in the same session:

1. Bring the billboards and posters in `/Volumes/Arx 1T/chale_city_individual_billboards` into the project, and the
   billboard models there too. The city is **Chale City** (fictional): no real brand or owner anywhere.
2. Make a **portrait copy of one of the landscape billboards**.
3. Put the **paper flyers in the metal+glass median billboard** (the lightbox) and line some up **between Shiashie and
   Okponglo** (N4 median).
4. Let **street light posts carry an optional sign**, and set some up **between Dzorwulu junction and the Dimples
   flyover**.
5. Put **one 3-sided billboard stand at Tetteh Quarshie interchange**.
6. Then fill **the places that already hold billboard stands and poster spots** (roads.py's rule billboards, bus
   shelters' advert slots).
7. Follow-up: "there's an A sign and a corresponding design too. place 3 on pavements 2 random and one at Nyamekye
   intersection to tabora" (the chalk A-frame with the "Rooms for rent" design).
8. Follow-up: "one of the billboard stands is large in tris and probably not even free. ignore it. will be nice if the
   billboard stands are customisable so I can edit it's size to fit an image and vice versa". The big V-shaped OBJ
   stand (the `Billboard` folder / `Billboard.zip`, about 93k triangles, no licence, a Russian "План" advert) is
   **left out**. Every stand's face width and height are to be editable: the frame stretches, its members keep their
   thickness, with "fit board to picture" and "fit picture to board" (crop).

Nothing of this is in the game yet: the assets are made, the Rust crate is written but not yet built or tested, and
the renderer, the Quality field, the placements and the editor are still to do. Nothing is committed.

## State of each step

| # | Step | State |
|---|---|---|
| 1 | Plan (perf-gate) | done, design below |
| 2 | Stands' models and the pictures' arrays | done, two small fixes left (below) |
| 3 | Resizable stands, pictures fit or cropped | Rust written (`wasm/accra-ads/src/lib.rs`), **not built, tests not run**; shader, renderer, editor to do |
| 4 | Portrait copy | designed as stand kind 1 (same pieces, face 4.8 x 6.4 m); needs the renderer |
| 5 | Flyers in median lightboxes, Shiashie to Okponglo | to do |
| 6 | Street light signs, Dzorwulu to Dimples | to do |
| 7 | Three-sided stand at Tetteh Quarshie | to do (kind 3 in the crate) |
| 8 | Three chalk A-frames | to do (kind 6) |
| 9 | Rule billboards (Props 12/13) and bus shelter ads | to do (crate turns Props 12/13 into stands already) |
| 10 | Look check, perf before/after, ATTRIBUTION.md, report | to do |

## Files

Own files of this session (all untracked or one hunk in a shared file):

- `tools/ads/stands.py`: Blender script, the stands' pieces from the source models.
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/ads/stands.py [-- monopole double lightbox chalk]`
  Writes `pipeline/cache/ads/pieces/<piece>_<near|far>.bin` and the GLBs' images as PNGs beside them.
- `tools/ads/pieceshots.py`: Blender viewer of the pieces, coloured by kind and by stretch flag (for checking).
- `tools/ads/catalogue.json`: the pictures, in layer order. **Append only**: the layer is the index.
- `tools/ads/pack.py`: `uv run --no-project --with pillow --with numpy python tools/ads/pack.py`. Writes
  `public/textures/ads.bin`, `stands_{albedo,normal,orm}.ktx2`, `ads_{1024,512,256}.ktx2`, and generates
  `src/render/ads/catalogue.ts`. (System `python3` has no numpy: use the `uv run` line.)
- `src/render/ads/catalogue.ts`: generated, do not edit.
- `wasm/accra-ads/Cargo.toml`, `wasm/accra-ads/src/lib.rs`: the crate (profile copied from accra-bins,
  wasm-bindgen =0.2.129).
- `tools/build-wasm.mjs` (shared file, other sessions have hunks in it): this session added only the line
  `ads: ['wasm/accra-ads', 'src/wasm/ads', 'accra_ads'],` after `bins`. Build with `npm run wasm -- ads`.
- this log.

Gitignored outputs (`public/textures/` and `pipeline/cache/` are ignored):

- `pipeline/cache/ads/source/`: `monopole.glb`, `double.glb`, `lightbox.glb`, `chalk/model_0.obj` + `street_sign_*.png`.
- `pipeline/cache/ads/art/`: Kobina's 24 pictures, renamed (`bb_*`, `bbv_*`, `banner_*`, `logo_*`, `poster_*`,
  `chalk_rooms.webp`). `poster_meetme_b` is a duplicate and not used.
- `pipeline/cache/ads/pieces/`: the pieces (above).
- `public/textures/ads.bin` (812 KB), `stands_albedo.ktx2` (613 KB), `stands_normal.ktx2` (964 KB),
  `stands_orm.ktx2` (239 KB), `ads_1024.ktx2` (3.6 MB, ETC1S), `ads_512.ktx2` (1.0 MB), `ads_256.ktx2` (330 KB).

## Sources and licences

| Model | Author | Licence | Used as |
|---|---|---|---|
| "Metal Billboard Advertising Single Sided [Free]" (Sketchfab) | Jotrain Models | CC BY 4.0 | monopole: head, pole, beam |
| "Billboard (.psd layered texture maps included)" (Sketchfab) | TampaJoey | CC BY 4.0 | the two-faced lattice board |
| "Street billboard" (Sketchfab) | Huub Ritfeld | CC BY 4.0 | the median lightbox |
| Standing chalk signboard (Sketchfab) | "Saandy" | **unknown: ask Kobina** | the A-frame |
| "Billboard" OBJ set | unknown | none found | **not used** (Kobina: ignore it) |

`ATTRIBUTION.md` is not yet updated for any of these.

The pictures are Kobina's own (Chale City brands: BoilMax, No Wahala, BigMart, ZoomRat, Chale FM, Sika Bank,
ChopTime, ChaleTel, Happy Brother, ASS TV, the city's logo, and the posters).

## The pieces (ads.bin)

Game frame of every piece: y up, the face looks -z, the viewer's right is -x, foot at the origin. Each vertex is 48
bytes: f32 position, normal, uv, anchor (x, y); u8 layer, kind, flags, occlusion, r, g, b, gloss.

- **kind**: 0 its own texture (layer in the stands' arrays: 0 monopole, 1 the double's frame, 2 its walkway grate,
  3 chalk), 1 flat colour (r, g, b, gloss), 2 advert face (uv 0..1 over the face, left to right as seen from in
  front, top down), 3 advert behind glass (the lightbox).
- **flags**: 1 stretches across, 2 stretches up (parts spanning at least half the face's width or height); else the
  part keeps its size and moves with its middle (the anchor).
- meta per piece (json in ads.bin): name, w, h (face), base (the face's foot height), core (the middle zone that does
  not stretch across), oneSided, fw, fh (the face rect), lo, hi (bounds), tris (near, far).

| Piece (order in ads.bin, mesh = piece*2 + level) | Near tris | Far tris | Notes |
|---|---|---|---|
| 0 monohead | 1398 | 167 | face 10.77 x 3.45 m, base 8.63, core 0 |
| 1 monopole | 188 | 188 | 10.74 m, core 99 (never stretches across) |
| 2 monobeam | 69 | 69 | core 0.8 |
| 3 double | 4483 | 1120 | face 7.12 x 2.53, base 4.90, core 0.6, two faces |
| 4 lightbox | 208 | 62 | face 1.19 x 1.86, base 0.89, core 0.06, glazed both sides |
| 5 aframe | 1333 | 136 | 1.05 m tall, both boards are advert faces |
| 6 lampsign | made in pack.py | | panel 0.75 x 1.33 along +x from CORE 0.16 (the arms), base 3.3, faces +-z, oneSided |

**Two fixes still to make in the assets, then re-run stands.py and pack.py:**

1. Advert-face vertices must carry their **side** in the layer byte (0 front, 1 back) so the shader picks the front
   or back picture. In `stands.py` `write_piece`, set `layer = side` when `adk`; in `pack.py` `lampsign()`, the back
   quad (normal +z) gets layer 1 (the `quad()` tuple's first byte).
2. Add **`fz`** (the front face's plane z) to each piece's meta (stands.py meta from the face rect's z; lampsign
   `-D/2`), and pack.py must write it into ads.bin's json. The crate needs it to push the three-sided stand's heads
   out from the pole.

pack.py was edited so `ads_1024` is ETC1S too (UASTC was 19 MB); the file in `public/textures/` is already the ETC1S
one. Re-running pack.py will remake it the same way. (basisu at `pipeline/cache/tools/basis_universal/bin/basisu`
must be run from inside its temp folder with relative names, or it writes nothing.)

## Design (perf-gate)

**Stand record** (16 floats, `STAND` in the crate): kind, x (east), y (north), foot height, heading (radians,
clockwise from north, the way the face looks), face width, face height, clearance (the face's foot over the ground),
picture layers front / back / third (-1 none), fit (0 crop to the face, 1 stretch), pole thickness, 3 spare. A 0
width, height, clearance or thickness means the kind's own.

| Kind | What | Default face (m) | Clearance |
|---|---|---|---|
| 0 single | head + beam + pole | 9 x 5.06 (16:9) | 7.6 |
| 1 portrait | the same, upright (the "portrait copy") | 4.8 x 6.4 | 6.0 |
| 2 twin | two heads back to back | 9 x 5.06 | 7.6 |
| 3 three | three heads round one thick pole, pushed out to the triangle's inradius (0.2887 W + 0.35 m) | 9 x 5.06 | 8.0 |
| 4 double | TampaJoey's lattice board | 7.6 x 4.28 | 4.9 |
| 5 median | the lightbox | 1.19 x 1.86 | 1.0 |
| 6 aframe | chalk A-frame | its own | - |
| 7 lampsign | a street light's sign | 0.75 x 1.33 | 3.3 |
| 8 legs | a head on two legs at +-W/3 (the rule's medium billboard) | 6 x 3.38 | 3.2 |

**From road chunks** (`Ads.set(key, props)`, Props stride 6: type, x, y, z, heading, variant): type 12 (large rule
billboard) becomes kind 0 (6 in 10, by a hash of the spot) or kind 4; type 13 (medium) kind 8; type **44 (new,
PROP.lampSign)** kind 7 with variant = picture | width dm << 8 | height dm << 16, its heading the lamp arm's. Pictures
for rule ones are picked by hash among the catalogue's `billboard` kind (`boards` list given to `new`).

**Instance** (what `select` fills, per list `level * 7 + piece`): matrix (16) and three vec4:
size (kx across beyond the core, ky up above the face's foot, core, base), crop (front u scale, v scale, back u, v:
`uv' = 0.5 + (uv - 0.5) * s`), picture (front layer, back layer, glow 0 none / 1 lit by its lamps / 2 backlit, kb the
scale below the face's foot). Crop to cover: face aspect f vs picture aspect a: a > f gives u scale f/a, else v scale a/f.

**Shader (to write)**: `mapX(x) = |x| <= core ? x : sign(x) * (core + (|x| - core) * kx)`; `mapY(y) = y <= base ?
y * kb : base * kb + (y - base) * ky`; stretched axes use the vertex's own coordinate, anchored parts map their
anchor and add the offset; normals divided by k on stretched axes; ad faces sample the pictures' array at the layer of
their side (front or back); a `customDepthMaterial` with the same deformation (as `src/render/aerials.ts` does) so the
shadow matches; night emissive by glow.

**Crate** (`wasm/accra-ads/src/lib.rs`, written after `wasm/accra-bins`): `Ads::new(arch, aspects, boards)` (arch =
12 floats a piece: w, h, base, core, oneSided, fw, fh, fz, radius, middle height, top, small), `set(key, props)`,
`set_stands(key, recs)`, `set_gone(xy)` (knocked-down furniture from `src/game/broken.ts`), `select(view33, cam x y z,
near, far, near_small, far_small)` with `viewCull.pack`'s 33 floats, `count/mats_ptr/insts_ptr(k)`, `total()`.
Five unit tests in the file. **Not yet compiled**: run `cargo test` in `wasm/accra-ads`, then `npm run wasm -- ads`.
Things to check when it first builds: the piece's view-test middle and radius when resized (written loosely: use
`base*kb + (mid - base)*ky`), `fw` for pieces with a core (`2*core + (fw - 2*core)*kx`), and for oneSided pieces
kx = W / fw.

**Renderer (to write)**: `src/render/ads/stands.ts`, modelled on `src/render/wasteBins.ts`: load ads.bin and the
ktx2 arrays after the city is ready (`loadKtx2`), one InstancedMesh per piece and level (14), the material and depth
material above, `update()` refilling from the crate on `viewCull.version` or camera move, `memory.add` for the
buffers and textures, warm the programs (`src/render/warm.ts`). Wire it in `src/main.ts` the way wasteBins is
(about lines 748, 804-806, 1148, 1379, 1534 `placedAssets.gameProps`, 1892 update).

**Quality field (to add)** in `src/core/quality.ts`, e.g. `adStands`: near range (m) and picture size per preset.
Proposal: Low 256 px pictures, far level only, short range; Medium 512; High and Ultra 1024. Off means nothing loaded.

**Hooks into existing systems (to do)**:

- `src/render/props.ts`: an `ads` sink receiving chunks' records; add 12 and 13 to `drawnElsewhere` when the stands
  are on, so the old procedural billboards are not drawn twice; add PROP id `lampSign: 44`.
- `src/data/worldEdits.ts`: `FurnEdit` and `PolePlace` get `sign?: { ad: number, w: number, h: number }`;
  `src/gen/roads.ts` `furnEdited()` (about line 1472) emits a type 44 record beside the lamp.
- `src/render/gameProps.ts` / world.json `assets`: placed stands as asset-library entries (`accra/ads/...`), with
  AssetPlace gaining picture(s), width, height, clearance, fit; the editor Properties pane (`panel(e)` items) gets an
  Advert picker, Width / Height, "Fit board to picture" and "Fit picture to board". Editor input rules from CLAUDE.md
  apply (Ctrl/Cmd adds to a selection, Shift only ranges).
- `src/render/shelters.ts`: `setAds(textureArray, campaigns)` with the poster layers (6 slots a shelter; none placed
  today).
- Collision (`src/gen/collide.ts`): rule billboards already solid; placed stands are not solid yet (open question).

## Places (local metres, from places.json / names.json)

- Shiashie (4847, 1960) and (5574, 2091); Okponglo (4737, 3392): lightboxes along the N4 median between them.
- Dzorwulu Junction (1447, -262) [another at (3014, 876)]; Dimples roundabout over the N1 at (683, 574)
  (`pipeline/.../cuts.py` "dimples"): lamp signs on the N1 lamps between them, by FurnEdit.
- Tetteh Quarshie Interchange (4961, 1492) / (4404, 1298), the roundabout (5113, 1551): one three-sided stand.
- Nyamekye Junction (-3849, -610), Tabora Number 1 (-4186, -696): one A-frame on the pavement there facing the way
  to Tabora (Kobina's family compound, see the memory "The Koomson's compound"); two more on random pavements.

## Open questions for Kobina

1. The chalk A-frame's licence (by "Saandy" on Sketchfab).
2. Should placed stands be solid to cars and the player?
3. Knocked-down medium billboards still throw the old procedural model's pieces.

## Rules that apply to whoever continues

perf-gate before any game code (and a before/after measurement through the one measurement queue: side sessions do
not measure); everything computational in Rust/wasm; look-check skill before calling any of it done (the full ring of
views, every place above); stage and commit only these files (the build-wasm.mjs line as a hunk); no screenshots in
git; the report from perf-gate at the end.

## 16 Dec 2026, second part (continued on Kobina's other account)

Everything above marked "to write" or "to do" is now built, except the shelters' slots and the placed stands'
Properties pane (below).

- **Pieces**: `tools/ads/stands.py` writes each advert face's side in the vertex's layer byte and the face's mean z
  (`fz`) in the meta; `tools/ads/pack.py` gives the lamp sign's back quad layer 1 and its `fz`, and paints out the
  maker's plate "JTG" on the monopole albedo (`no_plate`, layer 0). Re-run: ads.bin 812 KB, stands ktx2
  613/964/239 KB (albedo/normal/orm), pictures 3588 / 1030 / 329 KB at 1024 / 512 / 256 px, 23 pictures.
- **Crate**: `cargo test` 5/5 in `wasm/accra-ads`; `npm run wasm -- ads` builds `src/wasm/ads` (34 KB).
- **Renderer**: `src/render/ads/stands.ts` (`AdStands`): one instanced mesh per piece and level, 48-byte vertices,
  12 floats an instance (matrix rows, size, crop, picture layers, glow, kb), shape in the vertex shader and the same
  in the depth material, pictures from one ktx2 array, night glow (lightbox 1.1, lamp sign 0.45), refilled on 8 m of
  movement or a `viewCull.version` change, knocked-down furniture sent to the crate (`broken.onChange`), programs
  warmed at load, memory registered.
- **Quality**: `adStands` (near range, m; 0 = off, nothing loaded) and `adPictures` (px): Low 40 / 256, Medium 80 /
  512, High 150 / 1024, Ultra 250 / 1024.
- **Hooks**: `props.ts` (sink, PROP `lampSign: 44`, rule billboards 12/13 and 44 drawn here when on), `main.ts`,
  `gameProps.ts` (assets `accra/ads/{single, portrait, twin, three, lattice, legs, lightbox, aframe, lampsign}`,
  category "Accra adverts", STAND records, pick box from the face), `worldEdits.ts` (`AssetPlace.ad`,
  `FurnEdit.sign`), `roads.ts` (type 44 records at a lamp with a sign: variant = pic | w dm << 8 | h dm << 16),
  the furniture module and panel (Sign toggle, Picture, Width / Height, "Fit board to picture", shown when
  `adStands > 0`).
- **Placed** (public/edits/world.json; backup in the session scratchpad as world.before-ads.json): 16 lamp signs on
  every 6th N1 lamp between Dimples (x 683) and Dzorwulu (x 3014), ASS TV and ASS TV Live alternating; 13 lightboxes
  `ad-n4-1..13` on the N4 median from Shiashie (y 2050) to Okponglo (y 2960), posters both sides; `ad-tq-three` at
  Tetteh Quarshie (5035.5, 1591.4), ChaleTel / Sika Bank / Chop Time; A-frames `ad-aframe-nyamekye` (-3832.4,
  -609.3; moved 1.3 m off the red kerb strip onto the pavement), `ad-aframe-osu-1` (4310.6, -4827.6, Danquah Circle),
  `ad-aframe-osu-2` (4332.1, -4895.2).
- `npx tsc --noEmit -p .` clean.

**Seen in the game (High, 1280x800, by day)**: the two-legged medium stand at (5044, 1212) with BoilMax; the
monopole at (5299, 1363) from front, back and side; the three-sided stand at TQ (a triangle, pictures right); an N4
lightbox (post partly in tall grass); an N1 lamp sign at (984.8, 645.1), panel reaching over the road and faces along
it; the Nyamekye and first Osu A-frames standing on the pavement.

**Still wrong or not seen**: the three-sided stand's head brackets poke out at its corners; not yet seen: the full
look-check ring, the far level, night, shadows, Osu A-frame 2, the lattice double (kind 4), the portrait (none
placed), Low and Medium.

**Not built yet**: the placed stands' Properties (picture pickers, Width / Height, the two fit buttons, clearance);
the bus shelters' advert slots (`shelters.ts setAds`); ATTRIBUTION.md lines (Jotrain Models, TampaJoey, Huub Ritfeld,
CC BY 4.0; the chalk A-frame's licence unknown).

"To Tabora" was read as the N1 north pavement at the Nyamekye Junction label, the board facing east: Kobina to
confirm.

**Cost** (16 Dec, no measurement queue active, load about 2.6; `tools/profile.mjs '{"x":{}}' --q=high`, uncapped
interval, median of 240 frames a run, three interleaved rounds of on (default) and off (`--qset=adStands:0`), same
build, the dev server on :5173, M3 Pro, headless Chromium):

| Pose | off | on | |
|---|---|---|---|
| N4 median among the lightboxes (4760, 2300, 2 m, 0°, 2°) | 10.31 | 10.30 | 0 |
| N1 by the lamp signs (900, 640, 2 m, 90°) | 13.29 | 13.25 | 0 |
| Tetteh Quarshie, the three-sided stand filling the view (5000, 1560, 2 m, 30°, 4°) | 12.00 | 12.18 | +0.18, about 10 draws |
| bench / street / air | 12.41 / 12.92 / 12.25 | 12.45 / 12.84 / 12.19 | within noise |

All under the 0.3 ms that one pair can resolve; the TQ difference was there in all three rounds. Triangles and draws
swing between runs by whatever has streamed in (±0.4 M, ±80), more than the stands add. High's frame at these poses
(10-13 ms) is already over the 8.3 ms gate before the stands: not from this work. Not measured: Low, Medium, Ultra,
the bench flight, night, the first-load stall of the ktx2 arrays.

The three-sided stand from above (5035.5, 1591.4, 22 m): the heads' end frames cross and poke past each corner by
about half a metre; at eye level it reads as a board with its neighbour's edge frame beside it. Still open.

## 16 Dec 2026, third part: physics paused, shelters' posters, the stands' Properties, portrait, three-sided corners

Kobina, mid-turn: "pause physics and do all the billboard signage and posters"; then "make new posters for the bus
shelters"; then "ok go ahead" on finishing every open item.

**Physics, paused and untested.** Built and type-checked, never run in the game: placed stands solid in the game worker
(`adsInto` in `src/workers/game.worker.ts`, the page's list from `sendGameProps` → `AdStands.setSolid` → `game.ts` sends
`{type:'ads'}` on a version change), a new loose kind `AD_STAND = 45` (`wasm/accra-phys` `knock_loose`: lightbox 140 kg,
A-frame 14 kg, others 600 kg), and a knocked-down stand drawn as the stand itself falling (`accra-ads` `loose()` gives
the stand's pieces at the origin; `AdStands.debrisMesh` places them on the body; `main.ts` routes `PROP.billboardMedium`
and `AD_STAND` to it), so the old billboard's pieces no longer appear. The scratch crash test
(`scratchpad/tools/adcheck.mjs`) never got a clean run (kerb, steering, street-life bike), then was paused.

**Shelters' posters.** `tools/ads/shelterposters.mjs` lays out 16 Chale City posters in HTML in the faces' own shapes
(6 back panel 2.84:1, 6 side 2:3, 4 strips 1:4.9; fonts from `pipeline/cache/fonts`, marks from `public/brand`; every
brand, church, school, number made up) and prints them with Playwright to `pipeline/cache/ads/shelter/`.
`tools/ads/shelters.py` packs 6 campaigns × 6 faces: the faces to the road and inside are the shelters' own posters,
the rear faces Kobina's pictures (blur-fitted where their shape is off). `shelterads_512.ktx2` 978 KB,
`_256` 349 KB. `AdStands.shelterAds` loads it after `ready`, `shelters.setAds`. Seen in the game on High at the
Shiashi Taxi Station shelter (4832.95, 1956.2): back panel from the road, rear from behind, side panel and strip, all
the right way round. The shelter at (4789.9, 2035.45) stands with its back inside a shop wall (an older placement,
not this session's).

**Stands' Properties.** `src/editor/panels/adStand.tsx`, put into the placed asset's pane (`asset.tsx`): a picture per
face (the kind's own pictures first), Width, Height, Clearance, Pole thickness, "Fit board to picture" (height from
width), "Fit picture to board (crop)", "Stretch picture to board". **Fix that came with it**: `recOf`/`assetEntity` in
`placedAssets.tsx` did not carry `ad`, so a Save in the editor would have wiped every placed stand's pictures and size;
now they carry it and a change to it rebuilds. Type-checks; not yet clicked through in the editor.

**Portrait stand placed**: `ad-spintex-portrait`, kind 1, Spintex Road (5335, 1384), facing the road, Happy Brother.
Seen at eye level from across the road.

**Three-sided corners**: the heads pushed out by w·0.2887 + 0.2 m (was + 0.35 − 0.565, so they crossed). From above
at 22 m the three faces now meet at their corners; eye level from the slip road reads clean. Crate test updated,
`cargo test` 6/6.

**Cost**: the posters are the same texture array the shelters sampled before, smaller; no new draws or passes.
Measured at the shelter (High, uncapped, 3 interleaved rounds, `tools/profile.mjs --pose=4838.9,1956.6,1.7,250,3`):
adStands on 23.24 ms, off 23.73 ms (medians). The machine was loaded (a Brave tab on the GPU, load 10.9): frames are
about double the usual, so this shows no cost above ~0.5 ms and nothing finer.

**Not done / not checked**: night, Low and Medium, far views of the new pieces; the editor pane clicked through; the
physics (paused); a clean perf run on a quiet machine.

## 16 Dec 2026, fourth part: the shelter posters made again

Kobina, on the first set: "remove the tacky red, yellow, green bands ... we can't look like AI slop. also remove any
forced afro-centric crap in the artworks. Ghanian art is cosmopolitan international and modern like all art from the
world. make the artworks better and som photorealistic."

- Gone: every red-yellow-green band (TroTroGo, the Metro bus, Clean-up Saturday, the TroTroGo strip), the dot and
  stripe fills, the circles, the "kente" line on the wedding fair, the "Chale Wote" show name (a real Accra festival's).
- 11 of the 16 posters are now photographs with type over them; Clean-up Saturday is type over a photo's lower half;
  the ChaleTel and keep-it-clean strips are type only. The lettering is Plus Jakarta Sans, Space Grotesk, Playfair
  Display and Noto Serif Display (OFL, copied from ~/Library/Fonts into pipeline/cache/fonts; ATTRIBUTION.md).
- The photographs: Seedream 4.5 through Kobina's ElevenLabs account (flow nOkoBBI0nw8MOSkspUqV), 13 made at 121
  credits each (1,573 credits). vidIQ had 0 credits. Kept in pipeline/cache/ads/shelter/photos (gitignored: the
  flow keeps the originals). Two were made again because the generator wrote fake lettering into them (kenkey: a
  "Ga Kenney" title and a barcode; the drama: neon shop signs). The bus photo has gibberish in its sky's left third:
  the layout shows only the right two thirds. The footballer's flag badge was painted out with a patch of his shirt.
- Texture: shelterads_512 1,335 KB (was 978 KB this morning, 1,188 KB before this session), _256 436 KB. Same pixel
  size and format, so the same GPU memory; photos compress less than flat colour, so about 360 KB more to download.
- Seen in the game at the Shiashie shelter (4832.95, 1956.2) from four sides at 9 m and 4 to 5 m: ChaleTel on the
  road face, Three Nights of Thunder on the small side, the ChaleTel strip on the end, all the right way round and
  sharp at 4 m; his BoilMax, Midnight Fire and Happy Brother on the outer faces.
- Not checked: the other five campaigns in the game (seen only on the sheet), night, Low/Medium (shelters are
  High/Ultra only), far views.

## 16 Dec 2026, fifth part: the boards lit by their lights

Kobina: "work on the lighting for the billboards"; on the first shots: "that even glow is not natural. they should be
lit by their lights"; then "I still see the even glow. the 3 sided billboard at tetteh quarshie ... it's not lit by the
lights"; then "are they real lights? why is the light not affect the surroundings".

Before: at night every face had a flat emissive (0.45 x its picture; lightbox 1.1), the lamps did not exist (stands.py
had dropped the monopole's glow cards) and nothing round a board was lit.

Now:

- **The face lit by its lamps** (`FACE_LIGHT_GLSL` in `src/render/ads/stands.ts`): a row of floods one every 2.6 m of
  the face's width (2 to 6), 0.45 m over its top edge and 1.25 m out (the lattice board: under its foot, crate glow 3),
  each a cone aimed at 0.3 of the face's height, falling off as (d/r)^2.5 with a hot middle and a little spill. The
  face's size in metres comes from the uv's screen derivatives against the piece's own resized position (no new
  attribute; works at any editor size). Bright scalloped cones in the upper third, lower corners a few per cent. The
  shape was picked from offline previews (scratchpad `profiles*.png`): the first, gentler fall (p 1.5, wide beams) read
  as an even glow, as Kobina said. Lightbox: two tubes behind the poster, dimmer at the edges and corners.
- **The lamps as things**: new piece `floodlamp` (pack.py, 62 / 14 triangles: post, gooseneck arm, housing, yoke, lens
  of vertex kind 4 glowing at night, vec3(9, 8.2, 6.8) for the bloom), placed by the crate at the same spots
  (`lamps()`, `LAMP_EVERY` 2.6), flipped under the lattice board by an up scale of -1 (its vertices carry flag 2 so the
  flip applies; anchored ones ignored it at first and hung in front of the face). No shadow. PIECES 8.
- **Real light into the street** (crate `lights(key)`, records in `src/render/lights` layout, owner `ads:<key>`): one
  spot per lit face, 0.6 m in front of its middle, thrown 40 degrees down, cone 25 / 80 degrees, 5000 cd for a 45 m2
  face (scaled by area), 4,000 K, reach clearance + height + 12 m, flags night + no corona; it cannot reach its own
  face (its cone looks away). A median lightbox: an all-round 150 cd 5,000 K light at its middle, reach 5 m. Sent when
  a group changes and again when something is knocked down; none per frame. Off with Quality.lights 0 (Low): the faces
  stay lit by their own shader there, the street round them is not.
- Crate tests 7/7 (lamp positions on a single's top edge; a face's light in front, forward and down; none once knocked
  down). `npx tsc --noEmit -p .` clean. ads.bin rebuilt by running only the geometry part of pack.py (the ktx2
  textures untouched): 820 KB (was 812).

**Seen in the game (High, 1280x800, :5173, shots in docs/screens/look/ads-light-*)**: TQ three-sided at night from
four sides at 14 m and 34 m and from 14 m up: three cones under three lamps per face, a pool on the grass in front of
each face, the pole and its ladder lit; the monopole (No Wahala) and portrait (Happy Brother) from four sides, the
warehouse roof and ground in front of the monopole lit; the legs stand (BoilMax); the N4 lightboxes; a test lattice
board injected for the shots (kind 4 at 5270, 1420; never saved): lamps hang under its foot, the warehouse wall in
front lit. By day: the lamps read as dark housings on goosenecks; faces as before.

**Still wrong or not checked**: the three-sided stand's corner lamps of the neighbouring faces stand off its corners
(as on a real one, but worth Kobina's eye); the lattice board's lenses face up into its walkway, so from the street
its lamps show no glow; dark pictures (SikaBank navy) show the cones less; the bounce is one colour (4,000 K), not
the picture's; Low and Medium, Ultra not looked at; no lamp light on the board's own frame and catwalk.

**Cost**: at TQ, night, High, the three-sided stand filling the view (`tools/profile.mjs --q=high --extra=night=1
--pose=4728,1480,2,40,10`, three interleaved rounds, :5173): with the face cones and the lamp piece, before the real
lights: stands on 13.95, off 13.74 ms (+0.21; the stands cost +0.18 by day before this work, so the lighting is
inside the noise). After the real lights: not measured cleanly, the machine was loaded (Brave drawing on the GPU,
Zoom; frames 24-26 ms in both variants, rounds disagreeing). To do on a quiet machine.
