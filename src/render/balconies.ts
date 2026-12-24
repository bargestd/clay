// The balconies (Quality.balconies; planned in src/gen/balconies.ts, laid out as parts in wasm/accra-gen balcony.rs,
// a chunk at a time in the building detail job). Every part is one of three archetypes stretched by its record (REC
// floats: where, which way, how long, high and deep, its taper and the rest, colour, finish, age, seed):
//
//   BOX    a box, tapered in plan (the wedges of a rounded corner), its outer face's depth varying along it (the
//          strips of a bowed slab), its bottom rising to the outer face (a bracket): slabs, edge bands, top rails,
//          plinths, posts, parapets, copings, cheek walls, hoods, planters, bars, slats, louvres
//   LATHE  a turned profile, 8 sides and 12 rings, its radius read from one of four profiles a vertex carries (bottle
//          baluster, double baluster, Tuscan column, tube): balusters, columns, glass rails' posts
//   CARD   a panel whose pattern is drawn in the fragment shader and cut out: ornamental burglar-proof panels,
//          perforated and laser-cut ones near and far; balusters, bars and slats beyond the fine range
//   (glass: the BOX in a blended material)
//
// Six meshes: coarse boxes and lathes to Quality.balconies, fine boxes and lathes (balusters, bars, slats) to
// Quality.balconyFine, faded out by a dither over its last 15% where the cards of their pattern fade in, the cards,
// the glass. Each an instanced geometry over one interleaved buffer of records, filled when the chunks change, the view
// changes (Quality.viewCull) or the camera has moved REFRESH m: balconies are chosen by their centre (one test each)
// and their parts copied as runs. Nothing a frame otherwise.
//
// No tiled texture (the CLAUDE.md rule on repetition does not arise): the colours are the plan's, the finishes and the
// weathering (algae streaks down the slabs' faces, dust on what faces up, rust at the steel's feet, the soffit's paint
// and its drip line) come from the part's own place and age.
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';
import type { BalconyParts } from '../gen/balconies';
import { BAL_P, type BalconyAnswer, type BalconyRequest } from './balconyWire';

const REC = 16;
const REFRESH = 8;
/** meshes: coarse box, fine box, coarse lathe, fine lathe, card, glass */
const M_BOX = 0, M_BOXF = 1, M_LATHE = 2, M_LATHEF = 3, M_CARD = 4, M_GLASS = 5;
const MESHES = 6;
const KIND = ['box', 'box', 'lathe', 'lathe', 'card', 'glass'] as const;
/** the lathe's sides and its rings' heights (0..1 of its height) */
const SIDES = 8;
const RINGS = [0, 0.06, 0.1, 0.2, 0.32, 0.42, 0.5, 0.62, 0.74, 0.84, 0.92, 1];
/** the four profiles' radii (times the record's radius) at those rings: bottle baluster (a square foot and cap, the belly
 *  low), double baluster (two vases back to back), Tuscan column (base, shaft tapering a little, capital), tube */
