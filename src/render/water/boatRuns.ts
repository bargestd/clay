// Boats under way (world.json `boatRuns`, a line drawn on the water in the editor: src/sea/objects.ts `boatrun`): the big canoes with
// their outboards and the jet skis, out along their lines and back. Where each of them is, which way she lies, which model she is
// drawn with and the way she came by, which her wake is made of, is wasm/accra-sea's (run.rs, levels.rs), one call a frame for all of
// them; how the sea lifts her the place worker's, with the boats that lie (buoy.rs, by floats.ts). Here are the drawing's buffers and the
// hand-over: the boats' places to their batches (levels.ts, one a painting), the wakes' trails to the sea (gpuocean/wake.ts on High and
// Ultra, wakeRibbon.ts on the plain sheet). None drawn, or Quality.wakes 0: nothing is made and nothing asked.
import * as THREE from 'three';
import * as built from '../../wasm/sea/accra_sea.js';
import type { Ridden } from '../../gen/place/buoy';
import type { GpuSea } from '../gpuocean';
import { initSea, seaMemory } from '../gpuocean/sea';
import { Levels, sharing, unshare, type Leveled } from '../levels';
import type { PlacedAssets } from '../placedAssets';
import { place } from '../placeWorker';
import { BoatSpray, type SprayView } from './boatSpray';
import { craftData } from '../craft';
import { Driven } from './driven';

/** the paintings, in run.rs CRAFTS' order: the canoes' four, the jet skis' three */
const PAINTED = ['accra/canoe#18', 'accra/canoe#19', 'accra/canoe#20', 'accra/canoe#21', 'accra/jetski#0', 'accra/jetski#1', 'accra/jetski#2'];
/** from how far off a boat's wake is drawn at most (m); from low over the water less far, where it is too flat to be seen (view.rs) */
const REACH = 900;
/** how much higher a canoe sits when the sea is not kept out of her (Quality.hulls 0): it is not to stand over her boards */
const DRY = 0.14;

/** a frame's wakes, for the plain sheet (wakeRibbon.ts) */
export interface Ribbons { set(trail: Float32Array, tiles: Float64Array, n: number, level: number): void }

export class BoatRuns {
  /** how many go */
  count = 0;
  /** their clock (s): it stands while the picture is held */
  clock = 0;
  /** raised when others go: their boats' insides are handed to the sea again (floats.ts) */
  made = 0;
  /** each boat's inside as a volume (assetGeo.ts TemplateData.hull), in the kernel's order */
  private hulls: Float32Array[] = [];
  /** the game's own craft among them (driven.ts), behind the others; null: there never was one */
  mine: Driven | null = null;
  private crewing: Promise<Driven> | null = null;
  kernel: InstanceType<typeof built.BoatRuns> | null = null;
  /** the wakes on the plain sheet (Low and Medium) */
  ribbons: Ribbons | null = null;
  private row: Float64Array | null = null;
  /** the runs that are drawn, and the row with a boat sent past beside them (pass) */
  private drawn: Float64Array | null = null;
  private sent: Float64Array | null = null;
  private lot = 0;
  /** the water along the runs is still to be told to the place worker */
  private tell = false;
  private group = new THREE.Group();
  private levels: Levels | null = null;
  private batches: { b: Leveled; first: number; painting: number; round: THREE.Sphere }[] = [];
  private sizes = [0, 0];
  private round = new Float32Array(0);
  private trail = new Float32Array(0);
  private tiles = new Float64Array(0);
  private boxes = new Float64Array(0);
  private none = true;
  /** the highest the picture has been (px): how large a thing is in it is not to change with the resolution held for the frame rate */
  private tall = 0;
  private readonly spray: BoatSpray | null;

  /** `most` Quality.wakes; `laden`: the sea is kept out of the boats; `ground`: the height of the bed at x, y (north); `drops`
   *  Quality.wakeSpray and what the water they throw up is drawn in (0 or none: they throw none) */
  constructor(private readonly assets: PlacedAssets, private readonly most: number, private readonly laden: boolean, private readonly ground: (x: number, y: number) => number, drops = 0, private readonly into: SprayView | null = null) {
    this.spray = drops > 0 && into ? new BoatSpray(into, drops, () => this.clock) : null;
    this.group.name = 'boat_runs';
    this.group.matrixAutoUpdate = false;
  }

