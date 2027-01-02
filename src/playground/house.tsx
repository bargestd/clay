// The hero's house on a page of its own (playground/house.html, dev only): src/home/house.ts under the game's own sky, sun, lamps, ground and plants; nothing of the city. Kobina, 1 Jan
// 2027: "let's repurpose the building ... into a nice 2 storey house with interior and furnished for our hero". Wired into the game after he has seen it here.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &walk=1  on foot at the road   &hold=1  draws only when asked (__house.draw(n))   &night=1
// Click the view to walk: W A S D or the arrows, the mouse looks, Shift runs, F opens or shuts a door, Esc lets go. Doors open for whoever comes to them.
// window.__house: { ready, house, draw(n), view(name), VIEWS, look(from, to, fov), walk(on, at), sun(az, el), night(on), cost(o), info }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, House as Icon } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, group, note, slider, toggle, type Items } from '../editor/ui/panel/items';
import { useGround } from '../gen/groundKernel';
import { nodeBounds, slopeMips } from '../gen/terrainMaps';
import { TerrainSampler, type HeightGrid, type TerrainData } from '../gen/terrainSampler';
import { House, houseReach, LIST, PARTS } from '../home/house';
import { setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import type { Lighting } from '../render/lighting';
import { LocalLights } from '../render/lights';
import { loadKtx2 } from '../render/ktx2';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { createRoadUniforms, loadRoadTextures, updateRoadOrigin } from '../render/roadMaterial';
import { Sky } from '../render/sky';
import { TerrainRenderer } from '../render/terrain';
import { viewCull } from '../render/viewCull';
import type { Vegetation } from '../render/vegetation';
import { compileAheadFor } from '../render/warm';
import initGen, * as genKernel from '../wasm/pkg/accra_gen.js';

const params = new URLSearchParams(location.search); if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!; let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };
const LEVEL = 8, HALF = 5000, TURN = THREE.MathUtils.degToRad(Number(params.get('turn') ?? 20));
type V3 = [number, number, number];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap)); renderer.toneMapping = THREE.ACESFilmicToneMapping; setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
const lights = LocalLights.install(renderer, q, true), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 90000), orbit = new OrbitControls(camera, canvas); orbit.maxPolarAngle = Math.PI * 0.97; orbit.zoomToCursor = true;
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2); blank.needsUpdate = true;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-HALF, HALF, 1 / (2 * HALF), 1 / (2 * HALF)) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
const sky = new Sky(renderer, scene, shared); sky.fog.near = 9000; sky.fog.far = 40000; lights?.attach(scene);
const roadU = createRoadUniforms(q.roadWear, q.groundDetail, 0), state = { sunAz: 200, sunEl: 48, night: params.get('night') === '1' };
let lighting: Lighting | null = null, terrain: TerrainRenderer | null = null, sampler: TerrainSampler | null = null, veg: Vegetation | null = null, house: House | null = null;
const subs = new Set<() => void>(); let turn = 0; const toldUi = (): void => { turn++; for (const f of subs) f(); };
function sun(): void { if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl); else { const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl); sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))); } }
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); toldUi(); }

