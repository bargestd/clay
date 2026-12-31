// The TV aerials on the buildings (Kobina, 14 Dec 2026: "TV antennas and satellite dishes ... cheap, instanced, high
// quality"; the session's notes: docs/worklog/aerials-session.md). The generation worker places them (wasm/accra-aerials
// place.rs, through src/gen/aerials.ts): on walls between the windows, fascia boards, parapets and posts on concrete
// roofs, never on sheets or tiles (Kobina, 15 Dec 2026). This draws them:
//
//   models   four. Kobina's three dishes (15 Dec 2026: the white 60 cm and the blue 80 cm offset dishes, the black mesh
//            dish of 2.4 m; their brands changed to the city's Asstv): public/textures/dishes.bin (tools/aerials/
//            dishes.py), near as converted, middle by his remesher (dishmid.bin, dishmid.py), far coded forms reading
//            the near pictures at a coarse mip; their pictures texture arrays (dishes_*.ktx2, dishmid_*.ktx2,
//            dishtex.py). And the UHF Yagi, made in Rust (models.rs) on the props kit's scans
//   records  each chunk's (Props.set's array, type 40) handed to the Rust `Aerials`, which makes each one's instance as
//            it arrives; `select` puts the ones in reach and in view into twelve lists (model x level) on a refresh:
//            the chunks or the view changed or the camera moved REFRESH m. Nothing a frame otherwise
//   shaders  the dishes': the head turned about its pivot by the record's turn and tilted up by its tilt (never down),
//            the post kept only on a slab and let down to it, the mesh dish's panel cut to its mesh near and dithered
//            past it; aged by each one's own age (the sun's yellowing, run-off, harmattan dust), lit by the street
//            lights at night. The Yagi's: the kit's, its mount kept, its arms reaching the wall, a bent one's elements
//            drooping, its rods turned to the camera as strips a pixel wide at least
//
// Cost (perf-gate): two programs (and their shadow-depth twins), warmed; twelve draws at most and the near and middle
// ones' shadow casters; triangles a dish near / middle / far: white 2,950 / 430 / 74, blue 7,230 / 500 / 74, mesh 8,860
// / 840 / 174 (the mesh dish's reaches twice the others'); a Yagi 200 / 150 / 32; within FAR m only. Downloads 0.9 MB of
// models and 1.3 MB of pictures after the city is ready. Quality.aerials 0: none of this (the props' plain dish on a
// few flat roofs).
import * as THREE from 'three';
import init, { Aerials as Kept, DishMesh, ModelMesh } from '../wasm/aerials/accra_aerials.js';
import { kitMaterial, kitTextures } from './kit/material';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { CopyStore } from '../core/scene/copies';

/** the models (place.rs M_*): the white dish, the mesh dish, the Yagi, the blue dish */
const MODELS = 4;
const M_YAGI = 2;
/** a model's place in dishes.bin (white, blue, mesh); -1 the Yagi */
const BIN_OF = [0, 2, -1, 1];
const LEVELS = 3;
/** the middle level to this times the near reach; the far one to FAR m, none beyond (a 60 cm dish is 2.8 px there) */
const MID = 3.5;
const FAR = 200;
/** the lists chosen again after this much travel (m) */
const REFRESH = 8;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;

/** what models.rs makes (keep in step): the Yagi's boom (y) */
const YAGI_BOOM = 1.0;

/** the shape: mounts, reach, droop, tilt, turn, lift, and a rod spread to the camera. `px`: a pixel's angle (0 in the
 *  shadow pass: the rods at their own width) */
