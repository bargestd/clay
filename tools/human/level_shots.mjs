// node tools/human/level_shots.mjs [--base=<url>]
// Phase 10's look at the street's levels (ADR-0014) in the Adam window's own page: three people (a man of 30, a
// woman of 55 with grey coming, a girl of 8 under the base layer, PROMPT §2) at the editor level and the four street
// levels, the body and the face, as the editor previews them (the level's own triangles on the body's buffers; the
// far level's colour per vertex; the hair switching with the body, hair/lod.ts), and one set with the mesh over it.
// Out: single shots in docs/adam/phase-10/shots/ (not kept in git), docs/adam/phase-10/level-look.png and
// level-shots.json (each shot's triangles as drawn). Exits non-zero on a page error or a minor without the base layer.
// --only=<id>[,<id>]: those people's single shots alone (no sheet, no report), for a quick look.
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
const out = here('docs/adam/phase-10/shots');
mkdirSync(out, { recursive: true });

const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
const ONLY = opt('only', '').split(',').filter(Boolean);
const PEOPLE = [
  { id: 'man30', label: 'man 30', body: { age: 30, sex: 1 }, skin: { melanin: 0.78 }, preset: 4, hair: { slot: 's1' } },
  { id: 'woman55', label: 'woman 55', body: { age: 55, sex: 0 }, skin: { melanin: 0.35 }, preset: 5, hair: { slot: 's10' } },
  { id: 'girl8', label: 'girl 8', body: { age: 8, sex: 0 }, skin: { melanin: 0.9 }, preset: 2, hair: { slot: 'baby-curls' } },
];

const browser = await launchGpuBrowser({ uncapped: false });
const report = { shots: [], errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`${m.type()}: ${m.text()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.waitForFunction(() => window.__human.editor.stage.skinJson != null, null, { timeout: 30000 });
  await page.addStyleTag({ content: '.chm-view > :not(canvas) { visibility: hidden !important; }' });
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  const presets = await page.evaluate(() => window.__human.useHuman.getState().manifest.presets.map((p) => p.id));

  const hairIdle = async () => {
    await page.waitForTimeout(250);
    await page.waitForFunction(() => {
      const h = window.__human.editor.stage.hair, idle = !h.growing, was = window.__hairIdle ?? false;
      window.__hairIdle = idle;
      return idle && was;
    }, null, { timeout: 60000, polling: 200 });
  };
  const shoot = async (id, framing, wire = false) => {
    await page.evaluate(({ framing, wire }) => {
      const st = window.__human.editor.stage;
      st.lighting = 'studio';
      st.wireOn = wire;
      st.view.yaw = 0.45;
      st.frame(framing, true);
      st.lens = 50;
      if (framing === 'body') st.view.dist *= 1.05;
      st.from = st.to = null;
      st.invalidate();
    }, { framing, wire });
    await page.waitForTimeout(450);
    const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const side = Math.min(box.width, box.height - 40);
    await page.screenshot({ path: `${out}/${id}.png`, clip: { x: box.x + (box.width - side) / 2, y: box.y, width: side, height: side } });
  };

  const shots = [];
  for (const p of PEOPLE) {
    if (ONLY.length && !ONLY.includes(p.id)) continue;
    const dna = {
      ...dna0, body: { ...dna0.body, ...p.body }, skin: { ...dna0.skin, ...p.skin },
      face: presets.length ? { ...dna0.face, presetBlend: [{ presetId: presets[p.preset % presets.length], weight: 1 }], regionBlends: {} } : dna0.face,
      hair: { ...dna0.hair, ...p.hair }, facialHair: { slot: '' }, bodyHair: {},
    };
    await page.evaluate(() => { window.__human.useHuman.setState({ mode: 'body' }); window.__human.editor.setLevel('editor'); });
    await page.evaluate((d) => { window.__human.editor.preview(d); }, dna);
    await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 30000 });
    await hairIdle();
    for (const framing of ['body', 'face']) {
      for (const level of LEVELS) {
        await page.evaluate((level) => window.__human.editor.setLevel(level), level);
        await hairIdle();
        const id = `${p.id}-${framing}-${level}`;
        await shoot(id, framing);
        const st = await page.evaluate(() => { const s = window.__human.editor.stage; return { tris: s.triangles, baseLayer: s.baseLayer, level: s.bodyLevel }; });
        if (p.body.age < 18 && !st.baseLayer) report.errors.push(`${id}: a minor without the base layer`);
        report.shots.push({ id, person: p.label, framing, level, ...st });
        shots.push({ id, label: `${p.label}: ${level}, ${st.tris.toLocaleString('en')} tris` });
        console.log(`  ${id}: ${st.tris} triangles${st.baseLayer ? ', base layer on' : ''}`);
      }
    }
  }
  if (ONLY.length) throw Object.assign(new Error('only'), { only: true });
  // the mesh over the man's face at each level
  await page.evaluate((d) => { window.__human.editor.preview(d); }, { ...dna0, body: { ...dna0.body, ...PEOPLE[0].body }, skin: { ...dna0.skin, ...PEOPLE[0].skin }, hair: { slot: '' }, facialHair: { slot: '' }, bodyHair: {},
    face: presets.length ? { ...dna0.face, presetBlend: [{ presetId: presets[PEOPLE[0].preset % presets.length], weight: 1 }], regionBlends: {} } : dna0.face });
  await page.waitForFunction(() => { const st = window.__human.useHuman.getState(); return st.baked === st.dna; }, null, { timeout: 30000 });
  for (const level of LEVELS) {
    await page.evaluate((level) => window.__human.editor.setLevel(level), level);
    await hairIdle();
    const id = `wire-face-${level}`;
    await shoot(id, 'face', true);
    const tris = await page.evaluate(() => window.__human.editor.stage.triangles);
    shots.push({ id, label: `mesh: ${level}, ${tris.toLocaleString('en')} tris` });
  }
  await page.evaluate(() => { const st = window.__human.editor.stage; st.wireOn = false; window.__human.editor.setLevel('editor'); });
  const file = here('docs/adam/phase-10/level-look.png');
  const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), file, ...shots.map((s) => `${out}/${s.id}.png`),
    `--labels=${shots.map((s) => s.label.replace(/,/g, ';')).join(',')}`, `--cols=${LEVELS.length}`, '--thumb=260'], { stdio: 'inherit' });
  if (py.status === 0) console.log(`level-look: ${file}`);
  writeFileSync(here('docs/adam/phase-10/level-shots.json'), `${JSON.stringify(report, null, 1)}\n`);
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} catch (e) {
  if (!e.only) throw e;
  if (report.errors.length) { console.error(report.errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  await server?.close();
}
