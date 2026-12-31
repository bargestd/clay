// The one way detail fades into the distance (CLAUDE.md, "No texture is ever seen repeating", rule 2; Kobina, 5 Dec
// 2026: "distance fade with a mask (a concept I want us to implement as a generic thin and use to define how things
// like grass, trees, buildings, texture, etc. fidelity, fade into the distance.)").
//
// Each kind of detail has a near distance it holds to and a far one it is gone by, and a line between them that a mask
// fixed to the world moves about, nearer here and farther there, so the fade never reads as a ring round the camera.
// The caller gives the mask (0..1, a noise it already has at that point, low in frequency against the span: the ground's
// border noises, the roads' patch noise); a mask of 0.5 is the plain line. Beyond the far distance the caller stops the
// work (no fetch, no pass) and a form that does not repeat carries the look (the ground's photograph, the road's own
// colour and wear).
//
// The table is the place to read and set how far each detail reaches. Quality.fade scales every distance but the
// splat's, which is Quality.splatFar (the preset's cap on the ground's textures), at load. Shaders read it as one
// uniform array (uFade, a vec4 a kind: near, far, the line's reach either way, 0) indexed by constants (FADE_GLSL), and
// CPU code (trees, buildings, grass: the next users) through fadeAt.

import * as THREE from 'three';

/** a kind of detail: near (m) it holds to, far (m) it is gone by, at Quality.fade 1; mask: how far the world's mask
 *  moves the line either way, as a part of far - near */
export interface FadeKind { near: number; far: number; mask: number }

/** every kind, in the order of the shader's array (FADE_<NAME> in FADE_GLSL) */
export const FADE = {
  /** the ground's scans over its photograph (src/render/terrain.ts): from 0.6 of Quality.splatFar to it */
  splat: { near: 0, far: 0, mask: 0.3 },
  /** the ground's scan again at five times its scale, the grain at your feet */
  grain: { near: 3.5, far: 11, mask: 0.45 },
  /** the ground's scans' relief and shade at more than their strength close up */
  scanNear: { near: 25, far: 140, mask: 0.35 },
  /** the ground scans' own colour over the photograph's */
  scanColour: { near: 45, far: 140, mask: 0.35 },
  /** grass blades' streaks over the ground and the roads' verges */
  blades: { near: 18, far: 75, mask: 0.4 },
  /** the ground's own noises over the scans (terrain.ts gdK: grit, damp, dust at every scale) */
  groundNoise: { near: 300, far: 700, mask: 0.3 },
  /** the look painted in the editor (wet, leaves, dust, bumps), on the ground and the roads */
  painted: { near: 400, far: 900, mask: 0.3 },
  /** the road scan again at four times its scale (src/render/roadMaterial.ts nearF) */
  roadGrain: { near: 5, far: 22, mask: 0.45 },
  /** the road scans' close look, giving way to their far one (roadMaterial.ts farF, faded in where this fades out) */
  roadNear: { near: 40, far: 160, mask: 0.35 },
  /** the roads' fallen leaves: their heaps' body, the leaf-litter scan (the loose leaves on it go a few metres out,
   *  by their size on screen: roadMaterial.ts ROAD_LEAVES); the trees' canopy tiles are kept this far and 300 m more
   *  (src/render/canopyAtlas.ts) */
  leaves: { near: 150, far: 400, mask: 0.35 },
  /** the fallen leaves' sheet (src/render/leaves.ts), over the ground where they are too far to be drawn one by one:
   *  from 0.6 of Quality.leafFar to it (setFadeReach) */
  leafSheet: { near: 0, far: 0, mask: 0.35 },
  /** the road markings' close look (roadMaterial.ts paintOn and the paint's raised edges: the road's stones through
   *  worn paint, the grime in its hollows, its edge towards the eye, its rounded sides); Kobina, 5 Dec 2026: "the
   *  fidelity should be visible from about 40 metres away at any angle, until lower fidelity starts showing". Within
   *  it, each part is filtered by what the pixels can show (the scan's mip, the line's width on the screen) */
  markings: { near: 40, far: 60, mask: 0.35 },
  /** the street people's fabrics (Adam's scans on the close level's garments, src/npc/materials.ts): gone before the
   *  close level gives way to the near one (13 m on High, 20 m on Ultra), so the switch shows no change; no mask (a
   *  person walks through it, so no ring can form) */
  cloth: { near: 7, far: 12, mask: 0 },
  /** aged concrete (src/surface/glsl.ts, Quality.concrete): the library's scan, then its mean colour with the broad
   *  patches, runs and growth over it */
  conc: { near: 90, far: 260, mask: 0.35 },
  /** its fine parts: the algae's and moss's own scan (their colour stays beyond) */
  concFine: { near: 45, far: 120, mask: 0.35 },
  /** its cracks and spalls (the library's stamps) and joints */
  concStamps: { near: 35, far: 90, mask: 0.35 },
  /** stone pitching's and riprap's stones (src/surface/stone.ts, Quality.stone): each its own scanned face, its joint
   *  and the mortar's scan; beyond, their average with the mortar (by then a stone is about two pixels) */
  stone: { near: 60, far: 150, mask: 0.35 },
  /** their depth (the march through them): from 0.6 of Quality.stoneReliefFar to it (setFadeReach) */
  stoneRelief: { near: 0, far: 0, mask: 0.3 },
  /** the roofs' parallax (src/render/materials.ts ROOF_BODY): from 0.6 of Quality.roofDepth to it (setFadeReach); the
   *  mask is the building's seed, so the line falls house by house */
  roofDepth: { near: 0, far: 0, mask: 0.3 },
  /** the roofs' self-shadow toward the sun: from 0.6 of Quality.roofShadow to it */
  roofShadow: { near: 0, far: 0, mask: 0.3 },
  /** the telecom masts' surfaces (src/render/masts.ts): chipped paint, galvanising, concrete, each its own scan; a tube
   *  is a few pixels wide beyond */
  mast: { near: 22, far: 55, mask: 0.3 },
  /** thatch's scanned straw (src/surface/thatch.ts, Quality.thatch); beyond, its bundles, courses and weather in the
   *  straw's mean colour (a straw is far under a pixel by then) */
  thatch: { near: 16, far: 48, mask: 0.35 },
  /** the straw's depth (the march through it): from 0.6 of Quality.thatchFar to it (setFadeReach) */
  thatchRelief: { near: 0, far: 0, mask: 0.3 },
  /** stacked ledgestone (src/surface/ledge.ts), its scanned stones; beyond, their mean (a course is a pixel or two by
   *  then). Its depth goes with thatchRelief: one array, one set of knobs */
  ledge: { near: 45, far: 110, mask: 0.3 },
  /** the beach bars' boards, canes and weaves (src/surface/bar.ts, Quality.barTex): the scans' slopes; their colour
   *  stays, small enough by then to be its own mean */
  bar: { near: 14, far: 34, mask: 0 },
} satisfies Record<string, FadeKind>;

