// A drawn railway (src/rail/book.ts) made into what the railway's own code takes: the track's file, the road chunks' railway, the crossings' file, the drawn roads of its
// crossings, the driving's line. Every shape is worked out in Rust (wasm/accra-train way.rs); this hands the numbers over in the forms the pipeline's files have, so
// nothing further on knows the line was drawn. Runs when something changes: a line's shape is kept until its nodes change.
import type { BlockEdits, MarkingLine, SurfArea } from '../data/worldEdits';
import type { DecodedPack, RoadData } from '../data/pack';
import { RailWay } from '../wasm/train/accra_train.js';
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
    if (k?.key !== key) { k?.way.free(); k = { key, way: new RailWay(Float64Array.from(l.pts.flatMap((p, i) => [...p, l.radius[i] ?? 0])), SOFT[l.kind]) }; this.ways.set(id, k); this.made++; }
    return k.way;
  }
  /** east, north, heading and bend `s` m along, written into `out`: nothing made (a frame's) */
  atInto(w: RailWay, s: number, out: Float64Array): void { w.at(s); const p = w.out() / 8, m = floats(0, 0).buffer; if (this.heap?.buffer !== m) this.heap = new Float64Array(m as ArrayBuffer); for (let k = 0; k < 4; k++) out[k] = this.heap[p + k]; }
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
    const s = this.near(c.line, c.at)![0], [x, y, h] = this.at(c.line, s), r = h + Math.PI / 2 + (c.turn_deg * Math.PI) / 180, p = (d: number): Pt => [x + d * Math.cos(r), y + d * Math.sin(r)], out: Met[] = [];
    for (const l of lines) {
      if (l.id === c.line) continue; const L = this.way(l.id)!.length(), n = Math.ceil((2 * c.road_m) / 5); let was: [number, number] | null = null;
      for (let i = 0; i <= n; i++) {
        const d = -c.road_m + (2 * c.road_m * i) / n, o = this.near(l.id, p(d))!;
        if (was && o[0] > 1 && o[0] < L - 1 && was[1] * o[1] < 0 && Math.abs(o[1]) + Math.abs(was[1]) < 12) {
          let a = was[0], b = d; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (this.near(l.id, p(m))![1] * o[1] < 0) a = m; else b = m; }
          const at = this.near(l.id, p(b))![0], h2 = this.at(l.id, at)[2]; let t = (r - h2 - Math.PI / 2) % Math.PI; if (t > Math.PI / 2) t -= Math.PI; if (t < -Math.PI / 2) t += Math.PI;
          // (one laid there by hand stands; a road nearly along the track cannot cross it)
          if (Math.abs(t) < 1.15 && !this.on(l.id).some((q) => q.id !== c.id && Math.abs(this.near(l.id, q.at)![0] - at) < (q.wide_m + c.wide_m) / 2)) out.push({ line: l.id, s: at, turn: t, d: b });
        }
        was = [d, o[1]];
      }
    }
    this.met.set(c.id, { key, at: out }); return out;
  }
  /** how far past its own track a crossing's gates stand, before and after it: beyond tracks laid close beside (up to 30 m) */
  past(c: Crossing): [number, number] { let a = 0, b = 0; for (const m of this.over(c).sort((p, q) => Math.abs(p.d) - Math.abs(q.d))) { if (m.d < 0 && -m.d - a < 30) a = -m.d; if (m.d > 0 && m.d - b < 30) b = m.d; } return [a, b]; }
  private on(id: string): Crossing[] { return this.book.crossings.filter((c) => !c.hidden && c.line === id); }

  trackFile(): TrackFile {
    return { version: 2, step: 2, lines: this.shown().filter((l) => !l.city).map((l, k) => {
      const w = this.way(l.id)!, q = w.samples(), n = q.length / 2, old = l.kind !== 'new', dx: number[] = [], dy: number[] = []; for (let i = 1; i < n; i++) { dx.push(q[2 * i]); dy.push(q[2 * i + 1]); }
      return { g: old ? 1067 : 1435, n, len: w.length(), x0: q[0] / 100, y0: q[1] / 100, dx, dy, up: [], k: [[0, l.kind === 'new' ? 0 : l.kind === 'old' ? 1 : 2]], x: l.gaps, band: old ? 0.55 : 1, steel: old ? 0.8 : 0, gone: old ? 0.01 : 0, ends: [2 * k, 2 * k + 1] };
    }) } as TrackFile;
  }
  crossings(): CrossingFile {
    const out: CrossingFile['crossings'] = [], fin = { blocks: 0, boards: 1, tar: 2, earth: 3 };
    const all = this.shown(), each: [Crossing, string, number, number][] = all.flatMap((l) => this.on(l.id)).filter((c) => c.city === undefined).flatMap((c) => [[c, c.line, this.near(c.line, c.at)![0], (c.turn_deg * Math.PI) / 180] as [Crossing, string, number, number], ...this.over(c).map((m) => [c, m.line, m.s, m.turn] as [Crossing, string, number, number])]);
    for (const [c, id, along, turn] of each) {
      const k = all.findIndex((l) => l.id === id), l = all[k], q = this.way(id)!.cross(along, c.wide_m, turn), dx: number[] = [], dy: number[] = []; for (let i = 8; i < q.length; i += 2) { dx.push(q[i]); dy.push(q[i + 1]); }
      // (the road rises to the rails: the old lines in town lie flush with it instead, which needs the ground graded, as the city's is: `sink`, at the wiring)
      out.push({ g: l.kind === 'new' ? 1435 : 1067, x0: q[0] / 100, y0: q[1] / 100, dx, dy, a: q[2], b: q[3], s: q[4], line: k, r: [q[6], q[7]], fin: fin[c.surface], kind: c.guard === 'hand barriers' ? 0 : c.guard === 'none' ? 2 : 1, sink: 0, route: l.city ? [this.routes.indexOf(id), along] : null, cls: 'tertiary', surf: null, node: 0, way: 0, name: c.name, step: q[5] });
    }
    return { version: 1, crossings: out };
  }
  /** the city's lines' ids, in its routes' order (rail/routes.json): a crossing on one is shut for its trains */
  routes: string[] = [];
  /** a crossing of the city's file as the document has one */
  cityCrossing(f: CrossingFile['crossings'][number], n: number, line: string): Partial<Crossing> {
    const s = f.route![1], [x, y, h] = this.at(line, s); let t = Math.atan2(f.r[1], f.r[0]) - h - Math.PI / 2; t -= Math.PI * Math.round(t / Math.PI);
    return { id: `city-x${n}`, name: f.name ? `${f.name} crossing` : `Crossing ${(s / 1000).toFixed(1)} km`, line, at: [+x.toFixed(2), +y.toFixed(2)], wide_m: Math.max(2.5, +(((f.b - f.a) / 2 - 0.5) * 2 * Math.max(0.3, Math.cos(t))).toFixed(1)), turn_deg: +Math.max(-60, Math.min(60, (t * 180) / Math.PI)).toFixed(1),
      surface: SURFACES[f.fin] ?? 'blocks', guard: f.kind === 0 ? 'hand barriers' : f.kind === 1 ? 'half barriers' : 'none', city: n };
  }
  /** all of it as the workers take it with the city's own (src/rail/crossings.ts). A crossing's road is put down as the city's roads are, by the editor's Road tool: none here */
  asMade(from: readonly [number, number], chunk: number, file: CrossingFile | null): RailMade {
    const own = this.crossings().crossings, fin = { blocks: 0, boards: 1, tar: 2, earth: 3 }, changed: RailMade['changed'] = {}, cuts: number[] = [];
    for (const c of this.book.crossings) {
      if (c.city === undefined) continue; const f = file?.crossings[c.city]; if (!f) continue; if (c.hidden) { changed[c.city] = null; continue; }
      const o: Partial<typeof f> = {}, kind = c.guard === 'hand barriers' ? 0 : c.guard === 'none' ? 2 : 1, had = this.cityCrossing(f, c.city, c.line); if (fin[c.surface] !== f.fin) o.fin = fin[c.surface]; if (c.guard !== had.guard) o.kind = kind;
      if (c.wide_m !== had.wide_m) { const m = (f.a + f.b) / 2, k = (f.b - f.a) / 2 * c.wide_m / had.wide_m!; o.a = Math.max(0.5, m - k); o.b = m + k; } if (Object.keys(o).length) changed[c.city] = o;
    }
    for (const x of own) if (x.route) { const [px, py] = this.at(this.routes[x.route[0]], x.route[1]); cuts.push(px, py, (x.b - x.a) / 2); }
    const runs: RailMade['runs'] = [];
    for (const l of this.shown()) if (!l.city) this.run(l, from, chunk, (i, j, p) => runs.push([i, j, l.kind === 'new' ? 143.5 : 106.7, Array.from(p)]));
    return { lines: this.trackFile().lines, runs, crossings: own, changed, cuts, clear: this.clear(), ...(own.length ? { roads: this.laidRoads() } : {}) };
  }
  private laidRoads(): NonNullable<RailMade['roads']> { const r = this.roads(); return { surfaces: r.surfaces?.added ?? [], markings: r.markings?.added ?? [] }; }
  /** where the city's plants, walls and kiosks keep off: each platform in pieces along its line, a station's building and forecourt behind it (wasm/accra-train station.rs FX, FY), with a tree's crown to spare */
  clear(): number[] {
    const out: number[] = [];
    for (const t of this.book.things) {
      if (t.hidden || (t.what !== 'station' && t.what !== 'platform')) continue; const s = this.near(t.line, t.at)?.[0]; if (s === undefined) continue;
      const k = t.side === 'right' ? 1 : -1, wide = Math.max(t.what === 'station' ? 6.5 : 2, t.wide_m), half = Math.max(t.what === 'station' ? 32 : 1, t.long_m / 2), n = Math.ceil(half / 10);
      const put = (at: number, y0: number, y1: number, hu: number): void => { const [x, y, h] = this.at(t.line, at), m = k * (t.off_m + (y0 + y1) / 2); out.push(+(x + m * Math.sin(h)).toFixed(2), +(y - m * Math.cos(h)).toFixed(2), +Math.cos(h).toFixed(4), +Math.sin(h).toFixed(4), +hu.toFixed(1), (y1 - y0) / 2, 0, 0, 0); };
      for (let i = 0; i < n; i++) put(s - half + (2 * i + 1) * half / n, -1, wide + 1, half / n + 1);
      if (t.what === 'station') put(s, 0, STATION_PLOT[1] + 1.5, STATION_PLOT[0] + 2.5);
    }
    return out;
  }
  /** the roads laid with the crossings, as roads drawn in the editor are kept (src/data/worldEdits.ts): their surface, centre line and stop lines */
  roads(): BlockEdits {
    const added: SurfArea[] = [], marks: MarkingLine[] = [];
    for (const l of this.shown()) for (const c of this.on(l.id)) {
      if (c.road_m < 2 || c.city !== undefined) continue;
      const s = this.near(l.id, c.at)![0], a = this.at(l.id, s), [x, y, h] = a, r = h + Math.PI / 2 + (c.turn_deg * Math.PI) / 180, u: Pt = [Math.cos(r), Math.sin(r)], n: Pt = [u[1], -u[0]], w = c.wide_m / 2, sk = Math.tan((c.turn_deg * Math.PI) / 180), cs = Math.cos((c.turn_deg * Math.PI) / 180);
      const at = (d: number, o: number): Pt => [x + u[0] * d + n[0] * o, y + u[1] * d + n[1] * o], id = `xing-${c.id}`, earth = c.surface === 'earth';
      // (a corner every 6 m along, so that it lies down on uneven ground)
      const m = Math.max(1, Math.round(c.road_m / 6)), side = (o: number): Pt[] => Array.from({ length: 2 * m + 1 }, (_, i) => at((i / m - 1) * c.road_m, o)), ring = [...side(w), ...side(-w).reverse()];
      added.push({ id, rings: [ring], mat: earth ? 6 : 1 });
      if (earth) continue; const tracks = [0, ...this.over(c).map((m) => m.d)], past = this.past(c);
      for (const d of [-1, 1]) {
        // (a dash between each track and the next, clear of both)
        if (c.wide_m >= 5) { const t = [...tracks.map((q) => q * d).filter((q) => q >= 0).sort((p, q) => p - q), c.road_m + 11]; for (let i = 0; i + 1 < t.length; i++) if (t[i + 1] - t[i] > 26) marks.push({ id: `${id}-mid${d}${i}`, pts: [at(d * (t[i] + 11), 0), at(d * (t[i + 1] - 11), 0)], style: 'dash', wear: 0.35 }); }
        // (each comes up on its right: Ghana drives on the right)
        if (c.stop_lines && c.guard !== 'none') { const o0 = 0.15 * d, o1 = (w - 0.15) * d, k = (o: number): number => -d * (7.9 / cs + past[d > 0 ? 0 : 1]) - o * sk; marks.push({ id: `${id}-stop${d}`, pts: [at(k(o0), o0), at(k(o1), o1)], style: 'stop', wear: 0.3 }); }
      }
    }
    return { surfaces: { added }, markings: { added: marks } };
  }
  /** a line's ballast cut at the chunks' borders, open at its gaps and at every crossing */
  private run(l: RailLine, from: readonly [number, number], chunk: number, put: (ci: number, cj: number, p: Int32Array) => void): void {
    const gaps = [...l.gaps, ...this.shown().flatMap((o) => this.on(o.id)).flatMap((c) => [...(c.line === l.id ? [[this.near(l.id, c.at)![0], (c.turn_deg * Math.PI) / 180]] : []), ...this.over(c).filter((m) => m.line === l.id).map((m) => [m.s, m.turn])].map(([at, turn]) => { const s = this.way(l.id)!.cross(at, c.wide_m, turn); return [s[4] + s[2], s[4] + s[3]] as Pt; }))], r = this.way(l.id)!.runs(from[0], from[1], chunk, 0.05, Float64Array.from(gaps.flat()));
    for (let i = 0; i < r.length; i += 3 + 2 * r[i + 2]) put(r[i], r[i + 1], r.subarray(i + 3, i + 3 + 2 * r[i + 2]));
  }
  /** a pack of roads with the lines in it and nothing else, cut at the chunks' borders as the pipeline cuts them; every chunk a road drawn with a crossing reaches is in it too */
  pack(from: readonly [number, number], chunk: number, roads: BlockEdits): DecodedPack {
    const kind: number[] = [], wide: number[] = [], len: number[] = [], vert: number[] = [], verts: number[] = [], none = { first: 0, count: 0 }, q = 0.05, by = new Map<string, { ci: number; cj: number; runs: [number, Int32Array][] }>();
    const of = (ci: number, cj: number): { runs: [number, Int32Array][] } => { const k = `${ci},${cj}`; let c = by.get(k); if (!c) by.set(k, c = { ci, cj, runs: [] }); return c; };
    for (const l of this.shown()) {
      this.run(l, from, chunk, (i, j, p) => of(i, j).runs.push([l.kind === 'new' ? 143 : 107, p]));
    }
    const pts = [...(roads.surfaces?.added ?? []).flatMap((a) => a.rings[0]), ...this.book.crossings.map((c) => c.at)]; for (const p of pts) of(Math.floor((p[0] - from[0]) / chunk), Math.floor((p[1] - from[1]) / chunk));
    const chunks = [...by.values()].map(({ ci, cj, runs }) => {
      const first = kind.length; for (const [g, p] of runs) { kind.push(30); wide.push(g); len.push(p.length / 2); vert.push(verts.length / 2); for (const v of p) verts.push(v); }
      return { ci, cj, first: 0, count: 0, surf: none, line: { first, count: runs.length }, bridge: none, furn: none, cable: none };
    });
    const rd = { lnKind: Uint8Array.from(kind), lnW: Uint8Array.from(wide), lnLen: Uint16Array.from(len), lnVert: Uint32Array.from(vert), lnVerts: Int32Array.from(verts), lnAx: null } as unknown as RoadData;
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
    return this.book.lines.filter((l) => !l.hidden).map((l) => { const w = this.way(l.id)!, m = this.near(l.id, [x, y])!, p: number[] = []; for (let s = Math.max(0, m[0] - r); s <= Math.min(w.length(), m[0] + r); s += 4) { const a = this.at(l.id, s); if (Math.hypot(a[0] - x, a[1] - y) < r) p.push(a[0], a[1], ground(a[0], a[1]) + TOP); } return { p, half: 1.6 }; });
  }
  /** what stands in its way there: platforms and huts, each its middle, half sizes and turn */
  blocksBy(x: number, y: number, r: number, ground: (x: number, y: number) => number): number[][] {
    const o: number[][] = [], ok = (e: number, n: number): boolean => Math.hypot(e - x, n - y) < r;
    for (const t of this.book.things) { if (t.hidden) continue; const s = this.near(t.line, t.at)?.[0]; if (s === undefined) continue; const sd = t.side === 'right' ? 1 : -1;
      if (t.what === 'platform') for (let d = -t.long_m / 2 + 5; d < t.long_m / 2; d += 10) { const [e, n, h] = this.at(t.line, s + d), c = t.off_m + 0.1 + t.wide_m / 2, px = e + sd * c * Math.sin(h), py = n - sd * c * Math.cos(h); if (ok(px, py)) o.push([px, py, ground(e, n) + TOP + t.top_m - 0.9, 5, 0.9, t.wide_m / 2, h]); }
      else if (t.what === 'hut') { const p = this.stand(t)!; if (ok(p[0], p[1])) o.push([p[0], p[1], ground(p[0], p[1]) + 1.2, 1.2, 1.2, 1, p[2]]); } }
    return o;
  }
  /** where a thing stands: east, north, its heading */
  stand(t: Thing): [number, number, number] | null { const n = this.near(t.line, t.at); if (!n) return null; const [x, y, h] = this.at(t.line, n[0]), sd = t.side === 'right' ? 1 : -1; return [x + sd * t.off_m * Math.sin(h), y - sd * t.off_m * Math.cos(h), h + (t.faces === 'up the line' ? Math.PI : 0) + (t.turn_deg * Math.PI) / 180]; }
}
