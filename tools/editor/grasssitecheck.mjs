// A hand-built site's grass deleted in the editor (Kobina, 17 Dec 2026: bare earth, "apply on site rebuild"): the
// turf under a picked stretch, a point on it kept in blender/landmarks/edits/<id>.bare.json, the site built again on
// Save (POST /__sitegrass), its model's turf there gone; undone and saved: the point gone, the turf back. world.json
// is not written (Save stubbed); the site's model IS written by the rebuild: back it up first.
//   node tools/editor/grasssitecheck.mjs [--base=http://localhost:5173/] [--site=cut-underpass] [--out=<dir>]
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/', site = args.site ?? 'cut-underpass';
const out = args.out ?? 'docs/screens/grass-site';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const marker = async () => { try { return JSON.parse(await readFile(join(ROOT, `blender/landmarks/edits/${site}.bare.json`), 'utf8')); } catch { return null; } };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/__world', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, body: 'ok' }) : r.continue()));
  await page.route('**/__city', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, body: 'ok' }) : r.continue()));
  await page.route('**/__grass', (r) => r.fulfill({ status: 200, body: 'grassclear {"cells":0}' }));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  const shot = async (name) => { await page.waitForTimeout(800); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('  shot', name); };
  const look = async (x, y, up, hd, pitch) => { await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x, y, up, hd, pitch]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(3000); };
  const anchor = await page.evaluate(async (site) => (await import('/src/hero/landmarks.gen.ts')).LANDMARKS.find((l) => l.id === site).anchor, site);
  await look(anchor[0], anchor[1] - 150, 120, 0, -45);
  // the site's turf triangles (their count), and a stretch of it no saved grass area lies on
  const turf = (pick) => page.evaluate(async ([site, pick]) => {
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
    const { inside } = await import('/src/gen/place/geom.ts');
    const host = window.__accra.editor.host;
    const saved = (host.worldEdits.data.grassPatches ?? []).map((p) => p.orig).filter((o) => o && o.length > 2);
    let count = 0, best = null;
    host.scene.traverse((o) => {
      if (!o.isMesh || o.name !== `landmark_${site}`) return;
      const g = o.geometry, a = g.getAttribute('aCol').array, p = g.getAttribute('position').array, idx = g.index?.array, n = idx ? idx.length : p.length / 3;
      const e = o.matrixWorld.elements;
      for (let t = 0; t + 2 < n; t += 3) {
        const vs = [idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2];
        if (!vs.every((v) => { let f = a[v * 4 + 3]; if (f >= 128) f -= 128; return f === 13; })) continue;
        count++;
        if (!pick || best) continue;
        let x = 0, y = 0;
        for (const v of vs) { x += (e[0] * p[v * 3] + e[4] * p[v * 3 + 1] + e[8] * p[v * 3 + 2] + e[12]) / 3; y -= (e[2] * p[v * 3] + e[6] * p[v * 3 + 1] + e[10] * p[v * 3 + 2] + e[14]) / 3; }
        if (!saved.some((r) => inside(x, y, r))) best = [x, y];
      }
    });
    return { count, best };
  }, [site, pick]);
  const t0 = await turf(true);
  console.log('turf triangles', t0.count, 'a point', t0.best);
  if (!t0.best) throw new Error('no turf free of saved areas');
  const gid = await page.evaluate(async ([x, y]) => {
    const { turfRingAt } = await import('/src/editor/grassPatches.ts');
    const { moduleFor } = await import('/src/editor/accra.ts');
    const t = turfRingAt(x, y);
    if (!t) return '';
    const c = t.ring.reduce((a, [px, py]) => [a[0] + px / t.ring.length, a[1] + py / t.ring.length], [0, 0]);
    const id = `grass:m${Math.round(c[0])}_${Math.round(c[1])}`;
    moduleFor('grass').materialise({ entityId: id, kind: 'grass', subject: { grass: id, turf: t }, specificity: 0, distance: 0 });
    window.__accra.editor.store.getState().select([id]);
    return `${id} kind ${window.__accra.editor.store.getState().entities[id]?.data.kind}`;
  }, t0.best);
  console.log('grass row', gid);
  await look(t0.best[0], t0.best[1] - 60, 45, 0, -40);
  await shot('s-a-picked');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(2500);
  await shot('s-b-deleted');
  const save = async (what) => {
    await page.evaluate(() => window.__accra.editor.store.getState().setStatus(''));
    await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
    await page.waitForFunction(() => /built again/.test(window.__accra.editor.store.getState().status), null, { timeout: 300000, polling: 500 });
    console.log(what, '|', await page.evaluate(() => window.__accra.editor.store.getState().status));
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.__accra.idle(60000));
  };
  await save('saved');
  console.log('marker file', JSON.stringify(await marker()), 'turf triangles now', (await turf(false)).count);
  await shot('s-c-rebuilt');
  // the bare earth beside the terrain's ground: straight down from 25 and 60 m, an oblique from 30 m, at eye level
  const [px, py] = t0.best;
  for (const [name, v] of [['top25', [px, py, 25, 0, -89]], ['top60', [px, py, 60, 0, -89]], ['obl30', [px - 20, py - 20, 30, 45, -40]], ['eye', [px - 25, py + 10, 2, 110, -6]]]) {
    await look(...v); await page.waitForTimeout(2500); await shot('s-c-' + name);
  }
  await page.keyboard.press(`${MOD}+KeyZ`);
  await page.waitForTimeout(2500);
  await save('undone + saved');
  console.log('marker file', JSON.stringify(await marker()), 'turf triangles now', (await turf(false)).count);
  await shot('s-d-undone');
} finally {
  console.log('errors', errors.slice(0, 20));
  await browser.close();
}
