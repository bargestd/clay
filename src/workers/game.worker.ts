// The game worker: physics, and everything that moves with it, on a fixed 120 Hz clock of its own (wasm/accra-phys).
// The page writes input and reads snapshots through shared memory when it is cross-origin isolated, so nothing is
// posted per frame and a hitch on the page does not stall the simulation; otherwise both travel as messages, buffers
// going back and forth so nothing is allocated per step.
//
// It also decides which 500 m chunks of collision it needs (within COLLIDE_R of the player and ahead along its
// velocity, every quarter second) and asks the page for them only when that set changes; the page has them built by
// the generation workers, which already hold the packs and the terrain, and hands the buffers on.
//
// Cost (perf-gate): per frame of the worker one copy of the input into wasm and one of the snapshot (16 kB) out; per
// step one call. Allocation: none per step (the want list only when the set changes).
import init, { Game, get_tune, set_tune, tune_info, tune_reset } from '../wasm/phys/accra_phys.js';
import { BTN, C, CHUNK, COLLIDE_AHEAD, COLLIDE_R, IN, IN_LEN, MODEL_REC, AD_STAND, ROADSIGN, SNAP_LEN, ROLE_BOAT, S, SERVICE, V, VEH_OFF, VEH_REC, makeShared, type CollideChunk, type GameRequest, type GameResponse, type Shared } from '../game/shared';
import { WATER_CLIPS } from '../game/water';
import type { WorkerScope } from './protocol';
import { MODELS } from '../npc/layout';
import type { VehiclesJson } from '../npc/assets';
import { Ctx, Graphs, type GameApi } from '../game/graph/runtime';
import { GRAPHS } from '../game/graphs/generated/index';
import { CMD_REC, Link, NEAR_LEN, OB_LEN } from '../game/link';
import { Playground } from './playground';
import { Kit } from './kit';
import type { KitRequest } from '../game/kit/protocol';
import { GameSound } from '../game/sound';
import { kitTable, type KitClip } from '../game/moves';
import { TouchOut } from '../shore/touch';
import { SeaIn } from './seaIn';

const scope = self as unknown as WorkerScope;
const post = (m: GameResponse, t: Transferable[] = []) => scope.postMessage(m, t);

const DT_MS = 1000 / 120;
/** steps a tick may take to catch up (200 ms of game; STEP_BUDGET stops it sooner when steps are dear). It was 4, and the time past it was dropped: a worker ticked
 *  every 80 ms (a busy machine, a browser holding it) ran the game at 0.4 of real time, and S took 6.3 s to stop a car
 *  from 50 km/h that the physics stops in 2.5 (Kobina, 5 Nov 2026, "it takes 6 seconds to come to zero even from
 *  50km/h"). Now what is behind is made up over the next ticks, which come at once */
const MAX_STEPS = 24;
/** more than this behind (ms) is let go: after a real stall (a tab hidden, a debugger stop) the game resumes, it does
 *  not race through seconds */
const MAX_BEHIND = 250;
/** a tick's steps stop after this long (ms), the rest carried to the next tick: the worker keeps its other work (the
 *  collision coming in, the dents) going between */
const STEP_BUDGET = 6;

let game: Game | null = null;
/** the page throws a crash's pieces (src/destruct/pieces.ts): the physics' own box debris off for walls and barriers */
let fractureOn = false;
let memory: WebAssembly.Memory | null = null;
let shared: Shared | null = null;
let detail: [number, number] = [0, 0];
let chunksX = 0, chunksY = 0;
let running = false;
/** the game's sounds, into the sound bus once the page has one (src/game/sound.ts) */
const sound = new GameSound();
/** the marks the characters' feet and the tyres leave, for the shore's worker (Quality.shorePrints) */
const touch = new TouchOut();
/** the water the page draws, into the physics (src/game/seaFeed.ts) */
const sea = new SeaIn((buf) => post({ type: 'seaBack', buf }, [buf]), (v) => post({ type: 'waterHere', v }));

// the message path's state (no shared memory)
const axes = new Float32Array(IN_LEN);
let held = 0, pressed = 0, hands = 0, handsPressed = 0, lookX = 0, lookY = 0, zoom = 0;
const spare: ArrayBuffer[] = [];

let inView: Float32Array | null = null, outView: Float32Array | null = null;
function views(g: Game, m: WebAssembly.Memory): void {
  if (inView && inView.buffer === m.buffer) return;
  inView = new Float32Array(m.buffer, g.input_ptr(), IN_LEN);
  outView = new Float32Array(m.buffer, g.out_ptr(), SNAP_LEN);
}

/** the frame's input into wasm: the axes as they are, the presses, look and wheel since the last tick */
/** buttons the playground presses (its scenes: the player's Q), added to the next tick's */
let pgPressed = 0;
function readInput(g: Game): void {
  const iv = inView!;
  if (shared) {
    iv.set(shared.input);
    iv[IN.held] = Atomics.load(shared.ctl, C.held);
    iv[IN.pressed] = Atomics.exchange(shared.ctl, C.pressed, 0);
    iv[IN.hands] = Atomics.load(shared.ctl, C.hands);
    iv[IN.handsPressed] = Atomics.exchange(shared.ctl, C.handsPressed, 0);
    iv[IN.lookX] = Atomics.exchange(shared.ctl, C.lookX, 0) * 1e-6;
    iv[IN.lookY] = Atomics.exchange(shared.ctl, C.lookY, 0) * 1e-6;
    iv[IN.zoom] = Atomics.exchange(shared.ctl, C.zoom, 0);
  } else {
    iv.set(axes);
    iv[IN.held] = held;
    iv[IN.pressed] = pressed;
    iv[IN.hands] = hands;
    iv[IN.handsPressed] = handsPressed;
    iv[IN.lookX] = lookX;
    iv[IN.lookY] = lookY;
    iv[IN.zoom] = zoom;
    pressed = 0; handsPressed = 0; lookX = 0; lookY = 0; zoom = 0;
  }
  if (pgPressed) { iv[IN.pressed] = iv[IN.pressed] | pgPressed; pgPressed = 0; }
}
/** where the player is (three.js x, z) and its velocity: from the snapshot (wasm decides: its vehicle, else the camera) */
let fx = 0, fz = 0, fvx = 0, fvz = 0;

function publish(): void {
  const out = outView!;
  if (shared) {
    const ctl = shared.ctl;
    const slot = (Atomics.load(ctl, C.latest) + 1) % shared.slots.length;
    Atomics.add(ctl, C.seq + slot, 1);              // odd: being written
    shared.slots[slot].set(out);
    Atomics.add(ctl, C.seq + slot, 1);
    Atomics.store(ctl, C.latest, slot);
  } else {
    const buf = spare.pop() ?? new ArrayBuffer(SNAP_LEN * 4);
    new Float32Array(buf).set(out);
    post({ type: 'snap', buf }, [buf]);
  }
}

/** the vehicle models' numbers the physics needs, MODEL_REC each in vehicles.json's order: role, length, width (its body's, without its
 *  mirrors: insidepack.mjs), height, front and rear axle, wheel radius, half the track (the near level's wheels), the driver's hip point (its
 *  cabin's seat: x forward, y up, z right) and 1 where it has one, then its cabin's box (the body's shape) */
function modelTable(vj: VehiclesJson): Float32Array {
  const t = new Float32Array(vj.models.length * MODEL_REC);
  vj.models.forEach((m, i) => {
    const w = m.wheels?.[0], s = m.cabin?.seat, b = m.cabin?.box;
    const role = roleOf(m);
    t.set([role, m.len ?? 4.4, m.car?.wide ?? m.wid ?? 1.9, m.hgt ?? 1.45, w?.axles[0] ?? 1.3, w?.axles[1] ?? -1.3, w?.r ?? 0.31, w?.track ?? 0.75,
      s?.[0] ?? 0, s?.[1] ?? 0, s?.[2] ?? 0, s ? 1 : 0], i * MODEL_REC);
    if (b?.length === 7) t.set(b, i * MODEL_REC + 12);
  });
  return t;
}

