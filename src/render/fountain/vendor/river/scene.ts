// The river world on screen: asks the worker to build it (build.ts) whenever it is edited (the latest edit wins: one
// build at a time, the newest waiting), and swaps in what comes back: the ground's tiles, each river's water in
// chunks, rocks, boulders and trees (instanced), and its falls as weirs of the fountain system (which draws their
// sheets, drops and mist). It also knows the carved ground and the water's level everywhere, for the camera (under
// water?) and the editor (where a click lands). Nothing here runs a frame but the underwater particles' few uniforms.
import * as THREE from 'three';
import { isSolo, type BuildOut, type FallOut, type SoloSlice } from './build';
import { TINTS, type RiverSettings, type RiverWorld } from './model';
import { chunkMesh, fieldTexture, foamTexture, plungeMesh, riverMaterial, setDye, setRocks, useRocks, setSurface, type RiverShared } from './water';
import { waveTexture } from './waves';
import { bubbleTexture } from './bubbles';
import { wetLine } from './shore';
import { PlungeSims } from './plunge';
import { FluidBox } from './fluid';
import { groundMaterial, underwaterLight } from './groundMaterial';
import { CausticMap } from './caustics';
import { trashMeshes, type TrashDraw } from './trashDraw';
import type { TrashOut } from './trash';
import { TrashSim } from './trashSim';
/** ACCRA: how fast the fastest drifting trash goes (m/s: how far a step can move it) */
const TRASH_FAST = 2.5;
/** ACCRA: the fastest a storm drain's water runs (m/s: 0.45 where it is its usual width and level, src/data/drainRivers.ts;
 *  its settled slope at most 0.15) */
const DRAIN_FAST = 1;
import { chainTriplanar, lumpy, rockMaterial, treeCrown } from '../env/gorge';
import { rockTexture } from '../env/textures';
import type { FountainSpec } from '../fountain/spec';
import type { FountainSystem } from '../fountain/system';
import type { Quality } from '../quality';
import type { HostGround } from './ground';

