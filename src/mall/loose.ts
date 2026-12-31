// What is loose in Chale City Mall and moves when one walks into it, takes it up or throws it: chairs, trolleys, baskets, shoes, pans, plates (which they are,
// and which are near: wasm/accra-mall loose.rs). The physics is the materials engine as it is (wasm/accra-phys matter, own.rs, in its worker), its limits
// Quality.matter's. A thing keeps being drawn by its own copy in its shop's lot: only that copy's matrix is written, so nothing more is drawn for it. What
// breaks is taken out there, and its pieces are the engine's (src/matter/draw.ts).
//
// Cost: the engine in a worker; here five questions a second to the core and, while something moves, its matrix (at most MOST things). Off (matter 0): nothing.
import * as THREE from 'three';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';
import { Mall as CoreClass } from '../wasm/mall/accra_mall.js';
import type { Fitout } from './fitout';
import { MatterDraw } from '../matter/draw';
import { matterUniforms, setGrain } from '../matter/material';
import { MATTER_CAPS } from '../matter/caps';
import { EV, EV_REC, POSE, SLOTS, SOFT_ROOM, type Frame, type FromYard, type Lists } from '../matter/protocol';

/** how many things the engine has at once, by Quality.matter, and how near (m) */
const MOST = [0, 24, 40, 64, 96], REACH = 3.4;
/** a shop's room stays with the engine until so many others came after it */
const ROOMS = 4;
/** put back where it was made once nobody is within so many metres */
const HOME = 32;
interface Piece { mat: string; sort: number; tough: boolean; kg: number; hue: number }

export class Loose {
  readonly group = new THREE.Group();
  /** its draws are made (in `group`): to be compiled now and not when the first plate breaks */
  onReady: (() => void) | null = null;
  /** what was heard: a set of the materials engine's sounds, how loud, whether hard, its pitch, where */
  onSound: ((set: number, loud: number, hard: boolean, pitch: number, x: number, y: number, z: number) => void) | null = null;
  /** for the checks: the worker's own ms, what it was given, how many matrices were written, how many broke */
  readonly stats = { ms: 0, given: 0, wrote: 0, broke: 0, steps: 0 };
  holding = false;
  private readonly worker: Worker; private draw: MatterDraw | null = null; private lists: Lists | null = null;
  private readonly pieces = new Map<number, Piece>(); private readonly kinds = new Map<string, number>();
  /** what is still to be handed over, one a frame: a shop's tables at once would take half a frame */
  private readonly queue: (() => void)[] = [];
  private readonly rooms: number[] = []; private readonly firm: Set<number>;
  private frame: Frame | null = null; private waiting = false; private due = 0; private wait = 0; private home = 0; private n = 0; private seated = false; private clock = 0;
  private readonly asked = new Map<number, (r: unknown) => void>();
  private readonly spare: { poses: Float32Array<ArrayBuffer>; soft: Float32Array<ArrayBuffer> }[] = [];
  private readonly look = new THREE.Vector3();

