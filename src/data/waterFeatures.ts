// Water features (Kobina, 12 Nov 2026: "make a water feature tool ... indoor wall types, Tiered, Floating Pond, dry
// deck. placeable or drawable by path depending on type, each editable by selection and settings from the properties
// panel"). Each is a record in world.json `waterFeatures`; the game turns them into specs of Kobina's fountain system
// (src/render/fountain/vendor/fountain/spec.ts) and draws them with that system. Pure: no three.js.
//
// The kinds:
// - Tiered: a stone pool (round or rectangular, its edge as set), up to three bowls on a pedestal overflowing in
//   curtains. Placed.
// - Floating pond: a pond with a low stone edge, for floating fountains. Placed.
// - Dry deck: a paved pad with jets in a grid under grates, the water running off in a film; jets in a chase, a wave,
//   all at once or at random. Placed.
// - Wall: a stone wall behind a trough, drawn along a path (each straight run is a wall): a glass sheet off a steel
//   lip, water running down the stone's face, both, or a rain curtain falling from a header. For lobbies, courtyards.
//   Its front (the trough) is to the right of the way it was drawn (Flip in Properties turns it round).
// Jets and floating fountains are kinds of their own (Kobina, 13 Nov 2026: "laminar jets are a kind on their own"; of
// the tiered fountain's "laminar flow jet ... and a set of floating kinds. these should all be separate. using a number
// of them should be explicit and separate"). No pool comes with any: each is placed, one a click, and stands in the
// water of the pool it is placed in (in a bowl's where it is over one, on the coping where it is on the edge), or on
// the ground. One is one; more only as its How many says (a ring round its place, a row through it).
// - Laminar jet: a glass rod of water arcing from node to node of a path (Kobina, 13 Nov 2026: "the tool for placing the
//   laminar should be path and nodes ... setting where the flow points to"): its first node is where it springs, the
//   next where it lands; each node after that another arc from where the last one landed (a leapfrog). Each arc is
//   aimed to land on its node, as high as the jet's arc height (or its node's own) over the higher of its two ends.
//   Its settings are all a jet's (Kobina: "put back all the settings and add the direction ... set as an angle"):
//   How many (a ring or a row of copies of its path), Height, Lean and Direction (each arc's, which move its nodes:
//   the nodes and these are one thing), Leaning (a ring's), Show, Pumps.
// - Bubbler: a low foaming jet.
// - Geyser, Crown, Tulip: floating fountains (a white column; a column in a ring of fine jets; a bell of water).
// A jet in a pool is drawn as part of that pool (it lands in its water and ripples it); one on the ground on its own. A
// laminar arc is drawn with the pool it lands in, or on its own where it lands on the ground or a coping.
import type { Channel, FountainSpec, Nozzle } from '../render/fountain/vendor/fountain/spec';

export type PoolKind = 'tiered' | 'pond';
export type JetKind = 'laminar' | 'bubbler' | 'geyser' | 'crown' | 'tulip';
export type FeatureKind = PoolKind | 'deck' | 'wall' | JetKind;
/** the tool bar's columns: water features, jets, floating fountains */
export type KindGroup = 'feature' | 'jet' | 'floating';
export const KIND_GROUPS: { id: KindGroup; label: string }[] = [{ id: 'feature', label: 'Kind' }, { id: 'jet', label: 'Jets' }, { id: 'floating', label: 'Floating' }];
export const FEATURE_KINDS: { id: FeatureKind; label: string; group: KindGroup; drawn: boolean; hint: string }[] = [
  { id: 'tiered', label: 'Tiered', group: 'feature', drawn: false, hint: 'a stone pool with bowls on a pedestal overflowing in curtains (jets are placed in it on their own); click the ground' },
  { id: 'pond', label: 'Floating Pond', group: 'feature', drawn: false, hint: 'a pond with a low stone edge (floating fountains are placed on it on their own); click the ground' },
  { id: 'deck', label: 'Dry Deck', group: 'feature', drawn: false, hint: 'jets from grates in a paved pad, no pool: chasing, waving, all at once; click the ground' },
  { id: 'wall', label: 'Wall', group: 'feature', drawn: true, hint: 'a water wall behind a trough, drawn along its foot: click along it, Enter or a double-click ends it; each straight run is a wall' },
  { id: 'laminar', label: 'Laminar Jet', group: 'jet', drawn: true, hint: 'a glass rod of water arcing from node to node: click where it springs, then where it lands; each click after that, another arc from there; Enter or a double-click ends it' },
  { id: 'bubbler', label: 'Bubbler', group: 'jet', drawn: false, hint: 'a low foaming jet: one a click, in the water of the pool or bowl clicked' },
  { id: 'geyser', label: 'Geyser', group: 'floating', drawn: false, hint: 'a floating fountain, a white column of water full of air: one a click, on the water of the pool or bowl clicked' },
  { id: 'crown', label: 'Crown', group: 'floating', drawn: false, hint: 'a floating fountain, a geyser in a ring of fine jets leaning out: one a click, on the water of the pool clicked' },
  { id: 'tulip', label: 'Tulip', group: 'floating', drawn: false, hint: 'a floating fountain, a bell of water: one a click, on the water of the pool clicked' },
];
export const isPoolKind = (k: string): k is PoolKind => k === 'tiered' || k === 'pond';
export const isJetKind = (k: string): k is JetKind => k === 'laminar' || k === 'bubbler' || isFloating(k);
export const isFloating = (k: string): boolean => k === 'geyser' || k === 'crown' || k === 'tulip';
/** kinds drawn along a path of nodes (a wall's foot, a laminar jet's arcs), not placed with a click */
export const isPathKind = (k: string): boolean => k === 'wall' || k === 'laminar';
export const kindLabel = (k: string): string => FEATURE_KINDS.find((f) => f.id === k)?.label ?? 'Water feature';
export type WallStyle = 'sheet' | 'film' | 'both' | 'rain';
export const WALL_STYLES: { id: WallStyle; label: string }[] = [
  { id: 'sheet', label: 'Sheet (glass off a steel lip)' }, { id: 'film', label: 'Film (water down the stone)' },
  { id: 'both', label: 'Sheet and film' }, { id: 'rain', label: 'Rain curtain' },
];
export type DeckPattern = 'chase' | 'wave' | 'all' | 'random';
export const DECK_PATTERNS: { id: DeckPattern; label: string }[] = [{ id: 'wave', label: 'Wave' }, { id: 'chase', label: 'Chase' }, { id: 'all', label: 'All together' }, { id: 'random', label: 'At random' }];

