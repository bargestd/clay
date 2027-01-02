// Pumps and workshops on a page of their own (playground/services.html, dev only): one of the city's fuel stations, one workshop and one vehicle on a small piece of ground, all drawn by the
// game's own code (src/gen/fuel/faces.ts, src/services/draw.ts, src/npc/materials.ts), with the game's own reading, panel and paints (src/services/play.ts, panel.ts). The physics is stood in for
// here: one vehicle's record in a snapshot laid out as the game's, and its `service` messages answered as docs/game/vehicle-life.md says.
//   ?q=<preset>&qset=...  as in the game   &car=<its name in vehicles.json>   &shop=<a workshop's id>   &station=<a brand>   &ui=0  the view alone   &hold=1  draws only when asked   &at=<one of PLACES>
//   E held: fill.  In the workshop's panel: the arrows, Enter, Esc.
// window.__sv: { ready, draw(n), look(from, to, fov), go(place), set(o), hurt(o), night(on), sun(az, el), press(on), cost(), info }, places in metres (east, up, south) from the yard's middle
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
import { fillCopies } from '../core/scene/copies';
import { registerAccraIcons } from '../editor/icons';
import { levelBytes, pack, packPaint, started, type Pack } from '../editor/vehiclePreview';
import { button, buttons, custom, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { stationAsIs } from '../fuel';
import { STATIONS } from '../fuel/stations.gen';
import { BTN, HEALTH_OFF, HEALTH_REC, HL, S, SNAP_LEN, V, VEH_OFF, VEH_REC } from '../game/shared';
import { COMPANIES } from '../fuel/atlas';
import { COMPANY } from '../fuel/names';
import { SHOP_KINDS, WITHOUT, type Part, type ShopKind, type StationRow } from '../fuel/types';
import { levelGeometry, type LodRec } from '../npc/assets';
import { carSlotsAre } from '../npc/carEdits';
import { carArrays, carKernel, HOW, type CarKernel } from '../npc/carLevels';
import { vehicleMaterial, type LifeUniforms } from '../npc/materials';
import { lifeWarm, vehicleRole, type VehicleLook } from '../npc/vehicleLook';
import { makeWearTile, WEAR_TRY, wearTry, wheelBits, wheelLean } from '../npc/wear';
import { setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import type { Lighting } from '../render/lighting';
import { LocalLights } from '../render/lights';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { viewCull } from '../render/viewCull';
import { compileAheadFor } from '../render/warm';
import { ServicesDraw } from '../services/draw';
import { ServicePlaces, TRADES, type ServicesFile } from '../services/places';
import { ServicesPlay, type Asked } from '../services/play';
import { unpackHex } from '../services/paints';
import { ground, height, PLOTS } from './gridSet';
import { SidePane } from './SidePane';
import { movedTo, StationSet } from './stationSet';

const params = new URLSearchParams(location.search); if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', RANGE = Number(params.get('range')) || 420, DATA = `${import.meta.env.BASE_URL}data/v1/`;
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, over = document.getElementById('sv-over')!, noteEl = document.getElementById('pg-note')!;
type V3 = [number, number, number];
let sayUntil = 0; const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };
const need = <T,>(r: Response): Promise<T> => { if (!r.ok) throw new Error(`${r.url}: HTTP ${r.status}`); return r.json() as Promise<T>; };

// ------------------------------------------------------------------ the view, as the game sets it up
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap)); renderer.toneMapping = THREE.ACESFilmicToneMapping; setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
// (`free`: where the page's own camera is; `camera`: what is drawn, which a workshop takes over as it does the game's)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 90000), free = new THREE.PerspectiveCamera(50, 1, 0.05, 90000), orbit = new OrbitControls(free, canvas); orbit.maxPolarAngle = Math.PI * 0.6; orbit.minDistance = 0.3;
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2); blank.needsUpdate = true; const HALF = 3600;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-HALF, HALF, 1 / (2 * HALF), 1 / (2 * HALF)) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) },
  uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
/** (as the game's start: the lights' chunks go in before any program is made) */
const lights = LocalLights.install(renderer, q, q.lightShapes, true, false); if (lights) { if (q.lights > 0) scene.userData.localLights = lights; lights.attach(scene); }
const sky = new Sky(renderer, scene, shared); sky.fog.near = 9000; sky.fog.far = 40000; let lighting: Lighting | null = null;

