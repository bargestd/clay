// Types for the vendored quality.js (see README.md in this folder).
export interface SkyQualityTier {
  label?: string;
  /** cloud march steps and sun taps per lit step (shader defines) */
  steps: number;
  lightTaps: number;
  godRaySteps: number;
  /** cloud buffer size relative to the sky's own */
  cloudScale: number;
  /** one texel in every NxN block of the cloud buffer is marched each frame, the rest reprojected: true = 2x2, 3 and
   *  4 = 3x3 and 4x4, false = every texel every frame */
  amortize: boolean | number;
  /** levels of the library's own bloom pyramid (allocated the first time its post chain runs) */
  bloomLevels: number;
}

export const QUALITY: Record<string, SkyQualityTier>;
export const JITTER: number[][];
/** the order in which the texels of an NxN block take their turn, by block size */
export const BLOCK_ORDER: Record<number, number[][]>;
/** a tier's block size (1 = no amortisation) */
export function blockSize(tier: SkyQualityTier): number;
