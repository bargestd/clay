// node tools/human/expr_shots.mjs [--base=<url>] [--only=<shape,shape>] [--out=<dir>]
// Phase 6's look at the expressions in the Adam window's own page (apps/sandbox/human.html): faces of several
// ages and builds, each shape (or `--only`) at 1, the face framed, through the stage's own shader (the GPU path).
// Out: docs/adam/phase-6/shots/ (one png a face and shape, not kept in git) and shots.json, and a contact sheet a
// face (docs/adam/phase-6/shots-<face>.png). With no --base the sandbox's dev
// server is started here (Vite from Clay's node_modules, Adam's config). Nothing is saved.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4298, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4298/';
}
const out = here(opt('out', 'docs/adam/phase-6/shots'));
mkdirSync(out, { recursive: true });
const FACES = [
  { id: 'man-30', body: { age: 30, sex: 1 } },
  { id: 'woman-30', body: { age: 30, sex: 0 } },
  { id: 'child-6', body: { age: 6, sex: 0.5 } },
];
const browser = await launchGpuBrowser({ uncapped: false });
const report = { faces: [], errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.errors.push(`${m.type()}: ${m.text()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.addStyleTag({ content: '.chm-view > :not(canvas) { visibility: hidden !important; }' });
  const shapes = await page.evaluate(() => window.__human.editor.exprShapes());
  const only = opt('only', '') ? opt('only', '').split(',') : shapes;
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  for (const f of FACES) {
    const dna = { ...dna0, body: { ...dna0.body, ...f.body } };
    await page.evaluate((d) => { window.__human.editor.preview(d); }, dna);
    await page.waitForFunction(() => { const s = window.__human.useHuman.getState(); return s.baked === s.dna; }, null, { timeout: 20000 });
    // the carry: an expression on asks for it
    const w0 = shapes.map(() => 0);
    await page.evaluate((w) => window.__human.editor.setExpression(w), w0.map((_, i) => (i === 0 ? 1e-6 : 0)));
    await page.waitForFunction(() => window.__human.editor.stage.exprInfo.entries > 0 && window.__human.useHuman.getState().exprMs > 0, null, { timeout: 20000 });
    const info = await page.evaluate(() => ({ ...window.__human.editor.stage.exprInfo, ms: window.__human.useHuman.getState().exprMs }));
    report.faces.push({ id: f.id, ...info });
    console.log(`${f.id}: ${info.entries} entries, most ${info.most}, scale ${info.scale.toFixed(3)}, carry ${info.ms.toFixed(1)} ms`);
    await page.evaluate(() => { const st = window.__human.editor.stage; st.frame('face', true); st.lens = 85; st.invalidate(); });
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const side = Math.min(box.width, box.height - 40);
    const clip = { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side };
    for (const name of ['neutral', ...only]) {
      const w = shapes.map((s) => (s === name ? 1 : 0));
      if (name === 'mouthClose') w[shapes.indexOf('jawOpen')] = 1;
      await page.evaluate((w) => { window.__human.editor.setExpression(w); window.__human.editor.stage.invalidate(); }, w);
      await page.waitForTimeout(120);
      await page.screenshot({ path: `${out}/${f.id}-${name}.png`, clip });
    }
  }
  writeFileSync(`${out}/shots.json`, `${JSON.stringify(report, null, 2)}\n`);
  // a contact sheet a face (kept in git; the single shots are not): docs/adam/phase-6/shots-<face>.png
  for (const f of FACES) {
    const names = ['neutral', ...only];
    const sheet = here(`docs/adam/phase-6/shots-${f.id}.png`);
    const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), sheet, ...names.map((n) => `${out}/${f.id}-${n}.png`),
      `--labels=${names.join(',')}`, '--cols=10', '--thumb=240'], { stdio: 'inherit' });
    if (py.status === 0) console.log(`the sheet: ${sheet}`);
  }
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
