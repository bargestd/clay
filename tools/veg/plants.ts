// The plant playground (tools/veg/plants.html; Kobina, 11 Dec 2026: "make a play ground for the plants ... check
// ez-tree for options ... what I want the most is great bark and leaves textures and texture setup which ez tree does
// very well"; later that day: "the play ground is not clay-like ... make the tree specie dropdown not scroll with the
// other settings", "I want to be able to view the LODs, imposters, billboards", "view other trees we support in the
// playground even if we can't customise them like Eden Tree").
//
// Eden Tree is ours: the Rust generator (wasm/accra-trees ez.rs: EZ-Tree's options, presets and random numbers, ported,
// with a root base of our own), grown in the page; the bark a photo scan on whole tubes or on our half tube turned to
// the camera; the leaves photo twigs on EZ-Tree's cards (one quad or two crossed, base on the branch, alpha tested,
// rounded normals), lit through from behind, in EZ-Tree's wind. Its levels of detail are ez.rs's LODS (the same table
// the bake writes), its impostor and billboard src/render/treeImpostor.ts, baked here from the tree as it stands.
// The game's other trees (trees.bin, ours from before; models.bin, spiderbench's) are drawn by the game's own code
// (src/render/vegetation.ts, one tree the way it draws a knocked-down one), as they are: looked at, not edited.
//
//   ?subject=eden:<preset> | game:<1 ours | 0 spiderbench>:<slot>   (?preset=<name> for eden)   ?seed=N
//   ?mode=full|near|mid|far|impostor|billboard|lineup|distance   ?dist=m (distance)   ?field=N (an N x N field, to time)
//   ?bark=<set>   ?leaf=<set>   ?view=tree|near|bark|crown|top|under|foot   ?sun=deg   ?panel=0   ?auto=1   ?t=seconds
//   ?az=deg (the view from round the tree)   ?wire=1   ?shadow=0 (no shadows: tools/veg/plantcost.mjs)
// The panel: tools/veg/PlantsPanel.tsx. Shots: node tools/veg/plantshot.mjs. Dev only; not shipped.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import init, { grow_ez } from '../../src/wasm/trees/accra_trees.js';
import { IMPOSTOR_OUT, IMPOSTOR_PARS, IMPOSTOR_PASS, bakeImpostor, impostorMesh, type Impostor } from '../../src/render/treeImpostor';
import { PlantsPanel } from './PlantsPanel';

await init();
const q = new URLSearchParams(location.search);

// ---------------------------------------------------------------- options (EZ-Tree's options.js, and ours)
type PerLevel = Record<string, number>;
export interface Opts {
  seed: number; type: 'deciduous' | 'evergreen';
  bark: { type: string; set?: string; tint: number; flatShading: boolean; textured: boolean; textureScale: { x: number; y: number } };
  branch: { levels: number; angle: PerLevel; children: PerLevel; force: { direction: { x: number; y: number; z: number }; strength: number };
    gnarliness: PerLevel; length: PerLevel; radius: PerLevel; sections: PerLevel; segments: PerLevel; start: PerLevel; taper: PerLevel; twist: PerLevel };
  leaves: { type: string; set?: string; tint: number; billboard: 'single' | 'double'; angle: number; count: number; start: number; size: number; sizeVariance: number; alphaTest: number; roundedNormals?: boolean };
  ours?: { half: number; sectionStride: number; segmentFactor: number; leafStride: number; leafScale: number; through: number; wind: number; tiles: number };
  /** the root base (ours): ez.rs OPT_FLARE .. OPT_ROOT_R */
  foot?: { flare: number; flareH: number; lobes: number; lobeAmp: number; lobeSharp: number; roots: number; rootLen: number; rootR: number };
  /** the clear trunk: the height its first branch comes at, along the trunk (ez.rs OPT_CLEAR); 0: EZ-Tree's start */
  trunk?: { clear: number };
  /** saved from the playground (tools/veg/plantsizes.py leaves an edited medium or small as it is) */
  edited?: boolean;
}
export const PRESETS = Object.fromEntries(Object.entries(import.meta.glob('./plants/presets/*.json', { eager: true, import: 'default' }))
  .map(([k, v]) => [k.split('/').pop()!.replace('.json', ''), v as Opts]));
/** a species' sizes, as EZ-Tree names its presets (<species>_large, _medium, _small; ours since 11 Dec 2026,
 *  tools/veg/plantsizes.py): the preset's species and size, or the preset itself where it has no sizes */
export const SIZES = ['large', 'medium', 'small'] as const;
export const speciesOf = (name: string): { base: string; size: string | null } => {
  const m = /^(.*)_(large|medium|small)$/.exec(name);
  return m ? { base: m[1], size: m[2] } : { base: name, size: null };
};
/** a preset by name, an old name of ours (accra_mango, before the sizes) taken as its large */
const presetName = (name: string) => (name in PRESETS ? name : `${name}_large` in PRESETS ? `${name}_large` : 'oak_large');
const OURS = { half: 0, sectionStride: 1, segmentFactor: 1, leafStride: 1, leafScale: 1, through: 1, wind: 1, tiles: 1 };
const FOOT = { flare: 0.4, flareH: 1.0, lobes: 0, lobeAmp: 0, lobeSharp: 2, roots: 0, rootLen: 5, rootR: 0.3 };
function fill(o: Opts): Opts {
  o.ours = { ...OURS, ...(o.ours ?? {}) };
  o.foot = { ...FOOT, ...(o.foot ?? {}) };
  o.trunk = { clear: 0, ...(o.trunk ?? {}) };
  if (o.leaves.roundedNormals === undefined) o.leaves.roundedNormals = true;
  for (const k of ['angle', 'children', 'gnarliness', 'length', 'radius', 'sections', 'segments', 'start', 'taper', 'twist'] as const)
    for (let l = 0; l < 4; l++) (o.branch[k] as PerLevel)[l] ??= 0;
  return o;
}

