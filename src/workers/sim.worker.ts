// The street-life simulation's worker: vehicles, people, dogs and birds near the camera (wasm/accra-sim, Rust).
// It fetches the lane graph (pipeline traffic.py -> traffic.bin) once, after the city is flyable, gives every point of
// it the height of the terrain as drawn, and from then on answers each step message with a snapshot: a float
// texture's worth of instance records the main thread uploads as it is (src/npc/life.ts).
//
// Cost (perf-gate): one call into wasm a step and one copy of the snapshot out of its memory into a buffer that is
// transferred; buffers go back and forth, so nothing is allocated per step beyond the message itself. The page sends
// a step every 50 ms of game time and only when the last snapshot has come back, so work cannot pile up.
//
// The far traffic (src/npc/flow.ts) rides along: after a step the simulation says whether it has laid its records out
// again (when the camera has moved 250 m: once every several seconds), and then this worker writes the ground's height
// at the pieces' ends, a few thousand a step, and posts the buffer as a message of its own. All of it after the step's
// snapshot has gone, which therefore never waits.
import init, { Sim } from '../wasm/sim/accra_sim.js';
import { DECK_DROP, ROAD_Y } from '../gen/roadKinds';
import { BridgeIndex, joined } from '../bridges/path';
import { initGround } from '../gen/groundKernel';
import { BED_N, MESH_STEP, MeshGround, RoadBed, TerrainSampler } from '../gen/terrainSampler';
import { FLOW_REC, H, type SimNearLimits, type SimRequest, type SimResponse } from '../npc/layout';
import { Crossings } from '../rail/crossings';
import { shutAt, shuttles, type RouteFile, type Shuttle } from '../rail/timetable';
import type { WorkerScope } from './protocol';
import { CMD, CMD_REC, Link, NEAR_LEN, OB_LEN } from '../game/link';
import { BusWriter, SH } from '../sound/bus';
import { TouchOut } from '../shore/touch';

const scope = self as unknown as WorkerScope;
let sim: Sim | null = null;
let memory: WebAssembly.Memory | null = null;
let outView: Float32Array | null = null;
let terrain: TerrainSampler | null = null;
/** the ground as drawn (flat on the terrain mesh's triangles): the roads lie on it and the game's heightfield is it */
let drawn: MeshGround | null = null;
/** the level crossings (Quality.railCrossings, src/rail/crossings.ts): a road's surface rises onto each one's table */
let xings: Crossings | null = null;
/** the trains on their timetables, and the crossings' shut flags from them (src/rail/timetable.ts shutAt: a quarter
 *  second apart on the trains' clock, sent to the simulation when one changes; the same on every preset) */
let trainsOn: Shuttle[] | null = null;
let shut: Uint8Array | null = null;
let shutT = -1;
/** the ground's height under a road at (x, y) as drawn, with a crossing's table where there is one */
const onRoad = (x: number, y: number, high: boolean): number => drawn!.at(x, y, high) + ROAD_Y + (xings ? xings.liftAt(x, y) : 0);
/** the far traffic is on (a radius and a cap in the configuration), and the buffer the page handed back */
let flowOn = false;
let flowSpare: ArrayBuffer | null = null;

/** the bridges (src/bridges): a road point a bridge carries takes the deck's height (the point's own, from the lane
 *  data or the ground, tells which bridge, if any: src/bridges/path.ts BridgeIndex.roadZ) */
let bridges: BridgeIndex | null = null;
function deckZ(x: number, y: number, z: number, onGround: boolean): number {
  if (!bridges) return z;
  const b = bridges.roadZ(x, y, onGround ? NaN : z, z);
  return b === b ? b + ROAD_Y : z;
}

/** a deck's height from traffic.bin as the deck is drawn (wasm/accra-gen/src/roads/decks.rs): DECK_DROP
 *  under its record, and never under the ground as drawn + 2 cm, where it comes down onto ground the road bed has
 *  raised (by a junction the lanes rode 8 to 12 cm under the deck drawn on it) */
