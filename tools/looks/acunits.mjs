// The air conditioners' outdoor units (Quality.acUnits, src/render/acUnits.ts): finds the units the props hold round a
// place, picks some of each kind (on a wall, a row of split units on a roof, the commercial condenser on a roof), and
// shoots each: four round it 2.5 m off at its height (his model, the fans), from below (a wall unit, 2 m under it), from
// 12 and 30 m (the middle level), from 80 and 150 m (the far box), straight down from 25, 60 and 150 m, into
// docs/screens/looks/acunits/<tag>/ (git-ignored). Two shots 0.15 s apart from the first near view: the fans turn.
//   node tools/looks/acunits.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=a1] [--at=8061,2652] [--n=3]
//     [--views=near,below,mid,far,down,spin,fan] [--size=1600x900] [--qset=] [--time=]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '8061,2652').split(',').map(Number);
const N = Number(opt('n', 3));
const KINDS = opt('views', 'near,below,mid,far,down,spin').split(',');
const outDir = join(ROOT, 'docs/screens/looks/acunits', opt('tag', 'a1'));
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/ac units|acunits|error/i.test(m.text())) console.log('  console:', m.text().slice(0, 300)); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}${opt('time', '') ? `&time=${opt('time', '')}` : ''}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(4000);
  // the units held round the place (type 27 on a wall, its record at its middle; 22 on a roof, at its foot)
  const units = await page.evaluate(([ax, ay]) => {
    const P = window.__accra.poles?.props;
    if (!P) return null;
    const out = [];
    for (const r of P.chunks.values()) for (let i = 0; i < r.length; i += 6) {
      if (r[i] !== 27 && r[i] !== 22) continue;
      const d = Math.hypot(r[i + 1] - ax, r[i + 2] - ay);
      const kind = r[i] === 27 ? 0 : (r[i + 5] | 0) === 1 ? 2 : 1;
      if (d < 300) out.push({ x: r[i + 1], y: r[i + 2], z: r[i] === 27 ? r[i + 3] : r[i + 3] + 0.3, head: r[i + 4], kind, d });
    }
    return out;
  }, [AX, AY]);
  if (!units) throw new Error('no props on the page');
  console.log(`${units.length} units within 300 m: ${[0, 1, 2].map((k) => units.filter((t) => t.kind === k).length).join(' / ')} (wall / roof split / roof commercial)`);
  const ac = await page.evaluate(() => { const a = window.__accra.acUnits; return a ? { shown: a.shown, draws: a.draws } : null; });
  console.log('renderer:', JSON.stringify(ac));
  const pool = units.sort((a, b) => a.d - b.d), pick = [];
  for (const kind of [0, 2, 1, 0, 2, 1]) { const t = pool.find((u) => u.kind === kind && !pick.includes(u)); if (t && pick.length < N) pick.push(t); }

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(1.7, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + 1.7, v.z), dist) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, t] of pick.entries()) {
    console.log(`unit ${i}: ${['wall', 'roof split', 'roof commercial'][t.kind]} at ${t.x.toFixed(1)},${t.y.toFixed(1)}, ${t.z.toFixed(2)} m, heading ${(t.head * 57.3).toFixed(0)}, ${t.d.toFixed(0)} m from the place`);
    const V = [];
    // n views round the unit r m off, dz over it: of 24 bearings the ones with a clear sight line (no wall or roof
    // between), as far apart as they come; `front` keeps to the half it faces
    const ring = async (id, r, dz, n, front) => {
      const ok = await page.evaluate(([t, r, dz, front]) => {
        const T = window.__T, rc = new T.Raycaster(), out = [];
        const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|walls_|hdetail)/.test(o.name)) solid.push(o); });
        const a3 = (x, y, z) => new T.Vector3(x, z, -y);
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          if (front && Math.cos(a - t.head) < 0.2) continue;
          const ex = t.x + Math.sin(a) * r, ey = t.y + Math.cos(a) * r;
          const e = a3(ex, ey, t.z + dz), c = a3(t.x, t.y, t.z);
          const d = e.distanceTo(c), dir = c.clone().sub(e).normalize();
          rc.set(e, dir); rc.near = 0.05; rc.far = d - 0.6;
          if (rc.intersectObjects(solid, false).length) continue;
          out.push(a);
        }
        return out;
      }, [t, r, dz, front]);
      const sel = [];
      for (const a of ok) if (sel.length < n && sel.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > Math.PI * (front ? 0.9 : 2) / (n + 1.5))) sel.push(a);
      sel.forEach((a, k) => V.push({ id: `${id}${k}`, x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z: t.z + dz, tx: t.x, ty: t.y, tz: t.z }));
      if (sel.length < n) console.log(`  ${id}: ${sel.length} of ${n} clear`);
    };
    const wall = t.kind === 0;
    if (KINDS.includes('near')) await ring('near', 2.5, 0.6, 4, wall);
    if (KINDS.includes('below') && wall) await ring('below', 1.6, -2.0, 1, true);
    if (KINDS.includes('mid')) { await ring('mid12_', 12, 3, 1, wall); await ring('mid30_', 30, 8, 1, wall); }
    if (KINDS.includes('far')) { await ring('far80_', 80, 25, 1, wall); await ring('far150_', 150, 50, 1, wall); }
    // (straight at its front from 1.2 m, at its fan, twice 0.15 s apart: the fan has turned between them)
    if (KINDS.includes('fan')) { const fz = t.z + (wall ? -0.03 : 0); V.push({ id: 'fan', x: t.x + Math.sin(t.head) * 1.2, y: t.y + Math.cos(t.head) * 1.2, z: fz, tx: t.x, ty: t.y, tz: fz }); }
    if (KINDS.includes('down')) for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: t.x, y: t.y, z: t.z + h });
    for (const v of V) all[`u${i}-${v.id}`] = v;
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    for (const v of V) {
      await look(v);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1200);
      const s = await page.evaluate(() => { const a = window.__accra.acUnits; return a ? a.shown.join('/') : '-'; });
      await page.screenshot({ path: join(outDir, `u${i}-${v.id}.jpg`), type: 'jpeg', quality: 90 });
      if ((KINDS.includes('spin') && v.id === 'near0') || v.id === 'fan') {
        await page.waitForTimeout(150);
        await page.screenshot({ path: join(outDir, `u${i}-${v.id}b.jpg`), type: 'jpeg', quality: 90 });
      }
      console.log(`  ${v.id}: near/mid/far ${s}`);
    }
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
