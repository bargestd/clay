// Telecom masts (Kobina, 19 Dec 2026: "the city lacks telecom antennae ... let's place about 50 around the city"): his
// Antennas Collection as sixteen masts (lattice towers, monopoles, a ladder mast, guyed poles, rooftop tripods), each placed
// as an asset of the library (src/render/gameProps.ts, world.json `assets`) with its own paint, age, guy wires, fenced
// compound and red lamp. docs/worklog/telecom-session.md
//
// What keeps them light:
//  - near (Quality.masts m), his model reduced to a third or so by the remesher (5,300 to 42,000 triangles a mast), its surfaces
//    from his scans through the anti-tiling sampler, its cabinets' louvres and doors sunk by parallax (Quality.mastRelief);
//    a mast's near mesh is fetched the first time the camera comes near one of its kind;
//  - middle (to MID x that), the solid parts reduced again and every brace, rod, rung and cable a ribbon of two triangles
//    turned to the camera. A ribbon is never drawn thinner than a pixel can show: each pixel is as covered as the rod
//    covers it (worked out, not sampled), so a lattice neither shimmers nor breaks up as it goes off. Nor is it solid: it
//    is blended, and lays its own haze;
//  - far (to FAR x), one picture of the mast from eight sides on a card, all masts of the city in one draw. The same draw
//    holds the red lamps at night, at any distance;
//  - the middle mesh casts the near one's shadow.
// Between levels the two are dithered (solid) or faded (ribbons, cards) over a tenth of the distance.
//
// Every instance, level choice, light and solid piece: Rust (wasm/accra-masts), chosen again on a refresh (the camera
// moved 8 m, a new view, an edit), never a frame otherwise.
//
// Cost (perf-gate): five programs and two shadow programs; four draws at most for each KIND of mast in the near and middle
// ranges and one for all the cards; nothing grows with the city but the cards (a few pixels each). masts.bin 1.4 MB, the
// maps 3.5 MB, after the city is ready; a near mesh 110 to 860 KB on first approach. Quality.masts 0: none of it.
import * as THREE from 'three';
import init, { Masts as Kept, quads } from '../wasm/masts/accra_masts.js';
import { loadKtx2 } from './ktx2';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { FADE_GLSL, fadeUniform } from './fade';
import { memory } from '../stream/memory';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';
import type { LocalLights } from './lights';

const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** wasm/accra-masts */
const ARCH = 9, INST = 8;
export const MAST_REC = 12;
/** the middle level's reach and the cards', x the near level's */
const MID = 6, FAR = 45;
const REFRESH = 8;
/** MASTS and MATS of tools/masts/mastmesh */
const NM = 16, NMAT = 12;

interface Meta { name: string; q: number; nv: [number, number]; ni: [number, number]; ns: [number, number]; h: number; r: number; cr: number; ch: number; steel: number; foot: number; yard: number; guy: number; lamp: [number, number, number] }
interface Uniforms {
  /** a kind's: q, its steel's height, its card's half width and height; its lamp, its height; its near mesh's reach (0
   *  until it is loaded) */
  uMa: { value: THREE.Vector4[] }; uMb: { value: THREE.Vector4[] }; uNear: { value: number[] };
  uMatC: { value: THREE.Vector4[] }; uMatR: { value: THREE.Vector2[] };
  /** the middle level's end, the cards' end (m); a pixel's angle; the shadow map's texels across */
  uEnds: { value: THREE.Vector4 };
  uRelief: { value: number };
}

/** a mesh word's two bytes, a packed colour */
export const MAST_BYTES = /* glsl */ `
  vec3 mastRgb(float c) { int i = int(c + 0.5); vec3 s = vec3(float((i >> 16) & 255), float((i >> 8) & 255), float(i & 255)) / 255.0; return pow(s, vec3(2.2)); }
  vec2 mastBytes(float w) { int i = int(w); return vec2(float(i & 255), float((i >> 8) & 255)); }
  vec2 mastSigned(vec2 b) { return b - 256.0 * step(127.5, b); }`;
/** The surfaces serve the high-voltage grid too (src/render/grid): the same paint, rust and scans, the same strips as covered as the rod
 *  is wide, with its own way of finding a vertex: its declarations, what replaces <begin_vertex>, its materials' number, its key */
export interface MastForm { key: string; pars: string; begin: string; mats: number;
  /** never shared between two levels: no pixel of it is ever left out, so the card can skip what it hides */
  whole?: boolean }
/** what every one of the programs' vertex shaders knows of its mast */
const VERT = /* glsl */ `
  attribute vec4 aO1;
  attribute vec4 aO2;
  uniform vec4 uMa[${NM}]; uniform vec4 uMb[${NM}]; uniform float uNear[${NM}];
  uniform vec4 uEnds;
  ${MAST_BYTES}
  // what stands with it: a guy wire (4), the compound (2) drawn only where it has them
  bool mastOff(int fl) { int w = int(aO2.x + 0.5); return ((fl & 4) != 0 && (w & 1) == 0) || ((fl & 2) != 0 && (w & 2) == 0); }
  // from the camera to the mast's axis (wasm/accra-masts dist), and how much of the near, the middle level shows there
  float mastDist(mat4 im, int k, float s) {
    vec3 o = im[3].xyz;
    return length(cameraPosition - vec3(o.x, clamp(cameraPosition.y, o.y, o.y + uMb[k].w * s), o.z));
  }
  float mastNear(float d, int k) { float n = uNear[k]; return n < 1.0 ? 0.0 : 1.0 - smoothstep(0.9 * n, n, d); }
  float mastMid(float d) { return 1.0 - smoothstep(0.9 * uEnds.x, uEnds.x, d); }
`;
/** paint and age, the same on every level: aviation bands (seven, red first), or one colour, on the mast's own steel; rust
 *  in patches that grow with age, from a noise fixed to the mast */
