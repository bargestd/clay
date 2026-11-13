// Rivers of Kobina's fountain project's river tool (~/WebstormProjects/fountain, vendored in src/render/fountain/vendor/
// river), drawn in the editor's River tool (Kobina, 12 Nov 2026: "upgrade the tool for drawing rivers to draw the river
// from here"). A river is a centre path of nodes in world.json `rivers`; the river's own width and depth hold where a
// node sets none (his "general depth and node level depth overrides"); its settings are the fountain river's (flow,
// surface, ripples, bed, falls, foam, plunge pools), with the shore's and where it meets the sea. Pure: no three.js.
import { DEFAULT_SETTINGS, type BedKind, type River, type RiverNode, type RiverSettings, type RiverWorld } from '../render/fountain/vendor/river/model';

export type { BedKind, RiverSettings } from '../render/fountain/vendor/river/model';

/** a node as world.json keeps it: map coordinates (x east, y north); anything it leaves out is its river's */
export interface RiverNodeRec {
  x: number;
  y: number;
  /** its own width to the left and right bank (m, looking downstream), and where along the river they apply */
  wl?: number;
  wr?: number;
  al?: number;
  ar?: number;
  /** its own depth (m, at the centre below the water) */
  depth?: number;
  /** the water's level pinned here (m above the sea); absent, it follows the ground and never runs uphill */
  level?: number;
  fall?: 'auto' | 'on' | 'off';
  speed?: number;
  lip?: [number, number, number];
  bed?: BedKind;
  cap?: [number, number][];
  /** its own shore either side (m: from the water's edge to the ground as it was; Kobina 13 Nov 2026: "an outer node's
   *  shore length"); absent, the river's */
  sl?: number;
  sr?: number;
}

/** what the game adds to a fountain river's settings: its width and depth where a node sets none, its shore, and
 *  where it meets the sea */
export interface RiverExtras {
  /** bank to bank (m) and depth at the centre (m) */
  width: number;
  depth: number;
  // ---- the water's level (Kobina 13 Nov 2026: "the water level ... no way to set the level")
  /** 'ground': it follows the ground at its centre, `levelBelow` under it, and never runs uphill (so after a dip it
   *  stays as low as the dip: the fountain's own rule); 'even': as near that as it can be without running uphill
   *  (rises cut through, dips banked up over); 'set': `levelStart` at its first node and `levelEnd` at its last (m
   *  over the sea), straight between, never rising downstream. A node's own pinned level holds in each */
  levelMode: 'ground' | 'even' | 'set';
  levelBelow: number;
  levelStart?: number;
  levelEnd?: number;
  // ---- the shore
  /** how high the bank stands over the water at its edge (m), how far the bed's stones and sand run up it (m), how
   *  high the wet line reaches over the water (m), how far the small waves lap up and back (x), the foam along it (x) */
  shoreRise: number;
  shoreBeach: number;
  shoreWet: number;
  shoreLap: number;
  shoreFoam: number;
  // ---- the sea
  /** where it reaches the sea: 'auto' where its mouth is at or below the sea's level, or always, or never; how far its
   *  water runs out over the sea (m), how wide it spreads (x its mouth), how soon it mixes into the sea (0 slowly, 1
   *  at once), and how much of its colour the plume keeps (0 none, 1 all) */
  sea: 'auto' | 'on' | 'off';
  seaReach: number;
  seaSpread: number;
  seaMix: number;
  seaTint: number;
  // ---- what is in it (src/render/fountain/riverLife.ts; Kobina 12 Nov 2026: "bed furniture")
  /** rocks a 100 m of river, their size (m across, about), the share standing out of the water */
  rocks: number;
  rockSize: number;
  rockOut: number;
  /** tape grass on the bed a 100 m² (where it is not too fast or deep), its size (x) */
  weed: number;
  weedSize: number;
  /** reeds or papyrus along each edge a 100 m, which, how tall (m) */
  reeds: number;
  reedKind: 'reeds' | 'papyrus' | 'mixed';
  reedSize: number;
  /** water lilies a 100 m² of slack shallow water, the share in flower */
  lilies: number;
  lilyFlowers: number;
  /** groups of fish a 100 m of river, and which */
  fish: number;
  fishKind: 'tilapia' | 'catfish' | 'mudfish' | 'mixed';
  // ---- its parts shown or hidden (Kobina 12 Nov 2026): hidden, a part is not drawn (or not made)
  showSurface: boolean;
  showUnder: boolean;
  showBed: boolean;
  showRocks: boolean;
  showWeed: boolean;
  showReeds: boolean;
  showLilies: boolean;
  showFish: boolean;
  showFalls: boolean;
  showPlume: boolean;
}
/** a river's parts, as its Properties list them: the setting that shows or hides each, its name, what it is */
export const RIVER_PARTS: { key: keyof RiverExtras; label: string; hint: string }[] = [
  { key: 'showSurface', label: 'Water surface', hint: 'the water itself' },
  { key: 'showUnder', label: 'Under water', hint: 'the water\'s colour and the light\'s web on what is under it; hidden, the bed is seen as dry' },
  { key: 'showBed', label: 'Bed', hint: 'its carved channel and banks; hidden, the ground is the city\'s as it was' },
  { key: 'showRocks', label: 'Rocks', hint: 'and the water\'s foam and wakes round them' },
  { key: 'showWeed', label: 'Plants under the water', hint: 'tape grass on the bed' },
  { key: 'showReeds', label: 'Plants out of the water', hint: 'reeds or papyrus along its edges' },
  { key: 'showLilies', label: 'Floating plants', hint: 'water lilies' },
  { key: 'showFish', label: 'Fish', hint: '' },
  { key: 'showFalls', label: 'Falls', hint: 'their sheets, drops and mist' },
  { key: 'showPlume', label: 'Plume at sea', hint: 'its water spreading out over the sea' },
];
export type GameRiverSettings = RiverSettings & RiverExtras;

