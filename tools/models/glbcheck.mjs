// Checks the model editor's file plumbing over every hand-built model (public/data/v1/landmarks/*.glb):
//   src/editor/model/glb.ts   readModel (a model as the editor's objects) and writeOverlay (edited objects as a GLB)
//   tools/models/glbmerge.mjs mergeOverlay (an overlay laid over what the Blender script wrote)
// against the game's own reader (src/gen/landmark.ts buildLandmark, on flat ground at height 0, where it adds nothing
// to a model's own coordinates):
//   a  readModel reads the file; its objects and triangle counts are the glTF's; its model-frame positions are, to the
//      bit, what buildLandmark draws (every triangle, as a multiset), instanced shapes and counts too; its colours are
//      parseLook's
//   b  no edits: every object written as an overlay and merged back gives the game the same model to the bit (triangle
//      for triangle: positions, normals, colours and material bytes, texture coordinates, instances: the merge makes
//      an unedited triangle the script's own again, tools/models/glbmerge.mjs trueUp), and readModel the same objects;
//      the overlay and the merged file are valid glTF with nothing unused in them
//   c  the largest object alone as the overlay: the same
//   d  an object deleted by name: exactly its triangles are gone (the largest; an instanced one; an Empty with the
//      objects under it)
//   e  an object the model does not have is added under the parent its overlay names, or at the root
//   f  an empty overlay changes nothing, and the merge keeps the file's own layout
//   g  an edit: the largest object moved 0.25 m: its triangles are there, their normals within 1.5 degrees, their
//      colours and material bytes the same; nothing else changed by a bit. How many normals came back true is counted,
//      and over all the models 95% of those on flat faces must (the merge gives a flat face's moved corners their
//      triangle's normal; without that only the normals three bytes hold exactly would be: a third)
// and all of it again on two copies of the file made here with its nodes moved, turned and scaled (evenly, then a
// different amount each axis, which with the turns makes a sheared world matrix): the scripts' own nodes only ever
// stand a little up or down, and the reader, the writer and the merge have to be right for any node.
//
//   node tools/models/glbcheck.mjs [name ...] [--dir=public/data/v1/landmarks] [--ts]
//
// readModel and writeOverlay are wasm/accra-model's (as in the editor); --ts: the TypeScript's (glb.ts readModelTs,
// writeOverlayTs; tools/models/glbrs.mjs holds the two the same to the bit).
//
// One line a file, then a summary; exits 1 if anything failed.
import { readdirSync, readFileSync } from 'node:fs';
import { glbBy, glbRsReady, readModel, writeOverlay } from '../../src/editor/model/glb.ts';
import { handEditsOf, mergeOverlay } from './glbmerge.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
if (!process.argv.includes('--ts')) await glbRsReady(readFileSync(`${ROOT}src/wasm/model/accra_model_bg.wasm`));
console.log(`the model's files read and written by ${glbBy() === 'rs' ? 'accra-model (Rust)' : 'the TypeScript'}`);
// (src/gen/landmark.ts as Node cannot take it: a constructor's `readonly` parameter is not a type to strip. The
// bundler Vite came with, rolldown, turns it into plain JavaScript here, nothing written to disk)
async function landmark() {
  const file = `${ROOT}src/gen/landmark.ts`;
  try { return await import(file); } catch { /* transformed below */ }
  const { transformSync } = await import('rolldown/utils');
  const made = transformSync(file, readFileSync(file, 'utf8'), { target: 'es2022' });
  if (made.errors?.length) throw new Error(`src/gen/landmark.ts: ${made.errors[0].message ?? made.errors[0]}`);
  return import(`data:text/javascript;base64,${Buffer.from(made.code).toString('base64')}`);
}
const { buildLandmark, parseLook } = await landmark();

const INSTANCING = 'EXT_mesh_gpu_instancing';
const FLAT = { heightAt: () => 0 };
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const build = (buf) => buildLandmark(ab(buf), [0, 0], [0, 0], FLAT);
const read = (buf) => readModel(ab(buf));
const jsonOf = (buf) => JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
const kb = (n) => `${(n / 1024).toFixed(0)}K`;

