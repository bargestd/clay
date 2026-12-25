// The fish of the fish kit (CC0 1.0; tools/fish: which of them, stepped down through the remesher and packed) in the sea, the lagoons and the
// rivers. Their swimming is the kit's own shader, as it is (vendor/fishKitSwim.ts, copied to the byte): the body's wave, the soft fins that
// spread, fold and flutter, the breast fins' stroke, the eyes. What is the game's is round it, here: where a fish is and how fast it goes
// (fishGlsl.ts), and from that the numbers the kit's own actor sets a frame for one fish, worked out for each fish in the vertex shader (within
// 0.002 of the actor's own over its speeds and turns), so there is no work on the page a fish.
// - One set of arrays for all the kinds' two near levels, one for their two far ones (a far one has the body's wave and no more), a kind's level a run
//   of the indices: the file is drawn from as it comes. One picture array, a layer a kind.
// - A draw a kind a level, its fish in a buffer of its own (16 numbers a fish).
// Cost on the page: none a frame. The file (1 MB) and the pictures (1, 3.7 or 12.7 MB) are fetched when the eye first comes to the water.
import * as THREE from 'three';
import { loadKtx2 } from '../ktx2';
import { FLOAT_ABOVE } from '../kit/material';
import { bedLook } from '../water/bedGlsl';
import { FISH_HEAD, FISH_MAIN, FISH_THIN, fishTold, type FishUniforms } from './fishGlsl';
import { CAUSTIC_GLSL } from './light';
import { FISH } from './species';
import { SWIM_BODY, SWIM_HEAD } from './vendor/fishKitSwim';

interface Run { corners: number; arrays: { at: number; name: string; type: 'i16' | 'i8' | 'u16' | 'u8'; size: number }[]; index: [number, number] }
interface Kind { kit: string; layer: number; snout: number; lam: number; amp: number; env: [number, number, number]; fold: number; foldFull: number; mouth: [number, number];
  params: { glide: number; upright: number; maxBend: number; finFlutter: number; finFlag: number }; levels: [number, number][] }

export interface KitFish {
  /** a kind's level (0 near .. 3) as a geometry to put a list of fish on; none: not one of the kit's */
  geometry(id: string, level: number): THREE.InstancedBufferGeometry | null;
  /** where its mouth is from its middle (of its length: ahead, up) */
  mouth(id: string): [number, number];
  /** its triangles */
  tris(id: string, level: number): number;
  /** what the materials read of the kinds (FISH's order) and the pictures */
  uniforms: { uKitA: { value: THREE.Vector4[] }; uKitB: { value: THREE.Vector4[] }; uKitC: { value: THREE.Vector4[] }; uFishMap: { value: THREE.Texture } };
  /** on the graphics chip */
  bytes: number;
  dispose(): void;
}

/** the pictures' side (px) by how large they are asked for (Quality.fishPictures) */
const SIZES = [256, 512, 1024] as const;

let one: { kit: Promise<KitFish>; users: number } | null = null;
/** the fish, with pictures of (about) `size` pixels a side: one set of them, for the sea and the rivers alike (`dispose` as each is done with it) */
export async function loadKitFish(renderer: THREE.WebGLRenderer, size: number): Promise<KitFish> {
  const o = (one ??= { kit: load(renderer, size), users: 0 });
  o.users++;
  try { return await o.kit; } catch (e) { if (one === o) one = null; throw e; }
}

