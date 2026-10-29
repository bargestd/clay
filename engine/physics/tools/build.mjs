// Builds the crate to wasm for the worker: engine/physics/crate -> engine/physics/src/wasm (wasm-bindgen --target web,
// simd128, then wasm-opt -O3), as tools/build-wasm.mjs does for the game's crates. Offline: the crate's Cargo.lock
// pins what the registry already holds.
//
//   node engine/physics/tools/build.mjs
import { execSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';

const HERE = new URL('..', import.meta.url).pathname;
const crate = join(HERE, 'crate'), out = join(HERE, 'src/wasm'), name = 'engine_physics';
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });

run('cargo build --release --lib --offline --target wasm32-unknown-unknown', { cwd: crate, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' } });
const wasm = join(crate, `target/wasm32-unknown-unknown/release/${name}.wasm`);
run(`wasm-bindgen --target web --out-dir ${out} ${wasm}`);
const bg = join(out, `${name}_bg.wasm`);
run(`wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${bg} -o ${bg}`);
console.log(`${name}_bg.wasm: ${(statSync(bg).size / 1024).toFixed(0)} KB`);
