// The sky on High and Ultra: Kobina's my-sky library (src/sky/vendor, copied verbatim: physically based atmosphere,
// raymarched volumetric clouds with temporal reprojection, god rays, sun and moon discs, stars) hosted on the city's
// renderer. Each frame the library renders the sky as linear HDR into its own buffer, and a full-screen quad at the
// far plane, drawn after the city's opaque geometry, lays that buffer into the lighting post chain's scene buffer: the
// chain's one tone map and grade cover sky and city alike, and pixels the city covers cost nothing. Loaded with the
// lighting chunk only.
//
// Order the library needs (each a TypeError or a silently wrong image otherwise): applyPreset, then bake (the cloud
// march samples the baked noise volumes), then update() once a frame before any render().
//
// What the host does for speed, all without touching the library (docs/worklog/sky-session.md has the numbers):
//  - no copy pass: the library stops at its HDR buffer (`present: false`), which the quad reads, applying the gain;
//  - the library's per-frame targets are scissored to the screen rows that can show sky at all (the rest is ground),
//    and when no row can, the library is not run at all.
import * as THREE from 'three';
import { SkySystem, type SkyQualityKey } from './vendor/SkySystem.js';
import { PRESETS, type SkyPreset, type SkyPresetName } from './vendor/presets.js';
import { QUALITY, type SkyQualityTier } from './vendor/quality.js';

/** One authored look and how it sits in the city's exposure. */
export interface SkyLook {
  preset: SkyPresetName;
  /** multiplies the sky's radiance on its way into the scene buffer (the library's own auto exposure is off: it is
   *  keyed on the sky alone and would drift as the camera pitches between ground and sky) */
  gain: number;
  /** changes to the preset, applied after a deep copy */
  tune?: (p: SkyPreset) => void;
}

export const SKY_LOOKS: { day: SkyLook; night: SkyLook } = {
  day: { preset: 'partlyCloudy', gain: 2.8 },
  night: { preset: 'moonlitNight', gain: 4.5 },
};

/** The sky quad's layer: the main camera has it only while the post chain renders, so the picker (which copies that
 *  camera) and the reflection probes never draw it. */
const SKY_QUAD_LAYER = 4;

/** The cloud march's fine step as a multiple of the library's own (thickness / 48, clamped to 24..260 m; its coarse
 *  step through empty air is four fine ones). The march is most of the sky's cost and nearly proportional to the number
 *  of steps taken: 1.5 takes a quarter off it, and against 1.0 on a frozen cloud field the difference is a little more
 *  dither on cloud edges (at 1.7 and above the edges start to hatch). The step count and light taps hardly matter:
 *  most rays leave the deck or go opaque long before the budget runs out. */
const MARCH_STEP = 1.5;
/** the library's march defaults (its demo panel's DEFAULT_MARCH, which was not copied) */
const MARCH = { lightStepSize: 25, lightConeSpread: 0.05, baseStepSize: 25, stepConeFactor: 1, maxOpticalDepthPerStep: 0.5, ditherStrength: 1 };

/** A day look authored with its sun below the horizon (the stormy evening, which the rain takes) has an afterglow's light: under a sun that is up its
 *  clouds were all but black at noon (1 Jan 2027). Its sun and its clouds' own light come up to these as the sun climbs from the horizon to `full` degrees */
const DAYLIGHT = { sun: 10, ambient: 0.3, full: 42 };

/** Fixed, so the clouds are the same shape every run (screenshots compare). */
const BAKE_SEED = 1337;
/** The sky's colours by height, tabulated once per look: the library's sky-view LUT is rendered for each of these
 *  camera heights (m above the sea) into one strip and read back in a single call. A read-back stalls the frame (70 to
 *  100 ms measured through ANGLE on Metal, however small), so there is none while flying. */
const TABLE_ALTS = [1, 150, 400, 800, 1500, 2500, 4000, 6000, 9000];
/** one LUT in the strip: azimuth samples x the LUT's own rows (v = 0.5 + 0.5 sqrt(dir.y)); the rows averaged for the
 *  horizon (dir.y = 0.025) and the upper sky (dir.y = 0.7) */
