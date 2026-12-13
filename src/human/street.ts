// A street variant's mesh at a level (ADR-0014), with the built-in base layer when the variant is under 18 (PROMPT §2:
// "in the editor and at runtime"). The street's people program draws a variant's level in one draw and has no cut by
// the layer's field (the editor's shader discards below its iso; Clay's people program does not), so the layer is
// made into the variant's own mesh, where it costs no draw and not one triangle more than the level's:
//   - the hem is laid on the level's own edges: of each edge the hem crosses (the hem field, hemField: the editor's
//     hem), the nearer end slides along the edge onto the crossing (each vertex to its nearest), so no edge crosses
//     after and every triangle is wholly the layer's or the skin's; the hem runs through the slid vertices, within half
//     an edge of the editor's, never in a coarse triangle's saw teeth;
//   - the layer's triangles are the skin's that were under it (no skin is left there): their inner vertices moved onto
//     the layer's shape (BaseLayerShape's, the editor's: with no skin under it, it may bridge the skin's bumps), the
//     knit's colour; the hem's vertices
//     twice, the knit's and the skin's, on the skin, skinned and moved by the identity row alike, so the hem is closed;
//   - at the far level (colour per vertex, PROMPT §11.1) nothing moves: the knit is the colour of the vertices the hem
//     field covers (farLayer; farColours' `layer` in the editor).
import { BaseLayerShape, baseLayerAttribute, baseLayerIndices, hemField, type BaseLayerData } from './baseLayer';
import type { LevelBake, LevelTopology, Topology } from './protocol';

export interface StreetMesh {
  position: Float32Array;
  normal: Float32Array;
  /** 4 bones and 4 weights a vertex (the level's) */
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
  /** each vertex's level vertex: its identity row's basis column (a layer vertex takes its corner's) */
  rowVertex: Uint32Array;
  /** 1 on the layer's vertices (the knit), 0 on the skin's */
  layer: Uint8Array;
  index: Uint32Array;
  /** the layer's triangles' count (at the end of `index`) */
  layerTriangles: number;
}

/** the editor bake's layer, made once a variant: the field, the hem field and the layer's shape (the editor's: no skin
 *  is left under the knit in a street mesh, so the knit may bridge the skin's bumps as the editor's does) */
export interface VariantLayer { field: Float32Array; hem: Float32Array; pos: Float32Array; nrm: Float32Array; inLayer: Uint8Array; iso: number; offset: number }

export function variantLayer(topo: Topology, bake: { position: Float32Array; normal: Float32Array }, d: BaseLayerData): VariantLayer {
  const n = topo.vertices, bodyTris = topo.groups[1], iso = d.contract.json.baseLayer.iso, offset = d.contract.json.baseLayer.offset;
  const field = baseLayerAttribute(d, n);
  const { layer, exposed } = baseLayerIndices(topo.index, bodyTris, field, iso);
  const shape = new BaseLayerShape(d, layer, n, field, exposed);
  const pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n);
  shape.apply(bake.position, bake.normal, pos, nrm, offset);
  const inLayer = new Uint8Array(n);
  for (const v of layer) inLayer[v] = 1;
  // (a vertex the shape does not reach: the skin lifted by the offset)
  for (let v = 0; v < n; v++) if (!inLayer[v]) for (let a = 0; a < 3; a++) { pos[3 * v + a] = bake.position[3 * v + a] + bake.normal[3 * v + a] * offset; nrm[3 * v + a] = bake.normal[3 * v + a]; }
  return { field, hem: hemField(field, bake.position, topo.index, bodyTris, iso), pos, nrm, inLayer, iso, offset };
}

/** a level's mesh for the street: `drawn` the level's index as drawn (the body's triangles first, `bodyCount` indices),
 *  with the base layer made into it when `layer` is given (under 18) */
