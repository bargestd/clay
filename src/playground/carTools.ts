// What is moved by hand on playground/interiors.html (Kobina, 31 Dec 2026): Ahenfie Motors' badge, on the front and on the steering wheel ("tooling for me to be able to
// manually adjust the position of the emblem on the front, steering wheel, anywhere it's placed"), and the path of a door's inner panel ("just as we're able to define a
// path for the door on the outside, we're able to define/edit a path for the inner door panel"). What is moved is made by the kit the game's packer runs (wasm/accra-cabin),
// and Save writes the vehicle's own numbers into src/npc/bodies.json and src/npc/cabins.json (tools/vite.cars.ts).
import * as THREE from 'three';
import { BODIES, badgeRows, type Mended } from '../npc/bodies';
import { INSIDE, WHEEL_BADGE, boxOf, hubOn, steeringOf, wheelBadge, type BodyRec, type InsideMade, type InsideOf } from '../npc/cabin';
import type { Insides } from '../npc/cabinShader';
import type { BodyFront } from '../wasm/cabin/accra_cabin.js';
import type { Handles, Line, Marks, Owner, P3 } from './handles';

export interface Host {
  name(): string; slot(): number; rec(): BodyRec & { len?: number }; own(): InsideOf; mended(): Mended | null; made(): InsideMade | null; insides(): Insides | null;
  camera: THREE.PerspectiveCamera; orbit: { enableRotate: boolean };
  /** the car made again; `bare`: its body made ready for a badge there, and without it */ remake(bare?: number[]): Promise<void>;
  /** packed vertices, three a triangle, drawn on the body as the body is; null: taken away */ laid(bytes: Uint8Array | null): void;
  look(from: P3, to: P3, fov: number): void; shut(): void; say(t: string, s?: number): void; told(): void;
}
async function save(file: 'bodies' | 'cabins', name: string, set: Record<string, unknown>): Promise<void> {
  const r = await fetch('/__insides', { method: 'POST', body: JSON.stringify({ file, name, set }) });
  if (!r.ok) throw new Error(r.status === 404 ? 'This server cannot save: open the page on port 5421.' : await r.text());
}
const mm = (x: number): number => Math.round(x * 10000) / 10000, same = (a?: number[], b?: number[]): boolean => !!a && !!b && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 5e-5);
/** one after another, and only the last asked of those that wait */
function lastOnly(f: () => Promise<void>): () => Promise<void> { let now: Promise<void> | null = null, again = false; const go = async (): Promise<void> => { do { again = false; await f(); } while (again); now = null; }; return () => { if (now) { again = true; return now; } return now = go(); }; }
/** what was done, to be undone */
class Past<S> { private was: S[] = []; private next: S[] = []; note(s: S): void { this.was.push(s); this.next = []; } back(now: S): S | undefined { const s = this.was.pop(); if (s !== undefined) this.next.push(now); return s; } on(now: S): S | undefined { const s = this.next.pop(); if (s !== undefined) this.was.push(now); return s; } get some(): boolean { return this.was.length > 0; } clear(): void { this.was = []; this.next = []; } }
const undoKey = (e: KeyboardEvent): 0 | 1 | -1 => ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' ? (e.shiftKey ? 1 : -1) : 0);
const step = (e: KeyboardEvent): [number, number] | null => { const d = e.shiftKey ? 0.01 : 0.001; return e.metaKey || e.ctrlKey ? null : ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] } as Record<string, [number, number]>)[e.key] ?? null; };

/** The badge. On the front its numbers are [how high, how tall, its disc's radius, how far to the vehicle's right]; on the wheel [across from the middle, up from it, how tall] (m).
 *  Its own middle is where the eye has it (tools/brand/ahenfie.py MIDDLE): 0.6 of its height over it, 0.4 under, 0.55 to each side */
