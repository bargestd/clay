// The shrub viewer (tools/veg/shrubview.html): the thirty kinds of tools/veg/shrubs.mjs in rows, drawn with the game's
// own material (src/render/shrubs.ts shrubAtlasMaterial) from public/veg/shrubs.bin and the painted atlas
// (public/veg/shrub_col.webp, shrub_nrm.webp), in a plain sunlit scene. For comparing the models with reference
// pictures and with each other, not for measuring.
//   ?next=1   the staged models (public/veg/next/shrubs.bin: tools/veg/shrubs.mjs --stage)
//   ?kinds=0,3,4   which kinds (default all)    ?far=1   their far models    ?tone=2   the palette's tone
//   ?view=side|high   ?px=N   pretend each stands N pixels tall (the near rung's level of detail)
//   ?rows=3   ?dist=m   the camera's distance    ?season=0..1    ?gap=m   ?sun=deg (the sun's azimuth)
import * as THREE from 'three';
import { fetchContainer } from '../../src/data/container';
import { shrubMaterial, shrubPaletteTexture } from '../../src/render/shrubs';
import { SHRUB_MODELS, SHRUB_NAMES, SHRUB_SCALE, shrubPalette } from '../../src/veg/shrubs';

const q = new URLSearchParams(location.search);
const { container: c } = await fetchContainer(q.get('next') === '1' ? '/veg/next/shrubs.bin' : '/veg/shrubs.bin');
const info = c.meta.kinds as { name: string; height: number; crown: { radii: number[] } }[];
const kinds = q.get('kinds') ? q.get('kinds')!.split(',').map(Number) : info.map((_, k) => k);
const far = q.get('far') === '1', tone = Number(q.get('tone') ?? 0), rows = Number(q.get('rows') ?? Math.ceil(kinds.length / 8));
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6c8);
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2), sa = (Number(q.get('sun') ?? -40) * Math.PI) / 180;
sun.position.set(Math.sin(sa) * 6, 7, Math.cos(sa) * 6);
scene.add(sun, new THREE.HemisphereLight(0xc4dcf0, 0x5a4a32, 1.1));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x6f6a48, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

/** a strip of square layers (as the vegetation's worker cuts them) as a texture array */
async function strip(url: string, srgb: boolean): Promise<{ value: THREE.Texture }> {
  const bm = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const size = bm.width, layers = Math.round(bm.height / size);
  const cv = new OffscreenCanvas(size, size), cx = cv.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(size * size * 4 * layers);
  for (let l = 0; l < layers; l++) {
    cx.clearRect(0, 0, size, size);
    // (each layer upside down, as the worker flips it: v runs up the tile)
    cx.setTransform(1, 0, 0, -1, 0, size);
    cx.drawImage(bm, 0, l * size, size, size, 0, 0, size, size);
    data.set(cx.getImageData(0, 0, size, size).data, l * size * size * 4);
  }
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return { value: t };
}

// the uniforms the vegetation's vertex code reads (src/render/vegetation.ts VERT_PARS), as the game sets them for
// plants on their rung, no haze, the usual wind
const N_SP = 8, NK = info.length;
const v2 = (a: number, b: number) => new THREE.Vector2(a, b);
const common: Record<string, { value: unknown }> = {
  uVegLod: { value: new THREE.Vector4(H / (2 * Math.tan((40 * Math.PI) / 360)), 0.1, 0, 1) },
  uVegRungs: { value: [v2(0, 1e9), v2(0, 1e9), v2(0, 1e9), v2(0, 1e9)] },
  uShrubRungs: { value: [v2(0, 1e9), v2(0, 1e9)] },
  uVegEdge: { value: 1e6 },
  uVegShape: { value: Array.from({ length: N_SP }, (_, sp) => sp === 5 ? v2(SHRUB_SCALE, SHRUB_SCALE) : v2(1, 1)) },
  uVegH: { value: new Float32Array(N_SP).fill(10) },
  uVegTrunk: { value: new Float32Array(N_SP).fill(3) },
  uShrubH: { value: Float32Array.from(info, (m) => m.height * SHRUB_SCALE) },
  uVegHitP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uVegHitD: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) },
  uVegHits: { value: 0 },
  uVegGone: { value: Array.from({ length: 32 }, () => new THREE.Vector2()) },
  uVegGoneN: { value: 0 },
  uVegGoneBox: { value: new THREE.Vector4() },
  uHaze: { value: 1e7 },
  uVegSeason: { value: v2(Number(q.get('season') ?? 0.15), 0) },
  uVegSky: { value: 1 },
};
const pal = shrubPaletteTexture(shrubPalette());
const px = Number(q.get('px') ?? 0);
const [col, nrm] = await Promise.all([strip('/veg/shrub_col.webp', true), strip('/veg/shrub_nrm.webp', false)]);
const mat = shrubMaterial(common, new THREE.Vector4(px > 0 ? 1 / 300 : 1e-6, px > 0 ? 0.2 : 1, 0.9, 0), pal, { col, nrm }, 'shrubview');

