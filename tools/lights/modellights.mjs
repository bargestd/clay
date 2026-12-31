// A model's own lights in the model editor, on the real GPU against a dev server: a landmark opened in the studio and in the game, a light put on its
// face with a click, coloured, duplicated, undone, saved (only lights: no file is written), and carried by the landmark in the game.
//   node tools/lights/modellights.mjs <outdir> [--base=http://localhost:5411] [--id=accra-temple] [--q=high]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const q = opt.q ?? 'high', base = opt.base ?? 'http://localhost:5411', id = opt.id ?? 'accra-temple';
mkdirSync(out, { recursive: true });
let fail = 0;
const wrote = [], check = (ok, what, got) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || got === undefined ? '' : ` ${JSON.stringify(got).slice(0, 500)}`}`); if (!ok) fail++; };
const t0 = Date.now(), browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 }), wait = (ms) => page.waitForTimeout(ms);
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => { if (['GET', 'HEAD'].includes(r.request().method())) return r.continue(); wrote.push(r.request().url()); return r.abort(); });
  page.on('pageerror', (e) => { console.error('  page error:', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' ')); fail++; });
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|WebSocket/.test(m.text())) { console.error('  console error:', m.text().slice(0, 500)); fail++; } });
  await page.goto(`${base}/index.html?q=${q}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 250 });
  const at = await page.evaluate(async (id) => { const { LANDMARKS } = await import('/src/hero/landmarks.gen.ts'), l = LANDMARKS.find((x) => x.id === id); __accra.look(l.anchor[0], l.anchor[1] - 60, 14, 0, -12); __accra.setNight(true); await __accra.idle(40000); await __accra.editor.setOpen(true); return l.anchor; }, id);
  await wait(1500);
  const shot = (n) => page.screenshot({ path: join(out, `model-${n}.jpg`), type: 'jpeg', quality: 90 });
  const S = () => page.evaluate(() => { const s = __modelEditor.useModel.getState(); return { loading: s.loading, status: s.status, lights: s.doc?.meta?.lights ?? [], past: s.past.length, dirty: s.doc !== s.saved }; });
  for (const where of ['window', 'world']) {
    await page.evaluate(([id, w]) => __modelEditor.openModel(id, w), [id, where]);
    await page.waitForFunction((w) => { const s = __modelEditor.useModel.getState(); return (s.doc && s.open.where === w) || /could not/.test(s.loading ?? ''); }, where, { timeout: 40000 });
    await wait(2500);
    const n0 = where === 'world' ? 1 : 0, w = where === 'window' ? 'studio' : 'in the game';
    const tab = page.getByRole('tab', { name: 'Lights' }).or(page.locator('[title="Lights"], [aria-label="Lights"]')).last();
    // (left open last time: it is open now)
    if (!(await page.getByRole('button', { name: 'Place it on the model' }).isVisible())) await tab.click({ timeout: 4000 }).catch((e) => check(false, `${w}: the Lights tab`, e.message.slice(0, 200)));
    await wait(500);
    await page.getByRole('button', { name: 'Place it on the model' }).click({ timeout: 4000 }).catch((e) => check(false, `${w}: the place button`, e.message.slice(0, 200)));
    let s, spot = null;
    for (const [x, y] of where === 'world' ? [[700, 545], [860, 560], [760, 555]] : [[760, 520], [720, 460], [800, 600], [640, 520], [900, 520], [760, 400], [760, 680], [560, 600], [980, 620]]) {
      await page.mouse.move(x, y); await page.mouse.click(x, y); await wait(400); s = await S();
      if (s.lights.length > n0 && s.past) { spot = [x, y]; break; }
    }
    check(!!spot, `${w}: a click on the model puts a light there ${spot} at ${s.lights.at(-1)?.at_m}`, s);
    if (!spot) { await shot(`${where}-failed`); continue; }
    await wait(500);
    if (where === 'world') await page.evaluate(() => __accra.setNight(true));
    await wait(700); s = await S();
    check(!!s.lights.at(-1).fixed, `${w}: it knows the face it is on`, s.lights.at(-1));
    check(await page.evaluate(() => document.querySelectorAll('.li-over [data-light]').length) > 0, `${w}: its badge`);
    await shot(where);
    await page.getByRole('button', { name: 'Duplicate' }).last().click({ timeout: 4000 }); await wait(400);
    check((await S()).lights.length === n0 + 2, `${w}: duplicated`);
    await page.evaluate(() => __modelEditor.useModel.getState().undo()); await wait(300);
    check((await S()).lights.length === n0 + 1, `${w}: undone`, await S());
    await page.evaluate(() => __modelEditor.saveModel()); await wait(800);
    s = await S();
    check(!s.dirty && /every copy/.test(s.status) && !wrote.some((u) => /__model/.test(u)), `${w}: ${s.status}`, [s, wrote]);
    const g = await page.evaluate((id) => __accra.lights.list().filter((l) => l.id.includes(id)).map((l) => [l.id, l.at_m]), id);
    check(where === 'window' ? g.length === 1 && Math.hypot(g[0][1][0] - at[0], g[0][1][1] - at[1]) < 80 : g.length === 0, `${w}: its copy's give way to the editor's while it is in hand: ${JSON.stringify(g)}`, g);
    await page.evaluate(() => __modelEditor.closeModel()); await wait(800);
  }
  const l = await page.evaluate((id) => __accra.lights.list().filter((l) => l.id.includes(id)).map((l) => l.at_m), id);
  check(l.length === 2, 'both on it after the editor is closed', l);
  await shot('after');
} catch (e) { console.error(e); fail++; } finally { await browser.close(); }
console.log(fail ? `${fail} wrong` : 'all ok', `${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(fail ? 1 : 0);
