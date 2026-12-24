// The minor roads and their surfaces (public/data/v1/ways.json, written by the pipeline's roads stage), for the
// toolbox's surface tool and for showing hand-set surfaces before the next data run bakes them: a ribbon of the new
// surface lies over each road whose hand-set surface differs from what the packs hold.
import * as THREE from 'three';
import { DATA_ROOT } from '../data/manifest';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { SurfaceEdit, SurfaceKind } from './types';

export interface Way {
  id: number;
  /** pipeline class: 4 tertiary, 9 tertiary link, 10 unclassified, 11 residential, 12 living street, 13 service, 14 track */
  cls: number;
  width: number;
  /** texture layer in the packs (pipeline M_*) */
  mat: number;
  /** where the surface came from: 0 OSM tag, 1 classifier, 2 road class, 3 set by hand */
  src: number;
  /** classifier's probability of paved (%), -1 when it did not decide */
  p: number;
  /** centreline x, y, x, y ... (local metres) */
  pts: Float32Array;
  length: number;
}

export const WAY_CLASS: Record<number, string> = { 4: 'tertiary', 9: 'link', 10: 'unclassified', 11: 'residential', 12: 'living street', 13: 'service', 14: 'track' };
export const SURFACES: { k: SurfaceKind; label: string; layer: number }[] = [
  { k: 'asphalt', label: 'Asphalt (as the city\'s)', layer: 1 }, { k: 'asphaltNew', label: 'New asphalt', layer: 0 }, { k: 'asphaltDusty', label: 'Dusty asphalt', layer: 2 },
  { k: 'concrete', label: 'Concrete', layer: 3 }, { k: 'concreteOld', label: 'Old concrete', layer: 4 }, { k: 'pavers', label: 'Block paving', layer: 5 },
  { k: 'dirt', label: 'Laterite', layer: 6 }, { k: 'gravel', label: 'Gravel', layer: 7 },
];
const KIND_OF_MAT: readonly SurfaceKind[] = ['asphaltNew', 'asphalt', 'asphaltDusty', 'concrete', 'concreteOld', 'pavers', 'dirt', 'gravel'];

/** the kind of surface a pack material is */
export function surfaceOfMat(m: number): SurfaceKind {
  return KIND_OF_MAT[m] ?? 'asphalt';
}

const CELL = 60;

export class WayIndex {
  readonly ways = new Map<number, Way>();
  private readonly grid = new Map<number, number[]>();
  loaded = false;
  private loading: Promise<void> | null = null;

  load(): Promise<void> {
    this.loading ??= fetch(DATA_ROOT + 'ways.json').then((r) => {
      if (!r.ok) throw new Error(`ways.json ${r.status}`);
      return r.json() as Promise<{ ways: [number, number, number, number, number, number, number[]][] }>;
    }).then((d) => {
      for (const [id, cls, w, mat, src, p, flat] of d.ways) {
        const pts = new Float32Array(flat.length);
        let x = flat[0], y = flat[1], len = 0;
        pts[0] = x; pts[1] = y;
        for (let i = 2; i + 1 < flat.length; i += 2) {
          const nx = x + flat[i], ny = y + flat[i + 1];
          len += Math.hypot(nx - x, ny - y);
          x = nx; y = ny;
          pts[i] = x; pts[i + 1] = y;
        }
        this.ways.set(id, { id, cls, width: w / 10, mat, src, p, pts, length: len });
        // every cell the centreline passes through
        const seen = new Set<number>();
        for (let i = 0; i + 3 < pts.length; i += 2) {
          const n = Math.max(1, Math.ceil(Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) / (CELL / 2)));
          for (let k = 0; k <= n; k++) {
            const key = cellKey(pts[i] + ((pts[i + 2] - pts[i]) * k) / n, pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * k) / n);
            if (seen.has(key)) continue;
            seen.add(key);
            let l = this.grid.get(key);
            if (!l) this.grid.set(key, (l = []));
            l.push(id);
          }
        }
      }
      this.loaded = true;
    });
    return this.loading;
  }

  /** the minor road nearest a point, within maxD metres of its centreline (plus half its width) */
  nearest(x: number, y: number, maxD = 6): Way | null {
    let best: Way | null = null, bd = Infinity;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const id of this.grid.get((cx + dx) * 65536 + (cy + dy)) ?? []) {
          const w = this.ways.get(id)!;
          const p = w.pts;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], ay = p[i + 1], ex = p[i + 2] - ax, ey = p[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
            const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
            const d = Math.hypot(ax + ex * t - x, ay + ey * t - y) - w.width / 2;
            if (d < maxD && d < bd) { bd = d; best = w; }
          }
        }
      }
    }
    return best;
  }
}

function cellKey(x: number, y: number): number { return Math.floor(x / CELL) * 65536 + Math.floor(y / CELL); }

/** a way's centreline draped on the terrain, as a line (the toolbox's selection) */
export function wayLine(w: Way, terrain: TerrainSampler, lift = 0.6): Float32Array {
  const out: number[] = [];
  const p = w.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 5));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const x = p[i] + ((p[i + 2] - p[i]) * k) / n, y = p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / n;
      out.push(x, terrain.heightAt(x, y) + lift, -y);
    }
  }
  return new Float32Array(out);
}

/**
 * Ribbons of the hand-set surfaces that the packs do not hold yet, as one mesh in the road material (texture layer per
 * vertex). They lie 11 cm above the terrain, over the pipeline's road surface and its decals; the next roads + pack run
 * bakes the surface with its kerbs, drains and markings, and the ribbon is no longer drawn.
 */
export class SurfacePatches {
  readonly mesh: THREE.Mesh;
  count = 0;

  constructor(scene: THREE.Scene, material: THREE.Material, private readonly index: WayIndex, private readonly terrain: TerrainSampler) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.name = 'surfpatch';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
  }

  /** rebuild from the edits (needs the way index loaded) */
  refresh(edits: SurfaceEdit[]): void {
    const pos: number[] = [], col: number[] = [], lay: number[] = [], idx: number[] = [];
    this.count = 0;
    for (const e of edits) {
      const w = this.index.ways.get(e.way);
      const s = SURFACES.find((x) => x.k === e.surface);
      if (!w || !s || surfaceOfMat(w.mat) === e.surface) continue;        // unknown road, or already in the packs
      this.count++;
      const hw = w.width / 2 + 0.15, p = w.pts;
      // points every <= 4 m with the centreline's direction
      const cx: number[] = [], cy: number[] = [];
      for (let i = 0; i + 3 < p.length; i += 2) {
        const n = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 4));
        for (let k = i === 0 ? 0 : 1; k <= n; k++) { cx.push(p[i] + ((p[i + 2] - p[i]) * k) / n); cy.push(p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / n); }
      }
      let prev = -1;
      for (let i = 0; i < cx.length; i++) {
        const a = Math.max(0, i - 1), b = Math.min(cx.length - 1, i + 1);
        let tx = cx[b] - cx[a], ty = cy[b] - cy[a];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        const base = pos.length / 3;
        for (const sd of [1, -1]) {
          const x = cx[i] - ty * hw * sd, y = cy[i] + tx * hw * sd;
          pos.push(x, this.terrain.heightAt(x, y) + 0.11, -y);
          col.push(255, 255, 255); lay.push(s.layer);
        }
        if (prev >= 0) idx.push(prev, prev + 1, base + 1, prev, base + 1, base);     // left, right, next right, next left
        prev = base;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(col, 3, true));
    g.setAttribute('aLayer', new THREE.Uint8BufferAttribute(lay, 1));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.mesh.visible = idx.length > 0;
  }
}
