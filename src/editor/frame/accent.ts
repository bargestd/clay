// The editor's one colour (Kobina, 2 Jan 2027: "i want users to be able to set theirs, from a list of good ones (or a custom one)"). Kept as the one
// colour that was picked; its other weights (pointed at, as letters, as a wash behind a row, as a line) are worked out from it here, so each can be
// read on the dark panels whatever was picked. None picked: Clay's orange, its weights as they stand in the stylesheet.
import { useFrame } from './prefs';

export const ORANGE = '#f06808';
export const ACCENTS: { name: string; at: string }[] = [
  { name: 'Orange', at: ORANGE }, { name: 'Amber', at: '#e0a020' }, { name: 'Lime', at: '#8ab830' }, { name: 'Green', at: '#2f9e5b' }, { name: 'Teal', at: '#16958f' },
  { name: 'Blue', at: '#2f7fe6' }, { name: 'Indigo', at: '#6366e8' }, { name: 'Violet', at: '#9355e0' }, { name: 'Pink', at: '#dc4a90' }, { name: 'Red', at: '#db4545' }, { name: 'Graphite', at: '#7d8590' },
];
type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const hex = (c: RGB): string => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;
const light = (c: RGB): number => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const apart = (a: RGB, b: RGB): number => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const WHITE: RGB = [255, 255, 255], PANEL: RGB = [36, 36, 36], DARK: RGB = [20, 18, 16];
/** lifted towards white until it stands so far from the panels */
const lifted = (c: RGB, to: number): RGB => { let t = 0; while (t < 1 && apart(mix(c, WHITE, t), PANEL) < to) t += 0.02; return mix(c, WHITE, t); };

/** a colour's weights, by the names the stylesheets have */
export function weights(h: string): Record<string, string> {
  // (one as dark as the panels would leave nothing lit: it is brought up until it shows)
  const c = lifted(rgb(h), 2.4), on = apart(c, WHITE) >= 2.9 ? WHITE : DARK, a = (o: number): string => `rgba(${c.map(Math.round).join(', ')}, ${o})`;
  return {
    '--accent': hex(c), '--accent-hover': hex(mix(c, [0, 0, 0], 0.1)), '--accent-on': hex(on), '--accent-text': hex(lifted(c, 6.4)), '--accent-soft': hex(lifted(mix(c, WHITE, 0.3), 8.6)),
    '--accent-tint': a(0.1), '--accent-tint-strong': a(0.26), '--accent-line': a(0.34),
  };
}
let sheet: HTMLStyleElement | null = null, was = '';
function dress(h: string): void {
  if (h === was) return;
  was = h;
  sheet ??= document.head.appendChild(Object.assign(document.createElement('style'), { id: 'clay-accent' }));
  sheet.textContent = h ? `:root :is(.clay, .ctx-root, .hint-pop) { ${Object.entries(weights(h)).map(([k, v]) => `${k}: ${v};`).join(' ')} }` : '';
}
/** from here on the editor is in the colour that is set */
export function startAccent(): void { dress(useFrame.getState().accent); useFrame.subscribe((s) => dress(s.accent)); }
/** the colour as it is now, for what is drawn and not styled */
export const accentNow = (): string => useFrame.getState().accent || ORANGE;