const SHAPE_GLSL = /* glsl */ `
  attribute vec4 aRod;
  attribute vec4 aAer;
  attribute vec4 aInst;
  uniform float uAePx;
  vec2 aeTurn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
  // p, n, d (a rod's direction) in the model's frame; out: on a rod, its spread direction s and its face to the camera f
  void aeShape(inout vec3 p, inout vec3 n, out vec3 s, out vec3 f) {
    vec3 d = aRod.xyz;
    int fl = int(aAer.z + 0.5), bits = int(aInst.w);
    bool plate = (bits & 16) != 0;
    // the mount not used: collapsed (no area)
    if (((fl & 4) != 0 && plate) || ((fl & 8) != 0 && !plate)) p = vec3(0.0, -0.02, 0.0);
    if ((fl & 2) != 0) p.z += aInst.z;
    // a bent Yagi: each half element drooped about the boom by its own amount
    if ((fl & 16) != 0 && (bits & 64) != 0) {
      float sd = d.x >= 0.0 ? 1.0 : -1.0;
      float h = fract(sin(p.z * 91.7 + sd * 13.1 + fract(aInst.w) * 47.0) * 43758.5453);
      float a = -sd * (h < 0.25 ? -0.15 : 0.1 + 0.6 * h);
      p.xy = aeTurn(vec2(p.x, p.y - ${YAGI_BOOM.toFixed(2)}), a) + vec2(0.0, ${YAGI_BOOM.toFixed(2)});
      n.xy = aeTurn(n.xy, a); d.xy = aeTurn(d.xy, a);
    }
    // the head turned to the transmitters (about y: x' = x c + z s, z' = -x s + z c)
    if (aAer.y > 0.5) { p.zx = aeTurn(p.zx, aInst.y); n.zx = aeTurn(n.zx, aInst.y); d.zx = aeTurn(d.zx, aInst.y); }
    if (aAer.x > 0.5) p.y += aInst.x;
    s = vec3(0.0); f = vec3(0.0);
    if (aAer.w > 0.5) {
      // the camera in the model's frame (the instance is a turn and a lean times a uniform scale)
      mat3 m = mat3(modelMatrix) * mat3(instanceMatrix);
      vec3 o = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec3 cam = transpose(m) * (cameraPosition - o) / dot(m[0], m[0]);
      vec3 toC = cam - p;
      vec3 c = cross(d, toC);
      s = dot(c, c) > 1e-12 ? normalize(c) : vec3(1.0, 0.0, 0.0);
      f = normalize(cross(s, d));
      float side = aAer.w > 1.5 ? 1.0 : -1.0;
      p += s * side * max(aRod.w, 0.5 * uAePx * length(toC));
      n = f;
    }
  }
`;

/** the age: zinc dulled and rusting, paint yellowed and grimed, dust on top. Colour in, colour out; w: rougher by */
const AGE_GLSL = /* glsl */ `
  float aeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float aeNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(aeHash(i), aeHash(i + vec2(1, 0)), u.x), mix(aeHash(i + vec2(0, 1)), aeHash(i + vec2(1, 1)), u.x), u.y);
  }
`;