/** the house's own places: along it to the road, away from the sea, up from its ground floor */
export const VIEWS: Record<string, [V3, V3, number?]> = {
  'From the road': [[33, 1.5, 1.3], [8, 2, 2.6], 55], 'The drive': [[19.5, 0.2, 1.2], [8, 1.2, 2.8], 66], 'Its front door': [[13.4, 0.8, 1.2], [8, 1.5, 1.9], 62], 'From the beach': [[-3, -31, 1.6], [-1, -5, 2.8], 56], 'The garden': [[-14.5, -13.6, 1.3], [0, -5.5, 2.6], 68], 'The terrace': [[-9.3, -8.9, 1.62], [5, -6.4, 1.2], 72], 'The balcony': [[7.1, -6.0, 4.9], [-2, -6.9, 4.0], 74], 'Its back': [[-15.5, 9.8, 1.3], [0, 4, 2.8], 70],
  'The hall': [[7.3, 1.3, 1.62], [0, 2.2, 1.3], 76], 'The stairs': [[-1.1, 2.2, 1.62], [2.6, 5, 2.1], 74], 'The living room': [[-2.4, -1.7, 1.62], [6.5, -3.7, 0.9], 74], 'Living room, to the sea': [[3.4, -0.8, 1.62], [3.5, -9, 1.0], 78], 'The television': [[7.2, -4.9, 1.55], [3.6, -0.5, 1.1], 76], 'The kitchen': [[-3.9, -4.9, 1.62], [-9, -1.4, 1.0], 76], 'The island': [[-9.1, -5.0, 1.62], [-5.6, -1, 1.0], 74], 'Guest bedroom': [[-6.3, 4.9, 1.62], [-8.6, 0.2, 0.7], 76], 'Guest bathroom': [[-5.0, 1.5, 1.62], [-4.1, 5, 1.0], 80], 'The laundry': [[-2.6, 1.4, 1.62], [-2.3, 5, 0.9], 78], 'The cloakroom': [[5.0, 3.2, 1.62], [7.3, 4.8, 0.9], 82],
  'The landing': [[4.9, 3.7, 4.92], [-1.5, 1.6, 4.2], 76], 'His bedroom': [[7.4, -0.9, 4.92], [2.6, -3.8, 4.1], 76], 'His bedroom, to the sea': [[2.6, -0.9, 4.92], [6.2, -7, 4.3], 78], 'The dressing room': [[6.7, 2.1, 4.92], [6.6, -1, 4.2], 80], 'His bathroom': [[6.6, 2.6, 4.92], [6.4, 5.2, 4.2], 84], 'The den': [[1.5, -0.9, 4.92], [-2.8, -3.6, 4.2], 76], 'Bedroom two': [[-3.7, -4.9, 4.92], [-9, -1, 4.1], 76], 'Bedroom three': [[-6.3, 4.8, 4.92], [-8.6, 0.2, 4.0], 76], 'Family bathroom': [[-3.0, 1.5, 4.92], [-4.8, 4.8, 4.1], 82],
  'From the north-east': [[30, 24, 13], [0, 0, 2], 50], 'From the south-east': [[30, -30, 13], [0, -2, 2], 50], 'From the south-west': [[-32, -30, 13], [0, -2, 2], 50], 'From the north-west': [[-32, 24, 13], [0, 0, 2], 50], 'Straight above': [[0, -2.01, 62], [0, -2, 0], 50], 'Far off': [[120, -150, 40], [0, 0, 2], 35], 'Under the balcony': [[2, -9.4, 0.7], [1, -5.6, 3.4], 76], 'Its roof': [[-15, 13, 12], [0, 0, 6.8], 55] };
const T = (p: V3): THREE.Vector3 => { const [e, n, u] = house!.world(...p); return new THREE.Vector3(e, u, -n); };
function look(from: V3, to: V3, fov = 60): void { camera.position.copy(T(from)); orbit.target.copy(T(to)); camera.fov = fov; camera.updateProjectionMatrix(); orbit.update(); }
function view(n: string): void { const v = VIEWS[n]; if (!v) return; if (walking) walk(false); look(...v); }

// ------------------------------------------------------------------ on foot
let walking = false, fast = false, hint = ''; const me = { x: 24, y: 2.4, z: -0.43, yaw: Math.PI, pitch: 0, bob: 0 }, keys = new Set<string>(), WAYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function walk(on: boolean, at?: [number, number, number, number]): void { walking = on; orbit.enabled = !on; keys.clear(); if (on) { if (at) [me.x, me.y, me.z, me.yaw] = at; me.pitch = 0; say('W A S D or the arrows walk, Shift runs, the mouse looks. Doors open as you come to them; F opens or shuts one. Esc lets go', 7); } else { if (document.pointerLockElement) document.exitPointerLock(); orbit.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 5); } toldUi(); }
const typing = (e: Event): boolean => !!(e.target as HTMLElement).closest?.('input,select,textarea');
addEventListener('keydown', (e) => { if (!walking || typing(e)) return; fast = e.shiftKey; if (WAYS[e.code]) { keys.add(e.code); e.preventDefault(); } else if (e.code === 'KeyF' && !e.repeat) house!.work.press(me.x, me.y, me.z, Math.cos(me.yaw), Math.sin(me.yaw)); });
addEventListener('keyup', (e) => { fast = e.shiftKey; keys.delete(e.code); }); addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => { if (!walking || document.pointerLockElement !== canvas) return; me.yaw -= e.movementX * 0.0023; me.pitch = Math.max(-1.4, Math.min(1.4, me.pitch - e.movementY * 0.0023)); });
{ let px = 0, py = 0; canvas.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; }); canvas.addEventListener('click', (e) => { if (walking && !document.pointerLockElement && Math.hypot(e.clientX - px, e.clientY - py) < 4) void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); }); }
function foot(dt: number): void {
  let f = 0, r = 0; for (const k of keys) { r += WAYS[k][0]; f += WAYS[k][1]; } const v = (fast ? 4.4 : 1.7) * dt, l = Math.hypot(f, r), w = house!.work, fx = Math.cos(me.yaw), fy = Math.sin(me.yaw), go = l > 0 ? v / l : 0, dx = (fx * f + fy * r) * go, dy = (fy * f - fx * r) * go;
  w.here(me.x, me.y, me.z, dx, dy); if (go) { const p = w.step(me.x, me.y, me.z, dx, dy, 0.26, true); [me.x, me.y] = p; me.z += (p[2] - me.z) * Math.min(1, dt * 14); if (Math.abs(p[2] - me.z) > 0.6) me.z = p[2]; me.bob += v; }
  camera.position.copy(T([me.x, me.y, me.z + 1.66 + 0.016 * Math.sin(me.bob * 7.5)])); const c = Math.cos(me.pitch), to = T([me.x + fx * c, me.y + fy * c, me.z + 1.66 + Math.sin(me.pitch)]); camera.lookAt(to); if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix(); }
  const k = w.door(me.x, me.y, me.z, fx, fy), t = k >= 0 ? `F: ${w.is_open(k) ? 'shut' : 'open'} ${['the door', 'the front door', 'the glass doors'][w.kinds()[k]]}` : ''; if (t !== hint) { hint = t; say(t, t ? 600 : 0.01); } }

