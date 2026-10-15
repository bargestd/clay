// The city's roads as the editor picks and edits them: public/data/v1/ways-edit.json (the pipeline's roads stage,
// roads.py write_edit_index; tools/editor/edit_index.py writes it from the last run without a new one). Every road of
// the detail area but the paths, with its OSM way id, class, width, lanes, name and centreline as the stage left it. A
// way the editor cut into stretches is several rows with the same id, each knowing which fraction of the way it is
// (t0..t1), so a stretch is named the same before and after the bake. The file is read and packed into typed arrays in
// the place worker (src/workers/place.worker.ts), which keeps them for its own work; the page gets a copy and looks
// roads up in it by binary search (a click's road, a way's rows): nothing is built on the page.
import { place } from '../render/placeWorker';

export interface EditWay {
  id: number;
  /** pipeline class: 0 motorway, 1 trunk, 2 primary, 3 secondary, 4 tertiary, 5-9 their links, 10 unclassified,
   *  11 residential, 12 living street, 13 service, 14 track */
  cls: number;
  width: number;
  lanes: number;
  oneway: boolean;
  bridge: boolean;
  roundabout: boolean;
  /** a stretch the editor changed, as the last bake built it */
  edited: boolean;
  name: string | null;
  /** the fraction of its way this row is */
  t0: number; t1: number;
  /** surface material in the packs (pipeline M_*), -1 unknown */
  mat: number;
  /** centreline x, y, x, y ... (local metres), and the distance along it at each point */
  pts: Float32Array;
  cum: Float32Array;
  length: number;
}

/** the index as arrays: a row a road (or stretch), its points in `pts`, cells of 60 m and ways sorted for lookup */
export interface PackedRoads {
  names: string[];
  id: Float64Array; cls: Uint8Array; width: Float32Array; lanes: Uint8Array; flags: Uint8Array; name: Int32Array;
  t0: Float32Array; t1: Float32Array; mat: Int8Array;
  /** the row's first point and how many */
  start: Uint32Array; count: Uint32Array;
  pts: Float32Array; cum: Float32Array;
  /** 60 m cells (sorted keys), the rows passing through each */
  cellKey: Float64Array; cellStart: Uint32Array; cellRows: Uint32Array;
  /** ways (sorted ids), their rows in order along them */
  wayId: Float64Array; wayStart: Uint32Array; wayRows: Uint32Array;
}

export const ROAD_CLASS = ['Motorway', 'Trunk road', 'Primary road', 'Secondary road', 'Tertiary road', 'Motorway link', 'Trunk link',
  'Primary link', 'Secondary link', 'Tertiary link', 'Unclassified road', 'Residential street', 'Living street', 'Service road', 'Track'];

/** a typical lane width for a class (m): what a lane count makes the width when only the lanes are set (roads.py LANE_W) */
export const LANE_W = (cls: number) => [3.6, 3.5, 3.4, 3.3, 3.2, 3.4, 3.4, 3.3, 3.3, 3.2][cls] ?? 3.0;

const CELL = 60;
type Row = [number, number, number, number, number, number, number, number, number, number[]];
const cellKey = (x: number, y: number) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL);