const LOOK = /* glsl */ `
  float mastH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float mastN(vec3 p) {
    vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(mastH(i), mastH(i + vec3(1, 0, 0)), f.x), mix(mastH(i + vec3(0, 1, 0)), mastH(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(mastH(i + vec3(0, 0, 1)), mastH(i + vec3(1, 0, 1)), f.x), mix(mastH(i + vec3(0, 1, 1)), mastH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  vec3 mastPaint(vec3 c, float steel, float mode, vec3 own, float y, float top) {
    if (mode < 0.5) return c;
    vec3 p = mode > 1.5 ? own : mod(floor(clamp(y / top, 0.0, 0.999) * 7.0), 2.0) < 0.5 ? vec3(0.46, 0.035, 0.018) : vec3(0.72, 0.72, 0.70);
    return mix(c, p, steel);
  }
  const vec3 MAST_RUST = vec3(0.16, 0.062, 0.026);
`;

/** the varyings the two solid-surfaced programs share; three lights both */
const NIGHT = /* glsl */ `#include <emissivemap_fragment>
  if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`;

const SOLID_BEGIN = /* glsl */ `
        vec3 transformed = position;
        {
          int mk = int(aO2.y + 0.5), mm = int(mastBytes(aW.y).x);
          float u0 = length(instanceMatrix[0].xyz), s = u0 / uMa[mk].x;
          vPW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          vOP = position * uMa[mk].x; vON = objectNormal; vUvM = mastBytes(aW.x) / 255.0;
          vec3 vv = cameraPosition - vPW;
          vOV = vec3(dot(vv, instanceMatrix[0].xyz), dot(vv, instanceMatrix[1].xyz), dot(vv, instanceMatrix[2].xyz)) / (u0 * s);
          vTurn = vec3(instanceMatrix[0].x / u0, instanceMatrix[0].z / u0, s);
          vMC = uMatC[mm]; vMR = vec4(uMatR[mm], (mfl & 1) != 0 ? 1.0 : 0.0, uMa[mk].y);
          vOwn = vec4(mastRgb(aO1.y), aO1.x);
          float d = mastDist(instanceMatrix, mk, s), n = mastNear(d, mk);
          // (the near mesh shows its share n, the middle one what is left of its own)
          bool near = aO2.z > 0.5;
          vLv = vec4(near ? 1.0 - n : n, near ? 1.0 : mastMid(d), aO1.z, aO1.w);
          if (mastOff(mfl) || (near ? n <= 0.0 : n >= 1.0 || vLv.y <= 0.0)) transformed = vec3(0.0);
          if (near) vLv.x = -1.0 - vLv.x;
        }`;
