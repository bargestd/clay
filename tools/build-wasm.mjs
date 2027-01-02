// npm run wasm [-- gen|sim|veg|phys|audio|map|grass|vis|lights|human|cracks|trees|rig|live|hair|tops] (name the crate you changed: with none, all sixteen are built
// and optimised; WASM_JOBS=n for other than 6 jobs): build the Rust crates (simd128) with wasm-bindgen --target web and wasm-opt -O3:
//   wasm/accra-gen -> src/wasm/pkg      geometry kernels, loaded by the generation workers
//   wasm/accra-sim -> src/wasm/sim      street life (vehicles, people, dogs, birds), loaded by the simulation worker
//   wasm/accra-veg -> src/wasm/veg      vegetation: which plants are drawn at which level of detail, on the main thread
//   wasm/accra-phys -> src/wasm/phys    the game: physics (Rapier), vehicles, characters, ragdolls; loaded by the game worker
//   wasm/accra-clips -> src/wasm/clips  the people's motions: the store of shared parts made into the street's rows, once, in a
//                                       worker (src/workers/clips.worker.ts), and a pose at a time for the editor
//   wasm/accra-audio -> src/wasm/audio  engines, impacts and voices, run in an AudioWorklet: no wasm-bindgen (its glue needs
//                                       a TextDecoder the worklet has not), the plain module only
//   wasm/accra-map -> src/wasm/map      the minimap: the ground and the overview's lines, painted a tile at a time in its worker
//   wasm/accra-grass -> src/wasm/grass  the grass: which tiles of blades to draw a frame, where the plants stand (grass worker)
//   wasm/accra-turf -> src/wasm/turf    the editor's grass picks: the loops behind a click on road or site grass (editor only)
//   wasm/accra-sea -> src/wasm/sea      the sea: the wash, the waves' height, the waterline, what floats
//   wasm/accra-shore -> src/wasm/shore  the shore: the sand patches' map (shore worker)
//   wasm/accra-cabin -> src/wasm/cabin    the vehicles' insides, made for each body from one kit of parts and a design
//   wasm/accra-cars -> src/wasm/cars    the street's vehicles' models as the graphics card takes them, once at load, in a worker of
//                                       their own (src/workers/cars.worker.ts); a car at a time in the car editor
//   wasm/accra-vis -> src/wasm/vis      occlusion: the nearest buildings rasterised small, the city's objects tested (vis worker)
//   wasm/accra-lights -> src/wasm/lights the local lights: which light the frame, in screen tiles and depth bins, a call a
//                                       frame on the main thread (src/render/lights)
//   wasm/accra-human -> src/wasm/human  Adam: the body's bake, the joints, the population, the Wardrobe's fit (its
//                                       worker); its own repo's build until 7 Dec 2026, with these flags
//   wasm/accra-cracks -> src/wasm/cracks the road cracks: networks grown as real ones form, baked into the road shader's
//                                       texture once at load, in a worker of their own (src/workers/cracks.worker.ts)
//   wasm/accra-trees -> src/wasm/trees  our tree generator (EZ-Tree's options, ez.rs), for the plant playground (tools/veg/plants.ts)
//   wasm/accra-tops -> src/wasm/tops    the tops of the flat surfaces each generation result holds, for the near plane
//                                       (Quality.nearTops), in the generation and structures workers (src/gen/tops.ts)
//   wasm/accra-jewel -> src/wasm/jewel  Adam's jewellery: the places' frames, the placements and the per-pose placing on
//                                       the page, a chain's rest round the neck in its worker (src/human/wardrobe/jewellery)
//   wasm/accra-shoes -> src/wasm/shoes  Adam's placed shoes on the page: the body's feet measured, the fit stood, a pose's
//                                       maps, the pair's geometry; the page's press is accra-human's finish.rs, compiled in
//   wasm/accra-look -> src/wasm/look    Adam's garment view on the page (src/human/wardrobe/look/lookWasm.ts): the folds'
//                                       rings and blends a pose, the colour blocks, the spheres, the full skin's slots
//   wasm/accra-figure -> src/wasm/figure Adam's figure (src/human/figureWasm.ts): the base layer's form at a level's
//                                       switch (the body worker's and the page's), the far level's normals, the skin's
//                                       islands, frames and ridges, the figure's per-vertex loops
//   wasm/accra-crowd -> src/wasm/crowd  Adam's far crowd in a handful of draws (src/human/farBatch.ts): the batches'
//                                       room, the draw lists each frame, the indices moved into place, the maps' levels
//   wasm/accra-ladder -> src/wasm/ladder Adam's ladder's pick on the page (src/human/ladder.ts): each person's level
//                                       by its height on the screen against the preset's caps, one call a frame
//   wasm/accra-model -> src/wasm/model  the model editor's files (src/editor/model/glb.ts): a GLB's objects read into
//                                       the editor's arrays, the edited objects written as a GLB (the editor only)
//   wasm/accra-structs -> src/wasm/structs the footbridges (the structures worker), and an authored building's walls as
//                                       concrete (a generation worker with one edited so): src/gen/structs.ts
//   wasm/accra-ground -> src/wasm/ground the ground's height (src/gen/terrainSampler.ts): the heightmaps, coast, road beds,
//                                       gradings and sculpting once a worker, and what is split and laid on them; also
//                                       compiled into accra-gen, whose kernels read it where it lies
// Separate modules, so each user downloads and compiles only the one it runs.
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CRATES = { gen: ['wasm/accra-gen', 'src/wasm/pkg', 'accra_gen'], sim: ['wasm/accra-sim', 'src/wasm/sim', 'accra_sim'],
  veg: ['wasm/accra-veg', 'src/wasm/veg', 'accra_veg'], phys: ['wasm/accra-phys', 'src/wasm/phys', 'accra_phys'],
  audio: ['wasm/accra-audio', 'src/wasm/audio', 'accra_audio', 'raw'], map: ['wasm/accra-map', 'src/wasm/map', 'accra_map'], grass: ['wasm/accra-grass', 'src/wasm/grass', 'accra_grass'], turf: ['wasm/accra-turf', 'src/wasm/turf', 'accra_turf'],
  // the core: the list of everything drawn and who sees it (the page, a call a frame: src/core/scene, docs/core)
  core: ['wasm/accra-core', 'src/wasm/core', 'accra_core'],
  vis: ['wasm/accra-vis', 'src/wasm/vis', 'accra_vis'], lights: ['wasm/accra-lights', 'src/wasm/lights', 'accra_lights'],
  // the light bounced in a room: traced once in its worker, added up by how the lamps burn on the page (src/render/lights/bounce.ts)
  bounce: ['wasm/accra-bounce', 'src/wasm/bounce', 'accra_bounce'],
  // Chale City Mall made from its plan (src/mall)
  mall: ['wasm/accra-mall', 'src/wasm/mall', 'accra_mall'], human: ['wasm/accra-human', 'src/wasm/human', 'accra_human'],
  // the airport's inside, Terminal 3 (src/airport)
  airport: ['wasm/accra-airport', 'src/wasm/airport', 'accra_airport'],
  // the hero's house: who walks in it, its doors, what of it is solid (src/home)
  home: ['wasm/accra-home', 'src/wasm/home', 'accra_home'],
  cracks: ['wasm/accra-cracks', 'src/wasm/cracks', 'accra_cracks'], trees: ['wasm/accra-trees', 'src/wasm/trees', 'accra_trees'],
  rig: ['wasm/accra-rig', 'src/wasm/rig', 'accra_rig'], live: ['wasm/accra-live', 'src/wasm/live', 'accra_live'],
  hair: ['wasm/accra-hair', 'src/wasm/hair', 'accra_hair'],
  jewel: ['wasm/accra-jewel', 'src/wasm/jewel', 'accra_jewel'],
  shoes: ['wasm/accra-shoes', 'src/wasm/shoes', 'accra_shoes'],
  look: ['wasm/accra-look', 'src/wasm/look', 'accra_look'],
  figure: ['wasm/accra-figure', 'src/wasm/figure', 'accra_figure'],
  crowd: ['wasm/accra-crowd', 'src/wasm/crowd', 'accra_crowd'],
  ladder: ['wasm/accra-ladder', 'src/wasm/ladder', 'accra_ladder'],
  tops: ['wasm/accra-tops', 'src/wasm/tops', 'accra_tops'], cars: ['wasm/accra-cars', 'src/wasm/cars', 'accra_cars'],
  // the vehicles' insides: made for a body from a kit of parts and a design (src/npc/cabin.ts, docs/research/car-interiors)
  cabin: ['wasm/accra-cabin', 'src/wasm/cabin', 'accra_cabin'],
  // the people's motions: the shared store made into the rows their shader reads (src/workers/clips.worker.ts), a pose at a
  // time for the editor; the physics and the simulation hold the same crate as a library
  clips: ['wasm/accra-clips', 'src/wasm/clips', 'accra_clips', '', 'module'],
  // the TV aerials: their models, where they stand (generation worker), which are drawn at which level (the page)
  aerials: ['wasm/accra-aerials', 'src/wasm/aerials', 'accra_aerials'],
  // the waste bins: which are drawn at which level (the page; where they stand is accra-gen bins.rs)
  bins: ['wasm/accra-bins', 'src/wasm/bins', 'accra_bins'],
  // the selling points (stands, booths, kiosks, market goods): which are drawn at which level (the page)
  trade: ['wasm/accra-trade', 'src/wasm/trade', 'accra_trade'],
  // the advert stands, posters and signs: each stand made into its pieces' instances, which at which level (the page)
  ads: ['wasm/accra-ads', 'src/wasm/ads', 'accra_ads'], masts: ['wasm/accra-masts', 'src/wasm/masts', 'accra_masts'],
  // the high-voltage grid: lattice towers, their strings and wires, substations; which at which level (the page: src/render/grid)
  grid: ['wasm/accra-grid', 'src/wasm/grid', 'accra_grid'],
  // the road signs: their geometry and which are drawn (the page), their faces' distance layers (src/workers/signs.worker.ts)
  signs: ['wasm/accra-signs', 'src/wasm/signs', 'accra_signs'],
  // fallen leaves: their pictures, the heaps, the air round the cars (playground/leaves.html; then node tools/leaves/build.mjs)
  leaves: ['wasm/accra-leaves', 'src/wasm/leaves', 'accra_leaves', 'raw'],
  // the animals: what each does, its gaits, its levels (src/workers/animals.worker.ts)
  animals: ['wasm/accra-animals', 'src/wasm/animals', 'accra_animals', 'raw'],
  // the game's leaves under its plants: the same crate with its feature `game` (src/workers/leaves.worker.ts)
  leaffall: ['wasm/accra-leaves', 'src/wasm/leaffall', 'accra_leaves', 'raw', 'game'],
  // the footbridges' geometry (structures worker) and the authored buildings' concrete walls (generation workers)
  structs: ['wasm/accra-structs', 'src/wasm/structs', 'accra_structs'],
  // the ground's height for the page and the workers without accra-gen, which holds the same crate (src/gen/groundKernel.ts)
  ground: ['wasm/accra-ground', 'src/wasm/ground', 'accra_ground'],
  // the car radio: which song of a station is on, a file's tags, the nearest vehicle with a radio (the page: src/sound/radio)
  radio: ['wasm/accra-radio', 'src/wasm/radio', 'accra_radio'],
  // the workshops: their models, what of them is solid, what stands near a place, a tank filling (the page: src/services)
  yard: ['wasm/accra-yard', 'src/services/wasm', 'accra_yard'],
  // the railway: the ballast's loose stones, the Pesa Link's model and how it drives (docs/research/train)
  train: ['wasm/accra-train', 'src/wasm/train', 'accra_train'],
  // how the regional jet flies (docs/research/flying): the playground's page, the game's worker later
  flight: ['wasm/accra-flight', 'src/wasm/flight', 'accra_flight'],
  // Fly-to: every name held once, ranked against what is typed (src/workers/search.worker.ts)
  search: ['wasm/accra-search', 'src/wasm/search', 'accra_search'],
  // the sea on the CPU: the wash, the waves' height, the waterline's table, the grid's blocks in view (the page), what
  // floats (place worker); its read.rs is every other crate's reader of where the water is
  sea: ['wasm/accra-sea', 'src/wasm/sea', 'accra_sea'],
  // the shore: the sand patches' map (src/workers/shore.worker.ts)
  shore: ['wasm/accra-shore', 'src/wasm/shore', 'accra_shore'],
  // a project's edits as a document of operations: whose each was, undo, a Save onto somebody else's (src/data/doc.ts)
  doc: ['wasm/clay-doc', 'src/wasm/doc', 'clay_doc'],
  // a project's own roads as they run and meet: what their surface is laid from (src/roads/own, in its worker; the editor's lines)
  roads: ['wasm/clay-roads', 'src/wasm/roads', 'clay_roads'],
  // a count put in the loops of a script, so that one that never ends is stopped (the editor: src/editor/scripts/guard.ts)
  guard: ['wasm/clay-guard', 'src/wasm/guard', 'clay_guard'],
  // what the code box does to the text that is picked: case, escapes, sums, sorting, columns (the editor: src/editor/code/words.ts)
  words: ['wasm/clay-text', 'src/wasm/words', 'clay_text'],
  // what is done to any camera: the shake, and what the area it is in sets (the page: src/camera/shake.ts; accra-phys holds the same crate)
  camera: ['wasm/clay-camera', 'src/wasm/camera', 'clay_camera'],
  panel: ['wasm/clay-panel', 'src/wasm/panel', 'clay_panel'],
  // the model editor's files (src/editor/model/glb.ts): a model's objects read, the edited ones written as a GLB
  model: ['wasm/accra-model', 'src/wasm/model', 'accra_model'] };
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const want = process.argv.slice(2).filter((a) => a in CRATES);
// (a name that is none of them built all of them, over what other sessions had there: 2 Jan 2027)
const none = process.argv.slice(2).filter((a) => !(a in CRATES));
if (none.length) { console.error(`no such crate: ${none.join(', ')} (${Object.keys(CRATES).join(' ')})`); process.exit(1); }
/** built a second time without simd128, beside the SIMD build (`<out>-scalar`), for a browser whose wasm has no SIMD
 *  (src/human/simdPick.ts picks at load; Adam at scale, plan item 4, 14 Dec 2026) */
