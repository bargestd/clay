// Everything a river world draws, made from its data (model.ts) in one go, in a worker, on each edit: the ground with
// each river's channel carved into it; each river's water surface in chunks (its level runs downhill, never up); its
// falls (where the ground drops away, or where it is told to fall), each with the place it lands, in its own lower
// reach or in another river; and for each river a small texture along its length of what its water is doing there:
// foam (banks, rocks, the foot of a fall), turbulence and standing waves (rocks standing in it or just under it, the
// churn below a fall), so the water's shader only reads it; and a second of how the water moves there against the
// river's own flow (round a rock and slack behind it, outward from where a fall lands) and how far it is from a fall's
// foot (the rings that run out from it). Rocks, trees and boulders are placed on the carved ground.
// Pure: no three.js, no DOM. Cost: on edit only, ~100-300 ms for the whole world (the worker's, not the frame's).
import { BEDS, BED_KINDS, DEFAULT_SETTINGS, TINTS, type BedKind, type River, type RiverNode, type RiverSettings, type RiverWorld, type Rock } from './model';
import { LAND, axis, cliffZ, fbm, groundAt, hash, hostGround, sstep } from './ground';
import { capOut, capT, spine, widthAt } from './spine';
import { buildTrash, type TrashOut } from './trash';

const G = 9.81;

export interface BuildQuality {
  /** ground spacing in the core (m), and beyond it */
  step: number;
  coarse: number;
  /** spacing of a river's rows along it (m) and vertices across */
  ds: number;
  across: number;
  /** texels per metre of a river's field along it */
  fieldPerM: number;
  /** trees */
  trees: number;
  /** cells a side of the fine water mesh laid over a simulated plunge pool (the simulation moves its vertices) */
  patch: number;
  /** a dirty river's trash: how many pieces of what its settings ask for (x; trash.ts) */
  trash: number;
}

export const BUILD_QUALITY: Record<string, BuildQuality> = {
  low: { step: 1.1, coarse: 6, ds: 0.9, across: 8, fieldPerM: 3, trees: 140, patch: 96, trash: 0.5 },
  medium: { step: 0.8, coarse: 5, ds: 0.7, across: 10, fieldPerM: 4, trees: 220, patch: 128, trash: 0.75 },
  high: { step: 0.6, coarse: 4, ds: 0.5, across: 14, fieldPerM: 5, trees: 300, patch: 208, trash: 1 },
  ultra: { step: 0.45, coarse: 4, ds: 0.4, across: 18, fieldPerM: 6, trees: 380, patch: 288, trash: 1 },
};

/** one row along a river */
interface Row {
  x: number; z: number; tx: number; tz: number; lx: number; lz: number;
  wl: number; wr: number; depth: number; speedMul: number; s: number;
  ground: number; level: number; speed: number; slope: number; node: number; fallFlag: 'auto' | 'on' | 'off';
  /** its bed: the kinds of the nodes before and after it (BED_KINDS' index), and how far it is from one to the other
   *  (0 at the first, 1 at the second) */
  bedA: number; bedB: number; bedU: number;
  /** in the air: between a fall's lip and where it lands */
  air: boolean;
  /** ACCRA: the shore's length either side (m; RiverNode.sl, sr, the river's taper where a node sets none) */
  sl: number; sr: number;
  /** ACCRA: a storm drain's sides (RiverNode.walls), eased from node to node */
  walls?: number[];
}

export interface FallOut {
  river: string;
  /** the middle of the lip on the line square across the river where the fall is found (at the water's level), the
   *  way it faces (unit, x z), half its width */
  lip: [number, number, number];
  face: [number, number];
  half: number;
  /** how fast the water leaves it (m/s), the level it lands on, where (the middle of the line it lands on), and how
   *  fast its sheet is going there (out along its face, and down; m/s: slowed by the air, sheetFlight) */
  speed: number;
  landY: number;
  land: [number, number];
  landV: [number, number];
  /** it lands in another river (its id), or in its own lower reach */
  into: string;
  settings: RiverSettings;
  /** the lip's row (an index into the river's rows) and the node it belongs to (whose `lip` shapes it) */
  row: number;
  node: number;
  /** the lip's own line: how far downstream (+) of that square line the water goes over, at the left bank, the middle
   *  and the right bank (m; lipCurve). The node's, or else the cliff's edge (`edge`, when the ground has one there) */
  shape: [number, number, number];
  edge: [number, number, number] | null;
  /** the run up to the lip (m) over which the water's rows are drawn onto that line, the bed shallows and the surface
   *  sinks; and how far it has sunk at the lip (m) */
  run: number;
  drop: number;
  /** how much water comes over it (m³/s: speed x width x depth at the lip; what it brings into the water it lands in) */
  q?: number;
}

/** where a river runs into another's water at grade (a fall into it is a FallOut): its last row's middle, half its
 *  width, how much water it brings (m³/s), and the level they meet at */
export interface JoinOut { from: string; into: string; x: number; z: number; half: number; q: number; level: number; s: number; run: number }

/** inflows of another colour a river's water takes at most (the dye field's four channels) */
export const DYES = 4;

/** where a river runs on into another's water (its join): how faded out a point of it is, and how much it is drawn
 *  nearer the eye (water.ts). Over the other's water near the meeting, it fades out down the run past the first row in
 *  it, and sideways as it lies inside the other's banks (so where the two lie side by side they blend, not meet at the
 *  edge of one); drawn nearer the eye over its last metres, over the other's surface as that heaves */
function joinFade(index: WaterIndex, own: string, margin: number, join: JoinOut | null, x: number, z: number, y: number, s: number): [number, number] {
  if (!join || s < join.s - 8) return [0, 0];
  const pull = sstep(join.s - 8, join.s - 6, s), o = index.other(x, z, own, margin);
  if (!o || o.level > y + 0.05) return [0, pull];
  return [Math.max(sstep(join.s - 0.6, join.s + join.run * 0.9, s), sstep(0.3, 1.5, o.inside)), pull];
}

/** a lip's line as a function (-1 the left bank, 0 the middle, 1 the right bank): how far downstream of the
 *  square line (m). A parabola through the three: an edge at an angle, or bowed (a horseshoe, or a nose of rock) */
export function lipCurve(s: [number, number, number]): (xn: number) => number {
  const [L, C, R] = s, k1 = (R - L) / 2, k2 = (R + L) / 2 - C;
  return (xn) => C + k1 * xn + k2 * xn * xn;
}

/** a chunk of a river's water: its vertices' positions, flow (x z, turbulence, over a drop: cut), where they are on
 *  the river (s along, v across, metres across, the time the water took to get there), and how near a lip (0 not in
 *  the run up to one, 1 at its edge) */
export interface ChunkOut {
  pos: Float32Array; flow: Float32Array; riv: Float32Array; lip: Float32Array; index: Uint16Array | Uint32Array; sphere: [number, number, number, number];
  /** where it runs on into another river's water: how faded out (0 not at all, 1 gone) and how far it lies over that
   *  water (0..1: drawn a little nearer the eye there, over the other's surface as it heaves) */
  join: Float32Array;
  /** ACCRA: a storm drain's sides, 8 numbers a vertex (surface(); water.ts OPAQUE) */
  bank?: Float32Array;
}
export interface RiverOut {
  id: string; chunks: ChunkOut[]; length: number; settings: RiverSettings;
  /** R foam, G turbulence, B standing waves (0.5 calm), A churn at a fall's foot; texel (s along, v across) */
  field: Uint8Array; fieldW: number; fieldH: number;
  /** RG the water's motion against the river's flow (along, across to the left; FLOW_RANGE m/s either way, 0.5 none),
   *  B how far from a fall's foot (RING_RANGE m, 1 beyond), A how strongly its rings and surge reach here */
  field2: Uint8Array;
  /** the rocks standing out of its water whose foam its shader draws (ROCK_FOAM at most), 8 numbers each: x, z, how
   *  wide it stands at the water (m), the water's speed there (m/s), the way it runs (x, z), how strongly, how long
   *  its foam lasts (x) */
  rockFoam: Float32Array;
  /** the water other rivers of another colour bring into it, as it mixes in (DYES at most): its share of the water
   *  here, a channel each (texel as the field's); and each one's colour, 9 numbers: how it takes light (scaled to this
   *  river's clarity), what it scatters back, its foam's colour */
  dye: Uint8Array;
  dyeLook: Float32Array;
  /** a dirty river's trash afloat (trash.ts): its path and its pieces; null on a clean river */
  trash: TrashOut | null;
  /** ACCRA: a surface-only river's trash (SoloSettings): its reaches, each built on its own when asked for (soloSlice)
   *  and drifting on its own; its `trash` is null */
  trashSlices?: SoloSlice[];
}
/** ACCRA: a reach of a surface-only river's trash: its number along the river, a sphere round its water (x y z r) */
export interface SoloSlice { j: number; sphere: [number, number, number, number] }

/** ACCRA: a river that is only its water's surface (a storm drain's: src/data/drainRivers.ts). No ground carved or
 *  drawn for it, no shore, falls or rocks; it meets no other water and no other meets it; its level is its nodes' own
 *  all along (levelMode 'nodes': rising where they rise, as a drain's floor does). Its rows `rowStep` m apart (the
 *  build's own spacing where absent), `acrossN` vertices across, `chunkRows` rows a piece of its mesh (40); its trash in
 *  reaches about `trashSlice` m long, each built when the camera comes near it (soloSlice) and drifting on its own so
 *  that only those near the camera are made, stepped and drawn, piled up at its end where `trashEnd` says the water
 *  stops there */
export interface SoloSettings { solo?: boolean; rowStep?: number; acrossN?: number; chunkRows?: number; trashSlice?: number; trashEnd?: boolean }
export const isSolo = (st: RiverSettings): boolean => (st as RiverSettings & SoloSettings).solo === true;
export const FLOW_RANGE = 3, RING_RANGE = 16, ROCK_FOAM = 16;
/** the slowest a river runs (m/s): all but still (the panel's flow speed goes down to it) */
export const MIN_SPEED = 0.02;
/** the fastest (m/s): a river in spate, violent */
export const MAX_SPEED = 25;
/** a tile of ground. water: the level of the water over it, the flow there (x z), how bright the light on its bed;
 *  waterK: how that water takes the light (absorption r g b, 1/m / 10, and how cloudy: 0..1 as bytes); bed0, bed1: how
 *  much of each kind of bed it is (BED_KINDS' order, bytes; their sum: how much bed at all); bedS: its stones' size and
 *  relief (x, / 4 as bytes); bedUV: where it is along and across its river (m) */
export interface TileOut { pos: Float32Array; normal: Float32Array; color: Uint8Array; water: Float32Array; waterK: Uint8Array; bed0: Uint8Array; bed1: Uint8Array; bedS: Uint8Array; bedUV: Float32Array; index: Uint16Array; sphere: [number, number, number, number];
  /** ACCRA: in the game, where this ground is the river's own (carved, wet, or a cell from it: 255) and where it is
   *  the game's terrain's to draw (0); the ground's shader draws the first only */
  cut?: Uint8Array;
  /** ACCRA: the shore a vertex: its wet line (x 0.6 m) and lapping (x 4) */
  shore?: Uint8Array }

/** a place where falls land, to be simulated (plunge.ts): a square of water at one level, and the lines the falls
 *  land on in it (each: its middle x z, half its length as a vector x z, how hard it lands) */
export interface PlungeOut {
  river: string; x: number; z: number; size: number; level: number; falls: number[];
  /** the river's water inside the square as a fine grid (the river's own chunks leave the square to it): the same
   *  attributes as a chunk's */
  mesh: { pos: Float32Array; flow: Float32Array; riv: Float32Array; lip: Float32Array; join: Float32Array; index: Uint32Array };
}
export const MAX_PLUNGES = 3, PLUNGE_FALLS = 3;

export interface BuildOut {
  tiles: TileOut[];
  plunges: PlungeOut[];
  /** the carved ground and the water's level on the core's uniform grid (for the camera and the editor's clicks) */
  grid: { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; water: Float32Array; fx: Float32Array; fz: Float32Array;
    /** ACCRA: the carved ground's heights where it is the river's own, 1e4 elsewhere (the game's terrain cut) */
    cutH?: Float32Array };
  rivers: RiverOut[];
  falls: FallOut[];
  /** world.rocks placed (x, y of their foot, z, r, h), then the scattered boulders, then the trees (x, y, z, size) */
  rocks: Float32Array;
  /** the level of the water each of world.rocks stands in (-1e4: none) */
  rockWater: Float32Array;
  /** how the water each rock stands in takes the light: absorption r g b (1/m), how cloudy (0..1); 4 a rock */
  rockWaterK: Float32Array;
  boulders: Float32Array;
  trees: Float32Array;
  ms: number;
  /** ACCRA: which build this is (its surface-only rivers' reaches of trash are asked for by it: soloSlice) */
  soloBuild?: number;
}

const fieldH = 32;

/** a river's rows: Catmull-Rom through its nodes, resampled every ds metres */
const bedIndex = (k: BedKind | undefined): number => Math.max(0, BED_KINDS.indexOf(k ?? 'gravel'));

/** a point of a river's bed: how much of each kind it is (BED_KINDS' order) between the two kinds of the nearest row,
 *  the change spread over `fade` of the way between their nodes, its front ragged (`jag`: noise, 0..1) */
function bedWeights(rw: Row, fade: number, jag: number, out: Float32Array, at: number, amt: number): void {
  const F = Math.max(0.03, Math.min(1, fade));
  const t = rw.bedA === rw.bedB ? 0 : sstep(0.5 - F / 2, 0.5 + F / 2, rw.bedU + (jag - 0.5) * 0.6 * F);
  for (let k = 0; k < 8; k++) out[at + k] = 0;
  out[at + rw.bedA] += (1 - t) * amt;
  out[at + rw.bedB] += t * amt;
}

/** the bed's own lumps there (m, before the river's relief setting): each kind's shape, by the weights; t the flow's
 *  way (sand's dunes stand across it) */
function bedShape(w: Float32Array, at: number, x: number, z: number, tx: number, tz: number, nse: number, nse2: number, nse3: number): number {
  let y = 0, sum = 0;
  for (let k = 0; k < 8; k++) {
    const wk = w[at + k];
    if (wk <= 0) continue;
    sum += wk;
    const amp = BEDS[BED_KINDS[k]].relief;
    let v: number;
    switch (BED_KINDS[k]) {
      // (low dunes across the flow, a couple of metres apart)
      case 'sand': v = amp * (0.5 * nse + 0.5 * (0.5 + 0.5 * Math.sin(((x * tx + z * tz) * 2 * Math.PI) / 2.4 + 3 * nse2))); break;
      // (ledges: the rock in steps where it has broken away)
      case 'bedrock': v = amp * (0.4 * nse + 0.6 * sstep(0.44, 0.56, nse3)); break;
      case 'cobbles': case 'weed': v = amp * (0.7 * nse + 0.3 * nse2); break;
      default: v = amp * nse;
    }
    y += wk * v;
  }
  return sum > 0 ? y / sum : 0.06 * nse;
}

/** an end of a river as its outline shapes it (RiverNode.cap): its end row's middle, outward along the river, its left
 *  across, its widths; how far out past that row its outline reaches at most (ext) and how far short at most (back) */
interface Cap { x: number; z: number; tx: number; tz: number; lx: number; lz: number; wl: number; wr: number; cap: [number, number][] | undefined; ext: number; back: number }

function capOf(r: River, rows: Row[], start: boolean): Cap {
  const rw = start ? rows[0] : rows[rows.length - 1], nd = start ? r.nodes[0] : r.nodes[r.nodes.length - 1], sg = start ? -1 : 1;
  let ext = 0, back = 0;
  if (nd.cap) for (let k = 0; k <= 32; k++) { const o = capOut(nd.cap, -1 + k / 16); ext = Math.max(ext, o); back = Math.max(back, -o); }
  return { x: rw.x, z: rw.z, tx: rw.tx * sg, tz: rw.tz * sg, lx: rw.lx, lz: rw.lz, wl: rw.wl, wr: rw.wr, cap: nd.cap, ext, back };
}

