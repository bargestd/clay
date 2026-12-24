// A few houses with one roof surface, alone (playground/roofs.html, dev only; Kobina, 22 Dec 2026: "You can make a play
// ground to test things in isolation first"): the city's own kernel makes them (src/gen/buildingsM5.ts, as for buildings
// placed in the editor), the city's own materials draw them, each house twice: as it is near the camera (its roof's parts,
// the thatch's straw) and beside it as it is beyond Quality.roofParts (the shell alone). A sun with shadows, a sky, bare
// earth; nothing of the city. tools/looks/thatch.mjs shoots it.
//   ?kind=thatch|zinc|ibr|step|seam|stone|clay|shingle|asbestos  &age=0..1 (else each its own)  &form=both|near|far
//   &q=low|medium|high|ultra  &house=<id> (one alone)  &night=1  &sun=<azimuth>,<elevation>  &ev=<exposure>  &ui=0
// window.__roofs = { ready, houses, views, look(house, view) or look([cam, to, fov]), frame(), stats }
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { getQuality } from '../core/quality';
import type { BuildingPlace } from '../data/worldEdits';
import { buildChunkMeshM5, initBuildingKernel, setRoofKit } from '../gen/buildingsM5';
import { placedPack } from '../gen/placedBuildings';
import { buildPlainChunk } from '../gen/plainThatch';
import type { TerrainSampler } from '../gen/terrainSampler';
import { TYP } from '../gen/typology';
import type { ProceduralOverride } from '../hero/types';
import { setFade, setFadeReach } from '../render/fade';
import { createHeroMaterials, loadThatch } from '../render/heroMaterial';
import { createBuildingMaterial, setRoofRanges, type SharedUniforms } from '../render/materials';
import { viewCull } from '../render/viewCull';
import { chunkGeometry, strawMesh } from '../stream/layers';

type V3 = [number, number, number];
type Pose = [cam: V3, to: V3, fov: number];
interface House { id: string; label: string; w: number; d: number; roof: 'hip' | 'gable' | 'skillion'; floors?: number; shape?: number[][]; turn?: number; wall?: string }

const HOUSES: House[] = [
  { id: 'hip', label: 'Hip', w: 11, d: 7.5, roof: 'hip', wall: '#d9c7a4' },
  { id: 'gable', label: 'Gable', w: 9.5, d: 6.5, roof: 'gable', wall: '#c9d2cf' },
  { id: 'shed', label: 'Shed', w: 7, d: 5, roof: 'skillion', wall: '#c7a27c' },
  { id: 'pyramid', label: 'Pyramid', w: 6.5, d: 6.5, roof: 'hip', wall: '#e4ddcf' },
  { id: 'ell', label: 'L plan', w: 13, d: 12, roof: 'hip', wall: '#d3b48c', shape: [[-6.5, -6, 6.5, -6, 6.5, 0, -0.5, 0, -0.5, 6, -6.5, 6]] },
  { id: 'tee', label: 'T plan, gables', w: 15, d: 11, roof: 'gable', wall: '#dcd3c0', shape: [[-7.5, -5.5, 7.5, -5.5, 7.5, 1, 2.6, 1, 2.6, 5.5, -2.6, 5.5, -2.6, 1, -7.5, 1]] },
  { id: 'odd', label: 'Odd corners', w: 12, d: 10, roof: 'hip', floors: 2, wall: '#cfbfa2', shape: [[-6, -4.6, 3, -5, 6, -1.2, 5, 4, 1, 4.4, 0.6, 5, -5, 5]] },
  { id: 'round', label: 'Round', w: 7, d: 7, roof: 'hip', wall: '#d8c3a0', shape: [Array.from({ length: 14 }, (_, i) => [3.5 * Math.cos(i / 7 * Math.PI), 3.5 * Math.sin(i / 7 * Math.PI)]).flat()] },
];
const VIEWS = ['front', 'back', 'left', 'right', 'corner', 'eave', 'under', 'close', 'edge', 'above', 'ridge', 'top25', 'top60', 'top150', 'oblique30', 'far100'];

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'ultra');
const q = getQuality(params), bare = params.get('ui') === '0', D = Math.PI / 180;
let kind = (params.get('kind') ?? 'thatch') as NonNullable<ProceduralOverride['roofKind']>, form = params.get('form') ?? 'both', only = params.get('house') ?? '';
let age = params.has('age') ? Number(params.get('age')) : -1, dark = params.get('night') === '1';
let [az, el] = params.has('sun') ? params.get('sun')!.split(',').map(Number) : [205, 46];
document.body.classList.toggle('bare', bare);
const note = (s: string): void => { document.getElementById('note')!.textContent = s; };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Number(params.get('dpr') ?? (bare ? 1 : Math.min(devicePixelRatio, 2))));
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.05, 6000), orbit = new OrbitControls(camera, renderer.domElement);
orbit.zoomSpeed = 0.6;
viewCull.setMargin(0);

