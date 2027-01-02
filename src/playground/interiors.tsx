// The vehicles' insides (playground/interiors.html, dev only; docs/research/car-interiors): one car at a time under the game's own sky and light, drawn by the
// game's own vehicle program, its inside made by the kit the game's packer will run (wasm/accra-cabin, src/npc/cabin.ts). Doors, boot and bonnet open as the game
// opens them. Kobina, 27 Dec 2026: a new system is proved in a playground before it is wired in.
//   ?q=<preset>&qset=...  as in the game   &car=<its name in vehicles.json>   &design=<id>  any design in it, to try   &was=1  the cabin as packed today   &light=1  the form other cars have
//   The emblem and the doors' inner paths are moved by hand here and saved for the vehicle (carTools.ts); an agent: await __in.tool('front', ''); __in.emblem.set({ across, up, size, disc }); await __in.emblem.save()
//   &raw=1  the body as it is packed, not mended   &ui=0  the view alone   &view=<name>  one of VIEWS   &hold=1  draws only when asked   &n=<cars>  as many of it side by side (for timing)
// window.__in: { ready, draw(n), look(from, to, fov), view(name), open({ doors: [0..1 x 4], boot, bonnet }), set(o), sun(az, el), night(on), shot(name), cost(o), info }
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
import { registerAccraIcons } from '../editor/icons';
import { SidePane } from './SidePane';
import { button, buttons, color, custom, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { levelBytes, pack, packPaint, started, type Pack } from '../editor/vehiclePreview';
import { carSlotsAre } from '../npc/carEdits';
import { carArrays, carKernel, HOW, type CarArrays, type CarKernel } from '../npc/carLevels';
import { levelGeometry, setPanels, setSteering, type LodRec } from '../npc/assets';
import { coversToRoof, mendBody, type Designated, type Mended } from '../npc/bodies';
import { Emblem, InnerPath } from './carTools';
import type { start as carEditor } from './carEditor';
import { Handles } from './handles';
import { boxOf, DESIGNS, hipOf, INSIDE, loadInside, makeInside, steeringOf, type BodyRec, type InsideMade, type InsideOf } from '../npc/cabin';
import { HOLD, seated, type Seat, type Seated } from '../npc/carSeat';
import type { Human, HumanKit } from '../human/spawn';
import type { Variant } from '../human/archetypes';
import { limitsAt } from '../human/rig/limits';
import { bayOf, cabinOf, type Insides } from '../npc/cabinShader';
import { PANEL_AT } from '../npc/layout';
import { vehicleMaterial, type LifeUniforms, STEER_MAX, STEER_TURN } from '../npc/materials';
import { lifeWarm, vehicleRole, type VehicleLook } from '../npc/vehicleLook';
import { makeWearTile, WEAR_TRY, wearTry } from '../npc/wear';
import { mirrored, type Mirrored } from './stripes';
import { setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import type { Lighting } from '../render/lighting';
import { mainCull } from '../render/mainCull';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { viewCull } from '../render/viewCull';
import { compileAheadFor } from '../render/warm';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', many = Math.max(1, Math.min(40, Number(params.get('n')) || 1));
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };
type V3 = [number, number, number];

// ------------------------------------------------------------------ the view, as the game sets it up
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.02, 90000), orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.99; orbit.zoomToCursor = true; orbit.minDistance = 0.05;
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
blank.needsUpdate = true;
const HALF = 512;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-HALF, HALF, 1 / (2 * HALF), 1 / (2 * HALF)) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) },
  uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
const sky = new Sky(renderer, scene, shared);
sky.fog.near = 9000; sky.fog.far = 40000;
let lighting: Lighting | null = null;
const floor = new THREE.Mesh(new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95 }));
floor.receiveShadow = true; scene.add(floor);

const state = { car: params.get('car') || Object.keys(INSIDE)[0], /** a design to try in place of the car's own */ design: params.get('design') ?? '', was: params.get('was') === '1', light: params.has('light') ? params.get('light') === '1' : !q.carInside[3],
  doors: [0, 0, 0, 0], boot: 0, bonnet: 0, steer: 0, who: (params.get('who') ?? '') as '' | 'm' | 'f', glass: true, night: false, sunAz: 215, sunEl: 48,
  /** its paint: a colour ('': the design's own) and a finish (0 as it came, 1 solid, 2 metallic, 3 pearl, 4 matt), what has been done to it, and what it mirrors */ paint: '', finish: 0, dirt: 0, mud: 0, age: 0, rust: 0, burnt: 0, mirror: '' as Mirrored,
  /** what a crash did: each wheel's state (front left, front right, rear left, rear right: 0 whole, 1 flat, 2 bent, 4 gone), and the lids torn off (1 the bonnet, 2 the boot) */ wheels: [0, 0, 0, 0], torn: 0 };
function sun(): void {
  const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl), d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl); else sky.setSunDirection(d);
  u.uSun.value.copy(d);
}
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); }