export class RiverScene {
  readonly group = new THREE.Group();
  readonly waterGroup = new THREE.Group();
  /** ACCRA: a surface-only river's water (a storm drain's), with the land (in `group`): drawn in the scene's own pass,
   *  so no copy of the frame is made for it and the passes after the scene's see its depth; hidden until its program
   *  is made (warmSolo) */
  readonly soloGroup = new THREE.Group();
  private soloWarm = false;
  /** a dirty river's trash afloat (trashDraw.ts), with the land (in `group`): hidden until its program is made */
  readonly trashGroup = new THREE.Group();
  private trashWarm = false;
  private readonly trashOwned: { dispose(): void }[] = [];
  /** each dirty river's drifting trash, moved a step a frame (trashSim.ts), and its meshes (shown once it has been
   *  stepped: before, its pieces have nowhere to be) */
  readonly trashSims: { sim: TrashSim; draw: TrashDraw; owed: number }[] = []; // ACCRA: its drawing (how near its water is), the time it is owed
  /** each dirty river's trash drawn: what is caught drawn only by the reaches in view (trashDraw.ts) */
  private readonly trashDraws: { d: TrashDraw; t: RiverScene['trashSims'][number] | null; far: number; dw: number; due: boolean }[] = []; // ACCRA: with its simulation; how far it is drawn (m: soloFar on a surface-only river's); this frame, how near its water in view is and whether a step is due
  /** the drifting trash moved (false: held where it is; the console's, for timing it) */
  trashRun = true;
  /** pieces of trash afloat, all rivers (this build) */
  trashCount = 0;
  /** ACCRA: pixels across from which a piece of trash is drawn as its own shape (a box under it, one draw for all; 0
   *  its own shape however small: Quality.riverTrashLod) */
  readonly trashLod = { value: 4 };
  /** ACCRA: how far (pixels) what drifts may move between two of its steps: the further off its water, the fewer
   *  steps (never under 30 a second; 0 a step a frame: Quality.riverTrashJump) */
  trashJump = 0.5;
  /** ACCRA: how far a surface-only river's trash is drawn (m: its host's water is drawn no further) */
  soloFar = Infinity;
  /** ACCRA: how many of a surface-only river's reaches of trash may step in one frame, the nearest due first
   *  (Quality.stormTrashSteps): the rest wait, and step the further when they do (up to 1/15 s) */
  soloSteps = 2;
  /** ACCRA: how many steps a second a surface-only river's reach of trash takes at most, however near
   *  (Quality.stormTrashHz): drawn every frame all the same, moved on by its speed between (trashSim.ts age). 0 every frame */
  soloHz = 30;
  /** ACCRA: a surface-only river's reaches of trash (build.ts SoloSlice): each asked of the worker when the camera
   *  comes within soloFar of it, dropped again past soloFar x 1.25 + 50 m (soloNear); the build they are of; how many
   *  are asked for and not yet back (two at most); where the camera was when they were last looked over */
  private soloSlices: { river: string; j: number; c: THREE.Vector3; r: number; asked: boolean; got: { draw: RiverScene['trashDraws'][number]; owned: { dispose(): void }[]; meshes: THREE.Object3D[]; count: number } | null }[] = [];
  private soloBuild = -1;
  private soloAsked = 0;
  private readonly soloAt = new THREE.Vector3(Infinity, 0, 0);
  /** ACCRA: each surface-only river's field textures, for its reaches of trash */
  private readonly fieldById = new Map<string, [THREE.DataTexture, THREE.DataTexture]>();
  /** ACCRA: called when trash is first on hand to draw (its programs made then: warmTrash) */
  onTrash: (() => void) | null = null;
  private readonly worker: Worker;
  private busy = false;
  private pending: RiverWorld | null = null;
  private readonly ground: THREE.MeshStandardMaterial;
  /** the ground drawn both ways, for the camera under it (setInEarth) */
  private readonly groundBoth: THREE.MeshStandardMaterial;
  private inEarth = false;
  private readonly rock: THREE.Texture;
  private readonly rockMat: THREE.MeshStandardMaterial;
  private readonly crownMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  private readonly trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.95 });
  private readonly rockGeo = lumpy(1, 3, 0.35, 11);
  private readonly crownGeo: THREE.BufferGeometry;
  private readonly trunkGeo = new THREE.CylinderGeometry(0.09, 0.16, 1, 6).translate(0, 0.5, 0);
  private readonly shared: RiverShared;
  private readonly riverMats: THREE.ShaderMaterial[] = [];
  private readonly matById = new Map<string, THREE.ShaderMaterial>();
  private readonly fields: THREE.DataTexture[] = [];
  private owned: THREE.Object3D[] = [];
  /** the water simulated where falls land (none on a preset without it) */
  private readonly plunge: PlungeSims | null;
  /** the particle fluid at the foot of the biggest fall (none on a preset without it) */
  readonly fluid: FluidBox | null;
  /** the light the rippled surface focuses on the beds and the rocks under it, made a frame at a time (caustics.ts);
   *  how bright its web is (x) and how soft (mip levels) */
  readonly caustics: CausticMap;
  readonly causticK = { value: new THREE.Vector4(1, 0, 0, 0) };
  private causticOwed = 1;
  /** the last build: the carved ground and the water's level on the core's grid */
  last: BuildOut | null = null;
  /** called when a build is on screen */
  onBuilt: ((b: BuildOut) => void) | null = null;
  /** ACCRA: the worker the scene builds in (none: its own) and more for each build's message */
  static makeWorker: (() => Worker) | null = null;
  extraMessage: (() => Record<string, unknown>) | null = null;
  /** ACCRA: the game's ground round a world's rivers, for its build (ground.ts HostGround); none: the gorge */
  groundFor: ((w: RiverWorld) => HostGround) | null = null;
  /** ACCRA: the ground's materials (the game cuts its tiles to the river's own ground: src/render/fountain/rivers.ts) */
  get groundMaterials(): THREE.Material[] { return [this.ground, this.groundBoth]; }

  constructor(private readonly q: Quality, preset: string, private readonly system: FountainSystem, shared: Omit<RiverShared, 'uFoamTex' | 'uWave' | 'uBub' | 'uSimOn'>,
    groundU: { uTime: THREE.IUniform; uSunDir: THREE.IUniform; uNoise: THREE.IUniform }, private readonly onFalls: (specs: FountainSpec[]) => void, gl: WebGL2RenderingContext) {
    this.group.name = 'river-world';
    this.waterGroup.name = 'rivers';
    this.trashGroup.name = 'river-trash';
    this.trashGroup.visible = false;
    this.group.add(this.trashGroup);
    this.soloGroup.name = 'rivers-solo'; this.soloGroup.visible = false; this.group.add(this.soloGroup); // ACCRA
    // ACCRA: the game's worker (its build and what lives in its rivers: src/render/fountain/riverWorker.ts)
    this.worker = RiverScene.makeWorker?.() ?? new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<BuildOut | { slice: { build: number; river: string; j: number; trash: TrashOut | null } }>) => ('slice' in e.data ? this.addSlice(e.data.slice) : this.show(e.data)); // ACCRA: or a reach of trash
    this.preset = preset;
    this.rock = rockTexture();
    const small = q.preset === 'low' || q.preset === 'medium';
    this.caustics = new CausticMap(small ? 512 : 1024, small ? 200 : 300);
    const gu = { ...groundU, uCaust: { value: this.caustics.texture }, uCaustK: this.causticK };
    this.ground = groundMaterial(this.rock, gu, q.caustics);
    this.groundBoth = groundMaterial(this.rock, gu, q.caustics, true);
    this.rockMat = underwaterLight(wetLine(chainTriplanar(rockMaterial(false), this.rock, false), groundU.uTime), gu, q.caustics);
    // (crowns of five lumps, each an icosphere of detail 1 on Low and Medium, 2 above: 400 or 1,600 triangles a tree)
    this.crownGeo = treeCrown(q.preset === 'low' || q.preset === 'medium' ? 1 : 2);
    this.shared = { ...shared, uFoamTex: { value: foamTexture() }, uWave: { value: waveTexture() }, uBub: { value: bubbleTexture() }, uSimOn: { value: q.waterSimOn > 0 ? 1 : 0 } };
    this.plunge = q.waterSim > 0 ? new PlungeSims(q.waterSim, shared.uNoise.value as THREE.Texture) : null;
    this.fluid = q.waterFluid > 0 ? new FluidBox(q.waterFluid, { uEnv: shared.uEnv, uRefr: shared.uRefr, uSunDir: shared.uSunDir, uSunCol: shared.uSunCol, uSkyCol: shared.uSkyCol }, gl) : null;
  }
  private readonly preset: string;

  /** build this world (now if the worker is free, else after the build in hand) */
  build(world: RiverWorld): void {
    this.world = world;
    if (this.busy) { this.pending = world; return; }
    this.busy = true;
    // ACCRA: the game's ground round the rivers (groundFor), sent with each build
    this.worker.postMessage({ world, preset: this.preset, sim: this.q.waterSim > 0, simOn: this.oldPlunge, ...(this.groundFor ? { ground: this.groundFor(world) } : {}), ...(this.extraMessage?.() ?? {}) });
  }
  /** the world last asked for (built again when the old simulation is switched: with it off, the falls' foam trails
   *  are baked, as nothing else carries them off) */
  private world: RiverWorld | null = null;

  private show(b: BuildOut): void {
    for (const o of this.owned) {
      o.removeFromParent();
      const m = o as THREE.Mesh;
      if (m.geometry && m.geometry !== this.rockGeo && m.geometry !== this.crownGeo && m.geometry !== this.trunkGeo) m.geometry.dispose();
    }
    this.owned = [];
    for (const m of this.riverMats) { m.dispose(); (m.userData.patch as THREE.Material | undefined)?.dispose(); }
    for (const t of this.fields) t.dispose();
    for (const o of this.trashOwned) o.dispose();
    this.trashOwned.length = 0;
    this.trashSims.length = 0;
    this.trashDraws.length = 0;
    this.trashCount = 0;
    this.riverMats.length = 0; this.fields.length = 0; this.matById.clear();
    // ACCRA: (a surface-only river's reaches of trash are this build's from here on: those made before went with its
    // owned things above)
    this.soloSlices = []; this.soloBuild = b.soloBuild ?? -1; this.soloAt.set(Infinity, 0, 0); this.fieldById.clear();
    // the ground: a mesh a tile, the frustum culls them
    for (const t of b.tiles) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(t.normal, 3));
      g.setAttribute('color', new THREE.BufferAttribute(t.color, 4, true));
      g.setAttribute('aWater', new THREE.BufferAttribute(t.water, 4));
      g.setAttribute('aWaterK', new THREE.BufferAttribute(t.waterK, 4, true));
      g.setAttribute('aBed0', new THREE.BufferAttribute(t.bed0, 4, true));
      g.setAttribute('aBed1', new THREE.BufferAttribute(t.bed1, 4, true));
      g.setAttribute('aBedS', new THREE.BufferAttribute(t.bedS, 2, true));
      g.setAttribute('aBedUV', new THREE.BufferAttribute(t.bedUV, 2));
      // ACCRA: where it is the river's own ground (the game's terrain draws the rest)
      if (t.cut) g.setAttribute('aCut', new THREE.BufferAttribute(t.cut, 1, true));
      if (t.shore) g.setAttribute('aShore', new THREE.BufferAttribute(t.shore, 2, true));
      g.setIndex(new THREE.BufferAttribute(t.index, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.sphere[0], t.sphere[1], t.sphere[2]), t.sphere[3]);
      const m = new THREE.Mesh(g, this.inEarth ? this.groundBoth : this.ground);
      m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false;
      m.userData.ground = true;
      this.add(m, this.group);
    }
    // the squares of water simulated where falls land, from the build's grid
    this.last = b;
    this.plunge?.rebuild(b, (a, x, z) => this.sample(a, x, z));
    this.fluid?.rebuild(b.falls, (x, z) => this.heightAt(x, z));
    // the water: a material a river (its settings, its field; later rivers give way where they meet earlier ones)
    b.rivers.forEach((r, i) => {
      const f = fieldTexture(r), f2 = fieldTexture(r, true);
      this.fields.push(f, f2);
      const q = this.q;
      const solo = isSolo(r.settings); // ACCRA: (drawn in the scene's pass: nothing seen through it, no mirror)
      const mat = riverMaterial(this.shared, r.settings, f, f2, r.length, { shadows: q.preset === 'high' || q.preset === 'ultra' ? 2 : 1, fine: q.waterFine > 0, glints: q.waterGlints > 0, leaves: q.waterLeaves > 0, mirror: q.waterMirror, envRes: q.envRes, sim: q.waterSim > 0 && !solo /* ACCRA: (no plunge pools in a drain) */, opaque: solo }, i, this.plunge?.slots(r.id));
      setRocks(mat, r.rockFoam);
      // (the water other rivers of another colour bring in, mixing)
      const dye = setDye(mat, r);
      if (dye) this.fields.push(dye);
      this.riverMats.push(mat);
      this.matById.set(r.id, mat);
      // (each piece draws the foam of the rocks that can reach it, not all of the river's)
      for (const c of r.chunks) { const m = chunkMesh(c, mat); m.renderOrder = 1 + i; m.userData.river = r.id; /* ACCRA: whose, and surface-only */ m.userData.solo = solo; useRocks(m, r.rockFoam); this.add(m, solo ? this.soloGroup : this.waterGroup); }
      // (its simulated squares: their own fine meshes, their settings; none with the old simulation off, when the
      // river's own chunks draw the water there, as flat as the fine mesh would be)
      const pm = mat.userData.patch as THREE.ShaderMaterial | undefined;
      if (pm && this.oldPlunge) for (const p of b.plunges) if (p.river === r.id) { const m = plungeMesh(p, pm); m.renderOrder = 1 + i; m.userData.river = r.id; /* ACCRA: whose */ useRocks(m, r.rockFoam); this.add(m, this.waterGroup); }
      this.plunge?.settings(r.id, r.settings);
      // a dirty river's trash: a draw a kind, riding its field and its surface's settings (by reference: live)
      if (r.trash) this.addTrash(r.trash, f, f2, mat, false); // ACCRA: (made as a surface-only river's reaches are)
      // ACCRA: a surface-only river's in reaches, each asked of the worker as the camera comes near it (soloNear)
      for (const s of r.trashSlices ?? []) this.soloSlices.push({ river: r.id, j: s.j, c: new THREE.Vector3(s.sphere[0], s.sphere[1], s.sphere[2]), r: s.sphere[3], asked: false, got: null });
      if (solo) this.fieldById.set(r.id, [f, f2]);
    });
    // rocks the rivers react to, boulders, trees: instanced
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, set: (k: number, m: THREE.Matrix4) => void) => {
      if (!n) return;
      const im = new THREE.InstancedMesh(geo, mat, n);
      const m = new THREE.Matrix4();
      for (let k = 0; k < n; k++) { set(k, m); im.setMatrixAt(k, m); }
      im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere();
      this.add(im, this.group);
    };
    const qn = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const h = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
    const R = b.rocks, Bo = b.boulders, T = b.trees;
    // (the rocks' geometry anew each build: it carries, an instance each, the level of the water the rock stands in)
    const rocksGeo = this.rockGeo.clone(), rockLevel = new Float32Array(R.length / 5 + Bo.length / 4).fill(-1e4);
    rockLevel.set(b.rockWater);
    rocksGeo.setAttribute('aWaterY', new THREE.InstancedBufferAttribute(rockLevel, 1));
    // (and how that water takes the light: its faces under it are lit as the bed is)
    const rockK = new Float32Array(rockLevel.length * 4);
    rockK.set(b.rockWaterK);
    rocksGeo.setAttribute('aWaterK', new THREE.InstancedBufferAttribute(rockK, 4));
    inst(rocksGeo, this.rockMat, R.length / 5 + Bo.length / 4, (k, m) => {
      if (k < R.length / 5) {
        const [x, y, z, r, hh] = R.subarray(k * 5, k * 5 + 5);
        qn.setFromEuler(e.set(h(x, z) * 0.6, h(z, x) * 6.28, h(x + 1, z) * 0.6));
        // (its top stands hh over the bed, as the build reckons it; its foot a little into the bed)
        m.compose(p.set(x, y + hh * 0.38, z), qn, s.set(r * 1.05, hh * 0.62, r * (0.9 + 0.3 * h(x, 2))));
      } else {
        const o = (k - R.length / 5) * 4, [x, y, z, sz] = Bo.subarray(o, o + 4);
        qn.setFromEuler(e.set(h(x, z) * 6, h(z, x) * 6, h(x + 1, z) * 6));
        m.compose(p.set(x, y, z), qn, s.set(sz * (0.8 + 0.5 * h(x, 2)), sz * (0.55 + 0.4 * h(z, 3)), sz * (0.8 + 0.5 * h(4, x))));
      }
    });
    inst(this.crownGeo, this.crownMat, T.length / 4, (k, m) => {
      const [x, y, z, sz] = T.subarray(k * 4, k * 4 + 4), hh = sz * (0.9 + 0.5 * h(x, z));
      qn.setFromEuler(e.set(0, h(z, x) * 6.28, 0));
      m.compose(p.set(x, y + hh * 0.62, z), qn, s.set(sz, sz * (0.8 + 0.3 * h(x, 7)), sz));
    });
    inst(this.trunkGeo, this.trunkMat, T.length / 4, (k, m) => {
      const [x, y, z, sz] = T.subarray(k * 4, k * 4 + 4), hh = sz * (0.9 + 0.5 * h(x, z));
      qn.setFromEuler(e.set(0, h(z, x) * 6.28, 0));
      m.compose(p.set(x, y - 0.2, z), qn, s.set(sz * 0.6, hh * 0.75, sz * 0.6));
    });
    this.last = b;
    this.onFalls(b.falls.map((f, i) => fallSpec(f, i)));
    this.onBuilt?.(b);
    this.busy = false;
    if (this.pending) { const w = this.pending; this.pending = null; this.build(w); }
    void this.system;
  }

  /** ACCRA: a dirty river's trash (or a reach of a surface-only river's) made: its simulation, a draw a kind, riding
   *  its river's field and its surface's settings (by reference: live) */
  private addTrash(trash: TrashOut, f: THREE.DataTexture, f2: THREE.DataTexture, mat: THREE.ShaderMaterial, solo: boolean): NonNullable<RiverScene['soloSlices'][number]['got']> {
    const sim = trash.bodies > 0 ? new TrashSim(trash, f, f2, this.shared, mat.uniforms) : null;
    const tr = trashMeshes(trash, { ...this.shared, uLod: this.trashLod }, sim?.u ?? null, mat.uniforms); // uLod
    const owned = sim ? [...tr.owned, sim] : tr.owned;
    this.trashOwned.push(...owned);
    for (const m of tr.meshes) this.add(m, this.trashGroup);
    // (what drifts is shown by its drawing's view(), once it has been moved)
    const ts = sim ? { sim, draw: tr, owed: 0 } : null;
    const draw = { d: tr, t: ts, far: solo ? -1 : Infinity, dw: Infinity, due: false };
    this.trashDraws.push(draw);
    if (ts) this.trashSims.push(ts);
    this.trashCount += trash.count;
    return { draw, owned, meshes: tr.meshes, count: trash.count };
  }

  /** ACCRA: a surface-only river's reaches of trash looked over (when the camera has moved 10 m, or one has come
   *  back): those come within soloFar asked of the worker (two at a time, the nearest first), those gone past soloFar
   *  x 1.25 + 50 m dropped. A few dozen spheres a look */
  private soloNear(p: THREE.Vector3): void {
    this.soloAt.copy(p);
    const drop = this.soloFar * 1.25 + 50;
    let best: RiverScene['soloSlices'][number] | null = null, bd = this.soloFar;
    for (const s of this.soloSlices) {
      const d = s.c.distanceTo(p) - s.r;
      if (s.got && d > drop) this.dropSlice(s);
      else if (!s.got && !s.asked && d < bd) { bd = d; best = s; }
    }
    if (best && this.soloAsked < 2) {
      best.asked = true;
      this.soloAsked++;
      this.worker.postMessage({ slice: { build: this.soloBuild, river: best.river, j: best.j } });
      // (and the next nearest at the next frame)
      this.soloAt.set(Infinity, 0, 0);
    }
  }
  /** ACCRA: a reach of trash back from the worker: made, if it is still this build's and wanted */
  private addSlice(m: { build: number; river: string; j: number; trash: TrashOut | null }): void {
    this.soloAsked = Math.max(0, this.soloAsked - 1);
    this.soloAt.set(Infinity, 0, 0);
    const s = m.build === this.soloBuild ? this.soloSlices.find((o) => o.river === m.river && o.j === m.j) : undefined;
    const fields = this.fieldById.get(m.river), mat = this.matById.get(m.river);
    if (!s || s.got || !s.asked) return;
    if (!m.trash || !fields || !mat) { s.got = { draw: { d: null as unknown as TrashDraw, t: null, far: -1, dw: Infinity, due: false }, owned: [], meshes: [], count: 0 }; return; }
    s.got = this.addTrash(m.trash, fields[0], fields[1], mat, true);
    // (the first trash on hand: its programs made before it is shown)
    this.onTrash?.();
  }
  /** ACCRA: a reach of trash gone far: its meshes, simulation and drawing let go */
  private dropSlice(s: RiverScene['soloSlices'][number]): void {
    const g = s.got;
    s.got = null; s.asked = false;
    if (!g || !g.meshes.length) return;
    for (const m of g.meshes) m.removeFromParent();
    const gone = new Set<unknown>([...g.meshes, ...g.owned]);
    this.owned = this.owned.filter((o) => !gone.has(o));
    for (const o of g.owned) o.dispose();
    const keep = <T,>(a: T[], f: (x: T) => boolean) => { let w = 0; for (const x of a) if (f(x)) a[w++] = x; a.length = w; };
    keep(this.trashOwned, (o) => !gone.has(o));
    keep(this.trashDraws, (d) => d !== g.draw);
    keep(this.trashSims, (t) => t !== g.draw.t);
    this.trashCount -= g.count;
  }

  private add(o: THREE.Object3D, parent: THREE.Group): void {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    parent.add(o);
    this.owned.push(o);
  }

  /** the camera under the ground (or not): its underside drawn (the earth's dark), or its front alone */
  setInEarth(on: boolean): void {
    if (on === this.inEarth) return;
    this.inEarth = on;
    for (const o of this.owned) if (o.userData.ground) (o as THREE.Mesh).material = on ? this.groundBoth : this.ground;
  }
  /** the ground's other material compiled now, on one of its tiles (its program follows the tiles' attributes), so
   *  going under the ground for the first time does not wait on it */
  warmGround(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene): void {
    const tile = this.owned.find((o) => o.userData.ground) as THREE.Mesh | undefined;
    if (!tile) return;
    const m = new THREE.Mesh(tile.geometry, this.inEarth ? this.ground : this.groundBoth);
    void renderer.compileAsync(m, camera, scene).catch(() => {});
  }

  /** ACCRA: a surface-only river's water program made before it is first drawn (its group hidden till then); once
   *  made, later builds show at once */
  warmSolo(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene): void {
    if (this.soloWarm || !this.soloGroup.children.length) { this.soloGroup.visible = true; return; }
    this.soloWarm = true;
    const shown = this.soloGroup.children.map((o) => [o, o.visible] as const);
    this.soloGroup.visible = true;
    for (const [o] of shown) o.visible = true;
    const made = renderer.compileAsync(this.soloGroup, camera, scene).catch(() => {});
    for (const [o, v] of shown) o.visible = v;
    this.soloGroup.visible = false;
    void made.finally(() => { this.soloGroup.visible = true; });
  }

  /** the trash's programs made before it is first drawn and moved (its group hidden till then: going dirty does not
   *  wait on them) */
  warmTrash(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene): void {
    if (this.trashWarm || !this.trashGroup.children.length) return;
    this.trashWarm = true;
    const sims = this.trashSims.map((t) => t.sim.warm(renderer));
    // ACCRA: (compiled as if shown: the renderer makes only what it would draw, and the group is hidden till then;
    // the meshes are gathered at once, so they are hidden again straight after)
    const shown = [this.trashGroup, ...this.trashGroup.children].map((o) => [o, o.visible] as const);
    for (const [o] of shown) o.visible = true;
    const made = renderer.compileAsync(this.trashGroup, camera, scene).catch(() => {});
    for (const [o, v] of shown) o.visible = v;
    void Promise.all([made, ...sims]).finally(() => { this.trashGroup.visible = true; });
  }

  /** the carved ground's height at (x, z) (the core's grid; outside it, NaN) */
  heightAt(x: number, z: number): number { return this.sample(this.last?.grid.h, x, z); }
  /** the water's level at (x, z), or NaN where there is none */
  waterAt(x: number, z: number): number { const v = this.sample(this.last?.grid.water, x, z); return v > -1e3 ? v : NaN; }

  /** The water's colour at (x, z, at `level`), as the camera in it sees it: the river's there (its tint, its clarity
   *  as it is set now), and what other rivers bring in (its dye, build.ts bakeDye): theirs, and their share there. How
   *  each takes the light (1/m) and what it scatters back. Null: no river's water there */
  waterLook(x: number, z: number, level: number): { absorb: [number, number, number]; scatter: [number, number, number]; other?: { absorb: [number, number, number]; scatter: [number, number, number]; share: number } } | null {
    const b = this.last;
    if (!b) return null;
    if (!this.vIndex || this.vIndexOf !== b) this.indexWater(b);
    // the nearest vertex of any river's water at this level: its place along and across that river
    let best = -1, bd = 9, br = 0, bc = 0;
    const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cell = this.vIndex!.get((cx + i) * 100003 + cz + j);
      if (!cell) continue;
      for (let k = 0; k < cell.length; k += 3) {
        const P = b.rivers[cell[k]].chunks[cell[k + 1]].pos, v = cell[k + 2] * 3;
        if (Math.abs(P[v + 1] - level) > 0.6) continue;
        const d = (P[v] - x) ** 2 + (P[v + 2] - z) ** 2;
        if (d < bd) { bd = d; best = v / 3; br = cell[k]; bc = cell[k + 1]; }
      }
    }
    if (best < 0) return null;
    const r = b.rivers[br], riv = r.chunks[bc].riv;
    const st = this.world?.rivers.find((w) => w.id === r.id)?.settings ?? r.settings;
    const t = TINTS[st.tint] ?? TINTS.mint, kc = 2.2 / Math.max(0.3, st.clarity ?? 2.2);
    const absorb: [number, number, number] = [t.absorb[0] * kc, t.absorb[1] * kc, t.absorb[2] * kc], scatter: [number, number, number] = [...t.scatter];
    // its dye there (bilinear, as the shader reads it)
    const L = r.dyeLook;
    let n = 0;
    for (let c = 0; c < 4; c++) if (L[c * 9 + 3] + L[c * 9 + 4] + L[c * 9 + 5] > 0) n = c + 1;
    if (!n) return { absorb, scatter };
    const W = r.fieldW, H = r.fieldH, fu = (riv[best * 4] / r.length) * W - 0.5, fv = riv[best * 4 + 1] * H - 0.5;
    const i0 = Math.max(0, Math.min(W - 1, Math.floor(fu))), j0 = Math.max(0, Math.min(H - 1, Math.floor(fv)));
    const i1 = Math.min(W - 1, i0 + 1), j1 = Math.min(H - 1, j0 + 1), a = Math.max(0, Math.min(1, fu - i0)), e = Math.max(0, Math.min(1, fv - j0));
    const dy = [0, 0, 0, 0];
    for (let c = 0; c < n; c++) {
      const g = (i: number, j: number) => r.dye[(j * W + i) * 4 + c] / 255;
      dy[c] = (g(i0, j0) * (1 - a) + g(i1, j0) * a) * (1 - e) + (g(i0, j1) * (1 - a) + g(i1, j1) * a) * e;
    }
    const sum = dy[0] + dy[1] + dy[2] + dy[3];
    if (sum < 0.002) return { absorb, scatter };
    const oa: [number, number, number] = [0, 0, 0], os: [number, number, number] = [0, 0, 0];
    for (let ch = 0; ch < 3; ch++) {
      // (theirs is kept against this river's clarity, as the shader scales it)
      for (let c = 0; c < n; c++) { oa[ch] += (dy[c] / sum) * L[c * 9 + ch] * (2.2 / Math.max(0.3, r.settings.clarity ?? 2.2)); os[ch] += (dy[c] / sum) * L[c * 9 + 3 + ch]; }
    }
    return { absorb, scatter, other: { absorb: oa, scatter: os, share: Math.min(1, sum) } };
  }
  /** every river's water vertices in 2 m cells (river, chunk, vertex), made again for each build */
  private vIndex: Map<number, number[]> | null = null;
  private vIndexOf: BuildOut | null = null;
  private indexWater(b: BuildOut): void {
    const m = new Map<number, number[]>();
    b.rivers.forEach((r, ri) => r.chunks.forEach((c, ci) => {
      for (let v = 0; v < c.pos.length / 3; v++) {
        const key = Math.floor(c.pos[v * 3] / 2) * 100003 + Math.floor(c.pos[v * 3 + 2] / 2);
        let cell = m.get(key);
        if (!cell) m.set(key, (cell = []));
        cell.push(ri, ci, v);
      }
    }));
    this.vIndex = m; this.vIndexOf = b;
  }

  private sample(a: Float32Array | undefined, x: number, z: number): number {
    const g = this.last?.grid;
    if (!a || !g) return NaN;
    const fi = (x - g.x0) / g.step, fj = (z - g.z0) / g.step, i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return NaN;
    const u = fi - i, v = fj - j, k = j * g.nx + i;
    const p = a[k], q = a[k + 1], r = a[k + g.nx], s = a[k + g.nx + 1];
    // (water: no blending a level with "none": the nearest)
    if (p < -1e3 || q < -1e3 || r < -1e3 || s < -1e3) return a[Math.round(fj) * g.nx + Math.round(fi)];
    return (p * (1 - u) + q * u) * (1 - v) + (r * (1 - u) + s * u) * v;
  }

  /** a ray's first hit on the ground (the editor's clicks), by marching the grid */
  raycast(ray: THREE.Ray): THREE.Vector3 | null {
    const p = new THREE.Vector3();
    let prevAbove = true;
    for (let t = 0.5; t < 600; t += t < 40 ? 0.15 : 0.5) {
      ray.at(t, p);
      const hgt = this.heightAt(p.x, p.z);
      if (Number.isNaN(hgt)) continue;
      const above = p.y > hgt;
      if (!above && prevAbove) {
        // (back up and halve once for a closer point)
        for (let k = 0, lo = t - (t < 40 ? 0.15 : 0.5), hi = t; k < 8; k++) { const m = (lo + hi) / 2; ray.at(m, p); if (p.y > this.heightAt(p.x, p.z)) lo = m; else hi = m; }
        return p.clone();
      }
      prevAbove = above;
    }
    return null;
  }

  /** a river's surface settings, now (they are its material's uniforms: no rebuild) */
  surface(id: string, settings: RiverSettings): void {
    const m = this.matById.get(id);
    if (m) setSurface(m, settings);
    this.plunge?.settings(id, settings);
  }

  /** a frame's step of the water simulated where falls land (before the frame is drawn) */
  simulate(renderer: THREE.WebGLRenderer, dt: number, time: number, camera: THREE.PerspectiveCamera): void {
    // what of the rivers is in view: their water (a chunk's sphere in the frustum), the camera at or under it, the
    // fluid's box (its corners, and what hid it a frame or two ago)
    this.viewFrustum.setFromProjectionMatrix(this.viewMtx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // ACCRA: (and whether any of it is a river's own, with a bed under it: a surface-only river's has none of its own
    // for the caustics' web to light)
    let water = false, bed = false;
    for (const o of this.waterGroup.children) {
      const g = (o as THREE.Mesh).geometry;
      if (!o.visible || (water && o.userData.solo) || !g?.boundingSphere || !this.viewFrustum.intersectsSphere(g.boundingSphere)) continue;
      // (and its box, a metre taller: a sphere round a flat reach takes in the sky over it; the vertices move a little)
      let vb = o.userData.viewBox as THREE.Box3 | undefined;
      if (!vb) {
        if (!g.boundingBox) g.computeBoundingBox();
        vb = o.userData.viewBox = g.boundingBox!.clone().expandByVector(this.viewPad);
      }
      if (this.viewFrustum.intersectsBox(vb)) { water = true; if (!o.userData.solo) { bed = true; break; } }
    }
    const wl = this.waterAt(camera.position.x, camera.position.z);
    this.wet = !Number.isNaN(wl) && camera.position.y < wl + 0.5;
    const box = this.fluid?.see(camera) ?? false;
    this.waterSeen = water || this.wet || box;
    // (the web made again at most 60 times a second: on a 120 Hz screen every other frame, its ripples a little
    // further on; only while some water is in view or the camera is in it: else nothing shows it)
    this.causticOwed += dt;
    if (this.q.caustics > 0 && this.causticOwed >= 1 / 61 && (bed /* ACCRA: bed */ || this.wet)) { this.caustics.update(renderer, Math.min(this.causticOwed, 0.1)); this.causticOwed = 0; }
    // (a dirty river's drifting trash: stepped while it may be seen, its program made; out of view it waits where it is)
    // ACCRA: drawn and stepped by how near its water in view is: its own shape only where it is large enough, a box
    // further (one draw); stepped only while anything drifting can be seen, and the further off, the less often (a
    // step moving nothing more than trashJump pixels at the speed of a fast river, TRASH_FAST; at least 30 a second,
    // each taken whole up to 1/30 s, as a long frame's halves are)
    // ACCRA: a surface-only river's reaches of trash asked for and let go as the camera moves
    if (this.soloSlices.length && camera.position.distanceToSquared(this.soloAt) > 100) this.soloNear(camera.position);
    // ACCRA: a surface-only river's (a storm drain's) reaches: by its own speed (DRAIN_FAST), at least 15 a second and
    // at most soloHz, each taken whole up to 1/15 s; no more than soloSteps of them a frame, the nearest due first
    if (this.trashGroup.visible) {
      const pxs = (this.shared.uRes.value as THREE.Vector2).y * camera.projectionMatrix.elements[5], lod = this.trashLod.value;
      let due = 0;
      for (const e of this.trashDraws) {
        const { d, t, far } = e;
        const dw = e.dw = d.view(this.viewFrustum, camera.position, pxs, lod, !t || t.sim.ready, far < 0 ? this.soloFar : far);
        e.due = false;
        if (!t) continue;
        t.owed += dt;
        if (!t.sim.ready) { t.sim.step(renderer, t.owed); t.owed = 0; }
        else if (!this.trashRun || dw > d.driftSeen(pxs)) t.owed = 0;
        else if (far < 0) { if (t.owed >= Math.max(this.soloHz > 0 ? 1 / (this.soloHz + 1) : 0, this.trashJump > 0 ? Math.min(1 / 15, (2 * this.trashJump * dw) / (DRAIN_FAST * pxs)) : 0)) { e.due = true; due++; } }
        else if (t.owed >= (this.trashJump > 0 ? Math.min(1 / 30, (2 * this.trashJump * dw) / (TRASH_FAST * pxs)) : 0)) { t.sim.step(renderer, t.owed, this.trashJump > 0 ? 1 / 30 : 1 / 50); t.owed = 0; }
      }
      for (let k = Math.min(due, this.soloSteps); k > 0; k--) {
        let best: RiverScene['trashDraws'][number] | null = null;
        for (const e of this.trashDraws) if (e.due && (!best || e.dw < best.dw)) best = e;
        if (!best) break;
        best.due = false;
        best.t!.sim.step(renderer, best.t!.owed, this.trashJump > 0 ? Infinity : 1 / 50);
        best.t!.owed = 0;
      }
      // ACCRA: each drawn moved on for the time since the state it shows
      for (const e of this.trashDraws) if (e.t) e.t.sim.age(e.t.owed);
    }
    if (this.oldPlunge) this.plunge?.step(renderer, dt, time, camera);
    if (this.fluidOn) this.fluid?.step(renderer, dt, camera);
  }
  private readonly viewFrustum = new THREE.Frustum();
  private readonly viewMtx = new THREE.Matrix4();
  private readonly viewPad = new THREE.Vector3(0.25, 1, 0.25);
  /** this frame (simulate()): some river water in view, the camera in it or at its surface, or the fluid's box in
   *  view; none of it, and the frame's copies for the water are not made */
  waterSeen = true;
  /** the camera in a river's water or within half a metre over it */
  wet = false;
  /** the plunge pools' old simulation runs and shows (true), or is off in every pool (false: not stepped, nothing of
   *  it on the water). `Quality.waterSimOn`, and the panel: a uniform, no rebuild */
  get oldPlunge(): boolean { return (this.shared.uSimOn.value as number) > 0; }
  setOldPlunge(on: boolean): void {
    const was = this.oldPlunge;
    this.shared.uSimOn.value = on ? 1 : 0;
    if (was !== on && this.world) this.build(this.world);
  }

  /** the particle fluid's surface into the frame (after the rivers' water) */
  drawFluid(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, frame: THREE.WebGLRenderTarget): void {
    if (!this.fluidOn || !this.fluid) return;
    // (whether anything drawn so far hides its box: asked now, answered a frame or two on)
    this.fluid.occlude(renderer, camera, frame);
    this.fluid.draw(renderer, camera, frame);
  }
  /** the particle fluid stepped and drawn (on its own: the old simulation is its own switch) */
  fluidOn = true;
  get simBytes(): number { return this.plunge?.bytes ?? 0; }

  dispose(): void { this.worker.terminate(); this.plunge?.dispose(); this.fluid?.dispose(); this.caustics.dispose(); }
}

