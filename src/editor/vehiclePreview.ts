// The vehicles' viewer's pictures (src/editor/ui/VehiclesLibrary.tsx, the Assets panel's Vehicles): every model the
// traffic draws (the eight built here and Kobina's converted cars, tools/npc/carpack.py), at each of its levels of detail
// as the game packs them (public/data/v1/npc/vehicles*: the same geometry by src/npc/assets.ts's own builders), drawn by
// the game's own vehicle programs (src/npc/materials.ts vehicleMaterial, with the finish of src/npc/vehicleLook.ts),
// which read a vehicle from the simulation's snapshot: here a texture of one record, written by the stage (its turn, its
// paint, a taxi, brakes, night, the steering). The city's probe and the night's light map belong to the game's renderer,
// so the programs get this stage's own in their place: a studio's environment and no street lamps. Lit plainly and drawn
// with a WebGL renderer of its own, which lives only while the viewer is on screen. Editor only: the game never loads it.
//
// What is fetched: vehicles.json, the middle and far levels' file (1 MB) and the atlas when the viewer opens; a built
// model's near level from its file (1.3 MB, all eight); a converted car's near level alone, by an HTTP range out of the
// converted cars' near file (87 MB in all), when it is first looked at (for a car already edited, the packer's copy of
// it as it came, vehicles0e.bin, which the edits are done to here). A few near levels are kept; the oldest goes.
//
// The edit tools (Kobina, 21 Oct 2026: "can we add tools to manually edit the car like we do for the people?", and "add
// tools for selecting the parts, like wheels panels etc. with transform tools ... view the mesh and change the part a
// triangle belong to and also edit the triangles"), on a converted car's near level, by its triangles' ids
// (src/editor/carMesh.ts): the edits done at once (its operations, its parts, its plates); the parts in false colours and
// the mesh's edges; what is under the pointer, a brush or a marquee by drawing the vertices' numbers into a small target
// and testing the ray through each pixel against that vertex's triangles; a piece (what is joined to a triangle), a part,
// a wheel; the editor's own gizmo (src/editor/gizmo.ts) on a selection or a plate, a move shown as it is dragged.
import * as THREE from 'three';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODELS, N_MODEL, N_ROLE, PANEL_AT } from '../npc/layout';
import { loadPeople, newPanels, newWheels, setPanels, setSteering, setWheels, levelGeometry, type LodRec, type VehiclesJson, type VehicleWheels, type WheelJson } from '../npc/assets';
import { HOW, carArrays, carKernel, splitCorners, type CarKernel } from '../npc/carLevels';
import { peopleMaterial, vehicleMaterial, type LifeUniforms } from '../npc/materials';
import { DRIVERS, driverData, driverGeometry, driverMaterial, poseDriver, type DriverData, type DriverJson } from '../npc/driver';
import { cabinData, setLampExtents, setVehicleMats, type CabinData, type VehicleLook } from '../npc/vehicleLook';
import { lampExtents } from '../npc/reflectors';
import { carSlotsAre } from '../npc/carEdits';
import type { SharedUniforms } from '../render/materials';
import { OP, applyOps, plateMesh, withMaterials, withParts, withWheels, type CarMesh, type GeoOp, type MeshArrays, type Plate } from './carMesh';
import { encode, type MaterialSpec } from '../render/surfaceMaterial';
import { makeGizmo } from './gizmo';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { buildTopo, cornersAt, hidden, vpos, type Topo } from './carTopo';
import { GripsOverlay, HingeOverlay, OutlineOverlay, PANEL_KINDS, fitRim, hingeOf, hingeWhole, hingesOpen, openedMesh, panelGuess, panelHinges, panelOf, panelsMaterial, withPanels, type Grips, type Hinges, type Outlines } from './carPanels';

type ModelRec = VehiclesJson['models'][number] & { base?: LodRec & { e?: number } };

/** a model of the traffic as the viewer lists it: its slot (the game's: the roles' own, then the converted cars) */
export interface VehicleInfo {
  slot: number; name: string; title: string;
  /** the role it plays (layout.ts MODELS), and its number there */
  role: string; roleIndex: number;
  /** one of the eight built here (it has a far level of its own; a converted car's far level is its role's) */
  built: boolean;
  len: number; wid: number; hgt: number;
  /** how common among its role's models (built: 1, and none where converted cars fill the role: Quality.lifeCars 2) */
  weight: number;
  /** near, middle, far: triangles, vertices, bytes; null where it has none of its own */
  levels: ({ tris: number; verts: number; bytes: number } | null)[];
  /** its wheels were found (they turn and steer) */
  wheels: boolean;
  /** the near level's wheels as packed (null: none found) */
  wheelRec: WheelRec | null;
  /** packed as left out of the game (src/npc/carEdits.ts `<id>:o`) */
  off: boolean;
  /** a police vehicle's paint (sRGB 0-255; null: not one): what its paint and police paint are, always */
  livery: number[] | null;
}

/** a car's wheels: the axles' x (front first), the radius, the front wheels' centre from the middle, whether they steer;
 *  `moves` each wheel's move (front left, front right, rear left, rear right: x, y, z; src/npc/carEdits.ts `<id>:v`) */
export interface WheelRec { axles: number[]; r: number; track: number; steer: number; moves?: readonly number[] | null }

/** the wheels' centres once moved (front left, front right, rear left, rear right; the left at -z), or null where none is
 *  (tools/npc/carpack.py wheel_moves the same) */
export function movedCentres(k: WheelJson | WheelRec | null | undefined, moves: readonly number[] | null | undefined): number[][] | null {
  if (!k || !moves || moves.length < 12 || moves.every((x) => x === 0)) return null;
  return [0, 1, 2, 3].map((i) => [(k.axles[i >> 1] ?? 0) + moves[i * 3], k.r + moves[i * 3 + 1], (i & 1 ? 1 : -1) * k.track + moves[i * 3 + 2]]);
}

/** the parts a triangle can be (tools/npc/carpack.py), in the order the editor offers them, and the colour the parts
 *  view shows each in */
export const PARTS: readonly { id: number; name: string; hint: string; colour: string }[] = [
  { id: 1, name: 'Paint', hint: 'The body\'s colour, each vehicle\'s own (below the belt line at the corners, a taxi\'s yellow wings)', colour: '#4f8ef7' },
  { id: 3, name: 'Glass', hint: 'Windows: dark, see-through near on High and Ultra, the cabin found behind them', colour: '#36d6e7' },
  { id: 2, name: 'Chrome', hint: 'Bright metal: rims, badges, trim', colour: '#c9cdd4' },
  { id: 5, name: 'Rubber', hint: 'Tyres and seals: black', colour: '#2b2b2b' },
  { id: 6, name: 'Plastic', hint: 'Dark trim: bumpers, grilles, sills, as the model colours them', colour: '#6a6a6a' },
  { id: 0, name: 'Own colour', hint: 'As the model colours it (its texture\'s), not the paint', colour: '#b39b82' },
  { id: 7, name: 'Head lamp', hint: 'Lit at night', colour: '#fff0a0' },
  { id: 8, name: 'Tail lamp', hint: 'Lit when braking and at night', colour: '#e83c3c' },
  { id: 4, name: 'Turn signal', hint: 'Amber, blinking on the side the vehicle turns to; a glassy lens when off', colour: '#ff9b1f' },
  { id: 13, name: 'Fog lamp', hint: 'Lit at night on about a third of the vehicles: white ahead, red behind; a glassy lens when off', colour: '#c8e6ff' },
  { id: 9, name: 'Mirror glass', hint: 'The door mirrors\' glass: a mirror', colour: '#d04ad6' },
  { id: 10, name: 'Cabin trim', hint: 'Inside the cabin: lit only through the glass', colour: '#8f5d3b' },
  { id: 23, name: 'Number plate', hint: 'The atlas\'s plate on these triangles (better: the plates the Plates section places)', colour: '#3cc064' },
  { id: 24, name: 'Taxi wing', hint: 'Paint, yellow on a taxi', colour: '#f2c418' },
  { id: 25, name: 'Police paint', hint: 'Paint in the vehicle\'s own colour, always: a police vehicle\'s dark blue, a police motorbike\'s white', colour: '#1f3c94' },
  { id: 20, name: 'Light bar lens', hint: 'A police light bar\'s red or blue lens: flashing on a third of them', colour: '#ff3ad0' },
  { id: 21, name: 'Stencilled number', hint: 'Numbers painted on the body through a stencil (an army truck\'s, a police armoured car\'s): the atlas\'s mask over the body\'s colour', colour: '#e8e8e0' },
];
/** the parts explorer's kinds (View's Parts: `explore.only`), a bit each */
export const PART_CLASSES = [
  { id: 'doors', label: 'Doors', bit: 1 }, { id: 'bonnet', label: 'Bonnet', bit: 2 }, { id: 'boot', label: 'Boot', bit: 4 }, { id: 'bumpers', label: 'Bumpers', bit: 8 },
  { id: 'body', label: 'Body', bit: 16 }, { id: 'glass', label: 'Glass', bit: 32 }, { id: 'wheels', label: 'Wheels', bit: 64 }, { id: 'lamps', label: 'Lamps', bit: 128 },
  { id: 'cabin', label: 'Cabin', bit: 256 },
] as const;
/** a vertex's kinds from its part byte and its occlusion (whose lowest bit is a panel id's third: tools/npc/carpack.py
 *  PANEL_IDS): a wheel; a door's, the bonnet's, the boot's, a bumper's; and glass, a lamp, the cabin; else the body */
function classBits(pm: number, ao: number): number {
  if (pm & 128) return 64;
  const part = pm & 31, c = (pm >> 5) & 3, pan = c ? c + 4 * (ao & 1) : 0;
  let b = pan === 1 || pan === 2 ? 1 : pan === 3 ? 2 : pan === 5 ? 4 : pan >= 6 ? 8 : 0;
  if (part === 3) b |= 32;
  else if (part === 4 || part === 7 || part === 8 || part === 13 || part === 20) b |= 128;
  else if (part === 10) b |= 256;
  else if (!b) b = 16;
  return b;
}

export const partName = (id: number): string => PARTS.find((p) => p.id === id)?.name ?? `Part ${id}`;

/** a car's edited parts (carEdits.ts `<id>:p`: its source's triangles, then runs of part, first id, count) as a part per
 *  id (`nIds`: the source's and those its edits made), 255 where it is as packed; null: none, or made on another count */
export function partsFrom(runs: readonly number[] | undefined, nSrc: number, nIds = nSrc): Uint8Array | null {
  if (!runs || runs.length < 4 || runs[0] !== nSrc) return null;
  const n = Math.max(nSrc, nIds), out = new Uint8Array(n).fill(255);
  for (let k = 1; k + 2 < runs.length; k += 3) out.fill(runs[k], Math.max(0, runs[k + 1]), Math.min(n, runs[k + 1] + runs[k + 2]));
  return out;
}

/** and back (`nSrc` first): [] where nothing is edited */
export function partsRuns(parts: Uint8Array, nSrc: number): number[] {
  const out = [nSrc];
  for (let t = 0; t < parts.length;) {
    const p = parts[t];
    let e = t + 1;
    while (e < parts.length && parts[e] === p) e++;
    if (p !== 255) out.push(p, t, e - t);
    t = e;
  }
  return out.length > 1 ? out : [];
}

export const LEVELS = ['Near (LOD 0)', 'Middle (LOD 1)', 'Far (LOD 2)'];

/** where each level is drawn (wasm/accra-sim/src/out.rs: the ranges by Quality.lifeDetail) */
export const LEVEL_WHERE = [
  'High: within 42 m, Ultra: within 65 m (parked cars within 30 m). Medium and Low have no near level.',
  'High: 42 to 170 m, Ultra: 65 to 260 m, Medium: within 110 m. Low has none.',
  'Beyond the middle level on every preset; all there is on Low. A converted car\'s far level is its role\'s built model: one draw for every far vehicle.',
];

export interface Pack {
  json: VehiclesJson & { near_e?: string; atlas?: { white: number[]; tile: number[] } };
  /** per slot: its record (undefined: an empty slot) */
  recs: (ModelRec | undefined)[];
  list: VehicleInfo[];
  /** the middle and far levels (vehicles.bin) */
  mid: ArrayBuffer;
  /** the atlas's picture (null: none) */
  atlas: ImageBitmap | null;
  /** what the programs need per slot, as the game fills it (assets.ts loadVehicles) */
  role: Float32Array; half: Float32Array; wheels: VehicleWheels[]; cabin: CabinData;
  /** the converted cars' doors', lids' and bumpers' hinges (assets.ts setPanels) */
  panels: THREE.DataTexture;
  /** the hash of the edits it was packed with (src/editor/carPack.ts; undefined: packed from the command line) */
  edits?: string;
}
let packs: { root: string; p: Promise<Pack> } | null = null;

