// The shrub viewer (tools/veg/shrubview.html): the sixteen kinds of tools/veg/shrubs.mjs in a row, drawn with the
// game's own material (src/render/shrubs.ts) from public/veg/shrubs.bin, in a plain sunlit scene. For comparing the
// models with reference pictures, not for measuring.
//   ?kinds=0,3,4   which kinds (default all)    ?far=1   their far models    ?tone=2   the palette's tone
//   ?view=side|high   ?px=N   pretend each stands N pixels tall (the near rung's level of detail)
//   ?rows=2   in two rows    ?dist=m   the camera's distance    ?season=0..1
import * as THREE from 'three';
import { fetchContainer } from '../../src/data/container';
import { shrubMaterial, shrubPaletteTexture } from '../../src/render/shrubs';
import { N_SHRUB, SHRUB_KINDS, SHRUB_NAMES, SHRUB_SCALE, shrubPalette } from '../../src/veg/shrubs';
import { SHRUB_MODEL_INFO } from '../../src/veg/shrubs.gen';

const q = new URLSearchParams(location.search);
const kinds = q.get('kinds') ? q.get('kinds')!.split(',').map(Number) : Array.from({ length: N_SHRUB }, (_, k) => k);
const far = q.get('far') === '1', tone = Number(q.get('tone') ?? 0), rows = Number(q.get('rows') ?? (kinds.length > 8 ? 2 : 1));
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6c8);
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
sun.position.set(-4, 7, 5);
scene.add(sun, new THREE.HemisphereLight(0xc4dcf0, 0x5a4a32, 1.1));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x7a6a50, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// the uniforms the vegetation's vertex code reads (src/render/vegetation.ts VERT_PARS), as the game would set them for
// plants on their rung, no haze, no wind gusts beyond the usual
const N_SP = 8;
const v2 = (a: number, b: number) => new THREE.Vector2(a, b);
const common: Record<string, { value: unknown }> = {
  uVegLod: { value: new THREE.Vector4(H / (2 * Math.tan((40 * Math.PI) / 360)), 0.1, 0, 1) },
  uVegRungs: { value: [v2(0, 1e9), v2(0, 1e9), v2(0, 1e9), v2(0, 1e9)] },
  uShrubRungs: { value: [v2(0, 1e9), v2(0, 1e9)] },
  uVegEdge: { value: 1e6 },
  uVegShape: { value: Array.from({ length: N_SP }, (_, sp) => sp === 5 ? v2(SHRUB_SCALE, SHRUB_SCALE) : v2(1, 1)) },
  uVegH: { value: new Float32Array(N_SP).fill(10) },
  uVegTrunk: { value: new Float32Array(N_SP).fill(3) },
  uShrubH: { value: Float32Array.from(SHRUB_MODEL_INFO, (m) => m.height * SHRUB_SCALE) },
  uVegHitP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uVegHitD: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) },
  uVegHits: { value: 0 },
  uVegGone: { value: Array.from({ length: 32 }, () => new THREE.Vector2()) },
  uVegGoneN: { value: 0 },
  uVegGoneBox: { value: new THREE.Vector4() },
  uHaze: { value: 1e7 },
  uVegSeason: { value: v2(Number(q.get('season') ?? 0.25), 0) },
  uVegSky: { value: 1 },
};
const pal = shrubPaletteTexture(shrubPalette());
const px = Number(q.get('px') ?? 0);
const mat = shrubMaterial(common, new THREE.Vector4(px > 0 ? 1 / 300 : 1e-6, px > 0 ? 0.2 : 1, 0.9, 0), pal, 'shrubview');

const { container: c } = await fetchContainer('/veg/shrubs.bin');
const lab = document.getElementById('lab')!;
const perRow = Math.ceil(kinds.length / rows);
const gap = Number(q.get('gap') ?? 2.1);
let maxH = 0;
kinds.forEach((k, i) => {
  const name = `${SHRUB_KINDS[k]}_${far ? 'far' : 'near'}`;
  const g = new THREE.InstancedBufferGeometry();
  const pos = c.i16(`${name}_pos`), nrm = c.i8(`${name}_nrm`), card = c.i16(`${name}_card`), leaf = c.u8(`${name}_leaf`);
  const pb = new THREE.InterleavedBuffer(pos, 4);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(pb, 3, 0, false));
  g.setAttribute('aRank', new THREE.InterleavedBufferAttribute(pb, 1, 3, false));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nrm, 4), 3, 0, true));
  g.setAttribute('aCard', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(card, 4), 3, 0, false));
  g.setAttribute('aLeaf', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true));
  g.setIndex(new THREE.BufferAttribute(c.u16(`${name}_idx`), 1));
  const row = Math.floor(i / perRow), col = i % perRow, n = Math.min(perRow, kinds.length - row * perRow);
  const x = (col - (n - 1) / 2) * gap * (k === 11 ? 1 : 1), z = -row * gap * 1.6;
  // a record: x, ground, z, scale (+ 4 x the rung: 0 near, 1 far); yaw, species | tone | height class 1, width class 3 |
  // kind, seed
  const s = 1 / SHRUB_SCALE;
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([x, 0, z, s + (far ? 4 : 0)]), 4));
  g.setAttribute('aPrm', new THREE.InstancedBufferAttribute(new Uint8Array([40 + i * 37, 5 | (tone << 3) | (1 << 6), 3 | (k << 3), 90 + i * 11]), 4, true));
  // (the material reads the parameter bytes as numbers 0..255)
  (g.getAttribute('aPrm') as THREE.InstancedBufferAttribute).normalized = false;
  g.instanceCount = 1;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
  maxH = Math.max(maxH, SHRUB_MODEL_INFO[k].height);
  if (row === 0) { const d = document.createElement('span'); d.textContent = SHRUB_NAMES[k]; lab.appendChild(d); }
});

const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 500);
const span = perRow * gap, view = q.get('view') ?? 'side';
// (far enough that the row fills the width)
const hfov = 2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (W / H));
const dist = Number(q.get('dist') ?? Math.max((span * 0.5) / Math.tan(hfov / 2) * 1.05, 2.6));
if (view === 'high') camera.position.set(0, dist * 0.55, dist * 0.75 + (rows - 1) * 1.5);
else camera.position.set(0, 1.25, dist + (rows - 1) * 0.5);
camera.lookAt(0, view === 'high' ? 0.3 : 0.75, -(rows - 1) * gap * 0.8);
let t = 0;
function frame() {
  t += 1 / 60;
  (common.uVegLod.value as THREE.Vector4).z = t;
  // (?px: every shrub as tall on screen as that, for its level of detail)
  if (px > 0) (common.uVegLod.value as THREE.Vector4).x = px * 9;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
(window as unknown as { __shrubReady: boolean }).__shrubReady = true;
