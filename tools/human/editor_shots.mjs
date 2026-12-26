// node tools/human/editor_shots.mjs [--base=<url>]
// PLAN.md Phase 4's acceptance, on the Adam window's own page (apps/sandbox/human.html):
// - slider to pixel: a real drag of the Weight field (Playwright's mouse), each pointer move matched to the first frame
//   that draws its value; the frames late (0: the next frame) and the ms from the event, with the live sets' timings;
// - undo: Ctrl+Z takes the drag back, Ctrl+Shift+Z puts it back;
// - measurements: a pinned waist solved to;
// - a save: Ctrl+S, what the page sends is kept by the check (never written to the city's edits) and read back
// - Clay's editor path (src/editor/human/clay.tsx) against a stand-in host: the module's seed and save, and the window
//   opened by openAdam() (Clay's game is not run here);
// - the editor shots: docs/adam/phase-4/*.png.
// With no --base the sandbox's dev server is started here (Vite from Clay's node_modules, Adam's config).
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4295, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4295/';
}
const out = here('docs/adam/phase-4');
mkdirSync(out, { recursive: true });
const report = {};
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  // (the page's Save writes the city's own edits, public/edits/world.json, since Adam lives in Clay: the check keeps what is
  // saved to itself, and nothing on disk is touched)
  let kept = null;
  await page.route('**/__world', (r) => { kept = r.request().postData(); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route('**/edits/world.json*', (r) => (kept ? r.fulfill({ status: 200, contentType: 'application/json', body: kept }) : r.continue()));
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 }).catch((e) => { throw new Error(`the page: ${e}\n${errors.join('\n')}`); });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  // (the Presets tab shows at open: its 16 pictures are drawn first, so the drag below has the worker to itself)
  await page.waitForFunction(() => Object.keys(window.__human.useHuman.getState().thumbs).length >= 16, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const st = () => page.evaluate(() => { const s = window.__human.useHuman.getState(); return { current: s.current, draft: s.draft, dna: s.dna, status: s.status, bakeMs: s.bakeMs, liveMs: s.liveMs, measures: s.measures, solve: s.solve }; });
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); console.log(`docs/adam/phase-4/${name}.png`); };
  await shot('body-parameters');

  // ---- slider to pixel: a drag of Weight
  await page.evaluate(() => {
    const st = window.__human.editor.stage;
    const lat = (window.__lat = { moves: [], draws: [], frame: 0, long: [], handler: [] });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) lat.long.push({ t: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: false });
    let t0 = 0;
    addEventListener('pointermove', () => { t0 = performance.now(); }, true);
    // (after the window's handlers: what the move changed; a move inside the slider's drag threshold changes nothing)
    let prev = `${st.live.uUp.value},${st.live.uDown.value}`;
    addEventListener('pointermove', (e) => {
      if (!e.buttons) return;
      lat.handler.push(performance.now() - t0);
      const now = `${st.live.uUp.value},${st.live.uDown.value}`;
      lat.moves[lat.moves.length - 1].changed = now !== prev;
      prev = now;
    }, false);
    const loop = () => { lat.frame++; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    addEventListener('pointermove', (e) => { if (e.buttons) lat.moves.push({ t: e.timeStamp, now: performance.now(), f: lat.frame }); }, true);
    const draw = st.draw.bind(st);
    st.draw = (w, h, dt) => {
      const drew = draw(w, h, dt);
      if (drew) lat.draws.push({ t: performance.now(), f: lat.frame, up: st.live.uUp.value, down: st.live.uDown.value });
      return drew;
    };
  });
  const row = page.locator('.chm-param', { hasText: 'Weight' }).first();
  const track = row.locator('.scrubby').first();
  const box = await track.boundingBox();
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width * 0.5;
  await page.mouse.move(x0, y);
  await page.waitForTimeout(400); // the hover primes the live set
  const weight0 = (await st()).dna.body.weight;
  await page.mouse.down();
  const steps = 60;
  for (let i = 1; i <= steps; i++) {
    // out to the right and back past the start: up and down slopes, and the live set re-centred on the way
    const k = i <= 40 ? i / 40 : 1 - ((i - 40) / 20) * 1.3;
    await page.mouse.move(x0 + k * box.width * 0.45, y);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(800);
  const lat = await page.evaluate(() => {
    const { moves, draws } = window.__lat;
    const rows = [];
    moves.forEach((m, i) => {
      if (!m.changed) return;
      const d = draws.find((x) => x.t >= m.now);
      if (d) rows.push({ i, late: d.f - m.f, ms: d.t - m.t });
    });
    const m0 = moves[0]?.now ?? 0;
    return { rows, unchanged: moves.filter((m) => !m.changed).length, latency: window.__human.editor.stage.latencyMs.slice(-80), long: window.__lat.long.map((x) => `+${(x.t - m0).toFixed(0)} ms: ${x.ms.toFixed(0)} ms`), handler: (() => { const h = [...window.__lat.handler].sort((a, b) => a - b); return { p50: h[h.length >> 1], max: h[h.length - 1] }; })() };
  });
  const ms = lat.rows.map((r) => r.ms).sort((a, b) => a - b);
  const q = (p) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))];
  const afterDrag = await st();
  report.drag = {
    moves: lat.rows.length, movesThatChangedNothing: lat.unchanged, nextFrame: lat.rows.filter((r) => r.late === 0).length, worstFramesLate: Math.max(...lat.rows.map((r) => r.late)),
    eventToDrawMs: { p50: q(0.5), p95: q(0.95), max: ms[ms.length - 1] },
    uniformToDrawMs: { mean: lat.latency.reduce((a, x) => a + x, 0) / Math.max(1, lat.latency.length) },
    longTasks: lat.long, handlerMs: lat.handler,
    late: lat.rows.filter((r) => r.late > 0).map((r) => `move ${r.i}: ${r.late} frames, ${r.ms.toFixed(0)} ms`),
    liveSetMs: afterDrag.liveMs, bakeMs: afterDrag.bakeMs, weight: [weight0, afterDrag.dna.body.weight], draft: afterDrag.draft,
  };
  console.log('drag:', JSON.stringify(report.drag));
  await shot('body-after-drag');

  // ---- undo, redo
  await page.locator('.statusbar .push-right').click().catch(() => {});
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(700);
  const undone = (await st()).dna.body.weight;
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(700);
  const redone = (await st()).dna.body.weight;
  report.undo = { undone, redone, ok: Math.abs(undone - weight0) < 1e-6 && Math.abs(redone - afterDrag.dna.body.weight) < 1e-6 };
  console.log('undo:', JSON.stringify(report.undo));

  // ---- a second character, aged, and the views
  await page.evaluate(async () => {
    const e = window.__human.editor;
    await e.create();
    await e.set('body.age', 58, 'Age');
    await e.set('body.sex', 0.1, 'Sex');
    await e.set('body.bodyFat', 0.72, 'Body fat');
    await e.commit('Rename', { ...window.__human.useHuman.getState().dna, name: 'Auntie Efua' });
  });
  await page.waitForTimeout(600);
  await page.keyboard.press('1');
  await shot('framing-face');
  await page.keyboard.press('2');
  await page.locator('.mdl-where button', { hasText: 'In the game' }).click();
  await shot('lighting-game');
  await page.locator('.mdl-where button', { hasText: 'Studio' }).click();
  await page.locator('.gamectl .view-mode[aria-label^="Clay"]').click();
  await page.locator('.gamectl button[title^="Mesh"]').click();
  await page.keyboard.press('5');
  await shot('look-topo-feet');
  await page.locator('.gamectl button[title^="Mesh"]').click();
  await page.locator('.gamectl .view-mode[aria-label^="Skin"]').click();
  await page.keyboard.press('2');
  // (the view gizmo: from their left, then home)
  await page.evaluate(() => window.__human.editor.stage.lookFrom('x+'));
  await page.waitForTimeout(900);
  await shot('gizmo-side');
  await page.evaluate(() => window.__human.editor.stage.lookFrom('home'));
  await page.waitForTimeout(700);

  // ---- measurements: pin the waist 6 cm in, solve
  await page.locator('.mdl-toolbox button[aria-label="Measurements"]').click();
  const waist0 = (await st()).measures.waist;
  await page.evaluate((w) => window.__human.editor.setMeasure('waist', w), waist0 - 6);
  await page.waitForTimeout(800);
  const m = await st();
  report.solve = { asked: waist0 - 6, got: m.measures.waist, before: waist0, converged: m.solve?.converged, worstPct: m.solve?.worstPct, changed: m.solve?.changed.length };
  console.log('solve:', JSON.stringify(report.solve));
  await shot('body-measurements');

  // ---- presets
  await page.locator('.mdl-toolbox button[aria-label="Presets"]').click();
  await page.waitForFunction(() => Object.keys(window.__human.useHuman.getState().thumbs).length >= 16, null, { timeout: 60000 });
  await page.locator('.chm-preset').nth(4).click();
  await page.waitForTimeout(700);
  await page.keyboard.press('1');
  await shot('presets');
  await page.keyboard.press('2');
  await page.locator('.mdl-toolbox button[aria-label="Parameters"]').click();
  // (the help)
  await page.keyboard.press('?');
  await shot('help');
  await page.keyboard.press('Escape');

  // ---- save: Ctrl+S, and what landed
  await page.locator('.statusbar .push-right').click().catch(() => {});
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => window.__human.useEditor.getState().dirty === 0, null, { timeout: 10000 });
  const overlay = JSON.parse(kept);
  const served = await page.evaluate(async () => (await (await fetch('/edits/world.json', { cache: 'no-store' })).json()));
  const ids = Object.keys(overlay.settings?.humans ?? {});
  report.save = {
    file: 'kept by the check', keys: Object.keys(overlay), settings: Object.keys(overlay.settings ?? {}), characters: ids,
    names: ids.map((id) => JSON.parse(overlay.settings.humans[id]).name ?? id), servedHasHumans: Object.keys(served.settings?.humans ?? {}).length === ids.length,
    servedKeepsClays: Object.keys(served.settings ?? {}).filter((k) => k !== 'humans'), bytes: kept.length,
  };
  console.log('save:', JSON.stringify(report.save));
  await shot('saved');

  // ---- Clay's editor path, against a stand-in host
  report.bridge = await page.evaluate(async () => {
    const h = window.__human, b = h.bridge;
    b.settings.humans = { 'human-9': JSON.stringify({ schemaVersion: 1, name: 'Seeded', body: { age: 40, sex: 1 } }) };
    b.install();
    const mod = b.module();
    const seeded = mod.seed()[0];
    // the module's save from the store's row as it is now
    mod.save();
    const savedIds = Object.keys(b.settings.humans ?? {});
    // the window as Clay's Assets button opens it
    h.useEditor.setState({ editing: true });
    b.open();
    await new Promise((r) => setTimeout(r, 2500));
    const windows = document.querySelectorAll('.chm-win').length;
    b.close();
    await new Promise((r) => setTimeout(r, 300));
    return { seededId: seeded.id, seededParent: seeded.parentId, seededHas: Object.keys(seeded.data), savedIds, windowsWhileOpen: windows, windowsAfter: document.querySelectorAll('.chm-win').length, holds: b.holds };
  });
  console.log('bridge:', JSON.stringify(report.bridge));

  report.errors = errors;
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
  writeFileSync(`${out}/acceptance.json`, JSON.stringify(report, null, 2) + '\n');
  console.log('docs/adam/phase-4/acceptance.json');
} finally {
  await browser.close();
  if (server) await server.close();
}
