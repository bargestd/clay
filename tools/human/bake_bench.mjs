// npm run bench:bake [-- --count=10000 --no-native]: the worker bake, measured where it runs (PLAN.md Phase 2: "the
// bake ≤ 50 ms p50 in the worker"), and checked against the native bake bit for bit.
//
//   1. the native half (wasm/accra-human/examples/fuzz_bake.rs): `count` DNAs from the pack's own controls and presets
//      (one in ten from the schema fuzz generator), canonicalised, baked natively; .cache/human/fuzz-bake.jsonl
//   2. src/human/worker.ts in a Node worker thread (tools/human/node_worker.mjs; V8, as in Chrome), the wasm built by
//      `npm run wasm`: load the pack, then bake every DNA through the protocol and compare its hash with the native one
//   3. every other message once: refused, encode, canonical, the binary form, solve, affected, an unknown parameter
// Results: docs/adam/phase-2/bake-bench.json. Fails on any hash that differs, a failed check, or p50 > 50 ms.
// Adam's own work only: nothing of Clay's is built, run or measured here.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { here } from '../clay.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const count = Number(opt('count', '10000'));
const jsonl = here('.cache/human/fuzz-bake.jsonl');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.round((s.length - 1) * f)]; };
const r2 = (x) => Math.round(x * 100) / 100;

// 1. the native half
if (!argv.includes('--no-native') || !existsSync(jsonl)) {
  log(`native: ${count} DNAs`);
  execFileSync('cargo', ['run', '--release', '--locked', '-q', '--example', 'fuzz_bake', '--', String(count)],
    { cwd: here('wasm/accra-human'), stdio: ['ignore', 'inherit', 'inherit'] });
}
const rows = readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// 2. the worker
const wasm = here('src/wasm/human/accra_human_bg.wasm');
const worker = new Worker(here('tools/human/node_worker.mjs'));
const waiting = new Map();
let nextId = 1;
worker.on('message', (r) => { waiting.get(r.id)?.(r); waiting.delete(r.id); });
worker.on('error', (e) => { console.error(e); process.exit(1); });
const ask = (req, transfer = []) => new Promise((resolve) => {
  const id = nextId++;
  waiting.set(id, resolve);
  worker.postMessage({ ...req, id }, transfer);
});

const checks = [];
const check = (name, ok, note = '') => { checks.push({ name, ok, note }); log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };

const loaded = await ask({ type: 'load', url: pathToFileURL(here('public/data/v1/npc/human/')).href });
if (loaded.type !== 'load') { console.error(loaded); process.exit(1); }
const topo = loaded.topology;
log(`loaded in ${loaded.ms.toFixed(0)} ms: ${topo.vertices} vertices, ${topo.index.length / 3} triangles, ${topo.targets} targets; wasm ${(statSync(wasm).size / 1024).toFixed(1)} KB`);

let t = performance.now();
const first = await ask({ type: 'bake', dna: rows[0].dna });
const cold = { worker: first.bake.ms, roundTrip: performance.now() - t };

const workerMs = [], tripMs = [], nativeMs = [];
let mismatches = 0, firstMismatch = null;
for (const [i, row] of rows.entries()) {
  t = performance.now();
  const r = await ask({ type: 'bake', dna: row.dna });
  const trip = performance.now() - t;
  if (r.type !== 'bake') { mismatches++; firstMismatch ??= { i, reply: r }; continue; }
  if (r.bake.hash !== row.hash) { mismatches++; firstMismatch ??= { i, wasm: r.bake.hash, native: row.hash }; }
  workerMs.push(r.bake.ms); tripMs.push(trip); nativeMs.push(row.ms);
  if ((i + 1) % 2000 === 0) log(`${i + 1} baked, p50 ${q(workerMs, 0.5).toFixed(2)} ms in the worker, ${mismatches} hash mismatches`);
}
check(`${rows.length} DNAs bake to the native hash`, mismatches === 0, mismatches ? JSON.stringify(firstMismatch) : '');