// ------------------------------------------------------------------ where things are: the yard looks north, the station to the east of it, both on the ground's flat part
const YARD: [number, number] = [PLOTS[0][0] - 24, PLOTS[0][1]], PUMPS: [number, number] = [PLOTS[0][0] + 34, PLOTS[0][1] - 2];
const state = { shop: params.get('shop') ?? 'abossey-okai', station: params.get('station') ?? 'snail', /** the station as the page has it changed */ wear: -1, form: '' as '' | 'flat' | 'arch', shopIs: '' as '' | ShopKind, no: [] as Part[], twelve: params.get('twelve') === '1', car: params.get('car') ?? 'lp-toyota-gt86', place: 'In the bay', slope: 0, night: false, sunAz: 215, sunEl: 48 };
/** the ground, with a slope to try (rise per metre, east) */
const up = (x: number, y: number): number => height(x, y) + Math.max(0, Math.min(1, 1 - Math.abs(x - YARD[0]) / 400)) * (x - YARD[0]) * state.slope;

const snap = new Float32Array(SNAP_LEN), O = VEH_OFF, H = HEALTH_OFF, life = new THREE.DataTexture(new Float32Array(512 * 4), 512, 1, THREE.RGBAFormat, THREE.FloatType); life.minFilter = life.magFilter = THREE.NearestFilter; life.generateMipmaps = false;
const u: LifeUniforms = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uLife: { value: life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 }, uWearAt: WEAR_TRY };
let p: Pack | null = null, kernel: CarKernel | null = null, all: ServicesFile | null = null, places: ServicePlaces | null = null, yard: ServicesDraw | null = null, play: ServicesPlay | null = null, trying: { slot: number; paint: number; finish: number } | null = null, held = false;
const cars = new THREE.Group(); scene.add(cars); let station: StationSet | null = null, stationIs: StationRow | null = null, counted = { triangles: 0, near: 0 }; const asked: Asked[] = [], sounds: string[] = [];

function sun(): void {
  const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl), d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl); else sky.setSunDirection(d); u.uSun.value.copy(d);
}
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); record(); }

