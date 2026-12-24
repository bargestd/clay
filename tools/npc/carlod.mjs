// The converted cars' near level as the game draws it: each car's own near level (vehicles0c.bin, its source's full
// geometry: tools/npc/carpack.py) reduced by meshoptimizer until a surface would move more than ERR, into a file of
// the game's own (vehicles0g.bin) with a `g` record beside each car's levels and `near_g` in vehicles.json.
// vehicles0c.bin is left as it was: the editor shows and edits the source (src/editor/vehiclePreview.ts).
//
// Beside it, the outer level (Quality.lifeCarOuter: from about 12 m to the near range, where a pixel is 13 mm or more):
// collapsed to OUTER_ERR, and the cabin on across the seams inside it (meshoptimizer's Permissive), the parts' edges
// held, in vehicles0o.bin with an `o` record a car and `near_o`, fetched only where the field is above 0.
// (Clustering the vertices, simplifySloppy, made fewer triangles of the many small pieces but left a kept vertex's
// normal on faces it no longer matched: white flecks on a door and ragged tyres at 13 m. Not used.)
//
// Why: a near level of 140,000 to 1,040,000 triangles (the Corolla to the Accent) was drawn for every such car within
// 42 m (65 on Ultra), where a car is 100 to 400 pixels wide. 25 Oct 2026, a junction of 15 of them, High 1080p:
// 16.1 ms a frame, against 11.1 with the built models (docs/worklog/playmode-session.md).
// Nothing is moved but vertices onto their neighbours: each kept vertex keeps its normal, part, colour, occlusion and
// atlas place; a vertex of a triangle whose corners are different parts (a wheel against the arch, a lamp in the
// bumper, glass in its frame) stays where it is, so parts keep their edges and a wheel keeps its own vertices.
//   node tools/npc/carlod.mjs [dir=public/data/v1/npc] [--err=0.005] [--outer-err=0.02]
// pack_models.py --vehicles runs it after writing the vehicles, so a repack (the editor's too) keeps it.
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptSimplifier as M } from 'meshoptimizer';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) ?? 'public/data/v1/npc';
/** the most a surface may move (m): 5 mm is a pixel of 1080p at 4.5 m (the chase camera), three at 1.5 m */
const ERR = Number(args.find((a) => a.startsWith('--err='))?.slice(6) ?? 0.005);
/** the cabin's parts (src/npc/assets.ts CABIN_PARTS: carpack.py's TRIM is what stands inside the glass) and how far
 *  they may move: behind the tinted glass, 2 cm (the Accent's cabin is 508,000 of its 1,050,000 triangles) */
const CABIN = [10, 11, 12], CABIN_ERR = 0.02;
/** the outer level's: 2 cm is 1.5 pixels of 1080p at 12 m and half of one at 42 m */
/** made only when asked (--outer-err=0.02): no limit held every car (25 Oct 2026: a 2 cm limit laid a tan patch on the
 *  RAV4's white bonnet from the surface under it, 1 cm a smudge; docs/worklog/playmode-session.md), so Quality.lifeCarOuter
 *  is 0 everywhere and no outer level is written */
const OUTER_ERR = Number(process.argv.find((a) => a.startsWith('--outer-err='))?.slice(12) ?? 0);
/** the near level's vertex: position (3 f32), normal (3 i8), part, colour (3 u8), occlusion, atlas place (2 u16) */
const STRIDE = 24;

await M.ready;
const meta = JSON.parse(readFileSync(join(dir, 'vehicles.json'), 'utf8'));
if (!meta.near_c) { console.log('carlod: no converted cars'); process.exit(0); }
const src = readFileSync(join(dir, meta.near_c));
/** a level's file as it is written: its chunks and its length */
const files = { g: { chunks: [], at: 0, tris: 0 }, o: { chunks: [], at: 0, tris: 0 } };
/** the triangles `out` (indices into the car's vertices `vb`) as a level of their own in file `f`: the vertices kept, in
 *  the order the triangles first use them */
