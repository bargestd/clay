import type { PgRequest, PgResponse } from './pgProtocol';
import type { GraphPost, ParamsMsg } from './graph/runtime';
import type { SoundMsg } from '../sound/bus';
import type { SeaMsg } from './seaFeed';
import type { TouchAsk } from '../shore/touch';
import type { KitRequest, KitResponse } from './kit/protocol';

// The game's two blocks of numbers (wasm/accra-phys/src/layout.rs, keep in step) and the shared memory they cross in.
//
// When the page is cross-origin isolated (COOP/COEP, vite.config.ts and public/_headers) one SharedArrayBuffer holds
// a control block, the input the page writes each frame, and three snapshot slots the game worker writes in turn:
// nothing is posted per frame either way, and the worker keeps its own 120 Hz clock even while the page hitches.
// Without isolation the same arrays travel as messages (game.worker.ts, src/game/game.ts).

/** input: floats */
export const IN_LEN = 32;
export const IN = {
  moveX: 0, moveY: 1, lookX: 2, lookY: 3, throttle: 4, brake: 5, steer: 6, handbrake: 7, held: 8, pressed: 9, zoom: 10,
  camX: 11, camY: 12, camZ: 13, camYaw: 14,
  /** where the free camera looks (unit vector, three.js axes) */
  camDx: 15, camDy: 16, camDz: 17,
  /** 1 at night (the graphs' world.isNight; wasm does not read it) */
  night: 18,
  /** the ground under the things' shadows wanted (Quality.gameShadows): 0 no, 1 under each, 2 along its shadow too; and
   *  the way to the sun (three.js axes): wasm/accra-phys shade.rs */
  shade: 19, sunX: 20, sunY: 21, sunZ: 22,
  /** the hands' own buttons (HAND, bits of their own: these cross as floats, and BTN has filled what one holds exactly) */
  hands: 23, handsPressed: 24,
  /** how hard it rains (0 .. 1): it runs the dust off the vehicles (wasm/accra-phys health.rs) */
  rain: 25,
} as const;

/** buttons (bits of IN.held and IN.pressed) */
export const BTN = {
  jump: 1, use: 2, horn: 4, lights: 8, camera: 16, reset: 32, sprint: 64, crouch: 128, drop: 256, shove: 512,
  /** (dev) a car or an okada where the camera looks, and the player at its wheel */
  spawnCar: 1024, spawnBike: 2048, spawnFoot: 4096,
  /** the player's own road rage (src/game/graphs/road.rage.graph.json) */
  rage: 8192,
  /** on foot, a walk while held (Ctrl or ⌘: a direction alone is a jog, with Shift a run) */
  walk: 16384,
  /** (dev) a quad, a jet ski, a canoe with a paddle, one with an outboard, the fishing boat where the camera looks, and the player on it */
  spawnQuad: 32768, spawnSki: 65536, spawnPaddle: 131072, spawnCanoe: 262144, spawnBoat: 524288,
  /** the fishing rod (wasm/accra-phys rod.rs): held it winds up and let go it casts, held again it reels; taken out, put away */
  cast: 1 << 20, rod: 1 << 21,
  /** on foot, the bonnet or the boot they stand before opened, or shut (wasm/accra-phys lids.rs) */
  lid: 1 << 22,
} as const;

/** the hands' buttons (bits of IN.hands and IN.handsPressed; wasm/accra-phys hands.rs H_): strike, fire or press; guard, aim or put the phone to the ear;
 *  kick or load; the next thing in the hands, the one before; the phone; which hand it is in */
export const HAND = { hit: 1, guard: 2, kick: 4, next: 8, back: 16, phone: 32, side: 64 } as const;