/** how far past an end's outline (x, z) is (m, out along the river; less than 0, inside it) */
function capPast(c: Cap, x: number, z: number): number {
  const px = x - c.x, pz = z - c.z;
  return px * c.tx + pz * c.tz - capOut(c.cap, capT(px * c.lx + pz * c.lz, c.wl, c.wr));
}

function rowsOf(r: River, ds: number): Row[] {
  const n = r.nodes;
  if (n.length < 2) return [];
  // the path sampled densely (for arc length: spine.ts, as the editor draws it), then even rows along it; each side's
  // width eased between the places its bank handles stand
  const sp = spine(n), dense = sp.pts;
  // ACCRA: each side's shore eased between its bank handles as the widths are (a node's own, else the river's taper)
  const taper = Math.max(0.2, r.settings.taper), shores = n.map((nd) => ({ ...nd, wl: Math.max(0.2, nd.sl ?? taper), wr: Math.max(0.2, nd.sr ?? taper) }));
  const rows: Row[] = [];
  let next = 0;
  for (let i = 0; i < dense.length; i++) {
    const acc = dense[i].s;
    if (acc + 1e-6 < next && i < dense.length - 1) continue;
    const d = dense[i], a = n[d.k], b = n[d.k + 1], w = sstep(0, 1, d.u);
    const lerp = (p: number, q: number) => p + (q - p) * w;
    rows.push({
      x: d.x, z: d.z, tx: 0, tz: 0, lx: 0, lz: 0, wl: widthAt(n, sp, 'l', acc, d.k, d.u), wr: widthAt(n, sp, 'r', acc, d.k, d.u), depth: lerp(a.depth, b.depth),
      speedMul: lerp(a.speed ?? 1, b.speed ?? 1), s: acc, ground: 0, level: 0, speed: 0, slope: 0,
      node: d.u < 0.5 ? d.k : d.k + 1, fallFlag: 'auto', air: false,
      bedA: bedIndex(a.bed ?? r.settings.bed), bedB: bedIndex(b.bed ?? r.settings.bed), bedU: d.u,
      sl: widthAt(shores, sp, 'l', acc, d.k, d.u), sr: widthAt(shores, sp, 'r', acc, d.k, d.u),
      walls: a.walls && b.walls ? a.walls.map((v, j) => lerp(v, b.walls![j])) : undefined, // ACCRA
    });
    next = acc + ds;
  }
  // the tangent and the left (looking downstream)
  for (let i = 0; i < rows.length; i++) {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    rows[i].tx = dx / l; rows[i].tz = dz / l; rows[i].lx = dz / l; rows[i].lz = -dx / l;
  }
  // a node's own settings at the row nearest it
  n.forEach((nd, k) => {
    // ACCRA: (only a node that sets one looks for its row: every row for every node was most of a long river's build,
    // 1255 nodes x 5200 rows, 97 ms, on the Odaw's storm drain)
    if (!nd.fall || nd.fall === 'auto') return;
    let best = -1, bd = Infinity;
    rows.forEach((rw, i) => { const d = Math.hypot(rw.x - nd.x, rw.z - nd.z); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) rows[best].fallFlag = nd.fall; // ACCRA: (its own setting known above)
    void k;
  });
  return rows;
}

/** the water already laid by earlier rivers: its rows in 8 m buckets, to find the level under a point */
class WaterIndex {
  private readonly cells = new Map<number, { row: Row; ds: number; river: string }[]>();
  add(rows: Row[], ds: number, river: string): void {
    for (const r of rows) {
      if (r.air) continue;
      const key = this.key(r.x, r.z);
      let c = this.cells.get(key);
      if (!c) this.cells.set(key, (c = []));
      c.push({ row: r, ds, river });
    }
  }
  private key(x: number, z: number): number { return (Math.floor(x / 8) + 1000) * 4000 + Math.floor(z / 8) + 1000; }
  /** another river's water at (x, z) (not `own`'s), up to `pad` m past its banks: its level, and how far inside its
   *  banks the point is (m; less than 0 past them), or null */
  other(x: number, z: number, own: string, pad: number): { level: number; inside: number } | null {
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    let best: { level: number; inside: number } | null = null, bestB = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this.cells.get((cx + i + 1000) * 4000 + cz + j + 1000);
      if (!c) continue;
      for (const { row: r, ds, river } of c) {
        if (river === own) continue;
        const px = x - r.x, pz = z - r.z, b = px * r.tx + pz * r.tz, a = px * r.lx + pz * r.lz;
        if (Math.abs(b) > ds * 0.75 || a > r.wl + pad || a < -r.wr - pad) continue;
        if (Math.abs(b) < bestB) { bestB = Math.abs(b); best = { level: r.level, inside: Math.min(r.wl - a, a + r.wr) }; }
      }
    }
    return best;
  }
  /** the level and river of the water at (x, z), or null */
  at(x: number, z: number): { level: number; river: string } | null {
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    let best: { level: number; river: string } | null = null, bestB = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this.cells.get((cx + i + 1000) * 4000 + cz + j + 1000);
      if (!c) continue;
      for (const { row: r, ds, river } of c) {
        const px = x - r.x, pz = z - r.z, b = px * r.tx + pz * r.tz, a = px * r.lx + pz * r.lz;
        if (Math.abs(b) > ds * 0.75 || a > r.wl || a < -r.wr) continue;
        if (Math.abs(b) < bestB) { bestB = Math.abs(b); best = { level: r.level, river }; }
      }
    }
    return best;
  }
}

/** the level down a river: following the ground (never up), its falls, and where it meets earlier water */
function levels(r: River, rows: Row[], water: WaterIndex, falls: FallOut[], joins: JoinOut[]): Row[] {
  const st = r.settings;
  const meanW = rows.reduce((a, b) => a + b.wl + b.wr, 0) / Math.max(1, rows.length);
  const pinned = (i: number) => r.nodes[rows[i].node]?.y;
  // ACCRA: the water's level as the river sets it (src/data/rivers.ts: levelMode, levelBelow, levelStart, levelEnd):
  // following the ground (as it was: never up, so it stays as low as the lowest ground it has met), evened out along
  // the ground, or set at its ends
  const lv = st as RiverSettings & LevelSettings, below = lv.levelBelow ?? 0.28;
  for (let i = 0; i < rows.length; i++) {
    const rw = rows[i];
    rw.ground = groundAt(rw.x, rw.z);
    const pin = pinned(i);
    rw.level = pin !== undefined ? pin : rw.ground - below;
    if (i > 0 && lv.levelMode !== 'even' && lv.levelMode !== 'nodes') rw.level = Math.min(rw.level, rows[i - 1].level);
  }
  if (lv.levelMode === 'even') evenLevels(rows, rows.map((_, i) => pinned(i) !== undefined));
  else if (lv.levelMode === 'set') setLevels(r, rows, lv);
  else if (lv.levelMode === 'nodes') setLevels(r, rows, lv, false);
  // speeds and slopes
  for (let i = 0; i < rows.length; i++) {
    const a = rows[Math.max(0, i - 2)], b = rows[Math.min(rows.length - 1, i + 2)];
    const slope = Math.max(0, (a.level - b.level) / Math.max(0.1, b.s - a.s));
    rows[i].slope = Math.min(slope, 3);
    // (never quite still: MIN_SPEED, the slider's own floor. At 0.15 m/s it ran half again as fast as the slowest it
    // could be set to, and three times that on a slope)
    rows[i].speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, st.flow * Math.sqrt(meanW / Math.max(0.5, rows[i].wl + rows[i].wr)) * (1 + 3.5 * Math.min(slope, 0.6)) * rows[i].speedMul));
  }
  // falls: the ground drops away steeply (or the node says so); the reach between the lip and the landing is air
  const out: Row[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rw = rows[i];
    // (meeting water an earlier river laid: it joins it, at its level or pouring in)
    const w = water.at(rw.x, rw.z);
    if (w && i > 2) {
      // pouring in from above: a fall from the last row, the river ends at its lip; at grade: it joins, a row into
      // the other's water at its level (the later river gives way where they overlap)
      if (rw.level - w.level > 0.35 && out.length) addFall(r, rows, out.length - 1, rw.x, rw.z, w.level, w.river, falls, false);
      else {
        // (the two meet with no seam: the last few metres before it ease down to the other's level, so there is no
        // step between them; and it runs on a few metres into the other's water at that level, where its shader fades
        // it out, the two blended, not meeting at a line. It joins at the first row in the other's water)
        const to = w.level + 0.01, width = rw.wl + rw.wr, ease = Math.min(6, Math.max(2, width)), run = Math.min(5, Math.max(2, width * 0.8));
        for (let k = out.length - 1; k >= 0 && !out[k].air && rw.s - out[k].s < ease; k--) {
          const u = sstep(0, 1, 1 - (rw.s - out[k].s) / ease);
          out[k] = { ...out[k], level: Math.min(out[k].level, out[k].level + (to - out[k].level) * u) };
        }
        // (a fall of this river's that lands in the pool just eased: it lands at its level, as its square is)
        for (const f of falls) {
          if (f.river !== r.id || f.into !== r.id || Math.hypot(f.land[0] - rw.x, f.land[1] - rw.z) > ease + 4) continue;
          let near: Row | null = null, nd = Infinity;
          for (const o of out) { if (o.air) continue; const d = Math.hypot(o.x - f.land[0], o.z - f.land[1]); if (d < nd) { nd = d; near = o; } }
          if (near) f.landY = Math.min(f.landY, near.level);
        }
        out.push({ ...rw, level: to });
        const step = Math.max(0.2, i > 0 ? rw.s - rows[i - 1].s : 0.5);
        let last = rw;
        for (let k = 1; k < 40; k++) {
          const nx = rows[i + k] ?? { ...last, x: last.x + last.tx * step, z: last.z + last.tz * step, s: last.s + step };
          if (nx.s - rw.s > run) break;
          const w2 = water.at(nx.x, nx.z);
          if (!w2 || w2.river !== w.river) break;
          out.push({ ...nx, level: to });
          last = nx;
        }
        joins.push({ from: r.id, into: w.river, x: rw.x, z: rw.z, half: width / 2, q: rw.speed * width * rw.depth, level: w.level, s: rw.s, run });
      }
      break;
    }
    out.push(rw);
    if (i >= rows.length - 1) break;
    const nx = rows[i + 1], drop = rw.level - nx.level, slope = drop / Math.max(0.05, nx.s - rw.s);
    const forced = rw.fallFlag === 'on' || nx.fallFlag === 'on';
    // ACCRA: (never in a surface-only river: SoloSettings)
    if (rw.fallFlag === 'off' || nx.fallFlag === 'off' || isSolo(st)) continue;
    if (!(slope > 1.1 || (forced && drop > 0.02))) continue;
    // the steep part's end, and how far down it goes
    let e = i + 1;
    while (e < rows.length - 1 && (rows[e].level - rows[e + 1].level) / Math.max(0.05, rows[e + 1].s - rows[e].s) > 0.3) e++;
    const H = rw.level - rows[e].level;
    if (H < 0.4) continue;
    // how far out the water carries before it lands: its sheet flown as the fountain system flies it (sheetFlight)
    const lip = lipOf(r, rw, true), X = sheetFlight(launchSpeed(rw.speed, r.settings), lip.drop, lip.run, r.settings.fallSmoothness, H).reach;
    let j = e;
    while (j < rows.length - 1 && rows[j].s - rw.s < X) j++;
    const lx = rw.x + rw.tx * X, lz = rw.z + rw.tz * X;
    // it may land in water an earlier river laid
    const into = water.at(lx, lz);
    if (into) { addFall(r, rows, out.length - 1, lx, lz, into.level, into.river, falls, true); return out; }
    addFall(r, rows, out.length - 1, lx, lz, rows[j].level, r.id, falls, true);
    // in the air down the cliff's face; from its foot the plunge pool, at the level the water lands on, runs under
    // the fall to the rock
    for (let k = i + 1; k < j; k++) out.push(k < e ? { ...rows[k], air: true } : { ...rows[k], level: rows[j].level });
    i = j - 1;
  }
  return out;
}

/** ACCRA: how a river's water level is set (src/data/rivers.ts RiverExtras; 'nodes': each node's own, straight
 *  between them, rising where they rise: a storm drain's, SoloSettings) */
export interface LevelSettings { levelMode?: 'ground' | 'even' | 'set' | 'nodes'; levelBelow?: number; levelStart?: number; levelEnd?: number }
/** ACCRA: the river may build its banks up (its level stands over the ground in places) */
const raises = (st: RiverSettings): boolean => { const m = (st as RiverSettings & LevelSettings).levelMode; return m === 'even' || m === 'set'; };

/** ACCRA: the level evened out along the ground: as near the ground's (less `below`) as it can be without running
 *  uphill (the least-squares fit that never rises downstream: rises it cuts through, dips it banks up over). A pinned
 *  row holds its own */
function evenLevels(rows: Row[], pin: boolean[]): void {
  // (pool adjacent violators: blocks of rows merged while a later block stands above the one before it)
  const val: number[] = [], wt: number[] = [], cnt: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    let v = rows[i].level, w = pin[i] ? 1e6 : 1, c = 1;
    while (val.length && val[val.length - 1] < v) {
      const v0 = val.pop()!, w0 = wt.pop()!, c0 = cnt.pop()!;
      v = (v0 * w0 + v * w) / (w0 + w); w += w0; c += c0;
    }
    val.push(v); wt.push(w); cnt.push(c);
  }
  let i = 0;
  for (let b = 0; b < val.length; b++) for (let k = 0; k < cnt[b]; k++) rows[i++].level = val[b];
}

/** ACCRA: the level set at the river's ends (m over the sea) and at any node that pins its own, straight between them
 *  along the river, never rising downstream (`down`; else as the nodes have it) */
function setLevels(r: River, rows: Row[], lv: LevelSettings, down = true): void {
  const n = r.nodes, sp = spine(n), last = n.length - 1;
  const anchors: [number, number][] = [];
  n.forEach((nd, k) => {
    const y = nd.y ?? (k === 0 ? lv.levelStart : k === last ? lv.levelEnd : undefined);
    if (y !== undefined && Number.isFinite(y)) anchors.push([k === 0 ? 0 : k === last ? sp.length : sp.at[k], y]);
  });
  if (!anchors.length) return;
  let j = 0;
  for (let i = 0; i < rows.length; i++) {
    const s = rows[i].s;
    while (j < anchors.length - 1 && s > anchors[j + 1][0]) j++;
    const [s0, y0] = anchors[j], [s1, y1] = anchors[Math.min(anchors.length - 1, j + 1)];
    let y = s <= s0 || s1 <= s0 ? y0 : s >= s1 ? y1 : y0 + ((y1 - y0) * (s - s0)) / (s1 - s0);
    if (i > 0 && down) y = Math.min(y, rows[i - 1].level);
    rows[i].level = y;
  }
}

/** `cliff`: the ground drops away here (a fall found by its slope), so its lip may follow the cliff's edge; a river
 *  pouring into another's water has none */
function addFall(r: River, rows: Row[], li: number, lx: number, lz: number, landY: number, into: string, falls: FallOut[], cliff: boolean): void {
  const rw = rows[li];
  const { off, half, shape, edge, drop, run } = lipOf(r, rw, cliff);
  // (the water lands as far out from every point of the lip: the middle of that line, across from the lip's middle)
  const mid = (shape[0] + shape[2]) / 2;
  const speed = launchSpeed(rw.speed, r.settings);
  const fl = sheetFlight(speed, drop, run, r.settings.fallSmoothness, Math.max(0.1, rw.level - landY));
  falls.push({
    river: r.id, lip: [rw.x + rw.lx * off, rw.level, rw.z + rw.lz * off], face: [rw.tx, rw.tz], half,
    speed, landY, land: [lx + rw.tx * mid + rw.lx * off, lz + rw.tz * mid + rw.lz * off], landV: [fl.vh, fl.vy], into, settings: r.settings,
    row: li, node: rw.node, shape, edge, run, drop, q: rw.speed * (rw.wl + rw.wr) * rw.depth,
  });
}