// 3. every message once
const base = '{"schemaVersion":1,"body":{"age":30,"sex":0.2}}';
const refused = await ask({ type: 'bake', dna: '{"schemaVersion":7}' });
check("a DNA of another version is refused, and nothing changes", refused.type === 'refused' && refused.report.ok === false, refused.report?.refused);
const enc = await ask({ type: 'encode', dna: rows[1].dna });
const fromBytes = await ask({ type: 'canonical', dna: enc.bytes });
check('the binary form comes back as the canonical DNA', enc.type === 'encode' && fromBytes.type === 'canonical', `${enc.bytes?.length} B binary, ${rows[1].dna.length} B JSON`);
const a = await ask({ type: 'bake', dna: rows[1].dna }), b = await ask({ type: 'bake', dna: enc.bytes });
let worst = 0;
for (let k = 0; k < a.bake.position.length; k++) worst = Math.max(worst, Math.abs(a.bake.position[k] - b.bake.position[k]));
check('a bake from the binary form is the same body, exactly', worst === 0, `${worst.toExponential(2)} m apart`);
const plain = await ask({ type: 'bake', dna: base });
const cm = plain.bake.measures;
check('height measured matches the reported stature', Math.abs(cm[0] - plain.report.statureM * 100) < 0.01, `${cm[0].toFixed(2)} cm`);
const pins = JSON.stringify({ schemaVersion: 1, body: { age: 30, sex: 0.2, measurementsLocked: { height: r2(cm[0] * 1.03), waist: r2(cm[2] * 0.95), inseam: r2(cm[4] * 1.02) } } });
const solved = await ask({ type: 'solve', dna: pins });
check('the solve reaches the DNA\'s pins', solved.type === 'solve' && solved.solve.converged, `worst ${solved.solve?.worstPct} %, ${solved.solve?.iterations} iterations, ${solved.solve?.changed.length} values changed`);
const aff = await ask({ type: 'affected', dna: rows[1].dna, param: 'body.proportions:armslegs/foot-scale' });
check('an affected set comes back by name', aff.type === 'affected' && aff.affected.ids.length > 0, `${aff.affected?.ids.length} targets`);
const bad = await ask({ type: 'affected', dna: rows[1].dna, param: 'body.nothing' });
check('an unknown parameter is an error, not a crash', bad.type === 'error', bad.message);
const after = await ask({ type: 'bake', dna: rows[2].dna });
check('the worker carries on after an error', after.type === 'bake' && after.bake.hash === rows[2].hash);
await worker.terminate();

const out = {
  date: new Date().toISOString().slice(0, 10),
  machine: `${cpus()[0].model}, ${cpus().length} cores; Node ${process.versions.node} (V8 ${process.versions.v8}), a worker thread`,
  wasmKB: r2(statSync(wasm).size / 1024),
  topology: { vertices: topo.vertices, triangles: topo.index.length / 3, targets: topo.targets },
  loadMs: r2(loaded.ms),
  coldFirstBakeMs: { worker: r2(cold.worker), roundTrip: r2(cold.roundTrip) },
  dnas: rows.length,
  hashMismatches: mismatches,
  workerMs: { p50: r2(q(workerMs, 0.5)), p95: r2(q(workerMs, 0.95)), p99: r2(q(workerMs, 0.99)), max: r2(q(workerMs, 1)), maxAt: workerMs.indexOf(Math.max(...workerMs)), over10: workerMs.filter((x) => x > 10).length },
  roundTripMs: { p50: r2(q(tripMs, 0.5)), p95: r2(q(tripMs, 0.95)), max: r2(q(tripMs, 1)) },
  nativeMs: { p50: r2(q(nativeMs, 0.5)), p95: r2(q(nativeMs, 0.95)), max: r2(q(nativeMs, 1)) },
  budgetMs: 50,
  checks,
};
writeFileSync(here('docs/adam/phase-2/bake-bench.json'), JSON.stringify(out, null, 1) + '\n');
log(`worker bake p50 ${out.workerMs.p50} ms (p95 ${out.workerMs.p95}, max ${out.workerMs.max}); round trip p50 ${out.roundTripMs.p50} ms; native p50 ${out.nativeMs.p50} ms; budget 50 ms`);
const failed = checks.filter((c) => !c.ok).length;
if (failed || out.workerMs.p50 > out.budgetMs) {
  console.error(`bake bench: ${failed} check(s) failed${out.workerMs.p50 > out.budgetMs ? ', p50 over budget' : ''}`);
  process.exit(1);
}
