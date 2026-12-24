// The sea and its bed as things that are drawn, changed and deleted (docs/research/sea-shore/06-editable.md; Kobina, 22 Dec
// 2026: "this is a game engine where things are supposed to be creatable/editable/deletable"): surf, sandbars, beach beds,
// rock shelves, rip currents, boat runs, harbour water and water looks, and the wave styles a surf may take. One table says
// what each has; the world file's records, the editor's rows and Properties (src/editor/modules/seaObjects.tsx) and what the
// kernels are handed (`beachOf`, `boatRunRow`) all come from it. Nothing here runs in a frame: the rows are packed once when one
// of them changes.
// (TypeScript: records, and one pass over them to pack; every sum over them is Rust: wasm/accra-sea bed.rs, run.rs.)
import { BED, type Beach, type ShorePt } from '../render/water/beach';
import { SWELL, type SwellRec } from '../render/water/swell';

export type SeaPt = [number, number];
export type SeaObjKind = 'surf' | 'seabar' | 'seabed' | 'rockshelf' | 'rip' | 'boatrun' | 'harbour' | 'waterlook';

/** a number of a thing's: its name, what it is when drawn new, the least and most it may be, the slider's step. Shown times
 *  `by` with `suffix` after it. `of`: a choice of these, the number says which (0: the first). `when`: shown only then, for a
 *  number that does nothing otherwise; it is kept all the same */
export interface SeaField { k: string; label: string; def: number; lo: number; hi: number; step: number; by?: number; suffix?: string; hint: string; sec: string; of?: readonly string[]; when?(r: SeaObj): boolean }

export interface SeaObj {
  id: string;
  name: string;
  pts: SeaPt[];
  /** where a line is broken (src/gen/clip.ts Gaps) */
  gaps?: number[];
  /** a number at each node (SeaKindDef.node) */
  by?: number[];
  hidden?: boolean;
  set: Record<string, number>;
  /** surf: the wave style it takes its numbers from; none: its own */
  style?: string;
  /** a water look's colour */
  colour?: string;
}
export interface WaveStyle { id: string; name: string; set: Record<string, number> }

export interface SeaKindDef {
  kind: SeaObjKind;
  /** the world file's list of them */
  key: 'surf' | 'seabars' | 'seabeds' | 'rockShelves' | 'rips' | 'boatRuns' | 'harbourWater' | 'waterLooks';
  noun: readonly [string, string];
  title: string;
  /** an outline, or a line */
  closed: boolean;
  /** the Sea's part its rows stand under */
  part: 'sea:surface' | 'sea:bed';
  tool: string;
  fields: readonly SeaField[];
  node?: SeaField;
  /** what it is, on its pane; what deleting it leaves */
  what: string;
  gone: string;
  draw: string;
}

const pc = { by: 100, suffix: '%' } as const;
const f = (sec: string, k: string, label: string, def: number, [lo, hi, step]: readonly [number, number, number], hint: string, more: Partial<SeaField> = {}): SeaField => ({ sec, k, label, def, lo, hi, step, hint, suffix: ' m', ...more });

/** what a surf and a wave style have */
export const SURF_FIELDS: readonly SeaField[] = [
  f('Waves', 'height', 'Height', SWELL.height, [0, 2, 0.05], 'Of a wave out at sea, between the sets. It stands up higher as it breaks'),
  f('Waves', 'sets', 'Height in the sets', SWELL.sets, [0, 2.2, 0.05], 'Of the highest wave of a set, out at sea'),
  f('Waves', 'period', 'Time between waves', SWELL.period, [5, 20, 0.5], 'Longer: wide, slow, stronger waves. Shorter: wind waves close together', { suffix: ' s' }),
  f('Waves', 'every', 'Waves from set to set', SWELL.every, [6, 40, 1], 'Counted from the middle of one set to the middle of the next', { suffix: '' }),
  f('Waves', 'long', 'Waves in a set', SWELL.long, [1, 15, 1], 'How many waves in a row are higher', { suffix: '' }),
  f('Waves', 'angle', 'Comes in at', SWELL.angle, [-35, 35, 1], '0° square to the shore; more than 0: from the left, looking out to sea', { suffix: '°' }),
  f('Breaking', 'breaks', 'How it breaks', SWELL.breaks, [-1, 1, 0.05], 'Less than 0: spills down its front. More: its lip is thrown over and crashes. 0: as the bed under it makes it', pc),
  f('Breaking', 'foam', 'Foam left', SWELL.foam, [0, 2, 0.05], 'What a broken wave leaves behind on the water', pc),
  f('Breaking', 'run', 'How far the wash runs', SWELL.run, [0, 2, 0.05], 'Up the sand, against what the waves themselves send', pc),
];

