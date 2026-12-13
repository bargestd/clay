// What the Wardrobe's Node tools share (PROMPT §13 Phase 0): the bodies, the body contract, mesh helpers, and small
// writers for pictures (PNG) and meshes (OBJ, GLB). Nothing installed: Node's own zlib, Clay's rolldown for the
// TypeScript (ts_hooks.mjs), and Adam's own src/human code.
//   - bodies(): the Wardrobe's bodies, baked by the crate (wasm/accra-human/examples/wardrobe_bodies.rs) into
//     .cache/human/wardrobe-bodies.bin, rebaked when the pack or the example is newer;
//   - body(b): one body with the base mesh's triangles, vertex normals, the contract's labels, base-layer field and
//     landmarks;
//   - render()/sheet()/png(): an orthographic z-buffer picture with Lambert shading. It is the checks' picture, not the
//     look-check's (that is the sandbox's job). Every body is drawn wearing the built-in base layer (W12: always on a
//     minor; drawn on adults too so the sheets are alike).
import '../ts_hooks.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { here } from '../../clay.mjs';

const C = await import(new URL(`file://${here('src/human/contract.ts')}`).href);
const { readBase, baseTriangles } = await import(new URL(`file://${here('src/human/hair/head.ts')}`).href);
export const { TriIndex, BODY_REGIONS, LANDMARKS, ADULT_AGE } = C;

export const PACK = here('public/data/v1/npc/human');
export const CACHE = here('.cache/human');
export const OUT_DOCS = here('docs/adam/wardrobe');
const BODIES = `${CACHE}/wardrobe-bodies.bin`;
const EXAMPLE = here('wasm/accra-human/examples/wardrobe_bodies.rs');

/** the age bands (W11; the crate's wardrobe::AGE_BANDS and REFERENCE_AGE) */
export const BANDS = ['infant', 'child', 'teen', 'adult'];
export const REFERENCE_AGE = { infant: 1, child: 6, teen: 14, adult: 30 };

const ab = (f) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

// ---- the base mesh and the contract (read once)
const base = readBase(ab(`${PACK}/base.bin`));
const { tri: TRI } = baseTriangles(base);
const contractJson = JSON.parse(readFileSync(`${PACK}/contract.json`, 'utf8'));
const contract = C.readContractBin(ab(`${PACK}/contract.bin`), contractJson);
export const N = base.n;
/** the base mesh at rest (MakeHuman's default body, our frame): what MakeHuman's assets were made on */
export const BASE_POS = base.pos;
export { TRI, contract };
export const REGION = Object.fromEntries(contractJson.regions.map((r, i) => [r, i]));

/** the bodies the crate baked: [{label, group, pos}] (group 0 the references, 1 the §14 matrix, 2/3 the age sweeps) */
export function bodies() {
  const stale = !existsSync(BODIES) || [EXAMPLE, `${PACK}/base.bin`, `${PACK}/human.json`]
    .some((f) => statSync(f).mtimeMs > statSync(BODIES).mtimeMs);
  if (stale) {
    mkdirSync(CACHE, { recursive: true });
    execFileSync('cargo', ['run', '--release', '--locked', '-q', '--example', 'wardrobe_bodies', '--', BODIES],
      { cwd: here('wasm/accra-human'), stdio: ['ignore', 'inherit', 'inherit'] });
  }
  const buf = readFileSync(BODIES), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = dv.getUint32(0, true), n = dv.getUint32(4, true);
  if (n !== N) throw new Error(`wardrobe-bodies.bin: ${n} vertices, the base has ${N}`);
  let o = 8;
  const out = [];
  for (let i = 0; i < count; i++) {
    const len = dv.getUint32(o, true); o += 4;
    const label = buf.subarray(o, o + len).toString('utf8'); o += len;
    const group = dv.getUint32(o, true); o += 4;
    const pos = new Float32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + 12 * n)); o += 12 * n;
    out.push({ label, group, pos });
  }
  return out;
}

