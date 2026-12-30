// A railway drawn by hand (Kobina, 29 Dec 2026: "just the rail line tracks for now. adding vehicle crossings and other infra"): the lines, the level crossings on them
// and what stands beside them, as one document. Places are metres east and north; a crossing or a thing keeps the place on its line where it is, so it stays there
// when the line's nodes move, and is brought onto the line's new course. Every write is checked, is one step to undo, and answers what it did: the panel, the
// mouse and an agent call the same ones. What is built from it: src/rail/laid.ts. Nothing here runs in a frame.
export type Pt = [number, number];
export interface RailLine { id: string; name: string; kind: 'new' | 'old' | 'buried'; pts: Pt[]; /** the radius wanted at a node (m), by its number; none: as wide as fits */ radius: Record<string, number>; top_kmh: number;
  /** stretches with the rails taken up: from and to along it (m) */ gaps: Pt[]; buffer_start: boolean; buffer_end: boolean; hidden: boolean;
  /** the city's own, from the map: crossings and things are put on it, its course is the pipeline's and is not changed here */ city?: true }
export interface Crossing { id: string; name: string; line: string; at: Pt; wide_m: number; turn_deg: number; surface: 'blocks' | 'boards' | 'tar' | 'earth'; guard: 'none' | 'half barriers' | 'full barriers' | 'hand barriers' | 'lights only';
  warning_signs: boolean; stop_signs: boolean; bollards: boolean; blocks: boolean; stop_lines: boolean; road_m: number; hidden: boolean; /** the city's own: its number in rail/crossings.json. Only what is changed of it is saved */ city?: number }
export interface Thing { id: string; name: string; line: string; what: string; at: Pt; side: 'left' | 'right'; off_m: number; faces: 'up the line' | 'down the line'; turn_deg: number; text: string; long_m: number; wide_m: number; top_m: number; roof_m: number; /** a station's drive to the road (wasm/accra-train approach.rs): where they meet, in the station's own way */ drive_out_m: number; drive_along_m: number; old: boolean; hidden: boolean; /** the city's own: a stop of its timetable (rail/routes.json) */ city?: true }
export type Row = RailLine | Crossing | Thing;
export type Sort = 'lines' | 'crossings' | 'things';
export interface SavedRail { version: 1; lines: Partial<RailLine>[]; crossings?: Partial<Crossing>[]; things?: Partial<Thing>[]; /** what is changed of the city's own crossings and stops, by id */ city?: Record<string, Partial<Crossing> | Partial<Thing>> }
export interface Field { type: 'number' | 'choice' | 'on/off' | 'text' | 'point' | 'points' | 'numbers'; range?: [number, number]; of?: readonly string[]; unit?: string; is: string; label?: string }

