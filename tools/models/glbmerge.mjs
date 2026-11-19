// The model editor's hand edits laid over a model the Blender script wrote.
//
// A hand-built model (public/data/v1/landmarks/<id>.glb, blender/lib/accra.py write_glb) is the script's; what is done
// to it by hand in the game's model editor (src/editor/model) is kept beside the scripts as an overlay: a small GLB of
// the edited objects alone (blender/landmarks/edits/<id>.web.glb, written by src/editor/model/glb.ts writeOverlay) and
// the names of the objects taken away (<id>.web.json). mergeOverlay puts the two together into the file the game
// loads: the dev server does it when the editor saves (tools/vite.world.ts /__model), and the Blender script each time
// it writes the model again (write_glb runs this file), so the hand edits stay on top of whatever the script makes.
//
//   node tools/models/glbmerge.mjs <live.glb> --overlay=<overlay.glb> [--meta=<overlay.json>] [--pristine=<copy.glb>] [--out=<file>]
//
// The marker: every file mergeOverlay writes says so in its JSON (`extras.handEdits`: how many objects were laid over,
// how many taken away, and a print of the source's bytes, printOf; handEditsOf reads it). A file without it is the
// script's own output. The command reads <live.glb> as the source while it has no marker; once it has one (the edits
// are in it already, and laying them over it again would not undo an edit since taken back), the source is the
// script's own output kept at --pristine, and without that the command stops. Should the copy at --pristine not be
// what <live.glb> was made from (its print is another's: the script has written the model since, somewhere this did
// not see), the edits are laid over <live.glb> as it is, and the command says so. When it is about to write over a
// <live.glb> that is still the script's own, it first keeps it at --pristine. --meta: { "deleted": [names],
// "objects": [names] }. The result goes to --out (default: over <live.glb>), through a tmp file and a rename.
//
// No dependencies; checked by tools/models/glbcheck.mjs over every model.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const INSTANCING = 'EXT_mesh_gpu_instancing';
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** a GLB's JSON and its binary chunk
 *  @param {Buffer} buf @param {string} what @returns {{ json: any, bin: Buffer }} */
function parse(buf, what) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) throw new Error(`${what}: not a glTF 2 binary`);
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error(`${what}: the first chunk is not JSON`);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const at = 20 + jsonLen;
  let bin = Buffer.alloc(0);
  if (at + 8 <= buf.length) {
    if (buf.readUInt32LE(at + 4) !== 0x004e4942) throw new Error(`${what}: the second chunk is not binary`);
    bin = buf.subarray(at + 8, at + 8 + buf.readUInt32LE(at));
  }
  if ((json.buffers?.length ?? 0) > 1) throw new Error(`${what}: more than one buffer`);
  return { json, bin };
}

/** a short print of a file's bytes: by it the marker names the source a merged file was made from
 *  @param {Buffer} buf @returns {string} */
export const printOf = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 16);

/** the marker mergeOverlay leaves in what it writes ({ objects, deleted, source }: how many were laid over and taken
 *  away, and the print of the source), or null: the file is a script's own output
 *  @param {Buffer} glb @returns {{ objects: number, deleted: number, source?: string } | null} */
export function handEditsOf(glb) {
  try {
    if (glb.length < 20 || glb.readUInt32LE(0) !== 0x46546c67) return null;
    return JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).extras?.handEdits ?? null;
  } catch { return null; }
}

/** the names of the objects an overlay holds (its scene's root nodes), in order
 *  @param {Buffer} overlay @returns {string[]} */
export function objectsOf(overlay) {
  const { json } = parse(overlay, 'the overlay');
  return (json.scenes?.[json.scene ?? 0]?.nodes ?? (json.nodes ?? []).map((_, i) => i)).map((i) => json.nodes?.[i]?.name ?? '');
}

// ---------------------------------------------------------------------------------- an edited mesh made true again
// The editor holds a normal in three bytes (src/editor/carMesh.ts), within 0.39 degrees of what it was, and a texture
// coordinate in 65535 steps of its object's box. That is nothing to the light, but the game lays a wall's pattern
// along its normal (src/gen/landmark.ts, the facade uv): 0.39 degrees slides it 7 mm for every metre the wall stands
// from the model's anchor, metres on an interchange and a different way at each vertex of a curved wall, and turns a
// face near 45 degrees from wall to floor. And writeOverlay joins vertices the bytes cannot tell apart, which two
// facets of a wide curve can share. So an object the overlay brings is made true against the object the script made
// before it is laid over it:
//   - a triangle that is one of the script's own (its three corners at the places of one of its triangles, in that
//     order, with its normals as far as bytes can say: 0.5 degrees) gets that triangle's three vertices exactly: place,
//     normal, texture coordinate. What was not edited stays as the script made it, bit for bit;
//   - a corner of any other triangle that stands at one of the script's vertices' places with its normal gets that
//     vertex (a triangle cut in four keeps its outer corners);
//   - any other vertex all of whose triangles lie its normal's way as far as its bytes can say (0.42 degrees: a flat
//     face, which is what the scripts and the editor's shapes make) gets its triangle's normal exactly; where they
//     lie two ways (two facets that writeOverlay joined, further apart than the float steps of their corners' places
//     can turn them), each facet's corners get their own. A smooth surface's vertex keeps the normal its bytes gave.
// The primitive is then written with its vertices joined again by what they have become. Normals are compared as the
// editor had them, in the model's frame (through the node's world matrix), and a place within a few float steps of
// what the trip through that matrix and back can cost.
const NEAR = Math.cos((0.5 * Math.PI) / 180), FLAT = Math.cos((0.42 * Math.PI) / 180), CELL = 1024, STEPS = 3e-7;

/** an accessor's float values copied out (null: not plain floats, `comps` to an element)
 *  @returns {Float32Array | null} */
