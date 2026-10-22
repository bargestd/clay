// Street life: the vehicles, people, dogs and birds round the camera. The simulation runs in a worker
// (src/workers/sim.worker.ts, wasm/accra-sim) at 20 steps a second and answers each step with a snapshot: one float
// texture of instance records, grouped by what draws them. This file owns the meshes (one per model per level of
// detail, instanced), hands each snapshot to the GPU as it is, and sounds the horns.
//
// Cost (perf-gate), on the main thread: per frame two uniforms and an accumulator; per snapshot (20 a second) one
// texture upload of 20 to 60 kB, the header's 45 (start, count) pairs copied into mesh counts, and a message each way.
// Nothing per entity, nothing allocated but the snapshot's own typed-array view. Groups of a kind share one material
// (a group's place in the texture is a one-value attribute), so three changes no state between them. Draws: one per group that has
// anything in view (vehicles: 8 models near and middle, one draw for every far one; people: a draw per variant per
// level; dogs 2, the leash, birds, two for the ground shadows), none above the height ceilings or while a count is
// zero. No shadow pass, no extra pass, no read-back. Models and clips load after the city is flyable.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { TerrainData } from '../gen/terrainSampler';
import type { SharedUniforms } from '../render/materials';
import { memory } from '../stream/memory';
import { N_CLIP, VTAB, loadPeople, loadVehicles, type PeopleModels, type VehicleModels } from './assets';
import { FlowLayer, flowCap } from './flow';
import { Horn } from './horn';
import { hairWeightsTo } from './hair';
import { clothingTo } from './clothing';
import { B, H, MAX_VARIANT, N_MODEL, PED_LEVELS, STEP, TEXELS, TEX_W, snapshotRows, type SimInit, type SimRequest, type SimResponse, type SimStep } from './layout';
import { birdMaterial, dogMaterial, leashMaterial, peopleMaterial, shadowMaterial, vehicleMaterial, type LifeUniforms } from './materials';
import { simSignals } from '../traffic/simSignals';

export interface LifeOptions {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; q: Quality; shared: SharedUniforms;
  dataRoot: string; terrain: TerrainData;
  /** the layer its meshes are drawn on (the lighting's reflection probes leave one layer out: nothing that moves belongs in them) */
  layer: number;
  /** the sun's direction (towards it) */
  sun: () => THREE.Vector3;
  /** the buffer the scene is drawn into (the post chain's on High and Ultra; null = the screen) */
  sceneTarget: () => THREE.WebGLRenderTarget | null;
}

/** `start`: the group's first texel, as a one-value attribute every instance reads. `span`: how many of the snapshot's
 *  groups it draws, from `batch` on (a cast shadow draws a variant's three levels with one shape) */
/** `mul`: instances a record (the hair's layers: one a layer) */
interface Group { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; start: THREE.InstancedBufferAttribute; batch: number; texels: number; off: boolean; span: number; mul: number }

/** the same vertex buffers under another instance count and start (a model's shadow is drawn over a different run) */
function alias(g: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const a = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') a.setAttribute(k, g.attributes[k]);
  a.setIndex(g.index);
  a.boundingSphere = g.boundingSphere;
  a.instanceCount = 0;
  return a;
}

