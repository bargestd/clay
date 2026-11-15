// The pieces a crash breaks off a wall or a jersey unit, thrown and drawn (Kobina, 15 Nov 2026: "build our cracking
// method into [three-pinata] for the destruction"). The walls job makes them once, in the chunk the blow was in, with the
// wall made again round the hole they leave (src/gen/walls.ts spanMesh: FracturePieces); here, when that chunk comes in,
// each piece becomes a loose body in the physics (wasm/accra-phys lib.rs fracture: its convex parts as one compound
// body; the small ones as boxes, fracture_boxes) thrown the way the blow went, and its own mesh is drawn where its body
// is (src/game/draw.ts drawLoose: DEBRIS variant 64 + its slot). All the pieces are one BatchedMesh: one draw (and one
// in the shadow pass) however many there are. They lie a while and go with their bodies (props.rs LIFE).
import * as THREE from 'three';
import type { ChunkMesh, FracturePieces } from '../gen/buildings';
import { barrierDamage } from '../game/barriers';
import type { DebrisPlacer } from '../game/draw';
import { dice } from '../gen/wallDamage';
import { memory } from '../stream/memory';

/** the variants from here on are a piece's slot (DEBRIS variant 64 + slot) */
export const PIECE_VARIANT = 64;
/** pieces drawn at once, and the room their meshes have (vertices, indices) */
const SLOTS = 160, VERTS = 240_000, INDICES = 720_000;

interface Slot { geom: number; inst: number; born: number; seen: number; tris: number }

export class FracturePiecesDraw {
  readonly object: THREE.BatchedMesh;
  private readonly slots: (Slot | null)[] = new Array(SLOTS).fill(null);
  private readonly placedNow = new Uint8Array(SLOTS);
  private readonly taken = new Set<number>();
  private frame = 0;
  private readonly m4 = new THREE.Matrix4();
  private readonly one = new THREE.Vector3(1, 1, 1);
  /** triangles of the pieces drawn now, for the overlay and the perf report */
  tris = 0;

  /** `throwIt`: the bodies and the boxes to the physics, after the chunk's walls collision as it is now (false: no game
   *  running to throw them) */
  constructor(private readonly throwIt: (bodies: Float32Array, boxes: Float32Array, walls: ChunkMesh['fractureWalls']) => boolean) {
    const mat = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const m = new THREE.BatchedMesh(SLOTS, VERTS, INDICES, mat);
    // (a shadow caster in the nearest cascades by its name: src/render/lighting)
    m.name = 'debris_pieces';
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
    m.sortObjects = false;
    const placer: DebrisPlacer & { cap: number } = {
      cap: SLOTS,
      place: (_k, at, q, rec, o) => {
        const slot = Math.round(rec[o + 9]) - PIECE_VARIANT, s = this.slots[slot];
        if (!s) return;
        m.setMatrixAt(s.inst, this.m4.compose(at, q, this.one));
        m.setVisibleAt(s.inst, true);
        this.placedNow[slot] = 1;
        s.seen = this.frame;
      },
      count: () => this.endFrame(),
    };
    m.userData = placer;
    this.object = m;
  }

  private readonly mat: THREE.MeshStandardMaterial;
  /** the batch's memory registered (src/stream/memory.ts) */
  private counted = false;