/** a lip: its middle across (the banks may be uneven), half its width; its line (the node's, or the cliff's own edge:
 *  a river meets its cliff at whatever angle it likes, and the rows are square across it, so a lip along a row hung
 *  out over the drop on one side and ended short of it on the other); how far the surface sinks toward it and the
 *  run up to it (long enough that rows drawn back to a lip set upstream never fold over one another) */
function lipOf(r: River, rw: Row, cliff: boolean): { off: number; half: number; shape: [number, number, number]; edge: [number, number, number] | null; drop: number; run: number } {
  const off = (rw.wl - rw.wr) / 2, half = (rw.wl + rw.wr) / 2;
  const edge = cliff ? fitEdge(rw, half) : null, own = r.nodes[rw.node]?.lip;
  const shape: [number, number, number] = own ? [clampLip(own[0]), clampLip(own[1]), clampLip(own[2])] : edge ?? [0, 0, 0];
  const [lo] = lipRange(shape), drop = Math.min(0.22, Math.max(0.04, 0.3 * rw.depth));
  const run = Math.max(Math.min(3, Math.max(1.2, 3 * rw.depth)), 2.5 * Math.max(0, -lo) + 0.5);
  return { off, half, shape, edge, drop, run };
}

/** a fall's sheet flown as the fountain system flies its weir (scene.ts fallSpec; system.ts): it leaves a hand's
 *  breadth back from the lip's line (tuck), as steep as the surface sinking to the brink and at the river's speed
 *  there, under gravity and the air drag of a sheet as broken as the fall is rough (k 0.06 smooth to 0.25 broken, 1/s),
 *  until it comes down to the water H below the lip. reach: how far out from the lip's line it lands (m); vh, vy: how
 *  fast it goes there, out along its face and down (m/s). (Flown without drag and less steeply, the foot of a 16 m
 *  fall was reckoned a metre past where its sheet is drawn coming down: the foam, its churn and the particle fluid's
 *  inlet were laid a metre downstream of the curtain, and what lay between drifted back into it) */
export function sheetFlight(speed: number, drop: number, run: number, smoothness: number, H: number): { reach: number; vh: number; vy: number } {
  const tuck = Math.min(0.2, run * 0.3), u = 1 - tuck / run;
  const ang = Math.max((6 * Math.PI) / 180, Math.atan((2 * drop) / run));
  const v = Math.max(0.4, speed), aer = Math.min(0.95, Math.max(0, 1 - smoothness)), k = 0.06 + aer * 0.2;
  const vx0 = v * Math.cos(ang), vy0 = -v * Math.sin(ang), vt = -G / k, y0 = H - drop * u * u - 0.025;
  const y = (t: number) => y0 + vt * t + (vy0 - vt) * ((1 - Math.exp(-k * t)) / k);
  let lo = 0, hi = 0.01;
  while (hi < 8 && y(hi) > 0) { lo = hi; hi += 0.01; }
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (y(m) > 0) lo = m; else hi = m; }
  const t = (lo + hi) / 2, e = Math.exp(-k * t);
  return { reach: vx0 * ((1 - e) / k) - tuck, vh: vx0 * e, vy: -(vt + (vy0 - vt) * e) };
}

/** the speed a fall's water leaves its lip at (m/s): the river's there, as much as `fallThrowFlow` lets it count
 *  (none: a river running 1.5 m/s), x `fallThrow`. A fast river threw its falls far out: how far is now its own knob */
export function launchSpeed(speed: number, s: RiverSettings): number {
  const REF = 1.5, follow = Math.min(1.5, Math.max(0, s.fallThrowFlow ?? 1));
  return Math.max(0.05, s.fallThrow ?? 1) * REF * Math.pow(Math.max(0.05, speed) / REF, follow);
}

const clampLip = (v: number) => Math.max(-8, Math.min(8, Number.isFinite(v) ? v : 0));

/** the least and most a lip's line lies downstream of its square line */
function lipRange(s: [number, number, number]): [number, number] {
  const f = lipCurve(s);
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= 16; k++) { const v = f(-1 + k / 8); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
}

/** where the cliff's edge crosses the river at a lip: along the flow from each of nine points across it, the first
 *  place the ground (as it was before any river) has fallen half a metre below the bed; a parabola through those
 *  (a line if they are found on too little of the width). Null where the ground has no edge there */
function fitEdge(rw: Row, half: number): [number, number, number] | null {
  const bed = rw.level - rw.depth, off = (rw.wl - rw.wr) / 2, T = Math.min(8, 2 + 1.5 * half);
  const X: number[] = [], Y: number[] = [];
  for (let k = 0; k <= 8; k++) {
    const xn = -1 + k / 4, a = off - xn * half, bx = rw.x + rw.lx * a, bz = rw.z + rw.lz * a;
    const down = (t: number) => groundAt(bx + rw.tx * t, bz + rw.tz * t) < bed - 0.5;
    // (from upstream, where the ground still stands over the bed; in quarter metres, then halved to a centimetre)
    if (down(-T)) continue;
    let t = -T;
    while (t < T && !down(t + 0.25)) t += 0.25;
    if (t >= T) continue;
    let lo = t, hi = t + 0.25;
    for (let it = 0; it < 5; it++) { const m = (lo + hi) / 2; if (down(m)) hi = m; else lo = m; }
    X.push(xn); Y.push(lo);
  }
  if (X.length < 2) return null;
  const span = Math.max(...X) - Math.min(...X);
  // least squares, t = c + b xn + a xn^2 (a held near 0 by a little ridge: noise in the edge is not a bow)
  const deg = span >= 1 && X.length >= 4 ? 2 : span >= 0.5 ? 1 : 0;
  const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (let n = 0; n < X.length; n++) {
    const p = [1, X[n], X[n] * X[n]];
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += p[i] * p[j]; M[i][3] += p[i] * Y[n]; }
  }
  M[2][2] += 0.15;
  if (deg < 2) { M[2] = [0, 0, 1, 0]; M[0][2] = M[1][2] = 0; }
  if (deg < 1) { M[1] = [0, 1, 0, 0]; M[0][1] = 0; }
  // (Gauss-Jordan on the 3 x 3)
  for (let i = 0; i < 3; i++) {
    const p = M[i][i] || 1e-9;
    for (let j = i; j < 4; j++) M[i][j] /= p;
    for (let r = 0; r < 3; r++) if (r !== i) { const f = M[r][i]; for (let j = i; j < 4; j++) M[r][j] -= f * M[i][j]; }
  }
  const c = M[0][3], b = M[1][3], a = M[2][3];
  return [clampLip(c - b + a), clampLip(c), clampLip(c + b + a)];
}

/** sim: the plunge pools are simulated (their squares, plunge.ts); simOn: and that simulation is shown (it carries a
 *  fall's foam off downstream: with it off, the build bakes the trail) */
/** ACCRA: a river whose "under water" is hidden (src/data/rivers.ts showUnder) */
const dryUnder = (st: RiverSettings): boolean => (st as RiverSettings & { showUnder?: boolean }).showUnder === false;

