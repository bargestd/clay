// A drawn road's or a bridge's grass deleted in the editor (Kobina, 17 Dec 2026: "do bridges and drawn roads"): the
// setting that lays it made bare earth (a median: look.median 'earth'; a verge: sides[s].plants.ground 'earth'; a
// bridge's fill slope: its wall's side 'earth'), no grass record; undone and redone; Save stubbed (nothing written).
// The road or bridge is given grass first, in the page only (none has any in the saved data).
//   node tools/editor/grassroadcheck.mjs --what=median|verge|slope [--base=http://localhost:5173/] [--out=<dir>]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/', what = args.what ?? 'median';
const out = args.out ?? 'docs/screens/grass-road';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], posted = [];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const ROW = what === 'slope' ? 'brp:city-622231589' : 'road_mvjdek3w_0';
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/__world', (r) => (r.request().method() === 'POST' ? (posted.push(r.request().postData()), r.fulfill({ status: 200, body: 'ok' })) : r.continue()));
  await page.route('**/__city', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 200, body: 'ok' }) : r.continue()));
  await page.route('**/__grass', (r) => r.fulfill({ status: 200, body: 'grassclear {"cells":0}' }));
  await page.route('**/__sitegrass', (r) => r.fulfill({ status: 200, body: '{"ok":true}' }));
  await page.route('**/__bake', (r) => r.fulfill({ status: 200, body: '{}' }));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  const shot = async (name) => { await page.waitForTimeout(800); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('  shot', name); };
  const look = async (x, y, up, hd, pitch) => { await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x, y, up, hd, pitch]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(3000); };
  // its line, and grass given to it in the page
  const line = await page.evaluate(async ([row, what]) => {
    const s = window.__accra.editor.store.getState(), e = s.entities[row];
    if (!e) return null;
    let data = { ...e.data };
    if (what === 'slope') data.walls = (data.walls ?? []).map((w) => ({ ...w, left: 'grass', right: 'grass' }));
    else {
      data = { ...data, class: 'motorway', lanes: 4, furniture: { ...(data.furniture ?? {}), median: true } };
      if (what === 'verge') {
        const side = { on: { curb: true, footway: false, drain: false, plants: true }, plants: { ground: 'grass', w: 3 } };
        data.sides = { l: side, r: side };
      }
    }
    window.__accra.editor.store.setState({ entities: { ...s.entities, [row]: { ...e, data } } });
    if (what === 'slope') { const { recOf } = await import('/src/editor/modules/bridgePaths.tsx'); return recOf({ ...e, data }).nodes.map((n) => [n.x, n.y]); }
    return data.points.map((p) => [e.position[0] + p[0], -(e.position[2] + p[2])]);
  }, [ROW, what]);
  console.log('line', JSON.stringify(line));
  if (!line) throw new Error('no such row');
  const mid = line[Math.floor(line.length / 2) - (line.length % 2 ? 0 : 1)], mid2 = line[Math.floor(line.length / 2)];
  const cx = (mid[0] + mid2[0]) / 2, cy = (mid[1] + mid2[1]) / 2;
  await look(cx, cy - 60, 45, 0, -42);
  await page.waitForTimeout(6000);
  // a turf triangle by it: on the line for a median, the farthest out for a verge or a slope
  const pt = await page.evaluate(([line, what]) => {
    const host = window.__accra.editor.host;
    const dist = (x, y) => { let b = Infinity; for (let i = 0; i + 1 < line.length; i++) { const [ax, ay] = line[i], [bx, by] = line[i + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)); b = Math.min(b, Math.hypot(ax + t * dx - x, ay + t * dy - y)); } return b; };
    let best = null;
    host.scene.traverse((o) => {
      if (!o.isMesh || !(what === 'slope' ? o.name.startsWith('roads_br') : o.parent?.name === 'drawn_roads')) return;
      const g = o.geometry, a = g.getAttribute('aLayer'), p = g.getAttribute('position');
      if (!a || !p) return;
      const idx = g.index?.array, n = idx ? idx.length : p.count, e = o.matrixWorld.elements, P = p.array;
      for (let t = 0; t + 2 < n; t += 3) {
        const vs = [idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2];
        if (!vs.every((v) => a.array[v] === 11)) continue;
        let x = 0, y = 0;
        for (const v of vs) { x += (e[0] * P[v * 3] + e[4] * P[v * 3 + 1] + e[8] * P[v * 3 + 2] + e[12]) / 3; y -= (e[2] * P[v * 3] + e[6] * P[v * 3 + 1] + e[10] * P[v * 3 + 2] + e[14]) / 3; }
        const d = dist(x, y);
        if (d > 40) continue;
        const score = what === 'median' ? -d : d;
        if (!best || score > best.score) best = { x, y, d, score, mesh: o.name };
      }
    });
    return best;
  }, [line, what]);
  console.log('turf', JSON.stringify(pt));
  if (!pt) throw new Error('no turf by it');
  const gid = await page.evaluate(async ([x, y]) => {
    const { turfRingAt } = await import('/src/editor/grassPatches.ts');
    const { moduleFor } = await import('/src/editor/accra.ts');
    const t = turfRingAt(x, y);
    if (!t) return '';
    const c = t.ring.reduce((a, [px, py]) => [a[0] + px / t.ring.length, a[1] + py / t.ring.length], [0, 0]);
    const id = `grass:m${Math.round(c[0])}_${Math.round(c[1])}`;
    moduleFor('grass').materialise({ entityId: id, kind: 'grass', subject: { grass: id, turf: t }, specificity: 0, distance: 0 });
    window.__accra.editor.store.getState().select([id]);
    return id;
  }, [pt.x, pt.y]);
  console.log('grass row', gid);
  if (!gid) throw new Error('no grass traced');
  const st = () => page.evaluate(([row, id]) => {
    const e = window.__accra.editor.store.getState().entities[row], d = e.data;
    return JSON.stringify({ class: d.class ?? null, grassRow: !!window.__accra.editor.store.getState().entities[id], median: d.look?.median ?? null,
      sides: d.sides ? [d.sides.l?.plants?.ground ?? null, d.sides.r?.plants?.ground ?? null] : null, walls: (d.walls ?? []).map((w) => [w.left, w.right]) });
  }, [ROW, gid]);
  await shot(`${what}-a-picked`);
  console.log('picked ', await st());
  await (what === 'verge' ? look(pt.x - 6, pt.y - 6, 4, 30, -20) : look(pt.x, pt.y - 18, 14, 0, -38)); await page.waitForTimeout(3000); await shot(`${what}-a-close`); await look(cx, cy - 60, 45, 0, -42);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(5000);
  await page.evaluate(() => window.__accra.idle(60000));
  console.log('deleted', await st(), '|', await page.evaluate(() => window.__accra.editor.store.getState().status));
  await shot(`${what}-b-deleted`);
  const close = async (tag) => { await (what === 'verge' ? look(pt.x - 6, pt.y - 6, 4, 30, -20) : look(pt.x, pt.y - 18, 14, 0, -38)); await page.waitForTimeout(3000); await shot(`${what}-${tag}-close`); await look(cx, cy - 60, 45, 0, -42); };
  await close('b');
  await page.keyboard.press(`${MOD}+KeyZ`);
  await page.waitForTimeout(5000);
  console.log('undone ', await st());
  await shot(`${what}-c-undone`);
  await close('c');
  await page.keyboard.press(`${MOD}+Shift+KeyZ`);
  await page.waitForTimeout(5000);
  console.log('redone ', await st());
  await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
  await page.waitForTimeout(1500);
  const w = posted.length ? JSON.parse(posted.at(-1)) : null;
  const rec = what === 'slope' ? w?.bridges?.find((b) => `brp:${b.id}` === ROW) : w?.roads?.find((r) => r.id === ROW);
  console.log('saved:', JSON.stringify(what === 'slope' ? rec?.walls : { look: rec?.data?.look, sides: rec?.data?.sides }), 'grassPatches', (w?.grassPatches ?? []).length,
    'this id saved', (w?.grassPatches ?? []).some((p) => p.id === gid));
} finally {
  console.log('errors', errors.slice(0, 20));
  await browser.close();
}
