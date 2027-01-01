// What stands in the terminal, changed by hand: picked, moved, turned, copied, taken away and put back, in any of its three halls, with what bars the way at it. The records, the picking and the walk are
// Rust (wasm/accra-airport edit.rs); this hands them to the store that draws, keeps the steps back and forward, and what is saved. Made the first time an editor opens it; till then it costs nothing.
import * as THREE from 'three';
import type { Hall } from './hall';

/** one thing: which hall, which part, which one of it */
export type Thing = { hall: number; part: number; i: number };
/** how one of them is: there or not, from which it was made, its matrix (three's axes) */
type State = { on: boolean; from: number; m: number[] };
type Step = { of: Thing; was: State; now: State }[];
/** what is saved: a hall's file, the part's name, which, from which, there or not, where */
export type Saved = [hall: string, part: string, i: number, from: number, on: 0 | 1, m: number[]][];
export const sameThing = (a: Thing, b: Thing): boolean => a.hall === b.hall && a.part === b.part && a.i === b.i;

/** its parts by the names a person gives them (the others are named well enough) */
const CALLED: Record<string, string> = { arch: 'Metal detector', console: 'X-ray desk', egate: 'Passport gate', 'fix-basin': 'Basin', 'fix-bin': 'Toilet bin', 'fix-dryer': 'Hand dryer', 'fix-roll': 'Paper holder', 'fix-soap': 'Soap', 'fix-towel': 'Towel holder', 'fix-urinal': 'Urinal', 'fix-wc': 'Toilet', machine: 'Check-in machine', rollers: 'Roller table', scanner: 'X-ray scanner', tray: 'Tray', couch: 'Clinic couch', totem: 'Sign stand', trough: 'Planter', vase: 'Tall vase and fern', pot: 'Planted pot', hedge: 'Hedge', bush: 'Bush', nozzle: 'Ceiling nozzle', pendant: 'Hanging lamp', post: 'Rope post', officer: 'Passport booth chair', podium: 'Gate desk', desk: 'Check-in desk', dress: 'Desk top things', seats: 'Seats', 'seats blue': 'Seats, blue', scale: 'Scales', bin: 'Bin', belt: 'Belt plate', monstera: 'Monstera' };
export const called = (n: string): string => CALLED[n] ?? n.replace(/^case /, 'Suitcase, ').replace(/^./, (c) => c.toUpperCase());