export function build(world: RiverWorld, q: BuildQuality, sim = false, simOn = true): BuildOut {
  const t0 = performance.now();
  const C = LAND.core;
  // ACCRA: (the surface-only rivers kept for their trash are this build's from here on)
  soloKept.clear();
  soloBuild++;
  // ---- the ground grid: fine and uniform in the core, coarse beyond
  // ACCRA: in the game the grid is round the rivers (the game's ground: ground.ts setHostGround), its margin the host's
  const hg = hostGround(), mg = hg?.margin ?? 0;
  const ax = hg ? axis(C.x0 - mg, C.x0, C.x1, C.x1 + mg, q.step, q.coarse) : axis(-230, C.x0, C.x1, 230, q.step, q.coarse);
  const az = hg ? axis(C.z0 - mg, C.z0, C.z1, C.z1 + mg, q.step, q.coarse) : axis(-260, C.z0, C.z1, 260, q.step, q.coarse);
  const xs = ax.v, zs = az.v, nx = xs.length, nz = zs.length;
  // (the ground before any river, and its noise, are the same every build: made once a quality and kept)
  const base = baseGround(q, xs, zs);
  const orig = base.h, h = Float32Array.from(orig);
  // (each vertex's move in x z: cliff tops onto their edge, a lip's bed onto its line; settleSnap)
  const snap = new Float32Array(nx * nz * 2);
  // (the level of the water a bank's ground is beside: for the wet line the lapping water leaves on it)
  const nearY = new Float32Array(nx * nz).fill(-1e4);
  const waterY = new Float32Array(nx * nz).fill(-1e4), flowX = new Float32Array(nx * nz), flowZ = new Float32Array(nx * nz), wet = new Float32Array(nx * nz);
  // (how bright the web of light on the bed is: the river's own setting, for the ground's shader)
  const caus = new Float32Array(nx * nz);
  // (the bed: how much of each kind (8 a cell) and how much bed it is at all (1 under the water, less up its banks);
  // its stones' size and relief; and how the water over it takes the light (absorption r g b, 1/m, and how cloudy))
  const bedW = new Float32Array(nx * nz * 8), bedAmt = new Float32Array(nx * nz), bedS = new Float32Array(nx * nz * 2), wK = new Float32Array(nx * nz * 4);
  // (and where it is along and across its river, m: its stones lie along the flow and sand's ripples across it, in
  // these; rotated by the flow's way in world metres, the least turn of the flow sheared them by metres far out)
  const bedUV = new Float32Array(nx * nz * 2);
  // ACCRA: the shore's wet line (m) and lapping (x) a cell, for the ground's shader (the river's whose bank it is)
  const shore = new Float32Array(nx * nz * 2);
  for (let k = 0; k < nx * nz; k++) { shore[k * 2] = 0.13; shore[k * 2 + 1] = 1; }
  const waterK = (st: RiverSettings, idx: number) => {
    // ACCRA: its "under water" hidden (src/data/rivers.ts showUnder): what is under it seen as dry
    if (dryUnder(st)) { wK[idx * 4] = wK[idx * 4 + 1] = wK[idx * 4 + 2] = wK[idx * 4 + 3] = 0; return; }
    const t = TINTS[st.tint] ?? TINTS.mint, kc = 2.2 / Math.max(0.1, st.clarity ?? 2.2);
    wK[idx * 4] = t.absorb[0] * kc; wK[idx * 4 + 1] = t.absorb[1] * kc; wK[idx * 4 + 2] = t.absorb[2] * kc;
    wK[idx * 4 + 3] = Math.min(1, t.murk + (st.milk ?? 0.3) * 0.12);
  };
  const setBed = (st: RiverSettings, rw: Row, idx: number, amt: number, along: number, across: number) => {
    if (amt <= bedAmt[idx]) return;
    bedAmt[idx] = amt;
    bedUV[idx * 2] = along; bedUV[idx * 2 + 1] = across;
    bedWeights(rw, st.bedFade ?? 0.6, base.nse2[idx], bedW, idx * 8, amt);
    bedS[idx * 2] = st.bedScale ?? 1; bedS[idx * 2 + 1] = st.bedRelief ?? 1;
  };
  const coreI = (x: number) => ax.i0 + (x - C.x0) / q.step, coreJ = (z: number) => az.i0 + (z - C.z0) / q.step;
  // ---- the rivers, in order: each later one meets the water of those before it
  const index = new WaterIndex(), falls: FallOut[] = [], joins: JoinOut[] = [], rivers: RiverOut[] = [], allRows: { r: River; rows: Row[] }[] = [];
  // ACCRA: (a surface-only river meets no water, none meets it: SoloSettings)
  const none = new WaterIndex();
  for (const r0 of world.rivers) {
    const r: River = { ...r0, settings: { ...DEFAULT_SETTINGS, ...r0.settings } };
    const solo = isSolo(r.settings);
    const rows = levels(r, rowsOf(r, solo ? (r.settings as RiverSettings & SoloSettings).rowStep ?? q.ds : q.ds), solo ? none : index, falls, joins);
    if (rows.length < 2) continue;
    if (!solo) index.add(rows, q.ds, r.id);
    allRows.push({ r, rows });
  }
  // ---- where falls land, to be simulated: falls that land near each other in the same water share a square of it
  // (the hardest-landing first; no more squares than MAX_PLUNGES, the rest keep what is baked for them)
  const plunges: PlungeOut[] = [], simFalls = new Set<FallOut>();
  if (sim) {
    const power = (f: FallOut) => Math.min(2.6, 0.7 + 0.13 * Math.max(0.5, f.lip[1] - f.landY)) * (1 - f.settings.fallSmoothness * 0.6);
    const groups: FallOut[][] = [];
    for (const f of [...falls].sort((a, b) => power(b) * b.half - power(a) * a.half)) {
      // (two squares a river at most: its material reads two)
      if (!groups.some((g) => g[0].into === f.into && Math.abs(g[0].landY - f.landY) < 0.3 && Math.hypot(g[0].land[0] - f.land[0], g[0].land[1] - f.land[1]) < 14 && g.length < PLUNGE_FALLS) && groups.filter((g) => g[0].into === f.into).length >= 2) continue;
      const g = groups.find((g) => g[0].into === f.into && Math.abs(g[0].landY - f.landY) < 0.3 && Math.hypot(g[0].land[0] - f.land[0], g[0].land[1] - f.land[1]) < 14 && g.length < PLUNGE_FALLS);
      if (g) g.push(f); else groups.push([f]);
    }
    for (const g of groups.slice(0, MAX_PLUNGES)) {
      // (centred a little downstream of the hardest fall: its foam goes that way)
      const m = g[0];
      const cx = m.land[0] + m.face[0] * 3, cz = m.land[1] + m.face[1] * 3;
      let reach = 0;
      for (const f of g) reach = Math.max(reach, Math.hypot(f.land[0] - cx, f.land[1] - cz) + f.half);
      const fl: number[] = [];
      // (the line it lands on: as wide as its lip, at the lip's angle)
      for (const f of g) {
        const sk = (f.shape[0] - f.shape[2]) / 2;
        fl.push(f.land[0], f.land[1], (f.face[1] * f.half + f.face[0] * sk) * 0.9, (-f.face[0] * f.half + f.face[1] * sk) * 0.9, power(f));
        simFalls.add(f);
      }
      const into = allRows.find((a) => a.r.id === m.into);
      if (!into) continue;
      const size = Math.min(34, Math.max(16, 2 * (reach + 8)));
      plunges.push({ river: m.into, x: cx, z: cz, size, level: m.landY, falls: fl, mesh: plungeMesh(into.r, into.rows, cx - size / 2, cz - size / 2, size, m.landY, q, index, joins.find((j) => j.from === into.r.id) ?? null) });
    }
  }
  // ---- carve each channel: the bed under the water, the banks back up to the ground
  // ACCRA: the cells each river carved, for a river whose bed is hidden (src/data/rivers.ts showBed: its channel left to
  // the game's terrain, not drawn and not cut)
  const bedHidden = new Uint8Array(nx * nz);
  // ACCRA: where a river whose level may stand over the ground builds its bed and banks up (the most any wants; the
  // ground carved by any other stays carved)
  // (fillC: the bed under a river's water, the lowest any wants; fillB: a bank, the highest. Under water wins)
  let fillC: Float32Array | null = null, fillB: Float32Array | null = null;
  for (const { r, rows } of allRows) {
    // ACCRA: (none for a surface-only river: its channel is the host's)
    if (isSolo(r.settings)) continue;
    // ACCRA: the shore's length is each side's own (Row.sl, sr): the most of them sets how far a segment reaches
    const st = r.settings, k = 2 + 6 * st.profile, taper = Math.max(0.2, st.taper, ...rows.map((rw) => Math.max(rw.sl, rw.sr)));
    const up = raises(st);
    if (up && !fillC) { fillC = new Float32Array(nx * nz).fill(Infinity); fillB = new Float32Array(nx * nz).fill(-Infinity); }
    const hideBed = (st as RiverSettings & { showBed?: boolean }).showBed === false;
    // (nor from a lip to whatever follows it: off a cliff so steep that no row was in the air, that carved a ramp down
    // the face from the lip's level to the pool's; the lip's own pass carves it)
    const lipRow = new Set(falls.filter((f) => f.river === r.id).map((f) => f.row));
    // its two ends, as their outlines shape them: the first segment and the last carry on past the end rows (straight,
    // as far as the outline reaches and the bank's taper past it); near an end, how far past its outline a point is
    // says where the bed rises to it (over a width: the end is round below the water, as the sides are) and where the
    // bank runs up beyond it. (Square at the end row, with no outline: the bed stopped there, cut down sheer)
    const capS = capOf(r, rows, true), capE = capOf(r, rows, false), len = rows[rows.length - 1].s;
    const zoneS = capS.back + Math.max(capS.wl, capS.wr) + taper + q.ds, zoneE = len - (capE.back + Math.max(capE.wl, capE.wr) + taper + q.ds);
    for (let s = 0; s < rows.length - 1; s++) {
      const a = rows[s], b = rows[s + 1];
      if (a.air || b.air || lipRow.has(s)) continue;
      const sx = b.x - a.x, sz = b.z - a.z, sl2 = sx * sx + sz * sz || 1, sl = Math.sqrt(sl2);
      const extA = s === 0 ? capS.ext + taper + 1 : 0, extB = s === rows.length - 2 ? capE.ext + taper + 1 : 0;
      const nearS = a.s <= zoneS, nearE = b.s >= zoneE;
      const ax0 = a.x - (sx / sl) * extA, az0 = a.z - (sz / sl) * extA, bx1 = b.x + (sx / sl) * extB, bz1 = b.z + (sz / sl) * extB;
      const reach = Math.max(a.wl, a.wr, b.wl, b.wr) + taper + 1;
      const i0 = Math.max(ax.i0, Math.floor(coreI(Math.min(ax0, bx1) - reach))), i1 = Math.min(ax.i1, Math.ceil(coreI(Math.max(ax0, bx1) + reach)));
      const j0 = Math.max(az.i0, Math.floor(coreJ(Math.min(az0, bz1) - reach))), j1 = Math.min(az.i1, Math.ceil(coreJ(Math.max(az0, bz1) + reach)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = xs[i], pz = zs[j], ue = Math.min(1 + extB / sl, Math.max(-extA / sl, ((px - a.x) * sx + (pz - a.z) * sz) / sl2)), u = Math.min(1, Math.max(0, ue));
        const cx = a.x + sx * ue, cz = a.z + sz * ue;
        const lx = a.lx + (b.lx - a.lx) * u, lz = a.lz + (b.lz - a.lz) * u;
        const across = (px - cx) * lx + (pz - cz) * lz, along = Math.abs((px - cx) * a.tx + (pz - cz) * a.tz);
        if (along > q.ds) continue;
        const wl = a.wl + (b.wl - a.wl) * u, wr = a.wr + (b.wr - a.wr) * u, level = a.level + (b.level - a.level) * u, depth = a.depth + (b.depth - a.depth) * u;
        const w = across >= 0 ? wl : wr, idx = j * nx + i;
        // ACCRA: this side's shore here
        const shoreL = across >= 0 ? a.sl + (b.sl - a.sl) * u : a.sr + (b.sr - a.sr) * u;
        // (past an end's outline: m out beyond it; less than 0 inside)
        let past = -Infinity;
        if (nearS) past = capPast(capS, px, pz);
        if (nearE) past = Math.max(past, capPast(capE, px, pz));
        const out = Math.abs(across) - w, ua = Math.max(Math.abs(across) / w, 1 + past / w);
        let bed: number;
        const near = u < 0.5 ? a : b;
        if (out < 0 && past < 0) {
          // the bed's own lumps, by what it is made of: stones and scour, dunes, ledges
          setBed(st, near, idx, 1, a.s + (b.s - a.s) * u, across);
          bed = level - depth * (1 - Math.pow(ua, k)) - bedShape(bedW, idx * 8, px, pz, a.tx, a.tz, base.nse[idx], base.nse2[idx], base.nse3[idx]) * (st.bedRelief ?? 1);
          // (a cell far below the bed is not this water's: past a lip it is the cliff's face, and given the level up
          // there it blended with the pool's down the whole face, which then drew as under water)
          // ACCRA: a river that may stand over the ground fills its bed up where the ground is lower than it (not at
          // a lip: the cliff past it)
          if (up && bed > orig[idx] && !lipRow.has(s + 1)) { fillC![idx] = Math.min(fillC![idx], bed); bedHidden[idx] = hideBed ? 1 : 0; }
          if (level > waterY[idx] && (orig[idx] > level - depth - 1.2 || (up && !lipRow.has(s + 1)))) { waterY[idx] = level; flowX[idx] = a.tx * a.speed; flowZ[idx] = a.tz * a.speed; caus[idx] = dryUnder(st) ? 0 : st.caustics ?? 1; waterK(st, idx); }
        } else {
          // (how far outside: from the bank, from the end's outline, or round the corner between them)
          const d = out > 0 && past > 0 ? Math.hypot(out, past) : Math.max(out, past);
          if (d > shoreL) continue;
          // (the bed's stuff runs a little way up the bank: a beach of sand, a shelf of stones)
          // ACCRA: the shore's settings (src/data/rivers.ts): how far the beach runs up, how high the bank stands
          const sx = st as RiverSettings & { shoreBeach?: number; shoreRise?: number }, rise = sx.shoreRise ?? 0.06;
          setBed(st, near, idx, 1 - sstep(0, Math.max(0.01, sx.shoreBeach ?? Math.min(taper, 1.6) * 0.5), d), a.s + (b.s - a.s) * u, across);
          bed = level + rise + (orig[idx] - level - rise) * sstep(0, 1, d / shoreL);
          // ACCRA: a bank over ground lower than the water's edge: built up to it (a river whose level may stand over
          // the ground)
          if (up && bed > orig[idx]) { fillB![idx] = Math.max(fillB![idx], bed); bedHidden[idx] = hideBed ? 1 : 0; }
          // (a bank only: ground that stands above the water. Past a lip the ground falls away below it)
          if (bed > level) nearY[idx] = Math.max(nearY[idx], level);
        }
        if (bed < h[idx]) { h[idx] = bed; bedHidden[idx] = hideBed ? 1 : 0; }
        wet[idx] = Math.max(wet[idx], 1 - sstep(0, shoreL * 0.8, out > 0 && past > 0 ? Math.hypot(out, past) : Math.max(out, past)));
        // ACCRA: its water's edge: the wet line's height and the lapping, for the ground's shader
        { const sx = st as RiverSettings & { shoreWet?: number; shoreLap?: number }; shore[idx * 2] = sx.shoreWet ?? 0.13; shore[idx * 2 + 1] = sx.shoreLap ?? 1; }
      }
    }
  }
  // ACCRA: the beds and banks built up, where no river carved the ground lower
  if (fillC && fillB) for (let g = 0; g < nx * nz; g++) {
    if (h[g] < orig[g] - 0.01) continue;
    if (fillC[g] < Infinity) h[g] = fillC[g];
    else if (fillB[g] > -Infinity) h[g] = fillB[g];
  }
  const lipSnapped = new Uint8Array(nx * nz);
  // ---- each fall's lip: the channel carved to the lip's own line (built up where it reaches past where the ground
  // fell away), shallowing to the brink, and the rock falling away past it; so the water's edge, the bed's and the
  // rock's are one line. (The rows are square across the river and a cliff rarely is: the channel ended along a row,
  // short of the cliff's edge on one side and out over the drop on the other)
  for (const f of falls) {
    const own = allRows.find((a) => a.r.id === f.river), rw = own?.rows[f.row];
    if (!own || !rw) continue;
    const st = own.r.settings, k = 2 + 6 * st.profile, off = (rw.wl - rw.wr) / 2, half = f.half;
    const lipAt = lipCurve(f.shape), edgeAt = f.edge ? lipCurve(f.edge) : null, [lo0, hi0] = lipRange(f.shape);
    const reach = Math.max(rw.wl, rw.wr) + 1 + Math.max(-lo0, hi0) + f.run + 2;
    const i0 = Math.max(ax.i0, Math.floor(coreI(rw.x - reach))), i1 = Math.min(ax.i1, Math.ceil(coreI(rw.x + reach)));
    const j0 = Math.max(az.i0, Math.floor(coreJ(rw.z - reach))), j1 = Math.min(az.i1, Math.ceil(coreJ(rw.z + reach)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = xs[i] - rw.x, pz = zs[j] - rw.z, along = px * rw.tx + pz * rw.tz, across = px * rw.lx + pz * rw.lz;
      const w = across >= 0 ? rw.wl : rw.wr, ua = Math.abs(across) / w;
      if (ua > 1 + 0.7 / w) continue;
      const xn = Math.max(-1, Math.min(1, (off - across) / half)), lo = lipAt(xn), idx = j * nx + i;
      if (along < lo - f.run - 0.5) continue;
      // (the water of another, lower reach: the pool under the fall, or the river this one pours into)
      if (waterY[idx] > -1e3 && waterY[idx] < rw.level - 0.2) continue;
      if (along > lo + 0.15) {
        // past it: the rock falls away under the sheet (as far out as the cliff's own edge, if that is further)
        if (ua > 1 || along > Math.max(lo + 1.5, edgeAt ? edgeAt(xn) + 0.6 : -Infinity)) continue;
        const cut = Math.max(rw.level - rw.depth - 0.3 - (along - lo) * 8, f.landY + 0.05);
        // (no water's level on it now, nor a bank's: rock under the level of water is shaded as the bed seen through it)
        if (cut < h[idx]) { h[idx] = cut; waterY[idx] = -1e4; nearY[idx] = -1e4; }
        continue;
      }
      if (ua < 1) {
        // the bed, rising toward the brink: the water there runs thin and fast over the rock
        const d = rw.depth * (1 - 0.4 * sstep(f.run, 0, lo - along));
        h[idx] = rw.level - d * (1 - Math.pow(ua, k)) - 0.06 * base.nse[idx];
        waterY[idx] = rw.level; flowX[idx] = rw.tx * rw.speed; flowZ[idx] = rw.tz * rw.speed; caus[idx] = dryUnder(st) ? 0 : st.caustics ?? 1;
        waterK(st, idx); bedAmt[idx] = 0; setBed(st, rw, idx, 1, rw.s + along, across);
        wet[idx] = 1;
        // (the last of the bed before the lip moved out onto it: the rock's edge is the lip's line, not the grid's)
        const go = lo + 0.1 - along;
        if (go > 0 && go < q.step * 1.05) { snap[idx * 2] = rw.tx * go; snap[idx * 2 + 1] = rw.tz * go; lipSnapped[idx] = 1; }
      } else if (orig[idx] < rw.level && h[idx] < rw.level + 0.1) {
        // (a bank beside it where the cliff's edge had fallen away: built up, or the water's side stands in the air)
        h[idx] = rw.level + 0.12;
        nearY[idx] = Math.max(nearY[idx], rw.level);
      }
    }
  }
  // the original ground's cliff tops onto their edges, where they are still tops (a channel's carve leaves its banks')
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (lipSnapped[k] || (!base.snap[k * 2] && !base.snap[k * 2 + 1])) continue;
    let lo = Infinity, hi = -Infinity;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) { const v = h[(j + b) * nx + i + a]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi > h[k] + 0.5 || lo > h[k] - 2 || h[k] < orig[k] - 0.5) continue;
    snap[k * 2] = base.snap[k * 2]; snap[k * 2 + 1] = base.snap[k * 2 + 1];
  }
  // ---- the water surfaces, in chunks
  const hAt = (x: number, z: number) => sampleGrid(h, xs, zs, nx, nz, x, z);
  for (const { r, rows } of allRows) rivers.push(surface(r, rows, q, hAt, falls.filter((f) => f.river === r.id), index, joins.find((j) => j.from === r.id) ?? null));
  // ---- what each river's water does where: banks, rocks, the feet of falls
  const placedRocks: number[] = [];
  const rockWater: number[] = [], rockWaterK: number[] = [];
  for (const k of world.rocks) {
    placedRocks.push(k.x, hAt(k.x, k.z), k.z, k.r, k.h);
    // (the water it stands in: the nearest row of any river whose banks it is within)
    let lvl = -1e4, bd = Infinity, st: RiverSettings | null = null;
    // ACCRA: (never a surface-only river's: no rocks stand in it)
    for (const { r, rows } of allRows) if (!isSolo(r.settings)) for (const rw of rows) {
      if (rw.air) continue;
      const px = k.x - rw.x, pz = k.z - rw.z, d = px * px + pz * pz;
      if (d >= bd) continue;
      const a = px * rw.lx + pz * rw.lz;
      if (Math.abs(px * rw.tx + pz * rw.tz) < 1.5 && a < rw.wl + k.r + 0.6 && a > -rw.wr - k.r - 0.6) { bd = d; lvl = rw.level; st = r.settings; }
    }
    rockWater.push(lvl);
    // (how its water takes the light, for its faces under it)
    const t = TINTS[st?.tint ?? 'mint'] ?? TINTS.mint, kc = 2.2 / Math.max(0.1, st?.clarity ?? 2.2);
    // ACCRA: (none with its river's "under water" hidden)
    if (st && dryUnder(st)) { rockWaterK.push(0, 0, 0, 0); continue; }
    rockWaterK.push(t.absorb[0] * kc, t.absorb[1] * kc, t.absorb[2] * kc, Math.min(1, t.murk + (st?.milk ?? 0.3) * 0.12));
  }
  allRows.forEach(({ r, rows }, n) => bakeField(rivers[n], r, rows, isSolo(r.settings) ? [] : world.rocks, hAt, falls, simOn ? simFalls : new Set())); // ACCRA: (no rocks in a surface-only river)
  // ---- the water other rivers of another colour bring in, mixing as it goes (after every river is known: a river
  // takes in those laid after it)
  allRows.forEach(({ r, rows }, n) => bakeDye(rivers[n], r, rows, allRows, falls, joins));
  // ---- a dirty river's trash: the way it drifts down, and its layers of pieces (on the carved ground: what is caught
  // at a bank may be stranded on it). What a river carries piles up at its end, unless it runs on into another's water
  allRows.forEach(({ r, rows }, n) => {
    // ACCRA: a surface-only river's in reaches (soloTrash)
    if (isSolo(r.settings)) { rivers[n].trashSlices = soloCuts(r, rows, q.trash); return; }
    const into = joins.some((j) => j.from === r.id) || falls.some((f) => f.river === r.id && f.into !== r.id);
    rivers[n].trash = buildTrash(r, rows, falls, world.rocks, hAt, q.trash, Math.min(r.settings.taper * 0.6, 1.6) + 0.35, !into);
  });
  // ---- the ground's tiles: normals, colour (rock by slope, the bed's gravel, wet banks, moss in a fall's spray)
  settleSnap(xs, zs, h, snap);
  const tiles = groundTiles(xs, zs, nx, nz, h, waterY, nearY, flowX, flowZ, caus, wet, falls, base, snap, { w: bedW, amt: bedAmt, s: bedS, k: wK, uv: bedUV }, shore, bedHidden);
  // ---- boulders along the banks and the cliff's foot, trees on the grass
  const boulders: number[] = [], trees: number[] = [];
  const dry = (x: number, z: number, m: number) => { const i = Math.round(coreI(x)), j = Math.round(coreJ(z)); if (i < ax.i0 || i > ax.i1 || j < az.i0 || j > az.i1) return true; for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) { const id = Math.min(nz - 1, Math.max(0, j + b)) * nx + Math.min(nx - 1, Math.max(0, i + a)); if (waterY[id] > -1e3 || wet[id] > 0.2) return false; } return true; };
  // ACCRA: none of the gorge's boulders or trees in the game (its own vegetation and rocks are the city's)
  for (let k = 0; k < (hg ? 0 : 900) && boulders.length < 70 * 4; k++) {
    const x = (hash(k, 31) - 0.5) * 200, z = (hash(k, 32) - 0.5) * 260;
    const nearCliff = Math.abs(z - cliffZ(x) - 3) < 2.5;
    if (!nearCliff && hash(k, 33) > 0.08) continue;
    if (!dry(x, z, 2)) continue;
    const s = 0.5 + hash(k, 34) * (nearCliff ? 1.6 : 0.9);
    boulders.push(x, hAt(x, z) - s * 0.3, z, s);
  }
  for (let k = 0; k < (hg ? 0 : 6000) && trees.length < q.trees * 4; k++) {
    const x = (hash(k, 21) - 0.5) * 230, z = (hash(k, 22) - 0.5) * 270 - 5;
    const y = hAt(x, z), sl = Math.abs(hAt(x + 1, z) - y) + Math.abs(hAt(x, z + 1) - y);
    if (sl > 0.45 || !dry(x, z, 4)) continue;
    if (z > LAND.lipZ && Math.abs(x) < 26 && hash(k, 26) < 0.7) continue;
    if (fbm(x * 0.03 + 11, z * 0.03) < 0.42) continue;
    trees.push(x, y, z, 2.2 + hash(k, 23) * 3.2);
  }
  // ACCRA: in the game, the carved ground's heights over the core where it is the river's own (as groundTiles keeps it),
  // 1e4 where it is the terrain's: the terrain drops its pixels standing above them (src/render/terrain.ts setRiverCut)
  let cutH: Float32Array | undefined;
  if (hg) {
    const w = ax.i1 - ax.i0 + 1, hh = az.i1 - az.i0 + 1;
    cutH = new Float32Array(w * hh).fill(1e4);
    const mine = (g: number) => (Math.abs(base.h[g] - h[g]) > 0.01 || waterY[g] > -1e3 || wet[g] > 0.05) && !bedHidden[g];
    for (let j = az.i0; j <= az.i1; j++) for (let i = ax.i0; i <= ax.i1; i++) {
      let o = false;
      for (let b = -1; b <= 1 && !o; b++) for (let a = -1; a <= 1 && !o; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && mine(jj * nx + ii)) o = true; }
      if (o) cutH[(j - az.i0) * w + (i - ax.i0)] = h[j * nx + i];
    }
  }
  return {
    tiles, plunges,
    grid: {
      x0: C.x0, z0: C.z0, step: q.step, nx: ax.i1 - ax.i0 + 1, nz: az.i1 - az.i0 + 1, h: subGrid(h, nx, ax.i0, ax.i1, az.i0, az.i1), water: subGrid(waterY, nx, ax.i0, ax.i1, az.i0, az.i1),
      fx: subGrid(flowX, nx, ax.i0, ax.i1, az.i0, az.i1), fz: subGrid(flowZ, nx, ax.i0, ax.i1, az.i0, az.i1), ...(cutH ? { cutH } : {}),
    },
    rivers, falls, rocks: Float32Array.from(placedRocks), rockWater: Float32Array.from(rockWater), rockWaterK: Float32Array.from(rockWaterK), boulders: Float32Array.from(boulders), trees: Float32Array.from(trees), ms: performance.now() - t0, soloBuild, // ACCRA
  };
}

