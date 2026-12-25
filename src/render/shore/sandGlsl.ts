// The beach's sand in the terrain's shader (Quality.sandKinds; docs/research/sea-shore/02-sand-and-wet-shore.md).
// Kobina, 22 Dec 2026: "not real PBR beach sand texture, sand sparkles. I want sand varieties"; of the sparkle, "you
// occasionally see individual sparkling particles".
//
// - Kinds: nine (src/shore/settings.ts), laid by where they lie: feet have been everywhere on Labadi, less far from the
//   water; loose and wind-rippled where they have not; damp and packed, then smooth, where the sea reaches. At a point
//   the two that count most are read, the higher grains of one standing through the other, one read each: slope, height
//   and lightness in one layer of the ground's normal array (pipeline sands.py), through the anti-tiling sampler. The
//   colour is the beach's own (terrain.ts mac), times the scan's lightness and the kind's tint.
// - Depth (Quality.sandRelief; Kobina, 23 Dec 2026: "I hope we're doing POM to give the shore sand the depth look it
//   deserves"): the eye's line is marched through the scan's height to where it meets the sand (parallax occlusion
//   mapping), as deep as the scan's own slopes make it, and the prints' walls shade them from the sun.
// - One wetness, 0 to 1, for the tide's damp sand, the wash and the rain: the colour darkens first (to 0.6), the shine
//   comes last (0.6 to 0.9), a film of water over all at the end. Constants: Lekner and Dorf's wet albedo, 02's table.
//   How soon it shines, and how clear a mirror it is, goes by how well the kind holds water: packed sand keeps it at the
//   top, loose sand lets it sink and stays half matt.
// - Dry sand is lit as a rough matte surface (Fujii's Oren-Nayar), not as a smooth one. Where the prints are too far to
//   draw, the roughness they gave the light stays, and hummocks of a noise that never repeats take over their form.
// - Sparkle: a grain in a cell of the ground, tilted its own way for good, is lit when it mirrors the sun into the eye:
//   one here and there as you move, none in the damp, the shade or at night without a moon.
// - Low has no scans, prints or sparkle: only a drawn patch's colour, weed and wetness (SAND_FLAT), and with no patch
//   nothing at all.
//
// It takes no sampler (the terrain has none left): the scans are layers of the normal array, the patches' map lies in
// spare rows of the ground classes' texture (sandMap.ts). It pays with what it replaces: the sand's own colour, normal,
// ORM and wet scans, and the shingle scan the prints were faked with.
import * as THREE from 'three';
import { SEA_BREEZE } from '../../core/wind';
import { SAND_KIND_MOST, SAND_KINDS, SAND_WARM, kindsTable, type SandKindRec } from '../../shore/settings';
import { WRACK_STEP, type BeachRec } from '../../shore/lines';
import { REACH } from '../../gen/terrainMaps';
import { AT_CELL } from '../antiTile';
import { TURF_MAP_GLSL } from '../grassGlsl';
import { CLOUD_FOR } from './clouds';

const table = new Float32Array(SAND_KIND_MOST * 12);
// (the sea breeze's way, x east, y north: the ripples' crests lie across it, whatever the wind does today)
const way = ((SEA_BREEZE.from + 180) * Math.PI) / 180;
export const sandU = {
  uSdK: { value: table },
  /** wetness laid over all of it (the playground's; 0 in the game), the sparkle's strength, how far it reaches (m) and
   *  its grain's size on the screen (pixels) */
  uSdG: { value: new THREE.Vector4(0, 1, 14, 1) },
  /** the rain falling now (0..1) and a clock (s), for its rings on the film of water */
  uSdR: { value: new THREE.Vector2() },
  /** how much of the beach's own weed line, of its shells and of the ripples under the sea there is (1: as they were made; src/shore/lines.ts beachOf) */
  uSdW: { value: new THREE.Vector3(1, 1, 1) },
  uSmOn: { value: 0 }, uSmN: { value: 0 },
  uSmA: { value: new THREE.Vector4() }, uSmB: { value: new THREE.Vector4() }, uSmC: { value: new THREE.Vector4() },
  uSmOA: { value: new THREE.Vector2() }, uSmOB: { value: new THREE.Vector2() }, uSmOC: { value: new THREE.Vector2() }, uSmOT: { value: new THREE.Vector2() },
};
/** how deep a foot goes into each kind (cm), for the prints (sandWindow.ts) */
export const setBeach = (b: BeachRec): void => { sandU.uSdW.value.set(b.weed, b.shells, b.ripples); };
export const sandSoft = new Float32Array(SAND_KIND_MOST);
export function setSandKinds(kinds: readonly SandKindRec[]): void { kindsTable(kinds, table); kinds.slice(0, SAND_KIND_MOST).forEach((k, i) => { sandSoft[i] = k.soft; }); }
setSandKinds(SAND_KINDS);
/** the sand's window (sandWindow.ts): its squares, each one's place (where vRel's origin lies in it, 1 / its side, how far
 *  it reaches from the eye); the time now, whether it has anything to show, how long wet sand takes to dry (s) */
export const winU = {
  uSwT: { value: null as THREE.Texture | null },
  uSwA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  uSwC: { value: new THREE.Vector4(0, 0, -100, -100) },
  // how far up the last waves came, and how wet the sand is there yet (washRibbon.ts came, wet)
  uSwH: { value: new THREE.Vector3(-100, -100, -100) }, uSwV: { value: new THREE.Vector3() },
  /** how far up the waves have planed the sand (m; -100: no waves run) */
  uSwP: { value: -100 },
  // the same place by place (washRibbon.ts): a straight line along the shore at the eye (a place on it from the ground's origin, x and z; its way), and from where to
  // where along it that is known (m)
  uSwR: { value: new THREE.Vector4(0, 0, 1, 0) }, uSwQ: { value: new THREE.Vector2(1e5, 1e5) },
};

/** how wet the waves have the sand at a place near the shore, by where they ran there and when (wasm/accra-shore runs.rs `Along`, in the coast field's first rows:
 *  terrainMaps.ts REACH). Two reads; wants uCoast. `d`: the place from the line's own, x east and z south (m). x: how wet (0 to 1), y: how surely */
export const SAND_REACH_GLSL = /* glsl */ `
  uniform vec4 uSwR; uniform vec2 uSwQ;
  vec2 sandReach(vec2 d) {
    float t = dot(d, uSwR.zw), sure = smoothstep(uSwQ.x + 4.0, uSwQ.x + 12.0, t) * (1.0 - smoothstep(uSwQ.y - 12.0, uSwQ.y - 4.0, t));
    if (sure <= 0.0) return vec2(0.0);
    vec2 px = 1.0 / vec2(textureSize(uCoast, 0));
    // (how far the first of the places up the beach lies from the line there, which column of the sea's that is in, and what a metre farther is up the beach and along)
    vec4 g = textureLod(uCoast, vec2(0.5, t + ${(REACH.rows / 2).toFixed(1)} + 0.5) * px, 0.0);
    float n = dot(d, vec2(-uSwR.w, uSwR.z)) - g.x, b = clamp(n * g.z * 4.0, 0.0, ${((REACH.wide - 1) * 3).toFixed(1)} - 0.001), r = floor(b), k = floor((r + 0.5) / 3.0);
    // (four places up the beach a texel, the last of them the next one's first: any two neighbours in one read)
    vec4 q = textureLod(uCoast, vec2(1.5 + k, clamp(g.y + n * g.w + ${(REACH.rows / 2).toFixed(1)}, 0.0, ${REACH.rows - 1}.0) + 0.5) * px, 0.0);
    r -= 3.0 * k;
    vec2 w = r < 0.5 ? q.xy : r < 1.5 ? q.yz : q.zw;
    return vec2(mix(w.x, w.y, fract(b)), sure);
  }`;

/** the patches' map, read as the grass patches' is (one reader, grassGlsl.ts turfGlsl, under the sand's names) */
const MAP = `${TURF_MAP_GLSL.replace(/\buTf(\w+)/g, 'uSm$1').replace(/\btf([DSIOW])\b/g, 'sm$1').replace(/\bturf(At|Wander|Cover)\b/g, 'sand$1')}
  // a slot's first two bytes: its kind and cover, or 128 and its weed: a wrack line, with the sand under it as it is
  uvec2 sandSlot(int sl) { return texelFetch(uCls, ivec2(uSmOT) + ivec2(0, sl), 0).rg; }
  // the patch a place (after sandAt) lies in, 0 none: under a wrack line, the one under that
  int sandTop() { int s = smD > 0.0 ? smI : smO; if (s > 0 && sandSlot(s).x > 127u) { s = s == smI ? smO : 0; if (s > 0 && sandSlot(s).x > 127u) s = 0; } return s; }`;
export const SAND_MAP_GLSL = MAP;
/** how much of the ground at w (world x, z) the sand patches cover, for what grows on it (the grass's field, grass.ts): the
 *  same edge as the ground's own (sandPatch), the noises its caller's */
export const SAND_COVER_GLSL = /* glsl */ `
  ${MAP}
  float sandCovers(vec2 w, vec2 n) {
    if (!sandAt(w)) return 0.0;
    if (sandSlot(smI).x > 127u) { int s = sandTop(); return s > 0 ? float(sandSlot(s).y) / 200.0 : 0.0; }
    float rag = 1.0 - smS, k = smoothstep(-1.0, 1.0, (smD + rag * ((n.x - 0.5) * 1.8 + (n.y - 0.5) * 1.3)) / (0.1 + rag * 0.5)), c = 0.0;
    if (k > 0.0) c += k * float(sandSlot(smI).y) / 200.0;
    if (k < 1.0 && smO > 0) c += (1.0 - k) * float(sandSlot(smO).y) / 200.0;
    return c;
  }`;

