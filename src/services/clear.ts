// The ground of the workshops' yards, which the city keeps clear: no tree, shrub, wall, kiosk or board of its own stands in one. In the form the fuel stations' forecourts and the railway's
// platforms have for the chunk worker (src/workers/gen.worker.ts clearPlots), on every preset: the yards are solid on all of them. The rows come with the worker's own code
// (shops.gen.ts, 20 of them, 0.5 kB), so no chunk waits for a file. Cost: the twenty compared with a chunk's square, once a chunk.
import { SHOPS } from './shops.gen';

/** half a yard with its way in, and a stride round it, so that no crown stands in its walls (m) */
const HU = 8, HV = 9.8;
/** x, y (the city's metres), the way to the road (unit vector), half the depth along it, half the width across, and no box for signs: nine numbers a yard */
const ROWS: readonly number[] = SHOPS.flatMap((_, i) => { if (i % 3) return []; const a = (SHOPS[i + 2] * Math.PI) / 180; return [SHOPS[i], SHOPS[i + 1], Math.sin(a), Math.cos(a), HU, HV, 0, 0, 0]; });

/** the yards that reach into the square `half` round a place, added to `out` */
export function yardsNear(x: number, y: number, half: number, out: number[]): number[] {
  const r = half + HU + HV;
  for (let i = 0; i < ROWS.length; i += 9) if (Math.abs(ROWS[i] - x) < r && Math.abs(ROWS[i + 1] - y) < r) for (let k = 0; k < 9; k++) out.push(ROWS[i + k]);
  return out;
}
