// node tools/human/face_bench.mjs [--base=<url>] [--people=256,1024] [--frames=180] [--rounds=3] [--proof]
// --proof: the pictures alone (64 people, a few frames; docs/perf is not written).
// Two views each: the bench's 1280 x 720, and 160 x 90, where the pixels cost next to nothing and the vertex stage (the
// channels' only cost) is most of the frame.
// The street face's channels measured (PLAN.md Phase 6; src/human/quality.ts faceBlinkRadius, faceTalkRadius): the
// micro-bench page (apps/sandbox/face-bench.html) in headless Chromium with Clay's GPU flags, uncapped, for each
// count of people: the GPU's time per frame (timer queries) with the chunk off, blink, talk and both (interleaved over
// rounds), and what each adds per 100 people; then person 0 close up at rest, at a blink and mid-word, from the GPU's
// own chunk (the proof it moves). Adam's own work only: Clay is not built, run or benchmarked.
// Out: docs/perf/<date>-face-channels.json, docs/adam/phase-6/street-face.png. With no --base the sandbox's dev
// server is started here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { browserNote, launchGpuBrowser, today } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const proofOnly = argv.includes('--proof');
const people = proofOnly ? [64] : opt('people', '256,1024').split(',').map(Number);
const frames = proofOnly ? 5 : Number(opt('frames', '180'));
const rounds = proofOnly ? 1 : Number(opt('rounds', '3'));
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4299, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4299/';
}
const browser = await launchGpuBrowser({ uncapped: true });
const runs = [];
try {
  for (const [n, view] of people.flatMap((n) => (proofOnly ? [[n, [1280, 720]]] : [[n, [1280, 720]], [n, [160, 90]]]))) {
    const page = await browser.newPage({ viewport: { width: view[0], height: view[1] }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}face-bench.html?n=${n}&frames=${frames}&rounds=${rounds}`);
    await page.waitForFunction(() => window.__faceBench?.done, null, { timeout: 600000, polling: 500 });
    const r = await page.evaluate(() => window.__faceBench);
    if (r.error || errors.length) throw new Error(`${n} people: ${r.error ?? ''}\n${errors.join('\n')}`);
    const res = r.result;
    const at = (v) => res.rows.filter((x) => x.variant === v);
    const off = (at('off')[0].gpuMs ?? at('off')[0].wallMs).p50;
    const add = (v) => +(((at(v)[0].gpuMs ?? at(v)[0].wallMs).p50 - off)).toFixed(3);
    const added = { blink: add('blink'), talk: add('talk'), both: add('both') };
    const per100 = Object.fromEntries(Object.entries(added).map(([k, v]) => [k, +((v * 100) / n).toFixed(3)]));
    // the noise: the spread of 'off' over its rounds
    const offR = at('off')[0].gpuMs?.rounds ?? [];
    const noise = offR.length ? +(Math.max(...offR) - Math.min(...offR)).toFixed(3) : null;
    runs.push({ ...res, view: view.join('x'), offMs: off, noiseMs: noise, addedMs: added, addedMsPer100People: per100 });
    console.log(`${n} people at ${view.join('x')} (${(res.triangles / 1e6).toFixed(2)} M triangles): off ${off} ms (rounds spread ${noise}); blink +${added.blink}, talk +${added.talk}, both +${added.both} ms (${res.timer ? 'GPU timer' : 'frame wall time'})`);
    if (n === people[0] && view[0] === 1280) {
      // the proof: person 0 at rest, at a blink, mid-word (the GPU's chunk, not the editor's lists)
      const shots = [];
      for (const k of ['restAt', 'blinkAt', 'talkAt']) {
        await page.evaluate((t) => window.__faceBench.show(t), res.proof[k]);
        shots.push(await page.screenshot({ clip: { x: 440, y: 120, width: 400, height: 400 } }));
      }
      const { writeFileSync: w } = await import('node:fs');
      shots.forEach((b, i) => w(here(`.cache/street-face-${i}.png`), b));
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
// the proof's three pictures side by side
execFileSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), here('docs/adam/phase-6/street-face.png'), ...[0, 1, 2].map((i) => here(`.cache/street-face-${i}.png`)), '--labels=at rest,blink,talk'], { stdio: 'inherit' });
if (proofOnly) process.exit(0);
const out = here('docs/perf');
mkdirSync(out, { recursive: true });
const file = `${out}/${today()}-face-channels.json`;
writeFileSync(file, `${JSON.stringify({
  tool: 'tools/human/face_bench.mjs',
  page: 'apps/sandbox/face-bench.html',
  what: "Adam's street face channels (src/human/streetFace.ts): N baked bodies (the default DNA, LOD 0, every vertex with the channels), all within the radii, the chunk compiled off, blink, talk, both, interleaved over rounds; GPU ms per frame (the median of the rounds' medians) from timer queries; at 1280x720 and at 160x90 (vertex-bound); noiseMs is the spread of 'off' over its rounds",
  browser: browserNote,
  frames,
  rounds,
  runs,
}, null, 2)}\n`);
console.log(file);
