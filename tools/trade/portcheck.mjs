// What the markets' TypeScript worked out until 20 Dec 2026 against the Rust that took it over, on the city's own stands
// and ground, bit for bit; then timed both ways: the ground under stands seen for the first time, a block's solids stood on
// it, the stands a car knocked loose, the grass's boxes. (The hawkers' stores, src/render/tradeLoads.ts `stores`, were
// tried too: at most 32 numbers compared, 14 ns in TypeScript, 63 with the call into wasm, so they stay.)
//   node tools/trade/portcheck.mjs <folder with the accra-trade build as it was> [--bench] [--data=<folder with the trade.bin,
// tradeKinds.json and stands.bin of that time: a build cannot read tables newer than itself>]
import { createServer } from 'vite';
import { rolldown } from 'rolldown';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import * as THREE from 'three';
import { terrainOf } from '../terrain/terrain.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, OLD = resolve(process.argv[2]), BENCH = process.argv.includes('--bench');
const tmp = mkdtempSync(join(tmpdir(), 'tradeport-'));
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
let bad = 0;
const DATA = process.argv.find((a) => a.startsWith('--data='))?.slice(7);
const bits = (a) => new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2);
function same(name, n, a, b) {
  let d = a.length === b.length ? 0 : -1;
  if (!d) { const p = bits(a), q = bits(b); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) d++; }
  if (d || !n) bad++;
  console.log(`${name}: ${n} compared, ${a.length} numbers, ${d < 0 ? `lengths differ (${a.length}, ${b.length})` : `${d} differ`}`);
}
let seed = 11;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
/** the median of 15 rounds (ns an item), after as many to warm */
function ns(f, items) {
  const t = [];
  for (let r = 0; r < 30; r++) { const t0 = performance.now(); f(); if (r >= 15) t.push(performance.now() - t0); }
  return (t.sort((a, b) => a - b)[7] * 1e6) / items;
}
const rows = [];
const bench = (name, items, was, now) => { if (BENCH) { const a = ns(was, items), b = ns(now, items), c = ns(was, items), d = ns(now, items); rows.push([name, Math.min(a, c), Math.min(b, d)]); } };