const SCALAR = new Set(['human']);
/** the glue's init made once a page: a second call while the first is still in flight waits for it, and the module is
 *  instantiated once. wasm-bindgen's own returns early only once one has finished: two callers starting it together
 *  (the street playground's walkers and the far crowd, both on accra-crowd, 14 Dec 2026) made two instances, the glue
 *  went on with the second, and an object made in the first trapped ("memory access out of bounds") at its next call */
const NEEDLE = 'async function __wbg_init(module_or_path) {\n    if (wasm !== undefined) return wasm;';
function initOnce(glue) {
  const s = readFileSync(glue, 'utf8');
  if (s.includes('__wbg_init_once')) return;
  if (s.split(NEEDLE).length !== 2) throw new Error(`${glue}: wasm-bindgen's init is not as expected; make it once a page by hand`);
  writeFileSync(glue, s.replace(NEEDLE, [
    '/** made once a page: a second init while the first is in flight waits for it (tools/build-wasm.mjs, initOnce) */',
    'let __wbg_init_once;',
    'function __wbg_init(module_or_path) {',
    '    if (wasm !== undefined) return Promise.resolve(wasm);',
    '    return __wbg_init_once ??= __wbg_init_first(module_or_path).catch((e) => { __wbg_init_once = undefined; throw e; });',
    '}',
    'async function __wbg_init_first(module_or_path) {',
    '    if (wasm !== undefined) return wasm;',
  ].join('\n')));
}