/** a model's role for the physics (wasm/accra-phys vehicle.rs ROLES): src/npc/layout.ts MODELS', then a bicycle's */
const ROLE_BIKE = 8, ROLE_QUAD = 9;
const roleOf = (m: VehiclesJson['models'][number]) => (m.bike ? ROLE_BIKE : m.quad ? ROLE_QUAD : Math.max(0, MODELS.indexOf((m.role ?? m.name) as (typeof MODELS)[number])));

/** each model's bicycle numbers for the physics (wasm/accra-phys ride.rs BIKE_REC), in vehicles.json's order: the
 *  steering axis, the cranks, the pedals' half spacing, the hips over the saddle, the left grip, the gearing, the
 *  rider's lean, 1 (all 0 for a model that is not a bicycle: tools/npc/bikes.py) */
const BIKE_REC = 20;
function bikeTable(vj: VehiclesJson): Float32Array {
  const t = new Float32Array(vj.models.length * BIKE_REC);
  vj.models.forEach((m, i) => {
    const b = m.bike;
    if (b) t.set([...b.head, ...b.crank, b.pedal, ...b.saddle, ...b.grip, b.ratio, b.lean, 1], i * BIKE_REC);
    // (a quad's: cranks of no length where its boards are, so its rider's ankles come to `foot`: ride.rs ANKLE)
    const q = m.quad;
    if (q) t.set([...q.head, q.foot[0] + 0.085, q.foot[1] - 0.075, 0, 0, -q.foot[2], ...q.saddle, ...q.grip, 1, q.lean, 1], i * BIKE_REC);
  });
  return t;
}

/** each model's bonnet, boot and outside mirrors for the physics (wasm/accra-phys lids.rs LID_REC), in vehicles.json's order: the hinges of the lids' halves (`panels` slots
 *  4 to 7), then what the packer measured of them on its body (tools/npc/insidepack.mjs `hold`, `mirrors`) */
function lidTable(vj: VehiclesJson): Float32Array {
  const t = new Float32Array(vj.models.length * 64);
  vj.models.forEach((m, i) => {
    const c = m.car; if (!c?.hold || !m.panels) return;
    for (let k = 0; k < 4; k++) t.set(m.panels[4 + k] ?? [], i * 64 + k * 11);
    [...c.hold, ...(c.mirrors ?? [])].forEach((x, k) => { if (x) t.set(x, i * 64 + (k < 2 ? 44 + k * 4 : 52 + (k - 2) * 6)); });
  });
  return t;
}

/** what each model is for its condition (wasm/accra-phys health.rs set_kinds), in vehicles.json's order: 1 driven by a battery, 2 the police's, an ambulance or a fire engine (4, its engine at the
 *  tail: none but a bus so far, which the physics knows by its role) */
function kindTable(vj: VehiclesJson): Uint8Array {
  return Uint8Array.from(vj.models, (m) => (/tesla/.test(m.name) ? 1 : 0) + (/police|ambulance|fire-engine/.test(m.name) ? 2 : 0));
}

/** each model's driver's door for the physics (wasm/accra-phys board.rs DOOR_REC), in vehicles.json's order: its
 *  front-left hinge (`panels` slot 0: kind, pivot x y z, full angle, axis x y z, belt, slide x z) as pivot x and z, the
 *  full angle, the window's belt, 1 where it turns about an upright hinge (0: the physics guesses one from the seat) */
function doorTable(vj: VehiclesJson): Float32Array {
  const R = 30;
  const t = new Float32Array(vj.models.length * R);
  vj.models.forEach((m, i) => {
    // (the steering wheel, where the model has one: tools/npc/carpack.py grips)
    const w = m.grips?.wheel;
    if (w?.length === 7) t.set([...w, 1], i * R + 22);
    const d = m.panels?.[0];
    if (!d || d[0] !== 0 || d[4] === 0 || Math.abs(d[6]) <= 0.9) return;
    t.set([d[1], d[3], d[4], d[8] > 0 ? d[8] : 0, 1], i * R);
    // (the steps up to it, where its sill is high: tools/npc/carpack.py steps_under)
    const s = m.steps;
    if (s?.y.length) t.set([s.sill, s.back ?? 0, s.x[0], s.x[1], s.z, Math.min(s.y.length, 4), ...s.y.slice(0, 4)], i * R + 5);
    // (its handles, outside and inside)
    const h = m.grips?.doors?.[0];
    if (h?.length === 6) t.set([...h, 1], i * R + 15);
  });
  return t;
}

/** what is told by name of a file of clips (tools/npc/clips.py: clips.json the street's, clips.game.json the player's
 *  own, clips.kit.json the moves kit's), in the order the .bin beside it has them. `from`: the pack a clip of the
 *  player's belongs to, the road rage's or the body's moves' */
interface ClipsMeta { clips: { name: string; len: number; stride: number; line?: number; from?: string; whole?: boolean; seated?: boolean; hold?: number; path?: number[]; air?: number[]; marks?: number[] }[] }
let look: { variant: number; skel: number; own?: Float32Array; skels?: Uint8Array; riders?: Uint8Array; drivers?: Uint8Array; loads?: Float32Array } | null = null;

/** every clip the game has by name (the street's, then the player's own, then the kit's): its index, for the graphs'
 *  gestures and the body's moves */
const clipIndex = new Map<string, number>();
/** the body's own moves' clips (wasm/accra-phys lib.rs set_moves), in its order, by their names in clips.game.json */
const MOVES = ['shoved', 'getUpBack', 'getUpFront', 'jump', 'runJump', 'falling', 'landing', 'crawl', 'scramble', 'carIn', 'carOut', 'ladderUp'] as const;

/** The people's clips into the physics (anim.rs), each file as it came: the street's, the player's own (the road rage's
 *  left out of the names where the page plays without it) and the moves kit's; and how those play (gesture.rs,
 *  character.rs). */
/** the hands' clips in the order wasm/accra-phys hands.rs has them: the stances, the strikes, the dodges, the blows taken, the two aims, and the street's phone clips */
const HAND_CLIPS = ['fightIdle', 'guard', 'clubIdle', 'clubGuard', 'jab', 'cross', 'hookL', 'hookR', 'uppercut', 'elbow', 'kickFront', 'kickLow', 'kickHigh', 'clubDown', 'clubSwing', 'clubBack',
  'pistolWhip', 'block', 'duck', 'dodgeR', 'dodgeL', 'dodgeBack', 'hitHead', 'hitHead2', 'hitBody', 'aimPistol', 'aimRifle', 'callStand', 'textStand', 'textStandF', 'batonUp', 'batonBack', 'batonDown'];