/** the reference body of each band (W1), as body() */
export function references() {
  const all = bodies();
  return Object.fromEntries(BANDS.map((band) => {
    const b = all.find((x) => x.group === 0 && x.label.startsWith(`ref ${band} `));
    if (!b) throw new Error(`no reference body for ${band}`);
    return [band, body(b.pos, { label: b.label, band, age: REFERENCE_AGE[band] })];
  }));
}

/** Bespoke D5 (ADR-0029): a band's reference at a sex. 0.5 is the band's own (references()); the teen and adult bands
 *  have one at sex 0 (the women's line is cut on it) and at 1 (the men's), baked by wardrobe_bodies.rs */
export const SEXED = { 0: 'women', 1: 'men' };
const sexed = new Map();
export function referenceAt(band, sex = 0.5) {
  if (sex === 0.5) return references()[band];
  const k = `${band}@${sex}`;
  if (!sexed.has(k)) {
    const b = bodies().find((x) => x.group === 0 && x.label.startsWith(`ref ${SEXED[sex]} ${band} `));
    if (!b) throw new Error(`no ${band} reference at sex ${sex}`);
    sexed.set(k, body(b.pos, { label: b.label, band, age: REFERENCE_AGE[band], sex }));
  }
  return sexed.get(k);
}

/** a body: positions with the base's triangles, vertex normals, labels, base-layer field, landmarks, a closest-point
 *  index */
export function body(pos, meta = {}) {
  const normals = vertexNormals(pos, TRI);
  const landmarks = {};
  for (const name of LANDMARKS) landmarks[name] = C.landmarkAt(contractJson.landmarks[name], pos);
  return { ...meta, pos, tri: TRI, normals, labels: contract.labels, field: contract.baseLayer, landmarks, index: new TriIndex(pos, TRI) };
}

// ---- small vector helpers (arrays of 3): vec.mjs's, which the browser can load too (footwear.mjs)
import { add, sub, mul, dot, cross, len, unit, lerp, vget } from './vec.mjs';
export { add, sub, mul, dot, cross, len, unit, lerp, vget };

export function vertexNormals(P, T) {
  const n = P.length / 3, out = new Float32Array(n * 3);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { out[v] += nx; out[v + 1] += ny; out[v + 2] += nz; }
  }
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]) || 1;
    out[v * 3] /= l; out[v * 3 + 1] /= l; out[v * 3 + 2] /= l;
  }
  return out;
}

/** edges used by one triangle only, chained into loops (vertex ids, in order) */
export function boundaryLoops(T) {
  const count = new Map(), next = new Map();
  const key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = T[i + k], b = T[i + (k + 1) % 3], e = key(a, b);
    count.set(e, (count.get(e) ?? 0) + 1);
  }
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = T[i + k], b = T[i + (k + 1) % 3];
    if (count.get(key(a, b)) === 1) next.set(a, b);
  }
  const loops = [], seen = new Set();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = [];
    for (let v = s; v !== undefined && !seen.has(v); v = next.get(v)) { seen.add(v); loop.push(v); }
    loops.push(loop);
  }
  return loops.sort((a, b) => b.length - a.length);
}

/** whether every edge is shared by exactly two triangles (a closed surface) */
export function closed(T) {
  const count = new Map();
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = T[i + k], b = T[i + (k + 1) % 3], e = a < b ? a * 4194304 + b : b * 4194304 + a;
    count.set(e, (count.get(e) ?? 0) + 1);
  }
  for (const c of count.values()) if (c !== 2) return false;
  return true;
}

/** connected components by shared vertices: a component id per vertex, and the count */
export function components(n, T) {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let i = 0; i < T.length; i += 3) {
    const a = find(T[i]), b = find(T[i + 1]), c = find(T[i + 2]);
    parent[b] = a; parent[find(c)] = a;
  }
  const id = new Int32Array(n).fill(-1), map = new Map();
  for (let v = 0; v < n; v++) { const r = find(v); if (!map.has(r)) map.set(r, map.size); id[v] = map.get(r); }
  return { id, count: map.size };
}

