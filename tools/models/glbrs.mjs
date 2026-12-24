// The model editor's files in Rust (wasm/accra-model) against its TypeScript (src/editor/model/glb.ts readModelTs and
// writeOverlayTs), over every hand-built model (public/data/v1/landmarks/*.glb), each as it is and with its nodes moved,
// turned and scaled (evenly, then a different amount each axis: a sheared world matrix; glbcheck.mjs's copies):
//   read     readModel's objects and empties the same to the bit: every array's bytes, every number (Object.is)
//   write    writeOverlay's file the same to the byte: all objects; every other one; the largest moved 0.25 m (its
//            model-frame positions); none
//   again    each file written read back by both, the same
// and on files and objects made here for what the models never have: Uint8 and Uint32 indices, primitives without
// indices, points and lines, NaNs and zero normals, a primitive of more than 65535 vertices written (Uint32), texture
// coordinates on some primitives of an object only, a world with no inverse, an index past its vertices (both must
// throw the same words).
// Then, with --bench, each way timed over every file (a warm-up, then the median of --rounds, default 7).
//
//   npm run wasm -- model                      (after a change to the crate)
//   node tools/models/glbrs.mjs [name ...] [--bench] [--rounds=7] [--dir=public/data/v1/landmarks]
//
// Exits 1 if anything differs.
import { readdirSync, readFileSync } from 'node:fs';
import { glbBy, glbRsReady, readModel, readModelTs, writeOverlay, writeOverlayTs } from '../../src/editor/model/glb.ts';
import { readGlb } from './unzip.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
await glbRsReady(readFileSync(`${ROOT}src/wasm/model/accra_model_bg.wasm`));
if (glbBy() !== 'rs') { console.error('accra-model did not load'); process.exit(1); }

const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const jsonOf = (buf) => JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));

/** glbcheck.mjs turned: `buf` with its nodes moved, turned and scaled */
function turned(buf, uneven) {
  const j = jsonOf(buf), roots = new Set(j.scenes?.[j.scene ?? 0]?.nodes ?? []);
  const about = (x, y, z, deg) => { const k = Math.sin((deg * Math.PI) / 360) / Math.hypot(x, y, z); return [x * k, y * k, z * k, Math.cos((deg * Math.PI) / 360)]; };
  (j.nodes ?? []).forEach((n, i) => {
    const t = n.translation ?? [0, 0, 0];
    if (roots.has(i)) { n.translation = [t[0] + 37.5, t[1] - 2.25, t[2] + 141]; n.rotation = about(0.3, 0.9, 0.1, 40); n.scale = uneven ? [1.5, 0.75, 1.1] : [1.25, 1.25, 1.25]; }
    else { n.translation = [t[0] + 3, t[1] + 0.5, t[2] - 7]; n.rotation = about(0, 1, 0, 15); n.scale = uneven ? [0.8, 1.3, 1] : [0.8, 0.8, 0.8]; }
  });
  const text = Buffer.from(JSON.stringify(j)), jsonLen = Math.ceil(text.length / 4) * 4, bin = buf.subarray(20 + buf.readUInt32LE(12));
  const head = Buffer.alloc(20 + jsonLen, 0x20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(head.length + bin.length, 8); head.writeUInt32LE(jsonLen, 12); head.writeUInt32LE(0x4e4f534a, 16);
  text.copy(head, 20);
  return Buffer.concat([head, bin]);
}

/** where `a` and `b` first differ ('' : nowhere): typed arrays by their bytes, numbers by Object.is */
function diff(a, b, at = '') {
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.constructor !== b.constructor) return `${at}: ${a?.constructor?.name} against ${b?.constructor?.name}`;
    if (Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength))) {
      let i = 0;
      while (i < a.length && Object.is(a[i], b[i])) i++;
      return `${at}[${i}]: ${a[i]} against ${b[i]} (${a.length} and ${b.length} long)`;
    }
    return '';
  }
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b) ? '' : `${at}: ${a} against ${b}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${at}: an array against not`;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = diff(a[k], b[k], `${at}.${k}`); if (d) return d; }
  return '';
}

const overlayOf = (o, as = {}) => ({ name: o.name, meshName: o.meshName, parent: o.path[0] ?? null, mesh: o.mesh, mats: o.mats, uvBox: o.uvBox, trs: o.trs, world: o.world, inst: o.inst, ...as });
const bytesDiff = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  if (!Buffer.compare(x, y)) return '';
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return `byte ${i} of ${x.length} and ${y.length}`;
};

