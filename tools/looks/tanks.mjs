// The roofs' water tanks close up (Quality.roofTanks, src/render/roofTanks.ts: his tank model near, the cylinder far):
// finds the tanks the renderer holds round a place, picks some of each look (worn black, worn white, new black), the
// ones on secret roofs' open decks first (--deck=0: any), and shoots each: four at a person's eye on the roof 3.5 m
// off, four obliques from 9 m off and 6 m up, its foot on the slab from 1.6 m (no gap, no stand), close up for the
// texture, straight down from 25, 60 and 150 m, and from 140 and 165 m off (his model and the cylinder at the range's
// edge), into docs/screens/looks/tanks/<tag>/ (git-ignored).
//   node tools/looks/tanks.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=t1] [--at=7957,2703] [--n=4]
//     [--views=eye,ob,foot,close,down,edge] [--size=1600x900] [--qset=] [--deck=1]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '7957,2703').split(',').map(Number);
const N = Number(opt('n', 4));
const KINDS = opt('views', 'eye,ob,foot,close,down,edge').split(',');
const outDir = join(ROOT, 'docs/screens/looks/tanks', opt('tag', 't1'));
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/tank/i.test(m.text())) console.log('  console:', m.text()); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}`);
  await waitForApp(page);
  // (the scene and three, for the sight lines: a view stands where it sees the tank, not in a wall or another tank)
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  await page.evaluate(([x, y]) => window.__accra.look(x, y, 60, 0, -89), [AX, AY]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(3000);
  // the tanks held round the place: x, y, deck, heading, look, scale; on a secret roof's deck when its tanks stand in a
  // row the kernel's square holds (two or more within 1.6 m of each other on one level) or --deck=0
  const tanks = await page.evaluate(([ax, ay]) => {
    const rt = window.__accra.roofTanks;
    if (!rt) return null;
    const out = [];
    for (const r of rt.chunks.values()) for (let i = 0; i < r.length; i += 6) {
      const d = Math.hypot(r[i] - ax, r[i + 1] - ay);
      if (d < 260) out.push({ x: r[i], y: r[i + 1], z: r[i + 2], head: r[i + 3], look: r[i + 4], scale: r[i + 5], d });
    }
    for (const t of out) t.mates = out.filter((u) => u !== t && Math.hypot(u.x - t.x, u.y - t.y) < 1.6 && Math.abs(u.z - t.z) < 0.05).length;
    return { list: out, shown: rt.shown, loaded: !!rt.geoms };
  }, [AX, AY]);
  if (!tanks) throw new Error('no roof tanks renderer (Quality.roofTanks 0, or M5 off)');
  console.log(`${tanks.list.length} tanks within 260 m, his model loaded: ${tanks.loaded}, shown near/far ${tanks.shown}`);
  const deckOnly = opt('deck', '1') !== '0';
  const pool = tanks.list.filter((t) => !deckOnly || t.mates > 0).sort((a, b) => a.d - b.d);
  const pick = [];
  for (const look of [0, 1, 2, 0, 1, 2]) {
    const t = pool.find((u) => u.look === look && !pick.some((p) => Math.hypot(p.x - u.x, p.y - u.y) < 8));
    if (t && pick.length < N) pick.push(t);
  }
  for (const t of pool) if (pick.length < N && !pick.some((p) => Math.hypot(p.x - t.x, p.y - t.y) < 8)) pick.push(t);

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(1.7, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + 1.7, v.z), dist) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, t] of pick.entries()) {
    console.log(`tank ${i}: look ${['worn black', 'worn white', 'new black'][t.look]}, at ${t.x.toFixed(1)},${t.y.toFixed(1)}, deck ${t.z.toFixed(2)}, ${t.mates} beside it, ${t.d.toFixed(0)} m from the place`);
    const V = [], mid = t.z + 0.62;
    // n views round the tank r m off, dz over its foot, looking at height tz: of 24 bearings the ones with a clear sight
    // line both ways (no wall, roof or other tank between, the eye not inside any), as far apart as they come
    const ring = async (id, r, dz, tz, n = 4) => {
      const ok = await page.evaluate(([t, r, dz, tz, others]) => {
        const T = window.__T, rc = new T.Raycaster(), out = [];
        const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|props|detail_tanks|walls_)/.test(o.name)) solid.push(o); });
        const a3 = (x, y, z) => new T.Vector3(x, z, -y);
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const ex = t.x + Math.sin(a) * r, ey = t.y + Math.cos(a) * r;
          // (not within reach of another tank: a wall a hand's width off fills the frame)
          if (others.some((o) => Math.hypot(o[0] - ex, o[1] - ey) < 1.3 && Math.abs(o[2] - t.z - dz) < 2)) continue;
          const e = a3(ex, ey, t.z + dz), c = a3(t.x, t.y, tz);
          const d = e.distanceTo(c), dir = c.clone().sub(e).normalize();
          rc.set(e, dir); rc.near = 0.05; rc.far = d - 0.75;
          if (rc.intersectObjects(solid, false).length) continue;
          rc.set(c.clone().addScaledVector(dir, -0.75), dir.clone().negate()); rc.near = 0; rc.far = d - 0.7;
          if (rc.intersectObjects(solid, false).length) continue;
          out.push(a);
        }
        return out;
      }, [t, r, dz, tz, tanks.list.map((u) => [u.x, u.y, u.z])]);
      const pick = [];
      for (const a of ok) if (pick.length < n && pick.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > Math.PI * 2 / (n + 1.5))) pick.push(a);
      pick.forEach((a, k) => V.push({ id: `${id}${k}`, x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z: t.z + dz, tx: t.x, ty: t.y, tz }));
      if (pick.length < n) console.log(`  ${id}: ${pick.length} of ${n} clear`);
    };
    if (KINDS.includes('eye')) await ring('eye', 3.2, 1.7, mid);
    if (KINDS.includes('ob')) await ring('ob', 9, 6, mid);
    if (KINDS.includes('foot')) await ring('foot', 1.7, 0.35, t.z + 0.05, 2);
    if (KINDS.includes('close')) await ring('close', 2.0, 1.2, t.z + 0.9, 1);
    if (KINDS.includes('down')) for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: t.x, y: t.y, z: t.z + h });
    if (KINDS.includes('edge')) for (const r of [140, 165]) V.push({ id: `edge${r}`, x: t.x + r * 0.7, y: t.y - r * 0.7, z: t.z + r * 0.35, tx: t.x, ty: t.y, tz: mid });
    for (const v of V) all[`t${i}-${v.id}`] = v;
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    for (const v of V) {
      await look(v);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1200);
      await page.screenshot({ path: join(outDir, `t${i}-${v.id}.jpg`), type: 'jpeg', quality: 90 });
    }
  }
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
