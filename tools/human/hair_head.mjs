// The hair's head (Phase 8, ADR-0012): the universal topology's head, neck and shoulders as Clay's hair system
// (src/hair/vendor, Kobina's hair project) grows its styles on, in its head space. One head for every character: the
// styles are grown on it once and follow each character's own head by the anchors (src/human/hair/fit.ts).
//
// His own head bake (tools/hair/vendor/scripts/bake-head.ts) does the same for a glTF head; this runs his mesh code
// (lib/mesh.ts: caps, Loop subdivision, the limit surface, the distance field) on hm08's base mesh, read from Clay and
// never written there:
//   1. the base mesh above the chest (the head, the neck, the shoulders: long hair rests on them), its holes capped (the
//      eyes' and any other pushed in, the cut flat);
//   2. two levels of Loop subdivision onto the limit surface (roots are sampled on its vertices);
//   3. fitted (a scale and an offset) to his reference cranium, first the top of the head, then the scalp, as his bake;
//   4. the signed distance on a 4 mm grid down to the shoulders (his: 3 mm, the head only; the bust here is the body's
//      own, not capsules), the head's occlusion from it, and the scalp patch for the shells;
//   5. the anchors: hm08 vertices spread over the head, the neck and the shoulders (farthest points), whose places on
//      any character carry the hair there;
//   6. hm08's face in his head space (landmarks.py's points, .cache/human/landmarks.json): his face kit's landmarks
//      (head/face.ts FACE_LANDMARKS: the mouth, the nose's base, the chin, the jaw's angle, the brow) and the ears' zone
//      (his scalp config), measured as Clay's own street heads were (src/hair/slots.ts headScalp).
//
//   node tools/human/hair_head.mjs        writes public/data/v1/npc/human/hair/{head.bin, scalp.bin, head_sdf.bin, head.json}
import './ts_hooks.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { clay, here } from '../clay.mjs';


const url = (p) => new URL(`file://${clay(p)}`).href;
const mesh = await import(url('tools/hair/vendor/scripts/lib/mesh.ts'));
const { craniumSdf } = await import(url('src/hair/vendor/head/headSdf.ts'));
const { scalpPoint } = await import(url('src/hair/vendor/head/scalp.ts'));
const { encodeSdfGrid, SdfGrid } = await import(url('src/hair/vendor/head/sdfGrid.ts'));
const { encodeHeadAsset } = await import(url('src/hair/vendor/head/headAsset.ts'));

const PACK = here('public/data/v1/npc/human');
const OUT = `${PACK}/hair`;
const t0 = performance.now();
/** how far below the top of the head the cut is (m): the shoulders' tops and the upper chest are kept */
const CUT = 0.42;
/** the distance field's cell (m) */
const CELL = 0.004;
/** anchors: on the head (above the chin), and on the neck and shoulders */
const ANCHORS_HEAD = 160, ANCHORS_BUST = 40;

// ---- hm08's base mesh (tools/human/hbas.py: HBAS v1)
function readBase(path) {
  const raw = readFileSync(path);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HBAS') throw new Error('base.bin: not HBAS');
  const n = dv.getUint32(8, true), f = dv.getUint32(12, true);
  const pos = new Float32Array(buf.slice(24, 24 + 12 * n));
  const fv = new Uint16Array(buf.slice(24 + 12 * n, 24 + 12 * n + 8 * f));
  return { pos, fv, n, f, check: dv.getUint32(20, true) };
}
const base = readBase(`${PACK}/base.bin`);
let top = -Infinity;
for (let v = 0; v < base.n; v++) top = Math.max(top, base.pos[v * 3 + 1]);
const cutY = top - CUT;

// the faces wholly above the cut, triangulated as the bake does (0-2 diagonal), on their own vertices
const keep = new Int32Array(base.n).fill(-1), kept = [];
const tris = [];
for (let k = 0; k < base.f; k++) {
  const q = Array.from(base.fv.subarray(k * 4, k * 4 + 4)).filter((i) => i !== 0xffff);
  if (q.some((i) => base.pos[i * 3 + 1] < cutY)) continue;
  for (const i of q) if (keep[i] < 0) { keep[i] = kept.length; kept.push(i); }
  tris.push(keep[q[0]], keep[q[1]], keep[q[2]]);
  if (q.length === 4) tris.push(keep[q[0]], keep[q[2]], keep[q[3]]);
}
const raw = { positions: Float32Array.from(kept.flatMap((i) => [base.pos[i * 3], base.pos[i * 3 + 1], base.pos[i * 3 + 2]])), indices: Uint32Array.from(tris) };
console.log(`cut: ${kept.length} of hm08's ${base.n} vertices above y ${cutY.toFixed(3)} (top ${top.toFixed(3)}), ${tris.length / 3} triangles`);