  /** all the runs there are (src/sea/shape.ts boatRunRow); another list replaces it */
  async set(row: Float64Array): Promise<void> {
    const lot = ++this.lot;
    await initSea();
    if (lot !== this.lot) return;
    const k = (this.kernel ??= new built.BoatRuns()), canoe = craftData(0)!.laden - (this.laden ? 0 : DRY), ski = craftData(4)!.laden;
    this.sizes = [...built.BoatRuns.sizes()];
    // (the models first, then the boats: until then those that went before are gone with the list)
    this.clear();
    this.row = row;
    const n = k.set(row, canoe, ski), of = [...k.paintings()], hulls: Float32Array[] = [];
    if (!n) { this.made++; this.tell = true; return; }
    const assets = this.assets, lods = assets.lods, levels = new Levels(lods || 1), group = this.group, batches: BoatRuns['batches'] = [];
    for (let d = 0; d < PAINTED.length; d++) {
      const many = of[d + 1] - of[d];
      if (!many) continue;
      const t = await assets.template(PAINTED[d]);
      if (lot !== this.lot) { levels.dispose(); return; }
      if (!t) { for (let i = 0; i < many; i++) hulls.push(new Float32Array(2 + 16 * 3)); continue; }
      for (let i = 0; i < many; i++) hulls.push(t.hull!);
      const b = levels.add(Array<string>(many).fill(''), new Float32Array(many * 16), new Float32Array(many * 3).fill(1), new Float32Array(many).fill(d < 4 ? canoe : ski), assets.waved, lods ? t.lods!.far : []);
      const round = new THREE.Sphere();
      [t.parts, ...(lods ? t.lods!.parts : [])].forEach((parts, l) => {
        for (const p of parts) {
          const m = new THREE.InstancedMesh(sharing(p.geometry), assets.floatOf(p.material), 0);
          levels.dress(b, l, m);
          m.boundingSphere = round;
          m.receiveShadow = true;
          m.matrixAutoUpdate = false;
          m.visible = false;
          m.name = 'props';
          group.add(m);
        }
      });
      batches.push({ b, first: of[d], painting: d, round });
    }
    await assets.show(group);
    if (lot !== this.lot) { levels.dispose(); return; }
    this.levels = levels;
    this.batches = batches;
    this.hulls = hulls;
    this.count = n;
    this.tell = true;
    this.made++;
  }

  /** sends one boat past (the test pages): a canoe (0) or a jet ski (1) from one place to another (x, y north, m) at that speed (m/s), out and
   *  back, beside the runs that are drawn; the one sent before goes. `into`: how far on her way she already is (s), with her wake behind her */
  async pass(craft: 0 | 1, from: readonly [number, number], to: readonly [number, number], speed: number, into = 6): Promise<void> {
    const own = this.row && this.row !== this.sent ? this.row : (this.drawn ?? new Float64Array([0]));
    this.drawn = own;
    // (two nodes and no more: a run is a way round, and through four it is a wide bend)
    const n = 2, row = new Float64Array(own.length + 6 + n * 2);
    row.set(own);
    row[0] = own[0] + 1;
    row.set([n, craft, speed, 1, 1, 16, from[0], from[1], to[0], to[1]], own.length);
    this.sent = row;
    await this.set(row);
    this.clock = into;
  }

  /** the boat that was sent past goes, and the runs that are drawn are as they were */
  async passed(): Promise<void> { if (this.drawn && this.row === this.sent) await this.set(this.drawn); }

  /** where the boat that was sent past is now: x, z, the way she goes, how fast; none: empty */
  sentAt(): ArrayLike<number> { return this.drawn && this.row === this.sent ? this.kernel?.last(this.clock) ?? [] : []; }

  /** the game's craft are drawn from here on: what draws them */
  crew(): Promise<Driven> {
    return (this.crewing ??= initSea().then(() => {
      this.sizes = [...built.BoatRuns.sizes()];
      return (this.mine = new Driven(this.assets, (this.kernel ??= new built.BoatRuns()), () => { this.made++; }));
    }));
  }
  /** the insides of all of them */
  get insides(): Float32Array[] { return this.mine ? [...this.hulls, ...this.mine.hulls] : this.hulls; }

  private clear(): void {
    this.group.removeFromParent();
    for (const m of [...this.group.children] as THREE.InstancedMesh[]) { this.group.remove(m); m.dispose(); unshare(m.geometry); }
    this.levels?.dispose();
    this.levels = null;
    this.batches = [];
    this.hulls = [];
    this.count = 0;
  }

