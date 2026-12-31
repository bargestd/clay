// The look of a road, the same for every road (Kobina, 18 Dec 2026: "roads should be fully customisable with the same
// settings everywhere ... the bridge roads should be same as or inherit from regular roads not a special kind"). A city
// road's edit (src/roads/types.ts RoadEdit) keeps what is set of a RoadLook (src/roads/look.ts, the drawn roads' and
// the bridges' own); what is unset is as the city has it (cityLook), and a bridge starts from the road it carries.
//
// The carriageway's material alone waits for a bake: it is the edit's `surface`, which the pipeline's roads stage lays
// (roads.py: its junctions, marks and kerbs follow from it), shown before Save by the live preview. The rest is read by
// the road workers at run time (src/gen/roadLooks.ts): a slider shows at once, and nothing is baked for it (bakedEdit).
// The packs hold no road's id, so such an edit keeps the line of its stretch (`lookLine`), and what lies along it takes
// the look.
import { hash32 } from '../core/hash';
import type { RoadEdit, RoadSideEdit, SurfaceKind } from './types';
import { CITY_ASPHALT, DEFAULT_PAVERS, LAMPS_WORKING, type PaverLook, type RoadLook, type RoadMaterial } from './look';
import type { CurbPaint, CurbStyle } from './sides';

/** a carriageway's material as an edit keeps it (SurfaceKind: 'asphalt' is the city's own, 'dirt' laterite) */
export const KIND_OF: Readonly<Record<RoadMaterial, SurfaceKind>> = {
  asphalt: 'asphaltNew', asphaltWorn: 'asphalt', asphaltDusty: 'asphaltDusty', concrete: 'concrete', concreteOld: 'concreteOld', pavers: 'pavers', laterite: 'dirt', gravel: 'gravel',
};
export const MATERIAL_OF: Readonly<Record<SurfaceKind, RoadMaterial>> = {
  asphaltNew: 'asphalt', asphalt: 'asphaltWorn', asphaltDusty: 'asphaltDusty', concrete: 'concrete', concreteOld: 'concreteOld', pavers: 'pavers', dirt: 'laterite', gravel: 'gravel',
};

/** how busy a road is by its class, 0..7 (pipeline roads.py TRAFFIC): its wheel paths and oil, and how well it is kept */
const TRAFFIC: Readonly<Record<number, number>> = { 0: 7, 1: 6, 2: 5, 3: 4, 4: 3, 5: 5, 6: 5, 7: 4, 8: 3, 9: 2, 10: 2, 11: 1, 12: 1, 13: 0, 14: 0, 20: 4 };
const WEAR = [0.6, 0.6, 0.58, 0.54, 0.5, 0.44, 0.38, 0.34];
/** the drawn roads' classes as the pipeline's, for a bridge with no road of its own */
export const CITY_CLASS: Readonly<Record<string, number>> = { motorway: 0, arterial: 2, residential: 11, lane: 12, track: 14, trail: 14 };

/** how worn a district's roads are: roads.py wear_noise, a smooth noise 700 m across */
function wearNoise(x: number, y: number): number {
  const gx = x / 700, gy = y / 700, i = Math.floor(gx), j = Math.floor(gy);
  let fx = gx - i, fy = gy - j;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const c = (a: number, b: number) => hash32((Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ 0x5eed) >>> 0) / 4294967296;
  return (c(i, j) * (1 - fx) + c(i + 1, j) * fx) * (1 - fy) + (c(i, j + 1) * (1 - fx) + c(i + 1, j + 1) * fx) * fy;
}
/** a road's seed byte as the stage gives it (its way id's low 32 bits hashed) */
export const citySeed = (way: number): number => hash32(way % 4294967296) & 255;

/** the look the city gives a road of class `cls` whose middle is at (x, y) */
export function cityLook(cls: number, x: number, y: number, seed: number, material: RoadMaterial = CITY_ASPHALT): RoadLook {
  const t = TRAFFIC[cls] ?? 1;
  return {
    material, shoulder: 'laterite', wear: Math.min(1, Math.max(0, WEAR[t] + 0.5 * (wearNoise(x, y) - 0.5))), traffic: t / 7, paint: 0.6, lines: 'white', seed,
    grates: true, manholes: true, dust: true, ruts: true, dustAmount: 1, median: 'grass', pavers: DEFAULT_PAVERS, lamps: LAMPS_WORKING,
  };
}

/** a road's dust as the shader's fourth road coordinate carries it (src/roads/cityMesh.ts dustCode) */
export const dustEighths = (amount: number, edges: boolean): number => 64 * (1 + Math.round(Math.min(2, Math.max(0, amount)) * 8) + (edges ? 0 : 32));

// ------------------------------------------------------------------------------------------------ the bake's part
/** what of a side the road workers read at run time (roads.py LIVE_SIDE) */
const LIVE_SIDE = ['kerbPaint', 'kerbStyle', 'pavers', 'walkMat'] as const;
type Loose = Record<string, unknown>;
const isRec = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);