// ---- 1. caps: the cut and the arms' stumps flat, the eyes' and other small holes pushed in
const rawNormals = mesh.vertexNormals(raw);
const loops = mesh.boundaryLoops(raw);
const flatLoop = (loop) => mesh.loopCentre(raw, loop)[1] < cutY + 0.06;
const closed = mesh.capHoles(raw, (loop) => {
  const c = mesh.loopCentre(raw, loop);
  if (flatLoop(loop)) return c;
  let radius = 0;
  const n = [0, 0, 0];
  for (const v of loop) {
    radius += Math.hypot(raw.positions[v * 3] - c[0], raw.positions[v * 3 + 1] - c[1], raw.positions[v * 3 + 2] - c[2]) / loop.length;
    for (let a = 0; a < 3; a++) n[a] += rawNormals[v * 3 + a];
  }
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [c[0] - (n[0] / l) * radius, c[1] - (n[1] / l) * radius, c[2] - (n[2] / l) * radius];
});
console.log(`holes: ${loops.map((l) => `${l.length}${flatLoop(l) ? ' (flat)' : ''}`).join(', ')}`);

// ---- 2. smooth
const level1 = mesh.loopSubdivide(closed);
const smooth = mesh.loopLimit(mesh.loopSubdivide(level1));
const coarse = mesh.loopLimit(level1);

