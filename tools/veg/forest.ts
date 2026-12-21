// The plant playground's forest (tools/veg/plants.ts; Kobina, 12 Dec 2026: "let's make is possible to instance (adding
// a toggle for baked+not baked trees) 1.5m trees of different species and sizes. implementing the live LOD switching as
// in the game for me to see", and "add a random toggle to the playground forest to randomly place the trees to
// eliminate the grid look").
//
// Up to 1.5 million trees on flat ground, every kind Eden Tree grows in every look at every size (the two palms left
// out: they are not grown from presets, so the forest grown here could not have them), handed to the game's own
// vegetation (src/render/vegetation.ts) the way the city's chunks are: 500 m chunks of 4,096 plants (64 x 64, 7.8 m
// apart), each plant the chunk builder's 20 bytes (src/gen/vegetation.ts). The game's worker (wasm/accra-veg) then picks
// every tree's rung by its height on screen and holds the impostors in its blocks, exactly as over the city: four
// chunks fill a block of 16,384 impostors, so 1.5 million is 92 of the worker's 96 blocks (its most: 1,572,864 plants
// loaded at once).
//
// Baked: the game draws them (public/veg/eden.bin, its atlases, its impostors), as it would in the city on High.
// Grown here: the same trees on the same rungs from the same worker, drawn from Eden Tree grown in this page from the
// presets (ez.rs's near, mid and far, the playground's photo textures and shading: an instanced mesh a model and rung);
// only the impostors past the crowns stay the game's, and a tree changes rung at the line, not by the game's dithered
// fade. Dev only.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VEG_TREE_GEO, VEG_TREE_KINDS, VEG_TREE_MODELS } from '../../src/veg/eden.gen';
import { VEG_MODEL_STEP } from '../../src/veg/dealt';
import { VEG_CELLS } from '../../src/veg/species';
import { vegBendAt, vegThirdByte } from '../../src/gen/vegetation';
import { VEG_HEAD, VEG_H } from '../../src/veg/wire';
import { vegRadiusAt } from '../../src/veg/layer';
import { hash32 } from '../../src/core/hash';
import { getQuality } from '../../src/core/quality';

type Veg = InstanceType<(typeof import('../../src/render/vegetation'))['Vegetation']>;

const CHUNK = 500, SIDE = 64, PER = SIDE * SIDE, STEP = CHUNK / SIDE, CELL = CHUNK / VEG_CELLS;
/** the height classes (wasm/accra-veg HT): the forest's trees are all the middle one */
const HT = [0.86, 1, 1.14, 1.3];
/** the species the records say: 'park' (src/veg/species.ts; its tint and bend only, the model is set) */
const SP = 1;
/** the trees dealt from: a kind, then one of its models (each look at each size) */
const POOL: number[][] = VEG_TREE_KINDS.map((k) => k.models.flat().filter((m) => m >= 0));
/** High's settings, as the playground's game trees have them (tools/veg/plants.ts vegOf) */
// (High, as over the city; the page's own ?qset= on top, for an A/B)
const Q = getQuality(new URLSearchParams(`q=high${new URLSearchParams(location.search).get('qset') ? `&qset=${new URLSearchParams(location.search).get('qset')}` : ''}`));
/** how many trees the forest may have */
export const FOREST_COUNTS = [10_000, 100_000, 250_000, 500_000, 1_000_000, 1_500_000];

export interface ForestKit {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; controls: OrbitControls;
  ground: THREE.Object3D; sky: THREE.Object3D; hemi: THREE.HemisphereLight;
  vegOf(): Promise<Veg | null>;
  /** the sun over `at`, its shadow `e` metres each way */
  placeSun(at: THREE.Vector3, e: number): void;
  /** Eden Tree grown from a preset at a rung (0 near, 1 mid, 2 far), no second picture; its height in its own units */
  grow(preset: string, lod: number): { bark: THREE.BufferGeometry; leaf: THREE.BufferGeometry; height: number } | null;
  /** a preset's materials, the playground's own (textured once its pictures are in) */
  materials(preset: string): { bark: THREE.Material; leaf: THREE.Material; barkDepth: THREE.Material; leafDepth: THREE.Material };
  has(preset: string): boolean;
  changed(): void;
}

