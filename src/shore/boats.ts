// Boats that take on water (Kobina, 22 Dec 2026: "depends on the condition. Wallow sometimes or sink sometimes"; what holes one:
// "All the above", crashes, rocks, gunfire and the player), as the world file has them: what of a boat is not as it comes
// (`assets`, its `boat`) and the holes in it (`hullHoles`, each a thing of its own on the hull). Floating, filling and going down
// are Rust's (wasm/accra-shore boats.rs), drawn by src/render/shore/boats.ts.

/** what each kind of open boat carries as a rule: nets, catch, ice and crew (kg), by its number in src/render/craft.ts KINDS */
export const USUAL_LOAD: Record<number, number> = { 0: 400, 5: 40, 6: 900, 7: 1600, 8: 500 };
/** a boat's own: only what is not as it comes (her usual load, 40% worn, her engine on, no water in her, nobody baling) */
export interface BoatSet { load?: number; age?: number; engine?: false; water?: number; bail?: true }
export const BOAT = { load: 400, age: 0.4, engine: true, water: 0, bail: false };
export const BOAT_RANGE = { load: [0, 4000], age: [0, 1], water: [0, 12] } as const;
const num = (v: unknown, d: number, [lo, hi]: readonly [number, number]): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
/** `usual`: what her kind carries (`usualOf`) */
export const boatOf = (b?: BoatSet, usual = BOAT.load): typeof BOAT => ({ load: num(b?.load, usual, BOAT_RANGE.load), age: num(b?.age, BOAT.age, BOAT_RANGE.age), engine: b?.engine !== false, water: num(b?.water, 0, BOAT_RANGE.water), bail: b?.bail === true });
/** what of `b` the world file keeps; undefined: nothing */
export function boatDiff(b: typeof BOAT, usual = BOAT.load): BoatSet | undefined {
  const d: BoatSet = { ...(b.load !== usual ? { load: b.load } : {}), ...(b.age !== BOAT.age ? { age: b.age } : {}), ...(b.engine ? {} : { engine: false as const }), ...(b.water > 0 ? { water: b.water } : {}), ...(b.bail ? { bail: true as const } : {}) };
  return Object.keys(d).length ? d : undefined;
}
/** the assets that are open hulls: the whole canoes, every size, and the fishing boat */
const OPEN: Record<string, number> = { 'accra/canoe': 0, 'accra/canoe-small': 5, 'accra/canoe-large': 6, 'accra/canoe-largest': 7, 'accra/fishing-boat': 8 };
const openKind = (asset: string): number | undefined => OPEN[asset.split(/[#~]/)[0]];
export const isBoat = (asset: string): boolean => openKind(asset) !== undefined;
/** what she carries as a rule (kg), and the most the editor offers: four men, a net and their catch would swamp a dugout */
export const usualOf = (asset: string): number => USUAL_LOAD[openKind(asset) ?? 0];
export const loadRange = (asset: string): [number, number, number] => { const u = usualOf(asset); return u < 100 ? [0, 400, 10] : [0, BOAT_RANGE.load[1], 50]; };
/** she has an engine to leave off (a dugout is paddled); in the fishing boat a diesel under her deck, else an outboard at her quarter */
export const engineOf = (asset: string): 'outboard' | 'diesel' | null => { const k = openKind(asset); return k === 5 ? null : k === 8 ? 'diesel' : 'outboard'; };

export interface HullHoleRec {
  id: string; name: string; hidden?: boolean;
  /** the placement it is in */
  boat: string;
  /** along her (0 bow, 1 stern), and round her from one side's top (0) by the keel (90) to the other's (180) */
  along: number; round: number;
  /** its radius (m) and how many times longer than high, along the planks */
  r: number; long: number;
  /** a board nailed over it, inside and out */
  plug: boolean;
  /** its ragged edge */
  seed: number;
}
export const HULL_HOLE = { r: 0.12, long: 1.6, plug: false };
export const HOLE_RANGE = { along: [0.02, 0.98], round: [0, 180], r: [0.004, 0.5], long: [0.5, 5] } as const;
export const holeOf = (h: HullHoleRec): HullHoleRec => ({ id: h.id, name: h.name || 'Hull hole', ...(h.hidden ? { hidden: true } : {}), boat: String(h.boat ?? ''), along: num(h.along, 0.5, HOLE_RANGE.along), round: num(h.round, 60, HOLE_RANGE.round),
  r: num(h.r, HULL_HOLE.r, HOLE_RANGE.r), long: num(h.long, HULL_HOLE.long, HOLE_RANGE.long), plug: h.plug === true, seed: num(h.seed, 1, [0, 1000]) });
/** most in one boat (wasm/accra-shore boats.rs HOLES) */
export const HOLES_MOST = 7;

/** what a blow does to an old plank: a hole's radius (m) and how much longer than high. A crash by its energy (kJ), a rock the same
 *  but drawn out along the planks, a bullet, and one good blow of the player's */
export const BLOWS = {
  crash: (kJ: number) => ({ r: Math.min(0.5, Math.max(0.02, 0.02 * Math.sqrt(kJ))), long: 1.5 }),
  rock: (kJ: number) => ({ r: Math.min(0.35, Math.max(0.03, 0.012 * Math.sqrt(kJ))), long: 4 }),
  bullet: () => ({ r: 0.005, long: 1 }),
  blow: () => ({ r: 0.07, long: 1.4 }),
} as const;
export type Blow = keyof typeof BLOWS;
export const HOW = ['Whole', 'Taking on water', 'Wallowing, filled to the sea outside', 'Going down', 'On the bottom'] as const;
/** how a boat is, in words: by her holes and what comes in through them, not by her water alone (one with two holes over the waterline read
 *  "Whole" until 24 Dec 2026). `how`: src/render/shore/boats.ts `how`; null: whole, or not worked out */
export function howSay(holes: readonly { plug: boolean }[], how: { state: number; water: number; flow: number } | null | undefined): string {
  const open = holes.filter((h) => !h.plug).length, many = open === 1 ? 'one hole' : `${open} holes`;
  if (how && how.state >= 2) return HOW[how.state];
  if (how && how.flow > 0.02) return `Holed: water is coming in`;
  if (open) return how && how.water > 0.005 ? `Holed (${many}), no water coming in now` : `Holed (${many}), above the water: dry inside`;
  if (how && how.water > 0.005) return holes.length ? 'Boarded up, water still in her' : 'Whole, water still in her';
  return holes.length ? 'Boarded up' : 'Whole';
}