// ------------------------------------------------------------------------------------------------ a GLB's validity
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
/** what is wrong with `buf` as a glTF 2.0 binary in landmark form, with nothing unused in it */
function problems(buf) {
  const out = [];
  if (buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) return ['not a glTF 2 binary'];
  if (buf.readUInt32LE(8) !== buf.length) out.push('the length in the head is not the file\'s');
  const jsonLen = buf.readUInt32LE(12);
  if (jsonLen % 4 || buf.length % 4) out.push('a chunk is not 4-byte aligned');
  const binLen = buf.readUInt32LE(20 + jsonLen);
  if (buf.readUInt32LE(24 + jsonLen) !== 0x004e4942 || 28 + jsonLen + binLen !== buf.length || binLen % 4) out.push('the binary chunk is not the rest of the file');
  const j = jsonOf(buf), bin = buf.subarray(28 + jsonLen);
  if (j.asset?.version !== '2.0') out.push('no asset.version 2.0');
  if (j.buffers?.length !== 1 || j.buffers[0].byteLength !== binLen) out.push('buffers[0] is not the binary chunk');
  for (const k of ['nodes', 'meshes', 'materials', 'accessors', 'bufferViews', 'extensionsUsed', 'extensionsRequired']) if (j[k] && !j[k].length) out.push(`${k} is empty`);
  const nodes = j.nodes ?? [], meshes = j.meshes ?? [], accessors = j.accessors ?? [], views = j.bufferViews ?? [], materials = j.materials ?? [];
  const usedAcc = new Set(), usedMesh = new Set(), usedMat = new Set(), usedNode = new Set(), usedView = new Set();
  const data = (i) => {
    const a = accessors[i];
    if (!a) { out.push(`no accessor ${i}`); return null; }
    usedAcc.add(i);
    const v = views[a.bufferView], per = COMPS[a.type] * BYTES[a.componentType];
    if (!v || !per) { out.push(`accessor ${i} cannot be read`); return null; }
    usedView.add(a.bufferView);
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), len = a.count * per;
    if (at % 4) out.push(`accessor ${i} is not on a 4-byte boundary`);
    if ((a.byteOffset ?? 0) + len > v.byteLength || (v.byteOffset ?? 0) + v.byteLength > binLen) { out.push(`accessor ${i} runs past its buffer view`); return null; }
    const T = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : a.componentType === 5123 ? Uint16Array : Uint8Array;
    return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + len));
  };
  let instanced = false;
  const walk = (i) => {
    const n = nodes[i];
    if (!n) { out.push(`no node ${i}`); return; }
    if (usedNode.has(i)) { out.push(`node ${i} is reached twice`); return; }
    usedNode.add(i);
    if (n.mesh !== undefined) { if (!meshes[n.mesh]) out.push(`node ${i} has no mesh ${n.mesh}`); usedMesh.add(n.mesh); }
    const inst = n.extensions?.[INSTANCING]?.attributes;
    if (inst) {
      instanced = true;
      const counts = Object.entries(inst).map(([k, a]) => { const d = data(a); if (d && accessors[a].type !== (k === 'ROTATION' ? 'VEC4' : 'VEC3')) out.push(`node ${i}: its ${k} has the wrong type`); return accessors[a]?.count; });
      if (new Set(counts).size > 1) out.push(`node ${i}: its instances' attributes differ in count`);
    }
    if (n.children && !n.children.length) out.push(`node ${i} has an empty children list`);
    for (const c of n.children ?? []) walk(c);
  };
  for (const s of j.scenes ?? []) for (const i of s.nodes ?? []) walk(i);
  if (usedNode.size !== nodes.length) out.push(`${nodes.length - usedNode.size} nodes are not in the scene`);
  for (const mi of usedMesh) {
    const md = meshes[mi];
    if (!md?.primitives?.length) { out.push(`mesh ${mi} has no primitives`); continue; }
    for (const p of md.primitives) {
      const P = data(p.attributes.POSITION), N = p.attributes.NORMAL !== undefined ? data(p.attributes.NORMAL) : null;
      const T = p.attributes.TEXCOORD_0 !== undefined ? data(p.attributes.TEXCOORD_0) : null, I = p.indices !== undefined ? data(p.indices) : null;
      if (p.material !== undefined) { if (!materials[p.material]) out.push(`mesh ${mi}: no material ${p.material}`); usedMat.add(p.material); }
      if (!P || !N) { out.push(`mesh ${mi}: a primitive without positions or normals`); continue; }
      const n = P.length / 3, a = accessors[p.attributes.POSITION];
      if (N.length !== P.length || (T && T.length !== n * 2)) out.push(`mesh ${mi}: its attributes differ in count`);
      if (!a.min || !a.max) out.push(`mesh ${mi}: POSITION has no min and max`);
      else {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < P.length; i++) { const q = i % 3; if (P[i] < lo[q]) lo[q] = P[i]; if (P[i] > hi[q]) hi[q] = P[i]; }
        if (n && [0, 1, 2].some((q) => a.min[q] !== lo[q] || a.max[q] !== hi[q])) out.push(`mesh ${mi}: POSITION's min and max are not its values'`);
      }
      let bad = 0;
      for (let i = 0; i < N.length; i += 3) if (Math.abs(Math.hypot(N[i], N[i + 1], N[i + 2]) - 1) > 2e-3) bad++;
      if (bad) out.push(`mesh ${mi}: ${bad} normals are not unit length`);
      if (I) {
        if (I.length % 3) out.push(`mesh ${mi}: its indices are not triangles`);
        const top = accessors[p.indices].componentType === 5123 ? 65535 : accessors[p.indices].componentType === 5125 ? 4294967295 : 255;
        let over = 0;
        for (let i = 0; i < I.length; i++) if (I[i] >= n || I[i] === top) over++;
        if (over) out.push(`mesh ${mi}: ${over} indices past its vertices`);
      }
    }
  }
  if (usedMesh.size !== meshes.length) out.push(`${meshes.length - usedMesh.size} meshes are not used`);
  if (usedMat.size !== materials.length) out.push(`${materials.length - usedMat.size} materials are not used`);
  if (usedAcc.size !== accessors.length) out.push(`${accessors.length - usedAcc.size} accessors are not used`);
  if (usedView.size !== views.length) out.push(`${views.length - usedView.size} buffer views are not used`);
  if (instanced !== !!j.extensionsUsed?.includes(INSTANCING)) out.push('extensionsUsed does not say whether the file has instances');
  if (j.extensionsRequired?.includes(INSTANCING) && !instanced) out.push('extensionsRequired names instancing the file does not have');
  return out;
}