function setAnim(g: Game, files: { meta: ClipsMeta | null; bin: ArrayBuffer | null }[], rage: boolean): void {
  const ok = files.map((f) => (f.meta && f.bin ? { clips: f.meta.clips, bin: new Uint8Array(f.bin) } : { clips: [], bin: new Uint8Array(0) }));
  g.set_anim(ok[0].bin, ok[1].bin, ok[2].bin);
  clipIndex.clear();
  const all = ok.flatMap((f) => f.clips);
  all.forEach((c, i) => { if (rage || c.from !== 'rage') clipIndex.set(c.name, i); });
  const at = (n: string) => clipIndex.get(n) ?? 0;
  g.set_gaits(at('idle'), at('walk'), at('jog'), at('run'), at('runFast'));
  const own = all.slice(ok[0].clips.length);
  for (const from of ['rage', 'moves', 'hands', 'mocap']) {
    const cs = own.filter((c) => c.from === from && clipIndex.has(c.name));
    if (!cs.length) continue;
    const meta = new Float32Array(cs.length * 22);
    cs.forEach((c, i) => {
      meta.set([clipIndex.get(c.name)!, c.whole ? 1 : 0, c.seated ? 1 : 0, c.hold ?? 0], i * 22);
      if (c.path?.length === 18) meta.set(c.path, i * 22 + 4);
    });
    if (from === 'rage') g.set_rage(meta); else g.set_clip_moves(meta);
  }
  // the body's own moves, where each jump leaves the ground and lands, and the car clips' marks (parts of them)
  const clip = (n: string) => own.find((x) => x.name === n);
  const air = (n: string) => {
    const c = clip(n);
    return c?.air ? [c.air[0] / c.len, c.air[1] / c.len] : [0.25, 0.6];
  };
  const marks = (n: string) => {
    const c = clip(n);
    return c?.marks?.length === 6 ? c.marks.map((m) => m / c.len) : [-1, -1, -1, -1, -1, -1];
  };
  // (in the water: wasm/accra-phys character/swim.rs)
  g.set_water_clips(Int32Array.from(WATER_CLIPS, (n) => clipIndex.get(n) ?? -1), Float32Array.from(WATER_CLIPS, (n) => clip(n)?.line ?? -1));
  // (what the hands hold and do: wasm/accra-phys hands.rs, whose order this is; a strike's frame of contact)
  g.set_hand_clips(Int32Array.from(HAND_CLIPS, (n) => clipIndex.get(n) ?? -1), Float32Array.from(HAND_CLIPS, (n) => clip(n)?.marks?.[0] ?? 0));
  // (the rod: wasm/accra-phys rod.rs)
  g.set_rod_clips(Int32Array.from(['rodIdle', 'rodCast'], (n) => clipIndex.get(n) ?? -1));
  // (sitting on an edge, the legs over it: wasm/accra-phys errand.rs)
  g.set_sit_clip(clipIndex.get('sitArmsBack') ?? -1);
  g.set_moves(Int32Array.from(MOVES, (n) => clipIndex.get(n) ?? -1), new Float32Array([...air('jump'), ...air('runJump'), ...marks('carIn'), ...marks('carOut')]));
}

/** the page's placed craft as last told; and what the kinds are called for a graph's vehicle.spawn (craft_table.rs CANOE .. FISHING_BOAT) */
let craftsNow: Float64Array | null = null;
const CRAFT_NAMES = ['canoe', 'canoe bow', 'canoe stern', 'broken canoe', 'jet ski', 'small canoe', 'large canoe', 'largest canoe', 'fishing boat'];

// ---- the graphs
let graphs: Graphs | null = null;
/** the graphs it runs: in the editor's build the ones that can be watched as they run (src/workers/kit.ts) */
let graphsNow = GRAPHS;
/** saved games, shapes, areas, tables, hearing (src/workers/kit.ts), and what it was asked before it was made */
let engineKit: Kit | null = null;
const kitAsked: KitRequest[] = [];
/** the page's live values (src/game/params.ts), kept for the graphs made after they came */
let paramsNow: Record<string, number> | null = null;
/** (dev, ?gamelog) every event the physics sends the graphs, to the console */
let log = false;
/** (dev, ?gamelag=ms) the ticks held this far apart (src/game/shared.ts init) */
let lag = 0;
let started = false, prevHeld = 0;
/** the moves kit is in (init `mocap`: Quality.gameMoves) */
let kit = false;
/** the actions' names by their bits (src/game/shared.ts BTN) */
const ACTION_BITS = Object.entries(BTN) as [string, number][];

/** the frame's presses and releases as the graphs' action events (and the start, once) */
function actions(gr: Graphs): void {
  const iv = inView!;
  gr.ctx.night = iv[IN.night] > 0.5;
  // (the game starts for the graphs once there is ground to stand on: the collision round the focus all in)
  if (!started && ready()) { started = true; gr.fire('start'); }
  const pressed = iv[IN.pressed], held = iv[IN.held];
  const released = prevHeld & ~held;
  prevHeld = held;
  if (!pressed && !released) return;
  for (const [name, bit] of ACTION_BITS) {
    // (with the moves kit X dives: not the graphs' shove too)
    if (kit && bit === BTN.shove) continue;
    if (pressed & bit) gr.fire('action', `${name}:pressed`);
    if (released & bit) gr.fire('action', `${name}:released`);
  }
}

/** every part of the collision wanted is in the world, and nothing is waiting to go in */
function ready(): boolean {
  if (!game || !wanted.size || pieceAt < pieces.length || stale.size) return false;
  for (const k of wanted) if (!game.chunk_has(k)) return false;
  return true;
}

/** the step's events from the physics (wasm/accra-phys lib.rs EV_*) to the graphs, read in place */
const EV_NAMES = ['', 'vehicleHit', 'personDown', 'personUp', 'vehicleEntered', 'vehicleLeft', 'propBroken', '', '', 'nearMiss', 'personBumped', 'door', 'personKilled', '', 'poleLeant', 'barrierBent', 'wallDamaged',
  '', '', '', '', '', '', '', '', '', '', 'vehicleBlewUp', 'wheelHurt', 'lidOff', 'alarm', 'vehicleOnFire'];
