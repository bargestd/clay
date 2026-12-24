// The shops' insides on a plain wall of bays (playground/shops.html, dev only; docs/worklog/markets-shops.md): the chunk of
// src/render/shopStock.ts as src/render/materials.ts is to call it, nothing else of the game. The upper row of bays is flat
// wall; on the right three bays stand in a real recess, as the authored buildings' fronts do.
//   ?kind=0..5|mix &stock=0..1 &time=0..24 &dist=<m> &turn=<degrees off square> &depth=<m> &seed=<n> &lod=1|2 &at=<bay> &eye=<m> &fov=
//   ?pieces=<name>,<name>|all [&mid=1]: the street-front pieces (or a recipe by its id) instead (shopPieces.ts)
//   ?fronts=1 what each shop puts out stands before its bay
//   &ui=0 hides the sliders; window.__shops = { set(values), draw(), ready, info }
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loaded, recipe, showPieces } from './shopPieces';
import { SHOP_KINDS, SHOP_ROOM_GLSL, loadShopStock, shopStockUniforms } from '../render/shopStock';

const params = new URLSearchParams(location.search);
const V: Record<string, number> = { kind: -1, stock: 0.9, time: 11, dist: 7, turn: 0, depth: 3.2, seed: 1, lod: 2, at: 3, eye: 1.65, fov: 50, look: 1.35, lit: 1 };
for (const k of Object.keys(V)) { const q = params.get(k); if (q !== null && q !== 'mix') V[k] = Number(q); }
const BW = 3.6, N = 9;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(params.has('dpr') ? Number(params.get('dpr')) : 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 800);
const sky = new THREE.Color(), sun = new THREE.DirectionalLight(0xfff1dd, 5), hemi = new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, 1);
scene.background = sky;
scene.add(sun, sun.target, hemi);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d7a63, roughness: 1 }));
scene.add(ground);