// ---- 3. the fit to his reference cranium (bake-head.ts's, on the head above the shoulders)
function nelderMead(f, x0, step, iterations = 600) {
  const n = x0.length;
  let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[i] : 0)))];
  let values = simplex.map(f);
  for (let it = 0; it < iterations; it++) {
    const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    simplex = order.map((i) => simplex[i]);
    values = order.map((i) => values[i]);
    const centre = x0.map((_, j) => simplex.slice(0, n).reduce((s, p) => s + p[j], 0) / n);
    const at = (t) => centre.map((c, j) => c + t * (c - simplex[n][j]));
    const xr = at(1), fr = f(xr);
    if (fr < values[0]) {
      const xe = at(2), fe = f(xe);
      [simplex[n], values[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < values[n - 1]) {
      [simplex[n], values[n]] = [xr, fr];
    } else {
      const xc = at(-0.5), fc = f(xc);
      if (fc < values[n]) [simplex[n], values[n]] = [xc, fc];
      else for (let i = 1; i <= n; i++) {
        simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
        values[i] = f(simplex[i]);
      }
    }
  }
  return simplex[0];
}
const P = smooth.positions, count = P.length / 3;
// the head's bounds: above the chin's level (a quarter of the way from the top to the cut is well above the shoulders)
const hb = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
for (let v = 0; v < count; v++) {
  if (P[v * 3 + 1] < top - 0.25) continue;
  for (let a = 0; a < 3; a++) { hb.min[a] = Math.min(hb.min[a], P[v * 3 + a]); hb.max[a] = Math.max(hb.max[a], P[v * 3 + a]); }
}
const centreX = 0; // hm08 is symmetric about x = 0
let selected = [];
const depth = hb.max[2] - hb.min[2];
for (let v = 0; v < count; v++) if (P[v * 3 + 1] > hb.max[1] - 0.3 * depth) selected.push(v);
const error = ([s, ty, tz]) => {
  let e = 0;
  for (let i = 0; i < selected.length; i += Math.max(1, selected.length >> 11)) {
    const v = selected[i];
    const d = craniumSdf(s * (P[v * 3] - centreX), s * P[v * 3 + 1] + ty, s * P[v * 3 + 2] + tz);
    e += d * d;
  }
  return e;
};
const s0 = 0.196 / depth;
let fit = nelderMead(error, [s0, 0.102 - s0 * hb.max[1], -s0 * (hb.min[2] + hb.max[2]) / 2], [s0 * 0.1, 0.01, 0.01]);
for (let pass = 0; pass < 2; pass++) {
  const [s, ty, tz] = fit;
  selected = [];
  for (let v = 0; v < count; v++) {
    const y = s * P[v * 3 + 1] + ty;
    if (y > 0.005 && scalpPoint(s * (P[v * 3] - centreX), y, s * P[v * 3 + 2] + tz).aboveHairline > 0.01) selected.push(v);
  }
  fit = nelderMead(error, fit, [fit[0] * 0.03, 0.004, 0.004]);
}
const [scale, ty, tz] = fit;
const place = (x, y, z) => [scale * (x - centreX), scale * y + ty, scale * z + tz];
const head = mesh.transform(smooth, place);
const patch = mesh.transform(coarse, place);
let rms = 0;
for (const v of selected) rms += craniumSdf(head.positions[v * 3], head.positions[v * 3 + 1], head.positions[v * 3 + 2]) ** 2;
rms = Math.sqrt(rms / selected.length);
console.log(`fit: scale ${scale.toFixed(5)}, offset (0, ${ty.toFixed(4)}, ${tz.toFixed(4)}); ${selected.length} scalp vertices within ${(rms * 1000).toFixed(1)} mm RMS of the reference cranium`);

// ---- 4. the distance field (on the first level's limit surface: within a fraction of a millimetre of the second's)
const fb = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
for (let i = 0; i < patch.positions.length; i++) { const a = i % 3; fb.min[a] = Math.min(fb.min[a], patch.positions[i]); fb.max[a] = Math.max(fb.max[a], patch.positions[i]); }
const gridMin = [fb.min[0] - 0.03, fb.min[1] + 0.01, fb.min[2] - 0.06];
const gridMax = [fb.max[0] + 0.03, fb.max[1] + 0.07, fb.max[2] + 0.02];
const t1 = performance.now();
const baked = mesh.bakeSdfGrid(patch, gridMin, gridMax, CELL);
const grid = new SdfGrid(baked.min, baked.cell, baked.dims, baked.values);
console.log(`distance field: ${baked.dims.join(' x ')} at ${CELL * 1000} mm in ${((performance.now() - t1) / 1000).toFixed(1)} s`);

mkdirSync(OUT, { recursive: true });
const files = {};
function put(name, bytes) {
  writeFileSync(`${OUT}/${name}`, bytes);
  files[name] = { bytes: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') };
}
function writeHead(name, m, normals, ao) {
  const vc = m.positions.length / 3;
  const indices = vc < 65536 ? new Uint16Array(m.indices) : m.indices;
  const buf = encodeHeadAsset({ positions: m.positions, normals, ao, indices });
  put(name, new Uint8Array(buf));
  console.log(`${name}: ${vc} vertices, ${m.indices.length / 3} triangles, ${(buf.byteLength / 1024).toFixed(0)} KiB`);
}
put('head_sdf.bin', new Uint8Array(encodeSdfGrid(grid)));
// (the head's mesh is where roots are sampled: above the neck is enough, the field keeps the bust)
const headOnly = mesh.crop(head, (v) => head.positions[v * 3 + 1] > -0.17).mesh;
const headNormals = mesh.vertexNormals(headOnly);
writeHead('head.bin', headOnly, headNormals, mesh.sdfAmbientOcclusion((x, y, z) => grid.sample(x, y, z), headOnly.positions, headNormals));
const patchNormals = mesh.vertexNormals(patch);
const scalp = mesh.crop(patch, (v) => {
  const p = patch.positions;
  return scalpPoint(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).aboveHairline > -0.012 && p[v * 3 + 1] > -0.12;
});
const scalpNormals = new Float32Array(scalp.source.length * 3);
scalp.source.forEach((v, i) => scalpNormals.set(patchNormals.subarray(v * 3, v * 3 + 3), i * 3));
writeHead('scalp.bin', scalp.mesh, scalpNormals, new Float32Array(scalp.source.length).fill(1));

// ---- 5. the anchors: farthest points over hm08's own vertices (the cut's), the head's apart from the bust's
function farthest(ids, n) {
  const out = [ids.reduce((a, b) => (base.pos[b * 3 + 1] > base.pos[a * 3 + 1] ? b : a))];
  const d = new Float64Array(ids.length).fill(Infinity);
  while (out.length < n) {
    const last = out[out.length - 1];
    let best = 0;
    for (let i = 0; i < ids.length; i++) {
      const v = ids[i];
      const e = Math.hypot(base.pos[v * 3] - base.pos[last * 3], base.pos[v * 3 + 1] - base.pos[last * 3 + 1], base.pos[v * 3 + 2] - base.pos[last * 3 + 2]);
      if (e < d[i]) d[i] = e;
      if (d[i] > d[best]) best = i;
    }
    out.push(ids[best]);
  }
  return out;
}
const chin = top - 0.25;
const headIds = kept.filter((v) => base.pos[v * 3 + 1] >= chin), bustIds = kept.filter((v) => base.pos[v * 3 + 1] < chin);
const anchors = [...farthest(headIds, ANCHORS_HEAD), ...farthest(bustIds, ANCHORS_BUST)].sort((a, b) => a - b);

// ---- 6. the face and the ears in his head space
const lmFile = here('.cache/human/landmarks.json');
let marks;
try { marks = JSON.parse(readFileSync(lmFile, 'utf8')).landmarks; } catch { throw new Error(`${lmFile}: run node tools/py.mjs tools/human/landmarks.py first`); }
const at = (id) => {
  const l = marks.find((m) => m.id === id);
  if (!l) throw new Error(`landmarks.json has no ${id}`);
  const v = l.vertex;
  return place(base.pos[v * 3], base.pos[v * 3 + 1], base.pos[v * 3 + 2]);
};
const r4 = (x) => +x.toFixed(4);
const face = {
  mouthY: r4(at('stomion')[1]),
  mouthHalf: r4(at('mouth-corner-l')[0]),
  // (the vermilion's top at the middle: between the bow's peaks and the dip; its bottom as far under the mouth's line
  // as his face's is, for the lower lip's own fullness)
  lipTop: r4(at('bow-peak-l')[1] - 0.0008),
  lipBottom: r4(at('stomion')[1] - (at('stomion')[1] - at('lower-lip')[1]) * 2.6),
  noseBase: r4(at('subnasale')[1]),
  noseHalf: r4(at('nose-wing-l')[0]),
  chinY: r4(at('menton')[1]),
  jawAngle: [r4(at('jaw-angle-l')[0]), r4(at('jaw-angle-l')[1])],
  browY: r4(at('glabella')[1]),
};
// the lids' margins, as tools/human/skin.py lid_margins finds them (Phase 7): where the lid's skin, facing away from the
// eyeball, turns into its lining, facing it; a point a 1 mm column across the eye (the highest above, the lowest below),
// the corners joining both, smoothed. hm08's base mesh, the left eye ([|x|, y, z] in his head space, inner to outer).
function lidMargins() {
  const P0 = base.pos, n = base.n;
  const tv = [];
  for (let k = 0; k < base.f; k++) {
    const q = Array.from(base.fv.subarray(k * 4, k * 4 + 4)).filter((i) => i !== 0xffff);
    tv.push([q[0], q[1], q[2]]);
    if (q.length === 4) tv.push([q[0], q[2], q[3]]);
  }
  const vn = new Float64Array(n * 3);
  for (const [a, b, c] of tv) {
    const e1 = [0, 1, 2].map((i) => P0[b * 3 + i] - P0[a * 3 + i]), e2 = [0, 1, 2].map((i) => P0[c * 3 + i] - P0[a * 3 + i]);
    const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) for (let i = 0; i < 3; i++) vn[v * 3 + i] += fn[i];
  }
  const id = (k) => marks.find((m) => m.id === k).vertex;
  const pv = (v) => [P0[v * 3], P0[v * 3 + 1], P0[v * 3 + 2]];
  const inner = pv(id('eye-inner-l')), outer = pv(id('eye-outer-l'));
  const c = [0.5 * (inner[0] + outer[0]), 0.5 * (inner[1] + outer[1]), 0.5 * (inner[2] + outer[2]) - 0.011];
  const f = new Float64Array(n), near = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    const u = [P0[v * 3] - c[0], P0[v * 3 + 1] - c[1], P0[v * 3 + 2] - c[2]];
    const l = Math.hypot(...u) || 1e-12, m = Math.hypot(vn[v * 3], vn[v * 3 + 1], vn[v * 3 + 2]) || 1e-12;
    f[v] = (vn[v * 3] * u[0] + vn[v * 3 + 1] * u[1] + vn[v * 3 + 2] * u[2]) / (l * m);
    near[v] = l < 0.03 ? 1 : 0;
  }
  const seen = new Set(), pts = [];
  for (const [a, b, cc] of tv) for (const [x, y] of [[a, b], [b, cc], [cc, a]]) {
    const k = x < y ? `${x},${y}` : `${y},${x}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (!near[x] || !near[y] || (f[x] > 0) === (f[y] > 0)) continue;
    const w = f[x] / (f[x] - f[y]);
    const p = [0, 1, 2].map((i) => P0[x * 3 + i] * (1 - w) + P0[y * 3 + i] * w);
    if (p[2] > c[2] + 0.004 && p[0] > inner[0] - 0.0005 && p[0] < outer[0] + 0.0005) pts.push(p);
  }
  const midY = (x) => inner[1] + ((x - inner[0]) / (outer[0] - inner[0])) * (outer[1] - inner[1]);
  const res = [];
  for (const upper of [true, false]) {
    const q = pts.filter((p) => (p[1] > midY(p[0])) === upper);
    const cols = new Map();
    for (const p of q) {
      const k = Math.floor((p[0] - inner[0]) / 0.001);
      const o = cols.get(k);
      if (!o || (upper ? p[1] > o[1] : p[1] < o[1])) cols.set(k, p);
    }
    let line = [inner, ...[...cols.values()].sort((a, b) => a[0] - b[0]), outer];
    if (line.length > 4) {
      const y = line.map((p) => p[1]);
      line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : [p[0], (y[i - 1] + y[i] + y[i + 1]) / 3, p[2]]));
    }
    res.push(line.map((p) => place(p[0], p[1], p[2]).map(r4)));
  }
  return { upperLid: res[0], lowerLid: res[1] };
}
Object.assign(face, lidMargins());
console.log(`lids: upper ${face.upperLid.length} points, lower ${face.lowerLid.length}`);
const earTop = at('ear-top-l'), earLobe = at('ear-lobe-l');
const ears = { y: r4((earTop[1] + earLobe[1]) / 2), z: r4((earTop[2] + earLobe[2]) / 2) };
console.log(`face: ${JSON.stringify(face)}; ears ${JSON.stringify(ears)}`);

const json = {
  version: 1,
  tool: 'tools/human/hair_head.mjs',
  base: { file: 'base.bin', check: base.check },
  units: 'metres; head space as Clay\'s hair system: +X the left, +Y up, +Z forward, the cranium\'s middle near 0',
  /** hm08's base place -> his head space: s * p + o */
  fit: { scale: +scale.toFixed(6), offset: [0, +ty.toFixed(6), +tz.toFixed(6)], scalpRmsMm: +(rms * 1000).toFixed(2), scalpVertices: selected.length },
  cut: { below: CUT, y: +cutY.toFixed(5), vertices: kept.length },
  field: { cell: CELL, dims: baked.dims, min: baked.min.map((x) => +x.toFixed(5)) },
  /** hm08 vertex ids whose places carry the hair from the base head onto a character's (src/human/hair/fit.ts) */
  anchors,
  /** his face kit's landmarks for this head (head/face.ts FACE_LANDMARKS): the lids' margins are hm08's own, as Phase
   *  7 measured them (skin.py lid_margins), so his lashes grow on its lash line */
  face,
  /** his scalp config's changes for this head (head/scalp.ts DEFAULT_SCALP): the ears' zone's middle */
  scalp: { ears },
  /** landmarks.py's points (hm08 vertex ids) */
  landmarks: Object.fromEntries(marks.map((m) => [m.id, m.vertex])),
  files,
};
writeFileSync(`${OUT}/head.json`, JSON.stringify(json, null, 1) + '\n');
console.log(`anchors: ${anchors.length} (${ANCHORS_HEAD} on the head, ${ANCHORS_BUST} on the neck and shoulders); head.json written; ${((performance.now() - t0) / 1000).toFixed(1)} s`);