const TAB_W = 48, LUT_H = 128, ROW_HORIZON = 74, ROW_UPPER = 118;
/** relative change of a colour channel below which the haze and the environment are left as they are */
const COLOUR_STEP = 0.06;
/** The sea plane and the terrain cover every direction that meets them within this distance (m; the far plane is at
 *  90 km and the sea reaches 88 km from the camera), and beyond it the Earth's own horizon does. */
const COVERED_TO = 85000;
const EARTH_R = 6360000;
/** kept below the lowest direction that can show sky (rad): the rows in it are computed but never seen, so the edge
 *  of the scissored region, where the temporal history is a frame late, stays out of the picture */
const FLOOR_MARGIN = THREE.MathUtils.degToRad(1.5);
/** sample grid for the lowest sky row */
const FLOOR_COLS = 17, FLOOR_ROWS = 64;
/** kept below the sun or moon on screen (NDC): the god rays are a quarter-size buffer and read the cloud buffer
 *  bilinearly */
const GOD_MARGIN = 0.04;

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const QUAD_FRAG = /* glsl */ `uniform sampler2D tSky; uniform float uGain; varying vec2 vUv;
  void main() { gl_FragColor = vec4(texture2D(tSky, vUv).rgb * uGain, 1.0); }`;

export class VolumetricSky {
  readonly system: SkySystem;
  /** the noise volumes are baked: the sky can be drawn */
  ready = false;
  failed = false;
  readonly baked: Promise<boolean>;
  night = false;
  looks = SKY_LOOKS;
  /** The sky in the scene: a quad at the far plane showing the library's HDR buffer, drawn last among the opaque
   *  objects (the depth test rejects what the city covers; transparent objects still blend over it). The host adds
   *  it to its scene and gives its camera SKY_QUAD_LAYER while the scene is rendered. */
  readonly quad: THREE.Mesh;
  readonly layer = SKY_QUAD_LAYER;
  /** the library's march tier in use, and the host's changes to it (look-dev: `setTier`) */
  quality: SkyQualityKey;
  /** rows of the screen (NDC, -1 bottom) from which sky can show; the library's targets are scissored to them */
  skyFloor = -1;
  /** the part of the picture the open air is in (left, foot, right, head, of 1; empty: none), from inside a building; null: all of it (src/render/mainCull.ts `air`) */
  window: Float32Array | null = null;
  /** the part last worked out, a little wider than was asked, so that turning the head does not begin the clouds again each frame */
  private readonly held = new Float32Array([0, 0, 1, 1]);
  /** look-dev / profiling: scissor the library's targets (true), or let it render every row */
  scissor = true;
  /** look-dev / profiling: see MARCH_STEP (takes effect at the next `apply()`) */
  marchStep = MARCH_STEP;
  /** mean sky radiance just above the horizon and high in the sky, in the scene buffer's units (gain included) */
  readonly horizon = new THREE.Color(0.7, 0.75, 0.78);
  readonly upper = new THREE.Color(0.15, 0.3, 0.55);
  /** called when `horizon` / `upper` have moved by more than COLOUR_STEP (the haze and the sky environment follow
   *  them; the sky-view LUT itself changes with every 25 m of height, far more often than that is worth redoing).
   *  `first`: the first colours of a look (day / night switch, the sun moved) rather than a drift with height */
  onColours: ((first: boolean) => void) | null = null;
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  private readonly quadUni = { tSky: { value: null as THREE.Texture | null }, uGain: { value: 1 } };
  private tierKey = '';
  /** horizon rgb, upper rgb for each of TABLE_ALTS (null until a look's table has been read back) */
  private table: Float32Array | null = null;
  private tableDirty = true;
  private tableSeq = 0;
  private readonly tableRT = new THREE.WebGLRenderTarget(TAB_W, LUT_H * TABLE_ALTS.length,
    { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private readonly tableBuf = new Uint16Array(TAB_W * LUT_H * TABLE_ALTS.length * 4);
  private coloursSet = false;
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGLRenderer, quality: SkyQualityKey, scale = 1) {
    this.system = new SkySystem({
      renderer,
      // not requestAnimationFrame: it does not fire in a hidden tab, and the bake would wait there for ever
      yield: () => new Promise<void>((r) => setTimeout(r, 0)),
    });
    this.system._seed = BAKE_SEED;
    this.quality = quality;
    this.setTier(quality);
    this.system.setRenderScale(scale);
    this.apply();
    this.setSize();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.quadUni, vertexShader: QUAD_VERT, fragmentShader: QUAD_FRAG, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.quad.name = 'skyquad';
    this.quad.frustumCulled = false;
    this.quad.matrixAutoUpdate = false;
    this.quad.renderOrder = 1e6;                          // after every other opaque object: only uncovered pixels shade
    this.quad.layers.set(SKY_QUAD_LAYER);
    this.quad.visible = false;
    this.baked = this.system.bake(BAKE_SEED).then(() => { this.ready = true; return true; }, (e: unknown) => { this.fail(e); return false; });
  }

  get active(): boolean { return this.ready && !this.failed; }

  private fail(e: unknown): void {
    this.failed = true;
    console.error('volumetric sky disabled after an error', e);
  }

  /** One of the library's march tiers, with `over` on top for look-dev (a copy under the host's own key: the
   *  library's table is left as it is). */
  setTier(base: SkyQualityKey, over: Partial<SkyQualityTier> = {}): void {
    this.quality = base;
    this.tierKey = this.tierKey === 'host-a' ? 'host-b' : 'host-a';      // (setQuality ignores the key it already has)
    QUALITY[this.tierKey] = { ...QUALITY[base], ...over };
    this.system.setQuality(this.tierKey);
  }

  /** the day or night look and the sun (unit vector towards it, three.js axes) */
  setLook(night: boolean, sun: THREE.Vector3): void {
    this.night = night;
    this.sunDir.copy(sun).normalize();
    this.apply();
  }

  setSun(sun: THREE.Vector3): void {
    this.sunDir.copy(sun).normalize();
    this.tableDirty = true;
    this.applySun();
  }

  /** re-applies the current look (after editing `looks` in look-dev) */
  apply(): void {
    const look = this.night ? this.looks.night : this.looks.day;
    const p = JSON.parse(JSON.stringify(PRESETS[look.preset])) as SkyPreset;
    p.time.autoAdvanceSecondsPerDay = 0;                  // the host owns the clock
    look.tune?.(p);
    p.quality = { cloudMarch: { ...MARCH, baseStepSize: THREE.MathUtils.clamp(p.cloud.shape.thickness / 48, 24, 260) * this.marchStep } };
    try {
      this.system.applyPreset(p, { applyCamera: false });
    } catch (e) { this.fail(e); return; }
    this.system.autoExposure.enabled = false;
    this.system.autoExposure.compensation = look.gain;
    this.quadUni.uGain.value = look.gain;
    this.tableDirty = true;
    this.applySun();
  }

  /** The host's sun into the library's angles (its own sun model is not used: one sun lights the city and the sky).
   *  At night the sun keeps its compass bearing and sits where the night look authored it, below the horizon; the
   *  library puts the moon opposite. */
  private applySun(): void {
    const s = this.system.state;
    if (!s) return;
    const d = this.sunDir;
    s.sun.azimuth = THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z));
    if (this.night) { s.sun.elevation = Math.min(s.sun.elevation, -12); return; }
    s.sun.elevation = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)));
    const made = PRESETS[this.looks.day.preset];
    if (made.sun.elevation >= 0) return;
    const up = THREE.MathUtils.smoothstep(s.sun.elevation, 0, DAYLIGHT.full);
    s.sun.intensity = THREE.MathUtils.lerp(made.sun.intensity, DAYLIGHT.sun, up);
    s.cloud.lighting.ambientIntensity = THREE.MathUtils.lerp(Number(made.cloud.lighting.ambientIntensity), DAYLIGHT.ambient, up);
  }

  /** after the renderer was resized (the library takes CSS pixels and applies the pixel ratio itself) */
  setSize(): void {
    this.renderer.getSize(this.size);
    this.system.resize(this.size.x, this.size.y);
  }

  /** once per frame, before any render: wind, cloud evolution, sun and moon directions */
  update(dt: number): void {
    if (this.failed) return;
    try { this.system.update(dt); } catch (e) { this.fail(e); }
  }

  /** The frame's sky for the main view, into the library's HDR buffer that `quad` shows. Before the scene is
   *  rendered. False when there is no sky to show (still baking, failed). */
  render(dt: number, camera: THREE.PerspectiveCamera): boolean {
    if (!this.active) return false;
    try {
      this.skyFloor = this.scissor ? this.lowestSkyRow(camera) : -1;
      if ((this.skyFloor > 1 || this.window?.length === 0) && !this.tableDirty) {
        // no row can show sky (looking down): nothing to render. The library's cloud history stops being updated,
        // so it starts again from a fresh march when the sky comes back
        this.system.historyValid = false;
      } else {
        this.hold(camera);
        this.scissorTargets(this.skyFloor, this.held);
        this.system.render(dt, { camera, post: false, present: false, view: 'main' });
      }
    } catch (e) { this.fail(e); return false; }
    this.quadUni.tSky.value = this.system.output().texture;
    if (this.tableDirty) this.tabulate();                 // (after a render: the library has pushed the look's uniforms)
    this.followHeight(camera.position.y);
    return true;
  }

  /** The sky as seen by another camera (a mirrored one for a water reflection, say), copied into `target` (linear
   *  HDR, gain applied, every pixel written, depth untouched). After `render` in the same frame; `view` names the
   *  owner of the cloud history, which belongs to one view at a time (the main view loses it for a frame). */
  renderInto(dt: number, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, view: string): boolean {
    if (!this.active) return false;
    try {
      this.scissorTargets(-1);
      this.system.render(dt, { camera, target, post: false, view });
    } catch (e) { this.fail(e); return false; }
    return true;
  }

  /** The sky as `camera` sees it, a square of `n` pixels in linear light, for a picture of the surroundings (src/render/lighting/street.ts: one of its six sides). Into
   *  buffers of its own, and the clouds' history put back after it, so the sky on the screen goes on as if nothing had been asked. Read it before the next call */
  square(dt: number, camera: THREE.PerspectiveCamera, n: number): { texture: THREE.Texture; gain: number } | null {
    if (!this.active) return null;
    const s = this.system as unknown as Record<string, unknown> & SkySystem, keys = ['rtCloudMarch', 'rtGod', 'rtHdr', 'historyValid', 'histPing', '_historyView', '_cloudsInView', 'cloudW', 'cloudH', 'block', 'temporal'];
    if (!this.own || this.own.n !== n) {
      this.own?.rts.forEach((r) => r.dispose());
      // (the clouds worked out at every pixel in one go: no history fills in between them)
      this.own = { n, rts: [s.rtCloudMarch, s.rtGod, s.rtHdr].map((r, i) => { const c = r.clone(); c.scissorTest = false; c.setSize(i === 1 ? n >> 2 : n, i === 1 ? n >> 2 : n); c.texture.minFilter = c.texture.magFilter = THREE.LinearFilter; return c; }) };
    }
    const was = keys.map((k) => s[k]), prev = s.prev as Record<string, unknown>, before = Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, (v as { clone?: () => unknown } | null)?.clone?.() ?? v]));
    this.own.rts.forEach((r, i) => { s[keys[i]!] = r; }); s.historyValid = false; s.cloudW = s.cloudH = n; s.block = 1; s.temporal = false;
    let out: { texture: THREE.Texture; gain: number } | null = null;
    try { this.system.render(dt, { camera, post: false, present: false, view: 'square' }); out = { texture: this.own.rts[2]!.texture, gain: this.quadUni.uGain.value }; } catch (e) { this.fail(e); }
    keys.forEach((k, i) => { s[k] = was[i]; }); Object.assign(prev, before);
    return out;
  }
  private own: { n: number; rts: THREE.WebGLRenderTarget[] } | null = null;

  /** The lowest row of the screen (NDC y, -1 bottom to 1 top) with a direction that can show sky; 2 = none. Every
   *  direction lower than the sea's far edge and the Earth's horizon (whichever is lower) ends on the ground, which
   *  the city's own render covers. Sampled on a grid, so any camera orientation works; a camera without roll gets a
   *  band across the top of the screen. */
  private lowestSkyRow(camera: THREE.PerspectiveCamera): number {
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    const ry = e[1], uy = e[5], fy = -e[9];               // world-up components of the camera's right, up and forward
    const ta = 1 / p[0], t = 1 / p[5];                    // tan of half the horizontal and vertical fields of view
    const h = Math.max(camera.position.y, 1);
    const dip = Math.max(Math.atan(h / COVERED_TO), Math.acos(EARTH_R / (EARTH_R + h)));
    const s = Math.sin(dip + FLOOR_MARGIN);
    let row = 2;
    scan: for (let j = 0; j <= FLOOR_ROWS; j++) {
      const y = (-1 + (2 * j) / FLOOR_ROWS) * t;
      for (let i = 0; i < FLOOR_COLS; i++) {
        const x = (-1 + (2 * i) / (FLOOR_COLS - 1)) * ta;
        if (fy + ry * x + uy * y >= -s * Math.sqrt(1 + x * x + y * y)) { row = j < 2 ? -1 : -1 + (2 * (j - 2)) / FLOOR_ROWS; break scan; }
      }
    }
    if (row > 1) return 2;
    // The god rays are traced across the screen from each pixel to the sun or moon (held at the screen's edge when it
    // is outside), reading the cloud buffer on the way: the rows left out have to lie below that point as well
    const body = this.system.sunDir.y < -0.02 ? this.system.moonDir : this.system.sunDir;
    const z = -(body.x * e[8] + body.y * e[9] + body.z * e[10]);
    if (z > 0) row = Math.min(row, THREE.MathUtils.clamp((body.x * e[4] + body.y * e[5] + body.z * e[6]) / (z * t), -1, 1) - GOD_MARGIN);
    return row <= -1 ? -1 : row;
  }

  /** the part of the picture to work out, from `window`: kept while it still holds what is asked and is not much too wide; when it grows its clouds begin afresh (what is new in it
   *  has no past). With the sun or moon in front, as far as that too: the god rays are traced to it */
  private hold(camera: THREE.PerspectiveCamera): void {
    const w = this.window, h = this.held; if (!w || w.length < 4) { if (h[0] > 0 || h[1] > 0 || h[2] < 1 || h[3] < 1) this.system.historyValid = false; h.set([0, 0, 1, 1]); return; }
    let [l, b, r, t] = w;
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, d = this.system.sunDir.y < -0.02 ? this.system.moonDir : this.system.sunDir, z = -(d.x * e[8] + d.y * e[9] + d.z * e[10]);
    if (z > 0) {
      const x = THREE.MathUtils.clamp(((d.x * e[0] + d.y * e[1] + d.z * e[2]) * p[0]) / z, -1, 1) * 0.5 + 0.5, y = THREE.MathUtils.clamp(((d.x * e[4] + d.y * e[5] + d.z * e[6]) * p[5]) / z, -1, 1) * 0.5 + 0.5;
      l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y);
    }
    const wide = 0.05, holds = h[0] <= l && h[1] <= b && h[2] >= r && h[3] >= t, loose = (h[2] - h[0]) * (h[3] - h[1]) > (r - l + 4 * wide) * (t - b + 4 * wide);
    if (holds && !loose) return;
    if (!holds) this.system.historyValid = false;
    h.set([Math.max(0, l - wide), Math.max(0, b - wide), Math.min(1, r + wide), Math.min(1, t + wide)]);
  }

  /** The library's per-frame targets cut down to the rows from `floor` (NDC y) up; three applies a target's own
   *  scissor whenever it is bound, clears included. Each stage reads a little below the rows the next one writes
   *  (the resolve's neighbourhood, the quad's bilinear filter), hence the paddings. */
  private scissorTargets(floor: number, w: Float32Array | null = null): void {
    const s = this.system;
    const cut = (rt: THREE.WebGLRenderTarget | null, pad: number) => {
      if (!rt) return;
      const y0 = floor <= -1 ? 0 : Math.min(rt.height, Math.max(0, Math.floor((floor * 0.5 + 0.5) * rt.height) - pad));
      const x0 = w ? Math.max(0, Math.floor(w[0] * rt.width) - pad) : 0, x1 = w ? Math.min(rt.width, Math.ceil(w[2] * rt.width) + pad) : rt.width, y1 = w ? Math.min(rt.height, Math.ceil(w[3] * rt.height) + pad) : rt.height, y = w ? Math.max(y0, Math.floor(w[1] * rt.height) - pad) : y0;
      rt.scissor.set(x0, y, Math.max(0, x1 - x0), Math.max(0, y1 - y));
      rt.scissorTest = y > 0 || x0 > 0 || x1 < rt.width || y1 < rt.height;
    };
    cut(s.rtCloudMarch, 4);
    cut(s.rtCloudA, 4);
    cut(s.rtCloudB, 4);
    cut(s.rtGod, 2);
    cut(s.rtHdr, 2);
  }

  /** the haze and environment colours are known for the current look */
  get coloursReady(): boolean { return this.table !== null && !this.tableDirty; }

  /** The current look's sky colours by height (see TABLE_ALTS): the library's sky-view pass once per height into one
   *  strip, one asynchronous read-back, then the mean over azimuth of two rows of each. */
  private tabulate(): void {
    const sys = this.system, alt = sys.matSkyView.uniforms.uCamAlt!, rt = this.tableRT, seq = ++this.tableSeq;
    const look = this.night ? this.looks.night : this.looks.day;
    const k = look.gain * Math.max(0.05, sys.state?.atmosphere.skyMultipleScattering || 1);
    this.tableDirty = false;
    const was = alt.value as number;
    TABLE_ALTS.forEach((h, i) => {
      rt.viewport.set(0, i * LUT_H, TAB_W, LUT_H);
      alt.value = h;
      sys._blitTo(rt, sys.matSkyView, null, { clear: false });
    });
    alt.value = was;
    this.renderer.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height, this.tableBuf).then(() => {
      if (seq !== this.tableSeq) return;                  // (the look changed again meanwhile)
      const t = new Float32Array(TABLE_ALTS.length * 6);
      TABLE_ALTS.forEach((_, i) => [ROW_HORIZON, ROW_UPPER].forEach((row, j) => {
        const o = (i * LUT_H + row) * TAB_W * 4;
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let x = 0; x < TAB_W; x++) sum += THREE.DataUtils.fromHalfFloat(this.tableBuf[o + x * 4 + c]!);
          t[i * 6 + j * 3 + c] = (sum / TAB_W) * k;
        }
      }));
      if (!t.every(Number.isFinite)) return;
      this.table = t;
      this.coloursSet = false;
    }).catch((e: unknown) => console.warn('sky colours', e));
  }

  /** `horizon` and `upper` for a camera height, from the table; reported when they have moved enough */
  private followHeight(y: number): void {
    const t = this.table;
    if (!t || this.tableDirty) return;
    const n = TABLE_ALTS.length;
    let i = 1;
    while (i < n - 1 && TABLE_ALTS[i]! < y) i++;
    const a = TABLE_ALTS[i - 1]!, f = THREE.MathUtils.clamp((y - a) / (TABLE_ALTS[i]! - a), 0, 1), o = (i - 1) * 6;
    const at = (c: number) => t[o + c]! + (t[o + 6 + c]! - t[o + c]!) * f;
    const far = (c: number, cur: number) => Math.abs(at(c) - cur) / Math.max(cur, 1e-3);
    const h = this.horizon, u = this.upper;
    if (this.coloursSet && Math.max(far(0, h.r), far(1, h.g), far(2, h.b), far(3, u.r), far(4, u.g), far(5, u.b)) < COLOUR_STEP) return;
    const first = !this.coloursSet;
    this.coloursSet = true;
    h.setRGB(at(0), at(1), at(2));
    u.setRGB(at(3), at(4), at(5));
    this.onColours?.(first);
  }

  dispose(): void {
    this.system.dispose();
    this.own?.rts.forEach((r) => r.dispose());
    this.tableRT.dispose();
    this.quad.geometry.dispose();
    (this.quad.material as THREE.Material).dispose();
  }
}