const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: Number(params.get('wet') ?? 0) }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;
setFade(q.fade, q.splatFar);
setFadeReach('thatchRelief', Math.max(q.thatchFar, 1));
setRoofRanges(q.roofDepth, q.roofShadow);
const wallMat = createBuildingMaterial(shared, q.m5, { glass: 0, relief: q.facadeRelief, ssr: false, roofKit: q.roofKit });
const mats = createHeroMaterials(shared, 1e5, false, q.facadeRelief, q.grassCanopy, q.groundDetail, undefined, null, [q.thatch, q.thatchRelief]);
if (q.thatch > 0) mats.thatch.want = () => loadThatch(mats, renderer, q.thatch);

// ---- the light
const sun = new THREE.DirectionalLight(0xfff1dd, 5.5), sky = new Sky(), domeSky = new Sky(), dome = new THREE.Scene();
sun.castShadow = true;
sun.shadow.mapSize.set(8192, 8192);
sun.shadow.normalBias = 0.015;
sun.shadow.bias = -0.0002;
scene.add(sun, sun.target, sky);
const SKY = { turbidity: 6, rayleigh: 0.8, mieCoefficient: 0.004, mieDirectionalG: 0.8, cloudCoverage: 0.46, cloudDensity: 0.5, cloudElevation: 0.45, cloudScale: 0.0002 };
for (const s of [sky, domeSky]) {
  s.scale.setScalar(s === sky ? 4000 : 400);
  for (const [k, v] of Object.entries(SKY)) (s.material.uniforms as Record<string, { value: unknown }>)[k].value = v;
  s.material.fragmentShader = s.material.fragmentShader
    .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( mix( texColor, vec3( dot( texColor, vec3( 0.25, 0.65, 0.1 ) ) ), 0.3 ) * 0.62, 1.0 );');
  s.frustumCulled = false;
}
domeSky.material.uniforms.showSunDisc.value = 0;
const EARTH = 0x9a7a58;
const domeEarth = new THREE.Mesh(new THREE.CircleGeometry(300, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
domeEarth.position.y = -1.6;
dome.add(domeSky, domeEarth);
const pmrem = new THREE.PMREMGenerator(renderer);
let env: THREE.WebGLRenderTarget | null = null;
const earth = new THREE.MeshStandardMaterial({ color: EARTH, roughness: 1 });
earth.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = (modelMatrix * vec4(position, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 vE;
      float eH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float eN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(eH(i), eH(i + vec2(1, 0)), f.x), mix(eH(i + vec2(0, 1)), eH(i + vec2(1, 1)), f.x), f.y); }`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      { vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vE.xz; diffuseColor.rgb *= 0.72 + 0.2 * eN(p * 0.21) + 0.16 * eN(p * 1.3 + 4.0) + 0.14 * eN(p * 6.1) + 0.1 * eN(p * 31.0); }`);
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), earth);
ground.receiveShadow = true;
scene.add(ground);

// ---- the houses: each in its lot, its near form and then its far one
const GAP = 7, city = new THREE.Group();
scene.add(city);
const flat = { heightAt: () => 0 } as unknown as TerrainSampler;
interface Lot { house: House; near: V3 | null; far: V3 | null }
let lots: Lot[] = [];
const stats: Record<string, { near: number; far: number }> = {};
let extent = 40;

/** a building of the editor's at (x, y), as one made by the kernel: its shell and, `near`, its roof's parts and straw */
async function build(h: House, x: number, near: boolean): Promise<THREE.Mesh[]> {
  const place: BuildingPlace = { id: `roofs-${h.id}`, category: 'house', x, y: 0, w: h.w, d: h.d, turn: h.turn ?? 0, floors: h.floors ?? 1, typ: TYP.bungalow, roof: h.roof, wallColour: h.wall, shape: h.shape };
  const pp = placedPack([place], 0, 0, [0, 0], 0.01), pr = pp.overrides.get(0)!.procedural!;
  pr.roofKind = kind;
  if (age >= 0) pr.roofAge = age;
  const out: THREE.Mesh[] = [], bufs: THREE.BufferAttribute[] = [];
  // (Low and Medium: the plain shells, their thatched houses the kernel's; there is no near form)
  const shell = q.m5 ? buildChunkMeshM5(pp.pack, pp.slice, [0, 0], flat, undefined, pp.overrides) : await buildPlainChunk(pp.pack, pp.slice, [0, 0], flat, undefined, pp.overrides);
  if (shell) out.push(new THREE.Mesh(chunkGeometry(shell, bufs), wallMat));
  if (near && q.m5) for (const t of buildChunkMeshM5(pp.pack, pp.slice, [0, 0], flat, undefined, pp.overrides, undefined, true)?.tiles ?? []) {
    if (t.indices.length) out.push(new THREE.Mesh(chunkGeometry(t, bufs), wallMat));
    if (t.straw) { mats.thatch.want(); out.push(strawMesh(t.straw, mats.landmark, bufs)); }
  }
  for (const o of out) o.castShadow = o.receiveShadow = true;
  return out;
}
const tris = (l: THREE.Mesh[]): number => l.reduce((a, m) => a + m.geometry.index!.count / 3, 0);