/** how many a jet is: one, or that many in a ring round its place or a row through it (across the way it faces) */
export type JetLayout = 'one' | 'ring' | 'row';
export const JET_LAYOUTS: { id: JetLayout; label: string }[] = [{ id: 'one', label: 'One' }, { id: 'ring', label: 'A ring of them' }, { id: 'row', label: 'A row of them' }];
/** which way it leans: the way it faces or away (one, a row); to the ring's middle, away from it, round it (a ring) */
export type JetAim = 'front' | 'back' | 'in' | 'out' | 'round';
/** what its pump does over the loop: runs steady, pulses on and off, waves (each a little after the one before),
 *  chases (one after another), breathes (rises and falls slowly) */
export type JetShow = 'steady' | 'pulse' | 'wave' | 'chase' | 'breathe';
export const JET_SHOWS: { id: JetShow; label: string }[] = [
  { id: 'steady', label: 'Steady' }, { id: 'breathe', label: 'Rises and falls' }, { id: 'pulse', label: 'On and off' }, { id: 'wave', label: 'A wave along them' }, { id: 'chase', label: 'One after another' },
];
/** how far a laminar jet's arc lands from it (m, on its own level; the air takes a little off it) */
export const laminarReach = (h: number, lean: number): number => 4 * h * Math.tan((Math.max(0, Math.min(80, lean)) * Math.PI) / 180);

/** a pool's shape and its edge (a tiered fountain's and a pond's; Kobina, 13 Nov 2026: "shape settings for its base
 *  pond. that pond's edge need setting to define look and how it fits into some places") */
export type PoolShape = 'round' | 'rect';
export const EDGE_PRESETS: { id: string; label: string; hint: string; set: Partial<WaterFeatureRec> }[] = [
  { id: 'raised', label: 'Raised', hint: 'a coping you could sit on, the water a hand under it', set: { copingH: 0.55, copingW: 0.42, waterDrop: 0.13 } },
  { id: 'seat', label: 'Seat wall', hint: 'a wide, knee-high wall', set: { copingH: 0.45, copingW: 0.7, waterDrop: 0.1 } },
  { id: 'kerb', label: 'Low kerb', hint: 'a step-high edge, the water near its top', set: { copingH: 0.18, copingW: 0.5, waterDrop: 0.13 } },
  { id: 'flush', label: 'Flush', hint: 'level with the ground, the water just under it: a pool sunk into the paving', set: { copingH: 0.02, copingW: 0.3, waterDrop: 0.12 } },
];

/** a water feature as world.json keeps it: map coordinates (x east, y north), heights over the ground */
export interface WaterFeatureRec {
  id: string;
  name?: string;
  hidden?: boolean;
  kind: FeatureKind;
  /** its centre (a placed one), or its first node (a wall, a laminar jet) */
  x: number;
  y: number;
  /** which way it faces (degrees, anticlockwise from east; a placed one) */
  rot?: number;
  /** a wall's foot, node by node; a laminar jet's nodes, where it springs and then where each arc lands (map
   *  coordinates) */
  pts?: [number, number][];
  /** a laminar jet's nodes' own settings, by node (its place is in `pts`) */
  nodes?: LaminarNode[];
  /** how hard the pumps run (x their full: 0.3 a trickle, 1.5 more than designed) and how fast the program's loop
   *  runs (x) */
  flow?: number;
  tempo?: number;
  /** lit at night, and the lamps' colour (#rrggbb) */
  lights?: boolean;
  lightColour?: string;
  // ---- the pool (tiered, pond)
  /** round (its radius, m) or rectangular (across and along, m) */
  shape?: PoolShape;
  radius?: number;
  poolW?: number;
  poolD?: number;
  /** its edge: the coping's top over the ground (m; it stands on the highest ground under its edge, its stone down to
   *  the lowest), the coping's width (m), the water's level under the coping's top (m), the water's depth (m), the
   *  stone's colour and the tiles' (#rrggbb) */
  copingH?: number;
  copingW?: number;
  waterDrop?: number;
  depth?: number;
  stone?: string;
  tiles?: string;
  // ---- tiered
  /** the bowls on its pedestal (0-3) */
  tiers?: number;
  // ---- deck
  /** its pad (m: across and along), its jets in a grid (columns, rows), how high, their pattern */
  w?: number;
  d?: number;
  cols?: number;
  rows?: number;
  height?: number;
  pattern?: DeckPattern;
  // ---- wall
  style?: WallStyle;
  /** its height (m) and the trough's width in front of it (m) */
  wallH?: number;
  trough?: number;
  // ---- a jet or a floating fountain (laminar, bubbler, geyser, crown, tulip)
  /** one; or `count` of them in a ring round its place (`span` its radius) or a row through it across the way it faces
   *  (`span` its length) */
  layout?: JetLayout;
  count?: number;
  span?: number;
  /** how high it throws at full flow (m; a tulip: its bell's radius; a laminar jet: how high each arc rises over the
   *  higher of its two ends, where its node sets none), its lean from upright (deg) and which way */
  jetH?: number;
  lean?: number;
  aim?: JetAim;
  /** a ring's turn (deg, clockwise seen from above): each points this far round from where its Leaning points it. (The
   *  way one or a row points is its own: a placed one's turn, a laminar jet's path) */
  turn?: number;
  /** what its pump does over the loop */
  show?: JetShow;
}

/** a laminar jet's node's own: how high the arc that springs from it rises over the higher of its two ends (m) */
export interface LaminarNode { h?: number }

const POOL = { shape: 'round' as PoolShape, poolW: 10, poolD: 6, stone: '#ffffff', tiles: '#ffffff' };
const JET = { layout: 'one' as JetLayout, count: 1, span: 0, lean: 0, aim: 'front' as JetAim, turn: 0, show: 'steady' as JetShow, flow: 1, tempo: 1, lights: true, lightColour: '#ffffff' };
export const FEATURE_DEFAULTS: Record<FeatureKind, Partial<WaterFeatureRec>> = {
  tiered: { ...POOL, radius: 5.2, copingH: 0.55, copingW: 0.42, waterDrop: 0.13, depth: 0.47, tiers: 3, flow: 1, tempo: 1, lights: true, lightColour: '#5f99ff' },
  pond: { ...POOL, radius: 9, copingH: 0.18, copingW: 0.5, waterDrop: 0.13, depth: 0.95, flow: 1, tempo: 1, lights: true, lightColour: '#ffffff' },
  deck: { w: 8, d: 6, cols: 5, rows: 4, height: 2.2, pattern: 'wave', flow: 1, tempo: 1, lights: true, lightColour: '#66e6ff' },
  wall: { style: 'both', wallH: 3.2, trough: 1.6, flow: 1, tempo: 1, lights: true, lightColour: '#bfe0ff' },
  // (a laminar jet's arcs rise 1.2 m over the higher of their ends: a low arc, as in a plaza)
  laminar: { ...JET, jetH: 1.2 },
  bubbler: { ...JET, jetH: 0.8, show: 'pulse' },
  geyser: { ...JET, jetH: 3.5, show: 'breathe' },
  crown: { ...JET, jetH: 3, show: 'breathe' },
  tulip: { ...JET, jetH: 0.45 },
};
type Defaulted = Required<Omit<WaterFeatureRec, 'name' | 'hidden' | 'pts' | 'rot' | 'nodes'>> & WaterFeatureRec;
/** a record with its kind's defaults under what it sets */
export const withDefaults = (r: WaterFeatureRec): Defaulted =>
  ({ ...FEATURE_DEFAULTS.tiered, ...FEATURE_DEFAULTS.pond, ...FEATURE_DEFAULTS.deck, ...FEATURE_DEFAULTS.wall, ...JET, jetH: 1, ...FEATURE_DEFAULTS[r.kind], ...r }) as never;

