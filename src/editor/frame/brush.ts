// The brushes' radius by the bracket keys: from half a metre (the sliders' bottom) to the sliders' top; Clay's 4 m a
// step above 8 m, half a metre below it (a 4 m step from 2 m would skip the small brushes).
import { SCULPT_RADIUS_MAX } from '@sculptor/modules/terrain/sculpt';

export const BRUSH_MIN = 0.5;
export const BRUSH_MAX = SCULPT_RADIUS_MAX;
const STEP = 4;
export const stepDown = (r: number): number => (r > 8 ? r - STEP : r - 0.5);
export const stepUp = (r: number): number => (r >= 8 ? r + STEP : r + 0.5);