function deckAt(x: number, y: number, z: number, high: boolean): number {
  return Math.max(z - DECK_DROP, drawn!.at(x, y, high) + 0.02) + ROAD_Y;
}

/** The height profiles the simulation has asked for (roads newly in range): at most 4,000 points a step, about a
 *  millisecond, and only while new roads keep coming. A road on a deck brings its own heights; the rest are the
 *  terrain's, or the ground as it was beside a cutting for a ring over one. */
function profiles(s: Sim): void {
  const n = s.profile_begin(4000);
  if (!n || !memory || !drawn) return;
  const buf = memory.buffer;
  const qx = new Float32Array(buf, s.qx_ptr(), n), qy = new Float32Array(buf, s.qy_ptr(), n), qz = new Float32Array(buf, s.qz_ptr(), n);
  const high = new Uint8Array(buf, s.qh_ptr(), n);
  for (let i = 0; i < n; i++) {
    qz[i] = deckZ(qx[i], qy[i], qz[i] === qz[i] ? deckAt(qx[i], qy[i], qz[i], high[i] !== 0) : onRoad(qx[i], qy[i], high[i] !== 0), qz[i] !== qz[i]);
  }
  s.profile_commit();
}

/** the ground round those off the roads who have gone a stride since it was last measured, for their shadows (wasm/accra-sim tilt.rs): at
 *  most 96 heights a step */
function tilts(s: Sim): void {
  const n = s.tilt_begin();
  if (!n || !memory || !drawn) return;
  const buf = memory.buffer, x = new Float32Array(buf, s.tilt_x(), n), y = new Float32Array(buf, s.tilt_y(), n), z = new Float32Array(buf, s.tilt_z(), n);
  for (let i = 0; i < n; i++) z[i] = drawn.at(x[i], y[i]);
  s.tilt_commit();
}

/** The street paths near a point for the editor (wasm/accra-sim lib.rs paths_near): the heights its layers leave to the
 *  ground (no profile made there yet, and none kept from an answer before: pathgeom.rs GroundMemo) given here, with the
 *  ground the vehicles and walkers stand on (as profiles()), so the page does none of it; their places, listed at the
 *  end, dropped. A height given as -1000 and a little is that much over the ground (a walker on a raised sidewalk). */
function pathsNear(raw: Float32Array): Float32Array {
  const len = raw.length, nf = len ? raw[len - 1] : 0, end = len - 1 - nf;
  if (!len || end < 0) return new Float32Array(0);
  if (drawn) for (let k = 0; k < nf; k++) {
    const i = raw[end + k], z = raw[i];
    const lift = xings ? xings.liftAt(raw[i - 2], raw[i - 1]) : 0;
    raw[i] = drawn.at(raw[i - 2], raw[i - 1], false) + ROAD_Y + (z === z ? Math.max(z + 1000, lift) : lift);
  }
  return raw.subarray(0, end);
}

/** The editor's street path lines (wasm/accra-sim lib.rs paths_lines, in the GPU's layout: east, height, -north): the
 *  heights they leave to the ground given here as pathsNear does, their places, listed at the end, dropped. */
function pathsLines(raw: Float32Array): Float32Array {
  const len = raw.length, nf = len ? raw[len - 1] : 0, end = len - 1 - nf;
  if (!len || end < 0) return new Float32Array(0);
  if (drawn) for (let k = 0; k < nf; k++) {
    const i = raw[end + k];
    raw[i] = drawn.at(raw[i - 1], -raw[i + 1], false) + ROAD_Y + Math.max(raw[i] + 1000, xings ? xings.liftAt(raw[i - 1], -raw[i + 1]) : 0);
  }
  return raw.subarray(0, end);
}

/** The far traffic's records, when the simulation has laid them out again: heights for the pieces' ends as in
 *  profiles(), FLOW_POINTS of them a step (a layout has 1,300 to 12,000: one to four steps), then one copy of the records
 *  in use into a buffer of the cap's size, which is transferred; the page hands the one before back, so two go back
 *  and forth. `flowN`: the points of the layout in hand (-1 = none), `flowAt`: how many have their height. */
