// The carports (Quality.carports, src/gen/carports.ts + src/render/carports.ts): loads the game, gathers the carports
// round a place from the renderer's records, picks one of each kind where it can, and shoots each from every side:
// from the street outside its gate (12 m, eye level), 45° either side, from its two sides (8 m), from behind it on the
// house's side looking out at the gate, under its roof looking up, standing under it, from 6 m above onto its roof,
// from 40 m up at 45°, straight down from 25, 60 and 150 m, and from 100 and 250 m off (the change to the far model),
// into docs/screens/looks/carports/<tag>/ (git-ignored). Shader errors on the page end the run.
//   node tools/looks/carports.mjs [--base=http://127.0.0.1:5331/] [--q=ultra] [--tag=c1] [--at=8061,2652] [--n=4]
//     [--kinds=0,1,2,3] [--size=1600x900] [--qset=] [--time=] [--url=carport=kind:arched] [--list]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5331/');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const [AX, AY] = opt('at', '8061,2652').split(',').map(Number);
const N = Number(opt('n', 4));
const KINDS = opt('kinds', '0,1,2,3').split(',').map(Number);
const outDir = join(ROOT, 'docs/screens/looks/carports', opt('tag', 'c1'));
await mkdir(outDir, { recursive: true });
const KIND = ['cantilever', 'arched', 'flat', 'tensile'];
const MODEL_D = 5.5, DEPTH0 = 4.6, DEPTH_STEP = 0.15;