/** a fall as the fountain system's weir: a lip as wide as the river there, leaving at the river's own speed, landing
 *  where the build found; no basin of its own (the water it lands in is a river's) */
function fallSpec(f: FallOut, i: number): FountainSpec {
  const s = f.settings, at: [number, number] = [f.land[0], f.land[1]], H = Math.max(0.3, f.lip[1] - f.landY), tint = TINTS[s.tint] ?? TINTS.mint;
  // the lip's own line (build.ts, lipCurve: L C R at the left bank, the middle, the right) as the weir's parabola
  // about its middle. The sheet leaves the river's surface where it has sunk toward the brink, as steep as the surface
  // is there, and starts a hand's breadth back under the water's own end: the water bends over the edge into it with
  // no seam (the river's water is drawn first and hides the sheet's first few centimetres)
  const [L, C, R] = f.shape, k1 = (R - L) / 2, k2 = (R + L) / 2 - C, tuck = Math.min(0.2, f.run * 0.3);
  const u = 1 - tuck / f.run, y = f.lip[1] - f.drop * u * u - 0.025;
  const angle = Math.max(6, (Math.atan((2 * f.drop) / f.run) * 180) / Math.PI);
  return {
    name: `fall ${i}`, at, bowls: [],
    basin: { shape: 'round', radius: Math.max(2, f.half * 1.8), rimHeight: 0, rimWidth: 0, waterY: f.landY, floorY: f.landY - 1, style: 'none' },
    nozzles: [{
      kind: 'weir', pos: [f.lip[0] + f.face[0] * (C - tuck) - at[0], y, f.lip[2] + f.face[1] * (C - tuck) - at[1]], azimuth: (Math.atan2(f.face[1], f.face[0]) * 180) / Math.PI,
      lipShape: [k1, k2],
      height: Math.max(0.4, f.speed), radius: f.half, channel: 0, aeration: Math.min(0.95, Math.max(0, 1 - s.fallSmoothness)), rough: s.fallLip,
      sheetAngle: -angle, spread: 0.06 + 0.1 * (1 - s.fallSmoothness), splash: 0.3, dropScale: 1 + 0.4 * (1 - s.fallSmoothness),
      mistScale: Math.min(3.2, 0.6 + (s.fallMist * H) / 6), thickness: s.fallThickness,
      sheetTint: tint.sheet, murk: tint.murk, murkColour: tint.scatter, foamTint: tint.foam,
      glassReach: s.fallGlass ?? 1, whiteness: s.fallWhite ?? 1, whiteOpacity: s.fallWhiteOpacity ?? 1, glassOpacity: s.fallClear ?? 1, streaks: s.fallStreaks ?? 1,
      mist: s.fallMist * f.half * (0.15 + 0.05 * H), drops: f.half * (0.5 + 1.0 * (1 - s.fallSmoothness)) * Math.min(1.5, 0.5 + H / 10),
    }],
    program: { length: 32, channels: [{ speed: (t) => 0.94 + 0.06 * Math.sin((t / 32) * Math.PI * 4), light: () => 0, lag: 3 }] },
  };
}