// ------------------------------------------------------------------------------------------------ comparing
/** a part's (or several parts') triangles: 9 numbers a triangle and the rest of what the game draws them with */
function pool(parts) {
  const ps = parts.filter(Boolean), n = ps.reduce((a, p) => a + p.positions.length / 3, 0);
  const o = { n: n / 3, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Uint8Array(n * 4), ext: new Uint8Array(n * 4) };
  let at = 0;
  for (const p of ps) {
    o.pos.set(p.positions, at * 3); o.nrm.set(p.normals, at * 3); o.uv.set(p.uvs, at * 2); o.col.set(p.colors, at * 4); o.ext.set(p.extra, at * 4);
    at += p.positions.length / 3;
  }
  return o;
}
const COS = Math.cos((1.5 * Math.PI) / 180);
/** the finishes whose texture coordinates the game reads from the file (murals, stone pitching, gravel) */
const textured = (a) => (a >= 49 && a < 65) || a === 12 || a === 66;

/** vertex `i` of A against vertex `j` of B: '' or what differs. `how`: 0 the place alone (within `tol`); 1 the place
 *  (within `tol`), the normal within 1.5 degrees, the colour and material bytes, and where the game reads the file's
 *  texture coordinates, those within `uvStep`; 2 everything the game draws with, to the bit */
function vertexDiff(A, i, B, j, tol, how, uvStep) {
  for (let q = 0; q < 3; q++) if (!(Math.abs(A.pos[i * 3 + q] - B.pos[j * 3 + q]) <= tol)) return `position ${[0, 1, 2].map((k) => A.pos[i * 3 + k]).join(',')} against ${[0, 1, 2].map((k) => B.pos[j * 3 + k]).join(',')}`;
  if (!how) return '';
  const ax = A.nrm[i * 3], ay = A.nrm[i * 3 + 1], az = A.nrm[i * 3 + 2], bx = B.nrm[j * 3], by = B.nrm[j * 3 + 1], bz = B.nrm[j * 3 + 2];
  if (how === 2) { if (ax !== bx || ay !== by || az !== bz) return `normal ${ax},${ay},${az} against ${bx},${by},${bz}`; }
  else {
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
    if ((la > 0 || lb > 0) && !((ax * bx + ay * by + az * bz) / (la * lb) >= COS)) return `normal ${ax},${ay},${az} against ${bx},${by},${bz}`;
  }
  for (let q = 0; q < 4; q++) {
    if (A.col[i * 4 + q] !== B.col[j * 4 + q]) return `colour ${A.col.subarray(i * 4, i * 4 + 4)} against ${B.col.subarray(j * 4, j * 4 + 4)}`;
    if (A.ext[i * 4 + q] !== B.ext[j * 4 + q]) return `material bytes ${A.ext.subarray(i * 4, i * 4 + 4)} against ${B.ext.subarray(j * 4, j * 4 + 4)}`;
  }
  // (within tolerances, texture coordinates only where the game takes them from the file, in the opaque part; elsewhere
  // it makes them from the place and the normal, which a normal a hair off turns)
  if (how === 2 || (uvStep > 0 && textured(A.col[i * 4 + 3]))) for (let q = 0; q < 2; q++) if (!(Math.abs(A.uv[i * 2 + q] - B.uv[j * 2 + q]) <= (how === 2 ? 0 : uvStep))) return `texture coordinate ${A.uv[i * 2]},${A.uv[i * 2 + 1]} against ${B.uv[j * 2]},${B.uv[j * 2 + 1]}`;
  return '';
}

/** A's triangles against B's as multisets: each of A's given one of B's not yet taken (found through a grid of their
 *  centroids) whose three corners agree. '' or what is wrong */