/** the flat array ez.rs reads (OPT_*) */
function flat(o: Opts): Float32Array {
  const a = new Float32Array(71), b = o.branch, L = (r: PerLevel, at: number) => { for (let l = 0; l < 4; l++) a[at + l] = r[l] ?? 0; };
  a[0] = o.seed; a[1] = o.type === 'evergreen' ? 1 : 0; a[2] = b.levels;
  L(b.angle, 3); L(b.children, 7);
  a[11] = b.force.direction.x; a[12] = b.force.direction.y; a[13] = b.force.direction.z; a[14] = b.force.strength;
  L(b.gnarliness, 15); L(b.length, 19); L(b.radius, 23); L(b.sections, 27); L(b.segments, 31); L(b.start, 35); L(b.taper, 39); L(b.twist, 43);
  const lv = o.leaves;
  a[47] = lv.angle; a[48] = lv.count; a[49] = lv.start; a[50] = lv.size; a[51] = lv.sizeVariance; a[52] = lv.billboard === 'double' ? 1 : 0; a[53] = lv.roundedNormals ? 1 : 0;
  a[54] = o.bark.textureScale.x; a[55] = o.bark.textureScale.y;
  const u = o.ours!, f = o.foot!;
  a[56] = u.half; a[57] = u.sectionStride; a[58] = u.segmentFactor; a[59] = u.leafStride; a[60] = u.leafScale;
  a[61] = f.flare; a[62] = f.flareH; a[63] = f.lobes; a[64] = f.lobeAmp; a[65] = f.lobeSharp; a[66] = f.roots; a[67] = f.rootLen; a[68] = f.rootR;
  a[70] = o.trunk!.clear;
  return a;
}

// ---------------------------------------------------------------- textures from the drive (/arx: tools/vite.veg.config.ts)
interface BarkSet { color: string; normal?: string; rough?: string; arm?: string }
interface LeafSet { color: string; alpha?: string; normal?: string; rough?: string; arm?: string }
const files: string[] = await (await fetch('/arx-list/textures')).json().catch(() => []);
const has = (f: string) => files.includes(f);
export const BARKS: Record<string, BarkSet> = {}, LEAVES: Record<string, LeafSet> = {};
for (const f of files) {
  let m = /^textures\/ez-tree\/bark\/(Bark\d+)_Color\.jpg$/.exec(f);
  if (m) BARKS[`ez:${m[1]}`] = { color: f, normal: f.replace('_Color', '_NormalGL'), rough: f.replace('_Color', '_Roughness') };
  m = /^textures\/ez-tree\/leaves\/(\w+)\.png$/.exec(f);
  if (m) LEAVES[`ez:${m[1]}`] = { color: f };
  // (twig cards from photo leaves or photo twigs: tools/veg/twigs.py)
  m = /^textures\/twigs\/(\w+)_color\.png$/.exec(f);
  if (m) LEAVES[`twig:${m[1]}`] = { color: f, normal: has(f.replace('_color', '_normal')) ? f.replace('_color', '_normal') : undefined };
  // (Poly Haven: a bark scan's own, or a model's trunk/branches; a model's leaves)
  m = /^textures\/polyhaven\/(\w+)\/\1_(?:(\w+?)_)?diff_2k\.jpg$/.exec(f);
  if (m) {
    const id = m[1], part = m[2] ?? '', key = `ph:${id}${part ? '/' + part : ''}`, pre = f.replace('diff_2k.jpg', '');
    const set = { color: f, normal: has(pre + 'nor_gl_2k.jpg') ? pre + 'nor_gl_2k.jpg' : undefined, rough: has(pre + 'rough_2k.jpg') ? pre + 'rough_2k.jpg' : undefined,
      arm: has(pre + 'arm_2k.jpg') ? pre + 'arm_2k.jpg' : undefined };
    // (a model's own textures are UV atlases, not tileable: only bark scans, and a model's trunk or branches)
    if (part === 'leaves' || part === 'leaf') LEAVES[key] = { ...set, alpha: has(pre + 'alpha_2k.png') ? pre + 'alpha_2k.png' : undefined };
    else if (/bark|sycamore/.test(id) || /^(branch|branches|trunk)$/.test(part)) BARKS[key] = set;
  }
}
const loader = new THREE.TextureLoader();
const texCache = new Map<string, Promise<THREE.Texture>>();
function tex(path: string | undefined, srgb: boolean, wrap: boolean): Promise<THREE.Texture> | null {
  if (!path) return null;
  const k = `${path}|${srgb}|${wrap}`;
  let p = texCache.get(k);
  if (!p) {
    p = loader.loadAsync('/arx/' + path).then((t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
      return t;
    });
    texCache.set(k, p);
  }
  return p;
}
const barkOf = (o: Opts, now?: string) => (o.bark.set && o.bark.set in BARKS ? o.bark.set : `ez:${o.bark.type}` in BARKS ? `ez:${o.bark.type}` : now ?? Object.keys(BARKS)[0]);
const leafOf = (o: Opts, now?: string) => (o.leaves.set && o.leaves.set in LEAVES ? o.leaves.set : `ez:${o.leaves.type}` in LEAVES ? `ez:${o.leaves.type}` : now ?? Object.keys(LEAVES)[0]);

