// The vehicles' bodies where they are cut: doors, bonnet and boot open and shut, close up, on playground/interiors.html.
//   node tools/npc/bodyshots.mjs --out=<folder> [--base=http://127.0.0.1:5421] [--cars=<name>,...] [--views=<name>,...] [--q=high] [--raw] [--parts=3]
//   --spots=<json>: {car: [[x, y, z, degrees round, degrees up]]}, each looked at from its own side (what insideleaks.py lists) in place of the views
//   --raw: the bodies as they are packed, without the mending   --parts: how many pages at once
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => process.argv.includes(`--${k}`);
const out = opt('out', ''), base = opt('base', 'http://127.0.0.1:5421'), [w, h] = opt('size', '900x640').split('x').map(Number);
if (!out) throw new Error('--out=<folder>');
mkdirSync(out, { recursive: true });
const { readFileSync } = await import('node:fs');
const all = JSON.parse(readFileSync('public/data/v1/npc/vehicles.json', 'utf8')).models.filter((m) => m?.panels && m.cabin).map((m) => m.name), cars = opt('cars', '') ? opt('cars', '').split(',') : all, only = opt('views', '').split(',').filter(Boolean), n = Math.min(cars.length, Number(opt('parts', '3')));
const browser = await launchGpuBrowser(), over = setTimeout(() => { console.log('TIMED OUT'); void browser.close(); setTimeout(() => process.exit(1), 2000); }, 1000 * Number(opt('limit', '110')));
/** the views, from where the car's own panels are (its frame: x ahead, y up, z to its right) */
const views = () => {
  const { rec, body } = window.__in.car, [, , , , belt, roof, half] = rec.cabin.box, L = (rec.len ?? 4.3) / 2, v = {}, r = (a, k) => [Math.min(...a.map((q) => q[k])), Math.max(...a.map((q) => q[k]))];
  const at = { 1: [], 3: [], 4: [] }; for (const i of body.idx) { const c = body.pm[i * 2], k = c > 31 && c < 128 ? (c >> 5) + 3 * (body.col[i * 4 + 3] & 1) : 0; if (at[k] && (k !== 1 || body.pos[i * 3 + 2] < 0)) at[k].push([body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]]); }
  window.__panels = Object.fromEntries(Object.entries(at).map(([k, a]) => [k, a.length]));
  const lid = (a) => a.length ? { at: a, w: a.reduce((m, q) => Math.max(m, Math.abs(q[2])), 0) } : null, d = at[1].length ? at[1] : null, b = lid(at[3]), t = lid(at[4]);
  if (d) {
    const [x0, x1] = r(d, 0), m = 0.5 * (x0 + x1);
    v.doorin = { from: [x0 - 0.75, belt + 0.25, -half - 1.25], to: [m + 0.25, belt - 0.25, -half - 0.35], fov: 58, o: { doors: [1, 0, 0, 0] } };
    v.dooredge = { from: [x0 - 1.0, belt - 0.05, -half - 1.75], to: [m + 0.1, belt - 0.2, -half - 0.55], fov: 34, o: { doors: [1, 0, 0, 0] } };
    v.doorway = { from: [m - 0.1, belt + 0.2, -half - 2.1], to: [m, belt - 0.25, -half], fov: 48, o: { doors: [1, 0, 1, 0] } };
    v.doorshut = { from: [x0 - 0.2, belt + 0.12, -half - 0.95], to: [x0 + 0.05, belt - 0.1, -half - 0.05], fov: 40, o: {} };
  }
  if (b) {
    const [x0, x1] = r(b.at, 0), [, y1] = r(b.at, 1), x = Math.min(x1, L), y = Math.min(y1, belt + 0.1);
    v.bonnet = { from: [x + 0.75, y + 0.75, -1.35], to: [0.5 * (x0 + x) + 0.1, y - 0.1, 0], fov: 52, o: { bonnet: 1 } };
    v.bonnetgap = { from: [x0 + 0.45, y + 0.5, -(b.w ?? 0.7) - 0.75], to: [0.5 * (x0 + x) - 0.1, y - 0.12, -(b.w ?? 0.7)], fov: 44, o: {} };
    v.bonnetlip = { from: [x + 0.55, y + 0.35, -(b.w ?? 0.7) - 0.35], to: [x - 0.35, y - 0.12, -(b.w ?? 0.7) + 0.15], fov: 44, o: { bonnet: 0.35 } };
  }
  if (t) {
    const [, y1] = r(t.at, 1), y = Math.min(y1, roof), w = t.w ?? 0.6, big = y > belt + 0.5;
    const leaf = body.panels?.[6] ?? rec.panels[6], doors = leaf && Math.abs(leaf[6]) > 0.7; // (doors at the back, on upright hinges: from further off, between the leaves)
    v.boot = doors ? { from: [-L - 3.1, belt + 0.45, -0.35], to: [-L + 0.4, belt - 0.25, 0], fov: 46, o: { boot: 1 } } : { from: [-L - (big ? 1.7 : 1.1), y + (big ? -0.2 : 0.65), -1.3], to: [-L + 0.35, y - (big ? 0.5 : 0.25), 0], fov: 52, o: { boot: 1 } };
    v.bootgap = { from: [-L - 0.75, y + 0.15, -w - 0.65], to: [-L + 0.25, y - 0.35, -w + 0.1], fov: 46, o: {} };
  }
  // (its face, straight on and from beside, and the badge near)
  const g = [L, (window.__badge ?? [Math.min(belt - 0.3, 0.95)])[0]], y = g[1]; let m = 0;
  for (const i of body.idx) { const a = body.pos; if (body.pm[i * 2] < 128 && Math.abs(a[i * 3 + 2]) < 0.06 && Math.abs(a[i * 3 + 1] - y) < 0.05) m = Math.max(m, a[i * 3]); } if (m) g[0] = m;
  v.nose = { from: [L + 2.1, y + 0.05, 0], to: [L - 0.4, y - 0.1, 0], fov: 46, o: {} };
  v.noseside = { from: [L + 1.3, y + 0.35, -1.1], to: [L - 0.1, y - 0.03, -0.05], fov: 38, o: {} };
  v.badge = { from: [g[0] + 0.5, y + 0.08, -0.16], to: [g[0], y, 0], fov: 34, o: {} };
  return v;
};
const spots = opt('spots', '') ? JSON.parse(readFileSync(opt('spots', ''), 'utf8')) : null;
const next = [...cars], badges = JSON.parse(readFileSync('src/npc/bodies.json', 'utf8'));
const one = async () => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 600)); });
  let first = true;
  for (let c = next.shift(); c; c = next.shift()) {
    try {
      if (first) { await page.goto(`${base}/playground/interiors.html?ui=0&hold=1&dpr=1&q=${opt('q', 'high')}&car=${c}${has('raw') ? '&raw=1' : ''}${has('light') ? '&light=1' : ''}`); await page.waitForFunction(() => window.__in, null, { timeout: 60000 }); await page.evaluate(() => window.__in.ready); await page.evaluate(async () => { for (let i = 0; i < 10; i++) { window.__in.draw(2); await new Promise((r) => setTimeout(r, 50)); } }); first = false; }
      else await page.evaluate((c) => window.__in.set({ car: c }), c);
      await page.evaluate((b) => { window.__badge = b; }, badges[c]?.badge);
      const list = spots ? Object.fromEntries((spots[c] ?? []).map(([x, y, z, az, el], k) => { const a = az * Math.PI / 180, e = el * Math.PI / 180, D = Number(opt('off', '1.5')); return [`spot${k}`, { from: [x + D * Math.cos(a) * Math.cos(e), y + D * Math.sin(e), z + D * Math.sin(a) * Math.cos(e)], to: [x, y, z], fov: 44, o: {} }]; })) : await page.evaluate(`(${views})()`);
      for (const [k, v] of Object.entries(list)) {
        if (only.length && !only.includes(k)) continue;
        await page.evaluate((v) => { const I = window.__in; I.open({ doors: [0, 0, 0, 0], boot: 0, bonnet: 0, ...v.o }); I.look(v.from, v.to, v.fov); I.draw(3); }, v);
        await page.locator('#pg-view').screenshot({ path: `${out}/${c.replace('lp-', '')}-${k}.jpg`, type: 'jpeg', quality: 90 });
      }
      console.log(c, 'GL', await page.evaluate(() => window.__in.info.glError));
    } catch (e) { console.log(c, 'FAILED', e.message.slice(0, 300)); }
  }
  await page.close();
};
await Promise.all(Array.from({ length: n }, one));
clearTimeout(over); await browser.close();
