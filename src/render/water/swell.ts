// The swell as data (Quality.surf): one stretch of shore's waves, as the Surf object has them (src/sea/objects.ts) and the kernels
// read them (wasm/accra-sea surf.rs).

/** the swell that comes in (wasm/accra-sea surf.rs Swell): m in deep water between sets and in them, seconds between
 *  waves, waves from set to set and in one, how it breaks (-1 spilling, 0 as the bed has it, 1 crashing), how far from square
 *  to the shore it comes in (degrees; more than 0: from the left, looking out); how much foam it leaves and how far the wash
 *  runs, against what the waves give (1) */
export interface SwellRec { height: number; sets: number; period: number; every: number; long: number; breaks: number; angle: number; foam: number; run: number }
export const SWELL: Readonly<SwellRec> = { height: 0.8, sets: 1.2, period: 12, every: 18, long: 6, breaks: 0, angle: 0, foam: 1, run: 1 };
/** as the kernels read it (surf.rs Swell::of) */
export const swellRow = (s: Readonly<SwellRec>): number[] => [s.height, s.sets, s.period, s.every, s.long, s.breaks, s.angle, s.foam, s.run];