type RGB = [number, number, number];
type HeightAt = (x: number, y: number) => number;
const TAU = Math.PI * 2;
/** the loop every water feature's program runs over (s) */
const LOOP = 48;
const ring = (n: number, r: number, f: (i: number, a: number, x: number, z: number) => Nozzle): Nozzle[] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return f(i, a, Math.cos(a) * r, Math.sin(a) * r); });
const deg = (a: number) => (a * 180) / Math.PI;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const sq = (t: number, period: number, duty: number) => ((t / period) % 1 < duty ? 1 : 0);
const smooth = (x: number) => x * x * (3 - 2 * x);
const WHITE: RGB = [1, 0.97, 0.92];
function rgb(hex: string | undefined, fall: RGB): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return fall;
  const v = parseInt(m[1], 16), lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return [lin(v >> 16), lin((v >> 8) & 255), lin(v & 255)];
}
/** a channel's speed slowed or quickened by the feature's tempo, scaled by its flow */
const timed = (c: Channel, tempo: number, flow: number, lit: boolean): Channel => ({
  ...c, speed: (t) => Math.max(0, Math.min(1.6, c.speed(t * tempo) * flow)), light: lit ? (c.light ? (t) => c.light!(t * tempo) : () => 1) : () => 0, hue: c.hue ? (t) => c.hue!(t * tempo) : undefined,
});
/** a hashed number in 0..1 */
const h1 = (i: number, j = 0) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const pumps = (r: Defaulted) => ({ flow: clamp(r.flow, 0.2, 1.6), tempo: clamp(r.tempo, 0.2, 4), lit: r.lights !== false });

/** a placed feature's way it faces, in three's rotation.y (map degrees anticlockwise from east) */
const yawOf = (r: WaterFeatureRec) => ((r.rot ?? 0) * Math.PI) / 180;

/** a pool as what is placed in it sees it: its spec (the jets standing in it are added to it), where it stands (three's
 *  x, z) and which way it faces, its water, its coping and its bowls (local m over its ground) */
export interface PoolAt {
  rec: Defaulted;
  spec: FountainSpec;
  ax: number;
  az: number;
  yaw: number;
  c: number;
  s: number;
  rect: boolean;
  R: number;
  hx: number;
  hz: number;
  copingH: number;
  copingW: number;
  waterY: number;
  ground: number;
  bowls: { radius: number; y: number }[];
}

/** a pool (a tiered fountain's or a pond's): its basin from its shape and edge, standing on the highest ground under its
 *  edge with its stone down to the lowest; a tiered one's bowls overflowing in curtains (program channel 0) */
export function poolOf(r: Defaulted, heightAt: HeightAt): PoolAt {
  const rect = r.shape === 'rect';
  const hx = clamp(r.poolW / 2, 0.6, 40), hz = clamp(r.poolD / 2, 0.6, 40), R = clamp(r.radius, 1, 60);
  const k = (rect ? Math.min(hx, hz) : R) / 5.2;
  const copingH = clamp(r.copingH, 0, 1.5), copingW = clamp(r.copingW, 0.08, 1.5);
  const waterY = copingH - clamp(r.waterDrop, 0.02, 1.5), floorY = waterY - clamp(r.depth, 0.08, 4);
  // (the ground under its edge, every way round: it stands on the highest, its stone reaches the lowest)
  const yaw = yawOf(r), c = Math.cos(yaw), sn = Math.sin(yaw);
  let hi = -Infinity, lo = Infinity;
  const probe = (lx: number, lz: number) => { const wx = lx * c + lz * sn, wz = -lx * sn + lz * c, g = heightAt(r.x + wx, r.y - wz); if (g === g) { hi = Math.max(hi, g); lo = Math.min(lo, g); } };
  probe(0, 0);
  if (rect) for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) probe(u * (hx + copingW), v * (hz + copingW));
  else for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; probe(Math.cos(a) * (R + copingW), Math.sin(a) * (R + copingW)); }
  const ground = Number.isFinite(hi) ? hi : heightAt(r.x, r.y), plinth = Number.isFinite(lo) ? Math.max(0, hi - lo) + 0.05 : 0.05;
  const bowls = r.kind === 'tiered'
    ? [{ radius: 2.0 * k, y: waterY + 0.93 * Math.sqrt(k), depth: 0.22 }, { radius: 1.25 * k, y: waterY + 1.83 * Math.sqrt(k), depth: 0.18 }, { radius: 0.7 * k, y: waterY + 2.58 * Math.sqrt(k), depth: 0.14 }]
      .slice(0, clamp(Math.round(r.tiers), 0, 3))
    : [];
  const { flow, tempo, lit } = pumps(r), lamp = rgb(r.lightColour, WHITE);
  const nozzles: Nozzle[] = bowls.map((b): Nozzle => ({ kind: 'curtain', pos: [0, b.y + 0.035, 0], height: 0.5, radius: b.radius + 0.085, channel: 0, light: lamp, lightPower: 0.9 }));
  const basin: FountainSpec['basin'] = {
    shape: rect ? 'rect' : 'round', ...(rect ? { halfX: hx, halfZ: hz } : { radius: R }), rimHeight: copingH, rimWidth: copingW, waterY, floorY,
    plinth, stone: rgb(r.stone, [1, 1, 1]), tiles: rgb(r.tiles, [1, 1, 1]),
    ...(r.kind === 'pond' ? { water: { absorb: [0.5, 0.12, 0.16], scatter: [0.03, 0.08, 0.06] } } : {}),
  };
  const spec: FountainSpec = {
    name: r.name ?? kindLabel(r.kind), at: [r.x, -r.y], yaw, ground, pedestal: 0.42 * Math.sqrt(k), bowls, basin,
    nozzles, program: { length: LOOP, channels: [timed({ speed: () => 1, light: () => 1, lag: 2 }, tempo, flow, lit)] },
  };
  return { rec: r, spec, ax: r.x, az: -r.y, yaw, c, s: sn, rect, R, hx, hz, copingH, copingW, waterY, ground, bowls: bowls.map((b) => ({ radius: b.radius, y: b.y })) };
}

