// The rivers of Kobina's fountain project in the game: its river scene (vendor/river/scene.ts, as it is) built in its
// worker from the editor's rivers (src/data/rivers.ts), on the game's ground. What the game gives it:
//   - the ground round the rivers: heights sampled from the terrain on a grid (ground.ts HostGround), on the main
//     thread once a build and kept while the rivers' extent and the terrain's sculpting stay as they were;
//   - the frame and its depth, the sky's probe, the light: the water features' (index.ts Fountains), shared;
//   - its falls: weirs of the same fountain system as the water features.
// What it gives the game: its ground's tiles (in the game's scene, lit and shadowed as the city is), each drawn only
// where it is the river's own (carved, wet, or beside it: the build's `cut`); and that ground's heights there, which
// the terrain's nodes over it read to drop the pixels standing above the carved channel (terrain.ts setRiverCut). The
// water is drawn by the water features' pass, after the pools.
import * as THREE from 'three';
import { RiverScene } from './vendor/river/scene';
import { BUILD_QUALITY, isSolo } from './vendor/river/build';
import type { HostGround } from './vendor/river/ground';
import type { River, RiverWorld } from './vendor/river/model';
import type { FountainSpec } from './vendor/fountain/spec';
import type { FountainSystem } from './vendor/fountain/system';
import type { Quality as FountainQuality } from './vendor/quality';
import { worldExtent, type GameRiverSettings } from '../../data/rivers';
import { EffectPass, type EffectComposer } from 'postprocessing';
import { PlumePass, Plumes, type PlumeSpec } from './plume';
import { RiverLifeDraw } from './riverLifeDraw';
import type { LiveBuild, TrashQuality } from './riverWorker';
import type { LifeQuality } from './riverLife';
import { drainRivers } from '../../data/drainRivers';
import type { DrainLine } from '../../data/worldEdits';

// the game's worker for the rivers' builds (riverWorker.ts: the fountain's build and what lives in the rivers)
RiverScene.makeWorker = () => new Worker(new URL('./riverWorker.ts', import.meta.url), { type: 'module' });

/** the ground's grid round the rivers: at most this many cells (the build's own grid is coarsened to keep within it) */
const MAX_CELLS = 1_200_000;
/** the spacing of the heights sampled from the terrain (m): the terrain's own mesh is 7.8 m */
const SAMPLE = 1;

export interface RiverDeps {
  q: FountainQuality;
  preset: string;
  system: FountainSystem;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** the lighting chain: the plumes' pass goes in just before its grade (after the sea's) */
  composer: EffectComposer;
  /** what lives in the rivers: its range, its caps (Quality.riverLife, riverLifeCap, riverFish; range 0 none) */
  life: LifeQuality;
  /** a dirty river's trash: how much of what its settings ask for (Quality.riverTrash; 0 none) */
  trash: TrashQuality;
  /** the storm drains' water drawn as the rivers' (src/data/drainRivers.ts): how far (m; Quality.stormDrains, the
   *  drains' own range; 0 none: Quality.stormRiver off, the drains keep their own water), and how far their trash is
   *  made and drawn (m; Quality.stormTrash: a reach at a time, as the camera comes near it) */
  drains: { far: number; trash: number; steps: number; hz: number };
  shared: { uRefr: THREE.IUniform; uPrev: THREE.IUniform; uPrevVP: THREE.IUniform; uRes: THREE.IUniform; uEnv: THREE.IUniform; uNoise: THREE.IUniform; uShadowMat: THREE.IUniform; uShadow: THREE.IUniform };
  /** the terrain's height at map (x, y) */
  heightAt(x: number, y: number): number;
  /** the sea's height where there is sea, else null (none given: the ground under 0.8 m is by the sea, at 0) */
  seaAt?(x: number, y: number): number | null;
  /** the falls' weirs, given to the fountain system with the water features */
  setFalls(specs: FountainSpec[]): void;
  /** the carved ground's heights where it is the river's own (none: no rivers), for the terrain's cut */
  setCut(c: { h: Float32Array; x0: number; z0: number; step: number; nx: number; nz: number } | null): void;
}