function put(f, vb, n, out) {
  const remap = new Int32Array(n).fill(-1), keep = [];
  const tri = new Uint32Array(out.length);
  for (let k = 0; k < out.length; k++) {
    const v = out[k];
    if (remap[v] < 0) { remap[v] = keep.length; keep.push(v); }
    tri[k] = remap[v];
  }
  const nv = keep.length, wide = nv >= 65536, F = files[f];
  const verts = Buffer.alloc(nv * STRIDE);
  for (let k = 0; k < nv; k++) vb.copy(verts, k * STRIDE, keep[k] * STRIDE, keep[k] * STRIDE + STRIDE);
  const ib = wide ? Buffer.from(tri.buffer) : Buffer.from(Uint16Array.from(tri).buffer);
  const pad = Buffer.alloc((4 - ((verts.length + ib.length) % 4)) % 4);
  const rec = { nv, ni: tri.length, v: F.at, i: F.at + verts.length, ...(wide ? { i32: 1 } : {}) };
  F.chunks.push(verts, ib, pad);
  F.at += verts.length + ib.length + pad.length;
  F.tris += tri.length / 3;
  return rec;
}
let before = 0;
for (const m of meta.models) {
  delete m.g;
  delete m.o;
  const L = m.lods?.[0];
  // (the converted cars in the game: their near level in vehicles0c.bin; one left out lives in the editor's file)
  if (!L || !L.f || m.off) continue;
  const n = L.nv, ni = L.ni;
  const vb = src.subarray(L.v, L.v + n * STRIDE), dv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
  const idx = L.i32 ? new Uint32Array(src.buffer.slice(src.byteOffset + L.i, src.byteOffset + L.i + ni * 4))
    : Uint32Array.from(new Uint16Array(src.buffer.slice(src.byteOffset + L.i, src.byteOffset + L.i + ni * 2)));
  const pos = new Float32Array(n * 3), attr = new Float32Array(n * 6), part = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    pos[i * 3] = dv.getFloat32(o, true); pos[i * 3 + 1] = dv.getFloat32(o + 4, true); pos[i * 3 + 2] = dv.getFloat32(o + 8, true);
    attr[i * 6] = dv.getInt8(o + 12) / 127; attr[i * 6 + 1] = dv.getInt8(o + 13) / 127; attr[i * 6 + 2] = dv.getInt8(o + 14) / 127;
    part[i] = vb[o + 15];
    attr[i * 6 + 3] = vb[o + 16] / 255; attr[i * 6 + 4] = vb[o + 17] / 255; attr[i * 6 + 5] = vb[o + 18] / 255;
  }
  // (where parts meet, nothing moves; nor does a tyre, made round by the packer: 5 mm would take its 28 sides back to
  // about 18)
  const lock = Uint8Array.from(part, (p) => ((p & 128) && (p & 31) === 5 ? 1 : 0));
  // (nor does a vertex with a place in the atlas but a material's mark: a police vehicle's lettering and crest are grids
  // laid on the body, tools/npc/police.py, whose letters would slide if a vertex moved)
  for (let i = 0; i < n; i++) {
    const u = dv.getUint16(i * STRIDE + 20, true), v = dv.getUint16(i * STRIDE + 22, true);
    if ((u || v) && !(u === 65535 && v >= 1 && v <= 15)) lock[i] = 1;
  }
  for (let t = 0; t < ni; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (part[a] !== part[b] || part[b] !== part[c]) lock[a] = lock[b] = lock[c] = 1;
  }
  // the cabin first (seats, dash, trim: seen only through the tinted glass) to CABIN_ERR, everything else held; then all of
  // it to ERR
  const cabinOnly = Uint8Array.from(lock, (l, i) => (l || (part[i] & 128) || !CABIN.includes(part[i] & 31) ? 1 : 0));
  const W = [0.25, 0.25, 0.25, 0.5, 0.5, 0.5];
  // (a bicycle as it was packed: its spokes and tubes are 2 mm to 4 cm across, and it is small already: tools/npc/bikes.py)
  // (and a motorbike, as small, its spokes and its rider's limbs as thin: tools/npc/police.py, blender/npc/riders.py)
  // (and the quad bike, 14,925 triangles, its racks 2 cm tubes: tools/npc/quad.py)
  const asIs = m.bike || m.quad || m.role === 'moto';
  const [inside] = asIs ? [idx] : M.simplifyWithAttributes(idx, pos, 3, attr, 6, W, cabinOnly, 0, CABIN_ERR, ['ErrorAbsolute']);
  const [out] = asIs ? [idx] : M.simplifyWithAttributes(inside, pos, 3, attr, 6, W, lock, 0, ERR, ['ErrorAbsolute']);
  m.g = put('g', vb, n, out);
  if (!OUTER_ERR) { before += ni / 3; console.log(`  ${m.name.padEnd(42)} ${String(ni / 3).padStart(9)} -> near ${String(m.g.ni / 3).padStart(7)} triangles`); continue; }
  // the outer level: from the near one, to OUTER_ERR as the near level was made; then the cabin alone on across the seams
  // inside it (meshoptimizer's Permissive: on the outside it bled a grille's colour into the paint, laid a tan patch on a
  // white bonnet and opened tyres round their rims; behind the tinted glass none of that shows)
  const [plain] = M.simplifyWithAttributes(out, pos, 3, attr, 6, W, lock, 0, OUTER_ERR, ['ErrorAbsolute']);
  const [outer] = M.simplifyWithAttributes(plain, pos, 3, attr, 6, W, cabinOnly, 0, OUTER_ERR, ['ErrorAbsolute', 'Permissive']);
  m.o = put('o', vb, n, outer);
  before += ni / 3;
  console.log(`  ${m.name.padEnd(42)} ${String(ni / 3).padStart(9)} -> near ${String(m.g.ni / 3).padStart(7)}, outer ${String(m.o.ni / 3).padStart(6)} triangles`);
}
// (each file whole beside the old and put in its place, as pack_models.py writes them: a page loading meanwhile reads
// the old or the new)
const whole = (name, data) => { const tmp = join(dir, `${name}.tmp`); writeFileSync(tmp, data); renameSync(tmp, join(dir, name)); };
whole('vehicles0g.bin', Buffer.concat(files.g.chunks));
meta.near_g = 'vehicles0g.bin';
meta.near_g_err = ERR;
if (OUTER_ERR) {
  whole('vehicles0o.bin', Buffer.concat(files.o.chunks));
  meta.near_o = 'vehicles0o.bin';
  meta.near_o_err = OUTER_ERR;
} else {
  delete meta.near_o;
  delete meta.near_o_err;
  rmSync(join(dir, 'vehicles0o.bin'), { force: true });
}
whole('vehicles.json', JSON.stringify(meta));
console.log(`carlod: ${before.toLocaleString()} triangles -> near ${files.g.tris.toLocaleString()} (within ${ERR * 1000} mm, vehicles0g.bin ${(files.g.at / 1e6).toFixed(2)} MB), `
  + (OUTER_ERR ? `outer ${files.o.tris.toLocaleString()} (${OUTER_ERR * 1000} mm, vehicles0o.bin ${(files.o.at / 1e6).toFixed(2)} MB); ` : 'no outer level; ') + `the source's ${meta.near_c} ${(src.length / 1e6).toFixed(2)} MB`);
