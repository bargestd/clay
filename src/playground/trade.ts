// The selling points on a page of their own (playground/trade.html, dev only; docs/worklog/markets-session.md): the game's
// own renderer (src/render/trade.ts) and module, a sun with shadows, a bare ground. Nothing else runs.
//   ?show=corn,juice     which recipes (all of them without it), `n` of each with another seed, `gap` m apart
//   &chill=0..3          how cold the drinks are (without it: each stand its own); &close=<m> the closest level's reach
//   &level=close|near|mid|far  all of them at one level, wherever the camera is (else by distance as High does)
//   &night=1 &sun=<azimuth>,<elevation> &stock=0..1 &age=0..1
//   &cam=<x>,<y>,<z>&to=<x>,<y>,<z>&fov=50   three's axes; drag and wheel otherwise
// window.__trade: { trade, kinds, ready, look(cam, to, fov), draw() } for tools/trade/shots.mjs
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SharedUniforms } from '../render/materials';
import { Trade, TRADE_REC } from '../render/trade';
import { viewCull } from '../render/viewCull';
import table from '../render/tradeKinds.json';

const params = new URLSearchParams(location.search), num = (k: string, d: number) => Number(params.get(k) ?? d);
const list = (k: string) => params.get(k)?.split(',').map(Number);
const night = params.get('night') === '1';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 0.9 : 0.62;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 800);
scene.background = new THREE.Color(night ? 0x0b0f18 : 0x9fb9cc);
const [az, el] = (list('sun') ?? [215, 52]).map((d) => (d * Math.PI) / 180);
const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
const sun = new THREE.DirectionalLight(0xfff1dd, night ? 0.08 : 5.5);
sun.position.copy(sunDir).multiplyScalar(60);
sun.castShadow = !night && params.get('shadow') !== '0';
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 });
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, night ? 0.1 : 0.9));
// (a plain sky to reflect: steel and glass are black without one)
{
  const sky = new THREE.Scene(), dome = new THREE.SphereGeometry(10, 16, 12), c: number[] = [], p = dome.getAttribute('position');
  const top = new THREE.Color(night ? 0x05080f : 0x4f83b8), low = new THREE.Color(night ? 0x1a1a1c : 0xcfd9dc), dirt = new THREE.Color(night ? 0x030303 : 0x6d5b45), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; k.copy(y < 0 ? dirt : low).lerp(y < 0 ? dirt : top, Math.max(0, y) ** 0.6); c.push(k.r, k.g, k.b); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  sky.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(sky).texture;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d7a63, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

const shared: SharedUniforms = { uNight: { value: night ? 1 : 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: num('wet', 0) }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;
const level = params.get('level');
const trade = new Trade(scene, shared, 280, 28, (_, out) => { out.fill(0); }, level === 'close' ? 300 : level ? 0 : num('close', 9));
trade.group.traverse((o) => { o.receiveShadow = true; });

const kinds = table.kinds as { id: string; name?: string; gone?: boolean; box?: number[] }[];
const want = params.get('show')?.split(',') ?? kinds.filter((k) => !k.gone).map((k) => k.id);
const n = num('n', 1), gap = num('gap', 0), recs: number[] = [], at: string[] = [];
let x = 0;
for (const id of want) {
  const i = kinds.findIndex((k) => k.id === id);
  if (i < 0) { at.push(`${id}: none`); continue; }
  const w = Math.max(kinds[i].box?.[3] ?? 2, 1) + 0.8;
  for (let j = 0; j < n; j++) {
    const s = gap || w;
    // (its front south, towards the camera)
    recs.push(i, x + s / 2, 0, 0, Math.PI, 101 + j * 37 + i * 1009, 0, 0, 0, 1, num('stock', 1), num('age', 0.35), 1 + (params.has('chill') ? (num('chill', 0) + 1) * 4 : 0), 0);
    x += s;
  }
  at.push(kinds[i].name ?? id);
}
for (let k = 1; k < recs.length; k += TRADE_REC) recs[k] -= x / 2;
trade.setPlaced(new Float32Array(recs));
document.getElementById('at')!.textContent = at.join(' · ');

const orbit = new OrbitControls(camera, renderer.domElement);
function look(cam: number[], to: number[], fov = 50): void {
  camera.position.fromArray(cam); camera.fov = fov; camera.updateProjectionMatrix(); orbit.target.fromArray(to); orbit.update();
}
look(list('cam') ?? [0, 2.2, Math.max(5, x * 0.75)], list('to') ?? [0, 1, 0], num('fov', 50));
const size = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size);
size();
function draw(): void {
  camera.updateMatrixWorld();
  if (level) trade.setReach(level === 'far' ? 400 : 2000, level === 'near' || level === 'close' ? 300 : 0);
  // (far: the middle level's share of the reach is 0.4: seen from further than that by a camera told so)
  trade.update(level === 'far' ? FAR.set(0, 250, 0) : camera.position, 12);
  trade.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.receiveShadow = true; m.castShadow = m.name === 'props' || m.name === 'trade_far'; } });
  renderer.render(scene, camera);
}
const FAR = new THREE.Vector3();
viewCull.setMargin(0);
const ready = trade.load(renderer).then(async () => { for (let k = 0; k < 60; k++) { draw(); await new Promise((r) => setTimeout(r, 10)); } });
void ready.then(() => renderer.setAnimationLoop(() => { orbit.update(); draw(); }));
Object.assign(window, { __trade: { trade, kinds, ready, look, draw, info: renderer.info } });