/** vehicles.json, the middle and far levels and the atlas (once a session) */
export function pack(root: string): Promise<Pack> {
  if (packs?.root === root) return packs.p;
  const p = (async (): Promise<Pack> => {
    const json = await (await fetch(`${root}vehicles.json`)).json() as Pack['json'];
    const own = MODELS.map((name) => json.models.find((x) => x.name === name));
    const conv = json.models.filter((x) => x.role && x.role !== x.name && (MODELS as readonly string[]).includes(x.role)).slice(0, N_MODEL - N_ROLE);
    const recs: (ModelRec | undefined)[] = [...own, ...conv];
    const filled = new Set(conv.map((x) => x.role));
    const [mid, atlas] = await Promise.all([
      fetch(`${root}vehicles.bin`).then((r) => { if (!r.ok) throw new Error(`vehicles.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      json.atlas ? fetch(`${root}${(json.atlas as { file: string }).file}`).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).catch(() => null) : Promise.resolve(null),
    ]);
    const role = new Float32Array(N_MODEL), half = new Float32Array(N_MODEL);
    const wheels: VehicleWheels[] = [newWheels(), newWheels()];
    const panels = newPanels();
    const list: VehicleInfo[] = [];
    recs.forEach((rec, m) => {
      if (!rec) return;
      const built = m < N_ROLE, r = built ? m : MODELS.indexOf(rec.role as (typeof MODELS)[number]);
      role[m] = r;
      half[m] = (rec.len ?? 2) / 2;
      // (the near level's moved wheels are the edits', done here to the copy as it came: `build`)
      wheels.forEach((w, level) => { setWheels(w, m, rec.wheels?.[level], level === 0 && rec.base ? null : undefined); setSteering(w, m, rec.grips?.wheel); });
      setPanels(panels, m, rec.panels);
      const size = (level: number) => (level === 0 ? json.vertex0 ?? json.vertex : json.vertex);
      const lv = (level: number) => {
        const L = rec.lods[level];
        if (!L) return null;
        const ni = L.ni ?? (L.nt ?? 0) * 3;
        return { tris: ni / 3, verts: L.nv, bytes: L.nv * size(level) + ni * (L.i32 ? 4 : 2) };
      };
      list.push({
        slot: m, name: rec.name, title: rec.title ?? `${rec.name[0].toUpperCase()}${rec.name.slice(1)} (built here)`, role: MODELS[r], roleIndex: r, built,
        len: rec.len ?? 0, wid: rec.wid ?? 0, hgt: rec.hgt ?? 0,
        weight: built ? (filled.has(rec.name) ? 0 : 1) : rec.weight ?? 1,
        levels: [lv(0), lv(1), built ? lv(2) : null], wheels: !!rec.wheels?.[0], wheelRec: rec.wheels?.[0] ?? null, off: !!rec.off, livery: rec.livery ?? null,
      });
    });
    const cabin = cabinData(recs.map((x) => x?.name ?? ''), recs);
    return { json, recs, list, mid, atlas, role, half, wheels, cabin, panels, edits: json.edits };
  })();
  packs = { root, p };
  p.catch(() => { if (packs?.p === p) packs = null; });
  return p;
}

/** forget what was read (the cars were packed again): the next stage reads them anew */
export function forgetPack(): void {
  packs = null;
  files.clear();
}

/** the traffic's models, the roles' own first */
export async function vehicleList(root: string): Promise<VehicleInfo[]> {
  return (await pack(root)).list;
}

/** the hash of the edits the vehicles were packed with (undefined: not known) */
export async function packedEdits(root: string): Promise<string | undefined> {
  return (await pack(root)).edits;
}

/** a level's bytes: the whole file once (`whole`), or only the level by an HTTP range (a server that sends the whole
 *  file anyway is read at its offsets) */
const files = new Map<string, Promise<ArrayBuffer>>();
export async function levelBytes(url: string, L: LodRec, size: number, whole: boolean): Promise<{ buf: ArrayBuffer; at: number }> {
  if (whole) {
    let f = files.get(url);
    if (!f) {
      f = fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.arrayBuffer(); });
      files.set(url, f);
      f.catch(() => files.delete(url));
    }
    return { buf: await f, at: 0 };
  }
  const a = Math.min(L.v, L.i), b = Math.max(L.v + L.nv * size, L.i + (L.ni ?? 0) * (L.i32 ? 4 : 2));
  const r = await fetch(url, { headers: { Range: `bytes=${a}-${b - 1}` } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return { buf: await r.arrayBuffer(), at: r.status === 206 ? a : 0 };
}

/** the picture's look: its paint (#rrggbb), the paint's finish, a taxi's yellow wings and plates, the brake lamps,
 *  night (the lamps lit, the studio dark), the windows as High and Ultra draw them (see-through, the cabin behind) or
 *  closed, the front wheels' steering (radians), and the finish of High and Ultra (coat, reflections; off: as Medium) */
export interface CarLook {
  paint: string; finish: 'metallic' | 'solid' | 'older'; taxi: boolean; brake: boolean; night: boolean; glass: boolean; steer: number; gloss: boolean;
  /** the studio's light (Kobina, 23 Oct 2026: "more lights to the viewing area to help appreciate this"): softboxes in a
   *  dark studio as the paint's reflections (`studio`, a configurator's), a lit room, or the sky over a street; its
   *  brightness, and its turn about the car (radians) */
  env: 'studio' | 'room' | 'sky'; envBright: number; envTurn: number;
}
export const defaultCarLook = (): CarLook => ({ paint: '#c9ccd1', finish: 'metallic', taxi: false, brake: false, night: false, glass: true, steer: 0, gloss: true,
  env: 'studio', envBright: 1, envTurn: 0 });

/** the studio: a dark room with softboxes, a long strip overhead, one down each side, a tall one behind for the rim, and a
 *  grey floor (what a car configurator lights paint with: each box a clean highlight running over the panels) */
function studioScene(): THREE.Scene {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const room = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x101114, side: THREE.BackSide }));
  room.scale.set(34, 16, 34);
  room.position.y = 6;
  s.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ color: 0x2a2c30 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.9;
  s.add(floor);
  const soft = (w: number, h: number, at: [number, number, number], rot: [number, number, number], k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.rotation.set(...rot);
    s.add(m);
  };
  soft(14, 2.6, [0, 9, 0], [Math.PI / 2, 0, 0], 7);
  soft(12, 1.8, [0, 3.2, -10], [0, 0, 0], 4.5);
  soft(12, 1.8, [0, 3.2, 10], [0, Math.PI, 0], 4.5);
  soft(3, 7, [-12, 3, 0], [0, Math.PI / 2, 0], 3.5);
  soft(5, 3, [11, 4, 4], [0, -Math.PI / 2, 0], 2.2);
  return s;
}

/** the sky over a street: a blue dome, a bright sun, a warm ground */
function skyScene(): THREE.Scene {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; void main() {
      float y = vD.y;
      vec3 sky = mix(vec3(0.55, 0.68, 0.85), vec3(0.18, 0.36, 0.72), smoothstep(0.0, 0.7, y)) * 1.6;
      vec3 ground = mix(vec3(0.32, 0.3, 0.27), vec3(0.2, 0.19, 0.18), smoothstep(0.0, -0.4, y));
      vec3 c = y > 0.0 ? sky : ground;
      c += vec3(30.0, 27.0, 22.0) * pow(max(dot(vD, normalize(vec3(0.45, 0.75, 0.5))), 0.0), 600.0);
      gl_FragColor = vec4(c, 1.0);
    }`,
  }));
  s.add(dome);
  return s;
}

const fround = Math.fround, fract = (x: number) => x - Math.floor(x);
/** the paint packed as the simulation packs it (square roots, a byte a channel), nudged by a step or two in a channel
 *  until the programs' hash of it gives the finish asked for (the game picks it from the paint: vehicleLook.ts) */
export function packPaint(hex: string, slot: number, finish: CarLook['finish']): number {
  const c = new THREE.Color(hex), ch = [c.r, c.g, c.b].map((x) => Math.round(Math.sqrt(Math.max(0, x)) * 255));
  const h = (f: number, a: number, b: number) => fract(fround(fround(f * fround(a)) + fround(slot * b)));
  let best = -1, bestD = Infinity;
  for (let dr = -3; dr <= 3; dr++) for (let dg = -3; dg <= 3; dg++) for (let db = -3; db <= 3; db++) {
    const r = ch[0] + dr, g = ch[1] + dg, b = ch[2] + db;
    if (Math.min(r, g, b) < 0 || Math.max(r, g, b) > 255) continue;
    const f = r * 65536 + g * 256 + b, h1 = h(f, 0.0001373, 0.3183), h2 = h(f, 0.00009173, 0.618);
    // (a margin either side: the programs' arithmetic is single precision)
    const ok = finish === 'metallic' ? h1 < 0.5 && h2 > 0.25 : finish === 'solid' ? h1 > 0.6 && h2 > 0.25 : h2 < 0.15;
    const d = dr * dr + dg * dg + db * db;
    if (ok && d < bestD) { best = f; bestD = d; }
  }
  return best >= 0 ? best : ch[0] * 65536 + ch[1] * 256 + ch[2];
}

/** a geometry the game's programs draw: one instance, reading the record at texel 0 */
export function started(g: THREE.InstancedBufferGeometry): void {
  g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9));
  g.instanceCount = 1;
}

/** a soft dark patch for the car to stand on */
function groundTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!, grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** per vertex, the triangles it is a corner of (CSR: list[off[v] .. off[v + 1]]) */
interface Incident { off: Int32Array; list: Int32Array }
function incident(idx: ArrayLike<number>, nv: number, key?: Int32Array, nk = nv): Incident {
  const off = new Int32Array(nk + 1), at = (k: number) => (key ? key[idx[k]] : idx[k]);
  for (let k = 0; k < idx.length; k++) off[at(k) + 1]++;
  for (let v = 0; v < nk; v++) off[v + 1] += off[v];
  const pos = off.slice(0, nk), list = new Int32Array(idx.length);
  for (let k = 0; k < idx.length; k++) list[pos[at(k)]++] = (k / 3) | 0;
  return { off, list };
}

/** vertices at one place (to 0.1 mm) as one: each vertex's place's number, and the triangles at each place */
function welded(m: CarMesh): { id: Int32Array; inc: Incident } {
  const pos = m.pos, nv = pos.length / 3, id = new Int32Array(nv), seen = new Map<string, number>();
  for (let v = 0; v < nv; v++) {
    const k = `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`;
    let w = seen.get(k);
    if (w === undefined) { w = seen.size; seen.set(k, w); }
    id[v] = w;
  }
  return { id, inc: incident(m.idx, nv, id, seen.size) };
}

/** how far along the ray (`o`, `d`) it meets triangle `t`, Infinity: it does not (either face) */
function hit(pos: ArrayLike<number>, idx: ArrayLike<number>, t: number, o: THREE.Vector3, d: THREE.Vector3): number {
  const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
  const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
  const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return Infinity;
  const inv = 1 / det, tx = o.x - pos[a], ty = o.y - pos[a + 1], tz = o.z - pos[a + 2];
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < -1e-4 || u > 1 + 1e-4) return Infinity;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < -1e-4 || u + v > 1 + 1e-4) return Infinity;
  const s = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return s > 0 ? s : Infinity;
}

/** the plates' vertices are numbered from here in the picking (a car's are fewer) */
const PLATE_BASE = 1 << 22;