export class Rivers {
  readonly scene: RiverScene;
  private ground: (HostGround & { minStep: number }) | null = null;
  private groundKey = '';
  private version = 0;
  /** rivers to show (none: nothing is built or drawn) */
  private any = false;
  /** where rivers run out over the sea (plume.ts), and their pass */
  readonly plumes: Plumes;
  private readonly plumePass: PlumePass;
  /** what lives in them (none on a preset without it) */
  readonly life: RiverLifeDraw | null;
  /** the rivers' water hidden (their ids: showSurface off) and falls hidden (showFalls off) */
  private noSurface = new Set<string>();
  private noFalls = new Set<string>();
  /** the rivers as set (their mouths at the sea done), and the storm drains' water (surface-only rivers) */
  private natural: RiverWorld = { rivers: [], rocks: [] };
  private drains: River[] = [];
  /** the drains' water's pieces of mesh (shown within drains.far of the camera), and a build owed (the next frame's) */
  private drainChunks: THREE.Mesh[] = [];
  private owed = false;
  /** where the camera was when the drains' pieces were last shown or hidden (looked over again 5 m on) */
  private readonly drainAt = new THREE.Vector3(Infinity, 0, 0);
  /** some drain's water within reach of the camera (drawn in the scene's pass, lit by the sky's cube) */
  drainsNear = false;

  constructor(private readonly d: RiverDeps) {
    const u = d.system.u;
    this.scene = new RiverScene(d.q, d.preset, d.system, {
      uRefr: d.shared.uRefr, uPrev: d.shared.uPrev, uPrevVP: d.shared.uPrevVP, uRes: d.shared.uRes, uEnv: d.shared.uEnv, uNoise: d.shared.uNoise,
      uTime: u.uTime, uSunDir: u.uSunDir, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uNight: u.uNight,
      uShadow: d.shared.uShadow, uShadowMat: d.shared.uShadowMat, uShadowTexel: { value: new THREE.Vector2(1 / 2048, 1 / 2048) },
    }, { uTime: u.uTime, uSunDir: u.uSunDir, uNoise: d.shared.uNoise }, (specs) => {
      // (the falls of a river whose falls are hidden are left out: the build's falls are in the specs' order)
      const falls = this.scene?.last?.falls ?? [];
      d.setFalls(specs.filter((_, i) => !this.noFalls.has(falls[i]?.river ?? '')));
    }, d.renderer.getContext() as WebGL2RenderingContext);
    this.life = d.life.range > 0 ? new RiverLifeDraw(d.scene, d.renderer, d.camera, d.life.range, d.life.pictures) : null;
    this.scene.extraMessage = () => ({ ...(this.life ? { life: d.life } : {}), trash: d.trash });
    this.scene.groundFor = (w) => this.groundOf(w);
    for (const m of this.scene.groundMaterials) ownGroundOnly(m);
    this.scene.onBuilt = (b) => {
      // (each river's water shown or not; what lives in them)
      for (const g of [this.scene.waterGroup, this.scene.soloGroup]) for (const o of g.children) o.visible = !this.noSurface.has(String(o.userData.river ?? ''));
      // (the drains' water is drawn in the scene's own pass, its program made before it shows)
      this.drainChunks = this.scene.soloGroup.children as THREE.Mesh[];
      this.drainAt.set(Infinity, 0, 0); this.drainsNear = false;
      this.scene.warmSolo(d.renderer, d.camera, d.scene);
      void this.life?.set((b as LiveBuild).life);
      // (a dirty river's trash: drawn and stepped by the preset's, its programs made before it is first shown and moved)
      this.scene.trashLod.value = d.trash.lod;
      this.scene.trashJump = d.trash.jump;
      this.scene.warmTrash(d.renderer, d.camera, d.scene);
      const g = b.grid;
      // (the drains' water carves nothing: no cut with no river of the ground's own)
      d.setCut(this.natural.rivers.length > 0 && g.cutH ? { h: g.cutH, x0: g.x0, z0: g.z0, step: g.step, nx: g.nx, nz: g.nz } : null);
    };
    this.scene.soloFar = Math.min(d.drains.far, d.drains.trash);
    this.scene.soloSteps = d.drains.steps;
    this.scene.soloHz = d.drains.hz;
    // (the drains' trash comes a reach at a time as the camera nears it: its programs made when the first comes)
    this.scene.onTrash = () => this.scene.warmTrash(d.renderer, d.camera, d.scene);
    d.scene.add(this.scene.group);
    this.plumes = new Plumes({ uNoise: d.shared.uNoise, uTime: u.uTime, uSunDir: u.uSunDir, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uRes: d.shared.uRes });
    this.plumePass = new PlumePass(this.plumes, d.camera);
    // (after the sea's composite, which goes in after the ambient occlusion whenever it comes: before the grade)
    const at = d.composer.passes.findIndex((p) => p instanceof EffectPass);
    d.composer.addPass(this.plumePass, at < 0 ? undefined : at);
  }