/** an edit as the roads stage sees it (roads.py baked_edit): without what is read at run time; null when nothing is left
 *  to bake */
export function bakedEdit<T extends object>(r: T): T | null {
  const o: Loose = { ...(r as Loose) };
  delete o.look;
  delete o.lookLine;
  delete o.lookW;
  if (isRec(o.sides)) {
    const sides: Loose = {};
    for (const [k, v] of Object.entries(o.sides)) {
      if (!isRec(v)) continue;
      const s = { ...v };
      for (const l of LIVE_SIDE) delete s[l];
      if (Object.keys(s).length) sides[k] = s;
    }
    if (Object.keys(sides).length) o.sides = sides; else delete o.sides;
  }
  const left = Object.keys(o).filter((k) => o[k] !== undefined && !['id', 'note', 'way', 't0', 't1', 'n0', 'n1'].includes(k));
  return left.length ? (o as T) : null;
}

// ------------------------------------------------------------------------------------------------ the workers' part
/** one side's look at run time */
export interface SideLook { paint?: CurbPaint; style?: CurbStyle; pave?: RoadMaterial; pavers?: PaverLook }
/** one stretch's look at run time (what is unset is as the city has it) */
export interface LiveLook extends Partial<Omit<RoadLook, 'material'>> { l?: SideLook; r?: SideLook }
/** every stretch with a look: its line, half width and look (src/workers/protocol.ts GenRoadLooks) */
export interface LiveLooks { lines: Float64Array; starts: Uint32Array; hw: Float64Array; looks: LiveLook[] }

const sideLook = (s: RoadSideEdit | undefined): SideLook | undefined => {
  if (!s) return undefined;
  const o: SideLook = {};
  if (s.kerbPaint) o.paint = s.kerbPaint;
  if (s.kerbStyle) o.style = s.kerbStyle;
  if (s.walkMat) o.pave = s.walkMat;
  if (s.pavers) o.pavers = s.pavers;
  return Object.keys(o).length ? o : undefined;
};

/** an edit's look at run time, or null when it has none */
export function liveLookOf(r: RoadEdit): LiveLook | null {
  const l = sideLook(r.sides?.l), rr = sideLook(r.sides?.r);
  const o: LiveLook = { ...r.look, ...(l ? { l } : {}), ...(rr ? { r: rr } : {}) };
  return Object.keys(o).length ? o : null;
}

/** every edit's look at run time; a stretch's lies over its road's, and what it leaves unset is its road's */
export function liveLooks(edits: readonly RoadEdit[]): LiveLooks {
  const rows = edits.filter((r) => !r.hidden && (r.lookLine?.length ?? 0) >= 2).map((r) => ({ r, look: liveLookOf(r) })).filter((x): x is { r: RoadEdit; look: LiveLook } => !!x.look);
  rows.sort((a, b) => (b.r.t1 - b.r.t0) - (a.r.t1 - a.r.t0));
  for (let i = 1; i < rows.length; i++) {
    const x = rows[i], under = rows.slice(0, i).reverse().find((o) => o.r.way === x.r.way && o.r.t0 <= x.r.t0 + 1e-6 && o.r.t1 >= x.r.t1 - 1e-6);
    if (!under) continue;
    const u = under.look, side = (k: 'l' | 'r') => (u[k] || x.look[k] ? { [k]: { ...u[k], ...x.look[k] } } : {});
    x.look = { ...u, ...x.look, ...side('l'), ...side('r') };
  }
  const pts: number[] = [], starts = [0], hw: number[] = [];
  for (const { r } of rows) {
    for (const [x, y] of r.lookLine!) pts.push(x, y);
    starts.push(pts.length / 2);
    hw.push(Math.max(1, (r.lookW ?? 7) / 2));
  }
  return { lines: Float64Array.from(pts), starts: Uint32Array.from(starts), hw: Float64Array.from(hw), looks: rows.map((x) => x.look) };
}

/** the look a bridge starts from: the edits' of the roads it carries (src/bridges/types.ts BridgeDef `ways`), if any */
export function carriedLook(edits: readonly RoadEdit[], ways: readonly number[] | undefined, x: number, y: number): Partial<RoadLook> | undefined {
  if (!ways?.length) return undefined;
  let out: Partial<RoadLook> | undefined, best = -1;
  for (const r of edits) {
    if (r.hidden || (!r.look && !r.surface) || !ways.includes(r.way)) continue;
    // (a stretch's only where the bridge is on it; the shortest that is wins)
    const whole = r.t1 - r.t0 > 1 - 1e-5;
    if (!whole && !r.lookLine?.some((p, i, q) => i > 0 && segNear(q[i - 1], p, x, y, 8))) continue;
    const k = 1 - (r.t1 - r.t0);
    if (k >= best) { best = k; out = { ...r.look, ...(r.surface ? { material: MATERIAL_OF[r.surface] } : {}) }; }
  }
  return out;
}
function segNear(a: readonly number[], b: readonly number[], x: number, y: number, d: number): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u) < d;
}