/** what one of a jet's stands on: a pool's water, one of its bowls', its coping, or the ground */
export type Stand = 'pool' | 'bowl' | 'coping' | 'ground';
export interface JetPlace {
  /** its place in its set (0 .. how many - 1) */
  i: number;
  /** where it stands (three's x and z; y its foot in the world) */
  x: number;
  z: number;
  y: number;
  /** the pool it stands in (its index in the pools given; a laminar jet on the ground, the pool it lands in) or -1, and
   *  on what */
  pool: number;
  on: Stand;
  /** its place and the way it leans (deg, a spec's azimuth) in the frame it is drawn in: its pool's, or its own */
  px: number;
  py: number;
  pz: number;
  azi: number;
}

/** where each of a jet's stands: one at its place, or a ring round it, or a row through it across the way it faces;
 *  each in the water of the pool it is over (a bowl's where it is over one: the highest), on the coping where it is on
 *  a pool's edge, or on the ground */
export function jetPlaces(rec: WaterFeatureRec, pools: readonly PoolAt[], heightAt: HeightAt): JetPlace[] {
  const r = withDefaults(rec), yaw = yawOf(r), c = Math.cos(yaw), s = Math.sin(yaw);
  const n = r.layout === 'one' ? 1 : clamp(Math.round(r.count), 1, 64), span = clamp(r.span, 0, 60);
  const ax = r.x, az = -r.y, g0 = heightAt(r.x, r.y);
  const ringed = r.layout === 'ring';
  const aim = ringed ? (r.aim === 'in' || r.aim === 'out' || r.aim === 'round' ? r.aim : 'in') : r.aim === 'back' ? 'back' : 'front';
  const out: JetPlace[] = [];
  for (let i = 0; i < n; i++) {
    // its place in the jet's own frame (x to its right, z the way it faces) and the way round the ring it is
    let lx = 0, lz = 0, way = 0;
    if (ringed) { way = (i / n) * TAU; lx = Math.cos(way) * span; lz = Math.sin(way) * span; }
    else if (r.layout === 'row' && n > 1) lx = span * (i / (n - 1) - 0.5);
    const azi = (aim === 'in' ? deg(way) + 180 : aim === 'out' ? deg(way) : aim === 'round' ? deg(way) + 90 : aim === 'front' ? 90 : 270) + (ringed ? clamp(r.turn, -360, 360) : 0);
    const x = ax + lx * c + lz * s, z = az - lx * s + lz * c, st = standAt(x, z, pools, heightAt);
    const place: Omit<JetPlace, 'i' | 'x' | 'z' | 'y'> = st.pool >= 0
      ? { pool: st.pool, on: st.on, px: st.px, py: st.y - pools[st.pool].ground + (st.on === 'pool' || st.on === 'bowl' ? 0.04 : 0.02), pz: st.pz, azi: azi - deg(yaw) + deg(pools[st.pool].yaw) }
      : { pool: -1, on: 'ground', px: lx, py: st.y - g0 + 0.02, pz: lz, azi };
    out.push({ i, x, z, y: (place.pool >= 0 ? pools[place.pool].ground : g0) + place.py, ...place });
  }
  return out;
}

/** what is under (three's x, z): a pool's water (a bowl's where it is over one: the highest), a pool's coping, or the
 *  ground; the pool (index, or -1), the point in its frame, and the height of what is there (world m) */
export function standAt(x: number, z: number, pools: readonly PoolAt[], heightAt: HeightAt): { pool: number; on: Stand; px: number; pz: number; y: number } {
  for (let p = 0; p < pools.length; p++) {
    const P = pools[p], ex = x - P.ax, ez = z - P.az, px = ex * P.c - ez * P.s, pz = ex * P.s + ez * P.c, rr = Math.hypot(px, pz);
    const wet = P.rect ? Math.abs(px) < P.hx - 0.05 && Math.abs(pz) < P.hz - 0.05 : rr < P.R - 0.05;
    const edge = !wet && (P.rect ? Math.abs(px) < P.hx + P.copingW && Math.abs(pz) < P.hz + P.copingW : rr < P.R + P.copingW);
    if (!wet && !edge) continue;
    if (!wet) return { pool: p, on: 'coping', px, pz, y: P.ground + P.copingH };
    for (let b = P.bowls.length - 1; b >= 0; b--) if (rr < P.bowls[b].radius - 0.05) return { pool: p, on: 'bowl', px, pz, y: P.ground + P.bowls[b].y };
    return { pool: p, on: 'pool', px, pz, y: P.ground + P.waterY };
  }
  return { pool: -1, on: 'ground', px: 0, pz: 0, y: heightAt(x, -z) };
}

