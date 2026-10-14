import * as THREE from 'three';
import { SH } from './shaders/index.js';
import { DEG, clamp } from './math.js';
import { QUALITY, BLOCK_ORDER, blockSize } from './quality.js';
import { sunFromTime, dirFromAngles } from './sun.js';
import { AdaptiveScale } from './AdaptiveScale.js';

/*
 * Cloud-shadow map: resolution, march steps, and the extinction scale.
 *
 * 512 over a 24 km square is ~47 m a texel — finer than any cumulus edge a
 * shadow shows on the ground, and one bilinear fetch per shaded fragment on
 * the host's side regardless.
 *
 * 12 steps through the slab. The number that matters is not accuracy of the
 * integral but whether a cumulus reads as one shadow: at 6 the march skips
 * between cloud cores and the shadow breaks into bands, at 24 nothing visibly
 * changes and it costs twice as much.
 *
 * The density scale is the multiple scattering this pass does NOT march. Most
 * of what a cloud does to sunlight is redirect it, and a good deal of that
 * still reaches the ground from elsewhere in the deck, so taking the marched
 * extinction at face value is far too dark.
 *
 * 0.08 is measured, not guessed. Sampling the map over the default cumulus
 * deck, the raw optical depth runs 0 to 30 with a median of 2 — so at 0.55
 * (the first guess) a third of the map pinned to zero and the rest to near it,
 * which is why cloud shadows arrived as one flat grade rather than shadows.
 * At 0.08 the deepest core passes a tenth of the beam and the distribution
 * spreads across the range: median 0.86, upper decile 0.43. Graded, which is
 * the whole point — a cloud dims the ground, it does not switch it off.
 *
 * It is a scale on the deck's REAL optical depth, not a replacement for it, so
 * a thunderstorm at four times the density still shadows four times as hard.
 */
const SHADOW_MAP_SIZE = 512;
const SHADOW_MARCH_STEPS = 12;
const SHADOW_DENSITY = 0.08;
/** Side of the world square the map covers, metres. */
const SHADOW_EXTENT = 24000;

/**
 * How far a night scene is exposed up, as a plain multiplier.
 *
 * A full moon is 1/400,000 of the sun, so a physically-reported moon renders
 * black at any exposure a daylight scene uses. Every night image anyone has
 * seen is pushed by roughly fifteen stops; this is that push, named, so it is
 * obvious that it is a camera decision and not a claim about the moon.
 * `moon().sunRatio` reports the true figure for a host that would rather do
 * its own.
 */
const MOON_NIGHT_GAIN = 6;

/** Everything `moon()` reads, with the fallbacks a preset may omit. */
export const MOON_DEFAULTS = {
  phase: 0,
  intensity: 1,
  angularSize: 0.0005,
  ambient: 0.015,
  discBrightness: 4,
  nightGain: MOON_NIGHT_GAIN,
};

/** Side of the base and of the erosion-detail noise volumes, texels. */
const BASE_VOLUME = 128;
const DETAIL_VOLUME = 32;

/* The weather map scales coverage by (0.35 + 1.30 * mass), so the densest
   regions reach full cover at a raw uniform value of ~0.606 and everything
   above ~0.65 is indistinguishable. State and presets therefore author
   coverage as 0..1 of the usable range — exactly what the UI slider shows —
   and it maps onto the raw shader value in one place, at uniform-push time. */
export const COVERAGE_RAW_MAX = 0.65;

