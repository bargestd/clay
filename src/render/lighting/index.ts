// Lighting upgrade (PLAN §4 later task 1; M2 pieces pulled forward): cascaded sun shadows, ambient occlusion, bloom,
// tone mapping and a colour grade in a post chain. Loaded with a dynamic import only when the quality's `light` is on
// (High and Ultra since 8 Oct 2026; `?light=0|1` overrides), so Low and Medium never fetch it. Shadows are wired from
// outside the layer code: every mesh added to the scene receives them, and casters are chosen by the streamed
// objects' name prefixes.
import { shopLight } from '../shopLight';
import * as THREE from 'three';
import type { SunLight } from 'three/addons/lights/SunLight.js';
import type { Quality } from '../../core/quality';
import type { Sky } from '../sky';
import type { VolumetricSky } from '../../sky/volumetricSky';
import { CityShadow, createSun } from './sunShadow';
import { DAY_GRADE, Post, solidCutOuts, type Grade } from './post';
import { NO_PROBE_LAYER, ReflectionProbe, SKY_LAYER } from './probes';
import { StreetMirror } from './street';
import { NightLightsPass, lobbyLights } from './nightLights';
import { GLASS_ALPHA_GLSL, SSRPass } from './ssr';
import { mainCull } from '../mainCull';
import { viewCull } from '../viewCull';
import { SeenShades } from './seenShades';
import { drawn } from '../../core/scene';

export interface LightingOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: Sky;
  q: Quality;
  /** the volumetric sky (quality `sky`): its quad at the far plane joins the scene; null = the M0 dome */
  vsky?: VolumetricSky | null;
}

/** Streamed objects that cast sun shadows (procedural buildings, authored buildings and their parts, hand-built
 *  landmarks, compound walls, footbridges and interchange structures from the roads upgrade). */
// ('debris_': a crash's pieces and rubble, src/destruct/pieces.ts and src/render/rubbleDebris.ts, lying on the ground)
const CASTERS = ['chunk_', 'hero_', 'heroglass_', 'herodetail_', 'landmark_', 'landmarkglass_', 'walls_', 'struct_', 'vegshadow_', 'drains_', 'hedges_', 'debris_', 'wire_', 'rparts_'];
/** a sun this much of the sky's light is no sun: under half a step of 255 in the brightest surface */
const UNSEEN_SUN = 0.002;
/** small casters: only the nearest cascades take them (in the far ones they are under a texel and cost triangles) */
const SMALL_CASTERS = new Set(['herodetail_', 'walls_', 'props', 'vegshadow_', 'drains_', 'hedges_', 'debris_', 'wire_', 'rparts_']);
/** small objects the reflection probes skip */
const NO_PROBE = new Set(['herodetail_', 'props', 'detail_', 'track_', 'decals_', 'cables_', 'drainmask_', 'veg_', 'vegfar_', 'vegshadow_', 'drains_', 'hedges_', 'hedgecards_', 'rparts_', 'trade_', 'sealife_', 'lamps']);
/** what comes later into a group of its own and takes no shadow: water that has its own light, wires a pixel thick, trees too far for a cascade, fish */
const NO_SHADE = new Set(['river-chunk', 'cables_', 'vegfar_', 'sealife_', 'fountain_']);
/** the authored glass, which takes the probe as its environment */
const GLASS = new Set(['heroglass_', 'landmarkglass_']);

/** Look of the day and night light, tuned on the Airport City reference views. The M0 sky lit the city with a fill
 *  (sky environment + hemisphere) about twice the sun's, which is right without shadows; with them, a shadow would
 *  only take a third of the light away. A clear sky gives roughly a fifth of the sun's light on the ground, and a
 *  sunlit surface of albedo 0.2 is about as bright as the sky behind it: so the sun goes up 3.5x against the same sky,
 *  the hemisphere fill halves and the exposure comes down to match. */