/** what the panel shows and sets (?trees=N ?baked=0 ?random=0 ?stream=1 to open on them) */
const fq = new URLSearchParams(location.search);
export const forestSt = {
  count: Number(fq.get('trees') ?? 1_500_000),
  /** the game's baked trees (eden.bin), or Eden Tree grown in this page */
  baked: fq.get('baked') !== '0',
  /** each tree anywhere in its own 7.8 m square and three quarters of a square into its neighbours', or on the grid */
  random: fq.get('random') !== '0',
  /** only the chunks the game would have loaded (its radius round the camera), or every one */
  stream: fq.get('stream') === '1',
  /** the far trees' baked impostors, or the game's plain ellipsoid in their place (Quality.vegImpostor, live) */
  impostors: true,
  note: '',
};

/** chunk `k` of a forest `side` chunks across and `total` trees: its plants as the chunk builder writes them (in the
 *  order of their 125 m cells, the cells' counts beside them) */
function chunkOf(k: number, side: number, total: number, random: boolean): { key: number; centre: [number, number]; inst: Float32Array; prm: Uint8Array; cells: Uint16Array; n: number } | null {
  const n = Math.min(PER, total - k * PER);
  if (n <= 0) return null;
  const cx = ((k % side) - (side - 1) / 2) * CHUNK, cy = (Math.floor(k / side) - (side - 1) / 2) * CHUNK;
  const lx = new Float32Array(n), ly = new Float32Array(n), cellOf = new Uint8Array(n);
  const cells = new Uint16Array(VEG_CELLS * VEG_CELLS);
  const half = CHUNK / 2, edge = (v: number) => Math.min(Math.max(v * STEP, 0.01), CHUNK - 0.01);
  for (let i = 0; i < n; i++) {
    const h2 = hash32((k * PER + i) ^ 0x51ed270b);
    let x = (i % SIDE) + 0.5, y = Math.floor(i / SIDE) + 0.5;
    // (anywhere in its own square and three quarters of a square either way: no row or column to be seen)
    if (random) { x += ((h2 & 1023) / 1023 - 0.5) * 1.5; y += (((h2 >>> 10) & 1023) / 1023 - 0.5) * 1.5; }
    lx[i] = edge(x) - half; ly[i] = edge(y) - half;
    const c = Math.floor((lx[i] + half) / CELL) + VEG_CELLS * Math.floor((ly[i] + half) / CELL);
    cellOf[i] = c; cells[c]++;
  }
  const at = new Uint32Array(cells.length);
  for (let c = 1; c < cells.length; c++) at[c] = at[c - 1] + cells[c - 1];
  const inst = new Float32Array(n * 4), prm = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    // (its kind, look and size from its number, the same on the grid and off it)
    const g = k * PER + i, h = hash32(g), h2 = hash32(g ^ 0x51ed270b);
    const pool = POOL[h % POOL.length], model = pool[(h >>> 8) % pool.length], info = VEG_TREE_MODELS[model];
    const s = 0.85 + (0.3 * ((h2 >>> 20) & 255)) / 255;
    // (one tree in eight of a kind that flowers is in flower)
    const tone = info.flower > 0 && ((h >>> 16) & 7) === 0 ? 4 + ((h >>> 19) & 3) : (h >>> 21) & 3;
    const o = at[cellOf[i]]++ * 4;
    inst[o] = lx[i]; inst[o + 1] = 0; inst[o + 2] = -ly[i]; inst[o + 3] = s + model * VEG_MODEL_STEP;
    prm[o] = h2 >>> 24; prm[o + 1] = SP | (tone << 3) | (1 << 6);
    prm[o + 2] = vegThirdByte(SP, 3, vegBendAt(SP, h2), h2); prm[o + 3] = (h >>> 24) & 255;
  }
  return { key: k + 1, centre: [cx, cy], inst, prm, cells, n };
}

/** a model's preset (src/veg/eden.gen.ts names it without our accra_) */
const presetOfModel = (kit: ForestKit, m: number): string | null => {
  const n = VEG_TREE_MODELS[m].name;
  return kit.has(`accra_${n}`) ? `accra_${n}` : kit.has(n) ? n : null;
};

