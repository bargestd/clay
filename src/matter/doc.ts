// What things are made of and how they behave, as a document people and agents write (docs/research/physics-properties): a list of
// placed things, and only what was changed from the engine's own numbers, on one thing, on every one of its kind, or on a material.
// The nearest answer wins: this one, its kind, its material, the material's parent. The panel, the drag tools and an agent all go
// through these functions; the engine (wasm/accra-phys/src/matter) works out the rest and answers `card`.
import type { Lists } from './protocol';

export type Level = 'this' | 'kind' | 'material';
export type Value = number | string | boolean;
export type Fields = Partial<Record<Key, Value>>;
export interface ThingDoc { id: string; n: number; kind: string; /** east, north, up */ at_m: [number, number, number]; turn_deg: number; /** by part name */ set: Record<string, Fields> }
export interface SavedMatter { version: 1; things: ThingDoc[]; kinds: Record<string, Record<string, Fields>>; materials: Record<string, Fields> }

interface Field { i: number; label: string; what: string; group: 'made' | 'breaks' | 'held' | 'sound' | 'grip'; unit?: string; range?: [number, number, number]; of?: readonly string[]; /** its options in words */ words?: readonly string[]; own?: boolean; advanced?: boolean; log?: boolean; flag?: boolean }
/** wasm/accra-phys/src/matter/table.rs `f`: each field's place in a row, and its words */
export const FIELDS = {
  material: { i: 19, label: 'Material', what: 'What it is made of. Everything below comes from it until you say otherwise.', group: 'made', own: true },
  kg: { i: 14, label: 'Weight', what: 'Worked out from its size and its material. Type another only where it plays badly.', group: 'made', unit: 'kg', range: [0.01, 5000, 0.01], own: true, log: true },
  thick_mm: { i: 12, label: 'Sheet or shell', what: 'How thick the metal, glass or plastic is; 0 is solid right through.', group: 'made', unit: 'mm', range: [0, 40, 0.1] },
  density: { i: 0, label: 'Density', what: 'Water is 1,000: anything lighter floats.', group: 'made', unit: 'kg/m³', range: [20, 9000, 10], advanced: true },
  hard: { i: 8, label: 'Hardness', what: 'In a blow the softer side takes more of it. It also makes the sound sharper.', group: 'made', range: [0, 1, 0.01], advanced: true },
  tough: { i: 13, label: 'Toughness', what: 'Weak 0.4, normal 1, tough 3, never 1,000,000,000: how many times harder it is to mark and to break.', group: 'breaks', range: [0.05, 10, 0.05], own: true },
  way: { i: 7, label: 'How it goes', what: 'What a hard enough blow does to it.', group: 'breaks', of: ['holds', 'dents', 'cracks', 'crumbles', 'shatters', 'splinters', 'tears', 'squashes', 'bursts', 'dices', 'splits', 'sags'], words: ['Holds', 'Dents', 'Cracks, then breaks', 'Crumbles', 'Shatters', 'Splinters', 'Tears', 'Squashes', 'Bursts', 'Falls into small dice', 'Splits, and pours', 'Cracks all over and sags'] },
  gives_j: { i: 5, label: 'Marked by', what: 'The blow that leaves a mark, for a litre of it.', group: 'breaks', unit: 'J', range: [0, 2000, 0.5], advanced: true },
  breaks_j: { i: 6, label: 'Broken by', what: 'The blow that breaks it, for a litre of it.', group: 'breaks', unit: 'J', range: [0.5, 20000, 0.5], advanced: true },
  yield_mpa: { i: 4, label: 'Yield', what: 'How strong the stuff itself is: how deep a dent goes in sheet.', group: 'breaks', unit: 'MPa', range: [0.1, 600, 0.1], advanced: true },
  held: { i: 15, label: 'How it is held', what: 'Loose, fixed for good, or fixed until something hits it hard enough. Welded parts bend as one, a post in the ground folds at its foot, a leaf swings, a nailed frame leans.', group: 'held', of: ['nothing_there', 'fixed', 'until_hit', 'loose', 'welded', 'rooted', 'hinged', 'nailed'], words: ['Nothing to bump into', 'Fixed for good', 'Fixed until hit hard', 'Loose', 'Welded in', 'In the ground: folds at its foot', 'Hinged', 'Nailed'], own: true },
  held_j: { i: 16, label: 'Knocked off by', what: 'The blow that takes it off what holds it.', group: 'held', unit: 'J', range: [0, 60000, 10], own: true },
  comes_back: { i: 18, label: 'Comes back once you have left', what: 'Off: it stays broken, or wherever it was left.', group: 'held', own: true, flag: true },
  sound: { i: 9, label: 'Sounds like', what: 'The recordings it makes when it is struck, dropped, dragged or broken.', group: 'sound' },
  pitch: { i: 10, label: 'Pitch', what: 'Heavier things already sound deeper; this is on top.', group: 'sound', range: [0.4, 2.4, 0.01] },
  loud: { i: 11, label: 'Loudness', what: 'How loud it is for the blow it takes.', group: 'sound', range: [0, 2, 0.05] },
  grip_dry: { i: 1, label: 'Grip, dry', what: '0 is ice, 1 is a tyre on a dry road. Two things that touch share the mean of theirs.', group: 'grip', range: [0, 1.2, 0.01] },
  grip_wet: { i: 2, label: 'Grip, wet', what: 'In rain, or in a puddle.', group: 'grip', range: [0, 1.2, 0.01] },
  bounce: { i: 3, label: 'Bounce', what: 'How much of its speed it comes back with.', group: 'grip', range: [0, 0.95, 0.01] },
} as const satisfies Record<string, Field>;
export type Key = keyof typeof FIELDS;
export const KEYS = Object.keys(FIELDS) as Key[];
export const field = (k: Key): Field => FIELDS[k];
/** where a value is from (mod.rs Book::part) */
export const FROM = ['this one', 'every one of its kind', 'how its kind is made', 'a change to the material', 'its material', 'its material\'s family', 'the plain value'] as const;