  /** the water along the runs, for the place worker: how deep it is, how sheltered, how far off the shore and which way that is */
  private water(sea: GpuSea | null): void {
    this.tell = false;
    const at = this.kernel!.along(), out = new Float32Array((at.length / 2) * 5), o = sea?.ocean, surf = o?.shoreMap != null;
    for (let k = 0; k < at.length / 2; k++) {
      const x = at[k * 2], z = at[k * 2 + 1];
      out[k * 5] = Math.max(0.5, -this.ground(x, -z));
      out[k * 5 + 1] = o?.calmAt(x, z) ?? 0;
      out[k * 5 + 2] = surf ? o!.offShore(x, z) : NaN;
      if (surf) { out[k * 5 + 3] = (o!.offShore(x + 4, z) - o!.offShore(x - 4, z)) / 8 || 0; out[k * 5 + 4] = (o!.offShore(x, z + 4) - o!.offShore(x, z - 4)) / 8 || 0; }
    }
    void place({ type: 'boatruns', row: this.row, water: out }).catch((e: unknown) => console.warn('boat runs', e));
  }

  /** what the camera sees this frame, for all that is worked out of the boats: their wakes, hulls, spray and the boats themselves
   *  (wasm/accra-sea view.rs); `eye`: where it stands. The camera's own numbers: its matrices are not made yet. Whether it was told */
  look(eye: { x: number; y: number; z: number }): boolean {
    const v = this.into?.view;
    if (!v) return false;
    const p = v.projectionMatrix.elements, q = v.quaternion;
    this.tall = Math.max(this.tall, this.into!.renderer.domElement.height);
    built.view_set(eye.x, eye.y, eye.z, q.x, q.y, q.z, q.w, p[0], p[5], p[8], p[9], this.tall);
    return true;
  }

  /** a frame, `dt` s after the last (0: held), seen from `eye`; `level`: how high the plain sheet stands */
  frame(dt: number, eye: { x: number; y: number; z: number }, sea: GpuSea | null, level: number): void {
    const k = this.kernel;
    if (!k) return;
    if (this.tell && this.row && (!sea || !sea.ocean.failed)) this.water(sea);
    this.clock += dt;
    const mine = this.mine !== null && this.mine.count > 0, any = this.count > 0 || mine;
    if (mine) this.mine!.frame(this.clock, eye, sea !== null);
    const n = any ? k.frame(this.clock, eye.x, eye.z, REACH, this.most) : 0;
    if (this.count) {
      const heap = seaMemory().buffer;
      if (this.round.buffer !== heap || this.round.byteOffset !== k.round_ptr()) this.round = new Float32Array(heap, k.round_ptr(), PAINTED.length * 4);
      for (const c of this.batches) {
        const r = c.painting * 4, on = this.round[r + 3] >= 0;
        if (on !== c.b.shown) this.levels!.show(c.b, on);
        if (!on) continue;
        c.round.center.set(this.round[r], this.round[r + 1], this.round[r + 2]);
        c.round.radius = this.round[r + 3];
        this.levels!.go(c.b, k, c.first, eye);
      }
    }
    if (n) {
      // (a call above may have made the kernel's memory larger)
      const heap = seaMemory().buffer, a = k.trail_ptr(), b = k.tiles_ptr(), c = k.boxes_ptr();
      if (this.trail.buffer !== heap || this.trail.byteOffset !== a || this.trail.length !== n * this.sizes[0]) this.trail = new Float32Array(heap, a, n * this.sizes[0]);
      if (this.tiles.buffer !== heap || this.tiles.byteOffset !== b || this.tiles.length !== n * 4) this.tiles = new Float64Array(heap, b, n * 4);
      if (this.boxes.buffer !== heap || this.boxes.byteOffset !== c || this.boxes.length !== n * 16) this.boxes = new Float64Array(heap, c, n * 16);
    }
    if (n || !this.none) {
      if (sea) sea.ocean.setWakes(this.trail, this.tiles, n, this.boxes);
      else this.ribbons?.set(this.trail, this.tiles, n, level);
    }
    this.none = n === 0;
    this.spray?.frame(this.clock, eye, k, sea ? 0 : level, any);
  }

  /** what the water does with them (src/gen/place/buoy.ts, all of them in the kernel's order) */
  ride(r: Ridden): void {
    if (this.spray && r.w) this.kernel?.rides(r.a, r.w);
    for (const c of this.batches) {
      const n = c.b.ids.length, f = c.first;
      this.levels!.ride(c.b, { a: r.a.subarray(f * 4, (f + n) * 4), v: r.v.subarray(f * 3, (f + n) * 3), ...(r.w ? { w: r.w.subarray(f * 4, (f + n) * 4) } : {}) });
    }
  }
}