/* ------------------------------------------------------------------ Sky --- */
export class SkySystem {
  /**
   * Either owns a renderer, or borrows the host's.
   *
   *   new SkySystem(canvas, onProgress)          // standalone, as before
   *   new SkySystem({ renderer, onProgress })    // embedded in a host engine
   *
   * The two hosts this exists for — the game's hand-written rAF loop and the
   * editor's React Three Fiber canvas — both already own a renderer, a camera
   * and the frame, and neither will surrender them. A library that constructs
   * its own WebGLRenderer can only ever paint its own canvas: it cannot draw
   * into the host's frame, its output cannot be reflected by anything, and two
   * contexts on one page do not share so much as a texture.
   *
   * Discriminated on `getContext` rather than on `isWebGLRenderer`, because the
   * legacy first argument is a canvas and a canvas is the thing that HAS a
   * context — it is a property of the argument we are given, not of the version
   * of three that happens to be installed.
   */
  constructor(arg, onProgress) {
    const options = arg && typeof arg.getContext === 'function' ? { canvas: arg } : arg || {};
    this.onProgress = options.onProgress || onProgress || (() => {});
    /*
     * How the bake gives the browser a turn between bands.
     *
     * requestAnimationFrame by default, which is right for a visible canvas —
     * it paces the bake against the compositor. But rAF does not fire in a
     * hidden tab, so a host that starts up backgrounded would wait forever for
     * a bake that never advances. A host can pass something that always runs.
     */
    this.yield = options.yield || (() => new Promise((r) => requestAnimationFrame(r)));

    if (options.renderer) {
      this.renderer = options.renderer;
      /*
       * Borrowed. Every global on it belongs to the host, so none of the
       * settings below are applied and every one this class touches per frame
       * is saved and restored — see `_saveState`.
       */
      this.ownsRenderer = false;
    } else {
      this.renderer = new THREE.WebGLRenderer({
        canvas: options.canvas, antialias: false, alpha: false,
        powerPreference: 'high-performance', stencil: false, depth: false,
      });
      this.ownsRenderer = true;
      this.renderer.autoClear = false;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    }

    this.gl2 = !!this.renderer.capabilities.isWebGL2;
    this.hdrType = THREE.HalfFloatType;

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(this.quadGeo, null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.time = 0;
    this.frame = 0;
    this.windOffset = new THREE.Vector2(0, 0);
    /* Scratch reused every frame — allocating these inside _pushUniforms put
       hundreds of objects a second on the heap for the GC to collect. */
    this._sunHoriz = new THREE.Vector3();
    this._viewAspect = 0;
    this._skyViewKey = '';
    this.evolution = 0;
    this.qualityKey = 'medium';
    this.renderScale = 1;
    /* Side of the block of history texels that one marched texel stands in
       for: 1 with no temporal amortisation. See quality.js. */
    this.block = blockSize(QUALITY.medium);
    this.temporal = this.block > 1;
    this.historyValid = false;
    this.histPing = true;
    this._historyView = null;

    this.camera = {
      position: new THREE.Vector3(0, 320, 0),
      yaw: -0.9, pitch: 0.06, fov: 62,
      right: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(),
    };
    this.prev = {
      position: new THREE.Vector3(0, 320, 0),
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      fwd: new THREE.Vector3(0, 0, 1),
      tanHalfFov: 0.6, aspect: 1.777,
      /* the wind offset and evolution the history was marched at — see the
         resolve pass */
      wind: new THREE.Vector2(0, 0), evolution: 0,
    };

    this.state = null;
    this.autoExposure = { enabled: true, key: 0.25, adaptationSpeed: 4, minExposure: 0.05, maxExposure: 4, compensation: 1 };
    this.post = { tonemapping: 'aces', bloom: { enabled: true, strength: 0.55, radius: 0.65, threshold: 1.6 } };
    this.adaptive = new AdaptiveScale(this);

    this._buildMaterials();
    this._buildTargets();
  }

  /* ------------------------------------------------------------ plumbing -- */
  _mat(fragParts, uniforms, defines) {
    return new THREE.ShaderMaterial({
      vertexShader: SH.vert,
      fragmentShader: fragParts.join('\n'),
      uniforms: uniforms || {},
      defines: defines || {},
      depthTest: false, depthWrite: false,
      precision: 'highp',
    });
  }

  _blitTo(target, material, viewport, options) {
    /*
     * Fenced individually when the renderer is borrowed.
     *
     * `render()` fences itself, but the noise bake does not run inside it: it
     * yields to requestAnimationFrame between bands, so its scissor and bound
     * target survive into the HOST's next frame. Symptom, measured: the water
     * preview stalled with a scissor left set across its capture pass. A blit
     * is cheap and this fence is four getters, so it is applied at the leaf
     * where every path already goes through.
     */
    const fence = this.ownsRenderer || this._fenced ? null : this._saveState();
    this.quad.material = material;
    /* `layer` is the slice of a 3D target (the noise bake); three takes it in
       the cube-face argument, and it is 0 for everything else. */
    this.renderer.setRenderTarget(target, (options && options.layer) || 0);
    /* Tell the driver the old contents are dead. autoClear is off and nothing
       here ever cleared, so every bind began a pass with load-action Load: a
       tile-based GPU faithfully reads the whole attachment back from memory
       before a pass that is about to overwrite every texel of it (~80 MB/frame
       at 1080p, most of it rtHdr). These passes are a true replace — no
       discard anywhere, gl_FragColor written on every path, and NoBlending
       because _mat leaves transparent false — so the loaded pixels could never
       have been read. Colour only; the targets carry no depth or stencil.

       Two exclusions. A scissored pass (the noise bake) must NOT clear: a
       load action is whole-attachment, so it cannot fold, and it would lower
       to a clear-draw that erases the bands already written beside it. And the
       default framebuffer is skipped — preserveDrawingBuffer is false, so the
       compositor already hands back an invalidated buffer each frame. */
    if (viewport) {
      /*
       * The rect is in TARGET texels; three's `setScissor` multiplies by the
       * renderer's pixel ratio before it reaches GL
       * (`WebGLRenderer.setScissor` -> `state.scissor(_scissor * _pixelRatio)`),
       * so it has to be divided out here or the bands land somewhere else.
       *
       * Above 1 this is invisible: the bands scale up, overlap, and their union
       * still covers the atlas, so every texel gets written by somebody. Below 1
       * they scale down and shrink away from the top of the target, and nothing
       * ever writes what they no longer reach. Measured at dpr 0.6 on the 2048x1024
       * base volume: rows ~615 upward stay at zero, which is slices 64-127 of the
       * 128^3 volume — half the cloud noise, absent, with the progress bar
       * reporting a completed bake and no error anywhere.
       *
       * That is not a hypothetical ratio. A host with an adaptive-resolution
       * governor drives the pixel ratio below 1 under load and re-bakes on a
       * weather change, so the failure arrives on the machines least able to
       * notice it.
       *
       * The division is exact rather than approximate: three rounds the product,
       * and `round(v / dpr * dpr)` recovers `v` for any finite dpr.
       */
      const dpr = this.renderer.getPixelRatio();
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(
        viewport[0] / dpr, viewport[1] / dpr, viewport[2] / dpr, viewport[3] / dpr,
      );
    } else if (target !== null && (!options || options.clear !== false)) {
      this.renderer.clear(true, false, false);
    }
    this.renderer.render(this.quadScene, this.quadCam);
    if (viewport) this.renderer.setScissorTest(false);
    if (fence) this._restoreState(fence);
  }

  /*
   * Everything this class changes on a renderer it does not own.
   *
   * The list is short on purpose and it is the whole list: the bound target,
   * autoClear, and the scissor. Missing one is not a subtle bug — the repo has
   * already recorded the version of it where a borrowed clear alpha painted a
   * whole game screen black.
   */
  _saveState() {
    const r = this.renderer;
    return {
      target: r.getRenderTarget(),
      activeCubeFace: r.getActiveCubeFace(),
      activeMipmapLevel: r.getActiveMipmapLevel(),
      autoClear: r.autoClear,
      scissorTest: r.getScissorTest(),
      scissor: r.getScissor(new THREE.Vector4()),
    };
  }

  _restoreState(saved) {
    const r = this.renderer;
    r.setRenderTarget(saved.target, saved.activeCubeFace, saved.activeMipmapLevel);
    r.autoClear = saved.autoClear;
    r.setScissorTest(saved.scissorTest);
    r.setScissor(saved.scissor);
  }

  /**
   * Point the sky's camera at a real three camera.
   *
   * Read out of the world matrix's columns rather than from yaw and pitch,
   * because a host camera can be rolled — and a REFLECTION camera is mirrored,
   * which is a left-handed basis that no yaw/pitch pair can express at all.
   * Both are exactly the cases this seam exists to serve.
   */
  setCameraFromThree(camera) {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    const c = this.camera;
    c.position.set(e[12], e[13], e[14]);
    c.right.set(e[0], e[1], e[2]).normalize();
    c.up.set(e[4], e[5], e[6]).normalize();
    /* three looks down its own -Z. */
    c.fwd.set(-e[8], -e[9], -e[10]).normalize();
    /* From the projection matrix, so a host's own FOV override is honoured. */
    this._hostTanHalfFov = 1 / p[5];
    this._hostAspect = p[5] / p[0];
    this.hostCamera = true;
  }

  _rt(w, h, opts) {
    const o = Object.assign({
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      format: THREE.RGBAFormat,
      type: this.hdrType,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    }, opts || {});
    return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), o);
  }

  /*
   * A cubic noise volume: a real 3D texture, repeating on every axis and
   * rendered into one layer at a time.
   *
   * Bytes, like the atlases these replace — four channels of noise in [0,1].
   * No mipmaps, deliberately: shrinking the base volume from 128^3 to 32^3
   * (8 MB to 128 KB) does not change the frame time, so the march is not
   * waiting on texture memory, and a mip chain would only blur the far deck.
   */
  _volume(size) {
    const rt = new THREE.WebGL3DRenderTarget(size, size, size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping;
    return rt;
  }

  /* ----------------------------------------------------------- materials -- */
  _buildMaterials() {
    const C = SH.common;

    this.matBakeBase = this._mat([C, SH.noiseCommon, SH.bakeBase], {
      uSlice: { value: 0 },
      uSeed: { value: 0 },
    });
    this.matBakeDetail = this._mat([C, SH.noiseCommon, SH.bakeDetail], {
      uSlice: { value: 0 },
      uSeed: { value: 0 },
    });
    this.matBakeWeather = this._mat([C, SH.noiseCommon, SH.bakeWeather], {
      uSeed: { value: 0 },
      uMainFreq: { value: 4 }, uMainAmp: { value: 1.32 },
      uDetailFreq: { value: 6 }, uDetailStrength: { value: 0.13 },
      uCoverageBias: { value: 0.26 },
    });

    this.matTransmittance = this._mat([C, SH.transmittance], {
      uRayleigh: { value: 1.32 }, uTurbidity: { value: 1.4 },
    });

    this.matSkyView = this._mat([C, SH.skyView], {
      uTransmittance: { value: null },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunHoriz: { value: new THREE.Vector3(1, 0, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uSunIntensity: { value: 7.81 },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uMoonColor: { value: new THREE.Color(0.7, 0.78, 0.95) },
      uMoonIntensity: { value: 1 },
      uCamAlt: { value: 300 },
      uRayleigh: { value: 1.32 }, uTurbidity: { value: 1.4 },
      uMieG: { value: 0.8 }, uMieStrength: { value: 0.19 },
      uMultiScatter: { value: 0.99 },
      uGroundAlbedo: { value: new THREE.Color(0.23, 0.23, 0.23) },
    });

    this.matCloudResolve = this._mat([C, SH.cloudResolve], {
      uSmall: { value: null }, uHistory: { value: null },
      uSmallTexel: { value: new THREE.Vector2() },
      uJitter: { value: new THREE.Vector2() },
      uHistoryValid: { value: 0 }, uBlend: { value: 0.09 },
      uBlock: { value: 2 }, uDrift: { value: new THREE.Vector3() },
      uCamPos: { value: new THREE.Vector3() },
      uCamRight: { value: new THREE.Vector3() },
      uCamUp: { value: new THREE.Vector3() },
      uCamFwd: { value: new THREE.Vector3() },
      uTanHalfFov: { value: 0.6 }, uAspect: { value: 1.777 },
      uPrevCamPos: { value: new THREE.Vector3() },
      uPrevRight: { value: new THREE.Vector3() },
      uPrevUp: { value: new THREE.Vector3() },
      uPrevFwd: { value: new THREE.Vector3() },
      uPrevTanHalfFov: { value: 0.6 }, uPrevAspect: { value: 1.777 },
      uAltitude: { value: 4000 }, uThickness: { value: 5200 },
    });

    this.matBright = this._mat([SH.bright], {
      uTex: { value: null }, uThreshold: { value: 1.6 },
    });
    this.matDown = this._mat([SH.downsample], {
      uTex: { value: null }, uTexel: { value: new THREE.Vector2() },
    });
    this.matUp = this._mat([SH.upsample], {
      uTex: { value: null }, uPrev: { value: null },
      uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.65 },
    });
    this.matLumaInit = this._mat([SH.lumaInit], { uTex: { value: null } });
    this.matLumaReduce = this._mat([SH.lumaReduce], { uTex: { value: null } });
    this.matAdapt = this._mat([SH.adapt], {
      uCurrent: { value: null }, uPrevious: { value: null },
      uSpeed: { value: 4 }, uDelta: { value: 0.016 },
    });
    /*
     * The straight copy, for a host that does its own tone mapping.
     *
     * `SH.blit` already existed and was referenced nowhere — this is exactly
     * what it is for.
     */
    this.matBlit = this._mat([SH.blit], {
      uTex: { value: null }, uAdapt: { value: null },
      uKey: { value: 0.25 }, uCompensation: { value: 1 },
      uMinExposure: { value: 0.05 }, uMaxExposure: { value: 4 },
      uAutoExposure: { value: 1 },
    });

    this.matFinal = this._mat([SH.common, SH.final], {
      uHdr: { value: null }, uBloom: { value: null }, uAdapt: { value: null },
      uBloomStrength: { value: 0.55 }, uBloomEnabled: { value: 1 },
      uKey: { value: 0.25 }, uCompensation: { value: 1 },
      uMinExposure: { value: 0.05 }, uMaxExposure: { value: 4 },
      uAutoExposure: { value: 1 }, uTonemap: { value: 1 },
      uHuePreserve: { value: 0 },
    });

    this.matClouds = null;
    this.matCloudShadow = null;
    this.matComposite = null;
    this.matGodrays = null;
    this._rebuildQualityMaterials();
  }

  _rebuildQualityMaterials() {
    const q = QUALITY[this.qualityKey];

    const cloudUniforms = (this.matClouds && this.matClouds.uniforms) || {
      uBaseNoise: { value: null }, uDetailNoise: { value: null },
      uWeather: { value: null }, uSkyView: { value: null },
      uCamPos: { value: new THREE.Vector3() },
      uCamRight: { value: new THREE.Vector3() },
      uCamUp: { value: new THREE.Vector3() },
      uCamFwd: { value: new THREE.Vector3() },
      uTanHalfFov: { value: 0.6 }, uAspect: { value: 1.777 },
      uMarchRes: { value: new THREE.Vector2(960, 540) },
      uJitter: { value: new THREE.Vector2() },
      uBlock: { value: 2 },
      uSunDir: { value: new THREE.Vector3() }, uSunHoriz: { value: new THREE.Vector3(1, 0, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) }, uSunIntensity: { value: 7.81 },
      uMoonDir: { value: new THREE.Vector3() },
      uMoonColor: { value: new THREE.Color(0.7, 0.78, 0.95) },
      uMoonIntensity: { value: 1 }, uMoonGain: { value: 0.65 },
      uSkyMultiScatter: { value: 1 },
      uTransmittance: { value: null }, uSunTintStrength: { value: 1 },
      uPainterly: { value: 0 }, uPainterlySteps: { value: 4 },
      uPainterlyEdge: { value: 0.12 }, uPainterlySaturation: { value: 0.5 },
      uAltitude: { value: 4000 }, uThickness: { value: 5200 },
      uDensity: { value: 0.019 }, uCoverage: { value: 0.49 },
      uHorizonCovStart: { value: 20000 }, uHorizonCovRamp: { value: 45000 },
      uHorizonCovAmount: { value: 0.12 },
      uEdgeSoftness: { value: 0.095 }, uEdgeSoftnessFalloff: { value: 1 },
      uWeatherScale: { value: 29000 }, uBaseScale: { value: 7500 },
      /* 0 is pow(x, 1) — a bit-exact identity, so every preset is unchanged. */
      uSpacing: { value: 0 },
      uErosionScaleMul: { value: 0.13 }, uBaseStrength: { value: 0.69 },
      uErosionBase: { value: 0.24 }, uErosionPeak: { value: 2.15 }, uErosionShape: { value: 1 },
      uErosionMaxDist: { value: 26000 },
      uBaseWeatherStrength: { value: 0.54 },
      uBaseWeatherHStart: { value: 0 }, uBaseWeatherHEnd: { value: 0.13 },
      uScatterAlbedo: { value: 1 }, uPowderStrength: { value: 0.7 },
      uAmbientIntensity: { value: 0.7 },
      uGroundBounce: { value: new THREE.Color(0.009, 0.015, 0.018) },
      uBaseShadowStrength: { value: 0.88 }, uBaseShadowHeight: { value: 0.13 },
      uPhaseG: { value: 0.8 },
      uWindOffset: { value: new THREE.Vector2() },
      uWindDir: { value: new THREE.Vector2(0, 1) },
      uWindSkew: { value: 1750 }, uEvolution: { value: 0 },
      uHorizonMeltStart: { value: 25000 }, uHorizonMeltEnd: { value: 45000 },
      uFogDensity: { value: 1.25 }, uFogFarStart: { value: 9100 }, uFogFarEnd: { value: 12600 },
      uHazeDensityScale: { value: 0.62 },
      uLightStepSize: { value: 25 }, uConeSpread: { value: 0.05 },
      uBaseStepSize: { value: 25 }, uStepConeFactor: { value: 1 },
      uMaxOpticalDepth: { value: 0.5 }, uDither: { value: 1 },
      uFrame: { value: 0 },
      /*
       * The shadow pass's own three, carried in the SHARED cloud uniforms.
       *
       * Shared rather than copied: the shadow material is handed this very
       * object, so every cloud setting reaches the ground for free and no
       * update path can move one without the other. Uniforms a program does
       * not declare are simply never uploaded, so the march ignores these.
       */
      uRegion: { value: new THREE.Vector3(-10000, -10000, 20000) },
      uGroundY: { value: 0 },
      uShadowDensity: { value: SHADOW_DENSITY },
    };
    if (this.matClouds) this.matClouds.dispose();
    this.matClouds = this._mat([SH.common, SH.volume, SH.cloudField, SH.clouds], cloudUniforms, {
      MAX_STEPS: q.steps, LIGHT_TAPS: q.lightTaps,
    });

    if (this.matCloudShadow) this.matCloudShadow.dispose();
    this.matCloudShadow = this._mat(
      [SH.common, SH.volume, SH.cloudField, SH.cloudShadow], cloudUniforms,
      { SHADOW_STEPS: SHADOW_MARCH_STEPS },
    );

    const godUniforms = (this.matGodrays && this.matGodrays.uniforms) || {
      uClouds: { value: null },
      uSunScreen: { value: new THREE.Vector2(0.5, 0.5) },
      uSunFront: { value: 0 },
      uGodSharpness: { value: 9.2 }, uGodExtinction: { value: 0 },
      uGodMaxDistance: { value: 1.1 },
    };
    if (this.matGodrays) this.matGodrays.dispose();
    this.matGodrays = this._mat([SH.common, SH.godrays], godUniforms, {
      GODRAY_STEPS: q.godRaySteps,
    });

    /* The composite pass owns the sky uniforms now that skyRadiance() is
       evaluated inline instead of in a separate full-res pass. */
    const compUniforms = (this.matComposite && this.matComposite.uniforms) || {
      uSkyView: { value: null }, uTransmittance: { value: null }, uWeather: { value: null },
      uCamPos: { value: new THREE.Vector3() },
      uCamRight: { value: new THREE.Vector3() },
      uCamUp: { value: new THREE.Vector3() },
      uCamFwd: { value: new THREE.Vector3() },
      uTanHalfFov: { value: 0.6 }, uAspect: { value: 1.777 },
      uSunDir: { value: new THREE.Vector3() }, uSunHoriz: { value: new THREE.Vector3(1, 0, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSunIntensity: { value: 7.81 }, uSunDiscSize: { value: 4e-4 },
      uMoonDir: { value: new THREE.Vector3() },
      uMoonColor: { value: new THREE.Color(0.7, 0.78, 0.95) },
      uMoonIntensity: { value: 1 }, uMoonSize: { value: 5e-4 },
      uMoonPhase: { value: 0.2 }, uMoonDiscBright: { value: 4 },
      uSkyMultiScatter: { value: 1 },
      uStarIntensity: { value: 0.3 }, uStarRotation: { value: 0 },
      uCirrusScale: { value: 35000 }, uCirrusStrength: { value: 0 },
      uHazeDensity: { value: 0 }, uHazeScale: { value: 40000 },
      uWindOffset: { value: new THREE.Vector2() },
      uTime: { value: 0 },
      uClouds: { value: null }, uGod: { value: null },
      uGodColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uGodStrength: { value: 0.34 }, uCosSunSpread: { value: 0 },
      uCloudsPresent: { value: 1 },
    };
    if (this.matComposite) this.matComposite.dispose();
    this.matComposite = this._mat([SH.common, SH.skyCore, SH.composite], compUniforms, {});
  }

  setQuality(key) {
    if (!QUALITY[key] || key === this.qualityKey) return;
    this.qualityKey = key;
    this.block = blockSize(QUALITY[key]);
    this.temporal = this.block > 1;
    this._rebuildQualityMaterials();
    this._bindNoise();
    this._w = this._h = -1;
    this.resize(this._viewW, this._viewH);
  }

  setTemporal(on) {
    if (on === this.temporal) return;
    this.temporal = on;
    this.block = on ? Math.max(2, blockSize(QUALITY[this.qualityKey])) : 1;
    this._w = this._h = -1;
    this.resize(this._viewW, this._viewH);
  }

  /* ------------------------------------------------------------- targets -- */
  _buildTargets() {
    const bytes = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType };
    this.rtBase = this._volume(BASE_VOLUME);
    this.rtDetail = this._volume(DETAIL_VOLUME);
    this.rtWeather = this._rt(512, 512, Object.assign({
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    }, bytes));
    /* Byte, not float: it stores a transmittance in [0,1] and one channel of
       it, so 8 bits is 1/255 of a stop and the map is 256 KB instead of 4 MB. */
    this.rtCloudShadow = this._rt(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE, bytes);
    this.rtTransmittance = this._rt(256, 64);
    this.rtSkyView = this._rt(200, 128);

    this.rtLuma32 = this._rt(32, 32);
    this.rtLuma1 = this._rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtAdaptA = this._rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtAdaptB = this._rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.adaptPing = true;
    this.adaptSeeded = false;
    /* LOCAL CHANGE — the 1x1 target a host reads the adapted luminance from. */
    this.adaptTarget = null;

    this._shadowReady = false;
    this.rtCloudMarch = null;
    this.rtCloudA = null;
    this.rtCloudB = null;
    this.rtGod = null;
    this.rtHdr = null;
    this.bloomDown = [];
    this.bloomUp = [];
    this.resize(this._viewW, this._viewH);
  }

  /**
   * Re-size the internal buffers.
   *
   * An embedded host passes its own drawing-buffer size, because `window` is
   * not the frame: the editor draws into a viewport beside a panel, and the
   * game's adaptive resolution changes the buffer without the window moving.
   */
  resize(width, height) {
    const dpr = this.renderer.getPixelRatio();
    /* Order matters: an explicit size wins, then the last one the host gave
       us, then the window, then a plain default. The last rung exists so the
       library does not REQUIRE a DOM — it is constructed in Node by its own
       tests, and a host that starts before it knows its viewport should get a
       buffer rather than a ReferenceError. */
    const hasWindow = typeof window !== 'undefined';
    const vw = width || this._viewW || (hasWindow ? window.innerWidth : 1280);
    const vh = height || this._viewH || (hasWindow ? window.innerHeight : 720);
    this._viewAspect = vw / vh;
    /* Remembered so the setters below can re-run the allocation at the SAME
       size. Calling resize() with no arguments falls back to `window`, which
       silently resizes an embedded host's buffers to the browser window — the
       editor's viewport is a panel, and the game's adaptive resolution moves
       the buffer without the window moving at all. */
    this._viewW = vw;
    this._viewH = vh;
    const w = Math.max(2, Math.round(vw * dpr * this.renderScale));
    const h = Math.max(2, Math.round(vh * dpr * this.renderScale));
    /* The host owns its canvas' size and pixel ratio — `adaptiveResolution` in
       the game, the R3F Canvas in the editor — and a library resizing it from
       underneath is how a resolution scaler ends up fighting itself. */
    if (this.ownsRenderer) this.renderer.setSize(vw, vh, false);
    if (this._w === w && this._h === h) return;
    this._w = w; this._h = h;

    const q = QUALITY[this.qualityKey];
    /* A whole number of blocks each way. The resolve finds the marched texel
       a history texel belongs to by position, so a history buffer that is not
       a multiple of the block puts the blocks near the far edges one texel
       out of step with the march that filled them. */
    const n = this.block;
    const cw = n * Math.ceil(Math.max(2, Math.round(w * q.cloudScale)) / n);
    const ch = n * Math.ceil(Math.max(2, Math.round(h * q.cloudScale)) / n);

    [this.rtCloudMarch, this.rtCloudA, this.rtCloudB, this.rtGod, this.rtHdr]
      .forEach(rt => rt && rt.dispose());
    this.bloomDown.forEach(rt => rt.dispose());
    this.bloomUp.forEach(rt => rt.dispose());

    /* Nearest on the march buffer: each of its texels is one exact sub-position
       of the history grid, so filtering it would smear the detail away. */
    this.rtCloudMarch = this._rt(cw / n, ch / n, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.cloudW = cw;
    this.cloudH = ch;

    if (this.temporal) {
      this.rtCloudA = this._rt(cw, ch);
      this.rtCloudB = this._rt(cw, ch);
    } else {
      this.rtCloudA = null;
      this.rtCloudB = null;
    }
    this.historyValid = false;

    this.rtGod = this._rt(w * 0.25, h * 0.25);
    this.rtHdr = this._rt(w, h);

    /* Emptied here, built by `_ensureBloom` when a frame first blooms. */
    this.bloomDown = [];
    this.bloomUp = [];
  }

  /*
   * The bloom pyramid, allocated the first time a frame actually uses it.
   *
   * It is the library's own post chain that blooms, and an embedded host
   * renders with `post: false` for the whole of its life: it was handed nine
   * half-float buffers, from half the frame down, on every resize and never
   * drew to one of them. Returns false for a tier with no levels at all.
   */
  _ensureBloom() {
    if (this.bloomDown.length) return true;
    const levels = QUALITY[this.qualityKey].bloomLevels;
    let bw = this._w * 0.5, bh = this._h * 0.5;
    for (let i = 0; i < levels; i++) {
      this.bloomDown.push(this._rt(bw, bh));
      if (i < levels - 1) this.bloomUp.push(this._rt(bw, bh));
      bw = Math.max(2, bw * 0.5);
      bh = Math.max(2, bh * 0.5);
    }
    return levels > 0;
  }

  setRenderScale(scale) {
    this.renderScale = clamp(scale, 0.25, 2);
    this._w = this._h = -1;
    this.resize(this._viewW, this._viewH);
  }

  /* ------------------------------------------------------------- bakery --- */
  _bindNoise() {
    const u = this.matClouds.uniforms;
    u.uBaseNoise.value = this.rtBase.texture;
    u.uDetailNoise.value = this.rtDetail.texture;
    u.uWeather.value = this.rtWeather.texture;
    u.uSkyView.value = this.rtSkyView.texture;
    u.uTransmittance.value = this.rtTransmittance.texture;
    const c = this.matComposite.uniforms;
    c.uWeather.value = this.rtWeather.texture;
    c.uTransmittance.value = this.rtTransmittance.texture;
    c.uSkyView.value = this.rtSkyView.texture;
    this.matSkyView.uniforms.uTransmittance.value = this.rtTransmittance.texture;
  }

  /* The 128^3 base volume is ~2M pixels of 3-octave worley — bake it a band
     of layers at a time across frames, so the tab stays responsive and the
     loader can advance. */
  async bake(seed) {
    const bands = 8, per = BASE_VOLUME / bands;
    this.matBakeBase.uniforms.uSeed.value = seed;
    for (let i = 0; i < bands; i++) {
      if (this._disposed) return;
      for (let z = i * per; z < (i + 1) * per; z++) {
        this.matBakeBase.uniforms.uSlice.value = (z + 0.5) / BASE_VOLUME;
        this._blitTo(this.rtBase, this.matBakeBase, null, { layer: z });
      }
      this.onProgress(0.1 + 0.55 * (i + 1) / bands, 'Baking cloud volume');
      await this.yield();
    }
    if (this._disposed) return;
    this.matBakeDetail.uniforms.uSeed.value = seed;
    for (let z = 0; z < DETAIL_VOLUME; z++) {
      this.matBakeDetail.uniforms.uSlice.value = (z + 0.5) / DETAIL_VOLUME;
      this._blitTo(this.rtDetail, this.matBakeDetail, null, { layer: z });
    }
    this.onProgress(0.72, 'Baking erosion detail');
    await this.yield();

    if (this._disposed) return;
    this.bakeWeather(seed);
    this.onProgress(0.8, 'Generating weather');
    this._bindNoise();
  }

  bakeWeather(seed) {
    const n = this.state ? this.state.noise.weather.profile : null;
    const u = this.matBakeWeather.uniforms;
    u.uSeed.value = seed;
    if (n) {
      u.uMainFreq.value = n.mainMass.frequency;
      u.uMainAmp.value = n.mainMass.amplitude;
      u.uDetailFreq.value = n.detail.frequency;
      u.uDetailStrength.value = n.detail.strength;
      u.uCoverageBias.value = n.coverage;
    }
    this._blitTo(this.rtWeather, this.matBakeWeather);
    this.historyValid = false;
  }

  /* --------------------------------------------------------------- state -- */
  /* opts.applyCamera: move the camera to the preset's authored viewpoint.
     Default on, because a look is composed against a view — the sunset is
     framed on the sun, the night on the moon. Hosts that own their camera
     (the game flies an aircraft) pass false and keep the rest of the look. */
  applyPreset(preset, opts) {
    this.state = JSON.parse(JSON.stringify(preset));
    /* exposure is part of the look — half of what makes a sunset read as one */
    this.autoExposure.compensation = this.state.atmosphere.exposure ?? 1;
    this.transmittanceDirty = true;
    this.historyValid = false;
    this.bakeWeather(this._seed || 0);
    /* time.time is the authoritative preset field: loading behaves exactly
       like dragging the Time of day slider to it. A preset's stored sun
       angles are the derived values, never read back. */
    this.setTimeOfDay(this.state.time.time);
    if (!opts || opts.applyCamera !== false) this.applyPresetCamera();
  }

  applyPresetCamera() {
    const c = this.state && this.state.camera;
    if (!c) return;
    this.camera.position.set(c.x, c.y, c.z);
    this.camera.yaw = c.yaw;
    this.camera.pitch = c.pitch;
    this.camera.fov = c.fov;
    this.historyValid = false;
  }

  /* Point the camera at the sun (or the moon after dark), which is how every
     preset's viewpoint is authored — see aimAt in the panel's Camera group. */
  aimAtKeyLight() {
    const s = this.state;
    if (!s) return;
    const night = s.sun.elevation < -2;
    const elevation = night ? -s.sun.elevation + 8 : s.sun.elevation;
    const azimuth = night ? s.sun.azimuth + 195 : s.sun.azimuth;
    this.camera.yaw = azimuth * DEG;
    this.camera.pitch = clamp(elevation * DEG, -1.35, 1.45);
    this.historyValid = false;
  }

  /* A JSON-safe copy of the look, camera included — the preset-authoring
     round trip. tools/copy-preset-fields.mjs --json eats this directly. */
  captureState() {
    const out = JSON.parse(JSON.stringify(this.state));
    delete out.quality;              // session march config, not part of a look
    out.atmosphere.exposure = this.autoExposure.compensation;
    const c = this.camera;
    /* Yaw accumulates without bound as you drag, so a captured view can read
       10.65 rad — the same direction, but off the end of the heading slider.
       Wrapped to (-PI, PI] it round-trips through the panel unchanged. */
    const TAU = Math.PI * 2;
    const yaw = c.yaw - TAU * Math.floor((c.yaw + Math.PI) / TAU);
    out.camera = {
      x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(1), z: +c.position.z.toFixed(1),
      yaw: +yaw.toFixed(4), pitch: +c.pitch.toFixed(4), fov: c.fov,
    };
    return out;
  }

  setTimeOfDay(t) {
    this.timeOfDay = clamp(t, 0, 1);
    const s = this.state;
    s.time.time = this.timeOfDay;
    const sun = sunFromTime(this.timeOfDay, s.time.latitude);
    s.sun.elevation = sun.elevation;
    /* time.azimuth rotates the whole sun path, so a preset keeps its authored
       compass bearing while time of day moves the sun along that path. */
    s.sun.azimuth = sun.azimuth + (s.time.azimuth || 0);
  }

  /* -------------------------------------------------------------- update -- */
  update(dt) {
    const s = this.state;
    if (!s) return;
    this.time += dt;
    this.frame++;

    const w = s.cloud.wind;
    const rad = w.heading * DEG;
    this.windOffset.x += Math.sin(rad) * w.speed * dt;
    this.windOffset.y += Math.cos(rad) * w.speed * dt;
    this.evolution += w.evolutionSpeed * dt * 0.02;

    if (s.time.autoAdvanceSecondsPerDay > 0) {
      this.setTimeOfDay((this.timeOfDay + dt / s.time.autoAdvanceSecondsPerDay) % 1);
    }

    this.sunDir = dirFromAngles(s.sun.elevation, s.sun.azimuth);
    this.moonDir = dirFromAngles(-s.sun.elevation + 8, s.sun.azimuth + 195);

    /*
     * Only when nobody has handed us a real camera.
     *
     * `setCameraFromThree` already wrote the full basis out of a world matrix,
     * and re-deriving it from yaw and pitch here would silently flatten the two
     * things that matrix carries and those two angles cannot: roll, and the
     * mirrored basis of a reflection camera.
     */
    const c = this.camera;
    if (!this.hostCamera) {
      const cp = Math.cos(c.pitch);
      c.fwd.set(cp * Math.sin(c.yaw), Math.sin(c.pitch), cp * Math.cos(c.yaw)).normalize();
      c.right.crossVectors(c.fwd, new THREE.Vector3(0, 1, 0)).normalize();
      c.up.crossVectors(c.right, c.fwd).normalize();
    }
  }

  _writeSkyUniforms(k, sun, moon, sunHoriz, skyMS) {
    const s = this.state;
    const c = this.camera;
    k.uCamPos.value.copy(c.position);
    k.uCamRight.value.copy(c.right);
    k.uCamUp.value.copy(c.up);
    k.uCamFwd.value.copy(c.fwd);
    k.uTanHalfFov.value = this._tanHalf;
    k.uAspect.value = this._aspect;
    k.uSunDir.value.copy(this.sunDir);
    k.uSunHoriz.value.copy(sunHoriz);
    k.uSunColor.value.setRGB(sun.color[0], sun.color[1], sun.color[2]);
    k.uSunIntensity.value = sun.intensity;
    k.uSunDiscSize.value = sun.discSize;
    k.uMoonDir.value.copy(this.moonDir);
    k.uMoonColor.value.setRGB(moon.color[0], moon.color[1], moon.color[2]);
    k.uMoonIntensity.value = moon.intensity;
    k.uMoonSize.value = moon.angularSize;
    k.uMoonPhase.value = moon.phase;
    k.uMoonDiscBright.value = moon.discBrightness;
    k.uSkyMultiScatter.value = skyMS;
    k.uStarIntensity.value = s.nightSky.intensity;
    k.uStarRotation.value = this.timeOfDay * Math.PI * 2;
    k.uCirrusScale.value = s.cloud.cirrus.scale;
    k.uCirrusStrength.value = s.cloud.cirrus.strength;
    k.uHazeDensity.value = s.cloud.haze.density;
    k.uHazeScale.value = s.cloud.haze.scale;
    k.uWindOffset.value.copy(this.windOffset);
    k.uTime.value = this.time;
  }

  _pushUniforms(dt) {
    const s = this.state;
    const c = this.camera;
    /* Aspect comes from the size resize() already computed. Reading
       window.innerWidth here forced a synchronous style-and-layout flush every
       frame, from inside the render path, behind a panel of ~50 controls. */
    /* A host camera carries both in its projection matrix, including any
       override the host applied after setting `fov`. */
    this._aspect = this.hostCamera
      ? this._hostAspect
      : this._viewAspect || (this._viewW && this._viewH ? this._viewW / this._viewH : 16 / 9);
    this._tanHalf = this.hostCamera ? this._hostTanHalfFov : Math.tan(c.fov * DEG * 0.5);

    const sunHoriz = this._sunHoriz.set(this.sunDir.x, 0, this.sunDir.z);
    if (sunHoriz.lengthSq() < 1e-8) sunHoriz.set(1, 0, 0);
    sunHoriz.normalize();

    const a = s.atmosphere;
    const sun = s.sun;
    const moon = s.time.moon;
    const skyMS = Math.max(0.05, a.skyMultipleScattering || 1);

    if (this.transmittanceDirty ||
        this._lastRayleigh !== a.rayleigh || this._lastTurbidity !== a.turbidity) {
      const tu = this.matTransmittance.uniforms;
      tu.uRayleigh.value = a.rayleigh;
      tu.uTurbidity.value = a.turbidity;
      this._blitTo(this.rtTransmittance, this.matTransmittance);
      this._lastRayleigh = a.rayleigh;
      this._lastTurbidity = a.turbidity;
      this.transmittanceDirty = false;
    }

    const sv = this.matSkyView.uniforms;
    sv.uSunDir.value.copy(this.sunDir);
    sv.uSunHoriz.value.copy(sunHoriz);
    sv.uSunColor.value.setRGB(sun.color[0], sun.color[1], sun.color[2]);
    sv.uSunIntensity.value = sun.intensity;
    sv.uMoonDir.value.copy(this.moonDir);
    sv.uMoonColor.value.setRGB(moon.color[0], moon.color[1], moon.color[2]);
    sv.uMoonIntensity.value = moon.intensity;
    /*
     * Quantised to 25 m, and that is what keeps the cache a cache.
     *
     * The key below includes this value, so any host that renders from more
     * than one camera per frame re-bakes the LUT on every one of them: a
     * mirrored reflection camera at y = -11 clamps to 1 while the real one
     * sits at 11, and the key alternates 11, 1, 11, 1 forever. That is a
     * 32-step two-light raymarch running twice a frame to produce a result the
     * comment below correctly says never changes while you pan.
     *
     * Atmospheric scattering varies over kilometres of altitude, so 25 m
     * buckets are far below anything visible and turn a per-frame re-bake back
     * into the almost-never it was designed to be.
     */
    sv.uCamAlt.value = Math.max(1, Math.round(Math.max(c.position.y, 1) / 25) * 25);
    sv.uRayleigh.value = a.rayleigh;
    sv.uTurbidity.value = a.turbidity;
    sv.uMieG.value = a.mieDirectionalG;
    sv.uMieStrength.value = a.mieScatteringStrength;
    sv.uMultiScatter.value = a.multipleScattering;
    sv.uGroundAlbedo.value.setRGB(a.groundAlbedo[0], a.groundAlbedo[1], a.groundAlbedo[2]);

    /* The sky-view LUT is a 32-step, two-light atmospheric raymarch, and it was
       re-run every frame for a bit-identical result: nothing it reads changes
       while you pan, and in a preset that is not advancing time, nothing it
       reads changes at all. The transmittance LUT beside it already had this
       check; this one never got it. Keyed on exactly its own inputs — camera
       ALTITUDE matters but heading does not, which is why panning is free. */
    this._skyViewDirty = this._skyViewKey !== (this._skyViewKey = [
      this.sunDir.x, this.sunDir.y, this.sunDir.z,
      this.moonDir.x, this.moonDir.y, this.moonDir.z,
      sun.color[0], sun.color[1], sun.color[2], sun.intensity,
      moon.color[0], moon.color[1], moon.color[2], moon.intensity,
      sv.uCamAlt.value, a.rayleigh, a.turbidity, a.mieDirectionalG,
      a.mieScatteringStrength, a.multipleScattering,
      a.groundAlbedo[0], a.groundAlbedo[1], a.groundAlbedo[2],
    ].join(','));

    this._writeSkyUniforms(this.matComposite.uniforms, sun, moon, sunHoriz, skyMS);

    const cl = this.matClouds.uniforms;
    cl.uCamPos.value.copy(c.position);
    cl.uCamRight.value.copy(c.right);
    cl.uCamUp.value.copy(c.up);
    cl.uCamFwd.value.copy(c.fwd);
    cl.uTanHalfFov.value = this._tanHalf;
    cl.uAspect.value = this._aspect;
    cl.uMarchRes.value.set(this.cloudW, this.cloudH);
    cl.uBlock.value = this.block;
    const order = BLOCK_ORDER[this.block];
    const j = order[this.frame % order.length];
    cl.uJitter.value.set(j[0], j[1]);
    cl.uSunDir.value.copy(this.sunDir);
    cl.uSunHoriz.value.copy(sunHoriz);
    cl.uSunColor.value.copy(sv.uSunColor.value);
    cl.uSunIntensity.value = sun.intensity;
    cl.uMoonDir.value.copy(this.moonDir);
    cl.uMoonColor.value.copy(sv.uMoonColor.value);
    cl.uMoonIntensity.value = moon.intensity;
    cl.uSkyMultiScatter.value = skyMS;
    /* how much the atmosphere reddens the light reaching the deck — 1 is
       physical, lower it to keep clouds neutral under a low sun */
    cl.uSunTintStrength.value = s.cloud.lighting.sunTintStrength ?? 1;

    /* Painterly is a style layer over whatever the preset says, so it reads
       through a default rather than requiring every look to carry one. */
    const st = s.cloud.style || {};
    cl.uPainterly.value = st.painterly ?? 0;
    cl.uPainterlySteps.value = st.painterlySteps ?? 4;
    cl.uPainterlyEdge.value = st.painterlyEdge ?? 0.12;
    cl.uPainterlySaturation.value = st.painterlySaturation ?? 0.5;

    const sh = s.cloud.shape, li = s.cloud.lighting, wi = s.cloud.wind, fd = s.cloud.fade;
    cl.uAltitude.value = sh.altitude;
    cl.uThickness.value = sh.thickness;
    cl.uDensity.value = sh.density;
    cl.uCoverage.value = sh.coverage * COVERAGE_RAW_MAX;
    cl.uHorizonCovStart.value = sh.horizonCoverageStart;
    cl.uHorizonCovRamp.value = sh.horizonCoverageRamp;
    cl.uHorizonCovAmount.value = sh.horizonCoverageAmount;
    cl.uEdgeSoftness.value = sh.edgeSoftness;
    cl.uEdgeSoftnessFalloff.value = sh.edgeSoftnessFalloff;
    cl.uWeatherScale.value = sh.weatherScale;
    cl.uSpacing.value = sh.spacing ?? 0;
    cl.uBaseScale.value = sh.baseScale;
    cl.uErosionScaleMul.value = sh.erosionScaleBaseMultiplier;
    cl.uBaseStrength.value = sh.baseStrength;
    cl.uErosionBase.value = sh.erosionStrengthBase;
    cl.uErosionPeak.value = sh.erosionStrengthPeak;
    cl.uErosionShape.value = sh.erosionShape;
    cl.uBaseWeatherStrength.value = sh.baseWeatherStrength;
    cl.uBaseWeatherHStart.value = sh.baseWeatherHeightStart;
    cl.uBaseWeatherHEnd.value = sh.baseWeatherHeightEnd;
    cl.uScatterAlbedo.value = li.scatteringAlbedo;
    cl.uPowderStrength.value = li.powderStrength;
    cl.uAmbientIntensity.value = li.ambientIntensity;
    cl.uGroundBounce.value.setRGB(li.groundBounceAlbedo[0], li.groundBounceAlbedo[1], li.groundBounceAlbedo[2]);
    cl.uBaseShadowStrength.value = li.baseShadowStrength;
    cl.uBaseShadowHeight.value = li.baseShadowHeight;
    cl.uMoonGain.value = li.moonGain;
    cl.uPhaseG.value = a.mieDirectionalG;
    cl.uWindOffset.value.copy(this.windOffset);
    cl.uWindDir.value.set(Math.sin(wi.heading * DEG), Math.cos(wi.heading * DEG));
    cl.uWindSkew.value = wi.skew;
    cl.uEvolution.value = this.evolution;
    cl.uHorizonMeltStart.value = fd.horizonMeltStart;
    cl.uHorizonMeltEnd.value = fd.horizonMeltEnd;
    cl.uHazeDensityScale.value = fd.hazeDensityScale;
    cl.uFogDensity.value = a.fogDensity;
    cl.uFogFarStart.value = a.fogFarFadeStart;
    cl.uFogFarEnd.value = a.fogFarFadeEnd;
    cl.uFrame.value = this.frame % 64;

    const march = s.quality && s.quality.cloudMarch ? s.quality.cloudMarch : null;
    cl.uLightStepSize.value = march ? march.lightStepSize : 25;
    cl.uConeSpread.value = march ? march.lightConeSpread : 0.05;
    cl.uBaseStepSize.value = march ? march.baseStepSize : 25;
    cl.uStepConeFactor.value = march ? march.stepConeFactor : 1;
    cl.uMaxOpticalDepth.value = march ? march.maxOpticalDepthPerStep : 0.5;
    cl.uDither.value = march ? march.ditherStrength : 1;
    /* erosion detail is invisible long before the melt distance */
    cl.uErosionMaxDist.value = Math.max(12000, fd.horizonMeltStart * 0.9);

    const rs = this.matCloudResolve.uniforms;
    rs.uJitter.value.set(j[0], j[1]);
    rs.uBlock.value = this.block;
    /* How fast a texel that is NOT this frame's turn follows the low-res
       march. 0.09 is the original figure, for a 2x2 block where a texel waits
       three frames between its own turns; a larger block waits longer, and at
       the same rate would have drifted most of the way to its neighbours'
       values by the time its turn came round — blur. The exponent keeps what
       a texel still holds of its own sample at its next turn the same
       (0.91 cubed) whatever the block. */
    rs.uBlend.value = 1 - Math.pow(1 - 0.09, 3 / Math.max(3, this.block * this.block - 1));
    /* How far the cloud shapes have travelled since the history was marched,
       in metres. Sideways with the wind; and DOWN with the evolution, which
       the field implements as a slide of the base volume along its own
       vertical (sp.y += uEvolution * 0.02, in units of uBaseScale) — at the
       presets' rates that is the faster of the two by some way. */
    rs.uDrift.value.set(
      this.windOffset.x - this.prev.wind.x,
      (this.evolution - this.prev.evolution) * 0.02 * sh.baseScale,
      this.windOffset.y - this.prev.wind.y,
    );
    rs.uSmallTexel.value.set(1 / this.rtCloudMarch.width, 1 / this.rtCloudMarch.height);
    rs.uCamPos.value.copy(c.position);
    rs.uCamRight.value.copy(c.right);
    rs.uCamUp.value.copy(c.up);
    rs.uCamFwd.value.copy(c.fwd);
    rs.uTanHalfFov.value = this._tanHalf;
    rs.uAspect.value = this._aspect;
    rs.uPrevCamPos.value.copy(this.prev.position);
    rs.uPrevRight.value.copy(this.prev.right);
    rs.uPrevUp.value.copy(this.prev.up);
    rs.uPrevFwd.value.copy(this.prev.fwd);
    rs.uPrevTanHalfFov.value = this.prev.tanHalfFov;
    rs.uPrevAspect.value = this.prev.aspect;
    rs.uAltitude.value = sh.altitude;
    rs.uThickness.value = sh.thickness;
    rs.uHistoryValid.value = this.historyValid ? 1 : 0;

    /* god rays follow whichever body is above the horizon */
    const gr = s.godRays;
    const useMoon = this.sunDir.y < -0.02;
    const body = useMoon ? this.moonDir : this.sunDir;
    const z = body.dot(c.fwd);
    const gu = this.matGodrays.uniforms;
    const co = this.matComposite.uniforms;
    gu.uSunFront.value = z > 0.05 ? 1 : 0;
    if (z > 0.05) {
      gu.uSunScreen.value.set(
        (body.dot(c.right) / (z * this._tanHalf * this._aspect)) * 0.5 + 0.5,
        (body.dot(c.up) / (z * this._tanHalf)) * 0.5 + 0.5
      );
    }
    gu.uGodSharpness.value = gr.sharpness;
    gu.uGodExtinction.value = gr.extinction;
    gu.uGodMaxDistance.value = 1.1;
    co.uGodColor.value.copy(useMoon ? sv.uMoonColor.value : sv.uSunColor.value);
    co.uGodStrength.value = gr.enabled ? gr.strength * (useMoon ? gr.moonGodRayScale : 1) * 0.5 : 0;
    co.uCosSunSpread.value = clamp(z, 0, 1);

    /* Skip the god-ray pass whenever the composite provably cannot use its
       output — roughly half of all viewing directions in free look. The bar is
       z <= 0, not the shader's own z <= 0.05 cutoff: between the two the pass
       writes zeroes but uCosSunSpread is still slightly positive, so skipping
       there would let a stale buffer leak back in. At z <= 0 the composite
       multiplies by exactly 0 and the frame is bit-identical. */
    this._godNeeded = co.uGodStrength.value > 0 && z > 0;

    /* Can any pixel see the deck at all?

       Below the deck, a ray either climbs to the cloud shell (which wraps the
       planet, so every upward ray reaches it) or hits the ground first. The
       per-fragment march already knows this — it early-outs when the ground
       occludes — but it pays a fragment, three ray/sphere solves and a full
       march-resolution pass to find out, plus the resolve and composite after
       it. When the WHOLE frustum is below the horizon there is nothing to
       find out, and a flight sim looking down at terrain is exactly that case.

       The bound is deliberately conservative: the steepest ray in a frustum is
       at most the forward elevation plus the half-DIAGONAL field of view, so
       this can only ever under-claim. Getting it wrong in the other direction
       would drop clouds that should be on screen.

       Only applies below the deck. From inside or above it, rays pointing down
       hit the deck's top surface, which the march handles and this cannot. */
    const camAlt = Math.max(c.position.y, 1);
    let cloudsInView = true;
    if (camAlt < sh.altitude) {
      const halfDiagFov = Math.atan(this._tanHalf * Math.sqrt(1 + this._aspect * this._aspect));
      const fwdElev = Math.asin(clamp(c.fwd.y, -1, 1));
      const maxSinElev = Math.sin(Math.min(Math.PI / 2, fwdElev + halfDiagFov));
      const R = 6360000;   // R_GROUND, as in the shader
      const horizonSin = -Math.sqrt(camAlt * (2 * R + camAlt)) / (R + camAlt);
      cloudsInView = maxSinElev > horizonSin;
    }
    /* Coming back into view starts from a history buffer that stopped being
       updated, so it has to be thrown away rather than reprojected. */
    if (cloudsInView && !this._cloudsInView) this.historyValid = false;
    this._cloudsInView = cloudsInView;
    co.uCloudsPresent.value = cloudsInView ? 1 : 0;
    /* God rays read the cloud buffer's alpha. With no march there is no buffer
       to read, and stale alpha of 1 would paint full-strength shafts. Zeroing
       the strength as well as skipping the pass matters: the composite adds
       rtGod whenever uGodStrength is positive, so leaving it set would blend a
       stale buffer into a frame whose god-ray pass never ran. Physically it is
       also just right — shafts are cloud shadows, and there are no clouds. */
    if (!cloudsInView) {
      this._godNeeded = false;
      co.uGodStrength.value = 0;
    }

    const fu = this.matFinal.uniforms;
    fu.uBloomStrength.value = this.post.bloom.strength;
    fu.uBloomEnabled.value = this.post.bloom.enabled ? 1 : 0;
    fu.uKey.value = this.autoExposure.key;
    fu.uCompensation.value = this.autoExposure.compensation;
    fu.uMinExposure.value = this.autoExposure.minExposure;
    fu.uMaxExposure.value = this.autoExposure.maxExposure;
    fu.uAutoExposure.value = this.autoExposure.enabled ? 1 : 0;
    fu.uTonemap.value = this.post.tonemapping === 'aces' ? 1 : 0;
    /* Part of the look, not the machine: how much a bright cloud keeps its
       colour instead of walking toward white. */
    fu.uHuePreserve.value = a.huePreservation ?? 0;
    this.matBright.uniforms.uThreshold.value = this.post.bloom.threshold;
    this.matUp.uniforms.uRadius.value = this.post.bloom.radius;
    this.matAdapt.uniforms.uSpeed.value = this.autoExposure.adaptationSpeed;
    this.matAdapt.uniforms.uDelta.value = this.adaptSeeded ? dt : 10;
  }

  /* -------------------------------------------------------------- render -- */
  /**
   * Draw one frame of sky.
   *
   *   render(dt)                                   // standalone: to the screen
   *   render(dt, { camera, target })               // embedded: from the host's
   *                                                // camera, into its target
   *
   * `camera` is a real three camera; `target` is `null` for the screen or any
   * render target. Every renderer global this touches is restored on the way
   * out, including on an exception, so a host's frame is never left with the
   * sky's scissor or bound target still set.
   */
  render(dt, options) {
    if (!this.state) return;
    if (options && options.camera) this.setCameraFromThree(options.camera);

    /*
     * The temporal resolve reprojects this march against the last one, using
     * the last one's camera basis — which is only meaningful if both came from
     * the SAME view. There is one history pair and one `prev` basis, so a host
     * that renders a second view (a mirrored reflection, a cubemap face) had
     * each pass reprojecting the other's: mirrored pixels blended into upright
     * ones, and the 4x amortisation saving defeated in both directions.
     *
     * Invalidating on the switch rather than keeping a history pair per view:
     * a second pair is 37 MB and the second view is usually cheap or absent,
     * so the frame after a switch simply falls back to the fresh march — which
     * is exactly what `historyValid = false` already means everywhere else.
     */
    const view = (options && options.view) || 'default';
    if (view !== this._historyView) {
      this._historyView = view;
      this.historyValid = false;
    }
    this._outputTarget = options && 'target' in options ? options.target : null;
    /*
     * `post: false` — the host tone maps, and this must not.
     *
     * my-water captures its scene into a LINEAR HDR target and applies ACES
     * exactly once at present time. Writing a tone-mapped, gamma-encoded sky
     * into that buffer maps it twice and encodes it into a buffer that is
     * defined to be linear. The sky came out visibly flat and no exposure
     * setting could fix it, because the error is in the pipeline.
     *
     * `clouds: false` takes the branch that already exists for a frame with
     * nothing in the deck — it skips the march, the temporal resolve and the
     * god rays, and the composite is told not to sample the cloud buffer.
     */
    this._postEnabled = !options || options.post !== false;
    this._cloudsEnabled = !options || options.clouds !== false;
    /*
     * `present: false`, with `post: false` — stop at the HDR buffer.
     *
     * The linear path ends by copying that buffer, times the exposure, into
     * the host's target: a full pass over the host's frame, and a render pass
     * of its own on what is usually the host's largest attachment. A host
     * that draws the sky as part of its scene (a quad at the far plane, depth
     * tested, so the pixels its geometry covers cost nothing) wants the
     * buffer, not the copy — and without this it has to hand over a one-pixel
     * target to throw the copy away. `output()` is what it reads instead.
     */
    this._present = !options || options.present !== false;

    const saved = this.ownsRenderer ? null : this._saveState();
    if (saved) {
      this.renderer.autoClear = false;
      /* One fence for the whole pass — the leaf blits must not each restore
         the host's target between the twenty of them. */
      this._fenced = true;
    }
    try {
      this._render(dt);
    } finally {
      if (saved) {
        this._fenced = false;
        this._restoreState(saved);
      }
    }
  }

  _render(dt) {
    this._pushUniforms(dt);
    const r = this.renderer;

    if (this._skyViewDirty) this._blitTo(this.rtSkyView, this.matSkyView);

    /* Nothing in frame can reach the deck — skip the march, the resolve and
       the god rays entirely. The composite is told not to sample the cloud
       buffer (uCloudsPresent), so its stale contents never matter. */
    if (!this._cloudsInView || !this._cloudsEnabled) {
      this._blitTo(this.rtHdr, this.matComposite);
      this._postChain();
      this._rememberCamera();
      return;
    }

    this._blitTo(this.rtCloudMarch, this.matClouds);

    let cloudTex;
    if (this.temporal) {
      const src = this.histPing ? this.rtCloudA : this.rtCloudB;
      const dst = this.histPing ? this.rtCloudB : this.rtCloudA;
      const rs = this.matCloudResolve.uniforms;
      rs.uSmall.value = this.rtCloudMarch.texture;
      rs.uHistory.value = src.texture;
      this._blitTo(dst, this.matCloudResolve);
      cloudTex = dst.texture;
      this.histPing = !this.histPing;
      this.historyValid = true;
    } else {
      cloudTex = this.rtCloudMarch.texture;
    }

    const co = this.matComposite.uniforms;
    if (this._godNeeded) {
      this.matGodrays.uniforms.uClouds.value = cloudTex;
      this._blitTo(this.rtGod, this.matGodrays);
    }
    co.uClouds.value = cloudTex;
    co.uGod.value = this.rtGod.texture;
    this._blitTo(this.rtHdr, this.matComposite);

    this._postChain();
    this._rememberCamera();
  }

  /* LOCAL CHANGE — the adaptation, hoisted so BOTH output paths can run it.

     This is the block that used to sit inline in `_postChain`, moved verbatim
     and called from two places instead of one. It runs unchanged under
     `post: true`; what is new is that `post: false` runs it too.

     An embedded host that takes linear HDR out of `_postChain` still needs the
     number this measures. Auto-exposure is a *camera stop*, and a host that
     composites this sky behind its own terrain and water owns the camera — so
     the sky measures the scene's luminance (only it can) and the host applies
     the gain to the whole frame (only it can). Leaving the measurement switched
     off under `post: false` is what makes an embedded night sky render black:
     the preset's compensation assumes a gain the host never receives.

     `adaptTarget` is the 1x1 target holding this frame's adapted log2
     luminance, published for a host to read back. Nothing in the standalone app
     reads it, and the standalone app always has post on, so its behaviour here
     is byte-identical either way. */
  _adaptExposure() {
    if (this.autoExposure.enabled) {
      this.matLumaInit.uniforms.uTex.value = this.rtHdr.texture;
      this._blitTo(this.rtLuma32, this.matLumaInit);
      this.matLumaReduce.uniforms.uTex.value = this.rtLuma32.texture;
      this._blitTo(this.rtLuma1, this.matLumaReduce);

      const src = this.adaptPing ? this.rtAdaptA : this.rtAdaptB;
      const dst = this.adaptPing ? this.rtAdaptB : this.rtAdaptA;
      this.matAdapt.uniforms.uCurrent.value = this.rtLuma1.texture;
      this.matAdapt.uniforms.uPrevious.value = src.texture;
      this._blitTo(dst, this.matAdapt);
      this.matFinal.uniforms.uAdapt.value = dst.texture;
      this.adaptPing = !this.adaptPing;
      this.adaptSeeded = true;
      this.adaptTarget = dst;
    }
  }

  /* Bloom, auto-exposure and the tonemapped present. Shared by both render
     paths — the cloud-visible one and the skip. */
  _postChain() {
    const r = this.renderer;
    if (!this._postEnabled) {
      /* LOCAL CHANGE — measure before the early return. See `_adaptExposure`. */
      this._adaptExposure();
      if (!this._present) return;
      /* Straight out of the HDR buffer: exposed, linear, and NOT tone mapped.
         See the comment on `SH.blit` for why the exposure travels with the sky
         while the curve is left to the host. */
      this.matBlit.uniforms.uTex.value = this.rtHdr.texture;
      const bu = this.matBlit.uniforms;
      bu.uAdapt.value = this.matFinal.uniforms.uAdapt.value || this.rtLuma1.texture;
      bu.uKey.value = this.autoExposure.key;
      bu.uCompensation.value = this.autoExposure.compensation;
      bu.uMinExposure.value = this.autoExposure.minExposure;
      bu.uMaxExposure.value = this.autoExposure.maxExposure;
      bu.uAutoExposure.value = this.autoExposure.enabled ? 1 : 0;
      r.setRenderTarget(this._outputTarget);
      this._blitTo(this._outputTarget, this.matBlit, null, { clear: false });
      return;
    }
    const bloom = this.post.bloom.enabled && this._ensureBloom();
    if (bloom) {
      this.matBright.uniforms.uTex.value = this.rtHdr.texture;
      this._blitTo(this.bloomDown[0], this.matBright);
      for (let i = 1; i < this.bloomDown.length; i++) {
        const src = this.bloomDown[i - 1];
        this.matDown.uniforms.uTex.value = src.texture;
        this.matDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this._blitTo(this.bloomDown[i], this.matDown);
      }
      let lower = this.bloomDown[this.bloomDown.length - 1];
      for (let i = this.bloomUp.length - 1; i >= 0; i--) {
        this.matUp.uniforms.uTex.value = lower.texture;
        this.matUp.uniforms.uPrev.value = this.bloomDown[i].texture;
        this.matUp.uniforms.uTexel.value.set(1 / lower.width, 1 / lower.height);
        this._blitTo(this.bloomUp[i], this.matUp);
        lower = this.bloomUp[i];
      }
      this.matFinal.uniforms.uBloom.value = lower.texture;
    }

    this._adaptExposure();

    if (!this.matFinal.uniforms.uBloom.value || !bloom) {
      this.matFinal.uniforms.uBloom.value = this.rtHdr.texture;
    }
    /* (a tier with no bloom levels has nothing to add, whatever the switch says) */
    this.matFinal.uniforms.uBloomEnabled.value = bloom ? 1 : 0;
    if (!this.matFinal.uniforms.uAdapt.value) {
      this.matFinal.uniforms.uAdapt.value = this.rtLuma1.texture;
    }
    this.matFinal.uniforms.uHdr.value = this.rtHdr.texture;
    /*
     * `null` is still the screen, so the standalone app is unchanged. An
     * embedded host passes its own target — the frame it is assembling, or a
     * reflection buffer — and gets the sky drawn into it instead.
     */
    r.setRenderTarget(this._outputTarget);
    this._blitTo(this._outputTarget, this.matFinal, null, { clear: false });
  }

  /* remember this frame's camera so the next resolve can reproject */
  _rememberCamera() {
    const c = this.camera;
    this.prev.position.copy(c.position);
    this.prev.right.copy(c.right);
    this.prev.up.copy(c.up);
    this.prev.fwd.copy(c.fwd);
    this.prev.tanHalfFov = this._tanHalf;
    this.prev.aspect = this._aspect;
    this.prev.wind.copy(this.windOffset);
    this.prev.evolution = this.evolution;
  }

  /**
   * Re-march the cloud-shadow map. Call once per frame, before shading.
   *
   * Explicit rather than folded into `render`, for two reasons: a host renders
   * the sky more than once a frame (my-water renders it again for the planar
   * reflection) and the ground shadow must not be marched twice for that, and
   * a host that shades no ground should not pay for it at all.
   *
   * `centerX`/`centerZ` are where the map is centred — the camera, normally.
   * `groundY` is the altitude the shadow lands on; one plane rather than a
   * heightfield, because a few hundred metres of terrain relief moves a 4 km
   * cloud's shadow by less than a texel.
   */
  updateCloudShadows(centerX = 0, centerZ = 0, groundY = 0) {
    const u = this.matClouds.uniforms;
    /*
     * March along whichever body is actually lighting the ground.
     *
     * The pass reads uSunDir and bails when it is below the horizon, which was
     * right while the only consumer was daylight and wrong the moment anything
     * cared about night: a cloud crossing the moon has to put out the
     * moonglade the same way it puts out the sun's, and with the sun down the
     * map was returning full transmittance everywhere. Same rule the god rays
     * already follow two hundred lines up.
     */
    const useMoon = this.sunDir.y < -0.02;
    if (useMoon) u.uSunDir.value.copy(this.moonDir);
    /*
     * Snapped to the texel grid.
     *
     * Without this the region slides continuously with the camera, every texel
     * lands on different world points every frame, and the bilinear filter
     * turns a still cloud shadow into a shimmering one — the same reason a
     * shadow-map frustum is snapped.
     */
    const texel = SHADOW_EXTENT / SHADOW_MAP_SIZE;
    const originX = Math.round((centerX - SHADOW_EXTENT * 0.5) / texel) * texel;
    const originZ = Math.round((centerZ - SHADOW_EXTENT * 0.5) / texel) * texel;
    u.uRegion.value.set(originX, originZ, SHADOW_EXTENT);
    u.uGroundY.value = groundY;
    this._blitTo(this.rtCloudShadow, this.matCloudShadow);
    /* Put the sun back: every other pass sharing these uniforms expects it. */
    if (useMoon) u.uSunDir.value.copy(this.sunDir);
    this._shadowReady = true;
  }

  /**
   * The moon as a distant disc light, for a host that wants to light with it.
   *
   * ## The phase curve is not the illuminated fraction
   *
   * The lit fraction of the disc is k = sin^2(pi * p), which is the easy part
   * and the wrong number to light with. The moon at first quarter is half lit
   * and NINE PER CENT as bright as full — not fifty. Even integrating a proper
   * Lambert sphere gives 32%, still 3.5x too bright, because the regolith is
   * strongly retro-reflective: near opposition every grain hides its own
   * shadow behind itself and coherent backscatter adds to it. So this uses the
   * standard empirical curve in the phase angle instead, which folds both in.
   *
   * ## Intensity is a ratio to the sun, and it is enormous
   *
   * A full moon delivers about 1/400,000 of direct sunlight — 18.6 stops, or
   * 14.0 magnitudes exactly. Reporting that literally would render a black
   * frame at any daylight exposure, which is correct and useless; every night
   * scene anyone has ever looked at is exposed up by something like fifteen
   * stops. So the ratio is reported honestly in `sunRatio` and the usable
   * number in `intensity` carries the night gain, and a host can choose.
   *
   * ## Warm, not blue
   *
   * Moonlight is sunlight off a regolith whose reflectance climbs steadily
   * toward the red: ~4100 K, about (1.00, 0.82, 0.67) in sRGB. It is warmer
   * than sunlight, not cooler. The silver-blue everyone expects is the
   * Purkinje shift in the viewer's own eye, and belongs in a tone operator,
   * not in the light — tinting the light blue makes a scene that is wrong in
   * daylight terms and still not convincing at night.
   */
  moon() {
    const m = this.state && this.state.time ? this.state.time.moon : null;
    const up = this.moonDir.y;
    if (!m || up <= 0) {
      return { direction: this.moonDir, color: [0, 0, 0], intensity: 0,
        discSize: 0, illuminated: 0, sunRatio: 0 };
    }

    /*
     * Phase angle in degrees: 0 at full, 180 at new.
     *
     * The convention is set by the disc shader, not chosen here. It builds
     * lit = cos(2*pi*p) * moonDir + sin(2*pi*p) * mx, so at p = 0 the lit
     * direction IS the direction to the moon and the whole visible face is
     * lit: p = 0 is FULL and p = 0.5 is NEW.
     *
     * This read it the other way round, and the two errors are not symmetric.
     * At p = 0.5 my-sky draws no disc at all while this reported a full moon,
     * so the water carried a brilliant glade under an empty sky; at p = 0 it
     * draws a full moon and this reported new, dimming the glade by 3500x.
     * Every shipped preset sits at p = 0.2 — a bright gibbous — and was being
     * lit as a thin crescent.
     */
    const phase = typeof m.phase === 'number' ? m.phase : 0;
    const cycle = phase - Math.floor(phase);
    const alpha = 180 * (1 - Math.abs(1 - 2 * cycle));
    /* Illuminated fraction, for a host drawing the disc. 1 at full. */
    const illuminated = Math.cos(Math.PI * cycle) ** 2;
    /* The empirical lunar phase curve, relative to full. */
    const brightness = Math.pow(10, -0.4 * (0.026 * alpha + 4e-9 * alpha ** 4));

    /*
     * Atmospheric extinction near the horizon — and NOT the cosine.
     *
     * This is a RADIANCE, and a distant disc's radiance does not fall off with
     * its altitude; only its illuminance on a horizontal surface does. The
     * consumer is a specular lobe that already applies its own N.L, so
     * multiplying by the altitude here — which this used to do — counted the
     * cosine twice and cost another 2.9x at a 20-degree moon.
     *
     * That matters more than it sounds, because a low moon is precisely when a
     * moonglade is worth having: grazing Fresnel takes the water's reflectance
     * from 5% at 45 degrees to 58% at 5, so the glade brightens as the moon
     * sets even as the moon itself dims. Double-counting the cosine cancelled
     * exactly the case the feature exists for.
     *
     * Extinction stays: the beam really does cross more air near the horizon,
     * and that is a separate physical effect from the projection.
     */
    const airMass = 1 / Math.max(up, 0.05);
    const extinction = Math.pow(0.74, Math.min(airMass, 12) - 1);

    const level = brightness * extinction * (m.intensity ?? 1);
    return {
      direction: this.moonDir,
      /*
       * The preset's own moon colour, not the physical 4100 K.
       *
       * Physically moonlight is WARM — regolith reflectance climbs toward the
       * red, so full moonlight is about (1.00, 0.82, 0.67) — and the
       * silver-blue everyone expects is the Purkinje shift in the viewer's
       * eye, which belongs in a tone operator. But this library has already
       * made that call for the disc it draws in the sky, and a glade on the
       * water that disagreed with the moon above it would be worse than being
       * wrong in isolation. One moon, one colour; the fallback is the physical
       * one for a preset that supplies none.
       */
      color: m.color ? [m.color[0], m.color[1], m.color[2]] : [1, 0.82, 0.67],
      intensity: level * (m.nightGain ?? MOON_NIGHT_GAIN),
      /* The honest radiometric ratio, for a host doing its own exposure. */
      sunRatio: level / 400000,
      discSize: m.angularSize ?? 0.0005,
      illuminated,
    };
  }

  /**
   * The frame as the library holds it before its own last pass: linear HDR,
   * not yet exposed. For a host that renders with `present: false`.
   *
   * `exposure` is the gain the copy pass would have applied — the look's
   * compensation — or null while auto exposure is on, when the stop lives in
   * `adaptTarget` (a 1x1 target of adapted log2 luminance) and only a shader
   * can read it. The texture changes whenever the buffers are re-allocated
   * (a resize, a quality change), so read it every frame rather than once.
   */
  output() {
    return {
      texture: this.rtHdr ? this.rtHdr.texture : null,
      exposure: this.autoExposure.enabled ? null : this.autoExposure.compensation,
    };
  }

  /**
   * How much sun reaches the ground, as a world-space map.
   *
   * R is transmittance in [0,1]: 1 is full sun, 0 is fully shadowed. Sample it
   * at `(worldXZ - origin) / extent` and multiply the DIRECT sun term by it —
   * not the ambient, which is the sky and is exactly what still lights the
   * inside of a shadow.
   *
   * `texture` is null until `updateCloudShadows` has run, so a host that never
   * calls it gets no shadow rather than a black world from an uncleared map.
   */
  sunOcclusion() {
    const u = this.matClouds.uniforms;
    const r = u.uRegion.value;
    return {
      texture: this._shadowReady ? this.rtCloudShadow.texture : null,
      originX: r.x,
      originZ: r.y,
      extent: r.z,
    };
  }

  /* ------------------------------------------------------------- teardown -- */
  dispose() {
    this._disposed = true;
    this.state = null;
    [
      this.matBakeBase, this.matBakeDetail, this.matBakeWeather, this.matCloudShadow,
      this.matTransmittance, this.matSkyView, this.matCloudResolve,
      this.matBright, this.matDown, this.matUp,
      this.matLumaInit, this.matLumaReduce, this.matAdapt, this.matFinal,
      this.matClouds, this.matGodrays, this.matComposite,
      /* matBlit is the post:false output path — exactly what an embedded host
         runs — and it was the one material missing from this list. */
      this.matBlit,
    ].forEach(m => m && m.dispose());
    [
      this.rtBase, this.rtDetail, this.rtWeather, this.rtCloudShadow, this.rtTransmittance,
      this.rtSkyView, this.rtLuma32, this.rtLuma1, this.rtAdaptA, this.rtAdaptB,
      this.rtCloudMarch, this.rtCloudA, this.rtCloudB, this.rtGod, this.rtHdr,
      ...this.bloomDown, ...this.bloomUp,
    ].forEach(rt => rt && rt.dispose());
    this.quadGeo.dispose();
    /* Only tear down a renderer we made. Calling dispose()/forceContextLoss()
       on a BORROWED one destroys the host's WebGL context — every texture,
       every program, the whole app — from a library teardown. React
       StrictMode's double-invoke reaches this on the first mount in dev, so it
       is not a rare path. */
    if (this.ownsRenderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }
}
