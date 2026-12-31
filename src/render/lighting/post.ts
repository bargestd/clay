// Post chain (ARCHITECTURE §8.5) on pmndrs postprocessing: HDR scene (half float, with the stencil the open drains
// need, 4x MSAA by default) → N8AO → exposure, white balance, tone mapping and colour grade in one pass (with bloom
// at night) → optional SMAA / FXAA → screen.
// Tone mapping lives here, so the renderer's own is off while the chain runs.
import * as THREE from 'three';
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, FXAAEffect, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/** Grade parameters (scene-referred white balance and exposure, then display-referred look). */
export interface Grade {
  exposure: number;
  /** 0 ACES filmic, 1 AgX, 2 Khronos neutral, 3 none: the picture as it was drawn */
  tone: number;
  /** multiplies linear scene colour before tone mapping (white balance) */
  balance: [number, number, number];
  saturation: number;
  /** around mid grey, in the tone-mapped sRGB-like curve */
  contrast: number;
  /** added to the shadows / multiplied into the highlights, per channel (tone-mapped linear) */
  lift: [number, number, number];
  gain: [number, number, number];
  vignette: number;
}

export const DAY_GRADE: Grade = {
  exposure: 1.0, tone: 0, balance: [1, 1, 1], saturation: 1.0, contrast: 1.0, lift: [0, 0, 0], gain: [1, 1, 1], vignette: 0.0,
};

const GRADE_FRAG = /* glsl */ `
#include <tonemapping_pars_fragment>
uniform float uExposure;
uniform float uTone;
uniform vec3 uBalance;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uLift;
uniform vec3 uGain;
uniform float uVignette;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0)) * uBalance * uExposure;
  c = uTone < 0.5 ? ACESFilmicToneMapping(c) : (uTone < 1.5 ? AgXToneMapping(c) : uTone < 2.5 ? NeutralToneMapping(c) : c);
  // display-referred grade on a perceptual curve (gamma 2.2 is close enough for a look)
  vec3 p = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  p = mix(vec3(l), p, uSaturation);
  p = (p - 0.5) * uContrast + 0.5;
  p = p * uGain + uLift * (1.0 - p);
  vec2 v = uv - 0.5;
  p *= 1.0 - uVignette * dot(v, v) * 1.6;
  outputColor = vec4(pow(clamp(p, 0.0, 1.0), vec3(2.2)), 1.0);
}`;

class GradeEffect extends Effect {
  constructor() {
    // SRC: the graded colour replaces the input whatever the alpha (the glass marks itself in alpha for the reflections)
    super('GradeEffect', GRADE_FRAG, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, THREE.Uniform>([
        ['uExposure', new THREE.Uniform(1)], ['uTone', new THREE.Uniform(0)], ['uBalance', new THREE.Uniform(new THREE.Vector3(1, 1, 1))],
        ['uSaturation', new THREE.Uniform(1)], ['uContrast', new THREE.Uniform(1)], ['uLift', new THREE.Uniform(new THREE.Vector3())],
        ['uGain', new THREE.Uniform(new THREE.Vector3(1, 1, 1))], ['uVignette', new THREE.Uniform(0)],
      ]),
    });
  }

  set(g: Grade): void {
    const u = this.uniforms;
    u.get('uExposure')!.value = g.exposure;
    u.get('uTone')!.value = g.tone;
    (u.get('uBalance')!.value as THREE.Vector3).set(...g.balance);
    u.get('uSaturation')!.value = g.saturation;
    u.get('uContrast')!.value = g.contrast;
    (u.get('uLift')!.value as THREE.Vector3).set(...g.lift);
    (u.get('uGain')!.value as THREE.Vector3).set(...g.gain);
    u.get('uVignette')!.value = g.vignette;
  }
}

export interface PostOptions {
  /** 0 off, 1 half resolution, 2 full */
  ao: number;
  /** AO samples a pixel: 16 with N8AO's Medium denoise, more with its High one */
  aoSamples: number;
  /** bloom at night (by day the exposure keeps nearly everything below the threshold, so the pass is skipped) */
  bloom: boolean;
  /** 'msaa' (4x in the scene buffer: cheap on tile-based GPUs), 'smaa', 'fxaa' or 'none' */
  aa: string;
}

/** A cut-out's coverage (hair: alphaToCoverage) is for a buffer with samples. Without them it does nothing but stand in the
 *  channel where glass, water and what floats leave their marks (ssr.ts, terrain.ts WATER_MARK, kit/material.ts): on Ultra
 *  short hair was full of white dots, taken for glass that mirrors the room (22 Dec 2026). Such a pixel is as solid as any
 *  other then, and says so. Call before any program compiles. */
