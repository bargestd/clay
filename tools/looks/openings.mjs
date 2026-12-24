// The buildings' own doors and windows (Quality.openings, src/gen/openings.ts + src/render/openingsGlsl.ts): loads the
// game with ?opendbg=1 (each chunk mesh then carries its doors' spots), picks doors round a place, one of each kind
// where it can, and shoots each: straight at it from 4 m and 1.8 m at eye level, 45° either side, from 12 and 30 m,
// round its house at 15 m (four sides, eye level), from 60 m up at 45°, and straight down from 25, 60 and 150 m, into
// docs/screens/looks/openings/<tag>/ (git-ignored). Shader errors on the page are printed and end the run.
//   node tools/looks/openings.mjs [--base=http://127.0.0.1:5331/] [--q=ultra] [--tag=o1] [--at=8061,2652] [--n=4]
//     [--views=front,close,side,mid,ring,air,down,porch] [--size=1600x900] [--qset=] [--time=] [--kinds=1,2,3]
//     [--url=porch=kind:columns] (more of the page's URL)
// The porch views (Quality.porches): from 9 m straight and 45° either side, at the door looking out, from the
// porch's floor at its corner looking along, under its roof looking up, from 7 m above onto its roof, from the left
// and right sides at eye level, and from below the steps.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5331/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '8061,2652').split(',').map(Number);
const N = Number(opt('n', 4));
const VIEWS = opt('views', 'front,close,side,mid,ring,air,down').split(',');
const KINDS = opt('kinds', '') ? opt('kinds', '').split(',').map(Number) : null;
const outDir = join(ROOT, 'docs/screens/looks/openings', opt('tag', 'o1'));
await mkdir(outDir, { recursive: true });
const DOOR = ['none', 'timber double', 'timber single', 'steel single', 'steel one and a half', 'steel double', 'glass', 'flush'];