function check(buf) {
  const fails = [];
  let ts, rs;
  try { ts = readModelTs(ab(buf)); } catch (e) { ts = e; }
  try { rs = readModel(ab(buf)); } catch (e) { rs = e; }
  if (ts instanceof Error || rs instanceof Error) {
    if (!(ts instanceof Error && rs instanceof Error && ts.message === rs.message)) fails.push(`read: ${ts.message ?? 'read'} against ${rs.message ?? 'read'}`);
    return fails;
  }
  const d = diff(ts, rs, 'read');
  if (d) fails.push(d);
  const largest = ts.objects.reduce((m, o) => (!o.inst && (!m || o.nSrc > m.nSrc) ? o : m), null);
  const moved = (o) => { const pos = new Float32Array(o.mesh.pos); for (let i = 0; i < pos.length; i += 3) pos[i] += 0.25; return overlayOf(o, { mesh: { ...o.mesh, pos } }); };
  const cases = [
    ['all', ts.objects.map((o) => overlayOf(o))],
    ['every other', ts.objects.filter((_, i) => i % 2).map((o) => overlayOf(o))],
    ['largest moved', largest ? [moved(largest)] : []],
    ['none', []],
  ];
  for (const [how, objs] of cases) {
    let a, b;
    try { a = writeOverlayTs(objs); } catch (e) { a = e; }
    try { b = writeOverlay(objs); } catch (e) { b = e; }
    if (a instanceof Error || b instanceof Error) {
      if (!(a instanceof Error && b instanceof Error && a.message === b.message)) fails.push(`write ${how}: ${a.message ?? 'written'} against ${b.message ?? 'written'}`);
      continue;
    }
    const w = bytesDiff(a, b);
    if (w) { fails.push(`write ${how}: ${w}`); continue; }
    const r = diff(readModelTs(a), readModel(b), `again ${how}`);
    if (r) fails.push(r);
  }
  return fails;
}

// ------------------------------------------------------------------------------------------------ made here
/** a GLB of `json` over the binary chunk `parts` (each on a 4-byte boundary; views made, one a part) */
function glbOf(json, parts) {
  let size = 0;
  json.bufferViews = parts.map((p) => { const v = { buffer: 0, byteOffset: size, byteLength: p.byteLength }; size += Math.ceil(p.byteLength / 4) * 4; return v; });
  json.buffers = [{ byteLength: size }];
  const bin = Buffer.alloc(size);
  parts.forEach((p, i) => Buffer.from(p.buffer, p.byteOffset, p.byteLength).copy(bin, json.bufferViews[i].byteOffset));
  const text = Buffer.from(JSON.stringify(json)), jsonLen = Math.ceil(text.length / 4) * 4;
  const head = Buffer.alloc(28 + jsonLen, 0x20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(head.length + size, 8); head.writeUInt32LE(jsonLen, 12); head.writeUInt32LE(0x4e4f534a, 16);
  text.copy(head, 20); head.writeUInt32LE(size, 20 + jsonLen); head.writeUInt32LE(0x004e4942, 24 + jsonLen);
  return Buffer.concat([head, bin]);
}
let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
/** a grid of quads `w` x `h`, with a NaN and a zero normal among them */
function grid(w, h) {
  const P = [], N = [], T = [], I = [];
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { P.push(x * 0.5, rnd() * 0.1, y * 0.5); const a = rnd() - 0.5; N.push(a, 1, -a); T.push(x / w * 3 - 1, y / h); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y * (w + 1) + x; I.push(v, v + w + 1, v + 1, v + 1, v + w + 1, v + w + 2); }
  N[3] = N[4] = N[5] = 0; N[7] = NaN; P[10] = NaN;
  return { P: new Float32Array(P), N: new Float32Array(N), T: new Float32Array(T), I };
}
function made() {
  const g = grid(6, 5), n = g.P.length / 3, acc = (view, componentType, count, type) => ({ bufferView: view, componentType, count, type });
  const parts = [g.P, g.N, g.T, new Uint8Array(g.I), new Uint32Array(g.I), new Uint16Array(g.I)];
  const accessors = [acc(0, 5126, n, 'VEC3'), acc(1, 5126, n, 'VEC3'), acc(2, 5126, n, 'VEC2'), acc(3, 5121, g.I.length, 'SCALAR'), acc(4, 5125, g.I.length, 'SCALAR'), acc(5, 5123, g.I.length, 'SCALAR')];
  const materials = [{ name: 'op_render_c0a080_r60_m20' }, { name: 'gl_33aaff' }, { name: 'mu_tiles' }, { name: 'not a look' }];
  const prim = (indices, material, tex, mode) => ({ attributes: { POSITION: 0, NORMAL: 1, ...(tex ? { TEXCOORD_0: 2 } : {}) }, ...(indices !== undefined ? { indices } : {}), ...(material !== undefined ? { material } : {}), ...(mode !== undefined ? { mode } : {}) });
  const meshes = [
    { name: 'eight', primitives: [prim(3, 0, true), prim(4, 1, false), prim(undefined, 2, true), prim(5, 3, false), prim(5, undefined, false, 1), prim(4, 0, false, 0)] },
    { name: 'plain', primitives: [prim(undefined, undefined, false)] },
  ];
  const nodes = [
    { name: 'root', children: [1, 2], translation: [1, 2, 3], rotation: [0.1, 0.7, 0.1, 0.7], scale: [2, 0.5, 1] },
    { name: 'a', mesh: 0, scale: [0, 1, 1] },
    { name: 'a', mesh: 1, translation: [-4, 0, 9], children: [3] },
    { name: 'empty' },
  ];
  const ok = glbOf({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, materials, accessors }, parts);
  const bad = glbOf({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }], accessors: [acc(0, 5126, 3, 'VEC3'), acc(1, 5126, 3, 'VEC3'), acc(2, 5123, 3, 'SCALAR')] },
  [new Float32Array(9), new Float32Array(9), new Uint16Array([0, 1, 3])]);
  return [['made: Uint8, Uint32, none, points, lines, NaN, a zero scale', ok], ['made: an index past its vertices', bad]];
}
/** overlay objects made here: a big grid (more than 65535 vertices after the weld, so Uint32), its texture coordinates
 *  through a box, a sheared world, instances; and one whose world has no inverse */