let laid = 0;
async function lay(): Promise<void> {
  const mine = ++laid, now: Lot[] = [], put: THREE.Mesh[] = [];
  const list = HOUSES.filter((h) => !only || h.id === only);
  const both = form === 'both', width = list.reduce((a, h) => a + (h.w + GAP) * (both ? 2 : 1), -GAP);
  let x = -width / 2;
  for (const h of list) {
    const lot: Lot = { house: h, near: null, far: null };
    for (const near of both ? [true, false] : [form !== 'far']) {
      const o = await build(h, x + h.w / 2, near);
      if (mine !== laid) return;
      put.push(...o);
      lot[near ? 'near' : 'far'] = [x + h.w / 2, 0, 0];
      stats[h.id] ??= { near: 0, far: 0 };
      stats[h.id][near ? 'near' : 'far'] = tris(o);
      x += h.w + GAP;
    }
    now.push(lot);
  }
  city.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  city.clear();
  city.add(...put);
  lots = now;
  extent = Math.max(20, width / 2 + 8);
  light();
}

function light(): void {
  const dir = new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));
  shared.uNight.value = dark ? 1 : 0;
  sun.color.set(dark ? 0x9db7ff : 0xfff1dd);
  sun.intensity = dark ? 0.3 : 5.5;
  sky.visible = domeSky.visible = !dark;
  scene.background = dark ? new THREE.Color().setRGB(0.014, 0.026, 0.066) : null;
  dome.background = scene.background;
  for (const s of [sky, domeSky]) s.material.uniforms.sunPosition.value.copy(dir);
  domeEarth.material.color.set(EARTH).multiplyScalar(dark ? 0.01 : (5.5 * Math.max(dir.y, 0) + 1) / Math.PI);
  env?.dispose();
  env = pmrem.fromScene(dome, 0, 0.5, 2000);
  scene.environment = env.texture;
  renderer.toneMappingExposure = Number(params.get('ev') ?? (dark ? 1.6 : 0.42));
  aim();
}
/** the sun's shadow round what is looked at (22 m), so it is as sharp there as the game's nearest cascade */
function aim(): void {
  const dir = new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));
  const r = Math.min(extent + 6, Math.max(16, camera.position.distanceTo(orbit.target) * 1.2));
  sun.target.position.set(orbit.target.x, 0, orbit.target.z);
  sun.position.copy(sun.target.position).addScaledVector(dir, 120);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 20, far: 260 });
  sun.shadow.camera.updateProjectionMatrix();
}

// ---- the views, each round one house (east, north, up of its middle)
function pose(id: string, view: string, far = false): Pose {
  const lot = lots.find((l) => l.house.id === id) ?? lots[0], h = lot.house, c = (far ? lot.far : null) ?? lot.near ?? lot.far!;
  const P = (x: number, y: number, z: number): V3 => [c[0] + x, y0 + y, z];
  const y0 = 0, hw = h.w / 2, hd = h.d / 2, z = 3.1 * (h.floors ?? 1), r = Math.max(h.w, h.d) * 1.05 + 4;
  switch (view) {
    case 'back': return [P(1, hd + r * 0.75, 1.7), P(0, 0, z * 0.85), 55];
    case 'left': return [P(-hw - r * 0.62, 1, 1.7), P(0, 0, z * 0.85), 55];
    case 'right': return [P(hw + r * 0.62, -1, 1.7), P(0, 0, z * 0.85), 55];
    case 'corner': return [P(hw + r * 0.45, -hd - r * 0.45, 1.7), P(0, 0, z * 0.9), 55];
    case 'eave': return [P(hw * 0.35, -hd - 2.6, 1.65), P(-hw * 0.1, -hd - 0.3, z + 0.25), 50];
    case 'under': return [P(hw * 0.4, -hd - 0.75, z - 1.5), P(-hw * 0.2, -hd - 0.1, z + 0.15), 62];
    case 'close': return [P(hw * 0.25, -hd - 1.5, z + 1.9), P(-0.2, -hd + 0.5, z + 0.75), 45];
    case 'edge': return [P(hw + 1.9, -hd - 1.4, z + 1.7), P(hw - 0.4, -hd + 0.6, z + 0.7), 50];
    case 'above': return [P(hw * 1.1, -hd - 8.5, z + 8.5), P(0, 0, z + 0.6), 42];
    case 'ridge': return [P(hw * 0.7, -hd * 0.9 - 1.5, z + hd * 0.8 + 2.2), P(-0.2, 0, z + hd * 0.6 + 0.1), 50];
    case 'top25': return [P(0, -0.02, 25), P(0, 0, z), 45];
    case 'top60': return [P(0, -0.02, 60), P(0, 0, z), 30];
    case 'top150': return [P(0, -0.02, 150), P(0, 0, z), 14];
    case 'oblique30': return [P(12, -26, 30), P(0, 0, z), 36];
    case 'far100': return [P(30, -92, 28), P(0, 0, z), 12];
    default: return [P(-1.2, -hd - r * 0.75, 1.7), P(0, 0, z * 0.85), 55];
  }
}
/** a house's view (`far`: its far form's), all of them ('all'), or a pose */
function look(at: string | Pose, view = 'front', far = false): void {
  const [cam, to, fov] = typeof at !== 'string' ? at : at === 'all' ? [[0, -extent * 0.95, extent * 0.5], [0, 1, 1.5], 50] as Pose : pose(at, view, far);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.set(cam[0], cam[2], -cam[1]);
  orbit.target.set(to[0], to[2], -to[1]);
  orbit.update();
  aim();
}
function frame(): void {
  camera.updateMatrixWorld();
  renderer.render(scene, camera);
}

