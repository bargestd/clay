// A drawn railway (src/rail/book.ts) made into what the railway's own code takes: the track's file, the road chunks' railway, the crossings' file, the drawn roads of its
// crossings, the driving's line. Every shape is worked out in Rust (wasm/accra-train way.rs); this hands the numbers over in the forms the pipeline's files have, so
// nothing further on knows the line was drawn. Runs when something changes: a line's shape is kept until its nodes change.
import type { BlockEdits, MarkingLine, SurfArea } from '../data/worldEdits';
import type { DecodedPack, RoadData } from '../data/pack';
import { LinePack, RailWay, crossing_road, gates_past } from '../wasm/train/accra_train.js';
import { SURFACES, type Crossing, type Pt, type RailBook, type RailLine, type Thing } from './book';
import type { CrossingFile, RailMade } from './crossings';
import { floats } from './pesaDesk';
import type { TrackFile } from './trackPick';

/** a station's plot: half its length, and how deep it is from the platform's edge (m; wasm/accra-train station.rs FX, FY) */
export const STATION_PLOT = [25, 41] as const;
/** as wide as fits, where no radius is asked for (m) */
const SOFT = { new: 700, old: 300, buried: 300 } as const;
/** rails' top over the ground (src/rail/crossings.ts) */
export const TOP = 0.51;
/** trains on drawn lines at most: each costs its place a frame, and is drawn only near (Quality.trains) */
const TRAINS = 12;
interface Kept { key: string; way: RailWay }
/** another line a crossing's road goes over: where along it, the road's turn there, and how far along the road that is */
export interface Met { line: string; s: number; turn: number; d: number }
export class RailLaid {
  private readonly ways = new Map<string, Kept>();
  /** goes up when any line's shape does */
  private made = 0; private readonly met = new Map<string, { key: string; at: Met[] }>();
  constructor(private readonly book: RailBook) {}
  /** the city's own lines, by id: their samples as they are (RailWay.along) */
  readonly city = new Map<string, RailWay>();
  way(id: string): RailWay | null {
    const own = this.city.get(id); if (own) return own;
    const l = this.book.lines.find((r) => r.id === id); if (!l) return null;
    const key = JSON.stringify([l.pts, l.radius, l.kind]); let k = this.ways.get(id);
    if (k?.key !== key) { if (k && !this.held.has(k.way)) k.way.free(); k = { key, way: new RailWay(Float64Array.from(l.pts.flatMap((p, i) => [...p, l.radius[i] ?? 0])), SOFT[l.kind]) }; this.ways.set(id, k); this.made++; }
    return k.way;
  }
  /** ways a train is on: not let go of when their line changes, whoever holds them does that (src/rail/city.ts) */
  readonly held = new Set<RailWay>();
  /** east, north, heading, bend and its own height (`rise`; none: not a number) `s` m along, written into `out`: nothing made (a frame's) */
  atInto(w: RailWay, s: number, out: Float64Array): void { w.at(s); const p = w.out() / 8, m = floats(0, 0).buffer; if (this.heap?.buffer !== m) this.heap = new Float64Array(m as ArrayBuffer); for (let k = 0; k < out.length; k++) out[k] = this.heap[p + k]; }
  private heap: Float64Array | null = null;
  /** the same as a view (read it before the next call) */
  at(id: string, s: number): Float64Array { const w = this.way(id)!; w.at(s); return new Float64Array(floats(0, 0).buffer as ArrayBuffer, w.out(), 4); }
  /** how far along a line a place is, and how far to its right */
  near(id: string, p: Pt): [number, number] | null { const n = this.way(id)?.near(p[0], p[1]); return n ? [n[0], n[1]] : null; }
  onto(id: string, p: Pt): Pt | null { const n = this.near(id, p); if (!n) return null; const a = this.at(id, n[0]); return [a[0], a[1]]; }
  private shown(): RailLine[] { return this.book.lines.filter((l) => !l.hidden && l.pts.length > 1); }
  /** the other lines a crossing's road goes over on its way: each is crossed there too */
  over(c: Crossing): Met[] {
    const lines = this.shown(); for (const l of lines) this.way(l.id); const key = JSON.stringify([this.made, lines.map((l) => l.id), c.at, c.line, c.turn_deg, c.road_m]), had = this.met.get(c.id); if (had?.key === key) return had.at;
    const s = this.near(c.line, c.at)![0], [x, y, h] = this.at(c.line, s), r = h + Math.PI / 2 + (c.turn_deg * Math.PI) / 180, out: Met[] = [];
    // (one laid there by hand stands)
    for (const l of lines) if (l.id !== c.line) for (let m = this.way(l.id)!.met(x, y, r, c.road_m), i = 0; i < m.length; i += 3) { const at = m[i]; if (!this.on(l.id).some((q) => q.id !== c.id && Math.abs(this.near(l.id, q.at)![0] - at) < (q.wide_m + c.wide_m) / 2)) out.push({ line: l.id, s: at, turn: m[i + 1], d: m[i + 2] }); }
    this.met.set(c.id, { key, at: out }); return out;
  }
  /** how far past its own track a crossing's gates stand, before and after it: beyond tracks laid close beside (up to 30 m) */
  past(c: Crossing): [number, number] { const p = gates_past(Float64Array.from(this.over(c), (m) => m.d)); return [p[0], p[1]]; }
  private on(id: string): Crossing[] { return this.book.crossings.filter((c) => !c.hidden && c.line === id); }

