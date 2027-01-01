// The railway's playground (playground/train.html, dev only; docs/research/train): the ballast, the track and, as they are made, the Pesa Link, its cab
// and its driving, run by the game's own code under the game's own sky, light and terrain; nothing of the city. Kobina, 29 Dec 2026: wired into the
// game and the editor after he has seen it here.
//   ?q=<preset>&qset=...  as in the game (qset=ballast:6/12/15: steps, reach, loose stones' reach)   &was=1  the ballast as the game has it today
//   &sit=1  in the driver's seat   &ui=0  the view alone   &view=<name>  one of VIEWS   &hold=1  draws only when asked (__train.draw(n))
// window.__train: { ready, drive (the driving: set(control, v), run(s)), hands (sit, aim), sit(on), go(stop, cab),  draw(n), look(from, to, fov), view(name), sun(az, el), night(on), depth(m), shot(name), cost(o), info }
import { useEffect, useState, useSyncExternalStore, type PointerEvent as ReactPointer, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, TrainFront } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './lights.css';
import './train.css';
import { getQuality, type Quality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { custom, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { useGround } from '../gen/groundKernel';
import { buildRoadBase, buildRoadDetail, setBallastShaped, setRailCrossings, setRoadWear, setTrackModelled } from '../gen/roads';
import { nodeBounds, slopeMips } from '../gen/terrainMaps';
import { TerrainSampler } from '../gen/terrainSampler';
import { CTL, CabHands, KEYS, OUT } from '../rail/cab';
import { DOOR, PesaLink, pesaPack, type PesaState } from '../rail/pesa';
import { SEEN, TrainOutside } from '../rail/trainView';
import { PesaDesk, floats, useTrain } from '../rail/pesaDesk';
import { PesaLamps } from '../rail/pesaLamps';
import { PesaSounds } from '../rail/pesaSounds';
import { SoundMixer } from '../sound/mixer';
import { PesaSaloon, saloonReach } from '../rail/pesaSaloon';
import { Track } from '../rail/track';
import { setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import { loadKtx2 } from '../render/ktx2';
import type { Lighting } from '../render/lighting';
import { LocalLights } from '../render/lights';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { createDecalMaterial, createRoadMaterial, createRoadUniforms, loadRoadTextures, updateRoadOrigin } from '../render/roadMaterial';
import { Sky } from '../render/sky';
import { TerrainRenderer } from '../render/terrain';
import { viewCull } from '../render/viewCull';
import type { Vegetation } from '../render/vegetation';
import { compileAheadFor } from '../render/warm';
import { decalGeometry, solidGeometry } from '../stream/layers';
import initGen, * as genKernel from '../wasm/pkg/accra_gen.js';
import initTrain, { Driving, door_names, lock_words, sound_levels, sound_tests } from '../wasm/train/accra_train.js';
import { savesToo, pageState, putPage } from '../game/kit/saves';
import { CompactTabbedView } from '../editor/ui/CompactTabbedView';
import { RailBook, type SavedRail } from '../rail/book';
import { RailLaid } from '../rail/laid';
import { Crossings } from '../rail/crossings';
import { PesaOff } from '../rail/pesaOff';
import { RailSide, type SideReach } from '../rail/side';
import { LineEditor, type LineHost } from './trainLine';
import { CHUNK, HALF, LEVEL, S0, STATION_ROW, ground, opening, terrainData } from './trainSet';
import { STATION_VIEWS, StationPlay } from './trainStation';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', was = params.get('was') === '1';
// (the ballast as it was before it had depth: ?was=1)
if (was) q.ballast = [0, 0, 0];
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };

// ------------------------------------------------------------------ the view, as the game sets it up
type V3 = [number, number, number];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
const lights = LocalLights.install(renderer, q, true);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90000), orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.97; orbit.zoomToCursor = true;
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
blank.needsUpdate = true;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-HALF, HALF, 1 / (2 * HALF), 1 / (2 * HALF)) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) },
  uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
const sky = new Sky(renderer, scene, shared);
sky.fog.near = 9000; sky.fog.far = 40000;
lights?.attach(scene);
const roadU = createRoadUniforms(q.roadWear, q.groundDetail, 0);
roadU.uReliefFar.value = q.dirtReliefFar;
if (q.ballast[0] > 0) { roadU.uBalast.value.set(q.ballast[1], 0.035); roadU.uTile.value[10] = 2.3; }
const state = { sunAz: 215, sunEl: 42, night: false, depth: 0.035 };
/** unit 002 on the new line (its joint 830 m along); where it is and what its doors and lamps do are the driving's */
const train: PesaState & { show: boolean } = { s: 830, way: 1, doors: new Float32Array(16), lamps: true, saloon: true, cab: 0, show: params.get('train') !== '0' };
/** the driving (Rust), its seat, what helps (drive.rs `help`: 1 vigilance, 2 grip, 4 over speed, 8 the automatic driver) */
const run = { help: 7 & ~4 | 32, rail: 0, people: 60, follow: true, bolted: false };
let drive: Driving | null = null, hands: CabHands | null = null, block: Float32Array = new Float32Array(40), controls: Float32Array = new Float32Array(28), way: ReturnType<RailLaid['drive']> | null = null, LOCKS: string[] = [], DOORS: string[] = [];
const read = (): void => { block = floats(drive!.block_ptr(), 40); controls = floats(drive!.controls_ptr(), 29); };
const TRAINS = [train], NONE: PesaState[] = [];
let pesa: PesaLink | null = null;
const railAt = (_: number, s: number, out: THREE.Vector3): THREE.Vector3 => { const p = lineAt(s); return out.set(p.x, (sampler?.heightAt(p.x, p.y) ?? LEVEL) + 0.51, -p.y); };
/** marks and puffs of a train off its rails, as the game's tyres have them (Quality.tyreMarks, tyreSmoke) */
const DUST = { marks: q.tyreMarks, puffs: q.tyreSmoke };
// ------------------------------------------------------------------ the railway: the document, what is built from it, and the line the train is on
let laid: RailLaid | null = null, side: RailSide | null = null, off: PesaOff | null = null, onLine = 'line-1', stale = 0, laidAt = 0;
const book = new RailBook({ changed: () => { stale = Math.max(stale, 1); told(); }, onto: (l, p) => laid!.onto(l, p) });
/** where `s` m along the driven line is (as the driving counts: its start is S0) */
function lineAt(s: number): { x: number; y: number; h: number } { const a = laid!.at(onLine, s - S0); return { x: a[0], y: a[1], h: a[2] }; }
let lighting: Lighting | null = null, terrain: TerrainRenderer | null = null, track: Track | null = null, sampler: TerrainSampler | null = null, triangles = 0;
function sun(): void {
  if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl);
  else { const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl); sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))); }
}
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); }

