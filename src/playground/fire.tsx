// Fire and smoke (playground/fire.html, dev only; docs/game/vehicle-life.md, docs/research/vehicle-fire): a car of the game on a road with earth beside it and a wall near, under the
// game's own sky, sun, lamps and post chain, and the very module the game imports (src/game/blaze.ts over wasm/accra-ground blaze.rs). A new system is proved here before it is wired in.
//   ?q=<preset>&qset=...  as in the game   &car=<its name in vehicles.json>   &ui=0  the view alone   &hold=1  draws only when asked   &w=&h=&dpr=  the picture's size
// window.__fire: { ready, blaze, state, set(o), blast(o), at(t) the explosion t seconds in, draw(n, dt), view(name), look(from, to, fov), shot(name), cost(o), info }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './lights.css';
import { getQuality } from '../core/quality';
import { setWind } from '../core/wind';
import { registerAccraIcons } from '../editor/icons';
import { SidePane } from './SidePane';
import { button, buttons, custom, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { levelBytes, pack, packPaint, started, type Pack } from '../editor/vehiclePreview';
import { Blaze, FIRES } from '../game/blaze';
import { HL } from '../game/shared';
import { carSlotsAre } from '../npc/carEdits';
import { carArrays, carKernel, HOW } from '../npc/carLevels';
import { levelGeometry, setPanels, type LodRec } from '../npc/assets';
import { PANEL_AT } from '../npc/layout';
import { vehicleMaterial, type LifeUniforms } from '../npc/materials';
import { lifeWarm, vehicleRole, type VehicleLook } from '../npc/vehicleLook';
import { makeWearTile, WEAR_TRY, wearTry } from '../npc/wear';
import { ANTI_TILE_GLSL, setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import { loadKtx2 } from '../render/ktx2';
import type { Lighting } from '../render/lighting';
import { LocalLights } from '../render/lights';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { viewCull } from '../render/viewCull';
import { compileAheadFor } from '../render/warm';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0';
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };
type V3 = [number, number, number];
/** the step of `gameFire` each preset has (src/game/blaze.ts FIRES) */
const STEP: Record<string, number> = { low: 1, medium: 2, high: 3, ultra: 4 };

const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90000), orbit = new OrbitControls(camera, canvas);
camera.layers.enableAll(); orbit.maxPolarAngle = Math.PI * 0.55; orbit.minDistance = 0.5;
const lights = LocalLights.install(renderer, q, q.lightShapes, true, false);
if (q.lights > 0 && lights) scene.userData.localLights = lights;
lights?.attach(scene);
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2); blank.needsUpdate = true;
const HALF = 512;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-HALF, HALF, 1 / (2 * HALF), 1 / (2 * HALF)) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) },
  uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
const sky = new Sky(renderer, scene, shared); sky.fog.near = 9000; sky.fog.far = 40000;
let lighting: Lighting | null = null, blaze: Blaze, p: Pack | null = null;
const state = { car: params.get('car') || 'lp-vw-golf-gti', sunAz: 215, sunEl: 48, night: false, wind: 3, windTo: 60, slow: false, still: params.get('hold') === '1', scrub: -1, seed: 1, strength: 1, lamps: true,
  engine: 1, fire: 0, fumes: 0, burnt: 0, smoke: 0, bonnetOff: false, grind: false, revs: 0.3, cook: false, clock: 0 };