/** snapshot: floats */
export const SNAP_LEN = 5488;
export const S = {
  time: 0, ox: 1, oy: 2, mode: 3, cam: 4, speed: 12, rpm: 13, gear: 14, nVeh: 15, nChr: 16, nBox: 17, nEv: 18,
  chunks: 19, bodies: 20, colliders: 21, focusX: 22, focusZ: 23, focusVx: 24, focusVz: 25,
  /** written by the worker, not wasm: ms a step (moving average), chunks of collision wanted */
  stepMs: 26, want: 27,
  /** ms to put a collision part into the world (moving average), and the longest */
  applyMs: 28, applyMax: 29,
  /** the street's colliders in use (wasm/accra-phys traffic.rs traffic_counts): cars + 256 x people + 65536 x cars taken */
  traffic: 30,
  /** ground triangles the physics turned to face up since the start (wasm/accra-phys statics.rs orient_up): a mesh wound inwards */
  turned: 31,
  /** the player's person slot (a person record's slot, at its 8th float), -1 for none: drawn as the main character
   *  (src/npc/hero.ts) where the preset has him */
  player: 32,
  /** the player's energy, deep tiredness, the sweat on their skin and their top's wetness (0 .. 1: wasm/accra-phys
   *  stamina.rs), and their pace: the fastest they have the energy for (2 a run, 1 a jog, 0 a walk) + 4 x the pace
   *  asked of them now */
  energy: 33, tired: 34, sweat: 35, wet: 36, pace: 37,
  /** what of the drawn sea the physics is to be told (src/game/seaFeed.ts): 0 nothing, 1 it, 2 the wash too */
  sea: 38,
  /** the player's breath under water (1 full: wasm/accra-phys character/swim.rs) */
  breath: 39,
  /** how closed the player's left hand is, and their right (0 .. 1, two numbers: wasm/accra-phys grip.rs) */
  grips: 40,
  /** 1: the camera is at the driver's own eyes (wasm/accra-phys camera.rs; the camera button, C: the driver's eyes, from behind, cinematic) */
  eyes: 42,
  /** the redline of what the player drives (rpm; 0: no engine with one) */
  redline: 43, helm: 44,
  /** the view asked for at the wheel (0 from behind, 1 the driver's eyes, 2 cinematic), and a count of the camera's cuts */
  view: 45, cut: 46,
  /** how hard the player, or what they are in, was just knocked, and how much the area they are in shakes the view (0 .. 1: wasm/accra-phys camera_set.rs) */
  felt: 47, shakes: 48,
} as const;
/** a vehicle's record: place, turn (x, y, z, w), model (vehicles.json), flags (1 brake lights, 2 reverse, 4 the
 *  player's, 8 lamps on, 16 an okada someone rides: its model's own rider shows), steering (rad), the front and rear wheels' turn (rad), the four wheels' centres' height in the model, speed
 *  (m/s), rpm, gear, lean (rad), wheels, role, slot; then, for a car taken from the street (wasm/accra-phys traffic.rs),
 *  its paint (the street's packed colour; 0: the game's own by slot) and its street flags (2: a taxi) */
export const VEH_OFF = 64, VEH_REC = 32, VEH_CAP = 16;
export const V = { model: 7, flags: 8, steer: 9, spinF: 10, spinR: 11, wheelY: 12, speed: 16, rpm: 17, gear: 18, lean: 19, wheels: 20, role: 21, slot: 22, paint: 23, street: 24,
  /** its tyres (wasm/accra-phys vehicle.rs, surface.rs): four skids (0 .. 1), then bits (1 << w on soft ground, 16 << w
   *  on something), then how far into a drift it is */
  tyres: 25, drift: 30,
  /** how far its driver's door is open (0 .. 1: someone getting in or out, wasm/accra-phys board.rs) */
  door: 31 } as const;
/** a craft's (role 10, no wheels; its model is the craft's kind after vehicles.json's: wasm/accra-sea craft_table.rs) in the places of a car's
 *  wheels, tyres and door (wasm/accra-phys layout.rs BT_): how hard her engine pushes (-1 .. 1), how much her speed carries her, how much of her
 *  skin is wet, the slam of late (g), the water in her (m3), her design; the rest is read by wasm/accra-sea driven.rs alone. Among her flags 128:
 *  her screw is in the water, 256: the paddle is in somebody's hands, 512: her rod is */
export const ROLE_BOAT = 10;
export const BT = { engine: 10, plane: 12, skin: 13, slam: 14, water: 15, design: 23, screw: 128, held: 256, lent: 512 } as const;
/** a vehicle model's numbers for the game worker (wasm/accra-phys lib.rs MODEL_REC): role, length, width, height, front
 *  and rear axle, wheel radius, half the track, the driver's hip point (x forward, y up, z right) and 1 where it has one,
 *  then its cabin's box (vehicles.json cabin.box, 7 numbers: the body's shape; zeros where it has none) */