/** each point's distance to the body (m, negative inside: behind the skin's interpolated normal) */
export function clearance(P, b) {
  const n = P.length / 3, out = new Float32Array(n), w = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    const t = b.index.closest(p, w, 12);
    if (t < 0) { out[v] = Infinity; continue; }
    const q = [0, 0, 0], nq = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const c = b.tri[t + k];
      for (let j = 0; j < 3; j++) { q[j] += w[k] * b.pos[c * 3 + j]; nq[j] += w[k] * b.normals[c * 3 + j]; }
    }
    const d = sub(p, q);
    out[v] = len(d) * (dot(d, nq) < 0 ? -1 : 1);
  }
  return out;
}

export function quantile(a, q) {
  const s = Float64Array.from(a).filter(Number.isFinite).sort();
  return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : NaN;
}

// ---- writers

export function writeObj(file, mesh) {
  // mesh: {positions, indices, groups: [{name, material, first, count}] (triangle ranges)}
  const L = [`# ${mesh.comment ?? 'Adam wardrobe'}`, `mtllib ${file.split('/').pop().replace(/\.obj$/, '.mtl')}`];
  const P = mesh.positions;
  for (let v = 0; v < P.length; v += 3) L.push(`v ${P[v].toFixed(6)} ${P[v + 1].toFixed(6)} ${P[v + 2].toFixed(6)}`);
  for (const g of mesh.groups) {
    L.push(`o ${g.name}`, `usemtl ${g.material}`);
    for (let t = g.first; t < g.first + g.count; t++) {
      const i = t * 3;
      L.push(`f ${mesh.indices[i] + 1} ${mesh.indices[i + 1] + 1} ${mesh.indices[i + 2] + 1}`);
    }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, L.join('\n') + '\n');
  const mats = [...new Set(mesh.groups.map((g) => g.material))];
  writeFileSync(file.replace(/\.obj$/, '.mtl'), mats.map((m) => `newmtl ${m}\nKd 0.7 0.7 0.7\n`).join('\n'));
}

/** a GLB with one node per mesh ({name, positions, normals, indices, color: [r,g,b] 0..1}) and empty nodes
 *  ({name, translation}) */
export function writeGlb(file, meshes, empties = [], extras = {}) {
  const chunks = [], views = [], accessors = [], gmeshes = [], materials = [], nodes = [];
  let off = 0;
  const push = (arr, target) => {
    const bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    views.push({ buffer: 0, byteOffset: off, byteLength: bytes.length, ...(target ? { target } : {}) });
    off += bytes.length + pad;
    return views.length - 1;
  };
  for (const m of meshes) {
    const P = Float32Array.from(m.positions), Nn = Float32Array.from(m.normals);
    const nv = P.length / 3, I = nv < 65536 ? Uint16Array.from(m.indices) : Uint32Array.from(m.indices);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v * 3 + k]); hi[k] = Math.max(hi[k], P[v * 3 + k]); }
    accessors.push({ bufferView: push(P, 34962), componentType: 5126, count: nv, type: 'VEC3', min: lo, max: hi });
    accessors.push({ bufferView: push(Nn, 34962), componentType: 5126, count: nv, type: 'VEC3' });
    accessors.push({ bufferView: push(I, 34963), componentType: I instanceof Uint16Array ? 5123 : 5125, count: I.length, type: 'SCALAR' });
    materials.push({ name: m.material ?? m.name, pbrMetallicRoughness: { baseColorFactor: [...m.color, 1], metallicFactor: 0, roughnessFactor: 0.8 }, doubleSided: true });
    const a = accessors.length;
    gmeshes.push({ name: m.name, primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1, material: materials.length - 1 }] });
    nodes.push({ name: m.name, mesh: gmeshes.length - 1 });
  }
  for (const e of empties) nodes.push({ name: e.name, translation: e.translation });
  const json = {
    asset: { version: '2.0', generator: 'Adam tools/human/wardrobe', extras },
    scene: 0, scenes: [{ name: extras.title ?? 'scene', nodes: nodes.map((_, i) => i) }],
    nodes, meshes: gmeshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: off }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
  jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([head, jh, j, bh, bin]));
}

// ---- pictures

/** an RGB image */
export function image(w, h, bg = [244, 242, 238]) {
  const px = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) px.set(bg, i * 3);
  return { w, h, px };
}