function matchTriangles(A, B, tol, how, uvStep) {
  if (A.n !== B.n) return `${A.n} triangles against ${B.n}`;
  const n = B.n, cell = 0.02;
  let size = 1024;
  while (size < n * 2) size *= 2;
  const head = new Int32Array(size).fill(-1), next = new Int32Array(n), used = new Uint8Array(n), mask = size - 1;
  const hash = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) & mask;
  const centre = (T, t, q) => (T.pos[t * 9 + q] + T.pos[t * 9 + 3 + q] + T.pos[t * 9 + 6 + q]) / 3;
  for (let t = 0; t < n; t++) {
    const h = hash(Math.floor(centre(B, t, 0) / cell), Math.floor(centre(B, t, 1) / cell), Math.floor(centre(B, t, 2) / cell));
    next[t] = head[h]; head[h] = t;
  }
  for (let t = 0; t < n; t++) {
    const c = [centre(A, t, 0), centre(A, t, 1), centre(A, t, 2)];
    const lo = c.map((v) => Math.floor((v - tol) / cell)), hi = c.map((v) => Math.floor((v + tol) / cell));
    let found = false, near = '';
    for (let ix = lo[0]; ix <= hi[0] && !found; ix++) for (let iy = lo[1]; iy <= hi[1] && !found; iy++) for (let iz = lo[2]; iz <= hi[2] && !found; iz++) {
      for (let u = head[hash(ix, iy, iz)]; u >= 0; u = next[u]) {
        if (used[u]) continue;
        let d = '';
        for (let k = 0; k < 3 && !d; k++) d = vertexDiff(A, t * 3 + k, B, u * 3 + k, tol, how, uvStep);
        if (!d) { used[u] = 1; found = true; break; }
        if (!near && !vertexDiff(A, t * 3, B, u * 3, tol, 0, 0)) near = d;
      }
    }
    if (!found) return `triangle ${t} at ${c.map((v) => v.toFixed(4)).join(',')} has no match${near ? ` (nearest differs in ${near})` : ''}`;
  }
  return '';
}

/** B's triangles are A's, one for one in order; if not in order, as multisets */
function sameTriangles(A, B, tol, how, uvStep) {
  if (A.n !== B.n) return `${A.n} triangles against ${B.n}`;
  for (let v = 0; v < A.n * 3; v++) if (vertexDiff(A, v, B, v, tol, how, uvStep)) return matchTriangles(A, B, tol, how, uvStep);
  return '';
}

/** the game's model from `b` against the one from `a`: '' or what differs. `exact`: to the bit (an overlay that edits
 *  nothing); else within the tolerances an edit is allowed (1e-4 m, 1.5 degrees, a step of the texture's box) */
function sameBuild(a, b, uvStep, exact) {
  if (a.tris !== b.tris) return `${b.tris} triangles against ${a.tris}`;
  const tol = exact ? 0 : 1e-4, how = exact ? 2 : 1;
  for (const k of ['opaque', 'glass', 'clear']) {
    if (!a[k] !== !b[k]) return `${k}: one has it, the other not`;
    if (!a[k]) continue;
    const d = sameTriangles(pool([a[k]]), pool([b[k]]), tol, how, k === 'opaque' ? uvStep : 0);
    if (d) return `${k}: ${d}`;
  }
  if (a.instanced.length !== b.instanced.length) return `${b.instanced.length} instanced parts against ${a.instanced.length}`;
  for (let i = 0; i < a.instanced.length; i++) {
    const x = a.instanced[i], y = b.instanced[i];
    if (x.count !== y.count || x.glass !== y.glass || x.near !== y.near) return `instanced part ${i}: ${y.count} instances against ${x.count}${x.near !== y.near ? ', near differs' : ''}`;
    for (let k = 0; k < x.matrices.length; k++) if (!(Math.abs(x.matrices[k] - y.matrices[k]) <= (exact ? 0 : 1e-5))) return `instanced part ${i}: instance ${k >> 4}'s matrix differs`;
    const d = sameTriangles(pool([x.shape]), pool([y.shape]), tol, how, x.glass ? 0 : uvStep);
    if (d) return `instanced part ${i}: ${d}`;
  }
  return '';
}

/** an object's triangles as the game would have them: 9 numbers a triangle (positions alone) */
function trianglesOf(objects) {
  const n = objects.reduce((a, o) => a + o.mesh.idx.length, 0), pos = new Float32Array(n * 3);
  let at = 0;
  for (const o of objects) for (let k = 0; k < o.mesh.idx.length; k++, at++) { const v = o.mesh.idx[k]; pos[at * 3] = o.mesh.pos[v * 3]; pos[at * 3 + 1] = o.mesh.pos[v * 3 + 1]; pos[at * 3 + 2] = o.mesh.pos[v * 3 + 2]; }
  return { n: n / 3, pos };
}
const joined = (...ts) => { const o = { n: ts.reduce((a, t) => a + t.n, 0), pos: new Float32Array(ts.reduce((a, t) => a + t.pos.length, 0)) }; let at = 0; for (const t of ts) { o.pos.set(t.pos, at); at += t.pos.length; } return o; };
const drawnOf = (b) => { const p = pool([b.opaque, b.glass, b.clear]); return { n: p.n, pos: p.pos }; };
const instancedTris = (b) => b.instanced.reduce((a, i) => a + (i.shape.positions.length / 9) * i.count, 0);