export const MODEL_REC = 19;
/** a person's record: root (3), turn about up, variant (in street life's loaded list), skeleton, state (0 on their
 *  feet, 1 down, 2 getting up, 3 at the wheel: the player drawn in their seat, wasm/accra-phys rage.rs), a cut (the
 *  record jumped: do not blend), their slot, 1 for someone taken from the street
 *  and then their look (look, height, the four cloth colours, skin, face, footwear, build: the street record's), then
 *  from CHR_HEAD the people shader's live rows: the rig's 18 matrices by rows, then their own skeleton's 18 translations
 *  (wasm/accra-phys anim.rs) */
export const CHR_HEAD = 20;
export const CHR_OFF = VEH_OFF + VEH_REC * VEH_CAP, CHR_REC = CHR_HEAD + 18 * 12 + 18 * 4, CHR_CAP = 8;
export const BOX_OFF = CHR_OFF + CHR_REC * CHR_CAP, BOX_REC = 12, BOX_CAP = 128;
export const EV_OFF = BOX_OFF + BOX_REC * BOX_CAP, EV_REC = 8, EV_CAP = 16;
/** the ground a thing's shadow falls on (wasm/accra-phys shade.rs), a record each in the order of theirs above: the
 *  vehicles, then the people, then the first head loads lying loose. Its height under the thing, half way out along the
 *  shadow and at the end, its slope across; the shadow's way (x, z), how far the end is, the slope along; 1 where there
 *  is ground at all */
export const SHADE_OFF = EV_OFF + EV_REC * EV_CAP, SHADE_REC = 9, SHADE_LOADS = 8, SHADE_CAP = VEH_CAP + CHR_CAP + SHADE_LOADS;
/** what the player is taken somewhere to do, and what became of it (wasm/accra-phys errand.rs): nothing more, in head first, a craft there boarded (`kind`: craft_table.rs, -1 any), sat on the edge, sat with the rod out */
export const ERRAND = { stand: 0, dive: 1, craft: 2, sit: 3, fish: 4 } as const, ERRAND_EV = { gaveUp: 1, begun: 2, done: 3, up: 4 } as const;
/** the fishing rod in the player's hands (wasm/accra-phys layout.rs ROD_OFF): what is done with it (0: none is out), its place (3) and turn (4), how
 *  its tip is bent (2), its crank's turn, the line's end (3) and slack (m), how far it is wound up, the pull (1: it breaks), the line out (m); the
 *  fish on it: kind (-1 none), length, mouth (3), turn (4), its tail's beat (place, width, bend, how hard), what it has left */
export const ROD_OFF = 4992, ROD_REC = 32;
export const R = { does: 0, at: 1, turn: 4, bend: 8, crank: 10, end: 11, slack: 14, power: 15, pull: 16, out: 17, kind: 18, long: 19, mouth: 20, swims: 23, beat: 27, left: 31 } as const;
/** what is in the player's hands (wasm/accra-phys layout.rs HELD_OFF): which thing (HELD) and which is to be, how far it is out; its place (3) and turn (4: x
 *  along it to the muzzle, the bat's end or the phone's right, y up or to the phone's top); aiming, rounds in it, how many it holds, how wide a shot may go
 *  (rad), how far through loading, its slide back; the phone looked at (0), held (1) or at the ear (2), in the right hand (0), the left (1) or both (2), its
 *  glass pressed; how hurt the player is (1: down), how far they cover up; the magazine in the left hand (1, place, turn) */