/** ACCRA: a surface-only river's trash, in reaches about `trashSlice` m long (SoloSettings), each its own: built only
 *  when the camera comes near it (soloSlice: 5 ms or so a reach of a drain, where all of the Odaw's 33 at once took
 *  190 ms), and drawn and stepped only while near enough to be seen. Each reach runs a row on into the next and from a
 *  row before it: what drifts goes under over the last 2.5 m of one as the next's comes up over its first (trash.ts
 *  Path.fade), so where two meet the water carries as much as anywhere. Their field is the whole river's (`fieldLen`).
 *  Nothing is stranded (no ground of its own: what is caught floats); what drifts piles up at its end only where the
 *  water stops there. The build keeps its rows for them until the next build (soloKept) */
const soloKept = new Map<string, { r: River; rows: Row[]; amount: number; cuts: number[] }>();
let soloBuild = 0;
function soloCuts(r: River, rows: Row[], amount: number): SoloSlice[] {
  const so = r.settings as RiverSettings & SoloSettings, last = rows.length - 1, len = rows[last].s;
  if (!((r.settings.trash ?? 0) > 0) || amount <= 0 || rows.length < 2) return [];
  const k = Math.max(1, Math.round(len / Math.max(20, so.trashSlice ?? 200))), cuts = [0], out: SoloSlice[] = [];
  let a = 0;
  for (let j = 0; j < k; j++) {
    let b = a;
    while (b < last && rows[b].s < (len * (j + 1)) / k) b++;
    if (j === k - 1) b = last;
    cuts.push(b);
    // (a sphere round its water: as wide as the river and 2 m more, 1.5 m over and under it, as the trash's own)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = Math.max(0, a - 1); i <= Math.min(last, b + 1); i++) {
      const rw = rows[i], w = Math.max(rw.wl, rw.wr) + 2;
      x0 = Math.min(x0, rw.x - w); x1 = Math.max(x1, rw.x + w); z0 = Math.min(z0, rw.z - w); z1 = Math.max(z1, rw.z + w);
      y0 = Math.min(y0, rw.level - 1.5); y1 = Math.max(y1, rw.level + 1.5);
    }
    out.push({ j, sphere: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2] });
    a = b;
  }
  soloKept.set(r.id, { r, rows, amount, cuts });
  return out;
}
/** ACCRA: reach `j` of surface-only river `river`'s trash, of build `build` (null: none there, or that build is gone) */
export function soloSlice(build: number, river: string, j: number): TrashOut | null {
  const kept = build === soloBuild ? soloKept.get(river) : undefined;
  if (!kept || j < 0 || j >= kept.cuts.length - 1) return null;
  const { r, rows, amount, cuts } = kept, last = rows.length - 1, k = cuts.length - 1;
  const so = r.settings as RiverSettings & SoloSettings, margin = Math.min(r.settings.taper * 0.6, 1.6) + 0.35;
  const r0 = Math.max(0, cuts[j] - 1), r1 = Math.min(last, cuts[j + 1] + 1);
  return buildTrash({ ...r, id: `${r.id}#${j}` }, rows.slice(r0, r1 + 1), [], [], () => -1e4, amount, margin, j === k - 1 && so.trashEnd === true, rows[last].s);
}

function subGrid(a: Float32Array, nx: number, i0: number, i1: number, j0: number, j1: number): Float32Array {
  const w = i1 - i0 + 1, out = new Float32Array(w * (j1 - j0 + 1));
  for (let j = j0; j <= j1; j++) out.set(a.subarray(j * nx + i0, j * nx + i1 + 1), (j - j0) * w);
  return out;
}

function sampleGrid(h: Float32Array, xs: Float32Array, zs: Float32Array, nx: number, nz: number, x: number, z: number): number {
  const find = (a: Float32Array, v: number) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
  const i = find(xs, x), j = find(zs, z), fx = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), fz = Math.min(1, Math.max(0, (z - zs[j]) / (zs[j + 1] - zs[j])));
  const a = h[j * nx + i], b = h[j * nx + Math.min(nx - 1, i + 1)], c = h[Math.min(nz - 1, j + 1) * nx + i], d = h[Math.min(nz - 1, j + 1) * nx + Math.min(nx - 1, i + 1)];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

/** a river's water: rows of vertices across it, a little past its banks (under the ground: the shore is where the two
 *  meet), split into chunks of ~40 rows; its reaches broken where it is in the air */
function surface(r: River, rows: Row[], q: BuildQuality, hAt: (x: number, z: number) => number, lips: FallOut[], index: WaterIndex, join: JoinOut | null): RiverOut {
  // ACCRA: (a surface-only river's own vertices across and rows a piece: SoloSettings)
  const so = r.settings as RiverSettings & SoloSettings, A = so.acrossN ?? q.across, per = so.chunkRows ?? 40;
  const margin = Math.min(r.settings.taper * 0.6, 1.6) + 0.35;
  // (another river's water under a point, at about this level or below: there this water runs on into it)
  const over = (x: number, z: number, level: number) => { const o = index.other(x, z, r.id, margin); return o !== null && o.level < level + 0.05; };
  const fadeAt = (x: number, z: number, y: number, s: number) => joinFade(index, r.id, margin, join, x, z, y, s);
  // near a fall's lip but not in the run up to it (the pool's reach under the fall), how far the ground under each
  // vertex lies below where this water's bed would be (flow.w; the shader cuts the water there). The run up to a lip
  // is never cut: its rows end on the lip's own line and its margin folds onto the banks (a cut along the ground's
  // grid was a ragged edge). (Only near a lip: a pond pinned over lower ground keeps its water)
  const overDrop = (x: number, z: number, level: number, depth: number): number => {
    // (not where it lies over another river's water: there the ground is that pool's bed, far below, and the water
    // runs on into it. Cut there, a fall's pool beside another's was cut away vertex by vertex: a saw-tooth edge)
    for (const f of lips) if (Math.hypot(x - f.lip[0], z - f.lip[2]) < f.half + margin + 4) return over(x, z, level) ? -1 : level - depth - 1.0 - hAt(x, z);
    return -1;
  };
  // the time the water takes to get to each row from the river's start: what floats on it keeps its (time - clock),
  // so it drifts at the local speed, round the bends, slower in pools
  const tau = new Float32Array(rows.length);
  for (let i = 1; i < rows.length; i++) tau[i] = tau[i - 1] + (rows[i].s - rows[i - 1].s) / Math.max(MIN_SPEED, 0.5 * (rows[i].speed + rows[i - 1].speed));
  // the run up to each lip: its rows are drawn (each column by its own amount, more the nearer the lip) onto the lip's
  // own line, so the water ends along it and not along a row; the margin past the banks folds onto them; the surface
  // sinks toward the brink, steepening into the fall's sheet, and runs faster (zoneW: 0 where the run starts, 1 at
  // the lip)
  const zoneF: (FallOut | null)[] = new Array(rows.length).fill(null), zoneW = new Float32Array(rows.length);
  for (const f of lips) {
    const L = rows[f.row];
    if (!L) continue;
    for (let k = f.row; k >= 0 && !rows[k].air && L.s - rows[k].s <= f.run; k--) {
      const u = 1 - (L.s - rows[k].s) / f.run;
      zoneF[k] = f; zoneW[k] = u * u;
    }
  }
  // its ends, as their outlines shape them: rows carried on past each end row (straight, out to as far as its outline
  // reaches and the margin past it), and near an end every vertex kept to its outline and the margin (pulled back along
  // the river: a corner cut short, a point drawn out)
  const capS = capOf(r, rows, true), capE = capOf(r, rows, false), last = rows.length - 1, len = rows[last].s;
  const zoneS = capS.back + margin + q.ds, zoneE = len - capE.back - margin - q.ds;
  const beyond = (c: Cap, rw: Row, sg: number): Row[] => {
    const out: Row[] = [];
    for (let d = q.ds; d < c.ext + margin + q.ds; d += q.ds) out.push({ ...rw, x: rw.x + c.tx * d, z: rw.z + c.tz * d, s: rw.s + sg * d });
    return sg < 0 ? out.reverse() : out;
  };
  const toCap = (c: Cap, p: { x: number; z: number }) => { const k = capPast(c, p.x, p.z) - margin; if (k > 0) { p.x -= c.tx * k; p.z -= c.tz * k; } };
  const chunks: ChunkOut[] = [];
  let start = 0;
  const flush = (a: number, b: number) => {
    if (b - a < 1) return;
    // (the rows, and the ends' own past the first and last: their index -1 before, rows.length after)
    const pre = a === 0 && !zoneF[0] ? beyond(capS, rows[0], -1) : [], post = b === last && !zoneF[last] ? beyond(capE, rows[last], 1) : [];
    const list = [...pre, ...rows.slice(a, b + 1), ...post], idxOf = (k: number) => Math.max(-1, Math.min(rows.length, a + k - pre.length));
    const n = list.length, pos = new Float32Array(n * (A + 1) * 3), flow = new Float32Array(n * (A + 1) * 4), riv = new Float32Array(n * (A + 1) * 4), jn = new Float32Array(n * (A + 1) * 2);
    const brink = new Float32Array(n * (A + 1));
    // ACCRA: a storm drain's sides, a vertex each (water.ts OPAQUE): how far across to the left side's foot, its rim's
    // height over the water, how far out it leans a metre up, the left's x; the same for the right, the left's z
    const bank = rows[0].walls ? new Float32Array(n * (A + 1) * 8) : null;
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const pt = { x: 0, z: 0 };
    for (let k = 0; k < n; k++) {
      const ri = idxOf(k), real = ri >= 0 && ri < rows.length;
      const rw = list[k], zf = real ? zoneF[ri] : null, wz = real ? zoneW[ri] : 0, L = zf ? rows[zf.row] : null, lipAt = zf ? lipCurve(zf.shape) : null;
      // (the time the water took to get here: past an end, on at its speed there)
      const tk = real ? tau[ri] : ri < 0 ? (rw.s - rows[0].s) / Math.max(MIN_SPEED, rw.speed) : tau[last] + (rw.s - len) / Math.max(MIN_SPEED, rw.speed);
      const m = zf ? margin * (1 - wz) : margin;
      for (let c = 0; c <= A; c++) {
        let across = -(rw.wr + m) + (c / A) * (rw.wl + rw.wr + 2 * m);
        let x = rw.x + rw.lx * across, z = rw.z + rw.lz * across, y = rw.level, s = rw.s, k01 = 0, cut: number;
        let sp = 1;
        if (zf && L && lipAt) {
          // (column c meets the lip at xn: the right bank's column 0, the left bank's column A)
          const lo = lipAt(1 - (2 * c) / A), shift = lo * wz;
          const at = (q: number) => { x = rw.x + rw.lx * q + rw.tx * shift; z = rw.z + rw.lz * q + rw.tz * shift; };
          at(across);
          // (the margin past a bank, where the ground beside it has fallen away below the water: drawn in to the bank,
          // or it hangs over the drop)
          const w = across >= 0 ? rw.wl : rw.wr;
          if (Math.abs(across) > w && hAt(x, z) < rw.level - 0.02) { across = Math.sign(across) * w; at(across); }
          // how far before the lip: the surface sinks over the last of the run, as water does that goes over an edge
          const dl = Math.max(0, L.s - rw.s + lo * (1 - wz)), u = Math.max(0, 1 - dl / zf.run);
          y = rw.level - zf.drop * u * u;
          s = rw.s + shift;
          sp = 1 + 0.6 * u * u;
          k01 = u;
          cut = -1;
        } else {
          // (near an end: inside its outline, and the margin)
          if (rw.s <= zoneS || rw.s >= zoneE) {
            pt.x = x; pt.z = z;
            if (rw.s <= zoneS) toCap(capS, pt);
            if (rw.s >= zoneE) toCap(capE, pt);
            s += (pt.x - x) * rw.tx + (pt.z - z) * rw.tz;
            x = pt.x; z = pt.z;
          }
          cut = overDrop(x, z, rw.level, rw.depth);
        }
        const o = (k * (A + 1) + c);
        pos.set([x, y, z], o * 3);
        const tn = across >= 0 ? across / rw.wl : across / rw.wr;
        // (the flow slows towards the banks)
        sp *= rw.speed * (1 - 0.55 * Math.min(1, Math.abs(tn)) ** 3);
        const turb = Math.min(3, r.settings.rapids * sstep(0.03, 0.35, rw.slope));
        flow.set([rw.tx * sp, rw.tz * sp, turb, cut], o * 4);
        // s along, the field's v across, metres across from the centre (left +), the time the water took to get here
        riv.set([s, (across + rw.wr + margin) / (rw.wl + rw.wr + 2 * margin), across, tk], o * 4);
        brink[o] = k01;
        if (bank && rw.walls) { const W = rw.walls; bank.set([W[0] - across, W[1], W[2] / Math.max(W[1], 0.05), rw.lx, W[3] + across, W[4], W[5] / Math.max(W[4], 0.05), rw.lz], o * 8); } // ACCRA
        // (running on into the other river's water: faded out over the run past the first row in it, where it lies
        // over that water; drawn nearer the eye wherever it does, near the meeting)
        // (the last metres before it too: the other's surface heaves where a fall lands in it, a hand or more, and stood up
        // through this one's in the squares of its mesh wherever the two lie one over the other, inside its banks or
        // not)
        const jf = fadeAt(x, z, y, rw.s);
        jn[o * 2] = jf[0]; jn[o * 2 + 1] = jf[1];
        lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)];
        hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)];
      }
    }
    const tri = new Uint16Array((n - 1) * A * 6);
    let t = 0;
    // (a triangle folded over, face down: rows that cross on the inside of a bend tighter than the river is wide, or a
    // column drawn in to the bank on one row and not the next. The water there is covered already by the triangles
    // round it; drawn, it was lit as if seen from under the water, a dark patch on the pool)
    const up = (a: number, b: number, c: number) => (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]) - (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2]) >= 0;
    for (let k = 0; k < n - 1; k++) for (let c = 0; c < A; c++) {
      const v0 = k * (A + 1) + c, v1 = v0 + 1, v2 = v0 + A + 1, v3 = v2 + 1;
      // (wound so the face looks up: left x downstream points down, so the other way round)
      if (up(v0, v2, v1)) { tri[t++] = v0; tri[t++] = v2; tri[t++] = v1; }
      if (up(v1, v2, v3)) { tri[t++] = v1; tri[t++] = v2; tri[t++] = v3; }
    }
    const index = tri.slice(0, t);
    const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2;
    chunks.push({ pos, flow, riv, lip: brink, join: jn, index, sphere: [cx, cy, cz, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 0.5], ...(bank ? { bank } : {}) });
  };
  const lipRow = new Set(lips.map((f) => f.row));
  for (let i = 0; i < rows.length; i++) {
    const air = rows[i].air;
    if (air) { flush(start, i - 1); start = i + 1; continue; }
    if (i - start >= per) { flush(start, i); start = i; } // ACCRA: per (40)
    // (a lip ends its reach: what follows it is the pool at the cliff's foot. Off a cliff so steep that no row was in
    // the air, the two were one strip of water hanging down the face)
    if (lipRow.has(i)) { flush(start, i); start = i + 1; }
  }
  flush(start, rows.length - 1);
  const length = rows[rows.length - 1].s;
  const fieldW = Math.min(4096, Math.max(8, Math.ceil(length * q.fieldPerM)));
  return {
    id: r.id, chunks, field: new Uint8Array(fieldW * fieldH * 4), field2: new Uint8Array(fieldW * fieldH * 4), fieldW, fieldH, length, settings: r.settings, rockFoam: new Float32Array(0),
    dye: new Uint8Array(fieldW * fieldH * 4), dyeLook: new Float32Array(DYES * 9), trash: null,
  };
}