const browser = await launchGpuBrowser();
let shaderErr = false;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (/shader error|webglprogram|ERROR: 0:/i.test(t)) { shaderErr = true; console.log('  SHADER:', t.slice(0, 3000)); }
    else if (/openings|error/i.test(t)) console.log('  console:', t.slice(0, 300));
  });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&opendbg=1&q=${opt('q', 'ultra')}&qset=${qset}${opt('time', '') ? `&time=${opt('time', '')}` : ''}${opt('url', '') ? `&${opt('url', '')}` : ''}`);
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
  if (shaderErr) throw new Error('the facade shader did not compile');

  const doors = await page.evaluate(([ax, ay]) => {
    const out = [];
    window.__sc.traverse((o) => {
      const d = o.userData?.openDoors;
      if (!d) return;
      for (let i = 0; i < d.length; i += 6) {
        const r = Math.hypot(d[i] - ax, d[i + 1] - ay);
        if (r < 350) out.push({ x: d[i], y: d[i + 1], nx: d[i + 2], ny: d[i + 3], kind: d[i + 4], b: d[i + 5], d: r, chunk: o.name });
      }
    });
    return out;
  }, [AX, AY]);
  if (!doors.length) throw new Error('no doors on the page (is Quality.openings on, and ?opendbg=1 reaching the worker?)');
  const hist = DOOR.map((_, k) => doors.filter((t) => t.kind === k).length);
  console.log(`${doors.length} doors within 350 m: ${DOOR.map((n, k) => (hist[k] ? `${n} ${hist[k]}` : '')).filter(Boolean).join(', ')}`);
  const pool = doors.sort((a, b) => a.d - b.d), pick = [];
  const order = KINDS ?? [1, 2, 3, 4, 5, 6, 7];
  for (let pass = 0; pass < 3 && pick.length < N; pass++) for (const k of order) { const t = pool.find((u) => u.kind === k && !pick.includes(u)); if (t && pick.length < N) pick.push(t); }

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(1.6, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + 1.6, v.z), dist) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, t] of pick.entries()) {
    const g = await page.evaluate(([x, y]) => window.__accra.groundAt(x, y), [t.x, t.y]);
    console.log(`door ${i}: ${DOOR[t.kind]} at ${t.x.toFixed(1)},${t.y.toFixed(1)} (ground ${g.toFixed(2)}), facing ${(Math.atan2(t.nx, t.ny) * 57.3).toFixed(0)}°, building ${t.b} in ${t.chunk}`);
    const V = [], at = (id, r, a, dz, tz = 1.2) => {
      // r m off along the door's normal turned by a (rad), dz over its ground; looking at the door tz over its ground
      const c = Math.cos(a), s = Math.sin(a), nx = t.nx * c - t.ny * s, ny = t.nx * s + t.ny * c;
      V.push({ id, x: t.x + nx * r, y: t.y + ny * r, z: g + dz, tx: t.x, ty: t.y, tz: g + tz });
    };
    if (VIEWS.includes('front')) at('front4', 4, 0, 1.6);
    if (VIEWS.includes('close')) at('close', 1.8, 0, 1.6, 1.3);
    if (VIEWS.includes('side')) { at('left45', 4, 0.785, 1.6); at('right45', 4, -0.785, 1.6); at('graze', 3, 1.3, 1.6); }
    if (VIEWS.includes('mid')) { at('mid12', 12, 0.2, 1.7, 2.5); at('mid30', 30, -0.25, 3, 3); }
    if (VIEWS.includes('ring')) for (const [k, a] of [[0, 0.6], [1, Math.PI / 2 + 0.3], [2, Math.PI + 0.2], [3, -Math.PI / 2 - 0.3]]) at(`ring${k}`, 15, a, 1.7, 3);
    if (VIEWS.includes('win')) for (const [k, sx] of [[0, 3.4], [1, -3.4], [2, 6.8]]) {
      // the windows beside the door: 2.6 m out from the wall, sx along it, at the ground floor's sill
      const tx = t.x - t.ny * sx, ty = t.y + t.nx * sx;
      V.push({ id: `win${k}`, x: tx + t.nx * 2.6, y: ty + t.ny * 2.6, z: g + 1.6, tx, ty, tz: g + 1.5 });
    }
    if (VIEWS.includes('porch')) {
      at('p9', 9, 0, 1.6, 1.6); at('p9l', 9, 0.785, 1.6, 1.6); at('p9r', 9, -0.785, 1.6, 1.6);
      at('pside_l', 5, 1.35, 1.6, 1.4); at('pside_r', 5, -1.35, 1.6, 1.4); at('plow', 6, 0.15, 0.4, 1.6);
      // (at the door looking out; under the roof looking up; above onto the roof)
      V.push({ id: 'pout', x: t.x + t.nx * 0.6, y: t.y + t.ny * 0.6, z: g + 1.6, tx: t.x + t.nx * 9, ty: t.y + t.ny * 9, tz: g + 1.2, keep: true });
      V.push({ id: 'pup', x: t.x + t.nx * 1.2 - t.ny * 0.8, y: t.y + t.ny * 1.2 + t.nx * 0.8, z: g + 1.2, tx: t.x + t.nx * 2.2 + t.ny * 1.5, ty: t.y + t.ny * 2.2 - t.nx * 1.5, tz: g + 3.4, keep: true });
      V.push({ id: 'pcorner', x: t.x + t.nx * 2.0 - t.ny * 2.2, y: t.y + t.ny * 2.0 + t.nx * 2.2, z: g + 1.6, tx: t.x + t.nx * 1.5 + t.ny * 3, ty: t.y + t.ny * 1.5 - t.nx * 3, tz: g + 1.4, keep: true });
      at('ptop', 6, 0.3, 7.5, 3);
    }
    if (VIEWS.includes('air')) at('air60', 42, 0.3, 42, 2);
    if (VIEWS.includes('down')) for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: t.x + t.nx * 3, y: t.y + t.ny * 3, z: g + h });
    // (each view moved to a clear sight line of the door where it is not: nearer, then higher, over compound walls)
    const clear = await page.evaluate((V) => {
      const T = window.__T, rc = new T.Raycaster();
      const solid = []; window.__sc.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && /^(chunk_|rparts_|walls_|hdetail|gates)/.test(o.name)) solid.push(o); });
      const a3 = (x, y, z) => new T.Vector3(x, z, -y);
      return V.map((v) => {
        if (v.down || v.keep) return v;
        for (const [k, dz] of [[1, 0], [0.75, 0], [1, 1.2], [1, 2.4], [0.75, 2.4], [1, 4], [1.4, 5]]) {
          const x = v.tx + (v.x - v.tx) * k, y = v.ty + (v.y - v.ty) * k, z = v.z + dz;
          const e = a3(x, y, z), c = a3(v.tx, v.ty, v.tz), d = e.distanceTo(c);
          rc.set(e, c.clone().sub(e).normalize()); rc.near = 0.05; rc.far = d - 0.25;
          if (!rc.intersectObjects(solid, false).length) return { ...v, x, y, z, moved: k !== 1 || dz !== 0 };
        }
        return { ...v, blocked: true };
      });
    }, V);
    V.splice(0, V.length, ...clear);
    console.log(`  ${V.filter((v) => v.moved).map((v) => v.id).join(',') || 'none'} moved; ${V.filter((v) => v.blocked).map((v) => v.id).join(',') || 'none'} blocked`);
    for (const v of V) all[`d${i}-${v.id}`] = v;
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    for (const v of V) {
      await look(v);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1000);
      await page.screenshot({ path: join(outDir, `d${i}-${v.id}.jpg`), type: 'jpeg', quality: 90 });
    }
    console.log(`  ${V.length} views`);
  }
  const st = await page.evaluate(() => window.__accra.openings?.stats ?? null);
  if (st) console.log('records:', JSON.stringify(st));
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
if (shaderErr) process.exit(1);