// ---------------------------------------------------------------- the scene
const canvas = document.getElementById('pg-view') as HTMLCanvasElement;
const panelOn = q.get('panel') !== '0';
if (!panelOn) document.body.classList.add('pl-nopanel');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// (?shadow=0: no shadow map, for timing trees against each other on equal terms: the game's copies cast none here)
if (q.get('shadow') === '0') renderer.shadowMap.enabled = false;
const scene = new THREE.Scene();
const skyTop = new THREE.Color(0.32, 0.52, 0.82), skyHorizon = new THREE.Color(0.78, 0.84, 0.88);
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec3 vP; void main() { float h = normalize(vP).y; gl_FragColor = vec4(mix(vec3(0.78, 0.84, 0.88), vec3(0.32, 0.52, 0.82), pow(max(h, 0.0), 0.6)), 1.0); }',
}));
scene.add(sky);
scene.fog = new THREE.Fog(0xc4d2dc, 600, 4000);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xb8d4ee, 0x4a4030, 1.15);
scene.add(hemi);
const ground = new THREE.Mesh(new THREE.CircleGeometry(3000, 64), new THREE.MeshStandardMaterial({ color: 0x5c5a38, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 9000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotate = q.get('auto') === '1';
controls.autoRotateSpeed = 0.6;
function fit(): void {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', fit);

// ---------------------------------------------------------------- materials
const U = { uTime: { value: Number(q.get('t') ?? 0) }, uWind: { value: 1 }, uThrough: { value: 1 },
  uSunDir: { value: new THREE.Vector3() }, uSunLocal: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() } };

/** a half tube turned about its axis to face `eye` (tree-local): s from -1 to 1 across it (the same winding as a whole
 *  tube's, which goes from x towards z round y) */
const HALF_TUBE_GLSL = /* glsl */ `
  #ifdef USE_INSTANCING
  #define TREE_M (modelMatrix * instanceMatrix)
  #else
  #define TREE_M modelMatrix
  #endif
  #define CAM_LOCAL ((inverse(TREE_M) * vec4(cameraPosition, 1.0)).xyz)
  #ifndef HALF_OUT
  #define HALF_OUT(f, s, t)
  #endif
  // (the half tube's edges on the round where the eye's lines graze it, acos(r / distance) either side of the way to the
  // eye, not a quarter turn: up close a quarter turn is behind those lines and the tube drew narrower than a whole one,
  // a step where the trunk meets its whole-tube foot; far off the two are the same)
  // (the root base, aBase.x 2: a half tube of the trunk's own columns (ez.rs foot_half), its lobes drawn where they
  // show: its two edge vertices at the furthest any lobe reaches on that side, the crests at th = (2 pi m - 0.7) / L
  // from the ring's own x towards its z, so the outline shows every fin as it turns past; the rest the flared round,
  // its lobes' shading laid in each pixel by the bark's fragment shader (aFoot: lobe height, its rise and the radius's
  // rise per metre up, lobes; sharpness in aBase.w))
  attribute vec4 aFoot;
  #define HALF_TUBE(eye) if (aBase.x > 0.5) { \
    vec3 d_ = normalize(aDir), v_ = (eye) - aAxis.xyz; v_ -= d_ * dot(v_, d_); float l_ = length(v_); \
    vec3 f_ = l_ > 1e-5 ? v_ / l_ : aAcross.xyz, s_ = cross(f_, d_); \
    float sp_ = acos(clamp(aAxis.w / max(l_, 1e-5), 0.0, 1.0)); \
    float t_ = aAcross.w * sp_; \
    vec3 rd_ = s_ * sin(t_) + f_ * cos(t_); objectNormal = rd_; float R_ = aAxis.w; \
    if (aBase.x > 1.5 && abs(aAcross.w) > 0.999 && aFoot.w > 0.5 && aFoot.x > 0.0) { \
      vec3 rx_ = normalize(aAcross.xyz - d_ * dot(aAcross.xyz, d_)), rz_ = cross(rx_, d_); float e_ = R_; \
      for (int m_ = 0; m_ < 12; m_++) { if (float(m_) >= aFoot.w) break; \
        float c_ = (6.2831853 * float(m_) - 0.7) / aFoot.w; \
        e_ = max(e_, (R_ + aFoot.x) * dot(rx_ * cos(c_) + rz_ * sin(c_), rd_)); } \
      R_ = e_; \
    } \
    bP = aAxis.xyz + rd_ * R_; \
    HALF_OUT(f_, s_, t_) }
`;

/** the bark: a scan on whole tubes, or on half tubes turned to the camera about their axis, their bark laid by the true
 *  angle round the axis (so it stays on the wood as the camera goes round) */
function barkMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uImpPass: IMPOSTOR_PASS });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aAxis; attribute vec3 aDir; attribute vec4 aAcross; attribute vec4 aBase;
      ${IMPOSTOR_PARS}
      varying vec3 vHF; varying vec3 vHSd; varying vec3 vHFv; varying vec3 vHSv; varying float vHS;
      #define HALF_OUT(f, s, t) vHF = f; vHSd = s; vHFv = normalMatrix * f; vHSv = normalMatrix * s; vHS = t;
      ${HALF_TUBE_GLSL}
      varying vec4 vFoot; varying vec2 vFoot2; varying vec3 vBDv; varying vec3 vBN; varying vec3 vBNv; varying vec3 vBD; varying vec3 vBR; varying vec2 vBUv; varying float vBHalf; varying float vBWraps;`)
      .replace('#include <beginnormal_vertex>', `
      vec3 objectNormal = normal; vec3 bP = position;
      vHS = 0.0;
      HALF_TUBE(CAM_LOCAL)
      vBN = objectNormal; vBNv = normalMatrix * objectNormal; vFoot = aBase.x > 1.5 ? vec4(aFoot.x, aAxis.w, aFoot.w, aBase.w) : vec4(0.0, 1.0, 0.0, 1.0); vFoot2 = aFoot.yz; vBDv = normalMatrix * aDir; vBD = aDir; vBR = aAcross.xyz; vBUv = uv; vBHalf = aBase.x; vBWraps = aBase.y;
      #ifdef USE_TANGENT
      vec3 objectTangent = vec3( tangent.xyz );
      #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${IMPOSTOR_PARS}
      varying vec4 vFoot; varying vec2 vFoot2; varying vec3 vBDv; varying vec3 vBN; varying vec3 vBNv; varying vec3 vBD; varying vec3 vBR; varying vec2 vBUv; varying float vBHalf; varying float vBWraps;
      varying vec3 vHF; varying vec3 vHSd; varying vec3 vHFv; varying vec3 vHSv; varying float vHS;
      vec2 bUv; vec2 bGx; vec2 bGy; vec3 bN;
      // (the share of the way round the wood at angle th from the ring's x: by the outline's length, so a lobe's rise
      // and fall each add its height (vFoot.x) and the bark goes over a buttress fin instead of smearing across it; a
      // whole turn is still 1, so the bark closes on itself, and with no lobes it is th / tau, the trunk's own)
      float footU(float th) {
        float A = vFoot.x, R = max(vFoot.y, 1e-4), L = vFoot.z, k = max(vFoot.w, 0.5);
        if (L < 0.5 || A <= 0.0) return th / 6.2831853;
        float ph = L * th + 0.7, n = floor((ph + 3.14159265) / 6.2831853), ps = ph - n * 6.2831853;
        float lb = pow(max(0.5 + 0.5 * cos(ps), 1e-5), k);
        return (th * R + A * (2.0 * n + (ps < 0.0 ? lb : 2.0 - lb))) / (6.2831853 * R + 2.0 * A * L);
      }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        // (the bark's place: round the axis by the true angle on a half tube, its derivatives from whichever of two angles
        // a half turn apart is far from its seam, so no line of a coarse mip runs down the wood)
        bUv = vBUv;
        if (vBHalf > 0.5) {
          // (the round normal at this place across the half tube, rebuilt here: a ribbon's corners' normals would
          // interpolate through nothing)
          float t = clamp(vHS, -3.14159, 3.14159);
          bN = normalize(vHSv * sin(t) + vHFv * cos(t));
          vec3 d = normalize(vBD), r = normalize(vBR - d * dot(vBR, d)), s = cross(d, r), n = normalize(vHSd * sin(t) + vHF * cos(t));
          float x = dot(n, r), y = dot(n, s);
          float a1 = atan(y, x), a2 = atan(-y, -x);
          if (vBHalf > 1.5 && vFoot.z > 0.5 && vFoot.x > 0.0) {
            // (the foot's lobes in this pixel, at its true angle round the wood (th = -a1, the generator's way): the
            // surface's slope round (the lobe's) and up (the flare's and the lobe's rise), its normal taken to the view
            // by the half tube's own frame)
            float A = vFoot.x, R = max(vFoot.y, 1e-4), L = vFoot.z, k = max(vFoot.w, 0.5), th = -a1;
            float c = max(0.5 + 0.5 * cos(L * th + 0.7), 1e-5), lb = pow(c, k), dl = k * pow(c, k - 1.0) * (-0.5 * L * sin(L * th + 0.7));
            vec3 pt = cross(n, d) * (R + A * lb) + n * (A * dl), ph = d + n * (vFoot2.y + vFoot2.x * lb);
            vec3 no = cross(ph, pt); no = dot(no, n) < 0.0 ? -no : no; no = normalize(no);
            bN = normalize(vHFv * dot(no, vHF) + vHSv * dot(no, vHSd) + normalize(vBDv) * dot(no, d));
          }
          bUv.x = (0.5 - footU(-a1)) * vBWraps;
          float u2 = (0.5 - footU(-a2)) * vBWraps;
          bool near = abs(a1) > 1.5707963;
          bGx = vec2(near ? dFdx(u2) : dFdx(bUv.x), dFdx(bUv.y)); bGy = vec2(near ? dFdy(u2) : dFdy(bUv.x), dFdy(bUv.y));
        } else { bGx = dFdx(bUv); bGy = dFdy(bUv); }
      }`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        diffuseColor *= textureGrad(map, bUv, bGx, bGy);
      #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
      #ifdef USE_ROUGHNESSMAP
        roughnessFactor *= textureGrad(roughnessMap, bUv, bGx, bGy).g;
      #endif`)
      .replace('#include <aomap_fragment>', '')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${IMPOSTOR_OUT}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vBHalf > 0.5) { normal = bN; nonPerturbedNormal = bN; }')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        { vec3 mapN = textureGrad(normalMap, bUv, bGx, bGy).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 T = q1p * bGx.x + q0p * bGy.x, B = q1p * bGx.y + q0p * bGy.y;
          float det = max(dot(T, T), dot(B, B)), sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(T * (mapN.x * sc) + B * (mapN.y * sc) + normal * mapN.z); }
      #endif`);
  };
  m.customProgramCacheKey = () => 'plants-bark';
  return m;
}

