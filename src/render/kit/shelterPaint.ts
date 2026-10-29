// A bus shelter's paint, chosen by where it stands: shared by its model (src/render/shelters.ts) and the game's
// collision (src/gen/collide.ts), so one knocked down falls in the paint it stood in. No three.js here: the generation
// workers import it.
import { hash32 } from '../../core/hash';

/** the paints (sRGB) and how often each is chosen: Accra's green, a sun-faded green, yellow */
export const SHELTER_PAINTS: [number, number][] = [[0x23702f, 3], [0x4f9f7a, 1], [0xc8a35e, 1]];
const PICK = SHELTER_PAINTS.flatMap(([, n], k) => Array<number>(n).fill(k));

/** the hash a shelter's paint and ad campaign come from (local metres) */
export const shelterHash = (x: number, y: number): number =>
  hash32((Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663)) >>> 0);
/** its paint: an index into SHELTER_PAINTS */
export const shelterPaint = (h: number): number => PICK[h % PICK.length];