/** the engine's worker, by name */
export type Call = (f: string, ...a: unknown[]) => Promise<unknown>;
export interface Card {
  thing: string | null; kind: string; part: string; material: string;
  values: Record<Key, Value>; from: Record<Key, number>;
  weighs_kg: number; litres: number; marked_by_j: number; broken_by_j: number; knocked_off_by_j: number; wear: number; still_there: boolean; floats: boolean;
  /** in words: a saloon car at so many km/h, or dropped on concrete from so many metres */
  marked_by_car_kmh: number; broken_by_car_kmh: number; knocked_off_by_car_kmh: number; marked_when_dropped_m: number; broken_when_dropped_m: number;
}
export interface Wrote { ok: boolean; ids: string[]; note?: string }

export class MatterBook {
  things: ThingDoc[] = [];
  kindSet: Record<string, Record<string, Fields>> = {};
  matSet: Record<string, Fields> = {};
  private next = 0;
  private past: string[] = []; private ahead: string[] = [];
  private stamp = '';
  constructor(readonly lists: Lists, private readonly call: Call, private readonly changed: (what: 'things' | 'values') => void) {}

  // ---- what there is
  describe(): object { return { what: 'Things and what they are made of. at_m is [east, north, up] in metres.', levels: 'set(id, part, fields, level): this = this one; kind = every one of its kind; material = everything made of it', fields: Object.fromEntries(KEYS.map((k) => { const f = field(k); return [k, { label: f.label, what: f.what, ...(f.unit ? { unit: f.unit } : {}), ...(f.range ? { from: f.range[0], to: f.range[1] } : {}), ...(k === 'material' ? { one_of: 'materials()' } : k === 'sound' ? { one_of: this.lists.sets.map((s) => s.id) } : f.of ? { one_of: f.of } : f.flag ? { one_of: [true, false] } : {}) }]; })), hit_with: this.lists.rams.map((r) => ({ id: r.id, name: r.name, kg: r.kg, usual_kmh: r.kmh })) }; }
  materials(): object[] { return this.lists.mats.slice(1).map((m) => ({ id: m.id, name: m.name, family: m.parent || null, group: m.group, changed: this.matSet[m.id] ?? {} })); }
  kinds(): object[] { return this.lists.kinds.map((k) => ({ id: k.id, name: k.name, group: k.group, what: k.say, parts: k.parts.map((p) => ({ name: p.name, material: p.mat })) })); }
  list(): ThingDoc[] { return structuredClone(this.things); }
  get(id: string): ThingDoc | undefined { return this.things.find((t) => t.id === id); }
  byN(n: number): ThingDoc | undefined { return this.things.find((t) => t.n === n); }
  kindOf(id: string): Lists['kinds'][number] | undefined { return this.lists.kinds.find((k) => k.id === id); }
  matN(id: string): number { return Math.max(0, this.lists.mats.findIndex((m) => m.id === id)); }

