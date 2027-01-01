// A project's own road (the Cars pack, world.json `paths.added`: src/traffic/pathEdits.ts) as it is seen: what it is made of, its sides, its
// lines and its corners, each with what it is until it is set. What the editor's panel and the worker that lays them (./lay.ts) agree on: the
// looks and the sides are the editor roads' of the city (../look.ts, ../sides.ts), started plainer. Pure data.
import type { PathAdded } from '../../traffic/pathEdits';
import { DEFAULT_PAVERS, lookOf, seedOf, type RoadLook } from '../look';
import { DEFAULT_SIDE, readSide, type RoadSides, type SideSpec } from '../sides';

/** a road as the worker takes it */
export type OwnRoad = PathAdded & { kind: 'road' };

export const CENTRES = ['dashed', 'solid', 'double', 'none'] as const;
export type Centre = (typeof CENTRES)[number];
/** the lines painted on it: between its two ways, and along its edges */
export interface RoadLines { centre: Centre; edges: boolean }

/** the corners' radius where it meets another, until it is set (m): a street's */
export const CORNER = 6;
export const cornerOf = (r: Pick<PathAdded, 'corner'>): number => Math.min(20, Math.max(1, r.corner ?? CORNER));

/** sound, a little used, and clean: a road anywhere, where the city's are as the city has them */
const PLAIN = { wear: 0.3, paint: 0.85, dustAmount: 0.25, traffic: 0.4, pavers: { ...DEFAULT_PAVERS, scheme: 'grey' } } as const;
export const ownLook = (r: Pick<PathAdded, 'id' | 'look'>): RoadLook => lookOf(r.id, r as never, { ...lookOf(r.id, { look: PLAIN }), seed: seedOf(r.id) });

/** a kerb each side and no footway, until they are set. Drains and trees are not a project road's: the first is cut in the city's ground, the
 *  second are the Plants pack's */
const KERBED: SideSpec = { ...DEFAULT_SIDE, footway: { ...DEFAULT_SIDE.footway, pavers: PLAIN.pavers }, on: { curb: true, footway: false, drain: false, plants: false } };
const own = (raw: unknown): SideSpec => {
  const s = readSide(raw), paved = (raw as { footway?: { pavers?: unknown } } | undefined)?.footway?.pavers;
  return { ...s, footway: paved ? s.footway : { ...s.footway, pavers: PLAIN.pavers }, on: { ...s.on, drain: false, plants: false } };
};
export function ownSides(r: { sides?: unknown }): RoadSides {
  const s = r.sides as { l?: unknown; r?: unknown } | undefined;
  return s ? { l: own(s.l), r: own(s.r) } : { l: KERBED, r: KERBED };
}

/** a faster road has its two ways kept apart and its edges marked */
export function ownLines(r: Pick<PathAdded, 'cls' | 'lf' | 'lb' | 'lines'>): RoadLines {
  const main = r.cls < 10, centre = r.lines?.centre;
  return { centre: (CENTRES as readonly unknown[]).includes(centre) ? (centre as Centre) : main && r.lf + r.lb > 2 ? 'double' : 'dashed', edges: r.lines?.edges ?? main };
}
