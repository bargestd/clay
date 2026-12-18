// A median's grass deleted in the editor (Kobina, 17 Dec 2026: "go with the tiny marker for medians"): the city's
// median island under it laid in laterite (world.json blocks[k].surfaces.edits[j] = { mat: 6 }), no grass record;
// undone and redone; Save stubbed (nothing written). Shots into the scratch folder given by --out.
//   node tools/editor/grassmediancheck.mjs [--base=http://localhost:5173/] [--out=<dir>] [--at=x,y]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/';
const out = args.out ?? 'docs/screens/grass-median';
await mkdir(out, { recursive: true });
const [ax, ay] = (args.at ?? '4773,2427').split(',').map(Number);
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], posted = [];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/__world', (r) => (r.request().method() === 'POST' ? (posted.push(r.request().postData()), r.fulfill({ status: 200, body: 'ok' })) : r.continue()));
  await page.route('**/__city', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, body: 'ok' }) : r.continue()));
  await page.route('**/__grass', (r) => r.fulfill({ status: 200, body: 'grassclear {"cells":0}' }));
  await page.route('**/__bake', (r) => r.fulfill({ status: 200, body: '{}' }));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  const shot = async (name) => { await page.waitForTimeout(800); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('  shot', name); };
  const look = async (x, y, up, hd, pitch) => { await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x, y, up, hd, pitch]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(2500); };
  await look(ax, ay - 70, 60, 0, -45);
  // a planted city median near (ax, ay) that no saved grass area lies on, and a point on it
  const m = await page.evaluate(async ([ax, ay]) => {
    const host = window.__accra.editor.host, f = host.frame;
    const { blockRoadBits } = await import('/src/editor/blockData.ts');
    const { surfDataRings } = await import('/src/editor/modules/surfaces.tsx');
    const { inside } = await import('/src/gen/place/geom.ts');
    const saved = (host.worldEdits.data.grassPatches ?? []).map((p) => p.orig);
    const ci = Math.floor((ax - f.detail[0]) / f.chunk), cj = Math.floor((ay - f.detail[1]) / f.chunk);
    let best = null;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const key = `${ci + di},${cj + dj}`, b = await blockRoadBits(key);
      if (!b) continue;
      for (let j = 0; j < b.sn; j++) {
        if (b.sKind[j] !== 4 || b.sMat[j] !== 11 || host.worldEdits.data.blocks[key]?.surfaces?.edits?.[j]) continue;
        const r = surfDataRings(key, j)[0];
        // a point inside it: the middle of its longest diagonal that falls inside
        let pt = null;
        for (let a = 0; a < r.length && !pt; a++) for (let c = a + 2; c < r.length; c++) {
          const p = [(r[a][0] + r[c][0]) / 2, (r[a][1] + r[c][1]) / 2];
          if (inside(p[0], p[1], r)) { pt = p; break; }
        }
        if (!pt || saved.some((o) => o && o.length > 2 && inside(pt[0], pt[1], o))) continue;
        const d = Math.hypot(pt[0] - ax, pt[1] - ay);
        if (!best || d < best.d) best = { key, j, pt, d };
      }
    }
    return best;
  }, [ax, ay]);
  console.log('median', m);
  if (!m) throw new Error('no planted city median near');
  await look(m.pt[0], m.pt[1] - 45, 35, 0, -40);
  await shot('m-a-before');
  let gidv = "";
  // its grass picked as a click picks it
  gidv = await page.evaluate(async ([x, y]) => {
    const { turfRingAt } = await import('/src/editor/grassPatches.ts');
    const { moduleFor } = await import('/src/editor/accra.ts');
    const t = turfRingAt(x, y);
    if (!t) return '';
    const c = t.ring.reduce((a, [px, py]) => [a[0] + px / t.ring.length, a[1] + py / t.ring.length], [0, 0]);
    const id = `grass:m${Math.round(c[0])}_${Math.round(c[1])}`;
    moduleFor('grass').materialise({ entityId: id, kind: 'grass', subject: { grass: id, turf: t }, specificity: 0, distance: 0 });
    window.__accra.editor.store.getState().select([id]);
    return id;
  }, m.pt);
  console.log('grass row', gidv);
  if (!gidv) throw new Error('no road grass traced there');
  const st = () => page.evaluate(([key, j, id]) => {
    const h = window.__accra.editor.host, s = window.__accra.editor.store.getState();
    return JSON.stringify({ grassRow: !!s.entities[id], surfRow: s.entities[`surf:${key}:${j}`]?.data.mat ?? null, edit: h.worldEdits.data.blocks[key]?.surfaces?.edits?.[j] ?? null,
      grassPatches: (h.worldEdits.data.grassPatches ?? []).length });
  }, [m.key, m.j, gidv]);
  console.log('picked ', await st());
  await shot('m-b-picked');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.__accra.idle(60000));
  console.log('deleted', await st());
  await shot('m-c-deleted');
  await page.keyboard.press(`${MOD}+KeyZ`);
  await page.waitForTimeout(4000);
  console.log('undone ', await st());
  await shot('m-d-undone');
  await page.keyboard.press(`${MOD}+Shift+KeyZ`);
  await page.waitForTimeout(4000);
  console.log('redone ', await st());
  await shot('m-e-redone');
  await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
  const w = JSON.parse(posted.at(-1));
  console.log('saved: edit', JSON.stringify(w.blocks[m.key]?.surfaces?.edits?.[m.j] ?? null), 'grassPatches', (w.grassPatches ?? []).length,
    'this id saved', (w.grassPatches ?? []).some((p) => p.id === gidv));
} finally {
  console.log('errors', errors.slice(0, 20));
  await browser.close();
}