/** the Yagi's material: the kit's (its program's chunks) and the shape and the age */
function aerialMaterial(shared: SharedUniforms, px: { value: number }): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.DoubleSide);
  const kit = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    sh.uniforms.uAePx = px;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SHAPE_GLSL}
        varying vec3 vAeS; varying vec3 vAeF; varying float vAeSide; varying vec3 vAeL; varying float vAeUp; varying float vAeAge; varying float vAeRod;
        vec3 aeP;`)
      .replace('#include <defaultnormal_vertex>', `
        {
          aeP = position;
          vec3 s, f;
          aeShape(aeP, objectNormal, s, f);
          mat3 im = mat3(instanceMatrix);
          vAeRod = aAer.w > 0.5 ? 1.0 : 0.0;
          vAeSide = aAer.w > 1.5 ? 1.0 : -1.0;
          vAeS = normalize(normalMatrix * (im * (vAeRod > 0.5 ? s : vec3(1.0, 0.0, 0.0))));
          vAeF = normalize(normalMatrix * (im * (vAeRod > 0.5 ? f : vec3(0.0, 0.0, 1.0))));
          vAeL = position;
          vAeUp = normalize(im * objectNormal).y;
          vAeAge = fract(aInst.w);
        }
        #include <defaultnormal_vertex>`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = aeP; /* core: room 0.6 */`)
      .replace('vKUv = aKUv;', `vKUv = aKUv;
        {
          int fl = int(aAer.z + 0.5), bits = int(aInst.w);
          // the pipe's stuff: galvanised as made, weathered timber (a stain on the timber scan), or rusted steel
          if ((fl & 64) != 0) {
            int pk = (bits >> 2) & 3;
            if (pk == 1) { vKit = vec4(5.0, 0.6, 0.0, 0.0); vColor.rgb = vec3(0.52, 0.42, 0.31); }
            else if (pk == 2) { vKit = vec4(1.0, 0.0, 0.35, 0.0); vColor.rgb = vec3(1.0); }
          }
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAeS; varying vec3 vAeF; varying float vAeSide; varying vec3 vAeL; varying float vAeUp; varying float vAeAge; varying float vAeRod;
        ${AGE_GLSL}`)
      .replace('float roughnessFactor = clamp(kO.g, 0.04, 1.0);', `float roughnessFactor = clamp(kO.g, 0.04, 1.0);
        float aeMetal = 1.0;
        {
          float age = vAeAge, up = smoothstep(0.35, 0.9, vAeUp);
          float lay = floor(vKit.x + 0.5);
          float along = abs(vAeL.x) > abs(vAeL.z) ? vAeL.z : vAeL.x;
          float blot = aeNoise(vAeL.xy * 9.0 + vAeL.z * 5.0 + age * 31.0);
          float streak = smoothstep(0.5, 0.9, aeNoise(vec2(along * 36.0 + vAeL.x * 11.0 + age * 13.0, vAeL.y * 2.2)));
          vec3 c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          // the sun's yellowing of the white paint and plastic
          c = mix(c, c * vec3(1.0, 0.94, 0.80), age * 0.7 * smoothstep(0.35, 0.7, lum));
          // grime and run-off down the faces
          c *= 1.0 - age * (0.3 * streak * (1.0 - up) + 0.1 * blot);
          // bare steel: the zinc dulled, then rust in spots (the rust scan's colour)
          float steel = lay == 11.0 || lay == 1.0 ? 1.0 : 0.0;
          float rust = steel * smoothstep(0.78 - 0.25 * age, 0.95, aeNoise(vAeL.xy * 40.0 + vAeL.z * 23.0 + age * 7.0)) * age;
          vec3 rc = texture(uKitA, vec3(vKUv * 0.7 + vec2(0.31, 0.17), 4.0)).rgb;
          c = mix(c, rc, rust * 0.9);
          if (lay == 11.0) { c *= 1.0 - 0.25 * age; aeMetal = 1.0 - 0.55 * age; }
          // harmattan dust on what faces up
          c = mix(c, vec3(0.43, 0.35, 0.27) * (0.85 + 0.3 * blot), up * age * (0.3 + 0.3 * blot));
          diffuseColor.rgb = c;
          roughnessFactor = clamp(roughnessFactor + age * (0.25 * steel + 0.15 * up) + rust * 0.3, 0.04, 1.0);
          aeMetal *= 1.0 - rust;
        }`)
      .replace('float metalnessFactor = vKit.z * (1.0 - kPaint);', 'float metalnessFactor = vKit.z * (1.0 - kPaint) * aeMetal;')
      .replace('vec3 kN = texture(uKitN, vec3(vKUv, vKit.x)).xyz * 2.0 - 1.0;', `
          // a rod: round across its strip
          if (vAeRod > 0.5) {
            float aeS = clamp(vAeSide, -0.999, 0.999);
            normal = normalize(aeS * vAeS + sqrt(1.0 - aeS * aeS) * vAeF);
          }
          vec3 kN = texture(uKitN, vec3(vKUv, vKit.x)).xyz * 2.0 - 1.0;`);
  };
  m.customProgramCacheKey = () => 'aerials';
  return m;
}

