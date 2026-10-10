// Types for the vendored quality.js (see README.md in this folder).
export interface SkyQualityTier {
  label?: string;
  /** cloud march steps and sun taps per lit step (shader defines) */
  steps: number;
  lightTaps: number;
  godRaySteps: number;
  /** cloud buffer size relative to the sky's own; with `amortize` a quarter of it is marched each frame */
  cloudScale: number;
  amortize: boolean;
  /** levels of the library's own bloom pyramid (allocated even when its post chain is off) */
  bloomLevels: number;
}

export const QUALITY: Record<string, SkyQualityTier>;
export const JITTER: number[][];