export const RIVER_EXTRAS: RiverExtras = {
  width: 8, depth: 0.9,
  // (evened out, not the fountain's own rule: on the city's uneven ground a river following it was left in a deep cut
  // after its first dip)
  levelMode: 'even', levelBelow: 0.28,
  shoreRise: 0.06, shoreBeach: 0.8, shoreWet: 0.13, shoreLap: 1, shoreFoam: 1,
  sea: 'auto', seaReach: 120, seaSpread: 2.5, seaMix: 0.4, seaTint: 0.8,
  rocks: 4, rockSize: 0.8, rockOut: 0.3, weed: 20, weedSize: 1, reeds: 40, reedKind: 'mixed', reedSize: 2.2, lilies: 6, lilyFlowers: 0.25, fish: 2, fishKind: 'mixed',
  showSurface: true, showUnder: true, showBed: true, showRocks: true, showWeed: true, showReeds: true, showLilies: true, showFish: true, showFalls: true, showPlume: true,
};
/** a river in Accra: muddy brown, slow, its bed silt and sand (the fountain's clear mint stream is a setting away) */
export const RIVER_DEFAULTS: GameRiverSettings = { ...DEFAULT_SETTINGS, flow: 0.8, tint: 'murky', clarity: 1.2, milk: 0.6, bed: 'mud', leaves: 0.3, ...RIVER_EXTRAS };

export interface RiverRec {
  id: string;
  name?: string;
  hidden?: boolean;
  locked?: boolean;
  nodes: RiverNodeRec[];
  /** what it sets of its settings (the rest are RIVER_DEFAULTS') */
  settings?: Partial<GameRiverSettings>;
}

/** a river's settings, its defaults under what it sets */
export const settingsOf = (r: RiverRec): GameRiverSettings => ({ ...RIVER_DEFAULTS, ...(r.settings ?? {}) });