// ------------------------------------------------------------------ a laminar jet's arcs
// Each arc is aimed the way the fountain system flies a laminar stream (src/render/fountain/vendor/fountain/system.ts:
// gravity and the column's air drag, 0.035 a second for a glass rod): its upward speed is what reaches its apex, its
// lean the one that brings it down onto its landing node at the height of what is there.
const G = 9.81, K_LAMINAR = 0.035;
const apexTime = (vy: number, k: number) => Math.log(1 + (k * Math.max(vy, 0)) / G) / k;
const apexHeight = (vy: number, k: number) => (vy - G * apexTime(vy, k)) / k;
/** the upward speed that reaches height h (the system's own search, so the two agree) */
function speedFor(h: number, k: number): number {
  let lo = 0, hi = 200;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (apexHeight(m, k) < h) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** the steepest a laminar nozzle is turned from upright (deg): flatter, the system's speed would no longer follow */
const MAX_LEAN = 81;

export interface LaminarArc {
  /** which of the jet's set (a ring's or a row's) and which arc (it springs from node i and lands on node i + 1) */
  m: number;
  i: number;
  /** where it springs and where it lands (three's x, y, z; y the nozzle's tip, the surface it lands on) */
  from: [number, number, number];
  to: [number, number, number];
  /** what each end is on and the pool it is in (-1: none) */
  fromOn: Stand;
  fromPool: number;
  toOn: Stand;
  toPool: number;
  /** its apex over the nozzle (m), its launch: upward speed, speed across (m/s), lean from upright (deg), the way it
   *  goes (rad, three's: atan2(dz, dx)) and how long it flies (s) */
  up: number;
  vz: number;
  vh: number;
  lean: number;
  way: number;
  flight: number;
  /** too long for its height: at the steepest lean it still comes down short */
  short: boolean;
}

/** a direction as a compass bearing (deg: 0 north, 90 east, clockwise) from a map direction (dx east, dy north); a
 *  bearing as a map direction; a placed one's bearing (the way it faces) from its turn (`rot`), and its turn from one */
export const bearingOf = (dx: number, dy: number): number => (((deg(Math.atan2(dx, dy)) % 360) + 360) % 360);
export const bearingDir = (b: number): [number, number] => [Math.sin((b * Math.PI) / 180), Math.cos((b * Math.PI) / 180)];
export const bearingOfRot = (rot: number): number => ((((180 - rot) % 360) + 360) % 360);
export const rotOfBearing = (b: number): number => +((((180 - b + 180) % 360) + 360) % 360 - 180).toFixed(1);

/** where a laminar jet's path is (map points): its own, or (one placed before it was a path) its place and where it
 *  landed then */
export function laminarPts(r: WaterFeatureRec): [number, number][] {
  if (r.pts && r.pts.length >= 2) return r.pts;
  // (it faced its local +z: three's (sin yaw, cos yaw), the map's (sin yaw, -cos yaw))
  const d = laminarReach(r.jetH ?? 1.3, r.lean ?? 40) || 3, w = yawOf(r);
  return [[r.x, r.y], [+(r.x + Math.sin(w) * d).toFixed(2), +(r.y - Math.cos(w) * d).toFixed(2)]];
}

/** a laminar jet's set, each a path (map points): one (its path); a row of copies across the way its first arc points,
 *  `span` long, its path in the middle; or a ring of copies round its first node, `span` its radius, each turned to
 *  point as its Leaning says (to the middle, away, round the ring) and then by `turn` (deg, clockwise) */
export function laminarMembers(rec: WaterFeatureRec): [number, number][][] {
  const r = withDefaults(rec), q = laminarPts(r);
  if (r.layout !== 'ring' && r.layout !== 'row') return [q];
  const n = clamp(Math.round(r.count), 1, 64), span = clamp(r.span, 0, 60);
  const [ax, ay] = q[0], th = Math.atan2(q[1][1] - ay, q[1][0] - ax);
  if (r.layout === 'row') {
    const px = -Math.sin(th), py = Math.cos(th);
    return Array.from({ length: n }, (_, k) => { const o = n > 1 ? span * (k / (n - 1) - 0.5) : 0; return q.map(([x, y]): [number, number] => [x + px * o, y + py * o]); });
  }
  // (map angles, anticlockwise: to the middle is its place's angle round the ring + 180, round the ring - 90; the
  // first of them points the way the path does, from behind its first node)
  const off = r.aim === 'out' ? 0 : r.aim === 'round' ? -Math.PI / 2 : Math.PI, turn = (clamp(r.turn, -360, 360) * Math.PI) / 180;
  return Array.from({ length: n }, (_, k) => {
    const at = th - off + (k / n) * TAU, R = at + off - turn - th, c = Math.cos(R), sn = Math.sin(R);
    const sx = ax + Math.cos(at) * span, sy = ay + Math.sin(at) * span;
    return q.map(([x, y]): [number, number] => { const ex = x - ax, ey = y - ay; return [sx + ex * c - ey * sn, sy + ex * sn + ey * c]; });
  });
}

/** a nozzle's tip over what it stands on (m, world) */
export const tipOf = (st: { on: Stand; y: number }): number => st.y + (st.on === 'pool' || st.on === 'bowl' ? 0.04 : 0.02);
/** the time an arc launched upward at vz comes down to `drop` under (over) its nozzle, after its apex (s) */
function fallTime(vz: number, drop: number): number {
  const yAt = (t: number) => -(G / K_LAMINAR) * t + (vz + G / K_LAMINAR) * ((1 - Math.exp(-K_LAMINAR * t)) / K_LAMINAR);
  let lo = apexTime(vz, K_LAMINAR), hi = lo + 30;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (yAt(m) > drop) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** how far across an arc lands (m) from a nozzle whose tip is at `tip`, leaning `lean` (deg), rising `H` over the
 *  higher of its two ends, coming down at height `land` */
export function reachOf(tip: number, land: number, H: number, lean: number): number {
  const up = Math.max(tip, land) + clamp(H, 0.1, 25) - tip, vz = speedFor(up, K_LAMINAR), t = fallTime(vz, land - tip);
  return vz * Math.tan((clamp(lean, 0, MAX_LEAN) * Math.PI) / 180) * ((1 - Math.exp(-K_LAMINAR * t)) / K_LAMINAR);
}

/** one path's arcs, node to node, each aimed at its landing node */
export function pathArcs(rec: WaterFeatureRec, q: readonly [number, number][], pools: readonly PoolAt[], heightAt: HeightAt, m = 0): LaminarArc[] {
  const r = withDefaults(rec), out: LaminarArc[] = [];
  for (let i = 0; i + 1 < q.length; i++) {
    const [x0, y0] = q[i], [x1, y1] = q[i + 1], z0 = -y0, z1 = -y1;
    const a = standAt(x0, z0, pools, heightAt), b = standAt(x1, z1, pools, heightAt);
    const tip = tipOf(a), land = b.y;
    const H = clamp(rec.nodes?.[i]?.h ?? r.jetH, 0.1, 25), up = Math.max(tip, land) + H - tip;
    const vz = speedFor(up, K_LAMINAR), D = Math.hypot(x1 - x0, z1 - z0);
    const flight = fallTime(vz, land - tip), e = (1 - Math.exp(-K_LAMINAR * flight)) / K_LAMINAR;
    let vh = D / e, lean = deg(Math.atan2(vh, vz)), short = false;
    if (lean > MAX_LEAN) { lean = MAX_LEAN; vh = vz * Math.tan((MAX_LEAN * Math.PI) / 180); short = true; }
    out.push({
      m, i, from: [x0, tip, z0], to: [x1, land, z1], fromOn: a.on, fromPool: a.pool, toOn: b.on, toPool: b.pool,
      up, vz, vh, lean, way: Math.atan2(z1 - z0, x1 - x0), flight, short,
    });
  }
  return out;
}

/** a laminar jet's arcs: every one of its set's (one, a ring's, a row's), each aimed at its landing node */
export function laminarArcs(rec: WaterFeatureRec, pools: readonly PoolAt[], heightAt: HeightAt): LaminarArc[] {
  return laminarMembers(rec).flatMap((q, m) => pathArcs(rec, q, pools, heightAt, m));
}

/** a point along an arc `t` seconds after it left the nozzle (three's x, y, z into out) */
export function arcAt(a: LaminarArc, t: number, out: [number, number, number]): [number, number, number] {
  const e = (1 - Math.exp(-K_LAMINAR * t)) / K_LAMINAR, d = a.vh * e;
  out[0] = a.from[0] + Math.cos(a.way) * d;
  out[1] = a.from[1] - (G / K_LAMINAR) * t + (a.vz + G / K_LAMINAR) * e;
  out[2] = a.from[2] + Math.sin(a.way) * d;
  return out;
}

/** one of a jet's nozzles (a crown's nine) where it stands */
function jetNozzles(r: Defaulted, pl: JetPlace, n: number, ch: number, light: RGB | undefined, out: Nozzle[]): void {
  const H = clamp(r.jetH, 0.05, 30), tilt = clamp(r.lean, 0, 80), at: [number, number, number] = [pl.px, pl.py, pl.pz], azimuth = pl.azi;
  const phase = r.show === 'wave' || r.show === 'chase' ? (pl.i / n) * 6 : 0;
  switch (r.kind) {
    case 'geyser': out.push({ kind: 'foam', pos: at, tilt, azimuth, height: H, radius: 0.03 + 0.006 * H, channel: ch, phase, aeration: 0.85, spread: 0.14, light, lightPower: 1.8, mistScale: 1 + H / 10 }); break;
    case 'bubbler': out.push({ kind: 'foam', pos: at, tilt, azimuth, height: H, radius: 0.035, channel: ch, phase, aeration: 0.9, spread: 0.18, light, lightPower: 1.2 }); break;
    case 'tulip': out.push({ kind: 'bell', pos: [pl.px, pl.py + 0.2, pl.pz], height: Math.min(0.45, 0.05 + 0.35 * H), radius: clamp(H, 0.1, 2), sheetAngle: 55, channel: ch, phase, light, lightPower: 1.2 }); break;
    case 'crown':
      // a geyser in a ring of eight fine jets leaning out
      out.push({ kind: 'foam', pos: at, height: H, radius: 0.03, channel: ch, phase, aeration: 0.8, spread: 0.12, light, lightPower: 1.6 });
      out.push(...ring(8, 0.18, (m, a, cx, cz): Nozzle => ({ kind: 'spray', pos: [pl.px + cx, pl.py, pl.pz + cz], tilt: 24, azimuth: deg(a), height: H * 0.55, radius: 0.012, channel: ch, phase: phase + m * 0.05, light, lightPower: 0.7 })));
      break;
  }
}

/** a set of jets' pump and light over the 48 s loop */
function showChannel(show: JetShow): Channel {
  switch (show) {
    case 'breathe': return { speed: (t) => 0.62 + 0.38 * smooth(Math.min(1, Math.abs(((t / 24) % 1) * 2 - 1) * 1.6)), light: () => 1, lag: 1.4 };
    case 'pulse': return { speed: (t) => 0.35 + 0.65 * sq(t, 4, 0.5), light: (t) => 0.4 + 0.6 * sq(t, 4, 0.5), lag: 0.35 };
    case 'wave': return { speed: (t) => (t % 24 > 18 ? 1 : 0.72 + 0.28 * Math.sin((t / 6) * TAU)), light: () => 1, lag: 0.5 };
    case 'chase': return { speed: (t) => 0.15 + 0.85 * sq(t, 6, 0.3), light: (t) => 0.3 + 0.7 * sq(t, 6, 0.3), lag: 0.3 };
    default: return { speed: () => 1, light: () => 1, lag: 1 };
  }
}

/** every water feature as the fountain system draws them, standing on the ground `heightAt` gives (map x, y): each
 *  pool, the jets standing in it drawn as part of it (each jet its own program channel in it), a jet on the ground on
 *  its own, a deck, a wall (one a straight run). Hidden ones left out */
export function sceneSpecs(list: readonly WaterFeatureRec[], heightAt: HeightAt): FountainSpec[] {
  const shown = list.filter((r) => !r.hidden).map(withDefaults);
  const pools = shown.filter((r) => isPoolKind(r.kind)).map((r) => poolOf(r, heightAt));
  const out: FountainSpec[] = pools.map((p) => p.spec);
  for (const r of shown) {
    if (r.kind === 'deck' || r.kind === 'wall') { out.push(...featureSpecs(r, heightAt)); continue; }
    if (r.kind === 'laminar') { laminarSpecs(r, pools, heightAt, out); continue; }
    if (!isJetKind(r.kind)) continue;
    const places = jetPlaces(r, pools, heightAt), { flow, tempo, lit } = pumps(r), light = lit ? rgb(r.lightColour, WHITE) : undefined;
    const chOf = new Map<number, number>();
    let own: FountainSpec | null = null;
    for (const pl of places) {
      // (what stands on the ground is drawn on its own: no basin, its frame the jet's; it reaches as far as it throws)
      const spec = pl.pool >= 0 ? pools[pl.pool].spec : (own ??= {
        name: r.name ?? kindLabel(r.kind), at: [r.x, -r.y], yaw: yawOf(r), ground: heightAt(r.x, r.y), bowls: [],
        basin: { shape: 'round', radius: clamp(r.span, 0, 60) + 0.3, rimHeight: 0, rimWidth: 0, waterY: 0, floorY: -0.05, style: 'none' },
        nozzles: [], program: { length: LOOP, channels: [] },
      });
      let ch = chOf.get(pl.pool);
      if (ch === undefined) { ch = spec.program.channels.length; spec.program.channels.push(timed(showChannel(r.show), tempo, flow, lit)); chOf.set(pl.pool, ch); }
      jetNozzles(r, pl, places.length, ch, light, spec.nozzles);
    }
    if (own) out.push(own);
  }
  return out;
}

/** a laminar jet's arcs as nozzles: each drawn with the pool it lands in (its splash and ripples on that pool's water),
 *  or where it lands on the ground or a coping, in a spec of the jet's own with no basin whose ground is that level
 *  (arcs landing within 8 cm of one level share one). One program channel for the jet in each spec it is in */
function laminarSpecs(r: Defaulted, pools: readonly PoolAt[], heightAt: HeightAt, out: FountainSpec[]): void {
  const arcs = laminarArcs(r, pools, heightAt);
  if (!arcs.length) return;
  const { flow, tempo, lit } = pumps(r), light = lit ? rgb(r.lightColour, WHITE) : undefined;
  // (the system lands a stream once it is under the spec's ground outside its basin, from 0.05 s on: an arc is drawn in
  // a spec only if it is over that ground by then; a pool's ground is the highest under its edge, so a jet on lower
  // ground beside it is not)
  const clears = (a: LaminarArc, ground: number) => a.from[1] + a.vz * 0.06 - 0.5 * G * 0.06 * 0.06 > ground + 0.02;
  const own: { ground: number; arcs: LaminarArc[] }[] = [], inPool = new Map<number, LaminarArc[]>(), lone: LaminarArc[] = [];
  for (const a of arcs) {
    if (a.toPool >= 0 && (a.toOn === 'pool' || a.toOn === 'bowl') && clears(a, pools[a.toPool].ground)) { const l = inPool.get(a.toPool); if (l) l.push(a); else inPool.set(a.toPool, [a]); continue; }
    const g = own.find((o) => Math.abs(o.ground - a.to[1]) < 0.08 && clears(a, o.ground));
    if (g) g.arcs.push(a); else if (clears(a, a.to[1])) own.push({ ground: a.to[1], arcs: [a] }); else lone.push(a);
  }
  // (a wave or a chase runs through its set, then along each one's arcs)
  const n = arcs.length, per = Math.max(1, arcs.filter((a) => a.m === 0).length);
  const phaseOf = (a: LaminarArc) => (r.show === 'wave' || r.show === 'chase' ? ((a.m * per + a.i) / n) * 6 : 0);
  const nozzle = (a: LaminarArc, spec: FountainSpec, c: number, s: number, ch: number): Nozzle => {
    const [ax, az] = spec.at, ex = a.from[0] - ax, ez = a.from[2] - az;
    return {
      kind: 'laminar', pos: [ex * c - ez * s, a.from[1] - (spec.ground ?? 0), ex * s + ez * c], tilt: a.lean, azimuth: deg(a.way + (spec.yaw ?? 0)),
      height: a.up, radius: 0.012, channel: ch, phase: phaseOf(a), light, lightPower: 0.8,
    };
  };
  // (its pumps at 1 land each arc on its node; less falls short, more overshoots)
  const channel = (spec: FountainSpec) => { spec.program.channels.push(timed(showChannel(r.show), tempo, flow, lit)); return spec.program.channels.length - 1; };
  for (const [p, list] of inPool) {
    const P = pools[p], ch = channel(P.spec);
    for (const a of list) P.spec.nozzles.push(nozzle(a, P.spec, P.c, P.s, ch));
  }
  for (const o of own) {
    // (its middle among the ends of its arcs; wide enough to hold them)
    let cx = 0, cz = 0, R = 0.3;
    for (const a of o.arcs) { cx += (a.from[0] + a.to[0]) / (2 * o.arcs.length); cz += (a.from[2] + a.to[2]) / (2 * o.arcs.length); }
    for (const a of o.arcs) R = Math.max(R, Math.hypot(a.from[0] - cx, a.from[2] - cz) + 0.5, Math.hypot(a.to[0] - cx, a.to[2] - cz) + 0.5);
    const spec: FountainSpec = {
      name: r.name ?? kindLabel(r.kind), at: [cx, cz], yaw: 0, ground: o.ground, bowls: [],
      basin: { shape: 'round', radius: R, rimHeight: 0, rimWidth: 0, waterY: 0, floorY: -0.05, style: 'none' },
      nozzles: [], program: { length: LOOP, channels: [] },
    };
    const ch = channel(spec);
    for (const a of o.arcs) spec.nozzles.push(nozzle(a, spec, 1, 0, ch));
    out.push(spec);
  }
  // an arc up onto higher ground, or into a pool from lower ground: a spec of its own whose ground is under its nozzle
  // and whose basin (no water, no stone) is a disc round its landing at that height, so it comes down there
  for (const a of lone) {
    const D = Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2]), gy = a.from[1] - 0.03, wy = a.to[1] - gy;
    const spec: FountainSpec = {
      name: r.name ?? kindLabel(r.kind), at: [a.to[0], a.to[2]], yaw: 0, ground: gy, bowls: [],
      basin: { shape: 'round', radius: clamp(0.25 * D, 0.15, 1), rimHeight: 0, rimWidth: 0, waterY: wy, floorY: wy - 0.05, style: 'none' },
      nozzles: [], program: { length: LOOP, channels: [] },
    };
    spec.nozzles.push(nozzle(a, spec, 1, 0, channel(spec)));
    out.push(spec);
  }
}

