// The high-voltage grid as it is edited and saved: lines of lattice towers. One set of functions for the hand, the page and an
// agent (src/render/lights/doc.ts is the pattern): place, set, remove, duplicate, undo, save. A line is a path of nodes, a tower on each,
// as the city's other power lines are (src/data/powerLines.ts, whose "steel lattice pylon" these are): `pts`, `gaps`.
// Lengths in metres, places on the map's axes (east, north).

import type { GatePlace, WallLine } from '../../data/worldEdits';
import { packLook } from '../kit/gateLook';
import { WALL_MAT } from '../../gen/wallStyles';

export type Pt = [number, number];
export type TowerKind = 'three' | 'triangle' | 'delta' | 'multi' | 'cable' | 'low' | 'terminal';
/** in wasm/accra-grid Shape's order; what stands in Accra: docs/research/power-grid */
export const TOWERS: Record<TowerKind, { shape: number; label: string; height_m: number; span_m: number; wires: string }> = {
  three: { shape: 0, label: 'Three arms a side', height_m: 38, span_m: 330, wires: 'two circuits' },
  triangle: { shape: 1, label: 'Slim, arms by turns', height_m: 35, span_m: 280, wires: 'one circuit' },
  delta: { shape: 2, label: 'Wide, all on one level', height_m: 36, span_m: 380, wires: 'one circuit' },
  multi: { shape: 3, label: 'Tall, six levels', height_m: 45, span_m: 260, wires: 'four circuits' },
  low: { shape: 8, label: 'Low and narrow, 33 kV', height_m: 22.5, span_m: 170, wires: 'two circuits' },
  terminal: { shape: 7, label: 'Low 33 kV, wires go underground', height_m: 19, span_m: 150, wires: 'two circuits, into the ground' },
  cable: { shape: 4, label: 'Tall, wires go underground', height_m: 45, span_m: 260, wires: 'four circuits, into the ground' },
};
export type Volts = 161 | 330 | 33;
const SIZE: Record<Volts, number> = { 161: 0, 330: 1, 33: 2 };

/** a node's own: another tower than the line's, its foot in 3 m steps, a stout tower or not (unset: as the line needs) */
export interface NodeOwn { tower?: TowerKind; steps?: number; stout?: boolean }
export interface GridLine {
  id: string; name: string; pts: Pt[]; gaps: number[]; tower: TowerKind; kv: Volts;
  /** two wires side by side for each phase */
  twin: boolean;
  /** 0 new, 1 old: rust, faded paint */
  age: number;
  /** red lamps on the tops */
  lamps: boolean;
  /** the least the wires hang over the ground; the towers' feet grow until they do */
  clearance_m: number;
  /** how slack the wires hang, 1 as built */
  slack: number;
  own: Record<number, NodeOwn>;
  hidden: boolean;
}
export const LINE_DEFAULT: Omit<GridLine, 'id' | 'pts'> = { name: '', gaps: [], tower: 'three', kv: 161, twin: false, age: 0.35, lamps: false, clearance_m: 8, slack: 1, own: {}, hidden: false };

/** in wasm/accra-grid gear.rs Gear's order: what can stand in a yard */
export const GEAR = ['Transformer, finned, 161 kV', 'Transformer, fan-cooled, 161 kV', 'Transformer, small, 33/11 kV', 'Circuit breaker, 161 kV', 'Circuit breaker, 33 kV', 'Disconnector, 161 kV', 'Disconnector, 33 kV', 'Current transformers, 161 kV', 'Current transformers, 33 kV',
  'Surge arresters, 161 kV', 'Surge arresters, 33 kV', 'Busbar posts, 161 kV', 'Busbar posts, 33 kV', 'Control cabinet', 'Wooden cable pole', 'Cable ends', 'Floodlight', 'Gantry, 161 kV', 'Gantry, 33 kV', 'Control building', 'Fire wall', 'Cable trench', 'Gatehouse', 'Oil pit about a transformer', 'Yard lamp, two heads', 'Fire wall, low'] as const;
/** a part of a yard: its column * 32 + one of these (yard.rs PARTS) */
export const PARTS = ['Gantry', 'Line surge arresters', 'Line current transformers', 'Line disconnector', 'Line breaker', 'Busbar disconnector', 'Busbar posts', 'Transformer disconnector', 'Transformer breaker', 'Transformer current transformers', 'Transformer surge arresters', 'Transformer',
  'Cables out', 'Fire wall', 'Control building', 'Floodlight', 'Control cabinet', 'Cable trench', 'Cables in', 'Cable pole', 'Busbar posts, last', 'Added', 'Oil pit', 'Cables out, low side'] as const;
