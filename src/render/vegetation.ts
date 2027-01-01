// Vegetation (M8): the trees and shrubs of the city, drawn at whatever each is worth on screen.
//
// The trees are Eden Tree's (wasm/accra-trees; Kobina, 11 Dec 2026: "now let's get them in the game. I want to see the
// tree as I see them in the playground"): every kind of the plant playground at each of its sizes, worn in each of its
// looks (tools/veg/treebake.mjs, src/veg/eden.gen.ts), their leaves the playground's photographed twigs, their barks
// its scans. Where a tree stands, its kind and size are dealt (src/veg/dealt.ts) and its model rides in its record's
// scale. Each part of every model lies in one buffer (the bake merges them), and a rung's part is drawn for every model
// in view in one call (WEBGL_multi_draw, a draw a model; or one draw a model where the extension is missing): each
// draw's instances are read from the lists' textures where the selector wrote its model's records (VEG_MD), so the
// draws do not grow with the hundred-odd models.
//
// The ladder, chosen by a plant's height on screen in pixels (never by distance alone):
//   cards     the leaf-card canopy and the trunk's mid mesh            one draw a part for every model in view
//   mid       a crown of fewer, larger cards, the far trunk            "
//   far       the crown's fewest cards                                 "
//   impostor  two triangles facing the camera, shaded as an ellipsoid  one draw a block of 16,384 plants
// The first three are lists the selector (wasm/accra-veg, Rust, in its own worker) writes when the camera has moved or
// turned enough; each rung has a cap from the preset, and when a cap is reached its pixel threshold rises, so the nearest
// plants keep the rung and the rest step down. The impostors are vertices the worker packs into blocks, a run a chunk; it
// lists the runs in view and a block draws them in one call; their vertex shader drops the ones that are under a couple
// of pixels or that a crown is standing in for.
//
// Nothing about a plant is computed, copied or kept on the main thread: this file's work there is WebGL (buffers,
// textures and programs made, the worker's buffers handed to the GPU) and a few uniforms a frame.
// Between rungs a plant cross-fades by a screen-door dither on the same pixel height, so nothing pops.
//
// Inside the card rung the level of detail is continuous: every card has a rank, a plant shows the share of its cards
// its size on screen calls for (spread evenly through the crown) and the rest shrink to nothing in the vertex shader,
// the survivors growing to keep the crown as dense. And only the side of a crown that faces the camera keeps its
// deepest cards: those on the far side, behind the near cards, are shrunk away too.
//
// Cost (perf-gate): `Quality.veg*`. Nothing here runs, loads or draws when `vegRadius` is 0.
import * as THREE from 'three';
import { mainCull } from './mainCull';
import { missed } from './firstDraws';
import type { Quality } from '../core/quality';
import { SEA_BREEZE, wind, windToward } from '../core/wind';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { fetchContainer, type Container } from '../data/container';
import { memory, textureBytes } from '../stream/memory';
import type { Attached, Cell } from '../stream/streaming';
import { vegFarVerts, vegRadiusAt, type VegHost } from '../veg/layer';
import { VEG_BEND_STEP, VEG_STEM } from '../veg/species';
import { VEG_TREE_GEO, VEG_TREE_MODELS } from '../veg/eden.gen';
import { VEG_MODEL_STEP } from '../veg/dealt';
import type { GenChunkResult } from '../workers/protocol';
import { VEG_H, VEG_HEAD, VEG_HIDE_H, VEG_HIDE_W, VEG_MODEL_MAX, VEG_TREE_LISTS, type VegAnswer, type VegRequest } from '../veg/wire';
import { N_SHRUB, SHRUB_BANANA, SHRUB_FLOWERS, SHRUB_MODELS, SHRUB_SCALE, SHRUB_SP, shrubPalette } from '../veg/shrubs';
import { SHRUB_MODEL_INFO, SHRUB_SHAPE_TRIS } from '../veg/shrubs.gen';
import { SHRUB_FAR, SHRUB_FAR_UP } from '../veg/shrubFar.gen';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from './materials';
import { shrubMaterial, shrubPaletteTexture } from './shrubs';
import type { CanopyAtlas } from './canopyAtlas';
import { FADE } from './fade';
import { loadKtx2 } from './ktx2';
import { IMPOSTOR_GLSL } from './treeImpostor';
import { VEG_IMP, VEG_IMP_CELL, VEG_IMP_GRID } from '../veg/treeimp.gen';
import { OWN_IMP } from '../veg/treeimpOwn.gen';
import { PALM_LOOK } from '../veg/palms.gen';

/** the tree models drawn (src/veg/eden.gen.ts), and as many as a record's scale can carry (the selector's lists) */
const N_TREE = VEG_TREE_MODELS.length, N_MODEL = VEG_MODEL_MAX;
/** the selector's lists: a tree model's four (model * 4 + rung), then a shrub kind's two (near, far) */
const N_TREE_LIST = VEG_TREE_LISTS;
/** a near shrub shows every leaf from this height on screen (px) */
const SHRUB_FULL = 300;
/** the game's trees struck (swaying) and knocked down (not drawn where they stood) the shaders hear of at once */
const HITS = 4, GONE = 32;
const R_CARD = 0, R_MID = 1, R_FAR = 2, R_SHADOW = 3, N_RUNG = 4;
/** fade band: a rung cross-fades over this share of its threshold on each side */
const BAND = 0.1;
/** share kept beyond the band for the camera's travel between two selections */
const KEEP = 0.05;
/** the frustum the selector culls with is this much wider than the camera's (degrees of vertical field) */
const WIDE = 14;
/** and the part of it that shows through a way out of a building, wider all round by this (of 1, the middle to the edge) */
const OUT_PAD = 0.25;
/** a full canopy's cards are all shown from this height on screen (px) */
const CLOD_FULL = 320;
/** the lists' records as a texture: this many records (texels) a row */
const REC_W = 2048, REC_SHIFT = 11;
/** a block of impostors' records textures: this many plants a row */
const FAR_W = 2048, FAR_SHIFT = 11;
/** a rung's draws at most: one a model (the draw table's width) */
const MAX_DRAWS = 128;
/** the bytes of a big texture sent to the GPU a frame while loading (textures(): 4 MB took 0.1 to 0.3 ms of the main
 *  thread, and 0.4 to 1.2 ms of the GPU) */
const STRIP_BYTES = 4 << 20;
/** an sRGB texture's byte against the budget: through ANGLE on Metal the GPU takes 1.3 to 2.3 ms a MB to write one, a
 *  linear one 0.1 to 0.3 (13 Dec 2026), so an sRGB piece is a tenth the size */
const SRGB_COST = 10;
/** each part of a tree model; every model's of a kind in one buffer (tools/veg/treebake.mjs meta.ranges) */
const PARTS = ['canopy', 'crownMid', 'crownFar', 'trunkMid', 'trunkFar'] as const;
type Part = typeof PARTS[number];
/** the model table's rows (Vegetation's constructor: a column a model); row 9 a palm's swing in the wind (palms session,
 *  12 Dec 2026: src/veg/palms.gen.ts, from the playground's palm presets); row 10 its second bark (its layer, -1 none;
 *  the share of its trees that wear it; the scale its picture is read at up the stem) and its leaves' roughness (0: the
 *  material's); row 11 its neck (the share of its stem at the top that a placement's lean curves back up to upright,
 *  0: not a palm, the lean an arc with the crown tilted on its end) (palms session, 12 Dec 2026) */
const MT_ROWS = 12;
/** a palm's swing as tuned (tools/veg/palmopts.ts WIND): x the steady turn, x the beat, x how fast, the gusts' share */
const PALM_SWING = [1, 1, 1, 0.4] as const;
/** a palm's look where its preset has not set it (palms session, 12 Dec 2026; tools/veg/palmopts.ts LOOK): the share of
 *  its trees in its second bark; its leaves' roughness (the evolveduk coconut's own fronds, from its model's map: 0.555
 *  on its leaflets, 0.35 on its stalks; the leaves were 0.75, matte); its neck, by the game's model name (palm.rs's
 *  defaults) */
const PALM_BARK2 = 0.5, PALM_GLOSS = 0.55, PALM_NECK: Record<string, number> = { palm: 0.45, royal: 0.3 };
/** the share of a leaning palm at its foot that turns from upright into its lean (wasm/accra-trees palm.rs LEAN_BASE) */
const PALM_LEAN_BASE = 0.12;

// ---------------------------------------------------------------------------------------------- shader text
export const UNIT = '0.0009765625';       // 1 / 1024: the models' positions are int16 in 1/1024 m
const f6 = (v: number) => v.toFixed(6);

/** per instance: its model, shape, turn, size on screen and where it is on the ladder. With VEG_MD (a rung's part drawn
 *  for every model at once: VEG_RUNG the rung) the instance is read from the lists' textures, by the draw's number and
 *  the instance's; otherwise from its two attributes (the shrubs, the impostors, a knocked-down tree) */
export const VERT_PARS = /* glsl */ `
  #ifdef VEG_MD
  #ifndef GL_ANGLE_multi_draw
  #define gl_DrawID _gl_DrawID
  uniform int _gl_DrawID;
  #endif
  uniform highp sampler2D uVegRec;   // the lists' records (RGBA32F, ${REC_W} a row): as aInst
  uniform highp usampler2D uVegPrm;  // their four bytes (RGBA8UI): as aPrm
  uniform highp sampler2D uVegDraw;  // R32F, ${MAX_DRAWS} x 4: where each draw's model's records start, a row a rung
  vec4 aInst; vec4 aPrm;
  void vegFetch() {
    int i = int(texelFetch(uVegDraw, ivec2(gl_DrawID, VEG_RUNG), 0).r) + gl_InstanceID;
    ivec2 t = ivec2(i & ${REC_W - 1}, i >> ${REC_SHIFT});
    aInst = texelFetch(uVegRec, t, 0);
    aPrm = vec4(texelFetch(uVegPrm, t, 0));
  }
  #elif defined(VEG_PULL)
  // (the impostors: a block's records in its two textures, a plant a texel, read by the vertex's number: a plant's
  // vertices are 2^VEG_PULL in a row)
  uniform highp sampler2D uFarRec;
  uniform highp usampler2D uFarPrm;
  vec4 aInst; vec4 aPrm;
  void vegFetch() {
    int i = gl_VertexID >> VEG_PULL;
    ivec2 t = ivec2(i & ${FAR_W - 1}, i >> ${FAR_SHIFT});
    aInst = texelFetch(uFarRec, t, 0);
    aPrm = vec4(texelFetch(uFarPrm, t, 0));
  }
  #else
  attribute vec4 aInst;      // x, ground height, z from the mesh's origin; scale + 4 * the rung of its list + ${VEG_MODEL_STEP} * its model
  attribute vec4 aPrm;       // yaw | species, tone << 3, height class << 6 | width class, bend << 3, seed << 7 | seed
  void vegFetch() {}
  #endif
  uniform vec4 uVegLod;      // pixels a metre of plant covers at a metre; fade band; time; wind
  uniform vec2 uVegRungs[4]; // a rung is drawn between these heights on screen (px): cards, mid, far, shadow casters
  uniform float uVegEdge;    // the radius vegetation is kept within now (m): plants dither out towards it
  // a tree model's measures, a column a model (Vegetation's constructor): 0 its height, clear trunk, stem's share of its
  // height, share of its twigs in flower; 1 its crown's centre, the look's u; 2 the crown's radii, the look's v; 3 its
  // bloom, bark layer; 4 the bark's tint; 5 its fruit and the share of trees showing it; 6 its leaves' mean colour, its
  // impostor's layer (-1 none); 7 the impostor's sphere; 8 the impostor's tint
  uniform highp sampler2D uVegModel;
  // shrubs (species ${SHRUB_SP}, src/render/shrubs.ts): a kind's height at scale 1, and the shrubs' own rungs (near, far; an
  // impostor's: its own place at 0)
  uniform float uShrubH[${N_SHRUB}];
  uniform vec2 uShrubRungs[2];
  // The game (src/game, Kobina, 25 Oct 2026: "just like the air move the trees, vehicle hits should shake them,
  // especially the leafy parts"; "trees don't break yet"): the last trees struck, which sway and settle, the crown most
  // and its leaves quickest; the trees knocked down, not drawn where they stood; and a knocked-down one's copy, drawn
  // where its body is (Vegetation.debris: its rung + 4 marks it, its turn a quaternion). With nothing struck or down
  // the two loops do not start (their counts are 0).
  attribute vec4 aRot;       // a knocked-down tree's turn; (0, 0, 0, 1), no buffer, for every other
  uniform vec4 uVegHitP[4];  // a tree struck: where (world x, z), when (the clock), how hard (0 .. 1)
  uniform vec2 uVegHitD[4];  // the push's way (world x, z)
  uniform int uVegHits;
  uniform vec2 uVegGone[32]; // trees knocked down (world x, z)
  uniform int uVegGoneN;
  uniform vec4 uVegGoneBox;  // their bounds (x0, z0, x1, z1): one test before the list
  varying vec2 vVegFade;
  varying vec3 vVegW;
  vec3 vgScale; vec3 vgView; float vgCos; float vgSin; float vgPx; float vgH; float vgEdge; float vgSeed; float vgSeed2; float vgTone; float vgS; int vgSp; int vgM; bool vgGone;
  float vgBend; float vgTrunk; bool vgLoose; vec3 vgShake; int vgKind; vec4 vgM0; float vgNeck;
  vec4 vegModel(int row) { return texelFetch(uVegModel, ivec2(vgM, row), 0); }
  void vegInstance() {
    vegFetch();
    // (a tree's model rides on its scale, ${VEG_MODEL_STEP} a model: src/veg/dealt.ts; under it the rung, 4 a rung, a
    // knocked-down tree's 4 more; under that its own scale, under 3. One material then draws a part on every rung)
    float md = floor(aInst.w / ${f6(VEG_MODEL_STEP)}), r = aInst.w - md * ${f6(VEG_MODEL_STEP)};
    float rk = floor(r * 0.25);
    vgS = r - rk * 4.0;
    vgLoose = rk > 3.5;
    if (vgLoose) rk -= 4.0;
    vgM = int(md + 0.5);
    float p1 = aPrm.y, p2 = aPrm.z;
    vgSp = int(mod(p1, 8.0) + 0.5);
    // (a shrub keeps its kind where a tree keeps its bend and a seed bit, five bits, and has its own rungs)
    vgKind = vgSp == ${SHRUB_SP} ? int(mod(floor(p2 / 8.0), 32.0) + 0.5) : -1;
    vec2 rung = vgKind >= 0 ? uShrubRungs[min(int(rk), 1)] : uVegRungs[int(rk)];
    vgTone = mod(floor(p1 / 8.0), 8.0);
    vgSeed = aPrm.w / 255.0; vgSeed2 = floor(p2 / 128.0);
    // the trunk's bend: ${VEG_BEND_STEP} degrees a step, towards the plant's own +x (its yaw turns it with the rest)
    vgBend = vgKind >= 0 ? 0.0 : mod(floor(p2 / 8.0), 16.0) * ${(VEG_BEND_STEP * Math.PI / 180).toFixed(7)};
    // (a palm's neck: its lean curves back up to upright under the crown, row 11; none unless it leans)
    vgNeck = vgBend > 0.0 ? texelFetch(uVegModel, ivec2(vgM, 11), 0).x : 0.0;
    float h;
    if (vgKind >= 0) {
      float hk = floor(p1 / 64.0), wk = mod(p2, 8.0);
      float ht = hk < 0.5 ? 0.86 : (hk < 1.5 ? 1.0 : (hk < 2.5 ? 1.14 : 1.3));
      float wd = 0.8 + wk * 0.0714286;
      vgScale = vec3(wd, ht, wd) * (${f6(SHRUB_SCALE)} * vgS);
      vgTrunk = 0.5; vgM0 = vec4(0.0);
      h = uShrubH[vgKind] * vgS * ht;
    } else {
      // (a tree: its model's own shape at its own scale, as the playground grew it; its height on screen the selector's)
      vgM0 = vegModel(0);
      vgScale = vec3(vgS);
      vgTrunk = max(vgM0.y * vgS, 0.5);
      h = vgM0.x * vgS;
    }
    vgH = h;
    float yaw = aPrm.x * 0.02454369;
    vgCos = cos(yaw); vgSin = sin(yaw);
    // height on screen: the same numbers the selector uses (wasm/accra-veg walk())
    vec3 wc = (modelMatrix * vec4(aInst.xyz + vec3(0.0, h * 0.6, 0.0), 1.0)).xyz;
    vec3 tc = cameraPosition - wc;
    float d = max(length(tc), 1.0);
    vgView = tc / d;
    vgPx = h * uVegLod.x / d;
    float b = uVegLod.y;
    vVegFade = vec2(smoothstep(rung.x * (1.0 - b), rung.x * (1.0 + b), vgPx),
                    1.0 - smoothstep(rung.y * (1.0 - b), rung.y * (1.0 + b), vgPx));
    vgEdge = 1.0 - smoothstep(uVegEdge * 0.8, uVegEdge * 0.96, length(tc.xz));
    vVegFade.x *= vgEdge;
    vgGone = vVegFade.x <= 0.0 || vVegFade.y <= 0.0;
    vgShake = vec3(0.0);
    if (vgLoose || (uVegHits == 0 && uVegGoneN == 0)) return;
    vec2 wb = (modelMatrix * vec4(aInst.xyz, 1.0)).xz;
    if (uVegGoneN > 0 && wb.x > uVegGoneBox.x && wb.y > uVegGoneBox.y && wb.x < uVegGoneBox.z && wb.y < uVegGoneBox.w) {
      for (int i = 0; i < 32; i++) {
        if (i >= uVegGoneN) break;
        vec2 d = wb - uVegGone[i];
        if (dot(d, d) < 0.36) { vgGone = true; vVegFade.y = 0.0; }
      }
    }
    for (int i = 0; i < 4; i++) {
      if (i >= uVegHits) break;
      vec4 hp = uVegHitP[i];
      vec2 d = wb - hp.xy;
      float r2 = dot(d, d), t = uVegLod.z - hp.z;
      if (r2 > 9.0 || t < 0.0 || t > 5.0) continue;
      float a = hp.w * exp(-1.4 * t) * (1.0 - r2 / 9.0);
      // (the sway: pushed the way it was struck, swinging back past where it stood, settling in a couple of seconds)
      vgShake.xz += uVegHitD[i] * (a * sin(t * 8.0 + 0.4));
      vgShake.y = max(vgShake.y, a);
    }
  }
  /** a knocked-down tree's turn (aRot, a unit quaternion) */
  vec3 vegRot(vec3 v) { vec3 t = 2.0 * cross(aRot.xyz, v); return v + aRot.w * t + cross(aRot.xyz, t); }
  vec3 vegTurn(vec3 v) { return vgLoose ? vegRot(v) : vec3(v.x * vgCos + v.z * vgSin, v.y, v.z * vgCos - v.x * vgSin); }
  // The trunk's bend (Kobina, 17 Oct 2026: "a trunk bend setting"): the trunk's axis an arc in the plant's x-y plane,
  // turning by vgBend over the trunk's length; everything above the trunk (the crown) rides on its end, turned with it.
  // A point at height y is moved to where the arc is at that height, its offset from the axis turned by the arc's angle
  // there. Below the ground, and with no bend, nothing moves.
  // A palm's (vgNeck > 0; Kobina, 12 Dec 2026: "no matter how a palm tree bows or become gnarly, their neck area always
  // stays up"): its stem turns from upright into a lean over its first ${PALM_LEAN_BASE} (its flare stays on the
  // ground), runs straight, and over its top vgNeck share curves back up to upright; the crown rides on its end upright,
  // only moved. The lean at the foot is the one that puts the top as far out as the arc did (vgBend / (2 - base -
  // neck), near enough), so a placement's palm stands where it stood. As palm.rs grows its own stem (leaning)
  /** the angle of the stem's axis at s along it (m), and where its axis is there */
  float vegAxis(float s, out vec2 at) {
    if (vgNeck <= 0.0) {
      float a = vgBend * s / vgTrunk, R = vgTrunk / vgBend;
      at = vec2(R * (1.0 - cos(a)), R * sin(a));
      return a;
    }
    float A = vgBend / (2.0 - ${PALM_LEAN_BASE} - vgNeck), s1 = vgTrunk * ${PALM_LEAN_BASE}, L = vgTrunk * vgNeck, s0 = vgTrunk - L;
    float r1 = s1 / A, sA = sin(A), cA = cos(A);
    if (s <= s1) { float t = A * s / s1; at = vec2(r1 * (1.0 - cos(t)), r1 * sin(t)); return t; }
    float sm = min(s, s0) - s1;
    at = vec2(r1 * (1.0 - cA) + sm * sA, r1 * sA + sm * cA);
    if (s <= s0) return A;
    float ang = A * (1.0 - min((s - s0) / L, 1.0));
    at += (L / A) * vec2(cos(ang) - cA, sA - sin(ang));
    return ang;
  }
  vec3 vegBend(vec3 q) {
    if (vgBend <= 0.0) return q;
    float s = clamp(q.y, 0.0, vgTrunk), oy = q.y - s;
    vec2 at; float a = vegAxis(s, at), ca = cos(a), sa = sin(a);
    return vec3(at.x + q.x * ca + oy * sa, at.y - q.x * sa + oy * ca, q.z);
  }
  /** a normal turned as the bend turns the point at model height y (m, before the plant's scale) */
  vec3 vegBendN(vec3 n, float y) {
    if (vgBend <= 0.0) return n;
    vec2 at; float a = vegAxis(clamp(y * vgScale.y, 0.0, vgTrunk), at), ca = cos(a), sa = sin(a);
    return vec3(n.x * ca + n.y * sa, n.y * ca - n.x * sa, n.z);
  }
  vec3 vegPlace(vec3 p) {
    vec3 q = vegBend(p * vgScale), w = vegTurn(q) + aInst.xyz;
    if (vgShake.y > 0.0) {
      // struck: the whole tree leans with the sway, more the higher, and the crown's leaves flutter quickly besides
      float hh = max(q.y, 0.0), crown = smoothstep(vgTrunk * 0.6, vgTrunk * 1.3, hh), t = uVegLod.z;
      w.xz += vgShake.xz * (hh * 0.09);
      w += vec3(sin(t * 23.0 + p.x * 7.1 + p.y * 3.3), 0.5 * sin(t * 19.0 + p.z * 6.7), cos(t * 21.0 + p.y * 5.9 + p.z * 2.1)) * (0.12 * vgShake.y * crown);
    }
    return w;
  }
  // The limbs (Kobina, 11 Dec 2026, of the old trees: one sway for the whole tree): each scaffold limb of our trees
  // (wasm/accra-trees, its id 1 to 31 baked into every vertex of its wood and every card on it) moves on its own
  // rhythm, more the farther out from the trunk, in gusts that pass over the city; wood and cards use the point they
  // hang from (a card's centre), so a card stays on its twig. The wind's way is uVegWindDir; none in still air.
  uniform vec2 uVegWindDir;
  vec3 vegLimb(vec3 p, vec3 at, float limb) {
    if (uVegLod.w <= 0.0) return p;
    float r = length(at.xz), t = uVegLod.z, ph = limb * 2.3999 + vgSeed * 6.2831853;
    float f = 1.3 + fract(limb * 0.618034) * 1.1;
    // a gust: a slow swell moving downwind over the ground
    vec2 wp = aInst.xz;
    float g = 0.55 + 0.45 * sin(t * 0.45 - dot(wp, uVegWindDir) * 0.035 + vgSeed);
    float a = uVegLod.w * g * 0.022 * r * smoothstep(0.4, 2.8, r);
    // (the wind's way in the plant's own frame: its yaw undone)
    vec2 wd = vec2(uVegWindDir.x * vgCos - uVegWindDir.y * vgSin, uVegWindDir.x * vgSin + uVegWindDir.y * vgCos);
    vec2 side = vec2(-wd.y, wd.x);
    p.xz += (wd * (0.55 + 0.45 * sin(t * f + ph)) + side * (0.35 * sin(t * f * 0.71 + ph * 1.7))) * a;
    p.y += a * 0.45 * sin(t * f * 1.37 + ph + 1.1);
    return p;
  }
  // A palm's frond (palms session; Kobina, 12 Dec 2026: "fronds just move left, right, up, down depending on wind speed
  // and direction, with their stalk fixated where it's attached"): the frond, its stalk and its rib turned whole about
  // the point it is attached at, piv (wasm/accra-trees palm.rs, Mesh::piv), never bent along its length. Swept round
  // towards downwind and lifted where it points into the wind, more in the gusts and the harder the wind blows, and
  // swinging about that on its own rhythm, side to side and up and down. Its heading is the way out from piv to the
  // card's centre cc (a frond lies in the upright plane through its attachment). None in still air
  vec3 palmSwing(vec3 p, vec3 piv, vec3 cc, float limb) {
    if (uVegLod.w <= 0.0) return p;
    // (its model's settings: x the steady turn, x the beat, x how fast it beats, how much the gusts come and go; the
    // playground's palm presets, src/veg/palms.gen.ts)
    vec4 pw = vegModel(9);
    float t = uVegLod.z, s = uVegLod.w, ph = limb * 2.3999 + vgSeed * 6.2831853;
    float g = 1.0 - pw.w + pw.w * sin(t * 0.45 - dot(aInst.xz, uVegWindDir) * 0.035 + vgSeed);
    vec2 wd = vec2(uVegWindDir.x * vgCos - uVegWindDir.y * vgSin, uVegWindDir.x * vgSin + uVegWindDir.y * vgCos);
    vec2 hv = cc.xz - piv.xz;
    float hl = length(hv);
    vec2 h = hl > 1e-3 ? hv / hl : wd;
    float face = dot(h, wd), across = h.y * wd.x - h.x * wd.y;
    float f = (2.2 + fract(limb * 0.618034) * 1.6) * (0.85 + 0.15 * min(s, 3.0)) * pw.z;
    // (radians: round about the upright towards downwind; up about the level line across the frond, the fronds into
    // the wind blown up and over, those with it streamed out level; the swing about that larger in the gusts)
    float sw = s * (0.5 + 0.5 * g);
    float yaw = clamp(pw.x * s * g * 0.10 * across + pw.y * sw * 0.05 * sin(t * f + ph), -0.6, 0.6);
    float lift = clamp(pw.x * s * g * (face < 0.0 ? -0.08 : 0.03) * face + pw.y * sw * 0.04 * sin(t * f * 1.31 + ph * 1.7 + 1.1), -0.5, 0.5);
    vec3 d = p - piv, ax = vec3(-h.y, 0.0, h.x);
    float c1 = cos(lift), s1 = sin(lift), c2 = cos(yaw), s2 = sin(yaw);
    d = d * c1 + cross(ax, d) * s1 + ax * dot(ax, d) * (1.0 - c1);
    return piv + vec3(d.x * c2 + d.z * s2, d.y, -d.x * s2 + d.z * c2);
  }
  // the crown leans with the wind, more with height; trunk and crown use the same motion so they stay together
  vec3 vegSway(vec3 p) {
    float ph = vgSeed * 6.2831853 + aInst.x * 0.13 + aInst.z * 0.17, t = uVegLod.z;
    p.xz += vec2(sin(t * 1.3 + ph + p.y * 0.4), cos(t * 1.1 + ph)) * (0.006 * uVegLod.w) * p.y;
    return p;
  }`;

