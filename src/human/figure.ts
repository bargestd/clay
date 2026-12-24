// HumanFigure: one Adam person, drawn with three.js: the body baked by the accra-human worker, its look, its
// face's parts, its hair, its base layer, its expressions, its levels, its poses, the wet and the dirt. A THREE.Group
// (`root`) to put in any scene, with no window, renderer or camera of its own: the library's person
// (src/human/spawn.ts makes one from a DNA). It was the person half of the Adam window's viewport (HumanStage,
// src/editor/human/stage.ts), moved here as it was on 6 Dec 2026 (Kobina: "Adam is supposed to be a library that
// enables creating full characters, groomed and dressed"); the window's stage is this person and its viewport.
//
// - The body: the bake's positions and normals, and the live drag preview (ADR-0001 as amended in Phase 4): four
//   slope attributes (positions and normals, up and down) and two uniforms. A drag of dc draws
//   position + max(dc, 0)·up + min(dc, 0)·down, normals likewise renormalised. One program, compiled once: the drag
//   moves two numbers, so the slider reaches the pixel in the next frame.
// - Looks: Skin, Clay, Normals (the surface's normals as colours), Topology (the wireframe over any of them).
// - The face's parts (ADR-0009): triangle groups after the body's, each with its own material (the eyes, teeth and
//   tongue textured, the lashes alpha-tested); one lash set shows, the teeth hide for a baby; the section view cuts
//   the skin's left half away to show the mouth inside. Every material takes the live drag.
// - Expressions (ADR-0010): the worker carries the shapes onto the character (expr.rs); each vertex reads its list of
//   (shape, move, normal change) from a float texture and adds w[shape]·move at rest, in the vertex stage, so a
//   slider moves 64 numbers and nothing else. The looks turn the eyeballs whole about their fitted centres.
// - Wrinkles (tools/human/wrinkles.py): three RGBA height maps (one atlas, one texture unit: the skin's program is at
//   the GPU's 16) in the face's UV island, a region a channel, weighed by
//   the expression's shapes and the age, and the lines at rest by the DNA's skin.wrinkles (the age's when absent); the
//   skin's normal bent by their slope (metres over metres, so the lines read the same at any zoom), a deep groove a
//   little darker (the light it hides: chmWrOcc, read by the skin's albedo).
// - Skin (src/human/skin.ts, ADR-0011): the LUT's colour at the DNA's point plus the shared template, the detail tiles
//   by age, Penner's pre-integrated subsurface, two specular lobes.
import * as THREE from 'three';
import type { ExprCarry, Finished, LevelTopology, Live, Topology } from './protocol';
import { applySkin, disposeOwn, disposeSkinTemplates, islandFrames, loadSkin, patchSkin, ridgeLayout, shared, skinRgb, skinUniforms, uvIslands, type SkinDna, type SkinJson } from './skin';
import { farColours, renderIndex } from './levels';
import type { HairColor } from '../hair/vendor/hair/style';
import { applyEyes, applyMouth, eyesUniforms, mouthFront, mouthUniforms, patchEyes, patchMouth } from './eyes';
import { HAIR_TURN_AT, HumanHair, type HairOrder } from './hair/runtime';
import { wind, windToward } from '../core/wind';
import type { BodyHairOrder } from './hair/body';
import { faceDrawnAt, headDrawnAt, setHairMost, type BodyLevel } from './hair/lod';
import { patchHairPaint } from './hair/paint';
import { DirtPrograms, DirtSim, bodyDirtOrders, dirtUniforms, packDirt, patchClothDirt, patchPlacedDirt, patchSkinDirt, placeStains, placedDirt, setDirtUniforms, stainField, washStains, type DirtLevels, type DirtSurface, type Stain, type StainPlace } from './dirt';
import { WetSim, bodyWetOrders, bodyWetTexture, isWet, patchClothWet, patchSkinWet, setWetUniform, wetUniform, type WetLevels, type WetSurface } from './wet';
import { BaseLayerShape, LAYER_BAND, baseLayerMaterial, hemField, baseLayerUniforms, loadBaseLayer, patchBaseLayer, shapeOver, type BaseLayerData, type LayerShapeSetup } from './baseLayer';
import { buildLayer, hiddenVerts, hideAtLevel, levelLayer, maskTris, pantsCover, pantsHits, type CoverGarment, type FormAsk, type FormBody, type LayerForm } from './layerForm';
import { FarNormalsRs, figureRs, figureTs, shapeLayerDrop, shapeLayerRs } from './figureWasm';
import type { HumanBody, HumanEyes, HumanLips, HumanMouth, HumanSkin } from './dna.gen';
import { BONES_GLSL, bodySkin, FullPalette, patchSkin8, putSkin, setSkin8, skinMesh, STREET_BONES, type GpuPalette, type Skin8 } from './gpuSkin';

// (the hair's frame: scratch for the head's turn now and at the fit)
const _hp = new THREE.Vector3(), _hs = new THREE.Vector3(), _hqNow = new THREE.Quaternion(), _hqFit = new THREE.Quaternion();
const _ym = new THREE.Matrix4(), _yc = new THREE.Quaternion(), _yh = new THREE.Quaternion();
/** the street rig's chest and head (jewel.ts STREET48's order: hips, spine, chest, neck, head, ...) */
const YAW_CHEST = 2, YAW_HEAD = 4;
/** how far the head is turned on the shoulders in a pose (radians, + to its left: his head/neck.ts turn, about the
 *  head's upright), the twist about y of the head's turn under the chest's (each a street bone's map, 3 × 4 by rows);
 *  0 without one. A pose's few multiplies, nothing a frame */
function neckYaw(street: Float32Array | null | undefined): number {
  if (!street || street.length < 12 * (YAW_HEAD + 1)) return 0;
  const q = (b: number, out: THREE.Quaternion) => {
    const r = street.subarray(12 * b, 12 * b + 12);
    _ym.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1).decompose(_hp, out, _hs);
    return out;
  };
  const d = q(YAW_CHEST, _yc).invert().multiply(q(YAW_HEAD, _yh));
  const w = d.w < 0 ? -d.w : d.w, y = d.w < 0 ? -d.y : d.y;
  return 2 * Math.atan2(y, w);
}
const _rootQ = new THREE.Quaternion(), _toward = { x: 0, z: 0 };

/** the parts on show: one lash set (or none), the teeth and tongue (not for a baby) */
export interface PartsShown { lashes: string | null; teeth: boolean }

export type Look = 'skin' | 'clay' | 'normal';
/** a pose as the stage draws it (setPosed): the worker's posed skin, the head's map from the rest, the hair's way */
export interface StagePose {
  position: Float32Array; normal: Float32Array; head: THREE.Matrix4; hair: 'fit' | 'follow';
  /** the map the hair rides where the full rig skins the scalp (Posed.hairHead: the full rig's head, not the street's
   *  `head`); absent: `head` */
  hairHead?: THREE.Matrix4;
  /** the street pose's matrices (48 bones, 3×4 rows) it was posed by: the placed shoes carried by the feet */
  street?: Float32Array;
  /** the full rig's bones' matrices in it (Posed.bones): the placed shoes' feet and shins as the skin has them */
  bones?: Float32Array;
  /** what its worker did to it (a crowd's person, src/human/finish.ts): pressed into the shoes, the layer's shape over
   *  it and its bounds made there */
  finished?: Finished;
}
/** the most poses held for the live cloth (ADR-0043): more, and the oldest is drawn */
/** the body's channels everyone has alike, one copy each (Adam, 13 Dec 2026, Kobina: "one shared copy"): the
 *  live-cloth slopes, the far tones and the eye flags while they are zeros, the hair's places on its head (the pack's),
 *  the UVs, the eye flags a carry gives (the pack's), a combing grown alike. A channel is looked up by its name, its
 *  size and its values; one found is never written where it is (ownChannel copies it first). Weakly held: a channel no
 *  one draws any more goes */
const channelBank = new Map<string, WeakRef<THREE.BufferAttribute>[]>();
const banked = new WeakSet<THREE.BufferAttribute>();
function bankedChannel(name: string, itemSize: number, count: number, data: Float32Array | null): THREE.BufferAttribute {
  const key = `${name}|${itemSize}|${count}`;
  const list = channelBank.get(key) ?? [];
  let zero = data === null;
  if (data) { zero = true; for (let i = 0; i < data.length; i++) if (data[i] !== 0) { zero = false; break; } }
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i].deref();
    if (!a) { list.splice(i, 1); continue; }
    const arr = a.array as Float32Array;
    if (zero ? allZero(arr) : sameArray(arr, data!)) return a;
  }
  const a = new THREE.BufferAttribute(zero ? new Float32Array(itemSize * count) : data!, itemSize);
  banked.add(a);
  list.push(new WeakRef(a));
  channelBank.set(key, list);
  return a;
}
/** the pack's full triangle list, one copy for everyone of the pack (never written: the drawn index is each person's) */
const indexBank = new Map<string, WeakRef<Uint32Array>[]>();
function bankedIndex(index: Uint32Array): Uint32Array {
  const key = String(index.length), list = indexBank.get(key) ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i].deref();
    if (!a) { list.splice(i, 1); continue; }
    if (sameArray(a, index)) return a;
  }
  const a = index.slice();
  list.push(new WeakRef(a));
  indexBank.set(key, list);
  return a;
}
/** a geometry let go: the banked channels on it taken off first (three frees a disposed geometry's buffers, and the
 *  others drawing a banked channel would lose theirs) */
function dropGeometry(g: THREE.BufferGeometry): void {
  for (const [k, a] of Object.entries(g.attributes)) if (banked.has(a as THREE.BufferAttribute)) g.deleteAttribute(k);
  g.dispose();
}

/** a part of a person and its triangles (HumanFigure.counts) */
export interface PartCount { name: string; triangles: number }

/** the far level's material's values (farMat): the shared far body's stand-in is drawn with the same (farBody.ts) */
export const FAR_LOOK = { vertexColors: true, roughness: 0.8, metalness: 0 } as const;
/** what a stand-in for the far level takes from a figure (HumanFigure.farParts, farBody.ts) */
export interface FarParts {
  index: Uint16Array;
  colour: Float32Array;
  layer: { index: Uint16Array; offset: Float32Array; normal: Float32Array; base: Float32Array; iso: number; band: [number, number, number] } | null;
}
/** a data texture's CPU copy let go once three has uploaded it (dropUploaded) */
function letGoSource(t: THREE.Texture): void {
  t.onUpdate = null;
  const im = t.image as { width: number; height: number };
  t.image = { data: null, width: im.width, height: im.height };
}

const HELD_MOST = 8;

/** the body's hair is drawn only with the camera very close to the body (Kobina, 6 Dec 2026: "cutting body hair reduces
 *  triangle count by a lot. let's turn it off until camera is very close to it"): its strands, most of the frame's
 *  triangles when they are on, come on within BODY_HAIR_ON metres of the body's bounds and go off again past
 *  BODY_HAIR_OFF (the gap keeps them from flickering on the line) */
const BODY_HAIR_ON = 1.2, BODY_HAIR_OFF = 1.4;
const _bodyBox = new THREE.Box3();
/** a run of a 3-wide attribute's floats sent to the GPU (three's updateRanges) */
type Run = { start: number; count: number };
/** a level's vertices sent as at most this many runs, or the whole arrays (a pack without the render order, base.bin
 *  flag 1, scatters a level's vertices over the body's: hundreds of runs) */
const LEVEL_RUNS_MOST = 16;

/** the runs of a level's vertices (its triangles' corners, `full`) in the floats of a 3-wide attribute of `n`
 *  vertices, gaps of 8 vertices or fewer closed (as the layer's: layerRunsNow); null past LEVEL_RUNS_MOST */
function levelRunsOf(full: Uint32Array, n: number): Run[] | null {
  const rs = figureRs();
  return rs ? runsFrom(rs.level_runs(full, n, LEVEL_RUNS_MOST)) : levelRunsOfTs(full, n);
}
/** accra-figure's runs ([start, count] pairs; [u32 max]: past the bound) as Runs */
function runsFrom(r: Uint32Array): Run[] | null {
  if (r.length === 1 && r[0] === 0xffffffff) return null;
  const runs: Run[] = [];
  for (let i = 0; i < r.length; i += 2) runs.push({ start: r[i], count: r[i + 1] });
  return runs;
}
export function levelRunsOfTs(full: Uint32Array, n: number): Run[] | null {
  const used = new Uint8Array(n);
  for (let i = 0; i < full.length; i++) used[full[i]] = 1;
  const runs: Run[] = [];
  for (let v = 0; v < n;) {
    if (!used[v]) { v++; continue; }
    let last = v;
    for (let u = v + 1; u < n && u - last <= 9; u++) if (used[u]) last = u;
    runs.push({ start: 3 * v, count: 3 * (last - v + 1) });
    if (runs.length > LEVEL_RUNS_MOST) return null;
    v = last + 1;
  }
  return runs;
}
/** the runs of the marked vertices (layerRunsNow's), no bound */
export function layerRunsTs(m: Uint8Array): Run[] {
  const runs: Run[] = [];
  for (let v = 0; v < m.length;) {
    if (!m[v]) { v++; continue; }
    let last = v;
    for (let u = v + 1; u < m.length && u - last <= 9; u++) if (m[u]) last = u;
    runs.push({ start: 3 * v, count: 3 * (last - v + 1) });
    v = last + 1;
  }
  return runs;
}
/** every run of `b` inside one of `a`'s (two or three runs each: kept in TypeScript, nothing to carry across) */
function covers(a: readonly Run[], b: readonly Run[]): boolean {
  if (a === b) return true;
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    let inside = false;
    for (let j = 0; j < a.length && !inside; j++) inside = a[j].start <= x.start && x.start + x.count <= a[j].start + a[j].count;
    if (!inside) return false;
  }
  return true;
}
/** the expressions' shader: shapes it can weigh, entries a vertex may list, the list texture's width (texels) */
export const EXPR_MAX = 96;
const EXPR_LIST = 64;
const EXPR_W = 2048;
/** the cornea's place (expr.rs SEAL_DOME_IN, SEAL_DOME_OUT: degrees from the gaze) */
const SEAL_DOME_IN = 28, SEAL_DOME_OUT = 34;
// the seal (expr.rs seal_point, PROMPT §9): a held lid vertex is put back at its rest gap from the eyeball's outer
// surface along the ray from the eyeball's centre, by its hold, after the shapes and the looks; the surface is the
// side's table of radii by direction in the eyeball's rest frame (in the lists' texture after the lists, from texel
// uSealBase: a row of cols texels its red the radius, the left's rows then the right's; Kobina, 28 Nov 2026: a texture
// of its own left the skin's program a unit short of the wet's, src/human/wet.ts), turned with the eyeball; within the cornea's place (28° of the gaze, fading out by 34°) never inside it.
// A held vertex's normal changes are kept in the frame that rolls with it round the eyeball (expr.rs carry): the sum is
// rolled by the least turn from its rest direction to its sealed one (chmRoll, expr.rs roll). chmExpr does it all, on
// a rest point and its normal, for the normal's chunk and the position's alike (a depth or basic material's program
// has no normal chunk).
// Between bakes (a live drag: the age from a child's to an adult's) the carry is the last bake's, so the eyeballs'
// centres and sizes are moved with the drag (trackEyes: each eyeball's vertices as drawn, their centroid and spread
// against the carry's), and the seal's radii and gaps scaled by that size (uEyeK): the lids and the lashes stay on the
// eyeballs as they are now, not the last bake's (Kobina, 21 Nov 2026: "the eyes or some organ stays for a while and
// get pulled to the new size after a while").
// Posed (ADR-0013, Pose and Anim modes): the body is the worker's posed one, and a point is taken back into the head's
// rest (uPoseHeadInv: the posed head's map from the rest), weighed there, and its move turned with the head (uPoseHead).
// The face and the eyes ride the head bone alone, so this is exact for them; for the few listed points off it (the
// throat's) the move turns with the head where it would turn with the neck.
export const EXPR_GLSL = `attribute vec2 aExpr;
attribute float aEye;
attribute vec3 aSeal;
uniform highp sampler2D uExprTex;
uniform float uExprW[${EXPR_MAX}];
uniform vec3 uEyeC[2];
uniform float uEyeK[2];
uniform mat3 uEyeR[2];
uniform vec4 uSealAt;
uniform float uSealBase;
vec4 exprTexel(int t) { return texelFetch(uExprTex, ivec2(t % ${EXPR_W}, t / ${EXPR_W}), 0); }
float chmSealT(int s, int r, int c) { return exprTexel(int(uSealBase) + (s * int(uSealAt.x) + r) * int(uSealAt.y) + c).r; }
float chmSealR(int s, vec3 u) {
\tint rows = int(uSealAt.x), cols = int(uSealAt.y);
\tfloat th = degrees(acos(clamp(u.z, -1.0, 1.0))) / uSealAt.z;
\tfloat ph = degrees(atan(u.y, u.x));
\tif (ph < 0.0) ph += 360.0;
\tph /= uSealAt.w;
\tint r0 = min(int(floor(th)), rows - 2);
\tfloat fr = clamp(th - float(r0), 0.0, 1.0);
\tfloat cf = floor(ph), fc = ph - cf;
\tint c0 = int(cf) % cols, c1 = (c0 + 1) % cols;
\tfloat a = mix(chmSealT(s, r0, c0), chmSealT(s, r0, c1), fc);
\tfloat b = mix(chmSealT(s, r0 + 1, c0), chmSealT(s, r0 + 1, c1), fc);
\treturn mix(a, b, fr);
}
vec3 chmSeal(vec3 p) {
\tint s = int(aSeal.z + 0.5);
\tvec3 q = p - uEyeC[s];
\tfloat d = length(q);
\tif (d < 1e-9) return p;
\tvec3 u = q / d;
\tvec3 ul = u * uEyeR[s];
\tfloat cornea = 1.0 - smoothstep(${SEAL_DOME_IN.toFixed(1)}, ${SEAL_DOME_OUT.toFixed(1)}, degrees(acos(clamp(ul.z, -1.0, 1.0))));
\tfloat g = aSeal.y - cornea * min(aSeal.y, 0.0);
\treturn uEyeC[s] + u * (d + aSeal.x * (uEyeK[s] * (chmSealR(s, ul) + g) - d));
}
vec3 chmRoll(vec3 a, vec3 b, vec3 v) {
\tfloat c = dot(a, b);
\tif (c <= -0.999) return v;
\tvec3 k = cross(a, b);
\treturn v * c + cross(k, v) + k * (dot(k, v) / (1.0 + c));
}
vec3 chmExprRest(vec3 p, inout vec3 n) {
\tvec3 rest = p;
\tint e0 = int(aExpr.x + 0.5), en = int(aExpr.y + 0.5);
\tvec3 dn = vec3(0.0);
\tfor (int i = 0; i < ${EXPR_LIST}; i++) {
\t\tif (i >= en) break;
\t\tvec4 m = exprTexel(2 * (e0 + i));
\t\tvec4 e = exprTexel(2 * (e0 + i) + 1);
\t\tfloat w = uExprW[int(e.w + 0.5)];
\t\tp += w * m.xyz;
\t\tdn += w * e.xyz;
\t}
\tn = normalize(n + dn);
\tif (aEye > 0.5) { int s = int(aEye - 0.5); p = uEyeC[s] + uEyeR[s] * (p - uEyeC[s]); n = uEyeR[s] * n; }
\tif (aSeal.x > 0.0 && uSealAt.x > 0.0) {
\t\tint s = int(aSeal.z + 0.5);
\t\tvec3 a = normalize(rest - uEyeC[s]);
\t\tp = chmSeal(p);
\t\tn = chmRoll(a, normalize(p - uEyeC[s]), n);
\t}
\treturn p;
}
uniform float uPosed;
uniform mat4 uPoseHead;
uniform mat4 uPoseHeadInv;
vec3 chmExpr(vec3 p, inout vec3 n) {
\tif (uPosed < 0.5) return chmExprRest(p, n);
\tvec3 q = (uPoseHeadInv * vec4(p, 1.0)).xyz;
\tmat3 R = mat3(uPoseHead);
\tvec3 m = transpose(R) * n;
\tvec3 q2 = chmExprRest(q, m);
\tn = R * m;
\treturn p + R * (q2 - q);
}
`;
// (the live cloth's slopes left out of the GPU's skinning variant (gpuSkin.ts): a person skinned there has no live
// cloth, so they weigh 0, and the middle level's program would otherwise ask for 18 of the 16 vertex inputs a GPU has,
// and not be drawn)
/** the hair carried by the full rig's head where the full rig skins the scalp (StagePose.hairHead; Adam's open items,
 *  14 Dec 2026: by the street head's map it slid 1.5 to 6 mm on the scalp, its cards into the skin on one side and off
 *  it on the other); false: by the street head's, as before (street-life's ?hairhead=street, for the A/B) */
export const HAIR_HEAD = { full: true };
const EXPR_NORMAL = `
#ifndef USE_SKINNING
\t{ vec3 chmQ = chmExpr(position + uUp * liveUp + uDown * liveDown, objectNormal); }
#endif`;
const EXPR_POSITION = `
#ifndef USE_SKINNING
\t{ vec3 chmN = vec3(0.0, 0.0, 1.0); transformed = chmExpr(transformed, chmN); }
#endif`;
// (skinned on the GPU, gpuSkin.ts: the expressions worked out on the posed body, as on a worker's pose above (uPoseHead
// the posed head's, gpuPosed): the move after the skinning. 13 Dec 2026: worked out at the rest before the skinning,
// the lids' seal was made where the lid bones' pose then moved them from (up to 5.6 mm on the near level's full skin,
// nearcheck.mjs), and the lids showed another shape than the workers' over the eyes. A program with the normal's
// chunks (the main pass's) takes the move and the normal there; a depth program, with none, moves the skinned point)
const EXPR_SKIN_NORMAL = `
#ifdef USE_SKINNING
\tvec3 chmPosed = (skinMatrix * vec4(position, 1.0)).xyz;
\tvec3 chmMove = chmExpr(chmPosed, objectNormal) - chmPosed;
#define CHM_SKIN_EXPR
#endif`;
const EXPR_SKIN_POSITION = `
#ifdef USE_SKINNING
#ifdef CHM_SKIN_EXPR
\ttransformed += chmMove;
#else
\t{ vec3 chmN = vec3(0.0, 0.0, 1.0); transformed = chmExpr(transformed, chmN); }
#endif
#endif`;