const lab = document.getElementById('lab')!;
const perRow = Math.ceil(kinds.length / rows);
const gap = Number(q.get('gap') ?? 2.7);
kinds.forEach((k, i) => {
  const kind = k < 32 ? k : [3, 3, 11, 11, 30, 30, 20, 20][k - 32], name = `${SHRUB_MODELS[k]}_${far ? 'far' : 'near'}`;
  const g = new THREE.InstancedBufferGeometry();
  const pos = c.i16(`${name}_pos`), nb = c.i8(`${name}_nrm`), card = c.i16(`${name}_card`), leaf = c.u8(`${name}_leaf`), uv = c.u16(`${name}_uv`);
  const pb = new THREE.InterleavedBuffer(pos, 4), nbuf = new THREE.InterleavedBuffer(nb, 4);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(pb, 3, 0, false));
  g.setAttribute('aRank', new THREE.InterleavedBufferAttribute(pb, 1, 3, false));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nbuf, 3, 0, true));
  g.setAttribute('aVol', new THREE.InterleavedBufferAttribute(nbuf, 1, 3, true));
  g.setAttribute('aCard', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(card, 4), 3, 0, false));
  g.setAttribute('aLeaf', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(leaf, 4), 4, 0, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, false));
  g.setIndex(new THREE.BufferAttribute(c.u16(`${name}_idx`), 1));
  const row = Math.floor(i / perRow), colI = i % perRow, n = Math.min(perRow, kinds.length - row * perRow);
  const x = (colI - (n - 1) / 2) * gap, z = -row * gap * 1.5;
  // a record: x, ground, z, scale (+ 4 x the rung: 0 near, 1 far); yaw, species | tone | height class 1, width class 3 |
  // kind (five bits), seed
  const s = 1 / SHRUB_SCALE;
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([x, 0, z, s + (far ? 4 : 0)]), 4));
  g.setAttribute('aPrm', new THREE.InstancedBufferAttribute(new Uint8Array([40 + i * 37, 5 | (tone << 3) | (1 << 6), 3 | (kind << 3), 90 + i * 11]), 4, false));
  g.instanceCount = 1;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
  const d = document.createElement('span');
  d.textContent = `${k} ${SHRUB_NAMES[k] ?? SHRUB_MODELS[k]}`;
  (lab.children[row] as HTMLElement | undefined ?? lab.appendChild(document.createElement('div'))).appendChild(d);
});

const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 500);
const span = perRow * gap, view = q.get('view') ?? 'side';
const hfov = 2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (W / H));
const dist = Number(q.get('dist') ?? Math.max((span * 0.5) / Math.tan(hfov / 2) * 1.05, 2.6));
const zMid = -(rows - 1) * gap * 0.75;
if (view === 'high') camera.position.set(0, dist * 0.55, dist * 0.75 + zMid + (rows - 1) * gap * 0.75);
else camera.position.set(0, 1.4 + (rows - 1) * 1.2, dist + (rows - 1) * gap * 0.3);
camera.lookAt(0, view === 'high' ? 0.3 : 0.9, zMid);
let t = 0;
function frame() {
  t += 1 / 60;
  (common.uVegLod.value as THREE.Vector4).z = t;
  if (px > 0) (common.uVegLod.value as THREE.Vector4).x = px * 9;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
(window as unknown as { __shrubReady: boolean }).__shrubReady = true;