const u = shopStockUniforms(), own = { uShop: { value: new THREE.Vector4() }, uRoomD: { value: 3.2 }, uNight: { value: 0 }, uLod: { value: 2 } };
function wall(lod: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xc9b89a, roughness: 0.95 });
  m.defines = { SHOP_ROOM: lod };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBay;\nvarying vec4 vBay;\nvarying vec3 vW, vNW;\n')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBay = aBay; vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vNW = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vBay;                  // metres along the bay and up, the bay's number, 1 in the recess
      varying vec3 vW, vNW;
      uniform vec4 uShop; uniform float uRoomD, uNight;
      ${SHOP_ROOM_GLSL}`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      {
        float sPx = max(max(fwidth(vBay.x), fwidth(vBay.y)), 1e-4), dist = length(vW - cameraPosition), pxS = dist * fwidth(vW.y) / max(dist, 1e-3);
        vec4 op = vBay.w > 0.5 ? vec4(0.0, ${BW.toFixed(2)} - 0.55, 0.04, 2.45) : vec4(0.275, ${BW.toFixed(2)} - 0.275, 0.04, 2.45);
        float d0 = max(max(op.x - vBay.x, vBay.x - op.y), max(op.z - vBay.y, vBay.y - op.w));
        float win = 1.0 - smoothstep(-sPx * 0.6, sPx * 0.6, d0);
        float sg = 1.0 - smoothstep(-sPx * 0.6, sPx * 0.6, max(abs(vBay.x - ${(BW / 2).toFixed(2)}) - ${(BW / 2 - 0.1).toFixed(2)}, max(2.55 - vBay.y, vBay.y - 3.15)));
        float hb = shHash(vec2(vBay.z, uShop.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.5, 0.05, 0.04), vec3(0.05, 0.18, 0.4), step(0.5, hb)) , sg * step(vBay.w, 0.5));
        if (win > 0.003) {
          vec3 nW = normalize(vNW), tW = normalize(cross(vec3(0.0, 1.0, 0.0), nW)), dir = normalize(vW - cameraPosition);
          vec3 dF = vec3(dot(dir, tW), dir.y, dot(dir, nW)), sF = vec3(dot(uShopSunDir, tW), uShopSunDir.y, dot(uShopSunDir, nW));
          float kind = uShop.x < -0.5 ? mod(vBay.z, 6.0) : uShop.x;
          // (a pixel's width square on: what the eye's angle makes of this distance, not the wall's slant)
          float px = dist * 2.0 / (projectionMatrix[1][1] * resY);
          vec3 c = shopRoom(vBay.xy, dF, op, vec3(op.x + op.y, 3.1, uRoomD), vec4(kind, uShop.y, vBay.z * 7.0 + uShop.z * 31.0, uShop.w), sF, step(0.0, sF.z), uNight, dist, px);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0), win);
          roughnessFactor = mix(roughnessFactor, 1.0, win);
          totalEmissiveRadiance += c * win;
        }
      }`).replace('#include <common>', '#include <common>\nuniform float resY; uniform mat4 projectionMatrix;');
    Object.assign(sh.uniforms, { resY: { value: 0 } });
    resU.push(sh.uniforms.resY as { value: number });
  };
  m.customProgramCacheKey = () => `shops${lod}`;
  return m;
}
const resU: { value: number }[] = [];
const mats = [wall(1), wall(1), wall(2)];
const pos: number[] = [], nor: number[] = [], bay: number[] = [], uv: number[] = [];
function quad(x0: number, x1: number, y0: number, y1: number, z: number, k: number, r: number, ox = 0): void {
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { pos.push(x, y, z); nor.push(0, 0, 1); uv.push(0, 0); bay.push(x - x0 + ox, y, k, r); }
}
for (let k = 0; k < N; k++) quad(k * BW, (k + 1) * BW, 0, 3.4, 0, k, 0);
// the recess: the opening's back 0.22 m in, its reveals round it
for (let k = N; k < N + 3; k++) quad(k * BW + 0.275, (k + 1) * BW - 0.275, 0, 2.6, -0.22, k, 1);
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aBay', new THREE.Float32BufferAttribute(bay, 4));
const mesh = new THREE.Mesh(g, mats[2]);
const X0 = -((N * BW) / 2);
mesh.position.x = X0;
scene.add(mesh);
const plain = new THREE.MeshStandardMaterial({ color: 0xc9b89a, roughness: 0.95 });
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plain); b.position.set(x + X0, y, z); scene.add(b); };
box((N + 3) * BW / 2, 3.4 + 1.6, -0.1, (N + 3) * BW, 3.2, 0.2);
for (let k = N; k < N + 4; k++) box(k * BW + (k === N ? 0.1375 : k === N + 3 ? -0.1375 : 0), 1.7, -0.15, k === N || k === N + 3 ? 0.275 : 0.55, 3.4, 0.3);
box((N + 1.5) * BW, 3, -0.15, 3 * BW, 0.85, 0.3);

