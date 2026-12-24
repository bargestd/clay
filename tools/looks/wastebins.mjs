// The waste bins (Quality.wasteBins, src/render/wasteBins.ts, placed by wasm/accra-gen bins.rs): at each site, straight
// down from 25, 60 and 150 m and an oblique from 30 m over the place; then the bins the props hold round it (type 41 a
// bin: variant bits 0-2 its model, 0 the wheelie (the one plastic bin since 15 Dec), 2 the drum; 42 a skip; 43 a heap),
// one of each kind nearest the place, each shot: four round it at eye level (2.5 m off, a skip 6 m), two low
// (from 3 m, a skip 6 m, at the camera's 1.7 m floor, aimed at its foot), from 12 and 30 m (the middle level), from 80 and 150 m (the far), straight down
// from 25 m. Into docs/screens/looks/wastebins/<tag>/ (git-ignored). Prints the counts by kind within 300 m and how far
// each record's foot is from the ground's height there (a bin floats or sinks by that, at most).
// The site `placed`: the asset library's own props (src/render/gameProps.ts) placed through the placed assets' drawer by
// Nima's skip, five wheelies each its own colour, a drum, a skip, a heap and the three AC units, all facing the camera:
// the row from 9, 25 and 90 m, the prints close up on a wheelie's front and both of the skip's sides, the ACs close, then
// the red wheelie painted purple (no rebuild of the rest) and shot again, and the editor's pick tried on it.
//   node tools/looks/wastebins.mjs [--base=http://127.0.0.1:5371/] [--q=high] [--tag=b1] [--sites=nima,madina,osu,makola]
//     [--size=1600x900] [--qset=] [--views=place,near,low,mid,far,down]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5371/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const KINDS = opt('views', 'place,near,low,mid,far,down').split(',');
const SITES = {
  nima: { x: 3020, y: -1600 },
  madina: { x: 5212, y: 8164 },
  osu: { x: 4520, y: -6150 },
  // (Makola market: its skips)
  makola: { x: 1452, y: -7145 },
};
const sites = opt('sites', 'nima,madina,osu,makola').split(',');
const outDir = join(ROOT, 'docs/screens/looks/wastebins', opt('tag', 'b1'));
await mkdir(outDir, { recursive: true });
const NAMES = { 0: 'wheelie', 2: 'drum', 42: 'skip', 43: 'heap' };
// (Nima's city skip, from the first look: open ground and a road round it)
const ROW = { x: 2876.4, y: -1360.8, head: -1.0123 };

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/waste|bins|error/i.test(m.text())) console.log('  console:', m.text().slice(0, 300)); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'high')}&qset=${qset}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    window.__T = await import(url);
    await Promise.race([new Promise((res) => { const P = window.__T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    // (the free camera keeps its eye 1.7 m over the ground at least, src/camera/freecam.ts EYE: aim from where it is)
    const ez = Math.max(g + 1.72, v.z);
    A.look(v.x, v.y, ez - g, (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - ez, dist) * 180) / Math.PI);
  }, v);
  const shoot = async (name) => {
    // (the dev server reloads the page when a file under it changes: wait for the game again)
    if (!(await page.evaluate(() => !!window.__accra?.idle))) { console.log('  (the page reloaded: waiting)'); await waitForApp(page); }
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
    const s = await page.evaluate(() => { const b = window.__accra.wasteBins; return b ? `${b.shown.join('/')} (${b.draws} draws)` : '-'; });
    await page.screenshot({ path: join(outDir, `${name}.jpg`), type: 'jpeg', quality: 90 });
    console.log(`  ${name}: near/mid/far ${s}`);
  };
  const all = {};
  // a point `f` m ahead of the row's middle (along the skip's heading) and `r` m to its right
  const at = (f, r) => { const h = ROW.head; return { x: ROW.x + Math.sin(h) * (7 + f) + Math.cos(h) * r, y: ROW.y + Math.cos(h) * (7 + f) - Math.sin(h) * r }; };
  async function placedScene() {
    console.log('== placed');
    const P = (id, asset, r, extra = {}) => { const p = at(0, r); return { id, asset, x: p.x, y: p.y, dz: 0, turn: -ROW.head, scale: [1, 1, 1], ...extra }; };
    const list = [
      P('w-red', 'accra/waste/wheelie', -7, { colour: '#c62828' }), P('w-blue', 'accra/waste/wheelie', -6, { colour: '#1e5aa8' }),
      P('w-yellow', 'accra/waste/wheelie', -5, { colour: '#f2b705' }), P('w-green', 'accra/waste/wheelie', -4),
      P('w-black', 'accra/waste/wheelie', -3, { colour: '#202022' }), P('drum', 'accra/waste/drum', -2, { colour: '#2e7d32' }),
      P('skip', 'accra/waste/skip', 1, { colour: '#1f5e8c' }), P('heap', 'accra/waste/heap', 5),
      P('ac-split', 'accra/ac/split', 7.5), P('ac-wall', 'accra/ac/wall', 8.8, { dz: 1.2 }), P('ac-com', 'accra/ac/commercial', 10.5),
    ];
    const set = (l) => page.evaluate(async (l) => { const d = await window.__accra.assets(); await d.set(l); }, l);
    await set(list);
    await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -89), [ROW.x, ROW.y]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(3000);
    console.log('  renderers:', JSON.stringify(await page.evaluate(() => ({ bins: window.__accra.wasteBins?.total, ac: window.__accra.acUnits?.shown }))));
    const g = (p) => page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [p.x, p.y]);
    const mid = at(0, 1.75), gz = await g(mid);
    const shots = [];
    const from = (name, f, r, h, tf, tr, th) => { const e = at(f, r), t = at(tf, tr); shots.push({ name, v: { x: e.x, y: e.y, z: gz + h, tx: t.x, ty: t.y, tz: gz + th } }); };
    from('row9', 9, 1.75, 2.2, 0, 1.75, 0.6);
    from('row25', 25, 1.75, 6, 0, 1.75, 0.5);
    from('row90', 90, 1.75, 25, 0, 1.75, 0.5);
    // (the eye no lower than 1.7 m: the free camera's floor)
    from('wheelie-print', 2.6, -7, 1.72, 0, -7, 0.7);
    from('wheelies', 5, -5, 1.9, 0, -5, 0.5);
    from('skip-print', 6.5, 1, 1.8, 0, 1, 0.8);
    from('skip-back', -6.5, 1, 1.8, 0, 1, 0.8);
    from('ac-close', 3.5, 8.9, 1.8, 0, 8.9, 0.5);
    from('row-oblique', 6, -9, 3, 0, 1.75, 0.4);
    for (const { name, v } of shots) { all[`placed-${name}`] = v; await look(v); await shoot(`placed-${name}`); }
    // the pick, as the editor's click does it: a ray from the wheelie-print spot at the red wheelie's middle
    const e = at(2.6, -7), t = at(0, -7);
    console.log('  pick:', JSON.stringify(await page.evaluate(async ([e, t, gz]) => {
      const T = window.__T, d = await window.__accra.assets();
      const o = new T.Vector3(e.x, gz + 1.72, -e.y), dir = new T.Vector3(t.x - e.x, -1.0, -(t.y - e.y)).normalize();
      return d.placementAt(new T.Ray(o, dir));
    }, [e, t, gz])));
    // painted purple: only the bins' records change
    list[0].colour = '#7b1fa2';
    await set(list);
    await look(shots[3].v);
    await shoot('placed-wheelie-print-purple');
    await set([]);
  }
  for (const site of sites) {
    if (site === 'placed') { await placedScene(); continue; }
    const S = SITES[site];
    console.log(`== ${site} (${S.x}, ${S.y})`);
    await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -89), [S.x, S.y]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(4000);
    const recs = await page.evaluate(([ax, ay]) => {
      const A = window.__accra, P = A.poles?.props;
      if (!P) return null;
      const out = [];
      for (const r of P.chunks.values()) for (let i = 0; i < r.length; i += 6) {
        if (r[i] < 41 || r[i] > 43) continue;
        const d = Math.hypot(r[i + 1] - ax, r[i + 2] - ay);
        if (d > 300) continue;
        const kind = r[i] === 41 ? (r[i + 5] | 0) & 7 : r[i];
        out.push({ x: r[i + 1], y: r[i + 2], z: r[i + 3], head: r[i + 4], kind, d, dz: r[i + 3] - A.groundAt(r[i + 1], r[i + 2]) });
      }
      return out;
    }, [S.x, S.y]);
    if (!recs) throw new Error('no props on the page');
    const by = {};
    for (const r of recs) by[NAMES[r.kind]] = (by[NAMES[r.kind]] ?? 0) + 1;
    const dz = recs.map((r) => r.dz).sort((a, b) => a - b);
    console.log(`  ${recs.length} within 300 m: ${JSON.stringify(by)}; foot - ground (m): min ${dz[0]?.toFixed(3)} median ${dz[dz.length >> 1]?.toFixed(3)} max ${dz.at(-1)?.toFixed(3)}`);
    console.log('  renderer:', JSON.stringify(await page.evaluate(() => { const b = window.__accra.wasteBins; return b ? { total: b.total, shown: b.shown, draws: b.draws } : null; })));
    if (KINDS.includes('place')) {
      for (const h of [25, 60, 150]) { await look({ down: true, x: S.x, y: S.y, z: (await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [S.x, S.y])) + h }); await shoot(`${site}-down${h}`); }
      await look({ x: S.x - 21, y: S.y - 21, z: 30 + (await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [S.x, S.y])), tx: S.x, ty: S.y, tz: 0 });
      await shoot(`${site}-oblique30`);
    }
    const pool = recs.sort((a, b) => a.d - b.d);
    for (const kind of [0, 2, 42, 43]) {
      const t = pool.find((u) => u.kind === kind);
      if (!t) { console.log(`  no ${NAMES[kind]} within 300 m`); continue; }
      const big = kind === 42 || kind === 43;
      console.log(`  ${NAMES[kind]} at ${t.x.toFixed(1)},${t.y.toFixed(1)}, foot ${t.z.toFixed(2)} m (${(t.dz * 100).toFixed(1)} cm from the ground), heading ${(t.head * 57.3).toFixed(0)}, ${t.d.toFixed(0)} m off`);
      const V = [], tz = t.z + (big ? 0.8 : 0.5);
      const ring = (id, r, z, n, a0 = t.head, at = tz) => { for (let k = 0; k < n; k++) { const a = a0 + (k / n) * Math.PI * 2; V.push({ id: `${id}${k}`, x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z, tx: t.x, ty: t.y, tz: at }); } };
      if (KINDS.includes('near')) ring('near', big ? 6 : 2.5, t.z + 1.7, 4);
      // (low: the eye at its floor, 1.7 m, aimed at the foot, to see where it meets the ground)
      if (KINDS.includes('low')) ring('low', big ? 6 : 3, t.z + 1.72, 2, t.head + 0.6, t.z + 0.05);
      if (KINDS.includes('mid')) { ring('mid12_', 12, t.z + 3, 1); ring('mid30_', 30, t.z + 8, 1); }
      if (KINDS.includes('far')) { ring('far80_', 80, t.z + 25, 1); ring('far150_', 150, t.z + 50, 1); }
      if (KINDS.includes('down')) V.push({ id: 'down25', down: true, x: t.x, y: t.y, z: t.z + 25 });
      for (const v of V) {
        const name = `${site}-${NAMES[kind].replace(' ', '')}-${v.id}`;
        all[name] = v;
        await look(v);
        await shoot(name);
      }
      await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    }
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
