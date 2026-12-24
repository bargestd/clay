// Flags (Kobina, 22 Oct 2026: "build a flag asset (pole and fabric), instance-able with changeable design on fabric. the
// fabric has to wave in close ups very well and with degrading waviness and mesh density by distance. 6 LODs. pole
// (diameter and height) can be sized as we want"). One asset, instanced wherever a flag flies: the landmarks' (Jubilee
// House, the Supreme Court, the UG gate: their positions from the Blender scripts, blender/lib/accra.py write_flags),
// the fishing canoes' (three a canoe, riding the water with it: src/render/placedAssets.ts), and those placed in the
// editor (world.json `flags`).
//
// The pole is one geometry of unit size made the instance's height and diameter in the vertex shader (a tapering shaft,
// a finial, a plinth if it stands on one): galvanised, white or timber. The fabric is a grid over (u along the fly, v
// down the hoist), placed and moved entirely in the vertex shader: it flies downwind from the top of its pole (the
// weather's wind, Weather.state), droops as the wind drops, and waves in four octaves of travelling waves, slanted across
// the hoist, growing from the hoist to the fly and quickening with the wind, with gusts; its normals come from the same
// function. Its design is a layer of one texture array (designs.ts), its fabric a fine weave close up, the sun through
// it from behind.
//
// Levels (`uFlagLod`, metres from the camera per metre of fly, Quality.flags scales them): six grids, 64 x 40 down to two
// quads, and nothing past 450 m a metre of fly. Each octave fades out before the level that cannot carry it takes over (the ripples by the first switch, the
// last wave by the fourth), so waviness and mesh density fall away together and no level pops. The poles have two.
//
// Cost (perf-gate): a draw a level in use (eight at most: six fabric, two pole), one program; every instance's level is
// chosen on the page when the camera has moved REFRESH m or the flags changed (a distance a flag: there are tens to a few
// hundred), the afloat ones' buoyancy copied when the place worker sends it. The two nearest fabrics and the near poles
// cast shadows (the nearest cascades, which are drawn every frame: a waving shadow). Designs: a texture array (Quality.flagTex
// pixels wide, 3:2, 15 layers). Nothing exists without a flag.
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../materials';
import { memory } from '../../stream/memory';
import { warmPrograms } from '../warm';
import { buoyLift, buoyOn } from '../kit/material';
import { designLayer, designTexture } from './designs';
import type { FlagPlace } from '../../data/worldEdits';
import { viewCull } from '../viewCull';

/** a flag as the renderer takes it: the frame it stands in (local metres as three.js has them: a placement's, or the
 *  canoe's it stands on), its pole's foot in that frame, the pole and the fabric; `float`: it rides a hull's buoyancy
 *  (the batch's attributes and the hull's index in them) */
export interface FlagRec {
  frame: THREE.Matrix4;
  foot: [number, number, number];
  /** the pole: height (m, the finial on top), diameter at the foot (m), finish (0 galvanised, 1 white, 2 timber), on a plinth */
  height: number; diameter: number; finish: number; plinth?: boolean;
  /** the fabric: its length along the fly and its height at the hoist (m), its design's layer, a number for its own motion */
  fly: number; hoist: number; design: number; seed: number;
  float?: { a: THREE.InstancedBufferAttribute; v: THREE.InstancedBufferAttribute; k: number };
}

/** a flag standing at local (x, y) (m east, north), its pole's foot `z` m up */
export function standing(x: number, y: number, z: number, o: Omit<FlagRec, 'frame' | 'foot'>): FlagRec {
  return { frame: new THREE.Matrix4().makeTranslation(x, z, -y), foot: [0, 0, 0], ...o };
}

/** fabric grids, nu x nv, by level */
const GRIDS: [number, number][] = [[64, 40], [36, 24], [20, 12], [10, 6], [4, 3], [2, 1]];
/** where each level gives way to the next, metres from the camera per metre of fly (the octaves fade out by these) */
const SWITCH = [8, 22, 55, 110, 220];
/** the pole in full within this many metres per metre of fly; its outline beyond */
const POLE_NEAR = 40;
/** nothing beyond this many metres per metre of fly (a flag under three pixels at 1080p: a 2.9 m flag at 1.3 km) */
const CUT = 450;
/** the camera moves this far (m) before the levels are chosen again */
const REFRESH = 4;
/** flags each level's buffers hold from the start (fabric 0..5, poles near and far): 28 floats each; they grow by half
 *  past these (counted in `grown`) */
