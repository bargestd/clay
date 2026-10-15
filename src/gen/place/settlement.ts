// A settlement's layout (src/editor/modules/settlements.tsx), made in the place worker: lanes along the outline's
// longest side (or a direction given), rows of two plots back to back between them, every plot fronting one; plots not
// wholly inside, or on water, the city's buildings or a road, left empty; each plot's building (a placed building's
// record) and, walled, its compound wall with a gate on the lane (a drawn wall's), marked with the settlement's id.
import { hash32 } from '../../core/hash';
import type { BuildingPlace, SettlementRec, WallLine } from '../../data/worldEdits';
import type { RoadIndex } from '../../editor/roadIndex';
import { CATEGORIES } from './kinds';
import { inside, type Pt } from './geom';

export interface Style {
  name: string; plot: [number, number]; lane: number; built: number; floors: [number, number]; walls: boolean;
  /** the kinds of building (Place Building's categories), by weight */
  kinds: [string, number][];
  /** how much plots vary in width and turn (informal: much) */
  jitter: number; turn: number;
  /** the building in its plot: set back from the lane (m), its share of the plot's width and depth */
  setback: number; fillW: number; fillD: number;
}
export const STYLES: Record<string, Style> = {
  compound: { name: 'Compound houses (Nima, Jamestown)', plot: [17, 15], lane: 4, built: 0.94, floors: [1, 2], walls: false,
    kinds: [['compound', 6], ['bungalow', 1], ['unfinished', 1]], jitter: 0.25, turn: 0.06, setback: 0.8, fillW: 0.9, fillD: 0.86 },
  bungalow: { name: 'Bungalows behind walls (Dzorwulu, Tesano)', plot: [28, 30], lane: 8, built: 0.9, floors: [1, 1], walls: true,
    kinds: [['bungalow', 5], ['villa', 1]], jitter: 0.08, turn: 0, setback: 7, fillW: 0.5, fillD: 0.42 },
  villa: { name: 'Estate villas (East Legon)', plot: [36, 40], lane: 10, built: 0.85, floors: [2, 2], walls: true,
    kinds: [['villa', 1]], jitter: 0.05, turn: 0, setback: 9, fillW: 0.48, fillD: 0.36 },
  flats: { name: 'Blocks of flats (state housing)', plot: [40, 26], lane: 12, built: 1, floors: [3, 4], walls: false,
    kinds: [['flats', 1]], jitter: 0.03, turn: 0, setback: 5, fillW: 0.62, fillD: 0.48 },
  shops: { name: 'Shops with flats over them (a high street)', plot: [16, 18], lane: 14, built: 0.95, floors: [2, 4], walls: false,
    kinds: [['mixed', 5], ['unfinished', 1]], jitter: 0.12, turn: 0, setback: 0.5, fillW: 0.94, fillD: 0.7 },
  edge: { name: 'A growing edge (scattered, unfinished)', plot: [30, 30], lane: 6, built: 0.45, floors: [1, 2], walls: true,
    kinds: [['unfinished', 3], ['bungalow', 2], ['compound', 1]], jitter: 0.2, turn: 0.04, setback: 5, fillW: 0.5, fillD: 0.45 },
};

/** the outline's longest side's direction (radians from east) */
export function longestSide(ring: Pt[]): number {
  let best = 0, len = -1;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > len) { len = l; best = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  return best;
}

/** whether the ground at a point is free to build on: not water, not a cell a quarter covered by the city's buildings,
 *  not a road */
function freeAt(x: number, y: number, classAt: (x: number, y: number) => number | null, roads: RoadIndex | null): boolean {
  const g = classAt(x, y);
  if (g !== null && ((g & 15) === 9 || g >> 4 >= 4)) return false;
  return !roads?.nearest(x, y, 0.5);
}