/** a river's water inside a square, as a grid of `q.patch` cells a side: each vertex takes what the river's row
 *  nearest it gives a chunk's vertices (flow, where it is along and across, the time the water took to get there);
 *  only the cells the river's own mesh reaches */
function plungeMesh(r: River, rows: Row[], x0: number, z0: number, size: number, level: number, q: BuildQuality, index: WaterIndex, join: JoinOut | null): PlungeOut['mesh'] {
  const n = q.patch, m = n + 1, margin = Math.min(r.settings.taper * 0.6, 1.6) + 0.35;
  const tau = new Float32Array(rows.length);
  for (let i = 1; i < rows.length; i++) tau[i] = tau[i - 1] + (rows[i].s - rows[i - 1].s) / Math.max(MIN_SPEED, 0.5 * (rows[i].speed + rows[i - 1].speed));
  // (the rows that could be the nearest to a point of the square)
  const cx = x0 + size / 2, cz = z0 + size / 2, near: number[] = [];
  rows.forEach((rw, i) => { if (!rw.air && Math.abs(rw.level - level) < 0.3 && Math.hypot(rw.x - cx, rw.z - cz) < size * 0.75 + rw.wl + rw.wr + margin) near.push(i); });
  const pos = new Float32Array(m * m * 3), flow = new Float32Array(m * m * 4), riv = new Float32Array(m * m * 4), inside = new Uint8Array(m * m), jn = new Float32Array(m * m * 2);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const o = j * m + i, x = x0 + (i / n) * size, z = z0 + (j / n) * size;
    pos[o * 3] = x; pos[o * 3 + 1] = level; pos[o * 3 + 2] = z;
    let best = -1, bd = Infinity;
    for (const k of near) { const d = (x - rows[k].x) ** 2 + (z - rows[k].z) ** 2; if (d < bd) { bd = d; best = k; } }
    if (best < 0) continue;
    // (between that row and the next toward the point, as a chunk's triangles are: taken from the nearest row alone,
    // the widths and the way across jump from row to row, which drew as bars across the water)
    const a = rows[best], side = (x - a.x) * a.tx + (z - a.z) * a.tz >= 0 ? 1 : -1, nb = rows[best + side];
    const b = nb && !nb.air && Math.abs(nb.level - level) < 0.3 ? nb : a, bi = b === a ? best : best + side;
    const ex = b.x - a.x, ez = b.z - a.z, e2 = ex * ex + ez * ez;
    const u = e2 > 1e-9 ? Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / e2)) : 0, mixf = (p: number, q2: number) => p + (q2 - p) * u;
    let lx = mixf(a.lx, b.lx), lz = mixf(a.lz, b.lz);
    const ll = Math.hypot(lx, lz) || 1;
    lx /= ll; lz /= ll;
    // (downstream: (-lz, lx), as a row's left is (tz, -tx). Taken as (lz, -lx), the water in the square ran upstream:
    // its foam drifted back under the fall)
    const px = x - mixf(a.x, b.x), pz = z - mixf(a.z, b.z), across = px * lx + pz * lz, along = pz * lx - px * lz;
    const wl = mixf(a.wl, b.wl), wr = mixf(a.wr, b.wr), speed = mixf(a.speed, b.speed);
    const tn = across >= 0 ? across / wl : across / wr;
    const sp = speed * (1 - 0.55 * Math.min(1, Math.abs(tn)) ** 3);
    flow.set([-lz * sp, lx * sp, Math.min(3, r.settings.rapids * sstep(0.03, 0.35, mixf(a.slope, b.slope))), 0], o * 4);
    riv.set([mixf(a.s, b.s) + along, (across + wr + margin) / (wl + wr + 2 * margin), across, mixf(tau[best], tau[bi]) + along / Math.max(MIN_SPEED, speed)], o * 4);
    // (at its rows' own level: where the river eases down to another's it joins, so does the square)
    const y = mixf(a.level, b.level);
    pos[o * 3 + 1] = y;
    const jf = joinFade(index, r.id, margin, join, x, z, y, mixf(a.s, b.s) + along);
    jn[o * 2] = jf[0]; jn[o * 2 + 1] = jf[1];
    if (across <= wl + margin && across >= -wr - margin && Math.abs(along) < q.ds * 1.5) inside[o] = 1;
  }
  const idx: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // (a cell is drawn if the river reaches it or one next to it)
    let any = false;
    for (let b = Math.max(0, j - 1); b <= Math.min(n, j + 2) && !any; b++) for (let a = Math.max(0, i - 1); a <= Math.min(n, i + 2); a++) if (inside[b * m + a]) { any = true; break; }
    if (!any) continue;
    const v0 = j * m + i, v1 = v0 + 1, v2 = v0 + m, v3 = v2 + 1;
    idx.push(v0, v2, v1, v1, v2, v3);
  }
  return { pos, flow, riv, lip: new Float32Array(m * m), join: jn, index: Uint32Array.from(idx) };
}