/** what stands beside a line: its number (wasm/accra-train side.rs `kind`; 100: a platform), how far off the track's middle and which way it faces by default, what it says, what of it can be set */
export const THINGS: Record<string, { kind: number; label: string; off: number; text?: string; is: string; sets?: string[] }> = {
  stop: { kind: 15, label: 'Stop, with its name', off: 4.6, text: 'NEW STOP', is: 'a place the train stops at: a name board on two posts. Its middle is where the train stands', sets: ['text'] },
  platform: { kind: 100, label: 'Platform', off: 1.55, text: '', is: 'a platform along the line; with a roof its name hangs under it', sets: ['text', 'long_m', 'wide_m', 'top_m', 'roof_m', 'old'] },
  station: { kind: 101, label: 'Station', off: 1.55, text: 'NEW STATION', is: 'a station with everything in it, its forecourt behind and its platform along the line', sets: ['text', 'long_m', 'wide_m', 'top_m', 'drive_out_m', 'drive_along_m'] },
  signal: { kind: 9, label: 'Signal, colour light', off: 2.9, text: 'S 1', is: 'the new line\u2019s signal: red while a train is in the 1,200 m past it', sets: ['text'] },
  semaphore: { kind: 10, label: 'Signal, arm', off: 2.9, is: 'the old line\u2019s, as near Tema: its arm level while a train is past it' },
  km: { kind: 11, label: 'Kilometre post', off: 2.6, text: '12', is: 'how far along the line it is', sets: ['text'] },
  speed: { kind: 12, label: 'Speed board', off: 2.6, text: '40', is: 'the limit from here on, to be read: the line\u2019s own limits come from its bends', sets: ['text'] },
  whistle: { kind: 13, label: 'Whistle board', off: 2.6, text: 'W', is: 'where the driver sounds the horn', sets: ['text'] },
  notice: { kind: 14, label: 'Notice', off: 4.5, text: 'NO ENTRY|TRESPASSERS SHALL|BE PROSECUTED', is: 'the board on yellow posts; | starts a new line', sets: ['text'] },
  cabinet: { kind: 16, label: 'Equipment cabinet', off: 4.2, is: 'a signalling cabinet on its foot' },
  hut: { kind: 17, label: 'Keeper\u2019s hut', off: 6.5, is: 'one room of block with a sheet roof' },
  lamp: { kind: 18, label: 'Lamp post', off: 4.2, is: 'lit at night' },
  buffer: { kind: 7, label: 'Buffer stop, steel', off: 0, is: 'on the track, wherever it is put; a line\u2019s own ends have a switch for theirs' },
  timbers: { kind: 8, label: 'Buffer stop, old timbers', off: 0, is: 'sleepers stacked between rails' },
  boom: { kind: 0, label: 'Barrier, standing up', off: 4, is: 'one alone, 4 m; a crossing brings its own, which work', sets: ['long_m'] },
  warning: { kind: 3, label: 'Warning sign', off: 5, is: 'the red triangle: a level crossing ahead' },
  bollard: { kind: 5, label: 'Bollard', off: 3, is: 'steel, banded black and white' },
  block: { kind: 6, label: 'Concrete block', off: 3.2, is: 'half a metre, against vehicles' },
};
export const SURFACES = ['blocks', 'boards', 'tar', 'earth'] as const, GUARDS = ['none', 'half barriers', 'full barriers', 'hand barriers', 'lights only'] as const;
const F: Record<Sort, Record<string, Field>> = {
  lines: {
    name: { type: 'text', is: 'its name' }, kind: { type: 'choice', of: ['new', 'old', 'buried'], is: 'new: standard gauge on concrete sleepers; old: the narrow line on steel and hardwood; buried: the old line where the town has grown over it' },
    pts: { type: 'points', is: 'its nodes, from its start (the green end leads away from it)' }, radius: { type: 'numbers', range: [30, 20000], unit: 'm', is: 'the radius of the bend at a node, by its number' }, top_kmh: { type: 'number', range: [10, 160], unit: 'km/h', is: 'its limit where no bend sets a lower one', label: 'Top speed' },
    gaps: { type: 'points', is: 'where the rails are taken up: from and to along it, m' }, buffer_start: { type: 'on/off', is: 'a buffer stop at its start', label: 'Buffer stop at its start' }, buffer_end: { type: 'on/off', is: 'a buffer stop at its end', label: 'Buffer stop at its end' }, hidden: { type: 'on/off', is: 'left out', label: 'Hidden' } },
  crossings: {
    name: { type: 'text', is: 'its name' }, line: { type: 'text', is: 'the line it is on (its id)' }, at: { type: 'point', is: 'where on the line' }, wide_m: { type: 'number', range: [2.5, 24], unit: 'm', is: 'the road\u2019s width', label: 'Road\u2019s width' }, turn_deg: { type: 'number', range: [-60, 60], unit: '\u00b0', is: 'how far the road is turned from square to the track', label: 'Road turned' },
    surface: { type: 'choice', of: SURFACES, is: 'what lies between and beside the rails', label: 'Between the rails' }, guard: { type: 'choice', of: GUARDS, is: 'what stops the road for a train', label: 'Guarded by' },
    warning_signs: { type: 'on/off', is: 'a triangle 60 m before it each way', label: 'Warning signs' }, stop_signs: { type: 'on/off', is: 'STOP before it each way', label: 'STOP signs' }, bollards: { type: 'on/off', is: 'three each side of the road by the rails', label: 'Bollards by the rails' }, blocks: { type: 'on/off', is: 'half-metre blocks at the road\u2019s edges', label: 'Concrete blocks' }, stop_lines: { type: 'on/off', is: 'a white line across each side\u2019s lane', label: 'Stop lines' },
    road_m: { type: 'number', range: [0, 200], unit: 'm', is: 'how far a road is laid each way with it (0: none, where a road is there already)', label: 'Road each way' }, hidden: { type: 'on/off', is: 'left out', label: 'Hidden' } },
  things: {
    name: { type: 'text', is: 'its name' }, line: { type: 'text', is: 'the line it stands by (its id)' }, what: { type: 'choice', of: Object.keys(THINGS), is: Object.entries(THINGS).map(([k, t]) => `${k}: ${t.is}`).join('; '), label: 'What it is' }, at: { type: 'point', is: 'the place on the line it stands beside' }, side: { type: 'choice', of: ['left', 'right'], is: 'which side, looking up the line', label: 'Side' },
    off_m: { type: 'number', range: [0, 30], unit: 'm', is: 'from the track\u2019s middle (a platform: to its edge)', label: 'From the track' }, faces: { type: 'choice', of: ['up the line', 'down the line'], is: 'whose trains it is for: those going up the line, or down it', label: 'For trains going' }, turn_deg: { type: 'number', range: [-180, 180], unit: '\u00b0', is: 'turned from there', label: 'Turned' }, text: { type: 'text', is: 'what it says', label: 'Says' },
    long_m: { type: 'number', range: [2, 400], unit: 'm', is: 'how long', label: 'Length' }, wide_m: { type: 'number', range: [2, 14], unit: 'm', is: 'how wide', label: 'Width' }, top_m: { type: 'number', range: [0.1, 1.2], unit: 'm', is: 'its top over the rails (0.6: level with the Pesa\u2019s floor)', label: 'Height over the rails' }, roof_m: { type: 'number', range: [0, 200], unit: 'm', is: 'how much of it is roofed', label: 'Roofed length' }, drive_out_m: { type: 'number', range: [0, 120], unit: 'm', is: 'how far out from the platform\u2019s edge the car park\u2019s drive meets the road (0: no drive; 38 and more: one)', label: 'Drive, out to the road' }, drive_along_m: { type: 'number', range: [-120, 120], unit: 'm', is: 'where along the station it meets it, from its middle: which end it leaves by, too', label: 'Drive, along' }, old: { type: 'on/off', is: 'plain concrete, no yellow band', label: 'The old line\u2019s, plain' }, hidden: { type: 'on/off', is: 'left out', label: 'Hidden' } },
};
export const FIELDS = F;
const BASE = {
  lines: { name: '', kind: 'new', pts: [], radius: {}, top_kmh: 100, gaps: [], buffer_start: true, buffer_end: true, hidden: false },
  crossings: { name: '', line: '', at: [0, 0], wide_m: 7, turn_deg: 0, surface: 'blocks', guard: 'half barriers', warning_signs: true, stop_signs: false, bollards: false, blocks: false, stop_lines: true, road_m: 80, hidden: false },
  things: { name: '', line: '', what: 'stop', at: [0, 0], side: 'right', off_m: 3, faces: 'up the line', turn_deg: 0, text: '', long_m: 4, wide_m: 5, top_m: 0.6, roof_m: 0, drive_out_m: 0, drive_along_m: -31.5, old: false, hidden: false },
} as const;
const ONE: Record<Sort, string> = { lines: 'line', crossings: 'crossing', things: 'thing' }, SORTS: Sort[] = ['lines', 'crossings', 'things'];
export interface Wrote { ok: boolean; ids: string[]; refused: string[]; adjusted: string[] }
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const blank = (): Wrote => ({ ok: true, ids: [], refused: [], adjusted: [] });

