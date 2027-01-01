// The regional jet on a stand of its own (playground/plane.html, dev only; docs/research/airport). Kobina, 31 Dec 2026: "i've added a plane model to the ext drive. start with it. it
// lacks interior though". The plane is src/airport/plane.ts, under the game's own sky, light and post; nothing of the city or the terminal.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &hold=1  draws only when asked (__plane.draw(n))   &airline=<id>   &hour=<h>
// "Walk" (click the view): W A S D or the arrows, the mouse looks, Shift runs, Esc lets go. Up the stairs, down the aisle to the back, forward to the flight deck.
// window.__plane: { ready, plane, draw(n), view(name), views, look(from, to, fov), stand(x, aft, faces, pitch), sun(az, el), night(on), door(on), paint(id), cost(o), info() }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Plane as PlaneIcon } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { AIRLINES } from '../airport/livery';
import { Jumbo, JumboKit } from '../airport/jumbo';
import { FOOT, Flying, HELP, OUT, VIEWS as SEATS } from '../airport/fly';
import { Flight } from '../wasm/flight/accra_flight.js';
import { FlyHud } from '../airport/flyHud';
import { flyHands, typing } from '../airport/flyHands';
import { FlightDeck } from '../airport/flightDeck';
import { Plane, PlaneKit } from '../airport/plane';
import { Field, RUNWAY } from '../airport/field';
import { getQuality } from '../core/quality';
import { copiesReady, fillCopies } from '../core/scene/copies';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, group, note, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { setFade } from '../render/fade';
import { viewCull } from '../render/viewCull';

const params = new URLSearchParams(location.search); if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
const say = (t: string): void => { noteEl.textContent = t; };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false; setFade(q.fade, q.splatFar);
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 90000), orbit = new OrbitControls(camera, canvas); orbit.maxPolarAngle = Math.PI * 0.97; orbit.zoomToCursor = true;
const field = new Field(renderer, camera, q, [-140, 160, -150, 130], true), scene = field.scene;
const state = { hour: Number(params.get('hour')) || 16, get door(): boolean { return fly?.door ?? true; }, lamps: true, engines: false, /** on foot; where, for the page's checks */ get walking(): boolean { return !!fly?.walking && fly.on; }, get x(): number { return fly.foot[FOOT.X]; }, get aft(): number { return fly.foot[FOOT.AFT]; }, get up(): number { return fly.foot[FOOT.UP]; }, wind: 0, rough: 0.15, airline: params.get('airline') ?? 'harmattan', big: params.get('big') ?? 'trotro' };