// ------------------------------------------------------------------ the frame
function draw(dt: number): void {
  if (!house) return; if (walking) foot(dt); camera.updateMatrixWorld(); const p = camera.position, agl = p.y - (sampler?.heightAt(p.x, -p.z) ?? LEVEL); house.update(camera, dt, state.night ? 1 : 0); house.reflect(camera, lights); sky.follow(camera); updateRoadOrigin(roadU, camera); terrain?.update(camera, agl); veg?.update(camera, agl, dt); viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null); lights?.frame(camera, state.night, 0, 3);
  if (lighting) { lighting.update(agl); lighting.render(dt); } else { lights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lights?.bind(false); } }
function size(): void { if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; } const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); lighting?.setSize(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size); let lastT = 0;
function loop(t: number): void { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016); lastT = t; if (!walking) orbit.update(); draw(dt); if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = ''; } }
/** ms a frame, a wait for the card at each sample's end: the median, and the mean of the three quickest */
async function cost(o: { rounds?: number; frames?: number } = {}): Promise<{ ms: number; least: number }> { const { rounds = 9, frames: n = 24 } = o, gl = renderer.getContext(), one = new Uint8Array(4), out: number[] = [], sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); }; for (let r = 0; r <= rounds; r++) { for (let i = 0; i < 6; i++) draw(0.016); sync(); const t = performance.now(); for (let i = 0; i < n; i++) draw(0.016); sync(); if (r) out.push((performance.now() - t) / n); await new Promise((d) => { setTimeout(d, 5); }); } out.sort((a, b) => a - b); return { ms: +out[out.length >> 1].toFixed(3), least: +(out.slice(0, 3).reduce((a, b) => a + b, 0) / 3).toFixed(3) }; }

