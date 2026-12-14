// The programs a person's next level draws with, made before its switch is shown (spawn.ts refitAt).
//
// three makes a material's program the first time a mesh with it is drawn, and on that first use waits on the GPU
// process for the link to finish (the link's log, then its uniforms). A switch to a level draws with programs its
// person has not used yet: the level's look posed on the CPU (the switch's first pose comes from the workers, while at
// the far level everyone was skinned on the GPU), and every mesh's shadow (the far level casts none). Measured 13 Dec
// 2026 (M3 Pro, the playground's 19): the first switch to the middle level after the page loaded made 16 programs that
// way, 20 to 48 ms a wait, frames of 74 to 109 ms (107 to 148 with the shared far body). three's compileAsync makes a
// main pass's programs without waiting (KHR_parallel_shader_compile) but never the shadow pass's.
//
// So both are asked for here ahead, on stand-ins of the person's meshes: a mesh drawn by nothing that shares each real
// one's geometry (three's key reads its layout: normals, tangents, the colours' width, morphs) and material, skinned or
// not as the variant draws it; for the shadow, the depth material three's shadow pass draws it with (WebGLShadowMap
// getDepthMaterial, three 0.186: the mesh's own customDepthMaterial, else a depth material set as that pass sets its
// own, with the fields it copies from the mesh's material), compiled under a render target as that pass draws into
// one (the key's colour space). A program is shared by its key, so each is made once a session and found ready by
// everyone after; a material done in a variant is not asked again (`done`).
//
// Cost (perf-gate): on the page, three's key for each stand-in material new to its variant (a person's first switch
// to a level; none after), measured in the person's `ms.warm`; on the GPU process, each program new to the session
// compiled in parallel; nothing a frame, no memory but the stand-ins while a warm runs and a few depth materials.
//
// Kept for the session (`keep`): three lets a program go when the last material drawn by it is disposed, and a person's
// garments are new materials at each fit, the old ones disposed. With a few people of each look, a program went with
// the last of them and the next switch made it again in its frame: 13 Dec 2026 (the playground's 19 at the middle
// level, the near levels on the GPU's skinning), the same garment programs made and let go again every few seconds,
// frames of 21 to 38 ms where they were. So each program the warm-up makes or a switch compiles is held once more,
// never let go, up to KEEP_MOST (a session's ways of drawing a person are few: the looks' keys by the skinnings);
// past that, as three keeps them.
import * as THREE from 'three';
import { setSkin8, skin8Depth, skinMesh, type GpuPalette } from './gpuSkin';

/** the renderer the people are drawn by, their scene and camera, and the target their main pass is drawn into (null:
 *  the canvas) */
export interface WarmDrawer {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  into?: THREE.WebGLRenderTarget | null;
}

/** a mesh as a level draws it: its geometry, its material(s), the depth material it casts with (its own, if any), and
 *  whether it is skinned (its own skeleton, the shoes') whatever the variant */
export interface WarmMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  customDepth?: THREE.Material;
  ownSkin?: boolean;
}

/** one way the level draws: on the GPU's skinning (`palette`: `skinned` are skinned by it) or not, its shadow or not;
 *  `skin8` the full palette's slots when it skins on the full rig (its materials compiled under ADAM_SKIN8, set on them
 *  for the compile alone: gpuSkin.ts setSkin8) */
export interface WarmVariant {
  meshes: WarmMesh[];
  palette: GpuPalette | null;
  depth: boolean;
  skin8?: number;
}

/** what a warm waited on (14 Dec 2026, timing a switch): its time behind the warms asked before it (ms) and how many
 *  were, its compiles, the programs they drew with, the first uses it made, and the frames it took a share of */
export interface WarmInfo { queuedMs: number; ahead: number; steps: number; programs: number; uses: number; pumps: number }

/** WebGLShadowMap's shadowSide (three 0.186) */
const SHADOW_SIDE: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

type Depth = THREE.Material & {
  map: THREE.Texture | null; alphaMap: THREE.Texture | null; displacementMap: THREE.Texture | null;
  displacementScale: number; displacementBias: number; wireframe: boolean; wireframeLinewidth: number;
};
type Source = THREE.Material & Partial<Depth> & { linewidth?: number };

