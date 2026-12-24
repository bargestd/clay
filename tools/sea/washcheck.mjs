// node tools/sea/washcheck.mjs [walks, 24] [--bench]: the sea's CPU side in Rust (wasm/accra-sea) against the TypeScript and
// JavaScript it replaced (taken from the commit before the port), over the real coast: cameras that stand, walk, drive, fly
// and jump along it, near and far from the water, at uneven frame times, with the sea stopped now and then. Every frame:
// the wash's texels, the waterline's table, the camera's place on it, the depth under the waves, the grid's blocks in view.
// Then the grid's index buffer, the inland water's blocks, and what floats. All compared to the bit.
// --bench: after the check, the same frames timed both ways (nothing is timed without it).
import { rolldown } from 'rolldown';
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import * as THREE from 'three';
import { terrainOf } from '../terrain/terrain.mjs';

// (none about: hull.rs seen)
const NO_BOATS = new Float64Array(32);
const NO_WAKES = new Float64Array(64);
const ROOT = new URL('../..', import.meta.url).pathname, COMMIT = '78529306', WALKS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a))) || 24, BENCH = process.argv.includes('--bench');
const out = mkdtempSync(join(tmpdir(), 'washcheck-'));
const has = (p) => { try { execFileSync('git', ['cat-file', '-e', `${COMMIT}:${relative(ROOT, p)}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; } };
const old = {
  name: 'old', resolveId(id, from) {
    if (!from || !(id.startsWith('.') || id.startsWith('@sculptor/'))) return null;
    const base = id.startsWith('@') ? join(ROOT, 'src/editor/vendor/sculptor', id.slice(10)) : join(dirname(from.replace('\0old:', '')), id);
    for (const p of [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts')]) if (p.startsWith(join(ROOT, 'src')) && has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) { return id.startsWith('\0old:') ? { code: execFileSync('git', ['show', `${COMMIT}:${relative(ROOT, id.slice(5))}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }), moduleType: id.endsWith('.js') ? 'js' : 'ts' } : null; },
};
const build = async (file, plugins) => {
  const b = await rolldown({ input: join(ROOT, 'tools/sea', `${file}.ts`), platform: 'node', logLevel: 'silent', plugins, resolve: { alias: { '@sculptor': join(ROOT, 'src/editor/vendor/sculptor') } } });
  await b.write({ file: join(out, `${file}.mjs`), format: 'esm', codeSplitting: false });
  return import(join(out, `${file}.mjs`));
};
// a GPU that keeps what it is sent
globalThis.GPUTextureUsage = { TEXTURE_BINDING: 4, COPY_DST: 2, RENDER_ATTACHMENT: 16 };
globalThis.GPUBufferUsage = { INDEX: 16, UNIFORM: 64, COPY_DST: 8 };
const gpu = () => ({
  createTexture: (d) => ({ size: d.size, format: d.format, createView: () => ({}), destroy() {} }), createShaderModule: () => ({}), createSampler: () => ({}), createBindGroup: () => ({}),
  createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
  createBuffer: (d) => { const m = new ArrayBuffer(d.size); return { data: m, getMappedRange: () => m, unmap() {}, destroy() {} }; },
  queue: { writeBuffer() {}, writeTexture({ texture }, data, l, [w, h]) { texture.sent = { data, offset: l.offset ?? 0, w, h }; } },
});
const sent = (t) => { const s = t.sent; if (!s) return null; const b = s.data.BYTES_PER_ELEMENT === 4 ? s.data : null; return b && new Float32Array(b.buffer, b.byteOffset + s.offset, s.w * s.h * 4); };
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
let bad = 0;
const n = {}, tally = (k, v) => { n[k] = (n[k] ?? 0) + v; };
const same = (what, a, b) => {
  let d = a.length === b.length ? 0 : 1, worst = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (!Object.is(a[i], b[i]) && !(a[i] === b[i])) { d++; worst = Math.max(worst, Math.abs(a[i] - b[i])); }
  if (d) { bad++; tally(`${what} differs (worst ${worst.toExponential(1)})`, 1); }
  tally(`${what} compared`, a.length);
  return !d;
};
try {
  const { terrain: T } = await terrainOf(vite, ROOT), coast = T.coast;
  const [was, now] = [await build('washWas', [old]), await build('washNow', [])];
  const wasm = readFileSync(join(ROOT, 'src/wasm/sea/accra_sea_bg.wasm'));
  await now.initSea(wasm);
  const noise = was.generateGravityNoiseSet(gpu()), kn = now.seaNoise(noise);
  let s = 20261223;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const Q = { gridN: 512, cell: 0.4, linearCells: 160 };

  // ---- the grid's blocks as src/render/gpuocean/host.ts had them
  const BLOCKS = 16, WARP_GROWTH = 1.12;
  const gridBlocks = (gn, cell, linearCells) => {
    const size = Math.ceil(gn / BLOCKS), half = gn / 2, linear = linearCells * cell;
    const idx = new Uint32Array(gn * gn * 6), first = new Uint32Array(BLOCKS * BLOCKS), count = new Uint32Array(BLOCKS * BLOCKS), box = new Float32Array(BLOCKS * BLOCKS * 4);
    const warp = (ix, iz, o) => {
      const px = (ix - half) * cell, pz = (iz - half) * cell, r = Math.hypot(px, pz);
      if (r <= linear) { o[0] = px; o[1] = pz; return; }
      const g = WARP_GROWTH ** Math.min((r - linear) / cell, 110), rw = linear + (cell * (g - 1)) / (WARP_GROWTH - 1);
      o[0] = (px * rw) / r; o[1] = (pz * rw) / r;
    };
    const p = [0, 0];
    let t = 0;
    for (let bz = 0; bz < BLOCKS; bz++) for (let bx = 0; bx < BLOCKS; bx++) {
      const b = bz * BLOCKS + bx, x0 = bx * size, x1 = Math.min(x0 + size, gn), z0 = bz * size, z1 = Math.min(z0 + size, gn);
      first[b] = t;
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        if (z === z0 || z === z1 || x === x0 || x === x1) { warp(x, z, p); minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
        if (z === z1 || x === x1) continue;
        const v0 = z * (gn + 1) + x, v1 = v0 + 1, v2 = v0 + gn + 1, v3 = v2 + 1;
        idx[t++] = v0; idx[t++] = v2; idx[t++] = v1; idx[t++] = v1; idx[t++] = v2; idx[t++] = v3;
      }
      count[b] = t - first[b];
      box.set([minX, minZ, maxX, maxZ], b * 4);
    }
    return { idx, first, count, box };
  };
  for (const q of [Q, { gridN: 656, cell: 0.28, linearCells: 229 }, { gridN: 418, cell: 0.55, linearCells: 116 }]) {
    const k = new now.SeaKernel(gpu(), kn, q, null, null);
    same('index buffer', gridBlocks(q.gridN, q.cell, q.linearCells).idx, Uint32Array.from(Array.from({ length: 16 }, (_, r) => [...k.k.indices(r)]).flat()));
    k.dispose();
  }
  const blocks = gridBlocks(Q.gridN, Q.cell, Q.linearCells), frustum = new THREE.Frustum(), box = new THREE.Box3(), M = new THREE.Matrix4();
  const cull = (cam, eye, ox, oz, occupied, yMin, yMax) => {
    const runs = [], bb = blocks.box, pad = 4;
    frustum.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cx = Math.floor(eye[0] / Q.cell + 0.5) * Q.cell + ox, cz = Math.floor(eye[2] / Q.cell + 0.5) * Q.cell + oz;
    for (let b = 0; b < BLOCKS * BLOCKS; b++) {
      box.min.set(cx + bb[b * 4] - pad, yMin, cz + bb[b * 4 + 1] - pad);
      box.max.set(cx + bb[b * 4 + 2] + pad, yMax, cz + bb[b * 4 + 3] + pad);
      if (!frustum.intersectsBox(box)) continue;
      if (occupied && !occupied(box.min.x, box.min.z, box.max.x, box.max.z)) continue;
      const f = blocks.first[b], k = runs.length;
      if (k && runs[k - 2] + runs[k - 1] === f) runs[k - 1] += blocks.count[b]; else runs.push(f, blocks.count[b]);
    }
    return runs;
  };

  // ---- the inland water's coarse grid, a made-up one
  const W = 90, H = 70, CELL = 160, X0 = -7000, Y1 = 5000, look = new Uint8Array(W * H).map(() => (rnd() < 0.12 ? 1 + Math.floor(rnd() * 5) : 0));
  const sum = new Uint32Array((W + 1) * (H + 1));
  for (let j = 0; j < H; j++) for (let i = 0, row = 0; i < W; i++) { row += look[j * W + i] ? 1 : 0; sum[(j + 1) * (W + 1) + i + 1] = sum[j * (W + 1) + i + 1] + row; }
  const col = (x) => Math.min(W, Math.max(0, Math.floor((x - X0) / CELL))), rowOf = (z) => Math.min(H, Math.max(0, Math.floor((Y1 + z) / CELL)));
  const occupied = (x0, z0, x1, z1) => {
    const i0 = col(x0), i1 = col(x1) + 1, j0 = rowOf(z0), j1 = rowOf(z1) + 1, V = W + 1, ia = Math.min(i0, W), ib = Math.min(i1, W), ja = Math.min(j0, H), jb = Math.min(j1, H);
    return sum[jb * V + ib] - sum[ja * V + ib] - sum[jb * V + ia] + sum[ja * V + ia] > 0;
  };

  // ---- the waves' layers, as vendor/ocean.js hands them on: 32-bit numbers, scrolling
  const RATIO = 0.62, layersAt = (time, k) => Array.from({ length: k }, (_, i) => {
    const l = 13 * RATIO ** i, tile = l * noise.wavesPerTile, a = 2.1 + (i % 3 - 1) * 0.3, f = Math.fround;
    return { dx: f(Math.cos(a)), dz: f(Math.sin(a)), invL: f(1 / tile), amp: f(0.18 * RATIO ** i), su: f(0.17 * i - time * Math.sqrt((9.81 * l) / (2 * Math.PI)) / tile), sv: f(0.31 * i) };
  });
  const rows = []; for (let j = 0; j < coast.h; j++) if (coast.rows[4 * j + 1] > coast.rows[4 * j]) rows.push(j);
  const spot = () => { const j = rows[Math.floor(rnd() * rows.length)], a = coast.rows[4 * j], e = coast.rows[4 * j + 1]; return [coast.bounds[0] + (a + rnd() * (e - a)) * coast.res, -(coast.bounds[3] - (j + 0.5) * coast.res)]; };
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 60000), tape = [];
  for (let walk = 0; walk < WALKS; walk++) {
    // as the host ran them
    const gw = gpu(), wc = new was.AccraCoast(gw, coast), chain = new was.ChainSim(gw, wc), field = new was.WaveField(gw, '', noise), inland = walk % 6 === 5;
    chain.cols = 160;
    const g = gpu(), sea = new now.SeaKernel(g, kn, Q, inland ? null : coast, inland ? { look, w: W, h: H, cell: CELL, x0: X0, y1: Y1 } : null);
    let origin = [NaN, NaN], coastT = 1, layers = [], time = rnd() * 500, tableRange = [-1e9, 1e9], last = null;
    let [x, z] = inland ? [X0 + rnd() * W * CELL, -Y1 + rnd() * H * CELL] : spot(), y = 1.7, hd = rnd() * 6.283, v = [0, 1.4, 14, 60, 0.3][walk % 5];
    const c4 = new Float32Array(4), params = { depth: 14 }, yMin = inland ? -30 : -60, yMax = inland ? 90 : 8;
    for (let fr = 0; fr < 420; fr++) {
      const dt = fr % 97 === 96 ? 0.18 : 0.004 + rnd() * 0.03, waveDt = fr % 50 > 45 ? 0 : dt;
      if (fr % 140 === 139) { if (rnd() < 0.5 && !inland) [x, z] = spot(); y = rnd() < 0.7 ? 1.7 : rnd() * 260; v = [0, 1.4, 14, 60, 0.3][Math.floor(rnd() * 5)]; }
      if (fr === 300) params.depth = 13;
      if (fr % 60 === 0) hd += (rnd() - 0.5) * 2;
      x += Math.cos(hd) * v * dt; z += Math.sin(hd) * v * dt;
      cam.position.set(x, y, z); cam.rotation.set(0.1 - rnd() * 0.9, hd, 0, 'YXZ'); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      time += waveDt;
      field.update(waveDt, 0.011, 0.9);
      const lvl = inland ? (fr % 30 < 4 ? NaN : 21.5) : 0;
      // ---- the frame as src/render/gpuocean/host.ts had it
      if (Number.isNaN(origin[0]) || Math.abs(x - origin[0]) > 800 || Math.abs(z - origin[1]) > 800) {
        origin = [Math.round(x / 1000) * 1000, Math.round(z / 1000) * 1000];
        if (!inland) { wc.origin = origin; wc.upload(); if (chain.juncWorld) for (let j = 0; j < 160; j++) chain.mainlandGeometry(j); }
        sea.setOrigin(...origin);
      }
      const [ox, oz] = origin, eye = [x - ox, y, z - oz];
      let film = 0;
      if (!inland) {
        coastT += dt;
        if (coastT > 0.3) { coastT = 0; const m = wc.follow(x, z); if (m === 'reset') { chain.zBase = 0; chain.key = ''; } else if (m !== null) chain.zBase += m; }
        if (wc.traced) {
          const t = wc.nearestMainArc(eye[0], eye[2]);
          wc.sampleMain(t, c4);
          if (Math.hypot(c4[0] - eye[0], y, c4[1] - eye[2]) < 200) { film = 140; tableRange = [Math.max(wc.range[0], t - film - 30), Math.min(wc.range[1], t + film + 30)]; }
        }
        if (film > 0 || !chain.juncWorld) chain.update(waveDt, params, (px, pz) => was.sampleWaveLevel(px, pz, noise, field, layers), eye[0], eye[2]);
        else chain.lastShift = 0;
      }
      const camDepth = lvl === lvl ? was.sampleWaveHeight(eye[0], eye[2], noise, field, layers) - (y - lvl) : -1e9, runs = cull(cam, eye, ox, oz, inland ? occupied : null, yMin, yMax);
      // ---- and in Rust
      const f = { dt, waveDt, depth: params.depth, camera: { x, y, z }, filmRange: 200, filmRadius: 140, level: lvl, yMin, yMax, viewProj: M.elements.slice(), copies: field.data.slice(), layers, tide: 0, off: NaN, calm: 0 };
      sea.frame(f); last = f;
      if (BENCH && !inland) tape.push({ f, eye, film });
      same('depth under the waves', [camDepth], [sea.camDepth]);
      same('blocks in view', runs, sea.runs);
      tally(inland ? 'inland frames' : film ? 'frames with the wash' : 'frames without', 1);
      if (!inland) {
        same('film', [film, ...(film ? [c4[0], c4[1], ...tableRange] : [])], [sea.film, ...(film ? [sea.filmX, sea.filmZ, ...sea.tableRange] : [])]);
        same('the waterline', wc.texels, sent(sea.tableTexture));
        if (film) {
          same('the window', [chain.tCamSnap, chain.zBase, chain.lastShift], [sea.wash.tCamSnap, sea.wash.zBase, sea.wash.lastShift]);
          { const t = sea.texture.sent; same('the wash, in 1/1024 m', Array.from(chain.texData.subarray(0, 160 * 64 * 4), (v) => Math.max(0, Math.min(65535, Math.trunc(Math.fround(Math.fround(Math.fround(v) + Math.fround(32 + 0.5 / 1024)) * 1024))))), Array.from(new Uint16Array(t.data.buffer, t.data.byteOffset + t.offset, 160 * 64 * 4))); }
        }
      }
      layers = layersAt(time, 8);
    }
    // the block for everyone else: the edge where the wash has it
    if (sea.film > 0) {
      const b = sea.block(true), tips = Float32Array.from({ length: 160 }, (_, j) => chain.texData[j * 256 + 2]);
      same('the edge in the sea block', tips, Float32Array.from({ length: 160 }, (_, j) => b[16 + j * 8 + 4]));
      let odd = 0;
      for (let j = 0; j < 160; j++) for (let i = 0; i < 64; i++) { const d = b[16 + 1280 + (j * 64 + i) * 2]; if (!(d >= 0 && d < 1.5)) odd++; }
      if (odd) { bad++; tally('depths out of reason in the block', odd); }
      // (asked for again, as everyone does every frame, it is still the frame's own: it came back with the tide at 0, 23 Dec 2026)
      // (without the surf nobody writes the tide's place in what the kernel is given, 100: sea.ts SURF)
      sea.f64[(sea.k.in_ptr() >> 3) + 100] = -0.354;
      sea.frame(last);
      const first = Float32Array.from(sea.block(true));
      same('the tide in the sea block', [Math.fround(-0.354)], [first[7]]);
      same('the sea block asked for twice', first, sea.block(true));
    }
    sea.dispose();
  }
  // ---- the water's level at one place (for a splash), with the surf: against the frame's own sum at the camera
  {
    const sea = new now.SeaKernel(gpu(), kn, Q, coast, null, true), [x, z] = spot(), o = [Math.round(x / 1000) * 1000, Math.round(z / 1000) * 1000];
    sea.setOrigin(...o);
    let worst = 0, high = 0;
    for (let k = 0; k < 400; k++) {
      const t = 5 + k * 0.1, off = k % 10 === 9 ? NaN : 4 + (k % 90), camera = { x: x + k * 0.3, y: 1.7, z: z - k * 0.2 };
      const copies = Float32Array.from({ length: 20 }, (_, i) => (i % 4 === 2 ? 1 / Math.sqrt(5) : i % 4 === 3 ? 0 : 0.13 * i - t * 0.01 * (i % 7)));
      sea.frame({ dt: 0.1, waveDt: 0.1, depth: 14, camera, filmRange: 200, filmRadius: 140, level: 0, yMin: -60, yMax: 8, boats: NO_BOATS, wakes: NO_WAKES, viewProj: M.elements.slice(), copies, layers: layersAt(t, 8), tide: 0.3, off, calm: 0 });
      const at = sea.level(camera.x, camera.z, off, 0);
      worst = Math.max(worst, Math.abs(at - (sea.camDepth + camera.y)));
      high = Math.max(high, at - sea.level(camera.x, camera.z, NaN, 0));
    }
    tally('levels at one place compared', 400);
    if (!(worst < 1e-9)) { bad++; tally(`the level at one place differs (worst ${worst.toExponential(1)})`, 1); }
    if (!(high > 0.1)) { bad++; tally('the level at one place has no surf in it', 1); }
    sea.dispose();
  }
  // ---- what floats
  const F = 8, lists = [7, 1, 12].map((k) => Float32Array.from({ length: k * F }, (_, i) => [rnd() * 3000, rnd() * 3000, Math.cos(i), Math.sin(i), 6 + rnd() * 6, 1 + rnd(), rnd() < 0.7 ? 0 : 1, rnd() * 5][i % F]));
  was.setWaveNoise(noise); await now.setWaveNoise(noise, wasm);
  const calm = lists.map((l) => Float32Array.from({ length: l.length / F }, () => (rnd() < 0.4 ? rnd() : 0)));
  for (const m of [was, now]) { m.setFloaters(3, lists); }
  for (let k = 0; k < 300; k++) {
    if (k === 40) for (const m of [was, now]) m.setCalm(3, calm);
    if (k === 200) for (const m of [was, now]) m.setFloaters(4, lists.slice(1));
    const t = 5 + k * 0.05, st = (o) => ({ ox: o, oz: 1000, copies: Float32Array.from({ length: 20 }, (_, i) => (i % 4 === 2 ? 1 / Math.sqrt(5) : i % 4 === 3 ? 0 : 0.13 * i - t * 0.01 * (i % 7))), layers: Float32Array.from(layersAt(t, 8).flatMap((l) => [l.dx, l.dz, l.invL, l.amp, l.su, l.sv])) });
    const a = [k < 200 ? 3 : 4, t, st(1000), k % 9 === 8 ? null : st(2000)], p = was.buoyStep(...a), q = now.buoyStep(...a);
    p.forEach((r, i) => { same('floaters', r.a, q[i].a); same('floaters\' rates', r.v, q[i].v); });
  }
  if (now.buoyStep(9, 1, null, null) !== null) { bad++; tally('an answer for another generation', 1); }
  for (const [k, v] of Object.entries(n)) console.log(`${k}: ${v.toLocaleString('en')}`);
  console.log(bad ? `NOT THE SAME: ${bad} comparisons differ` : 'the same to the bit');

  if (BENCH) {
    const frames = tape.filter((t) => t.film), gw = gpu(), wc = new was.AccraCoast(gw, coast), chain = new was.ChainSim(gw, wc), g = gpu(), sea = new now.SeaKernel(g, kn, Q, coast, null), t0 = frames[0];
    chain.cols = 160;
    const o = [t0.f.camera.x - t0.eye[0], t0.f.camera.z - t0.eye[2]];
    wc.origin = o; wc.follow(t0.f.camera.x, t0.f.camera.z); sea.setOrigin(...o);
    const one = (fn) => { const ms = []; for (let r = 0; r < 7; r++) { const a = performance.now(); for (let k = 0; k < 600; k++) fn(frames[k % Math.min(200, frames.length)]); ms.push(((performance.now() - a) / 600) * 1000); } return ms.sort((p, q) => p - q)[3]; };
    const ts = one((t) => {
      const e = t.eye; wc.sampleMain(wc.nearestMainArc(e[0], e[2]), new Float32Array(4));
      chain.update(0.0166, { depth: 14 }, (x, z) => was.sampleWaveLevel(x, z, noise, { data: t.f.copies }, t.f.layers), e[0], e[2]);
      was.sampleWaveHeight(e[0], e[2], noise, { data: t.f.copies }, t.f.layers); cull(cam, e, ...o, null, -60, 8);
    });
    const rs = one((t) => { t.f.waveDt = t.f.dt = 0.0166; sea.frame(t.f); });
    console.log(`a frame near the shore: ${ts.toFixed(0)} us in JavaScript, ${rs.toFixed(0)} us in Rust`);
  }
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);