// ------------------------------------------------------------------ the physics, stood in for: one vehicle
function stand(x: number, y: number, h: number, mode = 2, px = x, py = y): void {
  const a = Math.PI / 2 - h, z = up(x, y) + (places?.shopNear(x, y, 9) ? 0.03 : 0); snap[S.mode] = mode; snap[S.nVeh] = 1; snap[S.speed] = 0; snap[S.rpm] = 800; snap[S.ox] = 0; snap[S.oy] = 0; snap.set([px, up(px, py), -py], S.player);
  snap.set([x, z, -y, 0, Math.sin(a / 2), 0, Math.cos(a / 2)], O); snap[O + V.flags] = mode > 1 ? 4 : 0; snap[O + V.wheels] = 4; record();
}
const PLACES: Record<string, () => void> = {
  'In the bay': () => { const [cx, cz] = [-3.5, 0.75]; stand(YARD[0] + cx, YARD[1] - cz, Math.PI); },
  'At a pump': () => { const s = places!.pump(places!.pumpNear(PUMPS[0], PUMPS[1], 90)).stands[0]; stand(s.x, s.y, s.h); },
  'At the charger': () => { const i = places!.chargerNear(PUMPS[0], PUMPS[1], 90); if (i < 0) { say('This station has no charger'); return; } const c = places!.chargerAt(i), a = (c.h * Math.PI) / 180; stand(c.x + Math.sin(a) * 1.9, c.y + Math.cos(a) * 1.9, a - Math.PI / 2); },
  'On foot at the pump, the car there': () => { const t = places!.pump(places!.pumpNear(PUMPS[0], PUMPS[1], 90)), s = t.stands[0], o = t.stands[1]; stand(s.x, s.y, s.h, 1, t.x + (o.x - t.x) * 0.6, t.y + (o.y - t.y) * 0.6); },
  'On foot at the pump, no car': () => { const t = places!.pump(places!.pumpNear(PUMPS[0], PUMPS[1], 90)), o = t.stands[1]; stand(YARD[0] + 14, YARD[1] + 16, 1.2, 1, t.x + (o.x - t.x) * 0.6, t.y + (o.y - t.y) * 0.6); },
  'On foot by the car, far from any': () => { const x = YARD[0] - 60, y = YARD[1] + 70; stand(x, y, 0.6, 1, x - 1.6, y - 0.2); },
};
function toPlace(n: string): void { state.place = n; PLACES[n]?.(); frameOn(); told(); }
/** the page's own view for a place */
function frameOn(): void {
  const foot = snap[S.mode] === 1, x = snap[foot ? S.player : O], y = snap[foot ? S.player + 1 : O + 1], z = snap[foot ? S.player + 2 : O + 2];
  // (at a pump along the lane, over the vehicle's tail or one's own shoulder, so that the pump and the vehicle are both seen)
  if (places && /pump|charger/.test(state.place)) { const c = state.place === 'At the charger' ? places.chargerAt(places.chargerNear(x, -z, 90)) : places.pump(places.pumpNear(x, -z, 90)); let dx = c.x - x, dz = -c.y - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; look([x - dx * 1.5 - dz * 7.2, y + 2, z - dz * 1.5 + dx * 7.2], [x + dx * 1.1, y + 0.9, z + dz * 1.1], 48, true); return; }
  look([x + (state.place === 'In the bay' ? 4.5 : 5), y + 2.1, z - 7.5], [x, y + 0.9, z], 48, true);
}
/** the service messages, as the physics answers them (docs/game/vehicle-life.md) */
function answer(m: Asked): void {
  asked.push(m); if (asked.length > 200) asked.shift();
  if (m.what === 'fuel') snap[H + HL.fuel] = Math.min(1, snap[H + HL.fuel] + (m.value ?? 0) / Math.max(1e-3, snap[H + HL.tank]));
  else if (m.what === 'repair') { snap[H + HL.body] = snap[H + HL.engine] = 1; snap[H + HL.burnt] = snap[H + HL.off] = 0; wheels(0); }
  else if (m.what === 'tyres') wheels(0); else if (m.what === 'wash') snap[H + HL.dirt] = snap[H + HL.mud] = 0;
  else if (m.what === 'paint') { snap[H + HL.paint] = m.value ?? 0; snap[H + HL.finish] = m.value2 ?? 0; snap[H + HL.rust] = 0; }
  record(); told();
}
/** the wheels' state: three bits each, and how far each leans (rad) */
function wheels(bits: number, ...lean: number[]): void { for (let i = 0; i < 4; i++) snap[H + HL.bend + i] = lean[i] ?? 0; snap[H + HL.grind] = 0; hurt({ wheels: bits }); }
function hurt(o: Partial<Record<keyof typeof HL, number>>): void { for (const [k, v] of Object.entries(o)) snap[H + HL[k as keyof typeof HL]] = v!; record(); told(); }