/** the season's dust over a leaf's colour (harmattan: the greens go towards khaki and lose a little depth) */
const DUST = /* glsl */ `
  uniform vec2 uVegSeason;    // dryness 0..1
  vec3 vegDust(vec3 c) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return mix(c, mix(c, vec3(l), 0.25) * vec3(1.22, 1.02, 0.84), uVegSeason.x);
  }`;

/** a tree's leaves as its twigs' photographs show them (the playground's own colours), a little more or less of them by
 *  its stand's tone (0 to 3) and its seed; and its flowers: in a flowering tone (4 yellow, 5 pink, 6 white, 7 red) a
 *  model that flowers shows its bloom on its share of its twigs, more for the red */
const LEAF_PARS = /* glsl */ `${DUST}
  vec3 vegTint() {
    vec3 k = vgTone < 0.5 ? vec3(1.0) : vgTone < 1.5 ? vec3(0.92) : vgTone < 2.5 ? vec3(1.12) : vgTone < 3.5 ? vec3(1.12, 1.05, 0.85) : vec3(1.0);
    return k * (0.93 + 0.14 * vgSeed) * vec3(0.975 + 0.05 * vgSeed2, 1.0, 0.975 + 0.05 * fract(vgSeed * 7.31));
  }
  float vgFlowS; vec3 vgFlowC;
  void vegFlowers() {
    vgFlowC = vegModel(3).rgb;
    vgFlowS = vgTone > 3.5 && vgM0.w > 0.0 ? min(vgM0.w * (vgTone > 6.5 ? 1.4 : 1.0), 1.0) : 0.0;
  }`;

export const FRAG_PARS = /* glsl */ `
  varying vec2 vVegFade;
  varying vec3 vVegW;
  ${HAZE_PARS}
  // the pixel's noise for the cross-fades and cuts: a hash of its place (pcg2d). (12 Dec 2026: it was interleaved
  // gradient noise, whose diagonal order showed as hatching wherever a crown was half way between two rungs: from the
  // air, many are)
  float vegIGN(vec2 p) {
    uvec2 v = uvec2(ivec2(p)) * 1664525u + 1013904223u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u;
    v ^= v >> 16u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u;
    v ^= v >> 16u;
    return float(v.x >> 8u) * (1.0 / 16777216.0);
  }`;
/** the cross-fade between rungs: complementary thresholds on the same noise, so one of the two always covers a pixel */
export const FRAG_FADE = /* glsl */ `#include <clipping_planes_fragment>
  { float vfn = vegIGN(floor(gl_FragCoord.xy)); if (vfn >= vVegFade.x || vfn < 1.0 - vVegFade.y) discard; }`;
export const FRAG_HAZE = HAZE_FOG.replace(/vHazeW/g, 'vVegW');
/** a plant that is not on this rung is not rasterised at all */
export const VERT_END = /* glsl */ `#include <project_vertex>
  vVegW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  if (vgGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;

/** the sun's light and direction as the light loop leaves them (three's chunk, with a line added after each light) */
export function lightsWithSunCapture(scale = ''): string {
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(call)) throw new Error('vegetation: three\'s light loop changed');
  return 'vec3 leafSun = vec3(0.0); vec3 leafSunDir = vec3(0.0, 1.0, 0.0);\n' + chunk.split(call).join(`${scale ? `directLight.color *= ${scale};\n` : ''}leafSun = directLight.color; leafSunDir = directLight.direction;\n${call}`);
}

export type U = Record<string, { value: unknown }>;

/** a material that draws a rung's part for every model at once (`rung` >= 0: VEG_MD) or one copy at a time (-1): its
 *  defines, and three's GL_ANGLE_multi_draw where the browser has it (without it, gl_DrawID is a uniform set a draw) */
function multiDraw(mat: THREE.Material, rung: number): string {
  if (rung < 0) return '';
  (mat as unknown as { extensions: Record<string, boolean> }).extensions = { multiDraw: true };
  return `#define VEG_MD\n#define VEG_RUNG ${rung}\n`;
}

/** a leaf material's pass (Quality.vegPrepass): ONE the cards in one pass, cut out (and every other leaf: the crowns of
 *  cards, the trees knocked down); PRE their depth alone, cut out, no colour; EQ their colour where PRE left their
 *  depth, the depth test at equal and no cut-out, so a pixel is shaded once, for its front leaf. PRE and EQ share the
 *  vertex code to the letter, its position invariant, so the two depths are the same to the bit */
const LeafPass = { ONE: 0, PRE: 1, EQ: 2 } as const;
type LeafPass = typeof LeafPass[keyof typeof LeafPass];

/**
 * The leaf cards, as the playground draws them (tools/veg/plants.ts leafMaterial): the twig's photograph in its own
 * colour, cut out by its alpha, thinned as a card turns edge on, its leaves' slopes from the normal map and the sun
 * through them towards the camera. Added for the city: a card's exposure in the crown darkens the deep ones; the
 * card-rank level of detail and the far side's cut; the stand's tone and seed; the season's dust; a few dry leaves;
 * flowers in a flowering tone; the dithered fades. `clod`: this material draws full canopies (cards carry ranks to drop
 * by). `rung`: the rung it draws for every model at once (-1: a knocked-down tree's copy).
 */
function leafMaterial(common: U, clod: THREE.Vector4, tex: { col: THREE.Texture; nrm: THREE.Texture | null }, key: string, rung: number, pass: LeafPass = LeafPass.ONE, self = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tex.col, alphaTest: pass === LeafPass.EQ ? 0 : 0.42, side: THREE.DoubleSide, roughness: 0.75 });
  if (pass === LeafPass.PRE) mat.colorWrite = false;
  if (pass === LeafPass.EQ) { mat.depthFunc = THREE.EqualDepth; mat.depthWrite = false; }
  const nrm = !!tex.nrm, md = multiDraw(mat, rung);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { uVegClod: { value: clod }, uLeafN: { value: tex.nrm } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `${pass === LeafPass.ONE ? '' : 'invariant gl_Position;\n'}${md}#include <common>${VERT_PARS}${LEAF_PARS}
      attribute vec4 aLeaf; attribute vec3 aCard; attribute float aRank;
      attribute float aCardW;      // a palm frond's: the way to its attachment's x and z, signed bytes (palmSwing)
      uniform vec4 uVegClod;       // 1 / the height at which a canopy shows every card; least share kept; far-side cut; -
      uniform float uVegCanopy;
      varying vec2 vLeaf; flat varying vec3 vTint; flat varying float vLeafL; varying float vSelf;
      uniform vec3 uVegSunDir; uniform float uVegShadowR; uniform float uVegSelf;
      flat varying float vFlower; flat varying float vFruit; flat varying vec3 vFruitC; flat varying vec3 vFlowC; flat varying float vSolid;
      flat varying float vLeafR;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vLeaf = vec2(aLeaf.x * 4.0, aLeaf.y);
      // (a solid part, rank -1: the palms' stalks, crownshaft and nuts, the fruit spheres; round, so never thinned
      // edge on below: palms session, 12 Dec 2026)
      vSolid = aRank < 0.0 ? 1.0 : 0.0;
      // (its leaves' own roughness, a palm's (row 10): its fronds glossy as the evolveduk coconut's are; 0 the material's)
      vLeafR = vegModel(10).w;
      vTint = vegTint(); vegFlowers(); vFlowC = vgFlowC;
      vec4 m1 = vegModel(1), m2 = vegModel(2), m5 = vegModel(5);
      vLeafL = max(dot(vegModel(6).rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
      // (the model's look: its own block of the twig atlas)
      vMapUv += vec2(m1.w, m2.w);
      // (the card's kind, wasm/accra-trees mesh.rs: 0 a clump, 1 a fruit, 2 and 3 the first and second twig, 4 the
      // canopy's top; and its limb)
      float lb = floor(aLeaf.z * 255.0 + 0.5), lk = floor(lb / 32.0), limb = lb - lk * 32.0;
      // (the canopy's top: lying open to the sky, its cards would shine as pale plates over the crown (1.4 times its
      // leaves' light from above, 11 Dec 2026); shaded as the crown's middle leaves are, they fill it in instead)
      if (lk == 4.0) vLeaf.x *= 0.45;
      { // a tree in flower: a share of its twig cards show the cell under the second twig, the twig in flower (its petals
        // drawn in it: tools/veg/gametwigs.py); a share of its clump cards are wholly the bloom's colour
        float fh = fract(sin(dot(aCard, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
        vFlower = (lk < 0.5 || lk > 3.5) && aRank >= 0.0 && fh < vgFlowS * 0.5 ? -1.0 : 0.0;
        if (lk > 1.5 && lk < 3.5 && aRank >= 0.0 && fh < vgFlowS) { vFlower = 1.0; vMapUv += vec2(lk > 2.5 ? 0.0 : 0.0625, 0.125); }
      }
      vec3 vgp = position * ${UNIT};
      vSelf = 1.0;
      if (aRank >= 0.0) {
        // the share of the cards this crown shows at its size on screen: the first by rank, spread through every clump;
        // the next few shrink to nothing as the share falls, and the ones kept grow so the crown stays as dense
        vec3 cc = aCard * ${UNIT};
        // (the crown's own shade where the tree casts no shadow on itself: past the trees' shadow reach in force (the
        // worker's, Quality.vegShadowR), on a preset with none, and on the small trees that cast none. The sun dimmed by
        // how much of the crown lies between the card and the sun, a little more or less a card for the gaps in the
        // leaves; inside the reach the shadow map does it. Without it the trees past the reach read pale and flat from
        // the air, a line across the woods where the reach ends: 11 Dec 2026)
        ${self ? `{
          vec2 tw = (modelMatrix * vec4(aInst.xyz, 1.0)).xz - cameraPosition.xz;
          float w = uVegShadowR <= 0.0 || vgM0.x * vgS <= 2.5 ? 1.0 : smoothstep(uVegShadowR * 0.85, uVegShadowR, length(tw));
          // (and only once the sun is known: a page that never sets it, the plant playground, would divide by nought)
          if (w > 0.0 && dot(uVegSunDir, uVegSunDir) > 0.5) {
            vec3 L = vec3(uVegSunDir.x * vgCos - uVegSunDir.z * vgSin, uVegSunDir.y, uVegSunDir.z * vgCos + uVegSunDir.x * vgSin);
            vec3 cr = max(m2.xyz, vec3(0.1)), qn = (cc - m1.xyz) / cr, Ln = normalize(L / cr);
            float b = dot(qn, Ln), c = dot(qn, qn) - 1.0, disc = b * b - c;
            float s = disc > 0.0 ? max(sqrt(disc) - b, 0.0) : 0.0;
            float g = fract(sin(dot(aCard, vec3(39.346, 11.135, 83.155))) * 43758.5453);
            // (never below 0.3 of the sun: a crown is not solid, its gaps let light down to its lowest leaves)
            vSelf = mix(1.0, 0.3 + 0.7 * exp(-uVegSelf * s * (0.5 + g)), w);
          }
        }` : ''}
        float keep = clamp(vgPx * uVegClod.x, uVegClod.y, 1.0);
        float k = 1.0 - smoothstep(keep - 0.04, keep + 0.04, aRank * (1.0 / 32767.0));
        // which side: a card deep on the far side of the crown is behind the near cards. Not close up, where the
        // crown is open enough to see through
        vec3 o = vegTurn(normalize((cc - m1.xyz) / max(m2.xyz, vec3(0.1))));
        float cut = mix(uVegClod.z, -1.3, smoothstep(0.55, 1.0, keep));
        k *= smoothstep(cut - 0.25, cut, dot(o, vgView));
        // (the canopy's top, Quality.vegCanopy: gone where it is off)
        if (lk == 4.0) k *= uVegCanopy;
        vgp = cc + (vgp - cc) * (k * mix(1.0, inversesqrt(keep), 0.55));
        // leaf-spray flutter, outer cards only (not a palm's frond: it swings whole, below)
        if (lk != 5.0) {
          vgp += vec3(sin(uVegLod.z * 4.1 + dot(vgp, vec3(3.1, 1.7, 2.3))), 0.0, sin(uVegLod.z * 3.3 + dot(vgp, vec3(1.9, 2.9, 1.3)))) * (0.035 * uVegLod.w) * vLeaf.x;
          vgp = vegLimb(vgp, cc, limb);
        }
      }
      if (lk == 5.0) { // a palm's frond, stalk or rib: about where it is attached (cc plus the bytes' way, 5 cm steps)
        vec3 cc = aCard * ${UNIT};
        float pu = aCardW < 0.0 ? aCardW + 65536.0 : aCardW, px = floor(pu / 256.0), pz = pu - px * 256.0;
        float py = floor(aLeaf.w * 255.0 + 0.5);
        vec3 pd = vec3(px >= 128.0 ? px - 256.0 : px, py >= 128.0 ? py - 256.0 : py, pz >= 128.0 ? pz - 256.0 : pz) * 0.05;
        vgp = palmSwing(vgp, cc + pd, cc, limb);
      }
      // fruit: on its limb, on a share of the trees; on the rest it folds to its centre
      vFruitC = m5.rgb;
      vFruit = lk == 1.0 ? 1.0 : 0.0;
      if (vFruit > 0.5) {
        vec3 fc = aCard * ${UNIT};
        vgp = fract(vgSeed * 3.7 + 0.13) < m5.w ? vegLimb(vgp, fc, limb) : fc;
      }
      vec3 transformed = vegPlace(vegSway(vgp));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}${DUST}
      varying vec2 vLeaf; flat varying vec3 vTint; flat varying float vLeafL; uniform sampler2D uLeafN; uniform float uVegSky; uniform float uVegOcc; varying float vSelf;
      flat varying float vFlower; flat varying float vFruit; flat varying vec3 vFruitC; flat varying vec3 vFlowC; flat varying float vSolid;
      flat varying float vLeafR;`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        // (a palm frond's gloss, Kobina 12 Dec 2026: "the frond leaves in our is not glossy like it should be. look at the
        // evolvduk leaves". The sun's highlight off each leaflet's own face and fold (leafGN), as on the evolveduk
        // coconut, while its diffuse light keeps the crown's normal (palm.rs FROND_OWN): on that normal, leant out from
        // the crown's hub, a lower roughness only spread a dull haze over the crown and never glinted. The sky's sheen
        // stays on the crown's normal: off each leaflet's face it frosted the upper fronds milky white in the game
        // (look13-A, 12 Dec). Zero: every other leaf, lit as three lights it)
        vec3 leafGN = vec3(0.0);
        void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          if (leafGN.z == 0.0 && leafGN.x == 0.0 && leafGN.y == 0.0) {
            RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            return;
          }
          vec3 irradiance = saturate(dot(geometryNormal, directLight.direction)) * directLight.color;
          reflectedLight.directSpecular += saturate(dot(leafGN, directLight.direction)) * directLight.color
            * BRDF_GGX(directLight.direction, geometryViewDir, leafGN, material) * material.multiScatteringCompensation;
          vec3 F = F_Schlick(material.specularColor, material.specularF90, saturate(dot(geometryViewDir, normalize(directLight.direction + geometryViewDir))));
          reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseContribution) * (1.0 - F);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // (glossy where the leaflet is green; its dead and yellowing fronds, straw and brown in the picture, matt)
        if (vLeafR > 0.0 && vFruit < 0.5) roughnessFactor = mix(0.85, vLeafR, smoothstep(0.0, 0.05, tx.g - tx.r));`)
      // (EQ: the fade and the cut-out were PRE's; a pixel that reaches here is the front leaf's)
      .replace('#include <clipping_planes_fragment>', pass === LeafPass.EQ ? '#include <clipping_planes_fragment>' : FRAG_FADE)
      .replace('#include <map_fragment>', `
        vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 tx = textureGrad(map, vMapUv, gx, gy);
        float expo = clamp(vLeaf.x, 0.0, 1.0);
        if (vSolid < 0.5) { // a card seen edge on is a smear of its texture: it thins away as it turns side on (the cards
          // round it fill in); not a solid part, whose outline it would eat into a dotted fringe
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          tx.a *= smoothstep(0.12, 0.32, abs(dot(fn, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition))));
        }
        // (a solid part's picture is opaque: its outline is the geometry's, not the atlas's, whose small mips blend in
        // the gaps beside it and cut a tube's outline to a speckled fringe)
        diffuseColor.a *= vFruit > 0.5 || vSolid > 0.5 ? 1.0 : tx.a;
        float twig = 0.0, leafThru = 1.0;
        ${nrm ? `// (the normal map's alpha: a byte a leaflet, 0 on the twig's wood)
        vec4 lnr = textureGrad(uLeafN, vMapUv, gx, gy);
        float leaflet = floor(lnr.a * 255.0 + 0.5);
        twig = vFruit > 0.5 ? 0.0 : 1.0 - step(0.5, leaflet);` : ''}
        vec3 leaf = tx.rgb * vTint;
        float lum = dot(leaf, vec3(0.2126, 0.7152, 0.0722));
        ${nrm ? `// a scatter of dry leaves, brown or yellowing, a whole leaf at a time (keyed on its own byte)
        { float odd = fract(leaflet * 0.618034 + vLeaf.y * 5.3);
          if (twig < 0.5) leaf = odd > 0.965 ? lum * vec3(1.75, 0.8, 0.33) : (odd < 0.02 ? lum * vec3(2.1, 1.85, 0.45) : leaf); }` : ''}
        // (a clump card wholly in flower: its leaves the bloom's colour, their light and shade kept)
        if (vFlower < -0.5 && twig < 0.5) leaf = mix(leaf, vFlowC * clamp(lum / vLeafL, 0.4, 1.6), 0.9);
        leaf = vegDust(leaf);
        // deep leaves in the crown's shade
        float occ = mix(uVegOcc, 1.0, pow(expo, 1.4));
        vec3 c = leaf;
        if (vFruit > 0.5) { c = vFruitC * (0.85 + 0.3 * vLeaf.y); occ = mix(0.5, 1.0, expo); }
        diffuseColor.rgb *= c * occ;
      `)
      .replace('#include <alphatest_fragment>', pass === LeafPass.EQ ? 'diffuseColor.a = 1.0;' : `
        { float n = vegIGN(floor(gl_FragCoord.xy) + 17.0);
          if (diffuseColor.a < mix(0.3, 0.58, n)) discard; diffuseColor.a = 1.0; }
        ${pass === LeafPass.PRE ? 'gl_FragColor = vec4(0.0); return; // (PRE: the depth is all it leaves)' : ''}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);
        ${nrm ? `{ // each leaf's slopes from the atlas (R G; the light through the leaf in B), in the derivative tangent frame
          vec3 mapN = lnr.xyz * 2.0 - 1.0;
          leafThru = mapN.z * 0.5 + 0.5; mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.0));
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * gx.x + q0p * gy.x, Bt = q1p * gx.y + q0p * gy.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(normal * max(mapN.z, 0.3) + (Tt * mapN.x + Bt * mapN.y) * sc * 0.9);
          if (vLeafR > 0.0 && vFruit < 0.5 && vSolid < 0.5) {
            // (a palm frond's gloss normal: the card's own face towards the eye, its leaflet's slopes on it)
            vec3 fn = normalize(cross(q0, q1));
            fn = dot(fn, vViewPosition) < 0.0 ? -fn : fn;
            vec3 r1 = cross(q1, fn), r0 = cross(fn, q0);
            vec3 T2 = r1 * gx.x + r0 * gy.x, B2 = r1 * gx.y + r0 * gy.y;
            float d2 = max(dot(T2, T2), dot(B2, B2));
            leafGN = normalize(fn * max(mapN.z, 0.3) + (T2 * mapN.x + B2 * mapN.y) * (d2 == 0.0 ? 0.0 : inversesqrt(d2)) * 2.2);
          }
        }` : `if (vLeafR > 0.0 && vFruit < 0.5 && vSolid < 0.5) {
          vec3 fn = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));
          leafGN = dot(fn, vViewPosition) < 0.0 ? -fn : fn;
        }`}`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture(self ? 'vSelf' : ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // light through the leaf, as the playground has it: the sun behind it, seen through it, yellower; the veins and
          // midrib dark against it (leafThru); deep leaves pass less
          vec3 V = normalize(vViewPosition);
          float vl = clamp(dot(-V, leafSunDir), 0.0, 1.0);
          float thr = pow(vl, 4.0) * 1.6 + vl * 0.25;
          float k = mix(0.3, 1.0, expo) * leafThru * (1.0 - twig) * (1.0 - vFruit);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * leafSun * RECIPROCAL_PI * thr * k;
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.1, 0.06) * uVegSky; // skylight through the leaves (warm)')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-leaf-${nrm ? 'n' : ''}-${pass}-${rung}${self ? '-s' : ''}`;
  mat.name = key;
  return mat;
}

