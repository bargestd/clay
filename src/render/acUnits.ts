// The air conditioners' outdoor units (Kobina, 12 Dec 2026: "I also want to add airconditioner outdoor units (for homes
// and other buildings). I have some models we can use in the ext drive especially one with a rotating fan. make them
// cheaper with the remesher tool. also if you can make one that's even cheaper with code ... just ensure that it's
// materials look right and aged in look"). His two models (CC BY 4.0, ATTRIBUTION.md): the split-system condenser
// (Rusty-exe) on the houses' walls and the mixed buildings' roofs, the twin-fan top-discharge condenser (HusarL) on the
// commercial and institutional roofs. The building detail job (src/gen/buildingDetail.ts) places them (acWall,
// acRoof); this draws them at three levels by distance:
//
//   near  (Quality.acUnits m)   his model as it is (tools/houses/acunits.py), the fans spinning in the vertex shader
//                               about their pivots (a unit in four stands still), his textures (tools/houses/actex.py:
//                               one array, the maker's logo painted out)
//   mid   (to MID x that)       his model made lighter by his own remesher (tools/houses/acmid.py, acremesh: 757 to 166
//                               and 1500 to 226 triangles, within 2% of the shape), its look baked from his textures
//   far   (to FAR m)            a box made here, 12 triangles, textured with pictures of his model's sides
//                               (tools/houses/acfar.py)
//
// and none beyond FAR, where a unit is under 3 px at 1080p. Every level ages the same way in the fragment shader, by
// the unit's own age (a hash of where it is): harmattan dust on what faces up, grime and dark run-off streaks down the
// faces, rust spots low down, the white plastic yellowed by the sun.
//
// Cost (perf-gate): one program (a standard material reading texture arrays), six draws at most (near, mid, far for
// each model), the near and middle ones small shadow casters with the props. Triangles: his 757 or 1500 near, 166 or
// 226 middle, 12 far. The records sorted into the buffers when the chunks change, the view changes (Quality.viewCull)
// or the camera has moved REFRESH m; nothing a frame otherwise but the clock the fans read (shared.uGrass.x). Downloads
// 130 KB of geometry and 1.4 MB of textures (KTX2) after the city is ready (the units show then). With
// Quality.acUnits 0 none of it: the props draw their plain coded units (props.ts acWall, acRoof).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { PROP } from './props';
import { memory } from '../stream/memory';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';

/** floats a record: x, y, foot height, heading, model (0 split unit on a roof, 1 commercial, 2 split unit on its wall
 *  brackets), age */
const REC = 6;
const REFRESH = 8;
/** the middle level to this times the near range; the far one to FAR m */
const MID = 3.5;
const FAR = 200;
const UP = new THREE.Vector3(0, 1, 0);
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** the units' boxes (m, as exported: width x height x depth, the back at z 0, the front -Z) */
const SIZE: [number, number, number][] = [[0.77, 0.543, 0.247], [1.398, 0.56, 0.75]];
/** a wall unit's foot below the record's height (the props' coded unit is centred on it) */
const WALL_DROP = 0.27;
/** a wall unit stands this far off the wall on its brackets (m) */
const GAP = 0.12;
/** a unit's reach from its foot for the view test: radius, height of its middle */
const REACH = [0.45, 0.8, 0.5];
const MODELS = 3;
/** the fans' speed (rad/s) to begin with: 1.2 turns a second (Kobina, 12 Dec 2026: 25 was "spinning too fast reduce it
 *  to abt 30%"); live through AcUnits.spin (a uniform: no re-sort, no recompile) */
const SPIN = 7.5;

