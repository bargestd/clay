// The stations' forecourts as the editor's drawn surfaces (src/data/worldEdits.ts SurfArea): laid, lit, worn, driven on and cleared of grass by what lays those, on every
// preset. Nothing of their own to draw.
import type { DropKerb, SurfArea } from '../data/worldEdits';
import { seedOf } from './seed';
import type { Forecourt, StationRow } from './types';

/** what a forecourt's surface is called, so that whoever picks it finds its station */
export const GROUND = 'fuel:';
export const groundOf = (s: StationRow): SurfArea | null => (s.g && s.g.ring.length >= 3
  ? { id: GROUND + s.id, rings: [s.g.ring], mat: s.g.m, ...(s.g.pave || s.g.m === 5 ? { pave: s.g.pave ?? paveOf(s.id) } : {}), name: 'Forecourt' } : null);
/** the kerb lowered where its entry and exit meet the road, as the editor's own dropped kerbs are, with no blister paving (cars, not people) */
export const dropsOf = (s: StationRow): DropKerb[] => (s.k ?? []).map(([x, y, hd, len, depth], i) => ({ id: `${GROUND}${s.id}:k${i}`, x, y, hd, len, slope: 0.9, depth, tactile: 0 }));
/** the paving of a forecourt by its station's number: grey or charcoal herringbone mostly, some in two colours */
export function paveOf(id: string): NonNullable<Forecourt['pave']> { const h = seedOf(id); return { pattern: [0, 1, 2, 3][h & 3], scheme: [0, 0, 3, 1, 6, 2][(h >>> 2) % 6], tone: 0.35 + 0.4 * ((h >>> 9) & 255) / 255 }; }