/** Trunks and limbs: the model's scanned bark (its layer and tint from the model table) through the anti-tiling
 *  sampler, its normals in the derivative frame. `rung`: as leafMaterial's. */
function barkMaterial(common: U, tex: { col: { value: THREE.Texture }; nrm: { value: THREE.Texture } | null }, key: string, rung: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 });
  const nrm = !!tex.nrm, md = multiDraw(mat, rung);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { tBarkC: tex.col, tBarkN: tex.nrm ?? { value: null } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `${md}#include <common>${VERT_PARS}
      attribute float aAo; attribute float aLimb; attribute vec2 aTrk; attribute vec2 aBuv; varying vec4 vBark; varying vec2 vBUv; varying float vAo; flat varying float vWrap;
      flat varying float vRing;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(vegBendN(objectNormal, position.y * ${UNIT}));`)
      .replace('#include <begin_vertex>', `
      vBark = vec4(vegModel(3).w, vegModel(4).rgb * (0.9 + 0.2 * vgSeed)); vBUv = aBuv; vAo = aAo;
      { // (a second bark on a share of its trees, the coconut's from the Coconut Palm Pack, its picture read at its own
        // scale up the stem: palms session, 12 Dec 2026)
        vec4 b2 = vegModel(10);
        if (b2.x >= 0.0 && fract(vgSeed * 13.17 + vgSeed2 * 0.5 + 0.41) < b2.y) { vBark.x = b2.x; vBUv.y *= b2.z; }
      }
      // (the texture's wraps round the tube: wasm/accra-trees)
      vWrap = floor(aTrk.x * 255.0 + 0.5);
      vRing = aTrk.y;   // (a palm's: its bark in rings round it, wasm/accra-trees palm.rs ringed)
      vec3 vgp = position * ${UNIT};
      vec3 transformed = vegPlace(vegSway(vegLimb(vgp, vgp, floor(aLimb * 255.0 + 0.5))));`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      uniform highp sampler2DArray tBarkC; uniform highp sampler2DArray tBarkN; varying vec4 vBark; varying vec2 vBUv; varying float vAo; flat varying float vWrap;
      flat varying float vRing;
      ${ANTI_TILE_GLSL}`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        // (the bark through the anti-tiling sampler, CLAUDE.md: hex cells of about 0.6 of a tile, shifted, not turned, as
        // bark runs along the limb; round a tube the cells' count is whole and their numbers wrap, so the cells close on
        // themselves where the tube's texture meets itself)
        float bkL = floor(vBark.x + 0.5);
        float bkNc = vWrap > 0.5 ? max(floor(vWrap / ${AT_CELL.toFixed(2)} + 0.5), 1.0) : 1e6;
        float bkCs = vWrap > 0.5 ? vWrap / bkNc : ${AT_CELL.toFixed(2)};
        AtHex bkH = atHex(vBUv / bkCs);
        if (vWrap > 0.5) { int nc = int(bkNc); bkH.v1.x = ((bkH.v1.x % nc) + nc) % nc; bkH.v2.x = ((bkH.v2.x % nc) + nc) % nc; bkH.v3.x = ((bkH.v3.x % nc) + nc) % nc; }
        AtS bkA = atAt(bkH, vBUv, vec2(0.0), false);
        // (a palm's bark runs in rings round the stem: shifted round it only, so no ring is laid over another at
        // another height (palms session, 12 Dec 2026))
        if (vRing > 0.5) { bkA.q1.y = vBUv.y; bkA.q2.y = vBUv.y; bkA.q3.y = vBUv.y; }
        vec2 bkDx = dFdx(vBUv), bkDy = dFdy(vBUv);
        vec3 bkC; AT_ALB(bkC, bkA, tBarkC, bkL, bkDx, bkDy);
        diffuseColor.rgb *= bkC * vBark.yzw * vAo;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${nrm ? `{ // bark normal map in the derivative tangent frame (no tangent attribute)
          vec4 bkN4; AT_TEX3(bkN4, bkA, tBarkN, bkL, bkDx, bkDy);
          vec3 mapN = bkN4.xyz * 2.0 - 1.0; mapN.xy *= 1.35 * bkA.k;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vBUv), st1 = dFdy(vBUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(Tt * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
        }` : ''}`)
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-bark-${nrm ? 'n' : ''}-${rung}`;
  mat.name = key;
  return mat;
}

/** what the sun's shadow passes draw the trees with: their far crown, placed like the rest, no fades. `rung`: the
 *  shadow casters' rung drawn for every model at once; -1 a knocked-down tree and the bananas' own */
function shadowDepthMaterial(common: U, rung: number): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({});
  const md = multiDraw(m, rung);
  m.customProgramCacheKey = () => `veg-depth-${rung}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `${md}#include <common>${VERT_PARS}`)
      .replace('#include <begin_vertex>', `vegInstance();
        // (a shrub's level is judged by its height on screen, which the light's camera does not see: in the shadow pass
        // its own lists, the banana's, already say which stand near)
        if (vgKind >= 0) vgGone = false;
        vec3 transformed = vegPlace(position * ${UNIT});`)
      // (a shadow caster's rung holds every tree near the camera: only one the game knocked down is left out)
      .replace('#include <project_vertex>', `#include <project_vertex>\n  if (vgGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  };
  return m;
}

/**
 * The far impostor: two triangles facing the camera, shaded as the crown's ellipsoid (sun, sky, a darker underside,
 * a clump mottle) in the tree's own leaves' mean colour, or painted from pictures of its kind (Quality.vegImpostor,
 * once they are baked for these models: src/veg/treeimp.gen.ts). A shrub is a small picture of its kind's own model
 * (Quality.shrubFarLeaves, tools/veg/shrubfar.py: 22 Dec 2026, a solid ball until then). A cheap shader of its own, lit
 * from uniforms: there can be tens of thousands on screen, a few pixels each.
 */
function farMaterial(common: U, light: U, shared: SharedUniforms, verts: number, farRung: THREE.Vector2, shrubRung: THREE.Vector2, imp: number, hide: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'veg-far',
    // (VEG_IMP: Quality.vegImpostor, 0 the ellipsoid, 1 the billboard, 2 the impostor; chosen once by the preset)
    defines: { FAR_MASK: verts - 1, VEG_PULL: Math.log2(verts), VEG_IMP: imp, IMP_N: VEG_IMP_GRID.toFixed(1), IMP_CELL: VEG_IMP_CELL.toFixed(1), ...(imp === 2 ? { IMP_DEPTH: 1 } : {}), ...(imp && verts === 8 ? { IMP_NEAR: 1 } : {}), ...(hide ? { VEG_HIDE: 1 } : {}) },
    // (an impostor's record carries no rung: its own thresholds stand at the first place, a shrub's at its own)
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...common, ...light, uHaze: shared.uHaze, uVegRungs: { value: [farRung, farRung, farRung, farRung] },
      uShrubRungs: { value: [shrubRung, shrubRung] },
      // (the shrubs' far pictures, once they are in (none: the ball stands in); for each kind how far its picture
      // reaches from its crown's middle, what its cover asks a mip level and whether it flowers; its leaves' mean colour)
      tShrF: { value: null }, uShrubFar: { value: SHRUB_FAR.map((f, k) => new THREE.Vector3(f.half, f.raise, SHRUB_FLOWERS[k] ? 1 : 0)) },
      uShrubLeaf: { value: SHRUB_FAR.map((f) => new THREE.Vector3(...f.leaf)) }, uShrubFarOn: { value: 0 },
      // (the impostors' atlases, once loaded (none: the ellipsoid stands in); each model's layer, sphere and tint are in
      // the model table)
      tImpC: { value: null }, tImpN: { value: null }, tImpV: { value: null }, uImpOn: { value: 0 }, uImpPx: { value: 0 }, uImpGain: { value: 1.0 },
      // (the block being drawn: its records, set as each block is drawn)
      uFarRec: { value: null }, uFarPrm: { value: null },
      // (the hiding, Quality.vegHide: the view the selector last looked through, Vegetation.onLists)
      tHide: { value: null }, uHideR: { value: new THREE.Matrix3() }, uHideC: { value: new THREE.Vector3() }, uHideP: { value: new THREE.Vector4() }, uHideK: { value: 0 } },
    fog: true,
    vertexShader: /* glsl */ `${VERT_PARS}${LEAF_PARS}
      uniform vec3 uShrubCrownC[${N_SHRUB}]; uniform vec3 uShrubCrownR[${N_SHRUB}]; uniform sampler2D uShrubPal;
      uniform vec3 uVegSunDir; uniform vec3 uShrubFar[${N_SHRUB}]; uniform vec3 uShrubLeaf[${N_SHRUB}]; uniform float uShrubFarOn;
      vec3 shrPal(int slot, int row) { vec3 c = texelFetch(uShrubPal, ivec2(slot, row), 0).rgb; return c * c; }
      varying vec2 vUv; varying vec3 vTA; varying vec3 vTB; varying vec3 vSun; varying vec2 vUp; varying float vSeed; varying float vShrLayer;
      flat varying vec4 vFlow;
      #if VEG_IMP > 0
      // the baked impostor (src/render/treeImpostor.ts, tools/veg/impbake.mjs): the point on the quad and the way it is
      // seen from, in the space the tree was baked in; its layer; its turn; the tint its leaves take over the baked ones
      uniform float uImpOn; uniform float uImpPx;
      varying vec3 vImpP; flat varying vec3 vImpV; flat varying float vImpL; flat varying vec2 vImpTurn; flat varying vec3 vImpTint;
      flat varying vec3 vImpSC; flat varying float vImpSR; flat varying float vImpOne;
      #endif
      #ifdef VEG_HIDE
      // the hiding (Quality.vegHide, wasm/accra-veg hide): in each cell of the view the selector last looked through
      // (its turn uHideR, its place uHideC, its frustum's scales and cells uHideP), the depth past which a plant's
      // middle is hidden by what stands nearer, as far off as uHideK cells from it. A plant whose outline reaches
      // further than that from its middle is not tested
      uniform highp sampler2D tHide; uniform mat3 uHideR; uniform vec3 uHideC; uniform vec4 uHideP; uniform float uHideK;
      bool vegHidden() {
        if (uHideP.z < 1.0) return false;
        vec3 c = vec3(0.0, vgH * 0.5, 0.0); float R = vgH * 1.2;
        if (vgKind < 0) {
          // (a tree: the sphere its impostor was baked round, where it has one)
          vec4 S = vegModel(7);
          if (S.w > 0.0) { c = vegTurn(S.xyz * vgS); R = S.w * vgS; } else R = vgH * 0.8;
        }
        vec3 v = uHideR * ((modelMatrix * vec4(aInst.xyz + c, 1.0)).xyz - uHideC);
        float z = -v.z;
        if (z - R < 4.0) return false;
        vec2 t = v.xy / z;
        vec2 e = R / (z - R) * (1.0 + dot(t, t)) * uHideP.xy * 0.5 * uHideP.zw;
        vec2 q = (t * uHideP.xy * 0.5 + 0.5) * uHideP.zw;
        if (max(e.x, e.y) > uHideK || q.x < 0.0 || q.y < 0.0 || q.x >= uHideP.z || q.y >= uHideP.w) return false;
        return z - R > texelFetch(tHide, ivec2(q), 0).r;
      }
      #endif
      // a plant's vertices all carry its record: the corner is the vertex's number (0 to 3 the crown's quad; 4 to 7,
      // where the impostor is the whole tree, its trunk strip: z = 1, x across it, y up it)
      const vec3 FQ[8] = vec3[8](vec3(-1.0, -1.0, 0.0), vec3(1.0, -1.0, 0.0), vec3(1.0, 1.0, 0.0), vec3(-1.0, 1.0, 0.0),
                                 vec3(-1.0, 0.0, 1.0), vec3(1.0, 0.0, 1.0), vec3(1.0, 1.0, 1.0), vec3(-1.0, 1.0, 1.0));
      void main() {
        vec3 corner = FQ[gl_VertexID & FAR_MASK];
        vegInstance();
        #ifdef VEG_HIDE
        if (vegHidden()) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        #endif
        // under a couple of pixels, or a crown is standing in for it: nothing
        float lo = uVegRungs[0].x;
        vVegFade = vec2(smoothstep(lo, lo * 1.6, vgPx) * vgEdge, vVegFade.y);
        vSeed = vgSeed;
        vec3 C, R;
        vShrLayer = -1.0;
        if (vgKind >= 0) {
          // a shrub: its kind's outline, and its kind's and tone's colour (leaves, margins, flowers: src/veg/shrubs.ts)
          C = uShrubCrownC[vgKind]; R = uShrubCrownR[vgKind];
          int row = vgKind * 8 + int(vgTone + 0.5);
          vFlow = vec4(0.0);
          if (uShrubFarOn > 0.5) {
            // its kind's own picture: the leaves in its tone's tint, its petals (the share of each texel that is the
            // colour they were drawn in and not the leaves') turned to its tone's flower colour
            vTA = shrPal(0, row) * 1.6;
            vTB = vec3(0.0);
            if (uShrubFar[vgKind].z > 0.5) {
              vec3 F0 = shrPal(4, vgKind * 8), L = uShrubLeaf[vgKind], d = F0 - L;
              vFlow = vec4(d, -dot(L, d)) / max(dot(d, d), 1e-4);
              vTB = shrPal(4, row) - F0 * vTA;
            }
          } else { vTA = shrPal(11, row); vTB = shrPal(12, row); }
        } else {
          // a tree: its model's crown, and its leaves' own mean colour (the playground's photographs) lit and shaded, in
          // its stand's tint and the season's dust; its bloom over a share of it in flower
          C = vegModel(1).xyz; R = vegModel(2).xyz;
          vec3 lm = vegDust(vegModel(6).rgb * vegTint());
          vTA = lm * 1.15; vTB = lm * 0.6;
          vegFlowers(); vFlow = vec4(vgFlowC, vgFlowS);
        }
        // (the crown's middle where the trunk's bend carries it)
        vec3 cTop = vegTurn(vegBend(vec3(0.0, C.y * vgScale.y, 0.0)));
        vec3 wc = (modelMatrix * vec4(aInst.xyz + cTop, 1.0)).xyz;
        vec3 V = normalize(cameraPosition - wc);
        vec3 right = normalize(vec3(V.z, 0.0, -V.x) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(V, right);
        float rh = max(R.x, R.z) * vgScale.x, rv = R.y * vgScale.y;
        // the ellipsoid's outline from this side: its full width, and its height foreshortened by the view's slope
        float hv = sqrt(rh * rh * V.y * V.y + rv * rv * (1.0 - V.y * V.y));
        vUv = corner.xy;
        vec3 wp = wc + right * (corner.x * rh) + up * (corner.y * hv);
        if (vgKind >= 0 && uShrubFarOn > 0.5) {
          // (the picture from the side or the one from above, whichever is nearer how it is seen, the line between them
          // moved about by its seed; the raise its cover asks rides in the layer's fraction)
          vec3 F = uShrubFar[vgKind];
          vShrLayer = float(vgKind * 2) + step(${f6(Math.sin(((SHRUB_FAR_UP[0] + SHRUB_FAR_UP[1]) / 2) * Math.PI / 180))} + 0.2 * (vgSeed - 0.5), V.y) + F.y * 0.125;
          wp = wc + (right * (corner.x * vgScale.x) + up * (corner.y * vgScale.y)) * F.x;
        }
        if (corner.z > 0.5) {
          // the trunk (where the impostor is the whole tree, on Low): a strip from the ground to the crown's middle,
          // dropped while it is under a pixel wide
          float tr = vgM0.z * vgM0.x * vgS;
          wp = (modelMatrix * vec4(aInst.xyz, 1.0)).xyz + right * (corner.x * tr) + (modelMatrix * vec4(cTop, 0.0)).xyz * corner.y;
          vUv = vec2(9.0, corner.x);
          if (vgPx < 14.0 || vgKind >= 0) vVegFade.x = 0.0;
        }
        #if VEG_IMP > 0
        vImpL = -1.0;
        // (Quality.vegImpostorPx: a tree shorter on screen than that reads one picture a pixel, not three, the line moved
        // about by its seed so it never stands as a ring)
        vec4 m6 = vegModel(6);
        bool impOn = uImpOn > 0.5 && vgKind < 0 && m6.w >= 0.0;
        vImpOne = vgPx < uImpPx * (0.8 + 0.4 * vgSeed) ? 1.0 : 0.0;
        // (the trunk's strip goes: the pictures are of the whole tree, its trunk and roots too)
        if (impOn && corner.z > 0.5) vVegFade.x = 0.0;
        if (impOn && corner.z < 0.5) {
          // the quad through the sphere its kind was baked round, facing the camera in the tree's own frame (its turn
          // undone), scaled to this model at scale 1 (the model table) and then by the tree's own scale
          vec4 S = vegModel(7);
          vec3 k = vgScale;
          vec3 cw = (modelMatrix * vec4(aInst.xyz + vegTurn(S.xyz * k), 1.0)).xyz;
          vec3 Vw = cameraPosition - cw;
          vec3 Vl = vec3(Vw.x * vgCos - Vw.z * vgSin, Vw.y, Vw.z * vgCos + Vw.x * vgSin);
          #if VEG_IMP == 1
          Vl.y = 0.0;   // (the billboard: upright, turning only about the trunk)
          #endif
          Vl = normalize(Vl + vec3(1e-5, 0.0, 0.0));
          vec3 ref = abs(Vl.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
          vec3 r = normalize(cross(ref, Vl)), u = cross(Vl, r);
          // (the quad only as large as the upright cylinder that holds the tree, seen from here (measured in the bake:
          // the model table), not the whole sphere: half its pixels from the side)
          float hh = vegModel(4).w, rc = vegModel(8).w;
          vec2 ext = vec2(rc * sqrt(max(1.0 - r.y * r.y, 0.0)) + hh * abs(r.y), rc * sqrt(max(1.0 - u.y * u.y, 0.0)) + hh * abs(u.y));
          ext = min(ext * 1.02, vec2(S.w));
          #ifdef IMP_NEAR
          // (from under the crown's middle the picture is one from the horizon, upright: the quad, leant back, tall enough to reach its top, or it is cut straight)
          if (Vl.y < 0.0) ext = vec2(rc, hh / max(u.y, 0.3)) * 1.02;
          #endif
          vec3 pl = S.xyz + r * (corner.x * ext.x) + u * (corner.y * ext.y);
          wp = (modelMatrix * vec4(aInst.xyz + vegTurn(pl * k), 1.0)).xyz;
          vImpP = pl; vImpV = Vl; vImpL = m6.w; vImpTurn = vec2(vgCos, vgSin); vImpSC = S.xyz; vImpSR = S.w;
          // (its leaves: baked in its own look (or its kind's first, scaled); this model's own over those, in its stand's tint)
          vImpTint = vegModel(8).rgb * vegTint();
        }
        #endif
        vVegW = wp;
        vSun = vec3(dot(right, uVegSunDir), dot(up, uVegSunDir), dot(V, uVegSunDir));
        vUp = vec2(up.y, V.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        if (vVegFade.x <= 0.0 || vVegFade.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      ${FRAG_PARS}
      uniform vec3 uVegSun; uniform vec3 uVegSkyC; uniform vec3 uVegGroundC; uniform vec3 uVegEnv;
      uniform highp sampler2DArray tShrF; uniform vec2 uVegSeason; uniform float uVegSky;
      varying vec2 vUv; varying vec3 vTA; varying vec3 vTB; varying vec3 vSun; varying vec2 vUp; varying float vSeed; varying float vShrLayer;
      flat varying vec4 vFlow;
      #if VEG_IMP > 0
      uniform highp sampler2DArray tImpC; uniform highp sampler2DArray tImpN; uniform highp sampler2DArray tImpV;
      uniform vec3 uVegSunDir; uniform float uImpGain;
      varying vec3 vImpP; flat varying vec3 vImpV; flat varying float vImpL; flat varying vec2 vImpTurn; flat varying vec3 vImpTint;
      flat varying vec3 vImpSC; flat varying float vImpSR; flat varying float vImpOne;
      // the impostor's lookup (src/render/treeImpostor.ts): the three pictures round the way it is seen from, the point
      // carried to the tree's surface first (the billboard: the ring of pictures round the horizon, no depth)
      #define IMP_C(uv, dx, dy) textureGrad(tImpC, vec3(uv, vImpL), dx, dy)
      #define IMP_NM(uv, dx, dy) textureGrad(tImpN, vec3(uv, vImpL), dx, dy)
      #define IMP_VS(uv, dx, dy) textureGrad(tImpV, vec3(uv, vImpL), dx, dy)
      ${IMPOSTOR_GLSL}
      #endif
      void main() {
        float n = vegIGN(floor(gl_FragCoord.xy));
        if (n >= vVegFade.x || n < 1.0 - vVegFade.y) discard;
        #if VEG_IMP > 0
        if (vImpL >= 0.0) {
          // the tree as its own pictures show it, every card of it (12 Dec 2026, Kobina: "the impostors should look like
          // LOD 0"): cover kept at every distance by the bake's own mips, so no boost, tone or sphere is laid over it
          vec3 col, N, p = vImpP - vImpSC; float cls; vec4 vis;
          // (p's gradients here, where every pixel of the four takes them: two trees can share the four)
          vec3 dpx = dFdx(p), dpy = dFdy(p);
          float a = vImpOne > 0.5 ? impSampleOne(p, dpx, dpy, vImpV, vImpSR, col, N, cls, vis) : impSampleD(p, dpx, dpy, vImpV, vImpSR, col, N, cls, vis);
          if (a < 0.5) discard;
          float leaf = smoothstep(0.05, 0.2, cls);
          vec3 alb = col * uImpGain;
          alb *= mix(vec3(1.0), vImpTint, leaf);
          // (its flowers where its cards would show them: a card flowers while its place in the flowering order, kept in
          // the pictures, is under the tree's share in flower; far off, where a texel holds many cards, that share)
          float t = clamp((cls - 0.25) / 0.75, 0.0, 1.0);
          float fl = leaf * smoothstep(vFlow.w + 0.06, vFlow.w - 0.06, t) * step(0.001, vFlow.w);
          alb = mix(alb, vFlow.rgb * 1.1, fl * 0.85);
          // (the sun's reach into the crown, as its shadow close to: the bake's, the sun's way turned into the tree's frame)
          vec3 Ll = vec3(uVegSunDir.x * vImpTurn.x - uVegSunDir.z * vImpTurn.y, uVegSunDir.y, uVegSunDir.z * vImpTurn.x + uVegSunDir.x * vImpTurn.y);
          float shade = impSun(vis, Ll);
          N = vec3(N.x * vImpTurn.x + N.z * vImpTurn.y, N.y, N.z * vImpTurn.x - N.x * vImpTurn.y);
          float nl = max(dot(N, uVegSunDir), 0.0);
          // (as the leaves close to are lit (leafMaterial): the sun through them towards the camera, deep leaves passing
          // less; the sky's warm light through them; the sun's white highlight, roughness 0.75 (bark 0.93))
          vec3 Vw = vec3(vImpV.x * vImpTurn.x + vImpV.z * vImpTurn.y, vImpV.y, vImpV.z * vImpTurn.x - vImpV.x * vImpTurn.y);
          float vl = max(dot(-Vw, uVegSunDir), 0.0);
          vec3 thru = leaf * 0.65 * (pow(vl, 4.0) * 1.6 + vl * 0.25) * vec3(1.0, 1.05, 0.55);
          vec3 lit = uVegSun * (nl * shade + thru) + mix(uVegGroundC, uVegSkyC, N.y * 0.5 + 0.5) + uVegEnv + vec3(0.13, 0.1, 0.06) * uVegSky * leaf;
          vec3 spec = uVegSun * 3.14159265 * nl * shade * impGGX(N, Vw, uVegSunDir, mix(0.93, 0.75, leaf));
          gl_FragColor = vec4(alb * lit + spec, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${FRAG_HAZE}
          return;
        }
        #endif
        if (vUv.x > 4.0) {
          // trunk: bark, rounded by its own width
          vec3 bark = vec3(0.1, 0.075, 0.055) * (0.55 + 0.45 * sqrt(max(1.0 - vUv.y * vUv.y, 0.0)));
          gl_FragColor = vec4(bark * (uVegSun * 0.45 + uVegSkyC + uVegEnv), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${FRAG_HAZE}
          return;
        }
        float r2 = dot(vUv, vUv);
        vec2 gx = dFdx(vUv), gy = dFdy(vUv);
        if (vShrLayer >= 0.0) {
          // a shrub, as its own model looks from here (one way round or the other, by its seed): lit as its crown's mass,
          // the sun through its leaves as close to (src/render/shrubs.ts)
          float layer = floor(vShrLayer + 1e-3), flip = vSeed > 0.5 ? 0.5 : -0.5;
          vec4 c = textureGrad(tShrF, vec3(vUv * vec2(flip, 0.5) + 0.5, layer), gx * vec2(flip, 0.5), gy * vec2(flip, 0.5));
          float lod = max(0.5 * log2(max(dot(gx, gx), dot(gy, gy))) + 5.0, 0.0);
          if (c.a * (1.0 + (vShrLayer - layer) * 8.0 * lod) < 0.5) discard;
          float petal = clamp(dot(c.rgb, vFlow.rgb) + vFlow.w, 0.0, 1.0);
          vec3 alb = max(c.rgb * vTA + vTB * petal, vec3(0.0));
          float ll = dot(alb, vec3(0.2126, 0.7152, 0.0722));
          alb = mix(alb, mix(alb, vec3(ll), 0.25) * vec3(1.22, 1.02, 0.84), uVegSeason.x * 0.7 * (1.0 - petal));
          float w = sqrt(max(1.0 - r2, 0.0)), nl = dot(vec3(vUv, w), vSun), ny = vUv.y * vUp.x + w * vUp.y;
          float against = max(-vSun.z, 0.0), thru = against * against * against * 1.35 + max(-nl, 0.0) * 0.4;
          vec3 lit = uVegSun * (max(nl, 0.0) * 0.64 + thru) + mix(uVegGroundC, uVegSkyC, ny * 0.5 + 0.5) + uVegEnv + vec3(0.1, 0.09, 0.05) * uVegSky;
          // (and the sky on their gloss, which takes the green out of them; more of it with the sun beyond them)
          vec3 gloss = uVegEnv * (0.045 + 0.03 * against) + uVegSun * (0.004 + 0.012 * against);
          gl_FragColor = vec4(alb * lit + gloss, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${FRAG_HAZE}
          return;
        }
        if (r2 > 0.78 + 0.22 * vegIGN(floor(gl_FragCoord.xy) + 5.0)) discard;   // a ragged rim
        float w = sqrt(max(1.0 - r2, 0.0));
        float nl = vUv.x * vSun.x + vUv.y * vSun.y + w * vSun.z;
        float ny = vUv.y * vUp.x + w * vUp.y;
        // clumps: soft lumps of tone over the crown, by its seed
        float ph = vSeed * 31.0;
        float clump = 0.5 + 0.27 * sin(vUv.x * 5.3 + ph) * sin(vUv.y * 4.7 + ph * 1.7) + 0.23 * sin((vUv.x + vUv.y) * 8.9 + ph * 2.3) * sin((vUv.x - vUv.y) * 7.3 + ph);
        vec3 alb = mix(vTB, vTA, 0.35 + 0.5 * clump) * (0.62 + 0.3 * clump);
        alb = mix(alb, vFlow.rgb * (0.7 + 0.35 * clump), vFlow.w * 0.4 * smoothstep(0.35, 0.75, clump)); // flowers (vegFlowers)
        alb *= mix(0.45, 1.05, smoothstep(-0.9, 0.7, ny));         // dark underside / inner crown
        vec3 lit = uVegSun * max(nl * 0.8 + 0.2, 0.0) + mix(uVegGroundC, uVegSkyC, ny * 0.5 + 0.5) + uVegEnv;
        gl_FragColor = vec4(alb * lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${FRAG_HAZE}
      }`,
  });
}

// ---------------------------------------------------------------------------------------------- geometry
/** one part's vertex data (every tree model's merged, or a shrub kind's), shared by everything that draws it */
interface Base { attrs: Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>; index: THREE.BufferAttribute; tris: number; bytes: number; wide: boolean }

/** a part's kind: leaf cards (with their ranks and centres), a trunk, a shrub's */
function basePart(c: Container, key: string, kind: 'cards' | 'trunk' | 'shrub'): Base {
  const pos = c.i16(`${key}_pos`), nrm = c.i8(`${key}_nrm`);
  const pb = new THREE.InterleavedBuffer(pos, 4), nb = new THREE.InterleavedBuffer(nrm, 4);
  const attrs: Base['attrs'] = {
    position: new THREE.InterleavedBufferAttribute(pb, 3, 0, false),
    normal: new THREE.InterleavedBufferAttribute(nb, 3, 0, true),
  };
  let bytes = pos.byteLength + nrm.byteLength;
  if (kind === 'shrub') {
    // (a shrub's part, tools/veg/shrubs.mjs: its rank, how much it is lit as the plant's volume, its leaf's attach
    // point, exposure / variation / along / atlas layer, and where it is in the atlas: u16, u x 65535 and v x 4096)
    attrs.aRank = new THREE.InterleavedBufferAttribute(pb, 1, 3, false);
    attrs.aVol = new THREE.InterleavedBufferAttribute(nb, 1, 3, true);
    const card = c.i16(`${key}_card`), leaf = c.u8(`${key}_leaf`), uv = c.u16(`${key}_uv`);
    attrs.aCard = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(card, 4), 3, 0, false);
    attrs.aLeaf = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true);
    attrs.aUv = new THREE.BufferAttribute(uv, 2, false);
    bytes += card.byteLength + leaf.byteLength + uv.byteLength;
  } else if (kind === 'cards') {
    // (a card's rank, its centre, its uv in the twig atlas, and its exposure / variation / kind and limb)
    attrs.aRank = new THREE.InterleavedBufferAttribute(pb, 1, 3, false);
    const card = c.i16(`${key}_card`), uv = c.f32(`${key}_uv`), leaf = c.u8(`${key}_leaf`), cb = new THREE.InterleavedBuffer(card, 4);
    attrs.aCard = new THREE.InterleavedBufferAttribute(cb, 3, 0, false);
    // (a palm frond's way to its attachment, x and z: the centre's fourth word, 0 for every other card)
    attrs.aCardW = new THREE.InterleavedBufferAttribute(cb, 1, 3, false);
    attrs.uv = new THREE.BufferAttribute(uv, 2);
    attrs.aLeaf = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true);
    bytes += card.byteLength + uv.byteLength + leaf.byteLength;
  } else {
    // (its light at the vertex, the texture's wraps round the tube, its scaffold limb (the wind moves each on its own),
    // and the bark's uv)
    const ao = c.u8(`${key}_ao`), uv = c.f32(`${key}_uv`), ab = new THREE.InterleavedBuffer(ao, 4);
    attrs.aAo = new THREE.InterleavedBufferAttribute(ab, 1, 0, true);
    attrs.aTrk = new THREE.InterleavedBufferAttribute(ab, 2, 1, true);
    attrs.aLimb = new THREE.InterleavedBufferAttribute(ab, 1, 3, true);
    attrs.aBuv = new THREE.BufferAttribute(uv, 2);
    bytes += ao.byteLength + uv.byteLength;
  }
  // (every model's part merged holds more than 65,536 vertices where it is the near one: 32-bit indices)
  const wide = c.dtype(`${key}_idx`) === 'u32';
  const idx = wide ? c.u32(`${key}_idx`) : c.u16(`${key}_idx`);
  return { attrs, index: new THREE.BufferAttribute(idx, 1), tris: idx.length / 3, bytes: bytes + idx.byteLength, wide };
}

interface Range { start: number; count: number }

/**
 * The instance records of one shrub list (a kind on a rung). They are `cap` records at record `at` of the two buffers
 * every list shares, which is where the worker writes them: the vertex attributes below point there once and for all,
 * so an answer from the worker is drawn by swapping its buffers in. Nothing is copied on the main thread.
 */
class List {
  readonly inst: THREE.InterleavedBufferAttribute;
  readonly prm: THREE.InterleavedBufferAttribute;
  readonly geos: THREE.InstancedBufferGeometry[] = [];
  readonly meshes: THREE.Mesh[] = [];
  /** its part of the two buffers, as the ranges sent to the GPU after an answer (floats, bytes) */
  readonly rf: Range;
  readonly rb: Range;
  count = 0;
  constructor(readonly at: number, readonly cap: number, f: THREE.InstancedInterleavedBuffer, b: THREE.InstancedInterleavedBuffer) {
    // (the offset is from the buffer's start, not within a record: it is the list's place)
    this.inst = new THREE.InterleavedBufferAttribute(f, 4, at * 4);
    this.prm = new THREE.InterleavedBufferAttribute(b, 4, at * 4);
    this.rf = { start: at * 4, count: 0 };
    this.rb = { start: at * 4, count: 0 };
  }
}

const FAR_SPHERE = new THREE.Sphere(new THREE.Vector3(), 1e7);

function instanced(base: Base, list: List): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in base.attrs) g.setAttribute(k, base.attrs[k]);
  g.setIndex(base.index);
  g.setAttribute('aInst', list.inst);
  g.setAttribute('aPrm', list.prm);
  g.instanceCount = 0;
  g.boundingSphere = FAR_SPHERE;      // the lists are culled before they are written
  list.geos.push(g);
  return g;
}

/** the trees of one rung in the last answer: how many models (draws), each one's model and instances */
interface RungDraw { n: number; model: Int32Array; inst: Int32Array }

/**
 * One part of the trees on one rung, for every model at once: a mesh over every model's part merged, which three
 * draws with no instances (it binds the program, the uniforms and the vertex arrays, and draws nothing), and whose
 * onAfterRender (onAfterShadow: the shadow casters) then draws the models in view in one multi-draw: each draw a
 * model's stretch of the index, its instances its records (VEG_MD).
 */
interface Leader { mesh: THREE.Mesh; part: Part; rung: number; type: number; bytes: number; offsets: Int32Array; counts: Int32Array; tris: number }

/**
 * A block of impostors: two textures the worker's chunks are put into, a run each, a plant's record a texel (20
 * bytes a plant: until 12 Dec 2026 two vertex buffers held a copy for each of its four or eight vertices), and one
 * mesh with no vertex attributes: a vertex reads its plant's record by its number (four vertices a plant, or eight
 * with a trunk strip). A frame draws the runs the worker's last answer listed as in view, all in one call, so the
 * draws do not grow with the chunks loaded. The textures are WebGL's alone: no copy stays in the page.
 */
interface FarBlock {
  mesh: THREE.Mesh; geo: THREE.BufferGeometry; rec: THREE.DataTexture; prm: THREE.DataTexture;
  /** the runs to draw: first index byte and indices of each; triangles of all but the first */
  starts: Int32Array; counts: Int32Array; n: number; rest: number;
}
/** runs a block can draw at once */
const BLOCK_RUNS = 128;

/** each model's stem as a share of its height (the far trunk strip, on Low): a palm's its own, a tree's the street
 *  tree's (src/veg/species.ts VEG_STEM) */
const stemOf = (name: string): number => (name === 'royal' ? VEG_STEM[7] : name === 'palm' ? VEG_STEM[6] : VEG_STEM[0]);

/** the model table: a column a model, MT_ROWS rows (VERT_PARS uVegModel); the impostors' rows where they are baked */
function modelTable(imps: typeof VEG_IMP = VEG_IMP): Float32Array {
  // (a model none of whose kind is in the pictures (Low's are the lean set): the tree there is whose crown is nearest to its own in shape, a palm
  // a palm's, in this one's own leaves' colour)
  const shape = (m: number): number => { const g = VEG_TREE_GEO[VEG_TREE_MODELS[m].geo]; return Math.max(g.radii[0], g.radii[2]) / g.height; };
  const like = (i: number): number => { let best = -1, by = Infinity; imps.forEach((e, l) => { const b = VEG_TREE_MODELS[e.model], d = Math.abs(shape(e.model) - shape(i)); if (b && (b.kind < 0) === (VEG_TREE_MODELS[i].kind < 0) && d < by) { by = d; best = l; } }); return best; };
  const t = new Float32Array(MAX_DRAWS * MT_ROWS * 4);
  const put = (m: number, row: number, a: number, b: number, c: number, d: number) => t.set([a, b, c, d], (row * MAX_DRAWS + m) * 4);
  const H = (m: number) => VEG_TREE_GEO[VEG_TREE_MODELS[m].geo].height;
  VEG_TREE_MODELS.forEach((m, i) => {
    const g = VEG_TREE_GEO[m.geo];
    put(i, 0, g.height, g.trunk, stemOf(m.name), m.flower);
    put(i, 1, g.centre[0], g.centre[1], g.centre[2], m.uv[0]);
    put(i, 2, g.radii[0], g.radii[1], g.radii[2], m.uv[1]);
    put(i, 3, m.bloom[0], m.bloom[1], m.bloom[2], m.bark);
    // (its impostor: the layer baked from this model itself (12 Dec 2026), else from another of its kind scaled to this
    // one's height, its leaves' colour over the baked ones'; -1 none. Row 4's w and row 8's w: the upright cylinder
    // that holds it, half its height and its radius, the quad drawn only that large)
    let L = imps.findIndex((e) => e.model === i);
    if (L < 0) L = imps.findIndex((e) => { const b = VEG_TREE_MODELS[e.model]; return b && (m.kind >= 0 ? b.kind === m.kind : b.geo === m.geo); });
    if (L < 0) L = like(i);
    const e = L >= 0 ? imps[L] : null, k = e ? H(i) / H(e.model) : 1;
    // (a palm's bark tint and swing: its playground preset's, src/veg/palms.gen.ts)
    const pl = m.kind < 0 ? PALM_LOOK[m.name] : undefined, bt = pl?.barkTint ?? m.barkTint;
    put(i, 4, bt[0], bt[1], bt[2], e ? e.hh * k : 0);
    const sw = pl?.swing ?? PALM_SWING;
    put(i, 9, sw[0], sw[1], sw[2], sw[3]);
    // (a palm's second bark, its leaves' roughness and its neck: palms session, 12 Dec 2026)
    const palm = m.kind < 0, b2 = m.bark2;
    put(i, 10, b2 ? b2[0] : -1, b2 ? pl?.bark2 ?? PALM_BARK2 : 0, b2 ? b2[1] : 1, palm ? pl?.gloss ?? PALM_GLOSS : 0);
    put(i, 11, palm ? pl?.neck ?? PALM_NECK[m.name] ?? 0.4 : 0, 0, 0, 0);
    put(i, 5, m.fruit[0], m.fruit[1], m.fruit[2], m.fruit[3]);
    put(i, 6, m.leaf[0], m.leaf[1], m.leaf[2], L);
    if (e) {
      const b = VEG_TREE_MODELS[e.model];
      put(i, 7, e.centre[0] * k, e.centre[1] * k, e.centre[2] * k, e.radius * k);
      put(i, 8, m.leaf[0] / Math.max(b.leaf[0], 1e-4), m.leaf[1] / Math.max(b.leaf[1], 1e-4), m.leaf[2] / Math.max(b.leaf[2], 1e-4), e.rc * k);
    } else put(i, 8, 1, 1, 1, 0);
  });
  return t;
}

/** a float or byte texture of data (no filtering, no mipmaps), read with texelFetch */
function dataTexture(data: Float32Array | Uint8Array, w: number, h: number, fmt: 'f32' | 'u8x4' | 'r32'): THREE.DataTexture {
  const t = fmt === 'u8x4' ? new THREE.DataTexture(data, w, h, THREE.RGBAIntegerFormat, THREE.UnsignedByteType)
    : new THREE.DataTexture(data, w, h, fmt === 'r32' ? THREE.RedFormat : THREE.RGBAFormat, THREE.FloatType);
  if (fmt === 'u8x4') t.internalFormat = 'RGBA8UI';
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------------------------- the system
export interface VegOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality; shared: SharedUniforms;
  /** the light the scene is lit with: the sun in force (its position is the direction to it), the hemisphere, the sky
   *  dome's colours high up and at the horizon, the environment's intensity */
  sun: () => THREE.Light; hemi: THREE.HemisphereLight; top: { value: THREE.Color }; horizon: { value: THREE.Color }; env: () => number;
  /** what the scene is drawn into (the post chain's buffer, or null for the screen): programs are compiled for it */
  sceneTarget: () => THREE.WebGLRenderTarget | null;
  /** dryness of the season, 0 (rains) to 1 (harmattan) */
  season: number;
  /** the layer the impostors are drawn on (the lighting's reflection probes leave one layer out) */
  layer: number;
  /** where the trees stand, for what lies under them (the roads' fallen leaves): the worker fills it, or null */
  canopy?: CanopyAtlas | null;
  /** its pictures from another folder than the city's (the Plants pack: src/player/packs/plants.ts), and the far trees' that are in it; the old
   *  leaf atlas, which only the city's hedges use, left out */
  art?: { url: string; imps: typeof VEG_IMP };
}

/** a tree of somebody's own as it was grown (src/veg/own.ts, wasm/accra-trees `grow_eden`): the model number it takes, the ready model whose
 *  leaves and bark it wears, its measures, its parts, and its leaves' and bark's own tints (linear, over the ready model's) */
export interface OwnModel { slot: number; like: number; height: number; trunk: number; centre: readonly number[]; radii: readonly number[]; leaf: readonly number[]; bark: readonly number[]; parts: Container }

/**
 * The main thread's part of the vegetation. It is WebGL and nothing else: it creates the buffers, textures and
 * programs, hands what the worker sends to the GPU, and three draws the meshes. It never holds or walks a plant: a
 * chunk's records pass through to the worker untouched, the lists come back ready, and the textures arrive decoded.
 */
export class Vegetation implements VegHost {
  /** models, textures and programs are in place: the layer streams from then on */
  ready = false;
  /** the old leaf atlas (and its normals on High and Ultra) and the sky's light through leaves, once loaded: the hedges
   *  fake their leaves with them (src/render/lines.ts); the trees no longer use it */
  leafKit: { col: THREE.Texture; nrm: THREE.Texture | null; sky: { value: number }; season: { value: THREE.Vector2 } } | null = null;
  private readonly windTo = { x: 1, z: 0 };
  /** what the picker must leave out */
  get roots(): THREE.Object3D[] { return [this.group, this.farGroup]; }
  /** the far trees' baked impostors or billboards (Quality.vegImpostor) drawn, or the ellipsoid in their place; null
   *  where there are none (the preset's 0, or no atlas baked or loaded). A uniform: switched live, nothing compiled */
  get impostors(): boolean | null {
    const U = this.farMat?.uniforms;
    return U && U.tImpC.value ? U.uImpOn.value > 0.5 : null;
  }
  setImpostors(on: boolean): void {
    const U = this.farMat?.uniforms;
    if (U && U.tImpC.value) U.uImpOn.value = on ? 1 : 0;
  }
  failed = false;
  /** the trees' and shrubs' meshes, and the blocks of impostors: its two roots in the scene (nothing else may draw
   *  them: their shape comes from their vertex shaders) */
  private readonly group = new THREE.Group();
  private readonly farGroup = new THREE.Group();
  /** the shrubs' lists, a kind's near and far (the selector's lists from N_TREE_LIST on) */
  private readonly lists: List[] = [];
  private listF: THREE.InstancedInterleavedBuffer | null = null;
  private listB: THREE.InstancedInterleavedBuffer | null = null;
  // ---- the trees: each rung's records as textures, the draws of the last answer, the parts drawn for every model
  private readonly rd: RungDraw[] = Array.from({ length: N_RUNG }, () => ({ n: 0, model: new Int32Array(MAX_DRAWS), inst: new Int32Array(MAX_DRAWS) }));
  /** where each rung's stretch of records starts, and its cap */
  private readonly rungAt = new Int32Array(N_RUNG);
  private readonly rungCap = new Int32Array(N_RUNG);
  private readonly leaders: Leader[] = [];
  private recTex: THREE.DataTexture | null = null;
  private prmTex: THREE.DataTexture | null = null;
  private readonly drawTable = new Float32Array(MAX_DRAWS * N_RUNG);
  private readonly drawTex = dataTexture(this.drawTable, MAX_DRAWS, N_RUNG, 'r32');
  private readonly modelTex = dataTexture(modelTable(), MAX_DRAWS, MT_ROWS, 'f32');
  /** the ranges of the records' textures sent after an answer (a row each at most: three sends a range a row) */
  private readonly recRanges: Range[] = Array.from({ length: 64 }, () => ({ start: 0, count: 0 }));
  private readonly prmRanges: Range[] = Array.from({ length: 64 }, () => ({ start: 0, count: 0 }));
  /** every model's part merged (the card rung's only where it is drawn), and each geometry's stretch of its index */
  private bases: Partial<Record<Part, Base>> = {};
  private ranges: Partial<Record<Part, Uint32Array>> = {};
  /** the parts as they came, and which stretch each model draws: its geometry's, or one of a project's own trees' (`setOwn`) */
  private stock: { parts: Container; ranges: Partial<Record<Part, Uint32Array>> } | null = null;
  private readonly geoOf = Uint16Array.from({ length: N_MODEL }, (_, i) => VEG_TREE_MODELS[i]?.geo ?? 0);
  /** a knocked-down tree's parts and materials (the card rung's, else the middle's) */
  private loose: { part: Part; mat: THREE.Material }[] = [];
  /** the worker (src/workers/veg.worker.ts) and the two pairs of buffers that go back and forth: one holds the lists
   *  being drawn, the other is free for the next request (null while it is with the worker: one request at a time) */
  private worker: Worker | null = null;
  private spare: { f: Float32Array; b: Uint8Array } | null = null;
  private cur: { f: Float32Array; b: Uint8Array } | null = null;
  private away: { f: Float32Array; b: Uint8Array } | null = null;
  private readonly selMsg: Extract<VegRequest, { type: 'select' }> = { type: 'select', id: 0, f: new Float32Array(0), b: new Uint8Array(0), runs: 0 };
  private readonly selMove: Transferable[] = [];
  /** the last request's: the origin its lists are written from, and the radius its impostors were culled to */
  private reqOx = 0;
  private reqOz = 0;
  private reqEdge = 0;
  private again = false;
  private benchDone: ((r: { min: number; p50: number; p99: number; max: number; visited: number }) => void) | null = null;
  // ---- impostors
  private readonly farV: number;
  private readonly farPlants: number;
  private readonly blocks: (FarBlock | undefined)[] = [];
  private farIndex: Uint16Array | null = null;
  private multiDraw: WEBGL_multi_draw | null = null;
  private farMat: THREE.ShaderMaterial | null = null;
  private depthMat: THREE.MeshDepthMaterial | null = null;
  private readonly rung = [new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9)];
  private readonly farRung = new THREE.Vector2(2, 1e9);
  /** the shrubs' rungs (near, far) and their impostors' (src/render/shrubs.ts) */
  private readonly shrubRung = [new THREE.Vector2(1e9, 1e9), new THREE.Vector2(1e9, 1e9)];
  private readonly shrubFarRung = new THREE.Vector2(2, 1e9);
  private readonly common: U;
  private readonly lightU: U;
  private readonly lastPos = new THREE.Vector3(1e9, 0, 0);
  private readonly lastQuat = new THREE.Quaternion();
  private lastF = 0;
  private readonly out = new Float32Array(4);
  private readonly outNow = new Float32Array(4);
  private outAsked = false;
  private dirty = true;
  private time = 0;
  /** the game's (shake, gone): the next slot of the trees struck and when the last stops swaying; the next slot of the
   *  trees down */
  private hitAt = 0;
  private hitUntil = -1;
  private goneAt = 0;
  private readonly wide = new THREE.PerspectiveCamera();
  private readonly frustum = new THREE.Frustum();
  private readonly m4 = new THREE.Matrix4();
  private readonly size = new THREE.Vector2();
  private readonly tmpC = new THREE.Color();
  private enabled = true;
  /** running numbers for the overlay and the harness */
  private st = { card: 0, mid: 0, far: 0, shadow: 0, shrubNear: 0, shrubFar: 0, models: 0, selects: 0, selectMs: 0, selectMsMax: 0, applyMs: 0, applyMsMax: 0, visited: 0, chunks: 0, impostors: 0, tris: 0, blocks: 0, runs: 0, hidden: 0 };
  /** the hiding (Quality.vegHide; setHide): on, where its view's depths travel in the lists' buffer (0: they
   *  do not), their texture, the view the request now out was made through, the camera's height and speed */
  private hideOn = true;
  private hideOff = 0;
  private hideTex: THREE.DataTexture | null = null;
  private readonly hideAt = { R: new THREE.Matrix3(), C: new THREE.Vector3(), p00: 0, p11: 0 };
  private agl = 0;
  private speed = 0;
  private readonly prevPos = new THREE.Vector3(1e9, 0, 0);
  /** the main thread's time in this file since resetMain() (ms, and how often), for tools/veg/mainprof.mjs: update()
   *  each frame, a request to the worker, its answer, a chunk arriving or leaving */
  private mm = { frames: 0, frame: 0, requests: 0, request: 0, answers: 0, answer: 0, answerMax: 0, chunks: 0, chunk: 0 };
  /** the longest unbroken stretches of load() on the main thread (ms), by what they did */
  private readonly loadMs: Record<string, number> = {};
  /** the shrubs draw their models, near and far (setShrubDetail; off: every shrub its impostor) */
  private shrubOn = true;
  /** what the worker has sent of the textures, and whoever waits for more */
  private readonly texGot = new Map<string, VegAnswer>();
  private wake: (() => void) | null = null;

  /** the far trees' pictures (Quality.vegImpostor): where they are, and the models in them. Where they are all there is of a tree (Low: no crowns) the
   *  lean set the Plants pack has, a picture a kind: 4 MB to fetch and 8 on the card, not the city's 30 and 50 */
  private readonly pictures: { url: string; imps: typeof VEG_IMP };

  constructor(private readonly o: VegOptions) {
    const { q } = o;
    this.pictures = o.art ?? (q.vegCrownPx > 0 ? { url: new URL(`${import.meta.env.BASE_URL}veg/`, location.href).href, imps: VEG_IMP } : { url: new URL(`${import.meta.env.BASE_URL}veg/own/`, location.href).href, imps: OWN_IMP });
    if (this.pictures.imps !== VEG_IMP) (this.modelTex.image.data as Float32Array).set(modelTable(this.pictures.imps));
    // an impostor is two triangles; where it is the whole tree (no crowns on this preset) it has a trunk strip too
    this.farV = vegFarVerts(q);
    this.farPlants = 65536 / this.farV;               // (16-bit indices)
    this.common = {
      uVegLod: { value: new THREE.Vector4(900, BAND, 0, q.vegWind ? 1 : 0) },
      uVegWindDir: { value: new THREE.Vector2(1, 0) },
      uVegModel: { value: this.modelTex },
      uVegSeason: { value: new THREE.Vector2(o.season, 0) },
      uVegCanopy: { value: q.vegCanopy },
      // (the trees' records, read by the parts drawn for every model at once: made at load, sized by the caps)
      uVegRec: { value: null }, uVegPrm: { value: null }, uVegDraw: { value: this.drawTex },
      // (the shrubs: a kind's height and crown, their rungs, their palette by kind and tone)
      uShrubH: { value: Float32Array.from(SHRUB_MODEL_INFO, (m) => m.height * SHRUB_SCALE) },
      uShrubRungs: { value: this.shrubRung },
      uShrubCrownC: { value: SHRUB_MODEL_INFO.map((m) => new THREE.Vector3(...m.centre)) },
      uShrubCrownR: { value: SHRUB_MODEL_INFO.map((m) => new THREE.Vector3(...m.radii)) },
      uShrubPal: { value: shrubPaletteTexture(shrubPalette()) },
      uVegSky: { value: 1 },
      // (how dark the deepest leaves are drawn, against the crown's outside: the leaf shader's occ)
      uVegOcc: { value: 0.5 },
      // (the crowns' own shade past the trees' shadow reach: how fast the sun dies through a crown (vSelf); the reach in
      // force, from the worker each pass)
      uVegSelf: { value: 2.6 }, uVegShadowR: { value: 0 },
      uVegEdge: { value: q.vegRadius },
      // (the shadow casters' place holds everything: a caster is drawn whole or not at all)
      uVegRungs: { value: [this.rung[R_CARD], this.rung[R_MID], this.rung[R_FAR], new THREE.Vector2(0, 1e9)] },
      uHaze: o.shared.uHaze,
      // (the game's: trees struck and knocked down, VERT_PARS)
      uVegHitP: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) },
      uVegHitD: { value: Array.from({ length: HITS }, () => new THREE.Vector2()) },
      uVegHits: { value: 0 },
      uVegGone: { value: Array.from({ length: GONE }, () => new THREE.Vector2()) },
      uVegGoneN: { value: 0 },
      uVegGoneBox: { value: new THREE.Vector4() },
    };
    this.lightU = {
      uVegSunDir: { value: new THREE.Vector3(0, 1, 0) }, uVegSun: { value: new THREE.Vector3(1, 1, 1) },
      uVegSkyC: { value: new THREE.Vector3() }, uVegGroundC: { value: new THREE.Vector3() }, uVegEnv: { value: new THREE.Vector3() },
    };
    this.common.uVegSunDir = this.lightU.uVegSunDir;
    this.farRung.set(q.vegMinPx, 1e9);
    this.group.name = 'veg';
    this.group.matrixAutoUpdate = false;
    this.farGroup.name = 'vegfar';
    this.farGroup.matrixAutoUpdate = false;
  }

  // ---- the streamed layer (src/veg/layer.ts): a chunk's plants go straight on to the worker, as they came
  attach(c: Cell, r: GenChunkResult): Attached | null {
    const v = r.veg;
    if (!v || !this.worker) return null;
    const t0 = performance.now();
    this.st.chunks++;
    this.worker.postMessage({ type: 'add', key: c.key, ox: v.centre[0], oz: -v.centre[1], inst: v.inst, prm: v.prm, cells: v.cells } satisfies VegRequest,
      [v.inst.buffer, v.prm.buffer, v.cells.buffer]);
    this.dirty = true;
    this.mm.chunk += performance.now() - t0; this.mm.chunks++;
    // (its bytes on the GPU are its block's, counted where the block is made)
    return { objects: [], bytes: 0, tris: 0, items: v.n };
  }

  detach(c: Cell, _a: Attached): void {
    const t0 = performance.now();
    this.st.chunks--;
    this.worker?.postMessage({ type: 'remove', key: c.key } satisfies VegRequest);
    this.dirty = true;
    this.mm.chunk += performance.now() - t0;
  }

  // ---- impostors: blocks of vertices, filled as the worker says
  private blockBytes(): number { return this.farPlants * 20 + (this.farIndex?.byteLength ?? 0); }

  private block(i: number, ox: number, oz: number): FarBlock {
    let blk = this.blocks[i];
    if (!blk) {
      // its records' two textures, made on the GPU now from zeros that are then let go (the chunks' records are sent
      // straight into them: onFar)
      const rows = this.farPlants / FAR_W;
      const rec = dataTexture(new Float32Array(this.farPlants * 4), FAR_W, rows, 'f32');
      const prm = dataTexture(new Uint8Array(this.farPlants * 4), FAR_W, rows, 'u8x4');
      this.o.renderer.initTexture(rec);
      this.o.renderer.initTexture(prm);
      (rec.image as { data: unknown }).data = null;
      (prm.image as { data: unknown }).data = null;
      const geo = new THREE.BufferGeometry();
      // (no attributes: only the indices. Its own attribute object over the shared array: three frees a geometry's
      // buffers with it, shared or not)
      geo.setIndex(new THREE.BufferAttribute(this.farIndex!, 1));
      geo.boundingSphere = FAR_SPHERE;
      const mesh = new THREE.Mesh(geo, this.farMat!);
      mesh.name = `vegfar_${i}`;
      mesh.frustumCulled = false;                     // (its runs are the chunks in view already)
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.layers.set(this.o.layer);
      const made: FarBlock = { mesh, geo, rec, prm, starts: new Int32Array(BLOCK_RUNS), counts: new Int32Array(BLOCK_RUNS), n: 0, rest: 0 };
      // (the one material draws every block: this block's records for its draws)
      mesh.onBeforeRender = (_r, _s, _c, _g, mat) => {
        const U = (mat as THREE.ShaderMaterial).uniforms;
        U.uFarRec.value = rec; U.uFarPrm.value = prm;
        (mat as THREE.ShaderMaterial).uniformsNeedUpdate = true;
      };
      // three draws the first run (the geometry's draw range); the others follow in one call, with the program and
      // the vertex array three has just bound
      mesh.onAfterRender = (renderer) => {
        if (made.n < 2 || missed.object === mesh) return;
        const g = renderer.getContext();
        if (this.multiDraw) this.multiDraw.multiDrawElementsWEBGL(g.TRIANGLES, made.counts, 1, g.UNSIGNED_SHORT, made.starts, 1, made.n - 1);
        else for (let k = 1; k < made.n; k++) g.drawElements(g.TRIANGLES, made.counts[k], g.UNSIGNED_SHORT, made.starts[k]);
        renderer.info.render.calls++;
        renderer.info.render.triangles += made.rest;
      };
      this.farGroup.add(mesh);
      memory.add('veg', this.blockBytes());
      this.st.blocks++;
      blk = this.blocks[i] = made;
    }
    const m = blk.mesh;
    if (m.position.x !== ox || m.position.z !== oz) {
      m.position.set(ox, 0, oz);
      m.updateMatrix();
      m.updateMatrixWorld(true);
    }
    return blk;
  }

  private freeBlock(i: number): void {
    const blk = this.blocks[i];
    if (!blk) return;
    this.blocks[i] = undefined;
    this.farGroup.remove(blk.mesh);
    blk.geo.dispose();
    blk.rec.dispose();
    blk.prm.dispose();
    memory.remove('veg', this.blockBytes());
    this.st.blocks--;
  }

  /** a chunk's impostors from the worker: straight into their run of the block's textures, a row at a time (bound
   *  and unpacked through three's state, so its record of both stays true: three leaves out a setting it thinks is
   *  made, and set behind its back the next upload of one-byte rows was read wrong or refused) */
  private onFar(m: Extract<VegAnswer, { type: 'far' }>): void {
    const t0 = performance.now();
    if (m.emptied >= 0) this.freeBlock(m.emptied);
    const blk = this.block(m.block, m.ox, m.oz);
    const r = this.o.renderer, gl = r.getContext() as WebGL2RenderingContext;
    r.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    r.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    r.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [tex, data, fmt, type] of [[blk.rec, m.vf, gl.RGBA, gl.FLOAT], [blk.prm, m.vb, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE]] as const) {
      r.state.bindTexture(gl.TEXTURE_2D, (r.properties.get(tex) as { __webglTexture: WebGLTexture }).__webglTexture);
      for (let t = m.start, end = m.start + m.n; t < end;) {
        const e = Math.min(end, (Math.floor(t / FAR_W) + 1) * FAR_W);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, t & (FAR_W - 1), t >> FAR_SHIFT, e - t, 1, fmt, type, data, (t - m.start) * 4);
        t = e;
      }
    }
    this.mm.chunk += performance.now() - t0;
  }

  // ---- the trees' parts, drawn for every model in view at once
  /** a part's mesh on a rung (`shadow`: drawn in the sun's shadow passes only, with `mat` as its depth material) */
  private leader(part: Part, rung: number, mat: THREE.Material, name: string, shadow: THREE.Material | null = null): Leader {
    const base = this.bases[part]!, gl = this.o.renderer.getContext() as WebGL2RenderingContext;
    const g = new THREE.InstancedBufferGeometry();
    for (const k in base.attrs) g.setAttribute(k, base.attrs[k]);
    g.setIndex(base.index);
    g.instanceCount = 0;
    g.boundingSphere = FAR_SPHERE;
    const mesh = new THREE.Mesh(g, shadow ?? mat);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    const L: Leader = { mesh, part, rung, type: base.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bytes: base.wide ? 4 : 2,
      offsets: new Int32Array(MAX_DRAWS), counts: new Int32Array(MAX_DRAWS), tris: 0 };
    if (shadow) {
      mesh.customDepthMaterial = mat as THREE.MeshDepthMaterial;
      mesh.onAfterShadow = (renderer, _o, _c, _s, _g, depth) => this.drawLeader(L, renderer, depth);
    } else mesh.onAfterRender = (renderer, _s, _c, _g, m) => this.drawLeader(L, renderer, m);
    this.leaders.push(L);
    this.group.add(mesh);
    return L;
  }

  /** the multi-draw: each model in view on the leader's rung, its stretch of the part's index, its instances */
  private drawLeader(L: Leader, renderer: THREE.WebGLRenderer, material: THREE.Material): void {
    const d = this.rd[L.rung], n = d.n;
    if (!n) return;
    const gl = renderer.getContext() as WebGL2RenderingContext, md = this.multiDraw;
    if (md) md.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, L.counts, 0, L.type, L.offsets, 0, d.inst, 0, n);
    else {
      // (no extension: a draw a model, its number a uniform, as three's batches do)
      const u = (renderer.properties.get(material) as { currentProgram: { getUniforms(): { setValue(gl: WebGL2RenderingContext, name: string, v: number): void } } }).currentProgram.getUniforms();
      for (let k = 0; k < n; k++) {
        u.setValue(gl, '_gl_DrawID', k);
        gl.drawElementsInstanced(gl.TRIANGLES, L.counts[k], L.type, L.offsets[k], d.inst[k]);
      }
    }
    renderer.info.render.calls++;
    renderer.info.render.triangles += L.tris;
  }

  // ---- loading
  private async got(name: string): Promise<VegAnswer> {
    while (!this.texGot.has(name)) {
      if (this.failed) throw new Error('the vegetation worker failed');
      await new Promise<void>((r) => { this.wake = r; });
    }
    return this.texGot.get(name)!;
  }

  private onMessage(m: VegAnswer): void {
    if (m.type === 'lists') this.onLists(m);
    else if (m.type === 'far') this.onFar(m);
    else if (m.type === 'freed') this.freeBlock(m.block);
    else if (m.type === 'canopy') this.o.canopy?.set(m.ox, m.oz, m.tile);
    else {
      if (m.type === 'failed') { console.error('vegetation worker:', m.what); this.failed = true; } else this.texGot.set(m.type === 'ready' ? 'ready' : m.name, m);
      const w = this.wake;
      this.wake = null;
      w?.();
    }
  }

  /** Fetch and build everything (after the city is flyable). Resolves when the layer may stream. */
  async load(): Promise<void> {
    const { o } = this, { q, renderer } = o;
    const base = new URL(`${import.meta.env.BASE_URL}veg/`, location.href).href, art = o.art?.url ?? base, { imps } = this.pictures, hedges = !o.art;
    // (a stretch of this function between two awaits is one task on the main thread: the longest of each kind is kept)
    let lapT = performance.now();
    const lap = (name: string) => { const t = performance.now(); this.loadMs[name] = +Math.max(this.loadMs[name] ?? 0, t - lapT).toFixed(2); lapT = t; };
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => { lapT = performance.now(); r(); }));
    try {
      const cards = q.vegCardPx > 0, crowns = q.vegCrownPx > 0, nrm = q.preset === 'high' || q.preset === 'ultra';
      // (the impostors, once they are baked for these models)
      const imp = imps.length ? q.vegImpostor : 0;
      // ---- the worker: the selector, and the textures on their way while the models come. A rung's cap is for every
      // model's trees on it together, the fade bands' room in it
      const capCard = cards ? Math.ceil(q.vegCardMax * 1.35) + 8 : 0;
      const capMid = crowns ? Math.ceil((q.vegCrownMax / 3) * 1.35) + 8 : 0, capFar = crowns ? Math.ceil(q.vegCrownMax * 1.35) + 8 : 0;
      const capShadow = crowns && q.light && q.shadowCascades > 0 && q.vegShadowR > 0 ? q.vegShadowMax : 0;
      // (the shrubs' near and far lists, a pair a kind: Quality.shrub*)
      const shrubs = crowns && q.shrubFarPx > 0 && q.shrubFarMax > 0;
      const capSN = shrubs && q.shrubPx > 0 ? Math.ceil(q.shrubMax * 1.35) + 8 : 0, capSF = shrubs ? Math.ceil(q.shrubFarMax * 1.35) + 8 : 0;
      const caps = [capCard, capMid, capFar, capShadow, capSN, capSF];
      // (each model's height at scale 1, for the selector's height on screen)
      const heights = new Float32Array(N_MODEL).fill(10);
      VEG_TREE_MODELS.forEach((m, i) => { heights[i] = VEG_TREE_GEO[m.geo].height; });
      const worker = this.worker = new Worker(new URL('../workers/veg.worker.ts', import.meta.url), { type: 'module', name: 'veg' });
      worker.onmessage = (e: MessageEvent) => this.onMessage(e.data as VegAnswer);
      worker.onerror = (e) => { console.error('vegetation worker', e.message); this.failed = true; this.wake?.(); };
      worker.postMessage({ type: 'init', caps: Uint32Array.from(caps), heights, shrubH: this.common.uShrubH.value as Float32Array, farVerts: this.farV, farPlants: this.farPlants, canopy: o.canopy ? Math.ceil(FADE.leaves.far * q.fade + 300) : 0 } satisfies VegRequest);
      // (the twig atlas at half its size where there are no leaf cards (Medium): the middle crowns' cards never cover
      // enough of the screen to read it whole; 11 MB on the GPU instead of 45)
      // (the textures are decoded in Rust in a worker of their own, closed once they are sent: src/workers/vegTex.worker.ts)
      if (crowns || q.shrubFarLeaves) {
        const tex = new Worker(new URL('../workers/vegTex.worker.ts', import.meta.url), { type: 'module', name: 'vegTex' });
        tex.onmessage = (e: MessageEvent) => this.onMessage(e.data as VegAnswer);
        tex.onerror = (e) => { console.error('vegetation textures worker', e.message); this.failed = true; this.wake?.(); };
        tex.postMessage({ type: 'textures', base: art, leaf: crowns && hedges, leafN: nrm && cards && hedges, twig: crowns, twigN: nrm && cards, twigDiv: cards ? 0 : 1, bark: crowns, barkN: crowns && nrm, shrub: shrubs, shrubPx: q.shrubTexPx, shrubFar: q.shrubFarLeaves } satisfies VegRequest);
      }
      const [models, shrubModels] = await Promise.all([crowns ? fetchContainer(base + 'eden.bin') : null, shrubs ? fetchContainer(base + 'shrubs.bin') : null]);
      const ready = await this.got('ready');
      lapT = performance.now();
      this.farIndex = (ready as Extract<VegAnswer, { type: 'ready' }>).index;
      this.multiDraw = renderer.extensions.get('WEBGL_multi_draw') as WEBGL_multi_draw | null;
      this.farMat = farMaterial(this.common, this.lightU, o.shared, this.farV, this.farRung, this.shrubFarRung, imp, crowns && q.vegHide > 0);
      const warm: THREE.Object3D[] = [];
      {
        const g = new THREE.BufferGeometry();
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(3), 1));
        warm.push(new THREE.Mesh(g, this.farMat));
      }
      memory.add('vegTextures', textureBytes(MAX_DRAWS, MT_ROWS) * 4 + textureBytes(MAX_DRAWS, N_RUNG));
      lap('tables');
      if (q.shrubFarLeaves) {
        // (the far shrubs' pictures, on every preset: 64 of 64 px)
        const { shrubF, bytes } = await this.textures({ leaf: false, leafN: false, twig: false, twigN: false, bark: false, barkN: false, shrub: false, imp: false, aniso: 1, shrubFar: true }, frame);
        if (shrubF) { this.farMat.uniforms.tShrF.value = shrubF; this.farMat.uniforms.uShrubFarOn.value = 1; }
        memory.add('vegTextures', bytes);
      }
      // (the impostors: the far material draws them from here on, the ellipsoid until then)
      const painted = (p: VegTextures['imp']): void => { const U = this.farMat?.uniforms; if (p && U) { U.tImpC.value = p.col; U.tImpN.value = p.nrm; U.tImpV.value = p.vis; U.uImpOn.value = 1; U.uImpPx.value = q.vegImpostorPx; } };
      if (imp && !models) {
        // (Low: the pictures are the trees)
        const t = await this.textures({ leaf: false, leafN: false, twig: false, twigN: false, bark: false, barkN: false, shrub: false, imp: true, aniso: 1 }, frame);
        painted(t.imp); memory.add('vegTextures', t.bytes);
      }
      if (models) {
        const c = models.container;
        // ---- textures: the twig atlas (and its normals on High and Ultra), the bark arrays, as the worker decoded them
        const tex = await this.textures({ leaf: hedges, leafN: nrm && cards && hedges, twig: true, twigN: nrm && cards, bark: true, barkN: nrm, shrub: shrubs, imp: imp > 0, aniso: q.texAniso }, frame);
        painted(tex.imp);
        memory.add('vegTextures', tex.bytes);
        if (tex.leaf) this.leafKit = { col: tex.leaf, nrm: tex.leafN, sky: this.common.uVegSky as { value: number }, season: this.common.uVegSeason as { value: THREE.Vector2 } };
        await frame();
        // ---- the lists: one pair of buffers for all of them, the trees' rungs first (a stretch each, its models'
        // records one after another), then each shrub list at its own place
        let at = 0;
        [capCard, capMid, capFar, capShadow].forEach((cap, r) => { this.rungAt[r] = at; this.rungCap[r] = cap; at += cap; });
        const total = at + (capSN + capSF) * SHRUB_MODELS.length;
        // (the records as a texture too, whole rows: the buffers are as long)
        const rows = Math.max(1, Math.ceil(total / REC_W)), recs = VEG_HEAD + rows * REC_W;
        // (the hiding: its view's depths after the records, Quality.vegHide)
        const hideN = q.vegHide > 0 ? VEG_HIDE_W * VEG_HIDE_H : 0;
        const pair = () => ({ f: new Float32Array(recs * 4 + hideN), b: new Uint8Array(recs * 4) });
        this.cur = pair();
        this.spare = pair();
        if (hideN && this.farMat) {
          this.hideOff = recs * 4;
          this.hideTex = dataTexture(this.cur.f.subarray(this.hideOff), VEG_HIDE_W, VEG_HIDE_H, 'r32');
          this.farMat.uniforms.tHide.value = this.hideTex;
          memory.add('vegTextures', VEG_HIDE_W * VEG_HIDE_H * 4);
        }
        const lf = this.listF = new THREE.InstancedInterleavedBuffer(this.cur.f, 4), lb = this.listB = new THREE.InstancedInterleavedBuffer(this.cur.b, 4);
        lf.setUsage(THREE.DynamicDrawUsage);
        lb.setUsage(THREE.DynamicDrawUsage);
        this.recTex = dataTexture(this.cur.f.subarray(VEG_HEAD * 4), REC_W, rows, 'f32');
        this.prmTex = dataTexture(this.cur.b.subarray(VEG_HEAD * 4), REC_W, rows, 'u8x4');
        this.common.uVegRec.value = this.recTex;
        this.common.uVegPrm.value = this.prmTex;
        const clodOn = new THREE.Vector4(q.vegClod ? 1 / CLOD_FULL : 1e6, 0.22, q.vegSides ? -0.3 : -1.3, 0);
        const clodOff = new THREE.Vector4(1e6, 1, -1.3, 0);
        const shrubClod = new THREE.Vector4(1 / SHRUB_FULL, 0.2, 0.9, 0), shrubTwo = !!shrubModels && !!tex.shrub && q.vegPrepass > 1;
        // ---- every model's parts, merged: the near ones only where the card rung is drawn
        this.stock = { parts: c, ranges: this.ranges };
        for (const part of PARTS) {
          if (!cards && (part === 'canopy' || part === 'trunkMid')) continue;
          this.bases[part] = basePart(c, part, part.startsWith('trunk') ? 'trunk' : 'cards');
          this.ranges[part] = Uint32Array.from((c.meta.ranges as Record<string, number[]>)[part]);
        }
        const twigs = { col: tex.twig!, nrm: tex.twigN }, twigsFlat = { col: tex.twig!, nrm: null };
        const bark = { col: tex.bark!, nrm: tex.barkN }, barkFlat = { col: tex.bark!, nrm: null };
        // one material a rung's part (the rung is a define: three sends a material's uniforms once for its draws in a row)
        const mats = {
          leafCard: cards ? leafMaterial(this.common, clodOn, twigs, 'veg-leaf-card', R_CARD, LeafPass.ONE, q.vegSelfShade) : null,
          // (Quality.vegPrepass: the cards' depth first, then their colour where it is the front leaf's)
          leafPre: cards && q.vegPrepass ? leafMaterial(this.common, clodOn, twigs, 'veg-leaf-pre', R_CARD, LeafPass.PRE, q.vegSelfShade) : null,
          leafEq: cards && q.vegPrepass ? leafMaterial(this.common, clodOn, twigs, 'veg-leaf-eq', R_CARD, LeafPass.EQ, q.vegSelfShade) : null,
          leafMid: leafMaterial(this.common, clodOff, twigsFlat, 'veg-leaf-mid', R_MID, LeafPass.ONE, q.vegSelfShade),
          leafFar: leafMaterial(this.common, clodOff, twigsFlat, 'veg-leaf-far', R_FAR, LeafPass.ONE, q.vegSelfShade),
          barkCard: cards ? barkMaterial(this.common, bark, 'veg-bark-card', R_CARD) : null,
          barkMid: barkMaterial(this.common, barkFlat, 'veg-bark-mid', R_MID),
          // (a knocked-down tree, drawn alone: the one-pass cards, its own instance buffers)
          leafLoose: leafMaterial(this.common, cards ? clodOn : clodOff, cards ? twigs : twigsFlat, 'veg-leaf-loose', -1, LeafPass.ONE, q.vegSelfShade),
          barkLoose: barkMaterial(this.common, cards ? bark : barkFlat, 'veg-bark-loose', -1),
          // (every shrub kind's near and far model: src/render/shrubs.ts)
          shrub: shrubModels && tex.shrub ? shrubMaterial(this.common, shrubClod, this.common.uShrubPal.value as THREE.Texture, tex.shrub, 'veg-shrub') : null,
          // (the near ones in two passes, as the leaf cards)
          shrubPre: shrubTwo ? shrubMaterial(this.common, shrubClod, this.common.uShrubPal.value as THREE.Texture, tex.shrub!, 'veg-shrub-pre', 'pre') : null,
          shrubEq: shrubTwo ? shrubMaterial(this.common, shrubClod, this.common.uShrubPal.value as THREE.Texture, tex.shrub!, 'veg-shrub-eq', 'eq') : null,
        };
        this.depthMat = capShadow ? shadowDepthMaterial(this.common, -1) : null;
        const depthMD = capShadow ? shadowDepthMaterial(this.common, R_SHADOW) : null;
        const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
        let bytes = recs * 20 * 3 + rows * REC_W * 20;    // (the buffers on the GPU and the two that travel; the textures)
        for (const b of Object.values(this.bases)) bytes += b!.bytes;
        if (cards) {
          const two = !!mats.leafPre;
          this.leader('canopy', R_CARD, two ? mats.leafEq! : mats.leafCard!, 'veg_canopy');
          // (the cards' depth, drawn before anything else in the scene: it also hides what stands behind the crowns)
          if (two) this.leader('canopy', R_CARD, mats.leafPre!, 'veg_canopy_pre').mesh.renderOrder = -20;
          this.leader('trunkMid', R_CARD, mats.barkCard!, 'veg_trunk');
          this.loose = [{ part: 'canopy', mat: mats.leafLoose }, { part: 'trunkMid', mat: mats.barkLoose }];
        } else this.loose = [{ part: 'crownMid', mat: mats.leafLoose }, { part: 'trunkFar', mat: mats.barkLoose }];
        this.leader('crownMid', R_MID, mats.leafMid, 'veg_crown');
        this.leader('trunkFar', R_MID, mats.barkMid, 'veg_trunkfar');
        this.leader('crownFar', R_FAR, mats.leafFar, 'veg_crownfar');
        // the shadow passes draw the far crown for every tree near the camera; the main pass draws none of it
        if (depthMD) this.leader('crownFar', R_SHADOW, depthMD, 'vegshadow_trees', proxyMat);
        // the shrubs: each kind's near model on its near list, its far model on its far one, after the trees' lists (the
        // selector's order: wasm/accra-veg N_TREE_LIST + kind * 2 + rung). A draw is a few microseconds here: one a kind
        // costs less than one mesh of every far model whose vertices each far shrub would walk (measured, worklog)
        const sc = shrubModels?.container;
        for (let k = 0; k < SHRUB_MODELS.length; k++) {
          for (const [r, cap] of [[0, capSN], [1, capSF]] as const) {
            const list = new List(VEG_HEAD + at, cap, lf, lb);
            at += cap;
            this.lists.push(list);
            if (!sc || !cap) continue;
            const base = basePart(sc, `${SHRUB_MODELS[k]}_${r ? 'far' : 'near'}`, 'shrub');
            const mesh = new THREE.Mesh(instanced(base, list), r ? mats.shrub! : mats.shrubEq ?? mats.shrub!);
            mesh.name = `veg_shrub${r ? 'far' : ''}_${SHRUB_MODELS[k]}`;
            mesh.frustumCulled = false;
            mesh.matrixAutoUpdate = false;
            mesh.visible = false;
            list.meshes.push(mesh);
            this.group.add(mesh);
            if (!r && mats.shrubPre) {
              const pre = new THREE.Mesh(mesh.geometry, mats.shrubPre);
              pre.name = `veg_shrub_pre_${SHRUB_MODELS[k]}`; pre.renderOrder = -20; pre.frustumCulled = pre.matrixAutoUpdate = pre.visible = false; // core: its copies are the selector's, chosen for the view already
              list.meshes.push(pre); this.group.add(pre);
            }
            bytes += base.bytes;
            if ((k === SHRUB_BANANA || SHRUB_MODELS[k].startsWith('banana')) && this.depthMat) {
              // (a banana stands where a tree would and casts a shadow as one: its far model in the shadow passes only,
              // from its own lists, its count set inside the pass)
              const sg = instanced(r ? base : basePart(sc, `${SHRUB_MODELS[k]}_far`, 'shrub'), list);
              list.geos.pop();
              const sm = new THREE.Mesh(sg, proxyMat);
              sm.name = `vegshadow_banana${r}`;
              sm.frustumCulled = false;
              sm.matrixAutoUpdate = false;
              sm.customDepthMaterial = this.depthMat;
              sm.onBeforeShadow = () => { sg.instanceCount = list.count; };
              sm.onAfterShadow = () => { sg.instanceCount = 0; };
              list.meshes.push(sm);
              this.group.add(sm);
            }
          }
        }
        memory.add('vegModels', bytes);
        // ---- the programs to compile: each material on a mesh it draws (the loose ones on a part with the attributes
        // a copy has)
        for (const L of this.leaders) warm.push(new THREE.Mesh(L.mesh.geometry, L.mesh.material));
        const shrubProto = this.lists.find((l) => l.meshes.length)?.meshes[0];
        if (shrubProto) { warm.push(shrubProto); for (const m of [mats.shrub, mats.shrubPre]) if (m && m !== shrubProto.material) warm.push(new THREE.Mesh((shrubProto as THREE.Mesh).geometry, m)); }
        const looseGeo = new THREE.InstancedBufferGeometry();
        for (const [k, a] of Object.entries(this.bases[this.loose[0].part]!.attrs)) looseGeo.setAttribute(k, a);
        looseGeo.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
        looseGeo.setAttribute('aPrm', new THREE.InstancedBufferAttribute(new Uint8Array(4), 4));
        warm.push(new THREE.Mesh(looseGeo, mats.leafLoose));
        const looseBark = new THREE.InstancedBufferGeometry();
        for (const [k, a] of Object.entries(this.bases[this.loose[1].part]!.attrs)) looseBark.setAttribute(k, a);
        looseBark.setAttribute('aInst', looseGeo.getAttribute('aInst'));
        looseBark.setAttribute('aPrm', looseGeo.getAttribute('aPrm'));
        warm.push(new THREE.Mesh(looseBark, mats.barkLoose));
        lap('lists and meshes');
      } else {
        // (no lists on this preset: the buffers that travel carry the camera out and the impostors' runs back)
        const pair = () => ({ f: new Float32Array(VEG_HEAD * 4), b: new Uint8Array(VEG_HEAD * 4) });
        this.cur = pair();
        this.spare = pair();
      }
      // ---- every program now, not on the frame the first tree appears (compiled for the buffer the scene is drawn
      // into), one a frame: three puts a program's source together on this thread
      const done: Promise<unknown>[] = [];
      for (const w of warm) {
        await frame();
        const g = new THREE.Group();
        g.add(w.parent ? new THREE.Mesh((w as THREE.Mesh).geometry, (w as THREE.Mesh).material) : w);
        const target = renderer.getRenderTarget();
        renderer.setRenderTarget(o.sceneTarget());
        done.push(renderer.compileAsync(g, o.camera, o.scene));
        renderer.setRenderTarget(target);
        lap('compile a program');
      }
      // (the depth programs: the trees' shadow casters drawn for every model at once, and one copy at a time)
      const shadowLeader = this.leaders.find((L) => L.rung === R_SHADOW);
      for (const [geo, mat] of [[shadowLeader?.mesh.geometry, shadowLeader?.mesh.customDepthMaterial], [shadowLeader?.mesh.geometry, this.depthMat]] as const) {
        if (!geo || !mat) continue;
        await frame();
        const dg = new THREE.Group();
        dg.add(new THREE.Mesh(geo, mat));
        done.push(renderer.compileAsync(dg, o.camera, new THREE.Scene()));
        lap('compile a program');
      }
      await Promise.all(done);
      o.scene.add(this.group, this.farGroup);
      // ---- and every program drawn once, on nothing. A compiled program is not yet the GPU's pipeline: that is made
      // at its first draw (233 ms for the leaf cards on Apple's GPU, the first time the bench flight came close enough
      // to a tree, at the same second of two flights). One draw of one record of zeros a rung (a plant of no size, on
      // no rung), one a shrub list, and four such vertices for the impostors, for a few frames, while the layer is not
      // yet streaming
      const show = (n: number) => {
        for (const d of this.rd) { d.n = n; d.model[0] = 0; d.inst[0] = 1; }
        for (const L of this.leaders) { L.offsets[0] = 0; L.counts[0] = 3; L.tris = 0; L.mesh.visible = n > 0; }
        for (const l of this.lists) {
          l.count = n;
          for (const g of l.geos) g.instanceCount = n;
          for (const m of l.meshes) m.visible = n > 0;
        }
      };
      const wg = new THREE.BufferGeometry();
      wg.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
      wg.boundingSphere = FAR_SPHERE;
      const wm = new THREE.Mesh(wg, this.farMat);
      // (its record: one of zeros, in textures of a texel: an integer sampler with nothing of its kind bound draws
      // nothing)
      const wRec = dataTexture(new Float32Array(4), 1, 1, 'f32'), wPrm = dataTexture(new Uint8Array(4), 1, 1, 'u8x4');
      wm.onBeforeRender = (_r, _s, _c, _g, mat) => {
        const U = (mat as THREE.ShaderMaterial).uniforms;
        U.uFarRec.value = wRec; U.uFarPrm.value = wPrm;
        (mat as THREE.ShaderMaterial).uniformsNeedUpdate = true;
      };
      wm.frustumCulled = false;
      wm.layers.set(o.layer);
      this.farGroup.add(wm);
      show(1);
      for (let k = 0; k < 6; k++) await frame();
      show(0);
      this.farGroup.remove(wm);
      wg.dispose();
      wRec.dispose();
      wPrm.dispose();
      this.ready = !this.failed;
    } catch (e) {
      console.error('vegetation', e);
      this.failed = true;
    }
  }

  /** The textures as the worker decoded them, put on the GPU a piece a frame. */
  private async textures(want: { leaf: boolean; leafN: boolean; twig: boolean; twigN: boolean; bark: boolean; barkN: boolean; shrub: boolean; imp: boolean; aniso: number; shrubFar?: boolean }, frame: () => Promise<void>): Promise<VegTextures> {
    const { renderer } = this.o, laps = this.loadMs;
    const timed = (name: string, f: () => void) => {
      const t = performance.now(); f();
      laps[name] = +Math.max(laps[name] ?? 0, performance.now() - t).toFixed(2);
    };
    const aniso = Math.min(want.aniso || 4, renderer.capabilities.getMaxAnisotropy());
    let bytes = 0;
    // The bytes go to the GPU in pieces, at most STRIP_BYTES a frame, every mip level the worker's (13 Dec 2026: three.js
    // rebuilt a texture array's every level on the GPU after each layer it sent, 118 times for the barks and the
    // shrubs, about 17 ms of the GPU's time each, so the frames ran late for two seconds and, on a busy machine, the
    // main thread waited 100 to 450 ms on its calls; and each piece took a frame of its own, however small)
    const gl = renderer.getContext() as WebGL2RenderingContext, st = renderer.state as unknown as {
      bindTexture(type: number, tex: WebGLTexture): void; pixelStorei(k: number, v: number | boolean): void };
    let sent = 0;
    const room = async (n: number) => { if (sent > 0 && sent + n > STRIP_BYTES) { await frame(); sent = 0; } sent += n; };
    /** a level of a texture (`depth` 0: a flat one, its rows in pieces; else an array's layers in pieces, whole, even
     *  where one is more than a piece: a part of a layer written first has the driver clear the whole array before it,
     *  a dropped frame for the bark's, while whole layers need no clearing), an sRGB one's pieces a tenth the size */
    const send = async (target: number, tex: WebGLTexture, level: number, w: number, h: number, depth: number, data: Uint8Array, srgb: boolean) => {
      const bind = () => {
        st.bindTexture(target, tex);
        st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      };
      const cost = srgb ? SRGB_COST : 1, budget = STRIP_BYTES / cost, row = w * 4, layer = row * h;
      if (depth) {
        const n = Math.max(1, Math.floor(budget / layer));
        for (let z = 0; z < depth; z += n) {
          const k = Math.min(n, depth - z), piece = data.subarray(z * layer, (z + k) * layer);
          await room(piece.byteLength * cost);
          timed('texture layers', () => { bind(); gl.texSubImage3D(target, level, 0, 0, z, w, h, k, gl.RGBA, gl.UNSIGNED_BYTE, piece); });
        }
        return;
      }
      const n = Math.max(1, Math.floor(budget / row));
      for (let j = 0; j < h; j += n) {
        const k = Math.min(n, h - j), piece = data.subarray(j * row, (j + k) * row);
        await room(piece.byteLength * cost);
        timed('texture rows', () => { bind(); gl.texSubImage2D(target, level, 0, j, w, k, gl.RGBA, gl.UNSIGNED_BYTE, piece); });
      }
    };
    /** the worker's levels as three takes them, for the storage it makes (the bytes are sent by `send`) */
    const levelsOf = (data: Uint8Array, mips: Uint8Array[] | undefined, w: number, h: number) =>
      mips ? [data, ...mips].map((d, l) => ({ data: d, width: Math.max(1, w >> l), height: Math.max(1, h >> l) })) : null;
    /** all the levels sent, or the first and the GPU's mipmaps where the worker sent none (then three's storage holds
     *  every level); then whole again, should three ever send it afresh (a lost context: its GPU mipmaps then) */
    const fill = async (t: THREE.Texture, target: number, lv: { data: Uint8Array; width: number; height: number }[] | null, w: number, h: number, depth: number, data: Uint8Array) => {
      const tex = (renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture, srgb = t.colorSpace === THREE.SRGBColorSpace;
      if (tex && lv) for (let l = 0; l < lv.length; l++) await send(target, tex, l, lv[l].width, lv[l].height, depth, lv[l].data, srgb);
      else if (tex) {
        await send(target, tex, 0, w, h, depth, data, srgb);
        await frame(); sent = 0;
        timed('texture mips', () => { st.bindTexture(target, tex); gl.generateMipmap(target); });
      }
      t.mipmaps = [];
      t.generateMipmaps = true;
      t.source.dataReady = true;
    };
    const flat = async (name: string, srgb = false, cut = false): Promise<THREE.Texture> => {
      const m = await this.got(name);
      let t: THREE.Texture, side: number;
      let lv: ReturnType<typeof levelsOf> = null, pix: { data: Uint8Array; w: number; h: number } | null = null;
      if (m.type === 'layers') {
        if (m.ms !== undefined) laps[`${name} cover mips (worker)`] = +m.ms.toFixed(1);
        // pixels: three makes the texture's storage, every level, and the bytes go up in pieces (the twig atlas, 4096 x
        // 2048, in one copy held the main thread 24 to 170 ms; a strip of 4 MB 0.1 to 0.3 ms, 11 Dec 2026)
        const w = m.size, h = m.h ?? m.size;
        t = new THREE.DataTexture(m.data, w, h, THREE.RGBAFormat);
        t.magFilter = THREE.LinearFilter;
        side = Math.sqrt(w * h);
        pix = { data: m.data, w, h };
        lv = levelsOf(m.data, m.mips, w, h);
        if (lv) t.mipmaps = lv as unknown as THREE.Texture['mipmaps'];
        t.source.dataReady = false;
      } else {
        // (a bitmap, where the worker could not hand over pixels: its upload can wait on the GPU process)
        const bm = (m as Extract<VegAnswer, { type: 'bitmap' }>).bitmap;
        t = new THREE.Texture(bm);
        side = bm.width;
      }
      t.flipY = false;                                    // flipped while decoding
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      // (a cut-out's colour and cover read with no anisotropic filtering: its samples along a card seen aslant average
      // the leaves with the gaps between them, under the cut, and the leaf cards went thin and pale past a few tens of
      // metres while their impostors, baked up close, kept every leaf; 12 Dec 2026. The cover mips hold the cover)
      t.anisotropy = cut ? 1 : aniso;
      // (the worker's levels where it sent them: three then makes storage for them and builds none)
      t.generateMipmaps = !lv;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.needsUpdate = true;
      await frame(); sent = 0;
      timed('texture storage', () => renderer.initTexture(t));
      if (pix) await fill(t, gl.TEXTURE_2D, lv, pix.w, pix.h, 0, pix.data);
      bytes += textureBytes(side, side);
      return t;
    };
    const array = async (name: string, srgb: boolean): Promise<{ value: THREE.Texture }> => {
      const m = await this.got(name) as Extract<VegAnswer, { type: 'layers' }>;
      const t = new THREE.DataArrayTexture(m.data, m.size, m.size, m.layers);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      // its storage, every level (the worker's), made empty; the layers go up in pieces, level by level
      const lv = levelsOf(m.data, m.mips, m.size, m.size);
      if (lv) t.mipmaps = lv as unknown as THREE.Texture['mipmaps'];
      t.generateMipmaps = !lv;
      t.source.dataReady = false;
      t.needsUpdate = true;
      await frame(); sent = 0;
      timed('texture storage', () => renderer.initTexture(t));
      await fill(t, gl.TEXTURE_2D_ARRAY, lv, m.size, m.size, m.layers, m.data);
      bytes += textureBytes(m.size, m.size) * m.layers;
      return { value: t };
    };
    // (the old leaf atlas, for the hedges only; the trees' twigs are the playground's photographs, in sRGB)
    const leaf = want.leaf ? await flat('leaf', false, true) : null;
    const leafN = want.leafN ? await flat('leafN') : null;
    const twig = want.twig ? await flat('twig', true, true) : null;
    const twigN = want.twigN ? await flat('twigN') : null;
    const bark = want.bark ? await array('bark', true) : null;
    const barkN = want.barkN ? await array('barkN', false) : null;
    // the shrubs' far pictures (tools/veg/shrubfar.py), and their painted atlas (tools/veg/shrubtex.ts)
    const shrubF = want.shrubFar ? (await array('shrubF', true)).value : null;
    const shrub = want.shrub ? { col: await array('shrubC', true), nrm: await array('shrubN', false) } : null;
    // (the impostors' atlases, a layer a model (tools/veg/impbake.mjs): UASTC, sent to the GPU as it takes it (ASTC or
    // BC7, a byte a texel), their own mips (each keeps its crown's cover); square roots of colour, read as they are;
    // a layer a frame)
    let imp: { col: THREE.Texture; nrm: THREE.Texture; vis: THREE.Texture } | null = null;
    if (want.imp) {
      try {
        const at = this.pictures.url;
        const k = await loadKtx2(renderer, [`${at}timp_col.ktx2`, `${at}timp_nrm.ktx2`, `${at}timp_vis.ktx2`], { color: [false, false, false], aniso: 1 });
        const [col, nrm, vis] = k.textures as THREE.CompressedArrayTexture[];
        for (const t of [col, nrm, vis]) {
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          const n = (t.image as unknown as { depth: number }).depth;
          for (let l = 0; l < n; l++) {
            t.addLayerUpdate(l);
            t.needsUpdate = true;
            await frame();
            timed('impostor layer upload', () => renderer.initTexture(t));
          }
        }
        bytes += k.gpuBytes;
        imp = { col, nrm, vis };
      } catch (e) { console.warn('tree impostors not loaded (the ellipsoids stand in):', e); }
    }
    return { leaf, leafN, twig, twigN, bark, barkN, shrub, shrubF, imp, bytes };
  }

  /** Draw or hide all of it, and stop or resume its work each frame: the measuring tools' on and off on one page
   *  (what is loaded stays loaded) */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.group.visible = this.farGroup.visible = on;
    this.dirty = true;
  }

  /** The shrubs' models on or off on one page (tools/veg/prof.mjs --toggle=shrubs): off, every shrub is its impostor. */
  setShrubDetail(on: boolean): void {
    this.shrubOn = on;
    this.dirty = true;
  }

  /** The hiding on or off on one page (tools/veg/prof.mjs --toggle=hide), where the preset has it. */
  setHide(on: boolean): void {
    this.hideOn = on;
    this.dirty = true;
  }

  /** Time `n` selections in the worker at the camera's pose (ms: least, median, 99th percentile, longest), for the
   *  measuring tools */
  benchSelect(n = 200): Promise<{ min: number; p50: number; p99: number; max: number; visited: number } | null> {
    if (!this.worker) return Promise.resolve(null);
    return new Promise((resolve) => {
      const go = () => {
        if (!this.spare) { setTimeout(go, 10); return; }
        this.benchDone = resolve;
        this.request(this.o.camera, this.lastF || 900, n);
      };
      go();
    });
  }

  setSeason(dry: number): void { (this.common.uVegSeason.value as THREE.Vector2).x = Math.max(0, Math.min(1, dry)); }

  /** A tree struck by a vehicle (the game: src/game/game.ts): where it stands (world x, z), the way it was pushed and how
   *  hard (0 .. 1). It sways and settles in a few seconds, its crown's leaves fluttering (VERT_PARS); the last four
   *  struck at once. Nothing a frame: a few uniforms set here, and the shaders' loop over them stops when they have. */
  shake(x: number, z: number, dx: number, dz: number, s: number): void {
    const k = this.hitAt, c = this.common;
    (c.uVegHitP.value as THREE.Vector4[])[k].set(x, z, this.time, s);
    (c.uVegHitD.value as THREE.Vector2[])[k].set(dx, dz);
    this.hitAt = (k + 1) % HITS;
    c.uVegHits.value = Math.min(HITS, (c.uVegHits.value as number) + 1);
    this.hitUntil = this.time + 5;
  }

  /** A tree knocked down (the game): not drawn where it stood (world x, z) from now on, on any rung; the last 32. */
  gone(x: number, z: number): void {
    const c = this.common, list = c.uVegGone.value as THREE.Vector2[];
    list[this.goneAt].set(x, z);
    this.goneAt = (this.goneAt + 1) % GONE;
    const n = c.uVegGoneN.value = Math.min(GONE, (c.uVegGoneN.value as number) + 1);
    const b = c.uVegGoneBox.value as THREE.Vector4;
    b.set(Infinity, Infinity, -Infinity, -Infinity);
    for (let i = 0; i < n; i++) b.set(Math.min(b.x, list[i].x - 1), Math.min(b.y, list[i].y - 1), Math.max(b.z, list[i].x + 1), Math.max(b.w, list[i].y + 1));
  }

  /**
   * A knocked-down tree's copy, drawn where its body is (src/game/draw.ts drawLoose): `look` its model, and 128 where it
   * stood in a flowering tone (src/gen/collide.ts), `cap` how many at once. Its parts are the near rung's (else the
   * middle's), its model's stretch of every model's, with materials of their own that read the instance from small
   * buffers: the place and scale (aInst, its rung the always drawn one + 4), the look (aPrm: its third and fourth bytes
   * from the loose record) and the turn (aRot). Null before the models are in.
   */
  debris(look: number, cap: number, own?: Container): THREE.Object3D | null {
    const model = look & 127, tm = VEG_TREE_MODELS[model];
    if (!tm || !this.loose.length) return null;
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    const prm = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4);
    const rot = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [inst, prm, rot]) a.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.Group(), geos: THREE.InstancedBufferGeometry[] = [];
    for (const p of this.loose) {
      // (`own`: a model grown elsewhere, in this container's parts, drawn whole as this model: the plant playground's
      // palms, grown in the page by palm.rs, drawn by the game's own materials (palms session, 12 Dec 2026))
      const base = own ? basePart(own, p.part, p.part.startsWith('trunk') ? 'trunk' : 'cards') : this.bases[p.part]!, R = this.ranges[p.part]!;
      const geo = new THREE.InstancedBufferGeometry();
      for (const k in base.attrs) geo.setAttribute(k, base.attrs[k]);
      geo.setIndex(base.index);
      if (own) geo.setDrawRange(0, base.index.count);
      else geo.setDrawRange(R[tm.geo * 2], R[tm.geo * 2 + 1]);
      geo.setAttribute('aInst', inst);
      geo.setAttribute('aPrm', prm);
      geo.setAttribute('aRot', rot);
      geo.instanceCount = 0;
      geo.boundingSphere = FAR_SPHERE;
      const m = new THREE.Mesh(geo, p.mat);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      // (a shadow caster in the nearest cascades with the trees' own depth program, as the shadow casters' rung is:
      // src/render/lighting casts by this name)
      m.name = 'vegshadow_loose';
      if (this.depthMat) m.customDepthMaterial = this.depthMat;
      geos.push(geo);
      g.add(m);
    }
    g.matrixAutoUpdate = false;
    const fa = inst.array as Float32Array, ba = prm.array as Uint8Array, ra = rot.array as Float32Array;
    // (its second byte: no species of its own, a flowering tone where it flowered (its model says in what), height class 1)
    const p1 = ((look & 128 ? 5 : 0) << 3) | (1 << 6);
    g.userData.place = (k: number, at: THREE.Vector3, qq: THREE.Quaternion, rec: Float32Array, o: number) => {
      // (the loose record: its scale at 8, its look's third and fourth bytes as one number at 11)
      fa[k * 4] = at.x; fa[k * 4 + 1] = at.y; fa[k * 4 + 2] = at.z; fa[k * 4 + 3] = Math.min(2.99, rec[o + 8]) + 4 * (3 + 4) + model * VEG_MODEL_STEP;
      const more = rec[o + 11];
      ba[k * 4] = 0; ba[k * 4 + 1] = p1; ba[k * 4 + 2] = more & 255; ba[k * 4 + 3] = (more >> 8) & 255;
      ra[k * 4] = qq.x; ra[k * 4 + 1] = qq.y; ra[k * 4 + 2] = qq.z; ra[k * 4 + 3] = qq.w;
    };
    g.userData.count = (n: number) => {
      for (const geo of geos) geo.instanceCount = n;
      if (n) inst.needsUpdate = prm.needsUpdate = rot.needsUpdate = true;
    };
    return g;
  }

  /** A row of a model's column of the model table, sent to the GPU with the table: the plant playground's palm sliders
   *  (tools/veg/palms.ts: its swing, row 9, and its bark tint, row 4), on a slider's input only, never in the frame loop */
  setModelRow(model: number, row: number, v: readonly number[]): void {
    (this.modelTex.image.data as Float32Array).set(v.slice(0, 4), (row * MAX_DRAWS + model) * 4);
    this.modelTex.needsUpdate = true;
  }

  /** the vertices each part already has, for what is grown to go in after them (wasm/accra-trees `grow_eden` `at`) */
  get partVerts(): number[] { return PARTS.map((p) => (this.stock && this.bases[p] ? this.stock.parts.i16(`${p}_pos`).length / 4 : 0)); }

  ownCount = 0;
  /** A project's own trees (src/veg/own.ts), all of them, each in the place of a model that no plant there is dealt: their measures and looks in
   *  the model table, their parts after the ready models' in the same buffers, so they are drawn in the same draws. The chunks are to be added
   *  again after it (their plants' heights are others). Of an edit, never of the frame loop */
  setOwn(own: readonly OwnModel[]): void {
    this.ownCount = own.length;
    const t = modelTable(this.pictures.imps), at = (m: number, r: number): number => (r * MAX_DRAWS + m) * 4, heights = new Float32Array(N_MODEL).fill(10);
    VEG_TREE_MODELS.forEach((m, i) => { heights[i] = VEG_TREE_GEO[m.geo].height; this.geoOf[i] = m.geo; });
    own.forEach((o, i) => {
      for (let r = 0; r < MT_ROWS; r++) t.copyWithin(at(o.slot, r), at(o.like, r), at(o.like, r) + 4);
      t.set([o.height, o.trunk], at(o.slot, 0)); t.set(o.centre, at(o.slot, 1)); t.set(o.radii, at(o.slot, 2));
      for (let k = 0; k < 3; k++) { t[at(o.slot, 6) + k] *= o.leaf[k]; t[at(o.slot, 4) + k] *= o.bark[k]; }
      // (no picture of it is baked: far off, and at any distance on Low, it is the ready tree's it was made from, at its own height, its leaves' tint over it)
      const k = o.height / (t[at(o.like, 0)] || 1);
      for (let c = 0; c < 4; c++) t[at(o.slot, 7) + c] *= k;
      for (let c = 0; c < 3; c++) t[at(o.slot, 8) + c] *= o.leaf[c];
      t[at(o.slot, 8) + 3] *= k; t[at(o.slot, 4) + 3] *= k;
      heights[o.slot] = o.height; this.geoOf[o.slot] = VEG_TREE_GEO.length + i;
    });
    (this.modelTex.image.data as Float32Array).set(t); this.modelTex.needsUpdate = true;
    this.worker?.postMessage({ type: 'heights', heights } satisfies VegRequest);
    const { stock } = this; if (!stock) return;
    for (const part of PARTS) {
      if (!this.bases[part]) continue;
      const all = [stock.parts, ...own.map((o) => o.parts)], cards = !part.startsWith('trunk'), made = new Map<string, Float32Array | Int16Array | Int8Array | Uint8Array | Uint32Array>();
      const join = <A extends Float32Array | Int16Array | Int8Array | Uint8Array | Uint32Array>(k: string, make: (n: number) => A, read: (c: Container) => ArrayLike<number>): number[] => {
        const l = all.map(read), out = make(l.reduce((n, a) => n + a.length, 0)), from: number[] = []; let n = 0;
        for (const a of l) { out.set(a, n); from.push(n); n += a.length; }
        made.set(`${part}_${k}`, out); return from;
      };
      join('pos', (n) => new Int16Array(n), (c) => c.i16(`${part}_pos`)); join('nrm', (n) => new Int8Array(n), (c) => c.i8(`${part}_nrm`)); join('uv', (n) => new Float32Array(n), (c) => c.f32(`${part}_uv`));
      if (cards) { join('card', (n) => new Int16Array(n), (c) => c.i16(`${part}_card`)); join('leaf', (n) => new Uint8Array(n), (c) => c.u8(`${part}_leaf`)); } else join('ao', (n) => new Uint8Array(n), (c) => c.u8(`${part}_ao`));
      const idx = (c: Container): Uint32Array | Uint16Array => (c.dtype(`${part}_idx`) === 'u32' ? c.u32(`${part}_idx`) : c.u16(`${part}_idx`)), from = join('idx', (n) => new Uint32Array(n), idx);
      const get = (k: string): never => made.get(k) as never, base = basePart({ i16: get, i8: get, u8: get, u16: get, f32: get, u32: get, dtype: () => 'u32' } as unknown as Container, part, cards ? 'cards' : 'trunk');
      this.bases[part] = base;
      this.ranges = { ...this.ranges, [part]: Uint32Array.from([...stock.ranges[part]!, ...own.flatMap((o, i) => [from[i + 1], idx(o.parts).length])]) };
      for (const L of this.leaders) {
        if (L.part !== part) continue;
        const was = L.mesh.geometry, g = new THREE.InstancedBufferGeometry();
        for (const k in base.attrs) g.setAttribute(k, base.attrs[k]);
        g.setIndex(base.index); g.instanceCount = 0; g.boundingSphere = FAR_SPHERE;
        L.mesh.geometry = g; L.type = (this.o.renderer.getContext() as WebGL2RenderingContext).UNSIGNED_INT; L.bytes = 4; L.mesh.visible = false; was.dispose();
      }
    }
    // (what was in view is drawn from the old numbers until the worker's next answer: nothing, for that moment)
    this.dirty = true;
  }

  /** Every frame, before the render: the light, the time and the size of a pixel for the shaders, and a word to the
   *  worker when the camera has moved or turned enough. `agl`: the camera's height above the ground (m). */
  update(camera: THREE.PerspectiveCamera, agl: number, dt: number): void {
    if (!this.ready || !this.enabled) return;
    const t0 = performance.now(), mm = this.mm;
    const { o } = this, { q } = o;
    this.time += dt;
    // (the camera's height and speed, for how far it may go before the next pass: the hiding)
    this.agl = agl;
    if (dt > 0 && this.prevPos.x < 1e8) this.speed += (camera.position.distanceTo(this.prevPos) / dt - this.speed) * Math.min(1, dt * 4);
    this.prevPos.copy(camera.position);
    // (the trees struck have settled: the shaders' loop over them stops)
    if (this.hitUntil >= 0 && this.time > this.hitUntil) { this.common.uVegHits.value = 0; this.hitUntil = -1; }
    // the light, for the impostors and the leaves' sky light
    const sun = o.sun(), hemi = o.hemi, env = o.env();
    const sunI = sun.intensity / Math.PI;
    (this.lightU.uVegSunDir.value as THREE.Vector3).copy(sun.position).normalize();
    (this.lightU.uVegSun.value as THREE.Vector3).set(sun.color.r * sunI, sun.color.g * sunI, sun.color.b * sunI);
    const hI = hemi.intensity / Math.PI;
    (this.lightU.uVegSkyC.value as THREE.Vector3).set(hemi.color.r * hI, hemi.color.g * hI, hemi.color.b * hI);
    (this.lightU.uVegGroundC.value as THREE.Vector3).set(hemi.groundColor.r * hI, hemi.groundColor.g * hI, hemi.groundColor.b * hI);
    const e = this.tmpC.copy(o.horizon.value).lerp(o.top.value, 0.35);
    (this.lightU.uVegEnv.value as THREE.Vector3).set(e.r * env, e.g * env, e.b * env);
    this.common.uVegSky.value = Math.min(1.6, sunI * 0.36);
    o.renderer.getDrawingBufferSize(this.size);
    const F = this.size.y / (2 * Math.tan((camera.fov * Math.PI) / 360));
    // (the sway, as strong as the one wind is: 1 at the sea breeze it was tuned in, none in still air; src/core/wind.ts)
    (this.common.uVegLod.value as THREE.Vector4).set(F, BAND, this.time, q.vegWind ? wind.speed / SEA_BREEZE.speed : 0);
    windToward(this.windTo); (this.common.uVegWindDir.value as THREE.Vector2).set(this.windTo.x, this.windTo.z);
    // the radius kept at this height (src/veg/layer.ts), eased so the edge does not jump as the camera climbs
    const edge = this.common.uVegEdge as { value: number };
    edge.value += (Math.max(vegRadiusAt(q, agl), 1) - edge.value) * Math.min(1, dt * 3);
    // ask again when the camera has gone far enough for a plant to change rung or come into view: a share of the
    // distance to the nearest plants (which is at least the height above them), or a turn of a few degrees; or when
    // the radius has grown by a twentieth since
    const moved = camera.position.distanceTo(this.lastPos), turned = camera.quaternion.angleTo(this.lastQuat);
    // (or when more of the open air shows than was asked for)
    let more = false; if (this.outAsked) { const o = this.outNow, a = this.out; more = !mainCull.outlook(0.02, o, 'past') || o[0] < a[0] || o[1] < a[1] || o[2] > a[2] || o[3] > a[3]; }
    if (more || this.dirty || this.again || moved > Math.max(0.8, 0.04 * (agl - 15)) || turned > 0.08 || F !== this.lastF || Math.abs(edge.value - this.reqEdge) > 0.05 * this.reqEdge + 1) {
      this.request(camera, F);
    }
    mm.frame += performance.now() - t0; mm.frames++;
  }

  /** Ask the worker for the lists and the impostors' runs at this camera: the camera goes in the head of the free
   *  pair of buffers. One request at a time: while one is out, the next waits for it. */
  private request(camera: THREE.PerspectiveCamera, F: number, runs = 0): void {
    const sp = this.spare;
    if (!sp) { this.again = true; return; }
    const t0 = performance.now();
    const q = this.o.q, P = sp.f;
    this.dirty = this.again = false;
    this.lastPos.copy(camera.position);
    this.lastQuat.copy(camera.quaternion);
    this.lastF = F;
    // the lists' origin: near the camera, so the GPU works in small numbers; moved in 64 m steps
    const ox = this.reqOx = Math.round(camera.position.x / 64) * 64, oz = this.reqOz = Math.round(camera.position.z / 64) * 64;
    // (the view matrix as the camera stands now: the renderer brings it up to date only when it draws, and after a
    // jump last frame's frustum would cull everything round the new place until the camera next moved)
    camera.updateMatrixWorld();
    const w = this.wide;
    w.fov = Math.min(camera.fov + WIDE, 150); w.aspect = camera.aspect; w.near = camera.near; w.far = camera.far;
    w.updateProjectionMatrix();
    // (from indoors only what shows through the way out: src/render/mainCull.ts outlook)
    this.m4.copy(w.projectionMatrix); this.outAsked = mainCull.outlook(OUT_PAD, this.out, 'past'); if (this.outAsked) mainCull.narrow(this.m4, camera.projectionMatrix, this.out);
    this.frustum.setFromProjectionMatrix(this.m4.multiply(camera.matrixWorldInverse));
    P[0] = camera.position.x; P[1] = camera.position.y; P[2] = camera.position.z; P[3] = F;
    P[4] = q.vegCardPx; P[5] = q.vegCrownPx * 2.6; P[6] = q.vegCrownPx; P[7] = BAND; P[8] = KEEP;
    P[9] = q.vegCardMax; P[10] = q.vegCrownMax / 3; P[11] = q.vegCrownMax;
    const shadowCap = this.rungCap[R_SHADOW];
    P[12] = shadowCap ? q.vegShadowR : 0; P[13] = shadowCap;
    P[14] = ox; P[15] = oz;
    for (let k = 0; k < 6; k++) {
      const pl = this.frustum.planes[k];
      P[16 + k * 4] = pl.normal.x; P[17 + k * 4] = pl.normal.y; P[18 + k * 4] = pl.normal.z; P[19 + k * 4] = pl.constant;
    }
    // the impostors: within the radius in force, over the height on screen where they vanish
    this.reqEdge = (this.common.uVegEdge as { value: number }).value;
    P[40] = this.reqEdge; P[41] = q.vegMinPx;
    // the shrubs' ladder (no lists on this preset: none, and every shrub is its impostor)
    const sn = this.shrubOn ? this.lists[0]?.cap ?? 0 : 0, sf = this.shrubOn ? this.lists[1]?.cap ?? 0 : 0;
    P[42] = sn ? q.shrubPx : 0; P[43] = sf ? q.shrubFarPx : 0; P[44] = sn ? q.shrubMax : 0; P[45] = sf ? q.shrubFarMax : 0;
    // the hiding (Quality.vegHide): the view's turn and its wide frustum's scales; how far the camera may go before the
    // lists that come back are replaced (the move that asks again, update(), and what it covers until the answer is in);
    // where its depths go back. Only near the ground: from higher up what stands in front is below what is behind it
    P[57] = 0;
    if (this.hideOff && this.hideOn && this.agl < 60) {
      const e = camera.matrixWorldInverse.elements, pm = w.projectionMatrix.elements;
      P[46] = e[0]; P[47] = e[4]; P[48] = e[8]; P[49] = e[1]; P[50] = e[5]; P[51] = e[9]; P[52] = e[2]; P[53] = e[6]; P[54] = e[10];
      P[55] = pm[0]; P[56] = pm[5]; P[57] = q.vegHide;
      P[58] = Math.max(0.8, 0.04 * (this.agl - 15)) + this.speed * 0.05 + 0.2;
      P[60] = this.hideOff;
      const h = this.hideAt;
      h.R.set(P[46], P[47], P[48], P[49], P[50], P[51], P[52], P[53], P[54]); h.C.copy(camera.position); h.p00 = pm[0]; h.p11 = pm[5];
    }
    this.spare = null;
    this.away = sp;
    const msg = this.selMsg, move = this.selMove;
    msg.id++; msg.f = sp.f; msg.b = sp.b; msg.runs = runs;
    move[0] = sp.f.buffer; move[1] = sp.b.buffer;
    this.worker!.postMessage(msg, move);
    this.mm.request += performance.now() - t0; this.mm.requests++;
  }

  /** the records `[at, at + n)` to the records' textures at their next draw: a range a row (three sends a row at most
   *  in one call) */
  private sendRecords(at: number, n: number, k: number): number {
    const rr = this.recRanges, pr = this.prmRanges;
    for (let t = at, end = at + n; t < end && k < rr.length;) {
      const e = Math.min(end, (Math.floor(t / REC_W) + 1) * REC_W);
      rr[k].start = pr[k].start = t * 4; rr[k].count = pr[k].count = (e - t) * 4;
      this.recTex!.updateRanges.push(rr[k]); this.prmTex!.updateRanges.push(pr[k]);
      k++;
      t = e;
    }
    return k;
  }

  /** The worker's answer. Its buffers become the lists' data as they are (the shrubs' vertex attributes, the trees'
   *  textures: the ranges that hold records go to the GPU at the next draw), and the pair that was drawn until now is
   *  free for the next request. */
  private onLists(m: Extract<VegAnswer, { type: 'lists' }>): void {
    const t0 = performance.now();
    const f = m.f, st = this.st, got = this.away;
    if (!got) return;
    got.f = f; got.b = m.b;
    this.away = null;
    this.spare = this.cur;
    this.cur = got;
    const ms = f[VEG_H.ms];
    st.selects++; st.selectMs += (ms - st.selectMs) * 0.1; st.selectMsMax = Math.max(st.selectMsMax, ms); st.visited = f[VEG_H.visited];
    st.impostors = f[VEG_H.plants];
    // the hiding: the view it was made through and its depths, for the impostors
    st.hidden = f[VEG_H.hide + 3];
    if (this.hideTex && this.farMat) {
      const U = this.farMat.uniforms, hp = U.uHideP.value as THREE.Vector4, rows = f[VEG_H.hide + 1];
      if (rows > 0) {
        const t = this.hideTex, h = this.hideAt;
        // (sent whole, 86 KB a selection: three's update ranges take four channels to a texel, and this has one)
        (t.image as { data: Float32Array }).data = f.subarray(this.hideOff, this.hideOff + VEG_HIDE_W * VEG_HIDE_H);
        t.needsUpdate = true;
        (U.uHideR.value as THREE.Matrix3).copy(h.R);
        (U.uHideC.value as THREE.Vector3).copy(h.C);
        hp.set(h.p00, h.p11, f[VEG_H.hide], rows);
        U.uHideK.value = f[VEG_H.hide + 2];
      } else hp.z = 0;
    }
    if (f[VEG_H.bench] >= 0 && this.benchDone) {
      this.benchDone({ min: f[VEG_H.bench], p50: f[VEG_H.bench + 1], p99: f[VEG_H.bench + 2], max: f[VEG_H.bench + 3], visited: st.visited });
      this.benchDone = null;
    }
    // (the origin is the one this answer was made for: requests go one at a time)
    const ox = this.reqOx, oz = this.reqOz;
    if (ox !== this.group.position.x || oz !== this.group.position.z) {
      this.group.position.set(ox, 0, oz);
      this.group.updateMatrix();
      this.group.updateMatrixWorld(true);
    }
    st.card = st.mid = st.far = st.shadow = st.shrubNear = st.shrubFar = st.tris = st.models = 0;
    // ---- the trees: each rung's models in view, their records one stretch after another from the rung's place (the
    // selector writes them in the models' order), a draw each
    const rec = this.recTex, prm = this.prmTex;
    if (rec && prm) {
      (rec.image as { data: Float32Array }).data = f.subarray(VEG_HEAD * 4, VEG_HEAD * 4 + rec.image.width * rec.image.height * 4);
      (prm.image as { data: Uint8Array }).data = m.b.subarray(VEG_HEAD * 4, VEG_HEAD * 4 + prm.image.width * prm.image.height * 4);
      rec.updateRanges.length = prm.updateRanges.length = 0;
      let ranges = 0;
      for (let r = 0; r < N_RUNG; r++) {
        const d = this.rd[r], at0 = this.rungAt[r];
        let at = at0, n = 0;
        for (let a = 0; a < N_MODEL; a++) {
          const c = f[a * 4 + r];
          if (!c) continue;
          if (a < N_TREE) { d.model[n] = a; d.inst[n] = c; this.drawTable[r * MAX_DRAWS + n] = at; n++; }
          at += c;
        }
        d.n = n;
        const used = at - at0;
        if (used) ranges = this.sendRecords(at0, used, ranges);
        if (r === R_CARD) st.card = used; else if (r === R_MID) st.mid = used; else if (r === R_FAR) st.far = used; else st.shadow = used;
        if (r !== R_SHADOW) st.models += n;
      }
      if (ranges) { rec.needsUpdate = true; prm.needsUpdate = true; }
      this.drawTex.needsUpdate = true;
      // each part's stretch of the index for each draw, and the triangles it draws
      for (const L of this.leaders) {
        const d = this.rd[L.rung], R = this.ranges[L.part]!;
        let tris = 0;
        for (let k = 0; k < d.n; k++) {
          const g = this.geoOf[d.model[k]];
          L.offsets[k] = R[g * 2] * L.bytes; L.counts[k] = R[g * 2 + 1];
          tris += (R[g * 2 + 1] / 3) * d.inst[k];
        }
        L.tris = tris;
        L.mesh.visible = d.n > 0;
        if (L.rung !== R_SHADOW) st.tris += tris;
      }
    }
    // ---- the shrubs' lists: their records' ranges to the GPU, their counts to their meshes
    const lf = this.listF, lb = this.listB;
    if (lf && lb) {
      lf.array = f; lb.array = m.b;
      const rf = lf.updateRanges, rb = lb.updateRanges;
      rf.length = rb.length = 0;
      for (let i = 0; i < this.lists.length; i++) {
        const list = this.lists[i];
        const n = list.count = Math.min(f[N_TREE_LIST + i], list.cap);
        if (n) {
          list.rf.count = list.rb.count = n * 4;
          rf.push(list.rf); rb.push(list.rb);
        }
        for (let k = 0; k < list.geos.length; k++) list.geos[k].instanceCount = n;
        for (let k = 0; k < list.meshes.length; k++) list.meshes[k].visible = n > 0;
        const info = SHRUB_MODEL_INFO[i >> 1] ?? SHRUB_SHAPE_TRIS[(i >> 1) - N_SHRUB];
        if (i & 1) { st.shrubFar += n; st.tris += n * info.farTris; } else { st.shrubNear += n; st.tris += n * info.nearTris; }
      }
      if (rf.length) { lf.needsUpdate = true; lb.needsUpdate = true; }
    }
    // the impostors: each block's runs in view
    const blocks = this.blocks;
    for (let i = 0; i < blocks.length; i++) { const blk = blocks[i]; if (blk) blk.n = blk.rest = 0; }
    const runs = st.runs = f[VEG_H.runs];
    for (let k = 0; k < runs; k++) {
      const o = VEG_H.run0 + k * 3, blk = blocks[f[o]];
      if (!blk || blk.n >= BLOCK_RUNS) continue;
      blk.starts[blk.n] = f[o + 1]; blk.counts[blk.n] = f[o + 2];
      if (blk.n > 0) blk.rest += f[o + 2] / 3;
      blk.n++;
    }
    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      if (!blk) continue;
      blk.mesh.visible = blk.n > 0;
      if (blk.n) blk.geo.setDrawRange(blk.starts[0] / 2, blk.counts[0]);
    }
    // the thresholds in force go to the shaders, which fade by them
    const T = (k: number) => Math.min(f[VEG_H.thr + k], 1e9);
    (this.common.uVegShadowR as { value: number }).value = f[VEG_H.shadowR];
    this.rung[R_CARD].set(T(0), 1e9);
    this.rung[R_MID].set(T(1), T(0));
    this.rung[R_FAR].set(T(2), T(1));
    this.farRung.set(this.o.q.vegMinPx, T(2));
    const TS = (k: number) => Math.min(f[VEG_H.shrubThr + k], 1e9);
    this.shrubRung[0].set(TS(0), 1e9);
    this.shrubRung[1].set(TS(1), TS(0));
    this.shrubFarRung.set(this.o.q.vegMinPx, TS(1));
    const took = performance.now() - t0;
    st.applyMs += (took - st.applyMs) * 0.1; st.applyMsMax = Math.max(st.applyMsMax, took);
    const mm = this.mm;
    mm.answer += took; mm.answers++; if (took > mm.answerMax) mm.answerMax = took;
  }

  resetMain(): void { const m = this.mm; m.frames = m.frame = m.requests = m.request = m.answers = m.answer = m.answerMax = m.chunks = m.chunk = 0; }

  stats(): Record<string, unknown> {
    const s = this.st, mm = this.mm;
    return { ready: this.ready, chunks: s.chunks, plants: s.impostors, cards: s.card, mid: s.mid, far: s.far, shadow: s.shadow, shrubNear: s.shrubNear, shrubFar: s.shrubFar, listTris: s.tris,
      // (the tree models drawn, over the three rungs: a draw each, in one call a rung's part with WEBGL_multi_draw)
      models: s.models, multiDraw: !!this.multiDraw,
      // (impostors: blocks of vertices in use, and the runs of them drawn)
      blocks: s.blocks, runs: s.runs,
      hidden: s.hidden,
      selects: s.selects, selectMs: +s.selectMs.toFixed(3), selectMsMax: +s.selectMsMax.toFixed(3), visited: s.visited,
      // (selectMs: in the worker; applyMs: the main thread's part of an answer)
      applyMs: +s.applyMs.toFixed(3), applyMsMax: +s.applyMsMax.toFixed(3),
      main: { frame: mm.frame / Math.max(1, mm.frames), request: mm.request / Math.max(1, mm.requests), answer: mm.answer / Math.max(1, mm.answers),
        answerMax: mm.answerMax, answersPerFrame: mm.answers / Math.max(1, mm.frames), chunk: mm.chunk / Math.max(1, mm.chunks) },
      load: this.loadMs,
      thresholds: [this.rung[0].x, this.rung[1].x, this.rung[2].x].map((v) => (v >= 1e9 ? null : +v.toFixed(1))) };
  }
}

interface VegTextures {
  /** the old leaf atlas and its normals: the hedges' (Vegetation.leafKit) */
  leaf: THREE.Texture | null; leafN: THREE.Texture | null;
  /** the trees' twig atlas (sRGB) and its slopes / light-through / leaflet map */
  twig: THREE.Texture | null; twigN: THREE.Texture | null;
  bark: { value: THREE.Texture } | null; barkN: { value: THREE.Texture } | null;
  imp: { col: THREE.Texture; nrm: THREE.Texture; vis: THREE.Texture } | null;
  /** the shrubs' atlas: colour (alpha the outline), and relief / gloss / tint flag */
  shrub: { col: { value: THREE.Texture }; nrm: { value: THREE.Texture } } | null;
  /** the shrubs' far pictures, two a kind */
  shrubF: THREE.Texture | null;
  bytes: number;
}