const AGE_GLSL = /* glsl */ `
  float acHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float acNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(acHash(i), acHash(i + vec2(1, 0)), u.x), mix(acHash(i + vec2(0, 1)), acHash(i + vec2(1, 1)), u.x), u.y);
  }
  // the unit's age (0 new .. 1 old) on its colour: p and n in the model's own frame (metres, y up), h its height,
  // seed its own; returns the colour and, in w, how much rougher it gets
  vec4 acAge(vec3 col, vec3 p, vec3 n, float h, float age, float seed, float detail) {
    float up = smoothstep(0.35, 0.9, n.y);
    float low = 1.0 - smoothstep(0.0, 0.6 * h, p.y);
    float along = abs(n.z) > 0.5 ? p.x : p.z;
    // (run-off: streaks narrow across, long down the face; dust settles on what faces up, thicker with age)
    float streak = detail > 0.5 ? smoothstep(0.5, 0.9, acNoise(vec2(along * 34.0 + seed * 13.0, p.y * 2.5 + seed))) : 0.35;
    float blot = detail > 0.5 ? acNoise(vec2(along, p.y) * 9.0 + seed * 7.0) : 0.5;
    float rust = detail > 0.5 ? smoothstep(0.74, 0.88, acNoise(vec2(along, p.y) * 42.0 + seed * 3.0)) * (0.35 + 0.65 * low) : 0.0;
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    // the sun's yellowing of the white plastic and paint, most on the light parts
    col = mix(col, col * vec3(1.0, 0.95, 0.83), age * 0.7 * smoothstep(0.45, 0.8, lum));
    // grime down the faces and at the foot
    col *= 1.0 - age * (0.28 * streak * (1.0 - up) + 0.22 * low + 0.08 * blot);
    // harmattan dust on the top
    col = mix(col, vec3(0.43, 0.35, 0.27) * (0.85 + 0.3 * blot), up * age * (0.35 + 0.35 * blot));
    // rust where the paint has gone, low down and round the fixings
    col = mix(col, vec3(0.30, 0.15, 0.07) * (0.8 + 0.4 * blot), rust * age * 0.85);
    return vec4(col, age * (0.15 * up + 0.3 * rust));
  }
`;

/** the units' material: albedo, normals and occlusion-roughness-metal from texture arrays (a layer per part or model),
 *  `flat` (the far box) only the albedo; the fans turned about their pivots; the age; the street lights at night */