export type FadeName = keyof typeof FADE;
const NAMES = Object.keys(FADE) as FadeName[];
export const FADE_N = NAMES.length;

/** the shader's array, shared by every material that reads it (one object: set once at load) */
export const fadeUniform = { value: NAMES.map(() => new THREE.Vector4(0, 1, 0, 0)) };

let scale = 1;

/** set the table's distances for the preset: `fade` (Quality.fade) scales them, `splatFar` (Quality.splatFar) is the
 *  splat's far. Called once at load, before the materials compile */
export function setFade(fade: number, splatFar: number): void {
  scale = fade;
  NAMES.forEach((n, i) => {
    const k = FADE[n];
    const near = n === 'splat' ? splatFar * 0.6 : k.near * fade, far = n === 'splat' ? splatFar : k.far * fade;
    fadeUniform.value[i].set(near, far, k.mask * (far - near), 0);
  });
}

/** the splat's reach alone (the terrain's own option, `__accra.setTerrain({ splatFar })` included) */
export function setFadeSplat(splatFar: number): void {
  const i = NAMES.indexOf('splat'), k = FADE.splat;
  fadeUniform.value[i].set(splatFar * 0.6, splatFar, k.mask * splatFar * 0.4, 0);
}

/** a kind whose reach is a Quality field of its own (stoneRelief: Quality.stoneReliefFar): from 0.6 of far to far */
export function setFadeReach(name: FadeName, far: number): void {
  const i = NAMES.indexOf(name), k = FADE[name];
  fadeUniform.value[i].set(far * 0.6, far, k.mask * far * 0.4, 0);
}

/** the splat's reach as set now (the editor's Ground row reads it) */
export function fadeSplat(): number {
  return fadeUniform.value[NAMES.indexOf('splat')].y;
}

/** how much of a kind of detail is left at dist (m), the line moved by m (0..1, a noise fixed to the world): 1 near,
 *  0 far, the same curve as the shader's fadeK */
export function fadeAt(name: FadeName, dist: number, m = 0.5): number {
  const k = FADE[name];
  const near = k.near * scale, far = k.far * scale;
  const d = dist + (m - 0.5) * 2 * k.mask * (far - near);
  const t = Math.min(1, Math.max(0, (d - near) / Math.max(far - near, 1e-6)));
  return 1 - t * t * (3 - 2 * t);
}

/** GLSL: uFade, the kinds' indices (FADE_GRAIN, ...) and fadeK(uFade[FADE_X], dist, mask) */
export const FADE_GLSL = /* glsl */ `
  ${NAMES.map((n, i) => `#define FADE_${n.replace(/[A-Z]/g, (c) => '_' + c).toUpperCase()} ${i}`).join('\n  ')}
  uniform vec4 uFade[${FADE_N}];
  // how much of a detail is left at dist: 1 to its near distance, 0 from its far one, the line moved either way by
  // the world's mask m (0..1)
  float fadeK(vec4 f, float dist, float m) { return 1.0 - smoothstep(f.x, f.y, dist + (m - 0.5) * 2.0 * f.z); }
`;