export class HallEdits {
  private readonly back: Step[] = []; private readonly fore: Step[] = []; private readonly parts: string[][]; private readonly hidden = new Set<string>();
  /** `hear`: something changed, where the plants stand too when `green` */
  constructor(private readonly halls: readonly Hall[], private readonly hear: (green: boolean) => void) {
    this.parts = halls.map((h) => { const n = h.core.parts(), own = new Float32Array(n * 6); for (let k = 0; k < n; k++) { const b = h.ownBox(k); if (b) own.set([...b.min.toArray(), ...b.max.toArray()], k * 6); } h.core.edit_open(own); return Array.from({ length: n }, (_, k) => h.core.part_name(k)); });
  }
  name(t: Thing): string { return called(this.parts[t.hall][t.part]); }
  /** the nearest thing under a ray, and how far the nearest wall is */
  pick(r: THREE.Ray): Thing | null { const { origin: o, direction: d } = r; let far = 400, got: Thing | null = null; for (const h of this.halls) if (h.group.visible) far = Math.min(far, h.core.edit_wall(o.x, o.y, o.z, d.x, d.y, d.z) + 0.02);
    this.halls.forEach((h, hall) => { if (!h.group.visible) return; const q = h.core.edit_pick(o.x, o.y, o.z, d.x, d.y, d.z, far); if (q.length && !this.hidden.has(`${hall}/${q[1]}`)) { far = q[0]; got = { hall, part: q[1], i: q[2] }; } }); return got; }
  matrix(t: Thing, to = new THREE.Matrix4()): THREE.Matrix4 { return to.fromArray(this.halls[t.hall].core.edit_at(t.part, t.i)); }
  box(t: Thing): THREE.Box3 { const b = this.halls[t.hall].core.edit_box(t.part); return new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); }
  has(t: Thing): boolean { return this.halls[t.hall].core.edit_on(t.part, t.i); }
  private state(t: Thing): State { const c = this.halls[t.hall].core, m = c.edit_at(t.part, t.i); return { on: c.edit_on(t.part, t.i), from: c.edit_from(t.part, t.i), m: Array.from(m) }; }
  private put(t: Thing, s: State): void {
    const c = this.halls[t.hall].core, walk = this.halls[0].core, key = (i: number): number => t.hall * 2 ** 24 + t.part * 2 ** 16 + i; c.edit_put(t.part, t.i, s.from, s.on, new Float32Array(s.m));
    walk.edit_walk(key(t.i), key(s.from), c.edit_was(t.part, t.i), c.edit_box(t.part), s.on, new Float32Array(s.m));
  }
  private shown(things: readonly Thing[]): void { const seen = new Set<string>(); let green = false; for (const t of things) { const k = `${t.hall}/${t.part}`; if (seen.has(k)) continue; seen.add(k); this.halls[t.hall].again(t.part, this.hidden.has(k)); green ||= /^(hedge|bush|vase|pot|monstera)$/.test(this.parts[t.hall][t.part]); } this.hear(green); }
  /** drawn there while it is dragged: nothing kept yet, nobody is stopped by it */
  drag(things: readonly Thing[], to: readonly THREE.Matrix4[]): void { things.forEach((t, k) => { const c = this.halls[t.hall].core; c.edit_put(t.part, t.i, c.edit_from(t.part, t.i), true, new Float32Array(to[k].elements)); }); this.shown(things); }
  /** they stand there now; `was`: where they were before the drag */
  set(things: readonly Thing[], to: readonly THREE.Matrix4[], was?: readonly THREE.Matrix4[]): void { this.take(things.map((t, k) => { const s = this.state(t); return { of: t, was: was ? { ...s, m: [...was[k].elements] } : s, now: { ...s, m: [...to[k].elements] } }; })); }
  remove(things: readonly Thing[]): void { this.take(things.map((t) => { const s = this.state(t); return { of: t, was: s, now: { ...s, on: false } }; })); }
  /** copies of them, moved by `by`: the copies */
  copy(things: readonly Thing[], by: THREE.Vector3): Thing[] {
    const next = new Map<string, number>(), step = things.map((t) => { const s = this.state(t), k = `${t.hall}/${t.part}`, i = next.get(k) ?? this.halls[t.hall].core.edit_next(t.part), m = [...s.m]; next.set(k, i + 1); m[12] += by.x; m[13] += by.y; m[14] += by.z; const now = { on: true, from: s.from, m }; return { of: { ...t, i }, was: { ...now, on: false }, now }; });
    this.take(step); return step.map((q) => q.of);
  }
  private take(step: Step): void { if (!step.length) return; this.back.push(step); if (this.back.length > 200) this.back.shift(); this.fore.length = 0; this.go(step, 'now'); }
  private go(step: Step, way: 'was' | 'now'): void { for (const q of step) this.put(q.of, q[way]); this.shown(step.map((q) => q.of)); }
  undo(): boolean { const s = this.back.pop(); if (!s) return false; this.fore.push(s); this.go(s, 'was'); return true; }
  redo(): boolean { const s = this.fore.pop(); if (!s) return false; this.back.push(s); this.go(s, 'now'); return true; }
  get steps(): [number, number] { return [this.back.length, this.fore.length]; }
  /** each kind in a hall that can be changed: its name, how many there are, drawn or not */
  kinds(hall: number): { part: number; name: string; n: number; on: boolean }[] { const c = this.halls[hall].core; return this.parts[hall].map((n, part) => ({ part, name: called(n), n: c.place_long(part) / 16, on: !this.hidden.has(`${hall}/${part}`) })).filter((k) => !c.edit_fixed(k.part) && (k.n > 0 || !k.on)).sort((a, b) => a.name.localeCompare(b.name)); }
  show(hall: number, part: number, on: boolean): void { const k = `${hall}/${part}`; if (on) this.hidden.delete(k); else this.hidden.add(k); this.shown([{ hall, part, i: 0 }]); }
  saved(): Saved { return this.halls.flatMap((h, hall) => { const c = h.core.edit_changed(), out: Saved = []; for (let o = 0; o < c.length; o += 20) out.push([h.part.title, this.parts[hall][c[o]], c[o + 1], c[o + 2], c[o + 3] ? 1 : 0, Array.from(c.subarray(o + 4, o + 20), (v) => Math.round(v * 1e5) / 1e5)]); return out; }); }
  /** what was saved put back over how it was made (a part that is no longer made is left out, and told) */
  load(s: Saved): number {
    const now: Thing[] = []; for (const [title, name, i, from, on, m] of s) { const hall = this.halls.findIndex((h) => h.part.title === title), part = hall < 0 ? -1 : this.parts[hall].indexOf(name); if (part < 0 || m.length !== 16) { console.warn('an edit of a thing that is not made any more', title, name); continue; } const t = { hall, part, i }; this.put(t, { on: on === 1, from, m }); now.push(t); }
    this.back.length = this.fore.length = 0; if (now.length) this.shown(now); return now.length;
  }
  /** all as it was made */
  reset(): void { const s = this.saved(); this.take(s.map(([title, name, i, from, on, m]) => { const hall = this.halls.findIndex((h) => h.part.title === title), of = { hall, part: this.parts[hall].indexOf(name), i }, made = i === from; return { of, was: { on: on === 1, from, m }, now: { on: made, from, m: made ? Array.from(this.halls[hall].core.edit_was(of.part, i)) : m } }; })); }
}