async function load(renderer: THREE.WebGLRenderer, size: number): Promise<KitFish> {
  const side = SIZES.find((s) => s >= size) ?? 1024, at = `${import.meta.env.BASE_URL}fish/`;
  const bin = async () => { const r = await fetch(`${at}fish.bin`); if (!r.ok) throw new Error(`fish.bin: HTTP ${r.status}`); return r.arrayBuffer(); };
  const [buf, pic] = await Promise.all([bin(), loadKtx2(renderer, [`${at}fish_${side}.ktx2`], { color: [true], aniso: 4 })]);
  const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as { kinds: Record<string, Kind>; near: Run; far: Run };
  const from = 8 + n, TYPE = { i16: Int16Array, i8: Int8Array, u16: Uint16Array, u8: Uint8Array };
  const sets = [head.near, head.far].map((s) => ({
    attributes: s.arrays.map((a) => [a.name, new THREE.BufferAttribute(new TYPE[a.type](buf, from + a.at, s.corners * a.size), a.size, true)] as const),
    index: new THREE.BufferAttribute(new Uint16Array(buf, from + s.index[0], s.index[1]), 1),
  }));
  const kind = (id: string): Kind | undefined => head.kinds[id], none = () => new THREE.Vector4();
  const each = (f: (k: Kind) => number[]) => ({ value: FISH.map((q) => { const k = kind(q.id); return k ? new THREE.Vector4(...f(k)) : none(); }) });
  return {
    geometry(id, level) {
      const run = kind(id)?.levels[level];
      if (!run) return null;
      const set = sets[level >> 1], g = new THREE.InstancedBufferGeometry();
      for (const [name, a] of set.attributes) g.setAttribute(name, a);
      // (their normals under three.js's own name as well, the same array: a model with nothing called that is lit flat, a brightness a triangle, and
      // every fish was till 25 Dec 2026)
      g.setAttribute('normal', g.getAttribute('a1'));
      g.setIndex(set.index);
      g.setDrawRange(run[0], run[1]);
      g.instanceCount = 0;
      return g;
    },
    mouth: (id) => { const m = kind(id)?.mouth; return m && m[0] > 0 ? m : [0.42, 0]; },
    tris: (id, level) => (kind(id)?.levels[level]?.[1] ?? 0) / 3,
    uniforms: {
      uKitA: each((k) => [k.lam, k.amp, k.fold, k.foldFull]), uKitB: each((k) => [...k.env, k.params.glide]),
      // (its layer, and how far its body bends, one number)
      uKitC: each((k) => [k.params.finFlutter, k.params.finFlag, k.params.upright, k.layer + k.params.maxBend]), uFishMap: { value: pic.textures[0] },
    },
    bytes: pic.gpuBytes + buf.byteLength - from,
    dispose() { if (one && --one.users <= 0) { one = null; pic.textures[0].dispose(); } },
  };
}

/** a geometry of the kit's let go: only its own list of fish leaves the graphics chip, not the arrays it shares */
export function dropKitGeometry(g: THREE.BufferGeometry): void {
  for (const [name, a] of Object.entries(g.attributes)) if (!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) g.deleteAttribute(name);
  g.setIndex(null);
  g.dispose();
}

/** another geometry like one of the kit's, on the same arrays, for a longer list; the old one let go */
export function anotherKitGeometry(g: THREE.InstancedBufferGeometry): THREE.InstancedBufferGeometry {
  const to = new THREE.InstancedBufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) if (!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) to.setAttribute(name, a);
  to.setIndex(g.index);
  to.setDrawRange(g.drawRange.start, g.drawRange.count);
  dropKitGeometry(g);
  return to;
}

/** the kit's shader head with what it is told a fish as plain numbers of this shader's, not uniforms and attributes: what never changes in a shoal
 *  as constants (nothing held, bitten, rolled up or lying on a floor; no path, legs or ribbon; the mouth shut), the rest set by `kitSets` */
const TOLD = `
  #define uTime uSeaT
  const float uLen = 1.0, uSnout = 0.5, uBreath = 0.0, uPectRest = 0.0, uLookAt = 0.0, uGill = 0.0, uMouth = 0.0, uFloor = 0.0, uEyeTurn = 1.0, uGillRimSide = 0.0, uMouthClose = 0.0, uFinCalm = 1.0, uRayEnd = 0.7, uEyeMix = 1.0;
  const vec2 uEyeBulge = vec2(1.0, 0.0), uBend2 = vec2(0.0, 0.55), uBreathe = vec2(0.0);
  const vec3 uEyeSlide = vec3(0.0);
  const vec4 uMouthShape = vec4(0.0), uMouthUpper = vec4(0.0), uMouthUpper2 = vec4(0.0, 0.4, 0.0, 0.0), uFinGain = vec4(0.35, 0.1, 0.6, 0.35), uEyeAim = vec4(0.0), uRibbon = vec4(0.0), uPectNew6 = vec4(1.0, 0.35, -0.15, 1.0),
    uBend3 = vec4(0.0), uLeg = vec4(0.0), uRodS = vec4(0.0), uTwist = vec4(0.0, 0.06, 0.28, 0.0), uRay = vec4(0.0, 1.0, 1.0, 0.0);
  const vec3 uRodK[3] = vec3[3](vec3(0.0), vec3(0.0), vec3(0.0)), uRodO[3] = vec3[3](vec3(0.0), vec3(0.0), vec3(0.0));
  const vec4 uRodQ[3] = vec4[3](vec4(0.0), vec4(0.0), vec4(0.0));
  float uLam, uSwimAmp, uFoldFull;
  vec3 uEnv;
  vec4 uFin, uFinMove, uFinMove2, uPect2, uPectNew, uPectNew2, uPectNew3, uPectNew4, uPectNew5, iSwim, iNeck, iFlut;
  vec3 iMisc;
  float vNz, vBlindView, vPart, vRim, vEyeBack; vec3 vModel;
  vec2 jaw; vec4 pectUV; vec3 _fin, _piv, flutter; float finH;`;