// ------------------------------------------------------------------ the views: along the line (m), across it (+ to its right, south), up from its ground
type At = V3;
const at = ([s, v, h]: At): V3 => { const p = lineAt(s); return [p.x + v * Math.sin(p.h), p.y - v * Math.cos(p.h), ground(p.x, p.y) + h]; };
/** the old line's crossing and halt, by their own places */
const PLACES: Record<string, [V3, V3, number?]> = { 'The old crossing': [[-978, -246, 3.2], [-959, -257, 0.8], 55], 'The old crossing, close': [[-969, -262, 1.6], [-959.5, -256.5, 0.8], 60], 'The old halt': [[-728, -112, 2.4], [-700, -108, 0.6], 60], 'The old signal': [[-585, -46, 1.7], [-560, -33, 3.4], 32] };
const VIEWS: Record<string, [At, At, number?]> = {
  'A crossing': [[158, 15, 3.4], [182, -1, 0.8], 55], 'A driver\u2019s view of it': [[178, 34, 1.4], [180, -10, 1.2], 45], 'Crossing, close': [[186.5, 8.5, 1.6], [180, -1, 0.7], 60], 'Crossing from above': [[180, 6, 34], [180, 0, 0], 50], 'The skewed crossing': [[1930, 20, 6], [1952, 0, 0.6], 55], 'Buffer stops': [[-8, 4.2, 2.1], [0, 0, 0.8], 45], 'Buffer stops, from behind': [[7, 4, 1.8], [0, 0, 0.8], 45],
  'An earth crossing': [[-1486, 13, 2.2], [-1501, -3, 0.9], 60],
  'A platform': [[-960, 8.2, 2.7], [-915, 3.4, 1.8], 62], 'Along the platform': [[-938, 2.9, 2.75], [-890, 2.2, 2.3], 60], 'Under the roof': [[-912, 5.6, 2.6], [-893, 2.4, 3.4], 72], 'A signal': [[36, -4.6, 1.8], [60, -2.6, 3.6], 28], 'The tight bend': [[2110, 60, 26], [2190, 0, 0], 55],
  'Walking beside it': [[830, 5.5, 1.7], [838, 1, 0.1]], 'On the track': [[830, 0, 1.7], [840, 0, 0]], 'Kneeling': [[830, 3.4, 0.5], [832.5, 1.4, 0.15]], 'Looking down': [[830, 1.9, 1.7], [830.4, 1.2, 0.2]],
  'The foot': [[830, 4.2, 0.9], [831.5, 2.1, 0]], 'Where the ground falls': [[1060, 7, 0.4], [1066, 1.5, -0.2]], 'Where it rises': [[700, 6, 2.6], [706, 1.5, 0.2]], 'The old line': [[830, 19.5, 1.6], [836, 14.6, 0.1]],
  'The curve': [[1500, 4, 2.4], [1540, 0, 0]], 'From 30 m': [[800, 32, 30], [840, 0, 0]], '25 m up': [[830, 2, 25], [830.1, 2, 0]], '60 m up': [[830, 2, 60], [830.1, 2, 0]], '150 m up': [[830, 2, 150], [830.1, 2, 0]],
};
// the train's own: along from its joint, across (+ its right), up from the ground
const ON: Record<string, [At, At, number?]> = {
  '002 as in the photograph': [[26.353, -6.266, 1.372], [17.611, -1.456, 2.037], 30.4], 'Its nose': [[28.5, 0.6, 2.2], [20, 0, 2.3], 40], 'Its lamps': [[24.0, -2.6, 2.2], [21.0, -1.1, 2.0], 45], 'Its coupler': [[23.6, -1.4, 1.5], [21.4, 0, 1.45], 50],
  'Its side': [[9, -11, 2.2], [9, 0, 2.3], 60], 'A window': [[14.6, -3.4, 2.9], [15.6, -1.4, 3.0], 60], 'A door': [[9.4, -4.4, 2.1], [9.4, -1.4, 2.3], 55], 'Cab door': [[18.2, -4.2, 2.6], [18.6, -1.4, 2.6], 60],
  'An end bogie': [[16.8, -4.2, 1.1], [16.8, -1, 1.0], 55], 'The joint': [[0.6, -5, 1.9], [0, -1, 1.9], 65], 'The other side': [[-4, 12, 2.2], [-9, 0, 2.3], 65], 'The red end': [[-29, 4.5, 2.0], [-12, 0, 2.3], 55],
  'The driver, from outside': [[24.2, -3.2, 3.7], [19.8, 0, 3.0], 34], 'Through the windscreen': [[21.7, 0.35, 4.0], [19.6, 0, 2.95], 55],
  'The saloon': [[17.2, 0, 3.0], [11, 0, 2.55], 72], 'By the doors': [[10.2, -0.2, 2.75], [5, 0.25, 2.0], 75], 'Through the train': [[2.6, 0, 3.15], [-6, 0, 2.6], 70], 'Your seats': [[13.45, 0.1, 2.95], [12.9, -1.1, 2.1], 62], 'A single by the wall': [[8.9, 0.3, 2.4], [7.6, -1.0, 1.6], 55], 'Looking up': [[13.4, 0, 2.6], [10, 0.2, 4.0], 80],
  'The cab door, open': [[17.4, -3.3, 2.5], [18.8, -1.0, 2.7], 60], 'Into the cab': [[15.9, 0.0, 3.3], [19, -0.1, 3.0], 62], 'The toilet': [[-5.6, 0.95, 2.9], [-5.3, 1.05, 1.9], 80],
  'In the sun': [[24, 6.5, 1.9], [14, 0, 2.3], 60], 'A bogie in the sun': [[17.4, 3.6, 1.0], [16.7, 1, 0.95], 55], 'Its roof': [[24, -9, 9], [11, 0, 4], 50], 'From below': [[20.5, -3.6, 0.45], [15, -0.6, 1.2], 65], 'All of it': [[14, -34, 9], [0, 0, 2], 55], 'As from the air': [[2, 34, 24], [0, 0, 1], 60], 'Down the track': [[30, 7, 3.4], [44, 0, 0.6], 62], 'From over it': [[0, 1, 48], [0, 0, 0], 55], 'From 150 m': [[90, -120, 20], [0, 0, 2], 30],
};
const T = (p: V3): THREE.Vector3 => new THREE.Vector3(p[0], p[2], -p[1]);
function look(from: V3, to: V3, fov = 50): void { camera.position.copy(T(from)); orbit.target.copy(T(to)); camera.fov = fov; camera.updateProjectionMatrix(); orbit.update(); }
const view = (n: string): void => { if (outside?.mode) { outside.to(0); orbit.enabled = true; } if (play.walking) play.walk(false); const own = play.view(n); if (own) { if (hands?.seated) { hands.sit(false); orbit.enabled = true; } look(...own); return; } const w = VIEWS[n], o = ON[n], f = PLACES[n]; if (hands?.seated) { hands.sit(false); orbit.enabled = true; } const up = (p: V3): V3 => [p[0], p[1], ground(p[0], p[1]) + p[2]]; if (f) look(up(f[0]), up(f[1]), f[2]); else if (o) look(at([train.s + o[0][0], o[0][1], o[0][2]]), at([train.s + o[1][0], o[1][1], o[1][2]]), o[2]); else { const e = n.startsWith('Buffer') ? S0 + laid!.way(onLine)!.length() - 1.4 : 0, p = (a: At): V3 => at([a[0] + e, a[1], a[2]]); look(p(w[0]), p(w[1]), w[2]); } };

