// The craft of the game (a jet ski, a canoe with a paddle or an outboard, the fishing boat: wasm/accra-phys boat.rs, craft_ride.rs), drawn: a
// berth each, six at most. Their physics' records come from src/game/draw.ts; where each is, what turns when she is steered, her paddle, the water
// at her side and which level of detail she is drawn at is wasm/accra-sea driven.rs, one call a craft a frame. She is among the boats that go
// (boatRuns.ts), so her wake, her spray and the sea kept out of her are theirs. Here are the meshes: a model's own buffers, never copied.
//
// Cost: nothing without one: no kernel, no mesh. Else two draws a craft (her body, what is steered) and one with a paddle in somebody's hands.
// (TypeScript: three.js objects and the hand-over.)
import * as THREE from 'three';
import * as built from '../../wasm/sea/accra_sea.js';
import { hash32 } from '../../core/hash';
import { seaMemory } from '../gpuocean/sea';
import { sharing, unshare } from '../levels';
import type { FlagRec } from '../flags/flags';
import { craftFlags, type PlacedAssets } from '../placedAssets';
import { underPlayer } from '../craft';

type Kernel = InstanceType<typeof built.BoatRuns>;
/** wasm/accra-sea craft_table.rs, by kind: the model, its first design and how many it has */
const MODELS: readonly (readonly [string, number, number])[] = [['accra/canoe', 18, 4], ['', 0, 0], ['', 0, 0], ['', 0, 0], ['accra/jetski', 0, 3], ['accra/canoe-small', 0, 4], ['accra/canoe-large', 0, 4],
  ['accra/canoe-largest', 0, 4], ['accra/fishing-boat', 0, 1]];
const PADDLE = 'accra/paddle#0', PADDLES = 5;
/** the library's asset a craft is drawn with */
export const craftAsset = (kind: number, design: number): string => { const [id, first, n] = MODELS[kind]; return n > 1 ? `${id}#${first + (((design % n) + n) % n)}` : id; };

/** what is drawn with one matrix: its geometry at each level of detail (the range of the model's triangles that is its own), and where its
 *  matrix is among the kernel's numbers */
interface Piece { mesh: THREE.InstancedMesh; levels: THREE.BufferGeometry[]; /** how many corners of each level are somebody's to take out of her (her rod) */ lent: number[]; at: number; plain: THREE.Material; float: THREE.Material }
interface Berth {
  slot: number; kind: number; design: number; pieces: Piece[]; group: THREE.Group | null; hull: Float32Array;
  line: THREE.InstancedBufferAttribute; wave: THREE.InstancedBufferAttribute; /** the paddle's own */ dip: THREE.InstancedBufferAttribute[]; round: THREE.Sphere;
  /** told since the last `end`, and its record since the last frame */
  seen: boolean; told: boolean; ready: boolean; /** her rod is in somebody's hands */ lent: boolean; half: number; flags: FlagRec[]; whole: Whole | null;
}
/** all of a craft in one geometry, and her size */
export interface Whole { geom: THREE.BufferGeometry; box: THREE.Box3 }
/** numbers told of a craft beside her two records: whether she was in the snapshot before, how far from then to now, how long that is (s), where
 *  each counts its places from */
const HOW = 7;

export class Driven {
  private readonly berths: (Berth | null)[];
  private readonly slots: number;
  private readonly size: number;
  private readonly out: number;
  private readonly rec: Float32Array;
  private readonly how: Float64Array;
  private into = new Float32Array(0);
  private from = new Float32Array(0);
  private readonly m = new THREE.Matrix4();
  /** which flags a craft flies, where she had some before she was the game's (src/game/craftLink.ts) */
  flies: ((slot: number) => number | undefined) | null = null;
  /** how many there are now */
  count = 0;

  constructor(private readonly assets: PlacedAssets, private readonly k: Kernel, /** other ones than before: the sea is told of their hulls again */ private readonly changed: () => void) {
    [this.slots, this.size, this.out] = built.BoatRuns.driven_sizes();
    this.berths = Array<Berth | null>(this.slots).fill(null);
    this.rec = new Float32Array(this.slots * this.size * 2);
    this.how = new Float64Array(this.slots * HOW);
    k.takes(0, -1);
  }

  /** their insides as volumes, behind the runs' (floats.ts), an empty one where there is no boat */
  get hulls(): Float32Array[] { return this.berths.map((b) => (b?.ready ? b.hull : EMPTY)); }