/** Rig mode's weights view (the window's own copy of Clay's src/editor/peoplePreview.ts RIG_VERT and RIG_FRAG): how
 *  much of the picked street bone each vertex has (a hand's with its fingers'), from the street skin's 4 bones and
 *  weights a vertex; drawn from grey for none through blue, cyan, green and yellow to red for all of it, lit from the
 *  view (peopleModes.tsx WeightScale's colours) */
const RIG_W_VERT = `
\t{
\t\tvec4 lRb = floor(aSI + 0.5);
\t\tvec4 lRm = vec4(equal(lRb, vec4(uRigBone)));
\t\tif (abs(uRigBone - 7.0) < 0.5) lRm += vec4(greaterThan(lRb, vec4(17.5))) * vec4(lessThan(lRb, vec4(32.5)));
\t\tif (abs(uRigBone - 10.0) < 0.5) lRm += vec4(greaterThan(lRb, vec4(32.5)));
\t\tvRigW = dot(aSW, lRm);
\t\tvRigN = normalize(normalMatrix * normal);
\t}`;
const RIG_W_FRAG = `
\t{
\t\tfloat lRw = clamp(vRigW, 0.0, 1.0);
\t\tvec3 lRc = lRw < 0.004 ? vec3(0.4, 0.42, 0.47)
\t\t\t: lRw < 0.25 ? mix(vec3(0.07, 0.16, 0.85), vec3(0.0, 0.72, 0.9), lRw / 0.25)
\t\t\t: lRw < 0.5 ? mix(vec3(0.0, 0.72, 0.9), vec3(0.1, 0.78, 0.2), (lRw - 0.25) / 0.25)
\t\t\t: lRw < 0.75 ? mix(vec3(0.1, 0.78, 0.2), vec3(0.98, 0.88, 0.1), (lRw - 0.5) / 0.25)
\t\t\t: mix(vec3(0.98, 0.88, 0.1), vec3(0.93, 0.12, 0.08), (lRw - 0.75) / 0.25);
\t\tfloat lRl = 0.45 + 0.55 * max(dot(normalize(vRigN), normalize(vec3(0.35, 0.55, 0.75))), 0.0);
\t\tgl_FragColor = vec4(lRc * lRl, 1.0);
\t}`;

/** the wrinkles' fragment code: the weighted height (m) at a UV, and the normal bent by its slope (Mikkelsen's
 *  surface gradient, unnormalised: three's bump normalises the screen derivatives, which makes a bump's slope follow
 *  the zoom) */
const WRINKLE_FRAG = `uniform sampler2D uWrAt;
uniform vec2 uWrTile[3];
uniform vec4 uWrWA;
uniform vec4 uWrWB;
uniform vec4 uWrWC;
uniform vec4 uWrRect;
uniform float uWrDepth;
varying vec2 vChmUv;
float chmWrH(vec2 uv) {
	vec2 t = (uv - uWrRect.xy) / uWrRect.zw;
	if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return 0.0;
	// (stored 128 + 127·h: 0 is exact)
	// (each map a tile of the atlas, a quarter of it)
	t *= 0.5;
	return uWrDepth * (dot(texture2D(uWrAt, t + uWrTile[0]) * 2.007874 - 1.007874, uWrWA)
		+ dot(texture2D(uWrAt, t + uWrTile[1]) * 2.007874 - 1.007874, uWrWB)
		+ dot(texture2D(uWrAt, t + uWrTile[2]) * 2.007874 - 1.007874, uWrWC));
}
bool chmWrOff() { return dot(uWrWA, vec4(1.0)) + dot(uWrWB, vec4(1.0)) + dot(uWrWC, vec4(1.0)) < 1e-4; }
// how deep in a groove a UV lies (0 on the skin's level, 1 a full map's depth down): the light a fold hides
float chmWrOcc(vec2 uv) {
	if (chmWrOff()) return 0.0;
	return clamp(-chmWrH(uv) / max(uWrDepth, 1e-9), 0.0, 1.5);
}
vec3 chmWrinkle(vec3 p, vec3 n, float faceDir) {
	if (chmWrOff()) return n;
	vec2 dx = dFdx(vChmUv), dy = dFdy(vChmUv);
	float h = chmWrH(vChmUv);
	vec2 dh = vec2(chmWrH(vChmUv + dx) - h, chmWrH(vChmUv + dy) - h);
	vec3 sx = dFdx(p), sy = dFdy(p);
	vec3 r1 = cross(sy, n), r2 = cross(n, sx);
	float det = dot(sx, r1) * faceDir;
	if (abs(det) < 1e-20) return n;
	return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}
// the muscles' relief (tools/human/definition.py, ADR-0044): the atlas's fourth tile, over the whole body's UV. rg the
// height's slope (m a UV), b the height about the body's form, a the veins' height
uniform vec4 uDef;
uniform vec2 uDefTile;
uniform vec3 uDefK;
uniform vec4 uDefNip;
vec4 chmDefAt(vec2 uv) { return texture2D(uWrAt, uv * 0.5 + uDefTile) * 2.007874 - 1.007874; }
// how much of it a UV shows: all of it, but for a woman's breasts
float chmDefK(vec2 uv) {
	float d = min(distance(uv, uDefNip.xy), distance(uv, uDefNip.zw));
	return uDef.x * (1.0 - uDef.z * (1.0 - smoothstep(0.034, 0.06, d)));
}
vec3 chmDefine(vec3 p, vec3 n, float faceDir) {
	if (uDef.x <= 0.0) return n;
	vec2 dx = dFdx(vChmUv), dy = dFdy(vChmUv);
	vec4 t = chmDefAt(vChmUv);
	vec2 g = t.rg * uDefK.x * chmDefK(vChmUv);
	vec2 dh = vec2(dot(g, dx), dot(g, dy));
	if (uDef.y > 0.0) dh += uDef.y * uDefK.z * (vec2(chmDefAt(vChmUv + dx).a, chmDefAt(vChmUv + dy).a) - t.a);
	vec3 sx = dFdx(p), sy = dFdy(p);
	vec3 r1 = cross(sy, n), r2 = cross(n, sx);
	float det = dot(sx, r1) * faceDir;
	if (abs(det) < 1e-20) return n;
	return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}
// the skin's colour over it: a groove between two muscles a little darker (the light it hides), a vein a little cooler
vec3 chmDefTint(vec3 a, vec2 uv) {
	if (uDef.x <= 0.0) return a;
	vec4 t = chmDefAt(uv);
	// (a shallow groove counts nearly as much as a deep one: the abdomen's are a third of the spine's depth)
	a *= 1.0 - uDef.w * chmDefK(uv) * (1.0 - exp(-2.5 * max(-t.b, 0.0)));
	return mix(a, a * vec3(0.8, 0.92, 1.0), 0.45 * uDef.y * clamp(t.a, 0.0, 1.0));
}
`;

const WRINKLE_LINE = '\tnormal = chmDefine(-vViewPosition, normal, faceDirection);\n\tnormal = chmWrinkle(-vViewPosition, normal, faceDirection);';

/** how much of the light a muscle's groove hides at its deepest (0..1 of the skin's colour); the relief's slope over the
 *  sculpt's own, for the broad form of its muscles the mesh does not have (both set by eye beside it, ADR-0044) */
const DEF_GROOVE = 0.42, DEF_SLOPE = 1.8;

/** wrinkles.json (tools/human/wrinkles.py) */
interface WrinkleJson {
  uvRect: [number, number, number, number];
  depthM: number;
  /** the three maps as the tiles of one texture: each tile's corner in its UV (a quarter of it each) */
  atlas?: { file: string; tiles: Record<'a' | 'b' | 'c', [number, number]> };
  /** the muscles' relief (tools/human/definition.py): the fourth tile, and what its channels are worth (absent in an
   *  older pack: none is drawn) */
  definition?: { tile: [number, number]; slopeRange: number; grooveM: number; veinM: number; nippleUv: [[number, number], [number, number]] };
  /** a region's share of the lines at rest (a boolean in an older pack: 1 or 0) */
  regions: { id: string; map: 'a' | 'b' | 'c'; channel: number; from: Record<string, number>; rest: number | boolean }[];
  age: [number, number][];
  /** the lines at rest by age, on the DNA's skin.wrinkles scale */
  rest: [number, number][];
  /** a region's weight at skin.wrinkles 1 (a share of 1); absent in an older pack, whose `rest` was the weight */
  restMax?: number;
}
/** a piecewise-linear table's value at x */
function table(t: [number, number][], x: number): number {
  if (!t.length) return 1;
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (x - t[i - 1][0])) / (t[i][0] - t[i - 1][0]);
  return t[t.length - 1][1];
}

/** an eyeball's turn: yaw (degrees) toward +x, then pitch (degrees) up (wasm/accra-human/src/expr.rs eye_matrix) */
export function eyeMatrix(yaw: number, pitch: number, m = new THREE.Matrix3()): THREE.Matrix3 {
  const sy = Math.sin((yaw * Math.PI) / 180), cy = Math.cos((yaw * Math.PI) / 180);
  const sp = Math.sin((pitch * Math.PI) / 180), cp = Math.cos((pitch * Math.PI) / 180);
  return m.set(cy, -sy * sp, sy * cp, 0, cp, sp, -sy, -cy * sp, cy * cp);
}
/** a 1×1 mid-grey: a flat height, until the wrinkles' maps come */
/** the pack's wrinkles (the 2048 atlas and its table), loaded once a page and shared by every person of the pack
 *  (each made its own before: 21 MB of GPU memory a person, the same for all) */
const WRINKLE_PACKS = new Map<string, Promise<{ j: WrinkleJson; t: THREE.Texture } | null>>();
function wrinklePack(at: URL): Promise<{ j: WrinkleJson; t: THREE.Texture } | null> {
  let p = WRINKLE_PACKS.get(at.href);
  if (!p) {
    p = (async () => {
      const r = await fetch(new URL('wrinkles.json', at));
      if (!r.ok) return null;
      const j = (await r.json()) as WrinkleJson;
      // (an older pack's separate maps: not read, the skin stays smooth until the tool is run again)
      if (!j.atlas) { console.warn('wrinkles: an older wrinkles.json (no atlas): run tools/human/wrinkles.py'); return null; }
      // (alpha is data: decoded unpremultiplied, flipped so row 0 is v = 1 as the tool writes it)
      const blob = await (await fetch(new URL(j.atlas.file, at))).blob();
      const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
      Object.assign(t, { flipY: false, colorSpace: THREE.NoColorSpace, anisotropy: 4, needsUpdate: true });
      return { j, t: shared(t) };
    })();
    WRINKLE_PACKS.set(at.href, p);
    p.catch(() => WRINKLE_PACKS.delete(at.href));
  }
  return p;
}
/** the face's parts' maps (eyes, teeth, tongue, lashes) by URL, loaded once a page and shared by every person; each
 *  figure told when one it waits for is in */
const PART_MAPS = new Map<string, { map: THREE.Texture; waiting: (() => void)[] | null }>();
function partMap(url: string, loaded: () => void): THREE.Texture {
  let e = PART_MAPS.get(url);
  if (!e) {
    const n: { map: THREE.Texture | null; waiting: (() => void)[] | null } = { map: null, waiting: [] };
    const map = new THREE.TextureLoader().load(url, () => { const w = n.waiting; n.waiting = null; w?.forEach((f) => f()); });
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    n.map = shared(map);
    e = n as { map: THREE.Texture; waiting: (() => void)[] | null };
    PART_MAPS.set(url, e);
  }
  if (e.waiting) e.waiting.push(loaded);
  return e.map;
}

function grey(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}
const CLAY = 0xb9b2a8;

const _eyeM = new THREE.Vector3();
/** an eyeball's vertices as drawn (`p` plus the drag's slopes by their amounts): their centroid into `m`, and their mean
 *  distance from it */
function eyeSpread(v: Uint32Array, p: Float32Array, su: Float32Array | null, sd: Float32Array | null, up: number, down: number, m: THREE.Vector3): number {
  const n = Math.max(1, v.length);
  let x = 0, y = 0, z = 0;
  for (let pass = 0; pass < 2; pass++) {
    let r = 0;
    for (let j = 0; j < v.length; j++) {
      const o = v[j] * 3;
      let px = p[o], py = p[o + 1], pz = p[o + 2];
      if (su) { px += su[o] * up; py += su[o + 1] * up; pz += su[o + 2] * up; }
      if (sd) { px += sd[o] * down; py += sd[o + 1] * down; pz += sd[o + 2] * down; }
      if (pass === 0) { x += px; y += py; z += pz; } else r += Math.hypot(px - m.x, py - m.y, pz - m.z);
    }
    if (pass === 0) m.set(x / n, y / n, z / n); else return r / n;
  }
  return 0;
}

// ---- the figure's own loops in Rust (Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become
// rust/wasm"): accra-figure's misc.rs and normals.rs (figureWasm.ts), the same answer to the bit, once the kernel is in;
// each one's TypeScript (`...Ts`) before that and under `?figure=ts`, and where the bench found the TypeScript faster
// (its copies across cost more than the loop: said at each)

/** the pants' surface off the skin a pants' triangle (liftPants), each pose: in Rust (misc.rs lift_pants), 0.065 ->
 *  0.060 ms in Chrome (in Node a split, 0.17 against 0.20 and 0.066 against 0.058) */
export function liftPants(t: Uint32Array, ix: Uint32Array, L: Float32Array, p: Float32Array, n: Float32Array): Float32Array {
  const rs = figureRs();
  return rs ? rs.lift_pants(t, ix, L, p, n) : liftPantsTs(t, ix, L, p, n);
}
export function liftPantsTs(t: Uint32Array, ix: Uint32Array, L: Float32Array, p: Float32Array, n: Float32Array): Float32Array {
  return Float32Array.from(t, (k) => {
    let most = 0;
    for (let a = 0; a < 3; a++) { const v = 3 * ix[3 * k + a]; most = Math.max(most, (L[v] - p[v]) * n[v] + (L[v + 1] - p[v + 1]) * n[v + 1] + (L[v + 2] - p[v + 2]) * n[v + 2]); }
    return most;
  });
}
/** the layer's index as made (`full`) into `a`, each triangle the outfit hides all round (`hid`) collapsed. Kept in
 *  TypeScript: misc.rs hide_layer measured 0.030 ms against 0.009 in Node, 0.015 against 0.010 in Chrome (three arrays
 *  across for a loop of 4,000) */
export function hideLayerTs(a: Uint32Array, full: Uint32Array, hid: Uint8Array | null): void {
  a.set(full);
  if (hid) for (let i = 0; i < a.length; i += 3) if (hid[a[i]] && hid[a[i + 1]] && hid[a[i + 2]]) a[i + 1] = a[i + 2] = a[i];
}
/** the body hair's cover field (coverBodyHair): the layer's (or 0s, `len` of them) with every base vertex whose every
 *  render vertex the outfit hides set to 1 */
export function coverFieldTs(hid: Uint8Array, src: Uint32Array, layer: Float32Array | null, len: number): Float32Array {
  const out = layer ? layer.slice() : new Float32Array(len);
  // (a base vertex is covered if every render vertex of it is: the seams' copies all)
  const open = new Uint8Array(out.length);
  for (let v = 0; v < Math.min(hid.length, src.length); v++) if (!hid[v]) open[src[v]] = 1;
  for (let b = 0; b < out.length; b++) if (!open[b]) out[b] = 1;
  return out;
}
export function coverField(hid: Uint8Array, src: Uint32Array, layer: Float32Array | null, len: number): Float32Array {
  const rs = figureRs();
  return rs ? rs.cover_body_hair(hid, src, layer ?? undefined, len) : coverFieldTs(hid, src, layer, len);
}
/** the body's height, neck, a hand and the feet's spread, for the framings (measure), once a bake: in Rust (misc.rs
 *  measure), a tie in Chrome (0.120 ms both ways; in Node 0.25 against 0.27, then 0.113 both) */
export interface FigureBounds { height: number; neckY: number; hand: THREE.Vector3; feetW: number }
export function measure(p: Float32Array): FigureBounds {
  const rs = figureRs();
  if (!rs) return measureTs(p);
  const m = rs.measure(p);
  return { height: m[0], neckY: m[1], hand: new THREE.Vector3(m[2], m[3], m[4]), feetW: m[5] };
}
export function measureTs(p: Float32Array): FigureBounds {
  let top = 0;
  for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
  const H = Math.max(top, 0.3);
  // the neck: the narrowest slice below the head's widest (the narrowest anywhere near the top took a baby's crown)
  const bins = 60, lo = 0.55 * H, hi = 0.99 * H, width = new Float32Array(bins);
  let hx = 0, handN = 0;
  const hand = new THREE.Vector3();
  let maxX = 0;
  for (let i = 0; i < p.length; i += 3) maxX = Math.max(maxX, p[i]);
  let feet = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (y > lo && y < hi && Math.abs(x) < 0.12 * H) {
      const b = Math.min(bins - 1, Math.floor(((y - lo) / (hi - lo)) * bins));
      width[b] = Math.max(width[b], Math.abs(x));
    }
    if (x > maxX - 0.09 * H) { hand.x += x; hand.y += y; hand.z += z; handN++; }
    if (y < 0.06 * H) feet = Math.max(feet, Math.abs(x));
    hx = Math.max(hx, x);
  }
  // (down from the crown: the head's widest, then the narrowest before the shoulders, 1.3 times the head's width)
  let head = bins - 1, b = bins - 1;
  for (; b >= 0; b--) { if (width[b] >= width[head]) head = b; else if (width[b] < 0.9 * width[head]) break; }
  let best = head;
  for (b = head; b >= 0; b--) { if (width[b] > 1.3 * width[head]) break; if (width[b] > 0 && width[b] < width[best]) best = b; }
  return { height: H, neckY: lo + ((best + 0.5) / bins) * (hi - lo), hand: handN ? hand.divideScalar(handN) : new THREE.Vector3(hx, 0.5 * H, 0), feetW: 2 * feet };
}
/** the far level's own normals over the positions (area-weighted over its triangles, as levels.rs own_normals) */
export function farNormalsTs(p: Float32Array, ix: Uint32Array, n: Float32Array): void {
  n.fill(0);
  for (let t = 0; t < ix.length; t += 3) {
    const i = 3 * ix[t], j = 3 * ix[t + 1], k = 3 * ix[t + 2];
    const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const c of [i, j, k]) { n[c] += nx; n[c + 1] += ny; n[c + 2] += nz; }
  }
  for (let c = 0; c < n.length; c += 3) { const l = Math.hypot(n[c], n[c + 1], n[c + 2]); if (l > 0) { n[c] /= l; n[c + 1] /= l; n[c + 2] /= l; } }
}
/** the far level's kernels, one a level's triangles (made once: the far level's index is its own a person) */
const farNormalsOf = new WeakMap<Uint32Array, FarNormalsRs>();
export function farNormalsIn(p: Float32Array, ix: Uint32Array, n: Float32Array): void {
  if (!figureRs()) { farNormalsTs(p, ix, n); return; }
  let k = farNormalsOf.get(ix);
  if (!k || k.vertices !== p.length / 3) farNormalsOf.set(ix, (k = new FarNormalsRs(ix, p.length / 3)));
  k.make(p, n);
}
/** the identity frame a vertex (1, 0, 0, 1: aSkTile's before a bake) */
export function tileIdentityTs(vertices: number): Float32Array {
  return new Float32Array(4 * vertices).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 1 : 0));
}
export function tileIdentity(vertices: number): Float32Array {
  const rs = figureRs();
  return rs ? rs.tile_identity(vertices) : tileIdentityTs(vertices);
}
/** a 1 at each render vertex an index reaches (n of them). Kept in TypeScript: misc.rs marks measured 0.016 ms against
 *  0.010 in Node, 0.010 against 0.005 in Chrome */
export function marksTs(ix: ArrayLike<number>, n: number): Uint8Array {
  const m = new Uint8Array(n);
  for (let i = 0; i < ix.length; i++) m[ix[i]] = 1;
  return m;
}
/** each render vertex's region (the contract's labels of its base vertex; 255 none: clothBody) */
export function clothPartsTs(src: Uint32Array, L: Uint8Array, n: number): Uint8Array {
  const part = new Uint8Array(n).fill(255);
  for (let v = 0; v < Math.min(n, src.length); v++) { const b = src[v]; if (b < L.length) part[v] = L[b]; }
  return part;
}
export function clothParts(src: Uint32Array, L: Uint8Array, n: number): Uint8Array {
  const rs = figureRs();
  return rs ? rs.cloth_parts(src, L, n) : clothPartsTs(src, L, n);
}
/** an index's vertices, each once, in the order first met (a Set's) */
export const uniqueInOrderTs = (ix: Uint32Array) => new Uint32Array(new Set(ix));
export function uniqueInOrder(ix: Uint32Array, n: number): Uint32Array {
  const rs = figureRs();
  return rs ? rs.unique_in_order(ix, n) : uniqueInOrderTs(ix);
}
/** whether every float is 0, and whether two arrays are the same (the channel bank's) */
export const allZeroTs = (a: Float32Array) => a.every((x) => x === 0);
export const allZero = (a: Float32Array) => { const rs = figureRs(); return rs ? rs.all_zero(a) : allZeroTs(a); };
export const sameArrayTs = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
/** two arrays of a kind the same (`===` element for element) */
export function sameArray(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  const rs = figureRs();
  if (!rs || a.length !== b.length) return sameArrayTs(a, b);
  if (a instanceof Float32Array && b instanceof Float32Array) return rs.same_f32(a, b);
  if (a instanceof Uint32Array && b instanceof Uint32Array) return rs.same_u32(a, b);
  return sameArrayTs(a, b);
}