const PROFILES: number[][] = [
  [1.0, 1.0, 0.62, 0.95, 1.0, 0.82, 0.55, 0.42, 0.45, 0.62, 1.0, 1.0],
  [1.0, 1.0, 0.55, 0.88, 0.7, 0.42, 0.42, 0.7, 0.88, 0.55, 1.0, 1.0],
  [1.35, 1.25, 1.0, 1.0, 0.98, 0.96, 0.95, 0.93, 0.91, 0.9, 1.15, 1.35],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

const COMMON = /* glsl */ `
  attribute vec4 iA, iB, iC, iD;
  uniform vec2 uBand;
  varying vec3 vLoc; varying vec3 vSize; varying vec3 vCol; varying vec4 vLook; varying vec3 vWP; varying vec3 vLN; varying float vFade;
  // the part's corner in its own frame (metres: x along the wall, y up, z out) and its normal there
  void balPart(out vec3 q, out vec3 nl) {
    #if BAL_KIND == 0
      vec3 lp = position;
      float dep = iB.z * mix(iC.y, iC.z, lp.x + 0.5);
      q = vec3(lp.x * iB.x * mix(iB.w, 1.0, lp.z), mix(iC.x * lp.z, iB.y, lp.y), lp.z * dep);
      nl = normalize(normal / vec3(max(iB.x, 1e-3), max(iB.y - iC.x * 0.5, 1e-3), max(dep, 1e-3)));
      vSize = vec3(iB.x, iB.y, dep);
    #elif BAL_KIND == 1
      vec4 pr = vec4(equal(vec4(floor(iC.x + 0.5)), vec4(0.0, 1.0, 2.0, 3.0)));
      float r = dot(aProf, pr) * iB.x;
      float sq = iC.y > 0.5 ? 1.0 / max(max(abs(position.x), abs(position.z)), 0.5) : 1.0;
      q = vec3(position.x * r * sq, position.y * iB.y, position.z * r * sq);
      float sl = dot(aSlope, pr) * iB.x / max(iB.y, 1e-3);
      nl = abs(normal.y) > 0.5 ? normal : normalize(vec3(position.x, -sl, position.z));
      vSize = vec3(r * 2.0, iB.y, r * 2.0);
    #else
      q = vec3(position.x * iB.x, position.y * iB.y, 0.0);
      nl = normal;
      vSize = vec3(iB.x, iB.y, 0.0);
    #endif
  }
  vec3 balWorld(vec3 q) {
    float c = cos(iA.w), s = sin(iA.w);
    // (local east, north: along the wall (c, s), out (s, -c); three: x east, y up, z south)
    return vec3(iA.x, iA.z, -iA.y) + vec3(c, 0.0, -s) * q.x + vec3(0.0, q.y, 0.0) + vec3(s, 0.0, c) * q.z;
  }
  vec3 balTurn(vec3 n) { float c = cos(iA.w), s = sin(iA.w); return vec3(c, 0.0, -s) * n.x + vec3(0.0, n.y, 0.0) + vec3(s, 0.0, c) * n.z; }
`;
const LATHE_ATTR = /* glsl */ `attribute vec4 aProf, aSlope;`;

/** the vertex side: the part's corner from its record, its look for the fragment side */
function patchVertex(src: string, kind: number, normals: boolean): string {
  let v = src.replace('#include <common>', `#include <common>
    #define BAL_KIND ${kind}
    ${kind === 1 ? LATHE_ATTR : ''}
    ${COMMON}`);
  if (normals) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    { vec3 bq, bn; balPart(bq, bn); objectNormal = balTurn(bn); }`);
  return v.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 bq, bn; balPart(bq, bn); transformed = balWorld(bq); vLoc = bq; vLN = bn;
      vWP = transformed;
      float cr = floor(iD.x / 65536.0), cg = floor(mod(iD.x, 65536.0) / 256.0), cb = mod(iD.x, 256.0);
      vCol = pow(vec3(cr, cg, cb) / 255.0, vec3(2.2));
      vLook = vec4(iD.y, iD.z, iD.w, iC.w);
      // (the fine parts fade out over the last 15% of their range, the cards of their pattern fade in there)
      float d = distance(vec3(iA.x, iA.z, -iA.y), cameraPosition);
      float w = smoothstep(0.85 * uBand.x, uBand.x, d);
      vFade = uBand.y > 0.5 ? 1.0 - w : (BAL_KIND == 2 && iC.w > 0.5) ? w : 1.0;
      #if BAL_KIND == 2
        vLook.w = iC.x + 0.5; vLN = vec3(iC.y, 0.0, 0.0);
      #endif
    }`);
}