/** what readModel gives for two files: '' or what differs (positions within tol, normals and texture coordinates within a step) */
function sameObjects(A, B) {
  if (A.objects.length !== B.objects.length) return `${B.objects.length} objects against ${A.objects.length}`;
  if (JSON.stringify(A.empties) !== JSON.stringify(B.empties)) return 'the empties differ';
  for (let i = 0; i < A.objects.length; i++) {
    const a = A.objects[i], b = B.objects[i], w = `object ${a.name}`;
    if (a.name !== b.name || a.meshName !== b.meshName || a.path.join('/') !== b.path.join('/')) return `${w}: is ${b.name} (mesh ${b.meshName}, under ${b.path.join('/')})`;
    if (a.nSrc !== b.nSrc) return `${w}: ${b.nSrc} triangles against ${a.nSrc}`;
    if (JSON.stringify(a.mats) !== JSON.stringify(b.mats)) return `${w}: its materials are ${b.mats} against ${a.mats}`;
    if (JSON.stringify(a.trs) !== JSON.stringify(b.trs) || JSON.stringify(a.world) !== JSON.stringify(b.world)) return `${w}: its place differs`;
    if (!a.uvBox !== !b.uvBox) return `${w}: texture coordinates in one, not the other`;
    if (!a.inst !== !b.inst || (a.inst && (a.inst.count !== b.inst.count || ['t', 'r', 's'].some((k) => !a.inst[k] !== !b.inst[k] || (a.inst[k] && Buffer.compare(Buffer.from(a.inst[k].buffer), Buffer.from(b.inst[k].buffer))))))) return `${w}: its instances differ`;
    for (let k = 0; k < a.mesh.idx.length; k++) {
      const u = a.mesh.idx[k], v = b.mesh.idx[k];
      for (let q = 0; q < 3; q++) {
        if (!(Math.abs(a.mesh.pos[u * 3 + q] - b.mesh.pos[v * 3 + q]) <= 1e-4)) return `${w}: corner ${k} is at another place`;
        if (Math.abs(a.mesh.nrm[u * 3 + q] - b.mesh.nrm[v * 3 + q]) > 2) return `${w}: corner ${k}'s normal differs`;
        if (a.mesh.col[u * 4 + q] !== b.mesh.col[v * 4 + q]) return `${w}: corner ${k}'s colour differs`;
      }
      if (a.mats[a.mesh.pm[u * 2]] !== b.mats[b.mesh.pm[v * 2]]) return `${w}: corner ${k}'s material differs`;
      if (a.uvBox) for (let q = 0; q < 2; q++) {
        const x = a.uvBox[q] + (a.mesh.uv[u * 2 + q] / 65535) * (a.uvBox[q + 2] - a.uvBox[q]), y = b.uvBox[q] + (b.mesh.uv[v * 2 + q] / 65535) * (b.uvBox[q + 2] - b.uvBox[q]);
        if (!(Math.abs(x - y) <= (a.uvBox[q + 2] - a.uvBox[q]) / 30000)) return `${w}: corner ${k}'s texture coordinate differs`;
      }
    }
  }
  return '';
}

const overlayOf = (o, as = {}) => ({ name: o.name, meshName: o.meshName, parent: o.path[0] ?? null, mesh: o.mesh, mats: o.mats, uvBox: o.uvBox, trs: o.trs, world: o.world, inst: o.inst, ...as });
const overlay = (objects) => Buffer.from(writeOverlay(objects));