// ------------------------------------------------------------------ the vehicle, by the game's own program
const made = new Map<string, { slot: number; group: THREE.Group }>(); let mats: { body: THREE.Material; pane: THREE.Material; cast: THREE.Material } | null = null, slot = 0;
async function car(): Promise<void> {
  const name = state.car; cars.clear(); let got = made.get(name);
  if (!got) {
    const i = p!.recs.findIndex((r) => r?.name === name), g = (p!.recs[i] as unknown as { g?: LodRec } | undefined)?.g; if (i < 0 || !g) throw new Error(`${name}: not in the pack`);
    if (!mats) {
      const look_ = (pane: boolean): VehicleLook => ({ gloss: Math.max(1, q.lifeGloss), retro: q.retro > 0, wear: q.carWear, pane, glassR: { value: 1e4 }, data: p!.cabin }), panels = { table: p!.panels, check: false, inside: true };
      let tex: THREE.Texture | null = null; if (p!.atlas) { tex = new THREE.Texture(p!.atlas); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; }
      mats = { body: vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look_(false), q.lifeLamps, panels, true, false, null), pane: vehicleMaterial(u, shared, p!.half, false, false, null, null, look_(true), 0, panels), cast: vehicleMaterial(u, shared, p!.half, false, true, null, p!.wheels[0], null, 0, panels) };
    }
    const b = await levelBytes(`${DATA}npc/vehicles0g.bin`, g, 24, false), L = { ...g, v: g.v - b.at, i: g.i - b.at } as LodRec, a = carArrays(kernel!, b.buf, [{ L, slot: i }], 24, HOW.split | HOW.pane | HOW.wide), base = levelGeometry(a, 60).geom, grp = new THREE.Group();
    const add = (idx: Uint16Array | Uint32Array, m: THREE.Material, order: number): void => { const o = new THREE.InstancedBufferGeometry(); for (const k in base.attributes) if (k !== 'aStart') o.setAttribute(k, base.attributes[k]); o.setIndex(new THREE.BufferAttribute(idx, 1)); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); started(o); o.instanceCount = 1;
      const mesh = new THREE.Mesh(o, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.receiveShadow = true; grp.add(mesh); };   // core: one vehicle on a page of its own, always in view
    add(a.idx, mats.body, 0); add(a.idx, mats.cast, 2); if (a.glass) add(a.glass, mats.pane, 3); made.set(name, got = { slot: i, group: grp });
  }
  slot = got.slot; cars.add(got.group); snap[O + V.model] = slot; snap[O + V.slot] = 0; record();
}
/** the vehicle's record in the texture its program reads: where it stands, its paint or the one looked at, its wear */
function record(): void {
  snap[O + V.paint] = packPaint('#8a9299', slot, 'metallic');   // (the colour it came in, in its record as a street car's is)
  if (!p) return; const d = life.image.data as Float32Array, h = 2 * Math.atan2(snap[O + 4], snap[O + 6]), /* (+z onto the way it faces) */ yaw = h + Math.PI / 2, t = trying, paint = t?.paint || snap[H + HL.paint], fin = t?.finish || snap[H + HL.finish];
  wearTry.value[0].set(t ? 0 : snap[H + HL.dirt], t ? 0 : snap[H + HL.mud], snap[H + HL.age], snap[H + HL.rust]); wearTry.value[1].set(snap[H + HL.burnt], fin, wheelBits(snap, H), wheelLean(snap, H));
  d.set([snap[O], snap[O + 1], snap[O + 2], yaw, snap[O], snap[O + 1], snap[O + 2], yaw, paint || snap[O + V.paint], slot * 8 + (state.night ? 4 : 0), 2000.5, 0]); life.needsUpdate = true;
}

// ------------------------------------------------------------------ the station and the workshop
/** all twelve companies side by side, on the second plot: three rows of four */
function row12(s: StationRow): void {
  COMPANIES.forEach((b, k) => {
    const x = PLOTS[1][0] + ((k % 4) - 1.5) * 52, y = PLOTS[1][1] + (1 - Math.floor(k / 4)) * 56, one = STATIONS.find((r) => r.b === b && r.t && r.s && r.L > 12 && !r.hidden) ?? s, turn = movedTo(stationAsIs(one, undefined), x, y);
    station!.lay(k + 1, state.twelve ? changed(turn) : null, up(x, y));
  });
}
/** a row with what the page's settings say of it */
const changed = (r: StationRow): StationRow => ({ ...r, ...(state.wear >= 0 ? { w: state.wear } : {}), ...(state.form ? { f: state.form } : {}), no: state.no, ...(state.shopIs && r.s ? { s: [state.shopIs, ...r.s.slice(1)] as StationRow['s'] } : {}) });
async function set(): Promise<void> {
  const w = all!.workshops.find((x) => x.id === state.shop) ?? all!.workshops[0], has = (b: string) => all!.stations.filter((s) => s.b === b && s.d.length >= 12), s = has(state.station).find((x) => x.c) ?? has(state.station)[0] ?? all!.stations.find((x) => x.c)!;
  places = await ServicePlaces.from({ v: 1, stations: [{ ...s, e: undefined, x: PUMPS[0], y: PUMPS[1] }], workshops: [{ ...w, x: YARD[0], y: YARD[1], h: 0 }] });
  const on = station ?? await StationSet.make(renderer, shared, q, q.lights > 0 ? lights : null); if (!station) { station = on; scene.add(on.group); }
  stationIs = changed(movedTo(stationAsIs(STATIONS.find((x) => x.id === s.id)!, s.e), PUMPS[0], PUMPS[1])); counted = on.lay(0, stationIs, up(...PUMPS)); row12(stationIs);
  play?.dispose(); if (yard) { scene.remove(yard.group); yard.dispose(); } yard = new ServicesDraw({ renderer, shared, places, range: RANGE, kitTex: q.kitTex, ground: up, lights: q.lights > 0 ? lights : null }); scene.add(yard.group, yard.slab);
  play = new ServicesPlay(places, yard, {
    snap: () => snap, ask: answer, model: (i) => { const r = p!.recs[i] as unknown as { name: string; len?: number; wid?: number } | undefined; return r ? { name: r.name, len: r.len ?? 4.4, wid: r.wid ?? 1.9 } : null; },
    play: (n, on) => { sounds.push(`${on ? '+' : '-'}${n}`); if (sounds.length > 60) sounds.shift(); }, tell: (t, s2) => say(t, s2), trying: (t) => { trying = t; record(); }, hold: (on) => { orbit.enabled = !on; }, dom: over,
  });
}

