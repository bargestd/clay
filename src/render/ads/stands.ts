// Advert stands, posters and signs of Chale City (Kobina, 16 Dec 2026; docs/worklog/ads-session.md): the billboards on
// their poles (one face, two back to back, three round a pole, the portrait copy, the medium one on two legs), the
// two-faced lattice board, the median lightboxes with their paper flyers, the chalk A-frames on the pavements and the
// street lights' signs, each face carrying one of his pictures (src/render/ads/catalogue.ts).
//
// Every stand's face takes any width and height ("customisable so I can edit it's size to fit an image and vice
// versa"): the pieces are drawn once each (tools/ads/stands.py, pack.py: ads.bin) and resized in the vertex shader. A
// long member (a rail, the catwalk, the face) stretches; a short one (a strut, a lamp, a bracket) moves with its middle
// and keeps its size, so the frame keeps its thickness at any size. A picture is cropped to its face's shape (or
// stretched, the stand's fit).
//
// Which stand is drawn at which level, and every instance's matrix, size, crop and pictures: Rust (wasm/accra-ads), made
// once a stand as it arrives, chosen again on a refresh (the camera moved REFRESH m, a new view, new stands), never a
// frame otherwise; the lists copied into the instance buffers.
//
// At night a board is lit by its own floodlights (FACE_LIGHT_GLSL), drawn as a piece of their own over its face's top
// edge (under the lattice board's): Kobina, 16 Dec 2026, "they should be lit by their lights".
//
// Cost (perf-gate): one program and its shadow program; 16 draws at most (eight pieces x two levels), the near level's
// big pieces shadow casters; the triangles of the near pieces only within Quality.adStands m (the head 1398, the
// lattice board 4483 near, 167 and 1120 far). Downloads ads.bin (812 KB), the stands' own maps (1.8 MB) and the pictures
// at the preset's size (Quality.adPictures: 256 px 330 KB, 512 px 1.0 MB, 1024 px 3.6 MB) after the city is ready.
// With Quality.adStands 0 none of it, and the rule billboards stay the props' plain models.
import * as THREE from 'three';
import init, { Ads } from '../../wasm/ads/accra_ads.js';
import { loadKtx2 } from '../ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../materials';
import { memory } from '../../stream/memory';
import { warmPrograms } from '../warm';
import { viewCull } from '../viewCull';
import { broken } from '../../game/broken';
import { ADS } from './catalogue';
import type { LocalLights } from '../lights';

/** tools/ads/pack.py PIECES */
export const PIECES = ['monohead', 'monopole', 'monobeam', 'double', 'lightbox', 'aframe', 'lampsign', 'floodlamp'] as const;
const NP = PIECES.length;
const LEVELS = 2;
/** the small pieces (their own, shorter ranges) */
const SMALL = new Set(['lightbox', 'aframe', 'lampsign']);
/** the boards' floodlights cast no shadow (a few centimetres of housing over a lit face) */
const NO_SHADOW = new Set(['floodlamp']);
/** wasm/accra-ads ARCH, STAND */
const ARCH = 12;
export const STAND = 16;
const INST = 12;
/** floats a piece of a loose stand (wasm/accra-ads loose): its number, matrix, instance */
const PIECE_LOOSE = 1 + 16 + INST;
/** the bus shelters' advert campaigns (tools/ads/shelters.py CAMPAIGNS), six faces each */
export const SHELTER_CAMPAIGNS = 6;
const REFRESH = 8;
/** the big pieces' far level to FAR m; the small ones near within SMALL_NEAR x the big ones' near, far to FAR_SMALL */
const FAR = 1400;
const SMALL_NEAR = 0.3;
const FAR_SMALL = 260;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;

/** the vertex's resizing (the instance's size: across scale beyond the core, up scale above the face's foot, the core,
 *  the face's foot; and the scale below it). Flags: 1 stretches across, 2 stretches up; else it moves with its anchor */