const FRAG_COMMON = /* glsl */ `
  varying vec3 vLoc; varying vec3 vSize; varying vec3 vCol; varying vec4 vLook; varying vec3 vWP; varying vec3 vLN; varying float vFade;
  // (a hash with no sin: Dave Hoskins' hash12; 0.15 to 0.2 ms less than the sin hash with a porch filling a fifth of
  // the view, Ultra 1080p, 12 Dec 2026)
  float bHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float bNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(bHash(i), bHash(i + vec2(1, 0)), u.x), mix(bHash(i + vec2(0, 1)), bHash(i + vec2(1, 1)), u.x), u.y);
  }
  // a dither threshold fixed to the screen
  float bDither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
  // a stroke of half-width w at distance d, by the pixel's footprint
  float bStroke(float d, float w) { float a = max(fwidth(d), 1e-4); return clamp((w - d) / a + 0.5, 0.0, 1.0); }
  // the card's pattern: its coverage at (u, v) metres (u along, v up, h its height); kind, variant
  float bCard(vec2 uv, float h, float kind, float vari) {
    float u = uv.x, v = uv.y;
    if (kind < 0.5) {
      // balusters: a bottle's silhouette every 0.18 m (variant 1: square ones)
      float x = abs(mod(u, 0.18) - 0.09), t = clamp(v / h, 0.0, 1.0);
      float r = vari > 0.5 ? 0.05 : 0.065 * (t < 0.08 || t > 0.9 ? 1.0 : mix(0.95, 0.45, smoothstep(0.25, 0.7, t)) + 0.15 * smoothstep(0.75, 0.88, t));
      return bStroke(x, r);
    }
    if (kind < 1.5) return bStroke(abs(mod(u, 0.12) - 0.06), 0.009);
    float frame = max(bStroke(v, 0.015), bStroke(h - v, 0.015));
    if (kind < 2.5) {
      // ornamental: verticals and a lattice of diamonds
      float a = bStroke(abs(fract((u + v) / 0.3) - 0.5) * 0.212, 0.007), b = bStroke(abs(fract((u - v) / 0.3) - 0.5) * 0.212, 0.007);
      return max(max(frame, bStroke(abs(mod(u, 0.15) - 0.075), 0.008)), max(a, b));
    }
    if (kind < 3.5) {
      // ornamental: scrolls (rings) between verticals, a sunburst in every other bay
      vec2 c = vec2((floor(u / 0.3) + 0.5) * 0.3, h * 0.5);
      vec2 p = uv - c;
      float ring = bStroke(abs(length(p) - min(0.12, h * 0.3)), 0.008);
      float ray = mod(floor(u / 0.3) + vari, 2.0) < 0.5 ? bStroke(abs(sin(atan(p.y, p.x) * 6.0)) * length(p), 0.008) * step(length(p), min(0.12, h * 0.3)) : 0.0;
      return max(max(frame, bStroke(abs(mod(u, 0.3)), 0.009)), max(ring, ray));
    }
    if (kind < 4.5) {
      // perforated: round holes 34 mm on 50 mm centres
      vec2 g = mod(uv, 0.05) - 0.025;
      return max(frame, 1.0 - bStroke(length(g), 0.017));
    }
    if (kind < 5.5) {
      // laser cut: a drawn motif on 160 mm squares, quatrefoils with diamonds between (variant 1: the rows offset,
      // lozenges instead of diamonds)
      float c = 0.16;
      vec2 q = uv + vec2(vari > 0.5 ? mod(floor(uv.y / c), 2.0) * c * 0.5 : 0.0, 0.0);
      vec2 p = mod(q, c) - c * 0.5;
      float r = length(p), a = atan(p.y, p.x);
      float foil = r - (0.045 + 0.018 * cos(4.0 * a));
      vec2 e = abs(mod(q + c * 0.5, c) - c * 0.5);
      float dia = (vari > 0.5 ? e.x * 1.8 + e.y : e.x + e.y) - 0.035;
      // (a hole where either is under 0: bStroke(d, 0) is 1 inside, by the pixel's footprint)
      return max(frame, 1.0 - max(bStroke(foil, 0.0), bStroke(dia, 0.0)));
    }
    // timber slats: 45 mm every 90 mm
    return bStroke(abs(mod(u, 0.09) - 0.045), 0.0225);
  }
  // the finish and the weather on the colour: returns the colour, roughness in w
  vec4 bLook(vec3 col, vec3 nw, float fin, float age, float seed, float slab) {
    float up = smoothstep(0.5, 0.9, nw.y), down = smoothstep(0.5, 0.9, -nw.y);
    // (the noise's plane: the wall's on upright faces, the ground's on level ones, else it runs in stripes there)
    vec2 ws = max(up, down) > 0.5 ? vWP.xz : vec2(vWP.x + vWP.z, vWP.y);
    float blot = bNoise(ws * 3.0 + seed * 17.0);
    float rough = 0.85;
    if (fin < 0.5) {
      // render, painted
      col *= 0.92 + 0.12 * blot;
      if (slab > 0.5 && down > 0.5) {
        // the soffit: painted lighter, the drip groove a dark line in from the edge
        col = mix(col, vec3(0.86, 0.85, 0.82), 0.45);
        float dz = vSize.z - vLoc.z;
        col *= 1.0 - 0.55 * bStroke(abs(dz - 0.04), 0.008);
      }
    } else if (fin < 1.5) {
      col *= 0.86 + 0.2 * bNoise(ws * 11.0 + seed * 7.0);
    } else if (fin < 2.5) {
      // painted steel: its feet rust
      float low = 1.0 - smoothstep(0.0, 0.3, vLoc.y);
      float rust = smoothstep(0.62, 0.85, bNoise(ws * 21.0 + seed * 3.0)) * (0.3 + 0.7 * low);
      col = mix(col, vec3(0.28, 0.13, 0.06) * (0.8 + 0.4 * blot), rust * age);
      rough = 0.55 + 0.35 * rust;
    } else if (fin < 3.5) {
      rough = 0.3;
    } else if (fin < 4.5) {
      // timber: its grain along it
      col *= 0.8 + 0.25 * bNoise(vec2(vLoc.x * 1.5, vLoc.y * 60.0 + seed * 9.0));
      rough = 0.7;
    } else if (fin < 5.5) {
      // leaves: clumps
      float c = bNoise(ws * 9.0 + seed * 5.0);
      col = mix(vec3(0.05, 0.11, 0.03), vec3(0.16, 0.27, 0.08), c) * (0.7 + 0.5 * bNoise(ws * 31.0));
      rough = 0.9;
    }
    // algae and run-off streaks down the faces, under the slabs' edges most
    float side = 1.0 - max(up, down);
    float streak = smoothstep(0.45, 0.9, bNoise(vec2(ws.x * 23.0 + seed * 13.0, ws.y * 1.5)));
    col *= 1.0 - age * side * (0.25 * streak * (slab > 0.5 ? 1.3 : 0.6) + 0.06 * blot);
    col = mix(col, col * vec3(0.78, 0.82, 0.72), age * side * streak * 0.4 * (fin < 1.5 ? 1.0 : 0.0));
    // harmattan dust on what faces up
    col = mix(col, vec3(0.45, 0.37, 0.28), up * age * (0.2 + 0.35 * blot));
    return vec4(col, rough);
  }
`;