  // ---- numbers to words and back
  private enc(k: Key, v: Value): number {
    const f = field(k);
    if (k === 'material') { const n = this.lists.mats.findIndex((m) => m.id === v); if (n < 1) throw new Error(`No material "${String(v)}": see materials()`); return n; }
    if (k === 'sound') { const n = this.lists.sets.findIndex((s) => s.id === v); if (n < 0) throw new Error(`No sound "${String(v)}": one of ${this.lists.sets.map((s) => s.id).join(', ')}`); return n; }
    if (f.of) { const n = f.of.indexOf(String(v)); if (n < 0) throw new Error(`${k} is one of ${f.of.join(', ')}`); return n; }
    if (f.flag) return v ? 1 : 0;
    const x = Number(v);
    if (!Number.isFinite(x)) throw new Error(`${k} is a number`);
    if (x < (f.range?.[0] ?? -Infinity)) throw new Error(`${k} is ${f.range![0]} or more`);
    return x;
  }
  private dec(k: Key, x: number): Value {
    const f = field(k);
    return k === 'material' ? this.lists.mats[x]?.id ?? '' : k === 'sound' ? this.lists.sets[x]?.id ?? 'none' : f.of ? f.of[x] ?? f.of[0] : f.flag ? x !== 0 : +x.toPrecision(6);
  }

  // ---- things
  private own(t: ThingDoc): Float32Array {
    const parts = this.kindOf(t.kind)!.parts, n = this.lists.fields, o = new Float32Array(parts.length * n).fill(NaN);
    if (!Object.keys(t.set).length) return new Float32Array(0);
    parts.forEach((p, i) => { for (const [k, v] of Object.entries(t.set[p.name] ?? {}) as [Key, Value][]) o[i * n + field(k).i] = this.enc(k, v); });
    return o;
  }
  private send(t: ThingDoc): void { void this.call('place', t.n, this.kindOf(t.kind)!.n, t.at_m[0], t.at_m[2], -t.at_m[1], (t.turn_deg * Math.PI) / 180, this.own(t)); }
  place(what: { kind: string; at_m: [number, number, number?]; turn_deg?: number; set?: Record<string, Fields> }[] | { kind: string; at_m: [number, number, number?]; turn_deg?: number; set?: Record<string, Fields> }): Wrote {
    const list = Array.isArray(what) ? what : [what], out: string[] = [];
    for (const w of list) if (!this.kindOf(w.kind)) return { ok: false, ids: [], note: `No kind "${w.kind}": see kinds()` };
    if (this.things.length + list.length > 160) return { ok: false, ids: [], note: 'The yard holds 160 things.' };
    this.mark();
    for (const w of list) {
      const n = this.next++, t: ThingDoc = { id: `${w.kind.replace('sample:', '')}-${n}`, n, kind: w.kind, at_m: [w.at_m[0], w.at_m[1], w.at_m[2] ?? 0], turn_deg: w.turn_deg ?? 0, set: structuredClone(w.set ?? {}) };
      this.things.push(t); this.send(t); out.push(t.id);
    }
    this.changed('things');
    return { ok: true, ids: out };
  }
  move(id: string, at_m: [number, number, number?], turn_deg?: number): Wrote {
    const t = this.get(id);
    if (!t) return { ok: false, ids: [], note: `Nothing called ${id}` };
    this.mark();
    t.at_m = [at_m[0], at_m[1], at_m[2] ?? t.at_m[2]]; if (turn_deg !== undefined) t.turn_deg = turn_deg;
    this.send(t); this.changed('things');
    return { ok: true, ids: [id] };
  }
  remove(ids: string | string[]): Wrote {
    const gone = this.things.filter((t) => ([] as string[]).concat(ids).includes(t.id));
    if (!gone.length) return { ok: false, ids: [], note: 'None of those is here.' };
    this.mark();
    for (const t of gone) void this.call('unplace', t.n);
    this.things = this.things.filter((t) => !gone.includes(t)); this.changed('things');
    return { ok: true, ids: gone.map((t) => t.id) };
  }

