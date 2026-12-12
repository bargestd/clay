// The yard tanks on their stands (Quality.yardTanks, src/gen/buildingDetail.ts yardTanks, src/render/props.ts
// standModel): finds the stands the props hold round a place, picks some of each kind (steel, block, tower, pad; one
// tank and two), and shoots each: four at a person's eye 3.5 m off, four obliques 10 m off and 7 m up, its feet from
// 2 m (sunk, floating), under the deck looking up, straight down from 25, 60 and 150 m, and from the street 30 m off
// (with the house), into docs/screens/looks/yardtanks/<tag>/ (git-ignored).
//   node tools/looks/yardtanks.mjs [--base=http://127.0.0.1:5321/] [--q=ultra] [--tag=y1] [--at=8061,2652] [--n=4]
//     [--views=eye,ob,foot,under,down,street] [--size=1600x900] [--qset=] [--kinds=0,1,2,3]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5321/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '8061,2652').split(',').map(Number);
const N = Number(opt('n', 4));
const KINDS = opt('views', 'eye,ob,foot,under,down,street').split(',');
const WANT = opt('kinds', '0,1,2,3').split(',').map(Number);
const outDir = join(ROOT, 'docs/screens/looks/yardtanks', opt('tag', 'y1'));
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
  // the stands held round the place (the props' chunks: type 34 one tank, 35 two; variant kind | step << 2 | paint << 6)
  const tanks = await page.evaluate(([ax, ay]) => {
    const P = window.__accra.poles?.props;
    if (!P) return null;
    const out = [], tanks = [];
    for (const r of P.chunks.values()) for (let i = 0; i < r.length; i += 6) {
      if (r[i] === 20) tanks.push([r[i + 1], r[i + 2], r[i + 3]]);
      if (r[i] !== 34 && r[i] !== 35) continue;
      const d = Math.hypot(r[i + 1] - ax, r[i + 2] - ay), v = r[i + 5];
      if (d < 300) out.push({ x: r[i + 1], y: r[i + 2], z: r[i + 3], head: r[i + 4], kind: v & 3, two: r[i] === 35, h: [2.0, 1.4, 4.8, 0.2][v & 3] * (0.85 + ((v >> 2) & 15) * 0.02), d });
    }
    return { list: out, tanks };
  }, [AX, AY]);
  if (!tanks) throw new Error('no props on the page');
  console.log(`${tanks.list.length} stands within 300 m: ${[0, 1, 2, 3].map((k) => tanks.list.filter((t) => t.kind === k).length).join(' / ')} (steel / block / tower / pad)`);
  const pool = tanks.list.filter((t) => WANT.includes(t.kind)).sort((a, b) => a.d - b.d);
  const pick = [];
  for (const kind of [0, 1, 2, 3, 0, 1, 2, 3]) {
    const t = pool.find((u) => u.kind === kind && !pick.includes(u) && (pick.some((p) => p.kind === kind) ? !u.two === pick.find((p) => p.kind === kind).two : true));
    if (t && pick.length < N) pick.push(t);
  }
  for (const t of pool) if (pick.length < N && !pick.includes(t)) pick.push(t);

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(1.7, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + 1.7, v.z), dist) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, t] of pick.entries()) {
    console.log(`stand ${i}: ${['steel', 'block', 'tower', 'pad'][t.kind]}, ${t.two ? 'two tanks' : 'one tank'}, at ${t.x.toFixed(1)},${t.y.toFixed(1)}, ground ${t.z.toFixed(2)}, deck +${t.h.toFixed(2)} m, ${t.d.toFixed(0)} m from the place`);
    const V = [], mid = t.z + t.h * 0.6;
    // n views round the tank r m off, dz over its foot, looking at height tz: of 24 bearings the ones with a clear sight
    // line both ways (no wall, roof or other tank between, the eye not inside any), as far apart as they come
    const ring = async (id, r, dz, tz, n = 4, sight = true) => {
      const ok = await page.evaluate(([t, r, dz, tz, others, sight]) => {
        const T = window.__T, rc = new T.Raycaster(), out = [];
        const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|props|detail_tanks|walls_)/.test(o.name)) solid.push(o); });
        const a3 = (x, y, z) => new T.Vector3(x, z, -y);
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const ex = t.x + Math.sin(a) * r, ey = t.y + Math.cos(a) * r;
          // (not within reach of another tank: a wall a hand's width off fills the frame)
          if (!sight) { out.push(a); continue; }
          if (others.some((o) => Math.hypot(o[0] - ex, o[1] - ey) < 1.3 && Math.abs(o[2] - t.z - dz) < 2.5)) continue;
          const e = a3(ex, ey, t.z + dz), c = a3(t.x, t.y, tz);
          const d = e.distanceTo(c), dir = c.clone().sub(e).normalize();
          rc.set(e, dir); rc.near = 0.05; rc.far = d - 0.75;
          if (rc.intersectObjects(solid, false).length) continue;
          rc.set(c.clone().addScaledVector(dir, -0.75), dir.clone().negate()); rc.near = 0; rc.far = d - 0.7;
          if (rc.intersectObjects(solid, false).length) continue;
          out.push(a);
        }
        return out;
      }, [t, r, dz, tz, tanks.tanks, sight]);
      const pick = [];
      for (const a of ok) if (pick.length < n && pick.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > Math.PI * 2 / (n + 1.5))) pick.push(a);
      pick.forEach((a, k) => V.push({ id: `${id}${k}`, x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z: t.z + dz, tx: t.x, ty: t.y, tz }));
      if (pick.length < n) console.log(`  ${id}: ${pick.length} of ${n} clear`);
    };
    if (KINDS.includes('eye')) await ring('eye', 3.5, 1.7, mid);
    if (KINDS.includes('ob')) await ring('ob', 10, 7, mid);
    if (KINDS.includes('foot')) await ring('foot', 2.0, 1.7, t.z + 0.1, 2);
    // (under the deck, looking up at its boards and frame: from the ground beside it, as far under as the eye goes)
    if (KINDS.includes('under') && t.kind !== 3) await ring('under', 0.3, 1.7, t.z + t.h + 0.5, 2, false);
    if (KINDS.includes('down')) for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: t.x, y: t.y, z: t.z + h });
    if (KINDS.includes('street')) await ring('street', 30, 1.7, mid, 2);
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
