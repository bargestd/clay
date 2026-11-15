// The fracture's Rust kernels (wasm/accra-gen src/fracture.rs: the crack pattern and the roughening of broken faces),
// in the generation workers' kernel module (src/wasm/pkg, the M5 buildings' too). Kobina, 15 Nov 2026: "port to Rust"
// (in TypeScript a breach took 160 ms of a worker). Loaded once per worker before its first walls job (gen.worker.ts),
// by the test page (tools/crack) and by the Node runner (bytes, initFractureKernelSync).
import init, { crack_pattern, initSync, roughen as roughenWasm } from '../wasm/pkg/accra_gen.js';

let ready = false;
let loading: Promise<void> | null = null;

/** the module from its url (Vite: '../wasm/pkg/accra_gen_bg.wasm?url'); the same module the M5 buildings load (its
 *  init runs once) */
export function initFractureKernel(url: string | URL): Promise<void> {
  loading ??= init({ module_or_path: url }).then(() => { ready = true; });
  return loading;
}

/** the module from its bytes (Node) */
export function initFractureKernelSync(bytes: BufferSource): void {
  initSync({ module: bytes });
  ready = true;
}

/** the kernels, or null until loaded */
export function fractureKernel(): { crack_pattern: typeof crack_pattern; roughen: typeof roughenWasm } | null {
  return ready ? { crack_pattern, roughen: roughenWasm } : null;
}