/** Eden Tree grown here, on the rungs the game's worker picks: a mesh a model and rung for its bark and its leaves */
class Grown {
  readonly group = new THREE.Group();
  /** model * 4 + rung: its two meshes and their room */
  private readonly meshes = new Map<number, { bark: THREE.InstancedMesh; leaf: THREE.InstancedMesh; cap: number }>();
  /** model * 4 + rung: what it was grown as (null: it has no preset) */
  private readonly geo = new Map<number, { bark: THREE.BufferGeometry; leaf: THREE.BufferGeometry } | null>();
  private readonly want: number[] = [];
  private readonly wanted = new Set<number>();
  /** metres a grown unit, by model */
  private readonly mpu = new Float32Array(VEG_TREE_MODELS.length);
  private readonly size = new THREE.Vector2();
  private readonly cam = new THREE.Vector3();
  grown = 0;
  tris = 0;
  drawn = [0, 0, 0];
  constructor(private readonly kit: ForestKit, private readonly veg: Veg) { this.group.name = 'forest_grown'; }

  /** grow what the lists asked for and has not been grown, a few a frame (`ms` of the frame at most) */
  growSome(ms: number): void {
    const t0 = performance.now();
    while (this.want.length && performance.now() - t0 < ms) {
      const key = this.want.shift()!, m = key >> 2, r = key & 3, p = presetOfModel(this.kit, m);
      const g = p ? this.kit.grow(p, r) : null;
      this.geo.set(key, g ? { bark: g.bark, leaf: g.leaf } : null);
      if (g && !this.mpu[m]) this.mpu[m] = VEG_TREE_GEO[VEG_TREE_MODELS[m].geo].height / Math.max(g.height, 1e-3);
      this.grown++;
      // (ask the worker again, so what has just been grown is drawn: its answer comes back to place())
      (this.veg as unknown as { dirty: boolean }).dirty = true;
    }
  }
  get growing(): number { return this.want.length; }

  /** the worker's answer: each listed tree on its rung (by the line in force, not the fade's band), as matrices */
  place(f: Float32Array, b: Uint8Array): void {
    const { kit } = this, v = kit.camera, cam = this.cam.copy(v.position);
    kit.renderer.getDrawingBufferSize(this.size);
    const F = this.size.y / (2 * Math.tan((v.fov * Math.PI) / 360));
    const T = [0, 1, 2].map((k) => Math.min(f[VEG_H.thr + k], 1e9));
    // (the lists' origin and each rung's place in them: the game's, read as they are)
    const origin = this.veg.roots[0].position, rungAt = (this.veg as unknown as { rungAt: Int32Array }).rungAt;
    for (const m of this.meshes.values()) m.bark.count = m.leaf.count = 0;
    this.tris = 0; this.drawn = [0, 0, 0];
    const R0 = VEG_HEAD * 4;
    for (let r = 0; r < 3; r++) {
      let at = rungAt[r];
      const lo = T[r], hi = r ? T[r - 1] : 1e12;
      for (let a = 0; a < VEG_TREE_MODELS.length; a++) {
        const c = f[a * 4 + r];
        if (!c) continue;
        const key = a * 4 + r, from = at;
        at += c;
        const g = this.geo.get(key);
        if (g === undefined) { if (!this.wanted.has(key)) { this.wanted.add(key); this.want.push(key); } continue; }
        if (!g) continue;
        const mesh = this.mesh(key, g, c), mb = mesh.bark.instanceMatrix.array as Float32Array;
        const H = VEG_TREE_GEO[VEG_TREE_MODELS[a].geo].height, mpu = this.mpu[a];
        let n = 0;
        for (let i = from; i < from + c; i++) {
          const o = R0 + i * 4, w = f[o + 3];
          const md = Math.floor(w / VEG_MODEL_STEP), rem = w - md * VEG_MODEL_STEP, s = rem - Math.floor(rem * 0.25) * 4;
          const k = s * HT[b[o + 1] >> 6], h = H * k;
          const x = f[o] + origin.x, y = f[o + 1], z = f[o + 2] + origin.z;
          const d = Math.max(1, Math.hypot(cam.x - x, cam.y - (y + h * 0.6), cam.z - z)), px = (h * F) / d;
          if (px < lo || px >= hi) continue;
          const yaw = b[o] * 0.02454369, sc = k * mpu, cs = Math.cos(yaw) * sc, sn = Math.sin(yaw) * sc, e = n * 16;
          mb[e] = cs; mb[e + 1] = 0; mb[e + 2] = -sn; mb[e + 3] = 0;
          mb[e + 4] = 0; mb[e + 5] = sc; mb[e + 6] = 0; mb[e + 7] = 0;
          mb[e + 8] = sn; mb[e + 9] = 0; mb[e + 10] = cs; mb[e + 11] = 0;
          mb[e + 12] = x; mb[e + 13] = y; mb[e + 14] = z; mb[e + 15] = 1;
          n++;
        }
        mesh.bark.count = mesh.leaf.count = n;
        mesh.bark.instanceMatrix.clearUpdateRanges(); mesh.bark.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.bark.instanceMatrix.needsUpdate = true;
        this.drawn[r] += n;
        this.tris += n * (((g.bark.index?.count ?? 0) + (g.leaf.index?.count ?? 0)) / 3);
      }
    }
    for (const m of this.meshes.values()) m.bark.visible = m.leaf.visible = m.bark.count > 0;
  }