/** a program as three keeps it (WebGLProgram): ready once linked (KHR_parallel_shader_compile; true at once without
 *  it), its first use (its uniforms and attributes read, the link's log checked) a wait on the GPU process */
interface Program { isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown; usedTimes: number }

/** one compile: stand-ins drawn into `into` (null: the canvas). Each a mesh's geometry and one material (or a mesh's
 *  materials, its groups'), skinned by `palette` or not */
interface Step { into: THREE.WebGLRenderTarget | null; list: { geometry: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; palette: GpuPalette | THREE.Skeleton | null; like?: Source; skin8?: number }[] }

/** one a kit */
export class ProgramWarmer {
  /** the ways each material has been made (a key: the pass, skinned or not, the vertex layout, a depth's setting) */
  private readonly done = new WeakMap<THREE.Material, Set<string>>();
  /** the programs held once more than three holds them, so they stay made for the session (`keep`) */
  private readonly kept = new Set<Program>();
  /** the programs whose first use a warm has made (WARM.fast: not made again, nor waited a frame for) */
  private readonly used = new WeakSet<Program>();
  /** how many programs are held for the session */
  get keptPrograms(): number { return this.kept.size; }
  /** the programs `mats` are drawn by (each way three has made them in) held for the session: called once they are
   *  made (a warm's step; a switch's compile, spawn.ts warmGpu) */
  keepOf(r: THREE.WebGLRenderer, mats: Iterable<THREE.Material | null | undefined>): void {
    for (const m of mats) {
      if (!m) continue;
      const progs = (r.properties.get(m) as { programs?: Map<string, Program> }).programs;
      if (progs) for (const q of progs.values()) this.keep(q);
    }
  }
  private keep(q: Program): void {
    if (this.kept.size >= KEEP_MOST || this.kept.has(q)) return;
    q.usedTimes++;
    this.kept.add(q);
  }
  /** depth materials as the shadow pass's own is set (one a setting: few), and textures standing for a map's channel */
  private readonly depths = new Map<string, THREE.MeshDepthMaterial>();
  private readonly stubs = new Map<number, THREE.Texture>();
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly group = new THREE.Group();
  private readonly pool: THREE.Mesh[] = [];
  /** the work waiting, run a little a frame (`pump`) */
  private readonly jobs: { d: WarmDrawer; steps: Step[]; programs: Set<Program>; until: number; done: () => void; ms: number; report: (ms: number, info: WarmInfo) => void; asked: number; info: WarmInfo }[] = [];
  private pumping = false;
  private lastPump = -1e9;
  /** the pump a job's share was last counted in (WarmInfo.pumps) */
  private pumpOf = -1;