/** a head without its declarations of uniforms, attributes and varyings */
const bare = (glsl: string): string => glsl.replace(/^\s*(uniform|attribute|varying)\s[^;]*;\n?/gm, '');

/** the numbers the kit's actor sets for a fish at a speed and a turn (fish-kit.js FishActor.update), from the clock alone: its tail beats in
 *  bursts and glides between them where it swims slowly, each fish in its own time */
const GAIT = `
  uniform vec4 uKitA[KIT_KINDS], uKitB[KIT_KINDS], uKitC[KIT_KINDS];
  float kUp, kLayer;
  void kitSets() {
    int k = int(fSpI + 0.5);
    vec4 A = uKitA[k], B = uKitB[k], C = uKitC[k];
    uLam = A.x; uSwimAmp = A.y; uFoldFull = A.w; uEnv = B.xyz;
    float own = aFC.w, r1 = fract(own * 1.7), r2 = fract(own * 3.1);
    kLayer = floor(C.w);
    float still = fSpeed / fLen, glide = B.w * (1.0 - smoothstep(1.0, 2.5, still)), slowly = smoothstep(0.03, 0.09, glide);
    kUp = C.z * (1.0 - smoothstep(0.1, 0.35, still));
    // (it beats faster and rests between: as far on as the steady one)
    float bl = still * (1.0 + 1.5 * glide * slowly), T = (0.5 + 2.1 * glide) * (0.8 + 0.4 * r2), at = 6.2831853 * (uSeaT / T + r1);
    float push = mix(1.0, 0.56 - 0.44 * cos(at), slowly), pushed = mix(uSeaT, 0.56 * uSeaT - 0.44 * T / 6.2831853 * sin(at), slowly);
    float exert = max(smoothstep(3.0, 6.0, bl), clamp(fHard, 0.0, 1.0)), rate = (4.0 * bl + 4.0) / 3.0 / (1.0 + 0.8 * smoothstep(3.0, 6.0, bl)) * (0.92 + 0.16 * r1);
    float amp = (0.035 + min(bl / 6.0, 1.0) * 0.09) * (0.2 + 0.8 * push) * (1.0 + 0.5 * exert) * (1.0 + max(fHard, -0.3));
    // (a tail sweeps a twelfth of the fish's length each way as it cruises, a seventh as it goes all out, and no more: past that it is beaten faster, not wider)
    // (all out: startled, hunting or on its way up to a leap; one that is merely quick cruises)
    float flee = clamp(fHard, 0.0, 1.0);
    amp = min(amp, mix(0.08, 0.135, flee));
    float slow = clamp(1.0 - (amp - 0.04) / 0.06, 0.0, 1.0), most = fract(C.w) / 0.21125 * mix(0.25, 0.7, flee);   // (cruising it bends a quarter as far as the kit lets it: a shoal's small turns are slow, and at half one at its edge stood folded in the middle; startled, not so far that its tail and its turn together fold it)
    float bend = clamp(-fTurn * fLen / max(max(bl * fLen, 0.15), 0.5 * fLen), -most, most);
    // (kept near nought: a sine of thousands loses its bits)
    iSwim = vec4(fract(rate * (0.35 * uSeaT + 0.65 * pushed) + r2), amp / (uSwimAmp * (uEnv.x + uEnv.y + uEnv.z)), bend, 0.03 + slow * 0.08);
    // (the whole body goes with the stroke, the head too, in one that is all out; in one that is merely quick a third as much: a sardine cruises at five of its
    // lengths a second, and its head hung aside as if it were broken, 25 Dec 2026)
    iMisc = vec3(0.2, max(flee, 0.35 * exert), 0.0);
    #if FISH_LEVEL < 2
      float t = clamp(fTurn, -3.0, 3.0), fast = smoothstep(1.5, 4.0, bl), fold = clamp(0.4 + 0.35 * fast - min(0.2, abs(t) * 0.1), 0.0, 1.0), flow = min(1.0, bl / 3.0), pv = min(bl, 1.0);
      uFin = vec4(fract((1.1 + min(1.0, bl)) * (0.9 + 0.2 * r2) * uSeaT + r1), 0.3, 0.15 + slow * 0.6, slow * 0.5);
      uFinMove = vec4(uSeaT, 0.2 - 0.14 * fast, fold, clamp(t * 0.3, -0.35, 0.35));
      uFinMove2 = vec4(0.6 - 0.2 * fast, 0.6 * (0.25 - 0.15 * fold), 0.55, A.z);
      iNeck = vec4(0.0, 0.3, 0.5, 0.0);
      iFlut = vec4(uSeaT * (1.0 + 0.6 * flow), C.x * (1.0 + 0.4 * flow), C.y * (0.6 + 0.7 * flow), r1);
      // the breast fins: rowing as it goes slowly, held in as it goes fast; in a turn the outer strokes and the inner is held out
      float S = min(1.0, abs(t) * 0.5), amp0 = 0.85 - 0.15 * pv, outer = mix(amp0, 1.15, S), inner = mix(amp0, 0.45, S), a = max(outer, inner);
      float flap = 0.35 * bl, shut = 0.06 - 0.5 * flap - iSwim.w - 0.1;
      vec2 ampS = t > 0.0 ? vec2(outer, inner) : vec2(inner, outer), roll = 0.5 * S * (t > 0.0 ? vec2(0.3, 0.95) : vec2(0.95, 0.3));
      vec2 open = shut + S * (t > 0.0 ? vec2(0.3, 1.0) : vec2(1.0, 0.3)) + 0.22 * clamp(ampS / 0.5, 0.0, 1.0);
      float dv = 0.6 - 0.3 * pv, cup = 0.7 - 0.3 * pv, spread = 0.85 - 0.15 * pv;
      uPectNew = vec4(1.0, 0.75 * a, 1.4 * (0.22 + 0.1 * pv), 0.0);
      uPectNew2 = vec4(0.0, 0.3 * (1.0 - smoothstep(0.3, 0.9, pv)) / 6.2831853, 0.4 / 6.2831853, 1.0 - 0.5 * (dv + mix(dv, 0.3, S)));
      uPectNew3 = vec4(0.15 * (cup + mix(cup, 0.2, S)) / 6.2831853, 0.15 * (mix(0.17, 0.2, S) + mix(0.17, 0.22, S)), roll);
      uPectNew4 = vec4(clamp((ampS.x - ampS.y) / a, 0.0, 1.0) * 0.5, clamp((ampS.y - ampS.x) / a, 0.0, 1.0) * 0.5, 1.0, 0.0);
      uPectNew5 = vec4(0.5 * (spread + mix(spread, 1.0, S)), 0.15, 0.3, 1.0);
      uPect2 = vec4(open, 0.0, 0.0);
    #endif
  }`;