export function solidMaterial(shared: SharedUniforms, u: object, det: THREE.Texture, nrm: THREE.Texture, form?: MastForm): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide });
  const own = { uDet: { value: det }, uNrmA: { value: nrm } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own, { uNight: shared.uNight, uFade: fadeUniform }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${form?.pars ?? VERT}
        attribute vec3 aW;
        uniform vec4 uMatC[${form?.mats ?? NMAT}]; uniform vec2 uMatR[${form?.mats ?? NMAT}];
        varying vec3 vOP; varying vec3 vON; varying vec3 vOV; varying vec3 vPW; varying vec2 vUvM;
        flat varying vec4 vMC; flat varying vec4 vMR; flat varying vec4 vOwn; flat varying vec4 vLv; flat varying vec3 vTurn;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        int mfl = int(mastBytes(aW.y).y);
        vec2 mo = mastSigned(mastBytes(aW.z)) / 127.0;
        vec3 objectNormal = vec3(mo, 1.0 - abs(mo.x) - abs(mo.y));
        if (objectNormal.z < 0.0) objectNormal.xy = (1.0 - abs(objectNormal.yx)) * vec2(objectNormal.x < 0.0 ? -1.0 : 1.0, objectNormal.y < 0.0 ? -1.0 : 1.0);
        objectNormal = normalize(objectNormal);`)
      .replace('#include <begin_vertex>', form?.begin ?? SOLID_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uDet, uNrmA;
        uniform float uNight, uRelief;
        varying vec3 vOP; varying vec3 vON; varying vec3 vOV; varying vec3 vPW; varying vec2 vUvM;
        flat varying vec4 vMC; flat varying vec4 vMR; flat varying vec4 vOwn; flat varying vec4 vLv; flat varying vec3 vTurn;
        ${STREETLIGHT_GLSL}
        ${FADE_GLSL}
        ${ANTI_TILE_GLSL}
        ${LOOK}`)
      .replace('#include <clipping_planes_fragment>', form?.whole ? '#include <clipping_planes_fragment>' : /* glsl */ `#include <clipping_planes_fragment>
        {
          // (two levels share the pixels between them by one noise: each draws what the other leaves)
          float ign = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
          if (vLv.x < -0.5 ? ign < -vLv.x - 1.0 : ign >= 1.0 - vLv.x) discard;
          if (fract(ign * 7.13) >= vLv.y) discard;
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 mON = normalize(vON), mDx = dFdx(vOP), mDy = dFdy(vOP);
        vec2 mUx = dFdx(vUvM), mUy = dFdy(vUvM);
        float mD = length(vViewPosition);
        vec3 mC = mastPaint(vMC.rgb, vMR.z, vOwn.w, vOwn.rgb, vOP.y, vMR.w);
        bool mPainted = vOwn.w > 0.5 && vMR.z > 0.5;
        float mMetal = mPainted ? 0.0 : vMC.w, mRough = mPainted ? 0.5 : vMR.x, mLay = mPainted ? 0.0 : vMR.y;
        vec3 mBump = vec3(0.0); float mGrain = 0.0;
        // (a cabinet's door and louvres: its face's own uv, the relief marched through within uRelief)
        if (mLay > 4.5) {
          vec3 R = cross(vec3(0.0, 1.0, 0.0), mON); R = dot(R, R) > 0.01 ? normalize(R) : vec3(1.0, 0.0, 0.0);
          float W = (abs(dot(mDx, R)) + abs(dot(mDy, R))) / max(abs(mUx.x) + abs(mUy.x), 1e-6), H = (abs(mDx.y) + abs(mDy.y)) / max(abs(mUx.y) + abs(mUy.y), 1e-6);
          W = clamp(W, 0.2, 5.0); H = clamp(H, 0.2, 5.0);
          vec2 uv = vUvM;
          float k = uRelief > 0.0 ? 1.0 - smoothstep(0.6 * uRelief, uRelief, mD) : 0.0;
          if (k > 0.0) {
            vec3 V = normalize(vOV) * (dot(vOV, mON) < 0.0 ? -1.0 : 1.0);
            float vn = max(dot(V, mON), 0.18);
            // (3 cm deep; down the picture is down the cabinet)
            vec2 stp = vec2(-dot(V, R) / W, V.y / H) / vn * (0.03 * k / 12.0);
            float z = 0.0, h0 = 0.0, h1 = 0.0;
            for (int i = 0; i < 12; i++) {
              h1 = 1.0 - textureGrad(uNrmA, vec3(uv, mLay), mUx, mUy).a;
              if (h1 <= z) break;
              h0 = h1; uv += stp; z += 1.0 / 12.0;
            }
            // (back to where the ray met it, between the last two steps)
            float a = z - h1, b = h0 - (z - 1.0 / 12.0);
            if (z > 0.0) uv -= stp * clamp(a / max(a + b, 1e-4), 0.0, 1.0);
          }
          uv = clamp(uv, 0.002, 0.998);
          mC *= 2.0 * textureGrad(uDet, vec3(uv, mLay - 5.0), mUx, mUy).rgb;
          vec4 n = textureGrad(uNrmA, vec3(uv, mLay), mUx, mUy);
          mBump = (R * (n.x * 2.0 - 1.0) + vec3(0.0, n.y * 2.0 - 1.0, 0.0)); mRough = n.z;
        } else {
          float k = fadeK(uFade[FADE_MAST], mD, vLv.w);
          if (k > 0.0) {
            vec3 a3 = abs(mON), U, V;
            if (a3.y > a3.x && a3.y > a3.z) { U = vec3(1.0, 0.0, 0.0); V = vec3(0.0, 0.0, 1.0); }
            else if (a3.x > a3.z) { U = vec3(0.0, 0.0, 1.0); V = vec3(0.0, 1.0, 0.0); }
            else { U = vec3(1.0, 0.0, 0.0); V = vec3(0.0, 1.0, 0.0); }
            float tile = mLay < 0.5 ? 1.1 : mLay < 1.5 ? 0.9 : mLay < 2.5 ? 0.5 : mLay < 3.5 ? 1.8 : 0.6;
            float mean = mLay < 0.5 ? 0.38 : mLay < 1.5 ? 0.31 : mLay < 2.5 ? 0.34 : mLay < 3.5 ? 0.68 : 0.48;
            vec2 p = vec2(dot(vOP, U), dot(vOP, V)) / tile, dx = vec2(dot(mDx, U), dot(mDx, V)) / tile, dy = vec2(dot(mDy, U), dot(mDy, V)) / tile;
            p += vLv.w * 17.0;
            AtHex hx = atHex(p / ${AT_CELL.toFixed(3)});
            AtS as = atAt(hx, p, vec2(0.0), true);
            // (one map holds all of a scan here: slope, roughness, and its brightness about 0.5, so a cell is one fetch)
            vec3 w = as.w * step(vec3(AT_MIN), as.w); w /= w.x + w.y + w.z;
            float kc = inversesqrt(dot(w, w));
            // (each scan's own lean, measured over it, taken out: turned with its cell it lit every cell differently, a honeycomb)
            vec4 ln = vec4(mLay < 0.5 ? vec2(0.0042, 0.0044) : mLay < 1.5 ? vec2(0.0004, 0.0068) : mLay < 2.5 ? vec2(0.0072, 0.0044) : mLay < 3.5 ? vec2(-0.0003, 0.0038) : vec2(-0.0002, 0.0039), 0.0, 0.0);
            vec4 n = vec4(0.0);
            if (w.x > 0.0) n += w.x * atN(AT_G(uNrmA, as.q1, as.r1, mLay, dx, dy) - ln, as.r1);
            if (w.y > 0.0) n += w.y * atN(AT_G(uNrmA, as.q2, as.r2, mLay, dx, dy) - ln, as.r2);
            if (w.z > 0.0) n += w.z * atN(AT_G(uNrmA, as.q3, as.r3, mLay, dx, dy) - ln, as.r3);
            // (render, a scan and a quarter: a plain wall shows each cell's own brightness as a honeycomb, so its scan
            // gives the bumps only; its colour is dust and rain's streaks from a noise that never repeats)
            if (abs(fract(mLay) - 0.25) < 0.1) { mC *= 0.8 + 0.26 * mastN(vOP * 0.45 + 7.0) + 0.14 * mastN(vOP * vec3(2.6, 0.35, 2.6)); n.z = mean; }
            else { mGrain = (n.w - 0.5) * kc * k; mC *= max(1.0 + 2.0 * mGrain, 0.0); }
            mBump = (U * n.x + V * n.y) * (kc * k);
            mRough = clamp(mRough + (n.z - mean) * 0.7 * k, 0.1, 1.0);
          }
        }
        // rust: on steel and painted steel, in patches, streaked down, broken up by the scan's own grain, more with age
        if (mLay < 1.5) {
          float z = 0.175 + 0.65 * mastN(vOP * vec3(2.1, 0.7, 2.1) + vLv.w * 91.0) + 0.8 * mGrain;
          float r = smoothstep(0.98 - 0.62 * vLv.z, 1.12 - 0.5 * vLv.z, z);
          mC = mix(mC * (1.0 - 0.22 * vLv.z), MAST_RUST * (0.7 + 0.8 * z), r); mMetal *= 1.0 - r; mRough = mix(mRough, 0.9, r);
        }
        diffuseColor.rgb *= mC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        if (dot(mBump, mBump) > 0.0) {
          // (the mast's frame to the world's by its turn, then the view's)
          vec3 b = vec3(vTurn.x * mBump.x - vTurn.y * mBump.z, mBump.y, vTurn.y * mBump.x + vTurn.x * mBump.z);
          normal = normalize(normal + faceDirection * (viewMatrix * vec4(b, 0.0)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', NIGHT);
  };
  m.customProgramCacheKey = () => form?.key ?? 'masts-solid';
  return m;
}

/** a strip's record in the shader: its corner, half width (m), direction, side, material and flags */
const STRIP = /* glsl */ `
  attribute vec4 aS;
  void mastStrip(out float r, out vec3 ax, out float side, out int mat, out int fl) {
    vec2 a = mastSigned(mastBytes(aS.y)), b = mastSigned(mastBytes(aS.z)), c = mastBytes(aS.w);
    r = aS.x * 1e-4; ax = normalize(vec3(a, b.x)); side = b.y; mat = int(c.x); fl = int(c.y);
  }
`;

const THIN_BEGIN = /* glsl */ `
        vec3 transformed = position;
        {
          int mk = int(aO2.y + 0.5), mm, mfl; float r, sd; vec3 ax;
          mastStrip(r, ax, sd, mm, mfl);
          float u0 = length(instanceMatrix[0].xyz), s = u0 / uMa[mk].x;
          r *= s;
          vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
          vec3 A = normalize((instanceMatrix * vec4(ax, 0.0)).xyz), to = cameraPosition - wp;
          float D = length(to), px = uEnds.z * D;
          vec3 S = cross(A, to / D); float sl = length(S); S = sl > 1e-3 ? S / sl : normalize(cross(A, vec3(0.3, 0.9, 0.1)));
          vec3 F = normalize(cross(S, A)); if (dot(F, to) < 0.0) F = -F;
          float hw = r + 0.5 * px;
          vSt = vec3(sd * hw, r, px);
          wp += S * sd * hw + F * r;
          mat3 im = mat3(instanceMatrix);
          transformed = position + (transpose(im) * (S * sd * hw + F * r)) / (u0 * u0);
          vPW = wp; vHazeW = wp; vY = position.y * uMa[mk].x;
          vSide = (viewMatrix * vec4(S, 0.0)).xyz; vFace = (viewMatrix * vec4(F, 0.0)).xyz;
          vMC = uMatC[mm]; vMR = vec4(uMatR[mm], (mfl & 1) != 0 ? 1.0 : 0.0, uMa[mk].y);
          vOwn = vec4(mastRgb(aO1.y), aO1.x);
          float d = mastDist(instanceMatrix, mk, s), n = mastNear(d, mk);
          vLv = vec3(aO2.z > 0.5 ? n : (1.0 - n) * mastMid(d), aO1.z, aO1.w);
          if (mastOff(mfl) || vLv.x <= 0.0) transformed = vec3(0.0);
        }`;
export function thinMaterial(shared: SharedUniforms, u: object, form?: MastForm): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.forceSinglePass = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${form?.pars ?? `${VERT}\n${STRIP}`}
        uniform vec4 uMatC[${form?.mats ?? NMAT}]; uniform vec2 uMatR[${form?.mats ?? NMAT}];
        varying vec3 vPW; varying vec3 vHazeW; varying vec3 vSt; varying float vY;
        flat varying vec3 vSide; flat varying vec3 vFace; flat varying vec4 vMC; flat varying vec4 vMR; flat varying vec4 vOwn; flat varying vec3 vLv;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', form?.begin ?? THIN_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uNight;
        ${HAZE_PARS}
        varying vec3 vPW; varying vec3 vHazeW; varying vec3 vSt; varying float vY;
        flat varying vec3 vSide; flat varying vec3 vFace; flat varying vec4 vMC; flat varying vec4 vMR; flat varying vec4 vOwn; flat varying vec3 vLv;
        ${STREETLIGHT_GLSL}
        ${LOOK}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 mC = mastPaint(vMC.rgb, vMR.z, vOwn.w, vOwn.rgb, vY, vMR.w), mNrm = vFace;
        bool mPainted = vOwn.w > 0.5 && vMR.z > 0.5;
        // (how much of this pixel the rod covers, and the round of it under the pixel)
        float w = max(vSt.z, 1e-5), t = ${form ? '/* the middle of what the pixel covers of the rod: a wire under a pixel keeps one shade, no dashes */ clamp(0.5 * (min(vSt.x + 0.5 * w, vSt.y) + max(vSt.x - 0.5 * w, -vSt.y)) / max(vSt.y, 1e-5), -1.0, 1.0)' : 'clamp(vSt.x / (vSt.y + 0.5 * w), -1.0, 1.0)'};
        float mA = clamp((min(vSt.x + 0.5 * w, vSt.y) - max(vSt.x - 0.5 * w, -vSt.y)) / w, 0.0, 1.0);
        mNrm = vSide * t + vFace * sqrt(1.0 - t * t);
        mA *= vLv.x;
        if (mA < 0.004) discard;
        if (vMR.y < 1.5) mC = mix(mC * (1.0 - 0.22 * vLv.y), MAST_RUST, 0.55 * vLv.y * vLv.y);
        diffuseColor.rgb *= mC; diffuseColor.a *= mA;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mPainted ? 0.5 : vMR.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mPainted ? 0.0 : vMC.w;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mNrm);')
      .replace('#include <emissivemap_fragment>', NIGHT)
      .replace('#include <fog_fragment>', HAZE_FOG);
  };
  m.customProgramCacheKey = () => form?.key ?? 'masts-thin';
  return m;
}

function cardMaterial(shared: SharedUniforms, u: Uniforms, col: THREE.Texture, nrm: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.forceSinglePass = true;
  const own = { uCard: { value: col }, uCardN: { value: nrm } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own, { uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${VERT}
        uniform float uNight;
        varying vec3 vPW; varying vec3 vHazeW; varying vec2 vXY; varying float vY;
        flat varying vec4 vPick; flat varying vec3 vRight; flat varying vec3 vToCam; flat varying vec4 vOwn; flat varying vec2 vTop;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = vec3(0.0);
        {
          int mk = int(aO2.y + 0.5);
          float u0 = length(instanceMatrix[0].xyz), s = u0 / uMa[mk].x;
          vec3 o = instanceMatrix[3].xyz, wp = o, to = cameraPosition - o;
          vec3 F = normalize(vec3(to.x, 0.0, to.z) + vec3(1e-4, 0.0, 0.0)), R = vec3(F.z, 0.0, -F.x);
          float d = mastDist(instanceMatrix, mk, s), far = 1.0 - smoothstep(0.9 * uEnds.y, uEnds.y, d);
          vXY = position.xy; vY = 0.0; vPick = vec4(0.0);
          vOwn = vec4(mastRgb(aO1.y), aO1.x); vTop = vec2(uMa[mk].y, aO1.z);
          if (position.z < 0.5) {
            float a = (1.0 - mastMid(d)) * far;
            if (a > 0.0) {
              wp = o + (R * position.x * uMa[mk].z + vec3(0.0, position.y * uMa[mk].w, 0.0)) * s;
              // (which two of its eight sides, and how far between them)
              vec3 q = vec3(dot(F, instanceMatrix[0].xyz), 0.0, dot(F, instanceMatrix[2].xyz)) / u0;
              float az = atan(q.x, q.z) * 1.27323954 + 8.0, i = floor(az);
              vPick = vec4(mod(i, 8.0), mod(i + 1.0, 8.0), smoothstep(0.38, 0.62, az - i), float(mk) + 1.0);
              vY = position.y * uMa[mk].w;
              vXY = vec2(position.x * 0.5 + 0.5, 1.0 - position.y);
            }
            vLvA = a;
          } else if ((int(aO2.x + 0.5) & 4) != 0 && uNight > 0.0) {
            // the red lamp: a steady light over its top, never smaller than a few pixels
            vec3 l = (instanceMatrix * vec4(uMb[mk].xyz / uMa[mk].x, 1.0)).xyz + vec3(0.0, 0.2 * s, 0.0), v = cameraPosition - l;
            float D = length(v), e = max(0.42, 4.0 * uEnds.z * D);
            vec3 f = v / D, r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, r);
            wp = l + (r * position.x + up * (position.y * 2.0 - 1.0)) * e + f * min(0.4, 0.5 * D);
            vXY = vec2(position.x, position.y * 2.0 - 1.0);
            // (fainter as it shrinks under its least size, as a lamp's light does on the eye)
            vPick = vec4(0.0, 0.0, 0.0, -1.0); vLvA = far * mix(0.45, 1.0, min(1.0, 0.42 / e));
          } else vLvA = 0.0;
          vRight = R; vToCam = F; vPW = wp; vHazeW = wp;
          if (vLvA > 0.0) { vec3 q = wp - o; transformed = vec3(dot(q, instanceMatrix[0].xyz), dot(q, instanceMatrix[1].xyz), dot(q, instanceMatrix[2].xyz)) / (u0 * u0); }
        }`)
      .replace('void main() {', 'varying float vLvA;\nvoid main() {');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uCard, uCardN;
        uniform float uNight;
        ${HAZE_PARS}
        varying vec3 vPW; varying vec3 vHazeW; varying vec2 vXY; varying float vY; varying float vLvA;
        flat varying vec4 vPick; flat varying vec3 vRight; flat varying vec3 vToCam; flat varying vec4 vOwn; flat varying vec2 vTop;
        ${STREETLIGHT_GLSL}
        ${LOOK}`)
      .replace('#include <map_fragment>', /* glsl */ `
        bool mLamp = vPick.w < 0.0;
        vec2 gx = dFdx(vXY) * vec2(0.125, 1.0), gy = dFdy(vXY) * vec2(0.125, 1.0);
        vec4 mT = vec4(0.0), mN = vec4(0.5, 0.5, 0.0, 0.0);
        if (mLamp) {
          float r = length(vXY);
          mT = vec4(0.0, 0.0, 0.0, max(0.0, 1.0 - r) * (0.18 + 1.6 * exp(-14.0 * r * r)));
        } else {
          float L = vPick.w - 1.0;
          vec2 a = vec2((vPick.x + vXY.x) * 0.125, vXY.y), b = vec2((vPick.y + vXY.x) * 0.125, vXY.y);
          if (vPick.z < 1.0) { mT += (1.0 - vPick.z) * textureGrad(uCard, vec3(a, L), gx, gy); }
          if (vPick.z > 0.0) { mT += vPick.z * textureGrad(uCard, vec3(b, L), gx, gy); }
          mN = textureGrad(uCardN, vec3(vPick.z < 0.5 ? a : b, L), gx, gy);
          mT.rgb = mastPaint(mT.rgb, mN.z, vOwn.w, vOwn.rgb, vY, vTop.x);
          mT.rgb = mix(mT.rgb * (1.0 - 0.22 * vTop.y), MAST_RUST, 0.55 * vTop.y * vTop.y * mN.z);
        }
        mT.a = min(1.0, mT.a) * vLvA;
        if (mT.a < 0.004) discard;
        diffuseColor.rgb *= mT.rgb; diffuseColor.a *= mT.a;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        { vec2 q = mN.xy * 2.0 - 1.0; normal = normalize((viewMatrix * vec4(vRight * q.x + vec3(0.0, q.y, 0.0) + vToCam * sqrt(max(0.02, 1.0 - dot(q, q))), 0.0)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (mLamp) totalEmissiveRadiance += uNight * vec3(14.0, 0.5, 0.16);
        else if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      .replace('#include <fog_fragment>', HAZE_FOG);
  };
  m.customProgramCacheKey = () => 'masts-card';
  return m;
}

/** the shadow pass: the solid middle mesh as it is; the ribbons turned to the sun, a texel of the map kept as often as the
 *  rod covers it there (a faint lattice of shadow, not a solid one) */
function depthMaterial(u: Uniforms, thin: boolean): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}\n${thin ? `${STRIP}\nvarying float vCov;` : 'attribute vec3 aW;'}`)
      .replace('#include <begin_vertex>', thin ? /* glsl */ `
        vec3 transformed = position;
        {
          int mk = int(aO2.y + 0.5), mm, mfl; float r, sd; vec3 ax;
          mastStrip(r, ax, sd, mm, mfl);
          float u0 = length(instanceMatrix[0].xyz);
          r *= u0 / uMa[mk].x;
          vec3 A = normalize((instanceMatrix * vec4(ax, 0.0)).xyz), F = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 S = cross(A, F); float sl = length(S); S = sl > 1e-3 ? S / sl : vec3(0.0);
          float tx = 2.0 / (projectionMatrix[0][0] * uEnds.w), hw = max(r, 0.5 * tx);
          vCov = r / hw;
          transformed = position + (transpose(mat3(instanceMatrix)) * (S * sd * hw)) / (u0 * u0);
          if (mastOff(mfl)) transformed = vec3(0.0);
        }` : `vec3 transformed = mastOff(int(mastBytes(aW.y).y)) ? vec3(0.0) : position;`);
    if (thin) sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCov;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= vCov) discard;`);
  };
  m.customProgramCacheKey = () => (thin ? 'masts-thin-depth' : 'masts-solid-depth');
  return m;
}

