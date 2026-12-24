// The TV aerials (Quality.aerials, src/render/aerials.ts, wasm/accra-aerials): at each site the ring the look check asks
// for (straight down from 25, 60 and 150 m, four obliques from 60 m, eye level four ways), then the aerials the props
// hold round it, some of each kind (the white and the blue dish on a wall, fascia or parapet, a dish on a post on a
// slab, a Yagi, the mesh dish: looked for within 600 m, it is rare), each shot four
// round it 3 m off, from below (2 m under it), from 12 and 30 m (the middle level), from 80 and 150 m (the far one),
// into docs/screens/looks/aerials/<tag>/ (git-ignored). Prints the counts by kind and the renderer's near/mid/far.
//   node tools/looks/aerials.mjs [--base=http://127.0.0.1:5363/] [--q=high] [--tag=a1] [--sites=nima,legon,madina,jamestown]
//     [--n=4] [--views=ring,near,below,mid,far] [--size=1600x900] [--qset=] [--time=]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5363/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const N = Number(opt('n', 5));
const KINDS = opt('views', 'ring,near,below,mid,far').split(',');
const SITES = {
  nima: { x: 3020, y: -1600 },
  legon: { x: 7316, y: 2984 },
  madina: { x: 5212, y: 8164 },
  jamestown: { x: 300, y: -8350 },
};
const sites = opt('sites', 'nima,legon,madina,jamestown').split(',');
const outDir = join(ROOT, 'docs/screens/looks/aerials', opt('tag', 'a1'));
await mkdir(outDir, { recursive: true });
const NAMES = ['white dish', 'mesh dish', 'yagi', 'blue dish'];
const dish = (a) => a.model === 0 || a.model === 3;

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  let errors = 0;
  page.on('pageerror', (e) => { if (errors++ < 12) console.error('  page error:', e.message); });
  page.on('console', (m) => { if (/aerial|error|shader|program/i.test(m.text())) console.log('  console:', m.text().slice(0, 400)); });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'high')}&qset=${qset}${opt('time', '') ? `&time=${opt('time', '')}` : ''}`);
  await waitForApp(page);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
    const T = await import(url);
    window.__T = T;
    await Promise.race([new Promise((res) => { const P = T.Object3D.prototype, o = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 20) { window.__sc = this; P.updateMatrixWorld = o; res(); } return o.call(this, f); }; }), new Promise((r) => setTimeout(r, 20000))]);
  });
  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    if (v.raw) { A.look(v.x, v.y, v.agl, v.head, v.pitch); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    const ez = Math.max(g + 1.7, v.z);
    A.look(v.x, v.y, ez - g, (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - ez, dist) * 180) / Math.PI);
  }, v);
  const shoot = async (name) => {
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
    const s = await page.evaluate(() => { const a = window.__accra.aerials; return a ? `${a.shown.join('/')} draws ${a.draws} held ${a.total} (${a.state.phase})` : '-'; });
    const path = join(outDir, `${name}.jpg`);
    await page.screenshot({ path, type: 'jpeg', quality: 90 });
    console.log(`  ${name}: near/mid/far ${s}`);
  };

  for (const site of sites) {
    const S = SITES[site];
    if (!S) { console.log(`no site ${site}`); continue; }
    await look({ down: true, x: S.x, y: S.y, z: 60 });
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(3000);
    // the aerials held round the site: model (variant bits 0-1), on a plate (bit 17: a slab or a roof) or on a wall
    const all = await page.evaluate(([ax, ay]) => {
      const P = window.__accra.poles?.props;
      if (!P) return null;
      const out = [];
      for (const r of P.chunks.values()) for (let i = 0; i < r.length; i += 6) {
        if (r[i] !== 40) continue;
        const d = Math.hypot(r[i + 1] - ax, r[i + 2] - ay);
        const v = r[i + 5] | 0;
        const model = v & 3;
        // (a dish on a post: bit 20, its record at the plate, already lifted; a Yagi on a plate: bit 17)
        const plate = model === 2 ? (v >> 17) & 1 : model === 1 ? 1 : (v >> 20) & 1;
        if (d < (model === 1 ? 600 : 260)) out.push({ x: r[i + 1], y: r[i + 2], z: r[i + 3], head: r[i + 4], model, plate, lift: model === 2 ? ((v >> 2) & 63) / 10 : 0, d,
          yaw: model === 0 || model === 3 ? Math.round(((v >> 8) & 127) / 127 * 180 - 90) : 0, tilt: model === 0 || model === 3 ? ((v >> 15) & 31) * 1.5 : 0 });
      }
      return out;
    }, [S.x, S.y]);
    if (!all) throw new Error('no props on the page');
    const cnt = (f) => all.filter(f).length;
    console.log(`${site}: ${all.filter((a) => a.d < 260).length} aerials within 260 m: white dish on a wall/fascia/parapet ${cnt((a) => a.model === 0 && !a.plate && a.d < 260)}, blue ${cnt((a) => a.model === 3 && !a.plate && a.d < 260)}, dish on a post ${cnt((a) => dish(a) && a.plate && a.d < 260)}, yagi ${cnt((a) => a.model === 2 && a.d < 260)}; mesh dishes within 600 m ${cnt((a) => a.model === 1)}`);
    // the site's ring: straight down, four obliques from 60 m, eye level four ways
    if (KINDS.includes('ring')) {
      for (const h of [25, 60, 150]) { await look({ raw: true, x: S.x, y: S.y, agl: h, head: 0, pitch: -89.5 }); await shoot(`${site}-down${h}`); }
      for (const [k, hd] of [['n', 180], ['e', 270], ['s', 0], ['w', 90]]) {
        const a = (hd + 180) * Math.PI / 180;
        await look({ raw: true, x: S.x + Math.sin(a) * 70, y: S.y + Math.cos(a) * 70, agl: 60, head: hd, pitch: -38 });
        await shoot(`${site}-obl_${k}`);
      }
      // (eye level: from open ground (no roof over the spot) 10 to 70 m out each way, at the nearest aerial it sees)
      for (const [k, hd] of [['n', 0], ['e', 90], ['s', 180], ['w', 270]]) {
        const v = await page.evaluate(([S, hd, all]) => {
          const T = window.__T, A = window.__accra, rc = new T.Raycaster();
          const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|walls_|hdetail)/.test(o.name)) solid.push(o); });
          const a3 = (x, y, z) => new T.Vector3(x, z, -y), a = hd * Math.PI / 180;
          for (let r = 10; r <= 70; r += 3) {
            const x = S.x + Math.sin(a) * r, y = S.y + Math.cos(a) * r, g = A.groundAt(x, y);
            rc.set(a3(x, y, g + 40), new T.Vector3(0, -1, 0)); rc.near = 0; rc.far = 39.5;
            if (rc.intersectObjects(solid, false).length) continue;        // under a roof or in a wall
            const e = a3(x, y, g + 1.7);
            let best = null;
            for (const t of all) {
              const tz = t.z + t.lift + (t.model === 2 ? 1.0 : t.model === 1 ? 1.3 : 0.15), d = Math.hypot(t.x - x, t.y - y);
              if (d < 4 || d > 45 || (best && d > best.d)) continue;
              const c = a3(t.x, t.y, tz), dist = e.distanceTo(c);
              rc.set(e, c.clone().sub(e).normalize()); rc.near = 0.05; rc.far = dist - 0.8;
              if (!rc.intersectObjects(solid, false).length) best = { d, tx: t.x, ty: t.y, tz };
            }
            return best ? { x, y, z: g + 1.7, tx: best.tx, ty: best.ty, tz: best.tz } : { raw: true, x, y, agl: 1.7, head: hd, pitch: 10 };
          }
          return { raw: true, x: S.x, y: S.y, agl: 1.7, head: hd, pitch: 10 };
        }, [S, hd, all]);
        await look(v);
        await shoot(`${site}-eye_${k}`);
      }
    }
    // some of each mount, the nearest first
    const pool = all.sort((a, b) => a.d - b.d), pick = [];
    const kinds = [(a) => a.model === 0 && !a.plate, (a) => a.model === 3 && !a.plate, (a) => dish(a) && a.plate, (a) => a.model === 2, (a) => a.model === 1];
    for (const f of kinds) { const t = pool.find((u) => f(u) && !pick.includes(u)); if (t && pick.length < N) pick.push(t); }
    for (const [i, t] of pick.entries()) {
      // (aimed at the head: a Yagi's boom, a dish's middle; a wall dish shot from its wall's outside only)
      const top = t.z + t.lift + (t.model === 2 ? 1.0 : t.model === 1 ? 1.3 : 0.15);
      const wall = t.model !== 2 && t.model !== 1 && !t.plate;
      console.log(`${site} ${i}: ${NAMES[t.model]} ${t.plate ? 'on a post, plate or slab' : 'on a wall, fascia or parapet'} at ${t.x.toFixed(1)},${t.y.toFixed(1)}, ${t.z.toFixed(2)} m, lift ${t.lift.toFixed(1)}, heading ${(t.head * 57.3).toFixed(0)}, turn ${t.yaw}, tilt ${t.tilt}`);
      const V = [];
      // n views round it r m off, dz over its head: of 24 bearings the ones with a clear line to it, spread out
      const ring = async (id, r, dz, n) => {
        const ok = await page.evaluate(([t, top, r, dz, wall]) => {
          const T = window.__T, rc = new T.Raycaster(), out = [];
          const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|walls_|hdetail)/.test(o.name)) solid.push(o); });
          const a3 = (x, y, z) => new T.Vector3(x, z, -y);
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            if (wall && Math.cos(a - t.head) < 0.2) continue;
            const e = a3(t.x + Math.sin(a) * r, t.y + Math.cos(a) * r, top + dz), c = a3(t.x, t.y, top);
            const d = e.distanceTo(c);
            rc.set(e, c.clone().sub(e).normalize()); rc.near = 0.05; rc.far = d - 0.8;
            if (!rc.intersectObjects(solid, false).length) out.push(a);
          }
          return out;
        }, [t, top, r, dz, wall]);
        const sel = [];
        for (const a of ok) if (sel.length < n && sel.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > Math.PI * (wall ? 0.9 : 2) / (n + 1.5))) sel.push(a);
        sel.forEach((a, k) => V.push({ id: `${id}${k}`, x: t.x + Math.sin(a) * r, y: t.y + Math.cos(a) * r, z: top + dz, tx: t.x, ty: t.y, tz: top - 0.3 }));
        if (sel.length < n) console.log(`  ${id}: ${sel.length} of ${n} clear`);
      };
      if (KINDS.includes('near')) await ring('near', 3, 0.5, 4);
      if (KINDS.includes('below') && wall) await ring('below', 2, -2.2, 1);
      if (KINDS.includes('mid')) { await ring('mid12_', 12, 3, 1); await ring('mid30_', 30, 8, 1); }
      if (KINDS.includes('far')) { await ring('far80_', 80, 25, 1); await ring('far150_', 150, 50, 1); }
      for (const v of V) { await look(v); await shoot(`${site}-a${i}-${v.id}`); }
    }
  }
  console.log(`page errors: ${errors}`);
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