function acMaterial(shared: SharedUniforms, spin: { value: number }, alb: THREE.Texture, nrm: THREE.Texture | null, orm: THREE.Texture | null): THREE.MeshStandardMaterial {
  // (a 1 px stand-in as the normal map, so three declares its derivative frame: the array's normals are read instead)
  const dummy = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  dummy.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ normalMap: dummy, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  m.normalScale.set(1, -1);
  const u = { uAlb: { value: alb }, uNrm: { value: nrm ?? alb }, uOrm: { value: orm ?? alb }, uFlat: { value: nrm ? 0 : 1 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight, uClock: shared.uGrass, uSpin: spin }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aPart;
        attribute vec4 aFan;
        attribute vec3 aAxis;
        attribute vec2 aInst;
        uniform vec4 uClock;
        uniform float uSpin;
        varying vec2 vUvA; varying float vLayer; varying vec3 vPW; varying vec3 vPL; varying vec3 vNL; varying vec2 vAge; varying float vFan; varying float vSteel;
        vec3 acTurn(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float acA = aFan.w > 0.5 && aInst.y > 0.0 ? uClock.x * uSpin * aInst.y + aInst.x * 40.0 : 0.0;
        if (acA != 0.0) objectNormal = acTurn(objectNormal, aAxis, acA);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (acA != 0.0) transformed = aFan.xyz + acTurn(transformed - aFan.xyz, aAxis, acA);
        vUvA = uv; vLayer = aPart.x; vFan = aFan.w; vSteel = aPart.y; vPL = transformed; vNL = objectNormal; vAge = aInst;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb, uNrm, uOrm;
        uniform float uFlat, uNight;
        varying vec2 vUvA; varying float vLayer; varying vec3 vPW; varying vec3 vPL; varying vec3 vNL; varying vec2 vAge; varying float vFan; varying float vSteel;
        ${AGE_GLSL}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 acUv = vec3(vUvA, vLayer);   // (the layer is rounded to the nearest: floor(layer + 0.5))
        vec4 acT = texture(uAlb, acUv);
        // (his cut-outs: the grille's wires, the opening behind it, the commercial unit's blades painted on a square;
        // the middle and far levels' pictures are solid)
        if (acT.a < 0.5 && vSteel < 0.5) discard;
        // (the wall brackets: painted angle iron, no texture of their own)
        diffuseColor.rgb *= vSteel > 0.5 ? vec3(0.34, 0.35, 0.36) : acT.rgb;
        vec4 acW = acAge(diffuseColor.rgb, vPL, normalize(vNL), 0.55, vAge.x, vLayer * 3.1 + vAge.x * 17.0, 1.0 - uFlat);
        diffuseColor.rgb = acW.rgb;`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = uFlat > 0.5 ? 0.62 : vSteel > 0.5 ? 0.55 : texture(uOrm, acUv).g;
        roughnessFactor = clamp(roughnessFactor + acW.w, 0.45, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `
        // (his galvanised panels are 0.8 metal: with no reflection map here that reads black; dulled by the city's dust and
        // weather to a third, they read as the grey steel his pictures show)
        float metalnessFactor = uFlat > 0.5 || vSteel > 0.5 ? 0.15 : texture(uOrm, acUv).b * 0.3 * (1.0 - acW.w);`)
      .replace('#include <normal_fragment_maps>', `
        if (uFlat < 0.5 && vSteel < 0.5) {
          vec3 mapN = texture(uNrm, acUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'ac-units';
  return m;
}

/** acunits.bin (tools/houses/acunits.py): his two models with their parts' layers and their fans */
function parseNear(buf: ArrayBuffer): THREE.BufferGeometry[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  let o = 8;
  const heads: { nv: number; ni: number; fans: number[][] }[] = [];
  for (let i = 0; i < n; i++) {
    const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true), nf = dv.getUint32(o + 8, true);
    o += 12;
    const fans: number[][] = [];
    for (let f = 0; f < nf; f++) { fans.push(Array.from(new Float32Array(buf.slice(o, o + 24)))); o += 24; }
    heads.push({ nv, ni, fans });
  }
  return heads.map(({ nv, ni, fans }) => {
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const part = new Float32Array(nv * 2), fan = new Float32Array(nv * 4), axis = new Float32Array(nv * 3);
    for (let v = 0; v < nv; v++, o += 36) {
      for (let k = 0; k < 3; k++) { pos[v * 3 + k] = dv.getFloat32(o + k * 4, true); nrm[v * 3 + k] = dv.getFloat32(o + 12 + k * 4, true); }
      uv[v * 2] = dv.getFloat32(o + 24, true); uv[v * 2 + 1] = dv.getFloat32(o + 28, true);
      part[v * 2] = dv.getUint8(o + 32);
      const f = dv.getUint8(o + 33);
      if (f) {
        const F = fans[f - 1];
        fan.set([F[0], F[1], F[2], 1], v * 4);
        axis.set([F[3], F[4], F[5]], v * 3);
      }
    }
    const idx = new Uint16Array(buf.slice(o, o + ni * 2)); o += ni * 2; o += (4 - (o % 4)) % 4;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 2));
    g.setAttribute('aFan', new THREE.BufferAttribute(fan, 4));
    g.setAttribute('aAxis', new THREE.BufferAttribute(axis, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  });
}

/** no fans and one layer for the whole model (the middle and far levels) */
function still(g: THREE.BufferGeometry, layer: number): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 0 : layer)), 2));
  g.setAttribute('aFan', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  g.setAttribute('aAxis', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.computeBoundingSphere();
  return g;
}

/** acmid.bin (tools/houses/acmid.py): his models made lighter by his remesher, a texture layer each */
function parseMid(buf: ArrayBuffer): THREE.BufferGeometry[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  const sizes: [number, number][] = [];
  for (let i = 0; i < n; i++) sizes.push([dv.getUint32(8 + i * 8, true), dv.getUint32(12 + i * 8, true)]);
  let o = 8 + n * 8;
  return sizes.map(([nv, ni], k) => {
    const v = new Float32Array(buf.slice(o, o + nv * 32)); o += nv * 32;
    const idx = new Uint16Array(buf.slice(o, o + ni * 2)); o += ni * 2; o += (4 - (o % 4)) % 4;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    for (let i = 0; i < nv; i++) { pos.set(v.subarray(i * 8, i * 8 + 3), i * 3); nrm.set(v.subarray(i * 8 + 3, i * 8 + 6), i * 3); uv.set(v.subarray(i * 8 + 6, i * 8 + 8), i * 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return still(g, k);
  });
}

/** the far box, made here: the unit's size, its faces reading the quarters of its layer of acfar_albedo.ktx2 (front
 *  top left, back top right, side bottom left, top bottom right: tools/houses/acfarpack.py), the underside the side's */
export function farBox(model: number): THREE.BufferGeometry {
  const [w, h, d] = SIZE[model];
  const x0 = -w / 2, x1 = w / 2, z0 = -d, z1 = 0;
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [];
  // a face: its corners (bottom left, bottom right, top right, top left as its picture is seen), normal, quarter
  const face = (c: number[][], n: number[], q: [number, number]) => {
    const t = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([u, v]) => [(q[0] + u) * 0.5, (q[1] + v) * 0.5]);
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...c[i]); nrm.push(...n); uv.push(...t[i]); }
  };
  face([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [0, 0, -1], [0, 0]);                    // front, -Z
  face([[x1, 0, z1], [x0, 0, z1], [x0, h, z1], [x1, h, z1]], [0, 0, 1], [1, 0]);                       // back
  face([[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], [1, 0, 0], [0, 1]);                       // side, +x
  face([[x0, 0, z1], [x0, 0, z0], [x0, h, z0], [x0, h, z1]], [-1, 0, 0], [0, 1]);                      // side, -x
  face([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], [1, 1]);                       // top
  face([[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]], [0, -1, 0], [0, 1]);                      // underside
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return still(g, model);
}

/** the unit on its wall: moved GAP off the wall onto two angle-iron brackets (a shelf arm under each end of its foot,
 *  an arm down the wall and a brace between): six boxes, 72 triangles */
function onBrackets(unit: THREE.BufferGeometry, layer: number): THREE.BufferGeometry {
  const u = unit.clone();
  u.translate(0, 0, -GAP);
  const parts: THREE.BufferGeometry[] = [u];
  const d = SIZE[0][2] + GAP + 0.02, t = 0.03;
  // (a box: its size and its middle, in the model's frame: the back at z 0, the front -Z, the foot at y 0)
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, rx = 0) => {
    const b = new THREE.BoxGeometry(w, h, l);
    if (rx) b.rotateX(rx);
    b.translate(x, y, z);
    const n = b.getAttribute('position').count;
    b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    b.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 1 : layer)), 2));
    b.setAttribute('aFan', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    b.setAttribute('aAxis', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    parts.push(b);
  };
  const brace = Math.hypot(d * 0.8, 0.3), ang = Math.atan2(0.3, d * 0.8);
  for (const x of [-0.26, 0.26]) {
    box(t, t * 0.5, d, x, -t * 0.25, -d / 2);                                       // the shelf arm, under the foot
    box(t, 0.36, t * 0.5, x, -0.18, -t * 0.25);                                     // the arm down the wall
    box(t * 0.8, t * 0.4, brace, x, -0.15, -d * 0.4, ang);                          // the brace
  }
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  return g;
}