let evView: Float32Array | null = null;
const evCopy = new Float32Array(64 * 8);
function events(g: Game, gr: Graphs): void {
  const n = g.ev_len();
  if (!n || !memory) return;
  // (read, then cleared before the handlers run: what they do raises events of its own for after the next step)
  if (!evView || evView.buffer !== memory.buffer || evView.byteOffset !== g.ev_ptr()) evView = new Float32Array(memory.buffer, g.ev_ptr(), 64 * 8);
  const e = evView;
  for (let k = 0; k < n; k++) evCopy[k] = e[k];
  g.ev_clear();
  for (let o = 0; o + 7 < n; o += 8) {
    const name = EV_NAMES[evCopy[o]], c = evCopy;
    if (log && name) console.log(`[game] ${name}`, Array.from(c.subarray(o + 1, o + 8)).map((v) => +v.toFixed(2)).join(' '));
    // (a car dented: worked into its model when the model's vertices are here: dents() below)
    if (c[o] === 7) dentLater(g, c[o + 1], c[o + 2]);
    // (furniture knocked loose: the page leaves it out where it stood and draws it where it falls)
    if (c[o] === 6) post({ type: 'broke', prop: c[o + 1], variant: c[o + 2], x: c[o + 3], y: c[o + 4], z: c[o + 5] });
    // (a utility pole leant over: the page draws it leant, its cables' ends with its top: wasm/accra-phys lib.rs pole_hit)
    if (c[o] === 14) post({ type: 'lean', x: c[o + 1], y: c[o + 2], z: c[o + 3], dx: c[o + 4], dz: c[o + 5], a: c[o + 6] });
    // (a guard rail bent: the page draws it bent, wasm/accra-phys lib.rs rail_hit)
    if (c[o] === 15) post({ type: 'bend', x: c[o + 1], y: c[o + 2], z: c[o + 3], dx: c[o + 4], dz: c[o + 5], depth: c[o + 6], reach: c[o + 7] });
    // (a wall or a jersey unit cracked, holed, broken off or broken through: the page draws it, wasm/accra-phys lib.rs wall_hit)
    if (c[o] === 16) post({ type: 'damage', x: c[o + 1], y: c[o + 2], z: c[o + 3], dx: c[o + 4], dz: c[o + 5], code: c[o + 6], kJ: c[o + 7] });
    // (a tree struck: the page's vegetation shakes it)
    if (c[o] === 8) post({ type: 'shake', x: c[o + 1], z: c[o + 3], dx: c[o + 4], dz: c[o + 5], s: c[o + 6] });
    // (blood from under someone lying still: src/game/blood.ts; wasm/accra-phys injury.rs)
    if (c[o] === 13) post({ type: 'blood', x: c[o + 3], y: c[o + 4], z: c[o + 5], amount: c[o + 2], dead: c[o + 6] > 0.5 });
    // (a knock of 4 m/s and more: a bumper's half there drops, src/game/draw.ts; the driver's door is the physics' own
    // now, in the vehicle's record: wasm/accra-phys board.rs)
    if (c[o] === 1 && c[o + 7] >= 4) post({ type: 'knock', slot: c[o + 1] & 15, x: c[o + 4], y: c[o + 5], z: c[o + 6], dv: c[o + 7] });
    // (an outside mirror broken off: wasm/accra-phys lids.rs)
    if (c[o] === 26) post({ type: 'mirror', slot: c[o + 1], side: c[o + 2], x: c[o + 3], y: c[o + 4], z: c[o + 5] });
    // (a vehicle's life: wasm/accra-phys health.rs, docs/game/vehicle-life.md)
    if (c[o] === 27) {
      const walls = g.blast_walls(c[o + 2], c[o + 3], c[o + 4], c[o + 5]);
      post({ type: 'blast', slot: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], strength: c[o + 5], fuel: c[o + 6], chain: c[o + 7], walls }, [walls.buffer as ArrayBuffer]);
    }
    if (c[o] === 28) post({ type: 'wheel', slot: c[o + 1], wheel: c[o + 2], what: c[o + 3], x: c[o + 4], y: c[o + 5], z: c[o + 6] });
    if (c[o] === 29) post({ type: 'lidOff', slot: c[o + 1], lid: c[o + 2], x: c[o + 3], y: c[o + 4], z: c[o + 5] });
    if (c[o] === 30) post({ type: 'alarm', slot: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], secs: c[o + 5], kind: c[o + 6] });
    if (c[o] === 31) post({ type: 'caught', slot: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4] });
    if (c[o] === 32) post({ type: 'spark', slot: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], dx: c[o + 5], dz: c[o + 6], hard: c[o + 7] });
    // (one of the page's craft taken, and one left behind: wasm/accra-phys craft_ride.rs)
    if (c[o] === 20) post({ type: 'craftTaken', id: c[o + 1], slot: c[o + 2] });
    if (c[o] === 21) post({ type: 'craftLeft', id: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], heading: c[o + 5], water: c[o + 6] });
    // (the fishing rod: src/game/angling.ts)
    if (c[o] === 22) post({ type: 'rod', what: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], a: c[o + 5], b: c[o + 6], c: c[o + 7] });
    // (taken to do something at a place: wasm/accra-phys errand.rs)
    if (c[o] === 33) post({ type: 'errand', what: c[o + 1], act: c[o + 2], x: c[o + 3], y: c[o + 4], z: c[o + 5] });
    // (a train ran into a vehicle: whether that takes it off its rails is its own Rust's to say, src/rail/city.ts struck)
    if (c[o] === 25) post({ type: 'trainHit', train: c[o + 2], kg: c[o + 3], met: c[o + 4] });
    // (what is in the hands: src/game/held.ts)
    if (c[o] === 23) post({ type: 'held', what: c[o + 1], x: c[o + 2], y: c[o + 3], z: c[o + 4], a: c[o + 5], b: c[o + 6], c: c[o + 7] });
    if (sound.on) sound.event(c, o, g);
    if (pg?.watching && name) pg.event(name, c, o);
    if (name) gr.fire(name, '', c[o + 1], c[o + 2], c[o + 3], c[o + 4], c[o + 5], c[o + 6], c[o + 7]);
    // (and the page's scripts, where one waits for it)
    if (name) engineKit?.happened(name, c, o);
  }
}

// ---- damage: dented cars' models worked out again (wasm/accra-phys damage.rs), one a tick, each at most every 0.2 s
const dentQueue = new Set<number>();
const meshAsked = new Set<number>();
const waitingMesh = new Map<number, Set<number>>();
const lastDent = new Map<number, number>();
function dentLater(g: Game, slot: number, model: number): void {
  if (g.has_mesh(model)) { dentQueue.add(slot); return; }
  const w = waitingMesh.get(model) ?? new Set<number>();
  w.add(slot);
  waitingMesh.set(model, w);
  if (!meshAsked.has(model)) { meshAsked.add(model); post({ type: 'needMesh', model }); }
}
function dents(g: Game): void {
  if (!dentQueue.size || !memory) return;
  const now = performance.now();
  for (const slot of dentQueue) {
    if (now - (lastDent.get(slot) ?? 0) < 200) continue;
    dentQueue.delete(slot);
    lastDent.set(slot, now);
    const n = g.deform(slot);
    if (!n) return;
    const buf = memory.buffer;
    const pos = new Float32Array(new Float32Array(buf, g.def_pos_ptr(), n));
    const nrm = new Float32Array(new Float32Array(buf, g.def_nrm_ptr(), n));
    // (and what of its lamps and windows broke: a byte a vertex)
    const broken = new Uint8Array(new Uint8Array(buf, g.def_broken_ptr(), n / 3));
    if (sound.on) {
      let nb = 0;
      for (let i = 0; i < broken.length; i++) if (broken[i]) nb++;
      sound.broken(slot, nb, g);
    }
    const v = new Float32Array(buf, g.out_ptr(), SNAP_LEN);
    let model = -1;
    for (let i = 0; i < v[S.nVeh]; i++) if (v[VEH_OFF + i * VEH_REC + V.slot] === slot) model = v[VEH_OFF + i * VEH_REC + V.model];
    post({ type: 'dented', slot, model, pos, nrm, broken }, [pos.buffer, nrm.buffer, broken.buffer]);
    return;
  }
}

// ---- the street (Quality.gameTraffic): its cars and people near the player in, the player and what the game has in
// the street out, worker to worker (src/game/link.ts, wasm/accra-phys traffic.rs)
let link: Link | null = null;
let nearIn: Float32Array | null = null, obsOut: Float32Array | null = null;
function linkViews(g: Game, m: WebAssembly.Memory): void {
  if (nearIn && nearIn.buffer === m.buffer) return;
  nearIn = new Float32Array(m.buffer, g.traffic_near_ptr(), NEAR_LEN);
  obsOut = new Float32Array(m.buffer, g.traffic_obs_ptr(), OB_LEN);
}
/** before the tick's steps: a new near list into the physics */
function trafficIn(g: Game, m: WebAssembly.Memory): void {
  linkViews(g, m);
  if (link!.takeNear(nearIn!)) g.traffic_arrive();
}
/** after them: the obstacles out, and what was taken or handed back (a copy only when there is any) */
function trafficOut(g: Game, m: WebAssembly.Memory): void {
  g.traffic_obstacles();
  linkViews(g, m);
  link!.putObs(obsOut!);
  const n = g.traffic_cmd_len();
  if (n >= CMD_REC) {
    const c = new Float32Array(new Float32Array(m.buffer, g.traffic_cmd_ptr(), n));
    g.traffic_cmd_clear();
    // (the page too: it stops drawing the street's copy of what was taken now, not a street step later)
    post({ type: 'streetTaken', c: new Float32Array(c) });
    link!.putCmd(c);
  }
}

// ---- the clock (the playground's slow motion runs it at a share of real time, its pause holds it, its step takes
// steps while held)
let acc = 0, last = 0, stepMs = 0;
let pgStep = 0, pgStatusT = 0;
/** the editor's playground (src/workers/playground.ts), made with the graphs */
let pg: Playground | null = null;
/** (?gamelog) when the last tick ended: a long wait between ticks and a long tick are told, the tick by its parts */
let tickEnd = 0;