const SHAPE_GLSL = /* glsl */ `
  attribute vec2 aAnc;
  attribute vec4 aB;
  attribute vec4 aSize;
  attribute vec4 aCrop;
  attribute vec4 aPic;
  float adX(float x) { float a = abs(x); return a <= aSize.z ? x : sign(x) * (aSize.z + (a - aSize.z) * aSize.x); }
  float adY(float y) { return y <= aSize.w ? y * aPic.w : aSize.w * aPic.w + (y - aSize.w) * aSize.y; }
  void adShape(inout vec3 p, inout vec3 n) {
    int fl = int(aB.z + 0.5);
    float x = (fl & 1) != 0 ? adX(p.x) : adX(aAnc.x) + (p.x - aAnc.x);
    float y = (fl & 2) != 0 ? adY(p.y) : adY(aAnc.y) + (p.y - aAnc.y);
    // (a stretched axis's normal divided by its scale there)
    if ((fl & 1) != 0 && abs(p.x) > aSize.z) n.x /= max(aSize.x, 1e-3);
    if ((fl & 2) != 0) n.y /= max(p.y <= aSize.w ? aPic.w : aSize.y, 1e-3);
    n = normalize(n);
    p = vec3(x, y, p.z);
  }
`;

/** a face's light at night (Kobina, 16 Dec 2026: "that even glow is not natural. they should be lit by their lights").
 *  A board on a pole is lit by floodlights on the arms over its top, the lattice board by lamps on its walkway below;
 *  either way a row of lamps about 2.6 m apart (two at least, six at most), a little over a metre out in front, aimed
 *  across the face. Each lamp's light on a point: its beam's share in that direction (a wide flood, brightest along
 *  its aim), times the cosine at which it meets the face. The lamps' optics throw more light to the far part of the
 *  face (Kobina, 16 Dec 2026, on the first, gentler fall: "I still see the even glow ... it's not lit by the lights"):
 *  each lamp throws a cone, bright under it in the face's upper third, the cones' edges showing between the lamps, the
 *  far edge and its corners a few per cent of that, and a little spill round each lamp outside its cone. A lightbox: two tubes behind its poster, through a diffuser, dimmer at its edges and corners.
 *
 *  The face's size in metres is not in the instance: it is read from how the uv runs over the face (its derivatives
 *  against the piece's own resized position, a plane with linear uv), so any width and height the editor gives works.
 *  Cost: face pixels at night only; at most six lamps of a few multiply-adds each, no texture reads. */
const FACE_LIGHT_GLSL = /* glsl */ `
  float adFaceLight(float glow, vec2 uv, vec2 ux, vec2 uy, vec2 px, vec2 py) {
    if (glow > 1.5 && glow < 2.5) {
      float tubes = exp(-pow((uv.x - 0.27) / 0.16, 2.0)) + exp(-pow((uv.x - 0.73) / 0.16, 2.0));
      float e = smoothstep(0.0, 0.14, min(uv.x, 1.0 - uv.x)) * smoothstep(0.0, 0.09, min(uv.y, 1.0 - uv.y));
      return 1.05 * (0.72 + 0.32 * tubes) * mix(0.5, 1.0, e);
    }
    float det = ux.x * uy.y - uy.x * ux.y;
    if (abs(det) < 1e-14) return 0.0;
    float W = abs((px.x * uy.y - py.x * ux.y) / det), H = abs((py.y * ux.x - px.y * uy.x) / det);
    W = clamp(W, 0.3, 40.0); H = clamp(H, 0.3, 20.0);
    // (across from the left, down from the top, m; the lamps' height on that scale, how far out, where they aim)
    float s = uv.x * W, t = uv.y * H;
    bool top = glow < 1.5;
    float lt = top ? -0.45 : H + 0.4, lo = top ? 1.25 : 1.1;
    vec3 ax = normalize(vec3(0.0, (top ? 0.3 : 0.7) * H - lt, lo));
    float n = clamp(floor(W / 2.6 + 0.5), 2.0, 6.0);
    float E = 0.0;
    for (int i = 0; i < 6; i++) {
      if (float(i) >= n) break;
      vec3 v = vec3(s - (float(i) + 0.5) * W / n, t - lt, lo);
      float r = length(v);
      vec3 d = v / r;
      float c = dot(d, ax);
      // (a wide flood, its hot middle along the aim)
      float beam = smoothstep(0.65, 0.96, c) * (1.0 + 1.5 * smoothstep(0.93, 1.0, c));
      float k = lo / r;
      // (the beam, falling off with the distance; and a little spill round the lamp, outside its beam)
      E += beam * k * k * sqrt(k) + 0.08 * k;
    }
    return 1.4 * E;
  }
`;