/** in the fragment shader's head, after ANTI_TILE_GLSL */
export const SAND_PARS = /* glsl */ `
  #if SAND_KINDS > 0 || SAND_WIN > 0 || SAND_FLAT > 0
  uniform vec4 uSwC; uniform vec3 uSwH, uSwV; uniform float uSwP;      // (how far the waves came: every tile has it, near and far)
  // how wet the wash keeps the sand, up (m) up the beach from the mean waterline: as far as the edge runs now, soaked; past it by the
  // last waves that stood so high; up to where they mostly come it never dries
  // blur: how many metres more its edges take (the rain's doing)
  float sandWashed(float up, float blur) {
    vec3 on = uSwV * (1.0 - smoothstep(uSwH + 0.3, uSwH + 1.3 + blur, vec3(up)));
    float w = max(mix(0.95, on.x, clamp((up - 0.3 - uSwC.w) / max(uSwH.x - uSwC.w, 0.5), 0.0, 1.0)), max(on.y, on.z));
    return max(w, 0.76 * (1.0 - smoothstep(uSwC.z - 0.6, uSwC.z + 0.9 + blur, up)));
  }${SAND_REACH_GLSL}
  #endif
  #if SAND_KINDS + SAND_FLAT > 0
  uniform vec4 uSdK[${SAND_KIND_MOST * 3}];
  uniform vec4 uSdG; uniform vec3 uSdW; uniform vec2 uSdR;
  // of this pixel: the shell scan's share (gCell), the beach's own shells, how much of the scans is drawn; the patch's kinds and how much of each, and its own dampness, tread,
  // ripples and sparkle (under 0: the beach's or the kind's)
  float sdShell = 0.0, sdShC = 0.0, sdShN = 0.0, splat0 = 0.0, sdP1 = 0.0, sdP2 = 0.0; int sdI1 = 0, sdI2 = 0; vec4 sdOwn = vec4(-1.0); float sdOwnK = 0.0;
  // the patches' water: each one's wetness (under 0: at least that much, the kind's own) and how much of it is here, its
  // edge broader than the sand's, as water soaks on past it
  vec4 sdDmp = vec4(0.0);
  // a wrack line's weed and shells here
  float sdWr = 0.0, sdWs = 0.0;
  // how much of it lies under the sea (SAND_LAY): there the shine is the water's
  float sdSub = 0.0;
  // the colour of the sand hanging in the water (SAND_CLOUD)
  vec3 sdMud = vec3(0.3, 0.245, 0.165);
  vec3 sandNoise(vec2 p);
  // for the lights: how much is sand, how rough its slopes are, the grains that can flash (0..1 of them), and whether
  // the light is the sun or the moon
  float sdOn = 0.0, sdSig = 0.0, sdFlash = 0.0, sdSun = 0.0; vec2 sdShade = vec2(1.0);
  #define SD_TINT(i) uSdK[(i) * 3].rgb
  #define SD_LAYER(i) uSdK[(i) * 3].w
  #if SAND_MAP > 0
  ${MAP}
  // a patch's settings: kind and cover; damp and tread, ripples and sparkle in own
  void sandRow(int sl, out int k, out float cover, out vec4 own) {
    ivec2 t = ivec2(uSmOT) + ivec2(0, sl);
    uvec2 a = texelFetch(uCls, t, 0).rg, b = texelFetch(uCls, t + ivec2(1, 0), 0).rg, c = texelFetch(uCls, t + ivec2(2, 0), 0).rg;
    k = int(a.x); cover = float(a.y) / 200.0;
    own = vec4(b.x > 200u ? -1.0 : float(b.x) / 200.0, b.y > 200u ? -1.0 : float(b.y) / 200.0, c.x > 200u ? -1.0 : float(c.x) / 200.0, c.y > 200u ? -1.0 : float(c.y) / 20.0);
  }
  // the patches at w (x east, y north), j the classes' border noises, px a pixel there (m)
  void sandPatch(vec2 w, vec4 j, float px) {
    if (!sandAt(vec2(w.x, -w.y))) return;
    uvec2 r0 = sandSlot(smI);
    if (r0.x > 127u) {
      // a wrack line: the patch under it as it is, right across; its weed and shells thinning out to its edges
      ivec2 t = ivec2(uSmOT) + ivec2(0, smI);
      uvec2 e = texelFetch(uCls, t + ivec2(4, 0), 0).rg, u = smO > 0 ? sandSlot(smO) : uvec2(0u);
      float hf = float(e.x) * ${WRACK_STEP}, br = float(e.y) * ${(0.8 / 200).toFixed(4)} - 0.15;
      if (smO > 0 && u.x < 128u) { float c2; sandRow(smO, sdI2, c2, sdOwn); sdP2 = sdOwnK = c2; sdDmp.zw = vec2(sdOwn.x < 0.0 ? -uSdK[sdI2 * 3 + 2].z : sdOwn.x, c2); }
      float pr = 1.0 - smoothstep(0.25, 1.05 + px / hf, 1.0 - smD / hf + (j.x - 0.5) * 0.5 + (j.z - 0.5) * 0.4);
      if (pr > 0.0) {
        pr *= smoothstep(br, br + 0.2, sandNoise(w * 0.31 + 5.3).x);
        uvec2 b = texelFetch(uCls, t + ivec2(1, 0), 0).rg, c = texelFetch(uCls, t + ivec2(2, 0), 0).rg;
        sdWr = float(r0.y) / 200.0 * pr * mix(0.65, 1.3, sandNoise(w * 1.1 + 2.7).x);
        // (in drifts that thin out into single shells, never a mat of them)
        sdWs = float(c.x) / 200.0 * pr * (smoothstep(0.25, 0.7, sandNoise(w * 0.9 + 8.1).x) * 0.37 + smoothstep(0.35, 0.85, sandNoise(mat2(0.6, 0.8, -0.8, 0.6) * w * 5.3 + 3.7).x) * 0.33);
        if (b.x <= 200u) sdDmp.xy = vec2(-float(b.x) / 200.0, pr);
      }
      return;
    }
    float rag = 1.0 - smS;
    // (a natural edge wanders a metre and a half at most: the grass's 4 m ate a small patch of shells whole)
    float nd = smD + rag * ((j.x - 0.5) * 1.8 + (j.z - 0.5) * 1.3), k = smoothstep(-1.0, 1.0, nd / (0.02 + px * 0.6 + rag * 0.5));
    float kd = smoothstep(-1.0, 1.0, (nd + 0.3 * rag) / (0.12 + px * 0.6 + rag * 1.5));
    float c1 = 0.0, c2 = 0.0; vec4 o1 = vec4(-1.0), o2 = o1;
    if (kd > 0.0) { sandRow(smI, sdI1, c1, o1); sdP1 = c1 * k; sdDmp.xy = vec2(o1.x < 0.0 ? -uSdK[sdI1 * 3 + 2].z : o1.x, c1 * kd); }
    if (k < 1.0 && smO > 0) { sandRow(smO, sdI2, c2, o2); sdP2 = c2 * (1.0 - k); sdDmp.zw = vec2(o2.x < 0.0 ? -uSdK[sdI2 * 3 + 2].z : o2.x, c2 * (1.0 - kd)); }
    sdOwn = sdP1 >= sdP2 ? o1 : o2; sdOwnK = max(sdP1, sdP2);
  }
  #endif
  // the beach's wetness a, and what the patches make of it
  float sandDamp(float a) {
    a = mix(a, sdDmp.z < 0.0 ? max(a, -sdDmp.z) : sdDmp.z, sdDmp.w);
    return mix(a, sdDmp.x < 0.0 ? max(a, -sdDmp.x) : sdDmp.x, sdDmp.y);
  }
  // terrain.ts gnoised with a sound hash
  float sdHash(ivec2 i) { uint h = uint(i.x) * 0x8da6b343u ^ uint(i.y) * 0xd8163841u; h ^= h >> 13u; h *= 0x5bd1e995u; h ^= h >> 15u; return float(h & 0xffffffu) / 16777216.0; }
  vec3 sandHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  vec3 sandNoise(vec2 p) {
    ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    float a = sdHash(i), b = sdHash(i + ivec2(1, 0)), c = sdHash(i + ivec2(0, 1)), d = sdHash(i + ivec2(1, 1)), k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
  }
  // where the weed of a patch lies: the lines the tides left, four metres or so apart along the shore, wandering and
  // running into one another, each a hand to a metre wide, broken off for metres at a time, and odd clumps between them;
  // much: how much of it there is
  float sandStrand(vec2 w, float much) {
    float s = dot(w, vec2(0.966, 0.259)), t = dot(w, vec2(-0.259, 0.966));
    // (each noise on axes of its own, or the clumps end along the lattice's straight lines)
    float n1 = sandNoise(vec2(s * 0.055, t * 0.09) + 5.1).x, n2 = sandNoise(mat2(0.6, 0.8, -0.8, 0.6) * vec2(s, t) * 0.31 + 9.4).x, n3 = sandNoise(mat2(0.93, -0.37, 0.37, 0.93) * vec2(s, t) * 1.1 + 2.7).x;
    float ph = t / 3.8 + (n1 - 0.5) * 3.4 + (n2 - 0.5) * 0.8 + (n3 - 0.5) * 0.14, id = floor(ph), d = abs(ph - id - 0.5) * 3.8;
    // (broken off for longer and lying at odd heights, or a whole beach of it was ruled like a map from 60 m up)
    float wd = smoothstep(0.66 - 0.4 * much, 1.0 - 0.25 * much, sandNoise(vec2(s * 0.17 + id * 31.7, id * 7.3)).x);
    // (clumps between them, the more the more there is: a patch of some 10 m that fell in the lines' gaps lay bare, 23 Dec 2026)
    float cl = smoothstep(0.68 - 0.17 * much, 0.92 - 0.12 * much, n2 * 0.6 + n3 * 0.4) * (0.3 + 0.55 * much);
    return max(wd > 0.0 ? (1.0 - smoothstep(0.0, 0.25 + 0.95 * wd, d)) * mix(0.55, 1.15, n3) * smoothstep(0.0, 0.25, wd) : 0.0, cl);
  }
  #endif
  #if SAND_KINDS > 0
  #if SAND_RELIEF > 0
  // the scan's height moved by d (its tile's units): the cells that count there blended as they are drawn, one read in most
  // of a cell. The mip by the pixel's middle size: a look along the slant for every step of a march is dear, and the last
  // read, of the slope and the light, has it
  float sandHigh(AtS a, vec2 d, float L, float lod) {
    float h = 0.0;
    if (a.w.x > 0.0) h += a.w.x * textureLod(uGNrm, vec3(a.q1 + atRot(a.r1, d), L), lod).b;
    if (a.w.y > 0.0) h += a.w.y * textureLod(uGNrm, vec3(a.q2 + atRot(a.r2, d), L), lod).b;
    if (a.w.z > 0.0) h += a.w.z * textureLod(uGNrm, vec3(a.q3 + atRot(a.r3, d), L), lod).b;
    return h;
  }
  #endif
  #if SAND_WIN > 0
  // what has been pressed into the sand (sandWindow.ts), of this pixel: how deep (m), how far into a print, how freshly
  // turned, how wet from water that has been over it, the slope of it (x, z), how far the eye's line went aside on its way
  // down (x, z), how much of the sun reaches it
  uniform highp sampler2DArray uSwT; uniform vec4 uSwA[4];
  float swR = 0.0, swP = 0.0, swB = 0.0, swW = 0.0, swSh = 1.0, swF = 0.0, swL = 0.0, swK = 0.0, swC = 0.0; vec2 swS = vec2(0.0), swM = vec2(0.0);
  vec4 swAt(vec2 p, vec4 a, float l) { return textureLod(uSwT, vec3(p * a.z + a.xy, l), 0.0); }
  float swH(vec2 p, vec4 a, float l) { vec2 v = swAt(p, a, l).rg; return v.g - v.r; }
  vec2 swG(vec2 p, vec4 a, float l, float e) { return vec2(swH(p + vec2(e, 0.0), a, l) - swH(p - vec2(e, 0.0), a, l), swH(p + vec2(0.0, e), a, l) - swH(p - vec2(0.0, e), a, l)) / (2.0 * e); }
  // the wash gone over it: how wet still, t (s, the window's clock) when it was last under water; and the foam it left lying,
  // which pops from its thin parts and is gone in a quarter of a minute
  float swWet(float t) { return exp((min(t, uSwC.x) - uSwC.x) / 90.0); }
  // the sand stirred up in the water over it: a time of wetting still to come (clouds.ts)
  float swCloud(float t) { return clamp((t - uSwC.x) / ${CLOUD_FOR.toFixed(1)}, 0.0, 1.0); }
  float swFoam(vec4 v) { return v.b < -0.2 ? smoothstep(0.0, 0.3, -v.b - 0.22 - (uSwC.x - v.a) / 22.0) : 0.0; }
  // eye: the way to the eye; px: a pixel on the ground, along the look (m); sun: the way to it (none: up to nothing)
  void sandPressed(vec3 eye, float dist, float px, vec3 sun) {
    float d = length(eye.xz); int l = 0;
    #if SAND_WIN > 1
    // (and never a finer square than a pixel can tell)
    if (d > uSwA[0].w || px * uSwA[0].z * 1024.0 > 3.0) l = 1;
    #if SAND_WIN > 2
    if (l > 0 && (d > uSwA[1].w || px * uSwA[1].z * 1024.0 > 3.0)) l = 2;
    #if SAND_WIN > 3
    if (l > 1 && (d > uSwA[2].w || px * uSwA[2].z * 1024.0 > 3.0)) l = 3;
    #endif
    #endif
    #endif
    vec4 a = uSwA[l];
    // (a print is a hand across: gone before a pixel is as long as that)
    float k = 1.0 - smoothstep(a.w * 0.72, a.w, d), far = 1.0 - smoothstep(0.07, 0.17, px), L = float(l), e = max(1.0 / (a.z * 1024.0), px * 0.4);
    #if SAND_WIN == 1
    // (one square alone, 15 m of it: from higher up than that is wide a rut would be a dash cut off at both ends)
    far *= 1.0 - smoothstep(6.0, 12.0, abs(eye.y));
    #endif
    swL = l + 1 < SAND_WIN ? 1.0 : k;
    // (how surely the window says what is wet: less and less over the outer half of the widest square)
    swK = l + 1 < SAND_WIN ? 1.2 : 1.2 - 1.4 * smoothstep(0.45, 0.98, d / a.w);
    if (swL <= 0.0) return;
    vec2 p = vRel.xz;
    // (too far for a print: only how wet it is, and the foam)
    if (far <= 0.0) { vec4 v = swAt(p, a, L); swW = swWet(v.a); swF = swFoam(v) * swL; swC = swCloud(v.a) * swL; return; }
    float r = 0.0;
    #if SAND_RELIEF > 0
    // the eye's line, from as high as a rim stands down to where it meets the sand, then the sun's from there
    const float TOP = 0.022, DEEP = 0.1;
    vec2 way = eye.xz / max(eye.y, 0.25 * dist) * far;
    float run = length(way) * DEEP;
    if (run > 0.002) {
      float n = clamp(ceil(run / 0.012), 3.0, float(SAND_RELIEF)), dl = DEEP / n, r0 = TOP + dl;
      r = TOP;
      float h = swH(p + way * r, a, L), h0 = h;
      for (int i = 0; i < SAND_RELIEF; i++) {
        if (h >= r || float(i) >= n) break;
        r0 = r; h0 = h; r -= dl;
        h = swH(p + way * r, a, L);
      }
      float over = max(h - r, 0.0), under = max(r0 - h0, 0.0);
      r = mix(r, r0, over / max(over + under, 1e-5));
      swM = way * r;
      p += swM;
    }
    #endif
    vec4 v = swAt(p, a, L); vec2 g = swG(p, a, L, e), own = v.rg;
    if (k < 1.0) {
      vec4 v2 = vec4(0.0, 0.0, 0.0, -1e4); vec2 g2 = vec2(0.0);
      #if SAND_WIN > 1
      if (l + 1 < SAND_WIN) { vec4 b = uSwA[l + 1]; v2 = swAt(p, b, L + 1.0); g2 = swG(p, b, L + 1.0, max(1.0 / (b.z * 1024.0), px * 0.4)); }
      else v2.a = v.a;
      #endif
      swW = mix(swWet(v2.a), swWet(v.a), k); swF = mix(swFoam(v2), swFoam(v), k); swC = mix(swCloud(v2.a), swCloud(v.a), k);
      v = mix(v2, v, k); g = mix(g2, g, k);
    } else { swW = swWet(v.a); swF = swFoam(v); swC = swCloud(v.a); }
    swR = v.r * far; swP = smoothstep(0.003, 0.012, v.r) * far; swB = clamp(v.b, 0.0, 1.0) * far; swS = g * far;
    #if SAND_RELIEF > 5
    if (sun.y > 0.02 && own.x + own.y > 0.0015) {      // (heights of one square alone: two of them differ by more than a shade does)
      vec2 ss = sun.xz / max(sun.y, 0.12);
      float o = 0.0, h0 = own.y - own.x, up1 = max(TOP - h0, 0.004);
      for (int i = 1; i <= 4; i++) { float up = 0.0625 * float(i * i) * up1; o = max(o, (swH(p + ss * up, a, L) - h0 - up) / (0.003 + 0.25 * up)); }
      // (a coarse square has no edge sharp enough to throw a shade)
      swSh = 1.0 - smoothstep(0.1, 0.9, o) * far * (1.0 - smoothstep(0.018, 0.045, e));
    }
    #endif
  }
  #endif
  // a kind's scan there: slope (xy, a normal's), height (z), lightness over its mean (w). tc: the eye's way on the
  // ground over its height (the depth, marched: parallax occlusion mapping), or none; sn: the sun's, the same way; px: a
  // pixel on the ground, across and along the look (m). shade: how much of the sun the prints' own walls leave
  vec4 sandScan(int k, vec2 rel, vec2 w, vec2 tc, vec2 sn, vec2 px, out float shade) {
    vec4 a = uSdK[k * 3], b = uSdK[k * 3 + 1], c = uSdK[k * 3 + 2];
    shade = 1.0;
    if (a.w < 11.0) return vec4(0.0, 0.0, 0.55, 1.0);
    float tl = abs(b.x);      // (under 0: a scan that may not be turned)
    vec2 og = vec2(uOrigin.x, -uOrigin.z) / tl, of = fract(og), dx = gDx / tl, dy = gDy / tl;
    AtS at = atAt(atHex(w / (tl * ${AT_CELL.toFixed(2)})), rel / tl + of, og - of, b.x > 0.0);
    // (a cell that counts for next to nothing is not read: one read in most of a cell, where all three were read all over)
    at.w = max(at.w - 0.05, 0.0); at.w /= at.w.x + at.w.y + at.w.z; at.k = inversesqrt(dot(at.w, at.w));
    #if SAND_RELIEF > 0
    // the eye's line from the scan's top down to where it meets the sand, a step a read: a step a centimetre of ground or two
    // pixels, so a look straight down takes two and the far sand few; then where the last two heights' line crosses it. The
    // scan's middle height is the ground's own: feet and things stand where they stood
    float hit = 0.0, deep = c.y * b.y, run = length(tc) * deep, lod = max(log2(sqrt(px.x * px.y) * float(textureSize(uGNrm, 0).x) / tl), 0.0);
    if (run > px.x * 0.7) {
      float n = clamp(ceil(run / max(0.01, px.y * 2.0)), 2.0, float(SAND_RELIEF)), dl = 1.0 / n;
      vec2 st = tc * (deep / tl);
      float r = 1.0, r0 = 1.0, h = sandHigh(at, st * 0.4, a.w, lod), h0 = h;
      for (int i = 0; i < SAND_RELIEF; i++) {
        if (h >= r || float(i) >= n) break;
        r0 = r; h0 = h; r -= dl;
        h = sandHigh(at, st * (r - 0.6), a.w, lod);
      }
      float over = max(h - r, 0.0), under = max(r0 - h0, 0.0);
      r = mix(r, r0, over / max(over + under, 1e-4));
      atShift(at, st * (r - 0.6));
      hit = r;
    }
    #endif
    vec4 n; AT_NRM3(n, at, uGNrm, a.w, dx, dy);
    #if SAND_RELIEF > 5
    // what stands between there and the sun: the height there and three up its line, the near ones closer together, all as
    // coarse as each other (the scan's own read is sharper where the look is flat, and a crest then stood in its own shade).
    // From that height or the one the eye's line had, the higher: where a step went past a thin crest the two differ, and
    // either alone drew the crest's far side dark, as dashes along it
    if (deep > 0.0 && dot(sn, sn) > 0.0) {
      vec2 ss = sn * (deep / tl);
      float o = 0.0, h0 = max(sandHigh(at, vec2(0.0), a.w, lod), hit), top = 1.05 - h0;
      for (int i = 1; i <= 3; i++) { float up = 0.0625 * float(i * i) * top; o = max(o, (sandHigh(at, ss * up, a.w, lod) - h0 - up) / (0.08 + up)); }
      shade = 1.0 - smoothstep(0.1, 0.6, o);
    }
    #endif
    return vec4(n.xy * b.y, n.z, mix(1.0, n.w * n.w * 4.0, b.z));
  }
  // the dry litter's scan (the ground's layer 3) at under half its size: dried weed is hands long at most, where the scan's
  // leaves came out as plates. Its colour, slope and light in the hollows, and its mean light
  void sandLitter(vec2 rel, vec2 w, out vec3 ab, out vec3 n, out float ao, out float mean) {
    float tl = uGTile[3] * 0.42;
    vec2 og = vec2(uOrigin.x, -uOrigin.z) / tl, of = fract(og), dx = gDx / tl, dy = gDy / tl;
    AtS at = atAt(atHex(w / (tl * ${AT_CELL.toFixed(2)})), rel / tl + of, og - of, true);
    vec3 m = textureLod(uGAlb, vec3(0.5, 0.5, 3.0), 12.0).rgb; mean = max(glum(m) * uGGain[3], 0.02);
    AT_ALBM(ab, at, uGAlb, 3.0, dx, dy, m); ab *= uGGain[3];
    vec4 n4, o4; AT_NRM3(n4, at, uGNrm, 3.0, dx, dy); AT_TEX3(o4, at, uGOrm, 3.0, dx, dy);
    n = n4.xyz; ao = o4.b;
  }
  // the grain that flashes in a cell of 1 / f m: h the half vector between the eye and the light (world, up in y)
  float sandFlash(vec3 h, float f, float many) {
    vec2 o = floor(vec2(uOrigin.x, -uOrigin.z) * f), p = vec2(vRel.x, -vRel.z) * f + (vec2(uOrigin.x, -uOrigin.z) * f - o), i = floor(p);
    ivec2 c = ivec2(o) + ivec2(i);
    uint a = atH(c), b = (a ^ (a >> 13u)) * 0x5bd1e995u;
    if (float(b >> 16u) > many * 65536.0) return 0.0;
    vec2 tilt = vec2(float(a & 0xffu), float((a >> 8u) & 0xffu)) * (1.8 / 255.0) - 0.9;
    // (the facet's lean as its sine, to 64 degrees each way, so grains flash with the sun behind the eye as well as before it)
    vec2 k = tilt - vec2(h.x, -h.z);
    float m = 1.0 - dot(k, k) * ${(1 / 0.0084).toFixed(1)};
    if (m <= 0.0) return 0.0;
    vec2 at = 0.2 + 0.6 * vec2(float((a >> 16u) & 0xffu), float(a >> 24u)) / 255.0, d = (p - i - at) / f;
    float det = gDx.x * gDy.y - gDx.y * gDy.x;
    vec2 s = abs(det) < 1e-12 ? vec2(1e3) : vec2(gDy.y * d.x - gDy.x * d.y, gDx.x * d.y - gDx.y * d.x) / det;
    return m * m * (0.35 + 0.65 * float(b & 0xffu) / 255.0) * (1.0 - smoothstep(0.35, 0.8, length(s) / uSdG.w));
  }
  #endif`;