// ---- the page
const size = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size);
size();
let seen = 'all', view = 'corner';
function draw(): void {
  if (bare) return;
  const button = (s: string, on: boolean, f: () => void): HTMLButtonElement => Object.assign(document.createElement('button'), { textContent: s, className: on ? 'on' : '', onclick: () => { f(); draw(); } });
  const row = (...b: HTMLElement[]): HTMLElement => { const r = document.createElement('div'); r.className = 'row'; r.append(...b); return r; };
  const head = (s: string): HTMLElement => Object.assign(document.createElement('label'), { textContent: s });
  const select = (list: [string, string][], v: string, f: (v: string) => void): HTMLSelectElement => {
    const s = document.createElement('select');
    s.append(...list.map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent, selected: value === v })));
    s.onchange = () => { f(s.value); draw(); };
    return s;
  };
  const slide = (min: number, max: number, step: number, v: number, f: (v: number) => void): HTMLInputElement => {
    const s = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step), value: String(v) });
    s.onchange = () => f(Number(s.value));
    return s;
  };
  const go = (): void => look(seen, view);
  document.getElementById('panel')!.replaceChildren(Object.assign(document.createElement('h1'), { textContent: 'Roofs' }),
    select([['thatch', 'Thatch (straw)'], ['zinc', 'Corrugated zinc'], ['ibr', 'IBR sheet'], ['step', 'Tile-profile sheet'], ['seam', 'Standing seam'], ['stone', 'Stone-coated tile'], ['clay', 'Clay tile'], ['shingle', 'Shingle'], ['asbestos', 'Asbestos-cement']], kind, (v) => { kind = v as typeof kind; void lay(); }),
    head('Age'), slide(0, 1, 0.05, age < 0 ? 0.35 : age, (v) => { age = v; void lay(); }),
    head('Form'), row(...['both', 'near', 'far'].map((f) => button(f, f === form, () => { form = f; void lay().then(go); }))),
    head('Time'), row(button('Day', !dark, () => { dark = false; light(); }), button('Night', dark, () => { dark = true; light(); })), head("The sun's height"), slide(6, 88, 1, el, (v) => { el = v; light(); }),
    head('House'), select([['all', 'All of them'], ...HOUSES.map((h): [string, string] => [h.id, h.label])], seen, (v) => { seen = v; go(); }),
    head('View'), select(VIEWS.map((v): [string, string] => [v, v]), view, (v) => { view = v; go(); }));
}

const ready = (async () => {
  await initBuildingKernel();
  setRoofKit(q.m5);
  await lay();
  if (kind === 'thatch' && q.thatch > 0) for (let k = 0; k < 250 && !mats.thatch.on.value; k++) await new Promise((r) => setTimeout(r, 40));
  look('all');
  frame();
  note('');
  draw();
  if (!bare) renderer.setAnimationLoop(() => { orbit.update(); frame(); });
})();
ready.catch((e: Error) => note(e.message));
Object.assign(window, { __roofs: { ready, houses: HOUSES.map((h) => h.id), views: VIEWS, look, frame, stats, night: (on: boolean) => { dark = on; light(); }, sun: (a: number, e: number) => { az = a; el = e; light(); },
  set: (o: { kind?: typeof kind; age?: number; form?: string; house?: string }) => { kind = o.kind ?? kind; age = o.age ?? age; form = o.form ?? form; only = o.house ?? only; return lay(); }, info: renderer.info, scene, camera, renderer } });
