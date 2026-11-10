// Bus shelters on High and Ultra (Quality.busShelters; Kobina, 24 Oct 2026, three photographs of Accra's: "replace all
// the bus stop shed in high and ultra with a proper one. it should support ads images but none to be placed yet").
// The common roadside shelter, the green steel one and its yellow cousins. Nothing stands at the front: the roof is
// carried by the back and the two ends and reaches out over the seat towards the road.
//   roof        a sheet falling gently to the back (2.62 m at its front edge, 2.42 at its back), a fascia round it, on
//               a frame of square tube that shows from below
//   back        a framed lightbox 3.65 m x 1.35 m along the back, its foot at seat height
//   seat        a steel perch along the back panel's foot, on three legs braced back to the panel
//   small side  a portrait lightbox (1.2 m x 1.75 m) closing the left end, on a plinth, two struts up to the roof
//   large side  a tall narrow lightbox (0.46 m x 1.85 m) across the right end at its front, between two posts that
//               carry the roof's front corner; the end is open behind it to the back post
// All of it in the shelter's paint (green, as most are; a faded green; yellow), smooth. The six lightbox faces are ad
// slots (SLOT): blank acrylic until ads are given (setAds), then an image.
// The city's shelters come with the road chunks' street furniture (src/render/props.ts hands them over); Low and Medium
// keep the props' own low-poly shelter.
//
// Cost (perf-gate): one program (the kit's with the paint and the slots); a draw a level in use, two at most, the near
// one in the shadow passes with the props. The shelters of the loaded detail chunks (at most 9 in High's range, 14 in
// Ultra's; 633 in the city) sorted into the levels when the chunks change or the camera has moved REFRESH m, nothing a
// frame otherwise. Near: the full model (636 triangles) within Quality.busShelters m; far: roof, panels, posts, plinth
// and seat as boxes (132), to the props' range, no shadow. No texture of its own until ads are given.
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './kit/build';
import { kitMaterial, kitMeans } from './kit/material';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { SHELTER_PAINTS, shelterHash, shelterPaint } from './kit/shelterPaint';
import { broken } from '../game/broken';
import { PROP } from './props';
import { shareGeometry } from './streetLights';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';

// ------------------------------------------------------------------ the model (metres, y up, the road towards -z)
/** half the roof's length; the roof's front and back edges (z); its top at the front and at the back (y) */
const L2 = 2.2, ZF = -1.0, ZR = 0.9, YF = 2.62, YR = 2.42;
/** the back panel's plane (z); the small side's and the large side's planes (x: seen from the road the small side is
 *  on the left, the large on the right, as in the photographs); how deep the small side is, how far the large side's
 *  front post stands from the back, how far apart its two posts are (m) */
const ZB = 0.62, XS = 1.85, XL = -1.9, DS = 1.2, DL = 1.25, TW = 0.54;
/** the span between the two ends' planes */
const SPAN = XS - XL;
/** the roof sheet's top at z */
const roofY = (z: number) => YF + ((YR - YF) * (z - ZF)) / (ZR - ZF);
/** the roof frame's underside at z (sheet 24 mm, tube 60 mm) */
const frameY = (z: number) => roofY(z) - 0.084;

/** the ad slots, a lightbox face each: the back's front (towards the road) and rear, the small side's inner and outer,
 *  the large side's inner and outer. An ad campaign is six layers of the ads' texture array, in this order */
export const SLOT = { backFront: 0, backRear: 1, smallIn: 2, smallOut: 3, largeIn: 4, largeOut: 5 } as const;
const SLOTS = 6;
/** the metal byte that marks a surface for the shader: in the shelter's paint, or an ad slot (AD + slot) */
const PAINTED = 245, AD = 246;

// (smooth paint, the kit's moulded plastic wholly painted, as the photographs' are: the painted steel's scan is chipped
// all over, which reads as a wreck at a shelter's size)
const PAINT: Surf = { layer: L.plastic, paint: 1, metal: PAINTED / 255 };
/** a slot's face: blank acrylic (its colour), an ad's image when it has one */
const slot = (k: number): Surf => ({ layer: L.plastic, paint: 0, tint: 0xcfd0ca, metal: (AD + k) / 255 });

/** the paints (src/render/kit/shelterPaint.ts: also the game's, for one knocked down) */
const PAINT_RGB = SHELTER_PAINTS.map(([c]) => new THREE.Color(c));

const UP = new THREE.Vector3(0, 1, 0);
/** a square tube `w` across from a to b */
function beam(k: Kit, a: [number, number, number], b: [number, number, number], w: number): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(1, 1, 1));
  k.boxM(m, w, len, w, PAINT);
}