try {
  const { terrain: T, manifest } = await terrainOf(vite, ROOT), { frame } = manifest;
  writeFileSync(join(tmp, 'in.ts'), `export * from '${ROOT}src/gen/terrainSampler'; export { initGround } from '${ROOT}src/gen/groundKernel';`);
  const bun = await rolldown({ input: join(tmp, 'in.ts'), logLevel: 'silent' });
  await bun.write({ file: join(tmp, 'g.mjs'), format: 'esm' });
  const G = await import(join(tmp, 'g.mjs'));
  await G.initGround(readFileSync(join(ROOT, 'src/wasm/ground/accra_ground_bg.wasm')));
  const terrain = new G.TerrainSampler(T), bed = new G.RoadBed(T.detail.bounds);
  for (let i = 0; i < bed.gx; i++) for (let j = 0; j < bed.gy; j++) if ((i + j) % 3 === 0) bed.set(i, j, Float32Array.from({ length: 4096 }, () => rnd() * 0.2 - 0.1));
  terrain.bed = bed;

  // the stands, in the build as it was and as it is
  const buf = readFileSync(DATA ? join(DATA, 'trade.bin') : join(ROOT, 'public/textures/trade.bin'));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), u = new DataView(ab), [nm, nr, np, nc] = [4, 8, 12, 16].map((o) => u.getUint32(o, true));
  let o = 20 + nm * 16;
  const floats = (n) => { const f = new Float32Array(ab, o, n); o += n * 4; return f; };
  const recipes = floats(nr * 32), pieces = floats(np * 20), colours = floats(nc), K = JSON.parse(readFileSync(DATA ? join(DATA, 'tradeKinds.json') : join(ROOT, 'src/render/tradeKinds.json'), 'utf8')).kinds;
  const solids = new Float32Array(K.flatMap((k, i) => (k.solid ?? []).flatMap((b) => [i, ...b])));
  const city = new Uint8Array(readFileSync(DATA ? join(DATA, 'stands.bin') : join(ROOT, 'public/data/v1/stands.bin')));
  const load = async (dir) => {
    const m = await import(join(dir, 'accra_trade.js')), w = m.initSync({ module: readFileSync(join(dir, 'accra_trade_bg.wasm')) });
    return { make: () => { const t = new m.Trade(nm, recipes, pieces, colours); t.set_solids(solids); t.set_city_file(city); return t; }, mem: w.memory };
  };
  const was = await load(OLD), now = await load(join(ROOT, 'src/wasm/trade'));
  const b0 = frame.detail, c = frame.chunk, W = b0[2] - b0[0], H = b0[3] - b0[1];

  // every block with stands in it
  const ref = was.make(), blocks = [];
  for (let i = 0; i < W / c; i++) for (let j = 0; j < H / c; j++) {
    const x = b0[0] + i * c, y = b0[1] + j * c, r = ref.city_solids(x, y, x + c, y + c, 12);
    if (r.length) blocks.push({ i, j, x: x + c / 2, y: y + c / 2, r });
  }
  const n = blocks.reduce((s, b) => s + b.r.length / 14, 0);
  console.log(`${n} solids in ${blocks.length} blocks`);

  // ---- the ground: the points themselves, one lookup each against a batch
  const P = new Float64Array(blocks.flatMap((b) => Array.from({ length: b.r.length / 14 }, (_, k) => [b.r[k * 14 + 12], b.r[k * 14 + 13]]).flatMap(([x, y]) => [x - 1, y - 1, x + 1, y - 1, x - 1, y + 1, x + 1, y + 1])));
  const A = new Float64Array(P.length / 2), B = new Float64Array(P.length / 2), mesh = new G.MeshGround(terrain), ASK = 512;
  const one = () => { for (let i = 0; i < A.length; i++) A[i] = terrain.drawnAt(P[i * 2], P[i * 2 + 1]); };
  const many = () => { for (let k = 0; k < B.length; k += ASK) { const e = Math.min(B.length, k + ASK); B.subarray(k, e).set(mesh.heights(P.subarray(k * 2, e * 2))); } };
  one(); many();
  same('ground under the stands', A.length, A, B);
  bench('ground under a stand (four points)', A.length / 4, one, many);

  // ---- a block's solids stood on the ground
  const M = blocks.map((b) => new G.MeshGround(terrain, bed));
  const stoodWas = (recs, drawn, cx, cy) => {
    for (let o = 0; o + 13 < recs.length; o += 14) {
      if (recs[o + 11]) {
        const x = recs[o + 12], y = recs[o + 13];
        recs[o + 3] += (drawn.at(x - 1, y - 1) + drawn.at(x + 1, y - 1) + drawn.at(x - 1, y + 1) + drawn.at(x + 1, y + 1)) / 4;
      }
      recs[o + 1] -= cx; recs[o + 2] -= cy;
      recs[o + 11] = recs[o + 12] = recs[o + 13] = 0;
    }
    return recs;
  };
  const join2 = (l) => { const f = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of l) { f.set(a, k); k += a.length; } return f; };
  const sw = () => blocks.map((b, k) => stoodWas(b.r.slice(), M[k], b.x, b.y)), sn = () => blocks.map((b, k) => { const r = b.r.slice(); M[k].k.stand(r, b.x, b.y); return r; });
  same('solids stood on it', n, join2(sw()), join2(sn()));
  bench('a solid stood on the ground', n, sw, sn);

  // ---- the loose ones: the page's as it was (src/render/trade.ts debrisMesh `place`), the kernel's
  const mk = () => { const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.Material(), 16), inst = new THREE.InstancedBufferAttribute(new Float32Array(64), 4); return { m, inst }; };
  const tw = was.make(), tn = now.make(), a = mk(), b = mk();
  const looks = new Map(), Mx = new THREE.Matrix4(), S3 = new THREE.Vector3(), off = new THREE.Vector3();
  const placeWas = (i, at, q, rec, o) => {
    const key = `${rec[o + 8]},${rec[o + 11]}`;
    let l = looks.get(key);
    if (!l) { if (looks.size > 64) looks.clear(); l = tw.knock(rec[o + 8], rec[o + 11]); looks.set(key, l); }
    if (!l.length) { a.m.setMatrixAt(i, Mx.makeScale(0, 0, 0)); a.inst.setXYZW(i, 0, 0, 0, 0); return; }
    off.set(-l[1], -l[2], -l[3]).multiplyScalar(l[4]).applyQuaternion(q).add(at);
    a.m.setMatrixAt(i, Mx.compose(off, q, S3.setScalar(l[4])));
    a.inst.setXYZW(i, l[5], l[6], l[7], l[8]);
  };
  let v = new Float32Array(now.mem.buffer, tn.loose_ptr(), 16), w = new Float32Array(now.mem.buffer, tn.loose_ptr() + 64, 4);
  const mats = b.m.instanceMatrix.array, insts = b.inst.array;
  const placeNow = (i, at, q, rec, o) => {
    tn.loose(rec[o + 8], rec[o + 11], at.x, at.y, at.z, q.x, q.y, q.z, q.w);
    if (v.buffer !== now.mem.buffer) { const p = tn.loose_ptr(); v = new Float32Array(now.mem.buffer, p, 16); w = new Float32Array(now.mem.buffer, p + 64, 4); }
    mats.set(v, i * 16); insts.set(w, i * 4);
  };
  const body = (b, k) => { const r = new Float32Array(12); r[8] = b.r[k * 14 + 1]; r[11] = b.r[k * 14 + 2]; return { rec: r, at: new THREE.Vector3(rnd() * 900 - 450, rnd() * 60, rnd() * 900 - 450), q: new THREE.Quaternion(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize() }; };
  const bodies = blocks.flatMap((b) => Array.from({ length: b.r.length / 14 }, (_, k) => body(b, k)));
  bodies.push({ ...bodies[0], rec: new Float32Array(12).fill(99999) });
  const LA = [], LB = [];
  for (const q of bodies) { placeWas(3, q.at, q.q, q.rec, 0); placeNow(3, q.at, q.q, q.rec, 0); LA.push(a.m.instanceMatrix.array.slice(48, 64), a.inst.array.slice(12, 16)); LB.push(mats.slice(48, 64), insts.slice(12, 16)); }
  same('loose stands drawn', bodies.length, join2(LA), join2(LB));
  const few = bodies.slice(0, 16), lw = () => { for (let r = 0; r < 2000; r++) for (let i = 0; i < 16; i++) placeWas(i, few[i].at, few[i].q, few[i].rec, 0); }, ln = () => { for (let r = 0; r < 2000; r++) for (let i = 0; i < 16; i++) placeNow(i, few[i].at, few[i].q, few[i].rec, 0); };
  bench('a loose stand, a frame', 32000, lw, ln);

  // ---- the grass's boxes: the ground given first, so that they have one (stands none of which was knocked down above)
  const gw = was.make(), gn = now.make();
  const ground = (t, mem) => { const n = t.asked(); if (n) { const at = new Float64Array(mem.buffer, t.points_ptr(), n * 8), xy = at.slice(); new Float64Array(mem.buffer, t.heights_ptr(), n * 4).set(mesh.heights(xy)); t.grounded(); } return n; };
  const view = new Float32Array(33), at = [...blocks].sort((p, q) => q.r.length - p.r.length).slice(0, 60);
  for (const t of [[gw, was.mem], [gn, now.mem]]) for (const p of at) for (let k = 0; k < 40; k++) { t[0].select(view, p.x, 5, -p.y, 30, 100, 280, 12); if (!ground(...t)) break; }
  const CAP = 512, ga = new Float32Array(CAP * 4), gb = new Float32Array(CAP * 4), na = new Float32Array(CAP * 4), nbb = new Float32Array(CAP * 4);
  // (a build from after the port, 20 Dec 2026, gives them as the kernel lays them out now: its own output is compared)
  { const f = (t) => join2(at.map((p) => t.press_boxes(p.x, p.y, 120, 512))), q = f(gw), z = f(gn); same("the grass's boxes, build against build", q.length / 8, q, z); }
  const pressWas = (p) => {
    const bx = gw.press_boxes(p.x, p.y, 120, CAP), n = bx.length / 8;
    for (let i = 0; i < n; i++) {
      const k = i * 8;
      ga[i * 4] = bx[k]; ga[i * 4 + 1] = bx[k + 1]; ga[i * 4 + 2] = bx[k + 2];
      gb[i * 4] = bx[k + 3]; gb[i * 4 + 1] = bx[k + 4]; gb[i * 4 + 2] = bx[k + 6]; gb[i * 4 + 3] = bx[k + 5];
    }
    return n;
  };
  const pressNow = (p) => { const s = gn.press_boxes(p.x, p.y, 120, CAP), n = s.length / 8; na.set(s.subarray(0, n * 4)); nbb.set(s.subarray(n * 4)); return n; };
  const GA = [], GB = [];
  let boxes = 0;
  for (const p of at) { const n = pressWas(p), m = pressNow(p); boxes += n; GA.push(ga.slice(0, n * 4), gb.slice(0, n * 4)); GB.push(na.slice(0, m * 4), nbb.slice(0, m * 4)); }
  same('the grass\'s boxes', boxes, join2(GA), join2(GB));
  bench('the grass\'s boxes, one', boxes * 20, () => { for (let r = 0; r < 20; r++) for (const p of at) pressWas(p); }, () => { for (let r = 0; r < 20; r++) for (const p of at) pressNow(p); });
  for (const [name, x, y] of rows) console.log(`${name}: ${x.toFixed(0)} -> ${y.toFixed(0)} ns (${(x / y).toFixed(2)} x)`);
} finally { await vite.close(); rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} CHECKS FAILED` : 'all the same');
process.exit(bad ? 1 : 0);
