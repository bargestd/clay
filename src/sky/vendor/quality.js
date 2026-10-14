/* cloudScale is the resolution of the cloud history buffer. With amortize on,
   only one texel in every NxN block of that buffer is marched each frame and
   the rest are reprojected from the frames before, so the march, which is
   nearly all of the sky's cost, drops N*N-fold: `true` is a 2x2 block (four
   frames to refresh every texel), 3 a 3x3 block (nine), 4 a 4x4 block
   (sixteen). The price is how long a texel waits for its own turn, which is
   what the wind-compensated reprojection in the resolve pass is for. */
export const QUALITY = {
  low:    { label: 'Low',    steps: 48,  lightTaps: 4, godRaySteps: 12, cloudScale: 0.50, amortize: 4,     bloomLevels: 4 },
  medium: { label: 'Medium', steps: 64,  lightTaps: 5, godRaySteps: 16, cloudScale: 0.60, amortize: 3,     bloomLevels: 5 },
  high:   { label: 'High',   steps: 96,  lightTaps: 6, godRaySteps: 24, cloudScale: 0.75, amortize: true,  bloomLevels: 5 },
  ultra:  { label: 'Ultra',  steps: 160, lightTaps: 6, godRaySteps: 32, cloudScale: 1.00, amortize: false, bloomLevels: 5 },
};

export const JITTER = [[0, 0], [1, 1], [1, 0], [0, 1]];

/* The order in which the texels of an NxN block take their turn, by block
   size. Blocks tile the buffer, so "next to" wraps round the block's edge: a
   texel refreshed straight after its neighbour gives the eye a pattern that
   crawls, where turns that jump about read as grain. 2x2 is the sequence the
   library has always used. 3x3 moves diagonally every time (the furthest a
   3x3 block allows); 4x4 moves a knight's step every time, and never lands
   beside the turn before last either. Both come from an exhaustive search,
   and amortize.test.js holds them to it. */
export const BLOCK_ORDER = {
  1: [[0, 0]],
  2: JITTER,
  3: [[0, 0], [1, 1], [2, 0], [0, 1], [1, 2], [2, 1], [0, 2], [1, 0], [2, 2]],
  4: [[0, 0], [2, 1], [0, 2], [1, 0], [3, 1], [1, 2], [3, 3], [0, 1],
      [2, 0], [3, 2], [1, 3], [3, 0], [2, 2], [0, 3], [1, 1], [2, 3]],
};

/* A tier's block size: `amortize` true is the original 2x2, false is none. */
export const blockSize = (tier) =>
  (tier.amortize === true ? 2 : Math.max(1, Math.min(4, Math.round(Number(tier.amortize) || 1))));