/** a lightbox w x h, `t` thick, its foot's middle at the origin of `m`, its faces looking -z (slot `front`) and +z
 *  (slot `rear`); near: a frame of rails round it standing proud of the faces */
function lightbox(k: Kit, m: THREE.Matrix4, w: number, h: number, t: number, front: number, rear: number, near: boolean): void {
  k.within(m, () => {
    k.box(0, 0, 0, w, h, t, PAINT);
    if (near) {
      const r = 0.05, rt = t + 0.04;
      k.box(0, 0, 0, w, r, rt, PAINT).box(0, h - r, 0, w, r, rt, PAINT);
      k.box(-w / 2 + r / 2, r, 0, r, h - 2 * r, rt, PAINT).box(w / 2 - r / 2, r, 0, r, h - 2 * r, rt, PAINT);
    }
    // (u to the right and v down as each face is seen, so an ad's image reads the right way on both)
    k.quad(w - 0.1, h - 0.1, at(0, h / 2, -t / 2 - 0.002, 0, Math.PI), slot(front), [0, 0, 1, 1]);
    k.quad(w - 0.1, h - 0.1, at(0, h / 2, t / 2 + 0.002), slot(rear), [0, 0, 1, 1]);
  });
}

/** the shelter at a level: near, every tube, rail and plate; far, its outline in boxes */
export function shelterModel(near: boolean): Kit {
  const k = new Kit();
  const slope = Math.atan((YF - YR) / (ZR - ZF)), zm = (ZF + ZR) / 2, depth = Math.hypot(ZR - ZF, YF - YR);
  const zs = ZB - 0.04 - DS / 2, zl = ZB - DL + TW / 2;
  // the roof: the sheet, the fascia round it; from below, the frame (its edges, rafters over the two ends and the
  // middle, the beams over the back panel and over the large side's front post)
  if (near) {
    k.boxM(at(0, roofY(zm) - 0.012, zm, slope), 2 * L2, 0.024, depth, PAINT);
    k.box(0, YF - 0.17, ZF, 2 * L2 + 0.03, 0.2, 0.03, PAINT).box(0, YR - 0.17, ZR, 2 * L2 + 0.03, 0.2, 0.03, PAINT);
    for (const x of [-L2, L2]) k.boxM(at(x, roofY(zm) - 0.07, zm, slope), 0.03, 0.2, depth, PAINT);
    for (const x of [-L2 + 0.05, XL, 0, XS, L2 - 0.05]) k.boxM(at(x, roofY(zm) - 0.054, zm, slope), 0.05, 0.06, depth - 0.1, PAINT);
    for (const z of [ZF + 0.06, ZB, ZB - DL, ZR - 0.06]) k.box(0, frameY(z), z, 2 * L2 - 0.1, 0.06, 0.06, PAINT);
  } else {
    k.boxM(at(0, roofY(zm) - 0.07, zm, slope), 2 * L2 + 0.03, 0.2, depth + 0.03, PAINT);
  }
  // the posts: the back corners and the large side's two, up to the roof's frame
  for (const [x, z] of [[XS, ZB], [XL, ZB], [XL, ZB - DL], [XL, ZB - DL + TW]]) {
    k.box(x, 0, z, 0.08, frameY(z), 0.08, PAINT);
    if (near) k.box(x, 0, z, 0.2, 0.012, 0.2, PAINT);
  }
  // the back panel between the back posts, its foot at the seat
  lightbox(k, at((XS + XL) / 2, 0.5, ZB), SPAN - 0.1, 1.35, 0.08, SLOT.backFront, SLOT.backRear, near);
  // the small side: on its plinth, its back edge at the back post, struts from its top to the roof
  lightbox(k, at(XS, 0.32, zs, 0, Math.PI / 2), DS, 1.75, 0.1, SLOT.smallIn, SLOT.smallOut, near);
  k.box(XS, 0, zs, 0.24, 0.32, 0.55, PAINT);
  if (near) {
    k.box(XS, 0, zs, 0.34, 0.012, 0.65, PAINT);
    for (const z of [ZB - 0.3, ZB - DS + 0.2]) k.box(XS, 2.07, z, 0.05, frameY(z) - 2.07, 0.05, PAINT);
  }
  // the large side between its posts, raised off the ground
  lightbox(k, at(XL, 0.42, zl, 0, -Math.PI / 2), TW - 0.08, 1.85, 0.12, SLOT.largeIn, SLOT.largeOut, near);
  // the seat: a perch along the back panel's foot, a lip at its front, three legs braced back to the panel
  const sw = SPAN - 0.5, sz = ZB - 0.07 - 0.16, sx = (XS + XL) / 2;
  k.box(sx, 0.44, sz, sw, 0.025, 0.32, PAINT);
  if (near) {
    k.box(sx, 0.40, sz - 0.148, sw, 0.065, 0.025, PAINT);
    for (const x of [sx - 1.35, sx, sx + 1.35]) {
      k.box(x, 0, sz - 0.12, 0.04, 0.44, 0.04, PAINT).box(x, 0, sz - 0.12, 0.1, 0.008, 0.1, PAINT);
      beam(k, [x, 0.44, ZB - 0.07], [x, 0.17, sz - 0.1], 0.035);
    }
  }
  return k;
}