/** the patches looked up before the classes' cells are read (gj: their border noises): under one the ground is sand; and
 *  the shells' share of it (the beach's own bShin, or a patch's), which are read with the ground's scans */
export const SAND_EARLY = /* glsl */ `
    #if SAND_MAP > 0 && PAINT > 0
    sandPatch(wxz, gj, dist * 0.0011 / max(abs(toCam.y) / dist, 0.08));
    if (sdP1 + sdP2 > 0.5 && c[0] != 9) { c[0] = 5; w[0] = 1.0; w[1] = 0.0; w[2] = 0.0; w[3] = 0.0; gPaint = 0.0;
      #if GRASS > 0 && TURF > 0
      tfHas = false;      // (sand laid over a grass patch: none of its green)
      #endif
    }
    #endif`;
export const SAND_SHELLS = /* glsl */ `
      sdShN = min(bShin * uSdW.y * (1.0 - clamp(sdP1 + sdP2, 0.0, 1.0)) + sdWs, 1.0);
      gx.yz = vec2(0.0, sdShN + (SD_LAYER(sdI1) == 10.0 ? sdP1 : 0.0) + (SD_LAYER(sdI2) == 10.0 ? sdP2 : 0.0));`;
/** a patch on ground that is not the beach's: the beach's dry sand there too */
export const SAND_GROUND = /* glsl */ `
  float sdPK = clamp(sdP1 + sdP2, 0.0, 1.0);
  // (sand that is not the beach's, behind it and in the town: up close the dry sand's colour with a third of the
  // photograph's light, as the scan's own was; the photograph alone, 10 m a pixel, is half earth there and came out dark)
  if (cBeach < 1.0) {
    const vec3 SD_DRY = vec3(0.382, 0.322, 0.206);
    float sdIn = gSand * splat0 * fadeK(uFade[FADE_SCAN_COLOUR], dist, gj.x * 0.65 + gj.z * 0.35);
    vec3 sdC = SD_DRY * mix(1.0, clamp(glum(mac) / glum(SD_DRY), 0.7, 1.4), 0.3);
    mac = mix(mac, mix(sdC, SD_DRY, sdPK), max(sdIn, sdPK) * (1.0 - cBeach));
  }
  gSand = max(gSand, sdPK);
  // (the ground's own slope here, from the mesh: the coast model's is a smoothed one, and a strand laid by it on a steep
  // berm came out a thin dark line from the air)
  vec2 sdXa = dFdx(vRel.xz), sdXb = dFdy(vRel.xz), sdXh = vec2(dFdx(vRel.y), dFdy(vRel.y));
  float sdDet = sdXa.x * sdXb.y - sdXa.y * sdXb.x;
  float sdSlope = abs(sdDet) < 1e-12 ? 0.0 : min(length(vec2(sdXb.y * sdXh.x - sdXa.y * sdXh.y, sdXa.x * sdXh.y - sdXb.x * sdXh.x) / sdDet), 1.0);`;