/** a deck's spec, or a wall's (one a straight run of its path) */
function featureSpecs(r: Defaulted, heightAt: HeightAt): FountainSpec[] {
  const { flow, tempo, lit } = pumps(r), lamp = rgb(r.lightColour, WHITE);
  const at = (x: number, y: number): [number, number] => [x, -y];
  if (r.kind === 'deck') {
    const W = Math.max(1, Math.min(40, r.w)), D = Math.max(1, Math.min(40, r.d)), C = Math.max(1, Math.min(10, Math.round(r.cols))), Rw = Math.max(1, Math.min(8, Math.round(r.rows)));
    const H = Math.max(0.3, Math.min(6, r.height)), waterY = 0.03;
    const nozzles: Nozzle[] = [];
    const sx = W / C, sz = D / Rw, L = 24;
    for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) {
      const x = -W / 2 + sx * (i + 0.5), z = -D / 2 + sz * (j + 0.5), k = j * C + i;
      const phase = r.pattern === 'chase' ? (k / (C * Rw)) * 6 : r.pattern === 'wave' ? (i / C) * 3 + (j / Rw) * 1.2 : r.pattern === 'random' ? h1(k, 3) * L : 0;
      nozzles.push({ kind: 'foam', pos: [x, waterY + 0.01, z], height: H * (0.85 + 0.15 * h1(k)), radius: 0.03, channel: 0, phase, aeration: 0.7, spread: 0.1, light: lamp, lightPower: 1.2 });
    }
    const speed = r.pattern === 'chase' ? (t: number) => 0.2 + 0.8 * sq(t, 6, 0.25) : r.pattern === 'wave' ? (t: number) => 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t / 3) * TAU))
      : r.pattern === 'random' ? (t: number) => 0.25 + 0.75 * sq(t, 5, 0.45) : (t: number) => (t % 12 < 9 ? 1 : 0.2);
    return [{
      name: r.name ?? 'Dry deck', at: at(r.x, r.y), yaw: yawOf(r), ground: heightAt(r.x, r.y), bowls: [],
      // (a pad a few centimetres proud of the ground, the water a film over it)
      basin: { shape: 'rect', halfX: W / 2, halfZ: D / 2, rimHeight: 0.045, rimWidth: 0.3, waterY, floorY: 0.02 },
      nozzles, program: { length: L, channels: [timed({ speed, light: () => 1, lag: 0.3 }, tempo, flow, lit)] },
    }];
  }
  // ---- a wall: each straight run of its path is one, its front (the trough) to the right of the way it was drawn
  const pts = r.pts && r.pts.length >= 2 ? r.pts : [[r.x, r.y], [r.x + 6, r.y]] as [number, number][];
  const out: FountainSpec[] = [];
  const Hw = Math.max(1, Math.min(12, r.wallH)), hz = Math.max(0.4, Math.min(4, r.trough)) / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.8) continue;
    // (three's frame: z = -y; local x along the run, local +z its front)
    const dx = x1 - x0, dz = -(y1 - y0), yaw = Math.atan2(-dz, dx);
    // the wall's foot is the path: the trough lies in front of it
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const cx = (x0 + x1) / 2 + fx * hz, cz = -(y0 + y1) / 2 + fz * hz;
    const hx = len / 2 - 0.05, top = Hw - 0.15, lipY = Hw * 0.73;
    const style = r.style;
    const films: [number, number][] = style === 'film' ? [[-hx + 0.25, hx - 0.25]] : style === 'both' ? [[-hx + 0.25, -hx * 0.37], [hx * 0.37, hx - 0.25]] : [];
    const sheetHalf = style === 'sheet' ? hx - 0.3 : style === 'both' ? hx * 0.37 - 0.15 : 0;
    const nozzles: Nozzle[] = [];
    if (sheetHalf > 0.1) nozzles.push({ kind: 'weir', pos: [0, lipY, -hz + 0.2], azimuth: 90, height: 0.6, radius: sheetHalf, channel: 0, light: lamp, lightPower: 1.6, splash: 0.75 });
    if (style === 'rain') {
      const n = Math.max(4, Math.min(80, Math.round(len / 0.12)));
      for (let k = 0; k < n; k++) nozzles.push({ kind: 'laminar', pos: [-hx + 0.2 + ((hx * 2 - 0.4) * (k + 0.5)) / n, top - 0.05, -hz + 0.35], tilt: 178, azimuth: 90, height: 0.004, radius: 0.006, channel: 0, phase: h1(k, i) * 0.6, light: lamp, lightPower: 0.6, splash: 0.6 });
    }
    out.push({
      name: r.name ?? 'Water wall', at: [cx, cz], yaw, ground: heightAt(cx, -cz), bowls: [],
      basin: { shape: 'rect', halfX: hx, halfZ: hz, rimHeight: 0.5, rimWidth: 0.35, waterY: 0.35, floorY: -0.05, wallBack: true },
      walls: [{
        x: 0, z: -hz, width: hx * 2 + 0.7, height: Hw, thickness: 0.5, films, filmTop: top, filmChannel: 1,
        ...(sheetHalf > 0.1 ? { lip: { x0: -sheetHalf - 0.02, x1: sheetHalf + 0.02, y: lipY, out: 0.2 } } : {}),
      }],
      nozzles,
      program: {
        length: 30, channels: [
          { speed: (t: number) => (t > 20 && t < 25 ? 0.42 : 1), light: () => 1, lag: 1.2 },
          { speed: () => 1, light: () => 1, lag: 2 },
        ].map((c) => timed(c, tempo, flow, lit)),
      },
    });
  }
  return out;
}