/** the leaves: EZ-Tree's leaf material (a photo cut-out, both sides, alpha tested, its wind), with light through the
 *  leaf from behind, and its rounded normals kept on the back face */
function leafMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, metalness: 0, alphaTest: 0.5, dithering: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uImpPass: IMPOSTOR_PASS });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime; uniform float uWind; attribute vec4 aLeafBase;
      ${IMPOSTOR_PARS}
      vec3 lmod(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 lmod(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 lperm(vec4 x) { return lmod(((x * 34.0) + 1.0) * x); }
      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx), g = step(x0.yzx, x0.xyz), l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy), x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy;
        i = lmod(i);
        vec4 p = lperm(lperm(lperm(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857; vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw), s0 = floor(b0) * 2.0 + 1.0, s1 = floor(b1) * 2.0 + 1.0, sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
        vec4 norm = 1.79284291400159 - 0.85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 mm = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0); mm = mm * mm;
        return 42.0 * dot(mm * mm, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
      }`)
      .replace('#include <project_vertex>', `
        // (EZ-Tree's wind: a leaf swings from its base, by its own place in the noise)
        vec4 mvPosition = vec4(transformed, 1.0);
        float wo = 6.28 * snoise(aLeafBase.xyz / 70.0);
        float f = 0.5;
        mvPosition.xyz += vec3(0.5, 0.0, 0.5) * uWind * uv.y * (0.5 * sin(uTime * f + wo) + 0.3 * sin(2.0 * uTime * f + 1.3 * wo) + 0.2 * sin(5.0 * uTime * f + 1.5 * wo));
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uThrough; uniform vec3 uSunDir; uniform vec3 uSunCol; ${IMPOSTOR_PARS}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${IMPOSTOR_OUT}`)
      .replace('#include <alphatest_fragment>', `{
          // (a card seen edge on is a smear of its texture: it thins away as it turns side on, and is gone before it smears)
          vec3 gN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= smoothstep(0.12, 0.32, abs(dot(gN, normalize(vViewPosition))));
        }
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { // light through the leaf: the sun behind it, seen through it, yellower
          vec3 V = normalize(vViewPosition), L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          float vl = clamp(dot(-V, L), 0.0, 1.0);
          float thr = pow(vl, 4.0) * 1.6 + vl * 0.25;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * uSunCol * RECIPROCAL_PI * thr * uThrough;
        }`);
  };
  m.customProgramCacheKey = () => 'plants-leaf';
  return m;
}
const barkMat = barkMaterial(), leafMat = leafMaterial();
const barkDepth = (() => {
  // (in the sun's shadow map a half tube faces the sun, so its shadow is as wide as the branch)
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = (sh) => {
    sh.uniforms.uSunLocal = U.uSunLocal;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aAxis; attribute vec3 aDir; attribute vec4 aAcross; attribute vec4 aBase; uniform vec3 uSunLocal;
      ${HALF_TUBE_GLSL}`).replace('#include <begin_vertex>', 'vec3 objectNormal = normal; vec3 bP = position; HALF_TUBE((inverse(TREE_M) * vec4(uSunLocal, 1.0)).xyz) vec3 transformed = bP;');
  };
  dm.customProgramCacheKey = () => 'plants-bark-depth';
  return dm;
})();
const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide });

// ---------------------------------------------------------------- Eden Tree: grown, as a specimen (bark + leaves)
interface Grown { bark: THREE.BufferGeometry; leaf: THREE.BufferGeometry; bounds: number[]; ms: number }
/** the tree in `o` at a level of detail (-1: the options as given; 0 near, 1 mid, 2 far: ez.rs LODS) */
function growGeo(o: Opts, lod: number): Grown {
  const t0 = performance.now();
  const g = grow_ez(flat(o), lod);
  const ms = performance.now() - t0;
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(g.bark_pos(), 3));
  bg.setAttribute('normal', new THREE.BufferAttribute(g.bark_nrm(), 3));
  bg.setAttribute('uv', new THREE.BufferAttribute(g.bark_uv(), 2));
  bg.setAttribute('aAxis', new THREE.BufferAttribute(g.bark_axis(), 4));
  bg.setAttribute('aDir', new THREE.BufferAttribute(g.bark_dir(), 3));
  bg.setAttribute('aAcross', new THREE.BufferAttribute(g.bark_across(), 4));
  bg.setAttribute('aBase', new THREE.BufferAttribute(g.bark_base(), 4));
  bg.setAttribute('aFoot', new THREE.BufferAttribute(g.bark_foot(), 4));
  bg.setIndex(new THREE.BufferAttribute(g.bark_idx(), 1));
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(g.leaf_pos(), 3));
  lg.setAttribute('normal', new THREE.BufferAttribute(g.leaf_nrm(), 3));
  const uv = g.leaf_uv(), base = g.leaf_base();
  // (an atlas of n x n leaves: each leaf one of them, by its place)
  const tiles = Math.max(1, Math.round(o.ours!.tiles));
  if (tiles > 1) {
    for (let i = 0; i < uv.length / 2; i++) {
      const h = Math.abs(Math.sin(base[i * 4] * 12.9898 + base[i * 4 + 1] * 78.233 + base[i * 4 + 2] * 37.719) * 43758.5453) % 1;
      const k = Math.floor(h * tiles * tiles), tx = k % tiles, ty = Math.floor(k / tiles);
      uv[i * 2] = (tx + uv[i * 2]) / tiles; uv[i * 2 + 1] = (ty + uv[i * 2 + 1]) / tiles;
    }
  }
  lg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  lg.setAttribute('aLeafBase', new THREE.BufferAttribute(base, 4));
  lg.setIndex(new THREE.BufferAttribute(g.leaf_idx(), 1));
  const bounds = Array.from(g.bounds());
  g.free();
  bg.computeBoundingSphere(); lg.computeBoundingSphere();
  return { bark: bg, leaf: lg, bounds, ms };
}
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count / 3 : 0);