function tick(): void {
  if (!running || !game || !memory) return;
  const now = performance.now();
  if (log && tickEnd && now - tickEnd > 50) console.log(`[game] the worker waited ${(now - tickEnd).toFixed(0)} ms between ticks`);
  acc += (now - last) * (pg ? (pg.paused ? 0 : pg.scale) : 1);
  last = now;
  if (acc > MAX_BEHIND) acc = MAX_BEHIND;
  let n = Math.min(Math.floor(acc / DT_MS), MAX_STEPS);
  acc -= n * DT_MS;
  if (pgStep > 0) { n += pgStep; pgStep = 0; }
  if (n > 0) {
    views(game, memory);
    readInput(game);
    if (link) trafficIn(game, memory);
    const t0 = performance.now();
    for (let k = 0; k < n; k++) {
      if (graphs) {
        if (k === 0) actions(graphs);
        graphs.step(DT_MS / 1000);
      }
      game.step(k === 0);
      if (graphs) events(game, graphs);
      // (over its budget: the steps left go to the next tick)
      if (k + 1 < n && !pg?.paused && performance.now() - t0 > STEP_BUDGET) { acc += (n - k - 1) * DT_MS; n = k + 1; break; }
    }
    if (link) trafficOut(game, memory);
    game.write();
    views(game, memory);
    fx = outView![S.focusX]; fz = outView![S.focusZ]; fvx = outView![S.focusVx]; fvz = outView![S.focusVz];
    stepMs += ((performance.now() - t0) / n - stepMs) * 0.05;
    views(game, memory);
    outView![S.stepMs] = stepMs;
    outView![S.want] = wanted.size;
    outView![S.applyMs] = applyMs;
    outView![S.applyMax] = applyMax;
    outView![S.traffic] = link ? game.traffic_counts() : 0;
    publish();
    touch.send(game, memory);
    if (sound.on) sound.tick(outView!, inView!, (n * DT_MS) / 1000);
    const t1 = performance.now();
    // (what has come goes in before the next want: a part waiting here is not held yet, and was asked for again and
    // built a second time)
    while (chunkQueue.length) arrive(game, chunkQueue.shift()!);
    const t2 = performance.now();
    wantT += n * DT_MS;
    if (wantT >= 250) { wantT = 0; want(game); }
    const t3 = performance.now();
    insert(game, 1.5);
    const t4 = performance.now();
    dents(game);
    if (pg) {
      pg.tick(n);
      if (pg.watching && now - pgStatusT > 100) { pgStatusT = now; pg.status(); }
    }
    engineKit?.tick((n * DT_MS) / 1000, inView!, memory);
    const t5 = performance.now();
    if (log && t5 - now > 20) {
      console.log(`[game] a ${(t5 - now).toFixed(1)} ms tick: ${n} steps ${(t1 - t0).toFixed(1)}, arrived ${(t2 - t1).toFixed(1)}, chunks wanted ${(t3 - t2).toFixed(1)}, put in ${(t4 - t3).toFixed(1)}, dents ${(t5 - t4).toFixed(1)}`);
    }
  }
  // (held: the read-out goes on, slower)
  if (n === 0 && pg?.watching && now - pgStatusT > 250) { pgStatusT = now; pg.status(); }
  tickEnd = performance.now();
  setTimeout(tick, lag > 0 ? lag : Math.max(0, DT_MS - acc));
}

// ---- collision chunks
/** a chunk's collision comes in three parts (src/gen/collide.ts): part k's keys have k times this added; a fourth, the
 *  page's own street furniture (its traffic signals' poles, the signs' renderer's own signs), is made here; a fifth, the
 *  city's market stands, comes from the generation workers as the three do, once the page has them */
const PART = 1 << 24, PARTS = 3, POLES = 3, STANDS = 4;
/** the traffic signals' poles (local x, y, foot's height, turn, archetype: src/traffic/signalPoles.ts), from the page */
let poles: Float32Array | null = null;
/** the signs the signs' renderer draws from lists of its own (local x, y, foot's height, heading, shape, design: src/
 *  render/signs/signs.ts solid), from the page: none on Low and Medium, which do not draw them */
let signs: Float32Array | null = null;
/** the power lines' poles drawn by the page (the editor's lines and the city's runs changed in it: local x, y, foot's
 *  height, heading, variant, height, type: src/render/powerLines.ts solid), from the page */
let powerPoles: Float32Array | null = null;
/** the advert stands placed in the editor (local x, y, foot's height, heading, kind, face width, height, clearance, pole
 *  thickness: src/render/ads/stands.ts solid), from the page: none when Quality.adStands is 0, which draws none */
let ads: Float32Array | null = null;
/** the telecom masts' solid pieces (wasm/accra-masts solids: PRIM_REC in the city's metres), from the page */
let masts: Float32Array | null = null;
/** the high-voltage grid's, the same way (wasm/accra-grid solids) */
let steel: Float32Array | null = null;
/** the railway's stations', the same way (wasm/accra-train solids) */
let halts: Float32Array | null = null;
/** the shutters of the mall's shut shops (src/mall/city.ts) */
let shutters: Float32Array | null = null;
/** the boxes the page moves (a lift: wasm/accra-phys movers.rs), as last told */
let moversNow: Float64Array | null = null;
let gatesNow: Float64Array | null = null, trainsNow: [Float64Array, number] | null = null;
/** the placed market stands' (wasm/accra-trade placed_solids), likewise; and whether the page has the city's own */
let stands: Float32Array | null = null;
let cityStands = false;

/** a chunk's signal poles and own signs as its part 3: a pole a capsule (a mast's pole to its arm, 7 m; a corner post,
 *  3.7 m: src/render/kit/poles.ts OVER, CORNER), knocked loose as street furniture's type 5 with its archetype as the
 *  variant; a sign as signsInto makes it */
function polesInto(g: Game, k: number): void {
  const i = (k % PART) >> 12, j = k & 4095;
  const x0 = detail[0] + i * CHUNK, y0 = detail[1] + j * CHUNK, cx = x0 + CHUNK / 2, cy = y0 + CHUNK / 2;
  const out: number[] = [];
  const p = poles ?? new Float32Array(0);
  for (let o = 0; o + 4 < p.length; o += 5) {
    const x = p[o], y = p[o + 1];
    if (x < x0 || x >= x0 + CHUNK || y < y0 || y >= y0 + CHUNK) continue;
    const mast = p[o + 4] < 3, r = mast ? 0.16 : 0.08, h = mast ? 7 : 3.7;
    out.push(1, x - cx, y - cy, p[o + 2] + h / 2, r, h / 2 - r, 0, 0, 5, p[o + 4], p[o + 3], 0, 0, 0);
  }
  if (signs) signsInto(signs, x0, y0, cx, cy, out);
  // (a power line's pole: as the city's utility pole, 0.15 m round, its timber or concrete in the variant's low bit and
  // its look for its fall above: struck, it leans or comes down as the city's do, wasm/accra-phys lib.rs pole_hit)
  const q = powerPoles ?? new Float32Array(0);
  for (let o = 0; o + 6 < q.length; o += 7) {
    const x = q[o], y = q[o + 1], h = q[o + 5];
    if (x < x0 || x >= x0 + CHUNK || y < y0 || y >= y0 + CHUNK || h < 1) continue;
    out.push(1, x - cx, y - cy, q[o + 2] + h / 2, 0.15, h / 2 - 0.15, 0, 0, q[o + 6], q[o + 4], q[o + 3], 0, 0, 0);
  }
  if (ads) adsInto(ads, x0, y0, cx, cy, out);
  // (the telecom masts' pieces as they are, made in Rust: only moved to the chunk's middle)
  for (const made of [masts, steel, halts, shutters, stands]) if (made) for (let o = 0; o + 13 < made.length; o += 14) {
    const x = made[o + 1], y = made[o + 2];
    if (x < x0 || x >= x0 + CHUNK || y < y0 || y >= y0 + CHUNK) continue;
    const p = made.slice(o, o + 14); p[1] = x - cx; p[2] = y - cy;
    out.push(...p);
  }
  g.chunk_begin(k, cx, cy, true);
  if (out.length) g.chunk_prims(new Float32Array(out));
  g.chunk_end();
}

