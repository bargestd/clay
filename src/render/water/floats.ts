// What floats on the sea, a frame (out of src/main.ts, 23 Dec 2026, so the sea's own test page has it too): some twenty times a
// second the place worker samples the waves under every canoe and buoy (src/gen/place/buoy.ts, wasm/accra-sea buoy.rs), with
// Quality.surf the breakers and the tide as well; the page sends the waves' few numbers and swaps the answers into the floating
// batches' attributes. And with Quality.hulls the boats near the camera as volumes the sea is not drawn in: one block of
// numbers a frame (wasm/accra-sea hull.rs), to the sea's shaders. No boat near: nothing is made and nothing sent.
import * as THREE from 'three';
import * as built from '../../wasm/sea/accra_sea.js';
import { buoyLift, buoyOn } from '../kit/material';
import type { Ridden } from '../../gen/place/buoy';
import type { GpuSea } from '../gpuocean';
import { initSea, seaMemory } from '../gpuocean/sea';
import type { PlacedAssets } from '../placedAssets';
import { place } from '../placeWorker';
import type { BoatRuns } from './boatRuns';
import type { HullUniforms } from './hullGlsl';

export class Floats {
  private at = 0;
  private busy = false;
  private noise = false;
  private calmGen = -1;
  private looked = false;
  private readonly hulls: Hulls | null;
  /** the boats under way (Quality.wakes); null: none ever go */
  runs: BoatRuns | null = null;
  /** the place worker's last answer is in (the test page waits for it, so that a boat's place is the same every time) */
  asked: Promise<unknown> | null = null;

  /** `hz` Quality.buoyHz, `most` Quality.hulls and what the plain sea's shader reads of them (null: it is kept out of nothing) */
  constructor(private readonly hz: number, most: number, uniforms: HullUniforms | null) { this.hulls = most > 0 && uniforms ? new Hulls(most, uniforms) : null; }

  /** a boat that takes on water (src/render/shore/boats.ts): the `k`th of the `batch`th floating batch stands at `m`, takes `share` of
   *  the sea's moving, and with `open` the sea stands in her as it does outside. Again every frame she is near */
  place(gen: number, batch: number, k: number, m: Float32Array, share: number, open: boolean): void { this.hulls?.place(gen, batch, k, m, share, open); }

  /** a frame at `now` (ms, the page's clock), `dt` s after the last; `still`: the picture is held; `level`: how high the flat sheet stands
   *  (Low and Medium; High and Ultra have the tide in the worker's answers) */
  frame(now: number, still: boolean, assets: PlacedAssets | null, sea: GpuSea | null, eye: { x: number; y: number; z: number }, level = 0, dt = 0): void {
    buoyLift.value = sea ? 0 : level;
    const runs = this.runs;
    // (before anything is chosen by it; with no boats that go there is nobody who knows the camera, and everything counts as seen)
    if (this.hulls?.ready || runs?.kernel) {
      const looked = runs?.look(eye) ?? false;
      if (this.looked && !looked) built.view_none();
      this.looked = looked;
    }
    runs?.frame(still ? 0 : dt, eye, sea, level);
    if (assets) this.hulls?.frame(now / 1000, assets, runs, sea, eye);
    if (!still && this.hz > 0 && assets && (assets.floating || runs?.count) && sea && !sea.ocean.failed && !this.busy && now - this.at > 1000 / this.hz) {
      this.at = now;
      this.busy = true;
      buoyOn.value = 1;
      if (!this.noise) { this.noise = true; void place({ type: 'buoynoise', noise: sea.ocean.waveNoise() }).catch(() => { this.noise = false; }); }
      const gen = assets.buoyGen, made = runs?.made ?? 0, resting = assets.floating;
      // (how sheltered each hull's water is and how far off the shore it lies, once a build)
      if (this.calmGen !== gen) {
        this.calmGen = gen;
        const o = sea.ocean, surf = o.shoreMap !== null;
        void place({ type: 'buoycalm', gen, calm: assets.hullXZ.map((xz) => Float32Array.from({ length: xz.length / 2 }, (_, k) => o.calmAt(xz[k * 2], xz[k * 2 + 1]))),
          ...(surf ? { off: assets.hullXZ.map((xz) => {
            const out = new Float32Array((xz.length / 2) * 3);
            for (let k = 0; k < xz.length / 2; k++) {
              const x = xz[k * 2], z = xz[k * 2 + 1], gx = (o.offShore(x + 4, z) - o.offShore(x - 4, z)) / 8, gz = (o.offShore(x, z + 4) - o.offShore(x, z - 4)) / 8;
              out[k * 3] = o.offShore(x, z); out[k * 3 + 1] = gx || 0; out[k * 3 + 2] = gz || 0;
            }
            return out;
          }) } : {}) });
      }
      this.asked = place<Ridden[] | null>({ type: 'buoy', gen, t: now / 1000, sea: sea.ocean.waveState(), inland: sea.inland?.ocean.waveState() ?? null, run: runs?.clock ?? 0 })
        .then((r) => {
          if (!r) return;
          // (the boats under way come last)
          const own = r.length > resting ? r.pop()! : null;
          if (own && runs && made === runs.made && own.a.length === runs.count * 4) { runs.ride(own); this.hulls?.follow(own); }
          assets.setBuoy(gen, r); this.hulls?.ride(gen, r);
        }).catch(() => {}).finally(() => { this.busy = false; });
    } else if (!sea || this.hz <= 0) buoyOn.value = 0;
    // (the game's own stand where the physics has them: never by the clock's swell)
    if (sea && runs?.mine?.count) buoyOn.value = 1;
  }
}

