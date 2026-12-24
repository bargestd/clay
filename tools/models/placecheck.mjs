// The model in hand placed in Rust (wasm/accra-model place.rs) against the TypeScript it was (src/editor/model/world.ts
// until 22 Dec 2026), with src/gen/landmark.ts `finish`'s rule for zinc, bamboo and thatch: over every hand-built model
// (public/data/v1/landmarks/*.glb), its slots in turn flat, their own coordinates, sloped and thatched, moved and laid
// over a made-up terrain, every place the same to the bit and every coordinate to a millionth. Then `thatch_uv`: a thatched face with coordinates keeps
// them (to the 16-bit step), one without gets what `place` shows it, to a shift.
//   node tools/models/placecheck.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { glbRsReady, modelRs, readModel } from '../../src/editor/model/glb.ts';
import { TH_COURSE } from '../../src/surface/thatchSize.ts';
import { readGlb } from './unzip.mjs';

const ROOT = new URL('../../', import.meta.url).pathname, DIR = `${ROOT}public/data/v1/landmarks/`;
await glbRsReady(readFileSync(`${ROOT}src/wasm/model/accra_model_bg.wasm`));
const R = modelRs();

function bareOf(m) {
  const b = new Uint8Array(m.pos.length / 3).fill(1);
  for (let k = 0; k + 2 < m.idx.length; k += 3) {
    const [p, q, r] = [m.idx[k], m.idx[k + 1], m.idx[k + 2]], same = (i, j) => m.uv[i * 2] === m.uv[j * 2] && m.uv[i * 2 + 1] === m.uv[j * 2 + 1];
    if (!same(p, q) || !same(p, r)) b[p] = b[q] = b[r] = 0;
  }
  return b;
}
function placeTs(m, box, kinds, ax, az, oy, lift) {
  const nv = m.pos.length / 3, pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), none = m.uv ? bareOf(m) : null;
  for (let v = 0; v < nv; v++) {
    const x = m.pos[v * 3] + ax, z = m.pos[v * 3 + 2] + az, y = m.pos[v * 3 + 1] + (lift ? lift[v] : oy), kind = kinds[m.pm[v * 2]] ?? 0;
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    if (box && m.uv && (kind === 1 || (kind === 3 && !none[v]))) {
      uv[v * 2] = box[0] + (m.uv[v * 2] / 65535) * (box[2] - box[0]);
      uv[v * 2 + 1] = 1 - (box[1] + (m.uv[v * 2 + 1] / 65535) * (box[3] - box[1]));
      continue;
    }
    const nl = Math.hypot(m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]) || 1, nx = m.nrm[v * 3] / nl, ny = m.nrm[v * 3 + 1] / nl, nz = m.nrm[v * 3 + 2] / nl;
    const hl = Math.hypot(nx, nz) || 1, slope = kind >= 2, wall = Math.abs(ny) < 0.7 || (slope && hl > 0.03);
    uv[v * 2] = wall ? x * (-nz / hl) + z * (nx / hl) : x;
    uv[v * 2 + 1] = wall ? (slope ? (kind === 3 ? (y - oy) / hl / TH_COURSE : (y - oy) / hl) : y - oy) : -z;
  }
  return { pos, uv };
}
let bad = 0, objs = 0, verts = 0, worst = 0, given = 0, kept = 0;
const files = readdirSync(DIR).filter((f) => f.endsWith('.glb'));
for (const f of files) {
  const buf = readGlb(DIR + f), model = readModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  for (const o of model.objects) {
    const m = o.mesh, nv = m.pos.length / 3, box = m.uv && o.uvBox ? new Float64Array(o.uvBox) : null;
    objs++; verts += nv;
    for (let turn = 0; turn < 4; turn++) for (const draped of [false, true]) {
      const kinds = Uint8Array.from(o.mats, (_, i) => (i + turn) % 4), lift = draped ? Float64Array.from({ length: nv }, (_, v) => 12 + Math.sin(m.pos[v * 3] * 0.1)) : null;
      const a = placeTs(m, box, kinds, 1234.5, -6789.25, 17.375, lift), r = R.place(m.pos, m.nrm, m.pm, m.idx, m.uv, box, kinds, 1234.5, -6789.25, 17.375, lift);
      const pos = r.take_pos(), uv = r.take_uv(); r.free();
      for (let i = 0; i < pos.length; i++) if (!Object.is(pos[i], a.pos[i])) { if (!bad++) console.log(f, o.name, 'pos', i, pos[i], a.pos[i]); break; }
      // (Math.hypot is the engine's own, not quite sqrt of the sum: the last bits may differ)
      for (let i = 0; i < uv.length; i++) { const d = Math.abs(uv[i] - a.uv[i]) / Math.max(1, Math.abs(a.uv[i])); if (d > worst) worst = d; if (!(d <= 1e-6)) { if (!bad++) console.log(f, o.name, 'uv', i, uv[i], a.uv[i]); break; } }
    }
    if (!m.uv || !box) continue;
    const kinds = new Uint8Array(o.mats.length).fill(3), none = bareOf(m), r = R.thatch_uv(m.pos, m.nrm, m.pm, m.idx, m.uv, box, kinds);
    if (!r) { if (m.idx.some((v) => none[v])) { bad++; console.log(f, o.name, 'thatch_uv gave none'); } continue; }
    const uv = r.take_uv(), b = r.take_box(); r.free();
    const want = placeTs({ ...m, uv: m.uv }, box, kinds, 0, 0, 0, null), eu = (b[2] - b[0]) / 65535 + 1e-5, ev = (b[3] - b[1]) / 65535 + 1e-5;
    for (const v of new Set(m.idx)) {
      const u = b[0] + (uv[v * 2] / 65535) * (b[2] - b[0]), w = 1 - (b[1] + (uv[v * 2 + 1] / 65535) * (b[3] - b[1]));
      if (none[v]) given++; else kept++;
      if (Math.abs(u - want.uv[v * 2]) > eu || Math.abs(w - want.uv[v * 2 + 1]) > ev) { bad++; console.log(f, o.name, 'thatch_uv', v, u, want.uv[v * 2], w, want.uv[v * 2 + 1]); break; }
    }
  }
}
console.log(`${files.length} models, ${objs} objects, ${verts} vertices: ${bad ? `${bad} DIFFER` : 'places the same to the bit'}; coordinates at most ${worst.toExponential(1)} apart; thatch_uv: ${kept} kept, ${given} given`);
process.exit(bad ? 1 : 0);