export const HELD_OFF = 5024, HELD_REC = 32;
export const H = { item: 0, want: 1, out: 2, at: 3, turn: 6, aim: 10, rounds: 11, holds: 12, wide: 13, loads: 14, slide: 15, mode: 16, which: 17, press: 18, hurt: 19, covers: 20, mag: 21 } as const;
export const HELD = { none: 0, phone: 1, wood: 2, baton: 3, pistol: 4, rifle: 5 } as const;
/** what happens with them (event 23, wasm/accra-phys hands.rs) */
export const HANDS_EV = { out: 1, shot: 2, into: 3, blow: 4, swing: 5, empty: 6, loads: 7, tap: 8 } as const;
/** each vehicle's lids by its slot (wasm/accra-phys layout.rs LIDS_OFF): how far its bonnet is open, and its boot (0 .. 1); its outside mirrors gone (1 left, 2 right) */
export const LIDS_OFF = 5056, LIDS_REC = 3;
/** each vehicle's condition by its slot (wasm/accra-phys layout.rs HEALTH_OFF, health.rs; what each number means: docs/game/vehicle-life.md): `wheels` three bits a
 *  wheel (1 flat, 2 bent, 4 gone), `off` its lids gone (1 bonnet, 2 boot), `paint` a respray packed as V.paint (0: as it came), `fuse` the seconds to its explosion (-1: none) */
export const HEALTH_OFF = 5104, HEALTH_REC = 24;
export const HL = { body: 0, engine: 1, fuel: 2, tank: 3, fire: 4, burnt: 5, smoke: 6, alarm: 7, wheels: 8, off: 9, dirt: 10, mud: 11, age: 12, rust: 13, paint: 14, finish: 15,
  fumes: 16, fuse: 17, bend: 18, grind: 22, km: 23 } as const;
export const FINISH = { own: 0, solid: 1, metallic: 2, pearl: 3, matt: 4 } as const;
/** a wheel's bits in HL.wheels, three a wheel (0 front left, 1 front right, 2 rear left, 3 rear right; a motorbike's 0 front, 1 rear) */
export const WHEEL = { flat: 1, bent: 2, gone: 4 } as const;
/** the loose bodies' kinds that are parts of a vehicle (a box record's kind, wasm/accra-phys props.rs KIND_): their size is the vehicle's slot, their variant its model, their
 *  `more` which mirror (0 left, 1 right), which wheel (as WHEEL has them), which lid (0 the bonnet, 1 the boot) */
export const LOOSE = { mirror: 5, wheel: 6, lid: 7 } as const;
/** what may be done to a vehicle (wasm/accra-phys health.rs SERVICES, in this order), with its numbers: `fuel` (litres to add), `repair`, `wash`, `tyres`, `paint` (the packed colour, the
 *  finish), `age` (0 .. 1), `hurt` (off its engine and body), `blow` (up), `wheel` (which; 1 burst, 2 bent, 3 off), `fire` (seconds of fuse, 0 its own), `alarm` (seconds until it goes), `lock`
 *  (its key turned: a ringing alarm stops), `dirt` (0 .. 1; of it mud), `lid` (0 the bonnet, 1 the boot, torn off) */
export const SERVICE = { fuel: 0, repair: 1, wash: 2, tyres: 3, paint: 4, age: 5, hurt: 6, blow: 7, wheel: 8, fire: 9, alarm: 10, lock: 11, dirt: 12, lid: 13 } as const;
export type Service = keyof typeof SERVICE;
export const ROD = { away: 0, idle: 1, wind: 2, cast: 3, fly: 4, wait: 5, nibble: 6, take: 7, play: 8, land: 9, show: 10 } as const;

/** the control block (Int32): which slot was written last and each slot's sequence (odd while it is being written),
 *  the buttons, and what accumulates between the worker's reads (presses, look in micro-radians, wheel steps) */
export const C = { latest: 0, seq: 1, held: 4, pressed: 5, lookX: 6, lookY: 7, zoom: 8, run: 9, hands: 10, handsPressed: 11 } as const;
export const C_LEN = 16;
export const SLOTS = 3;

export interface Shared {
  sab: SharedArrayBuffer;
  ctl: Int32Array;
  input: Float32Array;
  slots: Float32Array[];
}

const bytesOf = () => C_LEN * 4 + IN_LEN * 4 + SLOTS * SNAP_LEN * 4;

export function makeShared(sab = new SharedArrayBuffer(bytesOf())): Shared {
  const ctl = new Int32Array(sab, 0, C_LEN);
  const input = new Float32Array(sab, C_LEN * 4, IN_LEN);
  const slots: Float32Array[] = [];
  for (let k = 0; k < SLOTS; k++) slots.push(new Float32Array(sab, C_LEN * 4 + IN_LEN * 4 + k * SNAP_LEN * 4, SNAP_LEN));
  return { sab, ctl, input, slots };
}

