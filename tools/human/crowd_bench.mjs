// node tools/human/crowd_bench.mjs [--base=<url>] [--presets=low,medium,high,ultra] [--frames=180] [--rounds=3] [--dressed] [--query=k=v&...]
// Adam's crowd priced at each preset (PLAN.md Phase 10; ADR-0002, ADR-0014; src/human/quality.ts humanVariants,
// identityRowK): the crowd page (apps/sandbox/crowd-bench.html) in headless Chromium with Clay's GPU flags, uncapped,
// at Clay's bench viewport (1280 x 720) and at 160 x 90 (where the pixels cost next to nothing and the vertex stage, the
// row's and the skinning's only cost, is most of the frame): Clay's people cap and radius, the variants the preset
// draws at the street levels, the GPU's time a frame with the identity row at k = 0, 4 and 8 and unskinned (the
// skinning's share), interleaved over rounds; and the profiler's lines (src/human/stats.ts). Adam's own work:
// Clay is not built, run or benchmarked (its bodyShape chunk is the one thing of Clay's the page draws with).
// --dressed (Wardrobe Phase J6, ADR-0026): each preset twice, undressed and in the street pack's clothes (?dressed=1),
// interleaved, and the difference: docs/perf/<date>-crowd-dressed.json, docs/adam/wardrobe/phase-j/crowd.png.
// Out: docs/perf/<date>-crowd.json; docs/adam/phase-10/crowd.png (each preset's crowd as measured).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { browserNote, launchGpuBrowser, today } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const presets = opt('presets', 'low,medium,high,ultra').split(',');
const frames = Number(opt('frames', '180')), rounds = Number(opt('rounds', '3')), dressedToo = argv.includes('--dressed');
// (--query=a=1&b=2: more of the page's flags, for an experiment)
const extra = opt('query', '') ? `&${opt('query', '')}` : '';
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4297, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4297/';
}
const browser = await launchGpuBrowser({ uncapped: true });
const runs = [], shots = [], over = [];
// PROMPT §11.1's budgets a level (each variant's mesh as drawn: the body, the eyes, one lash set; under 18 the base layer
// made into it, src/human/street.ts)
const BUDGET = { near: 7000, middle: 1600, far: 450 };
mkdirSync(here('.cache'), { recursive: true });
try {
  for (const preset of presets) for (const view of [[1280, 720], [160, 90]]) for (const dressed of dressedToo ? [false, true] : [false]) {
    const page = await browser.newPage({ viewport: { width: view[0], height: view[1] }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}crowd-bench.html?preset=${preset}&frames=${frames}&rounds=${rounds}${dressed ? '&dressed=1' : ''}${extra}`);
    await page.waitForFunction(() => window.__crowdBench?.done, null, { timeout: 900000, polling: 500 });
    const r = await page.evaluate(() => window.__crowdBench);
    if (r.error || errors.length) throw new Error(`${preset}: ${r.error ?? ''}\n${errors.join('\n')}`);
    const res = r.result, at = (c) => res.rows.find((x) => x.config === c);
    for (const [id, lv] of Object.entries(res.levelTris)) for (const [l, x] of Object.entries(lv)) if (x.triangles > BUDGET[l]) over.push(`${preset} ${id} ${l}: ${x.triangles} > ${BUDGET[l]}`);
    const noise = +(Math.max(...at('k0').rounds) - Math.min(...at('k0').rounds)).toFixed(3);
    runs.push({ ...res, view: view.join('x'), noiseMs: noise, dressed });
    console.log(`${preset}${dressed ? ' dressed' : ''} at ${view.join('x')}: ${res.people} people, k0 ${at('k0').gpuMs} ms (rounds spread ${noise}); k4 +${res.added.k4}, k8 +${res.added.k8} ms; unskinned ${at('rest').gpuMs} ms (${res.timer ? 'GPU timer' : 'frame wall time'})`);
    if (view[0] === 1280) {
      for (const l of res.lines) console.log(`  ${l}`);
      const f = here(`.cache/crowd-${preset}${dressed ? '-dressed' : ''}.png`);
      await page.screenshot({ path: f });
      shots.push({ f, dressed });
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
const big = runs.filter((r) => r.view === '1280x720' && (!dressedToo || r.dressed));
execFileSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), here(dressedToo ? 'docs/adam/wardrobe/phase-j/crowd.png' : 'docs/adam/phase-10/crowd.png'), ...shots.filter((s) => !dressedToo || s.dressed).map((s) => s.f),
  `--labels=${big.map((r) => `${r.preset}: ${r.people} people; near ${r.stats.people.near} · middle ${r.stats.people.middle} · far ${r.stats.people.far}; ${r.stats.draws} draws`.replace(/,/g, ';')).join(',')}`,
  '--cols=2', '--thumb=640'], { stdio: 'inherit' });
const out = here('docs/perf');
mkdirSync(out, { recursive: true });
const file = `${out}/${today()}-crowd${dressedToo ? '-dressed' : ''}.json`;
// (dressed: each preset and view's k at the preset's identityRowK, dressed less undressed)
const kOf = { low: 'k0', medium: 'k4', high: 'k4', ultra: 'k4' };
const diff = dressedToo ? presets.flatMap((p) => ['1280x720', '160x90'].map((view) => {
  const a = runs.find((r) => r.preset === p && r.view === view && !r.dressed), b = runs.find((r) => r.preset === p && r.view === view && r.dressed);
  const ms = (r) => r.rows.find((x) => x.config === kOf[p]).gpuMs, tri = (r) => r.stats.triangles.near + r.stats.triangles.middle + r.stats.triangles.far;
  return { preset: p, view, k: kOf[p], undressedMs: ms(a), dressedMs: ms(b), addedMs: +(ms(b) - ms(a)).toFixed(3), noiseMs: Math.max(a.noiseMs, b.noiseMs), draws: [a.stats.draws, b.stats.draws], triangles: [tri(a), tri(b)] };
})) : null;
if (diff) for (const d of diff) console.log(`${d.preset} ${d.view} (${d.k}): ${d.undressedMs} → ${d.dressedMs} ms (${d.addedMs >= 0 ? '+' : ''}${d.addedMs}, noise ${d.noiseMs}); draws ${d.draws.join(' → ')}; triangles ${d.triangles.join(' → ')}`);
writeFileSync(file, `${JSON.stringify({
  tool: 'tools/human/crowd_bench.mjs',
  page: 'apps/sandbox/crowd-bench.html',
  what: "Adam's crowd at Clay's people caps (src/human/quality.ts CLAY_PEOPLE), the preset's variants (humanVariants) baked to the street levels, at the densest pose (half the people within the middle level's reach), a draw a variant a level, GPU-skinned from a clip texture as Clay's people program does (near 4 bones x 2 frames, middle 2 x 2, far 1 x 1), Clay's bodyShape, the base layer made into the child and teen variants' meshes (src/human/street.ts: no triangle more), and the identity row at k = 0, 4, 8; 'rest' is k = 0 unskinned. GPU ms a frame (the median of the rounds' medians) by timer queries; at 1280x720 and 160x90 (vertex-bound). noiseMs: the spread of k0 over its rounds",
  browser: browserNote,
  frames,
  rounds,
  ...(diff ? { dressed: diff } : {}),
  runs,
}, null, 2)}\n`);
console.log(file);
if (over.length) { console.error(`over the level budgets:\n${over.join('\n')}`); process.exitCode = 1; }