// ------------------------------------------------------------------ the place: a road 9 m wide, earth on both sides of it, and a wall
const ROAD = 4.5, WALL_Z = -7.2, wallAt = { x0: -9, x1: 5, z: WALL_Z, h: 2.6 };
const maps = { a: { value: null as THREE.Texture | null }, n: { value: null as THREE.Texture | null }, g: { value: null as THREE.Texture | null }, gn: { value: null as THREE.Texture | null } };
/** a surface from the game's own scans: `road`: by where it is, asphalt or earth; else one layer */
function scan(kind: 'floor' | 'wall'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRoad: maps.a, tRoadN: maps.n, tGround: maps.g, tGroundN: maps.gn });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tRoad; uniform sampler2DArray tRoadN; uniform sampler2DArray tGround; uniform sampler2DArray tGroundN; varying vec3 vAt; vec2 bump = vec2(0.0);\n${ANTI_TILE_GLSL}`)
      .replace('#include <color_fragment>', kind === 'wall'
        ? `{ vec2 w = vAt.xy; vec2 dx = dFdx(w) * 0.4, dy = dFdy(w) * 0.4; AtS a = atAt(atHex(w * 0.4 / ${0.6}), w * 0.4, vec2(0.0), true); vec3 c; AT_ALB(c, a, tRoad, 4.0, dx, dy); vec4 nn; AT_NRM1(nn, a, tRoadN, 4.0, dx, dy); bump = nn.xy; diffuseColor.rgb = c * vec3(1.05, 1.0, 0.92); }`
        : `{ vec2 w = vAt.xz; float road = smoothstep(${ROAD} + 0.12, ${ROAD} - 0.12, abs(w.y) + 0.1 * sin(w.x * 1.9) + 0.06 * sin(w.x * 5.3));
          vec3 c = vec3(0.0); vec2 b = vec2(0.0); vec2 u = w * 0.45, dx = dFdx(u), dy = dFdy(u);
          if (road > 0.0) { AtS a = atAt(atHex(u / 0.6), u, vec2(0.0), true); vec3 k; AT_ALB(k, a, tRoad, 1.0, dx, dy); vec4 nn; AT_NRM1(nn, a, tRoadN, 1.0, dx, dy); c += k * road; b += nn.xy * road; }
          if (road < 1.0) { AtS a = atAt(atHex(u / 0.6), u, vec2(0.0), true); vec3 k; AT_ALB(k, a, tGround, 0.0, dx, dy); vec4 nn; AT_NRM1(nn, a, tGroundN, 0.0, dx, dy); c += k * (1.0 - road); b += nn.xy * (1.0 - road); }
          float line = step(abs(w.y), 0.06) * step(fract(w.x / 9.0), 0.33) * road; c = mix(c, vec3(0.62), line * 0.8); bump = b; diffuseColor.rgb = c; }`)
      .replace('#include <normal_fragment_maps>', kind === 'wall' ? 'normal = normalize(normal + (viewMatrix * vec4(bump.x, bump.y, 0.0, 0.0)).xyz * 0.8);' : 'normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, -bump.y, 0.0)).xyz * 0.8);');
  };
  m.customProgramCacheKey = () => `fire-${kind}`;
  return m;
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), scan('floor')); floor.receiveShadow = true; scene.add(floor);
const wall = new THREE.Mesh(new THREE.BoxGeometry(wallAt.x1 - wallAt.x0, wallAt.h, 0.18).translate((wallAt.x0 + wallAt.x1) / 2, wallAt.h / 2, wallAt.z - 0.09), scan('wall')); wall.castShadow = wall.receiveShadow = true; scene.add(wall);
const far = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0xa79a86, roughness: 0.9 }); for (const [x, z, w, h, d] of [[-26, -30, 14, 7, 10], [-4, -36, 12, 4, 9], [20, -32, 16, 9, 12], [46, -40, 12, 6, 12], [-50, -44, 16, 11, 14], [34, 42, 14, 7, 10], [-30, 44, 18, 6, 12]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z), m); b.castShadow = b.receiveShadow = true; far.add(b); } scene.add(far); }
// two street lamps, to see smoke under them
const LAMPS: V3[] = [[7, 6.2, 5.6], [-17, 6.2, 5.6]];
for (const [x, y, z] of LAMPS) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, y, 10).translate(x, y / 2, z), new THREE.MeshStandardMaterial({ color: 0x777b7d, metalness: 0.5, roughness: 0.5 })); o.castShadow = true; scene.add(o); }
const lampRecs = new Float32Array(LAMPS.length * 20); LAMPS.forEach(([x, y, z], i) => lampRecs.set([x, y, z, 22, 0, -1, 0.0, Math.cos(1.25), 1500, 1150, 640, Math.cos(0.7), 0.12, 0, 1, 0, 0, 0, 0, 0], i * 20));
function wallHit(x: number, y: number, z: number, _dx: number, dz: number, reach: number, out: Float32Array): boolean {
  if (dz >= -0.05 || y > wallAt.h) return false; const t = (wallAt.z - z) / dz, at = x + _dx * t; if (t < 0 || t > reach || at < wallAt.x0 || at > wallAt.x1) return false; out[0] = t; out[1] = 0; out[2] = 1; return true;
}

// ------------------------------------------------------------------ the car
const life = new THREE.DataTexture(new Float32Array(512 * 4), 512, 1, THREE.RGBAFormat, THREE.FloatType); life.minFilter = life.magFilter = THREE.NearestFilter; life.generateMipmaps = false;
const u: LifeUniforms = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uLife: { value: life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 }, uWearAt: WEAR_TRY };
const health = new Float32Array(24), matrix = new THREE.Matrix4(), box = new Float32Array([-2, 0, -0.9, 2, 1.45, 0.9]);
let group3: THREE.Group | null = null, slot = 0, carX = 0;
async function makeCar(): Promise<void> {
  const kernel = await carKernel(); slot = p!.recs.findIndex((r) => r?.name === state.car); const rec = p!.recs[slot] as unknown as { len?: number; wid?: number; hgt?: number; panels?: number[][]; g?: LodRec };
  if (slot < 0 || !rec.g) throw new Error(`${state.car}: not in the pack`);
  const { buf, at } = await levelBytes(`${import.meta.env.BASE_URL}data/v1/npc/vehicles0g.bin`, rec.g, 24, false), L = { ...rec.g, v: rec.g.v - at, i: rec.g.i - at } as LodRec;
  const body = carArrays(kernel, buf, [{ L, slot }], 24, HOW.split | HOW.pane | HOW.wide), base = levelGeometry(body, 60).geom;
  setPanels(p!.panels, slot, rec.panels);
  if (group3) { scene.remove(group3); }
  const g = group3 = new THREE.Group(), tex = p!.atlas ? new THREE.Texture(p!.atlas) : null; if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; }
  const look = (pane: boolean): VehicleLook => ({ gloss: Math.max(1, q.lifeGloss), retro: false, wear: q.carWear, pane, glassR: { value: 1e4 }, data: p!.cabin }), panels = { table: p!.panels, check: false, inside: true };
  const add = (idx: Uint16Array | Uint32Array, m: THREE.Material, order = 0): void => { const o = new THREE.InstancedBufferGeometry(); for (const k in base.attributes) if (k !== 'aStart') o.setAttribute(k, base.attributes[k]); o.setIndex(new THREE.BufferAttribute(idx, 1)); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); started(o); const mesh = new THREE.Mesh(o, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.receiveShadow = true; g.add(mesh); };
  add(body.idx, vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look(false), q.lifeLamps, panels, true)); add(body.idx, vehicleMaterial(u, shared, p!.half, false, true, null, p!.wheels[0], null, 0, panels), 2);
  if (body.glass) add(body.glass, vehicleMaterial(u, shared, p!.half, false, false, null, null, look(true), 0, panels), 3);
  scene.add(g); const l = (rec.len ?? 4.3) / 2, w = (rec.wid ?? 1.8) / 2; box.set([-l, 0, -w, l, rec.hgt ?? 1.45, w]); record();
}
/** the car as the street's texture has one: where, its paint, what has been done to it */
function record(): void {
  const d = life.image.data as Float32Array, yaw = Math.PI / 2;
  wearTry.value[0].set(0.15, 0, state.fumes > 0.3 ? 0.6 : 0.1, 0); wearTry.value[1].set(Math.max(state.burnt, state.fire * 0.5), 0, 0, 0);
  d.set([carX, 0, 0, yaw, carX, 0, 0, yaw, packPaint('#8e2a22', slot, 'metallic'), slot * 8 + (state.night ? 4 : 0) + 512, 2000.5, 0], 0); d.fill(0, PANEL_AT * 4, PANEL_AT * 4 + 16); d[PANEL_AT * 4 + 8] = d[PANEL_AT * 4 + 9] = state.bonnetOff ? 0.9 : 0; life.needsUpdate = true;
  matrix.makeTranslation(carX, 0, 0);
  health.fill(0); health[HL.body] = 1 - state.burnt; health[HL.engine] = state.engine; health[HL.fire] = state.fire; health[HL.burnt] = state.burnt; health[HL.smoke] = state.smoke; health[HL.fumes] = state.fumes * state.revs; health[HL.off] = state.bonnetOff ? 1 : 0; health[HL.grind] = 0;
}

// ------------------------------------------------------------------ light and weather
function sun(): void {
  const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl), d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl); else sky.setSunDirection(d); u.uSun.value.copy(d);
}
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); record(); }
function wind(): void { setWind({ speed: state.wind, from: state.windTo + 180 }); }

// ------------------------------------------------------------------ the frame
let lastT = 0, t0 = 0, sparking = 0;
const up = new THREE.Vector3(0, 1, 0), lampAt = new THREE.Vector3();
function step(dt: number): void {
  // (what the physics would say, second by second: the fire grows, the tank goes)
  if (state.cook) { state.clock += dt; const t = state.clock; state.smoke = t < 4 ? 0.25 : t < 8 ? 0.6 : 1; state.engine = t < 4 ? 0.5 : t < 8 ? 0.3 : 0.05; state.fire = Math.min(1, Math.max(0, (t - 8) / 7)); if (t > 17) { state.cook = false; blastNow(); } record(); }
  if (state.grind) { sparking += dt; for (let i = 0; sparking > 1 / 60 && i < 4; i++) { sparking -= 1 / 60; blaze.spark(carX - 1.3, 0.02, -0.85, 14, 0.4, 0.8); } }
  if (slot >= 0 && p) blaze.vehicle(0, matrix, box, health);
}
function draw(dt: number, moved = true): void {
  u.uLifeTime.value += dt; camera.updateMatrixWorld(); sky.follow(camera);
  if (moved) step(dt);
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null);
  if (lighting) lighting.update(camera.position.y);
  blaze.update(moved ? dt : 0, camera, state.night ? 1 : 0);
  if (lights) { if (state.lamps && state.night) lights.moving(lampRecs); lights.time = u.uLifeTime.value; lights.hour = state.night ? 20.5 : 12; lights.frame(camera, state.night, 0, 3); lights.drawShadows(scene, camera); }
  if (lighting) lighting.render(dt); else { lights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lights?.bind(false); }
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = Number(params.get('w')) || canvas.clientWidth || innerWidth, h = Number(params.get('h')) || canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); lighting?.setSize(); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', size);
function loop(t: number): void {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t; if (state.still) return;
  orbit.update(); if (state.scrub >= 0) draw(0.016, false); else { t0 += state.slow ? dt * 0.15 : dt; draw(state.slow ? dt * 0.15 : dt); }
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = ''; }
}
function blastNow(): void { state.burnt = 1; state.fire = 1; state.smoke = 1; state.scrub = -1; record(); blaze.blast(carX - box[3] * 0.55, 0.35, 0, state.strength, 0); t0 = 0; told(); }
/** the explosion alone, `t` seconds in: everything gone, the dice thrown from the seed, and stepped there */
function at(t: number, o: { car?: boolean } = {}): void {
  blaze.clear(state.seed); state.cook = false; state.burnt = state.fire = state.smoke = 0; record(); camera.updateMatrixWorld();
  if (o.car === false) blaze.blast(0, 0.1, 0, state.strength, -1); else { state.burnt = state.fire = state.smoke = 1; record(); blaze.blast(carX - box[3] * 0.55, 0.35, 0, state.strength, 0); }
  const n = Math.max(1, Math.round(t * 60)); for (let i = 0; i < n; i++) { step(1 / 60); blaze.update(i === n - 1 && t === 0 ? 0.001 : 1 / 60, camera, state.night ? 1 : 0); }
}
function look(from: V3, to: V3, fov = 50): void { camera.position.set(...from); orbit.target.set(...to); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(orbit.target); orbit.update(); }
const VIEWS: Record<string, [V3, V3, number]> = {
  'Eye level, 12 m': [[3, 1.7, 11.6], [0, 2.2, 0], 62], 'Eye level, 40 m': [[14, 1.7, 37.5], [0, 5, 0], 45], 'From above': [[9, 24, 15], [0, 1, 0], 55], 'The bonnet': [[5.2, 1.7, 2.6], [1.3, 1.1, 0], 50], 'The tail': [[-5.4, 1.2, 2.2], [-2, 0.6, 0], 50], 'The ground': [[0.5, 9, 4], [0, 0, 0], 60], 'The wall': [[-5, 1.7, 0.5], [-2, 1.3, WALL_Z], 60], 'Far off, 120 m': [[40, 8, 113], [0, 14, 0], 40], 'A driver': [[14, 1.3, 1.8], [0, 1.6, 0], 60],
};
function view(n: string): void { const v = VIEWS[n]; if (v) look(...v); }
async function shot(name: string): Promise<string> { const r = await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.93) }); return r.ok ? name : `HTTP ${r.status}`; }
/** ms a frame, a wait for the card at each sample's end: the given states in turns, the median of the rounds */
async function cost(kinds: Record<string, () => void>, o: { rounds?: number; frames?: number; step?: number } = {}): Promise<Record<string, number>> {
  const { rounds = 7, frames: n = 40 } = o, gl = renderer.getContext(), one = new Uint8Array(4), out: Record<string, number[]> = {}, names = Object.keys(kinds), was = state.still; state.still = true;
  const sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); };
  for (let r = 0; r <= rounds; r++) for (let k = 0; k < names.length; k++) {
    const name = names[(k + r) % names.length]; kinds[name](); for (let i = 0; i < 8; i++) draw(0, false); sync();
    const t = performance.now(); for (let i = 0; i < n; i++) draw(o.step ?? 0, (o.step ?? 0) > 0); sync(); if (r) (out[name] ??= []).push((performance.now() - t) / n); await new Promise((d) => { setTimeout(d, 5); });
  }
  state.still = was; return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.sort((a, b) => a - b)[v.length >> 1].toFixed(3)]));
}

// ------------------------------------------------------------------ the panel
let version = 0; const hear = new Set<() => void>();
const told = (): void => { version++; for (const f of hear) f(); };
const go = (k: string, v: string): void => { const s = new URLSearchParams(location.search); s.set(k, v); location.search = s.toString(); };
const reset = (): void => { Object.assign(state, { engine: 1, fire: 0, fumes: 0, burnt: 0, smoke: 0, bonnetOff: false, grind: false, cook: false, clock: 0, scrub: -1 }); blaze.clear(state.seed); record(); told(); };
function items(): Items {
  const per = (l: string, k: 'smoke' | 'fire' | 'burnt' | 'fumes' | 'revs', h?: string) => slider(l, Math.round(state[k] * 100), [0, 100, 1], (x) => { state[k] = x / 100; if (k === 'smoke') state.engine = 1 - 0.9 * state.smoke; record(); told(); }, { suffix: ' %', hint: h });
  return [
    group('What happens', [
      buttons(button('Blow it up', blastNow), button('Smoke, fire, then the tank', () => { reset(); state.cook = true; told(); })),
      buttons(button('Petrol on the ground', () => blaze.catchFire(3.5, 0, -2.6, 1.6, 14)), button('As new', reset)),
      slider('How strong', state.strength, [0.3, 3, 0.1], (x) => { state.strength = x; told(); }, { hint: '1 is a car\u2019s tank; a bus or a tanker is 2 to 3.' }),
      buttons(button('Five in a row', () => { let n = 0; const next = (): void => { blaze.blast(-16 + n * 8, 0.3, n % 2 ? 1.5 : -1.5, state.strength, -1); if (++n < 5) setTimeout(next, 650); }; next(); })),
    ]),
    group('The explosion, held', [
      slider('Seconds in', Math.max(0, state.scrub), [0, 30, 0.01], (x) => { state.scrub = x; at(x); told(); }, { suffix: ' s', hint: 'Worked out again from its start each time.' }), slider('Which one', state.seed, [1, 40, 1], (x) => { state.seed = x; if (state.scrub >= 0) at(state.scrub); told(); }),
      buttons(button('Let it run', () => { state.scrub = -1; told(); }, { active: state.scrub < 0 })), toggle('Slow motion', state.slow, (x) => { state.slow = x; told(); }),
    ]),
    group('The car', [
      per('Engine smoke', 'smoke', 'Steam first, then grey, then thick and black.'), per('On fire', 'fire'), per('Burnt', 'burnt'), per('Worn engine\u2019s fumes', 'fumes'), per('How hard it revs', 'revs'),
      toggle('Bonnet open', state.bonnetOff, (x) => { state.bonnetOff = x; record(); told(); }), toggle('Bare metal on the road', state.grind, (x) => { state.grind = x; told(); }),
      select('Which', state.car, p!.recs.filter((r) => r && (r as unknown as { g?: LodRec }).g).map((r) => ({ value: r!.name, label: r!.name.replace(/^lp-/, '').replace(/-/g, ' ') })), (x) => go('car', x)),
    ]),
    group('Air and light', [
      slider('Wind', state.wind, [0, 14, 0.5], (x) => { state.wind = x; wind(); told(); }, { suffix: ' m/s' }), slider('Blowing to', state.windTo, [0, 360, 5], (x) => { state.windTo = x; wind(); told(); }, { suffix: '\u00b0' }),
      slider('Sun, compass', state.sunAz, [0, 360, 1], (x) => { state.sunAz = x; sun(); told(); }, { suffix: '\u00b0' }), slider('Sun, height', state.sunEl, [2, 88, 1], (x) => { state.sunEl = x; sun(); told(); }, { suffix: '\u00b0' }), toggle('Night', state.night, (x) => { night(x); told(); }), toggle('Street lamps', state.lamps, (x) => { state.lamps = x; told(); }),
    ]),
    group('Look from', [custom('views', () => <div className="li-views">{Object.keys(VIEWS).map((n) => <button key={n} type="button" className="btn" onClick={() => view(n)}>{n}</button>)}</div>)]),
    group('What it is doing', [row('Puffs', `${blaze.seen.puffs} of ${blaze.caps.puffs}`), row('Sparks, pieces', `${blaze.seen.sparks}, ${blaze.seen.pieces}`), row('Lights', String(blaze.seen.lights)), row('Burnt patches', String(blaze.seen.marks)), row('The kernel\u2019s step', `${blaze.seen.step.toFixed(2)} ms`), note('Click one of these to read it again.', { inline: true }), buttons(button('Read again', told))]),
    group('Quality', [select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (x) => go('q', x))]),
  ];
}
function Side(): ReactNode { useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version); return <SidePane title="Fire and smoke" icon="streetlife" items={items()} />; }

async function main(): Promise<void> {
  say('Setting up\u2026', 60); viewCull.setMargin(q.viewCull);
  if (q.light) { lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q }); lighting.setGround(() => 0); lighting.local = lights; compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer); }
  size(); camera.updateMatrixWorld();
  const root = `${import.meta.env.BASE_URL}textures/`, t = await loadKtx2(renderer, ['roads_albedo', 'roads_normal', 'ground_albedo', 'ground_normal'].map((n) => `${root}${n}.ktx2`), { repeat: true, color: [true, false, true, false], aniso: 8 });
  [maps.a.value, maps.n.value, maps.g.value, maps.gn.value] = t.textures;
  const o = new URLSearchParams(params.get('caps') ?? ''), caps = { ...FIRES[STEP[q.preset] ?? 3]! }; for (const [k, v] of o) (caps as unknown as Record<string, number>)[k] = Number(v);
  blaze = new Blaze(scene, 0, caps, null, 0, { renderer, sun: () => lighting?.sun ?? sky.sun, hemi: () => sky.hemi, fog: () => sky.fog.color, haze: shared.uHaze, composer: lighting?.post.composer ?? null, lights: lights ? (r) => lights.moving(r) : null,
    lamp: lights ? (v) => { const l = lights.luxAt(lampAt.copy(v), up, true); return Math.min(2, (l[0] ?? 0) / 40); } : null, wall: wallHit });
  (window as unknown as { __fire: { blaze: Blaze } }).__fire.blaze = blaze; wind(); night(false);
  p = await pack(`${import.meta.env.BASE_URL}data/v1/npc/`); carSlotsAre(p.recs.map((r) => r?.name ?? null)); (vehicleRole.value as Float32Array).set(p.role); lifeWarm.value = 0; if (q.carWear > 1) void makeWearTile();
  await Promise.all([makeCar(), blaze.load()]);
  registerAccraIcons(); if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  view('Eye level, 12 m'); say('', 0.1); requestAnimationFrame(loop);
}
Object.assign(window, { __fire: { state, renderer, scene, camera, view, look, at, shot, cost, night, reset, sun: (az: number, el: number) => { state.sunAz = az; state.sunEl = el; sun(); }, set: (o: Partial<typeof state>) => { Object.assign(state, o); wind(); sun(); record(); told(); }, blast: blastNow,
  /** `secs` gone by without a picture of each step */
  run: (secs: number) => { camera.updateMatrixWorld(); for (let i = Math.round(secs * 60); i > 0; i--) { step(1 / 60); blaze.update(1 / 60, camera, state.night ? 1 : 0); } },
  draw: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) draw(dt, dt > 0); }, get lighting() { return lighting; }, get lights() { return lights; }, get time() { return t0; },
  get info() { return { preset: q.preset, seen: blaze.seen, programs: renderer.info.programs?.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, glError: renderer.getContext().getError() }; } } });
const ready = main(); ready.catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); });
Object.assign((window as unknown as { __fire: object }).__fire, { ready });