// ------------------------------------------------------------------ driving
/** when it is due at each stop, going up the line (cab 0) or down it: from half past seven, 50 km/h between stops and half a minute at each */
function dueTimes(cab: number): Float32Array { return drive!.plan(cab, 27030, 13.9, 45); }
function helps(): void { drive?.help(run.help); drive?.rail(run.rail); drive?.people(run.people); }
/** stood ready at a stop, to be driven from a cab */
function go(stop: number, cab: 0 | 1): void {
  if (!way?.at.length) { say('This line has no stop: put one down on the Line tab', 5); return; } stop = Math.min(stop, way.at.length - 1); off?.back(); train.off = null; lastOff = 0; smash(0);
  const due = dueTimes(cab); drive!.set_due(due); drive!.stand(way!.at[stop], cab); drive!.ready(); drive!.set(CTL.power, -1); drive!.clock(due[stop] - 20); drive!.set(CTL.head, 1);
  tellDue(due);
  train.cab = cab; train.way = cab ? -1 : 1; drive!.run(0.1); advance(0);
  train.s = drive!.place(); stood();
}
function tellDue(due: Float32Array): void { try { pesa!.desk!.due(due); } catch { /* (before the desk is made) */ } }
/** driven from the other end, where it stands */
function ends(): void {
  if (train.off) { say('It is off the rails: N puts it back on them', 3); return; }
  if (!drive!.change_ends()) { say('Stop first: ends are changed standing', 3); return; }
  read(); train.cab = block[OUT.cab] as 0 | 1; train.way = train.cab ? -1 : 1; tellDue(dueTimes(train.cab)); told();
}
/** back on the rails where it came to rest, or as near as there are rails */
function rerail(): void {
  if (!drive || !train.off) return; const f = train.off, n = laid!.near(onLine, [f[12], -f[14]])!; let s = n[0] + S0; const lo = way!.s0 + 23, hi = way!.end - 23; s = Math.min(hi, Math.max(lo, s));
  for (const g of book.lines.find((l) => l.id === onLine)!.gaps) if (s > g[0] + S0 - 23 && s < g[1] + S0 + 23) s = s - S0 < (g[0] + g[1]) / 2 ? g[0] + S0 - 23 : g[1] + S0 + 23;
  off!.back(); train.off = null; drive.rerail(); drive.shift(s); drive.run(0.02); train.s = drive.place(); lastOff = 0; smash(0); say('Back on the rails', 2); told();
}
/** thrown off where it is, as fast as it goes */
function derail(): void { if (!drive) return; void off!.load().then(() => { if (!drive!.off()) drive!.derail(); }); }
let lastOff = 0;
/** the buffer stops a train has gone through: gone till it is back on the rails */
let smashed: 'start' | 'end' | null = null;
function smash(how: number): void { const was = smashed; smashed = how === 3 ? (train.s - S0 < laid!.way(onLine)!.length() / 2 ? 'start' : 'end') : null; if (smashed !== was) side?.build(book, laid!, (x, y) => sampler!.heightAt(x, y), onLine, smashed); }
/** as it is found in the morning: desk off, engines off, parking brake on */
function cold(): void { if (train.off) rerail(); const s = train.s, c = train.cab ?? 0; const d = drive!; for (const k of [CTL.desk, CTL.head, CTL.reverser]) d.set(k, 0); d.set(CTL.power, -1); d.set(CTL.stop, 1); d.set(CTL.parkOn, 1); d.run(0.05); d.set(CTL.stop, 0); d.set(CTL.parkOn, 0); d.stand(s, c); }
/** a hand on a door of a car (0 green, 1 red): `DOOR`'s first six */
function press(car: number, door: number): number {
  const did = drive!.press(car, door), name = `${car ? 'Red' : 'Green'} car, ${DOORS[door].toLowerCase()}`;
  if (did) say(`${name}: ${['', 'opens', 'closes', door < 2 ? 'locked till the driver releases it' : 'locked while the train moves'][did]}`, 2.5);
  return did;
}
const ray = { o: new THREE.Vector3(), d: new THREE.Vector3(), m: new THREE.Matrix4(), i: new THREE.Matrix4(), p: new THREE.Vector3() };
/** the door under a place in the view (-1 to 1): [car, door], or none */
const doorAt = (x: number, y: number): [number, number] | null => (drive && pesa ? pesa.doorAt(train, drive, railAt, 0, camera, x, y) : null);
{ // a click on a door (a drag still turns the view; in the seat a control goes first)
  let x = 0, y = 0; const at = (e: PointerEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; };
  canvas.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; });
  canvas.addEventListener('pointerup', (e) => { if (e.button || Math.hypot(e.clientX - x, e.clientY - y) > 4 || (hands?.seated && hands.under >= 0)) return; const d = doorAt(...at(e)); if (d) press(...d); });
  canvas.addEventListener('pointermove', (e) => { if (!e.buttons && !hands?.seated) canvas.style.cursor = doorAt(...at(e)) ? 'pointer' : ''; });
}
const seat = new THREE.Matrix4();
/** the camera key: the seat, from behind, cinematic; from the free view, the seat */
let outside: TrainOutside | null = null;
function nextView(): void {
  if (!hands) return; outside ??= new TrainOutside(canvas, (x, y) => sampler?.heightAt(x, y) ?? LEVEL); if (!hands.seated && !outside.mode) { sit(true); return; }
  outside.next(); if (!outside.mode) { sit(true); return; } if (play.walking) play.walk(false); hands.sit(false); orbit.enabled = false; say(SEEN[outside.mode], 1.5); told();
}
function sit(on: boolean): void {
  if (!hands) return; outside?.to(0); const from = hands.seated; hands.sit(on); orbit.enabled = !on; canvas.focus();
  if (!on && from) view('The driver, from outside'); told();
}
let sounds: PesaSounds | null = null, mixer: SoundMixer | null = null, SOUNDS: string[] = [], LEVELS: [string, number][] = [];
/** one sound alone; the first press also starts the sound, so it waits for the recordings to be in */
async function hearOne(k?: number): Promise<void> {
  if (k !== undefined && mixer && mixer.bankIn < 1) { say('Loading the recordings\u2026', 20); for (let n = 0; n < 200 && mixer.bankIn < 1; n++) { mixer.poll(); await new Promise((d) => { setTimeout(d, 100); }); } }
  if (k !== undefined && (!mixer || mixer.bankIn < 1 || !sounds?.on)) { say('No sound: is it switched off for this page?', 6); return; }
  sounds!.test(k); say(k === undefined ? '' : SOUNDS[k], 3);
}
const carA = new THREE.Matrix4(), carB = new THREE.Matrix4();
const before = new THREE.Vector3(), after = new THREE.Vector3();
function advance(dt: number): void {
  if (!drive || !way) return;
  if (train.off) before.set(train.off[12], train.off[13], train.off[14]); else railAt(0, train.s, before);
  drive.run(dt); read();
  // (the physics is fetched before it is wanted: when it first goes faster than a walk)
  if (!off!.on && block[OUT.kmh] > 8) void off!.load();
  const o = drive.off();
  if (o && !lastOff) { if (off!.start(pesa!.carAt(train, 0, railAt, 0, carA), pesa!.carAt(train, 1, railAt, 0, carB), drive, laid!.at(onLine, train.s - S0)[3])) { train.off = off!.cars; lastOff = o; smash(o); say(OFF[o] ?? 'Off the rails', 5); told(); } }
  off!.step(dt, drive, state.night ? 1 : 0, camera.position); stood();
  if (!train.off) train.s = drive.place(); train.doors.set(floats(drive.doors_ptr(), 16)); train.wipe = block[OUT.wiper]; train.lamps = block[OUT.live] > 0.5 && controls[CTL.head] > 0; train.high = controls[CTL.head] > 1.5; train.saloon = block[OUT.live] > 0.5 && controls[CTL.saloon] > 0;
  hands?.update(dt, camera, pesa!.carAt(train, train.cab ?? 0, railAt, 0, seat)); if (run.help !== drive.helps()) { run.help = drive.helps(); told(); }
  if (outside?.mode) outside.step(dt, camera, seat, train.cab ? -drive.velocity() : drive.velocity());
  else if (!hands?.seated && run.follow && !play.walking && !nearStation()) { (train.off ? after.set(train.off[12], train.off[13], train.off[14]) : railAt(0, train.s, after)).sub(before); if (after.lengthSq() < 400) { camera.position.add(after); orbit.target.add(after); } }
  if (sounds) { camera.updateMatrixWorld(); sounds.step(drive, pesa!.carAt(train, 0, railAt, 0, carA), pesa!.carAt(train, 1, railAt, 0, carB), camera.matrixWorld, dt); }
  pesa!.desk?.update(block, controls, hands?.seated ? hands.under : -1, dt);
}
const OFF = ['', 'Too fast for the bend: it has gone over', 'It ran off the end of the rails', 'It went through the buffers', 'It ran off where the rails are taken up', 'Off the rails'];