/** the ground's three noises on the beach from a sound hash (sandNoise): the ground's own (terrain.ts ghash) repeats every
 *  50 cells by 100 and lines up in diagonals, which from the air streaked the whole beach */
export const SAND_NOISE = /* glsl */ `
  if (gdOn && cBeach > 0.0) {
    const mat2 SR1 = mat2(0.643, 0.766, -0.766, 0.643), SR2 = mat2(0.866, 0.5, -0.5, 0.866), SR3 = mat2(0.469, -0.883, 0.883, 0.469);
    vec3 a = sandNoise(SR1 * wxz * 0.045 + 3.1); gn1 = mix(gn1, vec3(a.x, a.yz * SR1), cBeach);
    a = sandNoise(SR2 * wxz * 0.21 + 7.7); gn2 = mix(gn2, vec3(a.x, a.yz * SR2), cBeach);
    #if GROUND_DETAIL > 1
    a = sandNoise(SR3 * wxz * 0.9 + 1.9); gn3 = mix(gn3, vec3(a.x, a.yz * SR3), cBeach);
    #endif
  }`;
/** class 5 in gCell: its colour is the beach's (mac) near and far, so the sand's own colour, normal and ORM scans are not
 *  read; only the shells are, where they lie */
export const SAND_CELL = /* glsl */ `
    if (ci == 5) {
      float xs = gx.z * 1.3 - 0.65;
      if (gx.z < 0.01 || xs < -0.47) { tn = vec3(0.0, 0.0, 1.0); orm = vec3(1.0, 1.0, 0.55); ab = vec3(0.2); mean = ab; return vec3(1.0); }
      vec3 sm = gLayer(10, rel, hx, near, tn, orm, ab, mean);
      sdShell = smoothstep(-0.07, 0.07, xs + clamp((orm.b - 0.5) * 0.9, -0.45, 0.45));
      tn = mix(vec3(0.0, 0.0, 1.0), tn, sdShell); orm = mix(vec3(1.0, 1.0, 0.55), orm, sdShell);
      // (a patch's shell drift: the scan's shapes and light in the kind's own pale colour, not in the shingle's dark one)
      sdShC = sdShell * clamp((sdShN - sdWs) / max(gx.z, 0.01), 0.0, 1.0);
      // (the beach's own: a third of the shingle's own colours in it, or the drift lay there like grey gravel; a wrack's as a patch's)
      return mix(vec3(1.0), mix(mix(vec3(1.0), vec3(glum(sm)), 0.75), sm * vec3(1.2, 1.14, 1.04), sdShN > sdWs ? 0.4 : 0.0), sdShell);
    }`;
/** the grain at your feet on sand: the dense sand's layer at a tenth of its size, its light and its slope in one read */
export const SAND_GRAIN = /* glsl */ `
        vec2 gog = vec2(uOrigin.x, -uOrigin.z) / 0.16, gof = fract(gog);
        vec4 dg; { AtS dat = atAt(atHex(wxz / (0.16 * ${AT_CELL.toFixed(2)})), gRel / 0.16 + gof, gog - gof, true); AT_NRM3(dg, dat, uGNrm, 15.0, gDx / 0.16, gDy / 0.16); }
        float dgw = dg.w * dg.w * 4.0;
        sm *= mix(1.0, clamp(dgw * dgw, 0.45, 1.8), mdK);
        sn = vec3(sn.xy + dg.xy * mdK * 1.6, sn.z);`;

/** the sand laid: in the detail block, where the old one made its colour and slope. Declares sd (dry colour), sg (slope),
 *  sdA (wetness), sdFr (how much of the scans' relief shows), sdH (height), sdSpk (flashing grains a m²) */