function floats(file, i, comps) {
  const a = file.json.accessors?.[i];
  if (!a || a.sparse || a.bufferView === undefined || a.componentType !== 5126 || COMPS[a.type] !== comps) return null;
  const v = file.json.bufferViews?.[a.bufferView];
  if (!v || (v.byteStride && v.byteStride !== comps * 4)) return null;
  const from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), len = a.count * comps * 4;
  if (from + len > file.bin.length) return null;
  const out = new Float32Array(a.count * comps);
  file.bin.copy(Buffer.from(out.buffer), 0, from, from + len);
  return out;
}

/** a primitive's corners: its indices, or 0, 1, 2 ... (null: not plain)
 *  @returns {Uint32Array | null} */
function cornersOf(file, p, n) {
  if (p.indices === undefined) return Uint32Array.from({ length: n }, (_, k) => k);
  const a = file.json.accessors?.[p.indices], per = a ? BYTES[a.componentType] : 0;
  const v = a && !a.sparse && a.bufferView !== undefined ? file.json.bufferViews?.[a.bufferView] : undefined;
  if (!a || !v || a.type !== 'SCALAR' || ![5121, 5123, 5125].includes(a.componentType) || (v.byteStride && v.byteStride !== per)) return null;
  const from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Uint32Array(a.count);
  if (from + a.count * per > file.bin.length) return null;
  for (let k = 0; k < a.count; k++) out[k] = per === 4 ? file.bin.readUInt32LE(from + k * 4) : per === 2 ? file.bin.readUInt16LE(from + k * 2) : file.bin[from + k];
  for (let k = 0; k < out.length; k++) if (out[k] >= n) return null;
  return out;
}

const drawn = (p) => p.mode === undefined || p.mode === 4;
const cellOf = (x, y, z) => Math.imul(Math.floor(x * CELL), 73856093) ^ Math.imul(Math.floor(y * CELL), 19349663) ^ Math.imul(Math.floor(z * CELL), 83492791);
const tripleOf = (a, b, c) => Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
const pow2 = (n) => { let s = 1024; while (s < n * 2) s *= 2; return s; };