const CAPS = [32, 48, 64, 96, 128, 160, 96, 192];
/** floats an instance: frame (16), foot + spare (4), pole (4), cloth (4) */
const RS = 28;

const VERT_PARS = /* glsl */ `
  attribute vec4 aFoot;     // the pole's foot in the instance's frame (m); w: 1 afloat
  attribute vec4 aPole;     // height, diameter at the foot, finish (0 galvanised, 1 white, 2 timber), 1 on a plinth
  attribute vec4 aCloth;    // fly, hoist (m), design layer, seed
  attribute vec4 aBuoy;     // a hull's heave, pitch, roll and when (src/gen/place/buoy.ts)
  attribute vec3 aBuoyV;
  attribute float aPart;    // pole: 0 shaft, 1 finial, 2 plinth; 3 fabric
  uniform vec4 uFlagWind;   // the way the wind blows (three.js x, z), its speed (m/s), the clock (s)
  uniform vec4 uFlagLod;    // where octaves 3, 2, 1, 0 are gone (m from the camera per m of fly)
  uniform vec3 uFlagCam;    // the view's camera (the shadow passes have their own: the waves are the viewer's)
  uniform float uBuoyOn, uBuoyLift;
  uniform vec4 uGrass;
  varying vec3 vFlag;       // u, v, layer
  varying vec4 vFlagPart;   // part, finish, fly (m), hoist (m)
  varying vec3 vPW;

  // the fabric at (u, v) in the instance's frame: hanging from 'top' along 'up', flying along 'd' (horizontal), waving
  // along 'side'; s the wind's speed, t the clock, w the octaves' weights
  vec3 flagAt(float u, float v, vec3 top, vec3 up, vec3 d, vec3 side, float W, float H, float s, float t, float seed, vec4 w) {
    float lift = smoothstep(0.4, 7.0, s);
    // the line of the fly droops along its length as the wind drops: its angle below level runs a0 at the hoist to
    // a0 + k at the fly, integrated in closed form
    float a0 = 0.05 + 0.25 * (1.0 - lift), k = 1.35 * (1.0 - lift);
    vec2 run = k < 1e-3 ? u * vec2(cos(a0), -sin(a0)) : vec2(sin(a0 + k * u) - sin(a0), cos(a0 + k * u) - cos(a0)) / k;
    vec3 p = top - up * (v * H) + W * (run.x * d + run.y * up);
    // travelling waves, slanted across the hoist, from the hoist (still) to the fly
    float env = pow(u, 1.15) * (0.35 + 0.65 * lift);
    float c = 0.55 * s + 0.6, x = u * W - c * t, y = v * H;
    float l0 = 0.95 * W, l1 = 0.5 * W, l2 = 0.26 * W, l3 = 0.11 * W;
    // (the big fold leans and sharpens: a sine and its second harmonic; it breathes with a slower one)
    float a0w = 6.2832 * x / l0 + seed + 0.9 * y;
    float s0 = (sin(a0w) + 0.32 * sin(2.0 * a0w + 0.8)) * (0.8 + 0.2 * sin(0.37 * t + seed));
    float s1 = sin(6.2832 * x / l1 + seed * 1.7 + 1.6 * y - 0.35 * t);
    float s2 = sin(6.2832 * x / l2 + seed * 2.9 + 2.6 * y);
    // (the ripples gather at the free end, where the cloth snaps)
    float s3 = sin(6.2832 * x / l3 + seed * 4.3 + 5.0 * y) * (0.4 + 0.6 * u);
    float lat = W * env * (0.13 * w.w * s0 + 0.06 * w.z * s1 + 0.024 * w.y * s2 + 0.009 * w.x * s3);
    float flap = W * env * 0.035 * w.w * sin(3.1416 * x / l0 + seed * 0.7 + 1.3);
    return p + side * lat + up * flap;
  }

  // the instance's frame position of this vertex (and its normal): the pole, sized, or the fabric, flying
  vec3 flagPosition(out vec3 nrm) {
    float H = aPole.x, D = aPole.y;
    vec3 foot = aFoot.xyz;
    if (aPart < 2.5) {
      if (aPart < 0.5) {
        float r = 0.5 * D * mix(1.0, 0.55, position.y);
        nrm = normal;
        return foot + vec3(position.x * r, position.y * (H - D), position.z * r);
      }
      if (aPart < 1.5) { nrm = normal; return foot + vec3(0.0, H - D, 0.0) + position * D; }
      nrm = normal;
      return foot + position * (aPole.w > 0.5 ? D * 8.0 : 0.0);
    }
    // the fabric: the wind into this frame (the frame's turn undone; a hull's roll is left to the buoyancy)
    vec3 wl = transpose(mat3(instanceMatrix)) * vec3(uFlagWind.x, 0.0, uFlagWind.y);
    vec3 d = normalize(vec3(wl.x, 0.0, wl.z) + vec3(1e-4, 0.0, 0.0)), up = vec3(0.0, 1.0, 0.0), side = vec3(-d.z, 0.0, d.x);
    float W = aCloth.x, Hh = aCloth.y, seed = aCloth.w;
    float t = uFlagWind.w;
    // gusts: the wind rises and falls about its speed, each flag a little apart
    float s = uFlagWind.z * (1.0 + 0.3 * sin(t * 0.31 + seed * 5.1) * sin(t * 0.73 + seed * 2.3));
    // the octaves' weights by distance (per metre of fly): each fades out before the level that cannot carry it
    vec3 topW = (instanceMatrix * vec4(foot + vec3(0.0, H, 0.0), 1.0)).xyz;
    float dist = length(topW - uFlagCam) / max(W, 0.2);
    vec4 w = vec4(1.0) - smoothstep(uFlagLod * 0.7, uFlagLod, vec4(dist));
    vec3 top = foot + vec3(0.0, H - D - 0.08, 0.0) + d * (0.3 * D);
    float e = 1.0 / 128.0;
    vec3 p = flagAt(position.x, position.y, top, up, d, side, W, Hh, s, t, seed, w);
    vec3 pu = flagAt(position.x + e, position.y, top, up, d, side, W, Hh, s, t, seed, w);
    vec3 pv = flagAt(position.x, position.y + e, top, up, d, side, W, Hh, s, t, seed, w);
    nrm = normalize(cross(pu - p, pv - p));
    return p;
  }

  // afloat: a hull's heave, pitch and roll, as the kit's floating program has them (kit/material.ts FLOAT_NORMAL)
  mat3 flagBuoy(out float heave) {
    heave = 0.0;
    if (aFoot.w < 0.5) return mat3(1.0);
    float bPh = dot(instanceMatrix[3].xz, vec2(0.131, 0.0719));
    float bPitch, bRoll;
    if (uBuoyOn > 0.5) {
      float bdt = clamp(uGrass.x - aBuoy.w, 0.0, 0.12);
      heave = aBuoy.x + aBuoyV.x * bdt; bPitch = aBuoy.y + aBuoyV.y * bdt; bRoll = aBuoy.z + aBuoyV.z * bdt;
    } else {
      heave = uBuoyLift + sin(uGrass.x * 0.83 + bPh) * 0.09; bPitch = sin(uGrass.x * 0.47 + bPh * 0.6) * 0.008; bRoll = -sin(uGrass.x * 0.61 + bPh * 1.7) * 0.035;
    }
    float bcp = cos(bPitch), bsp = sin(bPitch), bcr = cos(bRoll), bsr = sin(bRoll);
    return mat3(1.0, 0.0, 0.0, 0.0, bcr, bsr, 0.0, -bsr, bcr) * mat3(bcp, bsp, 0.0, -bsp, bcp, 0.0, 0.0, 0.0, 1.0);
  }`;