function madeOverlays() {
  const w = 300, h = 240, nv = (w + 1) * (h + 1), pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), uv = new Uint16Array(nv * 2), pm = new Uint8Array(nv * 2);
  for (let v = 0; v < nv; v++) { pos.set([v % (w + 1), rnd(), Math.floor(v / (w + 1))], v * 3); nrm.set([Math.round(rnd() * 60), 120, -Math.round(rnd() * 60)], v * 3); uv.set([(rnd() * 65535) | 0, (rnd() * 65535) | 0], v * 2); pm[v * 2] = v % 3; }
  nrm.set([0, 0, 0], 0);
  const idx = new Uint32Array(w * h * 6);
  let k = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y * (w + 1) + x; idx.set([v, v + w + 1, v + 1, v + 1, v + w + 1, v + w + 2], k); k += 6; }
  const world = [1.5, 0.2, 0, 0, -0.3, 0.8, 0.1, 0, 0, 0.4, 1.2, 0, 10, -3, 7, 1];
  const big = { name: 'big', meshName: 'big', parent: null, mesh: { pos, nrm, col: new Uint8Array(nv * 4), pm, uv, idx }, mats: ['op_x_ff0000_r20', '', 'gl_00ff00'], uvBox: [-1, 0.25, 3, 0.5],
    trs: { t: [10, -3, 7], r: [0, 0, 0, 1], s: [1, 1, 1] }, world, inst: null };
  const small = { ...big, name: 'inst', mesh: { ...big.mesh, idx: idx.subarray(0, 600) }, world: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    inst: { t: new Float32Array([1, 2, 3, 4, 5, 6]), r: null, s: new Float32Array([1, 2, 3, 4, 5, 6]), count: 2 } };
  const flat = { ...big, name: 'flat', world: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
  const tooFar = { ...small, name: 'far', inst: null, mesh: { ...small.mesh, idx: new Uint32Array([0, 1, nv]) } };
  return [['made: big, sheared, Uint32, instances', [big, small, { ...small, name: 'inst 2' }]], ['made: no inverse', [flat]], ['made: past its vertices', [tooFar]]];
}

