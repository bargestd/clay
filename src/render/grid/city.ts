// The high-voltage grid in the city: the Power Lines whose pole is the steel lattice tower (src/render/powerLines.ts hands them
// over; the editor's tool and rows are the power lines' own, src/editor/modules/powerLines.tsx), drawn by PowerGrid as the
// playground draws them (playground/grid.html). What they are made of, picked by and stopped by is Rust (wasm/accra-grid);
// this turns a saved line into its records.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import type { PowerLinePlace } from '../powerLines';
import type { LocalLights } from '../lights';
import type { SharedUniforms } from '../materials';
import { PowerGrid } from './index';
import { yard_rect } from '../../wasm/grid/accra_grid';
import { GridBook, LINE_DEFAULT, TOWERS, YARD_DEFAULT, type GridLine, type NodeOwn, type Pt, type TowerKind, type Yard } from './doc';

/** what a line of towers has besides its nodes and height, as a saved line keeps it: only what is not LINE_DEFAULT's */
export type TowerLook = Partial<Omit<GridLine, 'id' | 'name' | 'pts' | 'gaps' | 'hidden'>>;
/** a foot's bays (m): a tower is made taller or shorter by them */
const BAY = 3;
/** two nodes either side of a gap this near stand on one tower (src/gen/place/lines.ts ONE_POLE) */
const ONE = 0.5;

/** the tower a line has: its own, or what a line saved before 27 Dec 2026 says of its wires (how many, how arranged) */
export function towerOf(l: { grid?: TowerLook; arrange?: string; wires?: number }): TowerKind {
  const n = l.wires ?? 6;
  return l.grid?.tower ?? (l.arrange === 'horizontal' ? 'delta' : n <= 3 ? 'triangle' : n > 6 ? 'multi' : 'three');
}
/** how many bays more or fewer a tower of this height has, or as the line needs (undefined): its height left as the kind's */
export const baysOf = (tower: TowerKind, height: number): number | undefined => {
  const n = Math.round((height - TOWERS[tower].height_m) / BAY);
  return n ? Math.max(-2, Math.min(6, n)) : undefined;
};

/** a saved line as the grid takes it */
export function gridLine(l: PowerLinePlace): GridLine {
  const tower = towerOf(l), bays = baysOf(tower, l.height), own: Record<number, NodeOwn> = {}, pts: Pt[] = [], gaps: number[] = [];
  const q = (l.pts ?? [[l.x, l.y]]) as Pt[], had = l.grid?.own ?? {};
  q.forEach(([x, y], i) => {
    const p = pts[pts.length - 1];
    // (a line broken apart at a node: its two ends stand on one tower until one is dragged away)
    if (p && l.gaps?.includes(i - 1) && Math.hypot(p[0] - x, p[1] - y) < ONE) { gaps.splice(gaps.indexOf(pts.length - 1), 1); return; }
    const o: NodeOwn = { ...(bays === undefined ? {} : { steps: bays }), ...had[i] };
    if (Object.keys(o).length) own[pts.length] = o;
    pts.push([x, y]);
    if (l.gaps?.includes(i)) gaps.push(pts.length - 1);
  });
  return { ...LINE_DEFAULT, ...l.grid, tower, id: l.id, name: l.name ?? '', pts, gaps, own, hidden: !!l.hidden };
}

/** a substation as world.json keeps it (`substations`): only what is not YARD_DEFAULT's. What is about it (walls, fences, gates) and
 *  under it is the game's own, each marked with its id (WallLine.yard, GatePlace.yard, SurfArea.yard) */
export type SubstationPlace = Partial<Omit<Yard, 'bounds' | 'wall' | 'ground'>> & { id: string; at: Pt };
export const fullYard = (s: SubstationPlace): Yard => ({ ...structuredClone(YARD_DEFAULT), ...structuredClone(s), wall: 'none', ground: 'earth', bounds: null });

export class CityGrid {
  readonly grid: PowerGrid;
  /** steps with every change: the game's collision reads solid() again */
  version = 0;
  /** where the grid's lights go (Quality.lights): the red lamps on the tops */
  lights: LocalLights | null = null;
  private readonly book: GridBook;
  private ids: string[] = [];
  private yardIds: string[] = [];
  private loaded = false;