/** the editor's loops (Adam's window: a hover, a click, a pick), in Rust (accra-figure editor.rs) where that measured
 *  faster: pickBody's search 0.89 -> 0.48 ms, the hidden index 0.082 -> 0.050, the rig's weights 0.53 -> 0.15. The
 *  TypeScript twins (the same to the bit) run before the crate is in and under `?figure=ts`; nearestRest's loop (0.038
 *  against 0.044, the rest copied in for one pass) and eyesMiddle's (0.021 against 0.022) stay in TypeScript.
 *  pickBody's search: the first index of the body's triangle (of its first `tris` indices) the ray meets nearest its
 *  origin, or -1; `section` skips a triangle wholly at x > 0 */
export function pickTriTs(pos: Float32Array, idx: ArrayLike<number>, tris: number, section: boolean, ray: THREE.Ray): number {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  let best = Infinity, bestTri = -1;
  const at = (v: THREE.Vector3, i: number) => v.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  for (let t = 0; t < tris; t += 3) {
    at(a, idx[t]); at(b, idx[t + 1]); at(c, idx[t + 2]);
    if (section && a.x > 0 && b.x > 0 && c.x > 0) continue;
    const p = ray.intersectTriangle(a, b, c, true, hit);
    if (p) { const d = p.distanceToSquared(ray.origin); if (d < best) { best = d; bestTri = t; } }
  }
  return bestTri;
}
export function pickTri(pos: Float32Array, idx: ArrayLike<number>, tris: number, section: boolean, ray: THREE.Ray): number {
  const rs = figureRs();
  if (!rs || !(idx instanceof Uint32Array)) return pickTriTs(pos, idx, tris, section, ray);
  const o = ray.origin, d = ray.direction;
  return rs.pick_body(pos, idx.subarray(0, tris), tris, section, o.x, o.y, o.z, d.x, d.y, d.z);
}
/** nearestRest's loop: the vertex of the first `n` nearest `p` (-1: none) */
export function nearestTs(pos: ArrayLike<number>, n: number, p: readonly number[]): number {
  let best = -1, bd = Infinity;
  for (let v = 0; v < n; v++) { const x = pos[3 * v] - p[0], y = pos[3 * v + 1] - p[1], z = pos[3 * v + 2] - p[2], q = x * x + y * y + z * z; if (q < bd) { bd = q; best = v; } }
  return best;
}
/** garmentHiddenIndex's loop: the corners of each triangle whose bit is set, of the first `tris` */
export function hiddenIndex(m: Uint32Array, f: Uint32Array, tris: number): Uint32Array {
  const rs = figureRs();
  return rs ? rs.hidden_index(m, f, Math.ceil(tris)) : hiddenIndexTs(m, f, tris);
}
export function hiddenIndexTs(m: Uint32Array, f: Uint32Array, tris: number): Uint32Array {
  const out: number[] = [];
  for (let t = 0, n = Math.min(tris, m.length * 32); t < n; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) out.push(f[3 * t], f[3 * t + 1], f[3 * t + 2]);
  return Uint32Array.from(out);
}
/** setRigWeights's loop: the first four of each vertex's `k` influences (the street skin has four) */
export function rigWeights(index: Uint8Array, weight: Float32Array, n: number, k: number): { si: Float32Array; sw: Float32Array } {
  const rs = figureRs();
  if (!rs) return rigWeightsTs(index, weight, n, k);
  const o = rs.rig_weights(index, weight, n, k);
  return { si: o.subarray(0, 4 * n), sw: o.subarray(4 * n) };
}
export function rigWeightsTs(index: Uint8Array, weight: Float32Array, n: number, k: number): { si: Float32Array; sw: Float32Array } {
  const si = new Float32Array(4 * n), sw = new Float32Array(4 * n);
  for (let v = 0; v < n; v++) for (let j = 0; j < Math.min(4, k); j++) { si[4 * v + j] = index[k * v + j]; sw[4 * v + j] = weight[k * v + j]; }
  return { si, sw };
}
/** eyesMiddle's loop: the mean of the corners of a group's indices */
export function groupMiddleTs(P: Float32Array, idx: ArrayLike<number>, start: number, count: number): THREE.Vector3 {
  const c = new THREE.Vector3();
  for (let i = start; i < start + count; i++) { c.x += P[3 * idx[i]]; c.y += P[3 * idx[i] + 1]; c.z += P[3 * idx[i] + 2]; }
  return c.divideScalar(Math.max(1, count));
}

let figureCount = 0;
/** a carry's eyeballs' vertices by their flags (1 the left, 2 the right), or null without both */
export function eyeListsTs(flags: ArrayLike<number>): [Uint32Array, Uint32Array] | null {
  const n = [0, 0];
  for (let i = 0; i < flags.length; i++) if (flags[i] === 1 || flags[i] === 2) n[flags[i] - 1]++;
  if (!n[0] || !n[1]) return null;
  const v: [Uint32Array, Uint32Array] = [new Uint32Array(n[0]), new Uint32Array(n[1])], k = [0, 0];
  for (let i = 0; i < flags.length; i++) if (flags[i] === 1 || flags[i] === 2) v[flags[i] - 1][k[flags[i] - 1]++] = i;
  return v;
}
export function eyeLists(flags: ArrayLike<number>): [Uint32Array, Uint32Array] | null {
  const rs = figureRs();
  if (!rs || !(flags instanceof Uint8Array)) return eyeListsTs(flags);
  const v: [Uint32Array, Uint32Array] = [rs.flagged(flags, 1), rs.flagged(flags, 2)];
  return v[0].length && v[1].length ? v : null;
}
/** eyeSpread at rest with no slopes (a carry's: eyeCarry), in Rust. With the drag's slopes (trackEyes) it stays in
 *  TypeScript: misc.rs eye_spread measured 0.047 ms against 0.041 there, the two slopes' arrays copied in */
function eyeSpreadAt(v: Uint32Array, p: Float32Array, m: THREE.Vector3): number {
  const rs = figureRs();
  if (!rs) return eyeSpread(v, p, null, null, 0, 0, m);
  const r = rs.eye_spread(v, p, undefined, undefined, 0, 0);
  m.set(r[1], r[2], r[3]);
  return r[0];
}
export { eyeSpread as eyeSpreadTs };

export class HumanFigure {
  /** the person's meshes (the body, the base layer, the wireframe, the garments, the hair): put it in a scene */
  readonly root = new THREE.Group();
  /** the window's floor and lights follow the body (HumanStage overrides these; a figure on its own has none) */
  protected placeFloor(): void {}
  protected placeLights(): void {}
  /** a new topology: what the window drew over the old body goes (HumanStage's Blend highlight) */
  protected newTopology(): void {}
  /** body triangles drawn tinted over the skin (the Blend hover, the Wardrobe's hidden overlay): the window's, so
   *  nothing on a figure of its own (HumanStage draws them) */
  setHighlight(_index: Uint32Array | null): void {}