const orbit = new OrbitControls(camera, renderer.domElement);
function apply(move = true): void {
  mesh.material = mats[V.lod];
  // the day: the sun rises behind the wall's left, stands in front of it, sets on its right (Accra, March)
  const a = ((V.time - 6) / 12) * Math.PI, up = Math.sin(a), dir = new THREE.Vector3(-Math.cos(a), Math.max(up, -0.2), 0.55).normalize();
  const day = THREE.MathUtils.smoothstep(up, -0.05, 0.25);
  const low = 1 - THREE.MathUtils.smoothstep(up, 0, 0.5);
  sun.position.copy(dir).multiplyScalar(60);
  sun.intensity = 5.5 * THREE.MathUtils.smoothstep(up, 0, 0.2);
  sun.color.setRGB(1, 0.94 - 0.35 * low, 0.84 - 0.55 * low);
  hemi.intensity = 0.06 + 1.9 * day;
  sky.setRGB(0.012 + 0.34 * day, 0.016 + 0.5 * day, 0.03 + 0.62 * day);
  renderer.toneMappingExposure = 0.62 + 0.35 * (1 - day);
  u.uShopSunDir.value.copy(dir);
  u.uShopSun.value.copy(sun.color).multiplyScalar(sun.intensity);
  // what the wall gets from the sky and off the ground
  u.uShopSky.value.setRGB(0.9, 1, 1.08).multiplyScalar(0.03 + 1.5 * day);
  u.uShopSky.value.r += 0.22 * sun.intensity * Math.max(up, 0); u.uShopSky.value.g += 0.2 * sun.intensity * Math.max(up, 0); u.uShopSky.value.b += 0.15 * sun.intensity * Math.max(up, 0);
  own.uNight.value = 1 - THREE.MathUtils.smoothstep(up, -0.1, 0.1);
  own.uShop.value.set(V.kind, V.stock, V.seed, V.lit);
  own.uRoomD.value = V.depth;
  if (move) {
    const x = X0 + (V.at + 0.5) * BW, t = (V.turn * Math.PI) / 180;
    camera.position.set(x + Math.sin(t) * V.dist, V.eye, Math.cos(t) * V.dist);
    orbit.target.set(x, V.look, 0);
    camera.fov = V.fov;
    camera.updateProjectionMatrix();
    orbit.update();
  }
}
const size = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size);
size();
function draw(): void { for (const r of resU) r.value = renderer.domElement.height; renderer.render(scene, camera); }

const ui = document.getElementById('ui')!;
if (params.get('ui') === '0') ui.style.display = 'none';
const rows: [string, string, number, number, number][] = [['kind', 'Sells', -1, 5, 1], ['stock', 'Stock', 0, 1, 0.01], ['time', 'Time', 0, 24, 0.25], ['dist', 'Distance', 0.6, 120, 0.1], ['turn', 'Slant', -80, 80, 1], ['depth', 'Depth', 1.6, 6, 0.1],
  ['seed', 'Shop', 0, 40, 1], ['at', 'Bay', 0, 11, 1], ['eye', 'Eye', 0.3, 12, 0.05], ['lit', 'Lamp', 0, 1, 1], ['lod', 'Form', 1, 2, 1]];
for (const [k, name, lo, hi, st] of rows) {
  const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output');
  Object.assign(i, { type: 'range', min: lo, max: hi, step: st }); i.value = String(V[k]);
  const say = () => { o.textContent = k === 'kind' ? (V.kind < 0 ? 'all' : SHOP_KINDS[V.kind]) : String(V[k]); };
  i.oninput = () => { V[k] = Number(i.value); say(); apply(['dist', 'turn', 'at', 'eye'].includes(k)); };
  l.append(name, i, o); say(); ui.append(l);
}
apply();
const pieces = params.get('pieces');
if (pieces) { ui.style.display = 'none'; await showPieces(pieces.split(','), params.has('mid'), renderer); }
if (params.has('fronts')) {
  for (let k = 0; k < N; k++) {
    const g = await recipe(`front-${SHOP_KINDS[V.kind < 0 ? k % 6 : V.kind]}`, V.stock, false, k);
    g.position.x = X0 + (k + 0.5) * BW; g.rotation.y = Math.PI;         // (the pieces face -z, this wall +z)
    scene.add(g);
  }
  await loaded();
  renderer.shadowMap.enabled = sun.castShadow = ground.receiveShadow = true;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 120 });
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
}
const ready = pieces ? Promise.resolve(0) : loadShopStock(renderer, u, params.get('tex') ?? '/pipeline/cache/trade/shops/room/').then((bytes) => { renderer.setAnimationLoop(() => { draw(); }); return bytes; });
Object.assign(window, { __shops: { set(v: Record<string, number>) { Object.assign(V, v); apply(); draw(); }, draw, ready, info: renderer.info } });