  /** a batch of one piece of no size with the real ones' material and vertex layout, on layer `layer`, for its programs
   *  (and its shadow's) to be made while the city loads, not on the first crash (src/render/warm.ts) */
  warmObject(layer: number): THREE.BatchedMesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(9), 3, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1));
    const w = new THREE.BatchedMesh(1, 3, 3, this.mat);
    w.addInstance(w.addGeometry(g));
    w.name = this.object.name;
    w.castShadow = true; w.receiveShadow = true;
    w.sortObjects = false;
    w.layers.set(layer);
    return w;
  }

  /** a walls chunk came in: its pieces thrown, each crash's once (the physics' walls there made as they are now first,
   *  so no piece starts inside the wall it broke from) */
  take(list: FracturePieces[] | undefined, walls?: ChunkMesh['fractureWalls']): void {
    if (!list?.length) return;
    const t0 = performance.now();
    let w = walls;
    for (const f of list) {
      if (this.taken.has(f.serial)) continue;
      this.taken.add(f.serial);
      barrierDamage.made(f.serial);
      const rec = barrierDamage.record(f.serial);
      if (!rec) continue;
      this.throwPieces(f, rec, w);
      w = undefined;
    }
    this.takeMs = performance.now() - t0;
  }
  /** the main thread's time the last crash's pieces took (ms) */
  takeMs = 0;
  /** crashes whose pieces were thrown, and dropped (no game running) */
  thrown = 0; dropped = 0;

  private throwPieces(f: FracturePieces, rec: Float32Array, walls: ChunkMesh['fractureWalls']): void {
    // the blow: where (east, north), the way it pushed (east, north), its level and energy
    const bx = rec[0], by = rec[1], dx = rec[3], dy = rec[4], level = rec[5], kJ = rec[7];
    // (the speed across the wall of a 1,300 kg car that had that energy; the pieces near the blow take a share of it)
    const v = Math.sqrt((2 * kJ * 1000) / 1300), r = dice(f.serial * 2654435761);
    // (the records come laid out as the physics takes them, src/gen/walls.ts: each one's velocity and spin, at `o + 5`,
    // filled in where it lies; three.js axes: east, up, -north)
    const speed = (X: Float32Array, o: number, spin: number) => {
      const x = X[o + 2], y = X[o + 3], near = Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / 2.5);
      const along = v * (level >= 3 ? 0.35 + 0.45 * near : 0.15 + 0.3 * near) * (0.75 + 0.5 * r());
      X[o + 5] = dx * along + (r() - 0.5) * 1.2; X[o + 6] = 0.4 + 1.4 * near * r(); X[o + 7] = -(dy * along) + (r() - 0.5) * 1.2;
      X[o + 8] = (r() - 0.5) * spin; X[o + 9] = (r() - 0.5) * spin; X[o + 10] = (r() - 0.5) * spin;
    };
    const B = f.bodies;
    // (a body with no room to draw it is left out: the ones after it moved down over it)
    let o = 0, w = 0, n = 0;
    while (o + 12 <= B.length) {
      let e = o + 12;
      for (let p = 0, parts = B[o + 11]; p < parts && e < B.length; p++) e += 1 + 3 * B[e];
      const slot = this.add(f, n);
      if (slot >= 0) {
        B[o] = PIECE_VARIANT + slot;
        speed(B, o, 6);
        if (w !== o) B.copyWithin(w, o, e);
        w += e - o;
      }
      o = e; n++;
    }
    const R = f.rubble;
    for (let k = 0; k + 15 <= R.length; k += 15) speed(R, k, 8);
    const ok = this.throwIt(B.subarray(0, w), R, walls);
    if (ok) this.thrown++; else this.dropped++;
    if (!ok) {
      // (no game to throw them: their meshes go again)
      for (let s = 0; s < SLOTS; s++) if (this.slots[s] && this.slots[s]!.seen < 0 && this.slots[s]!.born === this.frame) this.free(s);
    }
  }

  /** body `n` of `f` into a free slot (the oldest given up when none is): its slot, or -1 */
  private add(f: FracturePieces, n: number): number {
    const v0 = f.at[4 * n], i0 = f.at[4 * n + 1], ni = f.at[4 * n + 2];
    const nv = (n + 1 < f.at.length / 4 ? f.at[4 * (n + 1)] : f.pos.length / 3) - v0;
    if (nv <= 0 || ni <= 0) return -1;
    // (views of the job's buffers, not copies: the batch copies them into its own; the colours are the walls' linear
    // bytes, its own faces the wall's and its broken ones the inside's, made in the walls job)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f.pos.subarray(3 * v0, 3 * (v0 + nv)), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f.nrm.subarray(3 * v0, 3 * (v0 + nv)), 3));
    g.setAttribute('color', new THREE.BufferAttribute(f.col.subarray(3 * v0, 3 * (v0 + nv)), 3, true));
    g.setIndex(new THREE.BufferAttribute(f.idx.subarray(i0, i0 + ni), 1));
    let slot = this.slots.indexOf(null);
    if (slot < 0) { slot = this.oldest(); this.free(slot); }
    // (the batch's buffers are made with its first piece: its vertices and indices, and its matrices' texture)
    if (!this.counted) { this.counted = true; memory.add('fracture', VERTS * (12 + 12 + 3) + INDICES * 4 + SLOTS * 64); }
    let geom: number;
    try { geom = this.object.addGeometry(g); } catch {
      // (out of room: the oldest pieces' meshes given up, and the room packed)
      for (let k = 0; k < 8; k++) { const s = this.oldest(); if (s >= 0) this.free(s); }
      this.object.optimize();
      try { geom = this.object.addGeometry(g); } catch { return -1; }
    }
    const inst = this.object.addInstance(geom);
    this.object.setVisibleAt(inst, false);
    this.slots[slot] = { geom, inst, born: this.frame, seen: -1, tris: ni / 3 };
    return slot;
  }

  private oldest(): number {
    let best = -1, b = Infinity;
    for (let s = 0; s < SLOTS; s++) { const x = this.slots[s]; if (x && x.born < b) { b = x.born; best = s; } }
    return best;
  }

  private free(slot: number): void {
    const s = this.slots[slot];
    if (!s) return;
    this.object.deleteInstance(s.inst);
    this.object.deleteGeometry(s.geom);
    this.slots[slot] = null;
  }

  /** after the frame's bodies are placed: the pieces not placed hidden, and those whose bodies have gone given up */
  private endFrame(): void {
    let tris = 0;
    for (let s = 0; s < SLOTS; s++) {
      const x = this.slots[s];
      if (!x) continue;
      if (!this.placedNow[s]) {
        this.object.setVisibleAt(x.inst, false);
        // (seen and gone for a second, or never seen in ten: its body went, or never came)
        if ((x.seen >= 0 && this.frame - x.seen > 60) || (x.seen < 0 && this.frame - x.born > 600)) this.free(s);
      } else tris += x.tris;
      this.placedNow[s] = 0;
    }
    this.tris = tris;
    this.frame++;
  }
}