function standMaterial(shared: SharedUniforms, alb: THREE.Texture, nrm: THREE.Texture, orm: THREE.Texture, pics: THREE.Texture): THREE.MeshStandardMaterial {
  // (a 1 px stand-in as the normal map, so three declares its derivative frame: the array's normals are read instead)
  const dummy = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  dummy.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ normalMap: dummy, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.normalScale.set(1, -1);
  const u = { uAlb: { value: alb }, uNrm: { value: nrm }, uOrm: { value: orm }, uPics: { value: pics } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SHAPE_GLSL}
        varying vec2 vUvA; varying vec4 vB; varying vec4 vCol; varying vec4 vCrop; varying vec3 vPic; varying vec3 vPW; varying vec3 vFP;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 adP = position;
        adShape(adP, objectNormal);`)
      .replace('#include <begin_vertex>', `vec3 transformed = adP;
        vUvA = uv; vB = aB; vCrop = aCrop; vPic = aPic.xyz; vFP = adP;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vCol = aCol;`)
      .replace('#include <common>', `#include <common>
        attribute vec4 aCol;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uAlb, uNrm, uOrm, uPics;
        uniform float uNight;
        varying vec2 vUvA; varying vec4 vB; varying vec4 vCol; varying vec4 vCrop; varying vec3 vPic; varying vec3 vPW; varying vec3 vFP;
        ${STREETLIGHT_GLSL}
        ${FACE_LIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        // (how the face's uv runs over it, for its size in metres at night: taken here, before any branch or discard)
        vec2 adUx = dFdx(vUvA), adUy = dFdy(vUvA), adPx = dFdx(vFP.xy), adPy = dFdy(vFP.xy);
        float adKind = vB.y;
        // (an advert face: its side's picture, cropped about its middle to the face's shape; none: a blank white sheet)
        bool adFace = adKind > 1.5 && adKind < 3.5;
        // (a floodlight's lens: vertex kind 4)
        bool adLens = adKind > 3.5;
        float adSide = vB.x;
        float adLayer = adSide < 0.5 ? vPic.x : vPic.y;
        vec2 adCrop = adSide < 0.5 ? vCrop.xy : vCrop.zw;
        vec3 adC;
        float adGloss = vCol.a;
        if (adKind < 0.5) {
          vec4 t = texture(uAlb, vec3(vUvA, vB.x));
          if (t.a < 0.5) discard;
          adC = t.rgb;
        } else if (adKind < 1.5 || adLens) {
          adC = pow(vCol.rgb, vec3(2.2));
        } else if (adLayer >= 0.0) {
          adC = texture(uPics, vec3(0.5 + (vUvA - 0.5) * adCrop, adLayer)).rgb;
        } else adC = vec3(0.8);
        diffuseColor.rgb *= adC;
        if (adKind > 0.5) diffuseColor.rgb *= mix(1.0, vB.w / 255.0, 0.7);`)
      .replace('#include <roughnessmap_fragment>', `
        vec3 adO = adKind < 0.5 ? texture(uOrm, vec3(vUvA, vB.x)).rgb : vec3(1.0, 0.7, 0.0);
        if (adKind < 0.5) diffuseColor.rgb *= mix(1.0, adO.r, 0.5);
        // (a printed vinyl's sheen, the lightbox's glass a gloss)
        float roughnessFactor = adKind < 0.5 ? adO.g : adKind > 2.5 ? 0.08 : adFace ? 0.55 : mix(0.9, 0.25, adGloss);`)
      .replace('#include <metalnessmap_fragment>', `
        float metalnessFactor = adKind < 0.5 ? adO.b : 0.0;`)
      .replace('#include <normal_fragment_maps>', `
        if (adKind < 0.5) {
          vec3 mapN = texture(uNrm, vec3(vUvA, vB.x)).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) {
          totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;
          // (a board lit by its own lamps, a lightbox from behind its poster: FACE_LIGHT_GLSL)
          if (adFace && vPic.z > 0.5) totalEmissiveRadiance += uNight * adC * adFaceLight(vPic.z, vUvA, adUx, adUy, adPx, adPy);
          // (the lamps that light it: a metal-halide flood's lens, its glow the bloom's)
          if (adLens) totalEmissiveRadiance += uNight * vec3(9.0, 8.2, 6.8);
        }`);
  };
  m.customProgramCacheKey = () => 'ad-stands';
  return m;
}

/** the shadow pass's material: the same resized shape */
function depthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SHAPE_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 n = vec3(0.0, 1.0, 0.0); adShape(transformed, n); }`);
  };
  m.customProgramCacheKey = () => 'ad-stands-depth';
  return m;
}