// ------------------------------------------------------------------ what is built: the chunks' ballast, the track, the ground
async function build(): Promise<void> {
  // (the generation kernel holds the ground here, as in the game's workers: its loops read it where it lies)
  await initGen();
  useGround(genKernel, (genKernel as unknown as { wasm_memory(): WebAssembly.Memory }).wasm_memory());
  setRoadWear(q.roadWear > 0); setTrackModelled(q.track > 0); setBallastShaped(q.ballast[0] > 0);
  const data = terrainData();
  sampler = new TerrainSampler(data);
  const maps = { slopeDetail: slopeMips(data.detail, data.hStep), slopeRing: slopeMips(data.ring, data.hStep), nodeBounds: nodeBounds(data), coverRing: { data: new Uint8Array(80 * 80), w: 80, h: 80 } };
  terrain = new TerrainRenderer(data, maps, shared, roadU.uOrigin, { mode: 'cdlod', ratio: q.terrainRatio, rings: q.terrainRings, splatFar: q.splatFar, splat: q.splat, grass: 0, grassCanopy: 0, groundDetail: q.groundDetail, water: false });
  const mac = new THREE.DataTexture(new Uint8Array([150, 122, 92, 255]), 1, 1);
  mac.colorSpace = THREE.SRGBColorSpace; mac.needsUpdate = true;
  terrain.setMacro(mac, mac, null);
  terrain.setClasses(new Uint8Array(1024 * 1024).fill(1), 1024, 1024);
  scene.add(terrain.object);
  const mat = createRoadMaterial(roadU, shared, q.roadWear, 0, q.dirtRelief, 0, q.groundDetail, [0, 0, 3], q.ballast[0]);
  mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4;
  roadMat = mat; decalMat = createDecalMaterial(roadU, shared, q.roadWear, q.groundDetail);
  useTrain((await initTrain()).memory);
  laid = new RailLaid(book);
  if (q.railCrossings) side = new RailSide(scene, shared, mat, q.texAniso, { near: q.railSide[0], far: q.railSide[1] });
  const kept = params.has('fresh') ? null : keptPage();
  try { book.load(kept?.rail ?? opening()); } catch (e) { console.error(e); book.load(opening()); }
  // (a railway kept from before the station: its plain platform there becomes it, once)
  if (kept && !kept.page?.station && !book.things.some((t) => t.what === 'station') && book.things.some((t) => t.id === 'platform-2')) { const r = book.save(); r.things = [...(r.things ?? []).filter((t) => t.id !== 'platform-2').map((t) => (t.id === 'stop-2' ? { ...t, name: 'Afienya', text: 'AFIENYA' } : t.id === 'stop-3' ? { ...t, name: 'Doyum', text: 'DOYUM' } : t)), STATION_ROW]; book.load(r); }
  onLine = kept?.on && book.lines.some((l) => l.id === kept.on) ? kept.on : book.lines[0]?.id ?? '';
  if (q.track > 0) { track = new Track(scene, shared, renderer, q.trackNear, q.trackMid, q.trackFar, data, false, q.ballast[2], laid.trackFile()); await track.load(); }
  lay();
  if (train.show) {
    if (params.has('pack')) pesaPack.name = params.get('pack') === '0' ? null : `models/train/${params.get('pack')}`;
    pesa = new PesaLink(scene, shared, q.trainLevels, 1, q.texAniso);
    way = laid.drive(onLine, S0, (x, y) => sampler!.heightAt(x, y));
    off = new PesaOff(scene, { ground: (x, y) => sampler!.heightAt(x, y), lines: near, blocks }, () => lighting?.sun.position ?? SUN, DUST);
    drive = new Driving();
    const d = q.trainDesk, desk = pesa.desk = new PesaDesk(scene, shared, renderer, [d[0], d[1]], d[2], q.texAniso, { ...way, due: dueTimes(0) });
    if (params.get('saloon') !== '0') pesa.saloon = new PesaSaloon(scene, shared, renderer, saloonReach(q), q.texAniso, way.names);
    if (lights) pesa.lamps = new PesaLamps(lights);
    if (params.get('mute') !== '1' && q.engineVoices > 0) { sounds = new PesaSounds(); mixer = new SoundMixer(q.engineVoices, q.engineReach, Math.max(8, q.sfxVoices)); mixer.attach(sounds, true); SOUNDS = sound_tests().split('\n'); LEVELS = sound_levels().split('\n').map((n) => [n, 1]); }
    tellLine();
    LOCKS = lock_words().split('\n'); DOORS = door_names().split('\n');
    hands = new CabHands(canvas, desk, drive, (t) => say(t, 2.5), (w) => (w === 'seat' ? nextView() : w === 'rerail' ? rerail() : ends()));
    helps(); go(2, 0); resume = kept?.page ?? null;
  }
  const [tex] = await Promise.all([loadKtx2(renderer, ['ground_albedo.ktx2', 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false, false], aniso: q.texAniso }),
    q.roadTex === 'none' ? null : loadRoadTextures(renderer, roadU, q.roadTex === 'uastc' ? 'uastc' : 'etc1s', q.texAniso, false), pesa?.load(lighting?.probe ? (m) => lighting!.probe!.addTarget(m) : undefined)]);
  terrain.setGroundTextures(tex.textures[0], tex.textures[1], tex.textures[2]);
  if (resume) try { putPage(resume); say('Where you left it', 3); } catch (e) { console.error(e); go(2, 0); }
  resume = null; stood(); stale = 0;
}
let roadMat: THREE.MeshStandardMaterial | null = null, decalMat: THREE.Material | null = null, resume: Record<string, unknown> | null = null;
const SUN = new THREE.Vector3(0.3, 0.8, 0.4);
/** the road chunks drawn, each with what it was made of: made again only when that changes */
const chunks = new Map<string, { key: string; objects: THREE.Mesh[]; tris: number }>(); let layMs = 0;
function lay(): void {
  const t0 = performance.now(), roads = laid!.roads(), file = laid!.crossings(), xs = q.railCrossings && file.crossings.length ? new Crossings(file) : null, pack = laid!.pack([-HALF, -HALF], CHUNK, roads), seen = new Set<string>(), all = JSON.stringify([roads, file.crossings.map(({ s, line, name, ...c }) => c)]);
  setRailCrossings(xs);
  for (const c of pack.chunks) {
    const id = `${c.ci}_${c.cj}`, rd = pack.roads, own: number[] = [], x0 = -HALF + c.ci * CHUNK, y0 = -HALF + c.cj * CHUNK, crossed = file.crossings.some((x) => x.x0 > x0 - 150 && x.x0 < x0 + CHUNK + 150 && x.y0 > y0 - 150 && x.y0 < y0 + CHUNK + 150); seen.add(id);
    for (let k = c.line.first; k < c.line.first + c.line.count; k++) { const a = rd!.lnVert[k] * 2; own.push(rd!.lnW[k], ...rd!.lnVerts.subarray(a, a + rd!.lnLen[k] * 2)); }
    const key = own.join() + (crossed ? all : ''), was = chunks.get(id); if (was?.key === key) continue;
    const mid: [number, number] = [x0 + CHUNK / 2, y0 + CHUNK / 2], base = buildRoadBase(pack, c, mid, CHUNK, sampler!, crossed ? roads : undefined), detail = crossed && xs ? buildRoadDetail(pack, c, mid, CHUNK, sampler!, null, roads) : null, objects: THREE.Mesh[] = []; let tris = 0;
    for (const m of [base?.surface, detail?.solid]) if (m) { const o = new THREE.Mesh(solidGeometry(m, []), roadMat!); o.name = `roads_${id}`; o.receiveShadow = true; objects.push(o); tris += m.indices.length / 3; }
    if (base?.decals) { const o = new THREE.Mesh(decalGeometry(base.decals, []), decalMat!); o.name = `decals_${id}`; o.renderOrder = 2; o.receiveShadow = true; objects.push(o); }
    drop(was); for (const o of objects) scene.add(o); chunks.set(id, { key, objects, tris });
  }
  for (const [id, c] of chunks) if (!seen.has(id)) { drop(c); chunks.delete(id); }
  triangles = [...chunks.values()].reduce((n, c) => n + c.tris, 0);
  side?.build(book, laid!, (x, y) => sampler!.heightAt(x, y), onLine, smashed);
  play.build();
  layMs = performance.now() - t0;
}
function drop(c?: { objects: THREE.Mesh[] }): void { for (const o of c?.objects ?? []) { scene.remove(o); o.geometry.dispose(); } }
/** the driving told of its line, and the cab of its stops */
function tellLine(): void { const w = way!; drive!.set_line(w.s0, w.step, w.z, w.bend, w.limit, w.at, new Float32Array(w.at.length)); drive!.set_due(dueTimes(train.cab ?? 0)); drive!.set_rails(w.gauge, w.gaps, w.buffers[0], w.buffers[1]); }
/** the document has changed: what stands on it at once, the ballast and track a few times a second while a hand is on it */
function relay(now: number): void {
  if (!stale || !laid || now - laidAt < Math.max(90, layMs * 3)) return; stale = 0;
  let id = onLine; const long = (l: { id: string; hidden: boolean }): boolean => !l.hidden && (laid!.way(l.id)?.length() ?? 0) > 60; if (!book.lines.some((l) => l.id === id && long(l))) id = book.lines.find((l) => long(l) && l.kind === 'new')?.id ?? book.lines.find(long)?.id ?? '';
  const had = here; if (id !== onLine && id) say(`The train is on ${book.lines.find((l) => l.id === id)!.name} now`, 3);
  if (!id) { say('No line of 60 m or more is left for the train: draw one, or undo', 6); train.show = false; } else { onLine = id; train.show = !!pesa; }
  lay(); track?.renew(laid.trackFile(), q.railCrossings ? laid.crossings() : null);
  if (id && drive) {
    const names = way!.names.join(), w = way = laid.drive(id, S0, (x, y) => sampler!.heightAt(x, y)); tellLine();
    if (w.names.join() !== names) { pesa!.desk?.stops({ ...w, due: dueTimes(0) }); pesa!.saloon?.stops(w.names); tellDue(dueTimes(train.cab ?? 0)); }
    if (!train.off) { const s = laid.near(id, [had.x, had.y])![0] + S0; drive.shift(Math.min(w.end - 23, Math.max(w.s0 + 23, s))); }
  }
  laidAt = performance.now(); keepSoon();
}
/** where the train stands on the ground: what holds while its line is changed under it */
const here = { x: 0, y: 0 };
function stood(): void { if (train.off) { here.x = train.off[12]; here.y = -train.off[14]; } else if (laid && onLine) { const a = laid.at(onLine, train.s - S0); here.x = a[0]; here.y = a[1]; } }
const near = (x: number, y: number, r: number): { p: number[]; half: number }[] => laid!.bedsBy(x, y, r, (e, n) => sampler!.heightAt(e, n)), blocks = (x: number, y: number, r: number): number[][] => laid!.blocksBy(x, y, r, (e, n) => sampler!.heightAt(e, n));

