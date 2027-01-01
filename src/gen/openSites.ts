// Which chunks have something drawn open near the camera on Low and Medium (Quality.openNear): the buildings open at the ground (opens.gen.ts, tools/solids) and the fuel
// stations (src/fuel/sites.gen.ts, tools/fuel/sites.py). For the layer that asks for them (src/stream/openLayer.ts) and the workers that make them (opens.ts).
import { FUEL_SITES } from '../fuel/sites.gen';
import { OPEN_SITES } from './opens.gen';

let sites: Map<number, number[]> | null = null;
/** by key (column * 4096 + row): column, row, and the box round its open buildings and its fuel stations (m: west, south, east, north) */
export function openSites(): ReadonlyMap<number, number[]> {
  if (sites) return sites;
  sites = new Map();
  for (const of of [OPEN_SITES, FUEL_SITES]) for (let k = 0; k < of.length; k += 6) {
    const s = of.slice(k, k + 6), key = s[0] * 4096 + s[1], b = sites.get(key);
    if (b) { b[2] = Math.min(b[2], s[2]); b[3] = Math.min(b[3], s[3]); b[4] = Math.max(b[4], s[4]); b[5] = Math.max(b[5], s[5]); } else sites.set(key, s);
  }
  return sites;
}
export const opensNear = (ci: number, cj: number): boolean => openSites().has(ci * 4096 + cj);