export function solidCutOuts(): void {
  const s = THREE.ShaderChunk.opaque_fragment, a = '#ifdef OPAQUE', b = '#if defined( OPAQUE ) || defined( ALPHA_TO_COVERAGE )';
  if (s.includes(b)) return;
  if (!s.includes(a)) throw new Error('three\'s opaque_fragment changed');
  THREE.ShaderChunk.opaque_fragment = s.replace(a, b);
}

export class Post {
  readonly composer: EffectComposer;
  readonly ao: N8AOPostPass | null = null;
  readonly bloom: BloomEffect | null = null;
  readonly aaPass: EffectPass | null = null;
  /** the grade by day, and with bloom at night: one of the two passes runs */
  private readonly gradeDay = new GradeEffect();
  private readonly gradeNight = new GradeEffect();
  private readonly dayPass: EffectPass;
  private readonly nightPass: EffectPass | null = null;
  private readonly renderPass: RenderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: PostOptions) {
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType, stencilBuffer: true, depthBuffer: true, multisampling: o.aa === 'msaa' ? 4 : 0,
    });
    this.renderPass = new RenderPass(scene, camera);
    // the composer turns the renderer's autoClear off and its clear pass leaves the stencil alone by default: the open
    // drains' masks would then pile up frame after frame and cut the terrain and roads wherever the camera has been
    this.renderPass.clearPass.stencil = true;
    this.composer.addPass(this.renderPass);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (o.ao > 0) {
      const ao = new N8AOPostPass(scene, camera, size.x, size.y);
      // it would render the scene twice more for the transparent objects (only the cables here); assigning false alone
      // leaves the auto-detection on when the value was already false, and it turns itself on at the next resize
      ao.autoDetectTransparency = false;
      ao.configuration.transparencyAware = false;
      ao.configuration.gammaCorrection = false;        // tone mapping and output conversion come later
      ao.configuration.halfRes = o.ao < 2;
      // the pass costs about its pixels times its samples: 64 at full resolution was 10 to 24 ms a frame at street
      // level at 2560x1440 (inside a bus shelter the most), 64 at half 1 to 4 ms
      ao.setQualityMode(o.aoSamples > 16 ? 'High' : 'Medium');
      ao.configuration.aoSamples = o.aoSamples;
      ao.configuration.aoRadius = 3;
      ao.configuration.distanceFalloff = 1;
      ao.configuration.intensity = 2.5;
      ao.configuration.color = new THREE.Color(0x0b0d14);
      // (its last copy goes into the scene's own buffer when the reflections pass runs before it, Ultra: tested against the scene's depth
      // there, everything nearer than twice the near plane, half a metre at eye level, kept the picture from before the AO)
      (ao as unknown as { copyQuad: { material: THREE.Material } }).copyQuad.material.depthTest = false;
      this.composer.addPass(ao);
      this.ao = ao;
    }
    this.dayPass = new EffectPass(camera, this.gradeDay);
    this.composer.addPass(this.dayPass);
    if (o.bloom) {
      this.bloom = new BloomEffect({ intensity: 0.6, luminanceThreshold: 0.9, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.7, resolutionScale: 0.5 });
      this.nightPass = new EffectPass(camera, this.bloom, this.gradeNight);
      this.composer.addPass(this.nightPass);
    }
    const aa = o.aa === 'smaa' ? new SMAAEffect({ preset: SMAAPreset.HIGH }) : o.aa === 'fxaa' ? new FXAAEffect() : null;
    if (aa) {
      this.aaPass = new EffectPass(camera, aa);
      this.composer.addPass(this.aaPass);
    }
    this.setNight(false);
  }

  setGrade(g: Grade): void { this.exposure = g.exposure; this.gradeDay.set(g); this.gradeNight.set(g); }

  private exposure = 1;
  /** the exposure of the picture now */
  get shown(): number { return this.gradeDay.uniforms.get('uExposure')!.value as number; }
  /** the grade's exposure times `k`: the eye in the shade (src/render/eye.ts) */
  setEye(k: number): void { this.gradeDay.uniforms.get('uExposure')!.value = this.gradeNight.uniforms.get('uExposure')!.value = this.exposure * k; }

  setNight(night: boolean): void {
    const nightPass = this.nightPass;
    this.dayPass.enabled = !night || !nightPass;
    if (nightPass) nightPass.enabled = night;
    if (!this.aaPass) {
      this.dayPass.renderToScreen = this.dayPass.enabled;
      if (nightPass) nightPass.renderToScreen = nightPass.enabled;
    }
  }

  /** after the renderer was resized: the buffers follow its drawing-buffer size */
  setSize(): void { (this.composer.setSize as (w?: number, h?: number) => void)(); }

  render(dt: number): void { this.composer.render(dt); }
}
