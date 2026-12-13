// node tools/human/expr_ui.mjs [--base=<url>]
// Phase 6's editor check of Expression mode, on the Adam window's own page (apps/sandbox/human.html), with
// Playwright's mouse and keys as a person's would be. The weights checked are the shader's own (the stage's uniform):
// - the Expression tool: its tab shows, the face is framed, the shapes are carried onto the character;
// - Presets: Happy gives the smile and squint, and their corrective at the pair's product; intensity scales it;
// - a child of 6: every expressive weight held to the age's cap, the blink free;
// - ARKit: a slider's layer adds over the preset; Visemes: aa opens the jaw;
// - idle life (I): blinks (both lids to 1 and back), breathing, small looks, over 12 s;
// - the transport: Cycle walks the presets; Talk moves the jaw;
// - the shots: docs/adam/phase-6/expr-ui-*.png, and expr-ui.json.
// Nothing is saved. With no --base the sandbox's dev server is started here (Vite from Clay's node_modules,
// Adam's config).
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4297, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4297/';
}
const out = here('docs/adam/phase-6');
mkdirSync(out, { recursive: true });
const report = { checks: {} };
const ok = (name, pass, detail) => { report.checks[name] = { pass, ...detail }; console.log(`${pass ? '✓' : '✗'} ${name} ${JSON.stringify(detail)}`); };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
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
  await page.waitForTimeout(600);
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${out}/${name}.png` }); console.log(`docs/adam/phase-6/${name}.png`); };
  const settled = () => page.waitForFunction(() => { const s = window.__human.useHuman.getState(); return s.baked === s.dna; }, null, { timeout: 20000 });
  /** the shader's weights, by name */
  const weights = () => page.evaluate(() => {
    const ed = window.__human.editor, u = ed.stage.expr.uExprW.value;
    return Object.fromEntries(ed.exprShapes().map((n, i) => [n, u[i]]));
  });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  // ---- the tool
  await page.locator('.mdl-toolbox button[aria-label="Expression"]').click();
  await page.waitForFunction(() => window.__human.editor.stage.exprInfo.entries > 0, null, { timeout: 20000 });
  const tab = await page.locator('section.dock-group[aria-label="Expression"]').count();
  const info = await page.evaluate(() => ({ ...window.__human.editor.stage.exprInfo, ms: window.__human.useHuman.getState().exprMs, mode: window.__human.useHuman.getState().mode }));
  ok('the tool: its tab shows and the shapes are carried', tab === 1 && info.mode === 'expr' && info.entries > 100000, info);
  await shot('expr-ui-open');

  // ---- Presets: Happy
  await page.locator('.chm-expr-btn', { hasText: 'Happy' }).click();
  await frame();
  let w = await weights();
  ok('presets: happy smiles, with its corrective', near(w.mouthSmileLeft, 0.9) && near(w.cheekSquintLeft, 0.6) && near(w.mouthSmileLeft__cheekSquintLeft, 0.54),
    { smile: w.mouthSmileLeft, squint: w.cheekSquintLeft, corrective: w.mouthSmileLeft__cheekSquintLeft });
  await shot('expr-ui-happy');
  await page.evaluate(() => window.__human.useExpr.setState({ intensity: 0.5 }));
  await frame();
  w = await weights();
  ok('presets: intensity scales it', near(w.mouthSmileLeft, 0.45) && near(w.mouthSmileLeft__cheekSquintLeft, 0.135), { smile: w.mouthSmileLeft, corrective: w.mouthSmileLeft__cheekSquintLeft });
  await page.evaluate(() => window.__human.useExpr.setState({ intensity: 1 }));

  // ---- a child of 6: held to the cap, the blink free
  const dna0 = await page.evaluate(() => window.__human.useHuman.getState().dna);
  await page.evaluate((d) => window.__human.editor.preview({ ...d, body: { ...d.body, age: 6 } }), dna0);
  await settled();
  await page.evaluate(() => window.__human.useExpr.setState({ arkit: { eyeBlinkLeft: 1 } }));
  await frame();
  w = await weights();
  ok('a child of 6: held to 85%, the blink free', near(w.mouthSmileLeft, 0.85) && near(w.cheekSquintLeft, 0.6) && near(w.eyeBlinkLeft, 1), { smile: w.mouthSmileLeft, squint: w.cheekSquintLeft, blink: w.eyeBlinkLeft });
  await shot('expr-ui-child');
  await page.evaluate((d) => window.__human.editor.preview(d), dna0);
  await settled();
  await page.evaluate(() => window.__human.useExpr.setState({ arkit: {}, preset: null }));

  // ---- ARKit: the Jaw section's jawOpen, dragged
  await page.locator('[role="tab"]', { hasText: 'ARKit' }).click();
  await page.waitForTimeout(300);
  await page.locator('section[aria-label="Expression"] .section-title', { hasText: /Jaw/ }).first().click();
  await page.waitForTimeout(300);
  const field = page.locator('section[aria-label="Expression"] .chm-param', { hasText: 'Open' }).first();
  const fb = await field.boundingBox();
  if (fb) {
    await page.mouse.move(fb.x + fb.width * 0.35, fb.y + fb.height / 2);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) { await page.mouse.move(fb.x + fb.width * 0.35 + k * 12, fb.y + fb.height / 2); await page.waitForTimeout(20); }
    await page.mouse.up();
  }
  await frame();
  w = await weights();
  const layer = await page.evaluate(() => window.__human.useExpr.getState().arkit);
  ok('ARKit: a slider dragged opens the jaw', (layer.jawOpen ?? 0) > 0.05 && near(w.jawOpen, layer.jawOpen), { jawOpen: w.jawOpen, layer });
  await shot('expr-ui-arkit');
  await page.evaluate(() => window.__human.useExpr.setState({ arkit: {} }));

  // ---- Visemes: aa
  await page.locator('[role="tab"]', { hasText: 'Visemes' }).click();
  await page.waitForTimeout(300);
  await page.locator('.chm-visemes .chm-expr-btn', { hasText: /^aa$/ }).click();
  await frame();
  w = await weights();
  ok('visemes: aa opens the jaw', near(w.jawOpen, 0.55), { jawOpen: w.jawOpen, lowerDown: w.mouthLowerDownLeft });
  await shot('expr-ui-viseme');
  await page.evaluate(() => window.__human.useExpr.setState({ viseme: null }));

  // ---- idle life: I, then 12 s sampled
  await page.mouse.move(700, 40);
  await page.keyboard.press('i');
  const samples = await page.evaluate(() => new Promise((resolve) => {
    const ed = window.__human.editor, names = ed.exprShapes(), at = (n) => names.indexOf(n);
    const [bl, br, breathe, look] = [at('eyeBlinkLeft'), at('eyeBlinkRight'), at('breathe'), names.filter((n) => n.startsWith('eyeLook')).map(at)];
    const s = [], t0 = performance.now();
    const f = () => {
      const u = ed.stage.expr.uExprW.value;
      s.push([performance.now() - t0, u[bl], u[br], u[breathe], Math.max(...look.map((i) => u[i]))]);
      if (performance.now() - t0 < 12000) requestAnimationFrame(f); else resolve(s);
    };
    requestAnimationFrame(f);
  }));
  let blinks = 0, up = false;
  for (const [, l] of samples) { if (!up && l > 0.95) { blinks++; up = true; } if (up && l < 0.05) up = false; }
  const both = samples.every(([, l, r]) => near(l, r, 1e-6));
  const br = samples.map((x) => x[3]), lk = samples.map((x) => x[4]);
  const idle = { frames: samples.length, blinks, bothLids: both, breathe: [Math.min(...br), Math.max(...br)].map((x) => +x.toFixed(3)), lookMax: +Math.max(...lk).toFixed(3) };
  ok('idle life: blinks, breathing, small looks', blinks >= 1 && blinks <= 4 && both && idle.breathe[1] - idle.breathe[0] > 0.5 && idle.lookMax > 0 && idle.lookMax < 0.1, idle);
  await page.keyboard.press('i');

  // ---- the transport: Cycle, then Talk
  await page.locator('.chm-transport button', { hasText: 'Cycle' }).click();
  const seen = new Set();
  for (let k = 0; k < 14; k++) { await page.waitForTimeout(400); seen.add(await page.evaluate(() => window.__human.useExpr.getState().clipNow)); }
  ok('transport: Cycle walks the presets', seen.size >= 3, { seen: [...seen] });
  await shot('expr-ui-cycle');
  await page.locator('.chm-transport button', { hasText: 'Talk' }).click();
  const jaws = [];
  for (let k = 0; k < 20; k++) { await page.waitForTimeout(60); jaws.push((await weights()).jawOpen); }
  ok('transport: Talk moves the jaw', Math.max(...jaws) - Math.min(...jaws) > 0.2, { jaw: [Math.min(...jaws), Math.max(...jaws)].map((x) => +x.toFixed(3)) });
  await page.locator('.chm-transport button', { hasText: 'Talk' }).click();

  report.errors = errors;
  ok('no errors on the page', !errors.length, { errors: errors.slice(0, 5) });
  writeFileSync(`${out}/expr-ui.json`, `${JSON.stringify(report, null, 2)}\n`);
  const failed = Object.entries(report.checks).filter(([, c]) => !c.pass);
  console.log(`${Object.keys(report.checks).length - failed.length}/${Object.keys(report.checks).length} checks pass`);
  if (failed.length) process.exitCode = 1;
} finally {
  await browser.close();
  await server?.close();
}