interface LightLook {
  /** sun (and moon) intensity relative to the M0 sky's light */
  sun: number;
  /** hemisphere fill relative to the M0 sky's */
  hemi: number;
  /** environment (sky PMREM) intensity on every PBR material */
  env: number;
  grade: Grade;
  bloomThreshold: number;
}
// ACES over AgX (A/B on ac-air-n, ref-oas-w, ref-stanbic-e, 8 Oct): AgX washed the shaded streets out; ACES with the
// saturation down a little and a slightly cooler balance keeps the laterite ground from going orange under the sun
const DAY: LightLook = {
  sun: 3.5, hemi: 0.5, env: 1.0, bloomThreshold: 0.9,
  grade: { ...DAY_GRADE, exposure: 0.62, saturation: 0.92, contrast: 1.04, balance: [0.98, 1.0, 1.03] },
};
// night: a little more sky fill than the M0 night so the masses read against the sky glow; bloom on the lights
const NIGHT: LightLook = { sun: 1.0, hemi: 1.6, env: 1.4, grade: { ...DAY_GRADE, saturation: 0.95, balance: [1.0, 1.0, 1.04] }, bloomThreshold: 0.9 };

export class Lighting {
  readonly sun: SunLight;
  readonly shadow: CityShadow | null;
  readonly post: Post;
  readonly probe: ReflectionProbe | null;
  /** what the cars mirror (Quality.carMirror) */
  readonly street: StreetMirror | null;
  readonly nightLights: NightLightsPass;
  /** the local lights (src/render/lights), bound round the main view's passes; set by main.ts */
  local: { bind(on: boolean): void } | null = null;
  readonly ssr: SSRPass | null;
  readonly vsky: VolumetricSky | null;
  /** the volumetric sky is being drawn (it is baked and has not failed): the main camera skips the M0 dome */
  private volumetric = false;
  /** a sky of a project's own is drawn (src/systems/sky): ours rests, both of them, and nothing of them is drawn, baked or mirrored */
  private other = false;
  get rest(): boolean { return this.other; }
  set rest(on: boolean) {
    if (on === this.other) return;
    this.other = on; const d = this.o.sky.mesh.layers;
    if (on) { d.disable(0); d.disable(SKY_LAYER); } else { d.enable(SKY_LAYER); if (!this.volumetric) d.enable(0); this.vsky?.setLook(this.night, this.sun.position); }
    this.o.sky.setColours(null); this.probe?.invalidate(); this.street?.invalidate();
  }
  private readonly marked = new WeakSet<THREE.Material>();
  private ground = 0;
  private groundAt: ((x: number, y: number) => number) | null = null;
  night = false;
  look = { day: DAY, night: NIGHT };
  private readonly hemiBase: number;
  private casters: Set<string>;
  /** the casters three can bound, for the shadow pass's choice (Quality.shadowCull) */
  private readonly casterSet = new Set<THREE.Object3D>();
  private shadowVersion = -1;
  private readonly sph = new THREE.Sphere();
  /** AO strength at street level (N8AO's exponent) and the debug switch */
  aoIntensity = 2.5;
  private aoOn = true;