  // ---- what it is made of and how it behaves
  /** `part` '' or '*': every part */
  set(id: string, part: string, fields: Fields, level: Level = 'this'): Wrote {
    const t = this.get(id), k = t && this.kindOf(t.kind);
    if (!t || !k) return { ok: false, ids: [], note: `Nothing called ${id}` };
    const names = !part || part === '*' ? k.parts.map((p) => p.name) : [part];
    if (names.some((n) => !k.parts.some((p) => p.name === n))) return { ok: false, ids: [], note: `${k.name} has no part "${part}": ${k.parts.map((p) => p.name).join(', ')}` };
    if (level === 'material') return this.setMaterial(this.materialOf(t, names[0]), fields);
    this.check(fields);
    this.mark();
    const into = level === 'kind' ? (this.kindSet[t.kind] ??= {}) : t.set;
    for (const n of names) Object.assign(into[n] ??= {}, fields);
    if (level === 'kind') for (const n of names) for (const o of this.things) if (o.kind === t.kind && o.set[n]) { for (const f of Object.keys(fields) as Key[]) if (o === t) delete o.set[n][f]; if (!Object.keys(o.set[n]).length) delete o.set[n]; }
    this.push(level === 'kind' ? this.things.filter((o) => o.kind === t.kind) : [t], level === 'kind' ? t.kind : null);
    return { ok: true, ids: level === 'kind' ? this.things.filter((o) => o.kind === t.kind).map((o) => o.id) : [id] };
  }
  setMaterial(id: string, fields: Fields): Wrote {
    if (this.lists.mats.findIndex((m) => m.id === id) < 1) return { ok: false, ids: [], note: `No material "${id}": see materials()` };
    const own = (Object.keys(fields) as Key[]).filter((k) => field(k).own);
    if (own.length) return { ok: false, ids: [], note: `${own.join(', ')} belongs to a thing, not to a material` };
    this.check(fields);
    this.mark();
    Object.assign(this.matSet[id] ??= {}, fields);
    this.pushMat(id); this.push(this.things, null);
    return { ok: true, ids: this.usedBy(id) };
  }
  /** back to what it would be without the change made at that level (every field of it, or some) */
  revert(id: string, part: string, level: Level = 'this', keys?: Key[]): Wrote {
    const t = this.get(id);
    if (!t) return { ok: false, ids: [], note: `Nothing called ${id}` };
    this.mark();
    const cut = (o: Record<string, Fields>, n: string): void => { if (!o[n]) return; for (const k of keys ?? (Object.keys(o[n]) as Key[])) delete o[n][k]; if (!Object.keys(o[n]).length) delete o[n]; };
    const names = !part || part === '*' ? this.kindOf(t.kind)!.parts.map((p) => p.name) : [part];
    if (level === 'material') { const m = this.materialOf(t, names[0]); cut(this.matSet, m); this.pushMat(m); this.push(this.things, null); return { ok: true, ids: this.usedBy(m) }; }
    for (const n of names) cut(level === 'kind' ? (this.kindSet[t.kind] ??= {}) : t.set, n);
    this.push(level === 'kind' ? this.things.filter((o) => o.kind === t.kind) : [t], level === 'kind' ? t.kind : null);
    return { ok: true, ids: [id] };
  }
  revertMaterial(id: string): Wrote { this.mark(); delete this.matSet[id]; this.pushMat(id); this.push(this.things, null); return { ok: true, ids: this.usedBy(id) }; }
  materialOf(t: ThingDoc, part: string): string { return String(t.set[part]?.material ?? this.kindSet[t.kind]?.[part]?.material ?? this.kindOf(t.kind)!.parts.find((p) => p.name === part)!.mat); }
  usedBy(mat: string): string[] { return this.things.filter((t) => this.kindOf(t.kind)!.parts.some((p) => this.materialOf(t, p.name) === mat)).map((t) => t.id); }
  private check(f: Fields): void { for (const [k, v] of Object.entries(f) as [Key, Value][]) { if (!(k in FIELDS)) throw new Error(`No field "${k}": see describe()`); this.enc(k, v); } }
  private pushMat(id: string): void { const m = this.matN(id); for (const k of KEYS) if (!field(k).own) void this.call('set_mat', m, field(k).i, this.matSet[id]?.[k] === undefined ? NaN : this.enc(k, this.matSet[id][k]!)); }
  private pushKind(kind: string): void { const k = this.kindOf(kind)!; k.parts.forEach((p, i) => { for (const f of KEYS) { const v = this.kindSet[kind]?.[p.name]?.[f]; void this.call('set_kind', k.n, i, field(f).i, v === undefined ? NaN : this.enc(f, v)); } }); }
  private push(things: ThingDoc[], kind: string | null): void { if (kind !== null) this.pushKind(kind); for (const t of things) this.send(t); this.changed('values'); }