class Specimen {
  readonly group = new THREE.Group();
  readonly bark: THREE.Mesh;
  readonly leaf: THREE.Mesh;
  constructor(public grown: Grown, count = 0) {
    this.bark = count ? new THREE.InstancedMesh(grown.bark, barkMat, count) : new THREE.Mesh(grown.bark, barkMat);
    this.leaf = count ? new THREE.InstancedMesh(grown.leaf, leafMat, count) : new THREE.Mesh(grown.leaf, leafMat);
    for (const m of [this.bark, this.leaf]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
    this.bark.customDepthMaterial = barkDepth; this.leaf.customDepthMaterial = leafDepth;
    this.group.add(this.bark, this.leaf);
  }
  get tris(): [number, number] { return [tris(this.grown.bark), tris(this.grown.leaf)]; }
  dispose(): void { this.grown.bark.dispose(); this.grown.leaf.dispose(); this.group.removeFromParent(); }
}

// ---------------------------------------------------------------- the game's trees, drawn by the game's own code
type VegMod = typeof import('../../src/render/vegetation');
type Veg = InstanceType<VegMod['Vegetation']>;
const gameVeg: Record<number, Promise<Veg | null>> = {};
/** the game's vegetation for `ours` (trees.bin) or spiderbench's (models.bin), High's settings, loaded once */
function vegOf(ours: number): Promise<Veg | null> {
  return gameVeg[ours] ??= (async () => {
    const [m, { getQuality }] = await Promise.all([import('../../src/render/vegetation'), import('../../src/core/quality')]);
    const qq = { ...getQuality(new URLSearchParams('q=high')), vegTrees: ours };
    const shared = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) },
      uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 1e5 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
    const v = new m.Vegetation({ renderer, scene, camera, q: qq, shared: shared as never, sun: () => sun, hemi, top: { value: skyTop }, horizon: { value: skyHorizon },
      env: () => 1, sceneTarget: () => null, season: 0.4, layer: 0, canopy: null });
    await v.load();
    return v.ready ? v : null;
  })();
}
/** the game's species slots (src/veg/species.ts: VEG_SPECIES, two trees a species), by what they stand for */
export const GAME_SLOTS: { slot: number; ours: string; spider: string }[] = [
  { slot: 0, ours: 'neem', spider: 'street' }, { slot: 1, ours: 'Indian almond', spider: 'street (b)' },
  { slot: 2, ours: 'khaya (mahogany)', spider: 'park' }, { slot: 3, ours: 'ceiba (silk cotton)', spider: 'park (b)' },
  { slot: 4, ours: 'flamboyant', spider: 'elm' }, { slot: 5, ours: 'rain tree', spider: 'elm (b)' },
  { slot: 6, ours: 'mango', spider: 'small' }, { slot: 7, ours: 'orange', spider: 'small (b)' },
  { slot: 8, ours: 'casuarina', spider: 'conifer' }, { slot: 9, ours: 'masquerade', spider: 'conifer (b)' },
  { slot: 12, ours: 'coconut palm', spider: 'palm' }, { slot: 14, ours: 'royal palm', spider: 'royal palm' },
];
/** a game tree's copy, `n` of them in a field (spacing `gap`), the game's own drawing of it */
async function gameTree(ours: number, slot: number, n: number, gap: number): Promise<{ obj: THREE.Object3D; veg: Veg } | null> {
  const v = await vegOf(ours);
  if (!v) return null;
  const sp = slot >> 1, bit = slot & 1;
  // (the look: species, tone 0, height class 1 (as tall as its model), and which of the two trees; the third byte the
  // width class 3, no bend)
  const look = sp | (1 << 6) | (bit << 8);
  const obj = v.debris(look, Math.max(1, n * n));
  if (!obj) return null;
  const rec = new Float32Array(12), qq = new THREE.Quaternion(), at = new THREE.Vector3();
  rec[8] = 1; rec[11] = 3 | (bit << 8);
  const side = Math.max(1, n), o = (side - 1) / 2;
  for (let k = 0; k < side * side; k++) {
    at.set(((k % side) - o) * gap, 0, (Math.floor(k / side) - o) * gap);
    (obj.userData.place as (k: number, at: THREE.Vector3, q: THREE.Quaternion, rec: Float32Array, o: number) => void)(k, at, qq, rec, 0);
  }
  (obj.userData.count as (n: number) => void)(side * side);
  return { obj, veg: v };
}

// ---------------------------------------------------------------- the state the panel shows and changes
export type Mode = 'full' | 'near' | 'mid' | 'far' | 'impostor' | 'billboard' | 'lineup' | 'distance';
export const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'full', label: 'As set', hint: 'The tree as the options give it (the panel\'s meshing included)' },
  { value: 'near', label: 'LOD near', hint: 'The near rung: every ring and leaf' },
  { value: 'mid', label: 'LOD mid', hint: 'Every 2nd ring, 60% of the sides, every 3rd leaf (1.55x as big), branches thinner than 10% of the trunk dropped' },
  { value: 'far', label: 'LOD far', hint: 'Every 4th ring, 40% of the sides, every 8th leaf (2.4x, single cards), branches under 22% dropped' },
  { value: 'impostor', label: 'Impostor', hint: 'One quad facing the camera, painted from 8 x 8 pictures of the tree over the sky (an octahedral impostor)' },
  { value: 'billboard', label: 'Billboard', hint: 'One upright quad turning about the trunk, the impostor\'s ring of pictures round the horizon' },
  { value: 'lineup', label: 'Line-up', hint: 'Near, mid, far, impostor and billboard side by side' },
  { value: 'distance', label: 'By distance', hint: 'The rung the game would draw at this distance, by how tall the tree is on screen' },
];
export const st = {
  subject: q.get('subject') ?? `eden:${q.get('preset') ?? 'accra_mango_large'}`,
  mode: (q.get('mode') ?? 'full') as Mode,
  dist: Number(q.get('dist') ?? 80),
  field: Number(q.get('field') ?? 0),
  wire: q.get('wire') === '1',
  sunAz: Number(q.get('sun') ?? 40),
  opts: null as unknown as Opts,
  barkKey: '', leafKey: '',
  /** what is drawn: its name, triangles, draws and textures, for the panel's read-out */
  read: [] as { name: string; bark: number; leaves: number; draws: number; note?: string }[],
  rung: '', grownMs: 0, bounds: [1, 1, 0, 0] as number[],
  /** the preset as loaded or last saved (its JSON), so the panel knows when it has been edited; the save's outcome */
  savedJson: '', saveNote: '',
};
const subs = new Set<() => void>();
export const on = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const emit = () => { for (const f of subs) f(); };
const isEden = () => st.subject.startsWith('eden:');
const presetOf = (s: string) => s.slice(5);