/** the signs of `s` in the chunk from (x0, y0) as collision (wasm/accra-phys statics.rs PRIM_REC), at the sizes src/
 *  render/signs/signs.ts draws them: an overhead board's mast as a capsule 0.17 m round to 7.5 m (its arm and board,
 *  4.2 m and more over the road, only in its fall: props.rs crown); a direction board as its two posts and its plate
 *  (statics.rs PRIM_BOARD, at wasm/accra-signs mesh.rs BOARDS' sizes), knocked down whole; a plate on a post as the city's signs (src/gen/collide.ts). Each tagged ROADSIGN, its shape and design + 1
 *  the variant, knocked loose by a hard enough hit (lib.rs knock_loose). */
function signsInto(s: Float32Array, x0: number, y0: number, cx: number, cy: number, out: number[]): void {
  for (let o = 0; o + 5 < s.length; o += 6) {
    const x = s[o], y = s[o + 1];
    if (x < x0 || x >= x0 + CHUNK || y < y0 || y >= y0 + CHUNK) continue;
    const z = s[o + 2], hd = s[o + 3], shape = s[o + 4], design = s[o + 5];
    // (a design tells its own shape: the low three bits are for the boards, names and masts)
    const v = (shape & 7) + 8 * (design >= 0 && design < 31 ? design + 1 : 0);
    if (shape === 7) out.push(1, x - cx, y - cy, z + 3.75, 0.17, 3.75 - 0.17, 0, 0, ROADSIGN, v, hd, 0, 0, 0);
    else if (shape === 5 || shape === 6) {
      const [w, h, foot] = shape === 5 ? [2.4, 1.8, 2.1] : [3, 2.25, 2];
      out.push(5, x - cx, y - cy, z + (foot + h) / 2, w / 2, foot, h, 0, ROADSIGN, v, hd, 0, 0, 0);
    } else out.push(1, x - cx, y - cy, z + 1.3, 0.05, 1.25, 0, 0, ROADSIGN, v, hd, 0, 0, 0);
  }
}
/** the advert stands of `s` in the chunk from (x0, y0) as collision (wasm/accra-phys statics.rs PRIM_REC), at the sizes
 *  wasm/accra-ads draws them: a stand on a mast (a head, two or three, a lattice board) as its mast, a capsule to the
 *  top of its face, which stops a car as the city's large billboard does (12); one on two legs as a board on two posts
 *  under its face (PRIM_BOARD), knocked down as the city's medium billboard (13); a median lightbox and a chalk A-frame
 *  as boxes, knocked down by a slower car (AD_STAND, its kind the variant); a lamp's sign rides its lamp */
function adsInto(s: Float32Array, x0: number, y0: number, cx: number, cy: number, out: number[]): void {
  for (let o = 0; o + 8 < s.length; o += 9) {
    const x = s[o], y = s[o + 1];
    if (x < x0 || x >= x0 + CHUNK || y < y0 || y >= y0 + CHUNK) continue;
    const z = s[o + 2], hd = s[o + 3], kind = s[o + 4], w = s[o + 5], h = s[o + 6], clear = s[o + 7], thick = s[o + 8];
    const yaw = Math.PI / 2 - hd;
    if (kind <= 4) {
      const top = clear + h, r = 0.35 * (thick > 0 ? thick : kind === 3 ? 1.5 : kind === 1 ? 0.85 : 1);
      out.push(1, x - cx, y - cy, z + top / 2, r, top / 2 - r, 0, 0, 12, 0, hd, 0, 0, 0);
    } else if (kind === 8) out.push(5, x - cx, y - cy, z + (clear + h) / 2, w / 2, clear, h, 0, 13, 0, hd, 0, 0, 0);
    else if (kind === 5) out.push(0, x - cx, y - cy, z + (clear + h) / 2 + 0.05, 0.15, w / 2 + 0.03, (clear + h) / 2 + 0.05, yaw, AD_STAND, 5, hd, 0, 0, 0);
    else if (kind === 6) out.push(0, x - cx, y - cy, z + 0.525, 0.28, 0.24, 0.525, yaw, AD_STAND, 6, hd, 0, 0, 0);
  }
}
let wantT = 0;
let wanted = new Set<number>();
/** a part is to be made anew: the next want asks, though what is wanted is the same */
let afresh = false;
/** the parts held as they were until they are made anew (again) */
const stale = new Set<number>();
const chunkQueue: CollideChunk[] = [];

/** the chunk keys (both parts) whose 500 m cells come within COLLIDE_R of the focus or of where it will be in COLLIDE_AHEAD s */
function want(g: Game): void {
  const next = new Set<number>();
  const add = (x: number, z: number, r: number) => {
    const e = x, n = -z;
    const i0 = Math.floor((e - r - detail[0]) / CHUNK), i1 = Math.floor((e + r - detail[0]) / CHUNK);
    const j0 = Math.floor((n - r - detail[1]) / CHUNK), j1 = Math.floor((n + r - detail[1]) / CHUNK);
    for (let i = Math.max(0, i0); i <= Math.min(chunksX - 1, i1); i++) {
      for (let j = Math.max(0, j0); j <= Math.min(chunksY - 1, j1); j++) {
        // the cell's nearest point to the circle's centre
        const cx = Math.max(detail[0] + i * CHUNK, Math.min(e, detail[0] + (i + 1) * CHUNK));
        const cy = Math.max(detail[1] + j * CHUNK, Math.min(n, detail[1] + (j + 1) * CHUNK));
        if ((cx - e) ** 2 + (cy - n) ** 2 <= r * r) {
          for (let k = 0; k < PARTS; k++) next.add(i * 4096 + j + k * PART);
          if (poles || signs || ads || masts || steel || halts || shutters || stands) next.add(i * 4096 + j + POLES * PART);
          if (cityStands) next.add(i * 4096 + j + STANDS * PART);
        }
      }
    }
  };
  add(fx, fz, COLLIDE_R);
  add(fx + fvx * COLLIDE_AHEAD, fz + fvz * COLLIDE_AHEAD, COLLIDE_R * 0.5);
  // what is held but no longer near goes, with 150 m of slack so a chunk at the edge is not dropped and asked again
  for (const k of g.chunk_keys()) {
    if (next.has(k)) continue;
    const i = (k % PART) >> 12, j = k & 4095;
    const cx = Math.max(detail[0] + i * CHUNK, Math.min(fx, detail[0] + (i + 1) * CHUNK));
    const cy = Math.max(detail[1] + j * CHUNK, Math.min(-fz, detail[1] + (j + 1) * CHUNK));
    if ((cx - fx) ** 2 + (cy + fz) ** 2 > (COLLIDE_R + 150) ** 2) { g.chunk_remove(k); stale.delete(k); }
    else next.add(k);
  }
  for (const k of next) if (Math.floor(k / PART) === POLES && (stale.delete(k) || !g.chunk_has(k))) polesInto(g, k);
  let same = next.size === wanted.size;
  if (same) for (const k of next) if (!wanted.has(k)) { same = false; break; }
  if (same && !afresh) return;
  afresh = false;
  wanted = next;
  post({ type: 'want', keys: [...next].filter((k) => Math.floor(k / PART) !== POLES && (stale.has(k) || !g.chunk_has(k))) });
}

/** Every chunk's `part` made anew. What is held of it stays until the new is there, and the one goes out and the other in between two steps: the
 *  part has floors in it (the mall's, a station's platform, the dock), and for the quarter of a second it was out whoever stood on one fell through
 *  it (found 2 Jan 2027: 40 cm down into the dock whenever some sign or stall of the city changed). What still waits to go in goes. (The other parts' pieces stay in
 *  their queue. `wanted` was emptied here until 25 Dec 2026: insert() then dropped all that was waiting, and a building's
 *  walls and steps were missing for as long as its chunk was held.) */
