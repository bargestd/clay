// The remesh tool's Keep UVs reduction for a part made finer than its shape needs (Kobina, 27 Nov: "the hood has too
// many triangles because you folded it haphazardly and the folds are too much. look at the reference and recreate it
// and then, use remesh to reduce the triangle count"). Kobina's remesh (~/WebstormProjects/remesh, its Rust core's
// keepuv.rs, built to src/wasm/remesh): quadric edge collapse on the mesh's own UVs, its openings and UV seams kept,
// the vertices on them the mesh's own, no triangle turned over in space or in UV. Its wasm is loaded where garments
// are made (the importer's worker in the editor, tools/human/bespoke/lib.mjs in Node) and handed here; where it is not,
// a part is made at its level's own spacing as it was.
import type { Remesher } from '../../../wasm/remesh/remesh_core.js';

/** a surface as remesh reads it: positions (3 a vertex), UVs (2 a vertex: a vertex on a UV seam given once for each
 *  side), three indices a triangle */
export interface UvMesh { pos: Float32Array; uv: Float32Array; tri: Uint32Array }

let make: (() => Remesher) | null = null;
/** the remesh core, once its wasm is ready (null: none) */
export function setRemesher(m: (() => Remesher) | null): void { make = m; }
export function canReduce(): boolean { return make !== null; }

/** `m` taken down to about `target` triangles, its openings, seams and UVs kept; edges sharper than `crease` (°) stay
 *  sharp. Its deviation from `m` (mean and most, m) as remesh measures it */
export function reduceKeepUv(m: UvMesh, target: number, crease = 40): UvMesh & { deviation: number; deviationMax: number } {
  if (!make) throw new Error('reduce: no remesh core (setRemesher)');
  const R = make();
  try {
    R.set_geometry(m.pos, new Float32Array(0), m.uv, new Float32Array(0), m.tri, new Uint32Array(m.tri.length / 3));
    const st = JSON.parse(R.decimate_keep_uv(Math.max(8, Math.round(target)), crease)) as { deviation?: number; deviationMax?: number };
    return { pos: R.positions(), uv: R.uvs(), tri: R.indices(), deviation: st.deviation ?? 0, deviationMax: st.deviationMax ?? 0 };
  } finally {
    R.free();
  }
}

/** as reduceKeepUv, a number a triangle (`mat`: a material, or whatever the caller packs in it) kept apart: no
 *  collapse joins two, and each triangle's comes back beside it (remesh sorts them by it). With `nrm` (3 a vertex: a
 *  vertex on a hard edge given once for each side) its normals' seams are kept as its UVs' are, and the normals come
 *  back read off the surface (`nrm`, 3 a vertex of the result; 13 Dec 2026: a faceted shoe's hard edges, welded
 *  without them, came out rounded) */
export function reduceKeepUvBy(m: UvMesh & { mat: Uint32Array; nrm?: Float32Array }, target: number, crease = 40): UvMesh & { mat: Uint32Array; nrm?: Float32Array; deviation: number; deviationMax: number } {
  if (!make) throw new Error('reduce: no remesh core (setRemesher)');
  const R = make();
  try {
    R.set_geometry(m.pos, m.nrm ?? new Float32Array(0), m.uv, new Float32Array(0), m.tri, m.mat);
    const st = JSON.parse(R.decimate_keep_uv(Math.max(8, Math.round(target)), crease)) as { deviation?: number; deviationMax?: number };
    const tri = R.indices(), mat = R.tri_materials(), pos = R.positions(), nrm = m.nrm ? R.normals() : undefined;
    return { pos, uv: R.uvs(), tri, mat: mat.length === tri.length / 3 ? mat : new Uint32Array(tri.length / 3), ...(nrm && nrm.length === pos.length ? { nrm } : {}), deviation: st.deviation ?? 0, deviationMax: st.deviationMax ?? 0 };
  } finally {
    R.free();
  }
}