/** the settlement's buildings and walls, laid out from its numbers */
export function settlementLayout(d: SettlementRec, classAt: (x: number, y: number) => number | null, roads: RoadIndex | null): { buildings: BuildingPlace[]; walls: WallLine[] } {
  const ring = d.ring as Pt[], st = STYLES[d.style] ?? STYLES.compound, free = (x: number, y: number) => freeAt(x, y, classAt, roads);
  const [W, D] = d.plot, L = d.lane, built = d.built, [f0, f1] = d.floors;
  const seed = d.seed, th = d.angle === null || d.angle === undefined ? longestSide(ring) : d.angle;
  const ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux;
  const toW = (u: number, v: number): Pt => [u * ux + v * vx, u * uy + v * vy];
  // the outline in the lanes' frame
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of ring) { const u = x * ux + y * uy, v = x * vx + y * vy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const P = L + 2 * D, buildings: BuildingPlace[] = [], walls: WallLine[] = [];
  const weights = st.kinds.reduce((a, [, w]) => a + w, 0);
  let n = 0;
  for (let row = 0, vb = v0; vb + L + D <= v1 + D; row++, vb += P) {
    for (const side of [0, 1] as const) {
      // plots of the row's two sides: side 0 fronts the lane below it, side 1 the lane above it (the next row's)
      const pv0 = vb + L + side * D, pv1 = pv0 + D;
      for (let col = 0, ub = u0; ub < u1; col++) {
        const h = hash32((Math.imul(row + 1, 73856093) ^ Math.imul(col * 2 + side + 1, 19349663) ^ Math.imul(seed + 1, 83492791)) >>> 0);
        const w = W * (1 + st.jitter * (((h & 255) / 255) * 2 - 1));
        const pu0 = ub, pu1 = ub + w;
        ub += w;
        const corners = [toW(pu0, pv0), toW(pu1, pv0), toW(pu1, pv1), toW(pu0, pv1)];
        if (!corners.every(([x, y]) => inside(x, y, ring))) continue;
        const [cx, cy] = toW((pu0 + pu1) / 2, (pv0 + pv1) / 2);
        if (!free(cx, cy) || !corners.every(([x, y]) => free(x + (cx - x) * 0.2, y + (cy - y) * 0.2))) continue;
        const h2 = hash32(h ^ 0x9e3779b9);
        if ((h2 & 1023) / 1024 >= built) continue;
        // the building: set back from its lane, its share of the plot
        let r = ((h2 >>> 10) & 1023) / 1024 * weights, kind = st.kinds[0][0];
        for (const [k, wgt] of st.kinds) { r -= wgt; if (r < 0) { kind = k; break; } }
        const c = CATEGORIES[kind] ?? CATEGORIES.compound;
        const bw = Math.max(5, w * st.fillW), bd = Math.max(5, D * st.fillD);
        const front = side === 0 ? pv0 : pv1, back = side === 0 ? 1 : -1;
        const bv = front + back * (st.setback + bd / 2);
        const [bx, by] = toW((pu0 + pu1) / 2, bv);
        const id = `${d.id}~${n++}`;
        const floors = f0 + ((h2 >>> 20) % (Math.max(f0, f1) - f0 + 1));
        const b: BuildingPlace = { id, category: kind, x: +bx.toFixed(2), y: +by.toFixed(2), w: +bw.toFixed(2), d: +bd.toFixed(2),
          turn: +(th + (side ? Math.PI : 0) + st.turn * ((((h2 >>> 24) & 255) / 255) * 2 - 1)).toFixed(4), floors, typ: c.typ, settlement: d.id };
        if (c.roof) b.roof = c.roof;
        if (c.roofMat) b.roofMat = c.roofMat;
        if (c.ctx !== undefined) b.ctx = c.ctx;
        buildings.push(b);
        // its compound wall: round the plot, a gate on the lane
        if (d.walls) {
          const ins = 0.15, a0 = pu0 + ins, a1 = pu1 - ins, b0 = pv0 + ins, b1 = pv1 - ins, mid = (a0 + a1) / 2, gate = 1.6;
          const fv = side === 0 ? b0 : b1, bv2 = side === 0 ? b1 : b0;
          const pts: Pt[] = [toW(mid + gate, fv), toW(a1, fv), toW(a1, bv2), toW(a0, bv2), toW(a0, fv), toW(mid - gate, fv)];
          walls.push({ id: `${d.id}~w${n}`, pts: pts.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)] as Pt), h: 2.2, mat: (h2 >>> 8) & 1 ? 1 : 0, settlement: d.id });
        }
      }
    }
  }
  return { buildings, walls };
}