// ------------------------------------------------------------------ the car: its record in the vehicles' own texture, its body and its inside
const REC = 4, life = new THREE.DataTexture(new Float32Array(512 * 4), 512, 1, THREE.RGBAFormat, THREE.FloatType);
life.minFilter = life.magFilter = THREE.NearestFilter; life.generateMipmaps = false;
const u: LifeUniforms = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uLife: { value: life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 }, uWearAt: WEAR_TRY };
/** the inside the car on show has; one with no design yet has its packed cabin, and these numbers for the views */
function ownOf(name: string): InsideOf {
  if (INSIDE[name]) return state.design ? { ...INSIDE[name], design: state.design } : INSIDE[name];
  const x = p!.recs.find((c) => c?.name === name) as unknown as BodyRec & { len?: number }, b = x.cabin?.box ?? [0.9, -1.4, 0.3, -1, 1, 1.5, 0.7], hip = x.cabin?.seat ?? [b[0] - 0.95, b[4] - 0.4, -0.4];
  return { design: state.design, floor: hip[1] - 0.3, rows: [Math.max(b[1] + 0.3, hip[0] - 0.8)], boot: b[1], nose: (x.len ?? 4.3) / 2 - 0.25, seat: hip, ...(b[5] > 1.9 ? { van: 1 } : {}) };
}
/** every vehicle with doors or lids to open, those with a design first */
const every = (): string[] => { const a = p!.recs.filter((c) => c && (c as unknown as BodyRec).cabin && (c as unknown as BodyRec).panels).map((c) => c!.name); return [...Object.keys(INSIDE), ...a.filter((n) => !INSIDE[n])]; };
const PAINT: Record<string, [string, 'metallic' | 'solid']> = { H1: ['#5d6b74', 'metallic'], M1: ['#d9d9d4', 'solid'] };
/** the bodies with their panels as they are designated, triangle by triangle (tools/npc/designated.py); `&raw=1`: the game's pack as it is, not mended */
let bodies: Designated | null = null;
let p: Pack | null = null, kernel: CarKernel | null = null, insides: Insides | null = null, sheets = { bytes: 0, gpuBytes: 0 };
interface Car { slot: number; rec: BodyRec & { len?: number }; made: InsideMade | null; full: InsideMade | null; light: InsideMade | null; body: CarArrays; group: THREE.Group; boot: THREE.Mesh | null; bonnet: THREE.Mesh | null; lids: { boot: THREE.Mesh[]; bonnet: THREE.Mesh[] }; pane: THREE.Mesh | null; mended: Mended | null; tris: { body: number; cabin: number } }
let car: Car | null = null;
const cars = new Map<string, { full: InsideMade | null; light: InsideMade | null; body: CarArrays; mended: Mended | null }>(), raw = params.get('raw') === '1';
let mats: Record<'body' | 'cabin' | 'closed' | 'bay' | 'pane' | 'cast', THREE.Material> | null = null;