export const partName = (p: number): string => `${PARTS[p % 32]}${[14, 17, 20].includes(p % 32) ? '' : ` ${(p >> 5) + 1}`}`;
export type Transformer = 'fins' | 'fans' | 'small';
/** a part's own: gone, or moved from where the layout puts it (its yard's frame, m; degrees) */
export interface PartOwn { hidden?: boolean; right?: number; forward?: number; turn_deg?: number }
export interface Added { gear: number; right: number; forward: number; turn_deg: number }
/** what stands about a yard, in its own frame ([right, forward]): the game's own drawn walls and gates (src/data/worldEdits.ts); a
 *  gate's `out_deg` the way it faces, counterclockwise from the yard's right */
export interface Bounds { walls: Omit<WallLine, 'id'>[]; gates: (Omit<GatePlace, 'id' | 'x' | 'y' | 'hd'> & { at: Pt; out_deg: number })[] }
export interface Yard {
  id: string; name: string;
  /** its middle on the busbars, and the way its busbars run (degrees counterclockwise from east); lines come in on their left */
  at: Pt; turn_deg: number;
  kv: 161 | 33; lines: number; transformers: number; transformer: Transformer;
  /** 33 kV alone. `rows`: each line down through the busbars to a transformer; `sides`: bays on both sides of the busbars, all by
   *  cable, the transformers in a pen apart (Tabora No. 2 as it stands) */
  layout: 'rows' | 'sides';
  /** laid out in `sides`: how far the transformers' pen is moved from where the layout has it, and turned */
  pen_at: Pt; pen_turn_deg: number;
  /** its lines come out of the ground, not over a gantry */
  cables: boolean;
  fire_walls: boolean;
  building: 'none' | 'left' | 'right'; building_m: Pt;
  floodlights: boolean; age: number;
  /** the transformers' paint, '' as they come */
  paint: string;
  /** what is about it and under it; in the game its walls and ground are the game's own */
  wall: 'none' | 'block' | 'mesh';
  /** walls, fences and gates of its own in place of `wall`'s rectangle, in its frame */
  bounds: Bounds | null;
  ground: 'gravel' | 'earth' | 'concrete';
  own: Record<number, PartOwn>; added: Added[];
  hidden: boolean;
}
export const YARD_DEFAULT: Omit<Yard, 'id' | 'at'> = { name: '', turn_deg: 0, kv: 161, lines: 2, transformers: 2, transformer: 'fins', layout: 'rows', pen_at: [0, 0], pen_turn_deg: 0, cables: false, fire_walls: true, building: 'right', building_m: [14, 9], floodlights: true, age: 0.35, paint: '', wall: 'mesh', bounds: null, ground: 'gravel', own: {}, added: [], hidden: false };
export interface SavedGrid { version: 1; yards?: (Partial<Yard> & { at: Pt; id: string })[]; lines: (Partial<GridLine> & { pts: Pt[]; id: string })[] }

interface Field { what: string; type: 'number' | 'choice' | 'on/off' | 'text' | 'points' | 'point' | 'own'; whole?: boolean; range?: [number, number]; of?: readonly (string | number)[] }
export const LINE_FIELDS: Record<Exclude<keyof GridLine, 'id'>, Field> = {
  name: { what: 'Its name in the lists', type: 'text' },
  pts: { what: 'Where its towers stand, in order: [east, north] in metres', type: 'points' },
  gaps: { what: 'Nodes no wire goes on from', type: 'own' },
  tower: { what: 'The kind of tower', type: 'choice', of: Object.keys(TOWERS) },
  kv: { what: 'Its voltage (kV): the length of the insulators, the wires', type: 'choice', of: [161, 330, 33] },
  twin: { what: 'Two wires side by side for each phase', type: 'on/off' },
  age: { what: '0 new, 1 old and rusty', type: 'number', range: [0, 1] },
  lamps: { what: 'Red lamps on the tops', type: 'on/off' },
  clearance_m: { what: 'The least the wires hang over the ground (m)', type: 'number', range: [4, 25] },
  slack: { what: 'How slack the wires hang, 1 as built', type: 'number', range: [0.4, 2.5] },
  own: { what: 'What one tower has of its own, by its node: { 2: { tower, steps (-2 to 6, 3 m each), stout } }', type: 'own' },
  hidden: { what: 'Not drawn', type: 'on/off' },
};