export const SAND_LAY = /* glsl */ `
      // (which kind lies where goes by the sea alone: rain wets the prints, it does not wash them out)
      #if NUM_SUN_LIGHTS > 0
      vec3 sdL = (vec4(sunLights[0].direction, 0.0) * viewMatrix).xyz;
      #elif NUM_DIR_LIGHTS > 0
      vec3 sdL = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
      #else
      vec3 sdL = vec3(0.0, -1.0, 0.0);
      #endif
      #if SAND_WIN > 0
      if (uSwC.y > 0.5) sandPressed(toCam, dist, gdPx, sdL);
      #endif
      // (what the waves plane goes by how far they come, not by the mean waterline: at high water they ran 19 m up over sand
      // still full of old prints, and it caught the sun like crumpled foil. In lobes some 20 m long and a metre or two deep,
      // as the highest waves leave it: with a third of that the damp sand ended in a ruled line under a whole beach's tables;
      // and never up a bluff that stands by the water)
      float sdUp = cDw + (gn2.x - 0.5) * 2.4 + (gn1.x - 0.5) * 5.0, sdLow = 1.0 - smoothstep(uSwP * 0.06 + 0.4, uSwP * 0.06 + 1.0, hS);
      float wetB = uSwP > -50.0 ? max(wetS, cBeach * sdLow * (1.0 - smoothstep(uSwP - 7.0, uSwP + 0.5, sdUp))) : wetS;
      float sdA = max(0.6 * dmp, 0.95 * wetB), sdSea = 1.0 - smoothstep(0.2, 0.55, sdA), sdWash = smoothstep(0.72, 0.9, sdA);
      float sdStill = 0.95 * wetS;
      #ifdef RAIN_WET
      float sdMir = 0.0;
      #endif
      // (where the sea's own wash runs, it says what is wet, on the whole beach in view: as far as the waves mostly come the
      // sand never dries, up and down with the tide; what the window saw them reach past that goes on top. While only the
      // tiles under the window had it, the wet sand ended 60 m off in a line ruled across the beach)
      if (uSwC.w > -50.0) {
        float up = sdUp;
        #if SAND_WIN > 0
        // (the window's own gives way in patches some metres across, not in a ring round the eye)
        float n_ = 0.5 + (gn2.x - 0.5) * 0.9 + (gn1.x - 0.5) * 0.5;
        swL = smoothstep(n_ - 0.22, n_ + 0.22, swK); swW *= swL;
        #endif
        // (and as wet as the window's own would be, by the last waves that stood so high: with less than that said here, the
        // window's shine ended 15 m off, in a ring that looks a ruled line from a standing eye)
        // (rained on for some minutes the sand is wet on both sides of the waves' line, and the line goes soft: hard, the last wave's reach lay in the wet sand
        // as a pale tongue with a cut edge, 25 Dec 2026)
        // (and place by place for some sixty metres either way along the shore, by where the waves ran there. By the one number the wet sand ended in an edge round
        // the eye, some 4.5 m off with one square, wherever a wave had come farther or less far than that, 25 Dec 2026)
        vec2 sdRe = cBeach * sdLow > 0.0 ? sandReach(vRel.xz - uSwR.xy) : vec2(0.0);
        #ifdef RAIN_WET
        float sdLong = smoothstep(60.0, 420.0, uRain.y);
        sdRe.y *= 1.0 - sdLong;
        sdStill = sdRe.y < 1.0 ? sandWashed(up, 6.0 * sdLong) : 0.0;
        #else
        sdStill = sdRe.y < 1.0 ? sandWashed(up, 0.0) : 0.0;
        #endif
        sdStill = cBeach * sdLow * mix(sdStill, 0.95 * sdRe.x, sdRe.y);
        #ifdef RAIN_WET
        // (what stands on the wet sand is mirrored in it, and less and less for some metres up the rained-on sand: the wet itself ends within half a metre,
        // and a horse's image ended there in a ruled line while the shine went on, 25 Dec 2026)
        sdMir = 0.7 * cBeach * sdLow * (1.0 - smoothstep(uSwC.z - 0.5, uSwC.z + 8.0, up));
        #endif
        sdA = max(0.6 * dmp, sdStill);
      }
      #ifdef RAIN_WET
      // (the rain, by its own stages: rainWet.ts. Sand lets it down among its grains, so it is late to shine and pools only in its deepest hollows)
      float sdRn = 0.0, sdWet = 0.0, sdStd = 0.0, sdLv = 0.0;
      if (uRain.y > 0.0) {
        vec2 rp = (vec4(-vViewPosition, 0.0) * viewMatrix).xz + uRainAt.xz;
        vec3 rw = rwGround(rp, gdPx, rwLies(nMacro), min(rwHigh(rp) + 0.02, 1.0));
        // (dark, and hardly shining where none stands: each ridge of it glinted, and a wet beach looked like a rough sea)
        // (after some minutes the water stands at the top of the grains here and there, patches of a stride or some, and round what lies deeper:
        // all of it at one wetness lay dark and dull however long it rained, 24 Dec 2026)
        // (none on what the waves wet: they plane it and it drains to the sea, a film all over. Pools laid there by the noise lay as brown holes in its shine, 25 Dec 2026)
        float sdRun = 1.0 - smoothstep(0.25, 0.6, sdStill);
        rw.z *= sdRun; rwRim *= sdRun; rwDeep *= sdRun;
        sdStd = rw.z;
        // (it lies between the ridges, never on them: with the ridges shining a wet beach looked like a rough sea)
        sdLv = max(0.18 + 0.62 * smoothstep(0.4, 0.66, gn1.x * 0.45 + gn2.x * 0.55), 0.95 * rwRim) * smoothstep(200.0, 560.0, uRain.y) * (1.0 - uRain.z) * rw.y * sdRun;
        sdRn = max(mix(0.62 * rw.x, 0.8, rw.y * rw.y), 0.94 * smoothstep(0.0, 0.3, sdStd)); sdWet = smoothstep(0.0, 130.0, uRain.y);
      }
      #define SD_WET sdWet
      #else
      float sdRn = 0.9 * uWet;
      #define SD_WET uWet
      #endif
      sdA = max(max(sandDamp(sdA), sdStill), max(uSdG.x, sdRn));
      #if SAND_WIN > 0
      // (a foot on damp sand squeezes the water out from under it: the turned sand is paler for a while)
      sdA = max(sdA, 0.95 * swW);
      sdA -= 0.22 * swB * smoothstep(0.25, 0.5, sdA) * (1.0 - smoothstep(0.7, 0.9, sdA));
      // (a print the wash has just left holds water until it drains, half a minute)
      float sdPool = smoothstep(0.005, 0.012, swR) * smoothstep(0.72, 0.9, swW);
      sdA = max(sdA, sdPool);
      #endif
      float sdDry = 1.0 - smoothstep(0.2, 0.55, sdA);
      // the beach's own kinds by where they lie: how trodden (all over at Labadi, less far up the sand), where the wind
      // has laid ripples and where the rain has crusted it, both only where feet have not been
      float sdTr = clamp(mix(0.35, 0.92, bLab) - 0.5 * smoothstep(45.0, 80.0, wS) + (gn1.x - 0.5) * 0.8 + (gn2.x - 0.5) * 0.8 * f2, 0.0, 1.0);
      float w1 = 0.0, w2 = 0.0; int i1 = 0, i2 = 0;
      #define SD_W(K, V) { float v_ = V; if (v_ > 0.0) { if (K == i1) w1 += v_; else if (v_ > w1) { w2 = w1; i2 = i1; w1 = v_; i1 = K; } else if (K == i2) { w2 += v_; if (w2 > w1) { float t_ = w1; w1 = w2; w2 = t_; i2 = i1; i1 = K; } } else if (v_ > w2) { w2 = v_; i2 = K; } } }
      float sdNat = 1.0 - clamp(sdP1 + sdP2, 0.0, 1.0);
      if (sdNat > 0.0) {
        SD_W(0, sdNat * sdTr * mix(0.55, 1.0, sdSea) * (1.0 - sdWash))
        float sdQ = sdNat * (1.0 - sdTr) * sdSea, sdRp = smoothstep(0.45, 0.65, gn1.x), sdCr = smoothstep(0.42, 0.28, gn1.x);
        SD_W(1, sdQ * (1.0 - sdRp) * (1.0 - sdCr))
        SD_W(2, sdQ * sdRp)
        SD_W(3, sdQ * sdCr)
        SD_W(4, sdNat * (1.0 - sdSea) * (1.0 - sdWash) * (1.1 - 0.5 * sdTr))
        SD_W(5, sdNat * sdWash * 1.5)
        SD_W(7, sdNat * sdShN * 2.0)
      }
      #if SAND_MAP > 0
      // (trodden by its own setting: the prints' kind takes that share of it)
      float sdT = max(sdOwn.y, 0.0);
      SD_W(sdI1, sdP1 * (1.0 - sdT))
      SD_W(sdI2, sdP2 * (1.0 - sdT))
      SD_W(0, (sdP1 + sdP2) * sdT)
      #endif
      // (how far the scans carry: a pixel's reach over the ground, seen at a slant between its width and its length, since
      // the texture is read along the slant (anisotropy); by its length alone the prints stopped in a line 15 m off)
      float sdNear = 1.0 - smoothstep(0.05, 0.16, dist * 0.0011 / max(pow(abs(toCam.y) / dist, 0.35), 0.15)), sdFr = splat0 * sdNear, sdX = 1.0;
      vec4 s1 = vec4(0.0, 0.0, 0.55, 1.0), s2 = s1;
      if (sdFr > 0.0) {
        vec2 srel = vec2(vRel.x, -vRel.z), swd = wxz, tc = vec2(0.0), sn = tc, spx = vec2(dist * 0.0011, gdPx);
        #if SAND_WIN > 0
        srel += vec2(swM.x, -swM.y); swd += vec2(swM.x, -swM.y);
        #endif
        #if SAND_RELIEF > 0
        // (the depth to so far by the steps there are, 10 m at ten; none under a film of water, half of it in sand as wet as it holds)
        float sdDp = (1.0 - smoothstep(0.5, 1.0, dist / (4.0 + 0.6 * float(SAND_RELIEF)))) * (1.0 - 0.5 * smoothstep(0.6, 0.9, sdA)) * (1.0 - smoothstep(0.93, 1.0, sdA));
        #if SAND_WIN > 0
        sdDp *= 1.0 - 0.9 * max(swP, 0.75 * swB);      // (a sole presses the sand flat, and what it throws up fills the old hollows round it)
        #endif
        tc = vec2(toCam.x, -toCam.z) / max(toCam.y, 0.25 * dist) * sdDp;
        #if SAND_RELIEF > 5
        if (sdL.y > 0.02 && sdDp > 0.0) sn = vec2(sdL.x, -sdL.z) / max(sdL.y, 0.12) * sdDp;
        #endif
        #endif
        float sh1, sh2 = 1.0;
        s1 = sandScan(i1, srel, swd, tc, sn, spx, sh1);
        if (w2 > 0.22 * w1) s2 = sandScan(i2, srel, swd, tc, sn, spx, sh2);
        sdShade = vec2(sh1, sh2);
      }
      // (from the trodden sand to what the waves planed it goes over all of the stretch where both are read, a metre or so: in a quarter of that the
      // two met in a ruled line, 25 Dec 2026)
      float sdBd = 4.0 * sdWash * (1.0 - sdWash), sdBw = mix(0.16, 0.5, sdBd);
      if (w2 > 0.0) sdX = smoothstep(-sdBw, sdBw, (w1 - w2) / (w1 + w2) + (clamp((s1.z - s2.z) * 0.6, -0.3, 0.3) * sdFr + (gn3.x - 0.5) * 0.3 * f3) * (1.0 - 0.7 * sdBd));
      vec4 sc = mix(s2, s1, sdX);
      // (the last waves have planed what was trodden, more the nearer the water: full pits up to a contour and none past it
      // drew that contour. A patch laid there keeps its own)
      float sdPl = sdNat * smoothstep(0.02, 0.75, wetB * (1.0 + (gn3.x + gn2.x - 1.0) * 0.9));
      sc.xy *= 1.0 - 0.8 * sdPl; sc.z = mix(sc.z, 0.6, 0.8 * sdPl); sc.w = mix(sc.w, 1.0, 0.75 * sdPl);
      sdShade.x = mix(1.0, mix(sdShade.y, sdShade.x, sdX), sdFr * sK);
      sc.w = mix(1.0, sc.w, sdFr);
      #if SAND_WIN > 0
      sc.xy *= 1.0 - 0.85 * swP; sc.z = mix(sc.z, 0.6, swP); sc.w = mix(sc.w, 1.0, 0.6 * swP);
      sdShade.x *= mix(1.0, 0.2 + 0.8 * swSh, sK);      // (the lit wall across the print throws some of the sun back)
      #endif
      // (a shell drift's tint is its shells': the bare sand between and round them stays the beach's)
      #define SD_HUE(i) (SD_LAYER(i) == 10.0 ? mix(vec3(1.0), SD_TINT(i), sdShell) : SD_TINT(i))
      vec3 sdT3 = mix(SD_HUE(i2), SD_HUE(i1), sdX);
      vec4 sdB = mix(uSdK[i2 * 3 + 1], uSdK[i1 * 3 + 1], sdX);
      float sdRip = mix(uSdK[i2 * 3 + 2].x, uSdK[i1 * 3 + 2].x, sdX), sdSpk = sdB.w, sdHold = mix(uSdK[i2 * 3 + 2].z, uSdK[i1 * 3 + 2].z, sdX);
      if (sdOwn.z >= 0.0) sdRip = mix(sdRip, sdOwn.z, sdOwnK);
      if (sdOwn.w >= 0.0) sdSpk = mix(sdSpk, sdOwn.w, sdOwnK);
      // (rain wets the ripples and prints but leaves them there, softer; a film of water hides them)
      sdRip *= mix(0.5, 1.0, sdDry) * (1.0 - smoothstep(0.93, 1.0, sdA));
      #if SAND_WIN > 0
      sdRip *= 1.0 - max(swP, min(swB * 1.5, 1.0));
      #endif
      vec3 sd = mac * mix(vec3(1.0), vec3(${SAND_WARM.map((v) => v.toFixed(3)).join(', ')}), splat0 * fadeK(uFade[FADE_SCAN_COLOUR], dist, gj.x * 0.65 + gj.z * 0.35)) * sdT3 * sc.w * (1.0 + (gn2.x - 0.5) * 0.12 * f2 + (gn3.x - 0.5) * 0.1 * f3);
      // (wet, the packed kinds lie smooth and the loose ones keep half their prints; a film of water hides either)
      float sdNk = mix(mix(1.0, 0.75, smoothstep(0.0, 0.6, sdA)), mix(0.6, 0.35, sdHold), smoothstep(0.6, 0.9, sdA)) * (1.0 - smoothstep(0.93, 1.0, sdA));
      vec2 sg = gn2.yz * (0.21 * 0.25) * f2 + gn3.yz * (0.9 * 0.05) * f3 - sc.xy * 1.3 * sdFr;
      // the prints' hollows hold less of the sky's light
      float sdHol = clamp(0.62 - sc.z, 0.0, 0.62) * sdFr * min(sdB.y, 1.5) * (1.0 - 0.55 * smoothstep(0.008, 0.03, gdPx));
      // where the scans stop, the beach still has form: hummocks and hollows a stride and half a stride across, of a noise that
      // never repeats, as high as the kind is rough and gone as each gets under a pixel
      // (not on a steep bank, down which a noise laid from above is drawn out in streaks)
      float sdFm = (1.0 - sdNear) * min(sdB.y, 1.6) * (1.0 - 0.75 * sdHold) * (1.0 - smoothstep(0.2, 0.5, sdSlope));
      if (sdFm > 0.01 && gdPx < 1.8) {
        const mat2 HR1 = mat2(0.799, 0.602, -0.602, 0.799), HR2 = mat2(0.948, -0.319, 0.319, 0.948);
        float h1 = (1.0 - smoothstep(0.5, 1.8, gdPx)) * sdFm, h2 = (1.0 - smoothstep(0.35, 1.5, gdPx)) * sdFm;
        vec3 n1 = sandNoise(HR1 * wxz * 0.57 + 21.7), n2 = h2 > 0.0 ? sandNoise(HR2 * wxz * 1.43 + 3.9) : vec3(0.5, 0.0, 0.0);
        sg += (n1.yz * HR1) * (0.57 * 0.1 * h1) + (n2.yz * HR2) * (1.43 * 0.08 * h2);
        sd *= 1.0 + (n1.x - 0.5) * 0.08 * h1 + (n2.x - 0.5) * 0.15 * h2 - 0.03 * sdFm;
      }
      // the wind's ripples: 12 cm from crest to crest, 6 mm high, steep on the lee side, bent by the noises and broken
      // where a foot has been
      // (they fade by how many of them a pixel spans, across them: along the crests they are seen much further)
      const vec2 RD = vec2(${Math.sin(way).toFixed(4)}, ${Math.cos(way).toFixed(4)});
      float sdFrip = sdRip * (1.0 - smoothstep(0.15, 0.45, length(vec2(dot(gDx, RD), dot(gDy, RD))) / 0.12)) * (1.0 - sdShell);
      if (sdFrip > 0.01) {
        // (the wave's phase leans to the lee, so the crests are round and steeper on that side; a third noise, half a metre
        // across, bends them and leaves them out in places, so crests end and fork)
        vec3 rn = sandNoise(wxz * 2.1 + 11.3);
        float ph = 6.2832 * (dot(wxz, RD) / 0.12 + (rn.x - 0.5) * 1.5 + (gn3.x - 0.5) * 2.0 + (gn2.x - 0.5) * 5.0), sp = sin(ph);
        float ra = sdFrip * smoothstep(0.12, 0.5, rn.x * 0.6 + gn3.x * 0.4);
        sg += RD * (0.24 * cos(ph + 0.55 * sp) * (1.0 + 0.55 * cos(ph))) * ra;
        sd *= 1.0 + 0.06 * sin(ph + 0.55 * sp) * ra;
      }
      sg *= sdNk;
      // the rain: a drop's pit in the sand, two or three to a hand's breadth, more of them the longer it rains and gone as
      // the sand dries; the first ones on dry sand are dark spots
      vec2 sdRing = vec2(0.0);
      #if SAND_RELIEF > 0
      if (SD_WET > 0.004 && gdPx < 0.007) {
        float near_ = 1.0 - smoothstep(0.0025, 0.007, gdPx);
        vec2 q = vRel.xz / 0.027 + fract(uOrigin.xz / 0.027), c = floor(q); vec3 h = sandHash(mod(c + floor(uOrigin.xz / 0.027), 4096.0));
        vec2 d = (q - c - 0.3 - 0.4 * h.xy) * 0.027; float r = 0.0045 + 0.006 * h.z * h.z, x = length(d) / r;
        float on = near_ * step(fract(h.x * 7.13 + h.y * 3.7), 1.6 * SD_WET) * (1.0 - 0.5 * smoothstep(0.5, 0.85, sdA)) * (1.0 - smoothstep(0.93, 1.0, sdA));
        if (on > 0.0 && x < 1.6) {
          // (a bowl with a low rim: its height is -(1 - x2)2 inside and a hump round it)
          float dh = x < 1.0 ? 1.9 * x * (1.0 - x * x) : -0.5 * sin((x - 1.0) * 5.236);
          sg += vec2(d.x, -d.y) / max(length(d), 1e-5) * dh * 0.55 * on;
          #ifndef RAIN_WET
          sdA = max(sdA, 0.62 * on * (1.0 - smoothstep(0.8, 1.3, x)) * (1.0 - smoothstep(0.1, 0.5, uWet)));
          #endif
        }
        // rings on standing water: each drop's opens and dies in under half a second
        if (uSdR.x > 0.0 && sdA > 0.9) for (int k = 0; k < 2; k++) {
          float cs = k == 0 ? 0.13 : 0.093; vec2 of = uOrigin.xz / cs + float(k) * 0.37;
          q = vRel.xz / cs + fract(of); c = floor(q); h = sandHash(mod(c + floor(of), 4096.0));
          float t = uSdR.y * 2.2 + h.z * 9.0, n = floor(t); t -= n; h = fract(h * 5.37 + n * vec3(0.618, 0.414, 0.732));
          if (h.z > uSdR.x) continue;
          d = (q - c - 0.35 - 0.3 * h.xy) * cs; float l = length(d), w = (l - t * cs * 0.42) / 0.0055;
          sdRing += vec2(d.x, -d.y) / max(l, 1e-5) * (sin(w * 2.2) * exp(-w * w) * (1.0 - t) * (1.0 - t) * 0.6 * near_ * smoothstep(0.9, 0.97, sdA));
        }
      }
      #endif
      #if SEA_BED > 0
      // under the sea (the wash and the sheet of water over the sand are the sea's own to draw): the waves lay ripples a hand
      // apart across their way from a hand's depth down, where nothing planes the sand flat any more; round crests, coarse
      // dark grains and shell bits in the troughs, in patches, broken and forked. Past a metre or so the sea's own bed goes on
      // with them, wider apart (terrain.ts SEA_BED). A patch drawn there keeps its own
      float sdUnd = uTide - wpos.y;
      sdSub = smoothstep(0.03, 0.2, sdUnd);
      // (Low and Medium: their flat sheet lies a foot over the sand, so past its edge a low eye sees some metres of what is under it. Dull from the waterline on,
      // that was a brown strip between the wet sand's shine and the water, 25 Dec 2026. From above it goes over a broader stretch, as the water thickens)
      if (uWaterOwn < 0.5) sdSub = smoothstep(0.05, 0.45, sdUnd) * smoothstep(0.25, 0.7, toCam.y / dist);
      float sdWv = uSdW.z * cBeach * smoothstep(0.1, 0.35, sdUnd + (gn2.x - 0.5) * 0.2) * (1.0 - smoothstep(0.9, 1.7, sdUnd)) * smoothstep(0.62, 0.4, gn1.x * 0.6 + gn2.x * 0.4)
        * (1.0 - smoothstep(0.02, 0.06, gdPx)) * (1.0 - sdShell);
      if (sdWv > 0.01) {
        const vec2 WD = vec2(0.31, 0.951);
        vec3 rn = sandNoise(wxz * 1.7 + 4.9);
        float ph = 6.2832 * (dot(wxz, WD) / 0.17 + (rn.x - 0.5) * 1.3 + (gn3.x - 0.5) * 1.8 + (gn2.x - 0.5) * 4.0), ra = sdWv * smoothstep(0.15, 0.5, rn.x * 0.5 + gn3.x * 0.5);
        sg += WD * ((cos(ph) + 0.5 * cos(2.0 * ph)) * 0.3 * ra);
        sd *= 1.0 + (0.1 * sin(ph) - 0.06 * cos(2.0 * ph)) * ra;
      }
      #endif
      #if SAND_WIN > 0
      // (dry sand runs back until its walls lie no steeper than it can stand, damp sand keeps them; the sand a foot has
      // turned up is darker than the bleached top, and the bottom of a print darker still: it is the damp sand from under it.
      // That is what tells a fresh one from the old hollows all over a trodden beach)
      if (swR + swB > 0.0 || dot(swS, swS) > 0.0) {
        float sl_ = length(swS), lim = mix(1.5, 0.8, sdDry);
        sg = (sg * (1.0 - 0.8 * max(swP, 0.75 * swB)) + vec2(swS.x, -swS.y) * min(1.0, lim / max(sl_, 1e-4))) * (1.0 - sdPool);
        sd *= 1.0 - (0.2 * swB * (1.0 - swP) + 0.29 * smoothstep(0.004, 0.026, swR)) * sdDry - 0.08 * smoothstep(0.002, 0.012, swR) * (1.0 - sdDry);
        sdHol = max(sdHol, min(swR * 13.0, 0.38));
      }
      #endif`;