  /** the meshes of a model's rung, with room for `n` */
  private mesh(key: number, g: { bark: THREE.BufferGeometry; leaf: THREE.BufferGeometry }, n: number): { bark: THREE.InstancedMesh; leaf: THREE.InstancedMesh; cap: number } {
    let m = this.meshes.get(key);
    if (m && m.cap >= n) return m;
    const cap = Math.max(16, 1 << Math.ceil(Math.log2(n)));
    if (m) { m.bark.removeFromParent(); m.leaf.removeFromParent(); m.bark.dispose(); m.leaf.dispose(); }
    const mats = this.kit.materials(presetOfModel(this.kit, key >> 2)!);
    const bark = new THREE.InstancedMesh(g.bark, mats.bark, cap), leaf = new THREE.InstancedMesh(g.leaf, mats.leaf, cap);
    // (the leaves read the bark's matrices: one buffer a model and rung)
    leaf.instanceMatrix = bark.instanceMatrix;
    bark.customDepthMaterial = mats.barkDepth; leaf.customDepthMaterial = mats.leafDepth;
    for (const x of [bark, leaf]) {
      x.frustumCulled = false;
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // (the near and middle rungs cast, as the game's trees within its shadow reach do)
      x.castShadow = (key & 3) <= 1; x.receiveShadow = true;
      x.count = 0;
    }
    this.group.add(bark, leaf);
    m = { bark, leaf, cap };
    this.meshes.set(key, m);
    return m;
  }

  get draws(): number { let n = 0; for (const m of this.meshes.values()) if (m.bark.count) n += 2; return n; }

  dispose(): void {
    for (const m of this.meshes.values()) { m.bark.dispose(); m.leaf.dispose(); }
    for (const g of this.geo.values()) if (g) { g.bark.dispose(); g.leaf.dispose(); }
    this.meshes.clear(); this.geo.clear(); this.want.length = 0; this.wanted.clear(); this.mpu.fill(0);
    this.group.clear(); this.group.removeFromParent();
    this.grown = 0;
  }
}

export class Forest {
  /** the game's vegetation, once loaded (read by the grown trees for its lists' origin and places) */
  veg: Veg | null = null;
  on = false;
  private side = 0;
  private chunks = 0;
  private readonly attached = new Set<number>();
  private order: number[] = [];
  private orderAt = new THREE.Vector2(1e9, 1e9);
  private grownTrees: Grown | null = null;
  private hooked = false;
  private readonly keys = new Set<string>();
  private readonly frames = new Float32Array(120);
  private frameN = 0;
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly mv = new THREE.Vector3();
  private readonly shadowAt = new THREE.Vector3(1e9, 0, 0);
  private loaded = 0;
  private was: { near: number; groundScale: number } | null = null;