export function streetMesh(l: LevelTopology, lb: LevelBake, drawn: Uint32Array, bodyCount: number, layer: VariantLayer | null): StreetMesh {
  const nv = l.vertices;
  if (!layer || !l.uv) {
    // (no layer; or the far level, whose layer is its vertices' colour: farLayer)
    return { position: lb.position, normal: lb.normal, skinIndex: l.skin.index, skinWeight: l.skin.weight, rowVertex: Uint32Array.from({ length: nv }, (_, i) => i),
      layer: new Uint8Array(nv), index: drawn, layerTriangles: 0 };
  }
  const { hem, iso } = layer, p = lb.position;
  const fv = Float32Array.from(l.render.subarray(0, nv), (r) => hem[r]);
  // each vertex's nearest crossing on its edges, when it is the nearer end of that edge
  const near = new Float32Array(nv).fill(Infinity), to = new Int32Array(nv).fill(-1), at = new Float32Array(nv);
  for (let t = 0; t < bodyCount; t += 3) for (let e = 0; e < 3; e++) {
    const a = drawn[t + e], b = drawn[t + (e + 1) % 3];
    if ((fv[a] >= iso) === (fv[b] >= iso)) continue;
    const x = (iso - fv[a]) / (fv[b] - fv[a]), [v, w, u] = x < 0.5 ? [a, b, x] : [b, a, 1 - x];
    const d = u * Math.hypot(p[3 * w] - p[3 * v], p[3 * w + 1] - p[3 * v + 1], p[3 * w + 2] - p[3 * v + 2]);
    if (d < near[v]) { near[v] = d; to[v] = w; at[v] = u; }
  }
  // each vertex's side after: 1 the layer's, -1 the skin's, 0 on the hem
  const side = new Int8Array(nv);
  for (let v = 0; v < nv; v++) side[v] = to[v] >= 0 || fv[v] === iso ? 0 : fv[v] > iso ? 1 : -1;
  const skin: number[] = [], knit: number[] = [], hemV = new Int32Array(nv).fill(-1);
  let extra = 0;
  for (let t = 0; t < drawn.length; t += 3) {
    const c = [drawn[t], drawn[t + 1], drawn[t + 2]];
    if (t >= bodyCount) { skin.push(...c); continue; }
    const s = c.map((v) => side[v]);
    // (no triangle has both sides now; one wholly on the hem goes by its corners' field)
    const isKnit = s.includes(1) || (!s.includes(-1) && (fv[c[0]] + fv[c[1]] + fv[c[2]]) / 3 >= iso);
    if (!isKnit) { skin.push(...c); continue; }
    for (const v of c) {
      if (side[v] !== 0) { knit.push(v); continue; }
      if (hemV[v] < 0) hemV[v] = nv + extra++;
      knit.push(hemV[v]);
    }
  }
  const n = nv + extra;
  const position = new Float32Array(3 * n), normal = new Float32Array(3 * n), skinIndex = new Uint8Array(4 * n), skinWeight = new Float32Array(4 * n);
  const rowVertex = new Uint32Array(n), isLayer = new Uint8Array(n);
  position.set(p); normal.set(lb.normal); skinIndex.set(l.skin.index); skinWeight.set(l.skin.weight);
  for (let v = 0; v < nv; v++) {
    rowVertex[v] = v;
    const r = l.render[v];
    if (side[v] === 1) {
      // (inside the hem: the layer's shape; such a vertex is only ever the layer's)
      for (let x = 0; x < 3; x++) { position[3 * v + x] = layer.pos[3 * r + x]; normal[3 * v + x] = layer.nrm[3 * r + x]; }
      isLayer[v] = 1;
    } else if (to[v] >= 0) {
      // (slid onto the hem, along the edge to `to`)
      const w = to[v], u = at[v];
      let len = 0;
      for (let x = 0; x < 3; x++) {
        position[3 * v + x] = p[3 * v + x] * (1 - u) + p[3 * w + x] * u;
        normal[3 * v + x] = lb.normal[3 * v + x] * (1 - u) + lb.normal[3 * w + x] * u;
        len += normal[3 * v + x] ** 2;
      }
      len = Math.sqrt(len) || 1;
      for (let x = 0; x < 3; x++) normal[3 * v + x] /= len;
    }
    const h = hemV[v];
    if (h >= 0) {
      // (the hem's knit side: the skin's point, skinned and moved as it is, with the layer's normal)
      for (let x = 0; x < 3; x++) { position[3 * h + x] = position[3 * v + x]; normal[3 * h + x] = layer.nrm[3 * r + x]; }
      for (let x = 0; x < 4; x++) { skinIndex[4 * h + x] = skinIndex[4 * v + x]; skinWeight[4 * h + x] = skinWeight[4 * v + x]; }
      rowVertex[h] = v;
      isLayer[h] = 1;
    }
  }
  const index = new Uint32Array(skin.length + knit.length);
  index.set(skin);
  index.set(knit, skin.length);
  return { position, normal, skinIndex, skinWeight, rowVertex, layer: isLayer, index, layerTriangles: knit.length / 3 };
}

/** the knit's colour on a far level's vertices (it has no layer triangles): 1 where the hem field covers the vertex */
export function farLayer(l: LevelTopology, layer: VariantLayer): Uint8Array {
  return Uint8Array.from(l.render, (r) => (layer.hem[r] >= layer.iso ? 1 : 0));
}
