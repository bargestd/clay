// The city's own sound (src/sound/ambience.ts), worked out in the place worker: where the sea is from the camera
// (its heights sampled on rings round it: the nearest ground below the sea's level), where the nearest main road is
// (the names data's motorways, trunk and primary roads, filed in 250 m cells once), and the markets (its market
// points, once). The page asks five times a second and only sets levels and pans from the answer.
import type { TerrainSampler } from '../terrainSampler';

const CELL = 250;
/** the main roads' segments (x0 y0 x1 y1, local metres), by cell */
interface Roads { segs: Float32Array; cells: Map<string, number[]> }
let roads: Promise<Roads> | null = null;
let markets: Float32Array | null = null;

interface Names { cats: string[]; pts: [string, number, number, number][]; roads: { n: string; c: number; l: number[][] }[] }

function load(dataRoot: string): Promise<Roads> {
  return (roads ??= fetch(`${dataRoot}names.json`).then((r) => r.json() as Promise<Names>).then((d) => {
    const segs: number[] = [], cells = new Map<string, number[]>();
    for (const r of d.roads) {
      if (r.c > 2) continue;
      for (const l of r.l) {
        let x = l[0], y = l[1];
        for (let i = 2; i + 1 < l.length; i += 2) {
          const x1 = x + l[i], y1 = y + l[i + 1], k = segs.length / 4;
          segs.push(x, y, x1, y1);
          for (let cy = Math.floor(Math.min(y, y1) / CELL); cy <= Math.floor(Math.max(y, y1) / CELL); cy++) {
            for (let cx = Math.floor(Math.min(x, x1) / CELL); cx <= Math.floor(Math.max(x, x1) / CELL); cx++) {
              const key = `${cx},${cy}`, c = cells.get(key);
              if (c) c.push(k); else cells.set(key, [k]);
            }
          }
          x = x1; y = y1;
        }
      }
    }
    // the markets (one each: the same name within 150 m is one market)
    const m = d.cats.indexOf('market'), kept: number[] = [];
    for (const [, c, x, y] of d.pts) {
      if (c !== m) continue;
      let dup = false;
      for (let i = 0; i < kept.length; i += 2) if (Math.hypot(kept[i] - x, kept[i + 1] - y) < 150) { dup = true; break; }
      if (!dup) kept.push(x, y);
    }
    markets = new Float32Array(kept);
    return { segs: new Float32Array(segs), cells };
  }));
}

/** the markets (x y pairs, local metres) */
export async function cityMarkets(dataRoot: string): Promise<Float32Array> {
  await load(dataRoot);
  return markets!.slice();
}

const RINGS = [20, 45, 90, 160, 260, 400, 600];
const DIRS = 16;

/**
 * Seen from (x, y) local metres: the nearest sea (its distance, and the way to it as a unit vector), and the nearest
 * main road (the same); null where there is none within reach (600 m of sea, 375 m of road).
 */
export async function cityNear(dataRoot: string, terrain: TerrainSampler, x: number, y: number): Promise<{ sea: number[] | null; road: number[] | null }> {
  const r = await load(dataRoot);
  // the sea: the first ring that has ground below the sea's level, the way to it the mean of those directions
  let sea: number[] | null = null;
  for (const d of RINGS) {
    let sx = 0, sy = 0, n = 0;
    for (let k = 0; k < DIRS; k++) {
      const a = (k / DIRS) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a);
      if (terrain.heightAt(x + cx * d, y + cy * d) < -0.3) { sx += cx; sy += cy; n++; }
    }
    if (n) { const l = Math.hypot(sx, sy) || 1; sea = [n === DIRS ? 0 : d, sx / l, sy / l]; break; }
  }
  if (terrain.heightAt(x, y) < -0.3) sea = [0, 0, 0];
  // the main road: the nearest segment in the cells round the point
  let best = Infinity, bx = 0, by = 0;
  const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const c = r.cells.get(`${i},${j}`);
    if (!c) continue;
    for (const k of c) {
      const x0 = r.segs[k * 4], y0 = r.segs[k * 4 + 1], dx = r.segs[k * 4 + 2] - x0, dy = r.segs[k * 4 + 3] - y0, L = dx * dx + dy * dy;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)) : 0;
      const px = x0 + dx * t, py = y0 + dy * t, d = Math.hypot(px - x, py - y);
      if (d < best) { best = d; bx = px - x; by = py - y; }
    }
  }
  const road = best < CELL * 1.5 ? [best, best > 0.1 ? bx / best : 0, best > 0.1 ? by / best : 0] : null;
  return { sea, road };
}