function materials(): void {
  const look = (pane: boolean): VehicleLook => ({ gloss: Math.max(1, q.lifeGloss), retro: q.retro > 0, wear: q.carWear, pane, glassR: { value: 1e4 }, data: p!.cabin });
  const panels = { table: p!.panels, check: false, inside: true }, tex = atlas();
  const inn = state.was ? null : insides;
  mats = {
    body: vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look(false), q.lifeLamps, panels, true, false, inn),
    closed: vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look(false), q.lifeLamps, panels, true, false, inn),
    // (the inside alone: none of the paint's finish. `&own=0`: by the body's program, for the clock)
    cabin: vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look(false), q.lifeLamps, panels, true, false, inn && (params.get('own') === '0' ? inn : cabinOf(inn))),
    // (what is under the bonnet: its own program, and only while it is open)
    bay: vehicleMaterial(u, shared, p!.half, false, false, tex, p!.wheels[0], look(false), q.lifeLamps, panels, true, false, inn && bayOf(inn)),
    pane: vehicleMaterial(u, shared, p!.half, false, false, null, null, look(true), 0, panels),
    cast: vehicleMaterial(u, shared, p!.half, false, true, null, p!.wheels[0], null, 0, panels),
  };
}
let atlasTex: THREE.Texture | null = null;
function atlas(): THREE.Texture | null {
  if (atlasTex || !p?.atlas) return atlasTex;
  const t = atlasTex = new THREE.Texture(p.atlas);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** a geometry over `g`'s vertices with some of `idx` */
function over(g: THREE.BufferGeometry, idx: Uint16Array | Uint32Array): THREE.InstancedBufferGeometry {
  const o = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') o.setAttribute(k, g.attributes[k]);
  o.setIndex(new THREE.BufferAttribute(idx, 1)); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
  started(o); o.instanceCount = many;
  return o;
}
// ------------------------------------------------------------------ the editor's vehicle window over the page: its parts, its panels, and where they are cut (carEditor.tsx)
/** when a car was last cut again (the file is read anew) */
let cutAt = 0, editor: ReturnType<typeof carEditor> | null = null, seeing = false;
const reread = (): Promise<void> => fetch(`${import.meta.env.BASE_URL}data/v1/npc/vehicles0d.json`, { cache: 'no-store' }).then(async (r) => { if (r.ok) bodies = await r.json() as Designated; });
async function editParts(): Promise<void> {
  await tool('', '');
  say('Opening the tools\u2026', 30);
  const e = await (editor ??= import('./carEditor').then((m) => m.start({
    q, canvas, camera,
    hold: (on) => { still = on; if (on || !seeing) return; seeing = false; void reread().then(show).then(told); },
    cut: (ids) => { cutAt = Date.now(); seeing = true; for (const k of [...cars.keys()]) if (ids.some((x) => k.startsWith(x))) cars.delete(k); },
  })));
  say('', 0.1); e.open(p!.recs.findIndex((r) => r?.name === state.car));
}
let busy: Promise<void> = Promise.resolve();
const show = (): Promise<void> => { busy = busy.then(make, make); return busy; };
/** its body made without its badge, which is drawn by itself while it is moved (carTools.ts Emblem) */
let bare: number[] | undefined, laid: THREE.Mesh | null = null;
async function make(): Promise<void> {
  const name = state.car, slot = p!.recs.findIndex((r) => r?.name === name), own0 = bodies?.[name], live = p!.recs[slot] as unknown as BodyRec & { len?: number; g?: LodRec }, rec = own0 ? { ...live, panels: own0.panels, g: own0 as LodRec } : live;
  if (slot < 0 || !rec.g) throw new Error(`${name}: not in the pack`);
  const kept = `${name}${state.design}${bare ? ', bare' : ''}`, mine = ownOf(name); let got = cars.get(kept);
  if (!got) {
    say(`Making the inside of the ${name}\u2026`, 30);
    const packed = await levelBytes(`${import.meta.env.BASE_URL}data/v1/npc/${own0 ? 'vehicles0d' : 'vehicles0g'}.bin${own0 && cutAt ? `?cut=${cutAt}` : ''}`, rec.g, 24, false), at = packed.at, had = { ...rec.g, v: rec.g.v - at, i: rec.g.i - at } as LodRec;
    const mended = raw ? null : await mendBody(rec as unknown as Parameters<typeof mendBody>[0], packed.buf, had, bare), { buf, L } = mended ?? { buf: packed.buf, L: had };
    // (the body in two: its windows a draw of their own, and its corners without the cabin it was packed with)
    const drawn = mended ? buf.slice(0) : buf; if (mended) coversToRoof(new Uint8Array(drawn, L.v, L.nv * 24));
    const body = carArrays(kernel!, drawn, [{ L, slot }], 24, HOW.split | HOW.pane | HOW.wide);
    const has = !!mine.design;
    got = { body, mended, full: has ? await makeInside(kernel!, rec, buf, L, slot, false, mine) : null, light: has ? await makeInside(kernel!, rec, buf, L, slot, true, mine) : null };
    cars.set(kept, got);
  }
  laid = null;
  if (car) { scene.remove(car.group); car.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
  setPanels(p!.panels, slot, rec.panels);
  if (rec.cabin) setSteering(p!.wheels[0], slot, steeringOf(rec, mine));
  const sheet = mine.design ? await loadInside(renderer, q, mine, slot, steeringOf(rec, mine)[6]) : null; insides = sheet?.insides ?? null; sheets = { bytes: sheet?.bytes ?? 0, gpuBytes: sheet?.gpuBytes ?? 0 };
  materials();
  const own = state.was ? null : state.light ? got.light : got.full, grp = new THREE.Group(), base = levelGeometry(got.body, 60).geom;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.receiveShadow = true; grp.add(o); return o; };   // core: one car on a page of its own, always in view
  const bodyIdx = own ? own.shell : got.body.idx;
  add(over(base, bodyIdx), mats!.body);
  add(over(base, got.body.idx), mats!.cast, 2);
  const lids: Car['lids'] = { boot: [], bonnet: [] };
  for (const k of ['boot', 'bonnet'] as const) { const i = got.mended?.[k]; if (i?.length) lids[k].push(add(over(base, i), mats!.body)); }
  let boot: THREE.Mesh | null = null, bonnet: THREE.Mesh | null = null, cabin = 0;
  if (own) {
    const g = levelGeometry(own.arrays, 60).geom, [a, b, c] = own.ends, idx = own.arrays.idx;
    add(over(g, idx.slice(0, a)), mats!.cabin); cabin = a / 3;
    if (b > a) boot = add(over(g, idx.slice(a, b)), mats!.cabin);
    if (c > b) bonnet = add(over(g, idx.slice(b, c)), mats!.bay);
  }
  const pane = got.body.glass ? add(over(base, got.body.glass), mats!.pane, 3) : null;
  scene.add(grp);
  car = { slot, rec, made: own, full: got.full, light: got.light, body: got.body, group: grp, boot, bonnet, lids, pane, mended: got.mended, tris: { body: bodyIdx.length / 3, cabin } };
  record();
  say('', 0.1); told(); void somebody().catch((e: unknown) => { console.error(e); say('Nobody came: Adam\'s kit did not load.'); });
}
/** the car's record: here, still, its nose along +X; its panels as they are open */
function record(): void {
  if (!car || !p) return;
  const d = life.image.data as Float32Array, yaw = Math.PI / 2, own = ownOf(state.car), [hex0, fin] = PAINT[own.design] ?? ['#8a9299', 'metallic'], hex = state.paint || hex0;
  wearTry.value[0].set(state.dirt, state.mud, state.age, state.rust); wearTry.value[1].set(state.burnt, state.finish, state.wheels.reduce((n, w, i) => n + w * 8 ** i, 0), state.wheels.reduce((n, w, i) => n + (w === 2 ? 23 : 0) * 32 ** i, 0));
  const off = (bit: number, at: number): number => (state.torn & bit ? 2 : at), open = state.doors.some((x) => x > 0) || state.boot > 0 || state.bonnet > 0 || state.torn > 0;
  for (let k = 0; k < many; k++) {
    const x = (k % 8) * 5.6 - (many > 1 ? 19.6 : 0), z = Math.floor(k / 8) * 2.6 - (many > 8 ? 5 : 0), o = k * 12 + (k * 3 >= PANEL_AT ? 1024 : 0);
    d.set([x, 0, z, yaw, x, 0, z, yaw, packPaint(hex, car.slot, fin), car.slot * 8 + (state.night ? 4 : 0) + (open ? 512 : 0), 2000 + 0.5 + Math.max(-0.6, Math.min(0.6, state.steer)) / 1.4, 0], o);
  }
  // (doors 0 to 3: front left, front right, rear left, rear right; the windows; bonnet; boot; both halves of each lid)
  d.set([...state.doors, 0, 0, 0, 0, off(1, state.bonnet), off(1, state.bonnet), off(2, state.boot), off(2, state.boot), 0, 0, 0, 0], PANEL_AT * 4);
  life.needsUpdate = true;
  if (car.boot) car.boot.visible = state.boot > 0 || (state.torn & 2) > 0;
  if (car.bonnet) car.bonnet.visible = state.bonnet > 0 || (state.torn & 1) > 0;
  for (const o of car.lids.boot) o.visible = state.boot > 0 && !(state.torn & 2);
  for (const o of car.lids.bonnet) o.visible = state.bonnet > 0 && !(state.torn & 1);
  if (car.pane) car.pane.visible = state.glass;
}
void REC;

// ------------------------------------------------------------------ what is moved by hand: the badge, and the doors' inner panels' paths (carTools.ts)
const handles = new Handles(canvas, camera, (on) => { orbit.enabled = !on; });
const host: ConstructorParameters<typeof Emblem>[0] = {
  name: () => state.car, slot: () => car!.slot, rec: () => car!.rec, own: () => ownOf(state.car), mended: () => car!.mended, made: () => car!.made, insides: () => insides, camera, orbit,
  remake: async (b) => { bare = b; cars.delete(b ? `${state.car}, bare` : state.car); await show(); },
  laid: (v) => {
    if (laid) { laid.geometry.dispose(); car!.group.remove(laid); laid = null; }
    if (!v?.length || !car) return;
    const n = v.length / 24, file = new Uint8Array(v.length + n * 4); file.set(v); file.set(new Uint8Array(Uint32Array.from({ length: n }, (_, k) => k).buffer), v.length);
    const a = carArrays(kernel!, file.buffer, [{ L: { v: 0, nv: n, i: v.length, ni: n, i32: true } as unknown as LodRec, slot: car.slot }], 24, HOW.wide);
    laid = new THREE.Mesh(over(levelGeometry(a, 60).geom, a.idx), mats!.body); laid.frustumCulled = false; laid.receiveShadow = true; car.group.add(laid);   // core: one car on a page of its own, always in view
  },
  look: (from, to, fov) => look([...from], [...to], fov), shut: () => { state.steer = 0; open({ doors: [0, 0, 0, 0], boot: 0, bonnet: 0 }); }, say, told: () => told(),
};
const emblem = new Emblem(host, handles), inner = new InnerPath(host, handles);
const tool = async (e: '' | 'front' | 'wheel', d: '' | 'inner' | 'inner2'): Promise<void> => { if (inner.door && inner.door !== d) await inner.open(''); if (emblem.where && emblem.where !== e) await emblem.open(''); if (e && emblem.where !== e) await emblem.open(e); if (d && inner.door !== d) await inner.open(d); told(); };
const kept = (f: Promise<void>): void => { void f.catch((x: unknown) => say(`Not saved: ${x instanceof Error ? x.message : String(x)}`, 12)); };

// ------------------------------------------------------------------ somebody at the wheel, from Adam's kit as it is
let kit: Promise<HumanKit> | null = null, driver: { h: Human; sex: string; sat: Seated | null } | null = null, relit = 0;
/** the sun as their hair reads it (as src/rail/flagmen.ts): never in the scene */
const sunFor = new THREE.DirectionalLight();
/** the driver's place in the car on show: its hip, its wheel as far as it is turned, its pedals */
function driversSeat(): Seat {
  const r = car!.rec, own = ownOf(state.car), [hx, hy, hz] = hipOf(r, own), wheel = steeringOf(r, own), van = own.van === 1, x = boxOf(r, own)[0] - (van ? 0.05 : 0.12) - 0.17;
  return { hip: [hx, hy, hz], floor: own.floor, lean: van ? 10 : 16, wheel, turn: -Math.max(-STEER_MAX, Math.min(STEER_MAX, state.steer * STEER_TURN)), pedals: { x, y: own.floor + 0.13, right: wheel[2] + (van ? 0.12 : 0.1), left: wheel[2] - (van ? 0.2 : 0.17) } };
}
async function somebody(): Promise<void> {
  if (driver && driver.sex !== state.who) { scene.remove(driver.h.object); driver.h.dispose(); driver = null; }
  if (!state.who || !car) return;
  if (!driver) {
    say('Somebody is getting in\u2026', 30);
    const [{ HumanKit: Kit }, { PRESET_OUTFITS, presetItems, wardrobeOf }] = await Promise.all([import('../human/spawn'), import('../human/wardrobe/look/library')]), sex = state.who;
    const k = await (kit ??= Kit.load({ pool: 1 })), arch = await fetch(new URL('archetypes.json', k.packUrl)).then((r) => r.json() as Promise<{ variants: Variant[] }>);
    const dna = structuredClone(arch.variants.find((v) => v.band === 'adult' && v.sex === sex)!.dna);
    if (sex === 'f') dna.hair = { ...dna.hair, slot: '', style: 'feed-in-cornrows' };
    dna.wardrobe = wardrobeOf(dna, { items: presetItems(PRESET_OUTFITS[sex === 'f' ? 0 : 1], k.library, { age: dna.body.age, sex: dna.body.sex }) });
    const h = await k.spawn(dna, { ladder: q.preset === 'low' ? 3 : q.preset === 'medium' ? 2 : 1, id: 'driver' });
    h.setFace({ idle: true }); h.object.rotation.y = Math.PI / 2; h.object.traverse((o) => { o.castShadow = true; });
    scene.add(h.object); driver = { h, sex, sat: null }; say('', 0.1);
  }
  sit();
}
function sit(): void {
  const h = driver?.h;
  if (!driver || !h?.info || !h.rig || !car) return;
  const s = driver.sat = seated({ rest: h.info.street, limits: limitsAt(h.dna.body.age, h.dna.body.sex), heel: h.heel }, driversSeat());
  h.rig.anim.stop(0, 0.01); h.rig.pose.set(s.pose);
  for (const side of ['L', 'R'] as const) h.rig.pose.setGrip(side, s.grip);
  h.object.position.set(...s.at); h.object.updateMatrixWorld(true);
}
const open = (o: { doors?: number[]; boot?: number; bonnet?: number }): void => { if (o.doors) state.doors = [0, 1, 2, 3].map((k) => o.doors![k] ?? 0); if (o.boot !== undefined) state.boot = o.boot; if (o.bonnet !== undefined) state.bonnet = o.bonnet; record(); told(); };

// ------------------------------------------------------------------ the views, from the car's own numbers (x ahead, y up, z to its right)
interface View { from: V3; to: V3; fov: number; doors?: number[]; boot?: number; bonnet?: number }
function views(): Record<string, View> {
  const r = (car?.rec ?? p!.recs[p!.recs.findIndex((x) => x?.name === state.car)]) as unknown as BodyRec & { len?: number }, own = ownOf(state.car), [x0, x1, , , belt, roof, half] = boxOf(r, own), [hx, hy, hz] = hipOf(r, own), eye = hy + 0.66, van = own.van === 1, L = r.len ?? 4.3, w = steeringOf(r, own);
  // (with no seats behind: as if from a jump seat)
  const rows = own.rows.length ? own.rows : [hx - (own.van ? 0.35 : 0.7)], last = rows[rows.length - 1], nose = own.nose, under = (y: number): number => Math.min(y, roof - 0.13);
  return {
    'Outside': { from: [L * 0.85, 1.75, -L * 0.8], to: [0, 0.75, 0], fov: 40 }, 'Side, doors open': { from: [hx + 0.2, 1.5, -L * 0.95], to: [hx - 0.1, 0.85, 0], fov: 42, doors: [1, 1, 1, 1], },
    'Driver\u2019s door open': { from: [hx - 0.95, belt + 0.5, -half - 1.45], to: [hx + 0.3, belt - 0.3, -0.15], fov: 58, doors: [1, 0, 0, 0] }, 'The door\u2019s inside': { from: [hx - 0.7, belt + 0.15, -half - 0.75], to: [hx + 0.75, belt - 0.25, -half - 0.45], fov: 60, doors: [1, 0, 0, 0] },
    'Passenger\u2019s door open': { from: [hx - 0.95, belt + 0.5, half + 1.45], to: [hx + 0.3, belt - 0.3, 0.15], fov: 58, doors: [0, 1, 0, 0] },
    'Driver\u2019s eye': { from: [hx + 0.02, under(eye), hz], to: [hx + 1, eye - 0.32, hz * 0.55], fov: 72 }, 'Passenger\u2019s eye': { from: [hx + 0.02, under(eye), -hz], to: [hx + 1, eye - 0.36, hz * 0.45], fov: 72 },
    'The dash': { from: [hx + 0.05, belt + 0.28, 0], to: [x0, belt - 0.12, 0], fov: 66 }, 'The wheel': { from: [w[0] - 0.4, w[1] + 0.24, w[2] + 0.14], to: [w[0], w[1] - 0.02, w[2]], fov: 50 },
    'From the back seat': { from: [rows[0] - 0.05, under(eye + (van ? 0.02 : -0.02)), 0.1], to: [x0, belt - 0.05, 0], fov: 74 }, 'The front seats': { from: [w[0] + 0.02, under(belt + 0.26), 0], to: [hx - 0.4, belt - 0.2, 0], fov: 74 },
    'The back seat': { from: [hx - 0.15, under(belt + 0.3), 0], to: [last + 0.1, belt - 0.35, 0], fov: 74 }, 'The driver\u2019s card, shut': { from: [hx + 0.1, belt + 0.12, 0.15], to: [hx + 0.35, belt - 0.25, -half], fov: 66 },
    'Up at the roof': { from: [hx - 0.25, belt - 0.1, 0.1], to: [hx + 0.15, roof, -0.05], fov: 84 }, 'The floor': { from: [hx + 0.1, roof - 0.1, 0.05], to: [hx + 0.35, own.floor, -0.05], fov: 74 },
    'Boot open': { from: van ? [-L / 2 - 3.0, belt - 0.1, -1.0] : [-L / 2 - 1.6, belt + 0.75, -0.5], to: [last - (van ? 0.6 : 0.4), belt - 0.35, 0], fov: 52, boot: 1 }, 'Into the boot': { from: [-L / 2 - 0.35, belt + 0.5, 0.2], to: [last, own.floor + 0.2, 0], fov: 62, boot: 1 },
    'Bonnet open': { from: [L / 2 + 1.0, belt + 0.95, -0.8], to: [nose - 0.45, belt - 0.2, 0], fov: 48, bonnet: 1 }, 'The engine from over it': { from: [nose + 0.25, belt + 0.95, 0], to: [nose - 0.42, belt - 0.2, 0], fov: 58, bonnet: 1 },
    'Through the window': { from: [hx + 0.35, belt + 0.45, -half - 1.1], to: [hx, belt - 0.05, 0.2], fov: 50 }, 'Through the windscreen': { from: [L / 2 + 0.5, roof + 0.25, -0.5], to: [hx, belt, 0], fov: 38 },
    ...(van ? { 'Sliding door open': { from: [-0.1, belt + 0.25, half + 2.1], to: [0.1, belt - 0.4, 0], fov: 55, doors: [0, 0, 0, 1] } as View, 'Down the aisle': { from: [last + 0.35, roof - 0.2, 0.3], to: [x0, belt - 0.15, 0.1], fov: 72 } as View, 'From the front, back': { from: [hx + 0.2, roof - 0.15, 0], to: [last, belt - 0.3, 0], fov: 74 } as View } : { 'Over the back seat': { from: [last + 0.45, under(eye + 0.02), 0.15], to: [x1, belt - 0.15, 0], fov: 74 } as View }),
  };
}
const look = (from: V3, to: V3, fov = 50): void => { camera.position.set(...from); orbit.target.set(...to); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(orbit.target); };
function view(n: string): void { const v = views()[n]; if (!v) return; open({ doors: v.doors ?? [0, 0, 0, 0], boot: v.boot ?? 0, bonnet: v.bonnet ?? 0 }); look(v.from, v.to, v.fov); }

// ------------------------------------------------------------------ the frame
let lastT = 0, still = params.get('hold') === '1';
function draw(dt: number): void {
  u.uLifeTime.value += dt;
  camera.updateMatrixWorld();
  sky.follow(camera);
  handles.update();
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null);
  if (driver) { driver.h.update(dt); if (relit++ % 30 === 0 && lighting) { sunFor.position.copy(lighting.sun.position).normalize(); sunFor.color.copy(lighting.sun.color); sunFor.intensity = lighting.sun.intensity; driver.h.light([sunFor]); } driver.h.beforeRender(camera); }
  if (lighting) { lighting.update(camera.position.y); lighting.render(dt); } else { mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); }
  driver?.h.afterRender();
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
  if (still) return;
  orbit.update(); draw(dt);
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = ''; }
}
async function shot(name: string): Promise<string> { draw(0.016); draw(0.016); const r = await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.92) }); return r.ok ? name : `HTTP ${r.status}`; }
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

