// Check benchmark-flight results (docs/perf/*.json, written by tools/bench.mjs) against the gates in ../budgets.json,
// and optionally against a baseline of the same preset. Exits 1 when a gate fails or something regressed.
//   node .claude/skills/perf-gate/scripts/gate.mjs                        the newest plain result per preset
//   node .claude/skills/perf-gate/scripts/gate.mjs docs/perf/a.json ...   these results
//   node .claude/skills/perf-gate/scripts/gate.mjs after.json --against=before.json
//   node .claude/skills/perf-gate/scripts/gate.mjs --gates                print the gates
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const ROOT = resolve(HERE, '../../../..');
const budgets = JSON.parse(readFileSync(join(HERE, '../budgets.json'), 'utf8'));
const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const files = args.filter((a) => !a.startsWith('--'));

const LABELS = {
  p50Ms: ['p50', 'ms'], p99Ms: ['p99', 'ms'], worstAfter2sMs: ['worst after 2 s', 'ms'], drawCallsMax: ['draw calls max', ''],
  trianglesMaxM: ['triangles max', 'M'], gpuMemMaxMB: ['GPU memory max', 'MB'], initialMB: ['download to flyable', 'MB'],
  flyableMs: ['time to flyable', 'ms'],
};

if (args.includes('--gates')) {
  for (const [name, g] of Object.entries(budgets.presets)) {
    console.log(`${name}: ${g.standsFor}`);
    for (const [k, [label, unit]] of Object.entries(LABELS)) if (g[k] != null) console.log(`  ${label.padEnd(20)} <= ${g[k]} ${unit}`);
  }
  process.exit(0);
}

function load(file) {
  const path = resolve(process.cwd(), file);
  const r = JSON.parse(readFileSync(path, 'utf8'));
  if (typeof r.preset !== 'string' || typeof r.p50Ms !== 'number') return null;      // not a bench flight (parity, comparisons)
  // the longest frame once the flight has settled: bench.ts keeps the ten longest with their time
  const late = (r.longFrames ?? []).filter((f) => f.t > 2);
  const all = r.longFrames ?? [];
  const worst = late.length ? Math.max(...late.map((f) => f.ms))
    : all.length ? Math.min(...all.map((f) => f.ms)) : r.worstMs;                    // an upper bound when all ten are start-up frames
  r.worstAfter2sMs = +worst.toFixed(1);
  r.worstIsBound = !late.length && all.length > 0;
  r.file = relative(ROOT, path);
  return r;
}

/** newest result per preset among the plain runs (no --qset A/B tag) */
function newest() {
  const dir = join(ROOT, 'docs/perf');
  const byPreset = new Map();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const r = load(join(dir, f));
    if (!r || r.qset) continue;
    const m = statSync(join(dir, f)).mtimeMs;
    if (!byPreset.has(r.preset) || byPreset.get(r.preset).m < m) byPreset.set(r.preset, { r, m });
  }
  return [...byPreset.values()].map((v) => v.r);
}

const results = files.length ? files.map(load).filter(Boolean) : newest();
if (!results.length) { console.error('no benchmark results found'); process.exit(2); }
const baseline = opt('against') ? load(opt('against')) : null;
let failed = false;

for (const r of results) {
  const g = budgets.presets[r.preset];
  console.log(`\n${r.file}`);
  console.log(`  ${r.preset}, ${r.viewport} at pixel ratio ${r.pixelRatio}, ${r.uncapped ? 'uncapped' : 'vsync'}${r.qset ? `, qset ${r.qset}` : ''}, ${r.date}`);
  console.log(`  ${r.gpu}`);
  if (!r.uncapped) console.log('  note: a vsync run shows pacing, not cost; the frame-time gates assume an uncapped run');
  if (!g) { console.log('  no gates for this preset'); continue; }
  for (const [k, [label, unit]] of Object.entries(LABELS)) {
    if (g[k] == null || r[k] == null) continue;
    const ok = r[k] <= g[k];
    if (!ok) failed = true;
    const bound = k === 'worstAfter2sMs' && r.worstIsBound ? '<= ' : '';
    console.log(`  ${ok ? 'pass' : 'FAIL'}  ${label.padEnd(20)} ${bound}${r[k]} ${unit}`.padEnd(46) + ` gate ${g[k]}`);
  }
  if (r.framesOver33ms) console.log(`  note: ${r.framesOver33ms} frames over 33 ms after the first 2 s`);
  if (baseline && baseline.preset === r.preset) {
    console.log(`  against ${baseline.file} (${baseline.date})`);
    for (const [k, lim] of Object.entries(budgets.regression)) {
      if (typeof lim !== 'object' || r[k] == null || baseline[k] == null) continue;
      const d = r[k] - baseline[k], pct = baseline[k] ? (d / baseline[k]) * 100 : 0;
      const worse = d > lim.abs && pct > lim.pct;
      if (worse) failed = true;
      const [label, unit] = LABELS[k];
      const verdict = worse ? 'WORSE' : d < -lim.abs && pct < -lim.pct ? 'better' : 'same';
      console.log(`  ${verdict.padEnd(6)} ${label.padEnd(20)} ${baseline[k]} -> ${r[k]} ${unit} (${d >= 0 ? '+' : ''}${pct.toFixed(1)}%)`);
    }
  } else if (baseline) {
    console.log(`  baseline is ${baseline.preset}: not compared`);
  }
}
console.log(failed ? '\nGATE FAILED' : '\ngate passed');
console.log('The bench browser starts without the WebGPU flags (tools/lib.mjs) and the flight faces inland: the water is not in these numbers (tools/waterprof.mjs).');
process.exit(failed ? 1 : 0);