  trackFile(): TrackFile {
    return { version: 2, step: 2, lines: this.shown().filter((l) => !l.city).map((l, k) => {
      const w = this.way(l.id)!, q = w.samples(), n = q.length / 2, old = l.kind !== 'new', dx: number[] = [], dy: number[] = []; for (let i = 1; i < n; i++) { dx.push(q[2 * i]); dy.push(q[2 * i + 1]); }
      return { g: old ? 1067 : 1435, n, len: w.length(), x0: q[0] / 100, y0: q[1] / 100, dx, dy, up: [], k: [[0, l.kind === 'new' ? 0 : l.kind === 'old' ? 1 : 2]], x: l.gaps, band: old ? 0.55 : 1, steel: old ? 0.8 : 0, gone: old ? 0.01 : 0, ends: [2 * k, 2 * k + 1] };
    }) } as TrackFile;
  }
  crossings(trains = this.service()): CrossingFile {
    const run = [...this.routes, ...trains.map((t) => t.line)], out: CrossingFile['crossings'] = [], fin = { blocks: 0, boards: 1, tar: 2, earth: 3 };
    const all = this.shown(), each: [Crossing, string, number, number][] = all.flatMap((l) => this.on(l.id)).filter((c) => c.city === undefined).flatMap((c) => [[c, c.line, this.near(c.line, c.at)![0], (c.turn_deg * Math.PI) / 180] as [Crossing, string, number, number], ...this.over(c).map((m) => [c, m.line, m.s, m.turn] as [Crossing, string, number, number])]);
    for (const [c, id, along, turn] of each) {
      const k = all.findIndex((l) => l.id === id), l = all[k], q = this.way(id)!.cross(along, c.wide_m, turn), dx: number[] = [], dy: number[] = []; for (let i = 8; i < q.length; i += 2) { dx.push(q[i]); dy.push(q[i + 1]); }
      // (the road rises to the rails: the old lines in town lie flush with it instead, which needs the ground graded, as the city's is: `sink`, at the wiring)
      out.push({ g: l.kind === 'new' ? 1435 : 1067, x0: q[0] / 100, y0: q[1] / 100, dx, dy, a: q[2], b: q[3], s: q[4], line: k, r: [q[6], q[7]], fin: fin[c.surface], kind: c.guard === 'hand barriers' ? 0 : c.guard === 'none' ? 2 : 1, sink: 0, route: run.includes(id) ? [run.indexOf(id), along] : null, cls: 'tertiary', surf: null, node: 0, way: 0, name: c.name, step: q[5] });
    }
    return { version: 1, crossings: out };
  }
  /** the city's lines' ids, in its routes' order (rail/routes.json): a crossing on one is shut for its trains */
  routes: string[] = [];
  /** the trains on the lines drawn (wasm/accra-train way.rs `service`), in the document's order, TRAINS at most: none on a line shut away under a road, nor on one too short */
  service(): NonNullable<RailMade['trains']> {
    const out: NonNullable<RailMade['trains']> = [];
    for (const l of this.shown()) {
      if (l.city || l.kind === 'buried' || out.length >= TRAINS) continue; const w = this.way(l.id)!, s = w.service(l.top_kmh, Float64Array.from(l.gaps.flat()), Float64Array.from(this.stops(l.id), (q) => q.s));
      if (s.length > 2) out.push({ line: l.id, g: l.kind === 'new' ? 1435 : 1067, len: +w.length().toFixed(2), v: +s[0].toFixed(3), stops: Array.from(s.subarray(1), (q) => +q.toFixed(1)) });
    }
    return out;
  }
  /** a crossing of the city's file as the document has one */
  cityCrossing(f: CrossingFile['crossings'][number], n: number, line: string): Partial<Crossing> {
    const s = f.route![1], [x, y, h] = this.at(line, s); let t = Math.atan2(f.r[1], f.r[0]) - h - Math.PI / 2; t -= Math.PI * Math.round(t / Math.PI);
    return { id: `city-x${n}`, name: f.name ? `${f.name} crossing` : `Crossing ${(s / 1000).toFixed(1)} km`, line, at: [+x.toFixed(2), +y.toFixed(2)], wide_m: Math.max(2.5, +(((f.b - f.a) / 2 - 0.5) * 2 * Math.max(0.3, Math.cos(t))).toFixed(1)), turn_deg: +Math.max(-60, Math.min(60, (t * 180) / Math.PI)).toFixed(1),
      surface: SURFACES[f.fin] ?? 'blocks', guard: f.kind === 0 ? 'hand barriers' : f.kind === 1 ? 'half barriers' : 'none', city: n };
  }
  /** all of it as the workers take it with the city's own (src/rail/crossings.ts). A crossing's road is put down as the city's roads are, by the editor's Road tool: none here */
  asMade(from: readonly [number, number], chunk: number, file: CrossingFile | null): RailMade {
    const trains = this.service(), own = this.crossings(trains).crossings, fin = { blocks: 0, boards: 1, tar: 2, earth: 3 }, changed: RailMade['changed'] = {}, cuts: number[] = [];
    for (const c of this.book.crossings) {
      if (c.city === undefined) continue; const f = file?.crossings[c.city]; if (!f) continue; if (c.hidden) { changed[c.city] = null; continue; }
      const o: Partial<typeof f> = {}, kind = c.guard === 'hand barriers' ? 0 : c.guard === 'none' ? 2 : 1, had = this.cityCrossing(f, c.city, c.line); if (fin[c.surface] !== f.fin) o.fin = fin[c.surface]; if (c.guard !== had.guard) o.kind = kind;
      if (c.wide_m !== had.wide_m) { const m = (f.a + f.b) / 2, k = (f.b - f.a) / 2 * c.wide_m / had.wide_m!; o.a = Math.max(0.5, m - k); o.b = m + k; } if (Object.keys(o).length) changed[c.city] = o;
    }
    for (const x of own) if (x.route && x.route[0] < this.routes.length) { const [px, py] = this.at(this.routes[x.route[0]], x.route[1]); cuts.push(px, py, (x.b - x.a) / 2); }
    const runs: RailMade['runs'] = [];
    for (const l of this.shown()) if (!l.city) for (let r = this.way(l.id)!.runs(from[0], from[1], chunk, 0.05, this.gaps(l)), i = 0; i < r.length; i += 3 + 2 * r[i + 2]) runs.push([r[i], r[i + 1], l.kind === 'new' ? 143.5 : 106.7, Array.from(r.subarray(i + 3, i + 3 + 2 * r[i + 2]))]);
    return { lines: this.trackFile().lines, runs, crossings: own, changed, cuts, clear: this.clear(), ...(trains.length ? { trains } : {}), ...(own.length ? { roads: this.laidRoads() } : {}) };
  }
  private laidRoads(): NonNullable<RailMade['roads']> { const r = this.roads(); return { surfaces: r.surfaces?.added ?? [], markings: r.markings?.added ?? [] }; }
  /** where the city's plants, walls and kiosks keep off: each platform in pieces along its line, a station's building and forecourt behind it (wasm/accra-train station.rs FX, FY), with a tree's crown to spare */
  clear(): number[] {
    return this.book.things.flatMap((t) => {
      if (t.hidden || (t.what !== 'station' && t.what !== 'platform')) return []; const s = this.near(t.line, t.at)?.[0]; if (s === undefined) return [];
      return Array.from(this.way(t.line)!.clear(s, t.side === 'right' ? 1 : -1, t.off_m, t.long_m, t.wide_m, t.what === 'station', STATION_PLOT[0], STATION_PLOT[1], t.drive_along_m, t.drive_out_m));
    });
  }
  /** the roads laid with the crossings, as roads drawn in the editor are kept (src/data/worldEdits.ts): their surface, centre line and stop lines */
  roads(): BlockEdits {
    const added: SurfArea[] = [], marks: MarkingLine[] = [];
    for (const l of this.shown()) for (const c of this.on(l.id)) {
      if (c.road_m < 2 || c.city !== undefined) continue;
      const [x, y, h] = this.at(l.id, this.near(l.id, c.at)![0]), id = `xing-${c.id}`, earth = c.surface === 'earth', r = crossing_road(x, y, h, (c.turn_deg * Math.PI) / 180, c.wide_m, c.road_m, Float64Array.from(earth ? [] : this.over(c), (m) => m.d), earth ? 0 : 1 + (c.stop_lines && c.guard !== 'none' ? 2 : 0));
      const ring: Pt[] = []; let i = 1; for (; i < 1 + 2 * r[0]; i += 2) ring.push([r[i], r[i + 1]]); added.push({ id, rings: [ring], mat: earth ? 6 : 1 });
      for (; i < r.length; i += 7) marks.push({ id: r[i] ? `${id}-stop${r[i + 1]}` : `${id}-mid${r[i + 1]}${r[i + 2]}`, pts: [[r[i + 3], r[i + 4]], [r[i + 5], r[i + 6]]], style: r[i] ? 'stop' : 'dash', wear: r[i] ? 0.3 : 0.35 });
    }
    return { surfaces: { added }, markings: { added: marks } };
  }
  /** where a line's ballast is open: its gaps and every crossing */
  private gaps(l: RailLine): Float64Array {
    return Float64Array.from([...l.gaps, ...this.shown().flatMap((o) => this.on(o.id)).flatMap((c) => [...(c.line === l.id ? [[this.near(l.id, c.at)![0], (c.turn_deg * Math.PI) / 180]] : []), ...this.over(c).filter((m) => m.line === l.id).map((m) => [m.s, m.turn])].map(([at, turn]) => { const s = this.way(l.id)!.cross(at, c.wide_m, turn); return [s[4] + s[2], s[4] + s[3]] as Pt; }))].flat());
  }
  /** a pack of roads with the lines in it and nothing else, cut at the chunks' borders as the pipeline cuts them; every chunk a road drawn with a crossing reaches is in it too */
  pack(from: readonly [number, number], chunk: number, roads: BlockEdits): DecodedPack {
    const P = new LinePack(), none = { first: 0, count: 0 }, q = 0.05; for (const l of this.shown()) P.line(this.way(l.id)!, l.kind === 'new' ? 143 : 107, from[0], from[1], chunk, q, this.gaps(l));
    P.reach(Float64Array.from([...(roads.surfaces?.added ?? []).flatMap((a) => a.rings[0]), ...this.book.crossings.map((c) => c.at)].flat()), from[0], from[1], chunk);
    const c = P.chunks(), chunks = Array.from({ length: c.length / 4 }, (_, k) => ({ ci: c[4 * k], cj: c[4 * k + 1], first: 0, count: 0, surf: none, line: { first: c[4 * k + 2], count: c[4 * k + 3] }, bridge: none, furn: none, cable: none }));
    const wide = P.wide(), rd = { lnKind: new Uint8Array(wide.length).fill(30), lnW: wide, lnLen: P.long(), lnVert: P.first(), lnVerts: P.points(), lnAx: null } as unknown as RoadData; P.free();
    return { pi: 0, pj: 0, chunks, quant: q, roads: new Proxy(rd, { get: (o, k) => (k in o ? o[k as keyof RoadData] : new Uint8Array(0)) }) } as unknown as DecodedPack;
  }
  /** its stops, in order along it: how far along, and their names */
  stops(line: string): { s: number; name: string; id: string }[] {
    // (a station is a stop, and the name on it is the stop's, whatever a stop's own board under it says)
    const on = this.book.things.filter((t) => t.line === line && !t.hidden), of = (t: (typeof on)[number]): { s: number; name: string; id: string } => ({ s: this.near(line, t.at)![0], name: (t.text || t.name).toUpperCase(), id: t.id }), at = on.filter((t) => t.what === 'station').map((t) => ({ ...of(t), half: t.long_m / 2 })), had = new Set<string>();
    const stops = on.filter((t) => t.what === 'stop').map((t) => { const q = of(t), st = at.find((a) => !had.has(a.id) && Math.abs(a.s - q.s) < a.half); if (st) had.add(st.id); return st ? { ...q, name: st.name } : q; });
    return [...stops, ...at.filter((a) => !had.has(a.id)).map(({ s, name, id }) => ({ s, name, id }))].sort((a, b) => a.s - b.s);
  }
  /** what the driving needs of a line, every 10 m; `from`: what its own start is called (m) */
  drive(line: string, from: number, height: (x: number, y: number) => number): { s0: number; step: number; z: Float32Array; bend: Float32Array; limit: Float32Array; names: string[]; at: Float32Array; end: number; gauge: number; gaps: Float32Array; buffers: [boolean, boolean] } {
    const l = this.book.lines.find((r) => r.id === line)!, w = this.way(line)!, q = w.drive(10, l.top_kmh), n = q.length / 4, f = (g: (i: number) => number): Float32Array => Float32Array.from({ length: n }, (_, i) => g(i)), st = this.stops(line).filter((s) => s.s > 26 && s.s < w.length() - 26);
    return { s0: from, step: 10, z: f((i) => height(q[4 * i], q[4 * i + 1])), bend: f((i) => q[4 * i + 2]), limit: f((i) => q[4 * i + 3]), names: st.map((s) => s.name), at: Float32Array.from(st, (s) => s.s + from), end: from + w.length(), gauge: l.kind === 'new' ? 1.435 : 1.067, gaps: Float32Array.from(l.gaps.flatMap((g) => [g[0] + from, g[1] + from])), buffers: [l.buffer_start, l.buffer_end] };
  }
  /** the lines within `r` m of a place, for a train off its rails: the rails' top every 4 m, and half their ballast's top */
  bedsBy(x: number, y: number, r: number, ground: (x: number, y: number) => number): { p: number[]; half: number }[] {
    return this.book.lines.filter((l) => !l.hidden).map((l) => { const q = this.way(l.id)!.bed_by(x, y, r), p: number[] = []; for (let i = 0; i < q.length; i += 2) p.push(q[i], q[i + 1], ground(q[i], q[i + 1]) + TOP); return { p, half: 1.6 }; });
  }
  /** what stands in its way there: platforms and huts, each its middle, half sizes and turn */
  blocksBy(x: number, y: number, r: number, ground: (x: number, y: number) => number): number[][] {
    const o: number[][] = [], ok = (e: number, n: number): boolean => Math.hypot(e - x, n - y) < r;
    for (const t of this.book.things) { if (t.hidden) continue; const s = this.near(t.line, t.at)?.[0]; if (s === undefined) continue; const sd = t.side === 'right' ? 1 : -1;
      if (t.what === 'platform') for (let q = this.way(t.line)!.boxes_by(s, sd * (t.off_m + 0.1 + t.wide_m / 2), t.long_m, x, y, r), i = 0; i < q.length; i += 5) o.push([q[i], q[i + 1], ground(q[i + 3], q[i + 4]) + TOP + t.top_m - 0.9, 5, 0.9, t.wide_m / 2, q[i + 2]]);
      else if (t.what === 'hut') { const p = this.stand(t)!; if (ok(p[0], p[1])) o.push([p[0], p[1], ground(p[0], p[1]) + 1.2, 1.2, 1.2, 1, p[2]]); } }
    return o;
  }
  /** where a thing stands: east, north, its heading */
  stand(t: Thing): [number, number, number] | null { const n = this.near(t.line, t.at); if (!n) return null; const b = this.way(t.line)!.beside(n[0], t.side === 'right' ? t.off_m : -t.off_m); return [b[0], b[1], b[2] + (t.faces === 'up the line' ? Math.PI : 0) + (t.turn_deg * Math.PI) / 180]; }
}