// ------------------------------------------------------------------ kept: in this browser by itself as it goes, and under a name when asked
const KEPT = 'playground.train', NAMED = 'playground.train.save.';
interface Kept { v: 1; at: number; rail: SavedRail; on: string; page: Record<string, unknown> }
const readKept = (k: string): Kept | null => { try { const s = JSON.parse(localStorage.getItem(k) ?? 'null') as Kept | null; return s?.v === 1 ? s : null; } catch { return null; } };
const keptPage = (): Kept | null => readKept(KEPT);
const taken = (): Kept => ({ v: 1, at: Date.now(), rail: book.save(), on: onLine, page: pageState() });
function keep(as?: string): void {
  if (params.has('fresh') && !as || !laid) return;
  try { localStorage.setItem(as ? NAMED + as : KEPT, JSON.stringify(taken())); } catch { if (as) say('This browser would not keep it: its storage is full, or this is a private window', 6); return; }
  if (as) { say(`Saved as \u201c${as}\u201d`, 2.5); told(); }
}
const named = (): string[] => { const o: string[] = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(NAMED)) o.push(k.slice(NAMED.length)); } } catch { /* private window */ } return o.sort((a, b) => (readKept(NAMED + b)?.at ?? 0) - (readKept(NAMED + a)?.at ?? 0)); };
/** a kept one put back: the railway first, then the ride on it */
function bring(s: Kept): void { off?.back(); train.off = null; lastOff = 0; book.load(s.rail); if (book.lines.some((l) => l.id === s.on)) onLine = s.on; laidAt = 0; relay(performance.now() + 1e6); putPage(s.page); told(); }
let keepAt = 0; const keepSoon = (): void => { keepAt = Math.min(keepAt || Infinity, performance.now() + 1500); };
interface Ride { row: (number | null)[]; off: number[] | null; how: number; help: number; rail: number; people: number; follow: boolean; bolted: boolean; stop: number; seated: boolean; eye: number[] }
savesToo('train', (): Ride | null => (drive ? { row: Array.from(drive.save()), off: train.off ? Array.from(train.off) : null, how: drive.off(), help: run.help, rail: run.rail, people: run.people, follow: run.follow, bolted: run.bolted, stop: stopAt, seated: !!hands?.seated, eye: [...camera.position.toArray(), ...orbit.target.toArray(), camera.fov] } : null), (r: never) => {
  const s = r as Ride | null; if (!s || !drive) return;
  Object.assign(run, { help: s.help, rail: s.rail, people: s.people, follow: s.follow, bolted: s.bolted }); stopAt = s.stop; sounds?.rails(run.bolted ? 18.3 : 0);
  // (a number that was none is written as null)
  if (!drive.load(Float64Array.from(s.row, (n) => n ?? NaN))) { say('The ride kept here is from another version: begun again', 4); go(stopAt, 0); return; }
  helps(); read(); train.cab = block[OUT.cab] as 0 | 1; train.way = train.cab ? -1 : 1; train.s = drive.place(); tellDue(dueTimes(train.cab)); drive.run(0.01); train.off = null; off!.back(); lastOff = 0;
  if (s.off && s.how) { const cars = s.off; lastOff = s.how; smash(s.how); train.off = Float32Array.from(cars); void off!.lie(cars, drive).then(() => { train.off = off!.cars; }); }
  stood(); if (s.seated !== !!hands?.seated) sit(s.seated); if (!s.seated) { camera.position.fromArray(s.eye); orbit.target.fromArray(s.eye, 3); camera.fov = s.eye[6]; camera.updateProjectionMatrix(); orbit.update(); }
});
savesToo('station', () => true, () => {});
savesToo('light', () => ({ az: state.sunAz, el: state.sunEl, night: state.night }), (l: never) => { const s = l as { az: number; el: number; night: boolean }; state.sunAz = s.az; state.sunEl = s.el; night(s.night); });
addEventListener('pagehide', () => keep());
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });

