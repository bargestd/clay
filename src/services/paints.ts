// The paints a sprayer has, by name, and a colour's ways of being written: as the page has it (#rrggbb) and packed as the vehicles' records have it (the square root of the light in each channel, a byte
// each: src/game/draw.ts, wasm/accra-sim). The names are the trade's own for such colours; the values were set by eye, not measured off a car.
import { FINISH } from '../game/shared';

export type Finish = 'solid' | 'metallic' | 'pearl' | 'matt';
export const FINISHES: readonly { id: Finish; name: string; says: string }[] = [
  { id: 'solid', name: 'Solid', says: 'Plain colour under a clear coat' }, { id: 'metallic', name: 'Metallic', says: 'Fine flakes that catch the sun' },
  { id: 'pearl', name: 'Pearl', says: 'Turns as you walk round it' }, { id: 'matt', name: 'Matt', says: 'No shine at all' },
];
export const finishNumber = (f: Finish): number => FINISH[f];
export const finishOf = (n: number): Finish | null => FINISHES.find((f) => FINISH[f.id] === n)?.id ?? null;

export const PAINTS: Readonly<Record<Finish, readonly [name: string, hex: string][]>> = {
  solid: [['Polar White', '#eef0ee'], ['Ivory', '#e4dcc4'], ['Signal Yellow', '#f2b90c'], ['Taxi Orange', '#e8731a'], ['Guards Red', '#c4151c'], ['Maroon', '#5a1218'], ['Sky Blue', '#6fa8cf'], ['Riviera Blue', '#1f7fb8'],
    ['Royal Blue', '#173a8a'], ['Racing Green', '#10402a'], ['Mint', '#9ccbb0'], ['Nardo Grey', '#7d8185'], ['Gloss Black', '#0d0e10'], ['Cocoa', '#4a3022']],
  metallic: [['Classic Silver', '#b9bdc0'], ['Champagne', '#c3b490'], ['Gunmetal', '#4a4e53'], ['Graphite', '#2c2f33'], ['Midnight Black', '#111318'], ['Bronze', '#7d5a38'], ['Sunset Orange', '#c9551a'], ['Ruby', '#8c1220'],
    ['Lagoon', '#17606b'], ['Marina Blue', '#245f9c'], ['Navy', '#15244a'], ['Forest', '#1f4a34'], ['Lime', '#7f9f2a'], ['Plum', '#43203f']],
  pearl: [['Pearl White', '#f1efe8'], ['Cream Pearl', '#e6dcc6'], ['Rose Pearl', '#c9949a'], ['Candy Red', '#a80f1e'], ['Copper Pearl', '#a8622f'], ['Gold Pearl', '#b8923a'], ['Emerald', '#0f6648'], ['Turquoise', '#1b8a90'],
    ['Cobalt', '#1d3fa0'], ['Violet', '#4b2a86'], ['Magenta', '#8f1d5e'], ['Black Pearl', '#14141c']],
  matt: [['Matt White', '#dededa'], ['Sand', '#b59e78'], ['Clay', '#9a5a3c'], ['Rust Red', '#7a2a20'], ['Olive', '#4f5434'], ['Pine', '#25392e'], ['Slate Blue', '#3d5266'], ['Dove Grey', '#8b8d8e'], ['Steel Grey', '#55595d'], ['Matt Black', '#1a1b1d']],
};

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const hex2 = (v: number): string => byte(v).toString(16).padStart(2, '0');
export const hexOf = (r: number, g: number, b: number): string => `#${hex2(r * 255)}${hex2(g * 255)}${hex2(b * 255)}`;
export const rgbOf = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16) || 0; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** never 0, which means "as it came" */
export const packHex = (hex: string): number => { const [r, g, b] = rgbOf(hex).map((c) => byte(Math.sqrt(lin(c)) * 255)); return r * 65536 + g * 256 + b || 1; };
export const unpackHex = (p: number): string => hexOf(...([p >> 16, (p >> 8) & 255, p & 255].map((c) => srgb((c / 255) ** 2)) as [number, number, number]));

/** hue (0 .. 1), how strong, how light: the picker's own way of holding a colour */
export function toHsv(hex: string): [number, number, number] {
  const [r, g, b] = rgbOf(hex), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = d === 0 ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, v ? d / v : 0, v];
}
export function fromHsv(h: number, s: number, v: number): string {
  const f = (n: number): number => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return hexOf(f(5), f(3), f(1));
}
/** the name of the nearest paint that is the same to the eye, or none */
export function nameOf(hex: string, finish: Finish | null): string {
  const [r, g, b] = rgbOf(hex); let best = '', d = 0.03; for (const f of finish ? [finish] : (Object.keys(PAINTS) as Finish[])) for (const [n, x] of PAINTS[f]) { const q = rgbOf(x), e = Math.hypot(q[0] - r, q[1] - g, q[2] - b); if (e < d) { d = e; best = n; } } return best;
}