// ------------------------------------------------------------------ the frame
const look = (from: V3, to: V3, fov = 50, world = false): void => { const o = world ? [0, 0, 0] : [YARD[0], up(...YARD), -YARD[1]]; free.position.set(from[0] + o[0], from[1] + o[1], from[2] + o[2]); orbit.target.set(to[0] + o[0], to[1] + o[1], to[2] + o[2]); free.fov = fov; free.updateProjectionMatrix(); free.lookAt(orbit.target); };
let lastT = 0, t0 = 0; const still = params.get('hold') === '1';
function draw(dt: number): void {
  u.uLifeTime.value += dt; if (play) { if (held) play.holds(BTN.horn | BTN.lid); else play.holds(0); play.frame(dt); }
  camera.position.copy(free.position); camera.quaternion.copy(free.quaternion); if (camera.fov !== free.fov || camera.aspect !== free.aspect) { camera.fov = free.fov; camera.aspect = free.aspect; camera.updateProjectionMatrix(); }
  yard?.frame(dt, camera.position.x, -camera.position.z); play?.camera(camera, dt); camera.updateMatrixWorld(); sky.follow(camera);
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null); fillCopies(camera.position);
  lights?.frame(camera, state.night, 0, 3);
  if (lighting) { lighting.update(camera.position.y); lighting.render(dt); } else { lights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lights?.bind(false); }
}
function size(): void { if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; over.style.right = '0'; } const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); lighting?.setSize(); free.aspect = w / h; free.updateProjectionMatrix(); }
addEventListener('resize', size);
function loop(t: number): void { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016); lastT = t; if (still) return; if (orbit.enabled) orbit.update(); draw(dt); if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = ''; } if (t - t0 > 500) { t0 = t; told(); } }
const press = (on: boolean): void => { if (on && !held) play?.presses(BTN.horn | BTN.lid); held = on; };
addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && !(e.target instanceof HTMLInputElement)) press(true); }); addEventListener('keyup', (e) => { if (e.code === 'KeyE') press(false); });
/** ms a frame, a wait for the card at each sample's end: the median */
async function cost(rounds = 9, n = 24): Promise<number> {
  const gl = renderer.getContext(), one = new Uint8Array(4), out: number[] = [], sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); };
  for (let r = 0; r <= rounds; r++) { for (let i = 0; i < 6; i++) draw(0.016); sync(); const t = performance.now(); for (let i = 0; i < n; i++) draw(0.016); sync(); if (r) out.push((performance.now() - t) / n); await new Promise((d) => { setTimeout(d, 5); }); }
  return +out.sort((a, b) => a - b)[out.length >> 1].toFixed(3);
}