  /** everything known of a part, where each value is from, and what it takes in words */
  async card(id: string, part = ''): Promise<Card> { const t = this.get(id); if (!t) throw new Error(`Nothing called ${id}`); return this.read(t.n, t.kind, part, id); }
  private async read(n: number, kind: string, part: string, id: string | null): Promise<Card> {
    const k = this.kindOf(kind)!, i = Math.max(0, k.parts.findIndex((p) => p.name === part)), c = await this.call('card', n, k.n, i) as Float32Array, F = this.lists.fields, r = F * 2, num = (x: number): number => (x > 1e8 ? Infinity : +x.toPrecision(4));
    return { thing: id, kind, part: k.parts[i].name, material: this.lists.mats[c[19]].id, values: Object.fromEntries(KEYS.map((q) => [q, q === 'kg' ? num(c[r]) : this.dec(q, c[field(q).i])])) as Card['values'], from: Object.fromEntries(KEYS.map((q) => [q, c[F + field(q).i]])) as Card['from'],
      weighs_kg: num(c[r]), litres: num(c[r + 1]), marked_by_j: num(c[r + 2]), broken_by_j: num(c[r + 3]), knocked_off_by_j: num(c[r + 4]), wear: num(c[r + 5]), still_there: c[r + 6] === 1, floats: c[r + 7] < 1,
      marked_by_car_kmh: num(c[r + 9]), broken_by_car_kmh: num(c[r + 10]), knocked_off_by_car_kmh: num(c[r + 11]), marked_when_dropped_m: num(c[r + 12]), broken_when_dropped_m: num(c[r + 13]) };
  }
  async material(id: string): Promise<{ values: Partial<Record<Key, Value>>; from: Partial<Record<Key, number>> }> {
    const c = await this.call('mat_card', this.matN(id)) as Float32Array, n = c.length / 2, ks = KEYS.filter((k) => !field(k).own && field(k).i < n);
    return { values: Object.fromEntries(ks.map((k) => [k, this.dec(k, c[field(k).i])])), from: Object.fromEntries(ks.map((k) => [k, c[n + field(k).i]])) };
  }

  // ---- kept
  save(): SavedMatter { return structuredClone({ version: 1, things: this.things, kinds: this.kindSet, materials: this.matSet }); }
  load(s: SavedMatter, keep = false): void {
    if (s.version !== 1 || !Array.isArray(s.things)) throw new Error('Not a saved yard.');
    if (!keep) this.mark();
    const kinds = new Set([...Object.keys(this.kindSet), ...Object.keys(s.kinds ?? {})]), mats = new Set([...Object.keys(this.matSet), ...Object.keys(s.materials ?? {})]);
    for (const t of this.things) void this.call('unplace', t.n);
    this.things = structuredClone(s.things).filter((t) => this.kindOf(t.kind)); this.kindSet = structuredClone(s.kinds ?? {}); this.matSet = structuredClone(s.materials ?? {});
    this.next = Math.max(this.next, ...this.things.map((t) => t.n + 1), 0);
    for (const k of kinds) if (this.kindOf(k)) this.pushKind(k);
    for (const m of mats) this.pushMat(m);
    for (const t of this.things) this.send(t);
    this.changed('things');
  }
  /** changes within one drag of a slider are one step */
  private mark(): void {
    const now = JSON.stringify(this.save()), t = performance.now();
    if (now === this.stamp) return;
    if (t - this.at > 700 || !this.past.length) { this.past.push(now); if (this.past.length > 60) this.past.shift(); }
    this.at = t; this.ahead = [];
  }
  private at = -1e9;
  undo(): boolean { const p = this.past.pop(); if (!p) return false; this.ahead.push(JSON.stringify(this.save())); this.load(JSON.parse(p) as SavedMatter, true); this.at = -1e9; return true; }
  redo(): boolean { const p = this.ahead.pop(); if (!p) return false; this.past.push(JSON.stringify(this.save())); this.load(JSON.parse(p) as SavedMatter, true); this.at = -1e9; return true; }
}