function again(part: number): void {
  if (game) for (const k of game.chunk_keys()) if (Math.floor(k / PART) === part) stale.add(k);
  for (let i = pieceAt; i < pieces.length; i++) if (Math.floor(pieces[i].key / PART) === part) pieces[i].key = -1;
  afresh = true;
}

let applyMs = 0, applyMax = 0;
/** a part's meshes and primitives, waiting to go into the world a few a tick (the ground went in when it arrived) */
interface Piece { key: number; cx: number; cy: number; mesh: CollideChunk['meshes'][number] | null; prims: Float32Array | null; cut?: Uint32Array }
const pieces: Piece[] = [];
let pieceAt = 0;

/** a part arrives: its ground goes in at once (wheels and feet need it first, and a 65 x 65 heightfield is cheap),
 *  the rest waits its turn. A part already held stays as it is: a second copy (asked for again while the first was on
 *  its way) would take out its buildings, decks and kerbs, under whoever was on them, until its pieces went in again. */
function arrive(g: Game, c: CollideChunk): void {
  const anew = stale.delete(c.key);
  if (!anew && (!wanted.has(c.key) || g.chunk_has(c.key))) return;
  if (anew) g.chunk_remove(c.key);
  g.chunk_begin(c.key, c.cx, c.cy, true);
  for (const t of c.tiles) g.chunk_heightfield(t.nx, t.nz, t.cell, t.e0, t.n0, t.h);
  if (c.roads.length) g.chunk_roads(c.roads);
  g.chunk_end();
  const from = pieces.length;
  for (const m of c.meshes) pieces.push({ key: c.key, cx: c.cx, cy: c.cy, mesh: m, prims: null });
  if (c.prims.length) pieces.push({ key: c.key, cx: c.cx, cy: c.cy, mesh: null, prims: c.prims });
  // (the ground over the open drains is taken out last, once the ground round them is in: never a hole to fall through)
  if (c.cut?.length) pieces.push({ key: c.key, cx: c.cx, cy: c.cy, mesh: null, prims: null, cut: c.cut });
  // (in place of what was there: all of it now, so that nothing is missing when the next step is taken)
  if (anew) for (const p of pieces.splice(from)) put(g, p);
}

function put(g: Game, p: Piece): void {
  g.chunk_begin(p.key, p.cx, p.cy, false);
  // (a walls mesh with its triangles' materials: blows break it by them, wasm/accra-phys lib.rs wall_hit)
  if (p.mesh) { if (p.mesh.m) g.chunk_walls(p.mesh.v, p.mesh.i, p.mesh.m); else g.chunk_mesh(p.mesh.kind, p.mesh.v, p.mesh.i); }
  if (p.prims) g.chunk_prims(p.prims);
  if (p.cut) g.chunk_cut(p.cut);
  g.chunk_end();
}