export const SEA_KINDS: readonly SeaKindDef[] = [
  { kind: 'surf', key: 'surf', noun: ['surf', 'surfs'], title: 'Surf', closed: false, part: 'sea:surface', tool: 'surf.draw', fields: SURF_FIELDS,
    node: f('Waves', 'by', 'Height here', 1, [0, 1.5, 0.05], 'At the picked nodes, of the height it has', pc),
    what: 'The waves that come in along this stretch of shore, in place of the coast\'s own.', gone: 'the coast\'s own waves come in there again', draw: 'click along the shore' },
  { kind: 'rip', key: 'rips', noun: ['rip current', 'rip currents'], title: 'Rip current', closed: false, part: 'sea:surface', tool: 'rip.draw', fields: [
    f('Rip current', 'width', 'Width', 16, [4, 60, 1], 'Of the lane the water runs back out to sea in'),
    f('Rip current', 'strong', 'Strength', 1, [0, 1, 0.05], 'How dark, smooth and clear of foam its lane is', pc)],
    what: 'Water running back out to sea through a gap in the bar: a dark, smooth lane with little foam.', gone: 'the bar and the waves close over it', draw: 'click from the shore out to sea' },
  { kind: 'boatrun', key: 'boatRuns', noun: ['boat run', 'boat runs'], title: 'Boat run', closed: false, part: 'sea:surface', tool: 'boatrun.draw', fields: [
    f('Boat run', 'craft', 'Kind of boat', 0, [0, 1, 1], 'What goes along it. All else stays as it is set', { suffix: '', of: ['Canoe with an outboard', 'Jet ski'] }),
    f('Boat run', 'speed', 'Speed', 6, [1, 16, 0.25], 'On a straight: they slow down for a bend and gather way after it. A canoe does 43 km/h at most, a jet ski all of it', { by: 3.6, suffix: ' km/h' }),
    f('Boat run', 'boats', 'Boats', 1, [1, 12, 1], 'How many, spread evenly along the way they go', { suffix: '' }),
    f('Boat run', 'wake', 'Wake', 1, [0, 3, 0.05], 'The waves and the foam they leave behind them. 0%: none', pc),
    f('Boat run', 'room', 'Room to turn', 14, [3, 80, 1], 'How wide they go round at its ends, and so how far to either side of the line they go out and come back', { when: (r) => !goesRound(r.pts) })],
    what: 'Boats under way along a line on the water: out along its right side, round at its end and back on the other. Their way is a smooth curve through its nodes: where it turns sharply it swings out from the straight line drawn here. A line of more than three nodes that ends near its start (within an eighth of its length or so, 40 m at most) is a ring, and they go round it.',
    gone: 'its boats and their wakes go with it', draw: 'click along the way they go: out on its right side, back on the other; more than three points that end near the first make a ring' },
  { kind: 'waterlook', key: 'waterLooks', noun: ['water look', 'water looks'], title: 'Water look', closed: true, part: 'sea:surface', tool: 'waterlook.draw', fields: [
    f('Water', 'cloud', 'Cloudiness', 0.2, [0, 1, 0.05], '0%: as clear as the open sea. 100%: nothing seen through it', pc),
    f('Water', 'foam', 'Foam', 1, [0, 2, 0.05], 'Against what the sea has there', pc),
    f('Water', 'calm', 'Calm', 0, [0, 1, 0.05], 'How much of the waves is taken out', pc),
    f('Water', 'light', 'Light on the bed', 0, [0, 1, 0.05], 'The moving net of sunlight under it. The sea has none of its own', pc),
    f('Water', 'join', 'Soft edge', 40, [2, 300, 2], 'How far past the outline it goes over into the sea round it')],
    what: 'Water of its own colour and clearness: a lagoon\'s mouth, weed, a clear pool.', gone: 'the sea looks as it does round about', draw: 'click round it' },
  { kind: 'seabar', key: 'seabars', noun: ['sandbar', 'sandbars'], title: 'Sandbar', closed: false, part: 'sea:bed', tool: 'seabar.draw', fields: [
    f('Sandbar', 'top', 'Water over its top', BED.barTop, [0.2, 4, 0.05], 'At mean tide. The less, the more waves break on it'),
    f('Sandbar', 'high', 'Height', +(BED.trough - BED.barTop).toFixed(2), [0.05, 2.5, 0.05], 'Over the trough between it and the shore'),
    f('Sandbar', 'wide', 'Width', BED.barWide * 2, [6, 60, 1], 'From foot to foot')],
    what: 'A ridge of sand along the shore, where the bigger waves break first. Break the line where a rip runs out.', gone: 'the bed runs on without it, or with the coast\'s own', draw: 'click along it, about 35 m off the shore' },
  { kind: 'seabed', key: 'seabeds', noun: ['beach bed', 'beach beds'], title: 'Beach bed', closed: true, part: 'sea:bed', tool: 'seabed.draw', fields: [
    f('Under the water\'s edge', 'step', 'Where it drops', BED.step, [0.1, 1.5, 0.05], 'The depth the gentle sand runs down to before the steep face'),
    f('Under the water\'s edge', 'face', 'Steepness of the face', BED.face, [0.04, 0.6, 0.01], '17%: 17 cm down a metre. Steeper: waves crash on the sand; gentler: they spill', pc),
    f('Under the water\'s edge', 'terrace', 'Depth of the terrace', BED.terrace, [0.3, 3, 0.05], 'The flat at the foot of the face, where people stand'),
    f('Under the water\'s edge', 'wide', 'Width of the terrace', BED.wide, [0, 30, 0.5], 'Before it goes on down into the trough'),
    f('Cusps', 'cusps', 'Cusps', 0, [0, 5, 0.1], 'Scallops in and out along the water\'s edge; 0 for none'),
    f('Cusps', 'every', 'Cusp to cusp', 25, [8, 60, 1], 'Along the shore'),
    f('Its edge', 'join', 'Join', 25, [2, 150, 1], 'How far past the outline it goes over into the coast\'s own bed')],
    what: 'The shape of the bottom from the water\'s edge out, which decides how the waves come ashore.', gone: 'the coast\'s own bed is there again', draw: 'click round the stretch of beach, from the sand to past the bar' },
  { kind: 'rockshelf', key: 'rockShelves', noun: ['rock shelf', 'rock shelves'], title: 'Rock shelf', closed: true, part: 'sea:bed', tool: 'rockshelf.draw', fields: [
    f('Rock', 'top', 'Height', 0.15, [-1.5, 2, 0.05], 'Of its top over the mean sea; less than 0: under it'),
    f('Rock', 'rough', 'Ups and downs', 0.45, [0, 2, 0.05], 'Ledges and lumps'),
    f('Rock', 'cracks', 'Cracks', 0.6, [0, 1, 0.05], 'How deep they run', pc),
    f('Rock', 'pools', 'Pools', 0.5, [0, 1, 0.05], 'How many hollows hold water when the tide is out', pc)],
    what: 'A flat of rock at the water\'s edge: waves break on it, and it holds pools at low tide.', gone: 'the sand under it is there again', draw: 'click round it' },
  { kind: 'harbour', key: 'harbourWater', noun: ['harbour water', 'harbour waters'], title: 'Harbour water', closed: true, part: 'sea:bed', tool: 'harbour.draw', fields: [
    f('Harbour', 'depth', 'Depth of the floor', 9, [1, 20, 0.5], 'Under the mean sea'),
    f('Harbour', 'side', 'Steepness of the sides', 6, [0.1, 6, 0.1], '600%: a quay\'s wall. 50%: a bank of stones', pc),
    f('Harbour', 'join', 'Soft edge', 6, [1, 100, 1], 'How far past the outline the floor comes up again')],
    what: 'Dredged, sheltered water: a flat floor at its real depth and no surf.', gone: 'the bottom and the waves of the open coast are there again', draw: 'click round it, along the quays' },
];
export const SEA_KIND = new Map<string, SeaKindDef>(SEA_KINDS.map((k) => [k.kind, k]));