/** open ground, level under the compound, falling to the sea past it */
function ground(x: number, y: number): number { const c = Math.cos(TURN), s = Math.sin(TURN), v = -x * s + y * c; return LEVEL - 0.03 * Math.max(0, Math.min(200, -v - 24)); }
function terrainData(): TerrainData { const grid = (half: number, res: number, f: (x: number, y: number) => number): HeightGrid => { const n = (2 * half) / res, data = new Uint16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = Math.round(f(-half + (i + 0.5) * res, half - (j + 0.5) * res) * 100); return { data, w: n, h: n, bounds: [-half, -half, half, half], res }; }; return { detail: grid(HALF, 15.625, ground), ring: grid(40000, 1000, () => LEVEL - 6), hOffset: 0, hStep: 0.01 }; }
async function main(): Promise<void> {
  say('Setting up…', 60); viewCull.setMargin(q.viewCull); await initGen(); useGround(genKernel, (genKernel as unknown as { wasm_memory(): WebAssembly.Memory }).wasm_memory());
  if (q.light) { lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q }); lighting.local = lights; lighting.setGround((x, y) => sampler?.heightAt(x, y) ?? LEVEL); compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer); }
  const data = terrainData(); sampler = new TerrainSampler(data); const maps = { slopeDetail: slopeMips(data.detail, data.hStep), slopeRing: slopeMips(data.ring, data.hStep), nodeBounds: nodeBounds(data), coverRing: { data: new Uint8Array(80 * 80), w: 80, h: 80 } };
  terrain = new TerrainRenderer(data, maps, shared, roadU.uOrigin, { mode: 'cdlod', ratio: q.terrainRatio, rings: q.terrainRings, splatFar: q.splatFar, splat: q.splat, grass: 0, grassCanopy: 0, groundDetail: q.groundDetail, water: false }); const mac = new THREE.DataTexture(new Uint8Array([178, 156, 118, 255]), 1, 1); mac.colorSpace = THREE.SRGBColorSpace; mac.needsUpdate = true; terrain.setMacro(mac, mac, null);
  // (grass in the compound, sand round it)
  const n = 1024, cls = new Uint8Array(n * n).fill(5), c = Math.cos(TURN), s = Math.sin(TURN); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const e = (i + 0.5) / n * 2 * HALF - HALF, k = HALF - (j + 0.5) / n * 2 * HALF, x = e * c + k * s, y = -e * s + k * c; if (x > -18 && x < 21 && y > -15.5 && y < 11.5) cls[j * n + i] = 2; } terrain.setClasses(cls, n, n); scene.add(terrain.object);
  size(); house = await House.make(scene, renderer, shared, [0, 0, LEVEL + LIST.down, TURN], houseReach(q), q.shadowCascades > 0); lights?.set?.('hero house', house.lights());
  if (q.veg && q.vegRadius > 0 && params.get('plants') !== '0') void import('../render/vegetation').then(async (m) => { const dome = (sky.mesh.material as THREE.ShaderMaterial).uniforms, v = new m.Vegetation({ renderer, scene, camera, q, shared, sun: () => lighting?.sun ?? sky.sun, hemi: sky.hemi, top: dome.uTop as { value: THREE.Color }, horizon: dome.uHorizon as { value: THREE.Color }, env: () => scene.environmentIntensity, sceneTarget: () => lighting?.post.composer.inputBuffer ?? null, season: 0.2, layer: lighting ? 2 : 0, canopy: null }); await v.load(); if (v.ready) { veg = v; await house!.plant(v); } }).catch((e: unknown) => console.error('plants', e));
  const [tex] = await Promise.all([loadKtx2(renderer, ['ground_albedo.ktx2', 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false, false], aniso: q.texAniso }), q.roadTex === 'none' ? null : loadRoadTextures(renderer, roadU, q.roadTex === 'uastc' ? 'uastc' : 'etc1s', q.texAniso, false)]); terrain.setGroundTextures(tex.textures[0], tex.textures[1], tex.textures[2]);
  night(state.night); view(params.get('view') ?? 'From the road'); if (params.get('walk') === '1') walk(true);
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />); say('', 0.1); if (params.get('hold') !== '1') requestAnimationFrame(loop); }
function Side(): ReactNode {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => turn); const names = Object.keys(VIEWS), set = (a: number, b: number): Items => [buttons(...names.slice(a, b).map((n) => button(n, () => view(n))))];
  const items: Items = [group('On foot', [buttons(walking ? button('Stop walking', () => walk(false)) : button('Walk from the road', () => walk(true, [24, 2.4, -0.43, Math.PI])), button('Walk from his bed', () => walk(true, [5.2, -1.6, 3.3, -Math.PI / 2]))), note('Doors open as you come to them. F opens or shuts one.')]), group('Outside', set(0, 8)), group('Downstairs', set(8, 19)), group('Upstairs', set(19, 28)), group('From further off', set(28, names.length)),
    group('Light', [toggle('Night', state.night, night), slider('Sun height', state.sunEl, [2, 85, 1], (v) => { state.sunEl = v; sun(); toldUi(); }), slider('Sun from', state.sunAz, [0, 360, 1], (v) => { state.sunAz = v; sun(); toldUi(); })]), group('Parts', PARTS.map((p) => toggle(p[0].toUpperCase() + p.slice(1), !house!.hidden.has(p), (on) => { if (on) house!.hidden.delete(p); else house!.hidden.add(p); toldUi(); })))];
  return <aside className="clay pg-panel veh-float" aria-label="His house"><div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><Icon size={14} /> His house</span></div><div className="veh-float-body"><Panel body items={items} /></div></aside>; }
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); throw e; });
Object.assign(window, { __house: { ready, get house() { return house; }, camera, renderer, scene, VIEWS, view, look, walk, me, night, keys, sun: (a: number, e: number) => { state.sunAz = a; state.sunEl = e; sun(); }, draw: (n = 1, dt = 0.016) => { for (let i = 0; i < n; i++) draw(dt); }, cost, get planted() { return !!veg; }, get info() { return { preset: q.preset, reach: house?.reach, house: house?.stats(), programs: renderer.info.programs?.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, glError: renderer.getContext().getError() }; } } });