/** a node's own matrix from its translation, rotation and scale (column-major, as three.js Matrix4.compose) */
function matrixOf(n) {
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [(1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0, (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0, (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0, tx, ty, tz, 1];
}
/** a x b */
function times(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
/** the matrix normals go through (the inverse transpose of the upper 3 x 3, as three.js getNormalMatrix), or null: none */
function normalsOf(m) {
  const n11 = m[0], n21 = m[1], n31 = m[2], n12 = m[4], n22 = m[5], n32 = m[6], n13 = m[8], n23 = m[9], n33 = m[10];
  const t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13;
  if (!det || !Number.isFinite(det)) return null;
  const d = 1 / det;
  return [t11 * d, t12 * d, t13 * d, (n31 * n23 - n33 * n21) * d, (n33 * n11 - n31 * n13) * d, (n21 * n13 - n23 * n11) * d, (n32 * n21 - n31 * n22) * d, (n31 * n12 - n32 * n11) * d, (n22 * n11 - n21 * n12) * d];
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** places `P` (three a vertex) as the game and the editor have them: through `e`, each number kept as a float32
 *  (step for step src/gen/landmark.ts) */
function modelPlaces(P, e) {
  const out = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    out[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; out[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; out[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  return out;
}
/** normals `N` (three a vertex) as unit vectors in the model's frame (through `nm`, or as they are) */
function unitNormals(N, nm) {
  const out = new Float64Array(N.length);
  for (let i = 0; i < N.length; i += 3) {
    let x = N[i], y = N[i + 1], z = N[i + 2];
    if (nm) { const a = nm[0] * x + nm[3] * y + nm[6] * z, b = nm[1] * x + nm[4] * y + nm[7] * z; z = nm[2] * x + nm[5] * y + nm[8] * z; x = a; y = b; }
    const l = Math.hypot(x, y, z);
    if (l > 0) { out[i] = x / l; out[i + 1] = y / l; out[i + 2] = z / l; }
  }
  return out;
}

/** the script's mesh as trueUp looks things up in it: its vertices (all its triangle primitives' together), each
 *  one's place (the first vertex that stands there), the places by a grid, the triangles by their corners' places */
function lookupOf(S, sMesh) {
  const parts = [];
  for (const p of (S.json.meshes?.[sMesh]?.primitives ?? []).filter(drawn)) {
    const P = floats(S, p.attributes?.POSITION, 3), N = floats(S, p.attributes?.NORMAL, 3), I = P ? cornersOf(S, p, P.length / 3) : null;
    if (!P || !N || !I || N.length !== P.length) continue;
    const T = p.attributes.TEXCOORD_0 !== undefined ? floats(S, p.attributes.TEXCOORD_0, 2) : null;
    parts.push({ P, N, T: T && T.length === (P.length / 3) * 2 ? T : null, I });
  }
  const n = parts.reduce((a, p) => a + p.P.length / 3, 0), nt = parts.reduce((a, p) => a + Math.floor(p.I.length / 3), 0);
  if (!n) return null;
  const SP = new Float32Array(n * 3), SN = new Float32Array(n * 3), ST = new Float32Array(n * 2).fill(NaN);
  const place = new Int32Array(n), same = new Int32Array(n).fill(-1);
  const mask = pow2(n) - 1, head = new Int32Array(mask + 1).fill(-1), next = new Int32Array(n);
  const tri = new Int32Array(nt * 3), tmask = pow2(nt) - 1, thead = new Int32Array(tmask + 1).fill(-1), tnext = new Int32Array(nt);
  let at = 0, tt = 0;
  for (const p of parts) {
    SP.set(p.P, at * 3); SN.set(p.N, at * 3);
    if (p.T) ST.set(p.T, at * 2);
    for (let s = at; s < at + p.P.length / 3; s++) {
      const x = SP[s * 3], y = SP[s * 3 + 1], z = SP[s * 3 + 2], h = cellOf(x, y, z) & mask;
      let r = head[h];
      while (r >= 0 && (SP[r * 3] !== x || SP[r * 3 + 1] !== y || SP[r * 3 + 2] !== z)) r = next[r];
      if (r < 0) { place[s] = s; next[s] = head[h]; head[h] = s; } else { place[s] = r; same[s] = same[r]; same[r] = s; }
    }
    for (let t = 0; t + 2 < p.I.length; t += 3, tt++) {
      const v = [at + p.I[t], at + p.I[t + 1], at + p.I[t + 2]], q = v.map((s) => place[s]);
      const r = q[0] <= q[1] && q[0] <= q[2] ? 0 : q[1] <= q[2] ? 1 : 2;          // turned so its smallest place comes first
      for (let k = 0; k < 3; k++) tri[tt * 3 + k] = v[(k + r) % 3];
      const h = tripleOf(q[r], q[(r + 1) % 3], q[(r + 2) % 3]) & tmask;
      tnext[tt] = thead[h]; thead[h] = tt;
    }
    at += p.P.length / 3;
  }
  return { n, SP, SN, ST, place, same, mask, head, next, tri, tmask, thead, tnext };
}

/**
 * The overlay's mesh `oMesh` made true (above) against the script's mesh `sMesh` (undefined: the object is new, and
 * only its flat faces' normals are). `world`: the node's world matrix (the identity for an instanced object, whose
 * mesh the editor leaves in its own axes). For each of its primitives: { P, N, T, I } (positions, normals, texture
 * coordinates or null, indices), or null for one left as the overlay has it (not a triangle list of plain floats, or
 * with attributes of its own).
 */
function trueUp(S, sMesh, O, oMesh, world) {
  const W = world.every((v, k) => v === IDENTITY[k]) ? null : world, nm = W ? normalsOf(W) : null;
  const om = O.json.meshes?.[oMesh], L = sMesh !== undefined && (!W || nm) ? lookupOf(S, sMesh) : null;
  if (L) { L.M = unitNormals(L.SN, nm); L.MP = W ? modelPlaces(L.SP, W) : L.SP; }
  // (how much smaller the matrix can make a length: what a float step in the model's frame is worth in the mesh's)
  const shrink = W ? Math.min(1, Math.hypot(W[0], W[1], W[2]), Math.hypot(W[4], W[5], W[6]), Math.hypot(W[8], W[9], W[10])) : 1;
  const read = (om?.primitives ?? []).map((p) => {
    if (!drawn(p) || Object.keys(p.attributes ?? {}).some((k) => !['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(k)) || p.targets) return null;
    const P = floats(O, p.attributes.POSITION, 3), N = floats(O, p.attributes.NORMAL, 3), I = P ? cornersOf(O, p, P.length / 3) : null;
    const T = p.attributes.TEXCOORD_0 !== undefined ? floats(O, p.attributes.TEXCOORD_0, 2) : null;
    if (!P || !N || !I || N.length !== P.length || (p.attributes.TEXCOORD_0 !== undefined && (!T || T.length !== (P.length / 3) * 2))) return null;
    return { P, N, T, I: I.subarray(0, Math.floor(I.length / 3) * 3) };
  });
  // (a texture coordinate went through 65535 steps of its object's box: half a step of the wider of the two objects')
  let uTol = 0, vTol = 0;
  if (L) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const grow = (T) => { for (let i = 0; i < T.length; i += 2) { if (T[i] < box[0]) box[0] = T[i]; if (T[i] > box[2]) box[2] = T[i]; if (T[i + 1] < box[1]) box[1] = T[i + 1]; if (T[i + 1] > box[3]) box[3] = T[i + 1]; } };
    grow(L.ST);
    for (const r of read) if (r?.T) grow(r.T);
    const far = Math.max(1, Math.abs(box[0]), Math.abs(box[1]), Math.abs(box[2]), Math.abs(box[3])) * STEPS;
    uTol = (0.51 * Math.max(box[2] - box[0], 1e-6)) / 65535 + far; vTol = (0.51 * Math.max(box[3] - box[1], 1e-6)) / 65535 + far;
  }

  return read.map((r) => {
    if (!r) return null;
    const { P, N, T, I } = r, n = P.length / 3, M = unitNormals(N, nm), MP = W ? modelPlaces(P, W) : P;
    /** how far the script's vertex `s` has the normal of the overlay's `v` (the cosine between them, in the model's frame) */
    const alike = (s, v) => L.M[s * 3] * M[v * 3] + L.M[s * 3 + 1] * M[v * 3 + 1] + L.M[s * 3 + 2] * M[v * 3 + 2];
    const uvOf = (s, v) => !!T && Math.abs(L.ST[s * 2] - T[v * 2]) <= uTol && Math.abs(L.ST[s * 2 + 1] - T[v * 2 + 1]) <= vTol;
    const from = new Int32Array(I.length).fill(-1);                   // each corner's vertex of the script's (-1: none)
    const kept = new Uint8Array(n);                                   // the vertices that have one
    if (L) {
      // ---- each vertex's place among the script's: those within a few float steps, the nearest first, as near as
      // the model has them (the script may have two vertices nearer each other than a trip through the node's matrix
      // and back keeps apart, or than the model's floats do: there what the game draws is what counts)
      const K = 4, at = new Int32Array(n * K).fill(-1), off = new Float64Array(n * K), how = new Float64Array(K);
      for (let v = 0; v < n; v++) {
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        const far = W ? Math.max(Math.abs(W[0] * x + W[4] * y + W[8] * z + W[12]), Math.abs(W[1] * x + W[5] * y + W[9] * z + W[13]), Math.abs(W[2] * x + W[6] * y + W[10] * z + W[14])) : 0;
        const tol = (STEPS * Math.max(1, Math.abs(x), Math.abs(y), Math.abs(z), far)) / shrink;
        let m = 0;
        const x1 = Math.floor((x + tol) * CELL), y1 = Math.floor((y + tol) * CELL), z1 = Math.floor((z + tol) * CELL);
        for (let ix = Math.floor((x - tol) * CELL); ix <= x1; ix++) for (let iy = Math.floor((y - tol) * CELL); iy <= y1; iy++) for (let iz = Math.floor((z - tol) * CELL); iz <= z1; iz++) {
          for (let s = L.head[(Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & L.mask]; s >= 0; s = L.next[s]) {
            if (Math.max(Math.abs(L.SP[s * 3] - x), Math.abs(L.SP[s * 3 + 1] - y), Math.abs(L.SP[s * 3 + 2] - z)) > tol) continue;
            const d = Math.max(Math.abs(L.MP[s * 3] - MP[v * 3]), Math.abs(L.MP[s * 3 + 1] - MP[v * 3 + 1]), Math.abs(L.MP[s * 3 + 2] - MP[v * 3 + 2]));
            let k = Math.min(m, K - 1);
            if (m === K && d >= how[k]) continue;
            while (k > 0 && how[k - 1] > d) { how[k] = how[k - 1]; at[v * K + k] = at[v * K + k - 1]; k--; }
            how[k] = d; at[v * K + k] = s;
            if (m < K) m++;
          }
        }
        for (let k = 0; k < m; k++) off[v * K + k] = how[k];
      }
      // ---- the triangles that are the script's own. Where a corner has more than one place to be, the places that
      // make one of the script's triangles with the least moving; and two corners that the overlay has apart are not
      // put at one place
      const tv = [0, 0, 0], tp = [0, 0, 0];
      const apart = (u, v) => P[u * 3] !== P[v * 3] || P[u * 3 + 1] !== P[v * 3 + 1] || P[u * 3 + 2] !== P[v * 3 + 2];
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * K, b = I[t + 1] * K, c = I[t + 2] * K;
        if (at[a] < 0 || at[b] < 0 || at[c] < 0) continue;
        const ab = apart(I[t], I[t + 1]), bc = apart(I[t + 1], I[t + 2]), ca = apart(I[t + 2], I[t]);
        let best = -1, turn = 0, least = Infinity, most = -1;
        for (let i0 = 0; i0 < K && at[a + i0] >= 0; i0++) for (let i1 = 0; i1 < K && at[b + i1] >= 0; i1++) for (let i2 = 0; i2 < K && at[c + i2] >= 0; i2++) {
          const q0 = at[a + i0], q1 = at[b + i1], q2 = at[c + i2], moved = off[a + i0] + off[b + i1] + off[c + i2];
          if (moved > least || (ab && q0 === q1) || (bc && q1 === q2) || (ca && q2 === q0)) continue;
          const r = q0 <= q1 && q0 <= q2 ? 0 : q1 <= q2 ? 1 : 2;
          for (let k = 0; k < 3; k++) { tv[k] = I[t + (r + k) % 3]; tp[k] = k + r === 0 || k + r === 3 ? q0 : (k + r) % 3 === 1 ? q1 : q2; }
          for (let u = L.thead[tripleOf(tp[0], tp[1], tp[2]) & L.tmask]; u >= 0; u = L.tnext[u]) {
            const s0 = L.tri[u * 3], s1 = L.tri[u * 3 + 1], s2 = L.tri[u * 3 + 2];
            if (L.place[s0] !== tp[0] || L.place[s1] !== tp[1] || L.place[s2] !== tp[2]) continue;
            if (alike(s0, tv[0]) < NEAR || alike(s1, tv[1]) < NEAR || alike(s2, tv[2]) < NEAR) continue;
            const sc = (uvOf(s0, tv[0]) ? 1 : 0) + (uvOf(s1, tv[1]) ? 1 : 0) + (uvOf(s2, tv[2]) ? 1 : 0);
            if (moved < least || sc > most) { least = moved; most = sc; best = u; turn = r; }
          }
        }
        if (best < 0) continue;
        for (let k = 0; k < 3; k++) { from[t + (turn + k) % 3] = L.tri[best * 3 + k]; kept[I[t + (turn + k) % 3]] = 1; }
      }
      // ---- the other corners: a vertex of the script's at that place with that normal
      const one = new Int32Array(n).fill(-2);
      for (let i = 0; i < I.length; i++) {
        if (from[i] >= 0) continue;
        const v = I[i];
        if (one[v] === -2) {
          let best = -1, score = 0;
          for (let k = 0; k < K && at[v * K + k] >= 0 && best < 0; k++) for (let s = at[v * K + k]; s >= 0; s = L.same[s]) {
            const al = alike(s, v), sc = al + (uvOf(s, v) ? 1 : 0);
            if (al >= NEAR && sc > score) { score = sc; best = s; }
          }
          one[v] = best;
        }
        if (one[v] >= 0) { from[i] = one[v]; kept[v] = 1; }
      }
    }
    // ---- the rest: the vertices of flat faces take their triangle's normal. A vertex all of whose triangles lie its
    // normal's way (as far as its bytes can say) is a flat face's, or two facets' of a wide curve that writeOverlay
    // joined: each corner gets its own triangle's normal (the second facet's corners a vertex of their own). One with
    // a triangle that does not, or with more than two ways among them, is a smooth surface's: it keeps what it has.
    const two = new Uint8Array(I.length);                             // the corners that take their vertex's second normal
    const second = new Map();                                         // a vertex -> its second normal
    let loose = 0;
    const deg = new Int32Array(n + 1);
    for (let i = 0; i < I.length; i++) if (!kept[I[i]]) { deg[I[i] + 1]++; loose++; }
    if (loose) {
      for (let v = 0; v < n; v++) deg[v + 1] += deg[v];
      const corner = new Int32Array(loose), fill = deg.slice(0, n);
      for (let i = 0; i < I.length; i++) if (!kept[I[i]]) corner[fill[I[i]]++] = i;
      const F = new Float64Array(3), G = new Float64Array(3);
      let wobble = 0;
      /** triangle `t`'s unit normal into F, and as the model has it into G (false: it has no area to speak of, and
       *  says nothing); `wobble`: how far, in radians, the float steps of its corners' places can turn that normal
       *  (a step over its least height) */
      const face = (t) => {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, fl = Math.hypot(fx, fy, fz);
        const ul = Math.hypot(ux, uy, uz), vl = Math.hypot(vx, vy, vz);
        if (!(fl > 1e-4 * ul * vl)) return false;
        const reach = Math.max(1, Math.abs(P[a]), Math.abs(P[a + 1]), Math.abs(P[a + 2]), Math.abs(MP[a]), Math.abs(MP[a + 1]), Math.abs(MP[a + 2]), ul, vl);
        wobble = (0.75 * 2 ** (Math.floor(Math.log2(reach)) - 23) * Math.max(ul, vl, Math.hypot(ux - vx, uy - vy, uz - vz))) / (fl * shrink);
        F[0] = fx / fl; F[1] = fy / fl; F[2] = fz / fl;
        if (!nm) { G[0] = F[0]; G[1] = F[1]; G[2] = F[2]; return true; }
        const gx = nm[0] * F[0] + nm[3] * F[1] + nm[6] * F[2], gy = nm[1] * F[0] + nm[4] * F[1] + nm[7] * F[2], gz = nm[2] * F[0] + nm[5] * F[1] + nm[8] * F[2], gl = Math.hypot(gx, gy, gz);
        if (!(gl > 0)) return false;
        G[0] = gx / gl; G[1] = gy / gl; G[2] = gz / gl;
        return true;
      };
      const mine = [];
      for (let v = 0; v < n; v++) {
        if (deg[v] === deg[v + 1] || !(M[v * 3] || M[v * 3 + 1] || M[v * 3 + 2])) continue;
        // (its triangles' normals as the model has them, each the way its own points: c0 and c1; the mesh's own, to write: n0 and n1)
        let c0 = null, c1 = null, n0 = null, n1 = null, w0 = 0, w1 = 0, flat = true;
        mine.length = 0;
        /** the triangle in hand lies cluster `c`'s way, as far as their corners' float steps can tell */
        const same = (c, w) => 1 - (G[0] * c[0] + G[1] * c[1] + G[2] * c[2]) * (G[0] * M[v * 3] + G[1] * M[v * 3 + 1] + G[2] * M[v * 3 + 2] > 0 ? 1 : -1) <= 0.5 * (w + wobble + 1e-6) ** 2;
        for (let q = deg[v]; q < deg[v + 1] && flat; q++) {
          const i = corner[q];
          if (!face(i - (i % 3))) continue;
          const along = G[0] * M[v * 3] + G[1] * M[v * 3 + 1] + G[2] * M[v * 3 + 2], k = along > 0 ? 1 : -1;
          if (along < FLAT && along > -FLAT) { flat = false; break; }
          const gx = G[0] * k, gy = G[1] * k, gz = G[2] * k;
          if (!c0) { c0 = [gx, gy, gz]; n0 = [F[0] * k, F[1] * k, F[2] * k]; w0 = wobble; }
          else if (same(c0, w0)) continue;
          else if (!c1) { c1 = [gx, gy, gz]; n1 = [F[0] * k, F[1] * k, F[2] * k]; w1 = wobble; mine.push(i); }
          else if (same(c1, w1)) mine.push(i);
          else flat = false;
        }
        if (!flat || !n0) continue;
        N[v * 3] = n0[0]; N[v * 3 + 1] = n0[1]; N[v * 3 + 2] = n0[2];
        if (n1) { second.set(v, n1); for (const i of mine) two[i] = 1; }
      }
    }
    // ---- the primitive again, its vertices joined by what they have become: the script's vertex (with its texture
    // coordinate, or the overlay's where that is another), or the overlay's own
    const oP = new Float32Array(I.length * 3), oN = new Float32Array(I.length * 3), oT = T ? new Float32Array(I.length * 2) : null, oI = new Uint32Array(I.length);
    const own = new Int32Array(n).fill(-1), other = new Map(), theirs = new Map();
    let m = 0;
    for (let i = 0; i < I.length; i++) {
      const v = I[i], s = from[i];
      if (s < 0) {
        let o = two[i] ? other.get(v) ?? -1 : own[v];
        if (o < 0) {
          o = m++;
          if (two[i]) other.set(v, o); else own[v] = o;
          oP.set(P.subarray(v * 3, v * 3 + 3), o * 3); oN.set(two[i] ? second.get(v) : N.subarray(v * 3, v * 3 + 3), o * 3);
          if (oT) oT.set(T.subarray(v * 2, v * 2 + 2), o * 2);
        }
        oI[i] = o;
        continue;
      }
      const uv = !T || uvOf(s, v), key = uv ? s : L.n + v * L.n + s;
      let o = theirs.get(key);
      if (o === undefined) {
        o = m++;
        theirs.set(key, o);
        oP.set(L.SP.subarray(s * 3, s * 3 + 3), o * 3); oN.set(L.SN.subarray(s * 3, s * 3 + 3), o * 3);
        if (oT) oT.set(uv ? L.ST.subarray(s * 2, s * 2 + 2) : T.subarray(v * 2, v * 2 + 2), o * 2);
      }
      oI[i] = o;
    }
    return { P: oP.slice(0, m * 3), N: oN.slice(0, m * 3), T: oT ? oT.slice(0, m * 2) : null, I: oI };
  });
}

/**
 * `source` (a landmark-form GLB: what the Blender script wrote) with the hand-edited objects of `overlay` (a GLB
 * written by writeOverlay) laid over it:
 *  - every node of the source whose name is in `deleted` is removed (from its parent's children or the scene's roots;
 *    its children go with it);
 *  - for each of the overlay's root nodes: if the source has a node with the same name (the first of that name, in the
 *    order the game walks the nodes), that node's mesh, translation, rotation, scale and EXT_mesh_gpu_instancing are
 *    replaced by the overlay's (it stays where it is in the tree, its children kept; an overlay node with no mesh
 *    leaves it with none), the mesh first made true against the one it replaces (trueUp, above: what was not edited
 *    stays the script's bit for bit); otherwise the node is added under the source node named by its `extras.parent`,
 *    or at the scene's root if there is none;
 *  - materials are matched by NAME (the source's material where the name exists, else the overlay's, appended);
 *  - the result is compacted: only the nodes, meshes, materials and accessors still used are written (the source's
 *    in their own order, then the overlay's), each accessor's values under a bufferView of its own in one new binary
 *    buffer, 4-byte aligned; everything else of the source's JSON is kept, extensionsUsed and extensionsRequired
 *    naming the instancing only while something has it, and `extras.handEdits` added (the marker: handEditsOf).
 * The same source, overlay and names give the same bytes.
 * @param {Buffer} source @param {Buffer} overlay @param {readonly string[]} [deleted] @returns {Buffer}
 */
export function mergeOverlay(source, overlay, deleted = []) {
  const S = parse(source, 'the model'), O = parse(overlay, 'the overlay');
  const sj = S.json, oj = O.json;
  for (const k of ['skins', 'animations', 'images']) if (sj[k]?.length) throw new Error(`the model has ${k}: not a landmark-form file`);
  /** @type {any[]} */
  const nodes = (sj.nodes ?? []).map((n) => ({ ...n, ...(n.children ? { children: [...n.children] } : {}) }));
  /** @type {any[]} */
  const scenes = (sj.scenes?.length ? sj.scenes : [{}]).map((s) => ({ ...s, nodes: [...(s.nodes ?? [])] }));
  const main = scenes[sj.scene ?? 0] ?? scenes[0];
  const nameOf = (i) => nodes[i]?.name ?? '';

  // ---- the nodes taken away
  const gone = new Set(deleted);
  if (gone.size) {
    for (const s of scenes) s.nodes = s.nodes.filter((i) => !gone.has(nameOf(i)));
    for (const n of nodes) if (n.children) n.children = n.children.filter((i) => !gone.has(nameOf(i)));
  }
  /** the nodes in the model now, in the order the game walks them
   *  @returns {number[]} */
  const walked = () => {
    const seen = new Set(), out = [];
    const walk = (i) => {
      if (!nodes[i]) throw new Error(`the model has no node ${i}`);
      if (seen.has(i)) return;
      seen.add(i); out.push(i);
      for (const c of nodes[i].children ?? []) walk(c);
    };
    for (const s of scenes) for (const i of s.nodes) walk(i);
    return out;
  };
  const byName = new Map();
  for (const i of walked()) if (!byName.has(nameOf(i))) byName.set(nameOf(i), i);

  // ---- the overlay's objects: onto the node of their name, or as new nodes
  const oMesh = new Map();                 // a node -> the overlay's mesh it takes
  const oInst = new Set();                 // the nodes whose instances are the overlay's
  const fresh = [];                        // [new node, the parent's name its overlay node gives]
  const scripts = new Map();               // an overlay's mesh -> [the node it goes to, the script's mesh there]
  const trued = new Map();                 // an overlay's mesh -> its primitives made true (trueUp)
  const oRoots = oj.scenes?.[oj.scene ?? 0]?.nodes ?? (oj.nodes ?? []).map((_, i) => i);
  const targets = [];
  for (const oi of oRoots) {
    const on = oj.nodes?.[oi];
    if (!on) throw new Error(`the overlay has no node ${oi}`);
    const name = on.name ?? '';
    let ti = byName.get(name);
    if (ti === undefined) {
      const { parent, ...kept } = on.extras && typeof on.extras === 'object' ? on.extras : {};
      ti = nodes.length;
      nodes.push({ name, ...(Object.keys(kept).length ? { extras: kept } : {}) });
      byName.set(name, ti);
      fresh.push([ti, typeof parent === 'string' ? parent : null]);
    }
    targets.push(ti);
    const node = nodes[ti];
    if (on.mesh !== undefined) {
      if (!oj.meshes?.[on.mesh]) throw new Error(`the overlay has no mesh ${on.mesh}`);
      // (the mesh the script gave this object, which the overlay's is made true against below; a new object, or one
      // an earlier node of the overlay took already, has none)
      if (!scripts.has(on.mesh)) scripts.set(on.mesh, [ti, oMesh.has(ti) ? undefined : node.mesh]);
      node.mesh = on.mesh; oMesh.set(ti, on.mesh);
    } else { delete node.mesh; oMesh.delete(ti); }
    for (const k of ['translation', 'rotation', 'scale']) { if (on[k] !== undefined) node[k] = on[k]; else delete node[k]; }
    const ext = { ...(node.extensions ?? {}) }, inst = on.mesh !== undefined ? on.extensions?.[INSTANCING] : undefined;
    delete ext[INSTANCING];
    if (inst?.attributes && Object.keys(inst.attributes).length) { ext[INSTANCING] = inst; oInst.add(ti); } else oInst.delete(ti);
    if (Object.keys(ext).length) node.extensions = ext; else delete node.extensions;
  }
  for (const [ti, parent] of fresh) {
    const pi = parent === null ? undefined : byName.get(parent);
    if (pi !== undefined && pi !== ti) (nodes[pi].children ??= []).push(ti); else main.nodes.push(ti);
  }
  // the overlay's meshes made true, each where its node now stands
  const parentOf = new Map();
  nodes.forEach((n, i) => { for (const c of n.children ?? []) if (!parentOf.has(c)) parentOf.set(c, i); });
  for (const [mi, [ti, sMesh]] of scripts) {
    // (its world matrix, from the root down as the game multiplies it)
    const chain = [];
    if (!oInst.has(ti)) for (let i = ti; i !== undefined && chain.length <= nodes.length; i = parentOf.get(i)) chain.unshift(i);
    trued.set(mi, trueUp(S, sMesh, O, mi, chain.reduce((w, i) => times(w, matrixOf(nodes[i])), IDENTITY)));
  }

  // ---- what is still used, numbered: the model's in its own order, then the overlay's
  const order = (set) => [...set].sort((a, b) => a - b);
  const alive = order(walked());
  const nodeTo = new Map(alive.map((i, k) => [i, k]));
  for (const ti of targets) if (!nodeTo.has(ti)) throw new Error(`the overlay's ${nameOf(ti)} hangs under itself`);
  const sMeshes = new Set(), oMeshes = new Set(), sAcc = new Set(), oAcc = new Set(), sMats = new Set(), oMats = new Set();
  for (const i of alive) {
    const n = nodes[i];
    if (n.mesh !== undefined) (oMesh.has(i) ? oMeshes : sMeshes).add(n.mesh);
    for (const a of Object.values(n.extensions?.[INSTANCING]?.attributes ?? {})) (oInst.has(i) ? oAcc : sAcc).add(a);
  }
  const sMatNamed = new Map();
  (sj.materials ?? []).forEach((m, i) => { if (m.name !== undefined && !sMatNamed.has(m.name)) sMatNamed.set(m.name, i); });
  /** the overlay's material `i`: the source's of its name, or its own */
  const oMatFrom = (i) => {
    const m = oj.materials?.[i];
    if (!m) return null;
    const si = m.name !== undefined ? sMatNamed.get(m.name) : undefined;
    return si !== undefined ? { s: si } : { o: i };
  };
  const uses = (p, acc) => {
    for (const a of Object.values(p.attributes ?? {})) acc.add(a);
    if (p.indices !== undefined) acc.add(p.indices);
    for (const t of p.targets ?? []) for (const a of Object.values(t)) acc.add(a);
  };
  for (const mi of sMeshes) {
    if (!sj.meshes?.[mi]) throw new Error(`the model has no mesh ${mi}`);
    for (const p of sj.meshes[mi].primitives ?? []) { uses(p, sAcc); if (p.material !== undefined && sj.materials?.[p.material]) sMats.add(p.material); }
  }
  for (const mi of oMeshes) (oj.meshes[mi].primitives ?? []).forEach((p, k) => {
    if (!trued.get(mi)[k]) uses(p, oAcc);              // (one left as it is: its accessors are copied)
    const f = p.material !== undefined ? oMatFrom(p.material) : null;
    if (f?.s !== undefined) sMats.add(f.s); else if (f) oMats.add(f.o);
  });

  // ---- the accessors, each with a bufferView of its own in the new buffer
  const chunks = [], accessors = [], views = [];
  let size = 0;
  /** values into the buffer, on a 4-byte boundary: the new accessor */
  const put = (bytes, accessor, target) => {
    views.push({ buffer: 0, byteLength: bytes.length, byteOffset: size, ...(target !== undefined ? { target } : {}) });
    accessors.push({ ...accessor, bufferView: views.length - 1 });
    chunks.push(bytes);
    size += bytes.length;
    if (size % 4) { const pad = 4 - (size % 4); chunks.push(Buffer.alloc(pad)); size += pad; }
    return accessors.length - 1;
  };
  const take = (file, what, i) => {
    const a = file.json.accessors?.[i];
    if (!a || a.sparse || a.bufferView === undefined) throw new Error(`${what}: accessor ${i} is not a plain one`);
    const v = file.json.bufferViews?.[a.bufferView], per = COMPS[a.type] * BYTES[a.componentType];
    if (!v || !per) throw new Error(`${what}: accessor ${i} cannot be read`);
    if (v.byteStride && v.byteStride !== per) throw new Error(`${what}: accessor ${i} is interleaved`);
    const from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), len = a.count * per;
    if (from + len > file.bin.length) throw new Error(`${what}: accessor ${i} runs past the end of the file`);
    const { byteOffset: _, ...rest } = a;
    return put(file.bin.subarray(from, from + len), rest, v.target);
  };
  const sAccTo = new Map(order(sAcc).map((i) => [i, take(S, 'the model', i)]));
  const oAccTo = new Map(order(oAcc).map((i) => [i, take(O, 'the overlay', i)]));
  const bytesOf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  /** a primitive made true, into accessors of its own (an index list alike one written before is that one again) */
  const lists = new Map();
  const written = (r) => {
    const n = r.P.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < r.P.length; k++) { const q = k % 3; if (r.P[k] < min[q]) min[q] = r.P[k]; if (r.P[k] > max[q]) max[q] = r.P[k]; }
    const attributes = { POSITION: put(bytesOf(r.P), { componentType: 5126, count: n, max, min, type: 'VEC3' }, 34962), NORMAL: put(bytesOf(r.N), { componentType: 5126, count: n, type: 'VEC3' }, 34962) };
    if (r.T) attributes.TEXCOORD_0 = put(bytesOf(r.T), { componentType: 5126, count: n, type: 'VEC2' }, 34962);
    let h = 0;
    for (let k = 0; k < r.I.length; k++) h = (Math.imul(h, 31) + r.I[k]) | 0;
    const list = bytesOf(n < 65536 ? new Uint16Array(r.I) : r.I), key = `${list.length}:${h}`;
    const alike = lists.get(key) ?? [];
    let indices = alike.find((l) => l.bytes.equals(list))?.at;
    if (indices === undefined) {
      indices = put(list, { componentType: n < 65536 ? 5123 : 5125, count: r.I.length, type: 'SCALAR' }, 34963);
      alike.push({ bytes: list, at: indices });
      lists.set(key, alike);
    }
    return { attributes, indices };
  };

  // ---- materials and meshes
  const materials = [], sMatTo = new Map(), oMatTo = new Map();
  for (const i of order(sMats)) { sMatTo.set(i, materials.length); materials.push(sj.materials[i]); }
  for (const i of order(oMats)) { oMatTo.set(i, materials.length); materials.push(oj.materials[i]); }
  const meshes = [], sMeshTo = new Map(), oMeshTo = new Map();
  const primitive = (p, acc, mat, r) => {
    const { attributes, indices, material, targets: morphs, ...rest } = p;
    const q = r ? { ...written(r), ...rest } : { attributes: Object.fromEntries(Object.entries(attributes ?? {}).map(([k, a]) => [k, acc.get(a)])), ...(indices !== undefined ? { indices: acc.get(indices) } : {}), ...rest };
    if (morphs) q.targets = morphs.map((t) => Object.fromEntries(Object.entries(t).map(([k, a]) => [k, acc.get(a)])));
    const m = material !== undefined ? mat(material) : undefined;
    if (m !== undefined) q.material = m;
    return q;
  };
  for (const i of order(sMeshes)) {
    sMeshTo.set(i, meshes.length);
    meshes.push({ ...sj.meshes[i], primitives: (sj.meshes[i].primitives ?? []).map((p) => primitive(p, sAccTo, (m) => sMatTo.get(m), null)) });
  }
  const oMat = (m) => { const f = oMatFrom(m); return f?.s !== undefined ? sMatTo.get(f.s) : f ? oMatTo.get(f.o) : undefined; };
  for (const i of order(oMeshes)) {
    oMeshTo.set(i, meshes.length);
    meshes.push({ ...oj.meshes[i], primitives: (oj.meshes[i].primitives ?? []).map((p, k) => primitive(p, oAccTo, oMat, trued.get(i)[k])) });
  }

  // ---- the nodes and the file
  let instanced = false;
  const outNodes = alive.map((i) => {
    const n = { ...nodes[i] };
    if (n.mesh !== undefined) n.mesh = (oMesh.has(i) ? oMeshTo : sMeshTo).get(n.mesh);
    if (n.children?.length) n.children = n.children.map((c) => nodeTo.get(c)); else delete n.children;
    const inst = n.extensions?.[INSTANCING];
    if (inst?.attributes) {
      const acc = oInst.has(i) ? oAccTo : sAccTo;
      n.extensions = { ...n.extensions, [INSTANCING]: { ...inst, attributes: Object.fromEntries(Object.entries(inst.attributes).map(([k, a]) => [k, acc.get(a)])) } };
      instanced = true;
    }
    return n;
  });
  if (!size) { chunks.push(Buffer.alloc(4)); size = 4; }        // (the readers ask for a binary chunk)
  const json = { ...sj };
  const set = (k, v) => { if (v.length) json[k] = v; else delete json[k]; };
  const listed = (k) => set(k, [...(sj[k] ?? []).filter((e) => e !== INSTANCING), ...(instanced && (k === 'extensionsUsed' || sj[k]?.includes(INSTANCING)) ? [INSTANCING] : [])]);
  listed('extensionsUsed'); listed('extensionsRequired');
  json.scenes = scenes.map((s) => { const { nodes: ns, ...rest } = s; const to = ns.map((i) => nodeTo.get(i)); return to.length ? { ...rest, nodes: to } : rest; });
  set('nodes', outNodes); set('materials', materials); set('meshes', meshes); set('accessors', accessors); set('bufferViews', views);
  json.buffers = [{ byteLength: size }];
  json.extras = { ...(sj.extras ?? {}), handEdits: { objects: oRoots.length, deleted: gone.size, source: printOf(source) } };

  const text = Buffer.from(JSON.stringify(json), 'utf8'), jsonLen = Math.ceil(text.length / 4) * 4;
  const head = Buffer.alloc(20 + jsonLen + 8, 0x20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(head.length + size, 8);
  head.writeUInt32LE(jsonLen, 12); head.writeUInt32LE(0x4e4f534a, 16);
  text.copy(head, 20);
  head.writeUInt32LE(size, 20 + jsonLen); head.writeUInt32LE(0x004e4942, 24 + jsonLen);
  return Buffer.concat([head, ...chunks], head.length + size);
}

// ---------------------------------------------------------------------------------------------------- the command
function main(argv) {
  const files = argv.filter((a) => !a.startsWith('--'));
  const opt = (k) => { const a = argv.find((v) => v.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : ''; };
  const live = files[0], overlay = opt('overlay'), meta = opt('meta'), pristine = opt('pristine'), out = opt('out') || live;
  if (!live || !overlay || files.length !== 1) {
    console.error('usage: node tools/models/glbmerge.mjs <live.glb> --overlay=<overlay.glb> [--meta=<overlay.json>] [--pristine=<copy.glb>] [--out=<file>]');
    return 2;
  }
  const put = (path, data) => { mkdirSync(dirname(resolve(path)), { recursive: true }); writeFileSync(`${path}.tmp`, data); renameSync(`${path}.tmp`, path); };
  const liveBuf = readFileSync(live);
  let source = liveBuf, from = live;
  if (handEditsOf(liveBuf)) {
    // (the edits are in it already: the script's own output is the source)
    if (!pristine || !existsSync(pristine)) {
      console.error(`${live} has hand edits laid over it already: give the script's own output with --pristine=<file>${pristine ? ` (${pristine} is not there)` : ''}`);
      return 1;
    }
    const own = readFileSync(pristine), was = handEditsOf(liveBuf).source;
    if (handEditsOf(own)) { console.error(`${pristine} is not the script's own output: it has hand edits laid over it`); return 1; }
    if (was && printOf(own) !== was) console.error(`note: ${pristine} is not what ${live} was made from (the script has written the model since): the edits are laid over ${live} as it is`);
    else { source = own; from = pristine; }
  } else if (pristine && resolve(out) === resolve(live) && resolve(pristine) !== resolve(live)) {
    put(pristine, liveBuf);                // the script's own output, about to be written over: kept
  }
  const deleted = meta && existsSync(meta) ? (JSON.parse(readFileSync(meta, 'utf8')).deleted ?? []) : [];
  if (!Array.isArray(deleted) || deleted.some((n) => typeof n !== 'string')) { console.error(`${meta}: "deleted" is not a list of names`); return 1; }
  const merged = mergeOverlay(source, readFileSync(overlay), deleted);
  put(out, merged);
  const n = handEditsOf(merged), rel = (p) => relative(process.cwd(), resolve(p)) || p;
  console.log(`hand edits laid over ${rel(out)}: ${n.objects} object${n.objects === 1 ? '' : 's'} from ${rel(overlay)}${n.deleted ? `, ${n.deleted} taken away` : ''}`
    + ` (${(source.length / 1024).toFixed(0)} KB${from === live ? '' : ` of ${rel(from)}`} -> ${(merged.length / 1024).toFixed(0)} KB)`);
  return 0;
}

const invoked = () => { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (invoked()) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(`glbmerge: ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
}