  constructor(private readonly core: Core, private readonly fitout: Fitout, private readonly memory: WebAssembly.Memory, private readonly how: number) {
    this.group.name = 'mall loose';
    const made = CoreClass.loose_made_of().split(' '), t = CoreClass.loose_table();
    for (let o = 0; o < t.length; o += 6) this.pieces.set(t[o], { mat: made[t[o + 1]], sort: t[o + 2], tough: t[o + 3] === 1, kg: t[o + 4], hue: t[o + 5] });
    this.firm = new Set(core.firm_pieces());
    for (let i = 0; i < 2; i++) this.spare.push({ poses: new Float32Array(SLOTS * POSE), soft: new Float32Array(SOFT_ROOM) });
    this.worker = new Worker(new URL('../workers/matter.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromYard>) => { this.heard(e.data); };
    this.worker.postMessage({ t: 'init', caps: MATTER_CAPS[how] });
  }
  get ready(): boolean { return this.seated; }

  private call(f: string, ...a: unknown[]): void { this.worker.postMessage({ t: 'call', n: 0, f, a }); }
  private ask(f: string, ...a: unknown[]): Promise<unknown> { const n = ++this.n; return new Promise((r) => { this.asked.set(n, r); this.worker.postMessage({ t: 'call', n, f, a }); }); }
  private mat(id: string): number { return this.lists!.mats.findIndex((m) => m.id === id); }

  private heard(m: FromYard): void {
    if (m.t === 'ready') {
      this.lists = m.lists; setGrain(m.grain); this.draw = new MatterDraw(this.group, m.lists, 0.25);
      // the mall as it stands empty: what one walks on, its walls, its racks as boxes
      const whole = (pos: Float32Array): [Float32Array, Uint32Array] => [pos, Uint32Array.from({ length: pos.length / 3 }, (_, i) => i)];
      this.call('mesh', 1, this.mat('ceramic'), ...whole(this.core.collide_floors()), new Float32Array(0));
      this.call('mesh', 1, this.mat('render'), ...whole(this.core.shell_walls()), new Float32Array(0));
      this.call('blocks', 1, this.mat('steel'), this.core.rack_blocks());
      this.seated = true; this.onReady?.();
    } else if (m.t === 'reply') { if (m.bad) console.error('mall physics:', m.bad); this.asked.get(m.n)?.(m.r); this.asked.delete(m.n); }
    else {
      if (this.frame) this.spare.push({ poses: this.frame.poses as Float32Array<ArrayBuffer>, soft: this.frame.soft as Float32Array<ArrayBuffer> });
      this.frame = m; this.waiting = false; this.stats.ms += (m.ms - this.stats.ms) * 0.08; this.stats.steps += m.steps;
      this.draw!.take(m, this.clock);
      if (m.own.length) this.write(this.core.loose_told(m.own));
      for (let o = 0; o < m.ev.length; o += EV_REC) if (m.ev[o] === EV.sound) this.onSound?.(m.ev[o + 4], m.ev[o + 5], m.ev[o + 6] > 0, m.ev[o + 7], m.ev[o + 1], m.ev[o + 2], m.ev[o + 3]);
    }
  }

  /** copies whose matrix is another now (loose.rs `loose_edits`: 20 numbers each) */
  private write(n: number): void {
    if (!n) return;
    const e = new Float32Array(this.memory.buffer, this.core.loose_edits(), n * 20);
    for (let i = 0; i < n; i++) {
      const o = i * 20; if (e[o + 19] === 0) this.stats.broke++;
      for (const plain of [0, 1]) {
        const at = e[o + 2 + plain], mesh = at < 0 ? undefined : this.fitout.copies(e[o], plain, e[o + 1]); if (!mesh) continue;
        const a = mesh.instanceMatrix; for (let k = 0; k < 16; k++) a.array[at * 16 + k] = e[o + 4 + k];
        a.needsUpdate = true; this.stats.wrote++;
      }
    }
  }
  /** what a shop's things stand on: its room, and its tables, sofas and beds (their plain forms), as triangles */
  private room(shop: number): void {
    const at = this.rooms.indexOf(shop); if (at >= 0) { this.rooms.splice(at, 1); this.rooms.push(shop); return; }
    const f = this.fitout.shops[shop]; if (!f) return;
    const group = 10 + shop, room = f.group.children[0] as THREE.Mesh, of = (g: THREE.BufferGeometry): [Float32Array, Uint32Array] => [g.getAttribute('position').array as Float32Array, new Uint32Array(g.index!.array)];
    this.queue.push(() => { this.call('mesh', group, this.mat('odum'), ...of(room.geometry), new Float32Array(0)); });
    f.lots.forEach((_, l) => { for (const k of this.firm) { const m = this.fitout.copies(f.first + l, 1, k); if (m) this.queue.push(() => { this.call('mesh', group, this.mat('odum'), ...of(m.geometry), (m.instanceMatrix.array as Float32Array).slice(0, m.count * 16)); }); } });
    this.rooms.push(shop); if (this.rooms.length > ROOMS) { const old = 10 + this.rooms.shift()!; this.queue.push(() => { this.call('unmesh', old); }); }
  }
  /** once those before it in the queue are handed over */
  private turn(): Promise<void> { return new Promise((r) => { this.queue.push(r); }); }
  /** the engine's number for a piece of one size, made from its model the first time */
  private async kind(k: number, size: number): Promise<number> {
    const key = `${k}/${size.toFixed(3)}`, had = this.kinds.get(key); if (had !== undefined) return had;
    await this.turn();
    const p = this.pieces.get(k)!, n = (await this.ask('model', this.mat(p.mat), p.sort, p.tough, p.kg * size ** 3, p.hue, size, this.fitout.model(k).getAttribute('position').array)) as number;
    this.kinds.set(key, n); return n;
  }
  private async give(): Promise<void> {
    const ids = this.core.loose_give(), take = this.core.loose_take(); if (take.length) this.call('take_all', take);
    if (!ids.length) return;
    const k = this.core.loose_pieces(), m = this.core.loose_places(), hues = this.core.loose_hues(); for (const s of this.core.loose_shops()) this.room(s);
    const kinds = new Uint16Array(ids.length); for (let i = 0; i < ids.length; i++) kinds[i] = await this.kind(k[i], Math.hypot(m[i * 16], m[i * 16 + 1], m[i * 16 + 2]));
    await this.turn(); this.call('give_all', ids, kinds, hues, m);
  }

  private busy = false; private warming = 0;
  /** drawn once before they are wanted (after `onReady`'s compiling) */
  warm(): void { this.warming = 6; }
  /** once a frame: where one stands (map axes, `z` their feet), and the eye that looks */
  step(dt: number, x: number, y: number, z: number, camera: THREE.Camera): void {
    if (!this.seated) return;
    this.queue.shift()?.(); if (this.warming) this.draw!.warm(--this.warming > 0);
    this.clock += dt; this.due += dt; this.wait -= dt; this.home -= dt;
    if (this.wait <= 0 && !this.busy) {
      this.wait = 0.2;
      if (this.core.loose_near(x, y, z, REACH, MOST[this.how])) { this.busy = true; void this.give().finally(() => { this.busy = false; }); }
      if (this.home <= 0 && !this.busy) { this.home = 2; this.tidy(x, y, HOME); }
      this.stats.given = this.core.loose_count()[1];
    }
    if (this.waiting || !this.spare.length) return;
    this.call('person', x, z, -y); matterUniforms.uFloor.value = z;
    if (this.holding) { camera.getWorldDirection(this.look); const p = camera.position, d = this.look; this.call('carry', p.x, p.y, p.z, d.x, d.y, d.z); }
    const b = this.spare.pop()!; this.waiting = true;
    this.worker.postMessage({ t: 'tick', dt: this.due, ...b }, [b.poses.buffer, b.soft.buffer]); this.due = 0;
  }
  /** everything back where it was made (`far` 0), or what nobody is near */
  tidy(x: number, y: number, far = 0): void { const n = this.core.loose_home(x, y, far); if (!n) return; this.write(n); const t = this.core.loose_take(); if (t.length) this.call('take_all', t); if (!far) this.call('sweep'); }
  /** what one looks at taken up; false when there is nothing loose there */
  async hold(camera: THREE.Camera, far = 2.3): Promise<boolean> {
    if (!this.seated || this.holding) return this.holding;
    camera.getWorldDirection(this.look); const p = camera.position, d = this.look;
    return (this.holding = ((await this.ask('hold', p.x, p.y, p.z, d.x, d.y, d.z, far, 420)) as number) > -2);
  }
  /** let go of, or thrown the way one looks (`speed` m/s) */
  letGo(camera: THREE.Camera, speed = 0): void { if (!this.holding) return; this.holding = false; camera.getWorldDirection(this.look); this.call('cast', this.look.x, this.look.y, this.look.z, speed); }
  dispose(): void { this.worker.terminate(); this.group.removeFromParent(); }
}