  /** the programs `variants` draw with, asked of the GPU over the next frames (no more than BUDGET_MS of the page's
   *  time a frame), each used once it is linked (its first use, a wait on the GPU, in a quiet moment rather than the
   *  switch's busy frame); resolved once all are, or after `mostMs` (the switch is never held longer). `report`: the
   *  page's time the warm took (ms), told when it is over */
  warm(d: WarmDrawer, variants: WarmVariant[], report: (ms: number, info: WarmInfo) => void = () => {}, mostMs = 3000): Promise<void> {
    const steps: Step[] = [];
    // (main pass: a stand-in a material, skinned as its variant draws it: a group's material makes the program it
    // would drawn alone, the groups no part of a program's key. A compile each, so a frame's share stops after one
    // new program: 1 to 2 ms each to make on the page, 8 to 11 ms for a compile of eight meshes' worth)
    for (const v of variants) {
      for (const m of v.meshes) {
        const palette = m.ownSkin ? (v.palette ?? OWN) : v.palette, s8 = palette && v.skin8 && !m.ownSkin ? v.skin8 : 0, key = `main|${palette ? 'skin' : ''}${s8 ? `8.${s8}` : ''}|${layout(m.geometry)}`;
        for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
          if (x.visible && this.take(x, key)) steps.push({ into: d.into ?? null, list: [{ geometry: m.geometry, mat: x, palette, skin8: s8 }] });
        }
      }
    }
    // (shadow pass: a mesh's own depth material is set for one group's material at a time, as the pass sets it before
    // each group's draw, so it is compiled once a setting, a round each; the pass's own depth material stood for by
    // one a setting, all in the first)
    const rounds: Step['list'][] = [], round = new Map<THREE.Material, number>();
    for (const v of variants) {
      if (!v.depth) continue;
      for (const m of v.meshes) {
        for (const src of (Array.isArray(m.material) ? m.material : [m.material]) as Source[]) {
          if (!src.visible) continue;
          // (made once a material, setting, skinning and vertex layout: a depth material stands for many meshes')
          const palette = m.ownSkin ? (v.palette ?? OWN) : v.palette, s8 = palette && v.skin8 && !m.ownSkin ? v.skin8 : 0, sig = this.signature(d.renderer, src), key = `depth|${palette ? 'skin' : ''}${s8 ? `8.${s8}` : ''}|${layout(m.geometry)}|${sig}`;
          // (three's own depth material skins four bones: a mesh on the full skin casts with the shared one of eight,
          // as view.ts gives its garments there)
          const own = m.customDepth ?? (s8 ? skin8Depth(s8) : undefined);
          if (!own) {
            const mat = this.depthLike(sig, src, d.renderer);
            if (this.take(mat, key)) (rounds[0] ??= []).push({ geometry: m.geometry, mat, palette });
            continue;
          }
          if (!this.take(own, key)) continue;
          // (a round each setting of it: shared by meshes, or set for several groups)
          const k = round.get(own) ?? 0;
          round.set(own, k + 1);
          (rounds[k] ??= []).push({ geometry: m.geometry, mat: own, palette, like: src, skin8: s8 });
        }
      }
    }
    if (rounds.length) this.target ??= new THREE.WebGLRenderTarget(1, 1);
    for (const r of rounds) for (const e of r) steps.push({ into: this.target, list: [e] });
    if (!steps.length) { report(0, { queuedMs: 0, ahead: 0, steps: 0, programs: 0, uses: 0, pumps: 0 }); return Promise.resolve(); }
    return new Promise<void>((done) => {
      const info: WarmInfo = { queuedMs: -1, ahead: this.jobs.length, steps: steps.length, programs: 0, uses: 0, pumps: 0 };
      this.jobs.push({ d, steps, programs: new Set(), until: performance.now() + mostMs, done, ms: 0, report, asked: performance.now(), info });
      this.schedule();
    });
  }

  /** a frame's share of the work, at the frame's start (the people's update, before the frame's draws are sent: a
   *  first use waits on all the GPU process was sent before it, so it waits least there, the last frame's done) */
  tick(): void {
    if (!this.jobs.length || performance.now() - this.lastPump < MIN_GAP_MS) return;
    this.pump();
  }
  /** a pump a while after, for a job asked with no frames coming (the people not updated) */
  private schedule(): void {
    if (this.pumping || !this.jobs.length) return;
    this.pumping = true;
    setTimeout(() => { this.pumping = false; if (performance.now() - this.lastPump >= FALLBACK_MS) this.pump(); else this.schedule(); }, FALLBACK_MS);
  }
  /** a frame's share of the work: compiles until BUDGET_MS is spent (one step at least), then a first use of one
   *  program */
  private pump(): void {
    const t0 = performance.now();
    this.lastPump = t0;
    while (this.jobs.length && performance.now() - t0 < BUDGET_MS) {
      const j = this.jobs[0], t = performance.now();
      if (j.info.queuedMs < 0) j.info.queuedMs = t - j.asked;
      if (j.info.pumps === 0 || this.pumpOf !== t0) { j.info.pumps++; this.pumpOf = t0; }
      if (j.steps.length) { this.compile(j.d, j.steps.shift()!, j.programs); j.info.programs = j.programs.size; }
      else if (this.linked(j.programs)) {
        // (each one's first use: three checks the link's log and reads its uniforms and attributes, waits on the GPU
        // process, which answers them after all it was sent before: so only once every program asked for is linked,
        // none of the GPU's compiling ahead of them, and one a frame. 0.1 to 0.2 ms each, the queue quiet, ANGLE Metal,
        // 13 Dec 2026; 5 to 19 ms in a busy frame while the others still linked, measured uncapped, which inflates every
        // wait on the GPU process: capped at 60 Hz no frame of the warm went over 16.7 ms)
        // (WARM.fast: as many as the frame's share holds, not one a frame: a program used before answers at once, and
        // one that waits on the GPU spends the share. 14 Dec 2026: a switch waited a frame for each program its look
        // draws with, used or not, the people's switches one after another: 1.0 s a switch at the median, 3.0 s, the
        // most a warm is waited for, at the 90th percentile, sweeping 40 people in and out)
        do {
          const p = j.programs.values().next().value!;
          p.getUniforms();
          p.getAttributes();
          j.programs.delete(p);
          this.used.add(p);
          j.info.uses++;
        } while (WARM.fast && j.programs.size && performance.now() - t0 < BUDGET_MS);
      }
      j.ms += performance.now() - t;
      if (!j.steps.length && (!j.programs.size || performance.now() > j.until)) {
        this.jobs.shift();
        j.report(j.ms, j.info);
        j.done();
        continue;
      }
      // (programs still linking, or a first use made: the next frame)
      if (!j.steps.length) break;
    }
    this.schedule();
  }

  /** whether every program of `set` reports itself linked (KHR_parallel_shader_compile; always without it) */
  private linked(set: Set<Program>): boolean {
    for (const p of set) if (!p.isReady()) return false;
    return true;
  }

  /** a step's stand-ins compiled (a material done before left out); the programs each material has added to `out` */
  private compile(d: WarmDrawer, step: Step, out: Set<Program>): void {
    const g = this.group, r = d.renderer;
    let n = 0;
    // (the full skin's define set for this compile alone, and put back as it was: gpuSkin.ts setSkin8)
    const defs: [THREE.Material, number][] = [];
    for (const { geometry, mat, palette, like, skin8 } of step.list) {
      // (a mesh's own depth material set as the shadow pass sets it for this group's material, now: it is set for
      // others in other rounds)
      if (like) this.setLike(mat as Depth, like, r, false);
      if (skin8) for (const x of Array.isArray(mat) ? mat : [mat]) { defs.push([x, Number((x as THREE.Material & { defines?: Record<string, unknown> }).defines?.ADAM_SKIN8 ?? 0)]); setSkin8(x, skin8); }
      const p = (this.pool[n++] ??= new THREE.Mesh());
      p.geometry = geometry;
      p.material = mat;
      skinMesh(p, palette);
      g.add(p);
    }
    const was = r.getRenderTarget(), wasFace = r.getActiveCubeFace(), wasLevel = r.getActiveMipmapLevel();
    if (step.into !== was) r.setRenderTarget(step.into);
    try {
      for (const x of r.compile(g, d.camera, d.scene)) {
        const progs = (r.properties.get(x) as { programs?: Map<string, Program> }).programs;
        if (progs) for (const q of progs.values()) { if (!WARM.fast || !this.used.has(q)) out.add(q); this.keep(q); }
      }
    } finally {
      if (step.into !== was) r.setRenderTarget(was, wasFace, wasLevel);
      g.clear();
      for (let i = 0; i < n; i++) { const q = this.pool[i]; skinMesh(q, null); q.geometry = EMPTY; q.material = NONE; }
      for (const [x, s8] of defs) setSkin8(x, s8);
    }
  }

  /** whether `m` is still to be made in `key` (marked as made if so) */
  private take(m: THREE.Material, key: string): boolean {
    let s = this.done.get(m);
    if (!s) this.done.set(m, (s = new Set()));
    if (s.has(key)) return false;
    s.add(key);
    return true;
  }
  /** what of a material the shadow pass copies onto the depth material it draws with and the depth program's key reads */
  private signature(r: THREE.WebGLRenderer, m: Source): string {
    const ch = (t: THREE.Texture | null | undefined) => (t ? String(t.channel) : '-');
    const side = this.sideFor(r, m);
    const clip = r.localClippingEnabled && m.clipShadows && Array.isArray(m.clippingPlanes) ? m.clippingPlanes.length : 0;
    const alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest;
    return `${side}|${ch(m.map)}|${ch(m.alphaMap)}|${alphaTest > 0 ? 1 : 0}|${m.displacementMap && m.displacementScale !== 0 ? ch(m.displacementMap) : '-'}|${clip}|${m.clipIntersection ? 1 : 0}|${m.wireframe ? 1 : 0}`;
  }
  private sideFor(r: THREE.WebGLRenderer, m: THREE.Material): THREE.Side {
    return r.shadowMap.type === THREE.VSMShadowMap ? (m.shadowSide ?? m.side) : (m.shadowSide ?? SHADOW_SIDE[m.side]);
  }
  /** a depth material as the shadow pass's own is set for `src` (one a setting, kept: its textures stand-ins) */
  private depthLike(sig: string, src: Source, r: THREE.WebGLRenderer): THREE.Material {
    let d = this.depths.get(sig);
    if (!d) { d = new THREE.MeshDepthMaterial(); this.depths.set(sig, d); this.setLike(d as unknown as Depth, src, r, true); }
    return d;
  }
  /** `d` set from `src` as WebGLShadowMap getDepthMaterial sets the material it draws with (`stubs`: its textures
   *  stood for by one of the same channel, so nothing of the person's is kept) */
  private setLike(d: Depth, src: Source, r: THREE.WebGLRenderer, stubs: boolean): THREE.Material {
    const tex = (t: THREE.Texture | null | undefined) => (!t ? null : stubs ? this.stub(t.channel) : t);
    d.visible = src.visible;
    d.wireframe = !!src.wireframe;
    d.side = this.sideFor(r, src);
    d.alphaMap = tex(src.alphaMap);
    d.alphaTest = src.alphaToCoverage ? 0.5 : src.alphaTest;
    d.map = tex(src.map);
    d.clipShadows = src.clipShadows;
    d.clippingPlanes = stubs && src.clippingPlanes ? src.clippingPlanes.map(() => new THREE.Plane()) : src.clippingPlanes;
    d.clipIntersection = src.clipIntersection;
    d.displacementMap = tex(src.displacementMap);
    d.displacementScale = src.displacementScale ?? 1;
    d.displacementBias = src.displacementBias ?? 0;
    d.wireframeLinewidth = src.wireframeLinewidth ?? 1;
    (d as Depth & { linewidth?: number }).linewidth = src.linewidth ?? 1;
    return d;
  }
  private stub(channel: number): THREE.Texture {
    let t = this.stubs.get(channel);
    if (!t) { t = new THREE.Texture(); t.channel = channel; this.stubs.set(channel, t); }
    return t;
  }
}

