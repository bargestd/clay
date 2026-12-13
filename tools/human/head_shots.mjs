// node tools/human/head_shots.mjs [--base=<url>]
// PLAN.md Phase 5's editor check, on the Adam window's own page (apps/sandbox/human.html), with Playwright's
// mouse on the picture as a person's would be:
// - Sculpt: the nose tip dragged forward lands near where it was dropped (the solve's miss is reported); a mouth
//   corner dragged out moves its twin mirrored (symmetry); Ctrl+Z takes a drag back;
// - Transform: an eye scaled (⇧ + drag) writes both eyes' landmarks (symmetry);
// - Blend: the nose dragged toward a slot takes that preset (face.regionBlends.nose);
// - Teeth & Eyelashes: the section view, a lash set picked, none;
// - the shots: docs/adam/phase-5/head-*.png, and head-shots.json.
// Nothing is saved (no Ctrl+S): the world edits are not touched. With no --base the sandbox's dev server is started
// here (Vite from Clay's node_modules, Adam's config).
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4296, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4296/';
}
const out = here('docs/adam/phase-5');
mkdirSync(out, { recursive: true });
const report = { checks: {} };
const ok = (name, pass, detail) => { report.checks[name] = { pass, ...detail }; console.log(`${pass ? '✓' : '✗'} ${name} ${JSON.stringify(detail)}`); };
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${base}human.html`);
  await page.waitForFunction(() => window.__human?.ready, null, { timeout: 60000 }).catch((e) => { throw new Error(`the page: ${e}\n${errors.join('\n')}`); });
  await page.waitForFunction(() => window.__human.useHuman.getState().phase === 'ready');
  await page.waitForFunction(() => Object.keys(window.__human.useHuman.getState().thumbs).length >= 16, null, { timeout: 60000 });
  await page.waitForTimeout(600);
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` }); console.log(`docs/adam/phase-5/${name}.png`); };
  /** the last commit's bake is in (the DNA on show is the one baked) */
  const settled = () => page.waitForFunction(() => { const s = window.__human.useHuman.getState(); return s.baked === s.dna; }, null, { timeout: 20000 });
  const dna = () => page.evaluate(() => window.__human.useHuman.getState().dna);
  const faceReport = () => page.evaluate(() => window.__human.useHuman.getState().report.face);
  /** a landmark: where it is baked (m) and where it is on the page (px) */
  const landmark = (id) => page.evaluate((id) => {
    const ed = window.__human.editor, st = ed.stage, i = ed.face.landmarks.findIndex((l) => l.id === id), L = ed.landmarks;
    const p = st.camera.position.clone().set(L[3 * i], L[3 * i + 1], L[3 * i + 2]);
    const s = st.toScreen(p), r = st.canvas.getBoundingClientRect();
    return { at: [p.x, p.y, p.z], x: r.left + s.x, y: r.top + s.y };
  }, id);
  const drag = async (from, to, { steps = 12, shift = false } = {}) => {
    await page.mouse.move(from.x, from.y);
    await page.waitForTimeout(80);
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.down();
    for (let k = 1; k <= steps; k++) { await page.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps); await page.waitForTimeout(25); }
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
    await settled();
    await page.waitForTimeout(200);
  };
  const tool = async (label) => { await page.locator(`.mdl-toolbox button[aria-label="${label}"]`).click(); await page.waitForTimeout(700); };

  // ---- Sculpt: from the side, the nose tip forward
  await tool('Sculpt');
  await settled();
  await shot('head-sculpt');
  await page.evaluate(() => window.__human.editor.stage.lookFrom('x+'));
  await page.waitForTimeout(700);
  const nose0 = await landmark('nose-tip');
  // (4 mm forward on the page: the face's height on screen gives px per metre)
  const chin = await landmark('menton'), glab = await landmark('glabella');
  const pxPerM = Math.abs(chin.y - glab.y) / Math.abs(chin.at[1] - glab.at[1]);
  const fwdPx = 0.004 * pxPerM;
  // (from their left, +z is to the screen's left or right: whichever way the nose points from the ear)
  const ear = await landmark('ear-top-l');
  const dir = Math.sign(nose0.x - ear.x) || 1;
  await drag(nose0, { x: nose0.x + dir * fwdPx, y: nose0.y });
  const d1 = await dna(), f1 = await faceReport(), nose1 = await landmark('nose-tip');
  const movedMm = (nose1.at[2] - nose0.at[2]) * 1000;
  ok('sculpt: the nose tip moves forward', !!d1.face.sculpt['nose-tip'] && movedMm > 2, { askedMm: 4, movedMm: +movedMm.toFixed(2), sideMm: +((nose1.at[0] - nose0.at[0]) * 1000).toFixed(3), sculptMissMm: +f1.sculptMissMm.toFixed(2) });
  await shot('head-sculpt-nose');

  // ---- symmetry: from the front, a mouth corner out
  await page.evaluate(() => window.__human.editor.stage.lookFrom('z+'));
  await page.waitForTimeout(700);
  const mc = await landmark('mouth-corner-l');
  const mid = await landmark('stomion');
  const out1 = Math.sign(mc.x - mid.x) || 1;
  await drag(mc, { x: mc.x + out1 * 0.003 * pxPerM, y: mc.y });
  const d2 = await dna();
  const l = d2.face.sculpt['mouth-corner-l'], r = d2.face.sculpt['mouth-corner-r'];
  ok('sculpt: symmetry mirrors to the twin', !!l && !!r && Math.abs(l[0] + r[0]) < 1e-5 && Math.abs(l[1] - r[1]) < 1e-5, { left: l, right: r });
  await shot('head-sculpt-symmetry');

  // ---- undo
  await page.keyboard.press('Control+z');
  await settled();
  const d3 = await dna();
  ok('undo takes the drag back', !d3.face.sculpt['mouth-corner-l'] && !!d3.face.sculpt['nose-tip'], { sculpted: Object.keys(d3.face.sculpt) });

  // ---- Transform: the left eye scaled up
  await tool('Transform');
  const eye = await landmark('eye-outer-l');
  await drag(eye, { x: eye.x, y: eye.y - 40 }, { shift: true });
  const d4 = await dna();
  const eyes = ['eye-inner-l', 'eye-outer-l', 'lid-upper-l', 'lid-lower-l', 'eye-inner-r', 'eye-outer-r', 'lid-upper-r', 'lid-lower-r'];
  const wrote = eyes.filter((k) => d4.face.sculpt[k]);
  const wo = d4.face.sculpt['eye-outer-l'], wi = d4.face.sculpt['eye-inner-l'];
  ok('transform: an eye scaled, both eyes written', wrote.length === 8 && wo && wi && Math.sign(wo[0]) !== Math.sign(wi[0]), { wrote: wrote.length, outer: wo, inner: wi });
  await shot('head-transform-eye');

  // ---- Blend: slot 1 a preset, the nose dragged toward it
  await tool('Face blend');
  const slot = page.locator('select[aria-label="Slot 1"]');
  const presets = await slot.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await slot.selectOption(presets[3]);
  await page.locator('select[aria-label="Slot 2"]').selectOption(presets[7]);
  await page.locator('select[aria-label="Slot 3"]').selectOption(presets[11]);
  await page.waitForTimeout(400);
  const nose = await landmark('nose-tip');
  const box = await page.evaluate(() => { const r = window.__human.editor.stage.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const s1 = { x: box.x + 0.16 * box.w, y: box.y + 0.3 * box.h };
  // (just inside the nose, under the tip: a vertex of the nose region)
  const press = { x: nose.x, y: nose.y + 6 };
  await page.mouse.move(press.x, press.y);
  await page.waitForTimeout(300);
  const hovered = await page.evaluate(() => document.querySelector('.chm-region.on .chm-region-name')?.textContent ?? null);
  await shot('head-blend-hover');
  await drag(press, { x: press.x + (s1.x - press.x) * 0.45, y: press.y + (s1.y - press.y) * 0.45 });
  const d5 = await dna();
  const nb = d5.face.regionBlends.nose ?? [];
  ok('blend: the nose takes the slot\'s preset', nb.some((w) => w.presetId === presets[3] && w.weight > 0.3), { hovered, nose: nb });
  await shot('head-blend');

  // ---- Teeth & Eyelashes: the section, from their left
  await tool('Teeth & Eyelashes');
  await page.evaluate(() => window.__human.editor.stage.lookFrom('x+'));
  await page.waitForTimeout(800);
  const section = await page.evaluate(() => window.__human.editor.stage.section);
  await shot('head-mouth-section');
  await page.locator('.chm-seg button', { hasText: '03' }).click();
  await settled();
  const d6 = await dna();
  await page.locator('.chm-seg button', { hasText: 'None' }).click();
  await settled();
  const d7 = await dna();
  ok('teeth & eyelashes: the section view; a lash set; none', section && d6.eyelashes.cards === 'lashes-03' && d7.eyelashes.cards === 'none', { section, picked: d6.eyelashes.cards, then: d7.eyelashes.cards });
  await page.locator('.chm-seg button', { hasText: '01' }).click();
  await settled();
  await page.evaluate(() => window.__human.editor.stage.lookFrom('z+'));
  await tool('Sculpt');
  await page.waitForTimeout(600);
  await shot('head-after');

  report.errors = errors;
  ok('no errors on the page', errors.length === 0, { errors: errors.slice(0, 5) });
  writeFileSync(`${out}/head-shots.json`, `${JSON.stringify(report, null, 2)}\n`);
  if (Object.values(report.checks).some((c) => !c.pass)) process.exitCode = 1;
} finally {
  await browser.close();
  await server?.close();
}