/** the fish's own numbers read from the file's arrays (tools/fish/pack.mjs), and the kit's swimming run on them */
const SWIM_NEAR = `
  attribute vec4 a0, a1, a3, a4, a5, a6; attribute vec2 a2;
  vec3 kP, kN;
  #define position kP
  #define normal kN
  void kitSwims() {
    kP = a0.xyz * 2.0; kN = a1.xyz; finH = a0.w * 2.0;
    _fin = vec3(floor(a1.w * 16.0 + 0.5), a3.w * 2.0, a4.w); _piv = a3.xyz * 2.0; flutter = a4.xyz; pectUV = a5 * 4.0; jaw = vec2(a6.x, 0.0);
    ${SWIM_BODY}
    kP = fishP; kN = objectNormal;
  }
  #undef position
  #undef normal`;
/** far off: the wave along the body and its turn, the fins spread as they are made */
const SWIM_FAR = `
  attribute vec4 a0, a1; attribute vec2 a2;
  vec3 kP, kN;
  void kitSwims() {
    kP = a0.xyz * 2.0; kN = a1.xyz;
    uHead = iMisc.x; uPower = iMisc.y;
    float s = uSnout - kP.x, cyc = iSwim.x, amp = iSwim.y * uSwimAmp, bx = s - 0.35;
    float d = -(fishH(s + 0.02, cyc, amp) - fishH(s - 0.02, cyc, amp)) / 0.04 - iSwim.z * bx;
    kP.z += fishH(s, cyc, amp) + 0.5 * iSwim.z * bx * bx;
    kN = normalize(vec3(kN.x - d * kN.z, kN.y, kN.z));
  }`;