/** the boats' volumes (the canoes' and the jet skis': what else floats is solid) */
class Hulls {
  private k: InstanceType<typeof built.HullBlock> | null = null;
  private size = 0;
  private row = 0;
  private gen = -1;
  /** each floating batch's first boat in the block's list; -1: not boats */
  private first: number[] = [];
  /** the first of the boats under way in it, how many they are, and which lot of them (BoatRuns.made) */
  private going = 0;
  private many = 0;
  private lot = -1;
  private block = new Float32Array(0);
  /** the hulls in it, without its head */
  private rows = new Float32Array(0);
  private any = false;

  constructor(private readonly most: number, private readonly uniforms: HullUniforms) {
    void initSea().then(() => {
      const [size, hull, row] = built.HullBlock.sizes();
      this.size = size; this.row = row;
      const rows = (size - 3) / hull, t = new THREE.DataTexture(new Float32Array(rows * hull), hull / 4, rows, THREE.RGBAFormat, THREE.FloatType);
      t.needsUpdate = true;
      this.uniforms.uHulls.value.dispose();
      this.uniforms.uHulls.value = t;
      this.k = new built.HullBlock();
    });
  }

  /** the module is in */
  get ready(): boolean { return this.k !== null; }

  private boats(assets: PlacedAssets, runs: BoatRuns | null): void {
    this.gen = assets.buoyGen;
    this.lot = runs?.made ?? -1;
    const list = assets.floatBatches, under = runs?.insides ?? [];
    let n = 0;
    this.first = list.map((b) => { if (!b.hull) return -1; const at = n; n += b.m.length / 16; return at; });
    this.going = n;
    this.many = under.length;
    const rows = new Float32Array((n + this.many) * this.row);
    let o = 0;
    list.forEach((b, i) => { if (this.first[i] >= 0) for (let k = 0; k < b.m.length / 16; k++, o += this.row) { rows.set(b.m.subarray(k * 16, k * 16 + 16), o); rows.set(b.hull!, o + 16); } });
    for (const h of under) { rows.set(h, o + 16); o += this.row; }
    this.k!.set(rows);
    if (runs?.mine) this.k!.stand(runs.mine.hulls.length);
    this.any = n + this.many > 0;
  }
  /** the boats under way: how they ride the water */
  follow(own: { a: Float32Array; v: Float32Array }): void { if (this.k && this.many * 4 >= own.a.length) this.k.ride(this.going, own.a, own.v); }

  place(gen: number, batch: number, k: number, m: Float32Array, share: number, open: boolean): void {
    if (gen === this.gen && this.k && this.first[batch] >= 0) this.k.place(this.first[batch] + k, m, share, open);
  }

  /** the place worker's answers, batch by batch */
  ride(gen: number, r: readonly { a: Float32Array; v: Float32Array }[]): void {
    if (gen !== this.gen || !this.k) return;
    r.forEach((x, i) => { if (this.first[i] >= 0) this.k!.ride(this.first[i], x.a, x.v); });
  }

  frame(t: number, assets: PlacedAssets, runs: BoatRuns | null, sea: GpuSea | null, eye: { x: number; z: number }): void {
    if (!this.k) return;
    if (this.gen !== assets.buoyGen || this.lot !== (runs?.made ?? -1)) this.boats(assets, runs);
    if (this.many && runs?.kernel) this.k.follow(this.going, runs.kernel);
    const n = this.any ? this.k.frame(eye.x, eye.z, t, buoyOn.value > 0.5, buoyLift.value, this.most) : 0;
    if (n > 0) {
      const m = seaMemory().buffer, at = this.k.ptr();
      if (this.block.buffer !== m || this.block.byteOffset !== at) { this.block = new Float32Array(m, at, this.size); this.rows = this.block.subarray(3); }
      const x = this.uniforms.uHulls.value; (x.image.data as Float32Array).set(this.rows); x.needsUpdate = true;
    }
    if (sea) sea.ocean.setHulls(this.block, n);
    // (and to the pass that lays the sea over the picture: a boat's planks are dry on her inside)
    const over = sea?.pass.hulls;
    if (over) { over.uHulls.value = this.uniforms.uHulls.value; over.uHullN.value = n; }
    this.uniforms.uHullN.value = n;
  }
}