export class Emblem implements Owner {
  where: '' | 'front' | 'wheel' = '';
  private front: BodyFront | null = null; private now: number[] = []; private grab: [number, number] = [0, 0]; private snapped = [false, false]; private past = new Past<number[]>();
  private hub: { p: THREE.Vector3[]; uv: THREE.Vector2[] }[] = [];
  constructor(private h: Host, private handles: Handles) {}
  get at(): number[] { return this.now; }
  /** where it goes unless it is moved: measured on the part it is on */
  home(): number[] { return this.where === 'front' ? [...(BODIES[this.h.name()]?.badge ?? [0.8, 0.09, 0]), 0].slice(0, 4) : [...WHEEL_BADGE]; }
  private kept(): number[] { const n = this.h.name(), g = this.where === 'front' ? BODIES[n]?.badgeAt : INSIDE[n]?.badge; return g ? [...g] : this.home(); }
  get dirty(): boolean { return !!this.where && !same(this.now, this.kept()); }
  get canUndo(): boolean { return this.past.some; }
  async open(where: '' | 'front' | 'wheel'): Promise<void> {
    const was = this.where; if (was === 'wheel' && was !== where) { this.now = this.kept(); this.lay(); }
    this.where = where; this.past.clear(); this.front?.free(); this.front = null; this.h.laid(null); this.handles.give(null);
    if (was === 'front' || where === 'front') { this.now = where ? this.kept() : []; await this.h.remake(where === 'front' ? [...this.now] : undefined); }
    if (!where) { this.h.told(); return; }
    this.h.shut(); this.now = this.kept();
    if (where === 'front') await this.stand(); else this.findHub();
    this.lay(); this.straight(); this.handles.give(this); this.h.told();
  }
  /** the body's front as it stands with no badge on it */
  private async stand(): Promise<void> {
    const m = this.h.mended(), k = await import('../wasm/cabin/accra_cabin.js'); await k.default(); if (!m) throw new Error('its body is not mended');
    this.front?.free(); this.front = new k.BodyFront(new Uint8Array(m.buf, 0, m.L.nv * 24), new Uint32Array(m.buf.slice(m.L.i!, m.L.i! + m.L.ni! * 4)));
  }
  private findHub(): void {
    const a = this.h.made()?.arrays, r = hubOn(this.h.own().design), e = 2 / 2048; this.hub = []; if (!a?.uv || !r) return;
    for (let i = 0; i < a.idx.length; i += 3) {
      const k = [a.idx[i], a.idx[i + 1], a.idx[i + 2]], uv = k.map((j) => new THREE.Vector2(a.uv![j * 2] / 65535, a.uv![j * 2 + 1] / 65535));
      if (uv.every((q) => q.x > r[0] - e && q.x < r[2] + e && q.y > r[1] - e && q.y < r[3] + e)) this.hub.push({ uv, p: k.map((j) => new THREE.Vector3(a.pos[j * 3], a.pos[j * 3 + 1], a.pos[j * 3 + 2])) });
    }
  }
  private radius(): number { return steeringOf(this.h.rec(), this.h.own())[6]; }
  /** straight on to it */
  straight(): void {
    if (this.where === 'wheel') { const w = steeringOf(this.h.rec(), this.h.own()); this.h.look([w[0] + w[3] * 0.34, w[1] + w[4] * 0.34, w[2]], [w[0], w[1], w[2]], 58); return; }
    const c = this.on(0, 0), up = this.on(0, 0.3), n = [up[1] - c[1], c[0] - up[0]], l = Math.hypot(...n) || 1; this.h.look([c[0] + (1.25 * n[0]) / l, c[1] + (1.25 * n[1]) / l, c[2]], c, 34);
  }
  /** a place on the badge (across, up, in its heights) in the scene */
  private on(a: number, b: number): P3 {
    const g = this.now;
    if (this.where === 'wheel') {
      const [u, v, s] = wheelBadge({ ...this.h.own(), badge: g }, this.radius()), q = new THREE.Vector2(u + a * s, v - b * s), o = new THREE.Vector3();
      for (const t of this.hub) { const [x, y, z] = t.uv, e = new THREE.Vector2().subVectors(y, x), f = new THREE.Vector2().subVectors(z, x), r = new THREE.Vector2().subVectors(q, x), d = e.x * f.y - e.y * f.x, j = (r.x * f.y - r.y * f.x) / d, k = (e.x * r.y - e.y * r.x) / d; if (j >= -1e-4 && k >= -1e-4 && j + k <= 1.0001) { o.addScaledVector(t.p[0], 1 - j - k).addScaledVector(t.p[1], j).addScaledVector(t.p[2], k); return [o.x, o.y, o.z]; } }
      const w = steeringOf(this.h.rec(), this.h.own()); return [w[0], w[1] + b * g[2], w[2] + a * g[2]];
    }
    const tall = g[2] ? g[2] / 0.8 : g[1], x = this.meet(g[0], g[3]), lean = this.lean(x); return this.meet(g[0] + b * tall * lean, g[3] - a * tall, x[0] - b * tall * Math.sqrt(1 - lean * lean));
  }
  private meet(y: number, z: number, x = 2): P3 { const r = this.front?.ray(6, y, z, -1, 0, 0); return r?.length ? [r[0] + 0.004, r[1], r[2]] : [x, y, z]; }
  /** how upright the skin is there */
  private lean(c: P3): number { const a = this.meet(c[1] + 0.02, c[2], c[0]), b = this.meet(c[1] - 0.02, c[2], c[0]), d = Math.abs(a[0] - b[0]); return d > 0.12 ? 1 : 0.04 / Math.hypot(0.04, d); }
  marks(): Marks {
    const lines: Line[] = [], g = this.now, disc = this.where === 'front' && g[2] > 0, side = disc ? 0.8 : 0.55;
    if (!g.length) return { lines, dots: [] };
    // (always there, with nothing in them until it takes to a middle: what is being dragged must not be made again)
    lines.push({ kind: 'guide', pts: this.snapped[0] ? [this.on(0, -1.6), this.on(0, -0.8), this.on(0, 0), this.on(0, 0.9), this.on(0, 1.7)] : [] }, { kind: 'guide', pts: this.snapped[1] ? [this.on(-1.8, 0), this.on(-0.9, 0), this.on(0.9, 0), this.on(1.8, 0)] : [] });
    lines.push({ kind: 'grab', id: 'move', closed: true, pts: disc ? Array.from({ length: 24 }, (_, k) => this.on(0.8 * Math.cos((k * Math.PI) / 12), 0.8 * Math.sin((k * Math.PI) / 12))) : [this.on(-side, -0.4), this.on(side, -0.4), this.on(side, 0.6), this.on(-side, 0.6)] });
    return { lines, dots: [{ id: 'size', kind: 'size', at: this.on(side, 0), title: 'Drag for its size' }] };
  }
  /** where a ray meets what it is on, in its own numbers: across to the right as it is looked at, up */
  private under(ray: THREE.Ray): [number, number] | null {
    if (this.where === 'front') { const r = this.front!.ray(...ray.origin.toArray(), ...ray.direction.toArray()); return r.length ? [-r[2], r[1]] : null; }
    let best = 1e9, got: [number, number] | null = null; const o = new THREE.Vector3(), b = new THREE.Vector3(), [u0, v0, one] = wheelBadge({ ...this.h.own(), badge: [0, 0, 1] }, this.radius());
    for (const t of this.hub) if (ray.intersectTriangle(t.p[0], t.p[1], t.p[2], false, o)) { const d = o.distanceTo(ray.origin); if (d < best) { best = d; THREE.Triangle.getBarycoord(o, t.p[0], t.p[1], t.p[2], b); const q = t.uv[0].clone().multiplyScalar(b.x).addScaledVector(t.uv[1], b.y).addScaledVector(t.uv[2], b.z); got = [(q.x - u0) / one, (v0 - q.y) / one]; } }
    return got;
  }
  private get place(): [number, number] { const g = this.now; return this.where === 'front' ? [-g[3], g[0]] : [g[0], g[1]]; }
  /** the middle of its front (of the wheel), across */
  private get across(): number { return this.where === 'front' ? -this.home()[3] : 0; }
  private put(a: number, b: number): void { const g = this.now; if (this.where === 'front') { g[3] = a ? -a : 0; g[0] = b; } else { g[0] = a; g[1] = b; } }
  down(_id: string, ray: THREE.Ray): void { this.past.note([...this.now]); const p = this.under(ray), q = this.place; this.grab = p ? [q[0] - p[0], q[1] - p[1]] : [0, 0]; }
  drag(id: string, ray: THREE.Ray, e: PointerEvent): void {
    const p = this.under(ray); if (!p) return;
    if (id === 'size') { const d = Math.abs(p[0] - this.place[0]); this.size(this.where === 'front' && this.now[2] ? d : d / 0.55); return; }
    let a = p[0] + this.grab[0], b = p[1] + this.grab[1]; const near = this.where === 'front' ? 0.006 : 0.002, mid = this.middle(b);
    // (it takes to the middle of what it is on when it is near it; Alt: it does not)
    const c = this.across;
    this.snapped = [!e.altKey && Math.abs(a - c) < near, !e.altKey && mid !== null && Math.abs(b - mid) < near]; if (this.snapped[0]) a = c; if (this.snapped[1]) b = mid!;
    this.put(a, b); this.lay();
  }
  up(): void { this.snapped = [false, false]; this.now = this.now.map(mm); this.settle(); }
  /** the height of the middle of the part at height `b`; null: in the open */
  private middle(b: number): number | null {
    if (this.where === 'wheel') return 0;
    const g = this.now, home = this.home(); if (g[2] || Math.abs(b - home[0]) < 0.01) return home[0];
    const m = this.front!.middle(b, g[3], g[1]); return m.length && Math.abs(m[2] - b) > 1e-6 ? m[2] : null;
  }
  size(x: number): void { const g = this.now; if (this.where === 'wheel') g[2] = Math.min(0.09, Math.max(0.02, x)); else if (g[2]) g[2] = Math.min(0.3, Math.max(0.04, x)); else g[1] = Math.min(0.4, Math.max(0.03, x)); this.lay(); }
  /** set outright, from the panel: across and up (m), its size, on a disc or off it */
  set(o: { across?: number; up?: number; size?: number; disc?: boolean }): void {
    this.past.note([...this.now]); const [a, b] = this.place, g = this.now;
    if (o.disc !== undefined && this.where === 'front' && o.disc !== g[2] > 0) { if (o.disc) { g[2] = Math.max(0.06, g[1] * 0.8); } else { g[1] = g[2] / 0.8; g[2] = 0; } }
    this.put(o.across ?? a, o.up ?? b); if (o.size !== undefined) this.size(o.size); this.now = this.now.map(mm); this.lay(); this.settle();
  }
  centre(): void { const [, b] = this.place, m = this.middle(b); this.set({ across: this.across, up: m ?? b }); this.h.say(m === null ? 'Centred from side to side. An open bonnet has no middle up and down.' : 'Centred on the part it is on.'); }
  reset(): void { this.past.note([...this.now]); this.now = this.home(); this.lay(); this.settle(); }
  undo(d: 1 | -1 = -1): void { const s = d < 0 ? this.past.back([...this.now]) : this.past.on([...this.now]); if (s) { this.now = s; this.lay(); this.settle(); } }
  key(e: KeyboardEvent): boolean {
    const z = undoKey(e); if (z) { this.undo(z); return true; }
    const d = step(e); if (!d) return false; const [a, b] = this.place; this.set({ across: a + d[0], up: b + d[1] }); return true;
  }
  /** drawn where it is now */
  private lay(): void {
    if (this.where === 'front') this.h.laid(this.front!.badge(new Float32Array(badgeRows(this.now))));
    else { const i = this.h.insides(), s = this.h.slot(); if (i) i.badge.set(wheelBadge({ ...this.h.own(), badge: this.now }, this.radius()), s * 4); }
  }
  /** let go of: what a disc covers of the maker's own is out from where it is now, and back where it was */
  private settle = lastOnly(async () => {
    this.h.told(); if (this.where !== 'front') return;
    await this.h.remake([...this.now]); await this.stand(); this.lay();
  });
  async save(): Promise<void> {
    const n = this.h.name(), at = same(this.now, this.home()) ? null : this.now.map(mm);
    if (this.where === 'front') { await save('bodies', n, { badgeAt: at }); const B = BODIES[n] as { badgeAt?: number[] }; if (at) B.badgeAt = at; else delete B.badgeAt; }
    else { await save('cabins', n, { badge: at }); if (at) INSIDE[n].badge = at; else delete INSIDE[n].badge; }
    this.h.say(`Saved for the ${n}.`); this.h.told();
  }
}

