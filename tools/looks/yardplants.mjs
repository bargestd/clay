// The yards' plants, pots and gardens (Quality.yardPlants / yardShrubs / yardPots; src/gen/yardPlants.ts,
// src/render/yardPlants.ts, wasm/accra-gen yardplants.rs), shot in the game for the look check: in each district the
// pots and ridges the chunks hold round its centre (window.__accra.yardPots.chunks) give the yards to look at; for each
// of a few yards (a pot cluster near the centre, a garden's ridges, a pot cluster 60 m or more from the first) four
// views at a person's eye 4 m off, two obliques 12 m off and 8 m up, two at the foot from 1.5 m (floating, sunk), two
// from the street 25 m off, straight down from 25, 60 and 150 m and an oblique from 30 m; and for the district four
// obliques 250 m off and 150 m up and one straight down from 300 m. Into docs/screens/looks/yardplants/<tag>/
// (git-ignored), with views.json; --reuse=<tag> shoots another run's views again (a run with yardPlants:0 for the
// before and after: the same spots without the yards' planting).
//   node tools/looks/yardplants.mjs [--base=http://127.0.0.1:5347/] [--q=high] [--tag=p1] [--qset=] [--reuse=]
//     [--districts=nima,madina,legon,eastlegon,tabora,legonhouses] [--size=1600x900] [--views=eye,ob,foot,street,down,ob30,air]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5347/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const KINDS = opt('views', 'eye,ob,foot,street,down,ob30,air').split(',');
const dirOf = (t) => join(ROOT, 'docs/screens/looks/yardplants', t);
const outDir = dirOf(opt('tag', 'p1'));
await mkdir(outDir, { recursive: true });
// (the places' own centres: public/data/v1/places.json; "legonhouses" the Legon blocks other sessions shoot)
const DISTRICTS = {
  nima: [2352, -3093], madina: [5793, 8460], legon: [2656, 4164], eastlegon: [6457, 2818], tabora: [-4650, 804], legonhouses: [7316, 2984],
};
const want = opt('districts', Object.keys(DISTRICTS).join(',')).split(',');
const reuse = opt('reuse', '') ? JSON.parse(await readFile(join(dirOf(opt('reuse', '')), 'views.json'), 'utf8')) : null;

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (/yard|error/i.test(m.text())) console.log('  console:', m.text().slice(0, 300)); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&ui=0&q=${opt('q', 'high')}&qset=${qset}`);
  await waitForApp(page);
  // (the scene and three, for the sight lines: a view stands where it sees the yard, not in a wall)
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(1.7, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + 1.7, v.z), dist) * 180) / Math.PI);
  }, v);
  const shoot = async (id, v) => {
    await look(v);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(outDir, `${id}.jpg`), type: 'jpeg', quality: 90 });
  };
  const all = {};
  for (const d of want) {
    const [cx, cy] = DISTRICTS[d];
    if (reuse) {
      const ids = Object.keys(reuse).filter((k) => k.startsWith(`${d}-`));
      if (!ids.length) continue;
      await look(reuse[ids[0]]);
      await page.evaluate(() => window.__accra.idle(90000));
      for (const id of ids) { all[id] = reuse[id]; await shoot(id, reuse[id]); }
      continue;
    }
    await page.evaluate(([x, y]) => window.__accra.look(x, y, 150, 0, -89), [cx, cy]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(3000);
    // the pots and ridges held round the centre (packed records: model, colour, matrix; three's axes)
    const got = await page.evaluate(([cx, cy]) => {
      const P = window.__accra.yardPots;
      if (!P) return null;
      const out = [];
      for (const a of P.chunks.values()) for (let o = 0; o < a.length; o += 20) {
        const x = a[o + 16], y = -a[o + 18], z = a[o + 17], dd = Math.hypot(x - cx, y - cy);
        if (dd < 250) out.push({ x, y, z, ridge: a[o] >= 4, d: dd });
      }
      return out;
    }, [cx, cy]);
    if (!got) throw new Error('no yardPots on the page (Quality.yardPots 0?)');
    const pots = got.filter((p) => !p.ridge).sort((a, b) => a.d - b.d), ridges = got.filter((p) => p.ridge).sort((a, b) => a.d - b.d);
    console.log(`${d}: ${pots.length} pots, ${ridges.length} ridge pieces within 250 m`);
    const picks = [];
    if (pots[0]) picks.push({ ...pots[0], what: 'pots' });
    if (ridges[0]) picks.push({ ...ridges[0], what: 'garden' });
    const far = pots.find((p) => picks.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 60));
    if (far) picks.push({ ...far, what: 'pots' });
    const V = {};
    if (KINDS.includes('air')) {
      V[`${d}-air_top`] = { down: true, x: cx, y: cy, z: (await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [cx, cy])) + 300 };
      for (const [k, a] of [['n', 0], ['e', 90], ['s', 180], ['w', 270]]) {
        const r = (a * Math.PI) / 180;
        V[`${d}-air_${k}`] = { x: cx + Math.sin(r) * 250, y: cy + Math.cos(r) * 250, z: 150, tx: cx, ty: cy, tz: 0, absZ: true };
      }
    }
    for (const [i, t] of picks.entries()) {
      console.log(`  yard ${i} (${t.what}) at ${t.x.toFixed(1)},${t.y.toFixed(1)}, ground ${t.z.toFixed(2)}, ${t.d.toFixed(0)} m from the centre`);
      // n views round it r m off, dz over its foot, looking at height tz: of 24 bearings those with a clear sight line
      // (no wall, roof or house between), as far apart as they come
      const ring = async (id, r, dz, tz, n) => {
        const ok = await page.evaluate(([t, r, dz, tz]) => {
          const T = window.__T, rc = new T.Raycaster(), out = [];
          const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|walls_|hero)/.test(o.name)) solid.push(o); });
          const a3 = (x, y, z) => new T.Vector3(x, z, -y);
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            const e = a3(t.x + Math.sin(a) * r, t.y + Math.cos(a) * r, t.z + dz), c = a3(t.x, t.y, t.z + tz);
            const d = e.distanceTo(c), dir = c.clone().sub(e).normalize();
            rc.set(e, dir); rc.near = 0.05; rc.far = d - 0.5;
            if (rc.intersectObjects(solid, false).length) continue;
            out.push(a);
          }
          return out;
        }, [t, r, dz, tz]);
        const pick = [];
        for (const a of ok) if (pick.length < n && pick.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > Math.PI * 2 / (n + 1.5))) pick.push(a);
        pick.forEach((a, k) => { V[`${d}-y${i}-${id}${k}`] = { x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z: t.z + dz, tx: t.x, ty: t.y, tz: t.z + tz }; });
        if (pick.length < n) console.log(`    ${id}: ${pick.length} of ${n} clear`);
      };
      if (KINDS.includes('eye')) await ring('eye', 4, 1.7, 0.6, 4);
      if (KINDS.includes('ob')) await ring('ob', 12, 8, 0.5, 2);
      if (KINDS.includes('foot')) await ring('foot', 1.5, 1.7, 0.05, 2);
      if (KINDS.includes('street')) await ring('street', 25, 1.7, 1.0, 2);
      if (KINDS.includes('ob30')) await ring('ob30', 30, 18, 0, 1);
      if (KINDS.includes('down')) for (const h of [25, 60, 150]) V[`${d}-y${i}-down${h}`] = { down: true, x: t.x, y: t.y, z: t.z + h };
    }
    // (absolute heights for the district obliques: over the centre's ground)
    const g0 = await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [cx, cy]);
    for (const v of Object.values(V)) if (v.absZ) { v.z += g0; v.tz += g0; delete v.absZ; }
    Object.assign(all, V);
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    for (const [id, v] of Object.entries(V)) await shoot(id, v);
  }
  await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
  console.log(`${Object.keys(all).length} shots in ${outDir}`);
} finally {
  await browser.close();
}