/** `fast`: first uses as many as a frame's share holds, and none made again (14 Dec 2026); off (street-life's
 *  ?warmfast=0, the A/B): one a frame, every program a warm's materials draw with. (Every warm given a share of the
 *  frame together, not the first asked alone, was tried with it the same day and gained nothing: with `fast` no warm
 *  waits behind another, 0 to 1 ahead, so it was taken out) */
export const WARM = { fast: true };
/** the page's time the warm takes a frame at most (ms; one compile at least: a compile also walks the scene for its
 *  lights), the least time between two of its turns (ms: one a frame at 120 Hz), and the time after which it runs
 *  with no frame asking (ms) */
const BUDGET_MS = 2, MIN_GAP_MS = 5, FALLBACK_MS = 100;
/** the most programs held for the session (`keep`): the playground's 60 used 90 at once, 13 Dec 2026 */
const KEEP_MOST = 256;
/** what of a geometry three's program key reads (WebGLPrograms getParameters, three 0.186): its normals, tangents,
 *  colours' width, extra uv sets and morphs */
function layout(g: THREE.BufferGeometry): string {
  const a = g.attributes, m = g.morphAttributes;
  return `${a.normal ? 'n' : ''}${a.tangent ? 't' : ''}${a.color ? 'c' + a.color.itemSize : ''}${a.uv1 ? '1' : ''}${a.uv2 ? '2' : ''}${a.uv3 ? '3' : ''}${m.position ? 'mp' : ''}${m.normal ? 'mn' : ''}${m.color ? 'mc' : ''}`;
}
const EMPTY = new THREE.BufferGeometry();
const NONE = new THREE.MeshBasicMaterial();
/** a skeleton for a mesh skinned by its own (the shoes') in a variant without the GPU's palette: the key reads only
 *  that it is skinned */
const OWN = new THREE.Skeleton([]);
