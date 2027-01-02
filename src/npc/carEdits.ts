// The traffic's cars as the editor's vehicles' viewer has changed them (src/editor/ui/VehiclesLibrary.tsx; Kobina, 21 Oct
// 2026: "can we add tools to manually edit the car like we do for the people?"), saved in the world edits'
// settings.cars, by car (its id in vehicles.json and cars.json):
//   `<id>:k`  how common it is among its role's models (a weight, as vehicles.json's), which the simulation takes at
//             once (wasm/accra-sim set_model_weights) and when street life starts;
//   `<id>:x`  how often it is the car a taxi is (a weight among the taxis' models; 0 never a taxi; by default a sedan's
//             or a hatchback's own weight, and never for the others), likewise (set_model_taxi);
//   `<id>:p`  what its triangles are, where the packer's guess was wrong: [triangles at its near level, then runs of
//             part, first triangle, count ...] over the near level's triangles, which are its source's in order;
//   `<id>:w`  its wheels where the packer did not find them or found them wrong: [front axle x, rear axle x, radius,
//             track (the front wheels' centre from the middle), steers 1 / 0];
//   `<id>:g`  its triangles moved, turned, stretched, deleted, split or flipped (src/editor/carMesh.ts);
//   `<id>:n`  its number plates, front and rear (carMesh.ts);
//   `<id>:d`  its driver's seat and pose (src/npc/driver.ts);
//   `<id>:q`  its triangles grouped into pieces (the editor's alone: a piece the Piece pick takes whole), as JSON:
//             [{ n: its name, r: its triangles' ids as runs (first, count, ...) }];
//   `<id>:m`  its materials (src/render/surfaceMaterial.ts, as JSON), slot 1 the first;
//   `<id>:j`  triangles given to a wheel (sections the packer did not find as part of one, as a hub cap of its own):
//             runs as the parts' are, of 1 front left, 2 front right, 3 rear left, 4 rear right;
//   `<id>:c`  a cabin of the packer's for a model without its own (tools/npc/cabin.py build, from the cabin its glass
//             bounds): [on, trim, front seats, rear seats, dash and wheel (1 / 0), the floor's height (m, from the
//             packer's), the rear seats' place (m, forward)];
//   `<id>:f`  its paint's finish: [gloss, clear coat, metallic share, flakes], each 0 .. 1 or -1 as by default, which
//             the vehicles' look takes at once (src/npc/vehicleLook.ts vehiclePaint);
//   `<id>:u`  which triangles have which material: [triangles at its near level, then runs of slot, first, count ...],
//             as the parts' are (the packer marks their vertices and writes the materials into vehicles.json);
//   `<id>:r`  the reflectors seen through its unlit lamps (src/npc/reflectors.ts): for head lamps, tail lamps, turn
//             signals and fog lamps in turn [on, bowls (1, 2), the large one's size, the small one's, the large one
//             outermost], -1 each as by default, which the vehicles' look takes at once (vehicleLook.ts setLampSettings);
//   `<id>:h`  how its head lamps light the street at night (src/npc/headlights.ts HEADLIGHT_FIELDS: reach, width,
//             height, aim, brightness, warmth, haze), -999 each as by default for its role, which the game's headlights
//             take at once (setHeadlightEdits);
//   `<id>:o`  0: left out of the game (Kobina, 24 Oct 2026: "toggle whether a vehicle appears in game or not"): the
//             simulation stops choosing it at once, and the packer then leaves its near level out of what the game
//             fetches (into the editor's own file); absent: in the game;
//   `<id>:v`  its wheels moved (Kobina: "select the wheels to move them if something looks off about them"): x, y, z
//             (m) for the front left, front right, rear left and rear right in turn; the packer moves each wheel's
//             vertices and the centre it turns about (vehicles.json `at`, src/npc/materials.ts), the viewer shows it.
// The parts and the wheels are the packer's (tools/npc/carpack.py reads them from public/edits/world.json): the game
// draws them once the cars are packed again, with what follows from them (a cabin and its driver behind marked glass,
// the middle level's colours, the turning wheels). The weights and the drivers' poses are here (src/npc/driver.ts).
// Cost: a message of 32 floats to the simulation when a weight changes; a driver's pose (a few hundred operations, a row
// of a small texture) when it changes; nothing a frame.
import type { SettingValue } from '../data/worldEdits';
import { N_MODEL } from './layout';
import { setLampSettings, vehiclePaint } from './vehicleLook';
import { headlightEditsOf, setHeadlightEdits } from './headlights';

