// Whether water is in view, in Rust (wasm/accra-ground seen.rs), against the TypeScript it replaced (src/render/gpuocean/
// scenes.ts until 22 Dec 2026), over the real terrain, coast field and sea extent, with the inland bodies on their coarse
// grid: the same cameras (standing, walking and flying by the shore, the lagoons and in the city) and the same jitter given
// to both, every answer and every look's share compared.
//   node tools/terrain/seencheck.mjs [cameras, 20000]
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { terrainOf } from './terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, N = Number(process.argv[2]) || 20000;
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
let bad = 1;
try {
  const { terrain: T } = await terrainOf(vite, ROOT);
  const G = await import(join(ROOT, 'src/wasm/ground/accra_ground.js'));
  const { memory } = G.initSync({ module: readFileSync(join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm')) });
  const { detail: D, ring, coast, hOffset, hStep } = T, B = ring.bounds, b = (a) => Float64Array.from(a);
  const ground = new G.GroundTerrain(D.data, D.w, D.h, b(D.bounds), D.res, ring.data, ring.w, ring.h, b(B), ring.res, hOffset, hStep);
  ground.coast(b(coast.bounds), coast.res, coast.w, coast.h, coast.rows, coast.data);
  const { coastDistance } = await vite.ssrLoadModule('/src/render/gpuocean/coastField.ts');
  // the sea's extent, from the worker that makes the game's
  const said = new Promise((ok) => { globalThis.self = { postMessage: ok }; });
  await vite.ssrLoadModule('/src/render/water/water.worker.ts');
  const grid = (g) => ({ data: g.data, w: g.w, h: g.h, bounds: g.bounds, res: g.res });
  void globalThis.self.onmessage({ data: { sea: true, detail: grid(D), ring: grid(ring), hOffset, hStep, seaRing: null, beds: false } });
  const { mask } = await said;
  // the inland water's looks: a disc for each body, three looks
  const cell = 160, [x0, y0, x1, y1] = D.bounds, W = Math.ceil((x1 - x0) / cell), H = Math.ceil((y1 - y0) / cell), look = new Uint8Array(W * H), LOOKS = 3;
  (T.water ?? []).forEach((q, n) => {
    const R = Math.sqrt(q.area_m2 / Math.PI), ci = (q.x - x0) / cell, cj = (y1 - q.y) / cell, r = Math.max(0.7, R / cell);
    for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(H - 1, cj + r); j++) for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(W - 1, ci + r); i++) look[j * W + i] = 1 + n % LOOKS;
  });
  const seen = new G.WaterSeen(ground);
  seen.extent(mask);
  seen.inland(look, W, H, cell, x0, y1, LOOKS);

  // the sea's boxes, found in parts (one a frame in the game): as found in one, and the same again after the extent is told anew halfway
  {
    const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]), whole = seen.sea_boxes(21, 1), ms = [];
    let calls = 0, parts, early = 0;
    for (let k = 0; k < 9; k++) if (seen.sea_boxes(21, 64)) early++;
    seen.extent(mask);
    while (!parts && calls < 100) { const t = performance.now(); parts = seen.sea_boxes(21, 64); ms.push(performance.now() - t); calls++; }
    const ok = parts && whole.length > 0 && same(whole, parts) && !early;
    console.log(`the sea's boxes: ${whole.length / 6}, in ${calls} parts ${ok ? 'the same' : 'NOT the same'}; the longest part ${Math.max(...ms).toFixed(1)} ms of ${ms.reduce((x, y) => x + y, 0).toFixed(0)}`);
    if (process.env.SEEN_WAS) { const O = await import(join(process.env.SEEN_WAS, 'accra_ground.js')); O.initSync({ module: readFileSync(join(process.env.SEEN_WAS, 'accra_ground_bg.wasm')) });
      const g = new O.GroundTerrain(D.data, D.w, D.h, b(D.bounds), D.res, ring.data, ring.w, ring.h, b(B), ring.res, hOffset, hStep); g.coast(b(coast.bounds), coast.res, coast.w, coast.h, coast.rows, coast.data);
      const o = new O.WaterSeen(g); o.extent(mask); console.log('against the module in', process.env.SEEN_WAS, same(o.sea_boxes(21), parts) ? 'the same' : 'NOT the same'); }
    if (!ok) throw new Error('the boxes differ');
  }

  // ---- as it was
  const inSea = (x, y) => { const i = Math.floor((x - B[0]) / ring.res), j = Math.floor((B[3] - y) / ring.res); return i >= 0 && j >= 0 && i < ring.w && j < ring.h && mask[j * ring.w + i] === 1; };
  const byRing = (x, z) => {
    const i = Math.min(ring.w - 1, Math.max(0, Math.floor((x - B[0]) / ring.res))), j = Math.min(ring.h - 1, Math.max(0, Math.floor((B[3] + z) / ring.res)));
    return hOffset + ring.data[j * ring.w + i] * hStep < 0 && inSea(x, -z);
  };
  const isSea = (x, z) => byRing(x, z) || coastDistance(coast, x, z) < 12;
  const lookAt = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((y1 + z) / cell); return i < 0 || j < 0 || i >= W || j >= H ? 0 : look[j * W + i]; };
  const r = new THREE.Vector3();
  const sweep = (camera, range, at, jx, jy) => {
    const p = camera.position;
    for (let a = 0; a < 16; a++) for (let c = 0; c < 9; c++) {
      r.set(((a + 0.5 + jx) / 16) * 2 - 1, ((c + 0.5 + jy) / 9) * 2 - 1, 0.5).unproject(camera).sub(p).normalize();
      const hl = Math.hypot(r.x, r.z) || 1, dx = r.x / hl, dz = r.z / hl, reach = Math.min((r.y < -1e-4 ? p.y / -r.y : Infinity) * hl, range);
      for (let k = 1; k <= 16; k++) { const d = reach * (k / 16) ** 2; if (at(p.x + dx * d, p.z + dz * d, d)) return true; }
    }
    return false;
  };
  // ---- the cameras
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 60000), L = new Float32Array(LOOKS), n = { sea: 0, land: 0, 'the shore alone': 0, 'sea differs': 0, inland: 0, 'no inland': 0, 'inland differs': 0, 'looks differ': 0 };
  const rows = []; for (let j = 0; j < coast.h; j++) if (coast.rows[4 * j + 1] > coast.rows[4 * j]) rows.push(j);
  for (let k = 0; k < N; k++) {
    let cx, cy, spread;
    if (k % 3 === 0) { const j = rows[Math.floor(rnd() * rows.length)], a = coast.rows[4 * j], e = coast.rows[4 * j + 1]; cx = coast.bounds[0] + (a + rnd() * (e - a)) * coast.res; cy = coast.bounds[3] - (j + 0.5) * coast.res; spread = 30; }
    else if (k % 3 === 1 && T.water?.length) { const q = T.water[Math.floor(rnd() * T.water.length)]; cx = q.x; cy = q.y; spread = 900; }
    else { cx = x0 + rnd() * (x1 - x0); cy = y0 + rnd() * (y1 - y0); spread = 1; }
    cam.position.set(cx + (rnd() - 0.5) * spread, 1.2 + rnd() ** 3 * 400, -cy + (rnd() - 0.5) * spread);
    cam.rotation.set(0.15 - rnd() * 1.72, rnd() * 6.283, 0, 'YXZ'); cam.fov = 27 + rnd() * 48; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const p = cam.position, jx = rnd() - 0.5, jy = rnd() - 0.5, m = new Float64Array(memory.buffer), o = seen.cam_ptr() >> 3;
    m.set(cam.projectionMatrixInverse.elements, o); m.set(cam.matrixWorld.elements, o + 16); m.set([p.x, p.y, p.z, jx, jy], o + 32);
    const now = seen.sea(30000, 12), was = isSea(p.x, p.z) || sweep(cam, 30000, isSea, jx, jy);
    n[now ? 'sea' : 'land']++;
    if (now !== was) n['sea differs']++;
    if (was && !(byRing(p.x, p.z) || sweep(cam, 30000, byRing, jx, jy))) n['the shore alone']++;
    L.fill(0);
    const here = lookAt(p.x, p.z); if (here) L[here - 1] += 4;
    sweep(cam, 20000, (x, z, d) => { const l = lookAt(x, z); if (l) L[l - 1] += 1 / (1 + d / 800); return false; }, jx, jy);
    const nowIn = seen.inland_seen(20000), q = seen.looks_ptr() >> 3, wasIn = L.some((v) => v > 0);
    n[nowIn ? 'inland' : 'no inland']++;
    if (nowIn !== wasIn) n['inland differs']++;
    if (L.some((v, i) => Math.abs(v - m[q + i]) > 1e-5 * Math.max(1, v))) n['looks differ']++;
  }
  console.log(JSON.stringify(n));
  bad = n['sea differs'] + n['inland differs'] + n['looks differ'];
  console.log(bad ? `${bad} of ${N} differ` : `${N} cameras: the same answers`);
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);