const FLOW_POINTS = 3000;
let flowN = -1, flowAt = 0, flowMs = 0, flowRust = 0;
function flow(s: Sim): void {
  if (!memory || !drawn) return;
  const t0 = performance.now();
  if (flowN < 0) {
    flowN = s.flow_begin();
    if (flowN < 0) return;
    flowAt = 0;
    flowMs = 0;
    flowRust = performance.now() - t0;
  }
  let buf = memory.buffer;
  const n = flowN, end = Math.min(n, flowAt + FLOW_POINTS);
  const qx = new Float32Array(buf, s.flow_qx_ptr(), n), qy = new Float32Array(buf, s.flow_qy_ptr(), n), qz = new Float32Array(buf, s.flow_qz_ptr(), n);
  const high = new Uint8Array(buf, s.flow_qh_ptr(), n);
  for (let i = flowAt; i < end; i++) {
    qz[i] = deckZ(qx[i], qy[i], qz[i] === qz[i] ? deckAt(qx[i], qy[i], qz[i], high[i] !== 0) : onRoad(qx[i], qy[i], high[i] !== 0), qz[i] !== qz[i]);
  }
  flowAt = end;
  if (end < n) { flowMs += performance.now() - t0; return; }
  flowN = -1;
  const t1 = performance.now();
  const count = s.flow_commit();
  flowRust += performance.now() - t1;
  buf = memory.buffer;
  const bytes = s.flow_len() * 4, floats = count * FLOW_REC;
  const out = flowSpare && flowSpare.byteLength === bytes ? flowSpare : new ArrayBuffer(bytes);
  flowSpare = null;
  new Float32Array(out, 0, floats).set(new Float32Array(buf, s.flow_ptr(), floats));
  const info = new Float32Array(buf, s.flow_info_ptr(), 4);
  scope.postMessage({ type: 'flow', buf: out, n: count, ox: info[0], oy: info[1], reach: info[2], fill: info[3], ms: flowMs + performance.now() - t0,
    rustMs: flowRust } satisfies SimResponse, [out]);
}

/** how common each hairstyle is (the editor's hair library), kept for the simulation if it is not there yet */
let hairWeights: Float32Array | null = null;
/** and the vehicles' (the editor's vehicles' viewer), and the clothing library's palettes and outfits */
let modelWeights: Float32Array | null = null, modelTaxi: Float32Array | null = null;
const paletteSet = new Map<number, Float32Array>();
let wardrobeSet: Extract<SimRequest, { type: 'wardrobe' }> | null = null;
let slotSet: Extract<SimRequest, { type: 'slots' }> | null = null;
/** the stands and the porters' circles last given (hawk.rs) */
let standsSet: Float32Array | null = null, portersSet: Float32Array | null = null, limitsSet: SimNearLimits | null = null;