/** the world edits' settings group the cars' edits are kept in */
export const CARS = 'cars';
export const weightKey = (id: string): string => `${id}:k`;
export const partsKey = (id: string): string => `${id}:p`;
export const wheelsKey = (id: string): string => `${id}:w`;
export const taxiKey = (id: string): string => `${id}:x`;
export const geoKey = (id: string): string => `${id}:g`;
export const platesKey = (id: string): string => `${id}:n`;
export const driverKey = (id: string): string => `${id}:d`;
export const piecesKey = (id: string): string => `${id}:q`;
export const matsKey = (id: string): string => `${id}:m`;
export const useKey = (id: string): string => `${id}:u`;
export const finishKey = (id: string): string => `${id}:f`;
export const wheelSecKey = (id: string): string => `${id}:j`;
export const cabinKey = (id: string): string => `${id}:c`;
export const reflectorsKey = (id: string): string => `${id}:r`;
export const headlightsKey = (id: string): string => `${id}:h`;
export const offKey = (id: string): string => `${id}:o`;
export const wheelMovesKey = (id: string): string => `${id}:v`;
/** its doors, bonnet, boot and bumpers marked by triangle (runs as the parts': tools/npc/carpack.py PANEL_IDS, 8 a side
 *  mirror, 0 the body; 255 as found, src/npc/paneltris.json) */
export const panelMarksKey = (id: string): string => `${id}:b`;
/** its panels' outlines as they were redrawn before 31 Dec 2026 (JSON by panel): nothing writes them any more, and only a
 *  panel's hinge and angle are read (src/editor/carPanels.ts hungNow; tools/npc/carpack.py panel_specs) */
export const outlinesKey = (id: string): string => `${id}:l`;
/** where the hands go: its steering wheel and its doors' handles, placed in the editor (JSON: src/editor/carPanels.ts
 *  Grips; tools/npc/carpack.py grips) */
export const gripsKey = (id: string): string => `${id}:i`;
/** its panels' hinges as the editor set them (JSON, by panel: where it turns about, how it is hung, how far it opens:
 *  src/editor/carPanels.ts Hinges; tools/npc/carpack.py own_hinges) */
export const hingesKey = (id: string): string => `${id}:e`;
/** the kinds of edit the packer reads (a change to one needs a pack to reach the game; the rest the game takes at once).
 *  `b`, the panels designated, was missing, and the viewer never asked for a pack after them (Kobina, 7 Nov 2026) */
export const PACKED_KINDS = new Set(['p', 'w', 'g', 'n', 'm', 'u', 'j', 'c', 'o', 'v', 'i', 'b', 'l', 'e']);

/** the roles a taxi is by default (layout.ts MODELS: sedan, hatch) */
export const TAXI_ROLES = new Set([0, 1]);

const weights = new Map<string, number>(), taxis = new Map<string, number>(), drivers = new Map<string, number[]>(), finishes = new Map<string, number[]>();
const reflectors = new Map<string, number[]>(), headlights = new Map<string, number[]>(), offs = new Set<string>();
/** the model slots' car ids, for the finishes (street life's, or the editor's viewer's where street life has none) */
let slotNames: readonly (string | null)[] = [];
let driverSink: ((id: string, a: readonly number[] | null) => void) | null = null;
let sink: { send: (w: Float32Array) => void; sendTaxi: (w: Float32Array) => void; names: readonly (string | null)[]; base: ArrayLike<number>; roles: ArrayLike<number> } | null = null;

/** a model's weight and taxi weight now: as edited, else as packed (a taxi: a sedan's or a hatchback's own weight); 0
 *  for one left out of the game */
export function weightNow(id: string, packed: number): number { return offs.has(id) ? 0 : weights.get(id) ?? packed; }
/** a car left out of the game (`<id>:o` 0) */
export const carOff = (id: string): boolean => offs.has(id);
export function taxiNow(id: string, packed: number, role: number): number { return taxis.get(id) ?? (TAXI_ROLES.has(role) ? weightNow(id, packed) : 0); }

/** the paint finishes into the look's uniforms, the reflectors into its table, the head lamps' light, by slot */
function pushFinish(): void {
  const d = vehiclePaint.value;
  d.fill(-1);
  slotNames.forEach((id, m) => { const f = id ? finishes.get(id) : undefined; if (f && m < N_MODEL) for (let k = 0; k < 4; k++) d[m * 4 + k] = typeof f[k] === 'number' ? f[k] : -1; });
  for (let m = 0; m < N_MODEL; m++) {
    const id = slotNames[m];
    setLampSettings(m, id ? reflectors.get(id) : undefined);
    setHeadlightEdits(m, headlightEditsOf(id ? headlights.get(id) : undefined));
  }
}

