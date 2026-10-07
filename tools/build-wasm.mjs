// npm run wasm: build wasm/accra-gen (Rust, simd128) -> src/wasm/pkg (wasm-bindgen --target web, wasm-opt -O3)
import { execSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const crate = join(ROOT, 'wasm/accra-gen');
const out = join(ROOT, 'src/wasm/pkg');
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });

run('cargo build --release --target wasm32-unknown-unknown', {
  cwd: crate, env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' },
});
const wasm = join(crate, 'target/wasm32-unknown-unknown/release/accra_gen.wasm');
run(`wasm-bindgen --target web --out-dir ${out} ${wasm}`);
const bg = join(out, 'accra_gen_bg.wasm');
run(`wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals ${bg} -o ${bg}`);
console.log(`accra_gen_bg.wasm: ${(statSync(bg).size / 1024).toFixed(0)} KB`);