/** masts.bin (tools/masts/mastmesh write): the file's own bytes as views, nothing decoded on the page */
function parse(buf: ArrayBuffer): { masts: Meta[]; mats: number[][]; mid: THREE.BufferGeometry[]; thin: [THREE.BufferGeometry, THREE.BufferGeometry][] } {
  const n = new DataView(buf).getUint32(4, true);
  const js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as { masts: Meta[]; mats: number[][] };
  let o = 8 + n;
  const ribbon = new THREE.BufferAttribute(quads(Math.max(...js.masts.flatMap((m) => m.ns))), 1);
  const mid: THREE.BufferGeometry[] = [], thin: [THREE.BufferGeometry, THREE.BufferGeometry][] = [];
  for (const m of js.masts) {
    mid.push(solidGeometry(buf, o, m.nv[1], m.ni[1]));
    o += m.nv[1] * 12 + m.ni[1] * 2; o += (4 - (o % 4)) % 4;
    thin.push(m.ns.map((c) => {
      const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(new Int16Array(buf, o, c * 32), 8);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
      g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 4, 3));
      g.setIndex(ribbon);
      g.setDrawRange(0, c * 6);
      o += c * 64;
      return g;
    }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
  }
  return { ...js, mid, thin };
}
export function solidGeometry(buf: ArrayBuffer, o: number, nv: number, ni: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(new Int16Array(buf, o, nv * 6), 6);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('aW', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o + nv * 12, ni), 1));
  return g;
}