/** shared memory can be used (the page is cross-origin isolated) */
export const canShare = (): boolean => typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;

/** the collision worker's chunks: 500 m cells keyed ci * 4096 + cj (as src/stream/streaming.ts keys them) */
export const CHUNK = 500;
/** collision is held within this of the player, and gathered this far ahead along its velocity (s) */
export const COLLIDE_R = 300;
export const COLLIDE_AHEAD = 5;

/** messages to the game worker */
export type GameRequest =
  | TouchAsk
  /** the water the page draws (src/game/seaFeed.ts) */
  | SeaMsg
  | { type: 'init'; sab: SharedArrayBuffer | null; detail: [number, number]; chunksX: number; chunksY: number; dataRoot: string; log?: boolean;
    /** (dev, ?gamelag=ms) the worker's ticks held this far apart, as a busy machine or browser holds them: for checking
     *  that the game keeps real time */
    lag?: number;
      /** road rage (Quality.gameRage) */
      rage?: boolean;
      /** the page throws a crash's real pieces off walls and jersey units (src/destruct/pieces.ts): the physics' own box
       *  debris for them off */
      fracture?: boolean;
      /** the player tires and sweats (wasm/accra-phys stamina.rs: its switches stam.on and sweat.on left on; without
       *  it both are turned off at the start, and the player is always fresh and dry) */
      tiring?: boolean;
      /** the moves kit too (src/game/moves.ts: crouching, old people's walks, jumps, vaults, climbs): the game's by Quality.gameMoves, and the
       *  playground's moves page */
      mocap?: boolean }
  /** a crash's pieces, loose (src/destruct/pieces.ts; wasm/accra-phys lib.rs fracture, fracture_boxes) */
  | { type: 'pieces'; bodies: Float32Array; boxes: Float32Array;
      /** the chunk part's walls collision as it is now (in pieces, as src/gen/collide.ts makes them), put in first */
      walls?: { key: number; meshes: { kind: number; v: Float32Array; i: Uint32Array; m?: Uint8Array }[] } }
  | { type: 'input'; axes: Float32Array; held: number; pressed: number; hands: number; handsPressed: number; lookX: number; lookY: number; zoom: number }
  | { type: 'chunk'; key: number; data: CollideChunk | null }
  | { type: 'snapBack'; buf: ArrayBuffer }
  | { type: 'start'; x: number; y: number; z: number; yaw: number }
  /** a vehicle model's own vertices, normals, triangles and wheel vertices, for its damage (wasm/accra-phys damage.rs) */
  | { type: 'mesh'; model: number; pos: Float32Array; nrm: Float32Array; idx: Uint32Array; wheel: Uint8Array }
  /** the people variant the player is drawn as (its index in street life's loaded list) and its skeleton; and every
   *  variant's skeleton, for the people the game takes from the street. `own`: that skeleton's rest joints (eighteen,
   *  x y z) where it is not one of the pack's: the main character's, which the physics then poses the player on */
  | { type: 'look'; variant: number; skel: number; own?: Float32Array; skels?: Uint8Array; riders?: Uint8Array; drivers?: Uint8Array; loads?: Float32Array }
  /** the same three lists again, an outfit's slot having another body in it now (src/npc/outfits.ts bodies) */
  | { type: 'skels'; skels: Uint8Array; riders: Uint8Array; drivers: Uint8Array }
  /** its end of the channel to the street-life worker (src/game/link.ts), and the shared block when isolated */
  | { type: 'link'; port: MessagePort; sab: SharedArrayBuffer | null }
  /** the traffic signals' poles, 5 floats each (local x, y, foot's height, turn, archetype: src/traffic/signalPoles.ts) */
  | { type: 'poles'; r: Float32Array }
  /** the signs the signs' renderer draws from lists of its own, 6 floats each (local x, y, foot's height, heading,
   *  shape, design: src/render/signs/signs.ts solid) */
  | { type: 'signs'; r: Float32Array }
  /** the power lines' poles the page draws, 7 floats each (local x, y, foot's height, heading, variant, height, type:
   *  src/render/powerLines.ts solid) */
  | { type: 'powerPoles'; r: Float32Array }
  /** the advert stands placed in the editor, 9 floats each (local x, y, foot's height, heading, kind, face width,
   *  height, clearance, pole thickness: src/render/ads/stands.ts solid) */
  | { type: 'ads'; r: Float32Array }
  | { type: 'masts'; r: Float32Array }
  /** the high-voltage grid's towers and yards, as the masts (wasm/accra-grid solids) */
  | { type: 'grid'; r: Float32Array }
  /** the railway's stations, as the masts (wasm/accra-train solids) */
  | { type: 'rail'; r: Float32Array }
  /** their ticket gates while shut (wasm/accra-phys movers.rs), and the trains near (train.rs TRAIN_REC) with the one the player is on (-1) */
  | { type: 'gates'; r: Float64Array }
  | { type: 'trains'; r: Float64Array; aboard: number }
  /** the shutters of the mall's shut shops (src/mall/city.ts solid), as the masts */
  | { type: 'mall'; r: Float32Array }
  /** boxes the page moves about, all of them again whenever one is told of (wasm/accra-phys movers.rs MOVER_REC): a lift's cabin and its doors */
  | { type: 'movers'; r: Float64Array }
  /** the market stands placed in the editor, their solids as PRIM_REC in the city's metres (wasm/accra-trade solids) */
  | { type: 'trade'; r: Float32Array }
  /** the city's own market stands are other than they were (opened, shut, edited, or here at last): every chunk's are
   *  asked for again, a part of their own (src/gen/collide.ts collideStands) */
  | { type: 'stands' }
  /** the craft the page has placed (src/render/placedAssets.ts), all of them again when they change: eight numbers each (wasm/accra-phys
   *  craft_ride.rs CRAFT_REC: her number here, kind, design, x, y, z, heading, the water in her) */
  | { type: 'crafts'; r: Float64Array }
  /** one of the page's own is put there with the player at her helm (or beside her: `board` false), the one put there before gone (a test page's) */
  | { type: 'craft'; kind: number; design: number; x: number; y: number; z: number; heading: number; board: boolean }
  /** what comes for the bait (src/game/angling.ts; wasm/accra-phys rod.rs rod_fish): its kind (-1: nothing), length (m), weight (kg), in how many seconds */
  | { type: 'rodFish'; kind: number; long: number; kg: number; wait: number }
  /** the player taken through a tree of points (four numbers each: three.js x, how high, z, the one before it or -1) to point `to`, to do `act` (ERRAND) facing `heading` (wasm/accra-phys errand.rs) */
  | { type: 'errand'; way: Float64Array; to: number; act: number; heading: number; kind: number }
  /** what is to be in the player's hands (HELD), and a phone how and in which hand */
  | { type: 'hands'; item: number; mode: number; side: number }
  /** something done to a vehicle of the game's (docs/game/vehicle-life.md): at a filling station, a workshop, a spray shop, or by a test */
  | { type: 'service'; slot: number; what: Service; value?: number; value2?: number }
  | { type: 'stop' }
  /** the sound bus (src/sound/bus.ts): where the game's engines and one-shots are written (null: stop) */
  | SoundMsg
  /** the editor's Playground window (src/game/pgProtocol.ts) */
  | PgRequest
  /** saved games, shapes, areas, tables, panels, a graph watched (src/game/kit) */
  | KitRequest
  /** the page's live values, for the graphs' param.get (src/game/params.ts) */
  | ParamsMsg;