const browser = await launchGpuBrowser();
let shaderErr = false;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  // (the dev server's reload socket blocked: other sessions' edits reloaded the page mid-run; the balconies session's fix)
  await page.routeWebSocket(/./, () => {});
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (/shader error|webglprogram|ERROR: 0:/i.test(t)) { shaderErr = true; console.log('  SHADER:', t.slice(0, 3000)); }
    else if (/carport|error/i.test(t)) console.log('  console:', t.slice(0, 300));
  });
  const qset = ['sounds:0,engineVoices:0,sfxVoices:0', opt('qset', '')].filter(Boolean).join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'ultra')}&qset=${qset}${opt('time', '') ? `&time=${opt('time', '')}` : ''}${opt('url', '') ? `&${opt('url', '')}` : ''}`);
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
  if (shaderErr) throw new Error('a shader did not compile');

  const cps = await page.evaluate(([ax, ay]) => {
    const C = window.__accra.carports;
    if (!C) return null;
    const out = [];
    for (const r of C.chunks.values()) for (let i = 0; i < r.length; i += 5) {
      const d = Math.hypot(r[i] - ax, r[i + 1] - ay);
      if (d < 400) out.push({ x: r[i], y: r[i + 1], z: r[i + 2], head: r[i + 3], v: r[i + 4], d });
    }
    return out;
  }, [AX, AY]);
  if (!cps) throw new Error('no carports renderer on the page (Quality.carports 0, or not M5)');
  for (const c of cps) { c.kind = c.v & 3; c.double = (c.v & 4) !== 0; c.depth = DEPTH0 + ((c.v >> 18) & 7) * DEPTH_STEP; }
  const hist = KIND.map((_, k) => cps.filter((c) => c.kind === k).length);
  console.log(`${cps.length} carports within 400 m: ${KIND.map((n, k) => `${n} ${hist[k]}`).join(', ')}; double ${cps.filter((c) => c.double).length}`);
  if (argv.includes('--list')) { for (const c of cps.sort((a, b) => a.d - b.d).slice(0, 40)) console.log(`  ${KIND[c.kind]}${c.double ? ' double' : ''} at ${c.x.toFixed(1)},${c.y.toFixed(1)} depth ${c.depth.toFixed(2)}`); }
  const pool = cps.sort((a, b) => a.d - b.d), pick = [];
  for (let pass = 0; pass < 3 && pick.length < N; pass++) for (const k of KINDS) { const t = pool.find((u) => u.kind === k && !pick.includes(u)); if (t && pick.length < N) pick.push(t); }

  const look = (v) => page.evaluate((v) => {
    const A = window.__accra;
    if (v.down) { A.look(v.x, v.y, v.z - A.groundAt(v.x, v.y), 0, -89.5); return; }
    const g = A.groundAt(v.x, v.y), dist = Math.hypot(v.tx - v.x, v.ty - v.y);
    A.look(v.x, v.y, Math.max(v.low ? 0.9 : 1.6, v.z - g), (Math.atan2(v.tx - v.x, v.ty - v.y) * 180) / Math.PI, (Math.atan2(v.tz - Math.max(g + (v.low ? 0.9 : 1.6), v.z), dist) * 180) / Math.PI);
  }, v);
  const all = {};
  for (const [i, c] of pick.entries()) {
    // (its frame: t along the gate, n in from it; its middle)
    const tx = Math.cos(c.head), ty = Math.sin(c.head), nx = ty, ny = -tx;
    const mx = c.x + nx * c.depth / 2, my = c.y + ny * c.depth / 2, g = c.z;
    console.log(`carport ${i}: ${KIND[c.kind]}${c.double ? ' double' : ''} at ${c.x.toFixed(1)},${c.y.toFixed(1)} (ground ${g.toFixed(2)}), depth ${c.depth.toFixed(2)}`);
    const V = [];
    // (r m from its middle, out of the compound turned by a (rad), dz up; looking at its middle tz up)
    const at = (id, r, a, dz, tz = 1.8, keep = false) => {
      const cs = Math.cos(a), sn = Math.sin(a);
      const ux = -nx * cs + ny * sn, uy = -ny * cs - nx * sn;
      V.push({ id, x: mx + ux * r, y: my + uy * r, z: g + dz, tx: mx, ty: my, tz: g + tz, keep });
    };
    at('street', 12, 0, 1.6); at('st45l', 10, 0.785, 1.6); at('st45r', 10, -0.785, 1.6);
    at('side_l', 8, Math.PI / 2, 1.6); at('side_r', 8, -Math.PI / 2, 1.6);
    at('behind', 7, Math.PI, 1.6, 1.6, true);
    // (under its roof looking up at the frame; standing under it looking along its depth; above it)
    V.push({ id: 'under_up', x: mx + tx * 0.6, y: my + ty * 0.6, z: g + 1.0, tx: mx - tx * 0.8 + nx * 1.2, ty: my - ty * 0.8 + ny * 1.2, tz: g + 3.2, keep: true, low: true });
    V.push({ id: 'under', x: c.x + nx * 0.4 - tx * 0.9, y: c.y + ny * 0.4 - ty * 0.9, z: g + 1.6, tx: c.x + nx * c.depth + tx * 0.6, ty: c.y + ny * c.depth + ty * 0.6, tz: g + 1.4, keep: true });
    at('above', 5, 0.4, 7.5, 2.5, true);
    at('air40', 40, 0.3, 40, 2, true);
    at('far100', 100, 0.25, 12, 2, true); at('far250', 250, -0.2, 30, 2, true);
    for (const h of [25, 60, 150]) V.push({ id: `down${h}`, down: true, x: mx, y: my, z: g + h });
    // (each view moved to a clear sight line where it is not: nearer, then higher, over compound walls)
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
    for (const v of V) all[`c${i}-${v.id}`] = { ...v, kind: KIND[c.kind], double: c.double };
    await writeFile(join(outDir, 'views.json'), JSON.stringify(all, null, 1));
    for (const v of V) {
      await look(v);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1000);
      await page.screenshot({ path: join(outDir, `c${i}-${v.id}.jpg`), type: 'jpeg', quality: 90 });
    }
  }
  const sh = await page.evaluate(() => window.__accra.carports ? [...window.__accra.carports.shown, window.__accra.carports.draws] : null);
  console.log('shown near, far, draws:', JSON.stringify(sh));
  console.log('shots in', outDir);
} finally {
  await browser.close();
}