  /** a craft as two snapshots have her: `po`, `co` where her record is in either (`po` under 0: she was not in the first), `f` how far from the one to
   *  the other the frame is, `gap` between them (s); then where either counts from (east, north) */
  put(slot: number, kind: number, design: number, p: Float32Array, po: number, c: Float32Array, co: number, f: number, gap: number, pox: number, poy: number, ox: number, oy: number, lent = false): void {
    let i = -1, free = -1;
    for (let j = 0; j < this.slots; j++) { const b = this.berths[j]; if (!b) { if (free < 0) free = j; } else if (b.slot === slot) { i = j; break; } }
    if (i >= 0 && (this.berths[i]!.kind !== kind || this.berths[i]!.design !== design)) { this.leave(i); free = i; i = -1; }
    if (i < 0) {
      if (free < 0) return;
      this.take((i = free), slot, kind, design);
    }
    const b = this.berths[i]!, n = this.size, at = i * n * 2, h = i * HOW, r = this.rec;
    b.seen = b.told = true;
    // (her rod taken out of her, or put back: as many of her last triangles fewer)
    if (b.lent !== lent) { b.lent = lent; for (const q of b.pieces) q.levels.forEach((g, l) => { g.drawRange.count += lent ? -q.lent[l] : q.lent[l]; }); }
    for (let j = 0; j < n; j++) { r[at + j] = po >= 0 ? p[po + j] : 0; r[at + n + j] = c[co + j]; }
    const w = this.how;
    w[h] = po >= 0 ? 1 : 0; w[h + 1] = f; w[h + 2] = gap; w[h + 3] = pox; w[h + 4] = poy; w[h + 5] = ox; w[h + 6] = oy;
  }
  /** the models of these craft as the player's own, made now for whoever may take one */
  warm(ids: Iterable<string>): void { for (const id of ids) void this.assets.template(underPlayer(id)); }
  /** all that there are have been put: the others are gone */
  end(): void { for (let i = 0; i < this.slots; i++) { const b = this.berths[i]; if (b) { if (!b.seen) this.leave(i); b.seen = false; } } }

  /** a frame at `t` (the boats' clock) seen from `eye`; `waves`: the sea is one with waves, whose programs she is then drawn by */
  frame(t: number, eye: { x: number; y: number; z: number }, waves: boolean): void {
    if (!this.count) return;
    const n = this.size;
    for (let i = 0; i < this.slots; i++) {
      const b = this.berths[i];
      if (!b?.ready || !b.group) continue;
      if (b.told) {
        b.told = false;
        const w = this.how, h = i * HOW;
        this.look();
        this.into.set(this.rec.subarray(i * n * 2, (i + 1) * n * 2));
        this.k.driven(i, w[h] > 0, w[h + 1], w[h + 2], w[h + 3], w[h + 4], w[h + 5], w[h + 6], t, eye.x, eye.y, eye.z, this.assets.lods);
      }
      this.look();
      const o = i * this.out, d = this.from, level = d[o + 53];
      b.round.center.set(d[o + 12], d[o + 13], d[o + 14]);
      b.line.array[0] = d[o + 48];
      for (let j = 0; j < 4; j++) b.wave.array[j] = d[o + 49 + j];
      b.dip[0].array[0] = d[o + 55];
      for (let j = 0; j < 4; j++) b.dip[1].array[j] = d[o + 56 + j];
      b.line.needsUpdate = b.wave.needsUpdate = b.dip[0].needsUpdate = b.dip[1].needsUpdate = true;
      for (const q of b.pieces) {
        const on = q.at < 32 || d[o + 54] > 0.5, g = q.levels[Math.min(level, q.levels.length - 1)], mat = waves ? q.float : q.plain;
        q.mesh.visible = on && g.drawRange.count > 0;
        if (!q.mesh.visible) continue;
        if (q.mesh.geometry !== g) q.mesh.geometry = g;
        if (q.mesh.material !== mat) q.mesh.material = mat;
        (q.mesh.instanceMatrix.array as Float32Array).set(d.subarray(o + q.at, o + q.at + 16));
        q.mesh.instanceMatrix.needsUpdate = true;
      }
      b.group.visible = true;
      if (b.flags.length) { b.flags[0].frame.fromArray(d, o); this.assets.flagsTo?.moved(b.flags); }
    }
  }
  /** her matrix as last drawn (three.js; her model's bow at -x); null: not there */
  stands(slot: number): THREE.Matrix4 | null {
    const i = this.berths.findIndex((b) => b?.slot === slot);
    if (i < 0 || !this.berths[i]!.group?.visible) return null;
    this.look();
    return this.m.fromArray(this.from, i * this.out);
  }

  /** all of her at her leanest and how big she is, for her shadow on the sand (src/game/shade.ts); null: not there */
  whole(slot: number): Whole | null {
    for (const b of this.berths) if (b?.slot === slot) return b.group ? b.whole : null;
    return null;
  }

