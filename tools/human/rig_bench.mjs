// node tools/human/rig_bench.mjs [--base=<url>] [--frames=900]
// Phase 9's timings (ADR-0013; PROMPT §5.4: the main character's and the editor's IK may run in TypeScript, "but
// measure it"), in the Adam window's own page in the GPU browser, on a man of 30:
// - the runtime's step (src/human/rig/controller.ts HumanRig.update): a clip, the look, IK chains over it, at 60 Hz;
// - the editor's whole solve (four limbs on IK, the limits on) and the worker's posed skin (the full rig).
// Prints a table and writes docs/adam/phase-9/rig-bench.json. Only Adam's own code is measured.
import { writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const frames = Number(opt('frames', '900'));
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4300, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4300/';
}
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  const dna = { ...dna0, body: { ...dna0.body, age: 30, sex: 1 }, hair: { slot: '' }, facialHair: { slot: '' }, bodyHair: {} };
  await page.evaluate((dna) => { window.__human.useHuman.setState({ mode: 'anim' }); window.__human.editor.preview(dna); }, dna);
  await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 30000 });
  await page.waitForFunction(() => { const pe = window.__human.editor.poser; return pe?.rest && pe.clips && window.__human.usePose.getState().clips.length; }, null, { timeout: 30000 });
  const res = await page.evaluate(async (frames) => {
    const pe = window.__human.editor.poser;
    const find = (part) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(part));
    const C = await import(find('human/rig/controller.ts'));
    const stats = (a) => { const s = [...a].sort((x, y) => x - y), m = s.reduce((x, y) => x + y, 0) / s.length; return { mean: m, p50: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1] }; };
    const run = (setup) => {
      const rig = new C.HumanRig(pe.rest, pe.clips, pe.limitsNow(), null);
      setup(rig);
      const step = [], ik = [];
      for (let i = 0; i < frames + 60; i++) { rig.update(1 / 60); if (i >= 60) { step.push(rig.ms.step); ik.push(rig.ms.ik); } }
      return { step: stats(step), ik: stats(ik) };
    };
    const out = {
      'walk': run((r) => r.anim.play('walk', { blendIn: 0 })),
      'walk + look': run((r) => { r.anim.play('walk', { blendIn: 0 }); r.pose.lookAt([1, 1.6, 2]); }),
      'walk + look + a hand': run((r) => { r.anim.play('walk', { blendIn: 0 }); r.pose.lookAt([1, 1.6, 2]); r.pose.setIK('handR', [-0.25, 1.1, 0.35]); }),
      'idle + two hands + two feet': run((r) => { r.anim.play('idle', { blendIn: 0 }); r.pose.setIK('handR', [-0.2, 1.1, 0.35]); r.pose.setIK('handL', [0.2, 1.1, 0.35]); r.pose.setIK('footL', [0.1, 0.2, 0.1]); r.pose.setIK('footR', [-0.1, 0.081, 0]); }),
      'idle + a hand past reach': run((r) => { r.anim.play('idle', { blendIn: 0 }); r.pose.setIK('handR', [0.1, 2.1, 0.3]); }),
    };
    // the editor's whole solve: four limbs on IK (matching), then their goals moved
    window.__human.useHuman.setState({ mode: 'pose' });
    await new Promise((r) => setTimeout(r, 1500));
    for (const l of ['handL', 'handR', 'footL', 'footR']) pe.setIK(l, true);
    const p = window.__human.usePose.getState().pose;
    window.__human.usePose.setState({ pose: { ...p, ik: { ...p.ik, handL: { ...p.ik.handL, at: [0.32, 1.05, 0.38] }, handR: { ...p.ik.handR, at: [-0.45, 1.5, 0.1] }, footL: { ...p.ik.footL, at: [0.1, 0.5, 0.3] }, footR: { ...p.ik.footR, at: [-0.1, 0.12, 0.2], ground: [0.26, 0.97, 0] } } } });
    const solve = [];
    for (let i = 0; i < 300; i++) { const t0 = performance.now(); pe.solved(); solve.push(performance.now() - t0); }
    out['editor: four limbs, limits on'] = { step: stats(solve) };
    // the worker's posed skin, as the editor asks it
    const worker = [];
    for (let i = 0; i < 20; i++) { const n = pe.applied; pe.refresh(); while (pe.applied === n) await new Promise((r) => setTimeout(r, 5)); worker.push(window.__human.usePose.getState().ms.worker); }
    out['worker: the full rig posed and skinned'] = { step: stats(worker) };
    return out;
  }, frames);
  const f = (x) => (x == null ? '' : x.toFixed(3));
  console.log('case | step mean | p95 | max | IK mean | IK p95 (ms)');
  for (const [k, v] of Object.entries(res)) console.log(`${k} | ${f(v.step.mean)} | ${f(v.step.p95)} | ${f(v.step.max)} | ${f(v.ik?.mean)} | ${f(v.ik?.p95)}`);
  writeFileSync(here('docs/adam/phase-9/rig-bench.json'), `${JSON.stringify({ frames, ua: await page.evaluate(() => navigator.userAgent), res }, null, 2)}\n`);
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