/** pieces into the world until `budget` ms have gone (at least one a tick) */
function insert(g: Game, budget: number): void {
  const t0 = performance.now();
  while (pieceAt < pieces.length) {
    const p = pieces[pieceAt];
    pieces[pieceAt++] = null as unknown as Piece;
    if (!wanted.has(p.key)) continue;
    const t1 = performance.now();
    put(g, p);
    const ms = performance.now() - t1;
    applyMs = applyMs ? applyMs + (ms - applyMs) * 0.1 : ms;
    applyMax = Math.max(applyMax, ms);
    if (performance.now() - t0 > budget) break;
  }
  if (pieceAt === pieces.length) { pieces.length = 0; pieceAt = 0; }
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as GameRequest;
  if (m.type === 'init') {
    detail = m.detail; chunksX = m.chunksX; chunksY = m.chunksY;
    log = m.log === true;
    fractureOn = m.fracture === true;
    lag = import.meta.env.DEV ? Math.max(0, Number(m.lag) || 0) : 0;
    shared = m.sab ? makeShared(m.sab) : null;
    const t0 = performance.now();
    const npc = m.dataRoot + 'npc/';
    // (the road rage's clips play only with Quality.gameRage: without it the people do not rage, nobody is drawn at the
    // wheel but the stand-in, nothing else changes)
    const opt = <T,>(p: Promise<Response>, read: (r: Response) => Promise<T>) => p.then((r) => (r.ok ? read(r) : null)).catch(() => null);
    const rage = m.rage !== false;
    // (the body's own moves are gameplay: on every preset)
    Promise.all([Promise.all([init(), __EDITOR__ ? import('../game/graphs/generated/watched').then((w) => { graphsNow = w.GRAPHS; }) : null]).then(([w]) => w), fetch(npc + 'vehicles.json').then((r) => r.json() as Promise<VehiclesJson>),
      // (the moves kit only where the page asks for it: src/game/moves.ts)
      ...['clips', 'clips.game', ...(m.mocap ? ['clips.kit'] : [])].map((f) => Promise.all([opt(fetch(`${npc}${f}.json`), (r) => r.json() as Promise<ClipsMeta>), opt(fetch(`${npc}${f}.bin`), (r) => r.arrayBuffer())]).then(([meta, bin]) => ({ meta, bin })))]).then(([w, vj, ...packs]) => {
      memory = w.memory;
      game = new Game();
      touch.on(game);
      sea.on(game, memory);
      game.set_models(modelTable(vj));
      // (the page throws a crash's real pieces off walls and jersey units: src/destruct/pieces.ts)
      game.set_wall_debris(!fractureOn);
      game.set_doors(doorTable(vj));
      game.set_lids(lidTable(vj));
      game.set_kinds(kindTable(vj));
      game.set_bikes(bikeTable(vj));
      setAnim(game, [0, 1, 2].map((k) => packs[k] ?? { meta: null, bin: null }), rage);
      if (packs[2]?.meta && packs[2].bin) {
        const k = kitTable(packs[2].meta.clips as KitClip[], clipIndex);
        game.set_kit(k.recs, k.roots);
        kit = true;
      }
      // (the pose at the wheel: the drivers' own, so the player drawn there sits as they do, and gets in and out of it:
      // wasm/accra-phys board.rs)
      if (vj.driver?.poses.rig?.length === 216) game.set_seat_pose(new Float32Array(vj.driver.poses.rig));
      // the graphs (src/game/graphs): their handlers over the game's API
      // (a graph's sound goes to the sound bus when there is one, not to the page)
      const ctx = new Ctx(game as unknown as GameApi, (p) => { if (p.type === 'sound' && sound.on) sound.graph(p.sound, p.x, p.y, p.z, p.volume); else post(p); }, import.meta.env.DEV);
      const sg = game;
      ctx.onGesture = (p, clip, secs) => sound.gesture(p, clip, secs, sg);
      // (the craft after them, by kind: wasm/accra-phys craft_ride.rs craft_models)
      ctx.setModels([...vj.models.map((x) => x.name), ...CRAFT_NAMES], Int32Array.from([...vj.models.map(roleOf), ...CRAFT_NAMES.map(() => ROLE_BOAT)]));
      if (craftsNow) game.set_crafts(craftsNow);
      if (moversNow) game.set_movers(moversNow);
      if (gatesNow) game.set_gates(gatesNow);
      if (trainsNow) game.set_trains(...trainsNow);
      ctx.setClips(clipIndex);
      // (the physics' numbers by key for the graphs' physics nodes: vehicle.handling sets the car's)
      const tunes = new Map((JSON.parse(tune_info()) as { key: string }[]).map((d, i) => [d.key, i]));
      ctx.setTunables(tunes, set_tune, get_tune);
      // (the player's tiring and sweat only where the page asks for them: the game without them plays as it did)
      if (m.tiring !== true) for (const key of ['stam.on', 'sweat.on']) { const k = tunes.get(key); if (k !== undefined) set_tune(k, 0); }
      if (paramsNow) ctx.takeParams(paramsNow);
      graphs = new Graphs(ctx, graphsNow);
      engineKit = new Kit(game, ctx, graphs, [...vj.models.map((x) => x.name), ...CRAFT_NAMES], post, ready, () => started, () => !!game && !wanted.size && pieceAt >= pieces.length);
      const walls = engineKit;
      sound.behind = (x, y, z) => (walls.rays ? walls.hearing.behind(sg, inView![IN.camX], inView![IN.camY], inView![IN.camZ], x, y, z) : 0);
      sound.room = walls.room;
      for (const a of kitAsked.splice(0)) engineKit.take(a, outView);
      pg = new Playground(game, ctx, (r) => post(r), clipIndex, () => look?.skels, m.mocap === true, () => look?.riders);
      pg.press = (bits) => { pgPressed |= bits; };
      post({ type: 'graphs', ids: graphs.ids });
      if (look?.own) game.set_skeleton(look.skel, look.own);
      if (look) game.set_player_look(look.variant, look.skel);
      if (look?.skels) game.set_skeletons(look.skels);
      if (look?.riders) game.set_riders(look.riders);
      if (look?.drivers) game.set_drivers(look.drivers);
      if (look?.loads) game.set_loads(look.loads);
      post({ type: 'ready', ms: Math.round(performance.now() - t0), wasmKB: Math.round(w.memory.buffer.byteLength / 1024) });
    }).catch((err: unknown) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }));
  } else if (m.type === 'start') {
    if (!game || running) return;
    running = true;
    last = performance.now();
    acc = 0;
    tickEnd = 0;
    fx = m.x; fz = m.z;
    if (shared) Atomics.store(shared.ctl, C.run, 1);
    setTimeout(tick, 0);
  } else if (m.type === 'mesh') {
    if (game) {
      game.set_mesh(m.model, m.pos, m.nrm, m.idx, m.wheel);
      for (const slot of waitingMesh.get(m.model) ?? []) dentQueue.add(slot);
      waitingMesh.delete(m.model);
    }
  } else if (m.type === 'poles' || m.type === 'signs' || m.type === 'powerPoles' || m.type === 'ads' || m.type === 'masts' || m.type === 'grid' || m.type === 'rail' || m.type === 'mall' || m.type === 'trade') {
    // (the sites, the signs, the power lines or the advert stands changed: every chunk's part 3 again, as want() finds it
    // missing)
    if (m.type === 'poles') poles = m.r; else if (m.type === 'signs') signs = m.r.length ? m.r : null;
    else if (m.type === 'ads') ads = m.r.length ? m.r : null; else if (m.type === 'masts') masts = m.r.length ? m.r : null;
    else if (m.type === 'grid') steel = m.r.length ? m.r : null; else if (m.type === 'rail') halts = m.r.length ? m.r : null; else if (m.type === 'mall') shutters = m.r.length ? m.r : null;
    else if (m.type === 'trade') stands = m.r.length ? m.r : null; else powerPoles = m.r.length ? m.r : null;
    again(POLES);
  } else if (m.type === 'movers') {
    moversNow = m.r;
    game?.set_movers(m.r);
  } else if (m.type === 'gates') {
    gatesNow = m.r;
    game?.set_gates(m.r);
  } else if (m.type === 'trains') {
    trainsNow = [m.r, m.aboard];
    game?.set_trains(m.r, m.aboard);
  } else if (m.type === 'crafts') {
    craftsNow = m.r;
    game?.set_crafts(m.r);
  } else if (m.type === 'errand') {
    // (nowhere to go, or not on their feet: it is over before it began)
    if (!game?.errand_go(m.way, m.to, m.act, m.heading, m.kind)) post({ type: 'errand', what: 1, act: m.act, x: 0, y: 0, z: 0 });
  } else if (m.type === 'craft') {
    game?.craft_put(m.kind, m.design, m.x, m.y, m.z, m.heading, m.board);
  } else if (m.type === 'stands') {
    cityStands = true;
    again(STANDS);
  } else if (m.type === 'skels') {
    // (an outfit's slot has another body in it: src/npc/outfits.ts)
    if (look) Object.assign(look, { skels: m.skels, riders: m.riders, drivers: m.drivers });
    game?.set_skeletons(m.skels);
    game?.set_riders(m.riders);
    game?.set_drivers(m.drivers);
  } else if (m.type === 'look') {
    look = m;
    // (a skeleton of his own, the main character's: its joints first, then the player is put on it)
    if (m.own) game?.set_skeleton(m.skel, m.own);
    game?.set_player_look(m.variant, m.skel);
    if (m.skels) game?.set_skeletons(m.skels);
    if (m.riders) game?.set_riders(m.riders);
    if (m.drivers) game?.set_drivers(m.drivers);
    if (m.loads) game?.set_loads(m.loads);
    sound.setMen(m.riders);
  } else if (m.type === 'params') {
    paramsNow = { ...paramsNow, ...m.values };
    graphs?.ctx.takeParams(m.values);
  } else if (m.type === 'sea' || m.type === 'seaNoise' || m.type === 'seaBeach' || m.type === 'seaWindow' || m.type === 'waters' || m.type === 'waterAsk') {
    sea.take(m);
  } else if (m.type === 'touch') {
    touch.set(m, game);
  } else if (m.type === 'hands') {
    game?.hands_take(m.item, m.mode, m.side);
  } else if (m.type === 'rodFish') {
    game?.rod_fish(m.kind, m.long, m.kg, m.wait);
  } else if (m.type === 'link') {
    link = new Link(m.port, m.sab);
  } else if (m.type === 'sound') {
    sound.set(m);
  } else if (m.type === 'service') {
    // (done to a vehicle: wasm/accra-phys health.rs)
    game?.service(m.slot, SERVICE[m.what], m.value ?? 0, m.value2 ?? 0);
  } else if (m.type === 'kit') {
    if (engineKit) engineKit.take(m, outView); else kitAsked.push(m);
  } else if (m.type === 'stop') {
    sound.stop();
    running = false;
    started = false;
    if (shared) Atomics.store(shared.ctl, C.run, 0);
  } else if (m.type === 'input') {
    axes.set(m.axes);
    held = m.held; pressed |= m.pressed; hands = m.hands; handsPressed |= m.handsPressed; lookX += m.lookX; lookY += m.lookY; zoom += m.zoom;
  } else if (m.type === 'chunk') {
    if (m.data) chunkQueue.push(m.data);
  } else if (m.type === 'pg') {
    if (!pg || !game) return;
    if (m.op === 'info') pg.info();
    else if (m.op === 'set') set_tune(m.k, m.v);
    else if (m.op === 'reset') { tune_reset(); pg.info(); }
    else if (m.op === 'time') { pg.scale = Math.max(0.01, Math.min(2, m.scale)); pg.paused = m.paused; }
    else if (m.op === 'step') pgStep = Math.max(1, Math.min(120, m.n));
    else if (m.op === 'scene') pg.scene(m.name, m.args);
    else if (m.op === 'watch') pg.watching = m.on;
    else if (m.op === 'row') game.pg_row(m.slot, m.n, m.gap);
  } else if (m.type === 'pieces') {
    // (the chunk's walls as they are now first, where it is held: no piece starts inside the wall it broke from)
    if (game && m.walls && game.chunk_has(m.walls.key)) {
      const [cx, cy] = [detail[0] + (((m.walls.key % PART) >> 12) + 0.5) * CHUNK, detail[1] + ((m.walls.key & 4095) + 0.5) * CHUNK];
      game.chunk_walls_clear(m.walls.key);
      for (const q of m.walls.meshes) { game.chunk_begin(m.walls.key, cx, cy, false); if (q.m) game.chunk_walls(q.v, q.i, q.m); game.chunk_end(); }
    }
    game?.fracture(m.bodies);
    if (m.boxes.length) game?.fracture_boxes(m.boxes);
  } else if (m.type === 'snapBack') {
    if (spare.length < 4) spare.push(m.buf);
  }
};