function loadPreset(name: string): void {
  st.opts = fill(structuredClone(PRESETS[presetName(name)]));
  st.barkKey = barkOf(st.opts, st.barkKey); st.leafKey = leafOf(st.opts, st.leafKey);
  st.savedJson = presetJson(); st.saveNote = '';
}
/** the preset as it would be saved: the options with the bark and leaves picked, the playground's own marker left out */
function presetJson(): string {
  const { edited: _e, ...o } = st.opts;
  return JSON.stringify({ ...o, bark: { ...o.bark, set: st.barkKey }, leaves: { ...o.leaves, set: st.leafKey } }, null, 2);
}
if (isEden()) { st.subject = `eden:${presetName(presetOf(st.subject))}`; loadPreset(presetOf(st.subject)); } else loadPreset('accra_mango_large');
if (q.has('seed')) st.opts.seed = Number(q.get('seed'));
if (q.has('half')) st.opts.ours!.half = Number(q.get('half'));
if (q.has('bark')) st.barkKey = q.get('bark')!;
if (q.has('leaf')) st.leafKey = q.get('leaf')!;

async function setTextures(): Promise<void> {
  const o = st.opts, b = BARKS[st.barkKey], l = LEAVES[st.leafKey];
  if (b) {
    const [c, n, r] = await Promise.all([tex(b.color, true, true), tex(b.normal, false, true), tex(b.rough ?? b.arm, false, true)]);
    barkMat.map = o.bark.textured ? c : null; barkMat.normalMap = o.bark.textured ? n : null; barkMat.roughnessMap = o.bark.textured ? r : null;
  }
  barkMat.color.setHex(o.bark.tint); barkMat.flatShading = o.bark.flatShading;
  if (l) {
    const [c, a, n] = await Promise.all([tex(l.color, true, false), tex(l.alpha, false, false), tex(l.normal, false, false)]);
    leafMat.map = c; leafMat.alphaMap = a; leafMat.normalMap = n;
    leafDepth.map = c; leafDepth.alphaMap = a; leafDepth.needsUpdate = true;
  }
  leafMat.color.setHex(o.leaves.tint); leafMat.alphaTest = o.leaves.alphaTest;
  barkMat.wireframe = leafMat.wireframe = st.wire;
  barkMat.needsUpdate = leafMat.needsUpdate = true;
  U.uThrough.value = o.ours!.through; U.uWind.value = o.ours!.wind;
  imp?.dispose(); imp = null;
  emit();
}

// ---------------------------------------------------------------- what is on the ground
const stage = new THREE.Group();
scene.add(stage);
const labels = document.getElementById('pg-labels')!;
let shown: { obj: THREE.Object3D; label?: string; top: number }[] = [];
let specimens: Specimen[] = [];
let imp: Impostor | null = null;
let impMeshes: THREE.Mesh[] = [];
let rungSpecs: (Specimen | null)[] = [null, null, null];
let gameVegNow: Veg | null = null;
let building = 0;