/** the Yagi's shadow pass's material: the same shape at the rods' own width */
function depthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAePx = { value: 0 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SHAPE_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 n = vec3(0.0, 1.0, 0.0), s, f; aeShape(transformed, n, s, f); }`);
  };
  m.customProgramCacheKey = () => 'aerials-depth';
  return m;
}

/** a dish's shape: the post kept on a slab (its foot let down by the lift) and collapsed on a wall; the head tilted up
 *  about its pivot (about x: the beam, -Z, towards +Y) and turned (about y). Flags: dishes.py F_* */
const DISH_SHAPE_GLSL = /* glsl */ `
  attribute vec2 aLF;
  attribute vec3 aPiv;
  attribute vec4 aInst;
  vec2 dsTurn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
  void dsShape(inout vec3 p, inout vec3 n) {
    int fl = int(aLF.y + 0.5);
    bool post = aInst.w >= 1.0;
    if ((fl & 2) != 0) {
      if (!post) p = vec3(0.0);
      else if ((fl & 4) != 0) p.y -= aInst.x;
    }
    if ((fl & 1) != 0) {
      vec3 q = p - aPiv;
      q.yz = dsTurn(q.yz, aInst.z); n.yz = dsTurn(n.yz, aInst.z);
      q.zx = dsTurn(q.zx, aInst.y); n.zx = dsTurn(n.zx, aInst.y);
      p = q + aPiv;
    }
  }
`;

/** the dishes' age: the sun's yellowing of the white paint, run-off down the faces, harmattan dust on what faces up (on
 *  top of the wear his pictures have). p and n in the model's frame */
const DISH_AGE_GLSL = /* glsl */ `
  float dsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float dsNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(dsHash(i), dsHash(i + vec2(1, 0)), u.x), mix(dsHash(i + vec2(0, 1)), dsHash(i + vec2(1, 1)), u.x), u.y);
  }
  vec4 dsAge(vec3 c, vec3 p, vec3 n, float age, float detail) {
    float up = smoothstep(0.35, 0.9, n.y);
    float along = abs(n.z) > 0.5 ? p.x : p.z;
    float streak = detail > 0.5 ? smoothstep(0.5, 0.9, dsNoise(vec2(along * 30.0 + age * 13.0, p.y * 2.4))) : 0.35;
    float blot = detail > 0.5 ? dsNoise(p.xy * 9.0 + p.z * 5.0 + age * 31.0) : 0.5;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, c * vec3(1.0, 0.94, 0.82), age * 0.6 * smoothstep(0.4, 0.75, lum));
    c *= 1.0 - age * (0.25 * streak * (1.0 - up) + 0.08 * blot);
    c = mix(c, vec3(0.43, 0.35, 0.27) * (0.85 + 0.3 * blot), up * age * (0.22 + 0.28 * blot));
    return vec4(c, age * 0.15 * up);
  }