/** messages from it */
export type GameResponse =
  | { type: 'ready'; ms: number; wasmKB: number }
  /** the sea's buffer back (src/game/seaFeed.ts) */
  | { type: 'seaBack'; buf: ArrayBuffer }
  /** the physics' water at the places asked for (GameMode.waterAt) */
  | { type: 'waterHere'; v: Float32Array }
  | { type: 'snap'; buf: ArrayBuffer }
  | { type: 'want'; keys: number[] }
  /** what the graphs send: a sound at a place, a line on the HUD (src/game/graph/runtime.ts) */
  | GraphPost
  | { type: 'graphs'; ids: string[] }
  /** the worker needs a model's own vertices (its first dent), and a vehicle's dented ones */
  | { type: 'needMesh'; model: number }
  /** a placed craft is the game's now (`id` as told by `crafts`), and one the player left is the page's again, where she lies */
  | { type: 'craftTaken'; id: number; slot: number }
  /** something happened to the fishing rod (wasm/accra-phys rod.rs EV_ROD: what), where (three.js), and three numbers of its own */
  | { type: 'rod'; what: number; x: number; y: number; z: number; a: number; b: number; c: number }
  /** something happened with what is in the hands (HANDS_EV: what), where (three.js), and three numbers of its own */
  | { type: 'held'; what: number; x: number; y: number; z: number; a: number; b: number; c: number }
  /** what became of an errand (ERRAND_EV), which (ERRAND), where (three.js) */
  | { type: 'errand'; what: number; act: number; x: number; y: number; z: number }
  | { type: 'craftLeft'; id: number; x: number; y: number; z: number; heading: number; water: number }
  | { type: 'dented'; slot: number; model: number; pos: Float32Array; nrm: Float32Array; broken?: Uint8Array }
  /** what the game took from the street and handed back (src/game/link.ts commands): the page hides the street's copy */
  | { type: 'streetTaken'; c: Float32Array }
  /** street furniture knocked loose: its type and variant, where its base stood (three.js axes) */
  | { type: 'broke'; prop: number; variant: number; x: number; y: number; z: number }
  /** a utility pole leant over by a blow (three.js axes): where its foot is, the way its top went (x, z, unit), how far
   *  it leans now (radians) */
  | { type: 'lean'; x: number; y: number; z: number; dx: number; dz: number; a: number }
  /** a train ran into a vehicle: its mass (kg), how fast they met (m/s) */
  | { type: 'trainHit'; train: number; kg: number; met: number }
  /** a guard rail bent by a blow (three.js axes): where it was struck, the way it was pushed (x, z, unit), how far (m),
   *  over how far along it the bend eases out (m) */
  | { type: 'bend'; x: number; y: number; z: number; dx: number; dz: number; depth: number; reach: number }
  /** a compound wall or a jersey unit damaged by a blow (three.js axes): where, the way it was pushed (x, z, unit), its
   *  level and what it was (wasm/accra-phys lib.rs EV_DAMAGE: a jersey unit 11 .. 13, a wall level + 100 x its material),
   *  the blow's energy (kJ) */
  | { type: 'damage'; x: number; y: number; z: number; dx: number; dz: number; code: number; kJ: number }
  /** a tree struck by a vehicle (three.js axes): where it stands, the push's way (x, z), how hard (0 .. 1) */
  | { type: 'shake'; x: number; z: number; dx: number; dz: number; s: number }
  /** blood oozing from under someone lying still (three.js axes, y the physics' ground), how much (0 .. 1), killed */
  | { type: 'blood'; x: number; y: number; z: number; amount: number; dead: boolean }
  /** someone got into a vehicle or out of it: its driver's door opens and shuts (src/game/draw.ts panels) */
  /** a vehicle knocked hard (three.js axes, the velocity's change, m/s): a bumper's half there drops (src/game/draw.ts) */
  /** an outside mirror broken off a vehicle: which side (0 left, 1 right), where */
  | { type: 'mirror'; slot: number; side: number; x: number; y: number; z: number }
  /** a vehicle's life (docs/game/vehicle-life.md, wasm/accra-phys health.rs), places in three.js axes: it blew up (`strength` 1 a car's, `fuel` what its tank had left, `chain` how many before
   *  it set it off); a wheel burst (1), bent (2) or came off (3); a lid tore off; an alarm goes (`slot` -1: a parked car of the street's) for `secs`, a horn (0) or a siren (1); it caught fire;
   *  bare metal on the road (`dx`, `dz` the way it goes, `hard` 0 .. 1), some ten a second while it slides */
  // (`walls`: what stands near it, for the soot: eight times how far or -1 and its way out nx, nz, way i being i eighths of a turn from east towards south)
  | { type: 'blast'; slot: number; x: number; y: number; z: number; strength: number; fuel: number; chain: number; walls: Float32Array }
  | { type: 'wheel'; slot: number; wheel: number; what: number; x: number; y: number; z: number }
  | { type: 'lidOff'; slot: number; lid: number; x: number; y: number; z: number }
  | { type: 'alarm'; slot: number; x: number; y: number; z: number; secs: number; kind: number }
  | { type: 'caught'; slot: number; x: number; y: number; z: number }
  | { type: 'spark'; slot: number; x: number; y: number; z: number; dx: number; dz: number; hard: number }
  | { type: 'knock'; slot: number; x: number; y: number; z: number; dv: number }
  | PgResponse
  | KitResponse
  | { type: 'error'; message: string };