/** one fish on its own, placed and beaten by somebody else (heroFish.ts: the one on the player's hook): where, how it is turned, and of its kind
 *  (its number, its length, its own phase), its tail (where in a beat, how wide, how it bends, how hard it goes) */
export interface HeroUniforms { uHeroP: { value: THREE.Vector3 }; uHeroQ: { value: THREE.Vector4 }; uHeroK: { value: THREE.Vector3 }; uHeroBeat: { value: THREE.Vector4 }; uSeaT: { value: number } }
const HERO_HEAD = `
  uniform vec3 uHeroP, uHeroK; uniform vec4 uHeroQ, uHeroBeat; uniform float uSeaT;
  #define aFC vec4(0.0, 0.0, 0.0, uHeroK.z)
  uniform float uWaterY;
  float fSpeed, fTurn, fHard, fSpI, fLen, fWet;`;
const HERO_MAIN = `
  fSpI = uHeroK.x; fLen = uHeroK.y; fHard = 0.0; fTurn = 0.0; fWet = uWaterY; fSpeed = 2.0 * uHeroBeat.w * fLen; vSeaW = 1.0;
  vec3 fPos = uHeroP, fQ = uHeroQ.xyz * 2.0, fQ1 = uHeroQ.xyz * fQ, fQ2 = uHeroQ.xyz * fQ.yzx, fQ3 = uHeroQ.w * fQ;
  mat3 fRot = mat3(1.0 - fQ1.y - fQ1.z, fQ2.x + fQ3.z, fQ2.z - fQ3.y, fQ2.x - fQ3.z, 1.0 - fQ1.x - fQ1.z, fQ2.y + fQ3.x, fQ2.z + fQ3.y, fQ2.y - fQ3.x, 1.0 - fQ1.x - fQ1.y);`;
/** its beat in place of the one a speed gives */
const HERO_BEAT = `
  iSwim = vec4(uHeroBeat.x, uHeroBeat.y / (uSwimAmp * (uEnv.x + uEnv.y + uEnv.z)), uHeroBeat.z, 0.08); iMisc.y = uHeroBeat.w; kUp = 0.0;`;

/** the material of a level (0 near .. 3) of the kit's fish. `after`: drawn after a sheet of water that is seen into (Low's and Medium's), each by the
 *  water over itself: the sheet hides by the depth of the bed, and a shoal just under it was gone with the bed (25 Dec 2026) */