// ------------------------------------------------------------------ the panel
let version = 0;
const hear = new Set<() => void>();
const told = (): void => { version++; for (const f of hear) f(); };
const go = (k: string, v: string | null): void => { const s = new URLSearchParams(location.search); if (v === null) s.delete(k); else s.set(k, v); location.search = s.toString(); };
const num = (x: number): string => x.toLocaleString('en-GB');
const COLOURS: [string, string][] = [['Its own', ''], ['White', '#e8e8e4'], ['Silver', '#b4b6b8'], ['Graphite', '#5d6166'], ['Black', '#1c1c1f'], ['Red', '#b52d24'], ['Blue', '#244a94'], ['Green', '#25543c'], ['Gold', '#b39b62']];
function items(): Items {
  if (!car) return [note('Making it\u2026', { inline: true })];
  const own = ownOf(state.car), d = DESIGNS[own.design], van = own.van === 1, made = car.made, door = (k: number, l: string) => slider(l, Math.round(state.doors[k] * 100), [0, 100, 1], (x) => { state.doors[k] = x / 100; record(); told(); }, { suffix: ' %' });
  const has = (k: number): boolean => !!car!.rec.panels?.[k]?.some((x) => x);
  return [
    group('Car', [
      select('Which', state.car, every().map((n) => ({ value: n, label: `${p!.list.find((l) => l.name === n)?.title ?? n}` })), (x) => { const e = emblem.where; void tool('', '').then(() => { state.car = x; return show(); }).then(() => (e && (e === 'front' || INSIDE[x]) ? tool(e, '') : view('Driver\u2019s door open'))); }),
      select('Its design', state.design, [{ value: '', label: INSIDE[state.car] ? `${DESIGNS[INSIDE[state.car].design].name}, its own` : 'None yet' }, ...Object.values(DESIGNS).filter((x) => x.id !== INSIDE[state.car]?.design).map((x) => ({ value: x.id, label: `${x.name}, to try` }))], (x) => { state.design = x; void show(); }),
      ...(d ? [select('Its inside', state.was ? 'was' : state.light ? 'light' : 'full', [{ value: 'full', label: 'New, the car you are in' }, { value: 'light', label: 'New, every other car' }, { value: 'was', label: 'As the game has it today' }], (x) => { state.was = x === 'was'; state.light = x === 'light'; void show(); })] : []),
    ]),
    ...(raw ? [] : [group('Parts, doors and cuts', [
      note('What is a door, the bonnet, the boot, a bumper, glass or paint, triangle by triangle, and the tools that cut and join them.', { inline: true }),
      buttons(button('Open the tools', () => void editParts().catch((e: unknown) => { editor = null; console.error(e); say(`The tools did not open: ${e instanceof Error ? e.message : String(e)}`, 12); }))),
    ])]),
    group('Emblem', [
      select('Move it', emblem.where, [{ value: '', label: 'No' }, { value: 'front', label: 'On the front' }, ...(d && !state.was && q.carInside[1] ? [{ value: 'wheel', label: 'On the steering wheel' }] : [])], (x) => void tool(x as typeof emblem.where, '')),
      ...(emblem.where ? emblemItems() : [note('Choose where, then drag it on the car itself.', { inline: true })]),
    ]),
    ...(inner.doors.length && !state.was ? [group('Door\u2019s inner panel', [
      select('Edit its path', inner.door, [{ value: '', label: 'No' }, ...inner.doors.map((x) => ({ value: x.id, label: x.id === 'inner' ? 'Front doors' : van ? 'Sliding door' : 'Rear doors' }))], (x) => void tool('', x as typeof inner.door)),
      ...(inner.door ? [
        note('Drag a corner. Click the line for a new one; Delete takes the picked ones away. Ctrl or \u2318 picks more, Shift all between. Both sides follow.', { inline: true }),
        row('Corners', `${inner.count}${inner.chosen ? `, ${inner.chosen} picked` : ''}`),
        buttons(button('Straight on', () => inner.straight()), button('Undo', () => inner.undo()), button('As the kit draws it', () => void inner.reset())),
        buttons(button(inner.dirty ? 'Save' : 'Saved', () => kept(inner.save()), { active: inner.dirty })),
      ] : []),
    ])] : []),
    group('Open', [
      ...(has(0) ? [door(0, 'Driver\u2019s door')] : []), ...(has(1) ? [door(1, 'Passenger\u2019s door')] : []), ...(has(2) ? [door(2, van ? 'Sliding door, left' : 'Rear left')] : []), ...(has(3) ? [door(3, van ? 'Sliding door' : 'Rear right')] : []),
      slider(van ? 'Back doors' : 'Boot', Math.round(state.boot * 100), [0, 100, 1], (x) => { state.boot = x / 100; record(); told(); }, { suffix: ' %' }), slider('Bonnet', Math.round(state.bonnet * 100), [0, 100, 1], (x) => { state.bonnet = x / 100; record(); told(); }, { suffix: ' %' }),
      slider('Steering', Math.round(THREE.MathUtils.radToDeg(state.steer)), [-34, 34, 1], (x) => { state.steer = THREE.MathUtils.degToRad(x); record(); sit(); told(); }, { suffix: '\u00b0' }), toggle('Windows', state.glass, (x) => { state.glass = x; record(); told(); }),
      select('At the wheel', state.who, [{ value: '', label: 'Nobody' }, { value: 'm', label: 'A man' }, { value: 'f', label: 'A woman' }], (x) => { state.who = x as typeof state.who; told(); void somebody(); }),
    ]),
    ...(q.carWear ? [group('Paint and wear', [
      custom('colour', () => <div className="li-views">{COLOURS.map(([n, h]) => <button key={n} type="button" className={`btn${state.paint === h ? ' active' : ''}`} onClick={() => { state.paint = h; record(); told(); }}>{n}</button>)}</div>),
      color('Any other', state.paint || PAINT[own.design]?.[0] || '#8a9299', (x) => { state.paint = x; record(); told(); }),
      select('Finish', String(state.finish), ['As it came', 'Solid', 'Metallic', 'Pearl', 'Matt'].map((label, k) => ({ value: String(k), label })), (x) => { state.finish = +x; record(); told(); }),
      ...([['dirt', 'Dust'], ['mud', 'Mud'], ['age', 'Age'], ['rust', 'Rust'], ['burnt', 'Burnt']] as const).map(([k, l]) => slider(l, Math.round(state[k] * 100), [0, 100, 1], (x) => { state[k] = x / 100; record(); told(); }, { suffix: ' %' })),
      ...(['Front left wheel', 'Front right wheel', 'Rear left wheel', 'Rear right wheel'] as const).map((l, i) => select(l, String(state.wheels[i]), [{ value: '0', label: 'Whole' }, { value: '1', label: 'Flat' }, { value: '2', label: 'Bent' }, { value: '4', label: 'Came off' }], (x) => { state.wheels[i] = +x; record(); told(); })),
      select('Torn off', String(state.torn), ['Nothing', 'The bonnet', 'The boot', 'Both'].map((label, k) => ({ value: String(k), label })), (x) => { state.torn = +x; record(); told(); }),
      buttons(button('Clean and new', () => { Object.assign(state, { dirt: 0, mud: 0, age: 0, rust: 0, burnt: 0, wheels: [0, 0, 0, 0], torn: 0 }); record(); told(); })),
      select('What it mirrors', state.mirror, [{ value: '', label: 'What is round it' }, { value: 'stripes', label: 'Stripes, to see how even it is' }, { value: 'dark', label: 'Nothing, the paint alone' }], (x) => { state.mirror = x as Mirrored; mirrored(state.mirror); told(); }),
    ])] : []),
    group('Look from', [custom('views', () => <div className="li-views">{Object.keys(views()).map((n) => <button key={n} type="button" className="btn" onClick={() => view(n)}>{n}</button>)}</div>)]),
    group('Light', [slider('Sun, compass', state.sunAz, [0, 360, 1], (x) => { state.sunAz = x; sun(); told(); }, { suffix: '\u00b0' }), slider('Sun, height', state.sunEl, [4, 88, 1], (x) => { state.sunEl = x; sun(); told(); }, { suffix: '\u00b0' }), toggle('Night', state.night, (x) => { night(x); record(); told(); })]),
    group('What it costs', [
      row('Always drawn', `${num(car.tris.cabin || 0)} triangles`), ...(made ? [row('With the boot open', `+${num((made.ends[1] - made.ends[0]) / 3)}`), row('With the bonnet open', `+${num((made.ends[2] - made.ends[1]) / 3)}`)] : []),
      row('The body round it', num(car.tris.body)), ...(car.mended ? [row('The lids\u2019 backs, open', `+${num(car.mended.boot.length / 3)}, +${num(car.mended.bonnet.length / 3)}`)] : []), row('Its pictures', state.was ? 'none' : `${(sheets.gpuBytes / 1048576).toFixed(1)} MB for all designs`),
    ]),
    group('Quality', [select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (x) => go('q', x))]),
  ];
}
function emblemItems(): Items {
  const g = emblem.at, front = emblem.where === 'front', home = emblem.home(), across = front ? -g[3] : g[0], up = front ? g[0] - home[0] : g[1], disc = front && g[2] > 0, size = front ? (disc ? g[2] : g[1]) : g[2], m = (x: number): number => Math.round(x * 1000);
  return [
    note('Drag it, or the dot at its side for its size. It takes to the middle when near (hold Alt: it does not). Arrow keys: 1 mm, with Shift 10.', { inline: true }),
    slider('Across', m(across), front ? [-600, 600, 1] : [-60, 60, 1], (x) => emblem.set({ across: x / 1000 }), { suffix: ' mm' }),
    slider('Up', m(up), front ? [-400, 400, 1] : [-60, 60, 1], (x) => emblem.set({ up: x / 1000 + (front ? home[0] : 0) }), { suffix: ' mm' }),
    slider(disc ? 'Disc, half across' : 'How tall', m(size), front ? (disc ? [40, 300, 1] : [30, 400, 1]) : [20, 90, 1], (x) => emblem.set({ size: x / 1000 }), { suffix: ' mm' }),
    ...(front ? [toggle('On a black disc', disc, (x) => emblem.set({ disc: x }))] : []),
    buttons(button('Centre it', () => emblem.centre()), button('Straight on', () => emblem.straight()), button('Undo', () => emblem.undo()), button('As it was made', () => emblem.reset())),
    buttons(button(emblem.dirty ? 'Save' : 'Saved', () => kept(emblem.save()), { active: emblem.dirty })),
  ];
}
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <SidePane title="Car interiors" icon="streetlife" items={items()} />;
}