  constructor(private readonly kit: ForestKit) {
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      if (!this.on || (t && /input|textarea|select/i.test(t.tagName))) return;
      this.keys.add(e.key.toLowerCase());
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  async start(): Promise<boolean> {
    const v = this.veg ?? (this.veg = await this.kit.vegOf());
    if (!v) { forestSt.note = 'The game\'s vegetation did not load (see the console)'; this.kit.changed(); return false; }
    if (!this.hooked) {
      // (the grown trees read each answer of the worker as it comes, after the game has taken it)
      const anyV = v as unknown as { onLists: (m: { f: Float32Array; b: Uint8Array }) => void };
      const orig = anyV.onLists.bind(v);
      anyV.onLists = (m) => { orig(m); if (this.on && !forestSt.baked && this.grownTrees) this.grownTrees.place(m.f, m.b); };
      this.hooked = true;
    }
    const { kit } = this;
    if (!this.on) {
      this.was = { near: kit.camera.near, groundScale: kit.ground.scale.x };
      kit.camera.near = 0.3; kit.camera.updateProjectionMatrix();
      kit.ground.scale.setScalar(4);
      kit.scene.add(...v.roots);
      // (the game's tree shadows: drawn in this page's one shadow map, round the camera's target)
      const caster = v.roots[0].getObjectByName('vegshadow_trees');
      if (caster) caster.castShadow = true;
    }
    this.on = true;
    v.setEnabled(true);
    this.apply();
    this.rebuild();
    return true;
  }

  stop(): void {
    if (!this.on) return;
    this.on = false;
    const v = this.veg, { kit } = this;
    if (v) {
      for (const k of this.attached) v.detach({ key: k } as never, null as never);
      for (const r of v.roots) r.removeFromParent();
    }
    this.attached.clear(); this.loaded = 0;
    this.grownTrees?.dispose(); this.grownTrees = null;
    if (this.was) { kit.camera.near = this.was.near; kit.camera.updateProjectionMatrix(); kit.ground.scale.setScalar(this.was.groundScale); }
    kit.sky.position.set(0, 0, 0);
    kit.scene.environment = null;
    this.restoreHemi();
  }

  /** the page's own fill, as it was before the forest */
  private hemiWas: { sky: number; ground: number; i: number } | null = null;
  private restoreHemi(): void {
    const h = this.kit.hemi, w = this.hemiWas;
    if (!w) return;
    h.color.setHex(w.sky); h.groundColor.setHex(w.ground); h.intensity = w.i;
    this.hemiWas = null;
  }

  /** the page's sky dome as an environment map, made once */
  private env: THREE.Texture | null = null;
  private skyEnv(): THREE.Texture {
    if (!this.env) {
      const s = new THREE.Scene(), dome = this.kit.sky as THREE.Mesh;
      s.add(new THREE.Mesh(dome.geometry, dome.material));
      const pm = new THREE.PMREMGenerator(this.kit.renderer);
      this.env = pm.fromScene(s, 0, 1, 6000).texture;
      pm.dispose();
    }
    return this.env;
  }

  /** the sun moved round: placed again at the next frame */
  resun(): void { this.shadowAt.set(1e9, 0, 0); }

  /** the switches that need no new forest: baked or grown here, the impostors */
  apply(): void {
    const v = this.veg;
    if (!v || !this.on) return;
    v.setImpostors(forestSt.impostors);
    v.roots[0].visible = forestSt.baked;
    // (the game's trees lit as the game lights them by day, src/render/sky.ts and lighting/index.ts: the sky as an
    // environment at 1, and its own fill, 0.95 x 0.5, in its own colours. Without the environment their crowns from above
    // were near black here and green in the game, 12 Dec 2026; with it and this page's fill of 1.15 they were pale)
    this.kit.scene.environment = forestSt.baked ? this.skyEnv() : null;
    const h = this.kit.hemi;
    this.hemiWas ??= { sky: h.color.getHex(), ground: h.groundColor.getHex(), i: h.intensity };
    if (forestSt.baked) { h.color.setHex(0xdce8f4); h.groundColor.setHex(0x8d6d52); h.intensity = 0.95 * 0.5; }
    else this.restoreHemi();
    if (!forestSt.baked && !this.grownTrees) { this.grownTrees = new Grown(this.kit, v); this.kit.scene.add(this.grownTrees.group); }
    if (forestSt.baked && this.grownTrees) { this.grownTrees.dispose(); this.grownTrees = null; }
    // (ask the worker again: the grown trees take its next answer)
    (v as unknown as { dirty: boolean }).dirty = true;
    this.kit.changed();
  }

  /** a new forest: every chunk taken back, the new ones to come in nearest first */
  rebuild(): void {
    const v = this.veg;
    if (!v) return;
    for (const k of this.attached) v.detach({ key: k } as never, null as never);
    this.attached.clear(); this.loaded = 0;
    this.chunks = Math.ceil(forestSt.count / PER);
    this.side = Math.ceil(Math.sqrt(this.chunks));
    this.orderAt.set(1e9, 1e9);
    this.kit.changed();
  }

  private centre(k: number): [number, number] {
    return [((k % this.side) - (this.side - 1) / 2) * CHUNK, (Math.floor(k / this.side) - (this.side - 1) / 2) * CHUNK];
  }

  /** each frame: the camera moved by the keys, the sky and sun with it, chunks in and out, the game's update */
  tick(dt: number): void {
    if (!this.on || !this.veg) return;
    const { kit } = this, cam = kit.camera, v = this.veg;
    // (W A S D along the ground, Q and E down and up, Shift faster)
    if (this.keys.size) {
      const k = this.keys, sp = Math.max(6, cam.position.y * 0.6) * (k.has('shift') ? 5 : 1) * dt;
      cam.getWorldDirection(this.fwd); this.fwd.y = 0; this.fwd.normalize();
      this.right.crossVectors(this.fwd, cam.up).normalize();
      const mv = this.mv.set(0, 0, 0);
      if (k.has('w')) mv.add(this.fwd); if (k.has('s')) mv.sub(this.fwd);
      if (k.has('d')) mv.add(this.right); if (k.has('a')) mv.sub(this.right);
      if (k.has('e')) mv.y += 1; if (k.has('q')) mv.y -= 1;
      if (mv.lengthSq()) {
        mv.normalize().multiplyScalar(sp);
        if (cam.position.y + mv.y < 1.2) mv.y = 1.2 - cam.position.y;
        cam.position.add(mv); kit.controls.target.add(mv);
      }
    }
    if (cam.position.y < 1.2) cam.position.y = 1.2;
    kit.sky.position.set(cam.position.x, 0, cam.position.z);
    // (the sun's shadow round the target, moved on in 20 m steps)
    const t = kit.controls.target;
    if (Math.hypot(t.x - this.shadowAt.x, t.z - this.shadowAt.z) > 20) {
      this.shadowAt.set(Math.round(t.x / 20) * 20, 0, Math.round(t.z / 20) * 20);
      kit.placeSun(this.shadowAt, 150);
    }
    // ---- the chunks: nearest first, a few a frame (as the game's streaming hands them over), and with Stream on only
    // those within the game's radius (taken back a little past it)
    const cx = cam.position.x, cz = cam.position.z;
    if (Math.hypot(cx - this.orderAt.x, cz - this.orderAt.y) > 250) {
      this.orderAt.set(cx, cz);
      this.order = Array.from({ length: this.chunks }, (_, k) => k);
      const d = (k: number) => { const [x, y] = this.centre(k); return Math.hypot(x - cx, -y - cz); };
      this.order.sort((a, b) => d(a) - d(b));
    }
    const R = Q.vegRadius, keep = (k: number) => { const [x, y] = this.centre(k); return Math.hypot(x - cx, -y - cz) < R + 700; };
    let budget = 8;
    for (const k of this.order) {
      if (budget <= 0) break;
      if (this.attached.has(k + 1)) continue;
      if (forestSt.stream) { const [x, y] = this.centre(k); if (Math.hypot(x - cx, -y - cz) > R + 350) break; }
      const c = chunkOf(k, this.side, forestSt.count, forestSt.random);
      if (!c) continue;
      v.attach({ key: c.key } as never, { veg: c } as never);
      this.attached.add(c.key); this.loaded += c.n; budget--;
    }
    if (forestSt.stream) for (const key of this.attached) if (!keep(key - 1)) {
      v.detach({ key } as never, null as never); this.attached.delete(key);
      this.loaded -= Math.min(PER, forestSt.count - (key - 1) * PER);
    }
    this.grownTrees?.growSome(10);
    v.update(cam, Math.max(cam.position.y, 1), dt);
    this.frames[this.frameN++ % this.frames.length] = dt * 1000;
  }

  /** where the camera goes */
  view(k: string): void {
    const { camera: c, controls } = this.kit, half = (this.side * CHUNK) / 2;
    const V: Record<string, [number, number, number, number, number, number]> = {
      walk: [0, 1.7, 0, 0, 1.7, -10], canopy: [0, 45, 0, 0, 22, -70], air: [0, 450, 300, 0, 0, -250],
      edge: [0, 30, half + 150, 0, 8, half - 150], high: [0, 1500, 1200, 0, 0, -300],
    };
    const [x, y, z, tx, ty, tz] = V[k] ?? V.canopy;
    c.position.set(x, y, z); controls.target.set(tx, ty, tz); controls.update();
  }

  /** the read-out */
  read(): { name: string; value: string }[] {
    const v = this.veg;
    if (!v || !this.on) return [{ name: 'Forest', value: forestSt.note || 'loading…' }];
    const s = v.stats() as Record<string, number> & { thresholds: (number | null)[] };
    const fr = Array.from(this.frames.subarray(0, Math.min(this.frameN, this.frames.length))).sort((a, b) => a - b);
    const med = fr.length ? fr[fr.length >> 1] : 0, p99 = fr.length ? fr[Math.floor(fr.length * 0.99)] : 0;
    const info = this.kit.renderer.info.render, g = this.grownTrees;
    const nf = (n: number) => Math.round(n).toLocaleString();
    const out = [
      { name: 'Trees', value: `${nf(forestSt.count)} in ${this.chunks} chunks · ${nf(this.loaded)} loaded` },
      { name: 'On cards (near)', value: `${nf(g ? g.drawn[0] : s.cards)}${s.thresholds[0] ? ` · over ${s.thresholds[0]} px` : ''}` },
      { name: 'Middle crowns', value: `${nf(g ? g.drawn[1] : s.mid)}${s.thresholds[1] ? ` · over ${s.thresholds[1]} px` : ''}` },
      { name: 'Far crowns', value: `${nf(g ? g.drawn[2] : s.far)}${s.thresholds[2] ? ` · over ${s.thresholds[2]} px` : ''}` },
      // (a block: 16,384 plants' records at 20 bytes and their indices at 12, half a MB; until 12 Dec 1.31 MB, every
      // vertex carrying its plant's record)
      { name: 'Impostors', value: `every tree within ${edgeNow(this.kit)} m that is on no other rung (a vertex shader drops those under 2 px) · ${s.blocks} blocks, ${(s.blocks * 0.5).toFixed(0)} MB` },
      { name: 'Casting shadows', value: g ? 'every near and middle tree in this page\'s shadow map' : `${nf(s.shadow)} within 140 m` },
      { name: 'Triangles (lists)', value: nf(g ? g.tris : s.listTris) },
      { name: 'Frame (this pane)', value: `${med.toFixed(1)} ms median, ${p99.toFixed(1)} ms p99 · ${info.calls} draws, ${nf(info.triangles)} triangles drawn` },
      { name: 'Choosing rungs', value: `${(s.selectMs as number).toFixed(2)} ms a pass in the worker (worst ${(s.selectMsMax as number).toFixed(1)}), ${nf(s.selects)} passes · on the page ${(s.applyMs as number).toFixed(2)} ms an answer` },
    ];
    if (g) out.push({ name: 'Grown here', value: g.growing ? `growing: ${g.grown} model rungs done, ${g.growing} to go` : `${g.grown} model rungs grown · ${g.draws} draws` });
    return out;
  }
}
/** the radius the game keeps trees in at the camera's height (src/veg/layer.ts) */
const edgeNow = (kit: ForestKit) => Math.round(vegRadiusAt(Q, Math.max(kit.camera.position.y, 1)));
