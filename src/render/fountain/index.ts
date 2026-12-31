// Kobina's fountain project (~/WebstormProjects/fountain, vendored in ./vendor at its seams marked ACCRA) inside the
// game: the water features the editor places (Water Feature tool) and, later, its rivers. The fountain system draws
// four things: stone (basins, bowls, walls: in the game's own scene, lit and shadowed as the city is), its pools'
// water, its moving water (columns, sheets, drops) and its mist. The last three are drawn here, in one pass of the
// lighting chain right after the scene (FountainPass), into the scene's own buffer and against its depth:
//   1. a half-size copy of the frame with its view depth in alpha (what the pools and jets refract, what the mist
//      softens against): one full-screen pass at a quarter of the pixels;
//   2. the pools and the moving water (their own pixels only);
//   3. the mist into its own small target (a half or a quarter of the frame each way), laid over the frame.
// With no water feature in view none of it runs (system.anyVisible): no copy, no pass, nothing drawn.
//
// What it needs from the game: the sky's colours and the sun (set each frame, a few uniforms), a probe of the sky (a
// small cube of the game's sky dome, redrawn only when the sky changes), the frame and its depth (the chain's).
// Performance: Quality.fountains; nothing is made until the first water feature exists.
import * as THREE from 'three';
import { Pass } from 'postprocessing';
import type { EffectComposer } from 'postprocessing';
import { FountainSystem } from './vendor/fountain/system';
import type { FountainSpec } from './vendor/fountain/spec';
import { preset, type PresetName, type Quality as FountainQuality } from './vendor/quality';
import { causticTexture, graniteTexture, mosaicTexture, noiseTexture, rippleNormalTexture, slateTexture } from './vendor/env/textures';
import { FULL_VERT } from './vendor/fountain/glsl';
import { Rivers, type RiverDeps } from './rivers';
import { mainCull } from '../mainCull';

export type { FountainSpec } from './vendor/fountain/spec';

const COPY_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D uColor;
  uniform sampler2D uDepth;
  uniform float uNear;
  uniform float uFar;
  varying vec2 vUv;
  void main() {
    float z = texture(uDepth, vUv).r;
    float viewZ = -perspectiveDepthToViewZ(z, uNear, uFar);
    gl_FragColor = vec4(texture(uColor, vUv).rgb, viewZ);
  }
`;
// (kept only as finite colour: the rivers mirror it into the next frame, so a single bad value would be fed back
// frame after frame and spread over the picture by the passes after it; compared, not isnan, which lies on Metal)
const KEEP_FRAG = /* glsl */ `
  uniform sampler2D uColor;
  varying vec2 vUv;
  void main() {
    vec3 c = texture(uColor, vUv).rgb;
    bool ok = c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r < 60000.0 && c.g < 60000.0 && c.b < 60000.0;
    gl_FragColor = vec4(ok ? c : vec3(0.0), 1.0);
  }
`;
const MIST_FRAG = /* glsl */ `
  uniform sampler2D uMist;
  varying vec2 vUv;
  void main() { gl_FragColor = texture(uMist, vUv); }