/** the file packed (in the worker) */
export function packRoads(d: { names: string[]; ways: Row[] }): PackedRoads {
  const n = d.ways.length;
  let np = 0;
  for (const w of d.ways) np += w[9].length / 2;
  const p: PackedRoads = {
    names: d.names, id: new Float64Array(n), cls: new Uint8Array(n), width: new Float32Array(n), lanes: new Uint8Array(n), flags: new Uint8Array(n),
    name: new Int32Array(n), t0: new Float32Array(n), t1: new Float32Array(n), mat: new Int8Array(n), start: new Uint32Array(n), count: new Uint32Array(n),
    pts: new Float32Array(np * 2), cum: new Float32Array(np),
    cellKey: new Float64Array(0), cellStart: new Uint32Array(0), cellRows: new Uint32Array(0), wayId: new Float64Array(0), wayStart: new Uint32Array(0), wayRows: new Uint32Array(0),
  };
  const cells = new Map<number, number[]>(), ways = new Map<number, number[]>();
  let o = 0;
  d.ways.forEach(([id, cls, wdm, lanes, flags, nm, t0, t1, mat, flat], k) => {
    p.id[k] = id; p.cls[k] = cls; p.width[k] = wdm / 10; p.lanes[k] = lanes; p.flags[k] = flags; p.name[k] = nm;
    p.t0[k] = t0 / 1e4; p.t1[k] = t1 / 1e4; p.mat[k] = mat; p.start[k] = o; p.count[k] = flat.length / 2;
    let x = flat[0], y = flat[1];
    p.pts[o * 2] = x; p.pts[o * 2 + 1] = y; p.cum[o] = 0;
    for (let i = 1; i < flat.length / 2; i++) {
      const nx = x + flat[2 * i], ny = y + flat[2 * i + 1];
      p.cum[o + i] = p.cum[o + i - 1] + Math.hypot(nx - x, ny - y);
      x = nx; y = ny;
      p.pts[(o + i) * 2] = x; p.pts[(o + i) * 2 + 1] = y;
    }
    // every cell its centreline passes through
    const seen = new Set<number>();
    for (let i = 0; i + 1 < p.count[k]; i++) {
      const ax = p.pts[(o + i) * 2], ay = p.pts[(o + i) * 2 + 1], bx = p.pts[(o + i + 1) * 2], by = p.pts[(o + i + 1) * 2 + 1];
      const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL / 2)));
      for (let j = 0; j <= m; j++) {
        const key = cellKey(ax + ((bx - ax) * j) / m, ay + ((by - ay) * j) / m);
        if (seen.has(key)) continue;
        seen.add(key);
        let c = cells.get(key);
        if (!c) cells.set(key, (c = []));
        c.push(k);
      }
    }
    let wl = ways.get(id);
    if (!wl) ways.set(id, (wl = []));
    wl.push(k);
    o += p.count[k];
  });
  const flatten = (m: Map<number, number[]>, sort?: (a: number, b: number) => number) => {
    const keys = [...m.keys()].sort((a, b) => a - b), kk = new Float64Array(keys), st = new Uint32Array(keys.length + 1);
    let tot = 0;
    keys.forEach((k, i) => { st[i] = tot; tot += m.get(k)!.length; });
    st[keys.length] = tot;
    const rows = new Uint32Array(tot);
    keys.forEach((k, i) => { const l = m.get(k)!; if (sort) l.sort(sort); rows.set(l, st[i]); });
    return [kk, st, rows] as const;
  };
  [p.cellKey, p.cellStart, p.cellRows] = flatten(cells);
  [p.wayId, p.wayStart, p.wayRows] = flatten(ways, (a, b) => p.t0[a] - p.t0[b]);
  return p;
}

/** the index of a key in a sorted array, or -1 */
function find(a: Float64Array, v: number): number {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else if (a[m] > v) hi = m - 1; else return m; }
  return -1;
}

export class RoadIndex {
  p: PackedRoads | null = null;
  loaded = false;
  private loading: Promise<void> | null = null;

  /** the index from the place worker (the page), once */
  load(): Promise<void> {
    this.loading ??= place<PackedRoads>({ type: 'roads' }).then((p) => this.set(p));
    return this.loading;
  }

  set(p: PackedRoads): void { this.p = p; this.loaded = true; }

  /** a row as an object (its points are views of the index's arrays) */
  row(k: number): EditWay {
    const p = this.p!, s = p.start[k], n = p.count[k], f = p.flags[k];
    return {
      id: p.id[k], cls: p.cls[k], width: p.width[k], lanes: p.lanes[k], oneway: !!(f & 1), bridge: !!(f & 2), roundabout: !!(f & 4), edited: !!(f & 8),
      name: p.name[k] >= 0 ? p.names[p.name[k]] : null, t0: p.t0[k], t1: p.t1[k], mat: p.mat[k],
      pts: p.pts.subarray(s * 2, (s + n) * 2), cum: p.cum.subarray(s, s + n), length: p.cum[s + n - 1],
    };
  }