/** a bird of a few triangles: body, head, two wings the shader folds or beats (tags 0 .. 3), facing +Z */
function birdGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [], col: number[] = [], tag: number[] = [];
  const tri = (a: number[], b: number[], c: number[], rgb: number[], t: number) => {
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); col.push(rgb[0], rgb[1], rgb[2]); tag.push(t); }
  };
  const body = [0.5, 0.5, 0.5], dark = [0.32, 0.32, 0.32], legs = [0.5, 0.3, 0.2];
  // body: a six-sided spindle from the tail to the breast
  const ring = (z: number, r: number) => Array.from({ length: 6 }, (_, k) => [Math.cos(k * 1.0472) * r, 0.13 + Math.sin(k * 1.0472) * r * 0.9, z]);
  const tail = [0, 0.13, -0.2], a = ring(-0.1, 0.04), b = ring(0.02, 0.052), nose = [0, 0.14, 0.1];
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6;
    tri(tail, a[k2], a[k], dark, 0);
    tri(a[k], a[k2], b[k2], body, 0); tri(a[k], b[k2], b[k], body, 0);
    tri(b[k], b[k2], nose, body, 0);
  }
  tri([-0.012, 0.09, 0.02], [-0.012, 0, 0.03], [-0.004, 0.09, 0.03], legs, 0);
  tri([0.012, 0.09, 0.02], [0.004, 0.09, 0.03], [0.012, 0, 0.03], legs, 0);
  // head and bill
  const h = [[0, 0.19, 0.08], [0.024, 0.2, 0.11], [-0.024, 0.2, 0.11], [0, 0.225, 0.115], [0, 0.185, 0.13]], bill = [0, 0.2, 0.17];
  tri(h[0], h[1], h[3], body, 1); tri(h[0], h[3], h[2], body, 1); tri(h[1], h[4], h[3], body, 1); tri(h[2], h[3], h[4], body, 1);
  tri(h[0], h[4], h[1], body, 1); tri(h[0], h[2], h[4], body, 1);
  tri(h[4], bill, h[3], dark, 1); tri(h[4], h[3], bill, dark, 1);
  // wings: two triangles each, darker at the tip
  for (const [t, s] of [[2, 1], [3, -1]]) {
    const r = [s * 0.03, 0.15, 0.06], q = [s * 0.03, 0.15, -0.1], e = [s * 0.3, 0.15, -0.07], f = [s * 0.25, 0.15, 0.03];
    tri(r, f, q, body, t); tri(q, f, e, dark, t);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

/** the leash: a strip 0 .. 1 along Y, 1.4 cm wide, in eight pieces so it can sag */
function leashGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k <= 8; k++) pos.push(-0.007, k / 8, 0, 0.007, k / 8, 0);
  for (let k = 0; k < 8; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

function quadGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  g.instanceCount = 0;
  return g;
}