export function png(file, img) {
  const { w, h, px } = img, raw = Buffer.alloc((w * 3 + 1) * h), W = w * 3;
  // each row filtered as libpng chooses: the filter whose bytes sum smallest as signed (Bespoke P1.6: the look sheets
  // a third of their size unfiltered)
  const at = (y, i) => (y < 0 || i < 0 ? 0 : px[y * W + i]);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  const FILTERS = [() => 0, (y, i) => at(y, i - 3), (y, i) => at(y - 1, i), (y, i) => (at(y, i - 3) + at(y - 1, i)) >> 1, (y, i) => paeth(at(y, i - 3), at(y - 1, i), at(y - 1, i - 3))];
  const row = new Uint8Array(W);
  for (let y = 0; y < h; y++) {
    let best = 0, bestSum = Infinity;
    for (let f = 0; f < FILTERS.length; f++) {
      let sum = 0;
      for (let i = 0; i < W; i++) { const v = (px[y * W + i] - FILTERS[f](y, i)) & 255; sum += v < 128 ? v : 256 - v; }
      if (sum < bestSum) { bestSum = sum; best = f; }
    }
    for (let i = 0; i < W; i++) row[i] = (px[y * W + i] - FILTERS[best](y, i)) & 255;
    raw[y * (W + 1)] = best;
    raw.set(row, y * (W + 1) + 1);
  }
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)) >>> 0, 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

export const SKIN = [196, 150, 118];
export const KNIT = [214, 211, 204];

/**
 * Draw meshes into a w × h tile, orthographic, looking at the person from `yaw` degrees (0 the front: +Z toward the
 * viewer, the person's left on the right). A mesh: {pos, tri, color: [r,g,b] | per-triangle Uint8Array(3·nt),
 * field?, fieldIso?, fieldColor?} (a per-vertex field drawn in fieldColor where it is over fieldIso: the base layer).
 * frame: {cx, cy, h} the world point at the tile's centre and the world height the tile shows.
 */
export function render(meshes, { w = 240, h = 360, yaw = 0, pitch = 0, frame, ss = 2 } = {}) {
  const W = w * ss, H = h * ss, z = new Float32Array(W * H).fill(-Infinity), col = new Uint8Array(W * H * 3);
  const bg = [244, 242, 238];
  for (let i = 0; i < W * H; i++) col.set(bg, i * 3);
  const a = (yaw * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  // (pitch: seen from that far above, degrees)
  const cp = Math.cos((pitch * Math.PI) / 180), sp = Math.sin((pitch * Math.PI) / 180);
  const k = H / frame.h, L = unit([-0.35, 0.55, 0.75]);
  for (const m of meshes) {
    const P = m.pos, T = m.tri, nv = P.length / 3;
    const sx = new Float32Array(nv), sy = new Float32Array(nv), sz = new Float32Array(nv);
    for (let v = 0; v < nv; v++) {
      const x = P[v * 3] - frame.cx, y = P[v * 3 + 1] - frame.cy, zz = P[v * 3 + 2] - (frame.cz ?? 0);
      const rx = ca * x + sa * zz, rz = -sa * x + ca * zz;
      sx[v] = W / 2 + rx * k; sy[v] = H / 2 - (cp * y - sp * rz) * k; sz[v] = cp * rz + sp * y;
    }
    for (let t = 0; t < T.length; t += 3) {
      const i0 = T[t], i1 = T[t + 1], i2 = T[t + 2];
      const x0 = sx[i0], y0 = sy[i0], x1 = sx[i1], y1 = sy[i1], x2 = sx[i2], y2 = sy[i2];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(area) < 1e-9) continue;
      // shading from the view-space normal, two-sided
      const e1 = [sx[i1] - x0, -(y1 - y0), sz[i1] - sz[i0]], e2 = [x2 - x0, -(y2 - y0), sz[i2] - sz[i0]];
      e1[2] *= k; e2[2] *= k;
      const nrm = unit(cross(e1, e2)), lam = 0.35 + 0.65 * Math.abs(dot(nrm, L));
      const base = Array.isArray(m.color) ? m.color : [m.color[t], m.color[t + 1], m.color[t + 2]];
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
      for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
        const qx = px + 0.5, qy = py + 0.5;
        const w0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) / area;
        const w1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const d = w0 * sz[i0] + w1 * sz[i1] + w2 * sz[i2], o = py * W + px;
        if (d <= z[o]) continue;
        z[o] = d;
        let c = base;
        if (m.field && w0 * m.field[i0] + w1 * m.field[i1] + w2 * m.field[i2] > (m.fieldIso ?? 0.5)) c = m.fieldColor ?? KNIT;
        col[o * 3] = Math.min(255, c[0] * lam); col[o * 3 + 1] = Math.min(255, c[1] * lam); col[o * 3 + 2] = Math.min(255, c[2] * lam);
      }
    }
  }
  const img = image(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += col[((y * ss + j) * W + x * ss + i) * 3 + c];
    img.px[(y * w + x) * 3 + c] = s / (ss * ss);
  }
  return img;
}