/** told when anything has changed, and asked for the place on a line nearest to one given (none: no such line) */
export interface RailHost { changed(): void; onto(line: string, p: Pt): Pt | null }
export class RailBook {
  lines: RailLine[] = []; crossings: Crossing[] = []; things: Thing[] = [];
  private readonly past: string[] = []; private readonly ahead: string[] = [];
  /** writes go into the step already open (a drag, a slider held) */
  held = false;
  constructor(private readonly host: RailHost) {}
  /** the city's own lines and crossings, always there: set once, before `load` */
  private base: { lines: RailLine[]; crossings: Crossing[]; things: Thing[] } = { lines: [], crossings: [], things: [] };
  city(lines: (Pick<RailLine, 'id' | 'name' | 'kind' | 'pts' | 'top_kmh'>)[], crossings: Partial<Crossing>[], things: Partial<Thing>[] = []): void {
    this.base = { lines: lines.map((l) => ({ ...clone(BASE.lines), ...l, buffer_start: false, buffer_end: false, city: true }) as unknown as RailLine), crossings: crossings.map((c) => ({ ...clone(BASE.crossings), warning_signs: false, stop_lines: false, road_m: 0, ...c }) as unknown as Crossing), things: things.map((t) => ({ ...clone(BASE.things), off_m: THINGS.stop.off, ...t, city: true }) as unknown as Thing) };
  }
  describe(): Record<string, unknown> { return clone({ units: 'metres east and north; a crossing or a thing is given by a place on its line (the nearest is taken)', ...F }); }
  sortOf(id: string): Sort | null { return SORTS.find((s) => (this[s] as Row[]).some((r) => r.id === id)) ?? null; }
  get(id: string): Row | null { const s = this.sortOf(id); return s ? (this[s] as Row[]).find((r) => r.id === id)! : null; }
  list(sort?: Sort): Row[] { return clone(sort ? this[sort] : SORTS.flatMap((s) => this[s] as Row[])); }