/** the weed, twigs and litter of the wrack line (band: how much of it lies here), and on a patch of a kind that has any:
 *  the ground's own scan of dry litter (its photograph, its slope, its height), dark and brown as dried weed is, laid in
 *  strands along the shore by the sound noise (the ground's own breaks down this far from the city's middle: the weed
 *  came out as faint straight stripes) */
export const SAND_WEED = /* glsl */ `
        sd *= 1.0 - mix(0.12, 0.2, band) * band;
        float fc = 1.0 - smoothstep(0.03, 0.12, gdPx);
        // (further off than its pieces show: their colour over the share of the sand they lie on)
        sd = mix(sd, sd * vec3(0.4, 0.34, 0.28), smoothstep(0.35, 1.0, band) * 0.42 * (1.0 - fc));
        if (fc > 0.0) {
          vec3 wa3 = sandNoise(vec2(dot(wxz, vec2(0.966, 0.259)) * 2.1, dot(wxz, vec2(-0.259, 0.966)) * 4.4) + 1.3), wb3 = sandNoise(wxz * 13.0 + 4.1);
          // (less of it where the band thins out, never a thinner coat of it)
          float dn = wa3.x * 0.45 + wb3.x * 0.55 + band * 0.7 - 1.08;
          if (dn > -0.3) {
            vec3 wn, wa; float wo, we; sandLitter(vec2(vRel.x, -vRel.z), wxz, wa, wn, wo, we);
            // (its edge by the litter's own height and light, thin and broken where it runs out: by its height alone it lay as
            // cut-out scraps)
            float deb = smoothstep(0.0, 0.16, dn + (wo - 0.5) * 0.45 + (glum(wa) / we - 1.0) * 0.18) * smoothstep(0.0, 0.15, band) * fc;
            sd = mix(sd, mix(vec3(glum(wa)) * vec3(1.0, 0.8, 0.55), wa, 0.12) * 0.7, deb);
            sdA = mix(sdA, min(sdA, 0.55), deb);      // (wet, it is dark and dull)
            sg = mix(sg, sg * 0.3 - wn.xy * 1.2, deb);
            sdSpk *= 1.0 - deb;
          }
        }`;