  /** the rivers to show (replaces those before): built in the worker (with the drains' water), shown when it is done */
  set(world: RiverWorld): void {
    // where a river meets the sea: its mouth held at the sea's level (unless a node there pins its own), and its water
    // run out over the sea as a plume
    const plumes: PlumeSpec[] = [];
    this.noSurface = new Set(world.rivers.filter((r) => (r.settings as GameRiverSettings).showSurface === false).map((r) => r.id));
    this.noFalls = new Set(world.rivers.filter((r) => (r.settings as GameRiverSettings).showFalls === false).map((r) => r.id));
    world = { ...world, rivers: world.rivers.map((r) => {
      const st = r.settings as GameRiverSettings, n = r.nodes, last = n[n.length - 1], prev = n[n.length - 2];
      const sea = this.d.seaAt ? this.d.seaAt(last.x, -last.z) : this.d.heightAt(last.x, -last.z) < 0.8 ? 0 : null, joins = st.sea === 'on' || (st.sea !== 'off' && sea !== null), mouth = (sea ?? 0) + 0.02;
      if (!joins || !prev) return r;
      if (st.showPlume === false) return last.y === undefined ? { ...r, nodes: [...n.slice(0, -1), { ...last, y: mouth }] } : r;
      let dx = last.x - prev.x, dz = last.z - prev.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      plumes.push({ x: last.x, z: last.z, dx, dz, width: last.wl + last.wr, reach: st.seaReach, spread: st.seaSpread, mix: st.seaMix, amount: st.seaTint, tint: st.tint });
      return last.y === undefined ? { ...r, nodes: [...n.slice(0, -1), { ...last, y: mouth }] } : r;
    }) };
    this.plumes.set(plumes);
    this.natural = world;
    this.owed = true;
  }

  /** the storm drains as they now are: their water built as surface-only rivers (src/data/drainRivers.ts), with the
   *  rivers, at the next frame (none where Quality.stormRiver is off). Main thread: the drains' sections, once an edit */
  setDrains(lines: readonly DrainLine[]): void {
    if (!(this.d.drains.far > 0)) return;
    this.drains = drainRivers(lines, { heightAt: this.d.heightAt });
    this.owed = true;
  }

  /** the rivers and the drains' water built, as one world (once a frame at most: a river and the drains set together
   *  are one build) */
  private flush(): void {
    this.owed = false;
    this.any = this.natural.rivers.length + this.drains.length > 0;
    this.scene.build(this.drains.length ? { ...this.natural, rivers: [...this.natural.rivers, ...this.drains] } : this.natural);
    if (!this.natural.rivers.length) this.d.setCut(null);
  }

  /** the terrain changed under the rivers (sculpting): sampled again at the next build */
  groundChanged(): void { this.groundKey = ''; }

