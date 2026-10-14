// npm run wasm [-- gen|sim|veg]: build the Rust crates (simd128) with wasm-bindgen --target web and wasm-opt -O3:
//   wasm/accra-gen -> src/wasm/pkg      geometry kernels, loaded by the generation workers
//   wasm/accra-sim -> src/wasm/sim      street life (vehicles, people, dogs, birds), loaded by the simulation worker
//   wasm/accra-veg -> src/wasm/veg      vegetation: which plants are drawn at which level of detail, on the main thread
// Separate modules, so each user downloads and compiles only the one it runs.
import { execSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CRATES = { gen: ['wasm/accra-gen', 'src/wasm/pkg', 'accra_gen'], sim: ['wasm/accra-sim', 'src/wasm/sim', 'accra_sim'],
  veg: ['wasm/accra-veg', 'src/wasm/veg', 'accra_veg'] };
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const want = process.argv.slice(2).filter((a) => a in CRATES);

for (const key of want.length ? want : Object.keys(CRATES)) {
  const [dir, pkg, name] = CRATES[key];
  const crate = join(ROOT, dir), out = join(ROOT, pkg);
  run('cargo build --release --lib --target wasm32-unknown-unknown', {
    cwd: crate, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' },
  });
  const wasm = join(crate, `target/wasm32-unknown-unknown/release/${name}.wasm`);
  run(`wasm-bindgen --target web --out-dir ${out} ${wasm}`);
  const bg = join(out, `${name}_bg.wasm`);
  run(`wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${bg} -o ${bg}`);
  console.log(`${name}_bg.wasm: ${(statSync(bg).size / 1024).toFixed(0)} KB`);
}
