// The city's roads as the editor picks and edits them: public/data/v1/ways-edit.json (the pipeline's roads stage,
// roads.py write_edit_index; tools/editor/edit_index.py writes it from the last run without a new one). Every road of
// the detail area but the paths, with its OSM way id, class, width, lanes, name and centreline as the stage left it. A
// way the editor cut into stretches is several rows with the same id, each knowing which fraction of the way it is
// (t0..t1), so a stretch is named the same before and after the bake. Loaded the first time a road is clicked.
import { DATA_ROOT } from '../data/manifest';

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

export const ROAD_CLASS = ['Motorway', 'Trunk road', 'Primary road', 'Secondary road', 'Tertiary road', 'Motorway link', 'Trunk link',
  'Primary link', 'Secondary link', 'Tertiary link', 'Unclassified road', 'Residential street', 'Living street', 'Service road', 'Track'];

/** a typical lane width for a class (m): what a lane count makes the width when only the lanes are set (roads.py LANE_W) */
export const LANE_W = (cls: number) => [3.6, 3.5, 3.4, 3.3, 3.2, 3.4, 3.4, 3.3, 3.3, 3.2][cls] ?? 3.0;

const CELL = 60;
type Row = [number, number, number, number, number, number, number, number, number, number[]];

export class RoadIndex {
  readonly rows: EditWay[] = [];
  /** a way's rows in order along it */
  readonly byId = new Map<number, EditWay[]>();
  private readonly grid = new Map<number, number[]>();
  loaded = false;
  private loading: Promise<void> | null = null;

  load(): Promise<void> {
    this.loading ??= fetch(DATA_ROOT + 'ways-edit.json').then((r) => {
      if (!r.ok) throw new Error(`ways-edit.json ${r.status}`);
      return r.json() as Promise<{ names: string[]; ways: Row[] }>;
    }).then((d) => {
      for (const [id, cls, wdm, lanes, flags, nm, t0, t1, mat, flat] of d.ways) {
        const n = flat.length / 2, pts = new Float32Array(flat.length), cum = new Float32Array(n);
        let x = flat[0], y = flat[1];
        pts[0] = x; pts[1] = y;
        for (let i = 1; i < n; i++) {
          const nx = x + flat[2 * i], ny = y + flat[2 * i + 1];
          cum[i] = cum[i - 1] + Math.hypot(nx - x, ny - y);
          x = nx; y = ny;
          pts[2 * i] = x; pts[2 * i + 1] = y;
        }
        const w: EditWay = {
          id, cls, width: wdm / 10, lanes, oneway: !!(flags & 1), bridge: !!(flags & 2), roundabout: !!(flags & 4), edited: !!(flags & 8),
          name: nm >= 0 ? d.names[nm] : null, t0: t0 / 1e4, t1: t1 / 1e4, mat, pts, cum, length: cum[n - 1],
        };
        const k = this.rows.length;
        this.rows.push(w);
        let l = this.byId.get(id);
        if (!l) this.byId.set(id, (l = []));
        l.push(w);
        // every cell its centreline passes through
        const seen = new Set<number>();
        for (let i = 0; i + 3 < pts.length; i += 2) {
          const m = Math.max(1, Math.ceil(Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) / (CELL / 2)));
          for (let j = 0; j <= m; j++) {
            const key = cellKey(pts[i] + ((pts[i + 2] - pts[i]) * j) / m, pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * j) / m);
            if (seen.has(key)) continue;
            seen.add(key);
            let c = this.grid.get(key);
            if (!c) this.grid.set(key, (c = []));
            c.push(k);
          }
        }
      }
      for (const l of this.byId.values()) l.sort((a, b) => a.t0 - b.t0);
      this.loaded = true;
    });
    return this.loading;
  }

  /** the road nearest a point within maxD metres of its edge, and the fraction of its way there */
  nearest(x: number, y: number, maxD = 2): { w: EditWay; t: number } | null {
    let best: EditWay | null = null, bd = Infinity, bs = 0;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const k of this.grid.get((cx + dx) * 65536 + (cy + dy)) ?? []) {
          const w = this.rows[k], p = w.pts;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
            const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
            // (the narrower of two overlapping roads wins at its middle: a lane joining a main road)
            const d = Math.hypot(ax + ex * t - x, ay + ey * t - y) - w.width / 2;
            if (d < maxD && d < bd) { bd = d; best = w; bs = w.cum[i / 2] + t * Math.sqrt(l2); }
          }
        }
      }
    }
    return best ? { w: best, t: tAt(best, bs) } : null;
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

function cellKey(x: number, y: number): number { return Math.floor(x / CELL) * 65536 + Math.floor(y / CELL); }