const args = process.argv.slice(2), dir = (args.find((a) => a.startsWith('--dir=')) ?? `--dir=${ROOT}public/data/v1/landmarks`).slice(6);
const bench = args.includes('--bench'), rounds = +(args.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 7);
const only = args.filter((a) => !a.startsWith('--')).map((a) => a.replace(/\.glb$/, ''));
const files = readdirSync(dir).filter((f) => f.endsWith('.glb') && (!only.length || only.includes(f.slice(0, -4)))).sort();
let failed = 0, bytes = 0;
const bufs = [];
for (const f of files) {
  const buf = readGlb(`${dir}/${f}`);
  bytes += buf.length;
  const fails = [];
  for (const [how, b] of [['as it is', buf], ['turned', turned(buf, false)], ['turned and scaled unevenly', turned(buf, true)]]) {
    try { fails.push(...check(b).map((w) => `${how}: ${w}`)); } catch (e) { fails.push(`${how}: stopped: ${e.stack ?? e}`); }
    bufs.push(b);
  }
  if (fails.length) failed++;
  console.log(`${fails.length ? 'FAIL' : 'ok  '} ${f.slice(0, -4)}`);
  for (const w of fails.slice(0, 6)) console.log(`       ${w}`);
}
for (const [how, buf] of made()) {
  let fails;
  try { fails = check(buf); } catch (e) { fails = [`stopped: ${e.stack ?? e}`]; }
  if (fails.length) failed++;
  console.log(`${fails.length ? 'FAIL' : 'ok  '} ${how}`);
  for (const w of fails.slice(0, 6)) console.log(`       ${w}`);
}
for (const [how, objs] of madeOverlays()) {
  let a, b;
  try { a = Buffer.from(writeOverlayTs(objs)); } catch (e) { a = e; }
  try { b = Buffer.from(writeOverlay(objs)); } catch (e) { b = e; }
  let why = '';
  if (a instanceof Error || b instanceof Error) why = a.message === b.message && a instanceof Error && b instanceof Error ? '' : `${a.message ?? 'written'} against ${b.message ?? 'written'}`;
  else why = bytesDiff(a, b) || diff(readModelTs(ab(a)), readModel(ab(b)), 'again');
  if (why) failed++;
  console.log(`${why ? 'FAIL' : 'ok  '} ${how}${a instanceof Error ? ` (both: ${a.message})` : ` (${(a.length / 1024).toFixed(0)} KB)`}`);
  if (why) console.log(`       ${why}`);
}
console.log(`\n${files.length} models (${(bytes / 1048576).toFixed(1)} MB), each as it is, turned, and turned and scaled unevenly: `
  + `${failed ? `${failed} DIFFER` : 'Rust and TypeScript the same to the bit'} (read; written: all, every other, the largest moved, none; read again)`);

if (bench) {
  // each way over every file (the three forms), the median of `rounds` after a warm-up; the editor's own work: one
  // file read when a model opens, its objects written on Save
  const models = bufs.map((b) => readModelTs(ab(b))), overlays = models.map((m) => m.objects.map((o) => overlayOf(o)));
  const ins = bufs.map(ab);
  const time = (fn) => {
    fn();
    const t = [];
    for (let r = 0; r < rounds; r++) { const t0 = performance.now(); fn(); t.push(performance.now() - t0); }
    return t.sort((x, y) => x - y)[t.length >> 1];
  };
  const big = bufs.reduce((m, b, i) => (b.length > bufs[m].length ? i : m), 0);
  const rows = [
    ['read, every file', () => { for (const b of ins) readModelTs(b); }, () => { for (const b of ins) readModel(b); }],
    ['write, every file', () => { for (const o of overlays) writeOverlayTs(o); }, () => { for (const o of overlays) writeOverlay(o); }],
    [`read, the largest (${(bufs[big].length / 1048576).toFixed(1)} MB)`, () => readModelTs(ins[big]), () => readModel(ins[big])],
    ['write, the largest', () => writeOverlayTs(overlays[big]), () => writeOverlay(overlays[big])],
  ];
  console.log(`\nbench: median of ${rounds} after a warm-up, Node ${process.version}, ${bufs.length} files (${files.length} models x 3 forms)`);
  for (const [what, ts, rs] of rows) {
    const a = time(ts), b = time(rs);
    console.log(`  ${what.padEnd(34)} TypeScript ${a.toFixed(1).padStart(7)} ms   Rust ${b.toFixed(1).padStart(7)} ms   ${(a / b).toFixed(2)}x`);
  }
}
process.exit(failed ? 1 : 0);
