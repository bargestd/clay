// The animals on a page of their own (playground/animals.html, dev only; docs/worklog/animals-session.md): the game's own
// renderer (src/animals/animals.ts), worker and pack, a sun with shadows, bare ground. Nothing else runs.
//   ?show=horse_bay:roan,dog_boxer   which models (and coat), all without it; &n= of each, &gap= m apart
//   &do=stand|graze|lie|wander|path|led|tethered   what they do; &gait=walk|trot|canter (with do=path)
//   &level=0..3   all at one level, wherever the camera is; &q=low|medium|high|ultra
//   &slope=0.1    the ground rising to the north; &herd=60 that many of them wandering
//   &cam=<x>,<y>,<z>&to=<x>,<y>,<z>&fov=   three's axes; drag and wheel otherwise
// window.__animals: { animals, look(cam, to, fov), step(s), info }
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Animals, type AnimalRecord } from '../animals/animals';
import { getQuality, type Quality } from '../core/quality';
import type { SharedUniforms } from '../render/materials';

const params = new URLSearchParams(location.search), num = (k: string, d: number) => Number(params.get(k) ?? d);
const list = (k: string) => params.get(k)?.split(',').map(Number);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 800);
scene.background = new THREE.Color(0x9fb9cc);
const [az, el] = (list('sun') ?? [215, 52]).map((d) => (d * Math.PI) / 180);
const sun = new THREE.DirectionalLight(0xfff1dd, 5.5);
sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(60);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 140 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, 0.9));
{
  const sky = new THREE.Scene(), dome = new THREE.SphereGeometry(10, 16, 12), c: number[] = [], p = dome.getAttribute('position');
  const top = new THREE.Color(0x4f83b8), low = new THREE.Color(0xcfd9dc), dirt = new THREE.Color(0x6d5b45), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; k.copy(y < 0 ? dirt : low).lerp(y < 0 ? dirt : top, Math.max(0, y) ** 0.6); c.push(k.r, k.g, k.b); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  sky.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(sky).texture;
}
const slope = num('slope', 0), height = (_x: number, y: number) => y * slope;
const plane = new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), pp = plane.getAttribute('position');
for (let i = 0; i < pp.count; i++) pp.setY(i, height(0, -pp.getZ(i)));
plane.computeVertexNormals();
const ground = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: 0xb39f80, roughness: 1 }));
ground.receiveShadow = true; scene.add(ground);
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;

const level = params.get('level');
if (!params.has('q')) params.set('q', 'high');
const q: Quality = { ...getQuality(params), };
const sunDir = sun.position.clone().normalize();
const animals = new Animals({ renderer, scene, q, shared, layer: 0, ground: height, detail: [-1000, -1000, 1000, 1000], root: '/data/v1', sun: () => sunDir });
const pack = (await fetch('/data/v1/animals/animals.json').then((r) => r.json())) as { models: Record<string, { kind: string; coat: string; layers: Record<string, number>; size: number[] }> };
const all = Object.keys(pack.models).filter((n) => !n.endsWith('_fly')).flatMap((n) => Object.keys(pack.models[n].layers).map((c) => `${n}:${c}`));
const want = params.get('show')?.split(',') ?? all, n = num('n', 1), herd = num('herd', 0), act = (params.get('do') ?? 'stand') as AnimalRecord['do'];
const recs: AnimalRecord[] = [], at: string[] = [];
const rec = (w: string, x: number, y: number): AnimalRecord => { const [name, coat] = w.split(':'), m = pack.models[name]; return { kind: m.kind, coat: coat ?? m.coat, x, y, heading: num('heading', 90), do: act, gait: (params.get('gait') ?? 'walk') as AnimalRecord['gait'], loop: 'loop', path: act === 'path' || act === 'led' ? [[x + 200, y], [x + 200, y + 40], [x - 200, y + 40], [x - 200, y]] : undefined, area: { r: num('r', 4) }, rider: params.get('rider') === '1', handler: params.get('handler') === '1', cloth: params.get('cloth') ?? undefined, tack: (params.get('tack') ?? 'none') as AnimalRecord['tack'], tail: params.get('tail') ?? undefined, mane: params.get('mane') ?? undefined }; };
if (herd) { let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const R = num('spread', 14); for (let i = 0; i < herd; i++) recs.push({ ...rec(want[i % want.length], (r() - 0.5) * 2 * R, (r() - 0.5) * 2 * R), heading: r() * 360 }); }
else {
  let x = 0;
  for (const w of want) for (let j = 0; j < n; j++) { const m = pack.models[w.split(':')[0]]; const s = num('gap', 0) || (num('heading', 90) % 180 === 0 ? m.size[0] : m.size[2]) + 0.5; recs.push(rec(w, x + s / 2, 0)); x += s; at.push(w); }
  for (const r of recs) { r.x -= x / 2; if (r.path) r.path = r.path.map(([a, b]) => [a - x / 2, b]); }
}
animals.add(recs); if (level) animals.hold(Number(level));
document.getElementById('at')!.textContent = at.join(' · ');
const orbit = new OrbitControls(camera, renderer.domElement);
function look(cam: number[], to: number[], fov = 50): void { camera.position.fromArray(cam); camera.fov = fov; camera.updateProjectionMatrix(); orbit.target.fromArray(to); orbit.update(); }
look(list('cam') ?? [0, 1.6, 8], list('to') ?? [0, 0.7, 0], num('fov', 50));
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
function draw(dt: number): void { orbit.update(); camera.updateMatrixWorld(); animals.update(camera, dt, 2); renderer.render(scene, camera); }
/** go on by `s` seconds in sixtieths, then draw: for pictures, whether or not the page is on show */
async function step(s: number): Promise<void> {
  live = false;
  for (let t = 0; t < Math.max(1, Math.round(s * 60)); t++) { const f = animals.st.frames; draw(1 / 60); for (let k = 0; k < 200 && animals.st.frames === f; k++) await new Promise((r) => { setTimeout(r, 1); }); }
  draw(0);
}
let live = true, last = performance.now();
renderer.setAnimationLoop(() => { const now = performance.now(); if (live) draw(Math.min(0.1, (now - last) / 1000)); last = now; });
Object.assign(window, { __animals: { animals, look, step, info: renderer.info, recs } });