  /** shadow flags by name prefix: everything receives, the listed streamed objects cast */
  private flag(root: THREE.Object3D, late = false): void {
    root.traverse((ob) => {
      const pre = ob.name.slice(0, ob.name.indexOf('_') + 1) || ob.name;
      if (late && NO_SHADE.has(pre)) return;
      if (NO_PROBE.has(pre)) ob.layers.set(NO_PROBE_LAYER);
      if (!(ob as THREE.Mesh).isMesh) return;
      ob.receiveShadow = true;
      ob.castShadow = this.casters.has(pre) || (late && ob.castShadow);
      if (SMALL_CASTERS.has(pre) && ob.castShadow) mainCull.small.add(ob); else mainCull.small.delete(ob);
      if (ob.castShadow && ob.frustumCulled && !(ob as THREE.InstancedMesh).isInstancedMesh) this.casterSet.add(ob); else this.casterSet.delete(ob);
      if (GLASS.has(pre)) {
        const m = (ob as THREE.Mesh).material as THREE.MeshStandardMaterial;
        this.probe?.addTarget(m);
        if (this.ssr && !this.marked.has(m)) {
          // the glass marks itself (and its reflectivity) in the scene buffer's alpha for the reflections pass
          this.marked.add(m);
          const prev = m.onBeforeCompile.bind(m);
          m.onBeforeCompile = (sh, r) => {
            prev(sh, r);
            sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${GLASS_ALPHA_GLSL}`);
          };
          m.needsUpdate = true;
        }
        this.nightLights?.set(ob, lobbyLights((ob as THREE.Mesh).geometry, this.groundAt));
      }
    });
  }

  /** terrain height at local (x, y), for placing ground-level lights */
  setGround(fn: (x: number, y: number) => number): void { this.groundAt = fn; }

  /** nothing of the sky is still loading (the volumetric sky bakes its noise volumes while the city loads) */
  get skySettled(): boolean { return !this.vsky || this.vsky.failed || (this.vsky.ready && this.vsky.coloursReady); }

  constructor(private readonly o: LightingOptions) {
    const { renderer, scene, camera, sky, q } = o;
    renderer.toneMapping = THREE.NoToneMapping;           // tone mapping happens in the post chain
    renderer.shadowMap.enabled = q.shadowCascades > 0;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;                // once per frame in render(), not again for the picker's renders
    // the shadow atlas takes one more texture unit, and the terrain already used 16 (vertex and fragment together).
    // Units only have to be below the combined limit; each stage's own sampler limit is checked when the shader links.
    const gl = renderer.getContext();
    renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
    renderer.info.autoReset = false;                      // draws and triangles summed over all passes of a frame
    if (q.aa !== 'msaa') solidCutOuts();
    this.sun = createSun(Math.max(1, q.shadowCascades), q.shadowRes);
    this.sun.castShadow = q.shadowCascades > 0;
    this.shadow = q.shadowCascades > 0 ? (this.sun.shadow as CityShadow) : null;
    if (this.shadow) this.shadow.far = q.shadowFar;
    // the SunLight replaces the M0 directional light (same direction, colour and intensity, followed every frame)
    scene.remove(sky.sun);
    this.sun.position.copy(sky.sun.position).normalize();
    scene.add(this.sun);
    this.hemiBase = sky.hemi.intensity / sky.fill;

    camera.layers.enable(NO_PROBE_LAYER);
    sky.mesh.layers.enable(SKY_LAYER);
    this.probe = q.probeRes > 0 ? new ReflectionProbe(renderer, scene, q.probeRes) : null;
    if (this.probe) this.probe.always = q.facadeGlass > 0;
    this.casters = new Set(CASTERS);
    if (q.shadowProps) this.casters.add('props');
    this.nightLights = new NightLightsPass(camera);
    // (street life's head lamps find the pass here, so the code that does not load the lighting never imports it:
    // src/npc/headlights.ts)
    scene.userData.nightLights = this.nightLights;
    this.ssr = q.ssr ? new SSRPass(camera) : null;
    this.flag(scene);
    scene.addEventListener('childadded', (e) => this.flag(e.child));
    const gone = (o: THREE.Object3D): void => o.traverse((ob) => { this.nightLights.set(ob, null); mainCull.small.delete(ob); this.casterSet.delete(ob); mainCull.shadowSkip.delete(ob); });
    scene.addEventListener('childremoved', (e) => gone(e.child)); drawn.deep((o) => this.flag(o, true), gone);
    if (this.shadow) {
      // small casters in the first two cascades only (mainCull.small; -1: the shadow pass is over)
      // (and the objects the occlusion leaves out of the main view cast while the shadow pass runs: src/render/mainCull.ts)
      this.shadow.onCascade = (i) => { mainCull.shadows(i); if (i >= 0) this.seen?.drawing(i); };
      if (q.shadeSeen) this.seen = new SeenShades(this.shadow);
    }

    this.post = new Post(renderer, scene, camera, { ao: q.ao, aoSamples: q.aoSamples, bloom: q.bloom, aa: q.aa });
    this.post.composer.addPass(this.nightLights, 1);       // into the HDR scene, before the AO
    if (this.ssr) this.post.composer.addPass(this.ssr, 2);
    this.vsky = o.vsky ?? null;
    this.street = q.carMirror > 0 ? new StreetMirror(renderer, scene, this.vsky, q.carMirror) : null;
    if (this.vsky) {
      const vsky = this.vsky;
      vsky.setLook(false, this.sun.position);
      scene.add(vsky.quad);
      // the distance haze takes the new sky's horizon colour; by day so does the dome the probes and the sky
      // environment still see (at night it keeps the M0 palette: the accepted night light on the city is its blue)
      vsky.onColours = (first) => {
        if (this.other) return;
        sky.setColours(vsky.horizon, vsky.night ? null : { top: vsky.upper, horizon: vsky.horizon });
        if (first) { this.probe?.invalidate(); this.street?.invalidate(); } // (a drift with height waits for the probe's next cell)
      };
    }
    this.apply();
  }

  setNight(night: boolean): void {
    this.night = night;
    // (the palette's haze and dome until the new look's colours are read back, not the other look's)
    if (this.vsky) { this.vsky.setLook(night, this.sun.position); if (this.volumetric) this.o.sky.setColours(null); }
    this.apply();
    this.probe?.invalidate(); this.street?.invalidate();
  }

  /** day or night look into the lights, the environment and the post chain */
  apply(): void {
    const L = this.night ? this.look.night : this.look.day;
    this.o.scene.environmentIntensity = L.env;
    this.post.setGrade(L.grade);
    this.post.setNight(this.night);
    this.nightLights.enabled = this.night;
    if (this.post.bloom) this.post.bloom.luminanceMaterial.threshold = L.bloomThreshold;
  }

  /** the eye is in a building drawn from inside (src/mall/city.ts): the ambient occlusion at a room's size */
  indoors = false;

  /** per frame, before render: the sun follows the sky (day / night), the cascades and the AO radius follow the height */
  update(agl: number): void {
    const { sky } = this.o;
    this.ground = this.o.camera.position.y - agl;
    const vol = !this.other && (this.vsky?.active ?? false);
    if (vol !== this.volumetric) {
      this.volumetric = vol;
      if (vol) sky.mesh.layers.disable(0); else if (!this.other) { sky.mesh.layers.enable(0); sky.setColours(null); }
    }
    // (the terrain debug's `cracks` hides the dome to show the clear colour: the quad goes with it)
    if (this.vsky) this.vsky.quad.visible = vol && sky.mesh.visible;
    const L = this.night ? this.look.night : this.look.day;
    this.sun.color.copy(sky.sun.color);
    this.sun.intensity = sky.sun.intensity * L.sun;
    // (the sun's light and colour above follow its height in the sky: src/render/sky.ts; so does the fill)
    sky.hemi.intensity = this.hemiBase * L.hemi * sky.fill;
    if (shopLight.on) shopLight.set(this.sun, sky.hemi);
    if (this.shadow) {
      // nothing is nearer than the roofs below (towers reach ~110 m); the shadows reach farther the higher the camera
      this.shadow.nearHint = Math.max(0, agl - 130) * 0.9;
      this.shadow.far = Math.min(this.o.q.shadowFar + agl * 2.5, this.o.q.shadowFar * 3.5);
    }
    const ao = this.post.ao;
    if (ao && this.aoOn) {
      // AO is a near-range effect: from high up its radius is under a pixel. It fades out from 250 to 600 m above the
      // ground and the pass stops above that (2-3 ms a frame saved in flight)
      const k = 1 - THREE.MathUtils.smoothstep(agl, 250, 600);
      ao.enabled = k > 0.01;
      const radius = this.indoors ? 0.6 : Math.round(Math.min(1.5 + agl * 0.012, 8) * 10) / 10, intensity = this.indoors ? 2 : Math.round(this.aoIntensity * k * 20) / 20;
      if (ao.configuration.aoRadius !== radius) ao.configuration.aoRadius = radius;
      if (ao.configuration.intensity !== intensity) ao.configuration.intensity = intensity;
    }
  }

  /** the casters the shadow pass leaves out: their sphere swept along the sun misses the view (src/render/viewCull.ts) */
  private chooseCasters(sunlit: Float32Array | null): void {
    this.shadowVersion = viewCull.version; const part = sunlit && sunlit.length === 4 && (sunlit[0] > 0 || sunlit[1] > 0 || sunlit[2] < 1 || sunlit[3] < 1), eye = this.o.camera;
    this.chosenAt.copy(eye.position); this.chosenTo.copy(eye.quaternion); this.chosenIn = !!sunlit; if (part) mainCull.window(sunlit, eye, this.part, 0.12);
    const skip = mainCull.shadowSkip;
    skip.clear();
    for (const ob of this.casterSet) {
      const g = (ob as THREE.Mesh).geometry;
      if (!g) continue;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = this.sph.copy(g.boundingSphere!).applyMatrix4(ob.matrixWorld);
      if (!viewCull.shadowReaches(s.center.x, s.center.y, s.center.z, s.radius, s.radius * 2, part ? this.part : null)) skip.add(ob);
    }
  }

  /** the casters no shadow of which can be seen, left out of each cascade (Quality.shadeSeen) */
  private seen: SeenShades | null = null;

  private readonly part = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
  private readonly chosenAt = new THREE.Vector3(); private readonly chosenTo = new THREE.Quaternion(); private chosenIn = false;
  /** indoors the part of the picture the sun is in changes with every step: chosen again after half a metre or three degrees */
  private movedIn(sunlit: Float32Array | null): boolean { const c = this.o.camera; return !!sunlit !== this.chosenIn || (!!sunlit && (c.position.distanceToSquared(this.chosenAt) > 0.25 || c.quaternion.angleTo(this.chosenTo) > 0.05)); }

  setSize(): void { this.post.setSize(); this.vsky?.setSize(); }

  render(dt: number): void {
    const { renderer, camera } = this.o;
    renderer.info.reset();
    // the sky first, into its own buffer; its quad then draws with the scene (and only there: see its `layer`)
    // (where nothing of the city can be seen, neither its sky nor its shadows are drawn: src/render/mainCull.ts)
    const shut = mainCull.sealed;
    if (this.vsky && !shut && !this.other) { this.vsky.window = mainCull.past ?? mainCull.air; this.vsky.update(dt); this.vsky.render(dt, camera); }
    // (from indoors only what casts on what is seen of the sun's own ground is drawn into them, one a frame; nothing where none of that is seen)
    // (and by night, or behind whatever takes it, when the sun gives nothing one could tell from the sky's light, there is no shadow of it to see: 297 draws and 3.3M triangles a frame at a street on High, 30 Dec 2026)
    const sunlit = mainCull.sunlit, dark = shut || sunlit?.length === 0 || (this.sun.intensity <= UNSEEN_SUN * this.o.sky.hemi.intensity && !!this.shadow?.map);
    renderer.shadowMap.needsUpdate = !dark;
    if (this.shadow && this.sun.castShadow) { this.shadow.calm = !!sunlit; if (dark) this.shadow.skipped = true; else { this.seen?.ask(camera, this.sun.position, true); this.shadow.beginFrame(camera, this.sun.position); } }
    if (dark) this.seen?.ask(camera, this.sun.position, false);
    if (this.vsky) camera.layers.enable(this.vsky.layer);
    // the casters whose shadow cannot fall in the view, chosen again when the view has changed (Quality.shadowCull)
    if (this.o.q.shadowCull && viewCull.on && this.sun.castShadow) { if (!dark && (viewCull.version !== this.shadowVersion || this.movedIn(sunlit))) this.chooseCasters(sunlit); }
    else if (mainCull.shadowSkip.size) { mainCull.shadowSkip.clear(); this.shadowVersion = -1; }
    // the occlusion's hidden objects out of the main view (the probe below sees them again)
    mainCull.begin(this.o.scene, camera);
    // and out of each of the sun's cascades the casters whose shadow nobody can see (Quality.shadeSeen; docs/core part 3b)
    this.seen?.choose(camera, !dark && this.sun.castShadow);
    // (the local lights are the main view's: bound for its passes, not for the probe's below: src/render/lights)
    this.local?.bind(true);
    // (no map of the sun's shadows, no light of the sun: a surface that still looked itself up in the last one showed sun where none can fall: the mall's bank, 30 Dec 2026)
    const strength = this.sun.intensity; if (dark && this.shadow) this.sun.intensity = 0;
    this.post.render(dt);
    this.sun.intensity = strength;
    this.local?.bind(false);
    mainCull.end();
    if (this.vsky) camera.layers.disable(this.vsky.layer);
    if (!shut) { this.probe?.step(this.o.camera, this.ground); this.street?.step(this.o.camera, this.ground, dt); }
  }

  /** the sun from an azimuth (degrees clockwise from north) and an elevation (degrees) */
  setSunAngles(az: number, el: number): void {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    const d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    this.o.sky.setSunDirection(d);
    this.sun.position.copy(d);
    this.vsky?.setSun(d);
    this.probe?.invalidate(); this.street?.sunAt(d);
  }

  /** profiling and look-dev switches (tools/lightprof.mjs) */
  debug(o: { ssr?: boolean; stagger?: boolean; shadows?: boolean; ao?: boolean; aa?: boolean; casters?: string[] | null; aoMode?: string; aoHalf?: boolean;
    aoUpsample?: boolean; aoIter?: number }): void {
    if (o.stagger !== undefined && this.shadow) this.shadow.stagger = o.stagger;
    if (o.ssr !== undefined && this.ssr) this.ssr.intensity = o.ssr ? 1 : 0;     // (the pass still writes alpha 1)
    const ao = this.post.ao;
    if (ao && o.aoMode) ao.setQualityMode(o.aoMode as Parameters<typeof ao.setQualityMode>[0]);
    if (ao && o.aoHalf !== undefined) ao.configuration.halfRes = o.aoHalf;
    if (ao && o.aoUpsample !== undefined) ao.configuration.depthAwareUpsampling = o.aoUpsample;
    if (ao && o.aoIter !== undefined) ao.configuration.denoiseIterations = o.aoIter;
    if (o.shadows !== undefined) this.sun.castShadow = o.shadows && this.shadow !== null;
    if (o.ao !== undefined && this.post.ao) { this.aoOn = o.ao; this.post.ao.enabled = o.ao; }
    if (o.aa !== undefined && this.post.aaPass) this.post.aaPass.enabled = o.aa;
    if (o.casters !== undefined) {
      this.casters = new Set(o.casters ?? [...CASTERS, ...(this.o.q.shadowProps ? ['props'] : [])]);
      this.flag(this.o.scene);
    }
  }

  stats(): Record<string, unknown> {
    return {
      cascades: this.shadow?.cascades ?? 0, splits: this.shadow?.splits.map((s) => Math.round(s)) ?? [],
      aoRadius: this.post.ao ? +this.post.ao.configuration.aoRadius.toFixed(2) : 0,
      probe: this.probe ? { at: this.probe.position.toArray().map(Math.round), ...this.probe.timing } : null,
      street: this.street?.timing ?? null,
      nightLights: this.nightLights.sourceCount, headlights: this.nightLights.dynamicCount,
      sky: this.vsky ? { quality: this.vsky.quality, scale: this.o.q.skyScale, floor: +this.vsky.skyFloor.toFixed(2), ready: this.vsky.ready, failed: this.vsky.failed } : null,
    };
  }
}

export async function createLighting(o: LightingOptions): Promise<Lighting> {
  if (import.meta.env.DEV) (window as unknown as { THREE: typeof THREE }).THREE = THREE;     // console look-dev
  // the volumetric sky (High and Ultra): its own chunk, so `?sky=0` never fetches it; without it the M0 dome stays
  let vsky: VolumetricSky | null = null;
  if (o.q.sky !== 'off') {
    try {
      const m = await import('../../sky/volumetricSky');
      vsky = new m.VolumetricSky(o.renderer, o.q.sky as ConstructorParameters<typeof m.VolumetricSky>[1], o.q.skyScale);
    } catch (e) { console.error('volumetric sky', e); }
  }
  return new Lighting({ ...o, vsky });
}