async function main(): Promise<void> {
  say('Setting up\u2026', 60);
  viewCull.setMargin(q.viewCull);
  if (q.light) {
    lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q });
    lighting.setGround(() => 0);
    if (lighting.post.ao && params.get('reach') !== '0') (await import('../render/lighting/closeReach')).closeReach(lighting.post.ao);   // (&reach=0: the game's own, as it is today)
    compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer);
  }
  size(); night(false);
  [p, kernel] = await Promise.all([pack(`${import.meta.env.BASE_URL}data/v1/npc/`), carKernel()]);
  carSlotsAre(p.recs.map((r) => r?.name ?? null));
  if (!raw) bodies = await fetch(`${import.meta.env.BASE_URL}data/v1/npc/vehicles0d.json`).then((r) => (r.ok ? r.json() as Promise<Designated> : null)).catch(() => null);
  (vehicleRole.value as Float32Array).set(p.role); lifeWarm.value = 0;
  if (q.carWear > 1) void makeWearTile();
  await show();
  registerAccraIcons();
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  view(params.get('view') && views()[params.get('view')!] ? params.get('view')! : 'Driver\u2019s door open');
  requestAnimationFrame(loop);
}
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); throw e; });
Object.assign(window, { __in: { ready, emblem, inner, tool, editParts, get editor() { return editor; }, camera, renderer, scene, state, views, view, look, open, record, shot, cost, night: (on: boolean) => { night(on); record(); }, sun: (az: number, el: number) => { state.sunAz = az; state.sunEl = el; sun(); },
  set: async (o: Partial<typeof state>) => { Object.assign(state, o); if ('car' in o || 'was' in o || 'light' in o || 'design' in o) await show(); else { record(); told(); } if ('who' in o) await somebody(); sit(); }, somebody, sit, HOLD, seat: driversSeat, get driver() { return driver; }, hold: (x: boolean) => { still = x; }, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(0.016); },
  get car() { return car; },
  get info() { return { preset: q.preset, car: state.car, was: state.was, light: state.light, tris: car?.tris, tally: car?.made?.tally, ms: car?.made?.ms, sheets, programs: renderer.info.programs?.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, glError: renderer.getContext().getError() }; } } });