// ------------------------------------------------------------------ the panel
let version = 0; const hear = new Set<() => void>(), told = (): void => { version++; for (const f of hear) f(); };
const CARS = ['lp-toyota-gt86', 'hatch', 'lp-vw-golf-gti', 'lp-range-rover-sport', 'tesla-cybertruck', 'lp-generic-pickup', 'lp-sprinter-panel-van', 'lp-fire-engine', 'lp-moto-standard'];
const LOOKS: [string, V3, V3, number][] = [['From the road', [0, 1.7, -15], [0, 1.6, 0], 50], ['Left', [-14, 1.8, -1], [0, 1.5, 0], 50], ['Right', [14, 1.8, -1], [0, 1.5, 0], 50], ['Behind', [1, 1.8, 14], [0, 1.5, 0], 50], ['From above', [0.1, 22, 0.2], [0, 0, 0], 46], ['In the shed', [-5.6, 1.65, -2.6], [0.5, 1.2, 3], 74], ['Its sign', [-3.4, 2.6, -9], [-3.4, 3.4, 0], 40]];
const per = (l: string, k: 'body' | 'engine' | 'fuel' | 'dirt' | 'mud' | 'age' | 'rust' | 'burnt') => slider(l, Math.round(snap[H + HL[k]] * 100), [0, 100, 1], (x) => hurt({ [k]: x / 100 }), { suffix: ' %' });
function items(): Items {
  if (!places || !p) return [note('Setting up\u2026', { inline: true })];
  const w = all!.workshops.find((x) => x.id === state.shop)!, redo = (): void => { void set().then(() => toPlace(state.place)).catch((e: unknown) => { console.error(e); say(String(e), 12); }); }, paint = snap[H + HL.paint], i = renderer.info.render;
  return [
    group('Stand it', [custom('go', () => <div className="li-views">{Object.keys(PLACES).map((n) => <button key={n} type="button" className={`btn${state.place === n ? ' active' : ''}`} onClick={() => toPlace(n)}>{n}</button>)}</div>), note('Hold E at a pump, at a charger or beside the car with a can. In the bay the panel comes by itself.', { inline: true }), row('In the can', `${(play?.can ?? 0).toFixed(1)} litres`)]),
    group('The vehicle', [select('Which', state.car, CARS.map((n) => ({ value: n, label: p!.list.find((l) => l.name === n)?.title ?? n })), (x) => { state.car = x; void car().then(() => toPlace(state.place)); }), per('Fuel', 'fuel'), per('Body', 'body'), per('Engine', 'engine'), per('Dust', 'dirt'), per('Mud', 'mud'), per('Age', 'age'), per('Rust', 'rust'), per('Burnt', 'burnt'),
      buttons(button('One flat', () => wheels(1)), button('Two bent, one gone', () => wheels(2 | (2 << 3) | (4 << 6), 0.3, -0.22)), button('Wheels sound', () => wheels(0))), row('Its paint', paint ? unpackHex(paint) : 'As it came'), buttons(button('As it came', () => hurt({ paint: 0, finish: 0 })))]),
    group('The workshop', [select('Which', state.shop, all!.workshops.map((x) => ({ value: x.id, label: `${x.n}, ${x.at}` })), (x) => { state.shop = x; redo(); }), row('Its trade', TRADES[w.k]), slider('The ground\u2019s slope', Math.round(state.slope * 1000) / 10, [-4, 4, 0.5], (x) => { state.slope = x / 100; redo(); }, { suffix: ' %' })]),
    group('The station', [
      select('Company', state.station, COMPANIES.map((b) => ({ value: b, label: COMPANY[b].name })), (x) => { state.station = x; redo(); }),
      slider('Worn', state.wear < 0 ? 0.4 : state.wear, [0, 1, 0.05], (x) => { state.wear = x; redo(); }),
      select('Canopy', state.form, [{ value: '', label: 'As its company has it' }, { value: 'flat', label: 'Flat' }, { value: 'arch', label: 'Curved' }], (x) => { state.form = x as typeof state.form; redo(); }),
      select('Shop', state.shopIs, [{ value: '', label: 'As the city has it' }, ...SHOP_KINDS.map((k) => ({ value: k, label: k }))], (x) => { state.shopIs = x as typeof state.shopIs; redo(); }),
      ...(Object.keys(WITHOUT) as Part[]).map((k) => toggle(`With ${k}`, !state.no.includes(k), (v) => { state.no = v ? state.no.filter((x) => x !== k) : [...state.no, k]; redo(); })),
      toggle('All twelve companies', state.twelve, (v) => { state.twelve = v; redo(); if (v) look([PLOTS[1][0], up(PLOTS[1][0], PLOTS[1][1]) + 60, -PLOTS[1][1] + 130], [PLOTS[1][0], up(PLOTS[1][0], PLOTS[1][1]), -PLOTS[1][1]], 50, true); }),
      row('Triangles', `${counted.triangles.toLocaleString('en')} and ${counted.near.toLocaleString('en')} near; pumps apart`),
    ]),
    group('Look from', [custom('views', () => <div className="li-views">{LOOKS.map(([n, a, b, f]) => <button key={n} type="button" className="btn" onClick={() => look(a, b, f)}>{n}</button>)}</div>)]),
    group('Light', [slider('Sun, compass', state.sunAz, [0, 360, 1], (x) => { state.sunAz = x; sun(); told(); }, { suffix: '\u00b0' }), slider('Sun, height', state.sunEl, [4, 88, 1], (x) => { state.sunEl = x; sun(); told(); }, { suffix: '\u00b0' }), toggle('Night', state.night, (x) => { night(x); told(); })]),
    group('What is asked', [row('Of the physics', asked.length ? `${asked[asked.length - 1].what}${asked[asked.length - 1].value !== undefined ? ` ${asked[asked.length - 1].value!.toFixed(2)}` : ''}` : 'nothing yet'), row('Of the sound', sounds.slice(-3).join(' ') || 'nothing yet'), row('The whole page', `${i.calls} draws, ${i.triangles.toLocaleString('en-GB')} triangles`)]),
  ];
}
function Side(): ReactNode { useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version); return <SidePane title="Pumps and workshops" icon="streetlife" items={items()} />; }