`;

/** the dishes' material: albedo, normals and occlusion-roughness-metal from texture arrays (a layer a part: the near
 *  level's and the far's from dishes_*.ktx2, the middle's from dishmid_*.ktx2); the far level reads its layer at a
 *  coarse mip, flat. As the AC units' (acUnits.ts acMaterial): the shading is the same standard model */
function dishMaterial(shared: SharedUniforms, alb: THREE.Texture, nrm: THREE.Texture, orm: THREE.Texture): THREE.MeshStandardMaterial {
  // (a 1 px stand-in as the normal map, so three declares its derivative frame: the array's normals are read instead)
  const dummy = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  dummy.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ normalMap: dummy, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  m.normalScale.set(1, -1);
  const u = { uAlb: { value: alb }, uNrm: { value: nrm }, uOrm: { value: orm } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${DISH_SHAPE_GLSL}
        varying vec2 vDsUv; varying float vDsLay; varying float vDsFl; varying vec3 vDsL; varying vec3 vDsN; varying float vDsAge; varying vec3 vDsW;
        vec3 dsP;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        dsP = position;
        dsShape(dsP, objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = dsP; /* core: room 3.5 */
        vDsUv = uv; vDsLay = aLF.x; vDsFl = aLF.y; vDsL = dsP; vDsN = objectNormal; vDsAge = fract(aInst.w);
        vDsW = (modelMatrix * instanceMatrix * vec4(dsP, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb, uNrm, uOrm;
        uniform float uNight;
        varying vec2 vDsUv; varying float vDsLay; varying float vDsFl; varying vec3 vDsL; varying vec3 vDsN; varying float vDsAge; varying vec3 vDsW;
        ${DISH_AGE_GLSL}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        int dsFl = int(vDsFl + 0.5);
        bool dsFar = (dsFl & 16) != 0;
        vec3 dsUv = vec3(vDsUv, floor(vDsLay + 0.5));
        // the mesh dish's panel: its mesh (wires 1.2 cm apart, 0.36 of the cell) while the cells are over a pixel or
        // two, then a 4x4 ordered dither of the wires' share (59%): one picture, no shimmer
        if ((dsFl & 8) != 0) {
          vec2 g = vDsUv * (2.8 / 0.012);
          float w = max(fwidth(g.x), fwidth(g.y));
          vec2 h = abs(fract(g) - 0.5);
          if (w < 0.45) { if (max(h.x, h.y) < 0.32) discard; }
          else {
            ivec2 b = ivec2(gl_FragCoord.xy) & 3;
            int bi = (b.x & 1) * 2 + (b.y & 1) + ((b.x >> 1) & 1) * 8 + ((b.y >> 1) & 1) * 4;
            float th = (float(((bi * 7) & 15)) + 0.5) / 16.0;
            if (th > 0.59) discard;
          }
        }
        vec4 dsT = dsFar ? textureLod(uAlb, dsUv, 5.0) : texture(uAlb, dsUv);
        vec4 dsA = dsAge(dsT.rgb, vDsL, normalize(vDsN), vDsAge, dsFar ? 0.0 : 1.0);
        diffuseColor.rgb *= dsA.rgb;`)
      .replace('#include <roughnessmap_fragment>', `
        vec4 dsO = dsFar ? vec4(1.0, 0.6, 0.0, 1.0) : texture(uOrm, dsUv);
        float roughnessFactor = clamp(dsO.g + dsA.w, 0.3, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `
        // (no reflection map here: a metal reads black, so the bracket's steel is a third as metal as made)
        float metalnessFactor = dsO.b * 0.3;`)
      .replace('#include <normal_fragment_maps>', `
        if (!dsFar) {
          vec3 mapN = texture(uNrm, dsUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vDsW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'aerials-dish';
  return m;
}

/** the dishes' shadow pass's material: the same shape (the mesh dish's panel solid) */
function dishDepth(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${DISH_SHAPE_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 n = vec3(0.0, 1.0, 0.0); dsShape(transformed, n); }`);
  };
  m.customProgramCacheKey = () => 'aerials-dish-depth';
  return m;
}

/** a level of one of his dishes (`bin` model: dishes.bin's order) */
function dishGeometry(bin: Uint8Array, mid: Uint8Array, model: number, level: number): THREE.BufferGeometry {
  const dm = new DishMesh(bin, mid, model, level);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dm.positions(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(dm.normals(), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(dm.uvs(), 2));
  g.setAttribute('aLF', new THREE.BufferAttribute(dm.lf(), 2));
  g.setAttribute('aPiv', new THREE.BufferAttribute(dm.pivots(), 3));
  g.setIndex(new THREE.BufferAttribute(dm.indices(), 1));
  dm.free();
  g.computeBoundingSphere();
  return g;
}

function geometry(kind: number, level: number): THREE.BufferGeometry {
  const mm = new ModelMesh(kind, level);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(mm.positions(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(mm.normals(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(mm.colors(), 3, true));
  g.setAttribute('aKUv', new THREE.BufferAttribute(mm.kuv(), 2));
  g.setAttribute('aKit', new THREE.BufferAttribute(mm.kit(), 4));
  g.setAttribute('aRod', new THREE.BufferAttribute(mm.rod(), 4));
  g.setAttribute('aAer', new THREE.BufferAttribute(mm.aer(), 4));
  g.setIndex(new THREE.BufferAttribute(mm.indices(), 1));
  mm.free();
  g.computeBoundingSphere();
  return g;
}

export class Aerials {
  private readonly store = new CopyStore('aerials', { own: 4, step: REFRESH, up: true, chosen: true });
  readonly group = this.store.group;
  private kept: Kept | null = null;
  /** chunks that came before the module did */
  private readonly early = new Map<number, Float32Array | null>();
  private readonly px = { value: 0.001 };
  private readonly size = new THREE.Vector2();
  private phase = 'waiting for the city';

  /** `near`: Quality.aerials (m of the whole model); `kitTex`: Quality.kitTex */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: number, private readonly kitTex: number) {
    scene.add(this.group);
  }

  /** the module, the models and their textures, after the city is ready (its failure kept for `state`) */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    this.phase = 'loading';
    try { await this.loadNow(renderer); this.phase = 'ready'; } catch (e) { this.phase = `failed: ${String((e as Error)?.message ?? e)}`; throw e; }
  }

  private async loadNow(renderer: THREE.WebGLRenderer): Promise<void> {
    const bin = (f: string) => fetch(`${TEX_ROOT}${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
    const [out, , near, mid, tn, tm] = await Promise.all([init(), kitTextures(renderer, this.kitTex), bin('dishes.bin'), bin('dishmid.bin'),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}dishes_${k}.ktx2`), { color: [true, false, false], aniso: 4 }),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}dishmid_${k}.ktx2`), { color: [true, false, false], aniso: 4 })]);
    const kept = this.kept = new Kept();
    const nb = new Uint8Array(near), mb = new Uint8Array(mid);
    const kit = aerialMaterial(this.shared, this.px), kitDepth = depthMaterial();
    const dn = dishMaterial(this.shared, tn.textures[0], tn.textures[1], tn.textures[2]);
    const dm = dishMaterial(this.shared, tm.textures[0], tm.textures[1], tm.textures[2]);
    const dd = dishDepth();
    let bytes = tn.gpuBytes + tm.gpuBytes;
    for (let level = 0; level < LEVELS; level++) {
      for (let model = 0; model < MODELS; model++) {
        const yagi = model === M_YAGI, g = yagi ? geometry(model, level) : dishGeometry(nb, mb, BIN_OF[model], level);
        // (near and middle: small shadow casters with the props; far: none)
        this.store.mesh({ geometry: g, material: yagi ? kit : level === 1 ? dm : dn, depth: yagi ? kitDepth : dd, name: level < 2 ? 'props' : 'detail_aerials', casts: level < 2, own: { aInst: [0, 4] } });
        for (const a of Object.values(g.attributes)) bytes += (a.array as ArrayLike<number> & { byteLength: number }).byteLength;
        bytes += (g.getIndex()?.array.byteLength ?? 0);
      }
    }
    memory.add('aerials', bytes);
    for (const [k, p] of this.early) this.kept.set(k, p ?? new Float32Array(0));
    this.early.clear();
    this.store.chooseBy(kept, out.memory, (view, p) => kept.select(view, p.x, p.y, p.z, this.near, this.near * MID, FAR));
  }

  /** a chunk's building detail (Props.set's array), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    if (!this.kept) { this.early.set(chunkKey, props); return; }
    if (this.kept.set(chunkKey, props ?? new Float32Array(0))) this.store.touch();
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void { this.store.setShown(on); }

  /** once a frame: a pixel's angle, for the rods' least width: the view as it is drawn */
  update(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void {
    renderer.getDrawingBufferSize(this.size);
    this.px.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, this.size.y);
  }

  /** in the lists now: near, middle, far */
  get shown(): number[] { return this.kept ? [0, 1, 2].map((l) => this.store.counts([0, 1, 2, 3].map((m) => l * MODELS + m))) : [0, 0, 0]; }
  get draws(): number { return this.store.draws; }
  /** records held */
  get total(): number { return this.kept?.total() ?? 0; }
  /** for the tools: how far its load got, and the chunks that came before it */
  get state(): { phase: string; early: number } { return { phase: this.phase, early: this.early.size }; }
}