/** the sand stirred up under the water (clouds.ts), over all the bed has by then: it hangs in the water, as pale as it is dry, and
 *  what lies under it is not seen. The water gone from over it, a little of it lies on the sand for a moment */
export const SAND_CLOUD = /* glsl */ `
  #if SAND_KINDS > 0 && SAND_WIN > 0
  if (swC > 0.0) {
    // (never darker than the bed it hides: out where the sand is pale it is a warm haze, not a stain)
    // (the tide is told only where the sea's bed is drawn: with no such sea the mean water is all there is, 25 Dec 2026)
    #if SEA_BED > 0
    float clT = uTide;
    #else
    float clT = 0.0;
    #endif
    float cl = smoothstep(0.0, 0.85, swC) * mix(0.3, 0.85, smoothstep(-0.12, 0.05, clT - wpos.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, sdMud * max(1.0, 1.12 * glum(diffuseColor.rgb) / max(glum(sdMud), 0.01)), cl);
    gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), cl));
    tRough = mix(tRough, 0.9, cl); sdShade = mix(sdShade, vec2(1.0), cl);
  }
  #endif`;

/** its water, its light and its sparkle: in place of the old block's last lines (mac, normal, roughness, sheen) */
export const SAND_WET = /* glsl */ `
      float kD = smoothstep(0.0, 0.6, sdA), kW = smoothstep(0.6, 0.9, sdA), kF = smoothstep(0.93, 1.0, sdA);
      // (how much of the water stands at the top: packed sand holds it there, loose sand lets it down among the grains)
      float kS = smoothstep(0.72 - 0.3 * sdHold, 1.0 - 0.17 * sdHold, sdA);
      // (it shows in the hollows first, and comes on over a broad edge: a narrow one drew the wash's end as a torn line. The
      // half-shine between, which caught the sun along the whole edge as a white line, is kept a little dull: more than a
      // little, and it lost the sky as well and lay as a band of ochre)
      float kT = clamp(0.5 - (0.55 - sc.z) * 0.7 * sdFr - (gn3.x - 0.5) * 0.3 * f3 - (gn2.x - 0.5) * 0.2 * f2, 0.0, 1.0);
      float kGw = mix(0.5, 0.42, sdFr);
      #ifdef RAIN_WET
      kF = max(kF, sdStd);
      #endif
      kF *= 1.0 - sdSub; kS *= 1.0 - 0.8 * sdSub;
      float kG = max(smoothstep(kT - kGw, kT + kGw, kS * (1.0 + 2.0 * kGw) - kGw), kF) * (1.0 - sdSub), kM = 1.0 - 1.2 * kG * (1.0 - kG);
      #ifdef RAIN_WET
      float kR = sdLv > 0.0 ? mix(0.75 * smoothstep(0.1, 1.0, sdLv), smoothstep(-0.16, 0.12, sdLv - sc.z - (gn3.x - 0.5) * 0.3 * f3), sdFr) * (1.0 - sdSub) : 0.0;
      kG = max(kG, smoothstep(0.55, 1.0, kR)); kM = mix(kM, 1.0, kR);      // (it shines where it lies level: shining before, its banks were pale outlines)
      // (what slopes lets its water go: the far bank of every hollow caught the sky as a pale sickle)
      float kB = uRain.y > 0.0 ? smoothstep(0.1, 0.34, length(sc.xy) * sdFr) * smoothstep(0.0, 130.0, uRain.y) * (1.0 - smoothstep(0.35, 0.8, kR)) * (1.0 - kF) : 0.0;
      kG *= 1.0 - 0.85 * kB; kM *= 1.0 - 0.6 * kB;
      // (rained on for some minutes the sand is full to the top, and a film shines on all of it but its ridges, broken up by its grain and lumps:
      // looked down at, it lay dark and dull between the pools. Gone as soon as the rain stops: uRain.x)
      float kH = smoothstep(90.0, 420.0, uRain.y) * smoothstep(0.02, 0.3, uRain.x) * (1.0 - sdSub) * (1.0 - kF) * (0.35 + 0.65 * smoothstep(0.8, 0.35, sc.z + ((gn3.x - 0.5) * 0.9 * f3 + (gn2.x - 0.5) * 0.5 * f2)));
      // (and what stands shines no less than that film: duller, each sheet of it lay as a brown hole with a hard edge in the shine round it, and through
      // the wash's own water too, 25 Dec 2026)
      kG = max(kG, 0.75 * kH); kM = mix(kM, 1.9, max(kH, smoothstep(90.0, 420.0, uRain.y) * smoothstep(0.02, 0.3, uRain.x) * (1.0 - sdSub) * max(kR, kF)));
      float sdLay = max(sdStd, 0.95 * smoothstep(0.1, 0.7, kR));
      sg *= 1.0 - sdLay;      // (what stands is level, whatever lies under it)
      // (the drops' rings on it, to be seen from some metres off)
      if (sdLay > 0.3) { vec2 rg = rwRings((vec4(-vViewPosition, 0.0) * viewMatrix).xz + uRainAt.xz, gdPx * sqrt(max(abs(toCam.y) / dist, 0.08))); sdRing = mix(sdRing, vec2(rg.x, -rg.y) * 0.4, smoothstep(0.3, 0.9, sdLay)); }
      #else
      const float kR = 0.0;
      #endif
      vec3 dry = min(sd, vec3(0.95));
      sd = mix(mix(dry, dry * 0.62, kD), dry * 0.493 / (1.0 - 0.472 * dry), kW);
      #ifdef RAIN_WET
      // (its depth is for the eye that stands over it: from the air every pool was a dark stain)
      sd *= 1.0 - 0.16 * (1.0 - smoothstep(0.004, 0.016, gdPx)) * rwDeep * sdStd;
      #endif
      #if SAND_WIN > 0
      sd = mix(sd, vec3(0.74, 0.75, 0.73), 0.9 * swF);
      sdMud = mac * vec3(0.6, 0.505, 0.385);
      #endif
      mac = mix(mac, sd, sK);
      gMod = mix(gMod, mix(vec3(1.0), gMod, sdNk), sK);
      gAo *= 1.0 - 0.75 * sdHol * (1.0 - 0.7 * kW) * sK;
      gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), max(max(mix(0.55, 0.85, sdHold) * kS, 0.97 * smoothstep(0.0, 0.6, kR)), kF) * sK) - vec3((sg + sdRing) * sK, 0.0));
      tRough = mix(tRough, mix(mix(mix(0.96, 0.8, kD), mix(0.3, 0.13, min(sdHold * 1.25, 1.0)), kG), 0.05, kF), sK);
      accraSpec = mix(accraSpec, mix(mix(0.5, 0.6, kD), 1.0, kG) * kM, sK);
      #if SAND_WIN > 0
      tRough = mix(tRough, 0.6, swF * sK); accraSpec = mix(accraSpec, 0.5, swF * sK);
      #endif
      // (the rain is in the wetness: the shine and the dark all materials take from it are not laid over it again)
      accraWetGloss *= 1.0 - sK; accraWetDark *= 1.0 - sK;
      #ifdef RAIN_WET
      // (and the rings the drops make, by what each side of them mirrors)
      if (sdRing != vec2(0.0)) mac = max(mac + mix(0.1, mix(0.3, 0.6, smoothstep(0.15, 0.6, toCam.y / dist)), sdLay) * sK * clamp(dot(vec2(sdRing.x, -sdRing.y), normalize(1e-5 - toCam.xz)), -0.6, 1.0), vec3(0.0));
      // (what the waves wet lies under one sheet of it as long as it rains: with the pools alone a mirror, who stood there was mirrored from the waist up)
      rwOwn = max(rwOwn, sK); rwPool = max(rwPool, max(max(sdStd, 0.9 * smoothstep(0.55, 0.95, kR)), 0.8 * max(smoothstep(0.5, 0.85, sdStill), sdMir) * kG * smoothstep(90.0, 420.0, uRain.y) * smoothstep(0.02, 0.3, uRain.x)) * sK * (1.0 - sdSub));
      #endif
      sdOn = sK;
      float sdS0 = mix(0.6, 0.35, kD) * (1.0 - kW), sdS1 = 0.24 * (1.0 - sdFr) * (1.0 - kW);
      sdSig = sqrt(sdS0 * sdS0 + sdS1 * sdS1);
      sdFlash = sdSpk * uSdG.y * (1.0 - smoothstep(0.15, 0.4, sdA)) * (1.0 - smoothstep(0.55, 1.0, dist / uSdG.z)) * sK * step(0.01, splat0);`;