  /** the kernel's memory is another when it has grown */
  private look(): void {
    const heap = seaMemory().buffer;
    if (this.into.buffer === heap && this.into.length) return;
    this.into = new Float32Array(heap, this.k.driven_in(), this.size * 2);
    this.from = new Float32Array(heap, this.k.driven_out(), this.slots * this.out);
  }

  private take(i: number, slot: number, kind: number, design: number): void {
    const b: Berth = { slot, kind, design, pieces: [], group: null, hull: EMPTY, line: new THREE.InstancedBufferAttribute(new Float32Array(1), 1), wave: new THREE.InstancedBufferAttribute(new Float32Array(4), 4),
      dip: [new THREE.InstancedBufferAttribute(new Float32Array(1), 1), new THREE.InstancedBufferAttribute(new Float32Array(4), 4)],
      round: new THREE.Sphere(), seen: true, told: false, ready: false, lent: false, half: 0, flags: [], whole: null };
    this.berths[i] = b;
    this.count++;
    void this.make(i, b).catch((e: unknown) => console.error('a craft of the game', e));
  }
  private async make(i: number, b: Berth): Promise<void> {
    const assets = this.assets, paddled = b.kind === PADDLES;
    const [t, blade] = await Promise.all([assets.template(underPlayer(craftAsset(b.kind, b.design))), paddled ? assets.template(PADDLE) : null]);
    if (this.berths[i] !== b || !t?.craft) return;
    const group = new THREE.Group(), levels = [t.parts[0], ...(assets.lods > 0 ? t.lods?.parts.map((l) => l[0]) ?? [] : [])];
    b.round.radius = b.half = t.box.max.distanceTo(t.box.min) * 0.5 + 0.5;
    const still = [new THREE.InstancedBufferAttribute(new Float32Array(4), 4), new THREE.InstancedBufferAttribute(new Float32Array(3), 3)] as const;
    const piece = (parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[], at: number, range: (l: number, all: number) => [number, number], lent: number[] = []): void => {
      const gs = parts.map((p, l) => {
        const g = sharing(p.geometry), [from, many] = range(l, p.geometry.index!.count);
        g.setDrawRange(from, many - (b.lent ? lent[l] ?? 0 : 0));
        g.setAttribute('aWL', at < 32 ? b.line : b.dip[0]); g.setAttribute('aWave', at < 32 ? b.wave : b.dip[1]); g.setAttribute('aBuoy', still[0]); g.setAttribute('aBuoyV', still[1]);
        return g;
      });
      const plain = parts[0].material, float = assets.floatOf(plain), mesh = new THREE.InstancedMesh(gs[0], assets.waved ? float : plain, 1);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.boundingSphere = b.round;
      mesh.castShadow = assets.casts;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.name = 'props';
      group.add(mesh);
      b.pieces.push({ mesh, levels: gs, lent: gs.map((_, l) => lent[l] ?? 0), at, plain, float });
    };
    const steers = t.craft.steers;
    b.whole = { geom: levels[levels.length - 1].geometry, box: t.box };
    // (what is steered is the first of the model's triangles, or the last)
    piece(levels, 0, (l, all) => (steers[l][0] === 0 ? [steers[l][1], all - steers[l][1]] : [0, steers[l][0]]), t.craft.lent);
    if (steers.some((s) => s[1] > 0)) piece(levels, 16, (l) => steers[l]);
    if (blade) piece([blade.parts[0], ...(assets.lods > 0 ? blade.lods?.parts.map((l) => l[0]) ?? [] : [])], 32, (_, all) => [0, all]);
    group.name = 'craft';
    group.matrixAutoUpdate = false;
    await assets.show(group);
    if (this.berths[i] !== b) { this.drop(group, b); return; }
    b.group = group;
    // (shown with her first matrix)
    group.visible = false;
    b.hull = t.hull ?? EMPTY;
    if (assets.flagsOn && assets.flagsTo && t.craft.flags.length) {
      b.flags = craftFlags(t.craft.flags, new THREE.Matrix4().makeTranslation(0, -1000, 0), this.flies?.(b.slot) ?? hash32(b.slot * 97 + b.design));
      assets.flagsTo.setGroup(`driven${i}`, b.flags);
    }
    b.ready = this.k.takes(i, b.kind);
    this.changed();
  }
  private drop(group: THREE.Group, b: Berth): void {
    group.removeFromParent();
    for (const p of b.pieces) { p.mesh.dispose(); for (const g of p.levels) unshare(g); }
  }
  private leave(i: number): void {
    const b = this.berths[i]!;
    this.berths[i] = null;
    this.count--;
    if (b.group) this.drop(b.group, b);
    if (b.flags.length) this.assets.flagsTo?.setGroup(`driven${i}`, null);
    this.k.takes(i, -1);
    this.changed();
  }
}
/** no hull (hull.rs ROW less its matrix) */
const EMPTY = new Float32Array(2 + 16 * 3);
