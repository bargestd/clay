// Pictures of the drawn roads at fixed poses (the editor closed), each under variants of the saved roads' data merged in
// (world.json is not touched: the roads are handed to the renderer as they would be after the edit). For looking at
// src/roads/cityMesh.ts's work; files go to the scratch folder given.
//   node tools/editor/drawnroadshots.mjs --out=<dir> [--base=http://127.0.0.1:5197/] [--q=high] [--qset=drawnLook:0]
//     [--pose=name:x,y,agl,heading,pitch ...] [--variant='name:{"look":{"material":"concreteOld"}}' ...] [--grid]
//     [--extra='[{"kind":"road","position":[x,0,-y],"data":{"primitive":"roundabout","radius":14}}]']
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const argv = process.argv.slice(2);
const one = (k, d) => (argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const many = (k) => argv.filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3));
const base = one('base', 'http://127.0.0.1:5197/'), preset = one('q', 'high'), qset = one('qset', ''), out = one('out', '');
if (!out) throw new Error('--out=<dir> is needed');
mkdirSync(out, { recursive: true });
const poses = many('pose').map((p) => { const [n, v] = p.split(':'); return [n, v.split(',').map(Number)]; });
if (!poses.length) poses.push(['top', [-197, -8677, 22, 0, -89]], ['kerb', [-191.2, -8702, 1.6, -12, -14]], ['oblique', [-210, -8700, 9, 30, -32]]);
// --grid: the profiler's street grid (tools/editor/drawnroadprof.mjs) beside the saved roads
const grid = argv.includes('--grid');
const variants = many('variant').map((v) => { const i = v.indexOf(':'); return [v.slice(0, i), JSON.parse(v.slice(i + 1))]; });
if (!variants.length) variants.push(['as-saved', {}]);
/** a deep merge of b into a (arrays replaced) */
const merge = (a, b) => {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b;
  const o = { ...(a && typeof a === 'object' ? a : {}) };
  for (const [k, v] of Object.entries(b)) o[k] = merge(o[k], v);
  return o;
};

const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text()); });
  await page.goto(`${base}?q=${preset}${qset ? `&qset=${qset}` : ''}`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  const saved = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.roads ?? []);
  // (more roads, roundabouts or car parks: entity fields not given are filled in)
  for (const [i, e] of JSON.parse(one('extra', '[]')).entries()) {
    saved.push({ id: `extra_${i}`, name: `extra ${i}`, kind: 'road', parentId: null, visible: true, locked: false, rotation: [0, 0, 0], scale: [1, 1, 1], ...e });
  }
  if (grid) {
    const at = [-2400, -7600];
    const road = (id, x0, y0, x1, y1) => {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      saved.push({ id, name: id, kind: 'road', parentId: null, visible: true, locked: false, position: [cx, 0, -cy], rotation: [0, 0, 0], scale: [1, 1, 1],
        data: { primitive: 'road', oneWay: false, closed: false, class: 'residential', type: 'residential', lanes: 2, width: 6.8,
          points: [[x0 - cx, 0, -(y0 - cy)], [x1 - cx, 0, -(y1 - cy)]], furniture: { curbs: 'both', sidewalks: 'both', sidewalkWidth: 2.4, median: false } } });
    };
    for (let i = 0; i < 6; i++) road(`grid_n${i}`, at[0] + 80 * i, at[1], at[0] + 80 * i, at[1] + 400);
    road('grid_e0', at[0] - 20, at[1] + 120, at[0] + 420, at[1] + 120);
    road('grid_e1', at[0] - 20, at[1] + 300, at[0] + 420, at[1] + 300);
  }
  for (const [vn, patch] of variants) {
    const roads = saved.map((r) => ({ ...r, locked: r.locked ?? false, visible: r.visible ?? true, data: merge(r.data, patch) }));
    const info = await page.evaluate(async (list) => {
      const d = window.__accra.editor.host.drawnRoads;
      const done = new Promise((res) => { d.onBuilt = (r, ms) => res({ ms: Math.round(ms), tris: r.tris }); });
      d.set(list);
      return done;
    }, roads);
    for (const [pn, p] of poses) {
      await page.evaluate(async (q) => { window.__accra.look(...q); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(60000); await new Promise((r) => setTimeout(r, 2000)); }, p);
      const file = `${out}/${vn}-${pn}.png`;
      await page.screenshot({ path: file });
      console.log(file, `(worker ${info.ms} ms, ${info.tris} triangles)`);
    }
  }
} finally {
  await browser.close();
}