/** the parts' material: `kind` 0 box, 1 lathe, 2 card, 3 glass (a box); `band` the fine range and whether this
 *  mesh's parts fade out over it */
function material(shared: SharedUniforms, kind: number, band: THREE.Vector2): THREE.MeshStandardMaterial {
  const glass = kind === 3;
  const m = new THREE.MeshStandardMaterial({
    roughness: glass ? 0.05 : 0.85, metalness: 0, side: kind === 2 || glass ? THREE.DoubleSide : THREE.FrontSide,
    transparent: glass, depthWrite: !glass,
  });
  const vk = glass ? 0 : kind;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBand: { value: band }, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = patchVertex(sh.vertexShader, vk, true);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        ${FRAG_COMMON}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', glass ? `
        diffuseColor.rgb = vCol * 0.35;
        float bF = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
        diffuseColor.a = mix(0.3, 0.8, bF);` : `
        ${vk === 2 ? `
        float bCov = bCard(vec2(vLoc.x + 0.5 * vSize.x, vLoc.y), vSize.y, floor(vLook.w), vLN.x);
        if (bCov * vFade < bDither() + 1e-3) discard;` : `
        if (vFade < 0.999 && vFade < bDither() + 1e-3) discard;`}
        vec4 bL = bLook(vCol, normalize(${vk === 2 ? 'vec3(0.0, 0.0, 1.0)' : 'vLN'}), vLook.x, vLook.y, vLook.z, ${vk === 0 ? 'mod(vLook.w, 2.0)' : '0.0'});
        diffuseColor.rgb = bL.rgb;`)
      .replace('#include <roughnessmap_fragment>', glass ? `float roughnessFactor = 0.05;` : `float roughnessFactor = bL.w;`)
      .replace('#include <metalnessmap_fragment>', glass ? `float metalnessFactor = 0.0;` : `float metalnessFactor = vLook.x > 2.5 && vLook.x < 3.5 ? 0.6 : 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vWP)) * 0.5;`);
  };
  m.customProgramCacheKey = () => `balconies-${kind}`;
  return m;
}

/** the shadow pass's material: the same corners, the cards' cut-outs, the fine parts' fade */
function depthMaterial(kind: number, band: THREE.Vector2): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: kind === 2 ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBand = { value: band };
    sh.vertexShader = patchVertex(sh.vertexShader, kind, false);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${FRAG_COMMON}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${kind === 2 ? `if (bCard(vec2(vLoc.x + 0.5 * vSize.x, vLoc.y), vSize.y, floor(vLook.w), vLN.x) * vFade < 0.5) discard;`
          : `if (vFade < 0.5) discard;`}`);
  };
  m.customProgramCacheKey = () => `balconies-depth-${kind}`;
  return m;
}