  /** a way's rows, in order along it */
  readonly byId = {
    get: (id: number): EditWay[] | undefined => {
      const p = this.p;
      if (!p) return undefined;
      const i = find(p.wayId, id);
      if (i < 0) return undefined;
      const out: EditWay[] = [];
      for (let r = p.wayStart[i]; r < p.wayStart[i + 1]; r++) out.push(this.row(p.wayRows[r]));
      return out;
    },
  };

  /** the road nearest a point within maxD metres of its edge, and the fraction of its way there */
  nearest(x: number, y: number, maxD = 2): { w: EditWay; t: number } | null {
    const p = this.p;
    if (!p) return null;
    let best = -1, bd = Infinity, bs = 0;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const c = find(p.cellKey, (cx + dx) * 65536 + (cy + dy));
      if (c < 0) continue;
      for (let r = p.cellStart[c]; r < p.cellStart[c + 1]; r++) {
        const k = p.cellRows[r], s = p.start[k], hw = p.width[k] / 2;
        for (let i = s; i + 1 < s + p.count[k]; i++) {
          const ax = p.pts[i * 2], ay = p.pts[i * 2 + 1], ex = p.pts[i * 2 + 2] - ax, ey = p.pts[i * 2 + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
          const d = Math.hypot(ax + ex * t - x, ay + ey * t - y) - hw;
          if (d < maxD && d < bd) { bd = d; best = k; bs = p.cum[i] + t * Math.sqrt(l2); }
        }
      }
    }
    if (best < 0) return null;
    const w = this.row(best);
    return { w, t: tAt(w, bs) };
  }

  /** a way's length (m), from its rows */
  wayLength(id: number): number {
    const l = this.byId.get(id);
    if (!l?.length) return 0;
    let len = 0, frac = 0;
    for (const w of l) { len += w.length; frac += w.t1 - w.t0; }
    return frac > 0 ? len / frac : len;
  }

  /** the way's line from fraction t0 to t1, through its rows (local metres) */
  stretch(id: number, t0: number, t1: number): [number, number][] {
    const out: [number, number][] = [];
    for (const w of this.byId.get(id) ?? []) {
      const a = Math.max(t0, w.t0), b = Math.min(t1, w.t1);
      if (b <= a + 1e-6) continue;
      const s0 = sAt(w, a), s1 = sAt(w, b), p = w.pts;
      const push = (x: number, y: number) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - y) > 0.05) out.push([x, y]); };
      push(...pointAt(w, s0));
      for (let i = 0; i < w.cum.length; i++) if (w.cum[i] > s0 && w.cum[i] < s1) push(p[2 * i], p[2 * i + 1]);
      push(...pointAt(w, s1));
    }
    return out;
  }
}

/** the fraction of its way at distance s along a row */
export const tAt = (w: EditWay, s: number) => w.t0 + (w.t1 - w.t0) * (w.length > 0 ? s / w.length : 0);
/** the distance along a row at a fraction of its way */
export const sAt = (w: EditWay, t: number) => Math.max(0, Math.min(w.length, ((t - w.t0) / (w.t1 - w.t0 || 1)) * w.length));

/** the point at distance s along a row */
export function pointAt(w: EditWay, s: number): [number, number] {
  const c = w.cum, p = w.pts;
  let i = 1;
  while (i < c.length - 1 && c[i] < s) i++;
  const f = c[i] > c[i - 1] ? Math.max(0, Math.min(1, (s - c[i - 1]) / (c[i] - c[i - 1]))) : 0;
  return [p[2 * i - 2] + (p[2 * i] - p[2 * i - 2]) * f, p[2 * i - 1] + (p[2 * i + 1] - p[2 * i - 1]) * f];
}

/** a polyline's length (m) */
export function lineLength(q: readonly (readonly [number, number])[]): number {
  let l = 0;
  for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  return l;
}