export const YARD_FIELDS: Record<Exclude<keyof Yard, 'id'>, Field> = {
  name: { what: 'Its name in the lists', type: 'text' },
  at: { what: 'Where it stands: [east, north] in metres, its middle on the busbars', type: 'point' },
  turn_deg: { what: 'The way its busbars run, degrees counterclockwise from east; its lines come in on their left', type: 'number', range: [-360, 360] },
  kv: { what: 'Its high voltage: 161 (tall, open, big transformers) or 33 (small, as in a neighbourhood)', type: 'choice', of: [161, 33] },
  lines: { what: 'How many lines come in, one a column', type: 'number', range: [0, 12], whole: true },
  transformers: { what: 'How many transformers', type: 'number', range: [0, 8], whole: true },
  transformer: { what: 'fins or fans (12 m, 161 kV) or small (5 m, 33/11 kV)', type: 'choice', of: ['fins', 'fans', 'small'] },
  layout: { what: '33 kV alone. rows: each line runs down to a transformer; sides: bays on both sides of the busbars, by cable, the transformers in a pen apart', type: 'choice', of: ['rows', 'sides'] },
  pen_at: { what: 'Laid out in sides: the transformers\' pen moved [right, forward] (m)', type: 'point', range: [-60, 60] },
  pen_turn_deg: { what: 'Laid out in sides: the pen turned (degrees)', type: 'number', range: [-180, 180] },
  cables: { what: 'Its lines come up out of the ground, not over a gantry', type: 'on/off' },
  fire_walls: { what: 'A wall between each two transformers', type: 'on/off' },
  building: { what: 'The control building: on which side, or none', type: 'choice', of: ['none', 'left', 'right'] },
  building_m: { what: 'The control building\'s length and depth (m)', type: 'point', range: [4, 40] },
  floodlights: { what: 'A floodlight at each corner', type: 'on/off' },
  age: { what: '0 new, 1 old and rusty', type: 'number', range: [0, 1] },
  paint: { what: 'The transformers\' paint, #rrggbb, or \'\' as they come', type: 'text' },
  wall: { what: 'What is about it', type: 'choice', of: ['none', 'block', 'mesh'] },
  bounds: { what: 'Walls, fences and gates of its own in its frame, in place of `wall`: { walls: [{ pts, h, mat, colour }], gates: [{ at, out_deg, w, h, look, colour }] }', type: 'own' },
  ground: { what: 'What is under it', type: 'choice', of: ['gravel', 'earth', 'concrete'] },
  own: { what: 'What a part has of its own, by its number (setParts): { 11: { hidden, right, forward, turn_deg } }', type: 'own' },
  added: { what: 'Things of its own: [{ gear (its place in describe().gear), right, forward, turn_deg }]', type: 'own' },
  hidden: { what: 'Not drawn', type: 'on/off' },
};

/** a yard's walls, fences and gates as the game keeps them, on the map: its own, or a rectangle `rect` (PowerGrid.rects) about it
 *  with a gate by its left corner on the side its lines come over */