// ------------------------------------------------------------------ the program
const U = { uAds: { value: null as THREE.Texture | null } };

/** the kit's material with the shelters' paint (an instance's colour on the surfaces marked PAINTED) and the ad slots */
function shelterMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 aInst;      // the shelter's paint (linear rgb), its ad campaign (-1: none)
        varying float vAd;         // an ad slot's layer, -1 a blank slot, -2 not a slot`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vAd = -2.0;
        if (aKit.z > ${PAINTED - 0.5}) {
          if (aKit.z < ${PAINTED + 0.5}) vColor.rgb *= aInst.rgb;
          else vAd = aInst.w < 0.0 ? -1.0 : aInst.w * ${SLOTS}.0 + aKit.z - ${AD}.0;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uAds;\nvarying float vAd;')
      .replace('float roughnessFactor = clamp(kO.g, 0.04, 1.0);', /* glsl */ `float roughnessFactor = clamp(kO.g, 0.04, 1.0);
        // a slot: the ad's print, or the blank acrylic in its own colour, smooth and not metal
        if (vAd > -1.5) {
          diffuseColor.rgb = vAd > -0.5 ? texture(uAds, vec3(vKUv, vAd)).rgb : vColor.rgb;
          roughnessFactor = 0.45;
        }`)
      .replace('float metalnessFactor = vKit.z * (1.0 - kPaint);', 'float metalnessFactor = vAd > -1.5 ? 0.0 : vKit.z * (1.0 - kPaint);')
      .replace('#include <clearcoat_normal_fragment_begin>', 'if (vAd > -1.5) normal = nonPerturbedNormal;\n#include <clearcoat_normal_fragment_begin>');
  };
  m.customProgramCacheKey = () => 'propskit-shelter';
  return m;
}

// ------------------------------------------------------------------ the instances
/** floats a shelter record: x, y, z, heading, paint, a hash (the campaign it shows) */
const REC = 6;
/** the camera moves this far (m) before the shelters are sorted into the levels again */
const REFRESH = 25;
/** shelters a level holds from the start (the busiest disc: 9 on High, 14 on Ultra) */
const CAP = [16, 24];