// ------------------------------------------------------------------------------------------------ one file
function check(name, buf) {
  const fails = [], notes = [];
  const fail = (step, why) => { if (why) fails.push(`${step}: ${why}`); return !why; };
  const j = jsonOf(buf);
  if (handEditsOf(buf)) notes.push('has hand edits');

  // ---- a
  const model = read(buf), game = build(buf);
  const nodes = j.nodes ?? [], meshNodes = [];
  const walk = (i) => { if (nodes[i].mesh !== undefined && j.meshes[nodes[i].mesh]) meshNodes.push(nodes[i]); for (const c of nodes[i].children ?? []) walk(c); };
  for (const i of j.scenes?.[j.scene ?? 0]?.nodes ?? []) walk(i);
  const trisOfNode = (n) => j.meshes[n.mesh].primitives.filter((p) => p.mode === undefined || p.mode === 4).reduce((a, p) => a + j.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
  fail('a', model.objects.length !== meshNodes.length ? `${model.objects.length} objects, the file has ${meshNodes.length} nodes with a mesh` : '');
  fail('a', model.bytes !== buf.length ? 'bytes is not the file\'s size' : '');
  let total = 0, drawn = 0;
  const seen = new Map();
  model.objects.forEach((o, i) => {
    const n = meshNodes[i];
    if (!n) return;
    const k = (seen.get(n.name ?? '') ?? 0) + 1;
    seen.set(n.name ?? '', k);
    const want = trisOfNode(n);
    if (o.name !== (k > 1 ? `${n.name ?? ''} #${k}` : n.name ?? '')) fail('a', `object ${i} is named ${o.name}, its node ${n.name}`);
    if (o.nSrc !== want || o.mesh.idx.length !== want * 3) fail('a', `${o.name}: ${o.nSrc} triangles, the file says ${want}`);
    if (!!o.inst !== !!n.extensions?.[INSTANCING]) fail('a', `${o.name}: instanced in one, not the other`);
    total += o.nSrc * (o.inst ? o.inst.count : 1);
    if (!o.inst) drawn += o.nSrc;
    const nv = o.mesh.pos.length / 3;
    if (o.mesh.nrm.length !== nv * 3 || o.mesh.col.length !== nv * 4 || o.mesh.pm.length !== nv * 2 || (o.mesh.uv && o.mesh.uv.length !== nv * 2) || !!o.mesh.uv !== !!o.uvBox) fail('a', `${o.name}: its arrays differ in length`);
    for (let v = 0; v < nv; v++) {
      const m = o.mats[o.mesh.pm[v * 2]];
      if (m === undefined || o.mesh.pm[v * 2 + 1] !== 0 || o.mesh.col[v * 4 + 3] !== 255) { fail('a', `${o.name}: vertex ${v}'s material bytes`); break; }
      if (/^(op|gl|cg|mu)_/.test(m)) { const c = parseLook(m).rgb; if (c[0] !== o.mesh.col[v * 4] || c[1] !== o.mesh.col[v * 4 + 1] || c[2] !== o.mesh.col[v * 4 + 2]) { fail('a', `${o.name}: ${m} is coloured ${o.mesh.col.subarray(v * 4, v * 4 + 3)}, parseLook says ${c}`); break; } }
    }
  });
  fail('a', total !== game.tris ? `${total} triangles in all, the game draws ${game.tris}` : '');
  const plain = model.objects.filter((o) => !o.inst), inst = model.objects.filter((o) => o.inst);
  fail('a', matchTriangles(trianglesOf(plain), drawnOf(game), 0, 0, 0));
  // (an instanced object: a part of the game's for each of its primitives, in order, each with its shape and count)
  let gi = 0;
  for (const o of inst) {
    const prims = j.meshes[meshNodes[model.objects.indexOf(o)].mesh].primitives.length, parts = game.instanced.slice(gi, gi + prims);
    gi += prims;
    const shape = { n: parts.reduce((a, p) => a + p.shape.positions.length / 9, 0), pos: Float32Array.from(parts.flatMap((p) => Array.from(p.shape.positions))) };
    const mine = trianglesOf([o]);
    if (parts.some((p) => p.count !== o.inst.count)) fail('a', `${o.name}: ${o.inst.count} instances, the game draws ${parts.map((p) => p.count)}`);
    else if (shape.n !== mine.n || shape.pos.some((v, k) => v !== mine.pos[k])) fail('a', `${o.name}: its shape is not the game's`);
  }
  fail('a', gi !== game.instanced.length ? `${game.instanced.length} instanced parts in the game, ${gi} here` : '');

  // the step of a texture coordinate through its box, the widest of the model's
  const uvStep = model.objects.reduce((a, o) => (o.uvBox ? Math.max(a, (o.uvBox[2] - o.uvBox[0]) / 60000, (o.uvBox[3] - o.uvBox[1]) / 60000) : a), 0);
  const through = (step, ov, deleted, want) => {
    let merged;
    try { merged = mergeOverlay(buf, ov, deleted); } catch (e) { fail(step, `mergeOverlay: ${e.message}`); return null; }
    for (const p of problems(ov)) fail(step, `the overlay: ${p}`);
    for (const p of problems(merged)) fail(step, `the merged file: ${p}`);
    if (!handEditsOf(merged)) fail(step, 'the merged file has no marker');
    if (want) { try { fail(step, sameBuild(game, build(merged), uvStep, true)); } catch (e) { fail(step, `buildLandmark: ${e.message}`); } }
    return merged;
  };

  // ---- b: every object, unchanged
  const all = overlay(model.objects.map((o) => overlayOf(o)));
  const round = through('b', all, [], true);
  if (round) try { fail('b', sameObjects(model, read(round))); } catch (e) { fail('b', `readModel of the merged file: ${e.message}`); }
  // (materials go by name: the merged file has the source's own, each once)
  if (round) fail('b', JSON.stringify(jsonOf(round).materials ?? []) !== JSON.stringify(j.materials ?? []) ? 'the merged file\'s materials are not the source\'s' : '');
  notes.push(`b ${kb(all.length)} -> ${kb(round?.length ?? 0)}`);

  // ---- c: the largest object alone
  const largest = model.objects.reduce((a, o) => (!a || o.nSrc > a.nSrc ? o : a), null);
  if (largest) {
    const one = overlay([overlayOf(largest)]), merged = through('c', one, [], true);
    if (merged) try { fail('c', sameObjects(model, read(merged))); } catch (e) { fail('c', `readModel of the merged file: ${e.message}`); }
    notes.push(`c ${kb(one.length)} -> ${kb(merged?.length ?? 0)}`);
  }

  // ---- d: deleted by name
  const none = overlay([]);
  const without = (step, names, goneObjects) => {
    const merged = through(step, none, names, false);
    if (!merged) return;
    const g = build(merged), left = read(merged);
    const gonePlain = goneObjects.filter((o) => !o.inst), goneInst = goneObjects.reduce((a, o) => a + (o.inst ? o.nSrc * o.inst.count : 0), 0);
    fail(step, g.tris !== game.tris - gonePlain.reduce((a, o) => a + o.nSrc, 0) - goneInst ? `${g.tris} triangles left of ${game.tris}` : '');
    fail(step, instancedTris(g) !== instancedTris(game) - goneInst ? 'the instanced triangles left are not the others\'' : '');
    fail(step, matchTriangles(joined(drawnOf(g), trianglesOf(gonePlain)), drawnOf(game), 0, 0, 0));
    const keep = model.objects.filter((o) => !goneObjects.includes(o));
    fail(step, left.objects.map((o) => `${o.name}:${o.nSrc}`).join('|') !== keep.map((o) => `${o.name}:${o.nSrc}`).join('|') ? 'the objects left are not the others' : '');
  };
  if (largest) without('d', [largest.name], [largest]);
  if (inst.length && inst[0] !== largest) without('d (instanced)', [inst[0].name], [inst[0]]);
  const parentName = model.objects.find((o) => o.path.length)?.path[0];
  if (parentName !== undefined) without('d (empty)', [parentName], model.objects.filter((o) => o.path.includes(parentName)));

  // ---- e: an object the model does not have: a copy of the largest, and of the first object under another, each
  // under the parent it names; and one whose parent is not there, at the root
  for (const like of new Set([largest, model.objects.find((o) => o.path.length)].filter(Boolean))) {
    const added = through('e', overlay([overlayOf(like, { name: 'glbcheck-new-object' })]), [], false);
    if (!added) continue;
    const g = build(added), m = read(added), o = m.objects.find((x) => x.name === 'glbcheck-new-object');
    const more = like.nSrc * (like.inst ? like.inst.count : 1);
    fail('e', g.tris !== game.tris + more ? `${g.tris} triangles, ${game.tris} and ${more} more were due` : '');
    fail('e', !o || o.path.join('/') !== like.path.join('/') || o.nSrc !== like.nSrc ? `the new object is not under ${like.path[0] ?? 'the root'}` : '');
    fail('e', o && JSON.stringify(o.world) !== JSON.stringify(like.world) ? 'the new object does not stand where the one it copies does' : '');
    if (!like.inst) fail('e', matchTriangles(drawnOf(g), joined(drawnOf(game), trianglesOf([like])), 1e-4, 0, 0));
    else fail('e', instancedTris(g) !== instancedTris(game) + more ? 'the new object\'s instances are not drawn' : '');
    if (m.objects.length !== model.objects.length + 1) fail('e', `${m.objects.length} objects, ${model.objects.length + 1} were due`);
  }
  if (largest) {
    const orphan = through('e', overlay([overlayOf(largest, { name: 'glbcheck-new-object', parent: 'glbcheck-no-such-parent' })]), [], false);
    if (orphan && read(orphan).objects.find((x) => x.name === 'glbcheck-new-object')?.path.length !== 0) fail('e', 'an object whose parent is not there is not at the root');
  }

  // ---- g: an edit: the largest object that is drawn as it stands, moved 0.25 m east and 0.1 m up
  const big = plain.reduce((a, o) => (!a || o.nSrc > a.nSrc ? o : a), null);
  let edit = null;
  if (big?.nSrc) {
    const D = [0.25, 0.1, 0], pos = Float32Array.from(big.mesh.pos, (v, k) => v + D[k % 3]);
    const moved = through('g', overlay([overlayOf(big, { mesh: { ...big.mesh, pos } })]), [], false);
    if (moved) {
      const A = pool([game.opaque, game.glass, game.clear]), B = pool([build(moved).opaque, build(moved).glass, build(moved).clear]);
      let n = 0, worst = 0, trueAgain = 0, flat = 0, flatTrue = 0, why = A.n !== B.n ? `${B.n} triangles against ${A.n}` : '';
      for (let t = 0; t < A.n && !why; t++) {
        let still = true, shifted = true;
        for (let k = 0; k < 9; k++) { const d = B.pos[t * 9 + k] - A.pos[t * 9 + k]; if (d !== 0) still = false; if (!(Math.abs(d - D[k % 3]) <= 1e-4)) shifted = false; }
        if (still) { for (let k = 0; k < 9 && !why; k++) if (A.nrm[t * 9 + k] !== B.nrm[t * 9 + k]) why = `triangle ${t}, not moved: its normal changed`; continue; }
        if (!shifted) { why = `triangle ${t} is neither where it was nor 0.25 m east and 0.1 m up`; break; }
        n++;
        // (the triangle's own normal, from its corners as the script has them: a corner whose normal that is, is a flat face's)
        const p = A.pos.subarray(t * 9, t * 9 + 9), ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2];
        const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, fl = Math.hypot(fx, fy, fz);
        for (let c = t * 3; c < t * 3 + 3 && !why; c++) {
          const dot = A.nrm[c * 3] * B.nrm[c * 3] + A.nrm[c * 3 + 1] * B.nrm[c * 3 + 1] + A.nrm[c * 3 + 2] * B.nrm[c * 3 + 2];
          const deg = (Math.acos(Math.min(1, dot)) * 180) / Math.PI;
          if (!(deg <= 1.5)) why = `triangle ${t}, moved: its normal turned ${deg.toFixed(2)} degrees`;
          if (deg > worst) worst = deg;
          if (deg < 0.03) trueAgain++;
          if (fl > 1e-3 * Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) && Math.abs((fx * A.nrm[c * 3] + fy * A.nrm[c * 3 + 1] + fz * A.nrm[c * 3 + 2]) / fl) > Math.cos((0.02 * Math.PI) / 180)) { flat++; if (deg < 0.03) flatTrue++; }
          for (let q = 0; q < 4 && !why; q++) if (A.col[c * 4 + q] !== B.col[c * 4 + q] || A.ext[c * 4 + q] !== B.ext[c * 4 + q]) why = `triangle ${t}, moved: its colour or material bytes changed`;
        }
      }
      fail('g', why || (n !== big.nSrc ? `${n} triangles moved, ${big.nSrc} were due` : ''));
      edit = { corners: n * 3, trueAgain, worst, flat, flatTrue };
      notes.push(`g ${big.nSrc} moved, normals within ${worst.toFixed(2)} deg`);
    }
  }

  // ---- f: nothing laid over
  const same = through('f', none, [], true);
  if (same) {
    const s = jsonOf(same);
    for (const k of ['nodes', 'meshes', 'materials', 'accessors', 'bufferViews']) if ((s[k]?.length ?? 0) !== (j[k]?.length ?? 0)) fail('f', `${s[k]?.length ?? 0} ${k} against ${j[k]?.length ?? 0}`);
    const { extras: _, buffers: _b, bufferViews: _v, ...rest } = s, { extras: _e, buffers: _c, bufferViews: _w, ...was } = j;
    if (!handEditsOf(buf) && JSON.stringify(rest) !== JSON.stringify(was)) fail('f', 'the JSON is not the file\'s own');
  }
  return { fails, notes, objects: model.objects.length, tris: game.tris, largest, edit };
}

