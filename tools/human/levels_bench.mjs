// node tools/human/levels_bench.mjs [--count=1000]: PROMPT §11.2's "bake one DNA to every level in ≤ 50 ms median in
// the worker" (ADR-0014), measured where it runs: src/human/worker.ts in a Node worker thread (node_worker.mjs, V8 as
// in Chrome), the wasm built by `npm run wasm`. Each DNA (the bake bench's own, .cache/human/fuzz-bake.jsonl) is baked
// into the street rest and gathered to the four levels in one request, as the street asks for a new person.
// Checks: the levels' budgets (§11.1, with one lash set), each level vertex the bake's own render vertex (exactly),
// the far level without UVs, and the same DNA giving the same bake. Results: docs/adam/phase-10/levels-bench.json.
// Adam's own work only: nothing of Clay's is built, run or measured here.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { here } from '../clay.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const count = Number(opt('count', '1000'));
const jsonl = here('.cache/human/fuzz-bake.jsonl');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.round((s.length - 1) * f)]; };
const r2 = (x) => Math.round(x * 100) / 100;
if (!existsSync(jsonl)) { console.error(`${jsonl} is missing: npm run bench:bake makes it`); process.exit(1); }
const rows = readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).slice(0, count).map((l) => JSON.parse(l));

const worker = new Worker(here('tools/human/node_worker.mjs'));
const waiting = new Map();
let nextId = 1;
worker.on('message', (r) => { waiting.get(r.id)?.(r); waiting.delete(r.id); });
worker.on('error', (e) => { console.error(e); process.exit(1); });
const ask = (req) => new Promise((resolve) => { const id = nextId++; waiting.set(id, resolve); worker.postMessage({ ...req, id }); });
const checks = [];
const check = (name, ok, note = '') => { checks.push({ name, ok, note }); log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`); };

const loaded = await ask({ type: 'load', url: pathToFileURL(here('public/data/v1/npc/human/')).href });
if (loaded.type !== 'load') { console.error(loaded); process.exit(1); }
const topo = loaded.topology;
check('the pack has the four levels', topo.levels?.length === 4, topo.levels?.map((l) => l.name).join(', '));
const shown = (l) => l.groups.filter((g) => g.part < 0 || !topo.parts[g.part].id.startsWith('lashes-') || topo.parts[g.part].id === 'lashes-01').reduce((s, g) => s + g.count / 3, 0);
const budget = { close: [15000, 25000], near: [0, 7000], middle: [0, 1600], far: [0, 450] };
const levels = topo.levels.map((l) => ({ name: l.name, vertices: l.vertices, triangles: shown(l), uv: !!l.uv, influences: l.influences, fold: l.fold }));
for (const l of levels) check(`${l.name}: ${l.triangles} triangles with one lash set`, l.triangles >= budget[l.name][0] && l.triangles <= budget[l.name][1], `budget ${budget[l.name].join('-')}`);
check('the far level has no UVs (colour per vertex)', !topo.levels[3].uv && topo.levels.slice(0, 3).every((l) => l.uv));

await ask({ type: 'bake', dna: rows[0].dna, pose: 'street', levels: true }); // (cold)
const ms = [], gather = [], plain = [];
let worst = 0;
for (const [i, row] of rows.entries()) {
  const r = await ask({ type: 'bake', dna: row.dna, pose: 'street', levels: true });
  if (r.type !== 'bake') { check(`DNA ${i} bakes`, false, JSON.stringify(r).slice(0, 200)); continue; }
  ms.push(r.bake.ms); gather.push(r.bake.levelsMs);
  if (i % 50 === 0) {
    // each level vertex is the bake's own render vertex
    for (const [k, l] of topo.levels.entries()) {
      const p = r.bake.levels[k].position;
      for (let v = 0; v < l.vertices; v++) for (let a = 0; a < 3; a++) worst = Math.max(worst, Math.abs(p[3 * v + a] - r.bake.position[3 * l.render[v] + a]));
    }
    const s = await ask({ type: 'bake', dna: row.dna, pose: 'street' });
    plain.push(s.bake.ms);
  }
  if ((i + 1) % 250 === 0) log(`${i + 1} baked to every level, p50 ${q(ms, 0.5).toFixed(2)} ms in the worker (the gather ${q(gather, 0.5).toFixed(3)} ms)`);
}
check('each level vertex is the bake\'s own', worst === 0, `${worst} m apart at worst`);
const a = await ask({ type: 'bake', dna: rows[3].dna, pose: 'street', levels: true }), b = await ask({ type: 'bake', dna: rows[3].dna, pose: 'street', levels: true });
let same = true;
for (let k = 0; k < 4; k++) for (let v = 0; v < a.bake.levels[k].position.length; v++) same &&= a.bake.levels[k].position[v] === b.bake.levels[k].position[v];
check('the same DNA gives the same levels', same && a.bake.hash === b.bake.hash);
await worker.terminate();

const out = {
  date: new Date().toISOString().slice(0, 10),
  machine: `${cpus()[0].model}, ${cpus().length} cores; Node ${process.versions.node} (V8 ${process.versions.v8}), a worker thread`,
  dnas: ms.length,
  levels,
  workerMs: { p50: r2(q(ms, 0.5)), p95: r2(q(ms, 0.95)), max: r2(q(ms, 1)) },
  gatherMs: { p50: Math.round(q(gather, 0.5) * 1000) / 1000, p95: Math.round(q(gather, 0.95) * 1000) / 1000 },
  streetBakeAloneMs: { p50: r2(q(plain, 0.5)), samples: plain.length },
  budgetMs: 50,
  checks,
};
writeFileSync(here('docs/adam/phase-10/levels-bench.json'), JSON.stringify(out, null, 1) + '\n');
log(`one DNA to every level: p50 ${out.workerMs.p50} ms in the worker (p95 ${out.workerMs.p95}, max ${out.workerMs.max}); the gather p50 ${out.gatherMs.p50} ms; budget 50 ms`);
if (checks.some((c) => !c.ok) || out.workerMs.p50 > out.budgetMs) process.exit(1);