/** (these from 200 on: PROP has 0 to 199, and no number may mean two things: wasm/accra-phys faults.rs)
 *  a tree's trunk among the collision's tagged primitives: this type, past the street furniture's (src/render/props.ts
 *  PROP; wasm/accra-phys lib.rs TREE): a thin one is knocked down by a hard enough hit, a thick one stops the car */
export const TREE = 200;
/** a sign the signs' renderer draws from a list of its own (src/render/signs/signs.ts solid: a junction's direction
 *  board, overhead board or speed limit, or the editor's), made into the collision by the game worker: its shape
 *  (signs.ts SIGN) in the variant's low three bits, its design + 1 above them (wasm/accra-phys lib.rs ROADSIGN) */
export const ROADSIGN = 201;
/** the walls' median barriers (a jersey unit) and guard rails (a span post to post) as breakables: src/gen/collide.ts
 *  barrierPrims, wasm/accra-phys lib.rs jersey_hit and rail_hit (the same numbers there) */
export const JERSEY = 202, RAIL = 203;
/** the pieces a blow breaks off a wall or a jersey unit, loose (wasm/accra-phys lib.rs DEBRIS; src/render/rubbleDebris.ts) */
export const DEBRIS = 204;
/** an advert stand of the editor's that a car can knock down, its kind in the variant (wasm/accra-phys lib.rs AD_STAND):
 *  loose, it and a medium billboard carry where they stood (east, north) in their record's size and more */
