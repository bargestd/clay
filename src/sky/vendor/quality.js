/* cloudScale is the resolution of the cloud history buffer. When amortize is
   on, only a quarter of those pixels are actually marched each frame and the
   rest are reprojected, so the effective march cost drops ~4x. */
export const QUALITY = {
  low:    { label: 'Low',    steps: 48,  lightTaps: 4, godRaySteps: 12, cloudScale: 0.50, amortize: true,  bloomLevels: 4 },
  medium: { label: 'Medium', steps: 64,  lightTaps: 5, godRaySteps: 16, cloudScale: 0.60, amortize: true,  bloomLevels: 5 },
  high:   { label: 'High',   steps: 96,  lightTaps: 6, godRaySteps: 24, cloudScale: 0.75, amortize: true,  bloomLevels: 5 },
  ultra:  { label: 'Ultra',  steps: 160, lightTaps: 6, godRaySteps: 32, cloudScale: 1.00, amortize: false, bloomLevels: 5 },
};

export const JITTER = [[0, 0], [1, 1], [1, 0], [0, 1]];