/** the river's field: R foam, G turbulence, B standing waves (0.5 calm), A churn at a fall's foot; texel (s along, v across) */
function bakeField(out: RiverOut, r: River, rows: Row[], rocks: Rock[], hAt: (x: number, z: number) => number, falls: FallOut[], simFalls: Set<FallOut>): void {
  const W = out.fieldW, H = out.fieldH, len = out.length, st = r.settings;
  const foam = new Float32Array(W * H), turb = new Float32Array(W * H), wave = new Float32Array(W * H), churn = new Float32Array(W * H);
  // (the second field: the water's motion against the river's flow, along and across; the nearest fall's foot)
  const offS = new Float32Array(W * H), offA = new Float32Array(W * H), ringD = new Float32Array(W * H).fill(1e3), ringA = new Float32Array(W * H);
  const margin = Math.min(st.taper * 0.6, 1.6) + 0.35;
  // (the row nearest s, by its own s: rows are not evenly spaced along a river with falls in it, and a texel taken as
  // the next reach's was stamped with that reach's features)
  const rowAt = (s: number) => {
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m].s <= s) lo = m; else hi = m; }
    return Math.abs(rows[hi].s - s) < Math.abs(s - rows[lo].s) ? rows[hi] : rows[lo];
  };
  // where a point is along and across the river (nearest row, in metres)
  const locate = (x: number, z: number): { s: number; a: number; row: Row } | null => {
    let best: Row | null = null, bd = Infinity;
    for (const rw of rows) { const d = (x - rw.x) ** 2 + (z - rw.z) ** 2; if (d < bd) { bd = d; best = rw; } }
    if (!best) return null;
    const px = x - best.x, pz = z - best.z;
    return { s: best.s + px * best.tx + pz * best.tz, a: px * best.lx + pz * best.lz, row: best };
  };
  // (the run up to each of this river's lips: its rows' slope takes in the fall itself, so they read as rapids, and
  // the water there was ruffled, starting and stopping on a row, where it should run glassy into the brink)
  const runs = falls.filter((f) => f.river === r.id && rows[f.row]).map((f) => ({ s: rows[f.row].s, run: f.run }));
  const calm = (s: number) => runs.reduce((k, u) => k * (s > u.s + 1 ? 1 : 1 - sstep(u.s - u.run - 2, u.s - u.run, s)), 1);
  // the banks: foam only where the water runs fast past them (a slow margin is clear to its edge)
  for (let i = 0; i < W; i++) {
    const rw = rowAt((i / W) * len), still = calm((i / W) * len);
    for (let j = 0; j < H; j++) {
      const across = -(rw.wr + margin) + ((j + 0.5) / H) * (rw.wl + rw.wr + 2 * margin), tn = Math.abs(across >= 0 ? across / rw.wl : across / rw.wr);
      // ACCRA: and as much as its shore's foam says (src/data/rivers.ts shoreFoam), with a line of scum along a slow
      // river's edge above 1
      const sf = (st as RiverSettings & { shoreFoam?: number }).shoreFoam ?? 1;
      foam[j * W + i] += sstep(0.82, 1.0, tn) * 0.16 * Math.max(0, Math.min(10, rw.speed) - 1.7) * sf + sstep(0.9, 1.0, tn) * 0.06 * Math.max(0, sf - 1);
      turb[j * W + i] += sstep(0.03, 0.35, rw.slope) * st.rapids * 0.6 * still;
    }
  }
  // a feature laid on the field from s0 to s1, on the water at `level` only (not across a fall onto the reach above or
  // below it), eased in and out over its first and last few metres: `win` multiplies everything it adds. (Its ends
  // cut off where its rings, foam and churn were still well above nothing, and it reached back over a fall's air onto
  // the river at its lip, 16 m above the pool it belonged to: straight lines across the river, and where the rings'
  // distance jumped from 'beyond' to a few metres within one texel, a zipper of rings)
  const stamp = (s0: number, s1: number, level: number, fn: (ds: number, across: number, rw: Row, k: number, win: number) => void) => {
    const i0 = Math.max(0, Math.floor((s0 / len) * W)), i1 = Math.min(W - 1, Math.ceil((s1 / len) * W)), ease = Math.min(3, (s1 - s0) / 4);
    for (let i = i0; i <= i1; i++) {
      const s = ((i + 0.5) / W) * len, rw = rowAt(s);
      if (rw.air || Math.abs(rw.level - level) > 0.3) continue;
      const win = sstep(s0, s0 + ease, s) * sstep(s1, s1 - ease, s);
      if (win <= 0) continue;
      for (let j = 0; j < H; j++) fn(s, -(rw.wr + margin) + ((j + 0.5) / H) * (rw.wl + rw.wr + 2 * margin), rw, j * W + i, win);
    }
  };
  // (a line or a ring drawn on the field is never finer than its texels, across or along: finer, it was hit at some
  // texels and missed at the next, and drew as a row of dots)
  const texel = (rw: Row) => Math.max(len / W, (rw.wl + rw.wr + 2 * margin) / H);
  // rocks in its water: a collar of foam, a wake, the hump of water piling up on them and standing waves behind
  // (how wide a rock stands at the water: it is drawn as a lump R wide at its middle, 0.38 of its height up, and rounder
  // above it; the foam gathers where the water meets it, not out at its widest, under the water)
  const atWater = (k: Rock, level: number) => { const top = hAt(k.x, k.z) + k.h, hz = (level - (top - k.h * 0.62)) / (k.h * 0.62); return Math.max(0.3 * k.r, 1.05 * k.r * Math.sqrt(Math.max(0, 1 - hz * hz))); };
  // the rocks standing out of it: their foam is drawn by the water's shader, sharp and moving (the field is far too
  // coarse across a wide pool for the streams that leave a rock: there they were smeared into an even film). The
  // largest ROCK_FOAM; the rest, and those under the water, have their foam baked here
  const drawn = new Set<Rock>();
  {
    const cand: { k: Rock; n: number[] }[] = [];
    for (const k of rocks) {
      const at = locate(k.x, k.z);
      if (!at || at.row.air) continue;
      const rw = at.row, w = at.a >= 0 ? rw.wl : rw.wr;
      if (Math.abs(at.a) > w + k.r || rw.level - (hAt(k.x, k.z) + k.h) >= 0.02) continue;
      cand.push({ k, n: [k.x, k.z, atWater(k, rw.level), rw.speed, rw.tx, rw.tz, 1, st.foamLife ?? 1] });
    }
    cand.sort((a, b) => b.n[2] - a.n[2]);
    const keep = cand.slice(0, ROCK_FOAM);
    for (const c of keep) drawn.add(c.k);
    out.rockFoam = Float32Array.from(keep.flatMap((c) => c.n));
  }
  for (const k of rocks) {
    const at = locate(k.x, k.z);
    if (!at) continue;
    const rw = at.row, w = at.a >= 0 ? rw.wl : rw.wr;
    if (Math.abs(at.a) > w + k.r) continue;
    const top = hAt(k.x, k.z) + k.h, over = rw.level - top, R = k.r;
    // (its foam drawn by the shader: only how the water moves, piles and is stirred round it is baked)
    const own = drawn.has(k) ? 0 : 1;
    if (over > 0.7) continue;
    const emergent = over < 0.02, v = rw.speed, lambda = Math.min(3, Math.max(0.35, (2 * Math.PI * v * v) / G));
    const strength = emergent ? 1 : 1 - over / 0.7;
    const Rw = emergent ? atWater(k, rw.level) : R;
    const life = st.foamLife ?? 1, carry = Math.min(1.3, 0.5 + 0.5 * v);
    // (from far enough upstream that the water's parting has died away: where the stamp starts nothing may jump)
    stamp(at.s - 5 * R - 3, at.s + 14 + 8 * R + 3 * v, rw.level, (s, across, _rw, idx, win) => {
      const ds = s - at.s, da = across - at.a, d = Math.hypot(ds, da), tx = texel(_rw);
      const f0 = foam[idx], w0 = wave[idx], t0 = turb[idx], s0 = offS[idx], a0 = offA[idx];
      {
        // the water parts round it (as round a cylinder: it slows ahead of it, speeds past its sides and closes
        // behind) and is slack in its lee, where a slow eddy turns back toward it
        const rr = Math.max(d, R * 0.9), k2 = (strength * v * R * R) / (rr * rr * rr * rr), fade = Math.exp(-((d / (2.2 * R + 1)) ** 2));
        offS[idx] -= k2 * (ds * ds - da * da) * fade;
        offA[idx] -= k2 * 2 * ds * da * fade;
        if (ds > 0) {
          const lee = Math.exp(-((da / (R * 0.8 + 0.06 * ds)) ** 2)) * Math.exp(-ds / (3 * R + 1));
          offS[idx] -= strength * v * 0.95 * lee;
          // (and what floats there is drawn in toward the lee's middle)
          offA[idx] -= strength * v * 0.25 * Math.sign(da) * Math.exp(-(((Math.abs(da) - R) / (R * 0.7)) ** 2)) * Math.exp(-ds / (2.5 * R + 1));
        }
      }
      if (emergent) {
        // froth piled on the face the water runs onto, thinning round its sides and none in its lee (a ring all the
        // way round drew the rock's own outline in foam); broken along it, never an even band
        const cw = Math.max(0.1 + 0.14 * Rw, 0.6 * tx), ca = ds / Math.max(d, 1e-3), sa = da / Math.max(d, 1e-3);
        const face = sstep(0.35, -0.65, ca), broken = Math.min(1, Math.max(0, 0.35 + 1.6 * (fbm(2.2 * ca + k.x * 0.73, 2.2 * sa + k.z * 0.61, 2) - 0.45)));
        foam[idx] += own * 0.6 * Math.sqrt((0.1 + 0.14 * Rw) / cw) * Math.exp(-(((d - Rw * 1.02) / cw) ** 2)) * (d > Rw * 0.8 ? 1 : 0) * face * broken;
        // and what is swept round it leaves it: two streams from its sides, where the water parts from it, carried
        // off downstream, spreading and thinning as they go until they are scattered in the wake
        if (own && ds > -0.6 * Rw) {
          const at0 = Rw * (1 + 0.1 * Math.min(ds, 4 * Rw + 2) / (Rw + 0.5)), ws = 0.08 + 0.12 * Rw + 0.07 * Math.max(0, ds), wd = Math.max(ws, 0.6 * tx);
          const stream = Math.exp(-(((Math.abs(da) - at0) / wd) ** 2)) * Math.sqrt(ws / wd) * Math.sqrt((0.08 + 0.12 * Rw) / ws);
          foam[idx] += 0.75 * carry * stream * sstep(-0.6 * Rw, 0.1 * Rw, ds) * Math.exp(-Math.max(0, ds) / ((3 + 2 * Rw + 1.5 * v) * life)) * (d > Rw * 0.9 ? 1 : 0);
        }
        // (the water piles up on its upstream face)
        if (ds < 0) wave[idx] += 0.6 * Math.exp(-(((d - Rw) / (0.3 + 0.3 * Rw)) ** 2));
      } else {
        // a boil over a rock just under the surface
        wave[idx] += 0.7 * strength * Math.exp(-((d / (R * 0.9 + 0.2)) ** 2));
        foam[idx] += 0.35 * strength * Math.exp(-((ds - R * 0.6) ** 2 + da * da) / ((R * 0.7 + 0.2) ** 2));
      }
      if (ds > 0) {
        // the wake: from behind it (not over its lee edge: the streams off its sides become the wake), widening and
        // thinning downstream, where the foam is scattered
        const ww = Rw * 0.75 + 0.11 * ds, fall = Math.exp(-ds / ((2.5 + 3 * R + v) * life));
        foam[idx] += own * strength * 0.85 * Math.exp(-((da / ww) ** 2)) * fall * Math.min(1.3, 0.4 + 0.5 * v) * (emergent ? sstep(Rw * 0.5, Rw * 1.8, ds) : 1);
        // its V: the two lines the wake trails from its sides
        const vline = Math.abs(Math.abs(da) - (R + 0.32 * ds)), lw = Math.max(0.14, 0.6 * tx);
        foam[idx] += own * strength * 0.45 * Math.sqrt(0.14 / lw) * Math.exp(-((vline / lw) ** 2)) * Math.exp(-ds / 7);
        // (its crests bow back from the middle, a chevron, never ruled straight across; a little uneven)
        wave[idx] += strength * 0.28 * Math.sin(((ds + 0.7 * Math.abs(da)) / lambda) * 2 * Math.PI + 1.2 * fbm(s * 0.6, across * 0.6, 2)) * Math.exp(-ds / (2.5 + 1.5 * R)) * Math.exp(-((da / (ww * 1.2)) ** 2));
        turb[idx] += strength * 0.8 * Math.exp(-((da / ww) ** 2)) * fall;
      }
      // (eased in and out at the stamp's ends)
      foam[idx] = f0 + (foam[idx] - f0) * win; wave[idx] = w0 + (wave[idx] - w0) * win; turb[idx] = t0 + (turb[idx] - t0) * win;
      offS[idx] = s0 + (offS[idx] - s0) * win; offA[idx] = a0 + (offA[idx] - a0) * win;
    });
  }
  // the feet of falls landing in this river: churn, white water carried away downstream
  for (const f of falls) {
    if (f.into !== r.id) continue;
    const at = locate(f.land[0], f.land[1]);
    if (!at) continue;
    const H0 = Math.max(0.5, f.lip[1] - f.landY), half = f.half, white = 1 - f.settings.fallSmoothness * 0.6;
    const trail = (5 + 1.2 * H0) * (st.foamLife ?? 1);
    // (a simulated fall's foam is carried off by the simulation, when it is shown: only its foot is baked)
    const carried = simFalls.has(f) ? 0 : 1;
    // (a fall into its own lower reach lands along its lip's line, at the lip's angle: in this river's own frame)
    const bend = f.into === f.river ? lipCurve(f.shape) : null, mid = (f.shape[0] + f.shape[2]) / 2;
    // (from as far up the pool as its rings reach, to where its trail has gone, on the water it lands in only)
    stamp(at.s - half - 2 - Math.abs(f.shape[0] - f.shape[2]) - RING_RANGE, at.s + Math.max(trail * 3, RING_RANGE + half + 2), f.landY, (s, across, _rw, idx, win) => {
      const da = across - at.a, ds = s - at.s - (bend ? bend(Math.max(-1, Math.min(1, -da / half))) - mid : 0);
      const f0 = foam[idx], t0 = turb[idx], w0 = wave[idx], c0 = churn[idx], s0 = offS[idx], a0 = offA[idx], r0 = ringA[idx];
      // (all along the line it lands on, to the curtain's ends; thick enough there to be white water all along it, not
      // the patches thinner foam breaks into: at 0.9 it showed only where a second fall's foam was laid over it)
      const inLine = Math.exp(-((Math.max(0, Math.abs(da) - half * 0.98) / 0.7) ** 2));
      const near = Math.exp(-((ds / (0.8 + 0.06 * H0)) ** 2));
      foam[idx] += white * inLine * (1.5 * near + (ds > 0 ? carried * 0.42 * Math.exp(-ds / trail) : 0));
      {
        // the water that lands has to go somewhere: outward from the line it lands on, along the surface, fast at
        // the foot and slowing; rings run out from the same line, and the whole pool surges with it
        const ea = da - Math.max(-half * 0.9, Math.min(half * 0.9, da)), d = Math.hypot(ds, ea), push = Math.min(2.6, 0.7 + 0.13 * H0) * white;
        const k = (d > 0.3 ? 1 / d : d / 0.09) * push * Math.exp(-d / (2.2 + 0.18 * H0));
        offS[idx] += ds * k; offA[idx] += ea * k;
        if (d < ringD[idx]) ringD[idx] = d;
        ringA[idx] = Math.max(ringA[idx], Math.min(1, 0.25 + H0 / 14) * Math.exp(-d / (4 + 0.25 * H0)) * sstep(RING_RANGE, RING_RANGE * 0.75, d));
        // (the foam it makes gathers along the banks of the pool, in the slack water there)
        const w = da >= 0 ? _rw.wl : _rw.wr, tn = Math.abs(da + at.a) / w;
        foam[idx] += carried * white * 0.4 * sstep(0.72, 0.98, tn) * Math.exp(-Math.abs(ds) / (trail * 0.6)) * (0.5 + 0.5 * fbm(s * 0.35, across * 0.5, 2));
      }
      turb[idx] += inLine * (1.6 * near + (ds > 0 ? 1.0 * Math.exp(-ds / (trail * 0.7)) : 0)) * Math.min(1.5, H0 / 4);
      wave[idx] += 0.4 * inLine * Math.sin(ds * 3.1) * Math.exp(-Math.abs(ds) / 3);
      // the churn: water full of air welling up round where it lands, back under the fall and out downstream
      const reach = ds < 0 ? 2.5 + 0.1 * H0 : 2 + 0.16 * H0;
      churn[idx] += white * Math.min(1, 0.35 + H0 / 10) * Math.exp(-((Math.max(0, Math.abs(da) - half * 0.85) / (0.8 + 0.04 * H0)) ** 2)) * Math.exp(-((ds / reach) ** 2));
      // (eased in and out at the stamp's ends)
      foam[idx] = f0 + (foam[idx] - f0) * win; turb[idx] = t0 + (turb[idx] - t0) * win; wave[idx] = w0 + (wave[idx] - w0) * win;
      churn[idx] = c0 + (churn[idx] - c0) * win; offS[idx] = s0 + (offS[idx] - s0) * win; offA[idx] = a0 + (offA[idx] - a0) * win;
      ringA[idx] = r0 + (ringA[idx] - r0) * win;
    });
  }
  for (let k = 0; k < W * H; k++) {
    out.field[k * 4] = Math.round(Math.min(1, foam[k] * st.foam * 0.8) * 255);
    out.field[k * 4 + 1] = Math.round(Math.min(1, turb[k] * 0.3) * 255);
    out.field[k * 4 + 2] = Math.round(Math.min(1, Math.max(0, 0.5 + wave[k] * 0.4)) * 255);
    out.field[k * 4 + 3] = Math.round(Math.min(1, churn[k]) * 255);
    const q8 = (v: number) => Math.round(Math.min(1, Math.max(0, 0.5 + (0.5 * v) / FLOW_RANGE)) * 255);
    out.field2[k * 4] = q8(offS[k]); out.field2[k * 4 + 1] = q8(offA[k]);
    out.field2[k * 4 + 2] = Math.round(Math.min(1, ringD[k] / RING_RANGE) * 255);
    out.field2[k * 4 + 3] = Math.round(Math.min(1, ringA[k]) * 255);
  }
}

/** The water other rivers of another colour bring into this one (falls into it, rivers joining it at grade), as it
 *  mixes in: at the meeting it is all theirs, across as wide as they come in (and a little back round it, a pool's
 *  worth); downstream it spreads across, thinning as it widens, until it is mixed all through at its share of the
 *  water (theirs over the two together), which it keeps. Rivers of one colour share a channel (DYES at most: past that
 *  the ones bringing least are left out) */
function bakeDye(out: RiverOut, r: River, rows: Row[], all: { r: River; rows: Row[] }[], falls: FallOut[], joins: JoinOut[]): void {
  const W = out.fieldW, H = out.fieldH, len = out.length, st = r.settings;
  const margin = Math.min(st.taper * 0.6, 1.6) + 0.35;
  const settingsOf = (id: string) => all.find((a) => a.r.id === id)?.r.settings;
  // what comes in: from falls landing here from another river, and rivers joining at grade
  const ins: { tint: RiverSettings['tint']; clarity: number; x: number; z: number; half: number; q: number; level: number }[] = [];
  for (const f of falls) if (f.into === r.id && f.river !== r.id) { const s = settingsOf(f.river); if (s) ins.push({ tint: s.tint, clarity: s.clarity, x: f.land[0], z: f.land[1], half: f.half, q: f.q ?? 1, level: f.landY }); }
  for (const j of joins) if (j.into === r.id && j.from !== r.id) { const s = settingsOf(j.from); if (s) ins.push({ tint: s.tint, clarity: s.clarity, x: j.x, z: j.z, half: j.half, q: j.q, level: j.level }); }
  // (only another colour: the same tint, a little clearer or cloudier, mixes in unseen)
  const other = ins.filter((i) => i.tint !== st.tint || Math.abs(Math.log(Math.max(0.1, i.clarity) / Math.max(0.1, st.clarity))) > 0.4);
  if (!other.length) return;
  // one channel a colour, the most water first
  const slots: { tint: RiverSettings['tint']; clarity: number; q: number }[] = [];
  for (const i of other) { const sl = slots.find((s) => s.tint === i.tint && Math.abs(s.clarity - i.clarity) < 0.05); if (sl) sl.q += i.q; else slots.push({ tint: i.tint, clarity: i.clarity, q: i.q }); }
  slots.sort((a, b) => b.q - a.q).splice(DYES);
  const rowAt = (s: number) => {
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m].s <= s) lo = m; else hi = m; }
    return Math.abs(rows[hi].s - s) < Math.abs(s - rows[lo].s) ? rows[hi] : rows[lo];
  };
  const locate = (x: number, z: number): { s: number; a: number; row: Row } | null => {
    let best: Row | null = null, bd = Infinity;
    for (const rw of rows) { if (rw.air) continue; const d = (x - rw.x) ** 2 + (z - rw.z) ** 2; if (d < bd) { bd = d; best = rw; } }
    if (!best) return null;
    const px = x - best.x, pz = z - best.z;
    return { s: best.s + px * best.tx + pz * best.tz, a: px * best.lx + pz * best.lz, row: best };
  };
  const dye = Array.from({ length: slots.length }, () => new Float32Array(W * H));
  for (const i of other) {
    const k = slots.findIndex((s) => s.tint === i.tint && Math.abs(s.clarity - i.clarity) < 0.05);
    if (k < 0) continue;
    const at = locate(i.x, i.z);
    if (!at) continue;
    const Q = Math.max(0.01, at.row.speed * (at.row.wl + at.row.wr) * at.row.depth), share = i.q / (i.q + Q);
    const w0 = Math.max(0.6, i.half), width = at.row.wl + at.row.wr;
    // (how far down it takes to mix all through: some tens of widths in a river; here kept to what is in sight)
    const mixLen = Math.min(120, Math.max(25, 6 * width));
    const d = dye[k];
    for (let ii = 0; ii < W; ii++) {
      const s = ((ii + 0.5) / W) * len, ds = s - at.s;
      if (ds < -(w0 + 6)) continue;
      const rw = rowAt(s);
      // (back up the river only on the water it comes into, not across a fall onto the reach above; downstream it is
      // carried on, down rapids and falls)
      if (rw.air || (ds <= 0 && Math.abs(rw.level - i.level) > 0.4)) continue;
      for (let j = 0; j < H; j++) {
        const across = -(rw.wr + margin) + ((j + 0.5) / H) * (rw.wl + rw.wr + 2 * margin), da = across - at.a;
        let c: number;
        if (ds <= 0) {
          // (round where it comes in, a little back up the pool)
          const e = Math.max(0, Math.abs(da) - w0 * 0.8);
          c = Math.exp(-((Math.hypot(ds, e) / (1.5 + 0.3 * w0)) ** 2));
        } else {
          // a plume: widening down the river (and meandering a little), as wide as it came in at first, its water
          // spread over its width (all of it there at first); then mixed through at its share
          // (a river's two waters run side by side a long way before they mix: the plume stays strong, thinning slowly)
          const wd = w0 + 0.16 * ds, wander = (fbm(s * 0.03 + k * 7.1, 3.3, 2) - 0.5) * Math.min(ds * 0.15, width * 0.3);
          // (coming in from the side, it is carried out into the river as far as it pushes, not along the bank's
          // shallows, where any water's colour is the bed's)
          const out = -Math.sign(at.a) * Math.min(Math.abs(at.a) * 0.7, w0 * 0.8 + 0.12 * ds);
          const plume = Math.min(1, Math.pow(w0 / wd, 0.7) * 1.15) * Math.exp(-(((da - out - wander) / wd) ** 2)), mixed = share * sstep(0, mixLen, ds);
          // (its edge never a clean line: patches of it drift on either side)
          const patchy = 0.85 + 0.3 * (fbm(s * 0.12 + k * 3.7, across * 0.25 + 9.1, 3) - 0.5);
          c = Math.max(plume * patchy, mixed);
        }
        d[j * W + ii] = Math.max(d[j * W + ii], Math.min(1, c));
      }
    }
  }
  // (the dyes together never more than all of the water)
  for (let t = 0; t < W * H; t++) {
    let sum = 0;
    for (const d of dye) sum += d[t];
    const k = sum > 1 ? 1 / sum : 1;
    for (let c = 0; c < dye.length; c++) out.dye[t * 4 + c] = Math.round(Math.min(1, dye[c][t] * k) * 255);
  }
  slots.forEach((sl, c) => {
    const t = TINTS[sl.tint] ?? TINTS.mint, kc = Math.max(0.1, st.clarity) / Math.max(0.1, sl.clarity);
    // (its absorption as this river's shader scales it by its own clarity: theirs, in the end)
    out.dyeLook.set([t.absorb[0] * kc, t.absorb[1] * kc, t.absorb[2] * kc, ...t.scatter, ...t.foam], c * 9);
  });
}