  /** the game's ground round a world's rivers (ground.ts HostGround), sampled again only when their extent grows past
   *  the one before (by 32 m steps) or the terrain changed */
  private groundOf(w: RiverWorld): HostGround {
    // (the rivers' own: the drains' water has none)
    const ext = worldExtent({ ...w, rivers: w.rivers.filter((r) => !isSolo(r.settings)) }) ?? [0, 0, 1, 1];
    const snap = (v: number, up: boolean) => (up ? Math.ceil(v / 32) : Math.floor(v / 32)) * 32;
    const core = { x0: snap(ext[0], false), z0: snap(ext[1], false), x1: snap(ext[2], true), z1: snap(ext[3], true) };
    const bq = BUILD_QUALITY[this.d.preset] ?? BUILD_QUALITY.high;
    const area = (core.x1 - core.x0) * (core.z1 - core.z0);
    const minStep = Math.max(bq.step, Math.sqrt(area / MAX_CELLS));
    const margin = Math.max(bq.coarse, minStep) * 2;
    const key = `${core.x0},${core.z0},${core.x1},${core.z1}`;
    if (this.ground && key === this.groundKey) return this.ground;
    const x0 = core.x0 - margin - 2, z0 = core.z0 - margin - 2;
    const nx = Math.ceil((core.x1 - core.x0 + 2 * margin + 4) / SAMPLE) + 1, nz = Math.ceil((core.z1 - core.z0 + 2 * margin + 4) / SAMPLE) + 1;
    const h = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = this.d.heightAt(x0 + i * SAMPLE, -(z0 + j * SAMPLE));
    this.groundKey = key;
    // (the banks' dry ground in the city's tones: its dark olive grass and its laterite earth, as the terrain beside them)
    return (this.ground = { x0, z0, step: SAMPLE, nx, nz, h, core, margin, version: ++this.version, minStep, grass: [0.13, 0.17, 0.07], earth: [0.3, 0.2, 0.12] });
  }

  /** a frame: the caustics' web, the plunge pools; whether any river is in view after it (waterSeen) */
  update(dt: number, time: number, camera: THREE.PerspectiveCamera): boolean {
    if (this.owed) this.flush();
    if (!this.any) return false;
    // (the drains' water no further than the drains themselves are drawn)
    // (looked over when the camera has gone 5 m: a few dozen spheres)
    const far = this.d.drains.far, p = camera.position;
    if (this.drainChunks.length && p.distanceToSquared(this.drainAt) > 25) {
      this.drainAt.copy(p);
      let on = false;
      for (const m of this.drainChunks) { const b = m.geometry.boundingSphere!; m.visible = b.center.distanceTo(p) - b.radius < far; on ||= m.visible; }
      this.drainsNear = on;
    }
    this.life?.update(time, false);
    this.plumes.update(camera);
    this.scene.simulate(this.d.renderer, dt, time, camera);
    return this.scene.waterSeen;
  }

  dispose(): void {
    this.d.composer.removePass(this.plumePass);
    this.plumes.dispose();
    this.life?.dispose();
    this.scene.dispose();
    this.scene.group.removeFromParent();
    this.d.setCut(null);
  }
}

/** a river ground's tiles drawn only where they are the river's own (the build's `cut`): the rest is the terrain's;
 *  a little behind it where both are drawn (the two are the same height there), so the terrain wins those pixels */
function ownGroundOnly(m: THREE.Material): void {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCut; attribute vec2 aShore; varying float vCut; varying vec2 vShore;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCut = aCut; vShore = aShore;');
    // (its shore, a vertex: the wet line's height over the water (0.6 m at 1) and the lapping (x 4 at 1); src/data/rivers.ts)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCut; varying vec2 vShore;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vCut < 0.5) discard;')
      .replace('waterLevel = vWater.x - lapDepth(vTriPos.xz, uTime);', 'waterLevel = vWater.x - lapDepth(vTriPos.xz, uTime) * vShore.y * 4.0;')
      .replace('wetBand = smoothstep(waterLevel + 0.13 + 0.05', 'wetBand = smoothstep(waterLevel + vShore.x * 0.6 + 0.05');
  };
  m.customProgramCacheKey = () => `${key()}-accra-own2`;
  m.polygonOffset = true;
  m.polygonOffsetFactor = 1;
  m.polygonOffsetUnits = 2;
}
