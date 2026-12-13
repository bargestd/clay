// The remesh tool on a garment's file before the importer reads it as cloth (Kobina, 28 Nov 2026: "see if we can
// remesh some of the clothing to make them lighter with the remesh tool (remeshing as tris in 40-70% threshold is
// usually great for keeping detail yet reducing poly count)"). Kobina's remesh, Keep UVs (bespoke/reduce.ts): quadric
// edge collapse on the file's own UVs, its openings, UV seams, materials and separate pieces kept, no triangle turned
// over. The file's named parts (a shoe's sole, a cap's brim: the rigid groups are found by them) are kept apart as
// its materials are, each triangle's part and material packed in the number remesh keeps beside it.
// The importer's own cut (wardrobe_reduce) then takes the editor level to its budget and the street levels to theirs
// from this lighter cloth: a 12k tee at 55 % is 6.6k before any level is cut.
import type { Model } from './read';
import { canReduce, reduceKeepUvBy } from '../bespoke/reduce';

/** the deviations in the file's own units */
export interface Lightened { model: Model; before: number; after: number; deviation: number; deviationMax: number }

/** `model` remeshed to `share` (0.4–0.7 keeps the detail: Kobina's) of its distinct triangles, or of `cap` when
 *  fewer (the category's budget: the editor level it would be cut to), or null when the remesh core isn't loaded, the
 *  file has no UVs to keep, or the share wouldn't take a triangle off */
export function lighten(model: Model, share: number, cap = Infinity, crease = 40): Lightened | null {
  const nt = model.tri.length / 3;
  if (!canReduce() || !model.uv || share >= 1 || nt < 64) return null;
  // (a triangle the file holds twice, a shell's both faces on the same corners, is one: the importer drops the second,
  // and a share of both took little else off; the cargo pants' 2,644 of 6,730 with no area were all it took off. The
  // corners by place, to a millionth of the file's size)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < model.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], model.pos[i]); hi[i % 3] = Math.max(hi[i % 3], model.pos[i]); }
  const q = 1e6 / (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1);
  const at = (v: number) => `${Math.round(model.pos[3 * v] * q)},${Math.round(model.pos[3 * v + 1] * q)},${Math.round(model.pos[3 * v + 2] * q)}`;
  const seen = new Set<string>();
  // (nor is one with two corners in one place: none, as the importer's weld finds it)
  for (let t = 0; t < nt; t++) {
    const c = [at(model.tri[3 * t]), at(model.tri[3 * t + 1]), at(model.tri[3 * t + 2])];
    if (c[0] !== c[1] && c[1] !== c[2] && c[0] !== c[2]) seen.add(c.sort().join('|'));
  }
  const target = share * Math.min(seen.size, cap);
  if (target >= nt) return null;
  // a vertex for each position and UV it is used with (remesh's UV seams: a vertex once a side)
  const key = new Map<string, number>();
  const pos: number[] = [], uv: number[] = [], tri = new Uint32Array(3 * nt);
  for (let c = 0; c < 3 * nt; c++) {
    const v = model.tri[c], u0 = model.uv[2 * c], u1 = model.uv[2 * c + 1];
    const k = `${v}|${u0.toFixed(6)}|${u1.toFixed(6)}`;
    let i = key.get(k);
    if (i === undefined) {
      i = pos.length / 3;
      key.set(k, i);
      pos.push(model.pos[3 * v], model.pos[3 * v + 1], model.pos[3 * v + 2]);
      uv.push(u0, u1);
    }
    tri[c] = i;
  }
  // each triangle's part (its index in model.parts, or the last + 1 for none) and material, packed
  const nm = Math.max(1, model.materials.length);
  const partOf = new Int32Array(nt).fill(model.parts.length);
  model.parts.forEach((p, pi) => { for (let t = p.first; t < p.first + p.count && t < nt; t++) partOf[t] = pi; });
  const mat = Uint32Array.from({ length: nt }, (_, t) => partOf[t] * nm + model.mat[t]);
  const r = reduceKeepUvBy({ pos: Float32Array.from(pos), uv: Float32Array.from(uv), tri, mat }, target, crease);
  const n2 = r.tri.length / 3;
  if (n2 >= nt) return null;
  // the triangles by part again, each part's together (model.parts are ranges), in the file's order of parts
  const order = Array.from({ length: n2 }, (_, t) => t).sort((a, b) => Math.floor(r.mat[a] / nm) - Math.floor(r.mat[b] / nm) || a - b);
  const T = new Uint32Array(3 * n2), UV = new Float32Array(6 * n2), M = new Uint16Array(n2);
  const parts: Model['parts'] = [];
  order.forEach((t, i) => {
    for (let c = 0; c < 3; c++) {
      const v = r.tri[3 * t + c];
      T[3 * i + c] = v;
      UV[6 * i + 2 * c] = r.uv[2 * v];
      UV[6 * i + 2 * c + 1] = r.uv[2 * v + 1];
    }
    M[i] = r.mat[t] % nm;
    const pi = Math.floor(r.mat[t] / nm);
    if (pi < model.parts.length) {
      const last = parts.at(-1);
      if (last && last.name === model.parts[pi].name && last.first + last.count === i) last.count++;
      else parts.push({ name: model.parts[pi].name, first: i, count: 1 });
    }
  });
  // (the deviation as a share of the file's size: its units aren't metres until it is prepared)
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const out: Model = {
    ...model, pos: r.pos, nrm: undefined, tri: T, uv: UV, mat: M, parts,
    warnings: [...model.warnings, `remeshed to ${n2} triangles from ${nt}${seen.size < nt ? ` (${seen.size} distinct)` : ''} (${Math.round((100 * n2) / Math.min(seen.size, cap))} % of ${Math.min(seen.size, cap)}, Keep UVs): off by ${((100 * r.deviation) / size).toPrecision(2)} % of its size on average, ${((100 * r.deviationMax) / size).toPrecision(2)} % at most`],
  };
  return { model: out, before: nt, after: n2, deviation: r.deviation, deviationMax: r.deviationMax };
}