/** the vertices' numbers (plus `uBase`), drawn: one more than the number in red, green and blue (0 is nothing) */
function pickMaterial(base: number): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, blending: THREE.NoBlending, uniforms: { uBase: { value: base } },
    vertexShader: /* glsl */ `precision highp float; precision highp int;
      uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform int uBase;
      in vec3 position; flat out int vId;
      void main() { vId = gl_VertexID + uBase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `precision highp float; precision highp int;
      flat in int vId; out vec4 oId;
      void main() { int k = vId + 1; oId = vec4(float(k & 255), float((k >> 8) & 255), float((k >> 16) & 255), 255.0) / 255.0; }`,
  });
}

/** the parts in false colours (PARTS), a wheel's vertices tinted, lit from one side */
function partsMaterial(): THREE.ShaderMaterial {
  const pal = new Float32Array(32 * 3).fill(0.45);
  // (as written: the program writes them to the canvas unconverted)
  for (const p of PARTS) for (let c = 0; c < 3; c++) pal[p.id * 3 + c] = parseInt(p.colour.slice(1 + c * 2, 3 + c * 2), 16) / 255;
  return new THREE.ShaderMaterial({
    uniforms: { uPal: { value: pal } },
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: /* glsl */ `attribute vec2 aPM; varying vec3 vN; varying float vP; varying float vW;
      void main() {
        vP = mod(aPM.x, 32.0); vW = aPM.x > 127.5 ? 1.0 : 0.0;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uPal[32]; varying vec3 vN; varying float vP; varying float vW;
      void main() {
        vec3 c = uPal[int(vP + 0.5)];
        if (vW > 0.5) c = mix(c, vec3(1.0, 0.55, 0.1), 0.3);
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(c * (0.4 + 0.6 * max(dot(n, normalize(vec3(0.35, 0.8, 0.55))), 0.0)), 1.0);
      }`,
  });
}

/** a car's arrays as a geometry the game's programs draw (src/npc/assets.ts levelGeometry's layout) */
function geometryOf(m: MeshArrays, slot: number, radius: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const pm = m.pm;
  for (let v = 0; v < pm.length / 2; v++) pm[v * 2 + 1] = slot;
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(m.col, 4, true));
  g.setAttribute('aPM', new THREE.BufferAttribute(pm, 2));
  if (m.uv) g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
  started(g);
  return g;
}

/** a geometry over the same vertices as `g`, with the corners `idx` (null: its own) */
function sharing(g: THREE.InstancedBufferGeometry, idx: Uint16Array | Uint32Array | null): THREE.InstancedBufferGeometry {
  const c = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') c.setAttribute(k, g.attributes[k]);
  c.setIndex(idx ? new THREE.BufferAttribute(idx, 1) : g.index);
  c.boundingSphere = g.boundingSphere;
  started(c);
  return c;
}

/** what is done to a car's near level: its source's triangles' count, its operations, its parts by id, its plates */
export interface CarEdits {
  nSrc: number; ops: readonly GeoOp[]; parts: Uint8Array | null; plates: readonly Plate[] | null;
  /** each id's material slot (0 or 255: none) and the materials (src/render/surfaceMaterial.ts; null: as packed) */
  mats: Uint8Array | null; specs: readonly MaterialSpec[] | null;
  /** each id's wheel as the editor gave it (1 to 4; 255: as packed) */
  wheels: Uint8Array | null;
  /** the wheels moved (WheelRec moves; null: none) */
  moves: readonly number[] | null;
  /** its panels: marked by id (`<id>:b`: src/editor/carPanels.ts; 255 as packed) and its outlines now (as packed with
   *  the editor's over them), which the edited copy shows as the packer will make them */
  marks?: Uint8Array | null; outlines?: Outlines | null;
  /** its panels' hinges as set here (`<id>:e`: src/editor/carPanels.ts Hinges; null: as found) */
  hinges?: Hinges | null;
}

/** a model at its middle or far level */
interface Shown { body: THREE.InstancedBufferGeometry }

/** a car's near level: as packed (or as it came, for one already edited), and with its edits: the arrays, the game's
 *  geometry and its two ways (the windows a draw of their own and the cabin behind them, or closed in the body), the
 *  plates; which triangles meet at each vertex (made when first asked) */
interface Near {
  base: MeshArrays; moto: boolean; len: number;
  edits: CarEdits | null;
  mesh: CarMesh;
  edited: THREE.InstancedBufferGeometry; body: THREE.InstancedBufferGeometry; closed: THREE.InstancedBufferGeometry; glass: THREE.InstancedBufferGeometry | null;
  plates: THREE.InstancedBufferGeometry | null;
  /** the selection's marks: the level's vertices and an index of its own, as long as the level's, rewritten in place (a
   *  geometry over the level's vertices is never given back on its own: that would take the vertices' buffer from the
   *  level's other draws) */
  marks: THREE.BufferGeometry;
  /** each id's drawn triangle (-1: none) */
  drawOf?: Int32Array;
  /** the parts explorer's view of it (the only parts shown): its vertices, an index of its own rewritten in place, and
   *  for which choice */
  only?: { g: THREE.BufferGeometry; key: string };
  inc?: Incident; weld?: { id: Int32Array; inc: Incident };
  /** its vertices, edges and faces, as SketchUp has a model (src/editor/carTopo.ts; made when first asked) */
  topo?: Topo;
  /** its source's triangles as packed: each one's part and colour (made when first asked) */
  packed?: { part: Uint8Array; rgb: Uint8Array };
}

/** what the line tool and the vertex and edge selection snap to under the pointer: a vertex (SketchUp's Endpoint), a
 *  point on an edge (On Edge; its middle: Midpoint), `s` along it from its end `a` */
export type Snap = ({ kind: 'vertex'; v: number; pos: THREE.Vector3 } | { kind: 'edge'; e: number; s: number; pos: THREE.Vector3; mid: boolean }) & {
  /** the model it was found on (its vertex and edge numbers are that model's: an edit makes another) */
  of: Topo;
};

/** lines and points drawn over the car, a little nearer the eye than the surface they lie on (no fight for depth): those
 *  of the faces seen, pulled a hair towards the eye (0.15% of the way) over the faces' depth drawn pushed back (the
 *  occluder: Kobina, 24 Oct 2026, "the only edges and/vertices that show are those facing the camera"); seen through
 *  (`uThrough`, the old way), a fixed step nearer in depth, so marks a hand's width behind a face show too */
function overlayMaterial(points: boolean, color: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uSize: { value: 4 }, uThrough: { value: 0 } },
    vertexShader: 'uniform float uSize; uniform float uThrough;\nvoid main() {\n  vec4 mv = modelViewMatrix * vec4(position, 1.0);\n  if (uThrough < 0.5) mv.xyz *= 0.9985;\n  gl_Position = projectionMatrix * mv;\n  if (uThrough > 0.5) gl_Position.z -= 6e-4 * gl_Position.w;\n  gl_PointSize = uSize;\n}',
    fragmentShader: points
      ? 'uniform vec3 uColor; uniform float uOpacity;\nvoid main() {\n  vec2 d = gl_PointCoord - 0.5;\n  if (dot(d, d) > 0.25) discard;\n  gl_FragColor = vec4(uColor, uOpacity);\n}'
      : 'uniform vec3 uColor; uniform float uOpacity;\nvoid main() { gl_FragColor = vec4(uColor, uOpacity); }',
    transparent: true, depthWrite: false, toneMapped: false,
  });
}

/** what the gizmo let go of: a move (turn, stretch) of the triangles selected, as a transform in the car's frame, or a
 *  plate's new place */
export type GizmoDone = { kind: 'ids'; m: number[] } | { kind: 'verts'; m: number[]; corners: number[] } | { kind: 'plate'; k: number; plate: Plate }
  | { kind: 'hinge'; name: string; at: number[] };

/** the wheels' vertices (bit 128 of the part, the axle in bits 32 and 64; the left at -z) moved by `moves` (WheelRec
 *  moves), as the packer moves them */
function withWheelMoves(m: CarMesh, moves: readonly number[] | null): CarMesh {
  if (!moves || moves.length < 12 || moves.every((x) => x === 0)) return m;
  const pos = m.pos.slice();
  for (let v = 0; v < pos.length / 3; v++) {
    const b = m.pm[v * 2];
    if (b < 128) continue;
    const a = (b >> 5) & 3;
    if (a > 1) continue;
    const i = (a * 2 + (pos[v * 3 + 2] > 0 ? 1 : 0)) * 3;
    pos[v * 3] += moves[i]; pos[v * 3 + 1] += moves[i + 1]; pos[v * 3 + 2] += moves[i + 2];
  }
  return { ...m, pos };
}

/** a stage: a vehicle, its lights and a camera on it, drawn into `canvas` */
/** the up axis the car turns about */
const Y_AXIS = new THREE.Vector3(0, 1, 0);
/** the view as it first is: the car's turn (its nose to the front left) and the camera's height above it (radians) */
export const HOME_TURN = 2.35, HOME_TILT = 0.2;

export class VehicleStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  private readonly env: THREE.Texture;
  private readonly envs: Record<CarLook['env'], THREE.Texture>;
  private readonly rim = new THREE.DirectionalLight(0xe8f0ff, 0);
  private readonly hemi = new THREE.HemisphereLight(0xdfe8f2, 0x3c3530, 1.1);
  private readonly sun = new THREE.DirectionalLight(0xfff2e0, 2.6);
  private readonly ground: THREE.Mesh;
  /** the snapshot: one record of three texels (life.ts: the place before, the place now, paint and flags) */
  // (the record at texel 0, the panels' state at PANEL_AT: src/npc/layout.ts)
  private readonly life = new THREE.DataTexture(new Float32Array(256 * 4), 256, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly u: LifeUniforms = { uSun: { value: new THREE.Vector3(0.45, 0.75, 0.5).normalize() }, uLife: { value: this.life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
  private readonly shared: SharedUniforms = {
    uNight: { value: 0 }, uHaze: { value: 1e6 }, uFadeR: { value: 1e6 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uGrass: { value: new THREE.Vector4() }, uWet: { value: 0 },
  };
  /** what the game's programs bind that is the game renderer's: this stage's own instead */
  private own: Record<string, { value: unknown }> = {};
  private mats: { near: THREE.Material; nearPlain: THREE.Material; nearOpen: THREE.Material; pane: THREE.Material; mid: THREE.Material; midPlain: THREE.Material; far: THREE.Material } | null = null;
  /** the parts explorer (View's Parts): how far each door, window, lid and bumper half is (16, in src/npc/layout.ts
   *  PANEL_AT's order: doors, windows, lids, bumpers; each front left, front right, rear left, rear right) and the only
   *  parts shown (PART_CLASSES' names; none: all), on the level as packed where the editor keeps an uncut copy */
  explore: { open: readonly number[]; only: readonly string[] } = { open: [], only: [] };
  /** Edit's Open: the doors, lids and bumpers opened as they are designated here, saved or not (their hinges from the
   *  mesh as it is: carPanels.ts panelHinges, in the pack's table while it is on), the car as the game draws it.
   *  Which are open: bit k, the hinges' slot k (src/editor/carPanels.ts PANEL_KINDS[k >> 1], its left then its right;
   *  0: none; each on its own, a door apart from its pair: Kobina, 12 Nov 2026) */
  openMask = 0;
  /** the panel whose hinge is in hand (its place and axis drawn over the car, the gizmo on it: attachHinge), and the
   *  hinges as the gizmo has them while it is dragged */
  hinge: string | null = null;
  private hingeDraft: Hinges | null = null;
  private readonly hingeView = new HingeOverlay();
  /** the table Open put in for a car (the pack's own goes back when it is off), what it was made from, and all its
   *  hinges whichever are open (`full`) */
  private hereHinges: { slot: number; mesh: CarMesh; own: Hinges | null; mask: number; table: number[][] | null; full: number[][] | null } | null = null;
  /** the copy here opened: its places and normals of its own, the rest the copy's; made again when the copy or its
   *  hinges change. What is drawn in the Panels and Parts views with Open on (their programs do not open panels), what
   *  the pointer picks in any view (a click on an open door is on the door) and where the selection's mark is drawn */
  private opened: { mesh: CarMesh; table: number[][]; g: THREE.InstancedBufferGeometry; pos: Float32Array; marks: THREE.BufferGeometry } | null = null;
  /** View (not Edit): a car the editor keeps an uncut copy of is shown as packed, as the game draws it (round tyres,
   *  panels cut); Edit shows the copy with the changes as they are made */
  packedView = false;
  /** Edit's selection alone (its ids; null: the whole car) */
  onlySel: readonly number[] | null = null;
  private readonly nearsView = new Map<number, Near>();
  private atlas: THREE.Texture | null = null;
  private p: Pack | null = null;
  private readonly eyeAt = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  private readonly body = new THREE.Mesh();
  private readonly pane = new THREE.Mesh();
  private readonly plates = new THREE.Mesh();
  /** the middle and far levels by slot and level, the near levels by slot (few: the largest are tens of megabytes) */
  private readonly made = new Map<string, Shown>();
  private readonly nears = new Map<number, Near>();
  private readonly editsBy = new Map<number, CarEdits>();
  private shown: { slot: number; level: number } | null = null;
  // ---- the edit tools': drawn turned with the car (what the game's programs draw, the record turns)
  private readonly turned = new THREE.Group();
  private readonly partsMesh = new THREE.Mesh(new THREE.BufferGeometry(), partsMaterial());
  private readonly partsMat = this.partsMesh.material;
  private readonly wire = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color: 0x9fc6ff, wireframe: true, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false }));
  private readonly hl = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color: 0xff7a1a, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false, side: THREE.DoubleSide }));
  private readonly guide = new THREE.Group();
  /** (the selection's marks when there are none: a geometry of nothing, never drawn) */
  private readonly noMarks = new THREE.BufferGeometry();
  private readonly proxy = new THREE.Object3D();
  private readonly gizmo: TransformControls;
  private gz: { kind: 'ids' | 'verts'; ids: number[]; start: THREE.Matrix4; verts?: Uint32Array; pos0?: Float32Array; nrm0?: Int8Array; corners?: number[] } | { kind: 'plate'; k: number; start: Plate }
    | { kind: 'hinge'; name: string; whole: boolean; start: THREE.Matrix4 } | null = null;
  // ---- the edges' and vertices' marks (the visible edges and the editor's lines; every vertex, small; the vertices and
  // edges selected, large, over everything)
  /** the near level's faces in depth alone, a little behind where they are, drawn after the car and before the marks: the
   *  marks of what they hide fail the depth test */
  private readonly occluder = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  private readonly edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0xa9cdfc, 0.5));
  private readonly looseLines = new THREE.LineSegments(new THREE.BufferGeometry(), overlayMaterial(false, 0xffffff, 0.95));
  private readonly dots = new THREE.Points(new THREE.BufferGeometry(), overlayMaterial(true, 0xdfe9f7, 0.55));
  private readonly selDots = new THREE.Points(new THREE.BufferGeometry(), overlayMaterial(true, 0xff8a2a, 1));
  private readonly selLines = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: 0xff8a2a, linewidth: 3, transparent: true, depthTest: false, toneMapped: false }));
  private marksOf: Topo | null = null;
  /** the visible edges drawn (with the mesh's view, and with the edges' tools); every vertex drawn small */
  showEdges = false;
  showDots = false;
  /** the editor's lines drawn (in its Edit tab: the game never draws them) */
  showLoose = false;
  private readonly pickScene = new THREE.Scene();
  private readonly pickTurned = new THREE.Group();
  private readonly pickMesh = new THREE.Mesh(new THREE.BufferGeometry(), pickMaterial(0));
  private readonly pickPlates = new THREE.Mesh(new THREE.BufferGeometry(), pickMaterial(PLATE_BASE));
  private readonly pickTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  /** the parts in false colours in place of the finish; the mesh's edges over it; the wheels' guide (null: none) */
  showParts = false;
  /** the Panels view (the car coloured by panel: src/editor/carPanels.ts) */
  showPanels = false;
  /** the outlines over the car (Edit's Panel Outline tool): all of them, the one being drawn, its point in hand */
  outline: { all: Outlines; active: string | null; point: number } | null = null;
  private readonly outlineView = new OutlineOverlay();
  /** where the hands go, over the car (Edit's Hands tool: src/editor/carPanels.ts Grips), and the one being placed */
  grips: { all: Grips; active: string | null } | null = null;
  private readonly gripsView = new GripsOverlay();
  private readonly panelsMat = panelsMaterial();
  showWire = false;
  /** the edges' and vertices' marks behind the faces seen shown too (the old way) */
  seeThrough = false;
  wheels: WheelRec | null = null;
  /** the turn of the car (radians: 0 its nose to the right), the camera's height above it (radians), how close (1: it
   *  fills the view), where it looks (m from the car's middle, in the car's own frame: it turns with the car, so the
   *  camera orbits about the place looked at) */
  turn = HOME_TURN;
  tilt = HOME_TILT;
  zoom = 1;
  /** the picture's pixels at its left and right that floating panels cover: the car is framed in the room between */
  inset = { l: 0, r: 0 };
  panX = 0;
  panY = 0;
  panZ = 0;
  /** the camera's distance from where it looks, as last drawn (the pan's scale) */
  private lastDist = 10;
  private readonly aim = new THREE.Vector3();
  private readonly carMid = new THREE.Vector3();
  private readonly panStep = new THREE.Vector3();
  /** the driver at the wheel (the man's, the woman's; null: none), as the game's drivers' program draws them */
  showDriver: 'm' | 'f' | null = null;
  private drv: { data: DriverData; meshes: Record<'m' | 'f', THREE.Mesh[]> } | null = null;
  private drvLoad: Promise<boolean> | null = null;
  /** what to do when the gizmo is let go, and to have the picture drawn again while it is dragged */
  onGizmo: ((r: GizmoDone) => void) | null = null;
  onChange: (() => void) | null = null;
  private last = { w: 1, h: 1 };

  constructor(readonly canvas: HTMLCanvasElement, private readonly root: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const pm = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04).texture;
    this.envs = { room: this.env, studio: pm.fromScene(studioScene(), 0.01).texture, sky: pm.fromScene(skyScene(), 0.02).texture };
    room.dispose();
    pm.dispose();
    this.scene.environment = this.env;
    // (the studio's rim: a light from behind and above, on with the studio alone)
    this.rim.position.set(-6, 5, -3);
    this.scene.add(this.rim, this.rim.target);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.life.minFilter = this.life.magFilter = THREE.NearestFilter;
    this.life.generateMipmaps = false;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: groundTexture(), transparent: true, depthWrite: false }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.renderOrder = -1;
    this.scene.add(this.ground);
    for (const m of [this.body, this.pane, this.plates, this.partsMesh, this.wire, this.hl, this.pickMesh, this.pickPlates]) { m.frustumCulled = false; m.visible = false; }
    this.turned.add(this.partsMesh, this.wire, this.hl, this.guide, this.proxy, this.occluder, this.edgeLines, this.looseLines, this.dots, this.selDots, this.selLines, this.outlineView.group, this.gripsView.group, this.hingeView.group);
    // (after the car's opaque meshes, the driver and the cabin seen through the glass: it hides marks, not them)
    this.occluder.renderOrder = 1;
    this.occluder.frustumCulled = false;
    this.occluder.visible = false;
    for (const m of [this.edgeLines, this.looseLines, this.dots, this.selDots, this.selLines]) { m.frustumCulled = false; m.visible = false; }
    this.edgeLines.renderOrder = 2; this.looseLines.renderOrder = 2; this.dots.renderOrder = 3;
    this.selDots.renderOrder = 6; this.selLines.renderOrder = 5;
    (this.selDots.material as THREE.ShaderMaterial).depthTest = false;
    this.scene.add(this.body, this.pane, this.plates, this.turned);
    this.pane.renderOrder = 1;
    this.wire.renderOrder = 2;
    this.hl.renderOrder = 3;
    this.pickMesh.visible = this.pickPlates.visible = true;
    this.pickTurned.add(this.pickMesh, this.pickPlates);
    this.pickScene.add(this.pickTurned);
    // (a wheel's guide: a ring at each wheel, seen through the body)
    const ring = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, k) => new THREE.Vector3(Math.cos((k / 48) * Math.PI * 2), Math.sin((k / 48) * Math.PI * 2), 0)));
    const ringMat = new THREE.LineBasicMaterial({ color: 0xff8a2a, depthTest: false, transparent: true, toneMapped: false });
    for (let k = 0; k < 4; k++) { const l = new THREE.LineLoop(ring, ringMat); l.renderOrder = 4; this.guide.add(l); }
    this.guide.visible = false;
    // the editor's gizmo (src/editor/gizmo.ts) on the selection or a plate
    this.gizmo = makeGizmo(this.camera, canvas);
    this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('dragging-changed', (e) => this.dragged((e as unknown as { value: boolean }).value));
    this.gizmo.addEventListener('objectChange', () => this.moved());
    this.gizmo.addEventListener('change', () => this.onChange?.());
  }

  /** the game's own loops over a packed level (wasm/accra-cars), here on the page: a car at a time, when it is looked at */
  private cars: CarKernel | null = null;
  /** a packed near level's arrays */
  private near(buf: ArrayBuffer, L: LodRec, slot: number, size: number): Near['base'] {
    const { pos, nrm, col, pm, uv, idx } = carArrays(this.cars!, buf, [{ L, slot }], size, HOW.wide);
    return { pos, nrm, col, pm, uv, idx: idx as Uint32Array };
  }

  async ready(): Promise<void> {
    if (this.p) return;
    const [p, cars] = await Promise.all([pack(this.root), carKernel()]);
    this.cars = cars;
    // (which car is in which slot, for the paint finishes where street life is not running: src/npc/carEdits.ts)
    carSlotsAre(Array.from({ length: N_MODEL }, (_, m) => p.recs[m]?.name ?? null));
    this.p = p;
    if (p.atlas) {
      const t = new THREE.Texture(p.atlas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = 4;
      t.needsUpdate = true;
      this.atlas = t;
    }
    // (the role each slot plays, no warming, no city probe, no night light map: this stage's)
    this.own = { uRole: { value: p.role }, uLifeWarm: { value: 0 }, uProbe: { value: null }, uProbeInfo: { value: new THREE.Vector4() }, uNightTex: { value: null } };
    const look = (pane: boolean): VehicleLook => ({ gloss: 2, pane, glassR: { value: 1e4 }, data: p.cabin });
    const mk = (m: THREE.Material) => {
      const f = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); Object.assign(sh.uniforms, this.own); };
      return m;
    };
    // (the panels as the game's own vehicles have them: both faces drawn while any is open)
    const panels = { table: p.panels, check: false, inside: false };
    this.mats = {
      near: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, this.atlas, p.wheels[0], look(false), 2, panels)),
      nearPlain: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, this.atlas, p.wheels[0], null, 1, panels)),
      nearOpen: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, this.atlas, p.wheels[0], look(false), 2, { ...panels, inside: true })),
      pane: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, null, null, look(true), 0, panels)),
      mid: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, null, p.wheels[1], look(false), 2)),
      midPlain: mk(vehicleMaterial(this.u, this.shared, p.half, false, false, null, p.wheels[1], null, 1)),
      far: mk(vehicleMaterial(this.u, this.shared, p.half, true)),
    };
  }

  /** the models (once ready) */
  get list(): VehicleInfo[] { return this.p?.list ?? []; }

  /** model `slot` at `level` (0 near, 1 middle, 2 far) fetched and made, if it is not yet (`pick` then shows it) */
  async load(slot: number, level: number): Promise<void> {
    await this.ready();
    const p = this.p!, rec = p.recs[slot];
    if (!rec) throw new Error(`no model in slot ${slot}`);
    const len = rec.len ?? 4;
    if (level === 0) {
      // (an edited car: the packer's copy of it as it came, which the edits are done to here)
      const B = rec.base && p.json.near_e ? rec.base : null, L = B ?? rec.lods[0], size = p.json.vertex0 ?? p.json.vertex;
      if (this.nears.has(slot)) { await this.loadPacked(slot, !!B); return; }
      if (!L) throw new Error(`${rec.name} has no near level`);
      // (one left out of the game: its near level in the editor's file)
      const file = B || L.e ? p.json.near_e! : L.f ? p.json.near_c! : 'vehicles0.bin';
      const { buf, at } = await levelBytes(`${this.root}${file}`, L, size, !B && !L.f && !L.e);
      if (this.nears.has(slot)) return;
      const base = this.near(buf, { ...L, v: L.v - at, i: L.i - at }, slot, size);
      this.nears.set(slot, this.build(slot, base, len, rec.name === 'moto'));
      await this.loadPacked(slot, !!B);
      // (keep three near levels besides this one: the largest converted cars are 30 MB and more on the GPU)
      const keep = [...this.nears.keys()].filter((k) => k !== slot && k !== this.shown?.slot);
      for (const k of keep.slice(0, Math.max(0, keep.length - 3))) this.dropNear(k);
      return;
    }
    const key = `${slot}:${level}`;
    if (this.made.has(key)) return;
    // (the far level is the role's built model's)
    const r = p.role[slot], L = level === 1 ? rec.lods[1] : p.recs[r]?.lods[2];
    if (!L) throw new Error(`${rec.name} has no ${LEVELS[level].toLowerCase()} level`);
    const body = levelGeometry(carArrays(this.cars!, p.mid, [{ L, slot: level === 2 ? r : slot }], 20, 0), len).geom;
    started(body);
    this.made.set(key, { body });
  }

  /** a car with panels whose copy here is uncut (`uncut`): its near level as packed too, for View and the parts
   *  explorer (once) */
  private async loadPacked(slot: number, uncut: boolean): Promise<void> {
    const p = this.p!, rec = p.recs[slot], P0 = rec?.lods[0];
    if (!uncut || !rec?.panels || !P0?.f || this.nearsView.has(slot)) return;
    const size = p.json.vertex0 ?? p.json.vertex, pk = await levelBytes(`${this.root}${p.json.near_c!}`, P0, size, false);
    if (this.nearsView.has(slot)) return;
    const base = this.near(pk.buf, { ...P0, v: P0.v - pk.at, i: P0.i - pk.at }, slot, size);
    this.nearsView.set(slot, this.build(slot, base, rec.len ?? 4, rec.name === 'moto', undefined, true));
  }

  // ---- the packer's own result for one car, before packing (tools/npc/carpreview.py through /__carpreview)

  /** each car's near level as the packer would make it from the edits sent, and the edits' hash it was made from */
  private readonly previews = new Map<number, { near: Near; hash: string }>();
  /** the packed preview drawn in place of the editor's copy (in every view but Parts and Panels) */
  previewOn = false;

  /** car `slot` packed alone from `edits` (the cars' edits, saved or not) by the dev server; resolves when it is shown
   *  (throws the packer's last lines where it fails) */
  async previewPack(slot: number, edits: Record<string, unknown>, hash: string): Promise<void> {
    await this.ready();
    const p = this.p!, rec = p.recs[slot];
    if (!rec) throw new Error(`no model in slot ${slot}`);
    const r = await fetch(`/__carpreview?id=${encodeURIComponent(rec.name)}${(globalThis as { __carBox?: number }).__carBox === 0 ? '&box=0' : ''}`, { method: 'POST', body: JSON.stringify(edits) });
    if (!r.ok) throw new Error((await r.text()) || `HTTP ${r.status}`);
    const L = JSON.parse(r.headers.get('x-lod') ?? '{}') as LodRec, buf = await r.arrayBuffer(), size = p.json.vertex0 ?? p.json.vertex;
    const base = this.near(buf, L, slot, size);
    this.dropPreview(slot);
    this.previews.set(slot, { near: this.build(slot, base, rec.len ?? 4, rec.name === 'moto', undefined, true), hash });
    this.previewOn = true;
  }

  /** the hash of the edits car `slot`'s preview was packed from (null: it has none) */
  previewOf(slot: number): string | null { return this.previews.get(slot)?.hash ?? null; }

  dropPreview(slot: number): void {
    const v = this.previews.get(slot);
    if (v) { this.freeNear(v.near, false); this.previews.delete(slot); }
  }

  /** the near level from `base` with its edits (`packed`: the level as packed, the edits in it already) */
  private build(slot: number, base: Near['base'], len: number, moto: boolean, extra?: GeoOp, packed = false): Near {
    const e = packed ? null : this.editsBy.get(slot) ?? null, nSrc = e?.nSrc ?? base.idx.length / 3;
    const ops = extra ? [...(e?.ops ?? []), extra] : e?.ops ?? [];
    const mesh0 = withWheelMoves(withMaterials(withWheels(withParts(applyOps(base, Math.min(nSrc, base.idx.length / 3), ops), e?.parts ?? null, this.p?.recs[slot]?.livery ?? null), e?.wheels ?? null), e?.mats ?? null), e?.moves ?? null);
    // (its panels as the packer will make them: the outlines' guess under the marks, src/editor/carPanels.ts)
    const outl = e?.outlines && Object.keys(e.outlines).length ? e.outlines : null;
    const mesh = outl || e?.marks ? withPanels(mesh0, e?.marks ?? null, outl ? panelGuess(mesh0, outl) : null) : mesh0;
    // (and the centres they turn and steer about: the level loaded here never has its wheels moved, the packer keeping
    // the copy as it came wherever they are)
    const p = this.p, k = p?.recs[slot]?.wheels?.[0];
    if (p && k && !packed) setWheels(p.wheels[0], slot, k, movedCentres(k, e?.moves));
    const edited = geometryOf(mesh, slot, len);
    // (its lamps where they are now, for the reflectors seen through them: the packer measures the same, vehicles.json `lamps`)
    setLampExtents(slot, lampExtents(mesh.pos, mesh.pm, 2, mesh.idx));
    // (its cabin out, behind closed glass; or its windows apart)
    const shut = splitCorners(this.cars!, mesh.pm, mesh.idx, false, moto), open = splitCorners(this.cars!, mesh.pm, mesh.idx, true, moto);
    const body = sharing(edited, open.keep), closed = sharing(edited, shut.keep), glass = open.glass && sharing(edited, open.glass);
    const atlas = this.p?.json.atlas;
    const plates = e?.plates && atlas ? geometryOf(plateMesh(e.plates, atlas), slot, len) : null;
    const marks = new THREE.BufferGeometry();
    marks.setAttribute('position', edited.attributes.position);
    marks.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.idx.length), 1).setUsage(THREE.DynamicDrawUsage));
    marks.setDrawRange(0, 0);
    return { base, moto, len, edits: e, mesh, edited, body, closed, glass, plates, marks };
  }

  /** a car's edits, done at once to its near level where it is made */
  setEdits(slot: number, e: CarEdits): void {
    const was = this.editsBy.get(slot);
    this.editsBy.set(slot, e);
    if (e.hinges !== was?.hinges) this.hingeDraft = null;
    // (the materials' numbers: the model's row of the table, at once, no geometry made again)
    if (e.specs !== was?.specs) setVehicleMats(slot, e.specs ? e.specs.flatMap(encode) : this.p?.recs[slot]?.mats);
    const n = this.nears.get(slot);
    if (!n || (was && was.nSrc === e.nSrc && was.ops === e.ops && was.parts === e.parts && was.plates === e.plates && was.mats === e.mats && was.wheels === e.wheels && was.moves === e.moves && was.marks === e.marks && was.outlines === e.outlines && n.edits === e)) return;
    // (only the plates changed, or the materials' numbers: the plates alone are made again)
    if (n.edits && n.edits.ops === e.ops && n.edits.parts === e.parts && n.edits.nSrc === e.nSrc && n.edits.mats === e.mats && n.edits.wheels === e.wheels && n.edits.moves === e.moves && n.edits.marks === e.marks && n.edits.outlines === e.outlines) {
      n.plates?.dispose();
      const atlas = this.p?.json.atlas;
      n.plates = e.plates && atlas ? geometryOf(plateMesh(e.plates, atlas), slot, n.len) : null;
      n.edits = e;
      return;
    }
    this.freeNear(n, true);
    this.nears.set(slot, this.build(slot, n.base, n.len, n.moto));
  }

  /** show model `slot` at `level`, once loaded (false: it is not) */
  pick(slot: number, level: number): boolean {
    if (level === 0 ? !this.nears.has(slot) : !this.made.has(`${slot}:${level}`)) return false;
    if (this.shown?.slot !== slot) this.detach();
    this.shown = { slot, level };
    return true;
  }

  private dropNear(slot: number): void {
    const n = this.nears.get(slot), v = this.nearsView.get(slot);
    if (v) { this.freeNear(v, false); this.nearsView.delete(slot); }
    this.dropPreview(slot);
    if (!n) return;
    this.freeNear(n, false);
    this.nears.delete(slot);
  }

  private freeNear(n: Near, keepBase: boolean): void {
    void keepBase;
    if (this.hl.geometry === n.marks) { this.hl.geometry = this.noMarks; this.hl.visible = false; }
    for (const g of new Set([n.edited, n.body, n.closed, n.glass, n.plates, n.marks, n.only?.g])) g?.dispose();
  }

  /** the near level shown, with its edits (null: another level is shown) */
  private nearNow(): Near | null {
    const sh = this.shown;
    return sh && sh.level === 0 ? this.nears.get(sh.slot) ?? null : null;
  }

  /** the ids of the near level shown, as drawn */
  get mesh(): CarMesh | null { return this.nearNow()?.mesh ?? null; }

  private drawOf(n: Near): Int32Array {
    if (n.drawOf) return n.drawOf;
    const d = new Int32Array(n.mesh.nIds).fill(-1);
    n.mesh.id.forEach((t, k) => { if (t >= 0) d[t] = k; });
    return (n.drawOf = d);
  }

  // ---- vertices and edges (src/editor/carTopo.ts)

  /** the shown near level's vertices, edges and faces (null: another level is shown) */
  topo(): Topo | null {
    const n = this.nearNow();
    return n ? (n.topo ??= buildTopo(n.mesh)) : null;
  }

  /** the shown near level's source triangles as the packer made them (before any edit), in their order: each one's part
   *  and its corners' mean colour (sRGB, three bytes); null where another level is shown */
  packedTris(): { part: Uint8Array; rgb: Uint8Array } | null {
    const n = this.nearNow();
    if (!n) return null;
    if (!n.packed) {
      const b = n.base, nt = Math.min(n.edits?.nSrc ?? b.idx.length / 3, b.idx.length / 3), part = new Uint8Array(nt), rgb = new Uint8Array(nt * 3);
      for (let k = 0; k < nt; k++) {
        const a = b.idx[k * 3], c1 = b.idx[k * 3 + 1], c2 = b.idx[k * 3 + 2];
        part[k] = b.pm[a * 2] & 31;
        for (let q = 0; q < 3; q++) rgb[k * 3 + q] = Math.round((b.col[a * 4 + q] + b.col[c1 * 4 + q] + b.col[c2 * 4 + q]) / 3);
      }
      n.packed = { part, rgb };
    }
    return n.packed;
  }

  /** the shown near level's vertices, edges and faces as they would be with `extra` done after its edits */
  simulate(extra: readonly GeoOp[]): Topo | null {
    const n = this.nearNow();
    if (!n) return null;
    const nSrc = Math.min(n.edits?.nSrc ?? n.base.idx.length / 3, n.base.idx.length / 3);
    return buildTopo(applyOps(n.base, nSrc, [...(n.edits?.ops ?? []), ...extra]));
  }

  /** the clock the programs blink the turn signals by, moved on (s) */
  tick(dt: number): void { this.u.uLifeTime.value += dt; }

  /** where the camera is, in the car's frame */
  eye(): THREE.Vector3 {
    this.turned.updateMatrixWorld(true);
    return this.turned.worldToLocal(this.camera.position.clone());
  }

  /** where a point of the car's frame is in the picture last drawn (px; w: its distance along the view, for a line's
   *  perspective) */
  screenOf(p: THREE.Vector3): { x: number; y: number; w: number } {
    const v = p.clone().applyMatrix4(this.turned.matrixWorld), w = -v.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
    v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.last.w, y: ((1 - v.y) / 2) * this.last.h, w };
  }

  /** an outline's point under (`cx`, `cy`) within 12 px, else its edge within 8 px (a point to be put in after
   *  `edge`), on the plane the outlines are drawn on */
  outlineHit(cx: number, cy: number, at: readonly number[][]): { point: number } | { edge: number } | null {
    const z = this.outlineView.z, s = at.map(([x, y]) => this.screenOf(new THREE.Vector3(x, y, z)));
    let best = -1, bd = 12;
    s.forEach((q, i) => { const d = Math.hypot(q.x - cx, q.y - cy); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) return { point: best };
    let edge = -1, ed = 8;
    s.forEach((a, i) => {
      const b = s[(i + 1) % s.length], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / L2)) : 0;
      const d = Math.hypot(a.x + t * dx - cx, a.y + t * dy - cy);
      if (d < ed) { ed = d; edge = i; }
    });
    return edge >= 0 ? { edge } : null;
  }

  /** where on the outlines' plane (x forwards, y up, m) the pointer at (`cx`, `cy`) is (null: looking along it) */
  outlineAt(cx: number, cy: number): [number, number] | null {
    const r = this.rayAt(cx, cy), z = this.outlineView.z;
    if (Math.abs(r.direction.z) < 1e-4) return null;
    const t = (z - r.origin.z) / r.direction.z;
    return t > 0 ? [+(r.origin.x + t * r.direction.x).toFixed(3), +(r.origin.y + t * r.direction.y).toFixed(3)] : null;
  }

  /** the outlines a car has as packed (tools/npc/panels.json's, in vehicles.json) */
  packedOutlines(slot: number): Outlines | undefined { return this.p?.recs[slot]?.outlines; }
  /** where the hands go as packed (vehicles.json grips) */
  packedGrips(slot: number): Grips | undefined { return this.p?.recs[slot]?.grips; }

  /** the steering wheel's rim fitted to the piece under (`cx`, `cy`) (fitRim: its middle, the way it faces, its radius),
   *  or null where it is not round */
  rimAt(cx: number, cy: number): number[] | null {
    const n = this.nearNow();
    if (!n) return null;
    // (what the pointer's ray meets, glass aside, nearest first: the wheel is seen through the windscreen and, from
    // behind, past the seat; the first piece that is round)
    const m = n.mesh, ray = this.rayAt(cx, cy), o = ray.origin, dir = ray.direction;
    const hits: [number, number][] = [];
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), pv = new THREE.Vector3(), tv = new THREE.Vector3(), qv = new THREE.Vector3();
    for (let k = 0; k < m.idx.length / 3; k++) {
      const a = m.idx[k * 3], b = m.idx[k * 3 + 1], c = m.idx[k * 3 + 2];
      if ((m.pm[a * 2] & 31) === 3 || m.id[k] < 0) continue;
      e1.set(m.pos[b * 3] - m.pos[a * 3], m.pos[b * 3 + 1] - m.pos[a * 3 + 1], m.pos[b * 3 + 2] - m.pos[a * 3 + 2]);
      e2.set(m.pos[c * 3] - m.pos[a * 3], m.pos[c * 3 + 1] - m.pos[a * 3 + 1], m.pos[c * 3 + 2] - m.pos[a * 3 + 2]);
      pv.crossVectors(dir, e2);
      const det = e1.dot(pv);
      if (Math.abs(det) < 1e-12) continue;
      tv.set(o.x - m.pos[a * 3], o.y - m.pos[a * 3 + 1], o.z - m.pos[a * 3 + 2]);
      const u = tv.dot(pv) / det;
      if (u < 0 || u > 1) continue;
      qv.crossVectors(tv, e1);
      const v = dir.dot(qv) / det, t = e2.dot(qv) / det;
      if (v < 0 || u + v > 1 || t <= 0) continue;
      hits.push([t, k]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    const d = this.drawOf(n), tried = new Set<number>();
    let pieces = 0;
    for (const [, hk] of hits) {
      if (pieces >= 8 || tried.has(m.id[hk])) continue;
      pieces++;
      const ids = this.piece(m.id[hk], 1, 180), seen = new Set<number>(), p: number[] = [];
      for (const t of ids) tried.add(t);
      for (const t of ids) {
        const k = d[t] ?? -1;
        if (k < 0) continue;
        for (let c = 0; c < 3; c++) {
          const v = m.idx[k * 3 + c];
          if (seen.has(v)) continue;
          seen.add(v);
          p.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
        }
      }
      const w = fitRim(p);
      if (w) return w;
    }
    return null;
  }

  /** what is under (`cx`, `cy`) to snap to: a vertex within 10 px, an edge's middle within 7, an edge within 7 (the visible
   *  ones, of the triangles under the pointer, and the editor's lines; `loose`: their middles too, which have no point of
   *  a triangle to be made from) */
  snap(cx: number, cy: number, want: { verts: boolean; edges: boolean; mid: boolean; loose: boolean }): Snap | null {
    const n = this.nearNow(), T = this.topo();
    if (!n || !T) return null;
    const d = this.drawOf(n), vs = new Set<number>(), es = new Set<number>();
    for (const t of this.under(cx, cy, 12).ids) {
      const k = d[t] ?? -1;
      if (k < 0) continue;
      for (let c = 0; c < 3; c++) { const a = T.vOf[k * 3 + c], b = T.vOf[k * 3 + (c + 1) % 3]; vs.add(a); const e = T.edgeOf(a, b); if (e >= 0) es.add(e); }
    }
    for (const e of T.looseEdges) { es.add(e); vs.add(T.edges[e].a); vs.add(T.edges[e].b); }
    const at = new Map<number, { x: number; y: number; w: number }>(), p = new THREE.Vector3();
    const scr = (v: number) => { let s = at.get(v); if (!s) { s = this.screenOf(vpos(T, v, p)); at.set(v, s); } return s; };
    if (want.verts) {
      let best = -1, bd = 100;
      for (const v of vs) { const s = scr(v), dd = (s.x - cx) ** 2 + (s.y - cy) ** 2; if (dd < bd) { bd = dd; best = v; } }
      if (best >= 0) return { kind: 'vertex', v: best, pos: vpos(T, best), of: T };
    }
    if (!want.edges) return null;
    let best: Snap | null = null, bd = 49;
    for (const e of es) {
      const E = T.edges[e];
      if (hidden(T, e) || (!E.tris.length && !want.loose)) continue;
      const a = scr(E.a), b = scr(E.b), dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1) continue;
      let s = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / L2));
      const dd = (a.x + dx * s - cx) ** 2 + (a.y + dy * s - cy) ** 2;
      if (dd >= bd) continue;
      bd = dd;
      const mid = want.mid && Math.abs(s - 0.5) * Math.sqrt(L2) < 7;
      if (mid) s = 0.5;
      // (the picture's s as the edge's own: perspective)
      const t = mid ? 0.5 : (s / b.w) / ((1 - s) / a.w + s / b.w);
      best = { kind: 'edge', e, s: t, pos: vpos(T, E.a).lerp(vpos(T, E.b), t), mid, of: T };
    }
    return best;
  }

  /** the ray through (`cx`, `cy`) of the picture last drawn, in the car's frame */
  rayAt(cx: number, cy: number): THREE.Ray {
    const { w, h } = this.last, rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((cx / w) * 2 - 1, 1 - (cy / h) * 2), this.camera);
    this.turned.updateMatrixWorld(true);
    return rc.ray.applyMatrix4(this.turned.matrixWorld.clone().invert());
  }

  /** the near level's drawn triangle under (`cx`, `cy`) (`r`: or the nearest within that many pixels), where the pointer's
   *  ray meets its plane and the way it faces (its corners' turn), in the car's frame (null: none there) */
  surfaceAt(cx: number, cy: number, r = 0): { id: number; k: number; at: THREE.Vector3; n: THREE.Vector3 } | null {
    const nr = this.nearNow();
    if (!nr) return null;
    const id = this.under(cx, cy, 0).ids[0] ?? (r > 0 ? this.under(cx, cy, r).ids[0] : undefined);
    const k = id === undefined ? -1 : this.drawOf(nr)[id] ?? -1;
    if (k < 0) return null;
    // (with panels open the triangle is met where it is drawn; the place is given back on it as it is shut, where every
    // record is kept: a handle clicked on an open door is the shut door's)
    const m = nr.mesh, o = this.openNow(nr);
    const P = (pos: ArrayLike<number>, c: number) => new THREE.Vector3().fromArray(pos, m.idx[k * 3 + c] * 3);
    const face = (pos: ArrayLike<number>) => { const a = P(pos, 0), b = P(pos, 1), c = P(pos, 2); return { a, b, c, n: new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)) }; };
    const f = face(o ? o.pos : m.pos);
    if (f.n.lengthSq() < 1e-20) return null;
    f.n.normalize();
    const ray = this.rayAt(cx, cy), dn = ray.direction.dot(f.n);
    const at = Math.abs(dn) > 1e-6 ? ray.at(f.a.clone().sub(ray.origin).dot(f.n) / dn, new THREE.Vector3()) : f.a.clone();
    if (!o) return { id, k, at, n: f.n };
    const bc = new THREE.Triangle(f.a, f.b, f.c).getBarycoord(at, new THREE.Vector3()) ?? new THREE.Vector3(1, 0, 0), s = face(m.pos);
    return { id, k, at: s.a.multiplyScalar(bc.x).addScaledVector(s.b, bc.y).addScaledVector(s.c, bc.z), n: s.n.normalize() };
  }

  /** triangles `ids` as the near level shown draws them (their places in its lists; those not drawn left out) */
  asDrawn(ids: readonly number[]): number[] {
    const n = this.nearNow();
    if (!n) return [];
    const d = this.drawOf(n), out: number[] = [];
    for (const t of ids) { const k = d[t] ?? -1; if (k >= 0) out.push(k); }
    return out;
  }

  /** how many metres a pixel of the picture is at point `p` of the car's frame (at its distance along the view) */
  pixelSize(p: THREE.Vector3): number {
    return (2 * Math.max(1e-3, this.screenOf(p).w) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.last.h;
  }

  /** the vertices of the triangles seen in a box of the picture, inside it */
  vertsIn(rect: [number, number, number, number]): number[] {
    const n = this.nearNow(), T = this.topo();
    if (!n || !T) return [];
    const [x0, x1] = [Math.min(rect[0], rect[2]), Math.max(rect[0], rect[2])], [y0, y1] = [Math.min(rect[1], rect[3]), Math.max(rect[1], rect[3])];
    const d = this.drawOf(n), vs = new Set<number>(), p = new THREE.Vector3();
    for (const t of this.under(0, 0, 0, rect).ids) { const k = d[t] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) vs.add(T.vOf[k * 3 + c]); }
    for (const e of T.looseEdges) { vs.add(T.edges[e].a); vs.add(T.edges[e].b); }
    return [...vs].filter((v) => { const s = this.screenOf(vpos(T, v, p)); return s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; });
  }

  /** the visible edges, the editor's lines and every vertex, made again with the model */
  private baseMarks(T: Topo, open: Float32Array | null = null): void {
    if (this.marksOf !== T || this.marksOpen !== open) {
      // (made again with the model, and as panels open or shut: the visible edges, the editor's lines, every vertex. With
      // panels open, each where its triangles are drawn: an edge on a door's seam twice, on the door and on the body)
      this.marksOf = T;
      this.marksOpen = open;
      const vis: number[] = [], lo: number[] = [], dots: number[] = [], idx = T.mesh.idx;
      // (vertex v's place on drawn triangle k, opened)
      const at = (k: number, v: number, out: number[]): void => {
        for (let c = 0; c < 3; c++) if (T.vOf[k * 3 + c] === v) { const i = idx[k * 3 + c] * 3; out.push(open![i], open![i + 1], open![i + 2]); return; }
        out.push(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]);
      };
      const seen: number[] = [], same = (q: number[], o: number): boolean => {
        for (let j = 0; j < o; j += 6) if (Math.abs(q[j] - q[o]) + Math.abs(q[j + 1] - q[o + 1]) + Math.abs(q[j + 2] - q[o + 2]) + Math.abs(q[j + 3] - q[o + 3]) + Math.abs(q[j + 4] - q[o + 4]) + Math.abs(q[j + 5] - q[o + 5]) < 1e-4) return true;
        return false;
      };
      T.edges.forEach((E, e) => {
        if (hidden(T, e)) return;
        if (!E.tris.length || !open) {
          (E.tris.length ? vis : lo).push(T.vp[E.a * 3], T.vp[E.a * 3 + 1], T.vp[E.a * 3 + 2], T.vp[E.b * 3], T.vp[E.b * 3 + 1], T.vp[E.b * 3 + 2]);
          return;
        }
        seen.length = 0;
        for (const k of E.tris) {
          const o = seen.length;
          at(k, E.a, seen); at(k, E.b, seen);
          if (o && same(seen, o)) seen.length = o;
        }
        for (const x of seen) vis.push(x);
      });
      for (const [m, a] of [[this.edgeLines, vis], [this.looseLines, lo]] as const) { m.geometry.dispose(); m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
      for (let v = 0; v < T.nV; v++) {
        if (!T.vEdges[v].length) continue;
        if (!open || !T.vTris[v].length) { dots.push(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]); continue; }
        // (a vertex on a seam: one dot on each side of it once opened)
        const o = dots.length, q: number[] = [];
        for (const k of T.vTris[v]) {
          q.length = 0; at(k, v, q);
          let dup = false;
          for (let j = o; j < dots.length; j += 3) if (Math.abs(dots[j] - q[0]) + Math.abs(dots[j + 1] - q[1]) + Math.abs(dots[j + 2] - q[2]) < 1e-4) { dup = true; break; }
          if (!dup) dots.push(q[0], q[1], q[2]);
        }
      }
      this.dots.geometry.dispose();
      this.dots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    }
  }
  private marksOpen: Float32Array | null = null;

  /** the marks of vertices `verts` and edges `edges` selected (made when the selection or the model changes) */
  markPath(verts: readonly number[], edges: readonly number[]): void {
    const T = verts.length || edges.length ? this.topo() : null;
    const sv = T ? verts.filter((v) => v < T.nV) : [], se = T ? edges.filter((e) => e < T.edges.length) : [];
    this.selDots.geometry.dispose();
    this.selDots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sv.flatMap((v) => [T!.vp[v * 3], T!.vp[v * 3 + 1], T!.vp[v * 3 + 2]]), 3));
    const sl = se.flatMap((e) => { const E = T!.edges[e]; return [T!.vp[E.a * 3], T!.vp[E.a * 3 + 1], T!.vp[E.a * 3 + 2], T!.vp[E.b * 3], T!.vp[E.b * 3 + 1], T!.vp[E.b * 3 + 2]]; });
    this.selLines.geometry.dispose();
    this.selLines.geometry = new LineSegmentsGeometry();
    if (sl.length) (this.selLines.geometry as LineSegmentsGeometry).setPositions(sl);
    this.pathMarks = { verts: sv.length > 0, edges: sl.length > 0 };
  }
  private pathMarks = { verts: false, edges: false };

  /** the triangles with a face of several (an add made one face of them) that triangle `t0` is in: its face's ids */
  faceIds(t0: number): number[] {
    const n = this.nearNow();
    if (!n) return [t0];
    const k = this.drawOf(n)[t0] ?? -1, f = k >= 0 ? n.mesh.face[k] : -1;
    if (f < 0) return [t0];
    const out: number[] = [];
    n.mesh.face.forEach((x, j) => { if (x === f) out.push(n.mesh.id[j]); });
    return out;
  }

  // ---- what is under the pointer

  /** the ids under the pixels of the picture last drawn: within `r` of (`cx`, `cy`) (one pixel where `r` is 0), or in
   *  the rectangle `rect` (x0, y0, x1, y1); the nearest along each pixel's ray. And the plates hit (0 front, 1 rear) */
  under(cx: number, cy: number, r: number, rect?: [number, number, number, number]): { ids: number[]; plates: number[] } {
    const n = this.nearNow(), { w, h } = this.last;
    if (!n) return { ids: [], plates: [] };
    const [ax, ay, bx, by] = rect ? [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])] : [cx - r, cy - r, cx + r, cy + r];
    const x0 = Math.max(0, Math.floor(ax)), y0 = Math.max(0, Math.floor(ay));
    const rw = Math.min(w, Math.floor(bx) + 1) - x0, rh = Math.min(h, Math.floor(by) + 1) - y0;
    if (rw <= 0 || rh <= 0) return { ids: [], plates: [] };
    // (panels open: what is under the pointer is the car as it is drawn, a door's inside too)
    const o = this.openNow(n);
    this.pickMesh.geometry = o ? o.g : n.edited;
    this.pickMesh.material.side = o ? THREE.DoubleSide : THREE.FrontSide;
    this.pickPlates.geometry = n.plates ?? new THREE.BufferGeometry();
    this.pickPlates.visible = !!n.plates;
    this.pickTurned.rotation.y = this.turn;
    this.pickTurned.updateMatrixWorld(true);
    this.pickTarget.setSize(rw, rh);
    this.camera.setViewOffset(w, h, x0 - this.shift(), y0, rw, rh);
    const r0 = this.renderer.getRenderTarget(), cc = this.renderer.getClearColor(new THREE.Color()), ca = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.pickScene, this.camera);
    this.renderer.setRenderTarget(r0);
    this.renderer.setClearColor(cc, ca);
    this.frame(w, h);
    const buf = new Uint8Array(rw * rh * 4);
    this.renderer.readRenderTargetPixels(this.pickTarget, 0, 0, rw, rh, buf);
    const m = n.mesh, inc = (n.inc ??= incident(m.idx, m.pos.length / 3)), pos = o ? o.pos : m.pos;
    const inv = this.pickTurned.matrixWorld.clone().invert(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const ids = new Set<number>(), plates = new Set<number>();
    for (let j = 0; j < rh; j++) {
      for (let i = 0; i < rw; i++) {
        const px = x0 + i + 0.5, py = y0 + (rh - 1 - j) + 0.5;
        if (!rect && r > 0 && (px - cx) ** 2 + (py - cy) ** 2 > r * r) continue;
        const o = (j * rw + i) * 4, id = buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16);
        if (!id) continue;
        if (id - 1 >= PLATE_BASE) { plates.add(((id - 1 - PLATE_BASE) / 4) | 0); continue; }
        ray.setFromCamera(ndc.set((px / w) * 2 - 1, 1 - (py / h) * 2), this.camera);
        ray.ray.applyMatrix4(inv);
        let best = Infinity, bt = -1;
        for (let k = inc.off[id - 1]; k < inc.off[id]; k++) {
          const t = inc.list[k], dd = hit(pos, m.idx, t, ray.ray.origin, ray.ray.direction);
          if (dd < best) { best = dd; bt = t; }
        }
        if (bt >= 0 && m.id[bt] >= 0) ids.add(m.id[bt]);
      }
    }
    // (which plates are shown, by their order among those on)
    const on = (n.edits?.plates ?? []).map((p, k) => (p.on ? k : -1)).filter((k) => k >= 0);
    return { ids: [...ids], plates: [...plates].map((k) => on[k]).filter((k) => k !== undefined) };
  }

  /** the piece triangle `t0` is part of (what is joined to it as drawn), of it only what is within `tol` of its colour
   *  (0 .. 1; 1 all of it) and reached without crossing an edge sharper than `crease` degrees (180: any). A piece of a
   *  triangle or two (a flat-shaded model's triangles share no corners) grows over the surfaces touching it of the same
   *  part */
  piece(t0: number, tol: number, crease: number): number[] {
    const own = this.grow(t0, tol, crease, false);
    return own.length > 2 ? own : this.grow(t0, tol, crease, true);
  }

  private grow(t0: number, tol: number, crease: number, weld: boolean): number[] {
    const n = this.nearNow();
    if (!n) return [];
    const m = n.mesh, k0 = this.drawOf(n)[t0];
    if (k0 === undefined || k0 < 0) return [];
    const idx = m.idx, pos = m.pos, pm = m.pm, col = m.col;
    const wl = weld ? (n.weld ??= welded(m)) : null, inc = wl ? wl.inc : (n.inc ??= incident(m.idx, m.pos.length / 3));
    const at = (v: number) => (wl ? wl.id[v] : v), part0 = pm[idx[k0 * 3] * 2] & 31;
    const nt = idx.length / 3, seen = new Uint8Array(nt), queue = new Int32Array(nt);
    const rgb = (t: number, c: number) => (col[idx[t * 3] * 4 + c] + col[idx[t * 3 + 1] * 4 + c] + col[idx[t * 3 + 2] * 4 + c]) / 3;
    const fn = (t: number, o: THREE.Vector3) => {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
      return o.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2])
        .cross(new THREE.Vector3(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2])).normalize();
    };
    const c0 = [rgb(k0, 0), rgb(k0, 1), rgb(k0, 2)], lim = tol * 255, cosK = Math.cos(THREE.MathUtils.degToRad(Math.min(180, crease)));
    const na = new THREE.Vector3(), nb = new THREE.Vector3();
    let head = 0, tail = 0;
    queue[tail++] = k0; seen[k0] = 1;
    while (head < tail) {
      const t = queue[head++];
      if (crease < 180) fn(t, na);
      for (let c = 0; c < 3; c++) {
        const v = at(idx[t * 3 + c]);
        for (let k = inc.off[v]; k < inc.off[v + 1]; k++) {
          const u = inc.list[k];
          if (seen[u] || m.id[u] < 0 || (wl && (pm[idx[u * 3] * 2] & 31) !== part0)) continue;
          if (tol < 1 && (Math.abs(rgb(u, 0) - c0[0]) > lim || Math.abs(rgb(u, 1) - c0[1]) > lim || Math.abs(rgb(u, 2) - c0[2]) > lim)) continue;
          if (crease < 180 && fn(u, nb).dot(na) < cosK) continue;
          seen[u] = 1;
          queue[tail++] = u;
        }
      }
    }
    return Array.from(queue.subarray(0, tail), (k) => m.id[k]);
  }

  /** every id that is drawn as `part` (as the triangle `t0` is, where `part` is null) */
  ofPart(part: number | null, t0 = -1): number[] {
    const n = this.nearNow();
    if (!n) return [];
    const m = n.mesh, k0 = t0 >= 0 ? this.drawOf(n)[t0] : -1;
    const want = part ?? (k0 >= 0 ? m.pm[m.idx[k0 * 3] * 2] & 31 : -1), out: number[] = [];
    for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0 && (m.pm[m.idx[k * 3] * 2] & 31) === want) out.push(m.id[k]);
    return out;
  }

  /** the wheels' triangles: of an axle (0 front, 1 rear; null both), a side (1 the right, -1 the left; null both) */
  ofWheels(axle: number | null, side: number | null): number[] {
    const n = this.nearNow();
    if (!n) return [];
    const m = n.mesh, out: number[] = [];
    for (let k = 0; k < m.id.length; k++) {
      if (m.id[k] < 0) continue;
      let ok = true, z = 0;
      for (let c = 0; c < 3; c++) {
        const v = m.idx[k * 3 + c], b = m.pm[v * 2];
        if (b < 128 || (axle !== null && ((b >> 5) & 3) !== axle)) { ok = false; break; }
        z += m.pos[v * 3 + 2];
      }
      if (ok && (side === null || Math.sign(z) === side)) out.push(m.id[k]);
    }
    return out;
  }

  /** the wheel triangle `id` is part of (0 front left, 1 front right, 2 rear left, 3 rear right), or -1 */
  wheelAt(id: number): number {
    const n = this.nearNow(), k = n ? this.drawOf(n)[id] ?? -1 : -1;
    if (!n || k < 0) return -1;
    const m = n.mesh, v = m.idx[k * 3], b = m.pm[v * 2];
    if (b < 128 || ((b >> 5) & 3) > 1) return -1;
    let z = 0;
    for (let c = 0; c < 3; c++) z += m.pos[m.idx[k * 3 + c] * 3 + 2];
    return ((b >> 5) & 3) * 2 + (z > 0 ? 1 : 0);
  }

  /** what the triangles `ids` are now, as drawn (the packer's guess, or the part set here): how many of each part, most
   *  first */
  partsNow(ids: readonly number[]): { part: number; n: number }[] {
    const n = this.nearNow();
    if (!n) return [];
    const d = this.drawOf(n), m = n.mesh, count = new Map<number, number>();
    for (const t of ids) {
      const k = d[t] ?? -1;
      if (k < 0) continue;
      const p = m.pm[m.idx[k * 3] * 2] & 31;
      count.set(p, (count.get(p) ?? 0) + 1);
    }
    return [...count].map(([part, c]) => ({ part, n: c })).sort((a, b) => b.n - a.n);
  }

  /** a drawn triangle's panel as the Panels view shows it (src/editor/carPanels.ts PANEL_KINDS' ids; 0 the body, the
   *  wheels with it) */
  private panelAt(m: CarMesh, k: number): number {
    const v = m.idx[k * 3];
    return panelOf(m.pm[v * 2], m.col[v * 4 + 3]);
  }

  /** every id drawn in panel `pid` (0: the body) */
  ofPanel(pid: number): number[] {
    const n = this.nearNow();
    if (!n) return [];
    const m = n.mesh, out: number[] = [];
    for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0 && this.panelAt(m, k) === pid) out.push(m.id[k]);
    return out;
  }

  /** what the triangles `ids` are now, as drawn: how many in each panel (0 the body), most first */
  panelsNow(ids: readonly number[]): { panel: number; n: number }[] {
    const n = this.nearNow();
    if (!n) return [];
    const d = this.drawOf(n), m = n.mesh, count = new Map<number, number>();
    for (const t of ids) {
      const k = d[t] ?? -1;
      if (k < 0) continue;
      const p = this.panelAt(m, k);
      count.set(p, (count.get(p) ?? 0) + 1);
    }
    return [...count].map(([panel, c]) => ({ panel, n: c })).sort((a, b) => b.n - a.n);
  }

  /** how many of the car's triangles each panel has now, by its id (0 the body) */
  panelCounts(): number[] {
    const n = this.nearNow(), out = new Array<number>(8).fill(0);
    if (!n) return out;
    const m = n.mesh;
    for (let k = 0; k < m.id.length; k++) if (m.id[k] >= 0) out[this.panelAt(m, k)]++;
    return out;
  }

  /** every id drawn */
  allIds(): number[] { return Array.from(this.nearNow()?.mesh.id ?? []).filter((t) => t >= 0); }

  /** the selection's mark taken off the picture while its look is chosen (the look shows as it will be), or back */
  markClear(on: boolean): void { (this.hl.material as THREE.MeshBasicMaterial).opacity = on ? 0 : 0.55; }

  /** the triangles selected, marked over the picture (none: null) */
  highlight(ids: readonly number[] | null): void {
    const n = this.nearNow();
    this.hl.visible = false;
    if (!n || !ids?.length) { this.hl.geometry = this.noMarks; return; }
    const d = this.drawOf(n), src = n.mesh.idx, index = n.marks.index!, out = index.array as Uint32Array;
    let k = 0;
    for (const t of ids) { const j = d[t] ?? -1; if (j >= 0 && k + 3 <= out.length) { out[k++] = src[j * 3]; out[k++] = src[j * 3 + 1]; out[k++] = src[j * 3 + 2]; } }
    index.clearUpdateRanges();
    index.addUpdateRange(0, Math.max(k, 1));
    index.needsUpdate = true;
    n.marks.setDrawRange(0, k);
    this.hl.geometry = n.marks;
    this.hl.visible = k > 0;
  }

  /** the middle of the triangles `ids` (the car's frame) */
  centreOf(ids: readonly number[]): THREE.Vector3 | null {
    const n = this.nearNow();
    if (!n || !ids.length) return null;
    const d = this.drawOf(n), m = n.mesh, b = new THREE.Box3(), v = new THREE.Vector3();
    for (const t of ids) {
      const k = d[t] ?? -1;
      if (k < 0) continue;
      for (let c = 0; c < 3; c++) { const i = m.idx[k * 3 + c] * 3; b.expandByPoint(v.set(m.pos[i], m.pos[i + 1], m.pos[i + 2])); }
    }
    return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
  }

  // ---- the gizmo

  /** the editor's gizmo (`mode`) on the triangles `ids`, or on plate `plate`; null: none */
  attach(mode: 'translate' | 'rotate' | 'scale' | null, ids: readonly number[] | null, plate: number | null, verts: readonly number[] | null = null): void {
    if (this.gizmo.dragging) return;
    const n = this.nearNow(), p = plate !== null ? n?.edits?.plates?.[plate] : null, T = verts?.length ? this.topo() : null;
    let at = p ? p.at : ids?.length ? this.centreOf(ids) : null;
    if (!at && T && verts?.length) { at = new THREE.Vector3(); for (const v of verts) at.add(vpos(T, v)); at.divideScalar(verts.length); }
    if (!mode || !n || !at) { this.detach(); return; }
    this.proxy.position.copy(at);
    this.proxy.quaternion.copy(p ? p.q : new THREE.Quaternion());
    this.proxy.scale.set(1, 1, 1);
    this.proxy.updateMatrix();
    this.gz = p ? { kind: 'plate', k: plate!, start: { ...p, at: p.at.clone(), q: p.q.clone() } }
      : ids?.length ? { kind: 'ids', ids: [...ids], start: this.proxy.matrix.clone() } : { kind: 'verts', ids: [...verts!], start: this.proxy.matrix.clone() };
    this.gizmo.setMode(mode);
    this.gizmo.showX = this.gizmo.showY = this.gizmo.showZ = true;
    if (this.gizmo.object !== this.proxy) this.gizmo.attach(this.proxy);
    this.gizmo.enabled = true;
    this.gizmo.getHelper().visible = true;
  }

  detach(): void {
    if (this.gizmo.dragging) return;
    this.gizmo.detach();
    this.gizmo.enabled = false;
    this.gizmo.getHelper().visible = false;
    this.gz = null;
    this.hingeDraft = null;
  }

  /** the gizmo on panel `name`'s hinge, to move where it turns about (Open on: the panel swings about it as it is
   *  dragged); on the side of the car the camera is on, for a panel with two. False: it has no such panel */
  attachHinge(name: string): boolean {
    if (this.gizmo.dragging) return true;
    const n = this.nearNow(), sh = this.shown, full = n && sh ? this.hingesHere(n, sh.slot)?.full : null;
    const i = PANEL_KINDS.findIndex((k) => k.name === name);
    if (!n || !sh || !full || i < 0) { this.detach(); return false; }
    const side = this.eye().z < 0 ? 0 : 1, row = [full[i * 2 + side], full[i * 2 + 1 - side]].find((r) => r[4] !== 0);
    if (!row) { this.detach(); return false; }
    const e = this.editsBy.get(sh.slot);
    this.proxy.position.set(row[1], row[2], row[3]);
    this.proxy.quaternion.identity();
    this.proxy.scale.set(1, 1, 1);
    this.proxy.updateMatrix();
    this.gz = { kind: 'hinge', name, whole: hingeWhole(name, hingeOf(name, e?.outlines ?? this.p?.recs[sh.slot]?.outlines, e?.hinges)), start: this.proxy.matrix.clone() };
    this.gizmo.setMode('translate');
    this.gizmo.showX = this.gizmo.showY = this.gizmo.showZ = true;
    if (this.gizmo.object !== this.proxy) this.gizmo.attach(this.proxy);
    this.gizmo.enabled = true;
    this.gizmo.getHelper().visible = true;
    return true;
  }

  /** panel `name`'s hinge as Open has it now (a row of the hinges' table, src/editor/carPanels.ts panelHinges: kind,
   *  where it turns about, its angle ...), on its left where it has one there; null: no such panel */
  hingePlace(name: string): number[] | null {
    const n = this.nearNow(), sh = this.shown, full = n && sh ? this.hingesHere(n, sh.slot)?.full : null;
    const i = PANEL_KINDS.findIndex((k) => k.name === name);
    return (full && i >= 0 ? [full[i * 2], full[i * 2 + 1]].find((r) => r[4] !== 0) : null) ?? null;
  }

  /** where the gizmo has a hinge: as its record keeps it (a sided panel's z its distance out) */
  private hingeAt(whole: boolean): number[] {
    const q = this.proxy.position, r = (x: number) => Math.round(x * 1e4) / 1e4;
    return [r(q.x), r(q.y), r(whole ? q.z : Math.abs(q.z))];
  }

  /** whether the pointer is on the gizmo (a press there is its drag) */
  get gizmoActive(): boolean { return this.gizmo.enabled && (this.gizmo.axis !== null || this.gizmo.dragging); }

  /** the gizmo's transform since it was taken hold of, in the car's frame */
  private delta(): THREE.Matrix4 {
    this.proxy.updateMatrix();
    return this.proxy.matrix.clone().multiply((this.gz as { start: THREE.Matrix4 }).start.clone().invert());
  }

  private dragged(on: boolean): void {
    const g = this.gz, n = this.nearNow(), sh = this.shown;
    if (!g || !n || !sh) return;
    if (g.kind === 'hinge') {
      if (!on) this.onGizmo?.({ kind: 'hinge', name: g.name, at: this.hingeAt(g.whole) });
      return;
    }
    if (on) {
      if (g.kind === 'plate') return;
      // (the triangles on vertices of their own, which then follow the gizmo as it is dragged; the vertices' corners on
      // vertices of their own, the same)
      const T = g.kind === 'verts' ? this.topo() : null;
      // (the vertices' corners as they are before the drag: what the move, once let go, moves)
      if (g.kind === 'verts') g.corners = T ? cornersAt(T, g.ids) : [];
      const extra: GeoOp = g.kind === 'ids' ? { op: OP.MOVE, ids: g.ids } : { op: OP.VMOVE, ids: [], corners: g.corners, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] };
      const rebuilt = this.build(sh.slot, n.base, n.len, n.moto, extra);
      this.freeNear(n, true);
      this.nears.set(sh.slot, rebuilt);
      const d = this.drawOf(rebuilt), m = rebuilt.mesh, vs = new Set<number>();
      if (g.kind === 'ids') { for (const t of g.ids) { const k = d[t] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) vs.add(m.idx[k * 3 + c]); } }
      else if (T) {
        // (by place: the triangles with a part set have vertices of their own there too)
        const key = (x: number, y: number, z: number) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
        const at = new Set(g.ids.map((v) => key(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2])));
        for (let i = 0; i < m.idx.length; i++) { const v = m.idx[i]; if (!vs.has(v) && at.has(key(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]))) vs.add(v); }
      }
      g.verts = Uint32Array.from(vs).sort();
      g.pos0 = new Float32Array(g.verts.length * 3);
      g.nrm0 = new Int8Array(g.verts.length * 3);
      g.verts.forEach((v, i) => { for (let c = 0; c < 3; c++) { g.pos0![i * 3 + c] = m.pos[v * 3 + c]; g.nrm0![i * 3 + c] = m.nrm[v * 3 + c]; } });
      if (g.kind === 'ids') this.highlight(g.ids); else { this.selDots.visible = this.selLines.visible = this.edgeLines.visible = this.looseLines.visible = this.dots.visible = false; }
      return;
    }
    if (g.kind !== 'plate') {
      const e = this.delta().elements;
      // (three rows of four, as carMesh.ts keeps a move)
      const m = [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
      this.onGizmo?.(g.kind === 'ids' ? { kind: 'ids', m } : { kind: 'verts', m, corners: g.corners ?? [] });
    } else {
      const s = g.start, sc = this.proxy.scale;
      this.onGizmo?.({ kind: 'plate', k: g.k, plate: { on: s.on, at: this.proxy.position.clone(), q: this.proxy.quaternion.clone(), w: Math.max(0.05, s.w * Math.abs(sc.z)), h: Math.max(0.02, s.h * Math.abs(sc.y)) } });
    }
  }

  private moved(): void {
    const g = this.gz, n = this.nearNow(), sh = this.shown;
    if (!g || !n || !sh) return;
    if (g.kind === 'hinge') {
      // (the panel swings about where the gizmo is: the table made again as it moves, draw's care)
      const own = this.editsBy.get(sh.slot)?.hinges ?? null;
      this.hingeDraft = { ...(own ?? {}), [g.name]: { ...own?.[g.name], at: this.hingeAt(g.whole) } };
      return;
    }
    if (g.kind === 'plate') {
      // (the plate made again where the gizmo has it: four vertices)
      const atlas = this.p?.json.atlas, plates = [...(n.edits?.plates ?? [])];
      const s = g.start, sc = this.proxy.scale;
      plates[g.k] = { on: s.on, at: this.proxy.position.clone(), q: this.proxy.quaternion.clone(), w: Math.max(0.05, s.w * Math.abs(sc.z)), h: Math.max(0.02, s.h * Math.abs(sc.y)) };
      n.plates?.dispose();
      n.plates = atlas ? geometryOf(plateMesh(plates, atlas), sh.slot, n.len) : null;
      return;
    }
    if (!g.verts || !g.pos0 || !g.nrm0) return;
    const d = this.delta(), nm = new THREE.Matrix3().getNormalMatrix(d), v = new THREE.Vector3(), m = n.mesh;
    g.verts.forEach((w, i) => {
      v.set(g.pos0![i * 3], g.pos0![i * 3 + 1], g.pos0![i * 3 + 2]).applyMatrix4(d);
      m.pos[w * 3] = v.x; m.pos[w * 3 + 1] = v.y; m.pos[w * 3 + 2] = v.z;
      v.set(g.nrm0![i * 3], g.nrm0![i * 3 + 1], g.nrm0![i * 3 + 2]).applyMatrix3(nm).normalize().multiplyScalar(127);
      m.nrm[w * 3] = Math.round(v.x); m.nrm[w * 3 + 1] = Math.round(v.y); m.nrm[w * 3 + 2] = Math.round(v.z);
    });
    const P = n.edited.attributes.position as THREE.BufferAttribute, N = n.edited.attributes.normal as THREE.BufferAttribute;
    const lo = g.verts[0], hi = g.verts[g.verts.length - 1];
    for (const A of [P, N]) { A.clearUpdateRanges(); A.addUpdateRange(lo * 3, (hi - lo + 1) * 3); A.needsUpdate = true; }
  }

  // ---- the driver

  /** the drivers (the street's people's near levels and their programs, seated: src/npc/driver.ts), made the first
   *  time they are asked for; false: they cannot be (no pose in the pack) */
  loadDriver(): Promise<boolean> {
    return (this.drvLoad ??= (async () => {
      await this.ready();
      const p = this.p!, j = (p.json as unknown as { driver?: DriverJson }).driver;
      if (!j) return false;
      const ppl = await loadPeople(this.root, 0, 4, 2, true, false, 2, false);
      const data = driverData(j, p.cabin.seat, Array.from({ length: N_MODEL }, (_, m) => p.recs[m]?.grips?.wheel ?? null), true, ppl.fingerRest);
      if (!data) return false;
      const mk = (m: THREE.Material) => {
        const f = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); Object.assign(sh.uniforms, this.own); };
        return m;
      };
      const meshes = { m: [] as THREE.Mesh[], f: [] as THREE.Mesh[] };
      (['m', 'f'] as const).forEach((sex, k) => {
        const v = ppl.names.indexOf(DRIVERS[sex]);
        if (v < 0 || !ppl.lods[v][0]) return;
        const geo = driverGeometry(ppl.lods[v][0]!, ppl.cuts[v]?.[0] ?? null, true);
        const parts: [THREE.InstancedBufferGeometry, THREE.Material][] = [[geo.body, mk(driverMaterial(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look), data, k, p.cabin))]];
        if (geo.cut) parts.push([geo.cut, mk(driverMaterial(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look, true), data, k, p.cabin))]);
        for (const [g, mat] of parts) {
          started(g);
          const mesh = new THREE.Mesh(g, mat);
          mesh.frustumCulled = false;
          mesh.visible = false;
          this.scene.add(mesh);
          meshes[sex].push(mesh);
        }
      });
      this.drv = { data, meshes };
      return true;
    })());
  }

  /** a car's driver posed again (src/npc/driver.ts poseDriver: [seat x, y, z, recline, the wheel forward, up, the grip];
   *  null: as packed) */
  poseDriver(slot: number, a: readonly number[] | null): void {
    if (this.drv) poseDriver(this.drv.data, slot, a);
  }

  /** where the packer seats a car's driver (its hip point, the vehicle's frame), null: it has none */
  seatOf(slot: number): [number, number, number] | null {
    const s = this.drv?.data.seat0 ?? this.p?.cabin.seat;
    return s && s[slot * 4 + 3] > 0.5 ? [s[slot * 4], s[slot * 4 + 1], s[slot * 4 + 2]] : null;
  }

  // ---- drawing

  /** draw what is shown in `look`, at `w` x `h` pixels */
  draw(look: CarLook, w: number, h: number): void {
    const p = this.p, m = this.mats, sh = this.shown;
    if (!p || !m || !sh) return;
    const rec = p.recs[sh.slot], n = sh.level === 0 ? this.nears.get(sh.slot) : null, s = sh.level ? this.made.get(`${sh.slot}:${sh.level}`) : null;
    if (!rec || (!n && !s)) return;
    this.last = { w, h };
    // (the parts explorer: the level as packed where the editor keeps an uncut copy, its panels as they are set, and the
    // parts chosen alone)
    // (Edit's Open: the copy here, its panels as designated now, opened about hinges made from it)
    const here = this.openMask !== 0 && !!n;
    const hh = n ? this.hingesHere(n, sh.slot) : (this.hereBack(), null);
    const ht = here ? hh?.table ?? null : null;
    const og = here && ht ? this.openedOf(n, ht) : null;
    const ex = this.explore, open = here ? !!ht : ex.open.some((x) => x > 0);
    const mask = here ? 0 : PART_CLASSES.reduce((a, c) => (ex.only.includes(c.id) ? a | c.bit : a), 0);
    // (the packer's preview, where one was made and is on: its seals, its doors' trim, as the game will have them)
    const pv = n && this.previewOn && !this.showParts && !this.showPanels ? this.previews.get(sh.slot)?.near : undefined;
    const nv = pv ?? (n && !here && !this.showParts && !this.showPanels && (this.packedView || open || mask) ? this.nearsView.get(sh.slot) ?? n : n);
    const alone = !!n && nv === n && !!this.onlySel?.length && !mask;
    const near = !!n, see = !!nv && look.glass && look.gloss && !!nv.glass && !mask && !alone, parts = !!n && (this.showParts || this.showPanels);
    this.body.geometry = nv ? (mask ? this.onlyOf(nv, mask) : alone ? this.aloneOf(nv, this.onlySel!) : see ? nv.body : nv.closed) : s!.body;
    this.body.material = near ? (open ? m.nearOpen : look.gloss ? m.near : m.nearPlain) : sh.level === 1 ? (look.gloss ? m.mid : m.midPlain) : m.far;
    this.body.visible = !parts;
    this.pane.visible = see && !parts;
    if (see && nv?.glass) { this.pane.geometry = nv.glass; this.pane.material = m.pane; }
    this.plates.visible = !!n?.plates && nv === n && !mask && !alone;
    if (this.drv) for (const sex of ['m', 'f'] as const) for (const mesh of this.drv.meshes[sex]) mesh.visible = near && this.showDriver === sex;
    if (n?.plates) { this.plates.geometry = n.plates; this.plates.material = look.gloss ? m.near : m.nearPlain; }
    // (the parts view, the mesh's edges, the selection and the wheels' guide: turned as the record turns the car)
    this.partsMesh.visible = parts;
    this.partsMesh.material = this.showPanels ? this.panelsMat : this.partsMat;
    // (the outlines, on the plane just outside the side of the car the camera is on: a door's is mirrored to the other)
    const eyeZ = n && this.outline ? this.eyeAt.copy(this.camera.position).applyMatrix4(this.inv.copy(this.turned.matrixWorld).invert()).z : 1;
    this.outlineView.set(n && this.outline ? this.outline.all : null, this.outline?.active ?? null, this.outline?.point ?? -1, (eyeZ >= 0 ? 1 : -1) * ((rec.wid ?? 1.8) / 2 + 0.02));
    this.gripsView.set(n && this.grips ? this.grips.all : null, this.grips?.active ?? null);
    const hk = this.hinge ? PANEL_KINDS.findIndex((k) => k.name === this.hinge) : -1;
    this.hingeView.set(hk >= 0 && hh?.full ? [hh.full[hk * 2], hh.full[hk * 2 + 1]] : null, hk >= 0 ? PANEL_KINDS[hk].colour : '#ffffff');
    // (the mesh's view: its visible edges, the hidden ones inside a face left out, as SketchUp draws them)
    this.wire.visible = false;
    if (n) { this.partsMesh.geometry = og && parts ? og.g : n.edited; this.wire.geometry = n.edited; }
    // (an open panel's inside is seen: both faces of the views' colours then)
    this.panelsMat.side = this.partsMat.side = og ? THREE.DoubleSide : THREE.FrontSide;
    const dragging = this.gz?.kind === 'verts' && this.gizmo.dragging;
    const lines = !!n && this.showLoose && n.mesh.loose.some((L) => L.alive);
    if (n && (this.showWire || this.showEdges || this.showDots || lines)) this.baseMarks(this.topo()!, og?.pos ?? null);
    // (the packer's preview has triangles of its own, cut and sealed: the editor copy's marks are not drawn over it)
    this.edgeLines.visible = !!n && !pv && (this.showWire || this.showEdges) && !dragging;
    this.looseLines.visible = lines && !dragging;
    this.dots.visible = !!n && !pv && this.showDots && !dragging;
    this.selDots.visible = !!n && this.pathMarks.verts && !dragging;
    this.selLines.visible = !!n && this.pathMarks.edges && !dragging;
    // (the marks of the faces seen only, unless seen through; the selected ones are over everything either way)
    this.occluder.visible = !!n && !this.seeThrough && (this.edgeLines.visible || this.looseLines.visible || this.dots.visible);
    if (n && this.occluder.visible) this.occluder.geometry = og ? og.g : n.edited;
    this.occluder.material.side = og ? THREE.DoubleSide : THREE.FrontSide;
    for (const mk of [this.edgeLines, this.looseLines, this.dots]) (mk.material as THREE.ShaderMaterial).uniforms.uThrough.value = this.seeThrough ? 1 : 0;
    const pr = typeof devicePixelRatio === 'number' ? Math.min(2, devicePixelRatio) : 1;
    (this.dots.material as THREE.ShaderMaterial).uniforms.uSize.value = 4 * pr;
    (this.selDots.material as THREE.ShaderMaterial).uniforms.uSize.value = 9 * pr;
    (this.selLines.material as LineMaterial).resolution.set(w, h);
    this.turned.rotation.y = this.turn;
    this.hl.visible &&= near;
    // (the selection's mark where its triangles are drawn: on the opened copy with panels open)
    if (n && this.hl.visible) {
      if (og) og.marks.setDrawRange(0, n.marks.drawRange.count);
      this.hl.geometry = og ? og.marks : n.marks;
    }
    const wr = near ? this.wheels : null;
    this.guide.visible = !!wr;
    if (wr) {
      // (ring k: axle k >> 1, the left one first; the moves' wheel at the same place is axle * 2, then the right)
      const mv = wr.moves && wr.moves.length >= 12 ? wr.moves : null;
      this.guide.children.forEach((c, k) => {
        const i = ((k >> 1) * 2 + (k & 1 ? 0 : 1)) * 3;
        c.position.set((wr.axles[k >> 1] ?? 0) + (mv?.[i] ?? 0), wr.r + (mv?.[i + 1] ?? 0), (k & 1 ? -1 : 1) * wr.track + (mv?.[i + 2] ?? 0));
        c.scale.setScalar(wr.r);
      });
    }
    // the record: here, still, turned by `turn` (the models face +X; the record's yaw turns +Z onto the way of travel)
    const d = this.life.image.data as Float32Array, yaw = this.turn + Math.PI / 2;
    d.set([0, 0, 0, yaw, 0, 0, 0, yaw]);
    const taxi = look.taxi && (p.role[sh.slot] < 2), flags = (look.brake ? 1 : 0) + (taxi ? 2 : 0) + (look.night ? 4 : 0);
    d.set([packPaint(look.paint, sh.slot, look.finish), sh.slot * 8 + flags + (open ? 512 : 0), 2000 + 0.5 + Math.max(-0.6, Math.min(0.6, look.steer)) / 1.4, 0], 8);
    // (panel slot 1's state: src/npc/layout.ts PANEL_AT)
    // (Open here: every door, lid and bumper half it has, the windows up)
    for (let k = 0; k < 16; k++) d[PANEL_AT * 4 + k] = ht ? (k >= 4 && k < 8 ? 0 : +(ht[k < 4 ? k : k - 4][4] !== 0)) : here ? 0 : ex.open[k] ?? 0;
    this.life.needsUpdate = true;
    // light: a sun from above and behind the camera's left; at night the lamps and a little sky
    this.shared.uNight.value = look.night ? 1 : 0;
    this.sun.position.copy(this.u.uSun.value).multiplyScalar(10);
    const studio = look.env === 'studio';
    this.scene.environment = this.envs[look.env] ?? this.env;
    this.scene.environmentRotation.y = look.envTurn;
    this.sun.intensity = look.night ? 0 : (studio ? 1.6 : 2.6) * look.envBright;
    this.hemi.intensity = look.night ? 0.06 : (studio ? 0.35 : 1.1) * look.envBright;
    this.rim.intensity = look.night || !studio ? 0 : 1.4 * look.envBright;
    this.scene.environmentIntensity = look.night ? 0.04 : look.envBright;
    // the camera: the whole car in view at zoom 1, a little above it, moved across by the pan
    const len = rec.len ?? 4, wid = rec.wid ?? 1.8, hgt = rec.hgt ?? 1.5;
    const r = 0.5 * Math.hypot(len, wid, hgt), aspect = w / h, room = Math.max(0.3, (w - this.inset.l - this.inset.r) / h);
    const fit = r / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) / Math.min(1, room * 0.9);
    const dist = (fit * 0.92) / Math.max(0.05, this.zoom);
    const at = this.aim.set(this.panX, hgt * 0.42 + this.panY, this.panZ).applyAxisAngle(Y_AXIS, this.turn);
    this.camera.position.set(at.x, at.y + dist * Math.sin(this.tilt), at.z + dist * Math.cos(this.tilt));
    this.camera.lookAt(at);
    this.lastDist = dist;
    this.camera.aspect = aspect;
    // (the car between the planes wherever the camera is: inside its sphere, close in)
    const dc = this.camera.position.distanceTo(this.carMid.set(0, hgt * 0.42, 0));
    this.camera.near = dc > r * 1.2 ? dc - r * 1.2 : Math.max(0.005, dist * 0.05);
    this.camera.far = dc + r * 4;
    this.frame(w, h);
    this.camera.updateMatrixWorld();
    this.ground.scale.set(len * 1.5, len * 1.5, 1);
    this.ground.position.y = 0.004;
    this.renderer.setPixelRatio(typeof devicePixelRatio === 'number' ? Math.min(2, devicePixelRatio) : 1);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  /** the near level `n` with only the parts of `mask` (PART_CLASSES' bits): its own index over the level's vertices,
   *  rewritten in place when the choice changes */
  private onlyOf(n: Near, mask: number): THREE.BufferGeometry {
    const key = String(mask), src = n.edited, idx = src.index!.array as Uint32Array | Uint16Array;
    if (n.only?.key === key) return n.only.g;
    const o = this.onlyGeom(n), pm = src.getAttribute('aPM').array as Uint8Array, col = src.getAttribute('aCol').array as Uint8Array;
    const out = o.g.index!.array as Uint32Array;
    let k = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const v = idx[t];
      if (classBits(pm[v * 2], col[v * 4 + 3]) & mask) { out[k++] = idx[t]; out[k++] = idx[t + 1]; out[k++] = idx[t + 2]; }
    }
    return this.onlyDone(o, k, key);
  }

  /** the near level `n` with only the triangles `ids` (Edit's selection), as onlyOf */
  private aloneOf(n: Near, ids: readonly number[]): THREE.BufferGeometry {
    const key = `sel${ids.length}:${ids[0]}:${ids[ids.length - 1]}:${ids[ids.length >> 1]}`;
    if (n.only?.key === key) return n.only.g;
    const o = this.onlyGeom(n), d = this.drawOf(n), src = n.mesh.idx, out = o.g.index!.array as Uint32Array;
    let k = 0;
    for (const t of ids) { const j = d[t] ?? -1; if (j >= 0 && k + 3 <= out.length) { out[k++] = src[j * 3]; out[k++] = src[j * 3 + 1]; out[k++] = src[j * 3 + 2]; } }
    return this.onlyDone(o, k, key);
  }

  private onlyDone(o: NonNullable<Near['only']>, k: number, key: string): THREE.BufferGeometry {
    o.g.setDrawRange(0, k);
    o.g.index!.needsUpdate = true;
    o.key = key;
    return o.g;
  }

  /** the near level's own geometry for the parts shown alone: its vertices, an index as long as the level's */
  private onlyGeom(n: Near): NonNullable<Near['only']> {
    const src = n.edited, idx = src.index!.array as Uint32Array | Uint16Array;
    if (!n.only) {
      const g = new THREE.InstancedBufferGeometry();
      for (const k in src.attributes) if (k !== 'aStart') g.setAttribute(k, src.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.length), 1).setUsage(THREE.DynamicDrawUsage));
      g.boundingSphere = src.boundingSphere;
      started(g);
      n.only = { g, key: '' };
    }
    return n.only;
  }

  /** the panels a car has (its hinges' table: tools/npc/carpack.py hinges), for the parts explorer: per slot of 12
   *  (front doors, rear doors, bonnet, boot, front bumper, rear bumper; each left then right) its kind (0 turned, 1 slid,
   *  2 dropped), whether its door has a window to wind and where across its hinge is, or null where it has none */
  panelsOf(slot: number): ({ kind: number; window: boolean; pivotZ: number } | null)[] | null {
    const t = this.p?.recs[slot]?.panels;
    return t ? t.map((x) => (x[4] !== 0 ? { kind: x[0], window: x[8] > 0, pivotZ: x[3] } : null)) : null;
  }

  /** how far right of the picture's middle the room between the panels has its middle (px) */
  private shift(): number { return (this.inset.l - this.inset.r) / 2; }
  /** the projection, its middle moved to the room's (the picking, the gizmo and the rays see the picture as drawn) */
  private frame(w: number, h: number): void {
    const c = this.shift();
    if (Math.abs(c) < 0.5) this.camera.clearViewOffset(); else this.camera.setViewOffset(w, h, -c, 0, w, h);
  }

  /** the pan the camera has for a drag of (`dx`, `dy`) pixels: across the picture as it is seen, the place under the
   *  pointer staying under it (at the distance looked at), kept in the car's frame */
  panBy(dx: number, dy: number): void {
    const k = (2 * this.lastDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.last.h;
    // (the camera's right is across the picture, its up tilted back with it)
    const c = Math.cos(this.tilt), s = Math.sin(this.tilt);
    const d = this.panStep.set(-dx * k, dy * k * c, -dy * k * s).applyAxisAngle(Y_AXIS, -this.turn);
    this.panX += d.x; this.panY += d.y; this.panZ += d.z;
  }

  /** the camera as it first was: the whole car in view, a little above it */
  home(): void { this.panX = this.panY = this.panZ = 0; this.zoom = 1; this.tilt = HOME_TILT; }

  /** the turn taking the car's own axes (X its nose, Y up, Z its right) into the camera's frame, as last drawn (the
   *  view gizmo's) */
  axesInView(out: THREE.Quaternion): THREE.Quaternion { return out.copy(this.camera.quaternion).invert().multiply(this.turned.quaternion); }

  /** what the shown level holds and costs in the picture: triangles drawn (the windows' draw counted; the marks'
   *  occluder, the same triangles again in depth, not) */
  get drawn(): { tris: number; calls: number } {
    const o = this.occluder.visible ? this.occluder.geometry.index?.count ?? 0 : 0;
    return { tris: this.renderer.info.render.triangles - o / 3, calls: this.renderer.info.render.calls - (o ? 1 : 0) };
  }

  /** the copy here with its panels opened about `table` (made once a copy and table) */
  private openedOf(n: Near, table: number[][]): NonNullable<VehicleStage['opened']> {
    const o = this.opened;
    if (o && o.mesh === n.mesh && o.table === table) return o;
    this.dropOpened();
    const { pos, nrm } = openedMesh(n.mesh, table), g = sharing(n.edited, null);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
    // (the selection's mark over it: the copy's own list of marked triangles, on the opened places)
    const marks = new THREE.BufferGeometry();
    marks.setAttribute('position', g.attributes.position);
    marks.setIndex(n.marks.index);
    return (this.opened = { mesh: n.mesh, table, g, pos, marks });
  }

  /** the hinges Open has for the car shown, made again when its copy, its hinges or which are open change, and put in
   *  the pack's table while any is open (the pack's own back when none is) */
  private hingesHere(n: Near, slot: number): VehicleStage['hereHinges'] {
    const p = this.p, e = this.editsBy.get(slot), own = this.hingeDraft ?? e?.hinges ?? null, mask = this.openMask, h = this.hereHinges;
    if (!p) return null;
    if (!mask && !this.hinge) { this.hereBack(); return null; }
    if (h && h.mesh === n.mesh && h.slot === slot && h.own === own && h.mask === mask) return h;
    this.hereBack();
    const full = panelHinges(n.mesh, e?.outlines ?? p.recs[slot]?.outlines, own), table = full && mask ? hingesOpen(full, mask) : null;
    if (mask) setPanels(p.panels, slot, table);
    return (this.hereHinges = { slot, mesh: n.mesh, own, mask, table, full });
  }

  /** the copy opened as it is drawn now (null: nothing is open, or the picture is not drawn yet since it changed) */
  private openNow(n: Near): VehicleStage['opened'] {
    const h = this.hereHinges;
    return this.openMask && h?.table && h.mesh === n.mesh ? this.openedOf(n, h.table) : null;
  }

  /** (its geometry let go: its own places and normals with it; the copy's buffers it shares are made again when drawn) */
  private dropOpened(): void {
    if (this.opened && this.hl.geometry === this.opened.marks) this.hl.geometry = this.noMarks;
    this.opened?.marks.dispose();
    this.opened?.g.dispose();
    this.opened = null;
  }

  /** the pack's own hinges back for the car Open here changed (the pack is the session's: View and the next window
   *  read it) */
  private hereBack(): void {
    const h = this.hereHinges, p = this.p;
    if (!h || !p) return;
    if (h.mask) setPanels(p.panels, h.slot, p.recs[h.slot]?.panels);
    this.hereHinges = null;
    this.dropOpened();
  }

  /** `lose`: give the context back at once (a canvas of the stage's own) */
  dispose(lose = false): void {
    this.hereBack();
    this.gizmo.dispose();
    this.outlineView.dispose();
    this.gripsView.dispose();
    this.hingeView.dispose();
    this.panelsMat.dispose();
    for (const k of [...this.nears.keys()]) this.dropNear(k);
    for (const s of this.made.values()) s.body.dispose();
    this.made.clear();
    if (this.mats) for (const m of Object.values(this.mats)) m.dispose();
    for (const m of [this.partsMesh, this.wire, this.hl, this.pickMesh, this.pickPlates, this.occluder, this.edgeLines, this.looseLines, this.dots, this.selDots, this.selLines]) (m.material as THREE.Material).dispose();
    for (const m of [this.edgeLines, this.looseLines, this.dots, this.selDots, this.selLines]) m.geometry.dispose();
    this.hl.geometry.dispose();
    this.pickTarget.dispose();
    const ring = this.guide.children[0] as THREE.LineLoop | undefined;
    ring?.geometry.dispose();
    (ring?.material as THREE.Material | undefined)?.dispose();
    this.atlas?.dispose();
    this.env.dispose();
    (this.ground.material as THREE.MeshBasicMaterial).map?.dispose();
    this.ground.geometry.dispose();
    this.life.dispose();
    this.renderer.dispose();
    if (lose) this.renderer.forceContextLoss();
  }
}

/** a colour each card's car is shown in (a car park's mix), by its place in the list */
const CARD_PAINTS = ['#e9eaec', '#a9adb3', '#1d1f22', '#8c1d1d', '#24427a', '#c9ccd1', '#5d6168', '#f1f0ea'];
export const cardPaint = (k: number): string => CARD_PAINTS[k % CARD_PAINTS.length];

/** pictures for the cards: each model's middle level (all of them in the one 1 MB file), as data URLs by slot */
export async function vehiclePictures(root: string, slots: number[], w = 192, h = 120): Promise<Map<number, string>> {
  const canvas = document.createElement('canvas');
  const stage = new VehicleStage(canvas, root);
  const out = new Map<number, string>();
  try {
    await stage.ready();
    stage.turn = 2.45;
    stage.tilt = 0.24;
    stage.zoom = 1.08;
    for (const [k, s] of slots.entries()) {
      await stage.load(s, 1);
      stage.pick(s, 1);
      stage.draw({ ...defaultCarLook(), paint: cardPaint(k) }, w, h);
      out.set(s, canvas.toDataURL('image/png'));
    }
  } finally {
    stage.dispose(true);
  }
  return out;
}