/** the ground in tiles of 64 x 64 cells: normals from the grid, colour by what it is, and for the beds under water
 *  their level and the flow (the caustics drift with it) */
/** the ground before the rivers, and the noise its colour takes, a vertex each: the same every build */
interface Base { key: string; h: Float32Array; nse: Float32Array; nse2: Float32Array; nse3: Float32Array; dry: Float32Array; strata: Float32Array; snap: Float32Array }
let baseCache: Base | null = null;
function baseGround(q: BuildQuality, xs: Float32Array, zs: Float32Array): Base {
  // ACCRA: and the game's ground it is (its version)
  const key = `${q.step}|${q.coarse}|${xs.length}|${zs.length}|${hostGround()?.version ?? ''}|${xs[0]}|${zs[0]}`;
  if (baseCache?.key === key) return baseCache;
  const nx = xs.length, nz = zs.length, n = nx * nz;
  const b: Base = { key, h: new Float32Array(n), nse: new Float32Array(n), nse2: new Float32Array(n), nse3: new Float32Array(n), dry: new Float32Array(n), strata: new Float32Array(n), snap: new Float32Array(n * 2) };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = xs[i], z = zs[j], y = groundAt(x, z);
    b.h[k] = y;
    b.nse[k] = fbm(x * 0.35, z * 0.35);
    b.nse2[k] = fbm(x * 1.1 + 17, z * 1.1 - 4, 3);
    b.nse3[k] = fbm(x * 0.22 + 5, z * 0.22 + 9, 3);
    b.dry[k] = sstep(0.45, 0.75, fbm(x * 0.05 + 3, z * 0.05)) * 0.6;
    b.strata[k] = 0.75 + 0.45 * fbm(y * 0.9 + 1.8 * fbm(x * 0.08, z * 0.08), x * 0.02 + 5, 3);
  }
  cliffSnap(xs, zs, b.h, b.snap);
  return (baseCache = b);
}

/** the original ground's cliff tops: each vertex at the top of a drop is moved (in x z, less than a cell) to where the
 *  ground really falls away. Sampled on a grid, an edge at an angle to it was a staircase: each vertex either on the
 *  top or over the drop, so the edge ran along the grid's lines and stepped across */
function cliffSnap(xs: Float32Array, zs: Float32Array, h0: Float32Array, out: Float32Array): void {
  const nx = xs.length, nz = zs.length;
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i, y = h0[k];
    let lo = Infinity, hi = -Infinity, dx = 0, dz = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue;
      const v = h0[(j + b) * nx + i + a], wgt = Math.max(0, y - v - 1);
      lo = Math.min(lo, v); hi = Math.max(hi, v);
      dx += (xs[i + a] - xs[i]) * wgt; dz += (zs[j + b] - zs[j]) * wgt;
    }
    // (a top: nothing round it much higher, something far below)
    if (hi > y + 0.5 || lo > y - 2) continue;
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    dx /= l; dz /= l;
    const L = 0.9 * Math.min(xs[i + 1] - xs[i], zs[j + 1] - zs[j]), x = xs[i], z = zs[j];
    const down = (t: number) => groundAt(x + dx * t, z + dz * t) < y - 0.4;
    if (!down(L)) continue;
    let a = 0, c = L;
    for (let it = 0; it < 7; it++) { const m = (a + c) / 2; if (down(m)) c = m; else a = m; }
    const t = Math.max(0, a - 0.03);
    out[k * 2] = dx * t; out[k * 2 + 1] = dz * t;
  }
}

/** the ground's vertices moved in x z (snap: cliff tops onto their edge, a lip's bed onto its line), less where a
 *  move would fold a triangle over (each cell split as the tiles split it: along the nearer heights) */
function settleSnap(xs: Float32Array, zs: Float32Array, h: Float32Array, snap: Float32Array): void {
  const nx = xs.length, nz = zs.length;
  // (a triangle's area in x z now against before the moves: below a quarter, it is folding over)
  const area = (p: number, q: number, r: number) => {
    const px = xs[p % nx], pz = zs[(p / nx) | 0], qx = xs[q % nx], qz = zs[(q / nx) | 0], rx = xs[r % nx], rz = zs[(r / nx) | 0];
    const was = (qx - px) * (rz - pz) - (rx - px) * (qz - pz);
    const sp = p * 2, sq = q * 2, sr = r * 2;
    const now = (qx + snap[sq] - px - snap[sp]) * (rz + snap[sr + 1] - pz - snap[sp + 1]) - (rx + snap[sr] - px - snap[sp]) * (qz + snap[sq + 1] - pz - snap[sp + 1]);
    return now / was;
  };
  const moved = (k: number) => snap[k * 2] !== 0 || snap[k * 2 + 1] !== 0;
  const folds = (a: number): boolean => {
    const b = a + 1, d = a + nx, e = d + 1;
    if (!moved(a) && !moved(b) && !moved(d) && !moved(e)) return false;
    // (split as the tiles split it: along the nearer heights)
    return Math.abs(h[a] - h[e]) < Math.abs(h[b] - h[d]) ? area(a, d, e) < 0.25 || area(a, e, b) < 0.25 : area(a, d, b) < 0.25 || area(b, d, e) < 0.25;
  };
  for (let pass = 0; pass < 7; pass++) {
    let changed = false;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      if (!folds(a)) continue;
      // (halved five times and still folding: not moved at all)
      const f = pass < 5 ? 0.5 : 0;
      for (const k of [a, a + 1, a + nx, a + nx + 1]) { snap[k * 2] *= f; snap[k * 2 + 1] *= f; }
      changed = true;
    }
    if (!changed) return;
  }
}

function groundTiles(xs: Float32Array, zs: Float32Array, nx: number, nz: number, h: Float32Array, waterY: Float32Array, nearY: Float32Array, fx: Float32Array, fz: Float32Array, caus: Float32Array, wet: Float32Array, falls: FallOut[], base: Base, snap: Float32Array, bed: { w: Float32Array; amt: Float32Array; s: Float32Array; k: Float32Array; uv: Float32Array }, shoreIn?: Float32Array, bedHidden?: Uint8Array): TileOut[] {
  const T = 64, tiles: TileOut[] = [];
  // ACCRA: in the game, the river's own ground only: carved, under or beside water, and a cell round it; a tile with
  // none is left to the game's terrain
  const hg = hostGround();
  let own: Uint8Array | null = null;
  if (hg) {
    const c0 = new Uint8Array(nx * nz);
    for (let g = 0; g < nx * nz; g++) if ((Math.abs(base.h[g] - h[g]) > 0.01 || waterY[g] > -1e3 || wet[g] > 0.05) && !bedHidden?.[g]) c0[g] = 1;
    own = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let o = 0;
      for (let b = -1; b <= 1 && !o; b++) for (let a = -1; a <= 1 && !o; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && c0[jj * nx + ii]) o = 1; }
      own[j * nx + i] = o;
    }
  }
  // ACCRA: the host's dry ground's colours (the city's grass and earth: its banks meet the city's ground)
  const hgc = hostGround();
  const rock = [0.36, 0.33, 0.3], moss = [0.16, 0.22, 0.1], grass = hgc?.grass ?? [0.24, 0.36, 0.12], dryG = hgc?.earth ?? [0.42, 0.38, 0.26], gravel = [0.36, 0.32, 0.26], bedC = [0.42, 0.38, 0.3];
  const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (let tj = 0; tj < nz - 1; tj += T) for (let ti = 0; ti < nx - 1; ti += T) {
    const i1 = Math.min(nx - 1, ti + T), j1 = Math.min(nz - 1, tj + T), w = i1 - ti + 1, hgt = j1 - tj + 1, n = w * hgt;
    // ACCRA: a tile with none of the river's own ground is not made; its shore a vertex (wet line /0.6 m, lapping /4)
    let cut: Uint8Array | undefined, shoreT: Uint8Array | undefined;
    if (own && shoreIn) {
      shoreT = new Uint8Array(n * 2);
      for (let j = tj; j <= j1; j++) for (let i = ti; i <= i1; i++) {
        const k = (j - tj) * w + (i - ti), g = j * nx + i;
        shoreT[k * 2] = Math.round(Math.min(1, shoreIn[g * 2] / 0.6) * 255); shoreT[k * 2 + 1] = Math.round(Math.min(1, shoreIn[g * 2 + 1] / 4) * 255);
      }
    }
    if (own) {
      let any = false;
      cut = new Uint8Array(n);
      for (let j = tj; j <= j1; j++) for (let i = ti; i <= i1; i++) if (own[j * nx + i]) { cut[(j - tj) * w + (i - ti)] = 255; any = true; }
      if (!any) continue;
    }
    const pos = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Uint8Array(n * 4), water = new Float32Array(n * 4);
    const waterK = new Uint8Array(n * 4), bed0 = new Uint8Array(n * 4), bed1 = new Uint8Array(n * 4), bedS = new Uint8Array(n * 2), bedUV = new Float32Array(n * 2);
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let j = tj; j <= j1; j++) for (let i = ti; i <= i1; i++) {
      const k = (j - tj) * w + (i - ti), g = j * nx + i, x = xs[i], z = zs[j], y = h[g];
      pos[k * 3] = x + snap[g * 2]; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z + snap[g * 2 + 1];
      const il = Math.max(0, i - 1), ir = Math.min(nx - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(nz - 1, j + 1);
      const dx = (h[j * nx + ir] - h[j * nx + il]) / (xs[ir] - xs[il]), dz = (h[ju * nx + i] - h[jd * nx + i]) / (zs[ju] - zs[jd]);
      const l = Math.hypot(dx, 1, dz), ny = 1 / l;
      normal[k * 3] = -dx / l; normal[k * 3 + 1] = ny; normal[k * 3 + 2] = -dz / l;
      const nse = base.nse[g], steep = sstep(0.82, 0.55, ny);
      let c = mix(grass, dryG, base.dry[g]).map((v) => v * (0.8 + 0.4 * nse));
      const under = waterY[g] > y - 0.05;
      c = mix(c, gravel, wet[g]);
      if (under) c = mix(gravel, bedC, 0.5 + 0.5 * nse);
      // the bed's own kind: its colour from far off (close to, the ground's shader draws its stones and sand)
      const ba = bed.amt[g];
      if (ba > 0) {
        let r0 = 0, g0 = 0, b0 = 0;
        for (let q = 0; q < 8; q++) { const wq = bed.w[g * 8 + q]; if (wq <= 0) continue; const col = BEDS[BED_KINDS[q]].colour; r0 += wq * col[0]; g0 += wq * col[1]; b0 += wq * col[2]; }
        c = mix(c, [r0 / ba, g0 / ba, b0 / ba].map((v) => v * (0.9 + 0.2 * nse)), ba);
        for (let q = 0; q < 4; q++) { bed0[k * 4 + q] = Math.round(Math.min(1, bed.w[g * 8 + q]) * 255); bed1[k * 4 + q] = Math.round(Math.min(1, bed.w[g * 8 + 4 + q]) * 255); }
        bedS[k * 2] = Math.round(Math.min(1, bed.s[g * 2] / 4) * 255); bedS[k * 2 + 1] = Math.round(Math.min(1, bed.s[g * 2 + 1] / 4) * 255);
        bedUV[k * 2] = bed.uv[g * 2]; bedUV[k * 2 + 1] = bed.uv[g * 2 + 1];
      }
      for (let q = 0; q < 3; q++) waterK[k * 4 + q] = Math.round(Math.min(1, bed.k[g * 4 + q] / 10) * 255);
      waterK[k * 4 + 3] = Math.round(Math.min(1, bed.k[g * 4 + 3]) * 255);
      const strata = base.strata[g];
      c = mix(c, rock.map((v) => v * (0.7 + 0.5 * nse) * strata), steep);
      // a fall's spray: the rock round it wet and mossy
      let spray = 0;
      for (const f of falls) {
        const d = Math.hypot((x - f.lip[0]) * 0.8, (z - f.lip[2] - 2) * 1.2);
        spray = Math.max(spray, sstep(f.half + 10, f.half, d) * sstep(f.lip[1] + 1, f.landY, y) * Math.min(1, (f.lip[1] - f.landY) / 6));
      }
      c = mix(c, moss, spray * 0.55 * (0.6 + 0.4 * nse));
      color[k * 4] = Math.round(Math.min(1, c[0]) * 255); color[k * 4 + 1] = Math.round(Math.min(1, c[1]) * 255); color[k * 4 + 2] = Math.round(Math.min(1, c[2]) * 255);
      color[k * 4 + 3] = Math.round(Math.min(1, Math.max(wet[g], spray, under ? 1 : 0)) * 255);
      // (a bank's level only where the ground still stands at it: a cell another river's carve took far below it is no
      // bank, and with that level on it a whole face of the cliff was shaded as under water)
      let wl = Math.max(waterY[g], nearY[g] < y + 0.3 ? nearY[g] : -1e4);
      // (none at the brink of a drop to other, lower water: the level, interpolated down the face from one water to
      // the other along with the ground, shaded the whole face as under water)
      if (wl > -1e3) for (const n of [j * nx + il, j * nx + ir, jd * nx + i, ju * nx + i]) if (h[n] < y - 1.5 && waterY[n] > -1e3 && waterY[n] < wl - 1) { wl = -1e4; break; }
      water[k * 4] = wl; water[k * 4 + 1] = fx[g]; water[k * 4 + 2] = fz[g]; water[k * 4 + 3] = caus[g];
      lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)];
      hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)];
    }
    const index = new Uint16Array((w - 1) * (hgt - 1) * 6);
    let t = 0;
    for (let j = 0; j < hgt - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, d = a + w, e = d + 1;
      // (each cell split along the diagonal whose ends are nearer in height: along the slope's contour, not across it.
      // Split always the same way, an edge running at an angle to the grid (a cliff's, a bank's) was a staircase)
      if (Math.abs(pos[a * 3 + 1] - pos[e * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[d * 3 + 1])) {
        index[t++] = a; index[t++] = d; index[t++] = e; index[t++] = a; index[t++] = e; index[t++] = b;
      } else {
        index[t++] = a; index[t++] = d; index[t++] = b; index[t++] = b; index[t++] = d; index[t++] = e;
      }
    }
    tiles.push({ pos, normal, color, water, waterK, bed0, bed1, bedS, bedUV, index, ...(cut ? { cut } : {}), ...(shoreT ? { shore: shoreT } : {}), sphere: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2] });
  }
  return tiles;
}

export type { RiverNode };