interface Meta { name: string; w: number; h: number; base: number; core: number; oneSided: boolean; fw: number; fh: number; fz: number; lo: number[]; hi: number[]; tris: number[] }

/** ads.bin (tools/ads/pack.py): the pieces' meshes, each a view of the file's own bytes, and their constants */
function parse(buf: ArrayBuffer): { geoms: THREE.BufferGeometry[]; metas: Meta[] } {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true), nj = dv.getUint32(8, true);
  const h0 = 12 + n * 8;
  const metas = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, h0, nj))) as Meta[];
  let o = h0 + nj; o += (4 - (o % 4)) % 4;
  const geoms: THREE.BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    const nv = dv.getUint32(12 + k * 8, true), ni = dv.getUint32(16 + k * 8, true);
    const f = new THREE.InterleavedBuffer(new Float32Array(buf, o, nv * 12), 12);
    const b = new THREE.InterleavedBuffer(new Uint8Array(buf, o, nv * 48), 48);
    o += nv * 48;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(f, 3, 3));
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 6));
    g.setAttribute('aAnc', new THREE.InterleavedBufferAttribute(f, 2, 8));
    // (layer, kind, flags, occlusion as bytes; r, g, b, gloss as 0..1)
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 4, 40, false));
    g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(b, 4, 44, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
    o += ni * 2; o += (4 - (o % 4)) % 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    geoms.push(g);
  }
  return { geoms, metas };
}

export class AdStands {
  readonly group = new THREE.Group();
  /** pieces in the buffers now: near, far */
  readonly shown = [0, 0];
  private kept: Ads | null = null;
  private mem: WebAssembly.Memory | null = null;
  private readonly early = new Map<number, Float32Array | null>();
  private readonly earlyStands = new Map<number, Float32Array>();
  /** level x PIECES + piece */
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(LEVELS * NP).fill(null);
  private geoms: THREE.BufferGeometry[] = [];
  private mat: THREE.MeshStandardMaterial | null = null;
  private depth: THREE.MeshDepthMaterial | null = null;
  private readonly view = new Float32Array(33);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity; private lastZ = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  /** the pieces' constants (ads.bin's json), for the editor's boxes */
  metas: Meta[] = [];
  /** the placed stands as the game's collision takes them (src/workers/game.worker.ts adsInto), and its version */
  private solidRecs: Float32Array = new Float32Array(0);
  version = 0;
  /** knocked-down stands' pieces at their foot (wasm/accra-ads loose), by where they stood; a few a session */
  private readonly looseOf = new Map<number, Float32Array>();
  /** pieces placed this frame in each debris object's meshes */
  private readonly looseM = new THREE.Matrix4();
  private readonly bodyM = new THREE.Matrix4();
  private readonly one = new THREE.Vector3(1, 1, 1);
  /** the city's light system (main.ts; null with Quality.lights 0): the light the boards send into the street, each
   *  group's under its own owner. Groups held, to send again when what was knocked down changes */
  lights: LocalLights | null = null;
  private readonly keys = new Set<number>();

