// A Node worker_threads host for src/human/worker.ts, the web worker, run unchanged: `self` as a dedicated worker's
// global (postMessage, onmessage), fetch for file: URLs (the wasm and the pack, read from disk), and the resolve hook
// that adds `.ts` to relative imports (Clay's tsconfig resolves without extensions; check_dna.mjs does the same).
// Node strips the types itself. Used by tools/human/bake_bench.mjs.
import { registerHooks } from 'node:module';
import { parentPort } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        // not a .ts module: resolve it as written
      }
    }
    return next(specifier, context);
  },
});

const netFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.protocol !== 'file:') return netFetch(input, init);
  try {
    const bytes = await readFile(fileURLToPath(url));
    const type = url.pathname.endsWith('.wasm') ? 'application/wasm' : url.pathname.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    return new Response(bytes, { headers: { 'Content-Type': type } });
  } catch {
    return new Response(null, { status: 404 });
  }
};

globalThis.self = globalThis;
globalThis.postMessage = (message, transfer) => parentPort.postMessage(message, transfer);
parentPort.on('message', (data) => globalThis.onmessage?.({ data }));

await import('../../src/human/worker.ts');