/** a node of the river as the fountain's build takes it (world x, z = -north), its river's width and depth where it
 *  sets none */
export function nodeOf(n: RiverNodeRec, s: GameRiverSettings): RiverNode {
  const half = Math.max(0.3, s.width / 2);
  const out: RiverNode = { x: n.x, z: -n.y, wl: n.wl ?? half, wr: n.wr ?? half, depth: n.depth ?? s.depth };
  if (n.al) out.al = n.al;
  if (n.ar) out.ar = n.ar;
  if (n.level !== undefined) out.y = n.level;
  if (n.fall) out.fall = n.fall;
  if (n.speed !== undefined) out.speed = n.speed;
  if (n.lip) out.lip = n.lip;
  if (n.bed) out.bed = n.bed;
  if (n.cap) out.cap = n.cap;
  if (n.sl !== undefined) out.sl = n.sl;
  if (n.sr !== undefined) out.sr = n.sr;
  return out;
}

/** the rivers shown, as the fountain's river world (rocks: none yet) */
export function riverWorld(recs: readonly RiverRec[]): RiverWorld {
  const rivers: River[] = [];
  for (const r of recs) {
    if (r.hidden || r.nodes.length < 2) continue;
    const s = settingsOf(r);
    rivers.push({ id: r.id, name: r.name ?? 'River', nodes: r.nodes.map((n) => nodeOf(n, s)), settings: s });
  }
  return { rivers, rocks: [] };
}

/** the rivers' extent in world x, z (min x, min z, max x, max z), with what their banks reach past their nodes */
export function worldExtent(w: RiverWorld): [number, number, number, number] | null {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of w.rivers) {
    const pad = Math.max(...r.nodes.map((n) => Math.max(n.wl, n.wr) + Math.max(n.sl ?? 0, n.sr ?? 0))) + r.settings.taper + 6;
    for (const n of r.nodes) { x0 = Math.min(x0, n.x - pad); x1 = Math.max(x1, n.x + pad); z0 = Math.min(z0, n.z - pad); z1 = Math.max(z1, n.z + pad); }
  }
  return Number.isFinite(x0) ? [x0, z0, x1, z1] : null;
}

/** a river as the fountain's river tool left it (its nodes moved, widths and bank offsets, ends' outlines, fall lips,
 *  nodes put in or taken out) back as the game keeps it: a node's own width or depth kept only where it differs from
 *  its river's (or was its own before), the rest left the river's */
export function recFromRiver(prev: RiverRec, r: River): RiverRec {
  const s = settingsOf(prev), half = Math.max(0.3, s.width / 2), near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const nodes = r.nodes.map((n): RiverNodeRec => {
    // (the node it was, by its place, for whether a width or depth was its own)
    const was = prev.nodes.find((p) => Math.hypot(p.x - n.x, p.y + n.z) < 0.02);
    const out: RiverNodeRec = { x: +n.x.toFixed(2), y: +(-n.z).toFixed(2) };
    if (was?.wl !== undefined || !near(n.wl, half)) out.wl = +n.wl.toFixed(2);
    if (was?.wr !== undefined || !near(n.wr, half)) out.wr = +n.wr.toFixed(2);
    if (was?.depth !== undefined || !near(n.depth, s.depth)) out.depth = +n.depth.toFixed(2);
    if (n.al) out.al = n.al;
    if (n.ar) out.ar = n.ar;
    if (n.y !== undefined) out.level = n.y;
    if (n.fall) out.fall = n.fall;
    if (n.speed !== undefined) out.speed = n.speed;
    if (n.lip) out.lip = n.lip;
    if (n.bed) out.bed = n.bed;
    if (n.cap) out.cap = n.cap;
    if (n.sl !== undefined) out.sl = +n.sl.toFixed(2);
    if (n.sr !== undefined) out.sr = +n.sr.toFixed(2);
    return out;
  });
  return { ...prev, nodes };
}