/** a body as a mesh for render(): skin, wearing the built-in base layer */
export function bodyMesh(b) {
  return { pos: b.pos, tri: b.tri, color: SKIN, field: b.field, fieldIso: contractJson.baseLayer.iso, fieldColor: KNIT };
}

/** the frame that shows a body whole */
export function bodyFrame(b, margin = 1.08) {
  let lo = Infinity, hi = -Infinity;
  for (let v = 1; v < b.pos.length; v += 3) { lo = Math.min(lo, b.pos[v]); hi = Math.max(hi, b.pos[v]); }
  return { cx: 0, cy: (lo + hi) / 2, h: (hi - lo) * margin };
}

export function blit(dst, src, x0, y0) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const X = x0 + x, Y = y0 + y;
    if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
    for (let c = 0; c < 3; c++) dst.px[(Y * dst.w + X) * 3 + c] = src.px[(y * src.w + x) * 3 + c];
  }
}

// a 5 × 7 pixel font: upper case, digits and a few signs (lower case is drawn as upper case)
const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], '-': [0, 0, 0, 31, 0, 0, 0],
  ':': [0, 12, 12, 0, 12, 12, 0], '/': [0, 1, 2, 4, 8, 16, 0], '%': [24, 25, 2, 4, 8, 19, 3], '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8], '+': [0, 4, 4, 31, 4, 4, 0], '=': [0, 0, 31, 0, 31, 0, 0], '_': [0, 0, 0, 0, 0, 0, 31],
  '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8], '?': [14, 17, 1, 2, 4, 0, 4], "'": [4, 4, 8, 0, 0, 0, 0],
};

/** text in the 5 × 7 font, `scale` pixels a font pixel */
export function text(img, s, x0, y0, { scale = 2, color = [40, 40, 40] } = {}) {
  let x = x0;
  for (const ch of String(s).toUpperCase()) {
    const g = GLYPHS[ch] ?? GLYPHS['?'];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
      if (!(g[r] & (16 >> c))) continue;
      for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
        const X = x + c * scale + i, Y = y0 + r * scale + j;
        if (X >= 0 && Y >= 0 && X < img.w && Y < img.h) img.px.set(color, (Y * img.w + X) * 3);
      }
    }
    x += 6 * scale;
  }
  return x;
}

/** tiles in rows under a title: rows = [[{img, label}]] */
export function sheet(rows, title, { gap = 8, labelH = 22, titleH = 34 } = {}) {
  const tw = Math.max(...rows.flat().map((t) => t.img.w)), th = Math.max(...rows.flat().map((t) => t.img.h));
  const cols = Math.max(...rows.map((r) => r.length));
  const out = image(gap + cols * (tw + gap), titleH + rows.length * (th + labelH + gap) + gap);
  text(out, title, gap, 10, { scale: 2 });
  rows.forEach((r, j) => r.forEach((t, i) => {
    const x = gap + i * (tw + gap), y = titleH + j * (th + labelH + gap);
    blit(out, t.img, x, y + labelH);
    text(out, t.label ?? '', x + 2, y + 4, { scale: 2 });
  }));
  return out;
}