/** a feature's footprint's half extents and centre (map coordinates), for picking and framing */
export function footprint(rec: WaterFeatureRec): { cx: number; cy: number; r: number; top: number } {
  const r = withDefaults(rec);
  if (r.kind === 'wall') {
    const pts = r.pts && r.pts.length ? r.pts : [[r.x, r.y]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2 + r.trough + 0.5, top: r.wallH };
  }
  if (r.kind === 'deck') return { cx: r.x, cy: r.y, r: Math.hypot(r.w, r.d) / 2 + 0.3, top: r.height };
  if (r.kind === 'laminar') {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, top = r.jetH;
    for (const [x, y] of laminarMembers(r).flat()) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (const n of r.nodes ?? []) if (n?.h !== undefined) top = Math.max(top, n.h);
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2 + 0.6, top: top + 0.5 };
  }
  if (isJetKind(r.kind)) {
    const span = r.layout === 'ring' ? r.span : r.layout === 'row' ? r.span / 2 : 0;
    const reach = r.kind === 'tulip' ? r.jetH : 0;
    return { cx: r.x, cy: r.y, r: span + Math.max(0.6, reach), top: r.kind === 'tulip' ? 0.6 : r.jetH };
  }
  const size = r.shape === 'rect' ? Math.hypot(r.poolW, r.poolD) / 2 : r.radius, k = (r.shape === 'rect' ? Math.min(r.poolW, r.poolD) / 2 : r.radius) / 5.2;
  return { cx: r.x, cy: r.y, r: size + r.copingW + 0.1, top: Math.max(r.copingH + 0.5, r.kind === 'tiered' ? 3.2 * Math.sqrt(k) * Math.min(1, r.tiers) : 0) };
}