/** the lists: near solid, near thin, middle solid, middle thin of each kind, then the cards */
const SOLID_N = 0, THIN_N = 1, SOLID_M = 2, THIN_M = 3, CARDS = 4 * NM;

export class TelecomMasts {
  readonly group = new THREE.Group();
  /** masts in the buffers now: near, middle (the near ones among them), all */
  readonly shown = [0, 0, 0];
  metas: Meta[] = [];
  /** the placed masts' solid pieces (wasm/accra-masts solids, 14 floats each), and their version */
  private solidRecs = new Float32Array(0);
  version = 0;
  lights: LocalLights | null = null;
  private kept: Kept | null = null;
  private mem: WebAssembly.Memory | null = null;
  private recs: Float32Array | null = null;
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(CARDS + 1).fill(null);
  private readonly geoms: (THREE.BufferGeometry | null)[] = new Array(CARDS + 1).fill(null);
  /** the near meshes asked for */
  private readonly asked = new Uint8Array(NM);
  private mats: THREE.Material[] = [];
  private depths: THREE.MeshDepthMaterial[] = [];
  private readonly view = new Float32Array(33);
  private readonly size = new THREE.Vector2();
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity; private lastZ = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  private pads: THREE.Mesh | null = null;
  private padMat: THREE.Material | null = null;
  private readonly u: Uniforms;

