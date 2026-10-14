// Types for the vendored SkySystem.js (see README.md in this folder): only what the host uses.
import type { Camera, IUniform, ShaderMaterial, Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { SkyPreset } from './presets';

export type SkyQualityKey = 'low' | 'medium' | 'high' | 'ultra';

export interface SkyRenderOptions {
  /** the host's camera (a rolled or mirrored one is fine) */
  camera: Camera;
  /** null = the screen (not needed with `present: false`) */
  target?: WebGLRenderTarget | null;
  /** false: exposed linear HDR for a host that tone maps itself */
  post?: boolean;
  /** false, with `post: false`: stop at the library's own HDR buffer (no copy into `target`); read it with `output()` */
  present?: boolean;
  clouds?: boolean;
  /** names the owner of the cloud history: a second view invalidates it */
  view?: string;
}

export class SkySystem {
  constructor(options: { renderer: WebGLRenderer; onProgress?: (p: number, label: string) => void; yield?: () => Promise<void> });
  state: SkyPreset | null;
  /** seed of the weather map that applyPreset re-bakes (the library never sets it itself) */
  _seed: number;
  _skyViewKey: string;
  /** a key of quality.js's QUALITY (the host adds its own tiers there) */
  qualityKey: string;
  time: number;
  sunDir: Vector3;
  moonDir: Vector3;
  windOffset: Vector2;
  autoExposure: { enabled: boolean; key: number; adaptationSpeed: number; minExposure: number; maxExposure: number; compensation: number };
  rtSkyView: WebGLRenderTarget;
  rtTransmittance: WebGLRenderTarget;
  /** side of the block of cloud-buffer texels that share one marched texel a frame (1 = none), and whether the
   *  temporal resolve runs */
  block: number;
  temporal: boolean;
  /** the per-frame targets (re-created by resize / setQuality): the march (1 / block of the cloud buffer each way),
   *  the two history buffers (null without temporal amortisation), god rays, and the composited sky in linear HDR
   *  before exposure */
  rtCloudMarch: WebGLRenderTarget;
  rtCloudA: WebGLRenderTarget | null;
  rtCloudB: WebGLRenderTarget | null;
  rtGod: WebGLRenderTarget;
  rtHdr: WebGLRenderTarget;
  historyValid: boolean;
  matComposite: ShaderMaterial & { uniforms: Record<string, IUniform> };
  /** the sky-view LUT pass (its uniforms are pushed by render(); `uCamAlt` is the camera height in metres) */
  matSkyView: ShaderMaterial & { uniforms: Record<string, IUniform> };
  /** one full-screen pass of `material` into `target` (the target's own viewport and scissor apply), with the
   *  renderer's state saved and restored when called outside render() */
  _blitTo(target: WebGLRenderTarget | null, material: ShaderMaterial, viewport?: number[] | null, options?: { clear?: boolean }): void;
  applyPreset(preset: SkyPreset, opts?: { applyCamera?: boolean }): void;
  setQuality(key: string): void;
  setRenderScale(scale: number): void;
  /** CSS pixels: multiplied by the renderer's pixel ratio inside */
  resize(width?: number, height?: number): void;
  bake(seed: number): Promise<void>;
  update(dt: number): void;
  render(dt: number, options?: SkyRenderOptions): void;
  /** the frame before the library's own last pass (linear HDR, not exposed; the texture changes with a resize or a
   *  quality change) and the gain that pass would apply (null while auto exposure is on) */
  output(): { texture: Texture | null; exposure: number | null };
  dispose(): void;
}