  /** put new ones down: each with what it is given, the rest as the fields say */
  place(sort: Sort, list: Record<string, unknown>[]): Wrote {
    const out = blank(), made: Row[] = [];
    if (!SORTS.includes(sort)) { out.refused.push(`sort: one of ${SORTS.join(', ')}`); return this.done(out, () => {}); }
    list.forEach((raw, i) => {
      const { id, ...o } = raw as { id?: string }, where = `${ONE[sort]} ${i + 1}`, v = this.check(sort, o, where, out), taken = (k: string): boolean => !!this.get(k) || made.some((m) => m.id === k);
      if (id !== undefined && taken(id)) { out.refused.push(`${where}: the id '${id}' is taken`); return; }
      if (sort === 'lines' && !((v.pts as Pt[] | undefined)?.length)) { out.refused.push(`${where}: pts is needed: [[east, north], ...]`); return; }
      let n = 1; while (taken(`${ONE[sort]}-${n}`)) n++;
      const t = sort === 'things' ? THINGS[(v.what as string) ?? 'stop'] : null, own = t ? { off_m: t.off, text: t.text ?? '', ...(v.what === 'platform' ? { long_m: 90, side: 'left' } : v.what === 'station' ? { long_m: 200, wide_m: 6.5, side: 'right' } : {}) } : {};
      const r = { id: id ?? `${ONE[sort]}-${n}`, ...clone(BASE[sort]), name: `${t?.label ?? ONE[sort][0].toUpperCase() + ONE[sort].slice(1)} ${n}`, ...own, ...v } as unknown as Row;
      if (sort !== 'lines' && !this.home(r as Crossing, where, out)) return;
      made.push(r);
    });
    return this.done(out, () => { (this[sort] as Row[]).push(...made); out.ids = made.map((m) => m.id); });
  }
  /** change some: [{ id, ...what changes }] */
  set(list: ({ id: string } & Record<string, unknown>)[]): Wrote {
    const out = blank(), todo: [Row, Record<string, unknown>][] = [];
    for (const { id, ...o } of list) {
      const s = this.sortOf(id); if (!s) { out.refused.push(`nothing here is called '${id}'. list() has every id`); continue; }
      const v = this.check(s, o, id, out), r = this.get(id)!;
      const own = this.get(id)!; if ('city' in own && own.city !== undefined) { const no = Object.keys(v).filter((k) => (s === 'lines' ? k !== 'top_kmh' : s === 'things' ? ['line', 'what'].includes(k) : ['at', 'line', 'turn_deg', 'road_m', 'name'].includes(k))); if (no.length) { out.refused.push(`${id}: the city\u2019s own, from the map: its ${no.join(', ')} cannot be changed here`); continue; } }
      if (s !== 'lines' && (v.at || v.line)) { const to = { ...r, ...v } as Crossing; if (!this.home(to, id, out)) continue; v.at = to.at; }
      out.ids.push(id); todo.push([r, v]);
    }
    return this.done(out, () => { for (const [r, v] of todo) { Object.assign(r, v); if (v.pts) { const l = r as RailLine; for (const k of Object.keys(l.radius)) if (+k >= l.pts.length) delete l.radius[k]; } if (v.pts || v.radius) this.follow(r.id); } });
  }
  remove(ids: string[]): Wrote {
    const out = blank(), hide: (Crossing | Thing)[] = []; out.ids = ids; out.refused = ids.filter((i) => !this.get(i)).map((i) => `nothing here is called '${i}'`);
    for (const l of this.lines) if (l.city && ids.includes(l.id)) out.refused.push(`${l.name}: the city\u2019s own line is not taken out`);
    // (what is on a line goes with it; a crossing or a stop of the city's own is left out, and can be shown again)
    for (const c of [...this.crossings, ...this.things]) if (c.city !== undefined && ids.includes(c.id) && !out.refused.length) { ids = ids.filter((i) => i !== c.id); hide.push(c); }
    return this.done(out, () => { for (const c of hide) c.hidden = true; const gone = (r: Row): boolean => ids.includes(r.id) || ('line' in r && ids.includes(r.line)); this.lines = this.lines.filter((r) => !gone(r)); this.crossings = this.crossings.filter((r) => !gone(r)); this.things = this.things.filter((r) => !gone(r)); });
  }
  duplicate(ids: string[]): Wrote {
    const out = blank();
    const all = ids.flatMap((id) => { const s = this.sortOf(id); if (!s) { out.refused.push(`nothing here is called '${id}'`); return []; } if (s === 'lines' && (this.get(id) as RailLine).city) { out.refused.push(`${id}: the city\u2019s own line is not copied`); return []; } const { id: _, name, city: _c, ...o } = clone(this.get(id)!) as Row & { pts?: Pt[]; at?: Pt; city?: unknown }; if (o.pts) o.pts = o.pts.map(([x, y]) => [x + 5, y - 5] as Pt); if (o.at) o.at = [o.at[0] + 12, o.at[1]]; return [[s, { ...o, name: `${name} copy` }]] as [Sort, Record<string, unknown>][]; });
    if (out.refused.length) { out.ok = false; return out; }
    const was = this.held; for (const [s, o] of all) { const w = this.place(s, [o]); out.ids.push(...w.ids); this.held = true; } this.held = was;
    return out;
  }
  /** a node more on a line, before node `at` (its end: pts.length) */
  addNode(id: string, at: number, p: Pt): Wrote {
    const out = blank(), l = this.lines.find((r) => r.id === id); if (l?.city) out.refused.push(`${l.name}: the city\u2019s own line keeps its course`); else if (!l) out.refused.push(`no line '${id}'`); else out.ids = [id];
    return this.done(out, () => { l!.radius = Object.fromEntries(Object.entries(l!.radius).map(([k, v]) => [+k >= at ? +k + 1 : k, v])); l!.pts.splice(at, 0, p); this.follow(id); });
  }
  removeNodes(id: string, nodes: number[]): Wrote {
    const out = blank(), l = this.lines.find((r) => r.id === id); if (!l) out.refused.push(`no line '${id}'`); else { out.ids = [id]; for (const n of nodes) if (!l.pts[n]) out.refused.push(`${id}: no node ${n}; it has ${l.pts.length}`); }
    if (l && l.pts.length - new Set(nodes).size < 2) return out.refused.length ? this.done(out, () => {}) : this.remove([id]);
    return this.done(out, () => { const keep = l!.pts.map((_, i) => i).filter((i) => !nodes.includes(i)); l!.radius = Object.fromEntries(keep.flatMap((i, k) => (l!.radius[i] ? [[k, l!.radius[i]]] : []))); l!.pts = keep.map((i) => l!.pts[i]); this.follow(id); });
  }
  save(): SavedRail {
    const slim = (s: Sort): Record<string, unknown>[] => (this[s] as (Row & { city?: unknown })[]).filter((r) => r.city === undefined).map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => k === 'id' || k === 'name' || k === 'what' || JSON.stringify(v) !== JSON.stringify((BASE[s] as Record<string, unknown>)[k]))));
    const own = slim('crossings'), things = slim('things'), city: Record<string, object> = {};
    for (const r of [...this.lines, ...this.crossings, ...this.things] as (Row & { city?: unknown })[]) { if (r.city === undefined) continue; const b = ([...this.base.lines, ...this.base.crossings, ...this.base.things] as Row[]).find((x) => x.id === r.id); if (!b) continue; const d = Object.entries(r).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((b as unknown as Record<string, unknown>)[k])); if (d.length) city[r.id] = Object.fromEntries(d); }
    return clone({ version: 1, lines: slim('lines'), ...(own.length && { crossings: own }), ...(things.length && { things }), ...(Object.keys(city).length && { city }) }) as SavedRail;
  }
  load(s: SavedRail): void {
    if (s?.version !== 1) throw new Error(`a railway saved as version ${String(s?.version)}: this reads version 1`);
    const full = <T,>(k: Sort, l: object[] | undefined): T[] => clone(l ?? []).map((r) => ({ ...clone(BASE[k]), ...r }) as T);
    const own = <T extends Row>(l: T[]): T[] => clone(l).map((r) => ({ ...r, ...s.city?.[r.id] }));
    this.lines = [...own(this.base.lines), ...full<RailLine>('lines', s.lines)]; this.crossings = [...own(this.base.crossings), ...full<Crossing>('crossings', s.crossings)]; this.things = [...own(this.base.things), ...full<Thing>('things', s.things)]; this.host.changed();
  }
  undo(): boolean { return this.swap(this.past, this.ahead); }
  redo(): boolean { return this.swap(this.ahead, this.past); }
  private swap(from: string[], to: string[]): boolean { const s = from.pop(); if (!s) return false; to.push(JSON.stringify(this.save())); this.load(JSON.parse(s) as SavedRail); return true; }
  /** a crossing or thing brought onto its line (the nearest one, if none is named) */
  private home(r: Crossing | Thing, where: string, out: Wrote): boolean {
    const try1 = (l: string): Pt | null => this.host.onto(l, r.at), lines = r.line ? [r.line] : this.lines.filter((l) => !l.hidden).map((l) => l.id); let best = Infinity, put: [string, Pt] | null = null;
    for (const l of lines) { const p = try1(l); if (p) { const d = Math.hypot(p[0] - r.at[0], p[1] - r.at[1]); if (d < best) { best = d; put = [l, p]; } } }
    if (!put) { out.refused.push(`${where}: ${r.line ? `no line '${r.line}'` : 'there is no line to put it on'}`); return false; }
    r.line = put[0]; r.at = [+put[1][0].toFixed(2), +put[1][1].toFixed(2)];
    if ('guard' in r) { const on = this.crossings.find((c) => c.id !== r.id && c.line === r.line && !c.hidden && Math.hypot(c.at[0] - r.at[0], c.at[1] - r.at[1]) < (c.wide_m + r.wide_m) / 2); if (on) { out.refused.push(`${where}: ${on.name} is there already (its road is ${on.wide_m} m wide)`); return false; } }
    return true;
  }
  /** what is on a line whose course has changed, brought onto it */
  private follow(id: string): void { for (const r of [...this.crossings, ...this.things]) if (r.line === id) { const p = this.host.onto(id, r.at); if (p) r.at = [+p[0].toFixed(2), +p[1].toFixed(2)]; } }
  private check(sort: Sort, o: object, where: string, out: Wrote): Record<string, unknown> {
    const v: Record<string, unknown> = {}, num = (x: unknown, r: [number, number] | undefined, k: string): number | null => { if (typeof x !== 'number' || !Number.isFinite(x)) { out.refused.push(`${where}.${k}: a number`); return null; } const c = r ? Math.min(r[1], Math.max(r[0], x)) : x; if (c !== x) out.adjusted.push(`${where}.${k}: ${x} is outside ${r![0]} to ${r![1]}; ${c} is used`); return c; };
    const pt = (x: unknown): x is Pt => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isFinite(n));
    for (const [k, x] of Object.entries(o)) {
      const f = F[sort][k]; if (!f) { out.refused.push(`${where}: no field '${k}'. One of: ${Object.keys(F[sort]).join(', ')}`); continue; }
      if (f.type === 'number') { const c = num(x, f.range, k); if (c !== null) v[k] = c; }
      else if (f.type === 'numbers') { const q: Record<string, number> = {}; for (const [n, r] of Object.entries((x ?? {}) as Record<string, unknown>)) if (r) { const c = num(r, f.range, `${k}.${n}`); if (c !== null) q[n] = c; } v[k] = q; }
      else if (f.type === 'choice') { if (!f.of!.includes(x as string)) out.refused.push(`${where}.${k}: one of ${f.of!.join(', ')}`); else v[k] = x; }
      else if (f.type === 'on/off') v[k] = !!x;
      else if (f.type === 'point') { if (!pt(x)) out.refused.push(`${where}.${k}: [east, north]`); else v[k] = [...x]; }
      else if (f.type === 'points') { if (!Array.isArray(x) || !x.every(pt)) out.refused.push(`${where}.${k}: [[a, b], ...]`); else v[k] = clone(x); }
      else v[k] = String(x ?? '').slice(0, 120);
    }
    return v;
  }
  private done(out: Wrote, go: () => void): Wrote {
    out.ok = !out.refused.length; if (!out.ok) { out.ids = []; return out; }
    if (!this.held) { this.past.push(JSON.stringify(this.save())); if (this.past.length > 100) this.past.shift(); this.ahead.length = 0; }
    go(); this.host.changed(); return out;
  }
}