function clearStage(): void {
  for (const s of specimens) s.dispose();
  for (const m of impMeshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
  stage.clear();
  specimens = []; impMeshes = []; rungSpecs = [null, null, null]; shown = [];
  labels.replaceChildren();
}
/** the impostor of the tree as set (its near rung), baked once a tree */
function impostor(): Impostor {
  if (imp) return imp;
  const s = new Specimen(growGeo(st.opts, 0));
  imp = bakeImpostor(renderer, s.group, 8, 2048);
  s.dispose();
  return imp;
}
function impQuad(ring: boolean, count = 0): THREE.Mesh {
  const i = impostor();
  const base = impostorMesh(i, ring);
  const m = count ? new THREE.InstancedMesh(base.geometry, base.material, count) : base;
  const u = (m.material as THREE.ShaderMaterial).uniforms;
  u.uSunDir.value = U.uSunDir.value; u.uSunCol.value = U.uSunCol.value;
  u.uSkyCol.value = new THREE.Color().copy(hemi.color).multiplyScalar(hemi.intensity);
  u.uGroundCol.value = new THREE.Color().copy(hemi.groundColor).multiplyScalar(hemi.intensity);
  m.frustumCulled = false;
  impMeshes.push(m);
  return m;
}
function place(obj: THREE.Object3D, x: number, label: string | undefined, top: number): void {
  obj.position.x = x; stage.add(obj); shown.push({ obj, label, top });
  if (label) { const d = document.createElement('span'); d.textContent = label; labels.appendChild(d); }
}
const LOD_N = ['near', 'mid', 'far'] as const;
/** a field's layout: n x n instance matrices, `gap` apart */
function fieldMatrices(m: THREE.InstancedMesh, n: number, gap: number): void {
  const mm = new THREE.Matrix4(), o = (n - 1) / 2;
  for (let k = 0; k < n * n; k++) m.setMatrixAt(k, mm.makeTranslation(((k % n) - o) * gap, 0, (Math.floor(k / n) - o) * gap));
  m.instanceMatrix.needsUpdate = true;
}

/** build what the subject and mode call for */
async function build(): Promise<void> {
  const my = ++building;
  clearStage();
  st.read = [];
  gameVegNow = null;
  if (!isEden()) {
    const [, ours, slot] = st.subject.split(':').map(Number);
    const info = GAME_SLOTS.find((g) => g.slot === slot);
    const n = Math.max(1, st.field);
    // (a field's trees a height and a tenth apart, as Eden's are, so each kind fills the screen alike)
    const [{ VEG_TREE_INFO }, { vegSlotModel }] = await Promise.all([import('../../src/veg/trees.gen'), import('../../src/veg/species')]);
    const ht = ours ? VEG_TREE_INFO[vegSlotModel(slot, VEG_TREE_INFO.length)]?.height ?? 14 : 14;
    const g = await gameTree(ours, slot, n, ht * 1.1);
    if (my !== building) return;
    if (!g) { st.read = [{ name: 'not loaded', bark: 0, leaves: 0, draws: 0, note: 'the game\'s vegetation did not load (see the console)' }]; emit(); return; }
    gameVegNow = g.veg;
    stage.add(g.obj); shown.push({ obj: g.obj, top: 0 });
    const name = ours ? info?.ours ?? `slot ${slot}` : `spiderbench ${info?.spider ?? slot}`;
    // (its parts: the near rung's crown of cards and its trunk, as debris() draws them)
    const parts = (g.obj as THREE.Group).children.map((c) => (((c as THREE.Mesh).geometry.index?.count ?? 0) / 3));
    st.read = [{ name: `${name} · near rung`, bark: parts[1] ?? 0, leaves: parts[0] ?? 0, draws: parts.length }];
    st.bounds = [ht, n > 1 ? ht * 1.1 * n * 0.5 : ht * 0.4, 0, 0];
    emit();
    return;
  }
  const o = st.opts, mode = st.mode;
  const full = growGeo(o, -1);
  st.grownMs = full.ms; st.bounds = full.bounds;
  const h = full.bounds[0], reach = Math.max(full.bounds[1], h * 0.3);
  const n = st.field;
  if (n > 1) {
    // a field of n x n, for timing (tools/veg/plantcost.mjs): one rung, instanced
    const gap = h * 1.1;
    if (mode === 'impostor' || mode === 'billboard') {
      const m = impQuad(mode === 'billboard', n * n) as THREE.InstancedMesh;
      fieldMatrices(m, n, gap); stage.add(m);
      st.read = [{ name: `${n * n} x ${mode}`, bark: 0, leaves: 2 * n * n, draws: 1 }];
    } else {
      const lod = mode === 'mid' ? 1 : mode === 'far' ? 2 : mode === 'near' ? 0 : -1;
      const s = new Specimen(lod < 0 ? full : growGeo(o, lod), n * n);
      fieldMatrices(s.bark as THREE.InstancedMesh, n, gap); fieldMatrices(s.leaf as THREE.InstancedMesh, n, gap);
      specimens.push(s); stage.add(s.group);
      const [b, l] = s.tris;
      st.read = [{ name: `${n * n} x ${mode}`, bark: b * n * n, leaves: l * n * n, draws: 2 }];
    }
    st.bounds = [h, gap * n / 2, 0, 0];
    emit();
    return;
  }
  if (mode === 'full') {
    const s = new Specimen(full); specimens.push(s); place(s.group, 0, undefined, h);
    st.read = [{ name: 'as set', bark: s.tris[0], leaves: s.tris[1], draws: 2 }];
  } else if (mode === 'near' || mode === 'mid' || mode === 'far') {
    const k = LOD_N.indexOf(mode), s = new Specimen(growGeo(o, k)); specimens.push(s); place(s.group, 0, undefined, h);
    st.read = [{ name: `LOD ${mode}`, bark: s.tris[0], leaves: s.tris[1], draws: 2 }];
  } else if (mode === 'impostor' || mode === 'billboard') {
    place(impQuad(mode === 'billboard'), 0, undefined, h);
    st.read = [{ name: mode, bark: 0, leaves: 2, draws: 1, note: `a 2048 x 2048 colour and normal atlas, 8 x 8 views` }];
  } else if (mode === 'lineup') {
    const gap = Math.max(reach * 2.3, h * 0.75);
    for (let k = 0; k < 3; k++) {
      const s = new Specimen(growGeo(o, k)); specimens.push(s);
      const [b, l] = s.tris;
      place(s.group, (k - 2) * gap, `${LOD_N[k]} · ${(b + l).toLocaleString()} tris`, h);
      st.read.push({ name: `LOD ${LOD_N[k]}`, bark: b, leaves: l, draws: 2 });
    }
    place(impQuad(false), 1 * gap, 'impostor · 2 tris', h);
    place(impQuad(true), 2 * gap, 'billboard · 2 tris', h);
    st.read.push({ name: 'impostor', bark: 0, leaves: 2, draws: 1 }, { name: 'billboard', bark: 0, leaves: 2, draws: 1 });
  } else {
    // by distance: every rung made, the one the game would draw shown
    for (let k = 0; k < 3; k++) { const s = new Specimen(growGeo(o, k)); specimens.push(s); rungSpecs[k] = s; stage.add(s.group); }
    const quad = impQuad(false); stage.add(quad);
    shown.push({ obj: quad, top: h });
    st.read = rungSpecs.map((s, k) => ({ name: `LOD ${LOD_N[k]}`, bark: s!.tris[0], leaves: s!.tris[1], draws: 2 }));
    st.read.push({ name: 'impostor', bark: 0, leaves: 2, draws: 1 });
  }
  full.bark.dispose(); full.leaf.dispose();
  fitSun();
  emit();
}
/** the rungs' heights on screen (px) where the game changes rung: High's cards (Quality.vegCardPx) and crowns
 *  (vegCrownPx); the mid to far line is the worker's own and moves with its budget, 45 px here */
const RUNG_PX = [110, 45, 10];
function pickRung(): void {
  if (st.mode !== 'distance' || !rungSpecs[0]) return;
  const h = st.bounds[0], d = camera.position.distanceTo(controls.target);
  const px = (h * canvas.clientHeight) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(d, 1));
  const k = px >= RUNG_PX[0] ? 0 : px >= RUNG_PX[1] ? 1 : px >= RUNG_PX[2] ? 2 : 3;
  rungSpecs.forEach((s, i) => { s!.group.visible = i === k; });
  impMeshes[0].visible = k === 3;
  const rung = `${['LOD near', 'LOD mid', 'LOD far', 'impostor'][k]} · ${Math.round(px)} px tall at ${Math.round(d)} m`;
  if (rung !== st.rung) { st.rung = rung; emit(); }
}