`;

export interface FountainLight {
  /** unit vector to the sun, its colour times intensity, the sky's and the ground's light, night 0..1 */
  sunDir: THREE.Vector3;
  sunCol: THREE.Color;
  skyCol: THREE.Color;
  groundCol: THREE.Color;
  night: number;
  /** the wind (m/s, x and z) */
  wind: THREE.Vector2;
}

/** the moving water and pools, drawn into the scene's buffer after the scene, against its depth */
class FountainPass extends Pass {
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadScene = new THREE.Scene();
  private readonly quad: THREE.Mesh;
  private readonly copy: THREE.ShaderMaterial;
  private readonly mistMat: THREE.ShaderMaterial;
  private readonly keepMat: THREE.ShaderMaterial;
  private readonly clear = new THREE.Color();

  constructor(private readonly host: Fountains) {
    super('FountainPass');
    this.needsDepthTexture = true;
    this.needsSwap = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.copy = mat(COPY_FRAG, { uColor: { value: null }, uDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 1000 } });
    this.mistMat = mat(MIST_FRAG, { uMist: { value: null } });
    this.keepMat = mat(KEEP_FRAG, { uColor: { value: null } });
    // (the mist is premultiplied: what is behind it shows by 1 - its alpha)
    this.mistMat.transparent = true;
    this.mistMat.blending = THREE.CustomBlending;
    this.mistMat.blendSrc = THREE.OneFactor;
    this.mistMat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.quad = new THREE.Mesh(tri, this.copy);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  override setDepthTexture(t: THREE.Texture): void { this.copy.uniforms.uDepth.value = t; this.host.depthTexture = t; }

  override setSize(w: number, h: number): void { this.host.setSize(w, h); }

  /** its own full-screen programs, made in the background */
  compile(renderer: THREE.WebGLRenderer): Promise<unknown> {
    return Promise.all([this.copy, ...(this.host.mist ? [this.mistMat] : [])].map((m) => { this.quad.material = m; return renderer.compileAsync(this.quadScene, this.cam); }));
  }

  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget): void {
    const h = this.host, s = h.system, cam = h.camera, rivers = h.riversSeen;
    // (the frame's depth as the passes after this one read it is the composer's copy, taken after the scene's pass: the
    // water drawn here is not in it unless copied again. The ambient occlusion then shaded the bed under the water, and
    // a storm drain's creases 3 m down showed over its surface as two soft dark lines. Copied again when water is drawn:
    // one depth blit, only with water in view. The drains' water is now drawn in the scene's own pass, in that copy)
    this.needsDepthBlit = false;
    if (!s.anyVisible && !rivers) return;
    this.needsDepthBlit = true;
    // 1. the frame so far, half size, its view depth in alpha
    this.copy.uniforms.uColor.value = inputBuffer.texture;
    this.copy.uniforms.uNear.value = cam.near;
    this.copy.uniforms.uFar.value = cam.far;
    this.quad.material = this.copy;
    renderer.setRenderTarget(h.refrA);
    renderer.render(this.quadScene, this.cam);
    // 2. the mist: into its own small target (or straight in, below, where the preset draws it full size). Before the water and not after, so that the frame is taken up and put away
    // once and not twice (it reads the depth as the scene left it either way): on a tiled GPU each time is the whole picture read and written
    if (h.mist) {
      const a = renderer.getClearAlpha();
      renderer.getClearColor(this.clear);
      renderer.setRenderTarget(h.mist);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.render(s.mistScene, cam);
      renderer.setClearColor(this.clear, a);
    }
    // 3. the pools, then the columns, sheets and drops, into the frame against its depth, and the mist over it
    renderer.setRenderTarget(inputBuffer);
    renderer.render(s.waterScene, cam);
    // (the rivers' water: after the pools, before the falls' sheets and drops)
    if (rivers) renderer.render(h.riverScene!.waterGroup, cam);
    renderer.render(s.fxScene, cam);
    if (h.mist) {
      this.mistMat.uniforms.uMist.value = h.mist.texture;
      this.quad.material = this.mistMat;
      renderer.render(this.quadScene, this.cam);
    } else {
      renderer.render(s.mistScene, cam);
    }
    // 4. the frame kept (half size) for the next one's rivers to mirror: only with rivers in view that mirror
    if (rivers && h.prev) {
      this.keepMat.uniforms.uColor.value = inputBuffer.texture;
      this.quad.material = this.keepMat;
      renderer.setRenderTarget(h.prev);
      renderer.render(this.quadScene, this.cam);
      h.prevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      renderer.setRenderTarget(inputBuffer);
    }
  }
}

/** the fountain system in the game: made the first time a water feature is (`Fountains.create`) */
export class Fountains {
  readonly system: FountainSystem;
  readonly q: FountainQuality;
  readonly refrA: THREE.WebGLRenderTarget;
  readonly mist: THREE.WebGLRenderTarget | null;
  private readonly mistDiv: number;
  private readonly res = { value: new THREE.Vector2(1, 1) };
  private readonly mistRes = { value: new THREE.Vector2(1, 1) };
  private readonly refrATex: { value: THREE.Texture | null };
  private readonly envCube: { value: THREE.Texture };
  private readonly cube: THREE.WebGLCubeRenderTarget;
  private readonly cubeCam: THREE.CubeCamera;
  private readonly pass: FountainPass;
  /** the sun the system's water reads its shadow through: none here yet (the matrix puts every point outside it) */
  private readonly noSun = new THREE.DirectionalLight();
  private readonly probeKey = new THREE.Vector4(NaN, 0, 0, 0);
  private readonly textures: THREE.Texture[];
  private clock = 0;
  /** the part of the picture the open air shows in, from indoors, and the camera with that part alone */
  private readonly out = new Float32Array(4);
  private readonly part = new THREE.PerspectiveCamera();
  /** the last frame (half size) and its view, for the rivers' mirror (Quality.waterMirror of the fountain's preset) */
  readonly prev: THREE.WebGLRenderTarget | null;
  private readonly prevTex: { value: THREE.Texture | null };
  readonly prevVP = { value: new THREE.Matrix4() };
  private readonly noise: THREE.Texture;
  /** the water features' specs and the rivers' falls, drawn by the one system */
  private features: FountainSpec[] = [];
  private falls: FountainSpec[] = [];
  /** what a place brings while it is there (a mall's jets: src/mall/jets.ts), by its name */
  private readonly guests = new Map<string, FountainSpec[]>();
  /** each pool's opening at its coping's top: it marks the stencil where the pool is seen through it, and the terrain
   *  (applyDrainCut) leaves those pixels, so the ground inside a pool is not drawn over its water (a pool sunk level
   *  with the ground too: its tiles marking it let the terrain in front of it be cut at a low angle) */
  private masks: THREE.Mesh[] = [];
  private readonly maskMat = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilWriteMask: 0xff,
  });
  /** the features stay out of the picture until each of their programs has been made and drawn once (apply, warm) */
  private hidden = false;
  /** what is left to draw a first time, one for each program not drawn yet; null while the programs are being made */
  private first: THREE.Mesh[] | null = null;
  private step = 0;
  /** the one drawn a first time now, and how many instances it has when all of it is */
  private now: THREE.Mesh | null = null;
  private nowCount = 0;
  private turn = 0;
  private passesDrawn = false;
  private readonly drawn = new WeakSet<object>();
  /** the rivers (made the first time asked: rivers()) */
  private riverHost: Rivers | null = null;
  /** what lives in the rivers: its range and caps (the game's Quality.riverLife, riverLifeCap, riverFish) */
  private life: RiverDeps['life'] = { range: 0, cap: 0, fishCap: 0, pictures: 256 };
  /** a dirty river's trash: how much, how it is drawn and stepped (the game's Quality.riverTrash, riverTrashLod,
   *  riverTrashJump) */
  private trash: RiverDeps['trash'] = { amount: 0, lod: 4, jump: 0.5 };
  /** the storm drains' water as rivers': how far it is drawn (the game's Quality.stormDrains; 0: the drains keep their
   *  own water, Quality.stormRiver off) */
  private drains: RiverDeps['drains'] = { far: 0, trash: 0, steps: 0, hz: 0 };
  /** the scene's depth (the lighting chain's): the river tool's handles hide behind what is in front of them */
  depthTexture: THREE.Texture | null = null;
  /** called each frame before it is drawn (the river tool in the editor: its handles) */
  readonly onFrame = new Set<(dt: number) => void>();
  /** some river's water in view this frame (update) */
  riversSeen = false;
  get riverScene() { return this.riverHost?.scene ?? null; }

  private constructor(private readonly renderer: THREE.WebGLRenderer, readonly camera: THREE.PerspectiveCamera, private readonly scene: THREE.Scene,
    private readonly sky: THREE.Scene, private readonly composer: EffectComposer, presetName: PresetName) {
    // (the particle fluid at a fall's foot is left out in the game for now: its cost is unmeasured here)
    const q = this.q = { ...preset(presetName), waterFluid: 0 };
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
    this.refrA = new THREE.WebGLRenderTarget(1, 1, hdr);
    this.refrATex = { value: this.refrA.texture };
    this.mistDiv = q.mistQuarter ? 4 : 2;
    this.mist = q.mistHalf ? new THREE.WebGLRenderTarget(1, 1, hdr) : null;
    this.cube = new THREE.WebGLCubeRenderTarget(q.envRes, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.3, 3000, this.cube);
    this.envCube = { value: this.cube.texture };
    // (a shadow matrix of all zeros but its translation: every point lands at x = 5, outside the map, lit; and a map of
    // one texel whose depth is a comparing one, as the water's shadow sampler must be given, cleared once)
    this.noSun.shadow.matrix.set(0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
    const sm = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
    sm.depthTexture!.compareFunction = THREE.LessEqualCompare;
    this.noSun.shadow.map = sm;
    renderer.setRenderTarget(sm);
    renderer.clear(true, true, false);
    renderer.setRenderTarget(null);
    this.prev = q.waterMirror > 0 ? new THREE.WebGLRenderTarget(1, 1, hdr) : null;
    this.prevTex = { value: this.prev?.texture ?? null };
    const noise = this.noise = noiseTexture(), rippleN = rippleNormalTexture(), caustic = causticTexture(), mosaic = mosaicTexture(), granite = graniteTexture(), slate = slateTexture();
    this.textures = [noise, rippleN, caustic, mosaic, granite, slate];
    this.system = new FountainSystem(q, {
      envCube: this.envCube, refr: this.refrATex, refrA: this.refrATex, res: this.res, mistRes: this.mistRes, noise, rippleN, caustic, mosaic, granite, slate, sun: this.noSun,
    });
    scene.add(this.system.world);
    this.pass = new FountainPass(this);
    // right after the scene: the frame and its depth are the scene's there (after a swapping pass they are not)
    const passes = composer.passes;
    composer.addPass(this.pass, passes.length ? 1 : undefined);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.setSize(size.x, size.y);
  }

  /** the fountains, or null where the preset has none or the frame has no lighting chain to draw them in */
  static create(o: { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; scene: THREE.Scene; sky: THREE.Scene; composer: EffectComposer | null; preset: string; on: number;
    life: RiverDeps['life']; trash: RiverDeps['trash']; drains: RiverDeps['drains'] }): Fountains | null {
    if (!o.on || !o.composer) return null;
    const name = (['low', 'medium', 'high', 'ultra'].includes(o.preset) ? o.preset : 'high') as PresetName;
    const f = new Fountains(o.renderer, o.camera, o.scene, o.sky, o.composer, name);
    f.life = o.life;
    f.trash = o.trash;
    f.drains = o.drains;
    return f;
  }

  setSize(w: number, h: number): void {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (this.res.value.x === w && this.res.value.y === h) return;
    this.res.value.set(w, h);
    this.refrA.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.prev?.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    // (a target made or resized holds whatever the GPU had there: cleared before the water first reads it)
    const r = this.renderer, was = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x000000, 1);
    for (const t of [this.prev, this.refrA, this.mist]) if (t) { r.setRenderTarget(t); r.clear(true, false, false); }
    r.setClearColor(cc, ca);
    r.setRenderTarget(was);
    const mw = Math.max(1, Math.round(w / this.mistDiv)), mh = Math.max(1, Math.round(h / this.mistDiv));
    this.mist?.setSize(mw, mh);
    if (this.mist) this.mistRes.value.set(mw, mh); else this.mistRes.value.set(w, h);
  }

  /** the water features to show (replaces those before); their programs are made, and drawn once, before they are shown */
  set(specs: FountainSpec[]): void {
    this.features = specs;
    this.apply();
  }

  /** a place's own water, shown with the rest until it is taken away (null) */
  bring(name: string, specs: FountainSpec[] | null): void {
    if (specs) this.guests.set(name, specs); else if (!this.guests.delete(name)) return;
    this.apply();
  }

  /** the rivers, made the first time asked: `heightAt` the terrain's (map x, y), `setCut` the terrain's river cut */
  rivers(heightAt: RiverDeps['heightAt'], setCut: RiverDeps['setCut'], seaAt?: RiverDeps['seaAt']): Rivers {
    return (this.riverHost ??= new Rivers({
      q: this.q, preset: this.q.preset, system: this.system, renderer: this.renderer, scene: this.scene, camera: this.camera, composer: this.composer,
      shared: { uRefr: this.refrATex, uPrev: this.prevTex, uPrevVP: this.prevVP, uRes: this.res, uEnv: this.envCube, uNoise: { value: this.noise }, uShadowMat: { value: this.noSun.shadow.matrix }, uShadow: { value: this.noSun.shadow.map!.depthTexture } },
      heightAt, seaAt, setCut, setFalls: (f) => { this.falls = f; this.apply(); }, life: this.life, trash: this.trash, drains: this.drains,
    }));
  }

  /** the features shown (none, or none left to make ready), for scripted checks */
  get shown(): boolean { return !this.hidden; }

  private apply(): void {
    const brought = [...this.guests.values()].flat();
    this.system.set([...this.features, ...brought, ...this.falls]);
    // a pool's opening at its coping's top, drawn before the terrain (the open drains' masks' order): it marks the
    // stencil where the pool is seen, and the terrain (applyDrainCut) leaves those pixels
    for (const m of this.masks) { m.removeFromParent(); m.geometry.dispose(); }
    this.masks = [];
    for (const f of this.features) {
      const b = f.basin;
      if (b.style === 'none' || b.style === 'natural') continue;
      const g = b.shape === 'round' ? new THREE.CircleGeometry(b.radius! + 0.005, 64) : new THREE.PlaneGeometry(b.halfX! * 2 + 0.01, b.halfZ! * 2 + 0.01);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, this.maskMat);
      m.position.set(f.at[0], (f.ground ?? 0) + b.rimHeight + 0.002, f.at[1]);
      m.rotation.y = f.yaw ?? 0;
      m.renderOrder = 5;
      m.frustumCulled = true;
      m.updateMatrix(); m.matrixAutoUpdate = false;
      m.name = 'fountain_opening';
      this.system.world.add(m);
      this.masks.push(m);
    }
    this.now = this.first = null;
    this.hidden = this.features.length + brought.length + this.falls.length > 0;
    this.system.enabled = !this.hidden;
    this.system.update(this.camera, this.clock);
    const turn = ++this.turn;
    if (this.hidden) void Promise.all([this.system.compile(this.renderer, this.camera, this.scene), this.pass.compile(this.renderer)]).catch(() => {}).then(() => { if (turn === this.turn) this.made(); });
  }

  /** the programs are made: shown at once where each has been drawn before (an edit in the editor: before the next frame), else first drawn one by one */
  private made(): void {
    const s = this.system, seen = new Set<object>(), first: THREE.Mesh[] = [];
    // (the stone's first: the longest to make, and the nearest to the loading screen then)
    for (const g of [s.world, s.waterScene, s.fxScene, s.mistScene]) for (const o of g.children as THREE.Mesh[]) {
      const p = this.programOf(o);
      if (p && !this.drawn.has(p) && !seen.has(p)) { seen.add(p); first.push(o); }
    }
    if (!first.length && this.passesDrawn) { this.hidden = false; return; }
    this.first = first;
    this.step = 0;
  }

  private programOf(o: THREE.Mesh): object | undefined { return (this.renderer.properties.get(o.material) as { currentProgram?: object }).currentProgram; }

  /**
   * A program made is not finished: on a Mac the driver makes its pipeline at the first draw, and the page waits for it (docs/research/water-play/PLAN.md,
   * "First sight of the sea"). All of a feature's together, at its first sight, were one stop of 1.2 s (High, 25 Dec 2026). So each is drawn once before
   * the features are shown, by the very passes that will draw it, wherever the features are: one triangle of its real mesh, another program every other
   * frame. Under half a second of frames after loading; nothing afterwards.
   */
  private warm(light: FountainLight): void {
    if (this.now) {
      const g = this.now.geometry as THREE.InstancedBufferGeometry;
      g.setDrawRange(0, Infinity);
      if (g.isInstancedBufferGeometry) g.instanceCount = this.nowCount;
      this.now.frustumCulled = true;
      this.now.visible = false;
      this.now = null;
    }
    const first = this.first!, k = this.step++;
    if (k & 1) return;
    const i = (k >> 1) - 3;
    if (i < 0) {
      // (the sky's cube; the pass's own steps, with nothing in its scenes; a pool's ripples)
      if (i === -3) this.probe(light);
      else if (i === -2) this.system.anyVisible = true;
      else this.system.simulate(this.renderer, 1 / 120, true);
    } else if (i < first.length) {
      const o = (this.now = first[i]), g = o.geometry as THREE.InstancedBufferGeometry;
      g.setDrawRange(0, 3);
      if (g.isInstancedBufferGeometry) { this.nowCount = g.instanceCount; g.instanceCount = 1; }
      o.frustumCulled = false;
      o.visible = true;
      this.system.anyVisible = o.parent !== this.system.world;
    } else {
      for (const o of first) { const p = this.programOf(o); if (p) this.drawn.add(p); }
      this.passesDrawn = true;
      this.first = null;
      this.hidden = false;
    }
  }

  /** a frame: the light, the clock, each fountain's detail; and the pools' ripples stepped (their own small passes) */
  update(dt: number, light: FountainLight): void {
    const u = this.system.u;
    this.clock += dt;
    u.uSunDir.value.copy(light.sunDir);
    u.uSunCol.value.copy(light.sunCol);
    u.uSkyCol.value.copy(light.skyCol);
    u.uGroundCol.value.copy(light.groundCol);
    u.uNight.value = light.night;
    u.uWind.value.copy(light.wind);
    // (indoors with no open air in the picture none of it runs either; with some, what lies past it is left out: src/render/mainCull.ts. Its passes over the whole picture and 100,000
    // triangles were drawn in the mall's main hall for the court's jets behind three walls, 30 Dec 2026)
    const blind = mainCull.blind; let eye = this.camera; this.system.enabled = !this.hidden && !blind;
    if (!blind && mainCull.outlook(0.05, this.out)) { eye = this.part; eye.position.copy(this.camera.position); eye.matrixWorldInverse.copy(this.camera.matrixWorldInverse); mainCull.narrow(eye.projectionMatrix.copy(this.camera.projectionMatrix), this.camera.projectionMatrix, this.out); }
    this.system.update(eye, this.clock);
    for (const m of this.masks) m.visible = !this.hidden;
    if (this.first) this.warm(light);
    for (const f of this.onFrame) f(dt);
    this.riversSeen = (this.riverHost?.update(dt, this.clock, this.camera) ?? false) && !blind;
    // (the storm drains' water is drawn in the scene's own pass, not here (riversSeen leaves it out), but mirrors the
    // sky's cube too)
    if (this.system.anyVisible || this.riversSeen || this.riverHost?.drainsNear) this.probe(light);
    if (!this.system.anyVisible && !this.riversSeen) return;
    this.system.simulate(this.renderer, dt);
  }

  /** the sky's cube, redrawn when the sun has moved half a degree or the night has changed */
  private probe(light: FountainLight): void {
    const k = this.probeKey, d = light.sunDir;
    if (Number.isFinite(k.x) && k.x * d.x + k.y * d.y + k.z * d.z > Math.cos(0.0087) && Math.abs(k.w - light.night) < 0.02) return;
    k.set(d.x, d.y, d.z, light.night);
    const r = this.renderer, was = r.getRenderTarget();
    this.cubeCam.position.set(0, 0, 0);
    this.cubeCam.update(r, this.sky);
    r.setRenderTarget(was);
  }

  get bytes(): number {
    const { x: w, y: h } = this.res.value;
    const c = this.q.envRes;
    return (w >> 1) * (h >> 1) * 8 * (this.prev ? 2 : 1) + (this.mist ? this.mistRes.value.x * this.mistRes.value.y * 8 : 0) + Math.round(c * c * 6 * 8 * 1.34) + this.system.bytes;
  }

  dispose(): void {
    this.riverHost?.dispose();
    this.system.dispose();
    this.system.world.removeFromParent();
    this.prev?.dispose();
    this.refrA.dispose();
    this.mist?.dispose();
    this.cube.dispose();
    for (const t of this.textures) t.dispose();
  }
}