export function boundary(y: Yard, rect: ArrayLike<number>): { walls: WallLine[]; gates: GatePlace[] } {
  const a = (y.turn_deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = ([u, v]: Pt): Pt => [y.at[0] + c * u - s * v, y.at[1] + s * u + c * v];
  const [u0, v0, u1, v1] = Array.from(rect), ring: Pt[] = [[u0, v1], [u1, v1], [u1, v0], [u0, v0], [u0, v1]];
  const b: Bounds = y.bounds ?? (y.wall === 'none' ? { walls: [], gates: [] } : y.wall === 'mesh' ? { walls: [{ pts: ring, h: 2.4, mat: WALL_MAT.chain, gate: 5, gateAt: 5.5, barb: 3 }], gates: [] }
    : { walls: [{ pts: ring, h: 2.4, mat: WALL_MAT.panel, colour: '#b87a42' }], gates: [{ at: [u0 + 5.5, v1], out_deg: 90, w: 5, h: 2.2, look: packLook({ body: 10, top: 0, crest: 0, single: false, door: 0, slide: false }), colour: '#5a3326' }] });
  return { walls: b.walls.map((w, i) => ({ ...w, id: `${y.id}-wall-${i + 1}`, pts: w.pts.map(at) })),
    gates: b.gates.map(({ at: p, out_deg, ...g }, i) => { const [x, yy] = at(p); return { ...g, id: `${y.id}-gate-${i + 1}`, x, y: yy, hd: (((90 - y.turn_deg - out_deg) % 360) + 360) % 360 }; }) };
}

export interface Wrote { ok: boolean; ids: string[]; refused: string[]; adjusted: string[] }
export interface GridHost { ground(x: number, y: number): number; changed(): void }
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** how near a gantry a line's end is taken for it (m) */
const SNAP = 9;

export class GridBook {
  lines: GridLine[] = [];
  yards: Yard[] = [];
  private readonly past: string[] = [];
  private readonly ahead: string[] = [];
  /** writes go into the step already open (a drag, a slider held) */
  held = false;
  constructor(private readonly host: GridHost) {}

  describe(): Record<string, unknown> { return clone({ line: LINE_FIELDS, towers: TOWERS, yard: YARD_FIELDS, gear: GEAR, parts: 'a part is its column * 32 + ' + PARTS.map((p, i) => `${i} ${p}`).join(', ') }); }
  get(id: string): GridLine | null { return this.lines.find((l) => l.id === id) ?? null; }
  list(): GridLine[] { return clone(this.lines); }

  place(list: (Partial<GridLine> & { pts: Pt[] })[]): Wrote {
    const out: Wrote = { ok: true, ids: [], refused: [], adjusted: [] }, made: GridLine[] = [];
    list.forEach((raw, i) => {
      const where = `line ${i + 1}`, { id, ...o } = raw;
      if (!Array.isArray(o.pts) || o.pts.length < 1) { out.refused.push(`${where}: pts is needed: [[east, north], ...] in metres`); return; }
      if (id !== undefined && (this.get(id) || made.some((m) => m.id === id))) { out.refused.push(`${where}: the id '${id}' is taken`); return; }
      let n = 1;
      while (this.get(`line-${n}`) || made.some((m) => m.id === `line-${n}`)) n++;
      const own = id ?? `line-${n}`;
      made.push({ id: own, ...clone(LINE_DEFAULT), name: `Line ${n}`, ...this.check(o, where, out) } as unknown as GridLine);
    });
    return this.done(out, () => { this.lines.push(...made); out.ids = made.map((m) => m.id); });
  }
  set(list: (Partial<GridLine> & { id: string })[]): Wrote {
    const out: Wrote = { ok: true, ids: [], refused: [], adjusted: [] }, todo: (() => void)[] = [];
    for (const { id, ...o } of list) {
      const l = this.get(id);
      if (!l) { out.refused.push(`no line '${id}'. list() has their ids`); continue; }
      const v = this.check(o, id, out);
      out.ids.push(id);
      todo.push(() => { Object.assign(l, v); if (v.pts) this.fit(l); });
    }
    return this.done(out, () => todo.forEach((f) => f()));
  }
  getYard(id: string): Yard | null { return this.yards.find((y) => y.id === id) ?? null; }
  listYards(): Yard[] { return clone(this.yards); }
  placeYards(list: (Partial<Yard> & { at: Pt })[]): Wrote {
    const out: Wrote = { ok: true, ids: [], refused: [], adjusted: [] }, made: Yard[] = [];
    list.forEach((raw, i) => {
      const where = `yard ${i + 1}`, { id, ...o } = raw, free = (k: string): boolean => !this.getYard(k) && !made.some((m) => m.id === k);
      if (!o.at) { out.refused.push(`${where}: at is needed: [east, north] in metres`); return; }
      if (id !== undefined && !free(id)) { out.refused.push(`${where}: the id '${id}' is taken`); return; }
      let n = 1;
      while (!free(`yard-${n}`)) n++;
      made.push({ id: id ?? `yard-${n}`, ...clone(YARD_DEFAULT), name: `Substation ${n}`, ...this.check(o, where, out, YARD_FIELDS) } as Yard);
    });
    return this.done(out, () => { this.yards.push(...made); out.ids = made.map((m) => m.id); });
  }
  setYards(list: (Partial<Yard> & { id: string })[]): Wrote {
    const out: Wrote = { ok: true, ids: [], refused: [], adjusted: [] }, todo: (() => void)[] = [];
    for (const { id, ...o } of list) {
      const y = this.getYard(id);
      if (!y) { out.refused.push(`no yard '${id}'. listYards() has their ids`); continue; }
      const v = this.check(o, id, out, YARD_FIELDS);
      out.ids.push(id);
      todo.push(() => Object.assign(y, v));
    }
    return this.done(out, () => todo.forEach((f) => f()));
  }
  /** what parts of a yard have of their own (null: nothing of it any more); an added thing is moved in `added` */
  setParts(id: string, parts: number[], o: { [K in keyof PartOwn]: PartOwn[K] | null }): Wrote {
    const out: Wrote = { ok: true, ids: [id], refused: [], adjusted: [] }, y = this.getYard(id);
    if (!y) out.refused.push(`no yard '${id}'`);
    else for (const p of parts) if (p % 32 >= PARTS.length || (p % 32 === 21 && !y.added[(p >> 5) - Object.keys(y.own).length])) out.refused.push(`${id}: no part ${p}`);
    return this.done(out, () => { for (const p of parts) {
      if (p % 32 === 21) { const k = (p >> 5) - Object.keys(y!.own).length, a = y!.added[k]; if (o.hidden) { y!.added.splice(k, 1); continue; } a.right = o.right ?? a.right; a.forward = o.forward ?? a.forward; a.turn_deg = o.turn_deg ?? a.turn_deg; continue; }
      const c = { ...y!.own[p], ...o } as Record<string, unknown>; for (const k of Object.keys(c)) if (!c[k]) delete c[k]; if (Object.keys(c).length) y!.own[p] = c as PartOwn; else delete y!.own[p]; } });
  }
  addThing(id: string, a: Partial<Added> & { gear: number }): Wrote {
    const out: Wrote = { ok: true, ids: [id], refused: [], adjusted: [] }, y = this.getYard(id);
    if (!y) out.refused.push(`no yard '${id}'`);
    if (!GEAR[a.gear] || a.gear === 17) out.refused.push(`gear: 0 to ${GEAR.length - 1}, but 17 (a 161 kV gantry comes with a line)`);
    return this.done(out, () => { y!.added.push({ right: 0, forward: 0, turn_deg: 0, ...a }); });
  }
  removeYards(ids: string[]): Wrote {
    const out: Wrote = { ok: true, ids, refused: ids.filter((i) => !this.getYard(i)).map((i) => `no yard '${i}'`), adjusted: [] };
    return this.done(out, () => { this.yards = this.yards.filter((y) => !ids.includes(y.id)); });
  }
  duplicateYards(ids: string[]): Wrote {
    return this.placeYards(ids.flatMap((i) => { const y = this.getYard(i); if (!y) return []; const { id: _, ...o } = clone(y); return [{ ...o, name: `${y.name} copy`, at: [y.at[0] + 60, y.at[1] - 60] as Pt }]; }));
  }
  /** the yards as wasm takes them (yard.rs HEAD, EDIT) */
  yardRecords(): { recs: Float32Array; of: string[]; big: boolean } {
    const show = this.yards.filter((y) => !y.hidden), r: number[] = [], D = Math.PI / 180;
    for (const y of show) {
      const own = Object.entries(y.own);
      r.push(...y.at, this.host.ground(...y.at), y.turn_deg * D, y.kv === 161 ? 0 : y.layout === 'sides' ? 2 : 1, y.lines, y.transformers, ['fins', 'fans', 'small'].indexOf(y.transformer), y.cables ? 1 : 0, y.fire_walls ? 1 : 0, y.building === 'none' ? 0 : y.building === 'right' ? 1 : -1, ...y.building_m, y.floodlights ? 1 : 0, y.age,
        /^#[0-9a-f]{6}$/i.test(y.paint) ? parseInt(y.paint.slice(1), 16) : -1, ...y.pen_at, y.pen_turn_deg * D, own.length + y.added.length);
      for (const [p, o] of own) r.push(Number(p), o.hidden ? 1 : 0, o.right ?? 0, o.forward ?? 0, (o.turn_deg ?? 0) * D);
      for (const a of y.added) r.push(-1 - a.gear, 0, a.right, a.forward, a.turn_deg * D);
    }
    return { recs: new Float32Array(r), of: show.map((y) => y.id), big: show.some((y) => y.transformer !== 'small' || y.added.some((a) => a.gear < 2)) };
  }

  /** what towers of a line have of their own (null: nothing of it any more) */
  setTowers(id: string, nodes: number[], o: { [K in keyof NodeOwn]: NodeOwn[K] | null }): Wrote {
    const out: Wrote = { ok: true, ids: [id], refused: [], adjusted: [] }, l = this.get(id);
    if (!l) out.refused.push(`no line '${id}'`);
    else for (const n of nodes) if (!(n in l.pts)) out.refused.push(`${id}: no tower ${n}; it has ${l.pts.length}`);
    if (o.tower && !TOWERS[o.tower]) out.refused.push(`tower: one of ${Object.keys(TOWERS).join(', ')}`);
    return this.done(out, () => { for (const n of nodes) { const c = { ...l!.own[n], ...o } as Record<string, unknown>; for (const k of Object.keys(c)) if (c[k] === null || c[k] === undefined) delete c[k]; if (Object.keys(c).length) l!.own[n] = c as NodeOwn; else delete l!.own[n]; } });
  }
  /** a tower more on a line, before node `at` (the end: pts.length) */
  addTower(id: string, at: number, p: Pt): Wrote {
    const out: Wrote = { ok: true, ids: [id], refused: [], adjusted: [] }, l = this.get(id);
    if (!l) out.refused.push(`no line '${id}'`);
    return this.done(out, () => { l!.own = Object.fromEntries(Object.entries(l!.own).map(([k, v]) => [Number(k) >= at ? Number(k) + 1 : k, v])); l!.gaps = l!.gaps.map((g) => (g >= at ? g + 1 : g)); l!.pts.splice(at, 0, p); });
  }
  removeTowers(id: string, nodes: number[]): Wrote {
    const out: Wrote = { ok: true, ids: [id], refused: [], adjusted: [] }, l = this.get(id);
    if (!l) out.refused.push(`no line '${id}'`);
    return this.done(out, () => {
      const keep = l!.pts.map((_, i) => i).filter((i) => !nodes.includes(i));
      if (!keep.length) { this.lines = this.lines.filter((x) => x !== l); return; }
      l!.own = Object.fromEntries(keep.flatMap((i, k) => (l!.own[i] ? [[k, l!.own[i]]] : [])));
      l!.gaps = l!.gaps.flatMap((g) => (keep.includes(g) ? [keep.indexOf(g)] : []));
      l!.pts = keep.map((i) => l!.pts[i]);
    });
  }
  remove(ids: string[]): Wrote {
    const out: Wrote = { ok: true, ids, refused: ids.filter((i) => !this.get(i)).map((i) => `no line '${i}'`), adjusted: [] };
    return this.done(out, () => { this.lines = this.lines.filter((l) => !ids.includes(l.id)); });
  }
  duplicate(ids: string[]): Wrote {
    return this.place(ids.flatMap((i) => { const l = this.get(i); if (!l) return []; const { id: _, ...o } = clone(l); return [{ ...o, name: `${l.name} copy`, pts: o.pts.map(([x, y]) => [x + 25, y + 25] as Pt) }]; }));
  }

  save(): SavedGrid {
    return clone({ version: 1, ...(this.yards.length && { yards: this.yards.map((y) => Object.fromEntries(Object.entries(y).filter(([k, v]) => k === 'id' || k === 'at' || k === 'name' || !same(v, (YARD_DEFAULT as Record<string, unknown>)[k])))) as SavedGrid['yards'] }), lines: this.lines.map((l) => Object.fromEntries(Object.entries(l).filter(([k, v]) => k === 'id' || k === 'pts' || k === 'name' || !same(v, (LINE_DEFAULT as Record<string, unknown>)[k]))) as SavedGrid['lines'][0]) });
  }
  load(s: SavedGrid): void {
    if (s?.version !== 1) throw new Error(`a grid saved as version ${s?.version}: this reads version 1`);
    this.lines = clone(s.lines).map((l) => ({ ...clone(LINE_DEFAULT), ...l }) as GridLine);
    this.yards = clone(s.yards ?? []).map((y) => ({ ...clone(YARD_DEFAULT), ...y }) as Yard);
    this.host.changed();
  }
  undo(): boolean { return this.swap(this.past, this.ahead); }
  redo(): boolean { return this.swap(this.ahead, this.past); }

  /** the lines as wasm takes them: line.rs HEAD and NODE, each span's ground. A line's end by a yard's gantry (`gates`, PowerGrid.gates)
   *  is that gantry: its wires go to its beam and no tower stands there */
  records(gates: Float32Array = new Float32Array(0)): { recs: Float32Array; ground: Float32Array; of: { id: string; n: number }[] } {
    const show = this.lines.filter((l) => !l.hidden), recs: number[] = [], ground: number[] = [];
    for (const l of show) {
      recs.push(l.pts.length, TOWERS[l.tower].shape, SIZE[l.kv], l.twin ? 1 : 0, l.age, l.lamps ? 1 : 0, l.clearance_m, l.slack);
      const last = l.pts.length - 1, ends = l.pts.map(([x, y], i) => {
        if (last < 1 || (i && i !== last)) return null;
        for (let g = 0; g < gates.length; g += 6) if (Math.hypot(gates[g] - x, gates[g + 1] - y) < SNAP) {
          const o = l.pts[i ? i - 1 : 1], head = i ? Math.atan2(y - o[1], x - o[0]) : Math.atan2(o[1] - y, o[0] - x), t = gates[g + 2];
          return { x: gates[g], y: gates[g + 1], turn: Math.cos(head - t) < 0 ? t + Math.PI : t, kind: gates[g + 3] };
        }
        return null;
      }), pts = l.pts.map((p, i): Pt => (ends[i] ? [ends[i]!.x, ends[i]!.y] : p));
      pts.forEach(([x, y], i) => {
        const o = l.own[i] ?? {}, e = ends[i];
        recs.push(x, y, this.host.ground(x, y), e ? e.kind : o.tower ? TOWERS[o.tower].shape : -1, o.stout === undefined ? -1 : o.stout ? 1 : 0, o.steps ?? -99, l.gaps.includes(i) ? 1 : 0, e?.turn ?? 0);
        const b = pts[i + 1];
        if (b) for (let k = 0; k < 17; k++) ground.push(this.host.ground(x + ((b[0] - x) * k) / 16, y + ((b[1] - y) * k) / 16));
      });
    }
    return { recs: new Float32Array(recs), ground: new Float32Array(ground), of: show.map((l) => ({ id: l.id, n: l.pts.length })) };
  }

  private fit(l: GridLine): void { l.gaps = l.gaps.filter((g) => g < l.pts.length); for (const k of Object.keys(l.own)) if (Number(k) >= l.pts.length) delete l.own[Number(k)]; }
  private check(o: object, where: string, out: Wrote, fields: object = LINE_FIELDS): Record<string, unknown> {
    const v: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) {
      const f = (fields as Record<string, Field>)[k];
      if (!f) { out.refused.push(`${where}: no field '${k}'. One of: ${Object.keys(fields).join(', ')}`); continue; }
      if (f.type === 'number') {
        if (typeof x !== 'number' || !Number.isFinite(x)) { out.refused.push(`${where}.${k}: a number`); continue; }
        const [a, b] = f.range!, m = Math.min(b, Math.max(a, x)), c = f.whole ? Math.round(m) : m;
        if (c !== x) out.adjusted.push(`${where}.${k}: ${x} is outside ${a} to ${b}; ${c} is used`);
        v[k] = c;
      } else if (f.type === 'choice') { if (!f.of!.includes(x as string)) out.refused.push(`${where}.${k}: one of ${f.of!.join(', ')}`); else v[k] = x; }
      else if (f.type === 'on/off') v[k] = !!x;
      else if (f.type === 'point') { if (!Array.isArray(x) || x.length !== 2 || !x.every(Number.isFinite)) out.refused.push(`${where}.${k}: two numbers`); else v[k] = f.range ? x.map((n: number) => Math.min(f.range![1], Math.max(f.range![0], n))) : clone(x); }
      else if (f.type === 'points') { if (!(x as Pt[]).every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) out.refused.push(`${where}.${k}: [[east, north], ...]`); else v[k] = clone(x); }
      else v[k] = clone(x);
    }
    return v;
  }
  /** all of it or none: a refusal anywhere changes nothing */
  private done(out: Wrote, go: () => void): Wrote {
    out.ok = !out.refused.length;
    if (!out.ok) { out.ids = []; return out; }
    if (!this.held) { this.past.push(JSON.stringify(this.save())); if (this.past.length > 100) this.past.shift(); this.ahead.length = 0; }
    go();
    this.host.changed();
    return out;
  }
  private swap(from: string[], to: string[]): boolean {
    const s = from.pop();
    if (!s) return false;
    to.push(JSON.stringify(this.save()));
    this.load(JSON.parse(s) as SavedGrid);
    return true;
  }
}