export class Shelters {
  readonly material: THREE.MeshStandardMaterial;
  /** shelters in the instance buffers now, near and far */
  shown = [0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly geoms: THREE.BufferGeometry[] = [];
  private readonly fill = [0, 0];
  /** the ad campaigns given (setAds), 0 none */
  private campaigns = 0;
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the levels were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private warmed: (() => boolean) | null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  /** `near`: Quality.busShelters (m of full detail). The kit's textures are main.ts's to load once the city is flyable
   *  (the street lights'); each layer's mean colour until then */
  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms, private readonly near: number) {
    void kitMeans();
    // (a layer of one texel until ads are given: nothing samples it, but the program must have something bound)
    const none = new THREE.DataArrayTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1);
    none.needsUpdate = true;
    U.uAds.value ??= none;
    this.material = shelterMaterial(shared);
    for (let l = 0; l < 2; l++) {
      const g = shelterModel(l === 0).done().single!;
      memory.add('shelters', g.getAttribute('position').count * 36);
      this.geoms.push(g);
      this.mesh(l, CAP[l]);
    }
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, this.meshes.map((m) => {
      const w = new THREE.InstancedMesh(shareGeometry(m.geometry), this.material, 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = m.name;
      return w;
    }), true);
    broken.onChange(() => { this.dirty = true; });
  }

  /** a shelter the game knocked down (`paint` its index in SHELTER_PAINTS), drawn where its body is (src/game/draw.ts):
   *  the near model, its ad slots blank */
  debrisMesh(paint: number, cap: number): THREE.InstancedMesh {
    const g = shareGeometry(this.geoms[0]), c = PAINT_RGB[paint] ?? PAINT_RGB[0], inst = new Float32Array(cap * 4);
    for (let k = 0; k < cap; k++) inst.set([c.r, c.g, c.b, -1], k * 4);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    return m;
  }

  /** a level's mesh holding `cap` shelters (a bigger one replaces the old) */
  private mesh(level: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[level];
    if (old) { this.scene.remove(old); old.dispose(); memory.remove('shelters', old.instanceMatrix.count * 80); }
    const g = shareGeometry(this.geoms[level]);
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    inst.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    const m = new THREE.InstancedMesh(g, this.material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;        // instances span the detail disc
    m.matrixAutoUpdate = false;
    // near: a small shadow caster with the props, out of the reflection probes; far: neither (src/render/lighting)
    m.name = level === 0 ? 'props' : 'detail_shelters';
    memory.add('shelters', cap * 80);
    this.meshes[level] = m;
    this.scene.add(m);
    return m;
  }

  /** the shelters among a chunk's street furniture (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP.busShelter) n++;
    if (!n) {
      if (this.chunks.delete(chunkKey)) this.dirty = true;
      return;
    }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      if (props![i] !== PROP.busShelter) continue;
      const x = props![i + 1], y = props![i + 2];
      const h = shelterHash(x, y);
      out[k * REC] = x; out[k * REC + 1] = y; out[k * REC + 2] = props![i + 3]; out[k * REC + 3] = props![i + 4];
      out[k * REC + 4] = shelterPaint(h);
      out[k * REC + 5] = (h >>> 8) & 0xffff;
      k++;
    }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  /**
   * The ads (none yet: Kobina, 24 Oct 2026, "none to be placed yet"): a texture array of `campaigns` x 6 layers, a
   * campaign's six in SLOT order, each image filling its face (u right, v down as the face is seen). Each shelter shows
   * one campaign, chosen by its place; null or 0 takes them away and every face is blank again.
   */
  setAds(texture: THREE.Texture | null, campaigns: number): void {
    if (texture && campaigns > 0) U.uAds.value = texture;
    this.campaigns = texture ? Math.max(0, Math.floor(campaigns)) : 0;
    this.dirty = true;
  }

  /** shown or hidden with the street's props (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) m.visible = on && m.count > 0;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.near * this.near, f = this.fill;
    // (the view's choice, Quality.viewCull: a shelter's sphere, 3 m round a point 1.3 m up (the roof 4.4 m long, 2.62 m
    // high at its front); the near level casts with the props, so its shadow's reach counts too, the far one none)
    const kept = (a: Float32Array, i: number, l: number) => viewCull.keeps(a[i], a[i + 2] + 1.3, -a[i + 1], 3, l === 0 ? 2.7 : 0);
    // count, so each buffer is big enough before any is written
    f[0] = f[1] = 0;
    for (const a of this.chunks.values()) {
      for (let i = 0; i < a.length; i += REC) {
        if (broken.count && broken.near(a[i], a[i + 1])) continue;
        const dx = a[i] - x, dy = a[i + 1] - y, l = dx * dx + dy * dy < near2 ? 0 : 1;
        if (!kept(a, i, l)) continue;
        f[l]++;
      }
    }
    for (let l = 0; l < 2; l++) if (f[l] > this.meshes[l].instanceMatrix.count) this.mesh(l, Math.ceil(f[l] * 1.5));
    f[0] = f[1] = 0;
    for (const a of this.chunks.values()) {
      for (let i = 0; i < a.length; i += REC) {
        // (one the game knocked down is drawn where its body is: src/game/draw.ts, debrisMesh)
        if (broken.count && broken.near(a[i], a[i + 1])) continue;
        const dx = a[i] - x, dy = a[i + 1] - y, l = dx * dx + dy * dy < near2 ? 0 : 1;
        if (!kept(a, i, l)) continue;
        const m = this.meshes[l], n = f[l]++;
        this.q.setFromAxisAngle(UP, -a[i + 3]);
        this.p.set(a[i], a[i + 2], -a[i + 1]);
        this.m4.compose(this.p, this.q, this.one).toArray(m.instanceMatrix.array, n * 16);
        const c = PAINT_RGB[a[i + 4]], inst = m.geometry.getAttribute('aInst').array as Float32Array;
        inst[n * 4] = c.r; inst[n * 4 + 1] = c.g; inst[n * 4 + 2] = c.b;
        inst[n * 4 + 3] = this.campaigns > 0 ? a[i + 5] % this.campaigns : -1;
      }
    }
    for (let l = 0; l < 2; l++) {
      const m = this.meshes[l];
      m.count = f[l];
      m.visible = this.visible && m.count > 0;
      if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aInst').needsUpdate = true; }
      this.shown[l] = m.count;
    }
  }

  /** triangles a shelter at each level */
  get triangles(): number[] { return this.geoms.map((g) => g.getAttribute('position').count / 3); }
}