/** the model slots' car ids (the viewer's, which knows them where street life is not running) */
export function carSlotsAre(names: readonly (string | null)[]): void { slotNames = names; pushFinish(); }

/** a car's paint finish as edited ([gloss, coat, metallic share, flakes], -1 as by default; undefined: none) */
export const finishNow = (id: string): readonly number[] | undefined => finishes.get(id);
/** a car's reflectors as edited (reflectors.ts, five numbers a kind of lamp, -1 as by default; undefined: none) */
export const reflectorsNow = (id: string): readonly number[] | undefined => reflectors.get(id);
/** a car's head lamps' light as edited (headlights.ts HEADLIGHT_FIELDS, -999 as by default; undefined: none) */
export const headlightsNow = (id: string): readonly number[] | undefined => headlights.get(id);

function push(): void {
  pushFinish();
  if (!sink) return;
  const w = new Float32Array(N_MODEL), t = new Float32Array(N_MODEL);
  for (let m = 0; m < N_MODEL; m++) {
    const id = sink.names[m];
    // (a slot packed with no weight has no model made: it stays out whatever the edits say, until it is packed again)
    w[m] = id && sink.base[m] > 0 ? weightNow(id, sink.base[m]) : sink.base[m];
    t[m] = id && sink.base[m] > 0 ? taxiNow(id, sink.base[m], sink.roles[m]) : 0;
  }
  sink.send(w);
  sink.sendTaxi(t);
}

/** a car's weight from now on (undefined: as packed) */
export function setCarWeight(id: string, w: number | undefined): void {
  if (w === undefined || !Number.isFinite(w)) weights.delete(id); else weights.set(id, Math.max(0, w));
  push();
}

/** the saved weights (world edits' settings.cars), the rest as packed */
export function loadCarEdits(saved: Record<string, SettingValue> | undefined): void {
  weights.clear();
  taxis.clear();
  finishes.clear();
  reflectors.clear();
  headlights.clear();
  offs.clear();
  const was = new Map(drivers);
  drivers.clear();
  for (const [k, v] of Object.entries(saved ?? {})) {
    if (k.endsWith(':d') && Array.isArray(v)) drivers.set(k.slice(0, -2), v);
    if (k.endsWith(':f') && Array.isArray(v)) finishes.set(k.slice(0, -2), v as number[]);
    if (k.endsWith(':r') && Array.isArray(v)) reflectors.set(k.slice(0, -2), v as number[]);
    if (k.endsWith(':h') && Array.isArray(v)) headlights.set(k.slice(0, -2), v as number[]);
    if (typeof v !== 'number') continue;
    if (k.endsWith(':o') && v === 0) offs.add(k.slice(0, -2));
    else if (k.endsWith(':k')) weights.set(k.slice(0, -2), v);
    else if (k.endsWith(':x')) taxis.set(k.slice(0, -2), v);
  }
  push();
  // (the drivers posed again whose poses changed, and those taken back as packed)
  for (const [id, a] of drivers) if (JSON.stringify(was.get(id)) !== JSON.stringify(a)) driverSink?.(id, a);
  for (const id of was.keys()) if (!drivers.has(id)) driverSink?.(id, null);
}

/** a car's driver's pose as edited ([seat x, y, z, recline, the wheel forward, up, the grip]; undefined: as packed) */
export const driverNow = (id: string): readonly number[] | undefined => drivers.get(id);

/** street life's drivers take each car's pose from now on (and have the saved ones at once) */
export function carDriversTo(fn: ((id: string, a: readonly number[] | null) => void) | null): void {
  driverSink = fn;
  if (fn) for (const [id, a] of drivers) fn(id, a);
}

/** street life's simulation takes the weights and the taxis' weights from now on (and has them at once): each model
 *  slot's car id, its weight as loaded and its role (src/npc/assets.ts). `solo`: one car shown in place of its role's
 *  (?car=), which the edits leave be */
export function carWeightsTo(send: ((w: Float32Array) => void) | null, sendTaxi: ((w: Float32Array) => void) | null = null, names: readonly (string | null)[] = [],
  base: ArrayLike<number> = new Float32Array(N_MODEL), roles: ArrayLike<number> = new Float32Array(N_MODEL), solo = false): void {
  sink = send && sendTaxi && !solo ? { send, sendTaxi, names, base, roles } : null;
  if (names.length) slotNames = names;
  push();
}