/** a pool saved with its jets in it (13 Nov 2026, before jets were kinds of their own): the pool without them, and
 *  each set a jet of its own where it stood (a spray set as laminar jets) */
interface OldJets { kind: string; layout: JetLayout; n: number; x: number; z: number; r: number; turn: number; h: number; tilt: number; aim: JetAim; show: JetShow; lit?: boolean }
export function splitOldJets(rec: WaterFeatureRec): WaterFeatureRec[] {
  const old = (rec as { jets?: OldJets[] }).jets;
  if (!old) return rec.kind === 'laminar' && !(rec.pts && rec.pts.length >= 2) ? oldLaminarPaths(rec) : [rec];
  const pool = { ...rec } as WaterFeatureRec & { jets?: OldJets[] };
  delete pool.jets;
  const yaw = yawOf(rec), c = Math.cos(yaw), s = Math.sin(yaw);
  return [pool, ...old.map((j, k): WaterFeatureRec => {
    const x = rec.x + j.x * c + j.z * s, z = -rec.y - j.x * s + j.z * c, rot = +deg(yaw - (j.turn * Math.PI) / 180).toFixed(1);
    return {
      id: `${rec.id}j${k}`, kind: isJetKind(j.kind) ? j.kind : 'laminar', x: +x.toFixed(2), y: +(-z).toFixed(2), ...(rot ? { rot } : {}),
      layout: j.layout, count: j.n, span: j.r, jetH: j.h, lean: j.tilt, aim: j.aim, show: j.show, lights: j.lit !== false,
    };
  }).flatMap((j) => (j.kind === 'laminar' ? oldLaminarPaths(j) : [j]))];
}

/** a laminar jet placed with a click (13 Nov 2026, before it was a path): its path from where it stood to where it
 *  landed (the way it faced, or away), its set (a ring, a row) and the rest kept */
function oldLaminarPaths(rec: WaterFeatureRec): WaterFeatureRec[] {
  const r = withDefaults(rec), w = yawOf(r) + (r.layout !== 'ring' && r.aim === 'back' ? Math.PI : 0), d = laminarReach(r.jetH, r.lean) || 3;
  const pts: [number, number][] = [[r.x, r.y], [+(r.x + Math.sin(w) * d).toFixed(2), +(r.y - Math.cos(w) * d).toFixed(2)]];
  const out: WaterFeatureRec = { ...rec, pts, aim: r.layout === 'ring' ? r.aim : 'front' };
  delete out.rot;
  delete out.lean;
  return [out];
}
