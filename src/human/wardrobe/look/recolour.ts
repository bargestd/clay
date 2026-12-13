// A worn garment's colours past its tint, drawn over its cloth in the editor's view (Kobina, 27 Nov: the colour-blocked
// tees, sweatshirts, polo and tanks; "all the fabrics that have multiple colors should list them separately so that they
// can be customised properly"):
// - a Bespoke recipe's colour blocks (recipe.ts ColourBlock): each block's region read on the garment as fitted, from
//   each render vertex's place (`blk`: across the body, up it, round it, and which cloth it is), its sleeves let down
//   beside the body first so a yoke's line runs on across them; the block's colour in place of the main's under the
//   fabric's weave, its edge smoothed over a pixel;
// - a fabric in its own colours with its colours changed: each texel of the fabric moved by its palette's colours'
//   changes (fabric.mjs paletteOf), each weighted by how near the texel is to it (in sRGB), so a check's greys become
//   greens and its whites stay.
// A Bespoke garment's islands give its cloth (look.ts ISLAND_U): the bodice's front 0 and back 1, its sleeves 2 (the
// wearer's left) and 3, its parts from 6 (a collar, a band, a pocket: they keep their own colour).
import * as THREE from 'three';
import type { ColourBlock } from '../bespoke/recipe';
import type { FittedGarment } from '../runtime/fitter';
import type { RGB } from '../format/types';
import { lookBlockPlaces, lookRs } from './lookWasm';

/** the blocks and the palette's colours a material draws at most (recipe.ts COLOUR_BLOCKS_MAX; fabric.mjs PALETTE_MAX) */
export const BLOCKS = 4;
export const PALETTE = 4;
const ISLAND_U = 3, PART_ISLAND = 6;
/** a body height's z middle is read in bins this tall (m) */
const BIN = 0.02;

export type BlockKind = 0 | 1 | 2;
const REGION: Record<ColourBlock['region'], number> = { above: 0, below: 1, sides: 2 };
const ON: Record<NonNullable<ColourBlock['on']>, number> = { all: 0, body: 1, sleeves: 2 };

/** each render vertex's place for the blocks, 4 a vertex: across the body (-1 its right side .. 1 its left), up its
 *  cloth (0 its hem .. 1 its top), round it (0 the front's middle, 0.5 a side seam, 1 the back's middle) and its kind
 *  (0 the body, 1 a sleeve, 2 a part); null for a garment without a bodice's islands. Worked out in accra-look
 *  (lookWasm.ts, blocks.rs: the same numbers to the bit), or by blockPlacesTs below with ?look=ts */
