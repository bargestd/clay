// accra-crowd's glue started by two callers at once, as the street playground's walkers (apps/sandbox/crowdWalk.ts) and
// the far crowd (src/human/farBatch.ts, from spawn.ts) do on one page: with wasm-bindgen's own init, a second call while
// the first was in flight made a second instance, the glue went on with it, and the CrowdWalk made in the first trapped
// ("memory access out of bounds", 14 Dec 2026). tools/build-wasm.mjs now makes each glue's init once a page (initOnce).
//
//   node --no-turbo-fast-api-calls tools/human/crowd_init_race.mjs [glue.js]
//     three orders (the second's module late, both together, the first's late): one instance each time and a CrowdWalk
//     of 40 walkers stepped 600 frames without a trap, or it exits 1. Nothing timed
import { readFileSync } from 'node:fs';
import { here } from '../clay.mjs';

const glueUrl = process.argv[2] ?? here('src/wasm/crowd/accra_crowd.js');
const bytes = readFileSync(here('src/wasm/crowd/accra_crowd_bg.wasm'));
const late = () => new Promise((ok) => setTimeout(() => ok(bytes), 200));
let bad = 0;
for (const [name, first, second] of [['the second late', () => bytes, late], ['together', () => bytes, () => bytes], ['the first late', late, () => bytes]]) {
  // (a fresh copy of the glue each order: its instance is the module's own)
  const glue = await import(`${glueUrl}?order=${encodeURIComponent(name)}`);
  const init = glue.default, { CrowdWalk, FarCrowd } = glue;
  let k = null, mem1 = null;
  const p1 = init({ module_or_path: first() }).then((x) => { mem1 = x.memory; k = new CrowdWalk(512); });
  const p2 = init({ module_or_path: second() }).then((x) => { new FarCrowd(400, 4); return x.memory; });
  const [, mem2] = await Promise.all([p1, p2]);
  const one = mem1 === mem2 && (await init()).memory === mem1;
  let trap = null;
  try {
    for (let i = 0; i < 40; i++) k.add(0.3, i * 0.15, i & 1 ? 1 : -1, 1.3);
    for (let f = 0; f < 600; f++) {
      const rows = new Float64Array(mem1.buffer, k.rows_ptr(), 512 * 4);
      for (let i = 0; i < 40; i++) { rows[i * 4] = 0; rows[i * 4 + 1] = i; rows[i * 4 + 2] = 0.02; rows[i * 4 + 3] = 0; }
      k.step(40, 1 / 60, 0.85, true);
    }
  } catch (e) { trap = String(e); }
  if (!one || trap) bad++;
  console.log(`${name}: ${one ? 'one instance' : 'TWO instances'}, ${trap ? `TRAP ${trap}` : '600 frames, no trap'}`);
}
console.log(bad ? `FAILED in ${bad} of 3 orders` : 'one instance and no trap in all three orders');
process.exit(bad ? 1 : 0);