function fitSun(): void {
  const h = st.bounds[0], r = Math.max(st.bounds[1], h * 0.4), a = (st.sunAz * Math.PI) / 180;
  const wide = st.mode === 'lineup' ? 3.2 : 1;
  sun.position.set(Math.sin(a) * h * 1.5, h * 2.2, Math.cos(a) * h * 1.5);
  sun.target.position.set(0, h * 0.5, 0);
  const s = sun.shadow.camera as THREE.OrthographicCamera, e = Math.max(h, r * 2) * 0.9 * wide;
  s.left = s.bottom = -e; s.right = s.top = e; s.near = 0.1; s.far = h * 6 + e; s.updateProjectionMatrix();
  // (the biases scale with the tree: the shadow map's texel is e*2/4096 across, and a leaf card must not shade itself)
  sun.shadow.normalBias = (e * 2 / 4096) * 1.5; sun.shadow.bias = -0.0002;
  U.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  U.uSunLocal.value.copy(U.uSunDir.value).multiplyScalar(1e5);
  U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
}
export function view(v: string): void {
  const h = st.bounds[0], r = Math.max(st.bounds[1], h * 0.3);
  const V: Record<string, [number, number, number, number]> = {
    tree: [0, h * 0.3, h * 1.6, h * 0.45], near: [r * 0.2, h * 0.25, r * 1.2, h * 0.45], bark: [0.0, h * 0.08, h * 0.12 + 2, h * 0.1],
    crown: [0, h * 0.35, r * 0.4, h * 0.85], top: [0.01, h * 2.4, 0.01, h * 0.5], under: [r * 0.15, h * 0.05, r * 0.15, h * 0.8],
    // (the root base: low, from a little way off, looking at the foot)
    foot: [h * 0.12, h * 0.05, h * 0.2, h * 0.02],
    lineup: [0, h * 0.5, h * 3.6, h * 0.45],
  };
  let [x, y, z, ty] = V[v] ?? V.tree;
  if (st.mode === 'lineup' && v === 'tree') [x, y, z, ty] = V.lineup;
  if (st.mode === 'distance' && v === 'tree') [x, y, z, ty] = [0, h * 0.3, st.dist, h * 0.45];
  if (st.field > 1 && v === 'tree') [x, y, z, ty] = [0, st.bounds[1] * 0.5, st.bounds[1] * 1.4, 0];
  // (?az=deg: the same view from round the tree, turned about its trunk)
  const az = (Number(q.get('az') ?? 0) * Math.PI) / 180, c = Math.cos(az), sn = Math.sin(az);
  camera.position.set(x * c + z * sn, y, z * c - x * sn); controls.target.set(0, ty, 0); controls.update();
}

// ---------------------------------------------------------------- what the panel calls
let regrowT = 0;
export const api = {
  st, PRESETS, BARKS, LEAVES, MODES, GAME_SLOTS, SIZES, speciesOf, view, on,
  isEden,
  /** an option changed: grow again (on the next frame, once) */
  regrow(): void { cancelAnimationFrame(regrowT); regrowT = requestAnimationFrame(() => { imp?.dispose(); imp = null; void build(); }); },
  textures(): void { void setTextures().then(() => { if (st.mode === 'impostor' || st.mode === 'billboard' || st.mode === 'lineup' || st.mode === 'distance') void build(); }); },
  async subject(s: string): Promise<void> {
    st.subject = s;
    if (isEden()) { loadPreset(presetOf(s)); await setTextures(); }
    imp?.dispose(); imp = null;
    await build(); view('tree'); emit();
  },
  /** has the preset been changed since it was loaded or saved? */
  get dirty(): boolean { return isEden() && presetJson() !== st.savedJson; },
  /** the preset written back to its file (tools/veg/plants/presets/<name>.json, through the playground's server:
   *  tools/vite.veg.config.ts), marked edited so plantsizes.py leaves a saved medium or small alone */
  async save(): Promise<void> {
    const name = presetOf(st.subject), body = JSON.stringify({ ...JSON.parse(presetJson()), edited: true }, null, 2) + '\n';
    const r = await fetch(`/plants-save/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch((e) => ({ ok: false, statusText: String(e) } as Response));
    if (r.ok) { PRESETS[name] = JSON.parse(body) as Opts; st.savedJson = presetJson(); st.saveNote = `Saved to tools/veg/plants/presets/${name}.json`; }
    else st.saveNote = `Not saved: ${r.statusText || 'the server refused it'}`;
    emit();
  },
  /** back to the preset as last saved */
  async revert(): Promise<void> { await api.subject(st.subject); },
  /** a large's medium and small made again from it (tools/veg/plantsizes.py; a saved, edited one is kept) */
  async remakeSizes(): Promise<void> {
    const { base } = speciesOf(presetOf(st.subject));
    const r = await fetch(`/plants-sizes/${base.replace(/^accra_/, '')}`, { method: 'POST' }).catch(() => null);
    if (r?.ok) {
      const made = (await r.json()) as Record<string, Opts>;
      Object.assign(PRESETS, made);
      st.saveNote = `Made again from the large: ${Object.keys(made).join(', ') || 'none (both edited)'}`;
    } else st.saveNote = 'Medium and small not made: the server refused it';
    emit();
  },
  mode(m: Mode): void { st.mode = m; void build().then(() => view('tree')); },
  field(n: number): void { st.field = n; void build().then(() => view('tree')); },
  sun(az: number): void { st.sunAz = az; fitSun(); emit(); },
  wire(on: boolean): void { st.wire = on; barkMat.wireframe = leafMat.wireframe = on; emit(); },
  auto(on: boolean): void { controls.autoRotate = on; emit(); },
  get autoOn(): boolean { return controls.autoRotate; },
  emit,
};

// ---------------------------------------------------------------- go
if (panelOn) createRoot(document.getElementById('pg-panel')!).render(createElement(PlantsPanel, { api }));
fit();
await setTextures();
await build();
view(q.get('view') ?? 'tree');
const still = q.has('t');
const timer = new THREE.Timer();
const tmpV = new THREE.Vector3();
const sync = q.get('sync') === '1', px1 = new Uint8Array(4);
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = timer.getDelta();
  if (!still) U.uTime.value += dt;
  controls.update();
  pickRung();
  gameVegNow?.update(camera, Math.max(camera.position.y, 1), dt);
  // (the line-up's labels over each tree)
  for (let i = 0, k = 0; i < shown.length; i++) {
    const s = shown[i];
    if (!s.label) continue;
    const el = labels.children[k++] as HTMLElement;
    tmpV.set(s.obj.position.x, s.top * 1.04, 0).project(camera);
    el.style.transform = `translate(${((tmpV.x + 1) / 2) * canvas.clientWidth}px, ${((1 - tmpV.y) / 2) * canvas.clientHeight}px) translate(-50%, -100%)`;
    el.style.display = tmpV.z < 1 ? '' : 'none';
  }
  renderer.render(scene, camera);
  // (?sync=1: wait for the GPU each frame, so a frame's interval is what it cost to draw: tools/veg/plantcost.mjs)
  if (sync) renderer.getContext().readPixels(0, 0, 1, 1, WebGL2RenderingContext.RGBA, WebGL2RenderingContext.UNSIGNED_BYTE, px1);
});
(window as unknown as { __plantsReady: boolean; __plants: unknown }).__plantsReady = true;
(window as unknown as { __plants: unknown }).__plants = { ...api, renderer, camera, controls };