for (const key of want.length ? want : Object.keys(CRATES)) {
  const [dir, pkg, name, raw, features] = CRATES[key];
  const crate = join(ROOT, dir), out = join(ROOT, pkg);
  // (niced, six jobs: the machine stays usable while it builds; the output is the same. 16 Nov 2026)
  run(`nice -n 10 cargo build --release --lib --target wasm32-unknown-unknown -j ${process.env.WASM_JOBS || 6}${features ? ` --features ${features}` : ''}`, {
    cwd: crate, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' },
  });
  // (one target folder for all of them: wasm/Cargo.toml)
  const wasm = join(ROOT, `wasm/target/wasm32-unknown-unknown/release/${name}.wasm`);
  if (raw) {
    mkdirSync(out, { recursive: true });
    copyFileSync(wasm, join(out, `${name}.wasm`));
  } else run(`wasm-bindgen --target web --out-dir ${out} ${wasm}`);
  const bg = join(out, raw ? `${name}.wasm` : `${name}_bg.wasm`);
  run(`nice -n 10 wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${bg} -o ${bg}`);
  console.log(`${bg.split("/").pop()}: ${(statSync(bg).size / 1024).toFixed(0)} KB`);
  if (SCALAR.has(key)) {
    // the same source (each hand-written SIMD loop has its scalar twin, the same bits), in a target folder of its own;
    // only the module is kept: its glue must be the SIMD build's, which both load through
    const target = join(ROOT, 'wasm/target/scalar'), tmp = join(target, 'bindgen'), sout = `${out}-scalar`;
    run(`nice -n 10 cargo build --release --lib --target wasm32-unknown-unknown -j ${process.env.WASM_JOBS || 6}`, {
      cwd: crate, env: { ...process.env, RUSTFLAGS: '', CARGO_TARGET_DIR: target },
    });
    run(`wasm-bindgen --target web --out-dir ${tmp} ${join(target, `wasm32-unknown-unknown/release/${name}.wasm`)}`);
    if (readFileSync(join(tmp, `${name}.js`), 'utf8') !== readFileSync(join(out, `${name}.js`), 'utf8'))
      throw new Error(`${key}: the scalar build's glue differs from the SIMD build's`);
    mkdirSync(sout, { recursive: true });
    const sbg = join(sout, `${name}_bg.wasm`);
    copyFileSync(join(tmp, `${name}_bg.wasm`), sbg);
    run(`nice -n 10 wasm-opt -O3 --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${sbg} -o ${sbg}`);
    console.log(`${name}_bg.wasm, scalar: ${(statSync(sbg).size / 1024).toFixed(0)} KB`);
  }
  // (after the scalar build's glue was compared with this one, unpatched)
  if (!raw) initOnce(join(out, `${name}.js`));
}