let plane!: Plane, jumbo!: Jumbo, lastT = 0; const night = (): boolean => field.night;
const setSun = (): void => { field.setHour(state.hour); };
// ------------------------------------------------------------------ flying (docs/research/flying): the runway runs north to south beside the stand, and plain blocks beyond it to fly over
const HOME = { east: 0, north: 0, up: 0, faces: 180 };
let away = false, onFoot = false; let fly!: Flying, hud: FlyHud | null = null, deck: FlightDeck | null = null;
const weather = (): void => { fly.core.air(Math.PI * 1.5, state.wind / 1.944, state.rough); };
type Start = 'runway' | 'approach' | 'air';
function takeOff(from: Start = 'runway'): void {
  away = true; fly.walking = false; fly.core.seat(true); orbit.enabled = false; state.engines = false; fly.on = true; fly.let(); const { east: x, north: y, way } = RUNWAY;
  if (from === 'runway') fly.core.stand(x, y - 12, way); else if (from === 'approach') fly.core.aloft(x + 40, y + 4200, (4200 + 300) * 0.0524 + 2.3, way, 72, -0.05, true); else fly.core.aloft(x - 900, y + 1500, 600, way, 110, 0, false);
  fly.door = false; hud?.show(true); told();
}
function leave(): void { if (fly.on) view('On the stand'); }
/** into the captain's seat from wherever one is: what E does on this page with nothing else at hand */
function board(): void { if (fly.on && fly.walking) { if (fly.foot[FOOT.AFT] > 4.6 || fly.foot[FOOT.UP] < 1.5) fly.core.place(0.1, 3.2, 2.32, Math.PI, 0); fly.sit(); } else view(SEAT); told(); }
flyHands(canvas, () => fly ?? null, { escape: () => { leave(); }, enter: () => { takeOff(); } });
addEventListener('keydown', (e) => { if (typing(e) || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !fly || fly.on) return; if (e.code === 'KeyE') { board(); e.preventDefault(); e.stopImmediatePropagation(); } else if (e.code === 'Enter' && !(e.target as HTMLElement).closest('button')) { takeOff(); e.preventDefault(); } });
// ------------------------------------------------------------------ on foot: the ground, the stairs, the cabin, the flight deck and its seats (wasm/accra-flight aboard.rs)
/** `faces`: degrees, 0 aft, 180 to the nose */
function stand(x: number, aft: number, faces: number, pitch = 0, up = 2.32, fov = 68): void { void fov; home(); orbit.enabled = false; hud?.show(true); fly.stand(x, aft, up, THREE.MathUtils.degToRad(faces), THREE.MathUtils.degToRad(pitch)); fly.step(0, camera); told(); }
/** back on its stand, its door open */
function home(): void { if (!away && fly.still) return; away = false; fly.core.stand(HOME.east, HOME.north + Flight.middle()[0], Math.PI); fly.core.run(0); fly.thrust = 0; fly.door = true; plane.park(HOME); }
// ------------------------------------------------------------------ the views (x to the plane's left, up, aft)
type V3 = [number, number, number];
const VIEWS: Record<string, { from: V3; to: V3; fov: number }> = {
  'Both jets': { from: [8, 11, -48], to: [-34, 5, 18], fov: 62 }, 'Both, from above': { from: [-34, 105, 32], to: [-34, 0, 32.01], fov: 46 }, 'Between them': { from: [-20, 1.7, -14], to: [-34, 6, 30], fov: 70 }, 'The jumbo': { from: [-22, 5, -34], to: [-60, 7, 22], fov: 48 }, 'Its nose': { from: [-47, 4, -13], to: [-60, 6.5, 5], fov: 46 }, 'Its engines': { from: [-31, 2.2, 8], to: [-46, 3.6, 28], fov: 48 }, 'Its tail': { from: [-34, 7, 86], to: [-60, 9, 58], fov: 48 },
  'On the stand': { from: [17, 3.4, -9], to: [0, 2.9, 12], fov: 38 }, 'From the terminal': { from: [-16, 7.5, -13], to: [0, 2.6, 11], fov: 42 }, 'Its left side': { from: [44, 4.5, 18], to: [0, 3.4, 18], fov: 38 }, 'Its right side': { from: [-25, 4.5, 18], to: [0, 3.4, 18], fov: 64 }, 'From above': { from: [0.1, 58, 18], to: [0, 0, 18.01], fov: 38 },
  'The nose': { from: [5.4, 2.4, -3.4], to: [0, 2.9, 2.6], fov: 42 }, 'The stairs': { from: [6.2, 1.7, 1.6], to: [1.2, 2.2, 4.9], fov: 46 }, 'Windows, close': { from: [3.4, 3.1, 9.2], to: [1.3, 3.2, 10.6], fov: 44 }, 'The engine': { from: [6.4, 2.6, 20.6], to: [2.2, 3.5, 26.4], fov: 40 }, 'The engine, front': { from: [3.0, 3.2, 22.8], to: [2.3, 3.5, 25.7], fov: 38 }, 'The main wheels': { from: [5.2, 1.0, 16.4], to: [2.0, 0.9, 19.8], fov: 40 }, 'The nose wheel': { from: [1.9, 0.9, 0.3], to: [0, 0.8, 2.6], fov: 42 }, 'Under it': { from: [1.7, 0.6, 9.0], to: [0, 1.7, 17], fov: 55 }, 'The tail': { from: [13, 5, 45], to: [0, 4.3, 31], fov: 38 },
};
const SEAT = 'The captain’s seat', OUTSIDE = 'E: into the captain’s seat.  Enter: on the runway, ready to go';
const INSIDE: Record<string, [number, number, number, number, number?]> = { 'Up the stairs': [1.05, 4.786, -84, -2], 'The way in': [0.55, 4.95, 208, -4], 'Down the aisle': [0, 6.35, 0, -5], 'The middle': [0, 12.9, 8, -9], 'From the back': [0, 23.8, 180, -5], 'In a window seat': [0.86, 12.62, 212, -8, 1.94], 'The window beside it': [0.72, 12.62, 262, -6, 1.94], 'Over the row': [0.12, 12.4, 236, 26], 'The exit': [0.0, 17.35, 270, -10], 'The back': [0, 22.9, 0, -4], 'The galley': [0.28, 5.02, 150, -6], 'The flight deck': [0, 3.25, 180, -14] };
function look(from: V3, to: V3, fov: number): void { fly.on = fly.walking = false; hud?.tell(OUTSIDE); home(); orbit.enabled = true; camera.fov = fov; camera.position.set(from[0], from[1], -from[2]); orbit.target.set(to[0], to[1], -to[2]); camera.updateProjectionMatrix(); orbit.update(); told(); }
function view(n: string): void { const v = VIEWS[n], i = INSIDE[n]; if (v) look(v.from, v.to, v.fov); else if (n === SEAT) { stand(0.1, 3.2, 180); fly.sit(); } else if (i) stand(i[0], i[1], i[2], i[3], i[4] ?? 2.32); }