/** A door's inner panel, drawn round by hand: its corners (x along the vehicle, y up), the same on both sides. Looked at from inside, the car cut away up to a hand's breadth from it */
export class InnerPath implements Owner {
  door: '' | 'inner' | 'inner2' = '';
  private pts: [number, number][] = []; private round: [number, number][] = []; private z = -0.7; private sel = new Set<number>(); private last = 0; private from: { p: THREE.Vector3; was: [number, number][] } | null = null; private past = new Past<[number, number][]>(); private before: [number, number][] | undefined;
  constructor(private h: Host, private handles: Handles) {}
  get doors(): { id: 'inner' | 'inner2'; side: number }[] { const d = this.h.made()?.doors ?? []; return (['inner', 'inner2'] as const).flatMap((id, k) => { const q = d.find((x) => x.panel === k && x.side < 0) ?? d.find((x) => x.panel === k); return q ? [{ id, side: q.side }] : []; }); }
  private plane(): THREE.Plane { return new THREE.Plane(new THREE.Vector3(0, 0, 1), -this.z); }
  get dirty(): boolean { const n = this.h.own(), s = this.door && n[this.door]; return !!this.door && JSON.stringify(s ?? null) !== JSON.stringify(this.before ?? null); }
  get canUndo(): boolean { return this.past.some; }
  get count(): number { return this.pts.length; }
  get chosen(): number { return this.sel.size; }
  open(door: '' | 'inner' | 'inner2'): Promise<void> {
    let again = false; if (this.door && this.dirty) { this.keep(this.before); again = true; }
    this.door = door; this.past.clear(); this.sel.clear(); this.handles.give(null); this.h.orbit.enableRotate = !door; if (!door) this.h.camera.near = 0.02; this.h.camera.updateProjectionMatrix();
    const then = (): void => { if (door) { this.before = this.h.own()[door]; this.h.shut(); this.take(); this.straight(); this.handles.give(this); } this.h.told(); };
    return again ? this.h.remake().then(then) : (then(), Promise.resolve());
  }
  private keep(p?: [number, number][]): void { const o = INSIDE[this.h.name()]; if (p) o[this.door as 'inner'] = p; else delete o[this.door as 'inner']; }
  /** the path as the kit has it now, and the door it is on */
  private take(): void {
    const k = this.door === 'inner2' ? 1 : 0, d = this.doors.find((x) => x.id === this.door), q = this.h.made()?.doors.find((x) => x.panel === k && x.side === d?.side); if (!q) return;
    this.pts = (this.h.own()[this.door as 'inner'] ?? q.path).map(([x, y]) => [x, y]); this.round = q.at; this.z = q.side * (boxOf(this.h.rec(), this.h.own())[6] - 0.05);
  }
  straight(): void {
    const x = this.round.map((p) => p[0]), y = this.round.map((p) => p[1]), c = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2 - 0.08], w = Math.max(Math.max(...x) - Math.min(...x), 1.5 * (Math.max(...y) - Math.min(...y)));
    this.h.look([c[0], c[1], this.z - Math.sign(this.z) * 3.2], [c[0], c[1], this.z], THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan((0.42 * w) / 3.2)), 12, 60));
  }
  marks(): Marks {
    // (whatever stands between the eye and the door is cut away, a hand's breadth from it)
    const n = Math.max(0.02, Math.abs(this.h.camera.position.z - this.z) - 0.17); if (Math.abs(n - this.h.camera.near) > 0.002) { this.h.camera.near = n; this.h.camera.updateProjectionMatrix(); }
    const at = ([x, y]: [number, number]): P3 => [x, y, this.z];
    return { lines: [{ kind: 'round', closed: true, pts: this.round.map(at) }, { kind: 'path', closed: true, edge: true, pts: this.pts.map(at) }], dots: this.pts.map((p, i) => ({ id: String(i), kind: 'point', at: at(p), on: this.sel.has(i) })) };
  }
  private meet(ray: THREE.Ray): THREE.Vector3 | null { return ray.intersectPlane(this.plane(), new THREE.Vector3()); }
  /** Ctrl or Command adds a corner or takes it out; Shift takes all those between, along the path */
  down(id: string, ray: THREE.Ray, e: PointerEvent): void {
    const i = Number(id);
    if (e.metaKey || e.ctrlKey) { if (this.sel.has(i)) this.sel.delete(i); else this.sel.add(i); } else if (e.shiftKey) { this.sel.clear(); for (let k = Math.min(i, this.last); k <= Math.max(i, this.last); k++) this.sel.add(k); } else if (!this.sel.has(i)) { this.sel.clear(); this.sel.add(i); }
    if (!e.shiftKey) this.last = i;
    const p = this.meet(ray); this.from = p ? { p, was: this.pts.map((q) => [...q]) } : null; this.h.told();
  }
  drag(_id: string, ray: THREE.Ray): void { const p = this.meet(ray), f = this.from; if (!p || !f) return; const [dx, dy] = [p.x - f.p.x, p.y - f.p.y]; if (Math.hypot(dx, dy) < 0.0005) return; for (const i of this.sel) this.pts[i] = [f.was[i][0] + dx, f.was[i][1] + dy]; }
  up(): void { const f = this.from; this.from = null; if (f && f.was.some((q, i) => q[0] !== this.pts[i][0] || q[1] !== this.pts[i][1])) { this.past.note(f.was); void this.settle(); } }
  edge(_l: number, k: number, ray: THREE.Ray): void { const p = this.meet(ray); if (!p) return; this.past.note(this.pts.map((q) => [...q])); this.pts.splice(k + 1, 0, [p.x, p.y]); this.sel = new Set([k + 1]); this.last = k + 1; void this.settle(); }
  remove(): void { if (!this.sel.size || this.pts.length - this.sel.size < 4) { this.h.say('A panel keeps four corners at least.'); return; } this.past.note(this.pts.map((q) => [...q])); this.pts = this.pts.filter((_, i) => !this.sel.has(i)); this.sel.clear(); void this.settle(); }
  undo(d: 1 | -1 = -1): void { const s = d < 0 ? this.past.back(this.pts.map((q) => [...q])) : this.past.on(this.pts.map((q) => [...q])); if (s) { this.pts = s; this.sel.clear(); void this.settle(); } }
  key(e: KeyboardEvent): boolean {
    const z = undoKey(e); if (z) { this.undo(z); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel.size) { this.remove(); return true; }
    const d = step(e); if (!d || !this.sel.size) return false;
    // (looked at from inside: on the driver's side the nose is to the left... the arrows go the way they point)
    const s = -Math.sign(this.z); this.past.note(this.pts.map((q) => [...q])); for (const i of this.sel) this.pts[i] = [this.pts[i][0] - s * d[0], this.pts[i][1] + d[1]]; void this.settle(); return true;
  }
  set(pts: [number, number][]): Promise<void> { this.past.note(this.pts.map((q) => [...q])); this.pts = pts.map(([x, y]) => [x, y]); return this.settle(); }
  private settle = lastOnly(async () => { this.keep(this.pts.map(([x, y]) => [mm(x), mm(y)])); await this.h.remake(); this.h.told(); });
  /** as the kit draws it: in from the door's edges, up to the window's foot */
  async reset(): Promise<void> { this.past.note(this.pts.map((q) => [...q])); this.keep(undefined); await this.h.remake(); this.take(); this.sel.clear(); this.h.told(); }
  async save(): Promise<void> { const p = this.h.own()[this.door as 'inner']; await save('cabins', this.h.name(), { [this.door]: p ?? null }); this.before = p; this.h.say(`Saved for the ${this.h.name()}: both sides.`); this.h.told(); }
}