  constructor(scene: THREE.Scene, shared: SharedUniforms, q: Quality, ground: (x: number, y: number) => number) {
    this.grid = new PowerGrid(scene, shared, q);
    this.grid.ground = ground;
    this.book = new GridBook({ ground, changed: () => this.write() });
  }
  async load(renderer: THREE.WebGLRenderer): Promise<this> { await this.grid.load(renderer); this.loaded = true; this.writeYards(); return this; }

  /** every line of towers, all of them each time */
  set(list: readonly PowerLinePlace[]): void { this.book.lines = list.map(gridLine); this.write(); }
  /** every substation, all of them each time */
  setYards(list: readonly SubstationPlace[]): void { this.book.yards = list.map(fullYard); this.writeYards(); }
  /** the ground under them changed */
  rebuild(): void { if (this.book.yards.length) this.writeYards(); else if (this.book.lines.length) this.write(); }
  private writeYards(): void {
    if (!this.loaded) return;
    const y = this.book.yardRecords(), wait = this.grid.setYards(y.recs, y.big);
    this.yardIds = y.of;
    // (the lines after them: an end by a gantry is pulled to it)
    this.write();
    if (wait) void wait.then(() => this.write()).catch((e: unknown) => console.error('the grid\'s transformers', e));
  }
  private write(): void {
    if (!this.loaded) return;
    const r = this.book.records(this.grid.gates()), l = (this.ids = r.of.map((o) => o.id), this.grid.setLines(r.recs, r.ground), this.grid.lights());
    this.lights?.set('grid', l.length ? l : null);
    this.version++;
  }
  solid(): Float32Array { return this.grid.solids(); }
  /** the line whose tower or wire a ray meets first, as PowerLines.lineAt */
  lineAt(ray: THREE.Ray): { id: string; distance: number; tight: boolean; wire?: boolean } | null {
    const o = ray.origin, d = ray.direction, h = this.grid.pick(o.x, o.y, o.z, d.x, d.y, d.z);
    return h.length && this.ids[h[2]] ? { id: this.ids[h[2]], distance: h[0], tight: h[1] > 0, ...(h[3] < 0 ? { wire: true } : {}) } : null;
  }
  /** what stands in a substation a ray meets first: whose, and which part (doc.ts partName) */
  yardAt(ray: THREE.Ray): { id: string; part: number; distance: number } | null {
    const o = ray.origin, d = ray.direction, h = this.grid.pickYard(o.x, o.y, o.z, d.x, d.y, d.z);
    return h.length && this.yardIds[h[1]] ? { id: this.yardIds[h[1]], part: h[2], distance: h[0] } : null;
  }
  /** the box round one, or round a part of it (three's axes: least, most) */
  boxOf(id: string, part = -1): Float32Array { const k = this.yardIds.indexOf(id); return k < 0 ? new Float32Array(0) : this.grid.yardBox(k, part); }
  /** what stands in a substation: where (east, north), how it is turned (radians from east), its gear and its part */
  things(id: string): { x: number; y: number; turn: number; gear: number; part: number }[] {
    const k = this.yardIds.indexOf(id), t = this.grid.things(), o = [];
    for (let i = 0; i < t.length; i += 6) if (t[i + 5] === k) o.push({ x: t[i], y: t[i + 1], turn: t[i + 2], gear: t[i + 3], part: t[i + 4] });
    return o;
  }
  /** what a line's towers and spans came to: each tower's height (m), each span's least clearance */
  told(id: string): { heights: number[]; clear: number[] } | null {
    const at = this.ids.indexOf(id);
    if (at < 0) return null;
    const t = this.grid.towers(), c = this.grid.clearances(), heights: number[] = [];
    let from = 0;
    for (const l of this.book.lines) { if (l.hidden) continue; if (l.id === id) break; from += Math.max(0, l.pts.length - 1); }
    for (let i = 0; i < t.length; i += 12) if (t[i + 7] === at) heights.push(t[i + 9]);
    return { heights, clear: Array.from(c.slice(from, from + Math.max(0, heights.length - 1))) };
  }
  /** how far a substation reaches in its own frame (least right and forward, most right and forward), then the floor under what
   *  stands in it, the same way; before it is placed as after */
  reach(s: SubstationPlace): { rect: number[]; floor: number[] } {
    const b = new GridBook({ ground: () => 0, changed: () => {} });
    b.yards = [{ ...fullYard(s), hidden: false }];
    const r = Array.from(yard_rect(b.yardRecords().recs));
    return { rect: r.slice(0, 4), floor: r.slice(4, 8) };
  }
  update(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer): void { this.grid.update(camera, renderer); }
}
