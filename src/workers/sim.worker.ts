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
import { ROAD_Y } from '../gen/roadKinds';
import { TerrainSampler } from '../gen/terrainSampler';
import { FLOW_REC, type SimRequest, type SimResponse } from '../npc/layout';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope;
let sim: Sim | null = null;
let memory: WebAssembly.Memory | null = null;
let outView: Float32Array | null = null;
let terrain: TerrainSampler | null = null;
/** the far traffic is on (a radius and a cap in the configuration), and the buffer the page handed back */
let flowOn = false;
let flowSpare: ArrayBuffer | null = null;

/** The ground as it was before a road's cutting was dug (TerrainSampler.highAt, which comes with the cuttings), for a
 *  ring over one; a sampler without cuttings has only the ground as it is */
function highAt(t: TerrainSampler, x: number, y: number): number {
  const f = (t as { highAt?: (x: number, y: number) => number }).highAt;
  return f ? f.call(t, x, y) : t.heightAt(x, y);
}

/** The height profiles the simulation has asked for (roads newly in range): at most 4,000 points a step, about a
 *  millisecond, and only while new roads keep coming. A road on a deck brings its own heights; the rest are the
 *  terrain's, or the ground as it was beside a cutting for a ring over one. */
function profiles(s: Sim): void {
  const n = s.profile_begin(4000);
  if (!n || !memory || !terrain) return;
  const buf = memory.buffer;
  const qx = new Float32Array(buf, s.qx_ptr(), n), qy = new Float32Array(buf, s.qy_ptr(), n), qz = new Float32Array(buf, s.qz_ptr(), n);
  const high = new Uint8Array(buf, s.qh_ptr(), n);
  for (let i = 0; i < n; i++) {
    qz[i] = (qz[i] === qz[i] ? qz[i] : high[i] ? highAt(terrain, qx[i], qy[i]) : terrain.heightAt(qx[i], qy[i])) + ROAD_Y;
  }
  s.profile_commit();
}

/** The far traffic's records, when the simulation has laid them out again: heights for the pieces' ends as in
 *  profiles(), FLOW_POINTS of them a step (a layout has 1,300 to 12,000: one to four steps), then one copy of the records
 *  in use into a buffer of the cap's size, which is transferred; the page hands the one before back, so two go back
 *  and forth. `flowN`: the points of the layout in hand (-1 = none), `flowAt`: how many have their height. */
const FLOW_POINTS = 3000;
let flowN = -1, flowAt = 0, flowMs = 0, flowRust = 0;
function flow(s: Sim): void {
  if (!memory || !terrain) return;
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
    qz[i] = (qz[i] === qz[i] ? qz[i] : high[i] ? highAt(terrain, qx[i], qy[i]) : terrain.heightAt(qx[i], qy[i])) + ROAD_Y;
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
/** and the clothing library's palettes and outfits */
const paletteSet = new Map<number, Float32Array>();
let outfitSet: Extract<SimRequest, { type: 'outfits' }> | null = null;

async function start(m: Extract<SimRequest, { type: 'init' }>): Promise<void> {
  const t0 = performance.now();
  const [wasm, res] = await Promise.all([init(), fetch(m.dataRoot + 'traffic.bin')]);
  if (!res.ok) throw new Error(`traffic.bin: HTTP ${res.status}`);
  const packed = await res.arrayBuffer();
  const raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  memory = wasm.memory;
  const s = new Sim(raw, m.cfg, m.models, m.clips, m.variants, m.seed);
  if (!s.ok()) throw new Error('traffic.bin is not a lane graph this build reads');
  // Heights. The points things stand at (stalls and stops, bird spots, parking spots, the wander points away from
  // the roads) take the terrain's height now. Roads take theirs as they come into use (profiles(), after each step):
  // the terrain as drawn, sampled every 4 m along each road at both its edges, so wheels and feet meet the ground on
  // a rise between two far-apart corner points and on a cross slope.
  terrain = new TerrainSampler(m.terrain);
  const buf = memory.buffer;
  for (const [n, xp, yp, zp] of [[s.n_spots(), s.sx_ptr(), s.sy_ptr(), s.sz_ptr()], [s.n_bird_spots(), s.bx_ptr(), s.by_ptr(), s.bz_ptr()],
    [s.n_parking(), s.kx_ptr(), s.ky_ptr(), s.kz_ptr()], [s.n_wander(), s.wx_ptr(), s.wy_ptr(), s.wz_ptr()]]) {
    const x = new Float32Array(buf, xp, n), y = new Float32Array(buf, yp, n), z = new Float32Array(buf, zp, n);
    for (let i = 0; i < n; i++) z[i] = terrain.heightAt(x[i], y[i]);
  }
  flowOn = m.cfg.length > 14 && m.cfg[13] > 0 && m.cfg[14] > 0;
  sim = s;
  if (hairWeights) s.set_hair_weights(hairWeights);
  for (const [k, c] of paletteSet) s.set_palette(k, c);
  if (outfitSet) s.set_outfits(outfitSet.w, outfitSet.print, outfitSet.beach);
  scope.postMessage({ type: 'ready', ms: Math.round(performance.now() - t0), bytes: packed.byteLength, edges: 0 } satisfies SimResponse);
}

function step(m: Extract<SimRequest, { type: 'step' }>): void {
  if (!sim || !memory) return;
  const t0 = performance.now();
  const c = m.cam;
  sim.step(m.dt, m.sigT, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10]);
  profiles(sim);
  // one copy out of wasm memory (a view dies when memory grows: make it again then)
  const len = sim.out_len();
  if (!outView || outView.buffer !== memory.buffer || outView.length !== len) outView = new Float32Array(memory.buffer, sim.out_ptr(), len);
  const buf = m.spare && m.spare.byteLength === len * 4 ? m.spare : new ArrayBuffer(len * 4);
  new Float32Array(buf).set(outView);
  scope.postMessage({ type: 'snap', buf, ms: performance.now() - t0 } satisfies SimResponse, [buf]);
  if (flowOn) flow(sim);
}

scope.onmessage = (e: MessageEvent) => {
  const m = e.data as SimRequest;
  if (m.type === 'init') {
    start(m).catch((err: unknown) => scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies SimResponse));
  } else if (m.type === 'flowSpare') flowSpare = m.buf;
  else if (m.type === 'hairWeights') { hairWeights = m.w; sim?.set_hair_weights(m.w); }
  else if (m.type === 'palette') { paletteSet.set(m.k, m.colours); sim?.set_palette(m.k, m.colours); }
  else if (m.type === 'outfits') { outfitSet = m; sim?.set_outfits(m.w, m.print, m.beach); }
  else if (m.type === 'sigProbe') scope.postMessage({ type: 'sigProbe', id: m.id, out: sim ? sim.signal_probe(m.x, m.y, m.reach) : new Float32Array(0) } satisfies SimResponse);
  else if (m.type === 'sigSet') sim?.signal_set(m.des, m.stops, m.timing);
  else if (m.type === 'sigClear') sim?.signal_clear(m.des);
  else step(m);
};
