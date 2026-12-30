// The train page's place (playground/train.html): open ground that lies level, then falls away on one side, then rises, so the ballast is seen on each; and the
// railway it opens with, as a document (src/rail/book.ts) the page's editor changes. For the page alone. What is built on them is the game's own.
import type { HeightGrid, TerrainData } from '../gen/terrainSampler';
import type { SavedRail } from '../rail/book';

export const LEVEL = 20, HALF = 5000, CHUNK = 500;
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** what the driving calls the start of a line (m): 830 is where the ballast's views were first set */
export const S0 = -2600;
/** the ground (m): level at the line; from x 60 to 260 it falls 1 in 4 to the south, from -300 to -100 it rises 1 in 7 there */
export function ground(x: number, y: number): number {
  const fall = ease(20, 100, x) * (1 - ease(220, 300, x)), rise = ease(-340, -260, x) * (1 - ease(-140, -60, x));
  const d = Math.min(60, Math.max(-60, 60 - y));
  return LEVEL - fall * 0.25 * d + rise * 0.14 * d + 1.5 * Math.sin(x / 310) * Math.sin(y / 270) * ease(120, 500, Math.abs(y - 60)) + 9 * ease(-1920, -2820, x);
}
export function terrainData(): TerrainData {
  const grid = (half: number, res: number, f: (x: number, y: number) => number): HeightGrid => {
    const n = (2 * half) / res, data = new Uint16Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = Math.round(f(-half + (i + 0.5) * res, half - (j + 0.5) * res) * 100);
    return { data, w: n, h: n, bounds: [-half, -half, half, half], res };
  };
  return { detail: grid(HALF, 31.25, ground), ring: grid(40000, 1000, () => LEVEL), hOffset: 0, hStep: 0.01 };
}

/** the station on it (Kobina, 29 Dec 2026), in the place of a plain platform; a railway kept from before it is given it too */
export const STATION_ROW = { id: 'station-1', name: 'Afienya station', what: 'station', line: 'line-1', at: [-1800, 60] as [number, number], side: 'right' as const, off_m: 1.55, long_m: 120, wide_m: 6.5, top_m: 0.6, text: 'AFIENYA' };
/** the railway it opens with: the new line (a bend of 700 m, then one of 190 m that a train too fast goes over in), an old line that comes in beside it, their crossings and what stands along them */
export function opening(): SavedRail {
  const R = 700, X = 400, a = 5 / 7, f = (r: number): number => X + r * Math.tan(a / 2), end = [X + R * Math.sin(a), 60 + R * (1 - Math.cos(a))], along = (p: number[], d: number, h: number): [number, number] => [+(p[0] + d * Math.cos(h)).toFixed(2), +(p[1] + d * Math.sin(h)).toFixed(2)];
  const t = 190 * Math.tan(Math.PI / 6), c = along(end, 320 + t, a), e = along(c, t + 230, a - Math.PI / 3), L = 'line-1', O = 'line-2', y = 60, on = (s: number): [number, number] => [-900 + s, y];
  const curve = (s: number): [number, number] => { const h = (s - 1300) / R; return [X + R * Math.sin(h), 60 + R * (1 - Math.cos(h))]; };
  return { version: 1, lines: [
    { id: L, name: 'The new line', pts: [[-3500, y], [+f(R).toFixed(2), y], c, e], radius: { 1: R, 2: 190 } },
    { id: O, name: 'The old line', kind: 'old', top_kmh: 40, pts: [[-1500, -560], [-420, 46], [+f(R + 14).toFixed(2), 46], along([X + (R + 14) * Math.sin(a), 760 - (R + 14) * Math.cos(a)], 0, 0)], radius: { 1: 320, 2: R + 14 } },
  ], crossings: [
    { id: 'crossing-1', name: 'Doyum Road', line: L, at: on(180), wide_m: 8, bollards: true },
    { id: 'crossing-2', name: 'The port road', line: L, at: along(end, 150, a), wide_m: 9, turn_deg: 24, guard: 'full barriers' },
    { id: 'crossing-3', name: 'Old market road', line: O, at: [-960, -257], wide_m: 6, surface: 'boards', guard: 'hand barriers', warning_signs: false, blocks: true, road_m: 60 },
    { id: 'crossing-4', name: 'A footpath wide enough for a car', line: L, at: on(-1500), wide_m: 3.5, surface: 'earth', guard: 'none', stop_signs: true, stop_lines: false, road_m: 50 },
  ], things: [
    { id: 'stop-1', name: 'Adome', what: 'stop', line: L, at: on(-2350), text: 'ADOME', off_m: 9 }, { id: 'stop-2', name: 'Afienya', what: 'stop', line: L, at: on(-900), text: 'AFIENYA', off_m: 9 },
    { id: 'stop-3', name: 'Doyum', what: 'stop', line: L, at: on(870), text: 'DOYUM', off_m: 5.2, side: 'left' }, { id: 'stop-4', name: 'Tema Harbour', what: 'stop', line: L, at: curve(1640), text: 'TEMA HARBOUR', off_m: 9.4, side: 'left' },
    { id: 'platform-1', name: 'Adome platform', what: 'platform', line: L, at: on(-2350), side: 'right', off_m: 1.55, long_m: 90, wide_m: 5.5, roof_m: 28, text: 'ADOME' }, STATION_ROW,
    { id: 'platform-3', name: 'Tema platform', what: 'platform', line: L, at: curve(1640), side: 'left', off_m: 1.6, long_m: 120, wide_m: 6, roof_m: 56, text: 'TEMA HARBOUR' }, { id: 'platform-4', name: 'The old halt', what: 'platform', line: O, at: [-700, -111], side: 'left', off_m: 1.5, long_m: 40, wide_m: 3, top_m: 0.35, old: true },
    { id: 'signal-1', name: 'Signal S 1', what: 'signal', line: L, at: on(60), side: 'left', off_m: 2.9, text: 'S 1' }, { id: 'signal-2', name: 'Signal S 2', what: 'signal', line: L, at: on(1180), side: 'left', off_m: 2.9, text: 'S 2' }, { id: 'arm-1', name: 'The old arm', what: 'semaphore', line: O, at: [-560, -34], side: 'left', off_m: 2.9 },
    { id: 'km-1', name: 'Kilometre 98', what: 'km', line: L, at: on(300), off_m: 2.8, text: '98' }, { id: 'km-2', name: 'Kilometre 99', what: 'km', line: L, at: on(1300), off_m: 2.8, text: '99' }, { id: 'speed-1', name: 'Limit 40', what: 'speed', line: L, at: along(end, 20, a), off_m: 2.8, text: '40' }, { id: 'whistle-1', name: 'Whistle', what: 'whistle', line: L, at: on(-160), off_m: 2.8, text: 'W' },
    { id: 'notice-1', name: 'No entry', what: 'notice', line: L, at: on(196), side: 'left', off_m: 5, turn_deg: 60, text: 'NO ENTRY|TRESPASSERS SHALL|BE PROSECUTED' }, { id: 'cabinet-1', name: 'Crossing cabinet', what: 'cabinet', line: L, at: on(170), side: 'left', off_m: 5.5 }, { id: 'hut-1', name: 'Keeper\u2019s hut', what: 'hut', line: O, at: [-947, -249], side: 'right', off_m: 7 },
  ] } as SavedRail;
}