async function start(m: Extract<SimRequest, { type: 'init' }>): Promise<void> {
  const t0 = performance.now();
  const [wasm, res] = await Promise.all([init(), fetch(m.dataRoot + 'traffic.bin'), initGround()]);
  if (!res.ok) throw new Error(`traffic.bin: HTTP ${res.status}`);
  const packed = await res.arrayBuffer();
  const raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  memory = wasm.memory;
  const s = new Sim(raw, m.cfg, m.models, m.clips, m.variants, m.seed);
  if (m.motions) { s.set_clips(m.motions.table, m.motions.seats, m.motions.frames); s.set_looks(m.motions.looks); }
  if (!s.ok()) throw new Error('traffic.bin is not a lane graph this build reads');
  // the room beside the roads before the first roof or wall (pipeline walkroom.py): walkers keep inside it, and a
  // vehicle going round something in its lane keeps inside it on the verge. Optional: without it all counts as open
  try {
    const rr = await fetch(m.dataRoot + 'walkroom.bin');
    if (rr.ok) {
      const room = new Uint8Array(await new Response(new Blob([await rr.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      if (!s.set_room(room)) console.warn('street life: walkroom.bin was made from another lane graph; rebuild it: cd pipeline && uv run python -m accra_pipeline.walkroom');
    }
  } catch { /* (no room data: as before) */ }
  // Heights. The points things stand at (stalls and stops, bird spots, parking spots, the wander points away from
  // the roads) take the terrain's height now. Roads take theirs as they come into use (profiles(), after each step):
  // the terrain as drawn, sampled every 4 m along each road at both its edges, so wheels and feet meet the ground on
  // a rise between two far-apart corner points and on a cross slope.
  terrain = new TerrainSampler(m.terrain, true);
  if (m.crossings) xings = await Crossings.load(m.dataRoot + 'rail/crossings.json');
  // (the roads through them take their heights every metre, so the street rides the tables: graph.rs PSTEP_FINE)
  if (xings) {
    // (ten numbers a crossing: its box, and its strip of track, where the sidewalks stop: graph.rs set_fine)
    const b = new Float32Array(xings.n * 10), st = [0, 0, 0], p = [0, 0], d = [0, 0];
    for (let i = 0; i < xings.n; i++) {
      xings.strip(i, st);
      const mid = (st[0] + st[1]) / 2;
      xings.point(i, mid, 0, p); xings.dir(i, mid, d);
      b.set([xings.box[4 * i], xings.box[4 * i + 1], xings.box[4 * i + 2], xings.box[4 * i + 3], p[0], p[1], d[0], d[1], (st[1] - st[0]) / 2, st[2]], i * 10);
    }
    s.set_fine(b);
    // (where a train runs over one, its road is shut before each train)
    if (xings.route.some((r) => r >= 0)) {
      try {
        const r = await fetch(m.dataRoot + 'rail/routes.json');
        if (r.ok) { trainsOn = shuttles((await r.json()) as RouteFile); shut = new Uint8Array(xings.n); }
      } catch { /* (no routes: no trains, the roads never shut) */ }
    }
  }
  if (m.bridges?.length) bridges = new BridgeIndex(joined(m.bridges));
  // (the ground laid flat under the roads: the road chunks' tiles the page has, and from now on as they come)
  terrain.bed = new RoadBed(m.terrain.detail.bounds);
  for (const b of bedsWaiting.values()) terrain.bed.set(b.ci, b.cj, b.tile);
  bedsWaiting.clear();
  if (m.rides) await rides(s, m.dataRoot, m.rides);
  drawn = new MeshGround(terrain);
  pointsOf(s);
  standOn(-Infinity, -Infinity, Infinity, Infinity);
  // (the street paths as edited in the world editor, over the city's own: its copy of the city keeps the heights just
  // given, and only spots the edits placed or moved need theirs)
  if (m.paths?.length) {
    const t1 = performance.now();
    s.paths_edit(m.paths);
    pointsOf(s);
    standNew();
    pathsMs = performance.now() - t1;
  }
  flowOn = m.cfg.length > 14 && m.cfg[13] > 0 && m.cfg[14] > 0;
  s.rides_ready();
  sim = s;
  if (hairWeights) s.set_hair_weights(hairWeights);
  if (modelWeights) s.set_model_weights(modelWeights);
  if (modelTaxi) s.set_model_taxi(modelTaxi);
  for (const [k, c] of paletteSet) s.set_palette(k, c);
  if (wardrobeSet) s.set_wardrobe(wardrobeSet.w, wardrobeSet.men, wardrobeSet.beach);
  if (slotSet) s.set_slots(slotSet.ver, slotSet.t);
  if (standsSet) s.set_stands(standsSet);
  if (portersSet) s.set_porters(portersSet);
  touch.on(s);
  if (limitsSet) s.set_near_limits(limitsSet.full, limitsSet.near, limitsSet.hair);
  s.sound_set(soundVoices, soundReach);
  if (pathsMs) console.info(`street life: street path edits applied in ${pathsMs.toFixed(1)} ms`);
  scope.postMessage({ type: 'ready', ms: Math.round(performance.now() - t0), bytes: packed.byteLength, edges: 0 } satisfies SimResponse);
}

// ---- the game (?game=1, Quality.gameTraffic): the player and what the game has in the street, from the game worker,
// and the vehicles and people near the player back to it, worker to worker (src/game/link.ts, wasm/accra-sim game.rs)
let link: Link | null = null;
/** the marks people's, dogs' and quads' feet and tyres leave, for the shore's worker (Quality.shorePrints) */
const touch = new TouchOut();
let obsView: Float32Array | null = null, nearView: Float32Array | null = null;
function gameViews(s: Sim, m: WebAssembly.Memory): void {
  if (obsView && obsView.buffer === m.buffer) return;
  obsView = new Float32Array(m.buffer, s.game_obs_ptr(), OB_LEN);
  nearView = new Float32Array(m.buffer, s.game_near_ptr(), NEAR_LEN);
}
/** the points things stand at (count and the x, y, z arrays' addresses in the simulation's memory) */
let points: [number, number, number, number][] = [];
function pointsOf(s: Sim): void {
  points = [[s.n_spots(), s.sx_ptr(), s.sy_ptr(), s.sz_ptr()], [s.n_bird_spots(), s.bx_ptr(), s.by_ptr(), s.bz_ptr()],
    [s.n_parking(), s.kx_ptr(), s.ky_ptr(), s.kz_ptr()], [s.n_wander(), s.wx_ptr(), s.wy_ptr(), s.wz_ptr()]];
  // (the beaches' rides, last: standNew reads the wander points by their place)
  if (s.rides_n()) points.push([s.rides_n(), s.rides_x_ptr(), s.rides_y_ptr(), s.rides_z_ptr()]);
}
/** The beaches' rides (public/data/v1/beach-rides.json, docs/worklog/quads-session.md) handed to the simulation as numbers
 *  (rides.rs set_rides); the kinds it does not ride (a horse) are left out. Without the file: no quads. */
async function rides(s: Sim, root: string, o: { model: number; most: number }): Promise<void> {
  type Ride = { kind?: string; path: number[][]; loop?: string; count?: number; speed?: number[]; width?: number };
  type Hire = { kind?: string; x: number; y: number; heading?: number; colour?: string };
  const PAINT: Record<string, number> = { red: 0xc4161c, blue: 0x1a4fa8, yellow: 0xe8b008, green: 0x1f7a35, black: 0x16181b };
  try {
    const r = await fetch(root + 'beach-rides.json');
    if (!r.ok) return;
    const j = (await r.json()) as { rides?: Ride[]; parked?: Hire[] };
    const a = (j.rides ?? []).filter((t) => t.kind === 'quad' && t.path?.length > 1), p = (j.parked ?? []).filter((t) => t.kind === 'quad');
    const d = [a.length];
    for (const t of a) d.push(t.count ?? 1, (t.speed?.[0] ?? 10) / 3.6, (t.speed?.[1] ?? 30) / 3.6, t.loop === 'loop' ? 1 : 0, t.width ?? 3.8, t.path.length, ...t.path.flatMap(([x, y]) => [x, y]));
    d.push(p.length);
    for (const t of p) d.push(t.x, t.y, t.heading ?? 0, PAINT[t.colour ?? ''] ?? (/^#?[0-9a-f]{6}$/i.test(t.colour ?? '') ? parseInt(t.colour!.replace('#', ''), 16) : -1));
    s.set_rides(Float32Array.from(d), o.model, o.most);
  } catch (e) { console.warn('street life: beach-rides.json could not be read', e); }
}
/** the street paths' edits applied at the start (ms), told with 'ready' */
let pathsMs = 0;
/** The street paths as edited (src/traffic/simPaths.ts): all of them over the city's own, the street emptied and filled
 *  again, the walking spots (their array may have moved) put on the ground. Only when an edit changes: a few tens of
 *  ms in this worker, between two steps. */
function pathsEdit(id: number, d: Float32Array): void {
  if (!sim) { scope.postMessage({ type: 'pathsEdit', id, out: new Float32Array(0), ms: 0, rustMs: 0 } satisfies SimResponse); return; }
  const t0 = performance.now();
  const out = new Float32Array(sim.paths_edit(d));
  const rust = performance.now() - t0;
  pointsOf(sim);
  standNew();
  scope.postMessage({ type: 'pathsEdit', id, out, ms: performance.now() - t0, rustMs: rust } satisfies SimResponse, [out.buffer]);
}
/** the walking spots with no height yet (placed or moved by the street paths' edits) put on the ground */
function standNew(): void {
  if (!memory || !drawn) return;
  const [n, xp, yp, zp] = points[3], buf = memory.buffer;
  const x = new Float32Array(buf, xp, n), y = new Float32Array(buf, yp, n), z = new Float32Array(buf, zp, n);
  for (let i = 0; i < n; i++) if (z[i] !== z[i]) z[i] = drawn.at(x[i], y[i]);
}
/** road chunks' ground laid flat under their roads that came before the simulation (src/gen/terrainSampler.ts RoadBed) */
const bedsWaiting = new Map<number, { ci: number; cj: number; tile: Float32Array | null }>();
/** the points things stand at inside a box take the ground's height as it now is */
function standOn(x0: number, y0: number, x1: number, y1: number): void {
  if (!memory || !drawn) return;
  const buf = memory.buffer;
  for (const [n, xp, yp, zp] of points) {
    const x = new Float32Array(buf, xp, n), y = new Float32Array(buf, yp, n), z = new Float32Array(buf, zp, n);
    for (let i = 0; i < n; i++) if (x[i] >= x0 && x[i] <= x1 && y[i] >= y0 && y[i] <= y1) z[i] = drawn.at(x[i], y[i]);
  }
  sim?.rides_ready();
}
/** A road chunk's ground laid flat came, changed or went: what stands in it is put on it again, and the roads that
 *  reach into it ask for their heights again (those in use keep their old ones until the new come; those far from the
 *  camera give theirs up until next used: wasm/accra-sim refresh_box). */
function bedTile(ci: number, cj: number, tile: Float32Array | null): void {
  if (!terrain?.bed || !sim) { bedsWaiting.set(ci * 4096 + cj, { ci, cj, tile }); return; }
  terrain.bed.set(ci, cj, tile);
  const d = terrain.t.detail.bounds, span = BED_N * MESH_STEP;
  const x0 = d[0] + ci * span, y0 = d[1] + cj * span;
  standOn(x0, y0, x0 + span, y0 + span);
  sim.refresh_box(x0, y0, x0 + span, y0 + span);
}

/** what the game has taken (a car hit hard, a person knocked down) and handed back */
function gameCommands(c: Float32Array): void {
  if (!sim) return;
  for (let o = 0; o + CMD_REC <= c.length; o += CMD_REC) {
    if (c[o] === CMD.takeCar) sim.game_take_vehicle(c[o + 1], c[o + 2]);
    else if (c[o] === CMD.takePerson) sim.game_take_person(c[o + 1], c[o + 2]);
    // (shots: whoever hears them runs)
    else if (c[o] === CMD.alarm) sim.alarm(c[o + 3], c[o + 4], c[o + 1]);
    else if (c[o] === CMD.givePerson) sim.game_give_person(c[o + 1], c[o + 2], c[o + 3], c[o + 4], c[o + 5], c[o + 6], c[o + 7]);
  }
}

// ---- the engines heard (Quality.engineVoices: wasm/accra-sim sound.rs), into the sound bus the audio thread reads
// (src/sound/bus.ts) under its seqlock: twelve records copied after a step, nothing while sound is off
let bus: BusWriter | null = null;
let soundView: Float32Array | null = null;
let soundVoices = 0, soundReach = 0;
function sound(s: Sim, m: WebAssembly.Memory, out: Float32Array, cam: Float32Array): void {
  if (!bus) return;
  s.sound();
  if (!soundView || soundView.buffer !== m.buffer) soundView = new Float32Array(m.buffer, s.sound_ptr(), s.sound_len());
  bus.begin();
  bus.eng.set(soundView);
  bus.end();
  // the step's horns (east, north, height, voice), heard from the camera (east, north, height; its way at 5, 6)
  const fl = Math.hypot(cam[5], cam[6]) || 1, rx = cam[6] / fl, ry = -cam[5] / fl;
  for (let k = 0; k < out[H.events]; k++) {
    const e = H.event + k * 4, dx = out[e] - cam[0], dy = out[e + 1] - cam[1], dz = out[e + 2] - cam[2];
    const d = Math.max(0.5, Math.hypot(dx, dy, dz));
    if (!(d < 250)) continue;
    // (the voice's two low bits are the vehicle's kind, those above the pattern its driver chose: wasm/accra-sim
    // mind.rs horn_voice. A tap; two taps; a long one, as three overlapping)
    const v = out[e + 3] | 0, kind = v & 3, pattern = v >> 2, pan = (dx * rx + dy * ry) / d, seed = (out[e] * 7919 + out[e + 1] * 104729) | 0;
    const n = pattern === 0 ? 1 : pattern === 1 ? 2 : 3, gap = pattern === 1 ? 0.28 : 0.3;
    for (let r = 0; r < n; r++) bus.shot(SH.horn, 1, d, pan, seed + r, r * gap, kind);
  }
}

let seaAt = NaN;
function step(m: Extract<SimRequest, { type: 'step' }>): void {
  if (!sim || !memory) return;
  const t0 = performance.now();
  const c = m.cam;
  if (link) {
    gameViews(sim, memory);
    sim.game_set(link.takeObs(obsView!));
  }
  if (trainsOn && shut && xings && (m.railT - shutT >= 0.25 || m.railT < shutT)) {
    shutT = m.railT;
    if (shutAt(trainsOn, xings.route, xings.rs, xings.half, xings.warn, m.railT, shut)) sim.rail_shut(shut);
  }
  if (m.sea !== seaAt) { seaAt = m.sea; if (seaAt === seaAt) sim.set_sea(seaAt); }
  sim.step(m.dt, m.sigT, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10]);
  profiles(sim);
  tilts(sim);
  if (link) {
    gameViews(sim, memory);
    link.putNear(nearView!);
  }
  // one copy out of wasm memory (a view dies when memory grows: make it again then)
  const len = sim.out_len();
  if (!outView || outView.buffer !== memory.buffer || outView.length !== len) outView = new Float32Array(memory.buffer, sim.out_ptr(), len);
  const buf = m.spare && m.spare.byteLength === len * 4 ? m.spare : new ArrayBuffer(len * 4);
  new Float32Array(buf).set(outView);
  scope.postMessage({ type: 'snap', buf, ms: performance.now() - t0 } satisfies SimResponse, [buf]);
  // (after the snapshot has gone, as the far traffic is)
  touch.send(sim, memory);
  sound(sim, memory, outView, c);
  if (flowOn) flow(sim);
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as SimRequest;
  if (m.type === 'init') {
    start(m).catch((err: unknown) => scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies SimResponse));
  } else if (m.type === 'bed') {
    bedTile(m.ci, m.cj, m.tile);
  } else if (m.type === 'link') {
    link = new Link(m.port, m.sab);
    link.onCmd = gameCommands;
  } else if (m.type === 'flowSpare') flowSpare = m.buf;
  else if (m.type === 'touch') touch.set(m, sim);
  else if (m.type === 'hairWeights') { hairWeights = m.w; sim?.set_hair_weights(m.w); }
  else if (m.type === 'modelWeights') { modelWeights = m.w; sim?.set_model_weights(m.w); }
  else if (m.type === 'modelTaxi') { modelTaxi = m.w; sim?.set_model_taxi(m.w); }
  else if (m.type === 'palette') { paletteSet.set(m.k, m.colours); sim?.set_palette(m.k, m.colours); }
  else if (m.type === 'wardrobe') { wardrobeSet = m; sim?.set_wardrobe(m.w, m.men, m.beach); }
  else if (m.type === 'slots') { slotSet = m; sim?.set_slots(m.ver, m.t); }
  else if (m.type === 'stands') { standsSet = m.d; sim?.set_stands(m.d); }
  else if (m.type === 'nearLimits') { limitsSet = m; sim?.set_near_limits(m.full, m.near, m.hair); }
  else if (m.type === 'porters') { portersSet = m.d; sim?.set_porters(m.d); }
  else if (m.type === 'sigProbe') scope.postMessage({ type: 'sigProbe', id: m.id, out: sim ? sim.signal_probe(m.x, m.y, m.reach) : new Float32Array(0) } satisfies SimResponse);
  else if (m.type === 'railProbe') scope.postMessage({ type: 'railProbe', id: m.id, out: sim ? sim.rail_probe() : new Float32Array(0) } satisfies SimResponse);
  else if (m.type === 'raiseAt') scope.postMessage({ type: 'raiseAt', id: m.id, out: sim ? sim.walk_raise_at(m.xy) : new Float32Array(0) } satisfies SimResponse);
  else if (m.type === 'pathsNear') {
    // (and the editor's lines from it, kept for the picks and the lights that follow: pathlines.rs)
    // (the ground's heights its points need: those given before kept in the simulation (pathgeom.rs GroundMemo), the
    // rest given here, and handed back with the answer for the next)
    const t0 = performance.now(), raw = sim ? sim.paths_near(m.x, m.y, m.r, m.max, m.mask) : new Float32Array(0), t1 = performance.now();
    const nFill = raw.length ? raw[raw.length - 1] : 0, kept = sim ? sim.paths_hits() : 0;
    const out = sim ? pathsNear(raw) : raw, t2 = performance.now();
    let lines: Float32Array | undefined;
    if (sim) sim.paths_keep(out);
    if (sim && m.lines) lines = pathsLines(sim.paths_lines(m.lines.sel, m.lines.layers, 0));
    const t3 = performance.now();
    scope.postMessage({ type: 'pathsNear', id: m.id, out, lines, ms: t3 - t0, parts: [t1 - t0, t2 - t1, t3 - t2, nFill, kept] } satisfies SimResponse, lines ? [out.buffer, lines.buffer] : [out.buffer]);
  }
  else if (m.type === 'pathsLines') {
    const t0 = performance.now(), lines = sim ? pathsLines(sim.paths_lines(m.sel, m.layers, m.mode)) : new Float32Array(0);
    scope.postMessage({ type: 'pathsLines', id: m.id, lines, ms: performance.now() - t0 } satisfies SimResponse, [lines.buffer]);
  }
  else if (m.type === 'pathsEdit') pathsEdit(m.id, m.d);
  else if (m.type === 'sigSet') sim?.signal_set(m.des, m.stops, m.timing);
  else if (m.type === 'sigClear') sim?.signal_clear(m.des);
  else if (m.type === 'sigOff') sim?.signal_off(m.des, m.off);
  else if (m.type === 'sound') {
    soundVoices = m.sab ? m.voices : 0;
    soundReach = m.reach;
    sim?.sound_set(soundVoices, soundReach);
    if (!m.sab && bus) {
      // (sound off: the records cleared, so nothing is left sounding)
      bus.begin(); bus.eng.fill(0); bus.end();
    }
    bus = m.sab ? new BusWriter(m.sab, false) : null;
  }
  else if (m.type === 'sigCity') {
    if (sim && !sim.signal_city(m.timing, m.amber, m.allRed)) console.warn('street life: the lane graph (traffic.bin) has other signals than signals.json; rebuild it: cd pipeline && uv run python -m accra_pipeline.traffic');
  } else step(m);
};