  /** the live drag: uniforms shared by every material of the body */
  private readonly live = { uUp: { value: 0 }, uDown: { value: 0 } };
  /** the expressions: the carried lists, the shapes' weights, the eyeballs' centres and turns (shared likewise) */
  private readonly expr = {
    uExprTex: { value: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) as THREE.Texture },
    uExprW: { value: new Float32Array(EXPR_MAX) },
    uEyeC: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    /** each eyeball's size against the carry's (1 at a bake; a live drag's eyeball, larger or smaller: trackEyes) */
    uEyeK: { value: [1, 1] },
    uEyeR: { value: [new THREE.Matrix3(), new THREE.Matrix3()] },
    /** the seal's table: rows, cols, θ's and φ's steps (degrees); rows 0 until a carry brings one */
    uSealAt: { value: new THREE.Vector4(0, 0, 4, 10) },
    /** where the seal's table starts in the lists' texture (texels) */
    uSealBase: { value: 0 },
    /** posed: the head's map from the rest to the pose, and back (EXPR_GLSL chmExpr) */
    uPosed: { value: 0 },
    uPoseHead: { value: new THREE.Matrix4() },
    uPoseHeadInv: { value: new THREE.Matrix4() },
  };
  /** the eyeballs at the carry (trackEyes): each side's vertices, their centroid and mean spread, and the centre the
   *  carry gives */
  private eyeVerts: [Uint32Array, Uint32Array] | null = null;
  private readonly eyeRef = { m: [new THREE.Vector3(), new THREE.Vector3()], c: [new THREE.Vector3(), new THREE.Vector3()], r: [0, 0] };
  /** the hair's own pose uniforms (the rest of `expr` shared): the head's map where the hair was last fitted, which the
   *  hair group then carries to where the head is now (setPosed's follow) */
  private readonly hairPose = { uPosed: { value: 0 }, uPoseHead: { value: new THREE.Matrix4() }, uPoseHeadInv: { value: new THREE.Matrix4() } };
  /** the head's turn on the shoulders (neckYaw) in the pose drawn, and in the pose the hair was last fitted on: the hair
   *  that rests on the shoulders is turned back by the difference (his uTurn, hair/runtime.ts update) */
  private headYaw = 0;
  private hairYawFit = 0;
  /** the body's rest (the last bake's) under a pose, and the head's map at the hair's last fit */
  private restBase: { position: Float32Array; normal: Float32Array } | null = null;
  /** the palette the body and its layer are skinned by on the GPU (gpuSkin): null, posed by the workers */
  private gpu: GpuPalette | null = null;
  /** the pose's street matrices for the skin's material (STREET_BONES_GLSL), as the palette has them */
  private readonly streetBones = { value: new Float32Array(STREET_BONES * 12) };
  /** the full palette's matrices for the skin's material (BONES_GLSL under ADAM_SKIN8: 3 × 4 by rows a slot), as the
   *  palette has them; sized at the first full skin */
  private readonly fullBones = { value: new Float32Array(0) };
  protected posedNow = false;
  private looks: Topology['expressions']['looks'] = [];
  /** the wrinkles: the maps, each region's channel weight, the slope's depth; the regions' shapes (by index), the
   *  character's age */
  private readonly wr = {
    uWrAt: { value: grey() as THREE.Texture }, uWrTile: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
    uWrWA: { value: new THREE.Vector4() }, uWrWB: { value: new THREE.Vector4() }, uWrWC: { value: new THREE.Vector4() },
    uWrRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uWrDepth: { value: 0 },
    // (the muscles' relief: its amount, the veins', a woman's, the grooves' darkness)
    uDef: { value: new THREE.Vector4(0, 0, 0, DEF_GROOVE) }, uDefTile: { value: new THREE.Vector2() }, uDefK: { value: new THREE.Vector3() }, uDefNip: { value: new THREE.Vector4() },
  };
  private defBody: Pick<HumanBody, 'age' | 'sex' | 'muscle' | 'definition'> | null = null;
  private wrinkles: (Omit<WrinkleJson, 'regions'> & { regions: (WrinkleJson['regions'][number] & { at: [number, number][] })[] }) | null = null;
  private shapeNames: string[] = [];
  private wrAge = 30;
  /** the DNA's skin.wrinkles (the lines at rest, 0..1), or null: the age's */
  private wrRest: number | null = null;
  /** the skin (src/human/skin.ts): its uniforms, skin.json once loaded, the character's skin and age, each render
   *  vertex's UV island */
  private readonly sk = skinUniforms();
  /** the eyes' and the mouth's (src/human/eyes.ts); the teeth's render vertices (their front sets the mouth's depth) */
  private readonly ey = eyesUniforms();
  private readonly mo = mouthUniforms();
  private teethVerts: Uint32Array = new Uint32Array(0);
  /** the pack's skin.json, once its files are in (the Skin panel's picker and sampler read the LUT through it) */
  skinJson: SkinJson | null = null;
  private skinOf: { s: SkinDna; age: number; lips?: HumanLips } | null = null;
  private islands: Int32Array | null = null;
  /** the wrinkles' weights now, by region (wrinkles.json's order), for tools */
  wrinkleWeights: number[] = [];
  /** the last carry's size (entries, the longest list) and when it came */
  exprInfo = { entries: 0, most: 0, scale: 1 };
  /** a crowd's person, drawn by one renderer and never read back: its tables' CPU copies let go once uploaded (the
   *  expressions' carry, 4.3 MB a person). Off for the editor's figures, which several renderers draw */
  dropUploaded = false;
  protected geo: THREE.BufferGeometry | null = null;
  private readonly body: THREE.Mesh;
  private readonly wire: THREE.Mesh;
  private readonly skinMat: THREE.MeshPhysicalMaterial;
  private readonly clayMat: THREE.MeshStandardMaterial;
  /** the Normals look: view-space normals as colours (three's normal material), the drag and expressions carried */
  private readonly normalMat: THREE.MeshNormalMaterial;
  private readonly wireMat: THREE.MeshBasicMaterial;
  /** the face's parts: one material per group after the body's, and the parts' ids and kinds in that order */
  private partMats: THREE.Material[] = [];
  private parts: { id: string; kind: string }[] = [];
  private shown: PartsShown = { lashes: 'lashes-01', teeth: true };
  /** the hair (src/human/hair, ADR-0012): his strands and cards on this body; the lash cards give way to his lashes */
  readonly hair: HumanHair;
  /** the air on the person, m/s in its own space, this frame (update): the hair's, and the live cloth's to step with */
  get air(): THREE.Vector3 { return this.hair.air; }
  private hairOn = false;
  /** the body's level (hair/lod.ts: the hair's handshake): the editor's own unless a level is previewed */
  private level: BodyLevel = 'editor';
  /** the street's levels (src/human/levels.ts, ADR-0014): each previewed on the body's own buffers by its own
   *  triangles (a level vertex is a render vertex), made when first shown; its skin's index under the base layer and
   *  the layer's triangles on it */
  private levels: LevelTopology[] = [];
  private levelGeos = new Map<BodyLevel, { geo: THREE.BufferGeometry; full: Uint32Array; skin: Uint32Array | null; layer: THREE.BufferGeometry | null; runs?: readonly Run[] | null }>();
  /** a pose sends only the runs of the level drawn (sendBody); false (the default, 8 Dec 2026): the whole arrays,
   *  every pose. Off because on ANGLE Metal a part of a buffer the GPU is still drawing from is sent by making a new
   *  buffer and copying the rest of the old one into it on the GPU, and the street bench's p99 was worse with the runs
   *  in 6 runs of 6 (worklog §8); kept for the A/B on other machines */
  levelRuns = false;
  /** what was arranged for each of the body's posed attributes: at its version, the runs sent (null: the whole) */
  private readonly sent = new WeakMap<THREE.BufferAttribute, { version: number; runs: readonly Run[] | null }>();
  /** the editor's own base-layer geometry (a level's layer shares its shaped positions) */
  private baseGeo: THREE.BufferGeometry | null = null;
  /** the far level's colour per vertex (no UVs: levels.ts farColours), from these tones */
  private readonly farMat: THREE.MeshStandardMaterial;
  private farOf: { skin: SkinDna; hair: HairColor | null } | null = null;
  /** the body's hair on show (body.ts: its own group) */
  private bodyHairOn = false;
  /** the camera within BODY_HAIR_ON of the body at the last frame drawn (its hair drawn) */
  private bodyHairClose = false;
  /** either hair is on, and so put on the body after every bake */
  private get hairFits(): boolean { return this.hairOn || this.bodyHairOn; }
  private hairLashes = false;
  private packUrl = '';
  private readonly hidden = new THREE.MeshBasicMaterial({ visible: false });
  private bodyTris = 0;
  /** the body's whole index (the skin's own has the triangles under the base layer emptied while it is on) */
  private fullIndex: Uint32Array | null = null;
  /** the built-in base layer (src/human/baseLayer.ts; PROMPT §2): on whenever the character is under 18, with no
   *  toggle; while it is wanted and not yet loaded the body is not drawn at all */
  private baseData: BaseLayerData | null = null;
  private baseWanted = false;
  /** the adults' pants (baseLayer.ts PANTS): the layer's shorts alone, worn by default and taken off in the Wardrobe
   *  (the driver's setPants); not drawn while the outfit hides all of them (pantsCovered). The minors' layer is over
   *  them whenever it is wanted */
  private pantsWanted = false;
  /** the field the layer was made with: the pants' (true) or the minors' vest and shorts */
  private builtPants = false;
  /** the pants' triangles that draw before any cut (the body's, by number): what the outfit must cover for them to go */
  private baseTris: Uint32Array | null = null;
  /** the outfit's garments as fitted (the driver's setPantsCover); whether they cover the pants all round; with shorts
   *  or trousers on, the pants' render vertices cut away where they would show below the legs (1), and that cut as
   *  the layer was made */
  private pantsCover: { positions: Float32Array; index: Uint32Array }[] | null = null;
  private pantsTrim = false;
  private pantsHidden = false;
  private pantsCut: Uint8Array | null = null;
  private builtCut: Uint8Array | null = null;
  /** each of the pants' triangles' (baseTris) surface off the skin, its corners' most (m), as last shaped uncut */
  private pantsLift: Float32Array | null = null;
  private baseSkin: Uint32Array | null = null;
  private baseShape: BaseLayerShape | null = null;
  /** this person's number for the page's layer shapes in Rust (figureWasm.ts shapeLayerRs) */
  private readonly shapeId = ++figureCount;
  private readonly baseU = baseLayerUniforms();
  private readonly baseMat: THREE.MeshPhysicalMaterial;
  private readonly baseDepth: THREE.MeshDepthMaterial;
  /** the base layer's mesh (its shadow switched by the person's level: ladder.ts SMALL_SHADOWS) */
  readonly baseMesh: THREE.Mesh;
  private baseLoad: Promise<void> | null = null;
  private readonly cut = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  protected _section = false;
  private depthMat: THREE.MeshDepthMaterial;
  private _look: Look = 'skin';
  protected bounds = { height: 1.75, neckY: 1.5, hand: new THREE.Vector3(0.6, 0.85, 0), feetW: 0.35 };
  /** when the drag's numbers last changed, and when a frame last drew them (slider to pixel) */
  protected setAt = 0;
  latencyMs: number[] = [];
  protected needsDraw = true;
  constructor() {
    this.skinMat = this.withLive(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.5, ior: 1.4, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd9c4),
      clearcoat: 0.1, clearcoatRoughness: 0.35,
    }), true, true);
    this.clayMat = this.withLive(new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.85, metalness: 0 }), true);
    this.normalMat = this.withLive(new THREE.MeshNormalMaterial());
    this.farMat = this.withLive(new THREE.MeshStandardMaterial({ ...FAR_LOOK }));
    this.wireMat = this.withLive(new THREE.MeshBasicMaterial({ color: 0x3a3631, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false }));
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), this.skinMat);
    // (its shadow on the floor and on itself; the shadow pass moves with a drag as the picture does)
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.depthMat = this.withLive(new THREE.MeshDepthMaterial());
    this.body.customDepthMaterial = this.depthMat;
    // (the face's parts cast none (Kobina, 28 Nov 2026: "some things render when they shouldn't (... shadows ...)"):
    // the lash cards' depth was their whole card, a dark band on the cheek, and the eyes and the teeth are inside
    // the head. The shadow pass draws a group at a time; a part's is drawn as nothing)
    let held = 0;
    // (three's typings name the group an Object3D Group: it is the geometry's draw group)
    type DrawGroup = { start: number; count: number; materialIndex?: number };
    this.body.onBeforeShadow = (_r, _o, _c, _sc, _g, _dm, g) => { const group = g as unknown as DrawGroup | null; if (group && (group.materialIndex ?? 0) > 0) { held = group.count; group.count = 0; } };
    this.body.onAfterShadow = (_r, _o, _c, _sc, _g, _dm, g) => { const group = g as unknown as DrawGroup | null; if (group && (group.materialIndex ?? 0) > 0) group.count = held; };
    this.body.frustumCulled = false;
    // (hidden until its first bake: see setTopology)
    this.body.visible = false;
    this.baseMat = this.layered(baseLayerMaterial(), false);
    this.baseDepth = this.layered(new THREE.MeshDepthMaterial(), true);
    this.baseMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.baseMat);
    this.baseMesh.customDepthMaterial = this.baseDepth;
    this.baseMesh.castShadow = true;
    this.baseMesh.receiveShadow = true;
    this.baseMesh.frustumCulled = false;
    this.baseMesh.visible = false;
    this.baseMesh.name = 'base-layer';
    this.wire = new THREE.Mesh(this.body.geometry, this.wireMat);
    this.wire.frustumCulled = false;
    this.wire.visible = false;
    this.wire.renderOrder = 1;
    this.root.add(this.body, this.baseMesh, this.wire, this.garments);
    this.hair = new HumanHair({ ...this.expr, ...this.hairPose }, EXPR_GLSL, () => this.geo, this.live, (name, data) => this.setChannel(name, data));
    this.hair.group.visible = false;
    this.hair.onChange = () => {
      const lashes = this.hairOn && !this._hairHidden && this.hair.hasLashes;
      if (lashes !== this.hairLashes) { this.hairLashes = lashes; this.applyMaterials(); }
      this.needsDraw = true;
    };
    this.hair.bodyGroup.visible = false;
    this.root.add(this.hair.group, this.hair.bodyGroup);
  }

  // ---- the floor under the shoes (Kobina, 28 Nov 2026: "the circular platform the character stands on is below the
  //      feet but not below the sole of shoes. lower it more so it no longer cut off shoes"). The body's soles are at
  //      0; at rest the shoes are fitted round the feet, so their soles reach below it, by the sole's thickness (12 mm
  //      to a heel's 30). Posed, the heel stance (wardrobe/runtime/heel.ts) lifts the hips so the shoes stand on 0.
  /** the outfit's lowest point at rest (m; null: nothing worn) */
  protected outfitLow: number | null = null;
  /** the outfit's lowest point at rest (the Wardrobe's view, at each fit) */
  setOutfitLow(y: number | null): void {
    this.outfitLow = y;
    this.placeFloor();
  }
  // ---- the wet (src/human/wet.ts; Kobina, 28 Nov 2026: "sweating, body and clothes wetness for when a character gets
  //      wet from emerging from water of rain drenched"): the skin's levels and the cloth's (the base layer's and the
  //      garments', the Wardrobe's view shares them), the body's orders as a vertex texture made from the rest when it
  //      is first wet and again at each bake while it is, and the hair's share. The sim dries it at `wetDrying` times
  //      real time (0: held as set)
  readonly wetSkin = wetUniform();
  readonly wetCloth = wetUniform();
  private readonly wetTex: { value: THREE.DataTexture | null } = { value: null };
  readonly wetSim = new WetSim();
  wetDrying = 0;
  private wetOrder: Float32Array | null = null;
  private wetStale = true;
  /** the body's orders' number (a garment's are made again when it changes) */
  wetStamp = 0;
  /** told when the body's orders are made again (the Wardrobe's view makes its garments') */
  onWetBody: (() => void) | null = null;
  /** told when the sim changed the levels (the wet control's readout) */
  onWetStep: (() => void) | null = null;
  /** each surface's levels at once (the wet control's presets and amounts): the sim from there */
  setWet(l: Record<WetSurface, WetLevels>): void {
    this.wetSim.set(l);
    this.applyWet();
  }
  /** the body's height at rest (m) */
  get bodyHeight(): number { return this.bounds.height; }
  get wet(): boolean { return isWet(this.wetSim.skin) || isWet(this.wetSim.cloth) || isWet(this.wetSim.hair); }
  private applyWet(): void {
    const s = this.wetSim;
    let ch = setWetUniform(this.wetSkin, s.skin);
    ch = setWetUniform(this.wetCloth, s.cloth) || ch;
    if (isWet(s.skin) || isWet(s.cloth)) this.wetBuild();
    this.hair.setWet(s.hairShare(this.bounds.height));
    if (ch) this.needsDraw = true;
  }
  /** the body's orders from its rest (once a bake, while wet) */
  private wetBuild(): void {
    const r = this.restBase;
    if (!this.wetStale || !r) return;
    const d = this.baseData, count = d ? Math.min(d.src.length, r.position.length / 3) : r.position.length / 3;
    this.wetOrder = bodyWetOrders({ pos: r.position, nrm: r.normal, count, src: d?.src ?? null, contract: d?.contract ?? null, height: this.bounds.height });
    // (dirty, the dirt's texel a vertex after the wet's two)
    const n = r.position.length / 3;
    this.wetTex.value = bodyWetTexture(this.wetOrder, r.position, this.wetTex.value, this.dirtOrder ? n : 0);
    this.wetStale = false;
    this.wetStamp++;
    this.onWetBody?.();
  }
  /** the body's rest and orders for a garment's (null: not wet yet, or no bake) */
  wetBody(): { pos: Float32Array; nrm: Float32Array; order: Float32Array; count: number; height: number; stamp: number } | null {
    const r = this.restBase, o = this.wetOrder;
    if (!r || !o || this.wetStale) return null;
    const d = this.baseData;
    return { pos: r.position, nrm: r.normal, order: o, count: d ? Math.min(d.src.length, r.position.length / 3) : r.position.length / 3, height: this.bounds.height, stamp: this.wetStamp };
  }

  // ---- the dirt and the stains (src/human/dirt.ts, ADR-0045; Kobina, 2 Dec 2026: "let's make clothing and body dirt
  //      and stains"): the skin's and the cloth's levels and the stains' looks as uniforms, the body's orders and the
  //      stains' fields a texel a vertex in the wet's texture (made when it is first dirty, and again at each bake
  //      while it is), the Wardrobe's view the garments' own. The sim goes at `dirtPace` times real time (0: held)
  readonly dirtPrograms = new DirtPrograms();
  readonly dirtSkin = dirtUniforms();
  readonly dirtCloth = dirtUniforms();
  private readonly dirtAt = { value: 0 };
  readonly dirtSim = new DirtSim();
  dirtPace = 0;
  private dirtOrder: Float32Array | null = null;
  private dirtStale = true;
  private dirtField: Uint8Array | null = null;
  private dirtFieldStamp = -1;
  /** a preset's stains not placed yet (the body's contract not in, or another body) */
  private dirtPlaces: readonly StainPlace[] = [];
  private dirtMine: Stain[] = [];
  private dirtWashed = 0;
  /** the body's orders' number (a garment's are made again when it changes) */
  dirtStamp = 0;
  /** told when the body's orders or the stains change (the Wardrobe's view makes its garments') */
  onDirtBody: (() => void) | null = null;
  /** told when the sim changed (the dirt control's readout) */
  onDirtStep: (() => void) | null = null;
  get dirty(): boolean { return this.dirtSim.dirty; }
  /** the levels, the preset's stains (by place: put on each body as it comes), those put on by hand, and how much of it
   *  all was washed off */
  setDirt(l: Partial<Record<DirtSurface, Partial<DirtLevels>>>, places: readonly StainPlace[], mine: Stain[], washed = 0): void {
    this.dirtSim.set(l);
    this.dirtSim.wash(washed);
    this.dirtWashed = washed;
    this.dirtPlaces = places;
    this.dirtMine = mine;
    this.putStains();
    this.applyDirt();
  }
  /** the stains on this body: the preset's placed, the hand's carried with the vertex each was put by */
  private putStains(): void {
    const r = this.restBase, d = this.baseData;
    if (!r) return;
    const p = r.position, N = r.normal;
    const placed = this.dirtPlaces.length && d ? placeStains(this.dirtPlaces, { pos: p, nrm: N, count: Math.min(d.src.length, p.length / 3), src: d.src, contract: d.contract, height: this.bounds.height }) : [];
    const mine = this.dirtMine.map((s) => (s.by ? { ...s, at: [p[3 * s.by.v] + s.by.d[0], p[3 * s.by.v + 1] + s.by.d[1], p[3 * s.by.v + 2] + s.by.d[2]] as [number, number, number] } : s));
    this.dirtSim.setStains(washStains([...placed, ...mine], this.dirtWashed));
  }
  /** the levels, the looks and the fields as the sim has them now */
  applyDirt(): void {
    const s = this.dirtSim;
    setDirtUniforms(this.dirtSkin, s, 'skin');
    setDirtUniforms(this.dirtCloth, s, 'cloth');
    this.dirtPrograms.turn(s.dirty);
    if (s.dirty) this.dirtBuild();
    this.hair.setDirt(Math.min(0.7, 0.5 * s.hair.dust + 0.6 * s.hair.mud + 0.35 * s.hair.sand + 0.2 * s.hair.grime), s.soil.rgb);
    this.needsDraw = true;
  }
  /** the body's orders from its rest (once a bake, while dirty) and the stains' fields (when they changed) */
  private dirtBuild(): void {
    const r = this.restBase;
    if (!r) return;
    const n = r.position.length / 3, d = this.baseData, count = d ? Math.min(d.src.length, n) : n;
    let tell = false;
    if (this.dirtStale || !this.dirtOrder) {
      this.dirtOrder = bodyDirtOrders({ pos: r.position, nrm: r.normal, count, src: d?.src ?? null, contract: d?.contract ?? null, height: this.bounds.height,
        index: this.fullIndex ?? this.geo!.index!.array, tris: Math.floor(this.bodyTris / 3) });
      this.dirtStale = false;
      this.dirtFieldStamp = -1;
      this.dirtStamp++;
      tell = true;
    }
    const was = this.wetTex.value;
    if (this.wetStale || !was || (was.image.data as Float32Array).length < 12 * n) { this.wetStale = true; this.wetBuild(); this.dirtFieldStamp = -1; }
    if (this.dirtFieldStamp !== this.dirtSim.stamp) {
      if (this.dirtField?.length !== 4 * n) this.dirtField = new Uint8Array(4 * n);
      stainField(this.dirtSim.stains, r.position, r.normal, n, 'skin', this.dirtField!);
      const t = this.wetTex.value!;
      packDirt(this.dirtOrder, this.dirtField!, n, t.image.data as Float32Array, 8 * n);
      t.needsUpdate = true;
      this.dirtAt.value = 2 * n;
      this.dirtFieldStamp = this.dirtSim.stamp;
      tell = true;
    }
    if (tell) this.onDirtBody?.();
  }
  /** the placed shoes' (shoes.ts: rigid models, not fitted garments) as they come, at a drawn frame while dirty */
  private readonly dirtMats = new WeakSet<THREE.Material>();
  private dirtPlaced(): void {
    this.garments.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m.geometry.attributes.aDirt || !m.geometry.index) return;
      const e = m.skeleton.bones[0]?.matrix.elements, scale = e ? Math.hypot(e[0], e[1], e[2]) : 1;
      placedDirt(m.geometry, scale, m.name.endsWith('R') ? 3 : 0);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (this.dirtMats.has(mat)) continue;
        this.dirtMats.add(mat);
        const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
        mat.onBeforeCompile = (sh, r) => { before.call(mat, sh, r); patchPlacedDirt(sh, this.dirtCloth); };
        mat.customProgramCacheKey = () => `${key}-dirt1`;
        this.dirtPrograms.add(mat);
        mat.needsUpdate = true;
      }
    });
  }
  /** the body's rest and dirt orders for a garment's (null: clean yet, or no bake) */
  dirtBody(): { pos: Float32Array; nrm: Float32Array; order: Float32Array; count: number; height: number; stamp: number } | null {
    const r = this.restBase, o = this.dirtOrder;
    if (!r || !o || this.dirtStale || !this.dirty) return null;
    const d = this.baseData;
    return { pos: r.position, nrm: r.normal, order: o, count: d ? Math.min(d.src.length, r.position.length / 3) : r.position.length / 3, height: this.bounds.height, stamp: this.dirtStamp };
  }
  /** the body's rest at a render vertex (the dirt's tool: where a click is on it as it stands) */
  restAt(v: number): { p: [number, number, number]; n: [number, number, number] } | null {
    const r = this.restBase;
    return r ? { p: [r.position[3 * v], r.position[3 * v + 1], r.position[3 * v + 2]], n: [r.normal[3 * v], r.normal[3 * v + 1], r.normal[3 * v + 2]] } : null;
  }
  /** the body's normal at a render vertex, as it stands */
  bodyNormal(v: number): THREE.Vector3 { const a = this.geo?.attributes.normal; return a ? new THREE.Vector3().fromBufferAttribute(a as THREE.BufferAttribute, v).normalize() : new THREE.Vector3(0, 0, 1); }
  /** the body's vertex nearest a place on its rest */
  nearestRest(p: readonly number[]): number {
    const r = this.restBase;
    if (!r) return -1;
    const d = this.baseData, n = d ? Math.min(d.src.length, r.position.length / 3) : r.position.length / 3;
    return nearestTs(r.position, n, p);
  }

  /** the live slopes and the expressions into a material's vertex stage (Clay's onBeforeCompile way); one program
   *  key for all */
  private withLive<M extends THREE.Material>(m: M, wrinkled = false, skin = false, part?: 'eyes' | 'teeth' | 'tongue'): M {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uUp = this.live.uUp;
      sh.uniforms.uDown = this.live.uDown;
      Object.assign(sh.uniforms, this.expr);
      sh.vertexShader = '#ifndef USE_SKINNING\nattribute vec3 liveUp;\nattribute vec3 liveDown;\nattribute vec3 liveNUp;\nattribute vec3 liveNDown;\n#endif\nuniform float uUp;\nuniform float uDown;\n' + EXPR_GLSL
        + (wrinkled ? 'varying vec2 vChmUv;\n' : '') + sh.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef USE_SKINNING\n\tobjectNormal = normalize(objectNormal);\n#else\n\tobjectNormal = normalize(objectNormal + uUp * liveNUp + uDown * liveNDown);\n#endif' + EXPR_NORMAL)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef USE_SKINNING\n\ttransformed += uUp * liveUp + uDown * liveDown;\n#endif' + EXPR_POSITION + (wrinkled ? '\n\tvChmUv = uv;' : ''))
        .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>' + EXPR_SKIN_NORMAL)
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>' + EXPR_SKIN_POSITION);
      // (the full rig's eight bones a vertex on the GPU, under ADAM_SKIN8: gpuSkin.ts, the near levels)
      patchSkin8(sh);
      if (wrinkled) {
        Object.assign(sh.uniforms, this.wr);
        sh.fragmentShader = WRINKLE_FRAG + sh.fragmentShader
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + WRINKLE_LINE);
      }
      if (skin) {
        // (skinned on the GPU, its bones as a uniform array, not three's bone texture: its sixteen samplers are all a
        // GPU binds, gpuSkin.ts)
        sh.uniforms.uStreetBones = this.streetBones;
        sh.uniforms.uFullBones = this.fullBones;
        sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>', BONES_GLSL);
        Object.assign(sh.uniforms, this.sk, this.hair.paint);
        patchSkin(sh, WRINKLE_LINE);
        patchHairPaint(sh);
        patchSkinWet(sh, { uWet: this.wetSkin, uWetTex: this.wetTex });
        patchSkinDirt(sh, { ...this.dirtSkin, uDirtAt: this.dirtAt });
      }
      if (part === 'eyes') patchEyes(sh, this.ey);
      else if (part) patchMouth(sh, this.mo, part);
    };
    m.customProgramCacheKey = () => (skin ? 'Adam-live-expr2-skin2-hair1-wet1-dirt1-def1-bones2' : wrinkled ? 'Adam-live-expr2-wrinkles-def1-s8' : part ? `Adam-live-expr2-${part}-s8` : 'Adam-live-expr2-s8');
    if (skin) this.dirtPrograms.add(m);
    return m;
  }

  /** a base layer's material: the stage's live slopes and expressions, then the layer's offset and cut */
  private layered<M extends THREE.Material>(m: M, depth: boolean): M {
    this.withLive(m);
    const live = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      live.call(m, sh, r);
      patchBaseLayer(sh, this.baseU, depth);
      // (the layer's cloth wets as the garments' do, its orders the body's own: it is on the body's vertices)
      if (!depth) { patchClothWet(sh, { uWet: this.wetCloth, uWetTex: this.wetTex }, 'texture'); patchClothDirt(sh, { ...this.dirtCloth, uDirtAt: this.dirtAt }, 'texture'); }
    };
    m.customProgramCacheKey = () => (depth ? 'Adam-base-layer-depth' : 'Adam-base-layer-wet1-dirt1');
    if (!depth) this.dirtPrograms.add(m);
    return m;
  }

  /** the base layer's data for this pack, once (the contract and the render topology) */
  private loadBase(packUrl: string): Promise<void> {
    this.baseLoad ??= loadBaseLayer(packUrl).then((d) => {
      if (!d) throw new Error('the pack has no contract.json: the base layer cannot be drawn');
      this.baseData = d;
      this.buildBaseLayer();
      // (the stains by place and the orders by region waited for it)
      if (this.restBase && (this.dirty || this.dirtPlaces.length)) { this.dirtStale = true; this.putStains(); this.applyDirt(); }
    });
    return this.baseLoad;
  }
  /** resolves once the base layer can be drawn (a picture of a minor waits for it) */
  get baseLayerReady(): Promise<void> { return this.baseLoad ?? Promise.resolve(); }

  /** the layer's geometry (the body's attributes, the field's triangles) and the skin's index under it; a switch's made
   *  in the body worker (`form`, takeForm) brings them made, and its shape comes with the switch's pose */
  private buildBaseLayer(form?: LayerForm): void {
    const g = this.geo, d = this.baseData;
    if (!g || !d || !this.fullIndex) return;
    const pants = this.pantsMode, iso = d.contract.json.baseLayer.iso;
    // (the legs below a pair of shorts cut away: the field under the iso there, the shader's cut following it)
    const cut = form ? form.cut : pants ? this.pantsCut : null;
    const { field, baseTris, layer, skin, exposed } = form ?? buildLayer(d.src, pants ? d.pants : d.contract.baseLayer, g.attributes.position.count, this.fullIndex, this.bodyTris, iso, cut);
    this.baseTris = baseTris;
    const fresh = pants && !this.builtPants;
    this.builtPants = pants;
    this.builtCut = cut;
    g.setAttribute('aBase', new THREE.BufferAttribute(field, 1));
    this.baseU.uLayerIso.value = iso;
    this.baseU.uLayerBand.value.fromArray(pants ? LAYER_BAND.pants : LAYER_BAND.layer);
    this.baseSkin = skin;
    // (the shape's making, its neighbours and its edge, when the page first shapes it: a crowd's person's poses are
    // shaped in its worker, finish.ts)
    this.baseShape = null;
    this.baseShapeArgs = { layer, field, exposed };
    this.layerVersion = ++this.layerSeq;
    // (the body's attributes but its own positions and normals: the shape is made at every bake, see shapeBaseLayer)
    const lg = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) lg.setAttribute(k, a);
    const own = (k: number) => new THREE.BufferAttribute(new Float32Array(k * g.attributes.position.count), k).setUsage(THREE.DynamicDrawUsage);
    lg.setAttribute('position', own(3));
    lg.setAttribute('normal', own(3));
    // (its own copy: the outfit's hide writes into it, hideLayer, and the shape reads the layer's triangles whole)
    lg.setIndex(new THREE.BufferAttribute(layer.slice(), 1));
    // (the street's levels' layer: the shape kept outside the skin, BaseLayerShape.apply's `outside`)
    this.baseOutside = { position: own(3), normal: own(3) };
    // (not disposed: the old layer's shared attributes were the old body's, gone with it)
    this.baseMesh.geometry = lg;
    this.baseGeo = lg;
    this.baseLayerVerts = marksTs(layer, g.attributes.position.count);
    this.baseOuter = [];
    this.baseHem = null;
    // (a form's shape is the switch's pose's, finished in the worker; but a pose held for the live cloth is drawn later)
    if (this.body.visible && (!form || this.holdingPoses)) this.shapeBaseLayer();
    this.levelGeos.clear();
    this.applyLevel(form);
    // (the pants just put on: against the outfit as it is)
    if (fresh && !form) this.coverPants();
  }
  /** the render vertices the layer's shape is made for */
  private baseLayerVerts: Uint8Array | null = null;
  /** the corners a coarse level's layer triangles reach past them (over a hem, a level's triangle spans more of the
   *  skin than the editor's): set on the skin by the offset, so the triangle is whole and the shader's cut at the
   *  field's iso line is the hem, not the triangles dropped from it */
  private baseOuter: number[] = [];
  private baseOutside: { position: THREE.BufferAttribute; normal: THREE.BufferAttribute } | null = null;
  private baseHem: THREE.BufferAttribute | null = null;
  /** the rest bake the levels' hem field was measured on (setBase made again over a new one) */
  private hemRest: Float32Array | null = null;
  /** the hem fields made last and what each was made from (the layer's field, the rest bake, the index, the body's
   *  triangles, the iso): a field the same as one of these is the same hem (the layer is built again whenever the cut
   *  under the outfit changes, as a level's clothes come in; going back to a level gives back its cut). Four kept */
  private hemMade: { field: Float32Array; rest: Float32Array; ix: Uint32Array; tris: number; iso: number; hem: THREE.BufferAttribute }[] = [];
  /** the layer's shape over the bake on show */
  private shapeBaseLayer(): void {
    const g = this.geo, lg = this.baseGeo, d = this.baseData, a = this.baseShapeArgs;
    if (!g || !d || !a || !lg?.attributes.position) return;
    const o = this.baseOutside, out = o ? { pos: o.position.array as Float32Array, nrm: o.normal.array as Float32Array } : undefined;
    const pos = g.attributes.position.array as Float32Array, nrm = g.attributes.normal.array as Float32Array, offset = d.contract.json.baseLayer.offset;
    const lp = lg.attributes.position.array as Float32Array, ln = lg.attributes.normal.array as Float32Array;
    // (in Rust, accra-human's own twin of the shape, figureWasm.ts shapeLayerRs; the TypeScript's where that is not)
    if (!shapeLayerRs(this.shapeId, a, () => ({ src: d.src, layer: a.layer, field: a.field, exposed: a.exposed, offset, outer: this.baseOuter, outside: !!out }),
      this.baseOuter.length, offset, pos, nrm, lp, ln, out, this.layerRunsNow())) {
      const s = (this.baseShape ??= new BaseLayerShape(d, a.layer, g.attributes.position.count, a.field, a.exposed));
      shapeOver(s, pos, nrm, lp, ln, offset, out, this.baseOuter);
    }
    this.sendLayer(lg.attributes.position as THREE.BufferAttribute, lg.attributes.normal as THREE.BufferAttribute);
    if (o) this.sendLayer(o.position, o.normal);
    this.liftPants();
  }
  /** the layer's attributes to the GPU after a shape: only the runs of render vertices the shape writes (three's
   *  updateRanges, layerRunsNow), not the body's every vertex. The rest never change from the zeros they were made
   *  with, here or in a worker's shape (finish.ts). A layer is a few hundred of the body's 21,049 vertices: before
   *  (8 Dec 2026) each pose sent the whole of both arrays, as much as the body's own */
  private sendLayer(...attrs: THREE.BufferAttribute[]): void {
    const runs = this.layerRunsNow();
    for (const a of attrs) {
      a.needsUpdate = true;
      // (the same objects each pose: three merges ranges that touch in place, and these never touch; a pose not drawn
      // before the next one leaves its ranges here, replaced, not added to)
      const r = a.updateRanges;
      r.length = 0;
      if (runs) for (let i = 0; i < runs.length; i++) r.push(runs[i]);
    }
  }
  /** the runs of the layer's render vertices (baseLayerVerts: its own and the corners a street level reaches past it)
   *  in the floats of a 3-wide attribute, gaps of 8 vertices or fewer closed; made again when the layer or its corners
   *  change (null: none known, the whole arrays sent) */
  private layerRunsNow(): readonly { start: number; count: number }[] | null {
    const m = this.baseLayerVerts;
    if (!m) return null;
    if (m === this.layerRunsOf && this.baseOuter.length === this.layerRunsAt) return this.layerRuns;
    const rs = figureRs();
    const runs = rs ? runsFrom(rs.runs_marked(m, 0xffffffff))! : layerRunsTs(m);
    this.layerRunsOf = m;
    this.layerRunsAt = this.baseOuter.length;
    return (this.layerRuns = runs);
  }
  private layerRuns: { start: number; count: number }[] = [];
  private layerRunsOf: Uint8Array | null = null;
  private layerRunsAt = -1;

  /** the body's posed buffers to the GPU (Kobina, 8 Dec 2026: "Yes, reorder it"): at a street level only the runs of
   *  the level's vertices, which the pack's render order makes two, the body's and the face's parts' (near: 4,365 of
   *  21,049 vertices, middle 1,057, far 217), not every vertex each pose. Arranged here, just before three sends them,
   *  so the runs are those of the level drawn now; a switch to a finer level with no new pose sends the arrays again
   *  over its runs (what the coarser one sent did not reach them). The arrays themselves are whole, as before: what
   *  reads them on the page (the shoes, the layer's shape, the hair, the cloth) reads every vertex */
  private sendBody(): void {
    const g = this.geo;
    if (!g) return;
    const e = this.level === 'editor' ? null : this.levelGeos.get(this.level);
    const runs = this.levelRuns && e ? (e.runs === undefined ? (e.runs = levelRunsOf(e.full, g.attributes.position.count)) : e.runs) : null;
    this.sendRuns(g.attributes.position as THREE.BufferAttribute, runs);
    this.sendRuns(g.attributes.normal as THREE.BufferAttribute, runs);
    // (the far level's own normals: farNormals)
    const own = e?.geo.attributes.normal;
    if (own && own !== g.attributes.normal) this.sendRuns(own as THREE.BufferAttribute, runs);
  }
  private sendRuns(a: THREE.BufferAttribute, runs: readonly Run[] | null): void {
    const s = this.sent.get(a);
    if (s && s.version === a.version) {
      // (nothing new since: sent already over these runs, or over more)
      if (!s.runs || (runs && covers(s.runs, runs))) return;
      a.needsUpdate = true;
    }
    const r = a.updateRanges;
    r.length = 0;
    if (runs) for (let i = 0; i < runs.length; i++) r.push(runs[i]);
    if (s) { s.version = a.version; s.runs = runs; } else this.sent.set(a, { version: a.version, runs });
  }
  /** the layer's shape as a pose's worker made it (StagePose.finished: the same as shapeBaseLayer over that pose; null:
   *  the layer not shown, nothing to shape): its arrays taken into the layer's buffers in place of theirs (same sizes,
   *  read afresh by every user of them) */
  private takeLayerShape(s: Finished['shape']): void {
    const lg = this.baseGeo, o = this.baseOutside;
    if (!s || !lg?.attributes.position) return;
    const lp = lg.attributes.position as THREE.BufferAttribute, ln = lg.attributes.normal as THREE.BufferAttribute;
    lp.array = s.pos; ln.array = s.nrm;
    this.sendLayer(lp, ln);
    if (o && s.outPos && s.outNrm) { o.position.array = s.outPos; o.normal.array = s.outNrm; this.sendLayer(o.position, o.normal); }
    this.liftPants();
  }
  /** what a worker needs to shape the layer over each pose (baseLayer.ts LayerShapeSetup: a crowd's person's, finish.ts;
   *  null: no layer, or not shown, nothing to shape); its version is layerVersion */
  layerSetup(): LayerShapeSetup | null {
    const d = this.baseData, a = this.baseShapeArgs, g = this.geo;
    if (!d || !a || !g || !this.baseShown) return null;
    return { src: d.src, layer: a.layer, vertices: g.attributes.position.count, field: a.field, exposed: a.exposed,
      offset: d.contract.json.baseLayer.offset, outer: Uint32Array.from(this.baseOuter), outside: !!this.baseOutside };
  }
  /** the layer setup's version (layerSetup): a new one when the shape is made again, a street level adds corners past
   *  it, or the layer is shown or hidden. A pose finished with this version brings its shape (drawPosed) */
  layerVersion = 0;
  /** the last layer version given out (layerVersion, layerKey): each new one past it, so a key given for a layer made
   *  elsewhere (takeForm) is never one this figure has had */
  private layerSeq = 0;
  private baseShapeArgs: { layer: Uint32Array; field: Float32Array; exposed: Uint8Array } | null = null;
  private layerShownWas = false;
  /** the pants' surface off the skin, for their cut under close cloth: as shaped with no cut, the cut's own shape lower
   *  by it */
  private liftPants(): void {
    const g = this.geo, lg = this.baseGeo;
    if (!g || !lg?.attributes.position) return;
    const p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array;
    const t = this.baseTris, ix = this.fullIndex, L = lg.attributes.position.array as Float32Array;
    if (this.builtPants && !this.builtCut && t && ix) {
      this.pantsLift = liftPants(t, ix, L, p, n);
    }
  }

  /** the base layer on or off: on whenever the character is under 18 (model.ts: baseLayerRequired). There is no other
   *  way to set it, and no toggle for it in the editor */
  setBaseLayer(on: boolean): void {
    if (on === this.baseWanted) return;
    this.baseWanted = on;
    this.baseFieldAgain();
    this.applyBaseLayer();
  }
  get baseLayer(): boolean { return this.baseWanted; }
  /** the adults' pants on or off (the Wardrobe's driver: the DNA's choice, and none under briefs or a bikini) */
  setPants(on: boolean): void {
    if (on === this.pantsWanted) return;
    this.pantsWanted = on;
    this.baseFieldAgain();
    this.applyBaseLayer();
  }
  get pants(): boolean { return this.pantsWanted; }
  /** the pants' field and not the minors' (or the other way): the minors' wins */
  private get pantsMode(): boolean { return !this.baseWanted && this.pantsWanted; }
  /** the layer made again when the field it wants is not the one it has */
  private baseFieldAgain(): void {
    if (this.baseData && (this.baseWanted || this.pantsWanted) && this.builtPants !== this.pantsMode) this.buildBaseLayer();
  }
  /** the garments as fitted to the body at rest (the Wardrobe's driver, each fit; null: none worn), for the pants'
   *  cover */
  setPantsCover(garments: { positions: Float32Array; index: Uint32Array }[] | null, trim = false): void {
    this.pantsCover = garments?.length ? garments : null;
    this.pantsTrim = trim;
    this.coverPants();
  }
  /** the pants against the outfit's cover. Covered all round (trousers over them: every drawn triangle's ray out from
   *  the skin at rest meets the cloth within 12 cm, but 1 %, the crotch's looking down between the legs): nothing of
   *  them to see, so they are not drawn (Kobina's "should not render if completely covered"). Under shorts or trousers
   *  (`trim`), what shows below the hips is cut away, the boxers' legs past a short pair of shorts; what shows above
   *  them is kept, the waistband over trousers worn low. Under any garment, where its cloth is within PANTS_NEAR of
   *  the skin the pants are cut away too: hidden there anyway, they showed through it (the booty shorts' crotch) */
  private coverPants(): void {
    const t = this.baseTris, lift = this.pantsLift?.length === t?.length ? this.pantsLift : null;
    const { hidden, cut } = pantsCover(this.pantsHits(), t, this.fullIndex, this.restBase, this.pantsTrim, lift);
    const was = this.pantsHidden;
    this.pantsHidden = hidden;
    this.pantsCut = cut;
    const same = (a: Uint8Array | null, b: Uint8Array | null) => a === b || !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
    if (this.builtPants && !same(cut, this.builtCut)) this.buildBaseLayer();
    else if (was !== hidden) this.applyBaseLayer();
  }
  /** how far out from the skin at rest each of the pants' triangles (baseTris) meets the outfit's garments (Infinity:
   *  not), or null */
  private pantsHits(): Float32Array | null {
    const c = this.pantsCover, t = this.baseTris, r = this.restBase, ix = this.fullIndex;
    if (!c || !t?.length || !r || !ix || !this.builtPants) return null;
    return pantsHits(c, t, r, ix);
  }
  private pantsCovered(): boolean { return this.pantsHidden; }
  /** the layer drawn: the minors' whenever it is wanted (once it is in), the pants unless the outfit covers them */
  private get baseShown(): boolean {
    if (!this.baseData || !this.baseSkin) return false;
    return this.baseWanted || (this.pantsWanted && this.builtPants && !this.pantsCovered());
  }
  /** the placed shoes' hide is on the index (taken off when it goes) */
  private shoeHid = false;
  private applyBaseLayer(form?: LayerForm): void {
    const g = this.geo, on = this.baseShown;
    if (on !== this.layerShownWas) { this.layerShownWas = on; this.layerVersion = ++this.layerSeq; }
    this.baseMesh.visible = on && this.body.visible;
    if (g?.index && this.fullIndex && (this.baseSkin || this.garmentHide || this.shoeHide || this.shoeHid)) {
      const a = g.index.array as Uint32Array;
      if (form) a.set(form.index);
      else {
        a.set(on && this.baseSkin ? this.baseSkin : this.fullIndex);
        // (the outfit's hide mask over it, the editor's level: a hidden triangle's corners all its first; the placed
        // shoes' with it)
        maskTris(a, [this.hideLevel === 'editor' ? this.garmentHide : null, this.shoeHide], this.bodyTris);
      }
      this.shoeHid = !!this.shoeHide;
      g.index.needsUpdate = true;
    }
    // (a street level's skin under the outfit hidden too (Kobina, 28 Nov 2026: "some things render when they
    // shouldn't (body and head ...)": it was drawn whole under the garments at every level but the editor's): the
    // fit's own mask when the outfit was fitted at that level (its body triangles, in the level's order), else the
    // editor's carried over by the vertices it hides all round)
    this.levelCover = null;
    for (const [level, e] of this.levelGeos) {
      if (!e.geo.index || (!e.skin && !this.garmentHide)) continue;
      const a = e.geo.index.array as Uint32Array, lf = form?.level === level ? form.lvl : null;
      let hid: Uint8Array | null;
      if (lf) { a.set(lf.index); hid = lf.hid; if (level === this.hideLevel) this.levelCover = form!.cover; }
      else { a.set(on && e.skin ? e.skin : e.full); hid = this.hideAtLevel(level, a, e.full); }
      e.geo.index.needsUpdate = true;
      if (on) this.hideLayer(e.layer, hid);
    }
    if (on) this.hideLayer(this.baseGeo, this.hideLevel === 'editor' ? this.hiddenVerts() : null);
    this.coverBodyHair(on);
    this.needsDraw = true;
  }
  /** the outfit's hide on a street level's index (layerForm.ts hideAtLevel): the render vertices it hides all round, or
   *  null when it hides none; at the level it was fitted at, its cover over the editor's mesh kept (levelCover) */
  private hideAtLevel(level: BodyLevel, a: Uint32Array, full: Uint32Array): Uint8Array | null {
    const l = this.levels.find((x) => x.name === level), n = this.geo?.attributes.position.count ?? 0;
    const h = hideAtLevel(level, l?.groups, a, full, n, this.garmentHide, this.hideLevel, () => this.hiddenVerts(), this.fullIndex, this.bodyTris);
    if (level === this.hideLevel) this.levelCover = h.cover;
    return h.hid;
  }
  /** the outfit's hide at its street level over the editor's mesh (fillCover), or null at the editor's */
  private levelCover: Uint8Array | null = null;
  /** the base layer's triangles under the outfit not drawn (Kobina, 28 Nov 2026: "some things render when they
   *  shouldn't": the underwear was drawn whole under a pair of jeans): each whose corners the outfit hides all round
   *  (`hid`), from the layer's own index as it was made */
  private hideLayer(geo: THREE.BufferGeometry | null | undefined, hid: Uint8Array | null): void {
    if (!geo?.index) return;
    let full = this.layerFull.get(geo);
    if (!full) { full = (geo.index.array as Uint32Array).slice(); this.layerFull.set(geo, full); }
    hideLayerTs(geo.index.array as Uint32Array, full, hid);
    geo.index.needsUpdate = true;
  }
  private readonly layerFull = new WeakMap<THREE.BufferGeometry, Uint32Array>();
  /** the render vertices the editor's hide covers all round (every body triangle at them hidden), once a mask */
  private hiddenVerts(): Uint8Array | null {
    const m = this.garmentHide, f = this.fullIndex, g = this.geo;
    if (!m || !f || !g || this.hideLevel !== 'editor') return null;
    if (this.hidVerts?.mask === m) return this.hidVerts.v;
    const v = hiddenVerts(m, f, this.bodyTris, g.attributes.position.count);
    this.hidVerts = { mask: m, v };
    return v;
  }
  private hidVerts: { mask: Uint32Array; v: Uint8Array } | null = null;
  /** The body's hair kept off what is not drawn (Kobina, 28 Nov 2026: "some things render when they shouldn't (...
   *  hairs ...)": 30,000 strands under a pair of jeans): no hair where the base layer covers the skin, nor where the
   *  outfit hides it (hair/body.ts growBody: none past 0.45). A new field only when it changes (each one grows the
   *  body's hair again) */
  private coverBodyHair(layerOn: boolean): void {
    const d = this.baseData;
    const layer = layerOn && d ? (this.builtPants ? d.pants : d.contract.baseLayer) : null;
    const hid = this.hiddenVerts() ?? this.levelCover;
    if (!hid || !d) { this.hair.setBodyCover(layer); this.coverWas = null; return; }
    const out = coverField(hid, d.src, layer, d.contract.labels.length);
    const was = this.coverWas;
    if (was && sameArray(was, out)) return;
    this.coverWas = out;
    this.hair.setBodyCover(out);
  }
  private coverWas: Float32Array | null = null;

  /** the wrinkles' maps and table, from the pack (tools/human/wrinkles.py, loaded once a page: wrinklePack); without
   *  them the skin stays smooth */
  private async loadWrinkles(packUrl: string): Promise<void> {
    const w = await wrinklePack(new URL(packUrl || '/', location.href));
    if (!w) return;
    const { j, t } = w;
    disposeOwn(this.wr.uWrAt.value);
    this.wr.uWrAt.value = t;
    (['a', 'b', 'c'] as const).forEach((k, i) => this.wr.uWrTile.value[i].set(...j.atlas!.tiles[k]));
    this.wr.uWrRect.value.set(...j.uvRect);
    this.wr.uWrDepth.value = j.depthM;
    const d = j.definition;
    if (d) {
      this.wr.uDefTile.value.set(...d.tile);
      this.wr.uDefK.value.set(d.slopeRange * DEF_SLOPE, d.grooveM, d.veinM);
      this.wr.uDefNip.value.set(...d.nippleUv[0], ...d.nippleUv[1]);
    }
    this.wrinkles = { ...j, regions: j.regions.map((x) => ({ ...x, at: [] })) };
    this.resolveWrinkles();
    if (this.defBody) this.setDefinition(this.defBody);
  }
  /** the muscles' relief in the skin (the DNA's body.definition, ADR-0044): less of it on a slight body and on a woman,
   *  none on a child (the same ages as the bake's: morph.rs DEFINITION_AGE); the veins only near the slider's end */
  setDefinition(b: Pick<HumanBody, 'age' | 'sex' | 'muscle' | 'definition'>): void {
    this.defBody = { age: b.age, sex: b.sex, muscle: b.muscle, definition: b.definition };
    const at01 = (x: number, lo: number, hi: number) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
    const d = at01(b.definition ?? 0, 0, 1) * at01(b.age, 12, 18), has = !!this.wrinkles?.definition;
    const u = this.wr.uDef.value, x = has ? d * (0.4 + 0.6 * at01(b.muscle, 0, 1)) * (0.8 + 0.2 * b.sex) : 0;
    const veins = has ? at01(d, 0.55, 1) * at01(b.muscle, 0.35, 0.9) * (0.35 + 0.65 * b.sex) : 0;
    if (u.x === x && u.y === veins && u.z === 1 - b.sex) return;
    u.set(x, veins, 1 - b.sex, DEF_GROOVE);
    this.needsDraw = true;
  }
  /** the regions' shapes by index (once the shapes' names and the table are both in), then the weights */
  private resolveWrinkles(): void {
    const w = this.wrinkles;
    if (!w) return;
    for (const r of w.regions) r.at = Object.entries(r.from).map(([n, k]) => [this.shapeNames.indexOf(n), k] as [number, number]).filter(([i]) => i >= 0);
    this.applyWrinkles();
  }
  /** each region's weight: its shapes' weighted sum (clamped) times the age's factor, plus its share of the lines at
   *  rest (the DNA's skin.wrinkles, else the age's) at restMax; an expression on deep lines deepens them a little
   *  more, to twice a map's depth */
  private applyWrinkles(): void {
    const w = this.wrinkles;
    if (!w) return;
    const u = this.expr.uExprW.value, ageK = table(w.age, this.wrAge);
    const rest = (this.wrRest ?? table(w.rest, this.wrAge)) * (w.restMax ?? 1);
    const M = { a: this.wr.uWrWA.value, b: this.wr.uWrWB.value, c: this.wr.uWrWC.value };
    for (const v of Object.values(M)) v.set(0, 0, 0, 0);
    this.wrinkleWeights = w.regions.map((r) => {
      const act = Math.min(1, r.at.reduce((s, [i, k]) => s + k * u[i], 0));
      const share = typeof r.rest === 'number' ? r.rest : r.rest ? 1 : 0;
      const atRest = share * rest;
      const x = Math.min(2, Math.max(Math.min(1, act * ageK + atRest), atRest + 0.5 * act * ageK));
      M[r.map].setComponent(r.channel, x);
      return x;
    });
  }
  /** the skin's files, from the pack (tools/human/skin.py); until then the skin is the old plain one */
  private async loadSkin(packUrl: string): Promise<void> {
    const j = await loadSkin(packUrl, this.sk);
    if (!j) return;
    this.skinJson = j;
    if (this.skinOf) applySkin(this.sk, j, this.skinOf.s, this.skinOf.age, this.skinMat, this.skinOf.lips);
    this.needsDraw = true;
  }
  /** the character's skin (the DNA's) and age; the lips' shape for their lines */
  setSkin(s: SkinDna, age: number, lips?: HumanLips): void {
    this.skinOf = { s: { ...s }, age, lips };
    if (this.skinJson) applySkin(this.sk, this.skinJson, s, age, this.skinMat, lips);
    this.needsDraw = true;
  }
  /** the character's age, for the wrinkles' depth (a child's face folds little), and the DNA's lines at rest
   *  (skin.wrinkles, 0..1; undefined: the age's) */
  setWrinkleAge(age: number, atRest?: number): void {
    const r = atRest == null ? null : Math.min(1, Math.max(0, atRest));
    if (this.wrAge === age && this.wrRest === r) return;
    this.wrAge = age;
    this.wrRest = r;
    this.applyWrinkles();
    this.needsDraw = true;
  }
  /** the lines at rest the age gives (on skin.wrinkles' scale), once wrinkles.json is in; for the panel */
  wrinklesByAge(age: number): number | null {
    return this.wrinkles ? table(this.wrinkles.rest, age) : null;
  }

  /** the body's topology (once per pack), with the face's parts as groups after the body's when the pack has them;
   *  `packUrl` is where the parts' textures are */
  setTopology(t: Pick<Topology, 'vertices' | 'index'> & Partial<Pick<Topology, 'uv' | 'groups' | 'parts' | 'expressions' | 'levels' | 'hairMost'>>, packUrl = ''): void {
    const { vertices, index } = t;
    this.newTopology();
    if (t.hairMost) setHairMost(t.hairMost);
    if (packUrl) this.packUrl = packUrl;
    const g = new THREE.BufferGeometry();
    const attr = (k: number) => new THREE.BufferAttribute(new Float32Array(k * vertices), k).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', attr(3));
    g.setAttribute('normal', attr(3));
    // (zeros until a live set, a carry or the far level writes them: the one copy everyone has, channelBank)
    for (const name of ['liveUp', 'liveDown', 'liveNUp', 'liveNDown']) g.setAttribute(name, bankedChannel(name, 3, vertices, null));
    g.setAttribute('aExpr', attr(2));
    g.setAttribute('aEye', bankedChannel('aEye', 1, vertices, null));
    g.setAttribute('aSeal', attr(3));
    g.setAttribute('aSkTile', new THREE.BufferAttribute(tileIdentity(vertices), 4).setUsage(THREE.DynamicDrawUsage));
    // (the palms' and soles' print: skin.ts ridgeLayout, once from the first bake)
    g.setAttribute('aSkRidge', new THREE.BufferAttribute(new Float32Array(4 * vertices), 4));
    // (the hair's paint: each vertex's rest place on the hair's head, the combing there, his edits; hair/runtime.ts)
    g.setAttribute('aHair', bankedChannel('aHair', 4, vertices, null));
    g.setAttribute('aHairComb', bankedChannel('aHairComb', 3, vertices, null));
    g.setAttribute('aHairEdit', bankedChannel('aHairEdit', 4, vertices, null));
    // (the far level's colour per vertex: levels.ts farColours, painted when it shows)
    g.setAttribute('color', bankedChannel('color', 3, vertices, null));
    this.levels = t.levels ?? [];
    this.levelGeos.clear();
    this.looks = t.expressions?.looks ?? [];
    this.shapeNames = t.expressions?.shapes.map((x) => x.name) ?? [];
    if (packUrl && !this.wrinkles) void this.loadWrinkles(packUrl).catch((e: unknown) => console.warn('wrinkles:', e));
    if (packUrl && !this.skinJson) void this.loadSkin(packUrl).catch((e: unknown) => console.warn('skin:', e));
    else this.resolveWrinkles();
    if (t.uv) g.setAttribute('uv', bankedChannel('uv', 2, vertices, t.uv));
    this.fullIndex = bankedIndex(index);
    this.baseSkin = null;
    g.setIndex(new THREE.BufferAttribute(index, 1));
    for (const m of this.partMats) { disposeOwn((m as THREE.MeshStandardMaterial).map); m.dispose(); }
    this.partMats = [];
    this.parts = t.parts ?? [];
    this.bodyTris = index.length;
    if (t.groups && t.parts && t.groups.length >= 2) {
      this.bodyTris = t.groups[1];
      for (let k = 0; k < t.groups.length / 2; k++) g.addGroup(t.groups[2 * k], t.groups[2 * k + 1], k);
      this.partMats = t.parts.map((p) => {
        const map = partMap(new URL(p.texture, new URL(packUrl || '/', location.href)).href, () => { this.needsDraw = true; });
        if (p.kind === 'eyes') return this.withLive(new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.035 }), false, false, 'eyes');
        if (p.kind === 'teeth') return this.withLive(new THREE.MeshPhysicalMaterial({ map, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.15 }), false, false, 'teeth');
        if (p.kind === 'tongue') return this.withLive(new THREE.MeshStandardMaterial({ map, roughness: 0.45 }), false, false, 'tongue');
        return this.withLive(new THREE.MeshStandardMaterial({ map, color: 0x2a211c, roughness: 0.7, alphaTest: 0.35, side: THREE.DoubleSide }));
      });
    }
    this.islands = t.uv ? uvIslands(vertices, index, this.bodyTris) : null;
    const ti = this.parts.findIndex((p) => p.kind === 'teeth');
    this.teethVerts = ti >= 0 && t.groups ? uniqueInOrder(index.subarray(t.groups[2 * (ti + 1)], t.groups[2 * (ti + 1)] + t.groups[2 * (ti + 1) + 1]), vertices) : new Uint32Array(0);
    this.applyMaterials();
    if (this.geo) dropGeometry(this.geo);
    this.geo = g;
    this.body.geometry = g;
    this.wire.geometry = g;
    this.hair.repaint();
    // (three makes a program for the geometry it is first drawn with: drawn before, with no normals, the skin's program
    // was made flat-shaded and kept, and the body showed its triangles as facets. The programs are made again for this
    // geometry, and the body is drawn only once it has a bake)
    for (const m of [this.skinMat, this.clayMat, this.normalMat, this.wireMat, this.depthMat, this.farMat, ...this.partMats]) m.needsUpdate = true;
    if (packUrl) void this.loadBase(packUrl).catch((e: unknown) => console.warn('base layer:', e));
    this.buildBaseLayer();
    this.applyLevel();
  }

  /** the street's levels cut again (the Levels panel's): drawn from now, with the outfit's hide made for them (its level;
   *  null: none, shown whole until the next) */
  setLevels(levels: LevelTopology[], hide?: { mask: Uint32Array; level: BodyLevel } | null): void {
    // (the old cuts' own buffers let go; the ones they share with the body stay its)
    for (const e of this.levelGeos.values()) for (const [g, of] of [[e.geo, this.geo], [e.layer, this.baseGeo]] as const) {
      if (!g) continue;
      for (const [k, a] of Object.entries(g.attributes)) if (of?.attributes[k] === a || a === this.baseHem || a === this.baseOutside?.position || a === this.baseOutside?.normal) g.deleteAttribute(k);
      dropGeometry(g);
    }
    this.levels = levels;
    this.levelGeos.clear();
    if (hide !== undefined) { this.garmentHide = hide?.mask ?? null; this.hideLevel = hide?.level ?? 'editor'; }
    this.applyLevel();
  }

  /** a level's geometry on the body's attributes: its triangles in render vertices, its groups (the body's material,
   *  then each part's), and under the base layer its skin's index and the layer's triangles */
  private levelGeometry(level: BodyLevel, form?: LayerForm) {
    const g = this.geo, l = this.levels.find((x) => x.name === level);
    if (!g || !l) return null;
    const had = this.levelGeos.get(level);
    if (had) return had;
    // (a switch's made in the body worker: takeForm)
    const lf = form?.level === level ? form.lvl : null;
    const full = lf ? lf.full : renderIndex(l);
    const geo = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, a);
    geo.setIndex(new THREE.BufferAttribute(full.slice(), 1));
    for (const gr of l.groups) geo.addGroup(gr.first, gr.count, gr.part < 0 ? 0 : 1 + gr.part);
    // (the far level's normals are its own, from its own triangles, as levels.rs makes them: farNormals)
    if (level === 'far') geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * g.attributes.position.count), 3).setUsage(THREE.DynamicDrawUsage));
    let skin: Uint32Array | null = null, layer: THREE.BufferGeometry | null = null;
    const d = this.baseData, field = g.attributes.aBase?.array as Float32Array | undefined, verts = this.baseLayerVerts, rest = this.restBase?.position;
    if (d && field && rest && this.baseGeo && verts && this.fullIndex) {
      const body = l.groups.find((x) => x.part < 0)?.count ?? full.length, iso = d.contract.json.baseLayer.iso;
      // (the levels' field: the hem's distance, hemField, made once over the rest bake. Measured on the positions on show,
      // it was made before the first bake when the contract came first (a crowd's second person on, the contract
      // cached): every position 0, every vertex on the hem, and the whole body the minors' layer, grey from head to foot
      // (7 Dec 2026). Before a bake there is no layer at a level; setBase makes it then)
      if (lf) { this.baseHem = new THREE.BufferAttribute(lf.hem, 1); this.hemRest = rest; }
      else if (!this.baseHem) {
        const ix = this.fullIndex, tris = this.bodyTris;
        const made = this.hemMade.find((h) => h.rest === rest && h.ix === ix && h.tris === tris && h.iso === iso && sameArray(h.field, field));
        if (made) this.baseHem = made.hem;
        else {
          this.baseHem = new THREE.BufferAttribute(hemField(field, rest, ix, tris, iso), 1);
          this.hemMade.unshift({ field: field.slice(), rest, ix, tris, iso, hem: this.baseHem });
          if (this.hemMade.length > 4) this.hemMade.pop();
        }
        this.hemRest = rest;
      }
      geo.setAttribute('aBase', this.baseHem);
      // (every layer triangle of the level's; a corner past the shape's is set on the skin, baseOuter)
      let r: { skin: Uint32Array; layer: Uint32Array; more: boolean };
      if (lf) {
        for (const v of form!.outer) { verts[v] = 2; this.baseOuter.push(v); }
        r = { skin: lf.skin, layer: lf.layer, more: form!.outer.length > 0 };
      } else r = levelLayer(full, body, this.baseHem.array as Float32Array, iso, verts, this.baseOuter);
      skin = r.skin;
      const more = r.more;
      if (more) this.layerVersion = ++this.layerSeq;
      layer = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(this.baseGeo.attributes)) layer.setAttribute(k, a);
      if (this.baseOutside) { layer.setAttribute('position', this.baseOutside.position); layer.setAttribute('normal', this.baseOutside.normal); }
      layer.setAttribute('aBase', this.baseHem);
      layer.setIndex(new THREE.BufferAttribute(r.layer, 1));
      if (more && this.body.visible && (!form || this.holdingPoses)) this.shapeBaseLayer();
    }
    const e = { geo, full, skin, layer };
    this.levelGeos.set(level, e);
    return e;
  }

  /** the body drawn at its level: the editor's geometry, or a level's on the same buffers */
  private applyLevel(form?: LayerForm): void {
    const g = this.geo;
    if (!g) return;
    const e = this.level === 'editor' ? null : this.levelGeometry(this.level, form);
    const geo = e?.geo ?? g;
    this.body.geometry = geo;
    this.wire.geometry = geo;
    if (this.baseGeo) this.baseMesh.geometry = e?.layer ?? this.baseGeo;
    this.applyBaseLayer(form);
    this.applyMaterials();
    if (this.level === 'far' && e) { this.paintFar(); this.farNormals(); }
    this.needsDraw = true;
  }
  /** the body and its base layer skinned on the GPU by `palette` (gpuSkin.ts): a StreetPalette at the street skin (the
   *  street's levels), a FullPalette on the full rig (the near levels; `full` its eight bones a vertex, gpuSkin.ts
   *  bodySkin8). Their buffers the street rest (`rest`, the worker's street bake: the rest both skins move, not the
   *  body's own rest the page keeps; the layer shaped over it, the far level's own normals made over it; `press` given
   *  it first: the placed shoes' press at the rest, the full skin's), the skin's bones and weights on every level's
   *  geometry (one shared copy), the expressions worked out after the skinning on the posed body, as on a worker's
   *  pose (EXPR_SKIN_NORMAL, the posed head's map set by gpuPosed). From one palette to another, the rest is kept and
   *  the skin changed. Null: back to the workers' poses, which the next drawPosed draws. False when it cannot be (no
   *  bake, another topology's) */
  gpuSkin(palette: GpuPalette | null, skin?: { parent: number[]; index: Uint8Array; weight: Float32Array }, rest?: { position: Float32Array; normal: Float32Array }, full?: Skin8 | null, press?: (pos: Float32Array, fresh: boolean) => void): boolean {
    if (!palette) {
      if (this.gpu) { this.gpu = null; skinMesh(this.body, null); skinMesh(this.baseMesh, null); this.skin8(0); }
      return true;
    }
    if (this.gpu === palette) return true;
    const g = this.geo;
    const isFull = palette instanceof FullPalette;
    const s = isFull ? full : skin ? bodySkin(skin) : null;
    if (!g || !s || !this.restBase) return false;
    const fresh = !this.gpu;
    if (fresh && (!rest || rest.position.length !== g.attributes.position.array.length)) return false;
    // (one copy for everyone: banked, so a geometry let go does not take the others' buffers with it, dropGeometry)
    for (const a of Object.values(s)) banked.add(a as THREE.BufferAttribute);
    if (s.index.count !== g.attributes.position.count) return false;
    putSkin(g, s);
    if (this.baseGeo) putSkin(this.baseGeo, s);
    for (const e of this.levelGeos.values()) { putSkin(e.geo, s); if (e.layer) putSkin(e.layer, s); }
    if (fresh) {
      (g.attributes.position.array as Float32Array).set(rest!.position);
      (g.attributes.normal.array as Float32Array).set(rest!.normal);
      press?.(g.attributes.position.array as Float32Array, true);
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
      this.expr.uPosed.value = 1;
      this.farNormals();
      this.gpuLayer = this.layerVersion;
      if (this.baseShown) this.shapeBaseLayer();
    } else if (press) {
      press(g.attributes.position.array as Float32Array, false);
      g.attributes.position.needsUpdate = true;
      if (this.baseShown) this.shapeBaseLayer();
    }
    if (isFull && this.fullBones.value.length !== palette.rows.length) this.fullBones.value = new Float32Array(palette.rows.length);
    this.skin8(isFull ? palette.slots.n : 0);
    skinMesh(this.body, palette);
    skinMesh(this.baseMesh, palette);
    this.gpu = palette;
    this.needsDraw = true;
    return true;
  }
  /** the body's materials on the full skin's programs or not (gpuSkin.ts setSkin8) */
  private skin8(slots: number): void {
    for (const m of [this.skinMat, this.clayMat, this.normalMat, this.wireMat, this.depthMat, this.farMat, this.baseMat, this.baseDepth, ...this.partMats]) setSkin8(m, slots);
  }
  /** the materials the full skin draws the body and its layer with, for the warm-up to set as it compiles them */
  skin8Materials(): THREE.Material[] { return [this.skinMat, this.clayMat, this.normalMat, this.wireMat, this.depthMat, this.farMat, this.baseMat, this.baseDepth, ...this.partMats]; }
  /** the palette the body is skinned by on the GPU (null: posed by the workers) */
  get gpuPalette(): GpuPalette | null { return this.gpu; }
  /** the skin as the GPU moves it (the street rest, pressed) changed in place: `fn` given it */
  editGpuRest(fn: (pos: Float32Array) => void): void {
    const g = this.geo;
    if (!g || !this.gpu) return;
    fn(g.attributes.position.array as Float32Array);
    g.attributes.position.needsUpdate = true;
    if (this.baseShown) this.shapeBaseLayer();
    this.needsDraw = true;
  }
  get gpuSkinned(): boolean { return !!this.gpu; }
  /** the meshes the GPU's skinning draws (the body, its base layer) */
  skinnable(): THREE.Mesh[] { return [this.body, this.baseMesh]; }
  /** the layer version the GPU's layer was shaped for (its shape over the rest made again when it changes) */
  private gpuLayer = -1;
  private readonly gpuPose: StagePose = { position: new Float32Array(0), normal: new Float32Array(0), head: new THREE.Matrix4(), hair: 'follow' };
  /** the inverse of the map the hair rode when it was last fitted (the identity: fitted at the rest) */
  private readonly hairAt = new THREE.Matrix4();
  /** a pose drawn by the GPU's skinning (its palette written by the person): the things carried by its bones told
   *  (the jewellery and a held thing read its street matrices alone), the layer shaped again over the rest if it
   *  changed meanwhile */
  gpuPosed(street: Float32Array, head: THREE.Matrix4, bones?: Float32Array, hairHead?: THREE.Matrix4): void {
    if (!this.gpu) return;
    // (the full palette's matrices for the skin's material, as its texture has them for the others)
    if (this.gpu instanceof FullPalette) this.fullBones.value.set(this.gpu.rows);
    if (this.layerVersion !== this.gpuLayer) {
      this.gpuLayer = this.layerVersion;
      if (this.baseShown) this.shapeBaseLayer();
    }
    this.streetBones.value.set(street.subarray(0, STREET_BONES * 12));
    const p = this.gpuPose;
    p.street = street;
    p.bones = bones;
    p.head.copy(head);
    p.hairHead = hairHead;
    this.headYaw = neckYaw(street);
    // (the expressions worked out on the posed body, as a worker's pose's: the posed head's map, EXPR_SKIN_NORMAL)
    const u = this.expr;
    u.uPoseHead.value.copy(head);
    u.uPoseHeadInv.value.copy(head).invert();
    // (the hair carried with the head, as drawPosed carries it. 13 Dec 2026: on the GPU it was left where the last
    // worker's pose put it, unseen at the far level)
    this.followHair(hairHead && HAIR_HEAD.full ? hairHead : head);
    for (const f of this.posedWatchers) f(p);
    this.needsDraw = true;
  }

  /** the far level's own normals over the positions now (area-weighted over its triangles, as levels.rs own_normals) */
  private farNormals(): void {
    const g = this.geo, e = this.levelGeos.get('far');
    if (!g || !e || this.level !== 'far') return;
    const a = e.geo.attributes.normal;
    farNormalsIn(g.attributes.position.array as Float32Array, e.full, a.array as Float32Array);
    a.needsUpdate = true;
  }

  /** the far level's tones (the model sends them with the look) */
  setFarLook(skin: SkinDna, hair: HairColor | null): void {
    this.farOf = { skin, hair };
    if (this.level === 'far') { this.paintFar(); this.needsDraw = true; }
  }
  private paintFar(): void {
    const g = this.geo, d = this.baseData, f = this.farOf, c = g?.attributes.color;
    if (!g || !d || !f || !c) return;
    const j = this.skinJson;
    const body = j ? skinRgb(j, f.skin) : [0.6, 0.42, 0.31], face = j ? skinRgb(j, f.skin, true) : body;
    // (painted anew, and shared with everyone of the same tones: channelBank)
    const out = new Float32Array(c.array.length);
    farColours(d.src, d.contract.labels, { body, face, hair: f.hair }, out);
    this.setChannel('color', out);
  }
  /** the levels the pack has */
  get levelNames(): string[] { return this.levels.map((l) => l.name); }

  /** the body's material (by the look) and each part's, or nothing for a part not on show */
  protected applyMaterials(): void {
    const skin: THREE.Material = this._look === 'skin' ? this.skinMat : this._look === 'normal' ? this.normalMat : this.clayMat;
    skin.side = this._section ? THREE.DoubleSide : THREE.FrontSide;
    // (the section cuts the parts too: an eye or lash past the cut would stand out of it)
    this.baseMat.side = this._section ? THREE.DoubleSide : THREE.FrontSide;
    this.baseMat.needsUpdate = true;
    for (const m of [skin, this.baseMat, ...this.partMats]) {
      const want = this._section ? [this.cut] : null;
      if ((m.clippingPlanes?.length ?? 0) !== (want?.length ?? 0)) { m.clippingPlanes = want; m.needsUpdate = true; }
    }
    skin.needsUpdate = true;
    if (this.level === 'far' && this.body.geometry !== this.geo) {
      const want = this._section ? [this.cut] : null;
      if ((this.farMat.clippingPlanes?.length ?? 0) !== (want?.length ?? 0)) { this.farMat.clippingPlanes = want; this.farMat.needsUpdate = true; }
      this.body.material = this.farMat;
      this.needsDraw = true;
      return;
    }
    this.body.material = this.withParts(skin);
    this.needsDraw = true;
  }
  /** the look's material with each part's (or nothing for a part not on show), as the body's groups draw them */
  private withParts(skin: THREE.Material): THREE.Material | THREE.Material[] {
    if (!this.partMats.length) return skin;
    return [skin, ...this.parts.map((p, k) => {
      if (p.kind === 'lashes') return p.id === this.shown.lashes && !this.hairLashes ? this.partMats[k] : this.hidden;
      if (p.kind === 'teeth' || p.kind === 'tongue') return this.shown.teeth ? this.partMats[k] : this.hidden;
      return this.partMats[k];
    })];
  }
  /** what the body is drawn with at `level`, as applyMaterials sets it there: the far level's colour a vertex, else the
   *  look's material with its parts' (a switch's programs made ahead: warmPrograms.ts) */
  bodyMaterialsAt(level: BodyLevel): THREE.Material | THREE.Material[] {
    if (level === 'far') return this.farMat;
    return this.withParts(this._look === 'skin' ? this.skinMat : this._look === 'normal' ? this.normalMat : this.clayMat);
  }
  /** the wireframe over the body (the window's; a crowd never shows it) */
  get wireMesh(): THREE.Mesh { return this.wire; }
  /** the body's mesh (its material a level's: bodyMaterialsAt) */
  get bodyMesh(): THREE.Mesh { return this.body; }

  /** which parts show */
  setParts(s: PartsShown): void {
    if (s.lashes === this.shown.lashes && s.teeth === this.shown.teeth) return;
    this.shown = { ...s };
    this.applyMaterials();
  }

  /** the eyes' look (iris, pupil, limbal ring, sclera; the age's arcus): uniforms only */
  setEyes(e: HumanEyes, age: number): void {
    applyEyes(this.ey, e, age);
    this.needsDraw = true;
  }

  /** the mouth's look: the teeth's shade (older yellower), the gums (by the melanin): uniforms only */
  setMouth(m: HumanMouth, skin: HumanSkin, age: number): void {
    applyMouth(this.mo, m, skin, age);
    this.needsDraw = true;
  }



  /** the body under a ray (its skin only, not the parts): the point and the render vertex nearest it */
  pickBody(ray: THREE.Ray): { point: THREE.Vector3; vertex: number } | null {
    const g = this.geo;
    if (!g || !this.body.visible) return null;
    const pos = g.attributes.position.array as Float32Array, idx = this.fullIndex ?? (g.index!.array as Uint32Array);
    const bestTri = pickTri(pos, idx, this.bodyTris, !!this._section, ray);
    if (bestTri < 0) return null;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const at = (v: THREE.Vector3, i: number) => v.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
    at(a, idx[bestTri]); at(b, idx[bestTri + 1]); at(c, idx[bestTri + 2]);
    const point = ray.intersectTriangle(a, b, c, true, new THREE.Vector3())!;
    const ds = [a, b, c].map((v) => v.distanceToSquared(point));
    const k = ds.indexOf(Math.min(...ds));
    return { point, vertex: idx[bestTri + k] };
  }

  /** a bake: the base the drag starts from; any drag slopes are dropped. Posed, the rest is kept under the pose (the
   *  pose's owner sends the pose again for the new body) */
  setBase(position: Float32Array, normal: Float32Array): void {
    const g = this.geo;
    if (!g) return;
    // (another bake: its rest is not the one skinned; the next pose a worker's)
    if (this.gpu) this.gpuSkin(null);
    this.restBase = { position, normal };
    // (a level's layer made before the first bake, or over another body: made again over this one, levelGeometry)
    if (this.level !== 'editor' && this.baseData && this.hemRest !== position) {
      this.baseHem = null;
      this.levelGeos.clear();
      this.applyLevel();
    }
    // (the rest's own measures while posed too: the framing and the skin's texel scale are the body's, not the pose's)
    if (this.islands && g.attributes.uv) {
      islandFrames(this.islands, this.fullIndex ?? (g.index!.array as Uint32Array), this.bodyTris, position, g.attributes.uv.array as Float32Array, g.attributes.aSkTile.array as Float32Array);
      g.attributes.aSkTile.needsUpdate = true;
      if (ridgeLayout(this.sk, this.islands, this.fullIndex ?? g.index!.array, this.bodyTris, position, normal, g.attributes.aSkRidge.array as Float32Array)) g.attributes.aSkRidge.needsUpdate = true;
    }
    this.measure(position);
    // (the wet's orders are the rest's: made again for this body if it is wet now)
    this.wetStale = true;
    this.dirtStale = true;
    if (this.wet) this.wetBuild();
    if (this.dirty || this.dirtPlaces.length) { this.putStains(); this.applyDirt(); }
    if (this.posedNow) return;
    (g.attributes.position.array as Float32Array).set(position);
    (g.attributes.normal.array as Float32Array).set(normal);
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    this.clearSlopes();
    this.trackEyes();
    if (this.teethVerts.length) this.mo.uTtMouth.value = [mouthFront(position, this.teethVerts), 1];
    g.computeBoundingSphere();
    g.computeBoundingBox();
    this.body.visible = true;
    this.shapeBaseLayer();
    this.farNormals();
    this.baseMesh.visible = this.baseShown;
    if (this.hairFits) this.hair.fit(this.followsOnly ? position : g.attributes.position.array as Float32Array);
    this.needsDraw = true;
  }

  /**
   * the body posed (ADR-0013): the worker's posed positions and normals, and `head` the head's map from the rest (where
   * the expressions are made) to the pose; null: back to the rest. The hair is fitted to the posed body (`hair`
   * 'fit', some tens of ms), or carried with the head from where it was fitted last ('follow': a clip playing; the
   * body's hair hidden until the next fit). While the live cloth holds the poses (holdPoses), a pose is kept and
   * drawn when its cloth is in (release)
   */
  setPosed(p: StagePose | null): void {
    this.poseSeq++;
    if (p && this.holding) {
      this.held.push({ seq: this.poseSeq, p, at: performance.now() });
      // (a cloth that stopped answering: the oldest drawn, so the body keeps moving)
      if (this.held.length > HELD_MOST) this.drawPosed(this.held.shift()!.p);
      return;
    }
    this.held = [];
    this.drawPosed(p);
  }

  // ---- ADR-0043: the live cloth's hold. A pose's cloth is drawn two or three frames after the pose (its garments
  //      posed in the wardrobe's worker, then stepped in the cloth's), and the body drawn at once ran ahead of its
  //      clothes: a walk's chest and hips showed through the tee and the jeans a frame in two. While the live cloth
  //      draws the outfit, a pose is held until the cloth's frame for it is in, so the body, the skinned garments and
  //      the cloth are drawn in the same pose (the driver's release)
  private holding = false;
  private held: { seq: number; p: StagePose; at: number }[] = [];
  private poseSeq = 0;
  /** hold the poses (the live cloth drawing), or not (the held ones' latest drawn) */
  holdPoses(on: boolean): void {
    if (on === this.holding) return;
    this.holding = on;
    if (!on) this.release(Infinity);
  }
  get holdingPoses(): boolean { return this.holding; }
  /** the latest pose's number (held or drawn) */
  get poseNumber(): number { return this.poseSeq; }
  /** the skin as the latest pose has it (held or drawn), as clothBody's `now` */
  latestBody(): { pos: Float32Array; nrm: Float32Array } | null {
    const h = this.held[this.held.length - 1];
    if (h) return { pos: h.p.position, nrm: h.p.normal };
    const g = this.geo;
    return g ? { pos: g.attributes.position.array as Float32Array, nrm: g.attributes.normal.array as Float32Array } : null;
  }
  /** the held poses up to `seq` let go, the latest of them drawn; `olderThan` (ms): those held that long as well.
   *  The number of the pose drawn (-1: none) */
  release(seq: number, olderThan = Infinity): number {
    const now = performance.now();
    let k = -1;
    for (let i = 0; i < this.held.length; i++) if (this.held[i].seq <= seq || now - this.held[i].at > olderThan) k = i;
    if (k < 0) return -1;
    const { p, seq: n } = this.held[k];
    this.held = this.held.slice(k + 1);
    this.drawPosed(p);
    return n;
  }

  private drawPosed(p: StagePose | null): void {
    const g = this.geo;
    if (!g) return;
    // (a worker's pose: off the GPU's skinning, its buffers the pose's again)
    if (this.gpu) this.gpuSkin(null);
    const was = this.posedNow;
    this.posedNow = !!p;
    const pos = p ?? this.restBase;
    if (!pos) return;
    (g.attributes.position.array as Float32Array).set(pos.position);
    (g.attributes.normal.array as Float32Array).set(pos.normal);
    // (the placed shoes: carried with the feet, the toes squeezed, the skin pressed in and hidden in them)
    this.onDrawPosed?.(p, g.attributes.position.array as Float32Array);
    // (the jewellery: carried by its bones)
    for (const f of this.posedWatchers) f(p);
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    if (!was) this.clearSlopes();
    const u = this.expr;
    u.uPosed.value = p ? 1 : 0;
    if (p) { u.uPoseHead.value.copy(p.head); u.uPoseHeadInv.value.copy(p.head).invert(); }
    this.headYaw = neckYaw(p?.street);
    // (a pose its worker finished, a crowd's (finish.ts): its bounds and its layer's shape made there with the setup it
    // names; the shoes took it as pressed. Bounds made before a press done here (the shoes' setup not there yet), or
    // a shape with an older setup, are made here)
    const fin = p?.finished;
    if (fin && (fin.shoes >= 0 || !this.onDrawPosed)) {
      const b = fin.bounds;
      (g.boundingBox ??= new THREE.Box3()).min.set(b[0], b[1], b[2]);
      g.boundingBox.max.set(b[3], b[4], b[5]);
      (g.boundingSphere ??= new THREE.Sphere()).center.set(b[6], b[7], b[8]);
      g.boundingSphere.radius = b[9];
    } else {
      g.computeBoundingSphere();
      g.computeBoundingBox();
    }
    if (fin && fin.layer === this.layerVersion && (fin.shape || !this.baseShown)) this.takeLayerShape(fin.shape);
    else this.shapeBaseLayer();
    this.farNormals();
    if (was !== this.posedNow) this.placeFloor();
    const hp = this.hairPose, grp = this.hair.group;
    if (!p || p.hair === 'fit') {
      this.hairYawFit = this.headYaw;
      hp.uPosed.value = u.uPosed.value;
      hp.uPoseHead.value.copy(u.uPoseHead.value);
      hp.uPoseHeadInv.value.copy(u.uPoseHeadInv.value);
      if (p) this.hairAt.copy(p.hairHead && HAIR_HEAD.full ? p.hairHead : p.head).invert(); else this.hairAt.identity();
      grp.matrixAutoUpdate = true;
      grp.matrix.identity();
      grp.position.set(0, 0, 0); grp.quaternion.identity(); grp.scale.set(1, 1, 1);
      this.hair.bodyGroup.visible = this.bodyHairOn;
      if (this.hairFits) this.hair.fit(g.attributes.position.array as Float32Array);
    } else this.followHair(p.hairHead && HAIR_HEAD.full ? p.hairHead : p.head);
    this.needsDraw = true;
  }
  /** the hair fitted where the head was at the last fit: carried from there to `head` (the map it rides now) */
  private followHair(head: THREE.Matrix4): void {
    const grp = this.hair.group;
    grp.matrixAutoUpdate = false;
    grp.matrix.copy(head).multiply(this.hairAt);
    grp.matrixWorldNeedsUpdate = true;
    this.hair.bodyGroup.visible = false;
  }
  get posed(): boolean { return this.posedNow; }
  /** told of each pose drawn (null: the rest), its skin as drawn (the placed shoes': wardrobe/shoes.ts) */
  onDrawPosed: ((p: StagePose | null, pos: Float32Array) => void) | null = null;
  /** told of each pose drawn too (null: the rest): the worn jewellery's (wardrobe/jewellery.ts) */
  readonly posedWatchers = new Set<(p: StagePose | null) => void>();
  /** the skin as drawn changed in place (the placed shoes' edit, between poses) */
  editBody(fn: (pos: Float32Array) => void): void {
    const g = this.geo;
    if (!g) return;
    fn(g.attributes.position.array as Float32Array);
    g.attributes.position.needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    this.needsDraw = true;
  }
  /** the skin as the live cloth meets it (ADR-0043, wardrobe/live.ts): at rest (the bake's: the body the outfit is
   *  fitted to), as drawn now (posed or at rest), and its triangles; null before a bake */
  clothBody(): { rest: { pos: Float32Array; nrm: Float32Array }; now: { pos: Float32Array; nrm: Float32Array }; tri: Uint32Array; part: Uint8Array | null } | null {
    const g = this.geo, r = this.restBase;
    if (!g || !r || !this.fullIndex) return null;
    // (each vertex's region, the contract's: the live cloth's hands and forearms)
    const d = this.baseData, n = r.position.length / 3;
    let part: Uint8Array | null = null;
    if (d) {
      part = clothParts(d.src, d.contract.labels, n);
    }
    return {
      rest: { pos: r.position, nrm: r.normal },
      now: { pos: g.attributes.position.array as Float32Array, nrm: g.attributes.normal.array as Float32Array },
      tri: this.fullIndex.subarray(0, this.bodyTris),
      part,
    };
  }
  /** draw the next frame (an overlay of another's changed) */
  redraw(): void { this.needsDraw = true; }

  /** the hair's own shading lit (his three lights, hair/runtime.ts setLights): toward each of `lit` (world directions,
   *  three at most), its linear colour × intensity, and the sky's and the ground's ambient. The window's stage gives it
   *  its key, fill and rim or its sun (stage.ts placeLights); a person in another scene, that scene's (spawn.ts light) */
  lightHair(lit: readonly THREE.DirectionalLight[], sky: THREE.Color, ground: THREE.Color): void {
    const at = new THREE.Vector3();
    const dirs = lit.map((l) => l.getWorldPosition(new THREE.Vector3()).sub(l.target.getWorldPosition(at)).normalize());
    const cols = lit.map((l) => l.color.clone().multiplyScalar(l.intensity));
    this.hair.setLights(dirs, cols, sky, ground);
  }

  // ---- Rig mode's weights view (pose.ts, PosePanel.tsx's Rig): the picked street bone's share of each body vertex in
  //      Clay's heat colours, drawn over the skin on the body's own buffers (its posing, the drag and the expressions
  //      carried as the skin's are: the stage's withLive program). A child of the body, so it is hidden whenever the
  //      body is (a minor's body waits for its base layer, and the layer, outside the skin, covers it as it does the skin)
  private rigW: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; of: THREE.BufferGeometry; skin: Uint8Array } | null = null;
  private readonly rigWBone = { value: 0 };
  private rigWMat: THREE.MeshBasicMaterial | null = null;
  /** the weights of street bone `bone` (0..47, Topology.skin's order; a hand shows its fingers' too) from `skin` (the
   *  street skin: its bones and weights, `k` a vertex); null bone or skin: off */
  setRigWeights(skin: { index: Uint8Array; weight: Float32Array } | null, bone: number | null): void {
    const g = this.geo;
    if (!skin || bone === null || !g || !this.fullIndex) {
      if (this.rigW) this.rigW.mesh.visible = false;
      this.needsDraw = true;
      return;
    }
    if (!this.rigW || this.rigW.of !== g || this.rigW.skin !== skin.index) {
      if (this.rigW) { this.body.remove(this.rigW.mesh); this.rigW.geo.dispose(); }
      const n = g.attributes.position.count, k = Math.max(1, Math.round(skin.index.length / n));
      // (the first four of a vertex's influences: the street skin has four)
      const { si, sw } = rigWeights(skin.index, skin.weight, n, k);
      const geo = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) geo.setAttribute(name, a);
      geo.setAttribute('aSI', new THREE.BufferAttribute(si, 4));
      geo.setAttribute('aSW', new THREE.BufferAttribute(sw, 4));
      geo.setIndex(new THREE.BufferAttribute(this.fullIndex.slice(0, this.bodyTris), 1));
      this.rigWMat ??= this.rigWeightsMaterial();
      const mesh = new THREE.Mesh(geo, this.rigWMat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.name = 'rig-weights';
      this.body.add(mesh);
      this.rigW = { mesh, geo, of: g, skin: skin.index };
    }
    this.rigWBone.value = bone;
    this.rigW.mesh.visible = true;
    this.needsDraw = true;
  }
  private rigWeightsMaterial(): THREE.MeshBasicMaterial {
    const m = this.withLive(new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    const live = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      live.call(m, sh, r);
      sh.uniforms.uRigBone = this.rigWBone;
      sh.vertexShader = 'attribute vec4 aSI;\nattribute vec4 aSW;\nuniform float uRigBone;\nvarying float vRigW;\nvarying vec3 vRigN;\n'
        + sh.vertexShader.replace('#include <project_vertex>', `${RIG_W_VERT}\n#include <project_vertex>`);
      sh.fragmentShader = 'varying float vRigW;\nvarying vec3 vRigN;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${RIG_W_FRAG}`);
    };
    m.customProgramCacheKey = () => 'Adam-rig-weights';
    return m;
  }
  private disposeRigWeights(): void {
    if (this.rigW) { this.body.remove(this.rigW.mesh); this.rigW.geo.dispose(); this.rigW = null; }
    this.rigWMat?.dispose();
    this.rigWMat = null;
  }

  /** the head's hair drawn: on, not hidden for a while, and drawn at the body's level */
  private showHair(): void { this.hair.group.visible = this.hairOn && !this._hairHidden && headDrawnAt(this.level); }
  private _hairHidden = false;
  /** the head's hair hidden for a while (Kobina, 24 Nov 2026: "when teeth & eye tab ... is active, hide the hair
   *  temporarily if some is set"): the Teeth & Eyeball tool's eyes and cut head in sight. Kept and still fitted to each
   *  bake, so it is back as it was when the tool is put down; its lashes give the lash cards back meanwhile */
  get hairHidden(): boolean { return this._hairHidden; }
  set hairHidden(on: boolean) {
    if (on === this._hairHidden) return;
    this._hairHidden = on;
    this.showHair();
    this.hair.onChange?.();
    this.needsDraw = true;
  }

  /** the hair on show (null: none): grown in the hair's worker, then put on this body after every bake */
  setHair(order: HairOrder | null): void {
    this.hairOn = !!order;
    this.showHair();
    this.hair.setPaint(this.hairOn);
    if (order) {
      const pack = new URL(this.packUrl || '/', location.href);
      void this.hair.start(new URL('hair/', pack).href);
      this.hair.grow(order);
      if (this.geo && this.body.visible) this.hair.fit(this.fitPositions());
    }
    this.hair.onChange?.();
  }

  /** the poses are only ever followed (a crowd's person, spawn.ts: each carries the hair with the head from where it was
   *  fitted, drawPosed 'follow'): the hair is fitted on the body at rest, as at its first fit, never on a pose (fitted on
   *  one, it was carried by the head a second time); and the body's hair, hidden at every such pose, is never grown */
  followsOnly = false;
  /** what the hair is fitted on: the body as drawn, or a follower's rest */
  private fitPositions(): Float32Array {
    return this.followsOnly && this.restBase ? this.restBase.position : this.geo!.attributes.position.array as Float32Array;
  }

  /** the body's level for the hair's handshake (the model sends the orders at it: hair/lod.ts) */
  setLevel(level: BodyLevel): void {
    const was = this.level;
    this.level = level;
    this.showHair();
    this.hair.setFaceDrawn(faceDrawnAt(level));
    this.applyLevel();
    if (was !== level) this.onLevel?.(level);
  }
  /** told when the body's level changes (the Wardrobe fits the outfit at it: driver.ts) */
  onLevel: ((level: BodyLevel) => void) | null = null;

  // A switch of the body's level made in the person's body worker (a crowd's: spawn.ts; layerForm.ts): what it is made
  // from (formBody once a body, formAsk each switch), then taken in whole at the switch (takeForm), its shape coming
  // with the switch's pose, finished with a key given here (layerKey). The window never does this.
  /** what a level's form is made from that changes only with the body, or null before the layer's data and a bake are
   *  in; and the bake it was taken from (a new one: sent again) */
  formBody(): FormBody | null {
    const d = this.baseData, g = this.geo, r = this.restBase, ix = this.fullIndex;
    if (!d || !g || !r || !ix) return null;
    const j = d.contract.json.baseLayer;
    return { src: d.src, layer: d.contract.baseLayer, pants: d.pants, iso: j.iso, offset: j.offset, vertices: g.attributes.position.count, index: ix, bodyTris: this.bodyTris, rest: r };
  }
  get formBodyKey(): object | null { return this.restBase; }
  /** what a switch to `level` asks, with the outfit fitted there (`fit`: its garments at rest, whether their legs cut the
   *  pants', its hide and the level it was fitted at; none: the outfit as it is) */
  formAsk(level: BodyLevel, fit?: { cover: CoverGarment[] | null; trim: boolean; hide: Uint32Array | null; hideLevel: BodyLevel }): FormAsk {
    return {
      level, baseWanted: this.baseWanted, pantsWanted: this.pantsWanted,
      cover: fit ? (fit.cover?.length ? fit.cover.map((g) => ({ positions: g.positions, index: g.index })) : null) : this.pantsCover?.map((g) => ({ positions: g.positions, index: g.index })) ?? null,
      trim: fit ? fit.trim : this.pantsTrim, lift: this.pantsLift,
      hide: fit ? fit.hide : this.garmentHide, hideLevel: fit ? fit.hideLevel : this.hideLevel, shoeHide: this.shoeHide,
      // (the page's `?figure=ts` carried to the body worker: its makeForm the TypeScript's too)
      ...(figureTs() ? { ts: true } : {}),
    };
  }
  /** what a form was made against besides its ask (taken only if still so): the layer wanted and built, the bake, the
   *  topology and its levels, the placed shoes' hide */
  formStamp(): unknown[] {
    return [this.baseWanted, this.pantsWanted, this.builtPants, this.restBase, this.fullIndex, this.levels, this.shoeHide, this.baseData];
  }
  /** a key for a layer made elsewhere (takeForm, the body worker's 'finish'): never one this figure has used */
  layerKey(): number { return ++this.layerSeq; }
  /** a switch made in the body worker (layerForm.ts makeForm, from formAsk with `fit`): the body's level, the outfit's
   *  cover and hide as setLevel, setPantsCover and setGarmentHide leave them, and the layer's arrays taken in, made
   *  nothing again; its shape comes with the switch's pose, finished with `key`. False, nothing done, when what it was
   *  made against (formStamp) has changed since: then the switch is made here */
  takeForm(f: LayerForm, key: number, stamp: unknown[], fit?: { cover: CoverGarment[] | null; trim: boolean; hide: Uint32Array | null; hideLevel: BodyLevel }): boolean {
    const now = this.formStamp();
    if (stamp.length !== now.length || stamp.some((x, i) => x !== now[i]) || f.pantsMode !== this.pantsMode || this.builtPants !== this.pantsMode) return false;
    const was = this.level;
    this.level = f.level;
    this.showHair();
    this.hair.setFaceDrawn(faceDrawnAt(f.level));
    if (fit) {
      this.pantsCover = fit.cover?.length ? fit.cover : null;
      this.pantsTrim = fit.trim;
      this.garmentHide = fit.hide;
      this.hideLevel = fit.hideLevel;
    }
    this.pantsHidden = f.hidden;
    this.pantsCut = f.cut;
    if (f.editorHid && this.garmentHide && this.hideLevel === 'editor') this.hidVerts = { mask: this.garmentHide, v: f.editorHid };
    this.buildBaseLayer(f);
    this.layerVersion = key;
    if (was !== f.level) this.onLevel?.(f.level);
    return true;
  }
  get bodyLevel(): BodyLevel { return this.level; }

  /** the body's hair on show (null: none): its strands built at once from the follicles (hair/body.ts), put on this
   *  body after every bake as the head's are */
  setBodyHair(order: BodyHairOrder | null): void {
    if (this.followsOnly) order = null;
    this.bodyHairOn = !!order;
    this.hair.bodyGroup.visible = this.bodyHairOn;
    if (order) {
      const pack = new URL(this.packUrl || '/', location.href);
      void this.hair.start(new URL('hair/', pack).href);
      if (this.geo && this.body.visible) this.hair.fit(this.geo.attributes.position.array as Float32Array);
    }
    this.hair.setBody(order);
  }

  /** a bake with no carry: the last one's lists, eye flags and seal dropped (they were another character's: with a
   *  blink's weight on, its lids and lashes would take the old offsets until the next carry) */
  clearExprCarry(): void {
    const g = this.geo;
    if (!g) return;
    for (const k of ['aExpr', 'aSeal'] as const) { (g.attributes[k].array as Float32Array).fill(0); g.attributes[k].needsUpdate = true; }
    this.setChannel('aEye', null);
    this.eyeVerts = null;
    this.expr.uEyeK.value[0] = this.expr.uEyeK.value[1] = 1;
    this.hair.carry();
    this.needsDraw = true;
  }

  /** the expressions carried onto the character baked last (a rest bake asked with `expr`): each vertex's list, the
   *  eyeballs' centres. The weights stay as they were */
  setExprCarry(c: ExprCarry): void {
    const g = this.geo;
    if (!g) return;
    (g.attributes.aExpr.array as Float32Array).set(c.offsets);
    // (the eye flags are the pack's: everyone's carry gives the same, one copy, channelBank)
    const eye = new Float32Array(g.attributes.aEye.count);
    for (let i = 0; i < eye.length; i++) eye[i] = c.eyeFlags[i];
    this.setChannel('aEye', eye);
    g.attributes.aExpr.needsUpdate = true;
    (g.attributes.aSeal.array as Float32Array).set(c.seal);
    g.attributes.aSeal.needsUpdate = true;
    const { rows: sRows, cols: sCols, stepDeg } = c.sealDims;
    this.expr.uSealAt.value.set(sRows, sCols, stepDeg[0], stepDeg[1]);
    if (c.most > EXPR_LIST) console.warn(`expressions: a vertex lists ${c.most} shapes; the shader reads ${EXPR_LIST}`);
    // (the seal's table after the lists, a texel each radius in its red)
    const texels = c.entries.length / 4, seal = c.sealTable.length, rows = Math.max(1, Math.ceil((texels + seal) / EXPR_W));
    const data = new Float32Array(EXPR_W * rows * 4);
    data.set(c.entries);
    for (let i = 0; i < seal; i++) data[4 * (texels + i)] = c.sealTable[i];
    this.expr.uSealBase.value = texels;
    const tex = new THREE.DataTexture(data, EXPR_W, rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    // (a crowd's person: the table let go here once it is on the GPU, dropUploaded)
    if (this.dropUploaded) tex.onUpdate = letGoSource;
    this.expr.uExprTex.value.dispose();
    this.expr.uExprTex.value = tex;
    for (let s = 0; s < 2; s++) this.expr.uEyeC.value[s].set(c.eyes[4 * s], c.eyes[4 * s + 1], c.eyes[4 * s + 2]);
    this.eyeCarry(c.eyeFlags);
    this.exprInfo = { entries: texels / 2, most: c.most, scale: c.scale };
    this.hair.carry();
    this.needsDraw = true;
  }

  /** a carry's eyeballs: each side's vertices (its flags: 1 the left, 2 the right) and, on the positions it was baked
   *  for, their centroid and mean spread; the centres and sizes are the carry's own (uEyeK 1) */
  private eyeCarry(flags: ArrayLike<number>): void {
    const g = this.geo;
    if (!g) return;
    const v = eyeLists(flags);
    if (!v) { this.eyeVerts = null; return; }
    this.eyeVerts = v;
    const p = g.attributes.position.array as Float32Array, R = this.eyeRef;
    for (let s = 0; s < 2; s++) {
      R.r[s] = eyeSpreadAt(v[s], p, R.m[s]);
      R.c[s].copy(this.expr.uEyeC.value[s]);
      this.expr.uEyeK.value[s] = 1;
    }
  }

  /** the eyeballs as drawn now (the positions and the drag's slopes, at rest): each centre carried as its eyeball's
   *  centroid moved and its spread scaled from the carry's; nothing while posed (the carry's, in the rest frame) or
   *  without a carry. Some thousand vertices, at a live set or a drag's change, not a frame */
  private trackEyes(): void {
    const g = this.geo, v = this.eyeVerts;
    if (!g || !v || this.posedNow) return;
    const p = g.attributes.position.array as Float32Array, R = this.eyeRef, E = this.expr;
    const up = this.live.uUp.value, down = this.live.uDown.value;
    const su = up ? g.attributes.liveUp.array as Float32Array : null, sd = down ? g.attributes.liveDown.array as Float32Array : null;
    for (let s = 0; s < 2; s++) {
      const r = eyeSpread(v[s], p, su, sd, up, down, _eyeM);
      const k = R.r[s] > 1e-9 && r > 1e-9 ? r / R.r[s] : 1;
      // (the carry's centre kept where it sat against the eyeball's centroid, at the eyeball's size now)
      E.uEyeC.value[s].copy(R.c[s]).sub(R.m[s]).multiplyScalar(k).add(_eyeM);
      E.uEyeK.value[s] = k;
    }
    this.needsDraw = true;
  }

  /** the shapes' weights (expressions.json's order; the rest 0), and the looks they make */
  setExpression(w: ArrayLike<number>): void {
    const u = this.expr.uExprW.value;
    let same = true;
    for (let i = 0; i < EXPR_MAX; i++) {
      const x = i < w.length ? w[i] : 0;
      if (u[i] !== x) { u[i] = x; same = false; }
    }
    if (same) return;
    const turn = [[0, 0], [0, 0]];
    for (const l of this.looks) {
      const x = l.shape < w.length ? w[l.shape] : 0;
      const s = l.eye === 'l' ? 0 : 1;
      turn[s][0] += x * l.yawDeg;
      turn[s][1] += x * l.pitchDeg;
    }
    for (let s = 0; s < 2; s++) eyeMatrix(turn[s][0], turn[s][1], this.expr.uEyeR.value[s]);
    this.applyWrinkles();
    this.setAt = performance.now();
    this.needsDraw = true;
  }

  /** a channel of the body set to `data` (zeros with null), shared with everyone whose is the same (channelBank), on
   *  the body's geometry and on every level's that drew the old one */
  setChannel(name: string, data: Float32Array | null): void {
    const g = this.geo, was = g?.attributes[name] as THREE.BufferAttribute | undefined;
    if (!g || !was) return;
    this.swapChannel(name, was, bankedChannel(name, was.itemSize, was.count, data));
  }
  /** a channel of the body to write where it is: the shared one copied first (the person's own from then on) */
  private ownChannel(name: string): THREE.BufferAttribute {
    const g = this.geo!, was = g.attributes[name] as THREE.BufferAttribute;
    if (!banked.has(was)) return was;
    const a = new THREE.BufferAttribute((was.array as Float32Array).slice(), was.itemSize).setUsage(THREE.DynamicDrawUsage);
    this.swapChannel(name, was, a);
    return a;
  }
  private swapChannel(name: string, was: THREE.BufferAttribute, a: THREE.BufferAttribute): void {
    if (a === was) return;
    this.geo!.setAttribute(name, a);
    for (const e of this.levelGeos.values()) if (e.geo.attributes[name] === was) e.geo.setAttribute(name, a);
    this.needsDraw = true;
  }

  /** a live set: its base, and its slopes; the drag is then measured from the parameter's value it was made at */
  setLive(l: Live): void {
    const g = this.geo;
    if (!g) return;
    const n = l.position.length;
    (g.attributes.position.array as Float32Array).set(l.position);
    (g.attributes.normal.array as Float32Array).set(l.normal);
    const names = ['liveUp', 'liveDown', 'liveNUp', 'liveNDown'];
    names.forEach((name, k) => {
      const a = this.ownChannel(name);
      (a.array as Float32Array).set(l.slopes.subarray(k * n, (k + 1) * n));
      a.needsUpdate = true;
    });
    this.trackEyes();
    // (the hair on the live set's base, and the slopes of the skin it is on)
    if (this.hairFits) { this.hair.fit(g.attributes.position.array as Float32Array); this.hair.carry(); }
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    this.needsDraw = true;
  }

  private clearSlopes(): void {
    const g = this.geo;
    if (!g) return;
    // (back to the zeros everyone has: the person's own copies let go)
    for (const name of ['liveUp', 'liveDown', 'liveNUp', 'liveNDown']) this.setChannel(name, null);
    this.drag(0);
  }

  /** the drag: the parameter's distance from the live set's value */
  drag(dc: number): void {
    const up = Math.max(dc, 0), down = Math.min(dc, 0);
    if (up === this.live.uUp.value && down === this.live.uDown.value) return;
    this.live.uUp.value = up;
    this.live.uDown.value = down;
    this.trackEyes();
    this.setAt = performance.now();
    this.needsDraw = true;
  }

  /** the body's height, neck, a hand and the feet's spread, for the framings */
  private measure(p: Float32Array): void {
    this.bounds = measure(p);
    // (the lights aim at the body's middle, and their shadow's box is sized by its height: a child's or an adult's)
    this.placeLights();
  }

  /** the eyes' part's middle (its triangles' corners' mean), or null without one */
  protected eyesMiddle(): THREE.Vector3 | null {
    const g = this.geo, k = this.parts.findIndex((p) => p.kind === 'eyes');
    if (!g || k < 0 || !g.index || !g.groups[k + 1]) return null;
    const gr = g.groups[k + 1];
    return groupMiddleTs(g.attributes.position.array as Float32Array, g.index.array, gr.start, gr.count);
  }

  get look(): Look { return this._look; }
  set look(l: Look) {
    this._look = l;
    this.applyMaterials();
    this.onLook?.(l);
  }
  /** told when the look changes (the Wardrobe's garments follow it: wardrobe/view.ts) */
  onLook: ((l: Look) => void) | null = null;
  /** the Wardrobe's garments over the body (wardrobe/view.ts draws them) */
  readonly garments = new THREE.Group();
  /** the body's render triangles the outfit hides at the editor's level (packed, the garments' HGLD masks OR'd) */
  private garmentHide: Uint32Array | null = null;
  /** the level the outfit was fitted at (its mask's triangles are that level's) */
  private hideLevel: BodyLevel = 'editor';
  setGarmentHide(mask: Uint32Array | null, level: BodyLevel = 'editor'): void {
    this.garmentHide = mask;
    this.hideLevel = level;
    this.applyBaseLayer();
  }
  /** the body's render triangles inside the placed shoes (packed, the editor's mesh: wardrobe/shoes.ts) */
  private shoeHide: Uint32Array | null = null;
  setShoeHide(mask: Uint32Array | null): void {
    if (!mask && !this.shoeHide) return;
    this.shoeHide = mask;
    this.applyBaseLayer();
  }
  /** the body's triangles the outfit hides, as an index into the body's vertices (the Wardrobe's hidden overlay) */
  garmentHiddenIndex(): Uint32Array | null {
    const m = this.garmentHide, f = this.fullIndex;
    if (!m || !f || this.hideLevel !== 'editor') return null;
    return hiddenIndex(m, f, this.bodyTris / 3);
  }
  /** the topology: every triangle's edges over the look */
  get wireOn(): boolean { return this.wire.visible; }
  set wireOn(on: boolean) { this.wire.visible = on; this.needsDraw = true; }
  /** the triangles drawn: the body's and the parts' on show, at the level on show */
  get triangles(): number {
    const geo = this.body.geometry, mats = this.body.material;
    if (!geo.index) return 0;
    if (!geo.groups.length || !Array.isArray(mats)) return geo.index.count / 3;
    return geo.groups.reduce((n, g) => n + (mats[g.materialIndex ?? 0] === this.hidden ? 0 : g.count / 3), 0);
  }

  /** the triangles drawn for this person now, part by part, the largest kinds first as they stack (the shadow pass is
   *  not in them: it draws some of these again) */
  counts(): PartCount[] {
    const n = new Map<string, number>(), add = (name: string, t: number) => { if (t > 0) n.set(name, (n.get(name) ?? 0) + t); };
    const PARTS: Record<string, string> = { eyes: 'Eyes', teeth: 'Teeth', tongue: 'Tongue', lashes: 'Lash cards' };
    const HAIR: Record<string, string> = { 'hair-cards': 'Hair', 'hair-strands': 'Hair', 'hair-face-strands': 'Brows, lashes, beard', 'hair-body-strands': 'Body hair' };
    this.root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m === this.wire) return;
      const g = m.geometry as THREE.BufferGeometry & { instanceCount?: number };
      if (m === this.body) {
        const mats = m.material;
        if (!g.groups.length || !Array.isArray(mats)) { add('Head and body', (g.index?.count ?? 0) / 3); return; }
        for (const r of g.groups) if (mats[r.materialIndex ?? 0] !== this.hidden) add(r.materialIndex ? PARTS[this.parts[r.materialIndex - 1]?.kind] ?? 'Face parts' : 'Head and body', r.count / 3);
        return;
      }
      const all = g.index?.count ?? g.attributes.position?.count ?? 0, inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : (g as unknown as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? g.instanceCount ?? 1 : 1;
      const t = Math.round(Math.max(0, Math.min(g.drawRange.count, all - g.drawRange.start)) / 3 * inst), up = m.parent?.name ?? '';
      if (m === this.baseMesh) add('Base layer', t);
      else if (HAIR[m.name]) add(HAIR[m.name], t);
      else if (m.name.startsWith('garment ')) add(m.name.slice(8), t - (g.userData.folded ?? 0));
      else if (up === 'placed shoes') add('Shoes', t);
      else add(up === 'jewellery' || m.parent?.parent?.name === 'jewellery' ? 'Jewellery' : 'Other', t);
    });
    return [...n].map(([name, triangles]) => ({ name, triangles: Math.round(triangles) }));
  }

  /** the person's own work each frame (`dt` in seconds): the hair's gravity and wind, the wet drying, the dirt
   *  settling. True when it needs drawing (moved from HumanStage.draw, 6 Dec 2026) */
  update(dt: number): boolean {
    // the air on the person: the world's one wind (src/core/wind.ts) turned into its own space by the root's turn
    // (the hair's and the live cloth's, so both blow the way it really goes; Kobina, 7 Dec 2026)
    const air = this.air;
    if (wind.speed > 0) {
      windToward(_toward);
      this.root.getWorldQuaternion(_rootQ).invert();
      air.set(_toward.x * wind.speed, 0, _toward.z * wind.speed).applyQuaternion(_rootQ);
    } else air.set(0, 0, 0);
    // the hair's gravity and wind (hair/runtime.ts update): "down" follows the head's turn now; the cards' frame is
    // the head's turn when they were last fitted
    if (this.hair.group.visible) {
      const now = this.expr.uPosed.value ? this.expr.uPoseHead.value as THREE.Matrix4 : null, fit = this.hairPose.uPosed.value ? this.hairPose.uPoseHead.value : null;
      if (now) now.decompose(_hp, _hqNow, _hs); else _hqNow.identity();
      if (fit) fit.decompose(_hp, _hqFit, _hs); else _hqFit.identity();
      // (the head's turn on the shoulders, at the levels whose hair shows it: HAIR_TURN_AT)
      if (this.hair.update(dt, _hqNow, _hqFit, HAIR_TURN_AT[this.level] ? this.headYaw - this.hairYawFit : 0)) this.needsDraw = true;
    }
    // (drying, at its pace: the levels toward dry with no rain, no water and no work)
    if (this.wetDrying > 0 && this.wet && this.wetSim.step(Math.min(dt, 0.1) * this.wetDrying, { exertion: 0, rain: 0, water: 0 })) { this.applyWet(); this.onWetStep?.(); }
    // (the dirt's: what it is in settling, drying and ageing; the rain and the water it stands in wash it)
    if (this.dirtPace > 0 && this.dirty && this.dirtSim.step(Math.min(dt, 0.1) * this.dirtPace, { dust: 0, work: 0, mud: 0, speed: 0, sand: 0, sweat: 0, rain: this.wetSim.skin.rain, water: this.wetSim.skin.soak > 0.5 ? this.wetSim.skin.line : 0 })) { this.applyDirt(); this.onDirtStep?.(); }
    return this.needsDraw;
  }

  /** the person made ready for a render from `camera`: the dirt placed, the body's hair by the camera's distance,
   *  a minor held until the base layer is in. afterRender puts back what this hid (moved from HumanStage.draw) */
  beforeRender(camera: THREE.Camera): void {
    // (a grow's buffers sent ahead of showing it, a share this frame: hair/runtime.ts stage)
    this.hair.pumpStage();
    this.sendBody();
    if (this.dirty) this.dirtPlaced();
    // (the body's hair only with the camera very close to the body: BODY_HAIR_ON)
    const bg = this.geo?.boundingBox;
    if (this.hair.bodyGroup.visible && bg) {
      this.body.updateMatrixWorld();
      const d = _bodyBox.copy(bg).applyMatrix4(this.body.matrixWorld).distanceToPoint(camera.position);
      this.bodyHairClose = d < (this.bodyHairClose ? BODY_HAIR_OFF : BODY_HAIR_ON);
    }
    const hairFar = this.hair.bodyGroup.visible && !this.bodyHairClose;
    if (hairFar) this.hair.bodyGroup.visible = false;
    // (a minor is never drawn without the base layer: until it is in, the body and its hair wait)
    const hold = this.baseWanted && !this.baseSkin && this.body.visible;
    // (a far stand-in drawing the person (standIn): the body, its layer and its hair not drawn, released or being made
    // again; its clothes and shoes are)
    const stand = this.standIn;
    const was = this.renderWas;
    was[0] = this.wire.visible; was[1] = this.hair.group.visible; was[2] = this.hair.bodyGroup.visible; was[3] = this.body.visible; was[4] = this.baseMesh.visible;
    if (hold || stand) this.body.visible = this.wire.visible = this.hair.group.visible = this.hair.bodyGroup.visible = false;
    if (stand) this.baseMesh.visible = false;
    const r = this.renderState;
    r.hold = hold; r.hairFar = hairFar; r.stand = stand;
    this.rendering = r;
  }
  private readonly renderWas = [false, false, false, false, false];
  private readonly renderState = { hold: false, hairFar: false, stand: false };
  private rendering: { hold: boolean; hairFar: boolean; stand: boolean } | null = null;
  afterRender(): void {
    const r = this.rendering;
    if (!r) return;
    this.rendering = null;
    const { hold, hairFar, stand } = r, was = this.renderWas;
    if (stand) { [this.wire.visible, this.hair.group.visible, this.hair.bodyGroup.visible, this.body.visible, this.baseMesh.visible] = was; }
    else if (hold) { this.body.visible = true; [this.wire.visible, this.hair.group.visible, this.hair.bodyGroup.visible] = was; }
    if (hairFar) this.hair.bodyGroup.visible = true;
  }

  // ---- the shared far body (farBody.ts; Adam at scale, 13 Dec 2026, Kobina: "at some LODS I believe body can be
  //      shared/referenced or instances to save memory"): at the far level a person is drawn by a stand-in, its
  //      variant's far rest shared by everyone of it, and lets its own full-size body go until it comes nearer
  /** a stand-in draws the person (spawn.ts): its own body, base layer and hair are not drawn */
  standIn = false;
  /** what a stand-in for the body at the far level takes from it (farBody.ts), in the level's own vertices (`local`:
   *  each render vertex's, -1 none): the far level's triangles as drawn now (the outfit's and the shoes' hides out, the
   *  hidden ones left out) and the far paint at each vertex; and its base layer's, when the level draws it: the layer's
   *  triangles as drawn, the shape's offset from the skin at each vertex (the layer shaped over the street rest the
   *  GPU's skinning draws, less that rest), its normals and its hem field, and the cut and band it is drawn with. Null
   *  when the body is not drawn at the far level skinned on the GPU */
  farParts(local: Int32Array): FarParts | null {
    const g = this.geo, e = this.levelGeos.get('far'), l = this.levels.find((x) => x.name === 'far');
    const c = e?.geo.attributes.color;
    if (this.level !== 'far' || !this.gpu || !g || !e?.geo.index || !l || !c || this.body.geometry !== e.geo) return null;
    const own = (src: ArrayLike<number>): Uint16Array | null => {
      const ix = new Uint16Array(src.length);
      let n = 0;
      for (let i = 0; i < src.length; i += 3) {
        // (a hidden triangle is collapsed onto its first corner: applyBaseLayer, hideLayer)
        if (src[i] === src[i + 1] && src[i] === src[i + 2]) continue;
        const p = local[src[i]], q = local[src[i + 1]], r = local[src[i + 2]];
        if (p < 0 || q < 0 || r < 0) return null;
        ix[n++] = p; ix[n++] = q; ix[n++] = r;
      }
      return ix.slice(0, n);
    };
    const index = own(e.geo.index.array);
    if (!index) return null;
    const R = l.render, col = c.array as Float32Array, colour = new Float32Array(3 * R.length);
    for (let i = 0; i < R.length; i++) { const v = 3 * R[i]; colour[3 * i] = col[v]; colour[3 * i + 1] = col[v + 1]; colour[3 * i + 2] = col[v + 2]; }
    let layer: FarParts['layer'] = null;
    const lg = e.layer, lp = lg?.attributes.position, ln = lg?.attributes.normal, lb = lg?.attributes.aBase;
    if (this.baseMesh.visible && this.baseMesh.geometry === lg && lg?.index && lp && ln && lb) {
      const lix = own(lg.index.array);
      if (!lix) return null;
      if (lix.length) {
        const rest = g.attributes.position.array as Float32Array, pa = lp.array as Float32Array, na = ln.array as Float32Array, ba = lb.array as Float32Array;
        const offset = new Float32Array(3 * R.length), normal = new Float32Array(3 * R.length), base = new Float32Array(R.length);
        for (let i = 0; i < R.length; i++) {
          const v = R[i];
          for (let k = 0; k < 3; k++) { offset[3 * i + k] = pa[3 * v + k] - rest[3 * v + k]; normal[3 * i + k] = na[3 * v + k]; }
          base[i] = ba[v];
        }
        const band = this.baseU.uLayerBand.value;
        layer = { index: lix, offset, normal, base, iso: this.baseU.uLayerIso.value, band: [band.x, band.y, band.z] };
      }
    }
    return { index, colour, layer };
  }
  /** what the full-size body holds on the GPU let go while a stand-in draws the person (farBody.ts): the buffers of
   *  its geometry, its levels' and its base layer's (the channels shared with others kept: banked). Its arrays stay on
   *  the page, made as they were, so it is drawn again as it was, its buffers sent again at its first draw (about what
   *  a switch's frame costs). Kept, measured 13 Dec 2026: the page's arrays (let go, a wake remade them: setTopology
   *  and setBase, 22 to 39 ms on the main thread a person) and the expressions' table (4.1 MB on the GPU; sent back,
   *  15 to 20 ms a person on ANGLE Metal, in whatever frame it went) */
  releaseGpu(): void {
    const free = (g: THREE.BufferGeometry | null | undefined) => {
      if (!g) return;
      const kept: [string, THREE.BufferAttribute][] = [];
      for (const [k, a] of Object.entries(g.attributes)) if (banked.has(a as THREE.BufferAttribute)) { kept.push([k, a as THREE.BufferAttribute]); g.deleteAttribute(k); }
      g.dispose();
      for (const [k, a] of kept) g.setAttribute(k, a);
    };
    free(this.geo);
    for (const e of this.levelGeos.values()) { free(e.geo); free(e.layer); }
    free(this.baseGeo);
    this.needsDraw = true;
  }

  dispose(): void {
    this.disposeRigWeights();
    shapeLayerDrop(this.shapeId);
    this.hair.dispose();
    if (this.geo) dropGeometry(this.geo);
    for (const m of [this.skinMat, this.clayMat, this.normalMat, this.wireMat, this.depthMat, this.hidden, this.baseMat, this.baseDepth, ...this.partMats]) m.dispose();
    this.wetTex.value?.dispose();
    for (const m of this.partMats) disposeOwn((m as THREE.MeshStandardMaterial).map);
    this.expr.uExprTex.value.dispose();
    disposeOwn(this.wr.uWrAt.value);
    disposeSkinTemplates(this.sk);
    for (const k of ['uSkLut', 'uSkZones', 'uSkDetN', 'uSkDetC', 'uSkSss', 'uSkFace', 'uSkLipF', 'uSkLipD'] as const) disposeOwn(this.sk[k].value);
  }
}