/** Low's patches, where the ground's detail is not drawn: the kind's colour over the beach's, its weed as a stain along the
 *  strands, darker and then shining where it is wet */
export const SAND_LOW = /* glsl */ `
  // (the beach itself in dry sand's colour with its own light and dark: the ground's grey earth lay there like dried mud)
  mac = mix(mac, vec3(0.312, 0.247, 0.132) * clamp(glum(mac) / 0.327, 0.35, 1.35), cBeach * (1.0 - gWet));
  // (and wet where the wash has been, shining while the water still stands in it: two lookups, only as far up as the waves come. The older ones'
  // places too, which lie farther up than the last one's: left out, their wet sand was cut off along the coast field's steps, 25 Dec 2026)
  if (uSwC.w > -50.0 && cBeach > 0.0 && cDw < max(max(uSwC.z, uSwC.w), max(uSwH.x, max(uSwH.y, uSwH.z))) + 5.0) {
    vec2 lr_ = sandReach(vRel.xz - uSwR.xy);
    float lw_ = lr_.y < 1.0 ? sandWashed(cDw + (sandNoise(wxz * 0.11 + 3.1).x - 0.5) * 2.6, 0.0) : 0.0;
    lw_ = cBeach * mix(lw_, 0.95 * lr_.x, lr_.y) * (1.0 - gWet);
    // (planed by the waves: the trodden sand's bumps and spots gone from it, and what shines is the flat of the water in it)
    float lp_ = smoothstep(0.35, 0.72, lw_);
    mac = mix(mac, vec3(0.292, 0.231, 0.124) * mix(1.0, clamp(glum(mac) / 0.327, 0.6, 1.3), 0.25), 0.85 * lp_) * mix(1.0, 0.56, smoothstep(0.0, 0.62, lw_));
    gTn = normalize(mix(gTn, vec3(0.0, 0.0, 1.0), 0.96 * lp_));
    // (as far up and as clear as the packed sand's film on High (kS, kG): begun at 0.68 and dull, it shone only right behind a wave, 25 Dec 2026)
    tRough = mix(tRough, 0.14, smoothstep(0.48, 0.86, lw_));
    #ifdef RAIN_WET
    rwRuns = smoothstep(0.25, 0.6, lw_);
    #endif
  }
  #if SAND_MAP > 0
  float sdPK = clamp(sdP1 + sdP2, 0.0, 1.0);
  if (sdPK + sdDmp.y + sdDmp.w + sdWr > 0.0) {
    float sdN = max(sdP1 + sdP2, 1e-4), wd = (sdP1 * uSdK[sdI1 * 3 + 2].w + sdP2 * uSdK[sdI2 * 3 + 2].w) / sdN;
    vec3 sdC = mix(vec3(0.382, 0.322, 0.206), mac, cBeach) * min((SD_TINT(sdI1) * sdP1 + SD_TINT(sdI2) * sdP2) / sdN, vec3(1.25));
    if (wd > 0.0) sdC = mix(sdC, vec3(0.1, 0.075, 0.05), 0.85 * smoothstep(0.35, 0.75, sandStrand(wxz, wd)) * (1.0 - smoothstep(0.3, 1.5, dist * 0.0011 / max(abs(toCam.y) / dist, 0.08))));
    mac = mix(mac, sdC, sdPK * (1.0 - gWet));
    if (sdWr + sdWs > 0.0) {
      vec2 lq = mat2(0.6, 0.8, -0.8, 0.6) * wxz; float lp = dist * 0.0011 / max(abs(toCam.y) / dist, 0.08), lf = 1.0 - smoothstep(0.02, 0.08, lp), l2 = 1.0 - smoothstep(0.008, 0.03, lp);
      // (torn weed: how much of it lies here says how high the noises must stand, so it thins out in scraps to its edges, and
      // with the finest of them it is strands, not a puddle; far off a stain as dark as the scraps are many)
      float l1 = sandNoise(wxz * 2.3 + 1.3).x, l3 = l2 > 0.0 ? sandNoise(mat2(0.93, -0.37, 0.37, 0.93) * wxz * vec2(29.0, 41.0) + 7.9).x : 0.5;
      float ln = l1 * 0.28 + mix(0.5, sandNoise(lq * 11.3 + 4.1).x, lf) * 0.3 + mix(0.5, l3, l2) * 0.42, lm = smoothstep(0.08, 0.9, sdWr), th = mix(0.72, 0.46, lm);
      float lw = mix(lm * smoothstep(0.2, 0.85, l1) * 0.62, smoothstep(th - 0.045, th + 0.045, ln), lf);
      mac = mix(mac, vec3(0.052, 0.039, 0.024) * (0.55 + 0.9 * l3), 0.92 * lw * (1.0 - gWet));
      mac = mix(mac, vec3(0.55, 0.52, 0.46), 0.55 * smoothstep(0.74, 0.82, sandNoise(lq * 43.0 + 9.3).x) * l2 * (1.0 - 0.75 * lw) * min(sdWs * 2.0, 1.0));
    }
    float a0 = 0.6 * cBeach * (1.0 - smoothstep(3.0, 18.0, cDw)), a = max(sandDamp(a0), a0), wK = max(max(sdPK, sdDmp.y), sdDmp.w) * (1.0 - gWet);
    mac *= mix(1.0, 0.62, smoothstep(0.0, 0.6, a) * wK);
    tRough = mix(tRough, mix(0.95, 0.2, smoothstep(0.6, 0.95, a)), wK);
  }
  #endif`;

/** three's lights on it, once its chunks are written out (analyticDfg): the matte light and the flashing grains */
export function sandLight(fs: string): string {
  const def = '#define RE_Direct\t\t\t\tRE_Direct_Physical', sun = 'getDirectionalLightInfo( directionalLight, directLight );';
  // (the game's sun and moon with their shadows: src/render/lighting/sunShadow.ts)
  const sun2 = 'getSunLightInfo( sunLight, directLight );';
  const at = fs.match(/#define RE_Direct\s+RE_Direct_Physical/)?.[0] ?? def;
  if (!fs.includes(at) || !fs.includes(sun) || !fs.includes(sun2)) throw new Error('sand light: three\'s lighting changed');
  return fs.replace(at, `
    void RE_Direct_Sand(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
      vec3 d0 = reflectedLight.directDiffuse, s0 = reflectedLight.directSpecular;
      RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      if (sdOn > 0.0) {
        // (what the prints' walls keep of the sun)
        if (sdSun > 0.5 && sdShade.x < 1.0) { reflectedLight.directDiffuse = mix(d0, reflectedLight.directDiffuse, sdShade.x); reflectedLight.directSpecular = mix(s0, reflectedLight.directSpecular, sdShade.x); }
        // (Fujii's form of Oren and Nayar's rough matte surface: flatter across the sun, brighter with it behind the eye)
        float nl = saturate(dot(geometryNormal, directLight.direction)), nv = saturate(dot(geometryNormal, geometryViewDir));
        float s = dot(directLight.direction, geometryViewDir) - nl * nv, t = s > 0.0 ? max(max(nl, nv), 0.05) : 1.0;
        reflectedLight.directDiffuse = d0 + (reflectedLight.directDiffuse - d0) * mix(1.0, (1.0 + sdSig * s / t) / (1.0 + 0.288 * sdSig), sdOn);
        if (sdSun > 0.5 && sdFlash > 0.0 && nl > 0.0) {
          vec3 h = normalize((vec4(directLight.direction + geometryViewDir, 0.0) * viewMatrix).xyz);
          // (cells of 6 cm near, of 25 cm further off, so grains stay apart on the screen)
          float hd = length(vViewPosition), k = smoothstep(4.0, 9.0, hd), f = 0.0, many = min(sdFlash * 0.3, 1.0);
          if (k < 1.0) f += sandFlash(h, 16.0, many) * (1.0 - k);
          if (k > 0.0) f += sandFlash(h, 4.0, many) * k;
          reflectedLight.directSpecular += directLight.color * (f * 7.0 * min(nl * 4.0, 1.0) * sdShade.x);
        }
      }
      sdSun = 0.0;
    }
    #define RE_Direct RE_Direct_Sand`).replace(sun, `${sun} sdSun = 1.0;`).replace(sun2, `${sun2} sdSun = 1.0;`);
}

/** how far the flashing grains are seen (m, Quality.sandSparkle; 0: none), a grain `px` pixels across on the screen */
export function setSandSparkle(far: number, px = 1): void { sandU.uSdG.value.set(sandU.uSdG.value.x, far > 0 ? 1 : 0, Math.max(far, 1), px); }