let version = 0, seen = 1, shown = true; const hear = new Set<() => void>(); const told = (): void => { version++; for (const f of hear) f(); };
function draw(dt: number): void {
  if (fly.on) { fly.step(dt, camera); hud?.update(dt); deck?.frame(dt); if (!fly.walking && fly.thrust > 0.05) away = true; if (fly.view !== seen || fly.walking !== onFoot || fly.door !== shown) { seen = fly.view; onFoot = fly.walking; shown = fly.door; told(); } } if (state.engines) { plane.turn(dt * 9); jumbo.turn(dt * 7); }
  field.begin(); const sky = field.sky, lighting = field.lighting; plane.lamps = jumbo.lamps = state.lamps ? 1 : 0;
  plane.update(camera, { sun: lighting?.sun ?? sky.sun, hemi: sky.hemi, night: night(), fill: field.fill });
  jumbo.update(camera, { sun: lighting?.sun ?? sky.sun, hemi: sky.hemi, night: night(), fill: field.fill });
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null); fillCopies(camera.position); renderer.info.reset();
  field.render(dt);
}
function size(): void { if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; } const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); field.size(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size);
function loop(t: number): void { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016); lastT = t; if (!fly.on) orbit.update(); draw(dt); }
/** ms a frame, a wait for the card at each sample's end: the median */
async function cost(o: { rounds?: number; frames?: number } = {}): Promise<{ ms: number; least: number }> {
  const { rounds = 9, frames: n = 24 } = o, gl = renderer.getContext(), one = new Uint8Array(4), out: number[] = [], sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); };
  for (let r = 0; r <= rounds; r++) { for (let i = 0; i < 6; i++) draw(0.016); sync(); const t = performance.now(); for (let i = 0; i < n; i++) draw(0.016); sync(); if (r) out.push((performance.now() - t) / n); await new Promise((d) => { setTimeout(d, 5); }); }
  out.sort((a, b) => a - b); return { ms: +out[out.length >> 1].toFixed(3), least: +out[0].toFixed(3) };
}
// ------------------------------------------------------------------ the panel
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => { hear.delete(f); }; }, () => version);
  const items: Items = [
    group('Fly', [buttons(button('From the runway (Enter)', () => { takeOff(); }), button('Coming in to land', () => { takeOff('approach'); }), button('Already in the air', () => { takeOff('air'); }), button('Back to the stand (Esc)', leave)),
      toggle('Help with the stick', !!(fly.help & HELP.STICK), (v) => { fly.help = v ? fly.help | HELP.STICK : fly.help & ~HELP.STICK; told(); }), toggle('Help with landing', !!(fly.help & HELP.LAND), (v) => { fly.help = v ? fly.help | HELP.LAND | HELP.PATH : fly.help & ~(HELP.LAND | HELP.PATH); told(); }), toggle('Flaps by themselves', !!(fly.help & HELP.FLAPS), (v) => { fly.help = v ? fly.help | HELP.FLAPS : fly.help & ~HELP.FLAPS; told(); }), toggle('Down arrow lifts the nose', fly.pulls, (v) => { fly.pulls = v; told(); }),
      slider('Wind across (knots)', state.wind, [-30, 30, 1], (v) => { state.wind = v; weather(); told(); }), slider('Rough air', state.rough, [0, 1, 0.05], (v) => { state.rough = v; weather(); told(); }), select('Seen from', String(fly.view), SEATS.map((n, i) => ({ value: String(i), label: n })), (v) => { fly.view = Number(v); told(); }),
      note('W and S: thrust, then brakes. Arrows: bank and climb. A and D: rudder, steering. G wheels, F flaps (Shift F back), B brakes or spoilers, C the camera (pilot, behind, cinematic), V every view, Z autopilot. On its stand S pushes back. In the seat: press and drag a lever, a knob or the yoke, click a key, the wheel turns what is under the pointer; drag elsewhere to look round.')]),
    group('Airline', [select('Painted as', state.airline, AIRLINES.map((a) => ({ value: a.id, label: a.name })), (v) => { state.airline = v; plane.paint(v); told(); }), select('The jumbo painted as', state.big, AIRLINES.map((a) => ({ value: a.id, label: a.name })), (v) => { state.big = v; jumbo.paint(v); told(); })]),
    group('Time and doors', [slider('Hour', state.hour, [0, 24, 0.1], (v) => { state.hour = v; setSun(); told(); }), toggle('Front door open', state.door, (v) => { fly.door = v; told(); }), toggle('Cabin lamps', state.lamps, (v) => { state.lamps = v; told(); }), toggle('The jumbo beside it', jumbo.group.visible, (v) => { jumbo.group.visible = v; told(); }), toggle('Fans turning', state.engines, (v) => { state.engines = v; told(); })]),
    group('Outside', [buttons(...Object.keys(VIEWS).map((n) => button(n, () => { view(n); })))]),
    group('Inside', [buttons(...[...Object.keys(INSIDE), SEAT].map((n) => button(n, () => { view(n); }))), note('Click the view to walk: W A S D, the mouse looks, Shift runs, Esc lets go. E takes a pilot’s seat, gets up again, opens and shuts the door. The stairs lead up from the ground.')]),
  ];
  return <aside className="clay pg-panel veh-float" aria-label="Plane"><div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><PlaneIcon size={14} /> Plane</span></div><div className="veh-float-body"><Panel body items={items} /></div></aside>;
}
async function main(): Promise<void> {
  say('Setting up…'); viewCull.setMargin(q.viewCull); await copiesReady;
  const kit = await PlaneKit.load(renderer, q.texAniso); plane = new Plane(kit, state.airline, q.plane, q.texAniso, { east: 0, north: 0, up: 0, faces: 180 });
  await field.light();
  const stand0 = new THREE.Group(); scene.add(stand0); jumbo = new Jumbo(await JumboKit.load(renderer, q.texAniso, kit), state.big, q.plane, q.texAniso, { east: -60, north: 0, up: 0, faces: 180 }); stand0.add(...plane.parts, ...jumbo.parts);
  fly = await Flying.make(plane); fly.way = RUNWAY.way; fly.core.runway(RUNWAY.east, RUNWAY.north, RUNWAY.way, RUNWAY.long, 0); fly.core.tower(60, 250, 38); weather(); hud = new FlyHud(document.body, canvas, fly, leave); deck = new FlightDeck(renderer, fly, kit.words, q.plane[1] > 2048 ? 1 : 0.75, q.texAniso); fly.else = { say: 'E: into the captain’s seat', go: board }; if (!fly.on) hud.tell(OUTSIDE);
  away = true; home(); size(); setSun(); view(params.get('view') ?? 'On the stand');
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  say(''); if (params.get('hold') !== '1') requestAnimationFrame(loop);
}
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e)); throw e; });
Object.assign(window, { __plane: { ready, get fly() { return fly; }, takeOff, leave, OUT, weather, get plane() { return plane; }, get jumbo() { return jumbo; }, get lighting() { return field.lighting; }, field, state, scene, camera, renderer, views: [...Object.keys(VIEWS), ...Object.keys(INSIDE)], view, look, stand, cost, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(0.016); }, sun: (h: number) => { state.hour = h; setSun(); }, door: (on: boolean) => { fly.door = on; }, paint: (id: string) => { plane.paint(id); },
  info: () => ({ preset: q.preset, ...plane.stats(), calls: renderer.info.render.calls, drawn: renderer.info.render.triangles, programs: renderer.info.programs?.length }) } });