// ------------------------------------------------------------------ the panel
let version = 0, stopAt = 2;
/** what the driving says, four times a second */
function Told(): ReactNode {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const b = block, lock = LOCKS[b[OUT.lock]] ?? '', err = b[OUT.err];
  return <div className="li-told" style={{ font: '12px/1.6 ui-monospace, monospace', whiteSpace: 'pre-line' }}>{`${b[OUT.kmh].toFixed(0)} km/h of ${b[OUT.limit]}   gear ${b[OUT.gear]}   ${b[OUT.rpm].toFixed(0)} rpm\npull ${b[OUT.pull].toFixed(0)} kN   brake ${b[OUT.brake].toFixed(0)} kN\nto the mark ${b[OUT.toStop] > 9e4 ? '-' : `${b[OUT.toStop].toFixed(1)} m`}${Number.isFinite(err) ? `\nlast stop ${Math.abs(err).toFixed(1)} m ${err > 0 ? 'short' : 'past'}, ${Math.abs(b[OUT.late]).toFixed(0)} s ${b[OUT.late] > 0 ? 'late' : 'early'}` : ''}${lock ? `\n${lock.toLowerCase()}` : ''}`}</div>;
}
/** over the view, at its foot: how fast, the lever, the next stop, what to do now; and go and stop for a mouse or a finger */
function Hud(): ReactNode {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(t); }, []);
  if (!drive || !way || !hands) return null;
  const b = block, p = controls[CTL.power], pc = Math.round(Math.abs(p) * 100), stop = b[OUT.toStop], next = b[21] >= 0 ? way.names[b[21]] : '';
  const hold = (code: string): object => ({ onPointerDown: (e: ReactPointer) => { e.currentTarget.setPointerCapture(e.pointerId); hands!.press(code, true); }, onPointerUp: () => hands!.press(code, false), onPointerCancel: () => hands!.press(code, false) });
  if (play.walking) return play.hud();
  return <div className="tr-hud">
    <div className="tr-say">{drive.hint()}</div>
    <div className="tr-row">
      <div className="tr-kmh"><b>{b[OUT.kmh].toFixed(0)}</b><span>km/h{'\n'}limit {b[OUT.limit]}</span></div>
      <div className="tr-lever"><span>{p > 0.04 ? `${controls[CTL.reverser] < 0 ? 'Back' : 'Power'} ${pc} %` : p < -0.04 ? `Brake ${pc} %` : 'Rolling'}</span><i><u style={p >= 0 ? { left: '50%', width: `${p * 50}%`, background: '#6fcf7a' } : { right: '50%', width: `${-p * 50}%`, background: '#e8834a' }} /></i></div>
      <div className="tr-next"><span>{next || 'End of the line'}</span><b>{next && stop < 9e4 ? (stop > 995 ? `${(stop / 1000).toFixed(1)} km` : `${stop.toFixed(0)} m`) : ''}</b></div>
      <button type="button" {...hold('ArrowDown')}>{controls[CTL.reverser] < 0 ? '\u2193 Back' : b[OUT.kmh] < 0.2 ? '\u2193 Back' : '\u2193 Stop'}</button><button type="button" className="go" {...hold('ArrowUp')}>{controls[CTL.reverser] < 0 && b[OUT.kmh] > 0.2 ? '\u2191 Stop' : '\u2191 Go'}</button>
      <button type="button" onClick={() => drive!.ignition()}>{drive.engines_on() ? 'Stop the engines (I)' : 'Start the engines (I)'}</button>
      {train.off && <button type="button" className="go" onClick={rerail}>Back on the rails (N)</button>}
      <button type="button" onClick={() => nextView()}>{hands.seated ? 'From behind (C)' : outside?.mode === 1 ? 'Cinematic (C)' : 'Sit in the cab (C)'}</button>
    </div>
  </div>;
}
const hear = new Set<() => void>();
const told = (): void => { version++; for (const f of hear) f(); };
const items = (): Items => [
    ...(drive && way ? [group('Driving', [
    custom('seat', () => <div className="li-views"><button type="button" className="btn" onClick={() => sit(!hands!.seated)}>{hands!.seated ? 'Leave the seat' : 'Sit at the desk'}</button><button type="button" className="btn" onClick={() => { cold(); told(); }}>Start from cold</button><button type="button" className="btn" onClick={() => drive!.ignition()}>Stop or start the engines (I)</button><button type="button" className="btn" onClick={derail}>Derail it here</button><button type="button" className="btn" onClick={rerail}>Back on the rails (N)</button></div>),
    note('It comes off by itself too fast in a bend (the tight one near the end goes at about 94 km/h), off the end of the rails or through the buffers, and where rails are taken up.', { inline: true }),
    custom('told', () => <Told />),
    select('From', `${stopAt}`, way.names.map((n, k) => ({ value: `${k}`, label: n })), (x) => { stopAt = +x; go(stopAt, train.cab ?? 0); told(); }),
    select('Driven from', `${train.cab}`, [{ value: '0', label: 'Green end, to Tema' }, { value: '1', label: 'Red end, to Adome' }], (x) => { go(stopAt, x === '1' ? 1 : 0); told(); }),
    toggle('Sets itself ready when asked to go', !!(run.help & 32), (x) => { run.help = x ? run.help | 32 : run.help & ~32; helps(); told(); }),
    toggle('Drives itself', !!(run.help & 8), (x) => { run.help = x ? run.help | 8 : run.help & ~8; helps(); told(); }), toggle('Vigilance answered for you', !!(run.help & 1), (x) => { run.help ^= 1; void x; helps(); told(); }),
    toggle('Wheel grip kept', !!(run.help & 2), (x) => { run.help ^= 2; void x; helps(); told(); }), toggle('Brakes when over the limit', !!(run.help & 4), (x) => { run.help ^= 4; void x; helps(); told(); }),
    select('Rails', `${run.rail}`, ['Dry', 'Wet', 'Greasy'].map((l, k) => ({ value: `${k}`, label: l })), (x) => { run.rail = +x; helps(); told(); }), slider('Passengers', run.people, [0, 255, 5], (x) => { run.people = x; helps(); told(); }),
    select('Rail joints', `${run.bolted ? 1 : 0}`, [{ value: '0', label: 'Welded, the new line' }, { value: '1', label: 'Bolted, the old line' }], (x) => { run.bolted = x === '1'; sounds?.rails(run.bolted ? 18.3 : 0); told(); }),
    toggle('View goes with it', run.follow, (x) => { run.follow = x; told(); }),
  ]), group('Doors', [
    note('Click a door in the view, or here. The passengers\u2019 are released from the desk (1 and 3) first.', { inline: true }),
    custom('doors', () => <div className="li-views">{[0, 1].flatMap((car) => DOORS.map((n, d) => (d === DOOR.toilet && !car ? null : <button key={`${car}${d}`} type="button" className="btn" onClick={() => press(car, d)}>{car ? 'Red' : 'Green'}: {n.toLowerCase()}</button>)))}</div>),
    toggle('Released doors wait for their buttons', !!(run.help & 16), (x) => { run.help = x ? run.help | 16 : run.help & ~16; helps(); told(); }),
  ]), group('Sounds', sounds ? [
    note('Each alone, from 6 m in front of you. The train is silent while one plays.', { inline: true }),
    custom('sounds', () => <div className="li-views">{SOUNDS.map((n, k) => <button key={n} type="button" className="btn" onClick={() => void hearOne(k)}>{n}</button>)}<button type="button" className="btn" onClick={() => void hearOne()}>Stop</button></div>),
    ...LEVELS.map((l, k) => slider(`Level: ${l[0].toLowerCase()}`, Math.round(l[1] * 100), [0, 200, 5], (x) => { l[1] = x / 100; sounds!.level(k, l[1]); told(); }, { suffix: ' %' })),
  ] : [note('Off: this page was opened with sound off, or this preset has none.', { inline: true })]), group('Keys', KEYS.map(([k, t]) => row(k, t)))] : []),
  group('Kept', [
    note('The railway, the ride and the light are kept in this browser as they are, every few seconds: opened again, the page goes on from there. \u2318S keeps it under a name.', { inline: true }),
    custom('named', () => <div className="li-views"><button type="button" className="btn" onClick={keepAs}>Keep it now (\u2318S)</button><button type="button" className="btn" onClick={() => { if (sure('begin')) { bring({ v: 1, at: 0, rail: opening(), on: 'line-1', page: {} }); run.help = 7 & ~4 | 32; helps(); go(2, 0); view('002 as in the photograph'); } }}>{asked === 'begin' ? 'Sure? The railway goes back too' : 'Begin again'}</button></div>),
    ...named().map((n) => custom(`kept ${n}`, () => <div className="li-views"><button type="button" className="btn" onClick={() => { const k = readKept(NAMED + n); if (k) { bring(k); say(`\u201c${n}\u201d`, 2); } }}>{n}</button><button type="button" className="btn" onClick={() => { if (sure(n)) { localStorage.removeItem(NAMED + n); told(); } }}>{asked === n ? 'Sure?' : 'Delete'}</button></div>)),
  ]),
];
/** a second press within four seconds does it */
let asked = ''; function sure(k: string): boolean { if (asked === k) { asked = ''; return true; } asked = k; told(); setTimeout(() => { if (asked === k) { asked = ''; told(); } }, 4000); return false; }
function keepAs(): void { const d = new Date(), stop = way?.names[Math.max(0, (block[21] | 0))] ?? 'the line'; keep(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}, ${train.off ? 'off the rails' : `towards ${stop[0]}${stop.slice(1).toLowerCase()}`}`); }
const viewItems = (): Items => [
  group('Unit 002', [custom('on', () => <div className="li-views">{Object.keys(ON).map((n) => <button key={n} type="button" className="btn" onClick={() => view(n)}>{n}</button>)}</div>),
  ]),
  ...play.items(view),
  group('View', [custom('views', () => <div className="li-views">{[...Object.keys(VIEWS), ...Object.keys(PLACES)].map((n) => <button key={n} type="button" className="btn" onClick={() => view(n)}>{n}</button>)}</div>)]),
  group('Ballast', [
    toggle('As the game has it today', was, (x) => { const p = new URLSearchParams(location.search); if (x) p.set('was', '1'); else p.delete('was'); location.search = p.toString(); }),
    row('Depth', q.ballast[0] ? `up to ${q.ballast[0]} steps, to ${q.ballast[1]} m` : `the game's: ${q.dirtRelief || 'none'}`), row('Loose stones', q.ballast[2] ? `to ${q.ballast[2]} m` : 'none'),
    ...(q.ballast[0] ? [slider('How deep', state.depth * 100, [0, 9, 0.5], (x) => { state.depth = x / 100; roadU.uBalast.value.y = state.depth; told(); }, { suffix: ' cm' })] : []),
  ]),
  group('Light', [slider('Sun, compass', state.sunAz, [0, 360, 1], (x) => { state.sunAz = x; sun(); told(); }, { suffix: '°' }), slider('Sun, height', state.sunEl, [4, 88, 1], (x) => { state.sunEl = x; sun(); told(); }, { suffix: '°' }), toggle('Night', state.night, (x) => { night(x); told(); })]),
  group('Quality', [select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (x) => { const p = new URLSearchParams(location.search); p.set('q', x); location.search = p.toString(); })]),
];
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Train">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><TrainFront size={14} /> Train</span></div>
    <div className="veh-float-body"><CompactTabbedView ariaLabel="Train page" activeId={tab} onActiveChange={(t) => { tab = t; lines.on = t === 'line'; told(); }} tabs={[{ id: 'drive', label: 'Drive', content: <Panel body items={items()} /> }, { id: 'line', label: 'Line', content: <Panel body items={lines.items()} /> }, { id: 'view', label: 'View', content: <Panel body items={viewItems()} /> }, { id: 'agent', label: 'Agent', content: <Panel body items={lines.agentItems()} /> }]} /></div>
  </aside>;
}