export const AD_STAND = 205;
/** a selling point (src/render/trade.ts), its recipe in the variant; loose, as AD_STAND (wasm/accra-phys lib.rs STAND) */
export const STAND = 207;

/** A chunk's collision (src/gen/collide.ts), metres from the chunk's centre (east, north) with heights absolute */
export interface CollideChunk {
  key: number;
  /** the chunk's centre, east and north */
  cx: number;
  cy: number;
  /** heightfield tiles: per tile nx, nz, cell, e0, n0 (its north-west corner), then nx * nz heights, north-first rows */
  tiles: { nx: number; nz: number; cell: number; e0: number; n0: number; h: Float32Array }[];
  /** triangle meshes: kind (0 ground: decks and kerbs; 1 buildings; 2 walls), vertices (east, north, height), triangles */
  meshes: { kind: number; v: Float32Array; i: Uint32Array; m?: Uint8Array }[];
  /** boxes, capsules, cylinders and shelters (14 floats each: kind, east, north, height, three sizes, turn, then the
   *  street furniture's type, variant and heading, then a tree's look, scale and height: wasm/accra-phys statics.rs
   *  PRIM_REC) */
  prims: Float32Array;
  /** carriageway centre lines (6 floats a segment: src/gen/roads.ts carriageways), in the road base part */
  roads: Float32Array;
  /** the ground part's heightfield triangles taken out over open drains, ((row << 8 | column) << 2 | 1 left, 2 right),
   *  in the street detail part (src/gen/collide.ts cutGround; its meshes bring the ground back round the openings) */
  cut?: Uint32Array;
  /** ms to build it, in the generation worker */
  ms: number;
}

export function collideTransfer(c: CollideChunk | null): ArrayBuffer[] {
  if (!c) return [];
  const out: ArrayBuffer[] = [c.prims.buffer as ArrayBuffer, c.roads.buffer as ArrayBuffer];
  if (c.cut) out.push(c.cut.buffer as ArrayBuffer);
  for (const t of c.tiles) out.push(t.h.buffer as ArrayBuffer);
  for (const m of c.meshes) { out.push(m.v.buffer as ArrayBuffer, m.i.buffer as ArrayBuffer); if (m.m) out.push(m.m.buffer as ArrayBuffer); }
  return out;
}