export class AcUnits {
  readonly group = new THREE.Group();
  /** units in the buffers now: near, middle, far */
  shown = [0, 0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  /** level x 3 + model: near, mid and far of the split unit on a roof, the commercial one, the split unit on its wall */
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(3 * MODELS).fill(null);
  private geoms: THREE.BufferGeometry[] | null = null;
  private mats: THREE.MeshStandardMaterial[] | null = null;
  private readonly fill = new Int32Array(3 * MODELS);
  /** the fans' speed, rad/s (each unit 0.85 to 1.15 of it, one in four still): a uniform every level's program reads */
  private readonly uSpin = { value: SPIN };
  get spin(): number { return this.uSpin.value; }
  set spin(v: number) { this.uSpin.value = Math.max(0, v); }
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(1, 1, 1);

  /** `near`: Quality.acUnits (m of his model) */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: number) {
    this.group.name = 'acunits';
    scene.add(this.group);
  }

  /** his models and textures, after the city is ready */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const bin = (f: string) => fetch(`${TEX_ROOT}${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
    const [near, mid, tn, tm, tf] = await Promise.all([
      bin('acunits.bin'), bin('acmid.bin'),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}acunits_${k}.ktx2`), { color: [true, false, false], aniso: 4, repeat: true }),
      // (repeat: his commercial unit maps its mirrored half one texture over, u 1 to 2)
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}acmid_${k}.ktx2`), { color: [true, false, false], aniso: 4 }),
      loadKtx2(renderer, [`${TEX_ROOT}acfar_albedo.ktx2`], { color: [true] }),
    ]);
    memory.add('acunits', tn.gpuBytes + tm.gpuBytes + tf.gpuBytes + near.byteLength + mid.byteLength);
    const [nh, ni] = parseNear(near), [mh, mi] = parseMid(mid);
    const fw = farBox(0); fw.translate(0, 0, -GAP);
    this.geoms = [nh, ni, onBrackets(nh, 0), mh, mi, onBrackets(mh, 0), farBox(0), farBox(1), fw];
    this.mats = [acMaterial(this.shared, this.uSpin, tn.textures[0], tn.textures[1], tn.textures[2]), acMaterial(this.shared, this.uSpin, tm.textures[0], tm.textures[1], tm.textures[2]),
      acMaterial(this.shared, this.uSpin, tf.textures[0], null, null)];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(this.group, [0, 3, 6].map((k) => {
      const w = new THREE.InstancedMesh(this.geoms![k].clone(), this.mats![(k / MODELS) | 0], 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
      w.setMatrixAt(0, zero);
      w.name = 'props';
      return w;
    }), true);
    this.dirty = true;
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('acunits', old.instanceMatrix.count * 72); }
    const src = this.geoms![k];
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, this.mats![(k / MODELS) | 0], cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (near and middle: small shadow casters with the props; far: none, a 12-triangle box at 100 m)
    m.name = k < 2 * MODELS ? 'props' : 'detail_acunits';
    m.castShadow = k < 2 * MODELS;
    memory.add('acunits', cap * 72);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** the units among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP.acWall || props[i] === PROP.acRoof) n++;
    if (!n) { if (this.chunks.delete(chunkKey)) this.dirty = true; return; }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      const t = props![i];
      if (t !== PROP.acWall && t !== PROP.acRoof) continue;
      const x = props![i + 1], y = props![i + 2];
      out[k * REC] = x; out[k * REC + 1] = y;
      out[k * REC + 2] = props![i + 3] - (t === PROP.acWall ? WALL_DROP : 0);
      out[k * REC + 3] = props![i + 4];
      // (a roof unit's variant 1: the commercial condenser; every other the split unit, on its brackets on a wall)
      out[k * REC + 4] = t === PROP.acWall ? 2 : (props![i + 5] | 0) === 1 ? 1 : 0;
      // its age: a hash of where it stands, most units well used
      const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      out[k * REC + 5] = 0.25 + 0.75 * Math.sqrt(h);
      k++;
    }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.geoms) return;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const n2 = this.near * this.near, m2 = n2 * MID * MID, f2 = FAR * FAR, f = this.fill;
    const which = (r: Float32Array, i: number): number => {
      const dx = r[i] - x, dy = r[i + 1] - y, d2 = dx * dx + dy * dy;
      if (d2 > f2) return -1;
      const model = r[i + 4];
      if (!viewCull.keeps(r[i], r[i + 2] + 0.3, -r[i + 1], REACH[model], 0.6)) return -1;
      return (d2 < n2 ? 0 : d2 < m2 ? MODELS : 2 * MODELS) + model;
    };
    f.fill(0);
    for (const r of this.chunks.values()) for (let i = 0; i < r.length; i += REC) { const k = which(r, i); if (k >= 0) f[k]++; }
    for (let k = 0; k < 3 * MODELS; k++) {
      const m = this.meshes[k];
      if (f[k] && (!m || f[k] > m.instanceMatrix.count)) this.mesh(k, Math.max(16, Math.ceil(f[k] * 1.5)));
    }
    f.fill(0);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        const k = which(r, i);
        if (k < 0) continue;
        const m = this.meshes[k]!, n = f[k]++;
        this.q.setFromAxisAngle(UP, -r[i + 3]);
        this.m4.compose(this.p.set(r[i], r[i + 2], -r[i + 1]), this.q, this.s).toArray(m.instanceMatrix.array, n * 16);
        const inst = m.geometry.getAttribute('aInst').array as Float32Array, age = r[i + 5];
        // (a unit in four stands still: its owner is out, or it is broken)
        inst[n * 2] = age; inst[n * 2 + 1] = (age * 7.31) % 1 < 0.25 ? 0 : 0.85 + 0.3 * ((age * 13.7) % 1);
      }
    }
    for (let k = 0; k < 3 * MODELS; k++) {
      const m = this.meshes[k];
      if (!m) continue;
      m.count = f[k];
      m.visible = this.visible && m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      const a = m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
      a.clearUpdateRanges(); a.addUpdateRange(0, m.count * 2); a.needsUpdate = true;
    }
    for (let l = 0; l < 3; l++) this.shown[l] = f[l * MODELS] + f[l * MODELS + 1] + f[l * MODELS + 2];
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
}