export function kitFishMaterial(u: FishUniforms & { uCaust: { value: THREE.Vector2 }; uWaterY: { value: number } }, kit: KitFish['uniforms'], level: number, after = false, hero: HeroUniforms | null = null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, metalness: 0, alphaTest: 0.5, transparent: after, forceSinglePass: true });
  m.defines = { FISH_LEVEL: level, KIT_KINDS: FISH.length, FISH_INSTANCED: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ...fishTold(u), uCaust: u.uCaust, uWaterY: u.uWaterY, uBedLook: bedLook, uFishClear: u.uFishClear }, kit, hero ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', () => `#include <common>
        varying float vSeaW; varying vec3 vSeaP; varying vec4 vKit; varying vec3 vKitEye;
        ${hero ? HERO_HEAD : FISH_HEAD}
        ${TOLD}
        ${bare(SWIM_HEAD)}
        ${GAIT}
        ${level < 2 ? SWIM_NEAR : SWIM_FAR}`)
      .replace('#include <beginnormal_vertex>', () => `
        ${hero ? HERO_MAIN : FISH_MAIN}
        vec3 objectNormal = vec3(0.0, 1.0, 0.0), transformed = fPos;
        vKit = vec4(a2, 0.0, 1.0); vKitEye = vec3(0.0, 0.0, -1.0);
        // (one that is not drawn here is a point: nothing of it is worked out)
        if (vSeaW > 0.0) {
          kitSets();${hero ? HERO_BEAT : ''}
          // (at rest some kinds stand on their tails)
          if (kUp > 0.01) fRot = mat3(fRot[0] * cos(kUp) + fRot[1] * sin(kUp), fRot[1] * cos(kUp) - fRot[0] * sin(kUp), fRot[2]);
          kitSwims();
          objectNormal = fRot * kN;
          transformed = fRot * (kP * fLen) + fPos;
          vKit = vec4(a2, kLayer, 0.92 + 0.14 * fract(aFC.w * 2.3));
          // (and how far out of the water it is, seen from over it)
          vKitEye = vec3(vEyeBack, vModel.z, cameraPosition.y > fWet ? transformed.y - fWet : -1.0);
        }
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
        #endif`)
      .replace('#include <begin_vertex>', 'vSeaP = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', () => `#include <common>
        varying float vSeaW; varying vec3 vSeaP; varying vec4 vKit; varying vec3 vKitEye;
        uniform mediump sampler2DArray uFishMap;
        uniform float uFishClear;
        ${CAUSTIC_GLSL}`)
      .replace('#include <clipping_planes_fragment>', () => `#include <clipping_planes_fragment>
        ${FISH_THIN}
        // (the back of an eye's ball: the kit's own test)
        if (vKitEye.x > 0.52 || (vKitEye.x > 0.25 && (vKitEye.y > 0.0) == gl_FrontFacing)) discard;`)
      .replace('#include <map_fragment>', 'diffuseColor *= texture(uFishMap, vec3(vKit.xy, floor(vKit.z + 0.5)));')
      .replace('#include <alphatest_fragment>', () => `#include <alphatest_fragment>
        diffuseColor.rgb *= vKit.w * slCaustic(vSeaP, vec3(0.0, 1.0, 0.0)) * slDeep(vSeaP);${after ? `
        diffuseColor.a = uFishClear > 0.0 ? 0.92 * exp(-uFishClear * max(0.0, uWaterY - vSeaP.y)) + (vSeaP.y > uWaterY ? 0.08 : 0.0) : 1.0;` : ''}`)
      // (one in its leap says it is out of the water, as what floats does: the sea's pass knows no more than the sea's own level, and in the trough of
      // a wave it lay under that and was painted over, 25 Dec 2026)
      .replace('#include <dithering_fragment>', () => `#include <dithering_fragment>${after ? '' : `
        #ifndef TONE_MAPPING
          if (vKitEye.z > 0.0) gl_FragColor.a = ${FLOAT_ABOVE.toFixed(2)};
        #endif`}`);
  };
  m.customProgramCacheKey = () => `kitfish2-${level}${after ? '-after' : ''}${hero ? '-hero' : ''}`;
  return m;
}

/** the kit's arrays of a corner, as fish.bin has them (tools/fish): a pipeline is made for their formats too, so the stand-ins below wear the same */
const CORNER = [['a0', Int16Array, 4], ['a1', Int8Array, 4], ['a2', Uint16Array, 2], ['a3', Int16Array, 4], ['a4', Int8Array, 4], ['a5', Int16Array, 4], ['a6', Uint8Array, 4]] as const;

/**
 * One of each of the kit's programs (its four levels and the one on a hook) on a triangle of no size, with a blank picture, to be drawn while the game
 * loads. The kit itself comes when the eye first comes to the water, and compiled ahead or not, the driver makes a program's pipeline on its first
 * draw: with nothing in its cache (a first visit, or the first after the shaders changed) that stood High still for seconds at the first sight of the
 * sea (25 Dec 2026, docs/research/water-play/PLAN.md). The programs stay while these materials do: let them go once the kit's own have been drawn.
 */
export function fishStandIns(u: Parameters<typeof kitFishMaterial>[0], after: boolean, list: (g: THREE.InstancedBufferGeometry) => void): THREE.Mesh[] {
  const none = () => ({ value: FISH.map(() => new THREE.Vector4()) }), picture = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  picture.needsUpdate = true;
  const kit = { uKitA: none(), uKitB: none(), uKitC: none(), uFishMap: { value: picture as THREE.Texture } };
  const hero: HeroUniforms = { uHeroP: { value: new THREE.Vector3(0, -1e5, 0) }, uHeroQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeroK: { value: new THREE.Vector3() }, uHeroBeat: { value: new THREE.Vector4() }, uSeaT: u.uSeaT };
  return [0, 1, 2, 3, -1].map((level) => {
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, T, size] of level < 2 ? CORNER : CORNER.slice(0, 3)) g.setAttribute(name, new THREE.BufferAttribute(new T(3 * size), size, true));
    g.setAttribute('normal', g.getAttribute('a1'));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(3), 1));
    g.instanceCount = 1;
    if (level >= 0) list(g);
    const m = new THREE.Mesh(g, kitFishMaterial(u, kit, Math.max(0, level), after, level < 0 ? hero : null));
    m.name = 'sealife_standin';
    (m.material as THREE.Material).addEventListener('dispose', () => picture.dispose());
    return m;
  });
}