export function blockPlaces(g: FittedGarment): Float32Array | null {
  if (g.manifest.recipe?.block !== 'bodice') return null;
  return lookRs() ? lookBlockPlaces(g) : blockPlacesTs(g);
}
/** blockPlaces in TypeScript (?look=ts, the A/B and lookcheck.mjs's proof) */
export function blockPlacesTs(g: FittedGarment): Float32Array | null {
  if (g.manifest.recipe?.block !== 'bodice') return null;
  const P = g.positions, U = g.uvs, n = P.length / 3;
  const isl = new Int32Array(n);
  for (let v = 0; v < n; v++) isl[v] = Math.round(U[2 * v] / ISLAND_U);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, body = 0;
  for (let v = 0; v < n; v++) {
    if (isl[v] > 1) continue;
    x0 = Math.min(x0, P[3 * v]); x1 = Math.max(x1, P[3 * v]); y0 = Math.min(y0, P[3 * v + 1]); y1 = Math.max(y1, P[3 * v + 1]);
    body++;
  }
  if (!body) return null;
  const xc = (x0 + x1) / 2, half = Math.max(1e-3, (x1 - x0) / 2), tall = Math.max(1e-3, y1 - y0);
  // the body's middle front to back at each height: its cloth's z extents' middle, a bin each BIN
  const bins = Math.max(1, Math.ceil(tall / BIN)), lo = new Float64Array(bins).fill(Infinity), hi = new Float64Array(bins).fill(-Infinity);
  const binOf = (y: number) => Math.min(bins - 1, Math.max(0, Math.floor((y - y0) / BIN)));
  for (let v = 0; v < n; v++) {
    if (isl[v] > 1) continue;
    const b = binOf(P[3 * v + 1]);
    lo[b] = Math.min(lo[b], P[3 * v + 2]); hi[b] = Math.max(hi[b], P[3 * v + 2]);
  }
  const zc = new Float64Array(bins);
  let last = NaN;
  for (let b = 0; b < bins; b++) { if (lo[b] <= hi[b]) last = (lo[b] + hi[b]) / 2; zc[b] = last; }
  for (let b = bins - 1; b >= 0; b--) { if (lo[b] <= hi[b]) last = (lo[b] + hi[b]) / 2; if (Number.isNaN(zc[b])) zc[b] = last; }
  // each sleeve let down: turned about its cap's middle until its end hangs straight below it
  const down = new Map<number, (p: THREE.Vector3) => void>();
  for (const [island, side] of [[2, 'L'], [3, 'R']] as const) {
    const ids: number[] = [];
    for (let v = 0; v < n; v++) if (isl[v] === island) ids.push(v);
    if (ids.length < 8) continue;
    const place = g.places.find((p) => p.name === `sleeve.${side}`) ?? g.places.find((p) => p.name === `cuff.${side}`);
    const at = (v: number) => new THREE.Vector3(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
    // (its end: the opening's middle, else its cloth furthest out from the body's middle)
    const end = place ? new THREE.Vector3(...place.centre) : ids.map(at).reduce((m, q) => (Math.abs(q.x - xc) > Math.abs(m.x - xc) ? q : m));
    let far = 0;
    for (const v of ids) far = Math.max(far, at(v).distanceTo(end));
    const cap = new THREE.Vector3();
    let k = 0;
    for (const v of ids) { const q = at(v); if (q.distanceTo(end) >= 0.9 * far) { cap.add(q); k++; } }
    cap.divideScalar(Math.max(1, k));
    const axis = end.clone().sub(cap);
    if (axis.lengthSq() < 1e-8) continue;
    const turn = new THREE.Quaternion().setFromUnitVectors(axis.normalize(), new THREE.Vector3(0, -1, 0));
    down.set(island, (p) => { p.sub(cap).applyQuaternion(turn).add(cap); });
  }
  const out = new Float32Array(4 * n), p = new THREE.Vector3();
  for (let v = 0; v < n; v++) {
    const i = isl[v], kind: BlockKind = i <= 1 ? 0 : i <= 3 ? 1 : 2;
    p.set(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
    if (kind === 1) down.get(i)?.(p);
    const dz = p.z - zc[binOf(p.y)];
    out[4 * v] = (p.x - xc) / half;
    out[4 * v + 1] = (p.y - y0) / tall;
    out[4 * v + 2] = Math.atan2(Math.abs(p.x - xc), dz) / Math.PI;
    out[4 * v + 3] = i >= PART_ISLAND || kind === 2 ? 2 : kind;
  }
  return out;
}

/** a material's colours past its tint: its blocks (the main cloth's alone) and its fabric's palette changed */
export interface ColourUniforms {
  blkCount: { value: number }; blkRegion: { value: number[] }; blkAt: { value: number[] }; blkTilt: { value: number[] };
  blkWidth: { value: number[] }; blkFrom: { value: number[] }; blkTo: { value: number[] }; blkOn: { value: number[] };
  blkColour: { value: THREE.Color[] };
  palCount: { value: number }; palFrom: { value: THREE.Vector3[] }; palTo: { value: THREE.Vector3[] }; palSigma: { value: number };
}
const each = <T>(k: number, f: () => T) => Array.from({ length: k }, f);
export function colourUniforms(): ColourUniforms {
  return {
    blkCount: { value: 0 }, blkRegion: { value: each(BLOCKS, () => 0) }, blkAt: { value: each(BLOCKS, () => 0.5) }, blkTilt: { value: each(BLOCKS, () => 0) },
    blkWidth: { value: each(BLOCKS, () => 0.2) }, blkFrom: { value: each(BLOCKS, () => 0) }, blkTo: { value: each(BLOCKS, () => 1) }, blkOn: { value: each(BLOCKS, () => 0) },
    blkColour: { value: each(BLOCKS, () => new THREE.Color()) },
    palCount: { value: 0 }, palFrom: { value: each(PALETTE, () => new THREE.Vector3()) }, palTo: { value: each(PALETTE, () => new THREE.Vector3()) }, palSigma: { value: 1 },
  };
}

/** the blocks set into a material's uniforms, each in its colour (its tint slot's as the outfit tints it); none: off */
export function setBlocks(u: ColourUniforms, blocks: ColourBlock[] | undefined, colours: RGB[]): void {
  const list = (blocks ?? []).slice(0, BLOCKS);
  u.blkCount.value = list.length;
  list.forEach((b, i) => {
    u.blkRegion.value[i] = REGION[b.region] ?? 0;
    u.blkAt.value[i] = b.at ?? 0.5;
    u.blkTilt.value[i] = b.tilt ?? 0;
    u.blkWidth.value[i] = b.width ?? 0.2;
    u.blkFrom.value[i] = b.from ?? 0;
    u.blkTo.value[i] = b.to ?? 1;
    u.blkOn.value[i] = ON[b.on ?? 'all'] ?? 0;
    const c = colours[i] ?? b.tint;
    u.blkColour.value[i].setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
  });
}

/** a fabric's palette changed, set into a material's uniforms: `from` its own colours, `to` as chosen (in order; one
 *  not chosen kept); off when nothing changes */
export function setPalette(u: ColourUniforms, from: RGB[], to: RGB[] | undefined): void {
  const k = Math.min(PALETTE, from.length);
  const same = !to || from.slice(0, k).every((c, i) => !to[i] || c.every((x, j) => Math.abs(x - to[i][j]) < 1e-3));
  u.palCount.value = same ? 0 : k;
  if (same) return;
  let near = Infinity;
  for (let i = 0; i < k; i++) {
    u.palFrom.value[i].set(...from[i]);
    u.palTo.value[i].set(...(to![i] ?? from[i]));
    for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(from[i][0] - from[j][0], from[i][1] - from[j][1], from[i][2] - from[j][2]));
  }
  // (a texel's colour weighed against each of the palette's by its distance, at a share of how near they come)
  u.palSigma.value = Number.isFinite(near) ? Math.max(0.02, 0.35 * near) : 1;
}

/** a material taught its colours past its tint, after whatever patch it has (the print's, the detail's): the blocks
 *  over the main colour before the prints, the palette on the fabric's colour map as it is read */
export function patchColours(mat: THREE.MeshStandardMaterial, u: ColourUniforms): void {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 blk;
varying vec4 vBlk;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBlk = blk;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float blkCount; uniform float blkRegion[${BLOCKS}]; uniform float blkAt[${BLOCKS}]; uniform float blkTilt[${BLOCKS}];
uniform float blkWidth[${BLOCKS}]; uniform float blkFrom[${BLOCKS}]; uniform float blkTo[${BLOCKS}]; uniform float blkOn[${BLOCKS}];
uniform vec3 blkColour[${BLOCKS}];
uniform float palCount; uniform vec3 palFrom[${PALETTE}]; uniform vec3 palTo[${PALETTE}]; uniform float palSigma;
varying vec4 vBlk;
vec3 palToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 palToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
// (a texel of the fabric moved by each palette colour's change, by how near it is to that colour)
vec3 palRecolour(vec3 lin) {
  vec3 s = palToSrgb(lin), move = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < ${PALETTE}; i++) {
    if (float(i) >= palCount) break;
    vec3 d = s - palFrom[i];
    float w = exp(-dot(d, d) / (2.0 * palSigma * palSigma)) + 1e-6;
    move += w * (palTo[i] - palFrom[i]);
    wsum += w;
  }
  return palToLinear(clamp(s + move / wsum, 0.0, 1.0));
}`)
      .replace('#include <map_fragment>', `vec3 blkWeave = vec3(1.0);
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if (palCount > 0.5) sampledDiffuseColor.rgb = palRecolour(sampledDiffuseColor.rgb);
  blkWeave = sampledDiffuseColor.rgb;
  diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (blkCount > 0.5) {
  // (the block's colour in place of the tint, the fabric's weave kept: its texel as sampled, not the colour divided
  // back out, which a dark or a saturated tint's near-zero channels bend toward its own hue)
  vec3 under = blkWeave;
  for (int i = 0; i < ${BLOCKS}; i++) {
    if (float(i) >= blkCount) break;
    float kind = vBlk.w;
    float on = blkOn[i] < 0.5 ? step(kind, 1.5) : blkOn[i] < 1.5 ? step(kind, 0.5) : step(0.5, kind) * step(kind, 1.5);
    float line = blkAt[i] + blkTilt[i] * vBlk.x;
    float d = blkRegion[i] < 0.5 ? vBlk.y - line : blkRegion[i] < 1.5 ? line - vBlk.y
      : min(0.5 * blkWidth[i] - abs(vBlk.z - 0.5), min(vBlk.y - blkFrom[i], blkTo[i] - vBlk.y));
    float fw = max(fwidth(d), 1e-4);
    float k = on * smoothstep(-fw, fw, d);
    diffuseColor.rgb = mix(diffuseColor.rgb, under * blkColour[i], k);
  }
}`);
  };
  mat.customProgramCacheKey = () => `${key}-colours`;
}