  /** `near`: Quality.adStands (m of the big pieces' near level); `size`: Quality.adPictures (px) */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: number, private readonly size: number) {
    this.group.name = 'adstands';
    scene.add(this.group);
    broken.onChange(() => {
      if (!this.kept) return;
      const k = broken.knocked();
      if (!k) return;
      const xy = new Float32Array((k.length / 6) * 2);
      for (let i = 0, j = 0; i < k.length; i += 6, j += 2) if (k[i + 5] === 1) { xy[j] = k[i]; xy[j + 1] = k[i + 1]; }
      this.kept.set_gone(xy);
      for (const key of this.keys) this.sendLights(key);
      this.dirty = true;
    });
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const bin = (f: string) => fetch(`${TEX_ROOT}${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
    const [out, geo, st, pc] = await Promise.all([
      init(), bin('ads.bin'),
      loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${TEX_ROOT}stands_${k}.ktx2`), { color: [true, false, false], aniso: 4, repeat: true }),
      loadKtx2(renderer, [`${TEX_ROOT}ads_${this.size}.ktx2`], { color: [true], aniso: 8 }),
    ]);
    this.mem = out.memory;
    const { geoms, metas } = parse(geo);
    this.geoms = geoms; this.metas = metas;
    const arch = new Float32Array(NP * ARCH);
    metas.forEach((m, k) => {
      const dx = m.hi[0] - m.lo[0], dy = m.hi[1] - m.lo[1], dz = m.hi[2] - m.lo[2];
      arch.set([m.w, m.h, m.base, m.core, m.oneSided ? 1 : 0, m.fw, m.fh, m.fz ?? 0, 0.5 * Math.hypot(dx, dy, dz),
        (m.lo[1] + m.hi[1]) / 2, m.hi[1], SMALL.has(m.name) ? 1 : 0], k * ARCH);
    });
    const boards = ADS.map((a, k) => (a.kind === 'billboard' ? k : -1)).filter((k) => k >= 0);
    this.kept = new Ads(arch, new Float32Array(ADS.map((a) => a.aspect)), new Float32Array(boards));
    memory.add('adstands', st.gpuBytes + pc.gpuBytes + 2 * geo.byteLength);
    this.mat = standMaterial(this.shared, st.textures[0], st.textures[1], st.textures[2], pc.textures[0]);
    this.depth = depthMaterial();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    // (one of the near head: the material's program, and its shadow program with it cast)
    const w = this.make(0, 1);
    w.setMatrixAt(0, zero);
    w.count = 1;
    w.visible = true;
    this.warmed = warmPrograms(this.group, [w], true);
    for (const [k, p] of this.early) { this.kept.set(k, p ?? new Float32Array(0)); this.sendLights(k); }
    this.early.clear();
    for (const [k, r] of this.earlyStands) { this.kept.set_stands(k, r); this.sendLights(k); }
    this.earlyStands.clear();
    this.dirty = true;
  }

  /** the bus shelters' posters (src/render/shelters.ts setAds): SHELTER_CAMPAIGNS x 6 layers, at the pictures' size up
   *  to 512 px (a face is 3.5 m at most) */
  async shelterAds(renderer: THREE.WebGLRenderer): Promise<THREE.Texture> {
    const px = Math.min(512, this.size);
    const t = await loadKtx2(renderer, [`${TEX_ROOT}shelterads_${px <= 256 ? 256 : 512}.ktx2`], { color: [true], aniso: 4 });
    memory.add('adstands', t.gpuBytes);
    return t.textures[0];
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('adstands', old.instanceMatrix.count * 112); }
    const m = this.make(k, cap);
    memory.add('adstands', cap * 112);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** an instanced mesh of piece and level `k` (level x PIECES + piece) for `cap` instances: the piece's geometry shared,
   *  its instance buffers its own */
  private make(k: number, cap: number): THREE.InstancedMesh {
    const src = this.geoms[k % NP * 2 + ((k / NP) | 0)];
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * INST), INST).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    g.setAttribute('aCrop', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.setAttribute('aPic', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    g.userData.inst = ib;
    const m = new THREE.InstancedMesh(g, this.mat!, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = 'props';
    // (near: the big pieces cast with the props; the small ones and the far level none)
    m.castShadow = k < NP && !SMALL.has(PIECES[k]) && !NO_SHADOW.has(PIECES[k]);
    m.customDepthMaterial = this.depth!;
    return m;
  }

  /** a road chunk's furniture (Props.set's array), or null: its rule billboards and street lights' signs */
  set(chunkKey: number, props: Float32Array | null): void {
    if (!this.kept) { this.early.set(chunkKey, props); return; }
    if (this.kept.set(chunkKey, props ?? new Float32Array(0))) this.dirty = true;
    this.sendLights(chunkKey);
  }

  /** stands of their own (STAND floats each: wasm/accra-ads), all of a group each time under its key */
  setStands(key: number, recs: Float32Array): void {
    if (!this.kept) { this.earlyStands.set(key, recs); return; }
    if (this.kept.set_stands(key, recs)) this.dirty = true;
    this.sendLights(key);
  }

  /** a group's lights into the light system (wasm/accra-ads lights), or out of it when it has none */
  private sendLights(key: number): void {
    if (!this.lights || !this.kept) return;
    const recs = this.kept.lights(key);
    if (recs.length) this.keys.add(key); else this.keys.delete(key);
    this.lights.set(`ads:${key}`, recs.length ? recs : null);
  }

  /** the placed stands as the game's collision takes them (9 floats each: src/render/gameProps.ts sendGameProps) */
  setSolid(recs: Float32Array): void {
    this.solidRecs = recs;
    this.version++;
  }

  /** a copy for the game worker (it is sent away) */
  solid(): Float32Array { return this.solidRecs.slice(); }

  /** what draws a knocked-down billboard (13) or advert stand (AD_STAND) in the game (src/game/draw.ts drawLoose): the
   *  stand that stood there, its own pieces, frame and pictures, carried by the loose body. The body's record says
   *  where it stood (its size and more: wasm/accra-phys lib.rs knock_loose), and the stands' crate makes that stand at
   *  its foot once (`loose`); each frame its pieces are placed by the body's matrix. Null before the stands are in. */
  debrisMesh(cap: number): THREE.Object3D | null {
    if (!this.kept || !this.mem) return null;
    const g = new THREE.Group();
    g.name = 'adstands-loose';
    const parts: THREE.InstancedMesh[] = [];
    // (the near level of each piece; a legs stand has two poles, so room for two a body)
    for (let k = 0; k < NP; k++) { const m = this.make(k, cap * 3); g.add(m); parts.push(m); }
    memory.add('adstands', NP * cap * 3 * 112);
    const n = new Uint16Array(NP);
    const place = (k: number, at: THREE.Vector3, q: THREE.Quaternion, rec: Float32Array, o: number): void => {
      if (k === 0) n.fill(0);
      const e = rec[o + 8], no = rec[o + 11];
      const key = (Math.round(e * 10) + 500_000) * 1_000_000 + Math.round(no * 10) + 500_000;
      let l = this.looseOf.get(key);
      if (!l) {
        if (this.looseOf.size > 64) this.looseOf.clear();
        l = this.kept!.loose(e, no);
        this.looseOf.set(key, l);
      }
      this.bodyM.compose(at, q, this.one);
      for (let i = 0; i + PIECE_LOOSE <= l.length; i += PIECE_LOOSE) {
        const p = l[i], m = parts[p], j = n[p];
        if (j >= m.instanceMatrix.count) continue;
        n[p]++;
        this.looseM.fromArray(l, i + 1).premultiply(this.bodyM);
        this.looseM.toArray(m.instanceMatrix.array as Float32Array, j * 16);
        ((m.geometry.userData.inst as THREE.InstancedInterleavedBuffer).array as Float32Array).set(l.subarray(i + 17, i + PIECE_LOOSE), j * INST);
      }
    };
    const count = (k: number): void => {
      if (k === 0) n.fill(0);
      for (let p = 0; p < NP; p++) {
        const m = parts[p], c = n[p], ib = m.geometry.userData.inst as THREE.InstancedInterleavedBuffer;
        m.count = c;
        m.visible = c > 0;
        if (!c) continue;
        m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, c * 16); m.instanceMatrix.needsUpdate = true;
        ib.clearUpdateRanges(); ib.addUpdateRange(0, c * INST); ib.needsUpdate = true;
      }
    };
    g.userData = { cap, place, count };
    return g;
  }

  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** once a frame: the camera (three's axes); a refresh only when due */
  update(p: THREE.Vector3): void {
    if (this.warmed?.()) this.warmed = null;
    const kept = this.kept;
    if (!kept || !this.mem) return;
    if (!this.dirty && Math.abs(p.x - this.lastX) < REFRESH && Math.abs(p.z - this.lastZ) < REFRESH && Math.abs(p.y - this.lastY) < REFRESH
      && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = p.x; this.lastY = p.y; this.lastZ = p.z;
    this.cullVersion = viewCull.version;
    viewCull.pack(this.view, 0);
    kept.select(this.view, p.x, p.y, p.z, this.near, FAR, this.near * SMALL_NEAR, FAR_SMALL);
    const buf = this.mem.buffer;
    this.shown[0] = this.shown[1] = 0;
    for (let k = 0; k < NP * LEVELS; k++) {
      const n = kept.count(k);
      let m = this.meshes[k];
      if (n && (!m || n > m.instanceMatrix.count)) m = this.mesh(k, Math.max(16, Math.ceil(n * 1.5)));
      if (!m) continue;
      m.count = n;
      m.visible = this.visible && n > 0;
      this.shown[(k / NP) | 0] += n;
      if (!n) continue;
      (m.instanceMatrix.array as Float32Array).set(new Float32Array(buf, kept.mats_ptr(k), n * 16));
      const ib = m.geometry.userData.inst as THREE.InstancedInterleavedBuffer;
      (ib.array as Float32Array).set(new Float32Array(buf, kept.insts_ptr(k), n * INST));
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
      ib.clearUpdateRanges(); ib.addUpdateRange(0, n * INST); ib.needsUpdate = true;
    }
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
  get total(): number { return this.kept?.total() ?? 0; }
}