/** the shared uniforms of every flag program */
const U = { uFlagCam: { value: new THREE.Vector3() }, uFlagWind: { value: new THREE.Vector4(0, 1, 4, 0) }, uFlagLod: { value: new THREE.Vector4(8, 22, 55, 110) }, uFlagTex: { value: null as THREE.Texture | null } };

function flagMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uNight: shared.uNight, uGrass: shared.uGrass, uBuoyOn: buoyOn, uBuoyLift: buoyLift }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 flagN;
        vec3 flagP = flagPosition(flagN);
        float flagHeave;
        mat3 flagRot = flagBuoy(flagHeave);
        vec3 objectNormal = flagRot * flagN;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
        #endif`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = flagRot * flagP + vec3(0.0, flagHeave, 0.0);
        vFlag = vec3(position.xy, aCloth.z);
        vFlagPart = vec4(aPart, aPole.z, aCloth.x, aCloth.y);
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray uFlagTex;
        uniform float uNight;
        varying vec3 vFlag;
        varying vec4 vFlagPart;
        varying vec3 vPW;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        bool flagCloth = vFlagPart.x > 2.5;
        float flagRough = 0.85, flagMetal = 0.0;
        if (flagCloth) {
          diffuseColor.rgb = texture(uFlagTex, vFlag).rgb;
          // the weave close up: a fine cross of threads, gone before it can shimmer
          vec2 thr = vFlag.xy * vFlagPart.zw * 380.0;
          float fw = clamp(1.6 - 4.0 * max(fwidth(thr.x), fwidth(thr.y)), 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - 0.07 * fw * (0.5 + 0.5 * sin(thr.x) * sin(thr.y));
        } else if (vFlagPart.x > 1.5) {
          diffuseColor.rgb = vec3(0.55, 0.54, 0.51); flagRough = 0.9;                        // the plinth, concrete
        } else if (vFlagPart.x > 0.5 && vFlagPart.y < 1.5) {
          diffuseColor.rgb = vec3(0.78, 0.6, 0.22); flagRough = 0.3; flagMetal = 1.0;       // a brass finial
        } else if (vFlagPart.y < 0.5) {
          diffuseColor.rgb = vec3(0.62, 0.63, 0.64); flagRough = 0.38; flagMetal = 0.85;    // galvanised
        } else if (vFlagPart.y < 1.5) {
          diffuseColor.rgb = vec3(0.86, 0.86, 0.84); flagRough = 0.45;                      // painted white
        } else {
          diffuseColor.rgb = vec3(0.36, 0.26, 0.17); flagRough = 0.8;                       // a timber pole
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = flagRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = flagMetal;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        // the sun through the fabric when it is behind it (the cloth is thin): its own colour, lit from the far side
        #if NUM_DIR_LIGHTS > 0
          if (flagCloth) {
            vec3 Lv = directionalLights[0].direction;
            float back = max(0.0, -dot(normal, Lv)) * max(0.0, dot(normalize(-vViewPosition), -Lv) * 0.5 + 0.5);
            totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * back * 0.22;
          }
        #endif
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'flags';
  return m;
}

/** the same motion for the shadow maps */
function flagDepthMaterial(shared: SharedUniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uGrass: shared.uGrass, uBuoyOn: buoyOn, uBuoyLift: buoyLift });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 flagN;
        float flagHeave;
        mat3 flagRot = flagBuoy(flagHeave);
        vec3 transformed = flagRot * flagPosition(flagN) + vec3(0.0, flagHeave, 0.0);`);
  };
  m.customProgramCacheKey = () => 'flags-depth';
  return m;
}

/** a fabric grid: position (u, v, 0) over [0, 1], u along the fly, v down the hoist */
function clothGrid(nu: number, nv: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(i / nu, j / nv, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(3), 1));
  g.setIndex(idx);
  return g;
}

/** a pole of unit size: a shaft (0 at its foot, 1 under the finial: radius 1), a finial (in diameters), a plinth (in
 *  plinth widths); `near`: round with a ball and its truck, else a few sides */
function poleGeometry(near: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tag = (g: THREE.BufferGeometry, part: number) => {
    const n = g.getAttribute('position').count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  tag(new THREE.CylinderGeometry(1, 1, 1, near ? 14 : 5, 1, true).translate(0, 0.5, 0), 0);
  if (near) {
    tag(new THREE.CylinderGeometry(0.7, 0.7, 0.35, 12).translate(0, 0.1, 0), 1);          // the truck
    tag(new THREE.SphereGeometry(0.85, 12, 8).translate(0, 0.75, 0), 1);                  // the ball
  } else tag(new THREE.SphereGeometry(0.85, 4, 3).translate(0, 0.6, 0), 1);
  tag(new THREE.BoxGeometry(1, 0.8, 1).translate(0, -0.4, 0), 2);                        // its top at the pole's foot
  const n = parts.reduce((t, g) => t + g.getAttribute('position').count, 0);
  const out = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), part = new Float32Array(n);
  let o = 0;
  for (const g of parts) {
    const c = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nrm.set(g.getAttribute('normal').array as Float32Array, o * 3);
    part.set(g.getAttribute('aPart').array as Float32Array, o);
    o += c;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  return out;
}

interface Level { mesh: THREE.InstancedMesh; foot: Float32Array; pole: Float32Array; cloth: Float32Array; buoy: Float32Array; buoyV: Float32Array; cap: number }

export class Flags {
  readonly group = new THREE.Group();
  /** flags in all, and drawn now by level (fabric 0..5, poles near and far) */
  count = 0;
  readonly shown = [0, 0, 0, 0, 0, 0, 0, 0];
  /** levels made again bigger (each a mesh made in flight) */
  grown = 0;
  private readonly groups = new Map<string, FlagRec[]>();
  private list: FlagRec[] = [];
  /** per flag: its frame and numbers flat (RS floats), its pole top in the world, where it is drawn (level, slot) */
  private flat = new Float32Array(0);
  private tops = new Float32Array(0);
  private where = new Int32Array(0);
  /** per flag: the levels it is drawn at in this sort (fabric, pole) */
  private lv = new Int32Array(0);
  private readonly levels: Level[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private dirty = false;
  private lastX = Infinity; private lastY = Infinity; private lastZ = Infinity;
  /** the view's version the flags were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private warmed: (() => boolean) | null;
  private readonly v = new THREE.Vector3();
  private readonly need = new Int32Array(8);
  private readonly fill = new Int32Array(8);

  /** `scale`: Quality.flags (the levels' distances multiplied); `texWidth`: Quality.flagTex */
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private scale: number, texWidth: number) {
    U.uFlagTex.value = designTexture(texWidth);
    U.uFlagLod.value.set(SWITCH[0], SWITCH[1], SWITCH[2], SWITCH[3]).multiplyScalar(scale);
    this.material = flagMaterial(shared);
    this.depth = flagDepthMaterial(shared);
    const geoms = [...GRIDS.map(([nu, nv]) => clothGrid(nu, nv)), poleGeometry(true), poleGeometry(false)];
    // (room from the start for every flag a level is likely to hold: a mesh made again in flight costs its first draw)
    geoms.forEach((g, i) => this.levels.push(this.level(g, CAPS[i], i)));
    this.group.name = 'flags';
    scene.add(this.group);
    // every level drawn once while the city loads (one flag of no size each): the program, its shadow's, and every
    // grid on the GPU before the first flag comes near (src/render/warm.ts)
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, this.levels.map((l) => {
      const w = new THREE.InstancedMesh(l.mesh.geometry, this.material, 1);
      w.setMatrixAt(0, none);
      w.customDepthMaterial = this.depth;
      w.name = l.mesh.name;
      return w;
    }), true);
  }

  /** a level's mesh (its geometry, instance buffers for `cap` flags) */
  private level(g: THREE.BufferGeometry, cap: number, i: number, old?: Level): Level {
    const geom = old ? old.mesh.geometry : g;
    const inst = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const aFoot = inst(4), aPole = inst(4), aCloth = inst(4), aBuoy = inst(4), aBuoyV = inst(3);
    geom.setAttribute('aFoot', aFoot); geom.setAttribute('aPole', aPole); geom.setAttribute('aCloth', aCloth);
    geom.setAttribute('aBuoy', aBuoy); geom.setAttribute('aBuoyV', aBuoyV);
    const mesh = new THREE.InstancedMesh(geom, this.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.customDepthMaterial = this.depth;
    // the two nearest fabrics and the near poles cast (with the props: the nearest cascades); the rest do not
    mesh.name = i <= 1 || i === 6 ? 'props' : 'detail_flags';
    if (old) { this.group.remove(old.mesh); old.mesh.dispose(); memory.remove('flags', old.cap * RS * 4); this.grown++; }
    this.group.add(mesh);
    memory.add('flags', cap * RS * 4);
    return { mesh, foot: aFoot.array as Float32Array, pole: aPole.array as Float32Array, cloth: aCloth.array as Float32Array,
      buoy: aBuoy.array as Float32Array, buoyV: aBuoyV.array as Float32Array, cap };
  }

  /** a set of flags by its key (a landmark's, the canoes', the editor's), or null to take it away */
  setGroup(key: string, list: FlagRec[] | null): void {
    if (list?.length) this.groups.set(key, list); else if (!this.groups.delete(key)) return;
    this.dirty = true;
  }

  /** the levels' distances multiplied by `s` (Quality.flags; for checks, a switch crossed with the camera still) */
  setScale(s: number): void {
    this.scale = s;
    U.uFlagLod.value.set(SWITCH[0], SWITCH[1], SWITCH[2], SWITCH[3]).multiplyScalar(s);
    this.lastX = Infinity;
  }

  /** for look-dev and checks: the flags' clock held at this time (s), or null to run */
  holdTime: number | null = null;

  /** the afloat flags' hulls have new buoyancy (the attributes' arrays were swapped in) */
  buoyChanged(): void { this.buoyDirty = true; }
  private buoyDirty = false;

  /** these flags' frames were changed where they stand (a boat that takes on water: src/render/shore/boats.ts) */
  moved(recs: readonly FlagRec[]): void {
    if (this.dirty) return;
    for (const f of recs) {
      const i = this.list.indexOf(f);
      if (i < 0) continue;
      const o = i * RS;
      f.frame.toArray(this.flat, o);
      this.v.set(f.foot[0], f.foot[1] + f.height, f.foot[2]).applyMatrix4(f.frame).toArray(this.tops, i * 3);
      for (let h = 0; h < 2; h++) {
        const w = this.where[i * 2 + h];
        if (w < 0) continue;
        const m = this.levels[w >> 12].mesh.instanceMatrix;
        (m.array as Float32Array).set(this.flat.subarray(o, o + 16), (w & 4095) * 16);
        m.needsUpdate = true;
      }
    }
  }

  private rebuild(): void {
    this.list = [...this.groups.values()].flat();
    const n = this.count = this.list.length;
    this.flat = new Float32Array(n * RS);
    this.tops = new Float32Array(n * 3);
    this.where = new Int32Array(n * 2);
    this.lv = new Int32Array(n * 2);
    this.list.forEach((f, i) => {
      const o = i * RS;
      f.frame.toArray(this.flat, o);
      this.flat.set([f.foot[0], f.foot[1], f.foot[2], f.float ? 1 : 0, f.height, f.diameter, f.finish, f.plinth ? 1 : 0, f.fly, f.hoist, f.design, f.seed], o + 16);
      this.v.set(f.foot[0], f.foot[1] + f.height, f.foot[2]).applyMatrix4(f.frame).toArray(this.tops, i * 3);
    });
  }

  /** once a frame: the wind (the way it blows, from `windFrom` degrees, m/s), the clock (s), the camera */
  update(cam: THREE.Vector3, windFrom: number, wind: number, time: number): void {
    if (this.warmed?.()) this.warmed = null;
    const to = ((windFrom + 180) * Math.PI) / 180;
    // (three.js x east, z south: the wind blowing towards bearing `to`)
    U.uFlagWind.value.set(Math.sin(to), -Math.cos(to), wind, this.holdTime ?? time % 3600);
    U.uFlagCam.value.copy(cam);
    if (this.dirty) { this.dirty = false; this.rebuild(); this.lastX = Infinity; }
    if (this.buoyDirty) { this.buoyDirty = false; this.copyBuoy(); }
    if (Math.abs(cam.x - this.lastX) < REFRESH && Math.abs(cam.y - this.lastY) < REFRESH && Math.abs(cam.z - this.lastZ) < REFRESH
      && this.cullVersion === viewCull.version) return;
    this.lastX = cam.x; this.lastY = cam.y; this.lastZ = cam.z;
    this.cullVersion = viewCull.version;
    this.sort(cam);
  }

  /** every flag to its level: fabric by distance per metre of fly, the pole near or far */
  private sort(cam: THREE.Vector3): void {
    const n = this.count, L = this.levels, need = this.need.fill(0), fill = this.fill.fill(0);
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(this.tops[i * 3] - cam.x, this.tops[i * 3 + 1] - cam.y, this.tops[i * 3 + 2] - cam.z) / Math.max(0.2, this.flat[i * RS + 24]);
      if (d > CUT * this.scale) { this.lv[i * 2] = this.lv[i * 2 + 1] = -1; continue; }
      let l = 0;
      while (l < 5 && d > SWITCH[l] * this.scale) l++;
      const p = d < POLE_NEAR * this.scale ? 6 : 7;
      // (the view's choice, Quality.viewCull: a flag's sphere about the middle of its pole, reaching its foot, its top
      // and the fabric flown any way from the top, a metre more for a hull's rocking; the two nearest fabrics and the
      // near pole cast with the props, so their shadow's reach counts too)
      const o = i * RS, H = this.flat[o + 20];
      if (!viewCull.keeps(this.tops[i * 3], this.tops[i * 3 + 1] - H * 0.5, this.tops[i * 3 + 2], H * 0.5 + this.flat[o + 24] + 1,
        l <= 1 || p === 6 ? H + this.flat[o + 25] : 0)) { this.lv[i * 2] = this.lv[i * 2 + 1] = -1; continue; }
      this.lv[i * 2] = l; this.lv[i * 2 + 1] = p;
      need[l]++; need[p]++;
    }
    for (let l = 0; l < 8; l++) if (need[l] > L[l].cap) L[l] = this.level(L[l].mesh.geometry, Math.ceil(need[l] * 1.5), l, L[l]);
    for (let i = 0; i < n; i++) {
      for (let h = 0; h < 2; h++) {
        const l = this.lv[i * 2 + h];
        if (l < 0) { this.where[i * 2 + h] = -1; continue; }
        const lv = L[l], s = fill[l]++, o = i * RS;
        (lv.mesh.instanceMatrix.array as Float32Array).set(this.flat.subarray(o, o + 16), s * 16);
        lv.foot.set(this.flat.subarray(o + 16, o + 20), s * 4);
        lv.pole.set(this.flat.subarray(o + 20, o + 24), s * 4);
        lv.cloth.set(this.flat.subarray(o + 24, o + 28), s * 4);
        this.where[i * 2 + h] = l * 4096 + s;
      }
    }
    for (let l = 0; l < 8; l++) {
      const m = L[l].mesh;
      m.count = fill[l];
      m.visible = fill[l] > 0;
      this.shown[l] = fill[l];
      if (fill[l]) {
        m.instanceMatrix.needsUpdate = true;
        for (const k of ['aFoot', 'aPole', 'aCloth']) (m.geometry.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
      }
    }
    this.copyBuoy();
  }

  /** the afloat flags' hulls' buoyancy into their slots */
  private copyBuoy(): void {
    let any = false;
    for (let i = 0; i < this.count; i++) {
      const f = this.list[i].float;
      if (!f) continue;
      const a = f.a.array as Float32Array, v = f.v.array as Float32Array;
      for (let h = 0; h < 2; h++) {
        const w = this.where[i * 2 + h];
        if (w < 0) continue;
        const lv = this.levels[w >> 12], s = w & 4095;
        lv.buoy.set(a.subarray(f.k * 4, f.k * 4 + 4), s * 4);
        lv.buoyV.set(v.subarray(f.k * 3, f.k * 3 + 3), s * 3);
      }
      any = true;
    }
    if (!any) return;
    for (const lv of this.levels) {
      if (!lv.mesh.count) continue;
      (lv.mesh.geometry.getAttribute('aBuoy') as THREE.InstancedBufferAttribute).needsUpdate = true;
      (lv.mesh.geometry.getAttribute('aBuoyV') as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  get drawCalls(): number { return this.levels.filter((l) => l.mesh.visible).length; }
}

/** the flags placed in the editor (world.json `flags`) as the renderer takes them */
export function placedFlags(list: readonly FlagPlace[], ground: (x: number, y: number) => number): FlagRec[] {
  return list.filter((f) => !f.hidden).map((f, k) => standing(f.x, f.y, ground(f.x, f.y) + (f.lift ?? 0), {
    height: f.height, diameter: f.diameter, finish: f.finish, plinth: !!f.plinth, fly: f.fly, hoist: f.hoist, design: designLayer(f.design),
    seed: ((Math.abs(Math.round(f.x * 7 + f.y * 13)) + k) % 997) / 31 }));
}