/** the unit box: x -0.5..0.5 along, y 0..1 up, z 0..1 out */
function boxGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  const face = (c: number[][], n: number[]) => {
    const b = pos.length / 3;
    for (const p of c) { pos.push(...p); nrm.push(...n); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const x0 = -0.5, x1 = 0.5;
  face([[x0, 0, 1], [x1, 0, 1], [x1, 1, 1], [x0, 1, 1]], [0, 0, 1]);      // out
  face([[x1, 0, 0], [x0, 0, 0], [x0, 1, 0], [x1, 1, 0]], [0, 0, -1]);     // to the wall
  face([[x1, 0, 1], [x1, 0, 0], [x1, 1, 0], [x1, 1, 1]], [1, 0, 0]);
  face([[x0, 0, 0], [x0, 0, 1], [x0, 1, 1], [x0, 1, 0]], [-1, 0, 0]);
  face([[x0, 1, 1], [x1, 1, 1], [x1, 1, 0], [x0, 1, 0]], [0, 1, 0]);
  face([[x0, 0, 0], [x1, 0, 0], [x1, 0, 1], [x0, 0, 1]], [0, -1, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/** the unit lathe: SIDES round, RINGS up, capped; each vertex its radius in the four profiles and their slopes */
function latheGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], prof: number[] = [], slope: number[] = [], idx: number[] = [];
  const R = RINGS.length;
  const rad = (k: number, r: number) => PROFILES[k][r];
  const sl = (k: number, r: number) => {
    const a = Math.max(0, r - 1), b = Math.min(R - 1, r + 1);
    return (rad(k, b) - rad(k, a)) / Math.max(RINGS[b] - RINGS[a], 1e-3);
  };
  for (let r = 0; r < R; r++) {
    for (let s = 0; s <= SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2 + Math.PI / SIDES;
      pos.push(Math.cos(a), RINGS[r], Math.sin(a)); nrm.push(Math.cos(a), 0, Math.sin(a));
      prof.push(rad(0, r), rad(1, r), rad(2, r), rad(3, r)); slope.push(sl(0, r), sl(1, r), sl(2, r), sl(3, r));
    }
  }
  for (let r = 0; r < R - 1; r++) for (let s = 0; s < SIDES; s++) {
    const a = r * (SIDES + 1) + s, b = a + SIDES + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // the caps
  for (const [r, ny] of [[0, -1], [R - 1, 1]] as const) {
    const c = pos.length / 3;
    pos.push(0, RINGS[r], 0); nrm.push(0, ny, 0); prof.push(0, 0, 0, 0); slope.push(0, 0, 0, 0);
    const b0 = pos.length / 3;
    for (let s = 0; s <= SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2 + Math.PI / SIDES;
      pos.push(Math.cos(a), RINGS[r], Math.sin(a)); nrm.push(0, ny, 0);
      prof.push(rad(0, r), rad(1, r), rad(2, r), rad(3, r)); slope.push(0, 0, 0, 0);
    }
    for (let s = 0; s < SIDES; s++) { if (ny > 0) idx.push(c, b0 + s + 1, b0 + s); else idx.push(c, b0 + s, b0 + s + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aProf', new THREE.Float32BufferAttribute(prof, 4));
  g.setAttribute('aSlope', new THREE.Float32BufferAttribute(slope, 4));
  g.setIndex(idx);
  return g;
}

function cardGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export class Balconies {
  readonly group = new THREE.Group();
  /** balconies and parts in the buffers now */
  shown = { balconies: 0, parts: 0 };
  private readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = [];
  private readonly bufs: THREE.InstancedInterleavedBuffer[] = [];
  // ---- the worker (src/workers/balcony.worker.ts, wasm/accra-gen balcony_select.rs) holds the chunks' parts and chooses
  // the lists; the page holds two buffers, each mesh's records at a fixed place in them: `drawn` is the one the meshes'
  // attributes point at, `free` goes to the worker with a request (null while it is there: one request at a time)
  private readonly worker: Worker;
  private readonly caps = new Uint32Array(MESHES);
  private drawn: Float32Array;
  private free: Float32Array | null;
  private readonly req: Extract<BalconyRequest, { type: 'select' }>;
  private reqId = 0;
  private want = true;
  private readonly asks = new Map<number, (l: Float32Array) => void>();
  /** the worker's time for its last choice (ms) */
  selectMs = 0;
  private readonly band = new THREE.Vector2();
  private readonly bandFine = new THREE.Vector2();
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity; private lastH = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null;
  private readonly bases: THREE.BufferGeometry[];

  /** `far`: Quality.balconies (m), `fine`: Quality.balconyFine (m) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, private readonly far: number, private fine: number) {
    this.group.name = 'balconies';
    scene.add(this.group);
    this.band.set(fine, 0); this.bandFine.set(fine, 1);
    this.caps.fill(256);
    this.drawn = this.buffer(); this.free = this.buffer();
    this.req = { type: 'select', id: 0, p: new Float32Array(BAL_P), caps: this.caps, f: this.free };
    this.worker = new Worker(new URL('../workers/balcony.worker.ts', import.meta.url), { type: 'module', name: 'balconies' });
    this.worker.onmessage = (e: MessageEvent) => this.onAnswer(e.data as BalconyAnswer);
    this.worker.onerror = (e) => console.error('balconies worker', e.message);
    this.worker.postMessage({ type: 'init' } satisfies BalconyRequest);
    const box = boxGeometry(), lathe = latheGeometry(), card = cardGeometry();
    this.bases = [box, box, lathe, lathe, card, box];
    const mats = [material(shared, 0, this.band), material(shared, 0, this.bandFine), material(shared, 1, this.band), material(shared, 1, this.bandFine),
      material(shared, 2, this.band), material(shared, 3, this.band)];
    const depths = [depthMaterial(0, this.band), depthMaterial(0, this.bandFine), depthMaterial(1, this.band), depthMaterial(1, this.bandFine), depthMaterial(2, this.band), null];
    for (let k = 0; k < MESHES; k++) {
      const m = new THREE.Mesh(this.geometry(k), mats[k]);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.visible = false;
      // (small shadow casters with the props, the glass none)
      m.name = k === M_GLASS ? 'detail_balconyglass' : 'props';
      m.castShadow = k !== M_GLASS;
      if (depths[k]) m.customDepthMaterial = depths[k]!;
      this.meshes.push(m);
      this.group.add(m);
    }
    // (one of each program drawn while the city loads: a record of no size)
    this.warmed = warmPrograms(this.group, this.meshes.map((m, k) => {
      const w = new THREE.Mesh(this.geometry(k, true), m.material);
      w.name = m.name; w.castShadow = m.castShadow; w.customDepthMaterial = m.customDepthMaterial;
      w.geometry.instanceCount = 1;
      return w;
    }), false);
  }

  /** a pair buffer: every mesh's region (its cap's records) one after another */
  private buffer(): Float32Array {
    let n = 0;
    for (let k = 0; k < MESHES; k++) n += this.caps[k] * REC;
    memory.add('balconies', n * 4);
    return new Float32Array(n);
  }

  /** mesh `k`'s region of a pair buffer */
  private region(f: Float32Array, k: number): Float32Array {
    let at = 0;
    for (let j = 0; j < k; j++) at += this.caps[j] * REC;
    return f.subarray(at, at + this.caps[k] * REC);
  }

  /** an instanced geometry over the archetype `k`'s base, its records the drawn buffer's region (`warm`: one record) */
  private geometry(k: number, warm = false): THREE.InstancedBufferGeometry {
    const base = this.bases[k];
    const g = new THREE.InstancedBufferGeometry();
    for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a);
    g.setIndex(base.getIndex());
    const buf = new THREE.InstancedInterleavedBuffer(warm ? new Float32Array(REC) : this.region(this.drawn, k), REC).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
    g.setAttribute('iC', new THREE.InterleavedBufferAttribute(buf, 4, 8));
    g.setAttribute('iD', new THREE.InterleavedBufferAttribute(buf, 4, 12));
    g.instanceCount = 0;
    if (!warm) this.bufs[k] = buf;
    return g;
  }

  /** a chunk's balconies (the building detail job's), or null */
  set(chunkKey: number, parts: BalconyParts | null): void {
    // (passed on to the worker as they came: the page keeps nothing of them)
    if (!parts || !parts.count) this.worker.postMessage({ type: 'remove', key: chunkKey } satisfies BalconyRequest);
    else this.worker.postMessage({ type: 'add', key: chunkKey, lists: parts.lists, index: parts.index } satisfies BalconyRequest,
      [...parts.lists.map((l) => l.buffer), parts.index.buffer]);
    this.dirty = true;
  }

  /** the balconies held within `r` of (x, y), from the worker (the look tool: tools/looks/balconies.mjs): 17 floats
   *  each, centre x, y, height, radius, distance; the first record's x, y, heading, length, depth; the lists' counts */
  near(x: number, y: number, r: number): Promise<Float32Array> {
    const id = ++this.reqId;
    return new Promise((res) => { this.asks.set(id, res); this.worker.postMessage({ type: 'near', id, x, y, r } satisfies BalconyRequest); });
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) m.visible = on && m.geometry.instanceCount > 0;
  }

  /** the fine parts' range (m) changed live (Quality.balconyFine; tools/looks/balconyprof.mjs --fine=100,60): no compile,
   *  the next update picks again */
  setFine(m: number): void {
    this.fine = m;
    this.band.set(m, 0); this.bandFine.set(m, 1);
    this.dirty = true;
  }

  /** once a frame: the camera's local position (x east, y north) and height */
  update(x: number, y: number, h: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && Math.abs(h - this.lastH) < REFRESH
      && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y; this.lastH = h;
    this.cullVersion = viewCull.version;
    this.want = true;
    this.ask();
  }

  /** a request to the worker, if one is wanted and the free buffer is here */
  private ask(): void {
    if (!this.want || !this.free) return;
    this.want = false;
    const r = this.req, p = r.p;
    p[0] = this.lastX; p[1] = this.lastY; p[2] = this.lastH; p[3] = this.far; p[4] = this.fine;
    viewCull.pack(p, 5);
    r.id = ++this.reqId; r.f = this.free; this.free = null;
    this.worker.postMessage(r, [r.f.buffer]);
  }

  /** The worker's answer: its buffer becomes the meshes' records as it is (the old one is free again), or, over a cap,
   *  the buffers grow and the choice is asked for again. */
  private onAnswer(m: BalconyAnswer): void {
    if (m.type === 'failed') { console.error('balconies worker:', m.what); return; }
    if (m.type === 'near') { this.asks.get(m.id)?.(m.list); this.asks.delete(m.id); return; }
    this.selectMs = m.ms;
    if (!m.ok) {
      // (room for half as many again as asked: both buffers and the meshes' geometries made anew)
      for (let k = 0; k < MESHES; k++) if (m.counts[k] > this.caps[k]) this.caps[k] = Math.ceil(m.counts[k] * 1.5);
      memory.remove('balconies', (this.drawn.byteLength + m.f.byteLength));
      this.drawn = this.buffer(); this.free = this.buffer();
      for (let k = 0; k < MESHES; k++) { const g = this.meshes[k].geometry; this.meshes[k].geometry = this.geometry(k); g.dispose(); this.meshes[k].geometry.instanceCount = 0; }
      this.want = true;
      this.ask();
      return;
    }
    this.free = this.drawn;
    this.drawn = m.f;
    let parts = 0;
    for (let k = 0; k < MESHES; k++) {
      const mesh = this.meshes[k], b = this.bufs[k], n = m.counts[k];
      b.array = this.region(m.f, k);
      mesh.geometry.instanceCount = n;
      mesh.visible = this.visible && n > 0;
      parts += n;
      b.clearUpdateRanges();
      if (n) { b.addUpdateRange(0, n * REC); b.needsUpdate = true; }
    }
    this.shown.balconies = m.balconies;
    this.shown.parts = parts;
    // (a change while this one was out)
    this.ask();
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m.visible) n++; return n; }
}

/** `?balc=shape:wrap,rail:glass,depth:1.4,...` as the editor's settings every building's balconies take (the look
 *  checks: tools/looks/balconies.mjs); numbers and on/off read as such */
export function balconyForceOf(s: string | null): Record<string, unknown> | null {
  if (!s) return null;
  const o: Record<string, unknown> = { on: true };
  for (const kv of s.split(',')) {
    const [k, v] = kv.split(':');
    if (!k || v === undefined) continue;
    o[k] = v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  }
  return o;
}