/** `buf` with its nodes moved, turned and scaled: the scene's roots one way, the nodes under them another (on top of
 *  what they had). `uneven`: a different scale each axis */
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

// ------------------------------------------------------------------------------------------------ every file
const args = process.argv.slice(2), dir = (args.find((a) => a.startsWith('--dir=')) ?? `--dir=${ROOT}public/data/v1/landmarks`).slice(6);
const only = args.filter((a) => !a.startsWith('--')).map((a) => a.replace(/\.glb$/, ''));
const files = readdirSync(dir).filter((f) => f.endsWith('.glb') && (!only.length || only.includes(f.slice(0, -4)))).sort();
let failed = 0, objects = 0, tris = 0, bytes = 0, corners = 0, trueAgain = 0, worst = 0, flat = 0, flatTrue = 0;
const t0 = performance.now();
for (const f of files) {
  const buf = readFileSync(`${dir}/${f}`), t = performance.now();
  let r;
  try { r = check(f, buf); } catch (e) { r = { fails: [`stopped: ${e.stack ?? e}`], notes: [], objects: 0, tris: 0, largest: null }; }
  for (const [how, uneven] of [['turned', false], ['turned and scaled unevenly', true]]) {
    try { r.fails.push(...check(f, turned(buf, uneven)).fails.map((why) => `${how}: ${why}`)); } catch (e) { r.fails.push(`${how}: stopped: ${e.stack ?? e}`); }
  }
  objects += r.objects; tris += r.tris; bytes += buf.length;
  if (r.edit) { corners += r.edit.corners; trueAgain += r.edit.trueAgain; worst = Math.max(worst, r.edit.worst); flat += r.edit.flat; flatTrue += r.edit.flatTrue; }
  if (r.fails.length) failed++;
  console.log(`${r.fails.length ? 'FAIL' : 'ok  '} ${f.slice(0, -4).padEnd(24)} ${kb(buf.length).padStart(6)} ${String(r.objects).padStart(4)} objects ${String(r.tris).padStart(8)} tris  ${r.notes.join(', ')}`
    + `${r.largest ? ` (${r.largest.name}, ${r.largest.nSrc} tris)` : ''}  ${((performance.now() - t) / 1000).toFixed(1)} s`);
  for (const why of r.fails.slice(0, 8)) console.log(`       ${why}`);
  if (r.fails.length > 8) console.log(`       ... and ${r.fails.length - 8} more`);
}
console.log(`\n${files.length} models (${(bytes / 1048576).toFixed(1)} MB, ${objects} objects, ${tris} triangles drawn) in ${((performance.now() - t0) / 1000).toFixed(0)} s: `
  + `${failed ? `${failed} FAILED` : 'all pass'} (a read, b all objects round trip, c largest alone, d deletions, e additions, f empty overlay, g an object moved; each as the file is, with its nodes turned, and turned and scaled unevenly)`);
// (g's count, over all the models: a flat face's moved corners get their triangle's normal back, all but those of
// faces not quite flat, which keep the bytes'. Were that step lost, only the normals bytes hold exactly would be true)
const flatShare = flatTrue / (flat || 1), flatOk = !flat || only.length > 0 || flatShare >= 0.95;
console.log(`b, c: what the game draws from the merged file is the source's to the bit. g: of ${corners} moved corners, ${trueAgain} (${((trueAgain / (corners || 1)) * 100).toFixed(1)}%) have their normal true again `
  + `(within 0.03 degrees), the rest within ${worst.toFixed(2)} degrees (a normal goes through three bytes in the editor); of the ${flat} on flat faces, ${(flatShare * 100).toFixed(1)}%${flatOk ? '' : ': FAILED, 95% were due'}`);
process.exitCode = failed || !files.length || !flatOk ? 1 : 0;