const num = (v: unknown, d: number, lo: number, hi: number): number => { const n = Number(v); return v !== null && v !== undefined && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
/** a thing's numbers, whole and within what they may be */
export const cleanSet = (fields: readonly SeaField[], s: Record<string, unknown> | undefined): Record<string, number> => Object.fromEntries(fields.map((q) => { const v = num(s?.[q.k], q.def, q.lo, q.hi); return [q.k, q.of ? Math.round(v) : v]; }));

export function seaObj(d: SeaKindDef, r: Partial<SeaObj> & { pts: SeaPt[] }): SeaObj {
  const n = r.pts.length, gaps = d.closed || !Array.isArray(r.gaps) ? [] : r.gaps.filter((k) => Number.isInteger(k) && k >= 0 && k < n - 1);
  const by = d.node && Array.isArray(r.by) && r.by.length === n && r.by.some((v) => v !== d.node!.def) ? r.by.map((v) => num(v, d.node!.def, d.node!.lo, d.node!.hi)) : undefined;
  return { id: r.id ?? '', name: r.name ?? d.title, pts: r.pts, ...(gaps.length ? { gaps } : {}), ...(by ? { by } : {}), ...(r.hidden ? { hidden: true } : {}),
    ...(d.kind === 'surf' && typeof r.style === 'string' && r.style ? { style: r.style } : {}), ...(d.kind === 'waterlook' ? { colour: /^#[0-9a-f]{6}$/i.test(r.colour ?? '') ? r.colour! : '#1d3a2c' } : {}), set: cleanSet(d.fields, r.set) };
}
export const waveStyle = (r: Partial<WaveStyle>): WaveStyle => ({ id: r.id ?? '', name: r.name ?? 'Waves', set: cleanSet(SURF_FIELDS, r.set) });

/** what the sea has of its own, where nothing is drawn: the coast's waves and bars, and the tide */
export interface SeaOwn {
  waves: Record<string, number>;
  bars: boolean;
  tide: TideRec;
}
/** the tide by the game's clock: metres over the mean sea at high and low water, how many highs a day, the first one's hour; or
 *  held at one level */
export interface TideRec { on: boolean; high: number; low: number; highs: number; first: number; held: boolean; at: number }
export const TIDE: Readonly<TideRec> = { on: true, high: 0.5, low: -0.5, highs: 2, first: 5, held: false, at: 0 };
export const tideRec = (r: Partial<TideRec> | undefined): TideRec => ({ on: r?.on !== false, high: num(r?.high, TIDE.high, -0.2, 0.9), low: num(r?.low, TIDE.low, -0.9, 0.2), highs: Math.round(num(r?.highs, TIDE.highs, 1, 4)), first: num(r?.first, TIDE.first, 0, 24), held: r?.held === true, at: num(r?.at, 0, -0.9, 0.9) });
export const seaOwn = (r: Partial<SeaOwn> | undefined): SeaOwn => ({ waves: cleanSet(SURF_FIELDS, r?.waves), bars: r?.bars !== false, tide: tideRec(r?.tide) });
/** the tide at an hour of the day, m over the mean sea (whole days: no step at midnight) */
export function tideAt(t: Readonly<TideRec>, hour: number): number {
  if (t.held) return t.at;
  if (!t.on) return 0;
  return (t.high + t.low) / 2 + ((t.high - t.low) / 2) * Math.cos(((hour - t.first) / 24) * Math.PI * 2 * t.highs);
}
/** whether it is coming in at that hour */
export const tideRises = (t: Readonly<TideRec>, hour: number): boolean => tideAt(t, hour + 0.05) > tideAt(t, hour);

export const swellOf = (s: Record<string, number>): SwellRec => ({ height: s.height, sets: Math.max(s.sets, s.height), period: s.period, every: s.every, long: s.long, breaks: s.breaks, angle: s.angle, foam: s.foam, run: s.run });

/** every thing of the sea, by kind */
export type SeaThings = Record<SeaObjKind, SeaObj[]>;

/** the middle of a line by its nodes' lengths, and the way it runs there */
function middle(p: readonly SeaPt[]): { x: number; y: number; dx: number; dy: number } {
  let left = 0;
  for (let k = 1; k < p.length; k++) left += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) / 2;
  for (let k = 1; k < p.length; k++) {
    const dx = p[k][0] - p[k - 1][0], dy = p[k][1] - p[k - 1][1], l = Math.hypot(dx, dy) || 1;
    if (left <= l || k === p.length - 1) { const t = Math.min(1, left / l); return { x: p[k - 1][0] + dx * t, y: p[k - 1][1] + dy * t, dx: dx / l, dy: dy / l }; }
    left -= l;
  }
  return { x: p[0][0], y: p[0][1], dx: 1, dy: 0 };
}
const rgb = (c: string): [number, number, number] => { const v = parseInt(c.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((q) => (q <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4)) as [number, number, number]; };
let seeds = 0;
const seedOf = (id: string): number => { seeds = 7; for (let i = 0; i < id.length; i++) seeds = (seeds * 31 + id.charCodeAt(i)) % 65521; return seeds; };

/** the rows as the kernels take them. `out`: m off the shore a place is (more than 0 at sea), by the coast's own field */
export function beachOf(t: SeaThings, own: SeaOwn, styles: readonly WaveStyle[], out: (x: number, y: number) => number): Beach {
  const on = (k: SeaObjKind): SeaObj[] => t[k].filter((r) => !r.hidden && r.pts.length >= (SEA_KIND.get(k)!.closed ? 3 : 2));
  const pts = (r: SeaObj): ShorePt[] => r.pts.map(([x, y], i) => [x, y, r.by?.[i] ?? 1, r.gaps?.includes(i) ?? false]);
  return {
    bed: { ...BED }, waves: swellOf(own.waves), ownBars: own.bars,
    surf: on('surf').map((r) => {
      const s = swellOf(styles.find((q) => q.id === r.style)?.set ?? r.set), m = middle(r.pts);
      // (the angle is from the left looking out: the line may have been drawn either way along the shore)
      const right = out(m.x + m.dy * 25, m.y - m.dx * 25) > out(m.x - m.dy * 25, m.y + m.dx * 25);
      return { pts: pts(r), swell: right ? s : { ...s, angle: -s.angle } };
    }),
    // (a bar keeps the distance off the shore it was drawn at, on average, and bends with the shore)
    bars: on('seabar').map((r) => {
      const d = r.pts.map(([x, y]) => out(x, y)).filter((v) => v > 0 && v < 400), at = d.length ? d.reduce((a, b) => a + b, 0) / d.length : BED.barAt;
      return { pts: pts(r), at: Math.min(110, Math.max(18, at)), top: r.set.top, high: r.set.high, wide: r.set.wide / 2 };
    }),
    beds: on('seabed').map((r) => {
      // (the way the shore runs there, for the cusps: across the way out)
      const n = r.pts.length, x = r.pts.reduce((a, p) => a + p[0], 0) / n, y = r.pts.reduce((a, p) => a + p[1], 0) / n;
      const gx = out(x + 20, y) - out(x - 20, y), gy = out(x, y + 20) - out(x, y - 20), l = Math.hypot(gx, gy);
      return { pts: pts(r), bed: { step: r.set.step, face: r.set.face, terrace: Math.max(r.set.terrace, r.set.step), wide: r.set.wide }, join: r.set.join, cusps: r.set.cusps, every: r.set.every, dir: l > 1e-3 ? [-gy / l, gx / l] as const : [1, 0] as const };
    }),
    rips: on('rip').map((r) => ({ pts: pts(r), half: r.set.width / 2, strong: r.set.strong })),
    rocks: on('rockshelf').map((r) => ({ pts: pts(r), top: r.set.top, rough: r.set.rough, cracks: r.set.cracks, pools: r.set.pools, seed: seedOf(r.id) })),
    harbours: on('harbour').map((r) => ({ pts: pts(r), depth: r.set.depth, face: r.set.side, join: r.set.join })),
    looks: on('waterlook').map((r) => ({ pts: pts(r), colour: rgb(r.colour!), cloud: r.set.cloud, foam: r.set.foam, calm: r.set.calm, light: r.set.light, join: r.set.join })),
  };
}

/** whether boats go round a line as a ring: more than three nodes, its end near its start. What they do is decided in run.rs
 *  (Run::new, the same rule); this is for what the editor says of a line, where it is picked and whether it has a way round */
export function goesRound(p: readonly SeaPt[]): boolean {
  let long = 0, n = 1, last = p[0];
  for (const q of p) { const l = Math.hypot(q[0] - last[0], q[1] - last[1]); if (l > 0.5) { long += l; n++; last = q; } }
  return n > 3 && Math.hypot(p[0][0] - last[0], p[0][1] - last[1]) < Math.min(40, Math.max(3, 0.12 * long));
}
/** the most boats that go, over all the runs (run.rs BOATS): what is over it stays away */
export const BOATS_MOST = 48;
/** the boat runs as the simulation takes them (wasm/accra-sea run.rs Runs::set): how many, then of each that is not hidden and has two
 *  nodes or more: how many nodes, the kind of boat, m/s, how many boats, wake, room to turn, and its nodes (x, y: y north) */
export function boatRunRow(list: readonly SeaObj[]): Float64Array {
  const on = list.filter((r) => !r.hidden && r.pts.length > 1);
  return Float64Array.from([on.length, ...on.flatMap((r) => [r.pts.length, r.set.craft, r.set.speed, r.set.boats, r.set.wake, r.set.room, ...r.pts.flat()])]);
}