  /** `near`: Quality.masts (m); `relief`: Quality.mastRelief (m); `shadowRes`: Quality.shadowRes; `grass`: whether grass keeps
   *  clear of the compounds (Quality.grassBlades) */
  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: number, relief: number, shadowRes: number, private readonly grass: boolean) {
    this.group.name = 'masts';
    scene.add(this.group);
    const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());
    this.u = {
      uMa: { value: v4(NM) }, uMb: { value: v4(NM) }, uNear: { value: new Array(NM).fill(0) }, uMatC: { value: v4(NMAT) }, uMatR: { value: Array.from({ length: NMAT }, () => new THREE.Vector2()) },
      uEnds: { value: new THREE.Vector4(near * MID, near * FAR, 0.001, Math.max(256, shadowRes)) }, uRelief: { value: relief },
    };
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const [out, buf, det, card] = await Promise.all([
      init(), fetch(`${TEX_ROOT}masts.bin`).then((r) => { if (!r.ok) throw new Error(`masts.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      loadKtx2(renderer, [`${TEX_ROOT}mast_detail.ktx2`, `${TEX_ROOT}mast_normal.ktx2`], { color: [false, false], aniso: 4, repeat: true }),
      loadKtx2(renderer, [`${TEX_ROOT}mastcard.ktx2`, `${TEX_ROOT}mastcard_n.ktx2`], { color: [true, false], aniso: 2 }),
    ]);
    this.mem = out.memory;
    const { masts, mats, mid, thin } = parse(buf);
    this.metas = masts;
    const arch = new Float32Array(NM * ARCH);
    masts.forEach((m, k) => {
      arch.set([m.q, m.h, m.r, m.foot, m.yard, m.guy, ...m.lamp], k * ARCH);
      this.u.uMa.value[k].set(m.q, m.steel, m.cr, m.ch);
      this.u.uMb.value[k].set(...m.lamp, m.h);
      this.geoms[k * 4 + THIN_N] = thin[k][0];
      this.geoms[k * 4 + SOLID_M] = mid[k];
      this.geoms[k * 4 + THIN_M] = thin[k][1];
    });
    mats.forEach((c, k) => { this.u.uMatC.value[k].set(c[0], c[1], c[2], c[3]); this.u.uMatR.value[k].set(c[4], c[5]); });
    // (the card and the lamp: two quads of x -1..1, y 0..1, z which)
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1]), 3));
    q.setIndex(new THREE.BufferAttribute(quads(2), 1));
    this.geoms[CARDS] = q;
    const solid = solidMaterial(this.shared, this.u, det.textures[0], det.textures[1]), ribbons = thinMaterial(this.shared, this.u);
    this.mats = [solid, ribbons, cardMaterial(this.shared, this.u, card.textures[0], card.textures[1])];
    this.depths = [depthMaterial(this.u, false), depthMaterial(this.u, true)];
    this.kept = new Kept(arch);
    memory.add('masts', det.gpuBytes + card.gpuBytes + buf.byteLength);
    // (one of each program, its shadow's too, while the city loads)
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const warm = [SOLID_M, THIN_M, CARDS].map((l) => { const w = this.make(l, 1); w.setMatrixAt(0, zero); w.count = 1; w.visible = true; return w; });
    this.warmed = warmPrograms(this.group, warm, true);
    if (this.recs) this.apply(this.recs);
  }

  private make(l: number, cap: number): THREE.InstancedMesh {
    const src = this.geoms[l]!, what = l === CARDS ? 2 : (l % 4) % 2;
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.drawRange = src.drawRange;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 32767);
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * INST), INST).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aO1', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    g.setAttribute('aO2', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.userData.inst = ib;
    const m = new THREE.InstancedMesh(g, this.mats[what], cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (by their names the lighting lets the middle level cast, with the street's props, and nothing else of them)
    const casts = l !== CARDS && l % 4 >= SOLID_M;
    m.name = casts ? 'props' : 'detail_masts';
    m.castShadow = casts;
    if (casts) m.customDepthMaterial = this.depths[what];
    return m;
  }
  private mesh(l: number, n: number): THREE.InstancedMesh {
    const old = this.meshes[l];
    if (old && n <= old.instanceMatrix.count) return old;
    if (old) { this.group.remove(old); old.dispose(); memory.remove('masts', old.instanceMatrix.count * 96); }
    const cap = Math.max(4, Math.ceil(n * 1.5)), m = this.make(l, cap);
    memory.add('masts', cap * 96);
    this.meshes[l] = m;
    this.group.add(m);
    return m;
  }

  /** every placed mast (MAST_REC floats each), all of them each time */
  set(recs: Float32Array): void {
    this.recs = recs;
    if (this.kept) this.apply(recs);
  }
  private apply(recs: Float32Array): void {
    const k = this.kept!;
    k.set(recs);
    this.solidRecs = new Float32Array(k.solids());
    this.version++;
    const l = k.lights();
    this.lights?.set('masts', l.length ? l : null);
    this.dirty = true;
    this.setPads(k.pads());
  }
  /** The compounds' slabs for the grass (src/render/grass.ts LIE, by the name: both its fields): nothing is seen of the mesh, and once the
   *  grass has it, it is not drawn again. */
  private setPads(pos: Float32Array): void {
    if (this.pads) { this.pads.parent?.remove(this.pads); this.pads.geometry.dispose(); this.pads = null; }
    if (!this.grass || !pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(quads(pos.length / 12), 1));
    const m = this.pads = new THREE.Mesh(g, (this.padMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })));
    m.name = 'surfpatch_mast_pads';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    const own = () => { if (taken) m.layers.mask = 0; };
    let taken = false;
    m.onBeforeRender = () => { taken = m.onAfterRender !== own; };
    m.onAfterRender = own;
    this.scene.add(m);
  }
  /** a copy for the game worker (it is sent away) */
  solid(): Float32Array { return this.solidRecs.slice(); }

  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** a kind's near mesh, asked for when the camera first comes near one; until it is in, the middle one stands */
  private fetchNear(k: number): void {
    this.asked[k] = 1;
    const m = this.metas[k];
    fetch(`${TEX_ROOT}mastnear_${m.name}.bin`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }).then((b) => {
      this.geoms[k * 4 + SOLID_N] = solidGeometry(b, 0, m.nv[0], m.ni[0]);
      memory.add('masts', b.byteLength);
      this.u.uNear.value[k] = this.near;
      this.dirty = true;
    }).catch((e) => console.warn(`mast ${m.name}`, e));
  }

  /** once a frame: the camera; a refresh only when due */
  update(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    if (this.warmed?.()) this.warmed = null;
    const kept = this.kept, p = camera.position;
    if (!kept || !this.mem) return;
    renderer.getDrawingBufferSize(this.size);
    this.u.uEnds.value.z = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, this.size.y);
    if (!this.dirty && Math.abs(p.x - this.lastX) < REFRESH && Math.abs(p.z - this.lastZ) < REFRESH && Math.abs(p.y - this.lastY) < REFRESH
      && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = p.x; this.lastY = p.y; this.lastZ = p.z;
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    kept.select(this.view, p.x, p.y, p.z, this.near, this.near * MID, this.near * FAR);
    this.shown[0] = this.shown[1] = 0;
    for (let k = 0; k < NM; k++) {
      const a = kept.count(k), b = kept.count(NM + k);
      this.shown[0] += a; this.shown[1] += b;
      if (a && !this.asked[k]) this.fetchNear(k);
      const ready = this.geoms[k * 4 + SOLID_N] !== null;
      this.fill(k * 4 + SOLID_N, k, ready ? a : 0, 1);
      this.fill(k * 4 + THIN_N, k, ready ? a : 0, 1);
      this.fill(k * 4 + SOLID_M, NM + k, b, 0);
      this.fill(k * 4 + THIN_M, NM + k, b, 0);
    }
    this.shown[2] = kept.count(2 * NM);
    this.fill(CARDS, 2 * NM, this.shown[2], 0);
  }
  /** a list of the crate's into a mesh's instance buffers; `level` 1 marks the near level for the shader */
  private fill(l: number, list: number, n: number, level: number): void {
    if (!n && !this.meshes[l]) return;
    const m = n ? this.mesh(l, n) : this.meshes[l]!, kept = this.kept!, buf = this.mem!.buffer;
    m.count = n;
    m.visible = this.visible && n > 0;
    if (!n) return;
    (m.instanceMatrix.array as Float32Array).set(new Float32Array(buf, kept.mats_ptr(list), n * 16));
    const ib = m.geometry.userData.inst as THREE.InstancedInterleavedBuffer, a = ib.array as Float32Array;
    a.set(new Float32Array(buf, kept.insts_ptr(list), n * INST));
    if (level) for (let i = 0; i < n; i++) a[i * INST + 6] = 1;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    ib.clearUpdateRanges(); ib.addUpdateRange(0, n * INST); ib.needsUpdate = true;
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.visible) n++; return n; }
  get total(): number { return this.kept?.total() ?? 0; }
}