async function main(): Promise<void> {
  say('Setting up\u2026', 60); viewCull.setMargin(q.viewCull);
  if (q.light) { lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q }); lighting.local = q.lights > 0 ? lights : null; lighting.setGround(() => 0); compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer); }
  size(); sun();
  const [g, pk, k, f] = await Promise.all([ground(renderer, q), pack(`${DATA}npc/`), carKernel(), fetch(`${DATA}services.json`, { cache: 'no-store' }).then((r) => need<ServicesFile>(r))]);
  p = pk; kernel = k; all = f; g.mesh.receiveShadow = true; scene.add(g.mesh); carSlotsAre(p.recs.map((r) => r?.name ?? null)); (vehicleRole.value as Float32Array).set(p.role); lifeWarm.value = 0; if (q.carWear > 1) void makeWearTile();
  snap.fill(0, H, H + HEALTH_REC); Object.entries({ body: 0.58, engine: 0.74, fuel: 0.12, tank: 50, fuse: -1, dirt: 0.55, mud: 0.25, age: 0.3, wheels: 1 }).forEach(([n, v]) => { snap[H + HL[n as keyof typeof HL]] = v; }); void VEH_REC;
  await Promise.all([set(), car()]); registerAccraIcons(); if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  toPlace(PLACES[params.get('at') ?? ''] ? params.get('at')! : 'At a pump'); night(false); say('', 0.1); requestAnimationFrame(loop);
}
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); throw e; });
Object.assign(window, { __sv: { ready, up, renderer, scene, camera, free, state, snap, asked, sounds, /** the paint its program is given now */ drawn: () => (life.image.data as Float32Array)[8], look, hurt, wheels, press, cost, sun: (az: number, el: number) => { state.sunAz = az; state.sunEl = el; sun(); }, night, go: toPlace, draw: (n = 1, dt = 0.016) => { for (let i = 0; i < n; i++) { draw(dt); if (sayUntil && (sayUntil -= dt * 1000) < performance.now()) { sayUntil = 0; noteEl.textContent = ''; } } },
  set: async (o: Partial<typeof state>) => { const s = { ...state }; Object.assign(state, o); if (o.car && o.car !== s.car) await car(); if (Object.keys(o).some((k) => !['car', 'place', 'night', 'sunAz', 'sunEl'].includes(k))) await set(); toPlace(state.place); },
  get play() { return play; }, get station() { return { row: stationIs, set: station, counted }; }, get places() { return places; }, get yard() { return yard; }, get info() { const i = renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, programs: i.programs?.length, textures: i.memory.textures }; } } });