let tab = 'drive';
const lineHost: LineHost = { canvas, camera, orbit, svg: document.getElementById('li-lines') as unknown as SVGElement, book, laid: () => laid!, ground, say, told: () => told(), look: (from, to, fov) => look(from, to, fov), onLine: () => onLine, drive: (id) => { const l = book.lines.find((r) => r.id === id); if (!l) return; if (l.kind !== 'new') { say('The Pesa runs on the new line\u2019s gauge: this one is too narrow for it', 4); return; } onLine = id; const p = laid!.at(id, laid!.way(id)!.length() / 2); here.x = p[0]; here.y = p[1]; off?.back(); train.off = null; lastOff = 0; laidAt = 0; way = null; way = laid!.drive(id, S0, (x, y) => sampler!.heightAt(x, y)); tellLine(); pesa?.desk?.stops({ ...way, due: dueTimes(0) }); pesa?.saloon?.stops(way.names); if (way.at.length) go(0, 0); else { drive!.stand(S0 + laid!.way(id)!.length() / 2, 0); drive!.ready(); } stale = 1; told(); }, works: (id) => side?.works(id) ?? null };
const lines = new LineEditor(lineHost);
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); keepAs(); } });

// ------------------------------------------------------------------ the station (src/rail/station.ts), walked and used
const inTrain = new THREE.Vector3(), carM = new THREE.Matrix4();
/** the eye is at a station, not at the train: it stays there when the train leaves */
function nearStation(): boolean { const s = play.first; if (!s || !train.show) return false; const p = camera.position, a = s.at; if (Math.hypot(p.x - a[0], p.z + a[1]) > 75) return false; railAt(0, train.s, inTrain); return Math.hypot(p.x - inTrain.x, p.z - inTrain.z) > 3.2; }
let planted: Promise<Vegetation | null> | null = null, veg: Vegetation | null = null;
/** the city's own plant layer, holding only what a station grows (Quality.veg) */
function plants(): Promise<Vegetation | null> {
  if (!q.veg || q.vegRadius <= 0 || params.get('plants') === '0') return Promise.resolve(null);
  return (planted ??= import('../render/vegetation').then(async (m) => {
    const dome = (sky.mesh.material as THREE.ShaderMaterial).uniforms, v = new m.Vegetation({ renderer, scene, camera, q, shared, sun: () => lighting?.sun ?? sky.sun, hemi: sky.hemi, top: dome.uTop as { value: THREE.Color }, horizon: dome.uHorizon as { value: THREE.Color }, env: () => scene.environmentIntensity, sceneTarget: () => lighting?.post.composer.inputBuffer ?? null, season: 0.2, layer: lighting ? 2 : 0, canopy: null });
    await v.load(); if (v.ready) veg = v; return v.ready ? v : null;
  }).catch((e: unknown) => { console.error('plants', e); return null; }));
}
const play: StationPlay = new StationPlay({ canvas, scene, renderer, camera, orbit, shared, q, ground: (x, y) => sampler!.heightAt(x, y), say, told: () => told(), night: () => (state.night ? 1 : 0), lights, marks: () => decalMat, busy: () => !!hands?.seated, plants,
  train: () => { if (!drive || !way || !train.show || train.off) return null; return { stopped: Math.abs(drive.velocity()) < 0.05, open: [block[OUT.doorL] > 0.9, block[OUT.doorR] > 0.9], s: train.s - S0, line: onLine, clock: block[OUT.clock], due: dueTimes, cab: train.cab ?? 0, stops: laid!.stops(onLine),
    // (a car's own ways: forward from the joint, so the red one's right is the other's left)
    at: (x, y, z) => { pesa!.carAt(train, x < 0 ? 1 : 0, railAt, 0, carM); return inTrain.set(Math.abs(x), z, x < 0 ? -y : y).applyMatrix4(carM).clone(); } }; } }, book, () => laid!);

