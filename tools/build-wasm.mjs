// npm run wasm [-- gen|sim|veg|phys|audio|map|grass|vis|lights|trees] (name the crate you changed: with none, all ten are built
// and optimised; WASM_JOBS=n for other than 6 jobs): build the Rust crates (simd128) with wasm-bindgen --target web and wasm-opt -O3:
//   wasm/accra-gen -> src/wasm/pkg      geometry kernels, loaded by the generation workers
//   wasm/accra-sim -> src/wasm/sim      street life (vehicles, people, dogs, birds), loaded by the simulation worker
//   wasm/accra-veg -> src/wasm/veg      vegetation: which plants are drawn at which level of detail, on the main thread
//   wasm/accra-phys -> src/wasm/phys    the game: physics (Rapier), vehicles, characters, ragdolls; loaded by the game worker
//   wasm/accra-audio -> src/wasm/audio  engines, impacts and voices, run in an AudioWorklet: no wasm-bindgen (its glue needs
//                                       a TextDecoder the worklet has not), the plain module only
//   wasm/accra-map -> src/wasm/map      the minimap: the ground and the overview's lines, painted a tile at a time in its worker
//   wasm/accra-grass -> src/wasm/grass  the grass: which tiles of blades to draw a frame, where the plants stand (grass worker)
//   wasm/accra-vis -> src/wasm/vis      occlusion: the nearest buildings rasterised small, the city's objects tested (vis worker)
//   wasm/accra-lights -> src/wasm/lights the local lights: which light the frame, in screen tiles and depth bins, a call a
//                                       frame on the main thread (src/render/lights)
//   wasm/accra-trees -> src/wasm/trees  our tree generator (EZ-Tree's options, ez.rs), for the plant playground (tools/veg/plants.ts)
// Separate modules, so each user downloads and compiles only the one it runs.
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CRATES = { gen: ['wasm/accra-gen', 'src/wasm/pkg', 'accra_gen'], sim: ['wasm/accra-sim', 'src/wasm/sim', 'accra_sim'],
  veg: ['wasm/accra-veg', 'src/wasm/veg', 'accra_veg'], phys: ['wasm/accra-phys', 'src/wasm/phys', 'accra_phys'],
  audio: ['wasm/accra-audio', 'src/wasm/audio', 'accra_audio', 'raw'], map: ['wasm/accra-map', 'src/wasm/map', 'accra_map'], grass: ['wasm/accra-grass', 'src/wasm/grass', 'accra_grass'],
  vis: ['wasm/accra-vis', 'src/wasm/vis', 'accra_vis'], lights: ['wasm/accra-lights', 'src/wasm/lights', 'accra_lights'],
  trees: ['wasm/accra-trees', 'src/wasm/trees', 'accra_trees'] };
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const want = process.argv.slice(2).filter((a) => a in CRATES);

for (const key of want.length ? want : Object.keys(CRATES)) {
  const [dir, pkg, name, raw] = CRATES[key];
  const crate = join(ROOT, dir), out = join(ROOT, pkg);
  // (niced, six jobs: the machine stays usable while it builds; the output is the same. 16 Nov 2026)
  run(`nice -n 10 cargo build --release --lib --target wasm32-unknown-unknown -j ${process.env.WASM_JOBS || 6}`, {
    cwd: crate, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' },
  });
  const wasm = join(crate, `target/wasm32-unknown-unknown/release/${name}.wasm`);
  if (raw) {
    mkdirSync(out, { recursive: true });
    copyFileSync(wasm, join(out, `${name}.wasm`));
  } else run(`wasm-bindgen --target web --out-dir ${out} ${wasm}`);
  const bg = join(out, raw ? `${name}.wasm` : `${name}_bg.wasm`);
  run(`nice -n 10 wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${bg} -o ${bg}`);
  console.log(`${bg.split("/").pop()}: ${(statSync(bg).size / 1024).toFixed(0)} KB`);
}