export class StreetLife {
  readonly group = new THREE.Group();
  /** the simulation is running */
  ready = false;
  /** why it is not, when it should be ('' while it is, or is starting) */
  note = '';
  private worker: Worker | null = null;
  private readonly u: LifeUniforms = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uLife: { value: null }, uAlpha: { value: 0 }, uLifeTime: { value: 0 } };
  private tex: THREE.DataTexture | null = null;
  private readonly groups: Group[] = [];
  private vehShadow: Group | null = null;
  private vehCast: Group | null = null;
  private pedShadow: Group | null = null;
  /** the far tier of traffic: dots on the major roads beyond the simulated radius (flow.ts) */
  private flow: FlowLayer | null = null;
  private readonly horn = new Horn();
  // pacing: game time since the last step was asked for; the last two snapshots' arrival and simulation times
  private acc = 0;
  private pending = false;
  private arrived = 0;
  private interval = STEP * 1000;
  private simT = 0;
  private simSpan = STEP;
  private spare: ArrayBuffer | null = null;
  private current: ArrayBuffer | null = null;
  private readonly cam = new Float32Array(11);
  private readonly msg: SimStep = { type: 'step', dt: 0, sigT: 0, cam: this.cam, spare: null };
  private readonly xfer: ArrayBuffer[] = [];
  private readonly none: ArrayBuffer[] = [];
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  /** `stepMs`: the worker's time a step (the simulation and the copy out); `snapMs`: the main thread's a snapshot
   *  (the texture hand-over and the header); `frameMs`: the main thread's a frame in update() (moving averages) */
  private counts = { vehicles: 0, people: 0, birds: 0, drawn: 0, stepMs: 0, snapMs: 0, frameMs: 0, loadMs: 0, downloadMB: 0, horns: 0 };
  private readonly rows: number;
  private readonly dogCap: number;
  /** parked cars drawn at most (they are places, not road users: six for every ten that drive) */
  private readonly parkCap: number;
  /** `?lifehide=ped,dog`: groups left undrawn from the start (what a group costs, or which one is at fault) */
  private readonly hidden = new URLSearchParams(location.search).get('lifehide')?.split(',').filter(Boolean) ?? [];

  constructor(private readonly o: LifeOptions) {
    const q = o.q;
    this.dogCap = q.people > 0 ? (q.lifeDetail === 0 ? 8 : 24) : 0;
    this.parkCap = Math.round(q.traffic * 0.6);
    this.rows = snapshotRows(q.traffic + this.parkCap, q.people, this.dogCap, q.birds);
    this.group.name = 'life';
    this.group.matrixAutoUpdate = false;
  }

  /** Fetch the models and the lane graph, build the meshes, start the simulation. Call once the city is flyable. */
  async start(): Promise<void> {
    const { q, shared, renderer } = this.o;
    const t0 = performance.now();
    const root = `${this.o.dataRoot}npc/`;
    // (the people built here, then Kobina's Sketchfab ones, Quality.peopleOwn: a draw each per level in view)
    const variants = [2, 4, 6, 8][Math.min(3, q.lifeDetail)], own = q.peopleOwn;
    let veh: VehicleModels | null = null, ppl: PeopleModels | null = null;
    try {
      [veh, ppl] = await Promise.all([q.traffic > 0 ? loadVehicles(root, q.lifeDetail, q.lifeArt) : null, q.people > 0 ? loadPeople(root, variants, own, q.lifeDetail, q.lifeArt, q.lifeClose > 0, q.faceShapes, q.hairShells > 0) : null]);
    } catch (e) {
      this.note = `no street life: its models are missing (${e instanceof Error ? e.message : String(e)})`;
      return;
    }
    // ---- the snapshot texture
    const tex = new THREE.DataTexture(new Float32Array(TEX_W * this.rows * 4), TEX_W, this.rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.tex = tex;
    this.u.uLife.value = tex;
    let bytes = TEX_W * this.rows * 16;
    const add = (name: string, geom: THREE.InstancedBufferGeometry, material: THREE.Material, batch: number, texels: number): Group => {
      const start = new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9);
      start.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('aStart', start);
      const mesh = new THREE.Mesh(geom, material);
      mesh.name = `life_${name}`;
      mesh.frustumCulled = false;                // its instances are all round the camera; the simulation leaves out what cannot be seen
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.layers.set(this.o.layer);
      this.group.add(mesh);
      const g = { mesh, geom, start, batch, texels, off: this.hidden.some((h) => name.startsWith(h)), span: 1, mul: 1 };
      this.groups.push(g);
      return g;
    };
    if (veh) {
      const half8 = (a: Float32Array) => { const out = new Float32Array(8); out.set(a.subarray(0, 8)); return out; };
      const half = half8(veh.half), halfW = half8(veh.halfW), height = half8(veh.height);
      // one material for all the middle groups and one for the near ones, which sample the atlas (lamp lenses, grilles,
      // number plates): three then changes no material state between the draws of a level
      // (wheels turn and steer on the nearest level the preset has: Quality.lifeWheels)
      const nearWheels = q.lifeWheels && veh.near.some((g) => g) ? veh.wheels[0] : null;
      const body = vehicleMaterial(this.u, shared, half, false, false, null, q.lifeWheels && !nearWheels ? veh.wheels[1] : null);
      const bodyNear = veh.atlas || nearWheels ? vehicleMaterial(this.u, shared, half, false, false, veh.atlas, nearWheels) : body;
      for (let m = 0; m < N_MODEL; m++) {
        for (const [level, geom] of [[0, veh.near[m]], [1, veh.mid[m]]] as const) {
          if (geom) add(`veh${level}_${m}`, geom as THREE.InstancedBufferGeometry, level ? body : bodyNear, (level ? B.vehMid : B.vehNear) + m, 3);
        }
      }
      add('vehfar', veh.far as THREE.InstancedBufferGeometry, vehicleMaterial(this.u, shared, half, true), B.vehFar, 3);
      // the shadow every vehicle casts: its far model flattened along the sun's rays, one draw for all of them
      if (q.lifeShadows >= 1) {
        this.vehCast = add('vehcast', alias(veh.far), vehicleMaterial(this.u, shared, half, true, true), -1, 3);
        this.vehCast.mesh.renderOrder = 19;
      }
      this.vehShadow = add('vehshadow', quadGeometry(), shadowMaterial(this.u, shared.uNight, 3, half, halfW, height, q.lifeShadows >= 1 ? 0.2 : 0.5), -1, 3);
      this.vehShadow.mesh.renderOrder = 20;
      bytes += veh.bytes;
      this.counts.downloadMB += veh.download / 1048576;
    }
    if (ppl) {
      // a material per level (the levels skin with four, two and one bone), shared by the variants
      const mats = [0, 1, 2].map((level) => peopleMaterial(this.u, shared, ppl.anim, level, false, ppl.look));
      // (the close level, the fourth, skins as the near one does)
      ppl.lods.forEach((levels, v) => levels.forEach((geom, level) => {
        if (geom) add(`ped${level}_${v}`, geom as THREE.InstancedBufferGeometry, mats[level === 3 ? 0 : level], B.ped + v * PED_LEVELS + level, TEXELS.ped);
      }));
      // the Sketchfab people's hair's layers (src/npc/hairShell.ts; Quality.hairShells): a draw a variant at the close
      // level, an instance a layer of a person (all of them within 1.5 m, fewer further out)
      const layers = Math.max(0, Math.round(q.hairShells));
      if (layers > 0) {
        const hairClose = peopleMaterial(this.u, shared, ppl.anim, 0, false, ppl.look, layers, [1.5, 0.25]);
        ppl.shells.forEach((levels, v) => levels.forEach((geom, level) => {
          if (!geom) return;
          const g = add(`hair${level}_${v}`, geom, hairClose, B.ped + v * PED_LEVELS + level, TEXELS.ped);
          g.mul = layers;
        }));
      }
      // the dog's two levels; on presets with no near level both groups draw the lower one
      const dogMat = dogMaterial(this.u, shared, ppl.dogParts, ppl.dogPivots);
      for (const level of [0, 1]) {
        const geom = (level === 1 ? ppl.dog[1] : q.lifeDetail >= 2 ? ppl.dog[0] : ppl.dog[1].clone()) as THREE.InstancedBufferGeometry;
        add(`dog${level}`, geom, dogMat, B.dog + level, TEXELS.ped);
      }
      add('leash', leashGeometry(), leashMaterial(this.u, shared), B.leash, 4);
      const z8 = new Float32Array(8);
      // people's and dogs' cast shadows: a draw per variant over its three levels, with the far model and one bone
      if (q.lifeShadows >= 2) {
        const cm = peopleMaterial(this.u, shared, ppl.anim, 2, true, ppl.look);
        ppl.lods.forEach((levels, v) => {
          const g = add(`pedcast_${v}`, alias(levels[2]!), cm, B.ped + v * PED_LEVELS, TEXELS.ped);
          g.span = PED_LEVELS;
          g.mesh.renderOrder = 19;
        });
        const dg = add('dogcast', alias(ppl.dog[1]), dogMaterial(this.u, shared, ppl.dogParts, ppl.dogPivots, true), B.dog, TEXELS.ped);
        dg.span = 2;
        dg.mesh.renderOrder = 19;
      }
      this.pedShadow = add('pedshadow', quadGeometry(), shadowMaterial(this.u, shared.uNight, TEXELS.ped, z8, z8, z8, q.lifeShadows >= 2 ? 0.2 : 0.5), -1, TEXELS.ped);
      this.pedShadow.mesh.renderOrder = 20;
      bytes += ppl.bytes;
      this.counts.downloadMB += ppl.download / 1048576;
    }
    if (q.birds > 0) add('birds', birdGeometry(), birdMaterial(this.u, shared), B.bird, 3);
    // the far traffic: one mesh, placed from its own origin (the group's moves with every snapshot)
    if (flowCap(q) > 0 && !this.hidden.includes('flow')) {
      this.flow = new FlowLayer({ q, shared, scene: this.o.scene, layer: this.o.layer, time: this.u.uLifeTime, sun: this.o.sun() });
      this.group.add(this.flow.mesh);
      bytes += this.flow.bytes;
    }
    memory.add('life', bytes);
    this.gpuBytes = bytes;
    this.o.scene.add(this.group);
    // every program now, not on the frame the first car comes into view
    for (const g of this.groups) g.mesh.visible = true;
    // (for the buffer the scene is drawn into: with the post chain that is another program variant than the screen's,
    // and each material would otherwise compile a second time on the frame its first instance appears)
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.o.sceneTarget());
    const compiled = renderer.compileAsync(this.group, this.o.camera, this.o.scene).catch(() => {});
    renderer.setRenderTarget(target);
    await compiled;
    for (const g of this.groups) g.mesh.visible = false;

    // ---- the simulation
    const worker = new Worker(new URL('../workers/sim.worker.ts', import.meta.url), { type: 'module', name: 'sim' });
    this.worker = worker;
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as SimResponse;
      if (m.type === 'snap') this.onSnap(m.buf, m.ms);
      else if (m.type === 'flow') {
        // a new layout of the far traffic (every several seconds); the buffer it replaces goes back for the next
        const back = this.flow?.take(m);
        if (back) worker.postMessage({ type: 'flowSpare', buf: back } satisfies SimRequest, [back]);
      } else if (m.type === 'sigProbe') simSignals.answer(m.id, m.out);
      else if (m.type === 'ready') {
        this.ready = true;
        simSignals.attach(worker);
        this.counts.loadMs = Math.round(performance.now() - t0);
        this.counts.downloadMB += m.bytes / 1048576;
      } else {
        this.note = `no street life: ${m.message}`;
        console.error('sim worker', m.message);
      }
    };
    worker.onerror = (e) => { this.note = `no street life: ${e.message}`; };
    const cfg = new Float32Array([q.traffic, q.trafficRadius, q.people, q.peopleRadius, q.birds, q.lifeDetail, TEX_W, this.rows, ppl?.lods.length ?? variants, this.dogCap,
      q.roadMaxAgl, q.peopleRadius * 1.3, this.parkCap, this.flow ? q.flowRadius : 0, this.flow ? this.flow.cap : 0, q.lifeClose]);
    const init: SimInit = { type: 'init', dataRoot: this.o.dataRoot, terrain: this.o.terrain, cfg,
      models: veh?.sizes ?? new Float32Array(N_MODEL * 3).fill(2), clips: ppl?.clips ?? new Float32Array(N_CLIP * 3), variants: ppl?.variants ?? new Float32Array(MAX_VARIANT * VTAB),
      seed: (Math.random() * 0xffffffff) >>> 0 };
    worker.postMessage(init);
    // (how common each hairstyle is, as the editor's hair library has it: now and whenever it changes)
    hairWeightsTo((w) => worker.postMessage({ type: 'hairWeights', w } satisfies SimRequest));
    // (and the clothing library's colours and outfits)
    clothingTo({
      names: ppl?.names ?? [],
      palette: (k, colours) => worker.postMessage({ type: 'palette', k, colours } satisfies SimRequest),
      outfits: (w, print, beach) => worker.postMessage({ type: 'outfits', w, print, beach } satisfies SimRequest),
    });
  }

  private onSnap(buf: ArrayBuffer, ms: number): void {
    const t0 = performance.now();
    const f = new Float32Array(buf);
    const tex = this.tex!;
    // the snapshot before this one goes back to the worker with the next step
    this.spare = this.current;
    this.current = buf;
    (tex.image as { data: Float32Array }).data = f;
    tex.needsUpdate = true;
    const now = performance.now();
    this.interval = Math.min(150, Math.max(30, this.interval * 0.8 + (now - this.arrived) * 0.2));
    this.arrived = now;
    this.simSpan = Math.min(0.2, Math.max(STEP, f[H.time] - this.simT));
    this.simT = f[H.time];
    this.pending = false;
    this.group.position.set(f[H.ox], 0, -f[H.oy]);
    this.group.updateMatrix();
    let drawn = 0;
    for (const g of this.groups) {
      if (g.batch < 0) continue;
      const start = f[H.batch + g.batch * 2];
      let count = f[H.batch + g.batch * 2 + 1];
      for (let k = 1; k < g.span; k++) count += f[H.batch + (g.batch + k) * 2 + 1];
      if (count > 0 && g.start.array[0] !== start) { g.start.array[0] = start; g.start.needsUpdate = true; }
      g.geom.instanceCount = count * g.mul;
      g.mesh.visible = count > 0 && !g.off;
      if (g.span === 1 && g.mul === 1) drawn += count;
    }
    this.run(this.vehShadow, f, H.vehRun);
    this.run(this.vehCast, f, H.vehRun);
    this.run(this.pedShadow, f, H.pedRun);
    const c = this.counts;
    c.vehicles = f[H.vehicles]; c.people = f[H.people]; c.birds = f[H.birds]; c.drawn = drawn;
    c.stepMs += (ms - c.stepMs) * 0.1;
    // horns, heard from where the camera is
    const n = f[H.events], p = this.o.camera.position;
    for (let k = 0; k < n; k++) {
      const e = H.event + k * 4;
      const dx = f[e] - p.x, dy = f[e + 2] - p.y, dz = -f[e + 1] - p.z;
      const d = Math.hypot(dx, dy, dz);
      this.right.setFromMatrixColumn(this.o.camera.matrixWorld, 0);
      this.horn.play(f[e + 3], d, d > 1 ? (dx * this.right.x + dz * this.right.z) / d : 0);
      c.horns++;
    }
    c.snapMs += (performance.now() - t0 - c.snapMs) * 0.1;
  }
  /** the shadows draw a whole run of records (every vehicle; every person and dog) */
  private run(g: Group | null, f: Float32Array, at: number): void {
    if (!g) return;
    if (f[at + 1] > 0 && g.start.array[0] !== f[at]) { g.start.array[0] = f[at]; g.start.needsUpdate = true; }
    g.geom.instanceCount = f[at + 1];
    g.mesh.visible = f[at + 1] > 0 && !g.off;
  }

  /** Off: nothing drawn and no step asked of the worker, which is what the frame costs without street life (the
   *  same-build A/B the profiler interleaves, tools/npc/lifeprof.mjs). On again: the simulation carries on where it stood. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    this.group.visible = on;
  }
  private enabled = true;
  private gpuBytes = 0;

  /** profiling and look-dev: leave the groups whose names start with `prefix` (veh0, vehfar, ped1, dog, birds, vehshadow, ...) undrawn */
  hide(prefix: string, off = true): void {
    for (const g of this.groups) if (g.mesh.name.startsWith(`life_${prefix}`)) { g.off = off; if (off) g.mesh.visible = false; }
  }

  /**
   * Once a frame. `dt`: game seconds; `sigT`: the signals' clock; `vel`: the camera's velocity (three's axes).
   * Rate: two uniforms a frame; a step message to the worker every 50 ms of game time.
   */
  update(dt: number, sigT: number, agl: number, vel: THREE.Vector3, night: boolean): void {
    if (!this.ready || !this.worker || !this.enabled) return;
    const now = performance.now();
    const a = Math.min(1.2, (now - this.arrived) / this.interval);
    this.u.uAlpha.value = Math.min(1, a);
    this.u.uLifeTime.value = this.simT - this.simSpan * (1 - a);
    this.flow?.frame(dt, this.o.camera.position.x, this.o.camera.position.z, vel.x, vel.z, agl);
    this.acc += dt;
    if (this.pending || this.acc < STEP) { this.counts.frameMs += (performance.now() - now - this.counts.frameMs) * 0.02; return; }
    const cam = this.o.camera, p = cam.position, c = this.cam;
    cam.getWorldDirection(this.fwd);
    c[0] = p.x; c[1] = -p.z; c[2] = p.y;
    c[3] = vel.x; c[4] = -vel.z;
    c[5] = this.fwd.x; c[6] = -this.fwd.z; c[7] = this.fwd.y;
    // the cone that holds the view: the half angle to a corner of the frame
    c[8] = Math.cos(Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect)));
    c[9] = agl; c[10] = night ? 1 : 0;
    this.u.uSun.value.copy(this.o.sun()).normalize();
    const m = this.msg;
    m.dt = Math.min(this.acc, 0.15);
    m.sigT = sigT;
    m.spare = this.spare;
    this.acc = 0;
    this.pending = true;
    if (this.spare) {
      this.xfer[0] = this.spare;
      this.spare = null;
      this.worker.postMessage(m, this.xfer);
    } else this.worker.postMessage(m, this.none);
    this.counts.frameMs += (performance.now() - now - this.counts.frameMs) * 0.02;
  }

  stats(): Record<string, number | string> {
    const c = this.counts;
    let draws = 0;
    for (const g of this.groups) if (g.mesh.visible) draws++;
    return { ...c, stepMs: +c.stepMs.toFixed(3), snapMs: +c.snapMs.toFixed(3), frameMs: +c.frameMs.toFixed(4), downloadMB: +c.downloadMB.toFixed(2), draws,
      gpuMB: +(this.gpuBytes / 1048576).toFixed(2), note: this.note,
      ...(this.flow ? ((f) => ({ flow: f.records, flowLayouts: f.layouts, flowMs: +f.ms.toFixed(2), flowRustMs: +f.rustMs.toFixed(2), flowFill: +f.fill.toFixed(2) }))(this.flow.counts) : {}) };
  }
}