// ------------------------------------------------------------------ the frame
let lastT = 0;
function draw(dt: number): void {
  relay(performance.now());
  advance(dt);
  camera.updateMatrixWorld();
  play.update(dt);
  camera.updateMatrixWorld();
  for (const l of book.lines) side?.train(l.id, l.id === onLine && train.show && !train.off && drive ? train.s - S0 : null, drive ? drive.velocity() : 0);
  side?.update(camera.position, dt);
  if (ui) lines.overlay();
  if (keepAt && performance.now() > keepAt) { keepAt = 0; keep(); } else if (!keepAt) keepAt = performance.now() + 4000;
  const p = camera.position, agl = p.y - (sampler?.heightAt(p.x, -p.z) ?? LEVEL);
  sky.follow(camera);
  updateRoadOrigin(roadU, camera);
  terrain?.update(camera, agl);
  track?.update(p, agl);
  pesa?.update(train.show ? TRAINS : NONE, railAt, camera);
  veg?.update(camera, agl, dt);
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null);
  lights?.frame(camera, state.night, 0, 3);
  if (lighting) { lighting.update(agl); lighting.render(dt); } else { lights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lights?.bind(false); }
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); lighting?.setSize();
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', size);
function loop(t: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016);
  lastT = t;
  if (!hands?.seated && !play.walking && !outside?.mode) orbit.update();
  draw(dt);
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = ''; }
}
async function shot(name: string): Promise<string> { draw(0.016); const r = await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.92) }); return r.ok ? name : `HTTP ${r.status}`; }
/** ms a frame, a wait for the card at each sample's end: the median, and the mean of the three quickest */
async function cost(o: { rounds?: number; frames?: number } = {}): Promise<{ ms: number; least: number }> {
  const { rounds = 9, frames: n = 24 } = o, gl = renderer.getContext(), one = new Uint8Array(4), out: number[] = [];
  const sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); };
  for (let r = 0; r <= rounds; r++) {
    for (let i = 0; i < 6; i++) draw(0.016);
    sync();
    const t = performance.now();
    for (let i = 0; i < n; i++) draw(0.016);
    sync();
    if (r) out.push((performance.now() - t) / n);
    await new Promise((d) => { setTimeout(d, 5); });
  }
  out.sort((a, b) => a - b);
  return { ms: +out[out.length >> 1].toFixed(3), least: +(out.slice(0, 3).reduce((a, b) => a + b, 0) / 3).toFixed(3) };
}
async function main(): Promise<void> {
  say('Setting up…', 60);
  viewCull.setMargin(q.viewCull);
  if (q.light) {
    lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q });
    lighting.local = lights; lighting.setGround((x, y) => sampler?.heightAt(x, y) ?? LEVEL);
    compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer);
  }
  size(); night(false);
  const kept0 = !params.has('fresh') && !!keptPage()?.page?.train;
  await build();
  if (params.get('sit') === '1') sit(true); else if (params.get('view') || !kept0) { const v = params.get('view') ?? ''; view(VIEWS[v] || ON[v] || PLACES[v] || STATION_VIEWS[v] ? v : train.show ? '002 as in the photograph' : 'Walking beside it'); }
  if (ui) {
    const panel = document.getElementById('pg-panel')!, foot = document.body.appendChild(document.createElement('div'));
    createRoot(panel).render(<Side />); createRoot(foot).render(<Hud />);
    // (a slider or a list just used lets the keyboard go, or the arrows would move it and not the train)
    panel.addEventListener('change', () => { setTimeout(() => (document.activeElement as HTMLElement | null)?.blur(), 0); });
  }
  say('', 0.1);
  if (params.get('hold') !== '1') requestAnimationFrame(loop);
}
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); throw e; });
Object.assign(window, { __train: { ready, play, book, lines, keep, taken, bring, derail, rerail, PLACES, advance, get laid() { return laid; }, get side() { return side; }, get off() { return off; }, get layMs() { return layMs; }, onLine: () => onLine, camera, renderer, scene, VIEWS, ON, train, CTL, press, doorAt, sit, go, cold, get drive() { return drive; }, get hands() { return hands; }, get saloon() { return pesa?.saloon; }, get lamps() { return pesa?.lamps; }, get sounds() { return sounds; }, lights, get block() { read(); return Array.from(block); }, get controls() { read(); return Array.from(controls); }, helps: (n: number, rail = 0) => { run.help = n; run.rail = rail; helps(); }, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(0.016); }, look, view, sun: (az: number, el: number) => { state.sunAz = az; state.sunEl = el; sun(); told(); }, night,
  depth: (m: number) => { state.depth = m; roadU.uBalast.value.y = m; told(); }, shot, cost,
  get info() { return { preset: q.preset, ballast: q.ballast, bank: triangles, track: track?.stats(), pesa: pesa?.stats(), desk: pesa?.desk?.stats(), saloon: pesa?.saloon?.stats(), programs: renderer.info.programs?.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, glError: renderer.getContext().getError() }; } } });
