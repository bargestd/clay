// The airlines of Chale City International, painted on the plane: one picture an airline, both sides of its body and fin as seen from the side (nose at the left above, at the
// right below), and the plane's own small pictures (its signs, its screens). No real airline's name or mark (docs/research/airport).
import * as THREE from 'three';
import { memory } from '../stream/memory';

/** what the picture covers: metres from the nose aft, and up from the ground */
export const LONG = 36.4, TALL = 7.2;
/** and on the four-engined jet (src/airport/jumbo.ts) */
export const JUMBO_LONG = 69.2, JUMBO_TALL = 19.3;
export interface Airline { id: string; name: string; /** the engines' and the cloths' colour, and the cabin's */ engine: string; cloth: string; body: string; /** paints what is not lettering, in metres, z up already turned; `say` letters in a box */ paint: (g: CanvasRenderingContext2D) => void; /** the same on the four-engined jet, in its metres (0 is 19.3 m up) */ jumbo: (g: CanvasRenderingContext2D) => void; ink: string; face: string; at: [number, number, number]; tail?: [string, number, number, number] }

const P = (g: CanvasRenderingContext2D, fill: string, d: string): void => { g.fillStyle = fill; g.fill(new Path2D(d)); };
const sun = (g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, fill: string): void => { g.fillStyle = fill; for (let i = 0; i < n; i++) { g.save(); g.translate(x, y); g.rotate((i / n) * Math.PI * 2); g.beginPath(); g.moveTo(r * 1.18, -r * 0.13); g.lineTo(r * 1.75, 0); g.lineTo(r * 1.18, r * 0.13); g.fill(); g.restore(); } g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
/** kente in big plain blocks (Kobina, 31 Dec 2026: the first, of many small figures, was "too noisy"; laid out after the pattern he gave, in the airline's own colours): a block of four
 *  quarters, two plain and two cut by a stair, by turns with a block of wide stripes, lying in one row and standing in the next. `shape` is what it is cut to; from x0 to x1 (m) */
function kente(g: CanvasRenderingContext2D, shape: string, x0: number, x1: number): void {
  const GOLD = '#f0b400', RED = '#d0301f', GREEN = '#0f8a5a', BLUE = '#16337c', W = 1.24, H = 0.84, SEAM = 0.022, N = 5; const box = (c: string, x: number, y: number, w: number, h: number): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.save(); g.clip(new Path2D(shape)); g.fillStyle = '#f7f7f4'; g.fillRect(x0, -1, x1 - x0, 11);
  for (let i = 0; x0 + i * W < x1; i++) for (let k = -1; k < 12; k++) {
    const x = x0 + i * W + SEAM / 2, y = k * H + SEAM / 2, w = W - SEAM, h = H - SEAM, u = w / 2, v = h / 2;
    if ((i + k) & 1) { box(BLUE, x, y, w, h); const lying = !(k & 1), n = 9; for (let q = 1; q < n; q += 2) { const c = lying && q > 1 && q < n - 2 ? RED : GOLD; if (lying) box(c, x, y + (q * h) / n, w, h / n); else box(c, x + (q * w) / n, y, w / n, h); } continue; }
    box(GOLD, x, y, u, v); box(RED, x + u, y, u, v); box(RED, x, y + v, u, v); box(GREEN, x + u, y + v, u, v);
    for (let q = 0; q < N; q++) { const a = u * 0.30 + (q * u * 0.70) / N; box(BLUE, x + a, y + (q * v) / N, u - a, v / N + 0.002); box(BLUE, x + u, y + v + (q * v) / N, ((q + 1) * u * 0.75) / N, v / N + 0.002); }
  }
  g.restore();
}
/** rain on a fin, and the umbrella up in it */
const rain = (g: CanvasRenderingContext2D): void => {
  for (let i = 0; i < 26; i++) { const x = 29.2 + (i * 0.97) % 5.4, y = 0.35 + ((i * 0.61) % 2.5); g.strokeStyle = '#9fb4d6'; g.lineWidth = 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 0.12, y); g.lineTo(x, y + 0.30); g.stroke(); }
  P(g, '#c23a3a', 'M31.6 2.05 A.85 .85 0 0 1 33.3 2.05 A.21 .17 0 0 0 32.87 2.05 A.21 .17 0 0 0 32.45 2.05 A.21 .17 0 0 0 32.03 2.05 A.21 .17 0 0 0 31.6 2.05 Z'); g.strokeStyle = '#eceff2'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(32.45, 1.95); g.lineTo(32.45, 2.75); g.arc(32.35, 2.75, 0.10, 0, Math.PI); g.stroke();
};
// (z down in these paths: 0 is 7.2 m up, 7.2 the ground)
export const AIRLINES: Airline[] = [
  { id: 'harmattan', name: 'Harmattan Airways', engine: '#b8481f', cloth: '#b8481f', body: '#f4f0e8', ink: '#5a2413', face: '700 1px Georgia, serif', at: [6.0, 3.28, 0.70],
    paint: (g) => {
      // dust blown back along the body, thicker to the tail; the sun in it on the fin
      P(g, '#e9c48e', 'M17 7.2 C21 5.5 23 4.2 27.6 2.6 L36.4 -1 L36.4 7.2 Z'); P(g, '#d98a45', 'M20.2 7.2 C23.4 5.6 25 4.4 28.5 2.9 L36.4 -.6 L36.4 7.2 Z'); P(g, '#b8481f', 'M23.2 7.2 C25.6 5.7 27 4.8 29.6 3.3 L36.4 0 L36.4 7.2 Z'); P(g, '#7c2a17', 'M27 7.2 C28.6 5.9 29.8 5 31.4 3.9 L36.4 1.6 L36.4 7.2 Z');
      sun(g, 32.75, 1.62, 0.50, 14, '#f6d38c');
    },
    jumbo: (g) => {
      P(g, '#e9c48e', 'M35 19.3 C42 15.6 47 12.4 53 7 L63 -1 H69.2 V19.3 Z'); P(g, '#d98a45', 'M41 19.3 C46 16 50 13 55.5 8.2 L66 -1 H69.2 V19.3 Z'); P(g, '#b8481f', 'M46.5 19.3 C50.5 16.2 54 13.4 58.5 9.6 L69.2 .6 V19.3 Z'); P(g, '#7c2a17', 'M53.5 19.3 C56.5 16.6 59.5 14 63 11.2 L69.2 6.4 V19.3 Z');
      sun(g, 63.2, 5.6, 1.05, 14, '#f6d38c');
    } },
  { id: 'jollof', name: 'Air Jollof', engine: '#d8361e', cloth: '#d8361e', body: '#fbfaf6', ink: '#c92d17', face: '900 1px "Arial Rounded MT Bold", "Helvetica Neue", Arial', at: [6.0, 3.30, 0.86],
    paint: (g) => {
      P(g, '#d8361e', 'M22 7.2 C24.5 5.6 26.2 4 27.4 -1 L36.4 -1 L36.4 7.2 Z'); P(g, '#f0862a', 'M21.2 7.2 C23.8 5.5 25.5 3.8 26.7 -1 L27.4 -1 C26.2 4 24.5 5.6 22 7.2 Z'); P(g, '#2f8a3a', 'M20.6 7.2 C23.3 5.5 25 3.7 26.2 -1 L26.7 -1 C25.5 3.8 23.8 5.5 21.2 7.2 Z');
      // (grains of rice)
      let s = 11; const r = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < 150; i++) { const x = 25 + r() * 11, y = r() * 6.6; if (x < 28.4 - y * 0.35) continue; g.save(); g.translate(x, y); g.rotate(r() * 3.14); g.fillStyle = ['#f9a94a', '#ffd9a0', '#ee6a2a'][(r() * 3) | 0]; g.beginPath(); g.ellipse(0, 0, 0.15, 0.042, 0, 0, 7); g.fill(); g.restore(); }
    },
    jumbo: (g) => {
      for (const [c, d] of [['#2f8a3a', 0], ['#f0862a', 1.1], ['#d8361e', 2.2]] as const) { g.save(); g.translate(d, 0); P(g, c, 'M41 19.3 C46.5 15.4 50.5 11 53.2 -1 H72 V19.3 Z'); g.restore(); }
      let s = 11; const r = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < 260; i++) { const x = 50 + r() * 19, y = r() * 17; if (x < 57 - y * 0.42) continue; g.save(); g.translate(x, y); g.rotate(r() * 3.14); g.fillStyle = ['#f9a94a', '#ffd9a0', '#ee6a2a'][(r() * 3) | 0]; g.beginPath(); g.ellipse(0, 0, 0.32, 0.09, 0, 0, 7); g.fill(); g.restore(); }
    } },
  { id: 'trotro', name: 'Sky Trotro', engine: '#f0b400', cloth: '#1c3f94', body: '#f7f7f4', ink: '#1c3f94', face: 'italic 900 1px "Helvetica Neue", Arial', at: [6.0, 3.30, 0.84], tail: ['Sea Never Dry', 10.6, 5.05, 0.40],
    paint: (g) => {
      // a trotro's own coat: yellow at its nose, blue and red lines along its waist; its tail in kente (Kobina, 31 Dec 2026)
      P(g, '#f0b400', 'M0 0 H3.9 L2.6 7.2 H0 Z'); P(g, '#1c3f94', 'M0 4.62 H36.4 V4.86 H0 Z'); P(g, '#c8281e', 'M0 4.92 H36.4 V5.02 H0 Z');
      kente(g, 'M27.1 -1 H36.4 V7.2 H23.9 Z', 22.98, 36.6);
      P(g, '#1c3f94', 'M26.92 -1 H27.1 L23.9 7.2 H23.72 Z');
    },
    jumbo: (g) => {
      P(g, '#f0b400', 'M0 0 H6.6 L4.6 19.3 H0 Z'); P(g, '#1c3f94', 'M0 14.0 H69.2 V14.55 H0 Z'); P(g, '#c8281e', 'M0 14.72 H69.2 V14.95 H0 Z');
      g.save(); g.scale(2, 2); kente(g, 'M27.4 -1 H35 V10 H21.5 Z', 21.0, 35); P(g, '#1c3f94', 'M27.2 -1 H27.4 L21.5 10 H21.3 Z'); g.restore();
    } },
  { id: 'royal', name: 'Royal Drizzle', engine: '#26324f', cloth: '#26324f', body: '#eceff2', ink: '#26324f', face: '600 1px "Times New Roman", serif', at: [6.0, 3.28, 0.74],
    paint: (g) => {
      P(g, '#26324f', 'M0 5.25 C10 5.1 20 5.2 36.4 5.0 V7.2 H0 Z'); P(g, '#26324f', 'M28 -1 H36.4 V3.2 L29.4 3.4 Z');
      rain(g);
    },
    jumbo: (g) => {
      P(g, '#26324f', 'M0 14.6 C19 14.2 38 14.4 69.2 13.9 V19.3 H0 Z'); P(g, '#26324f', 'M50 -1 H69.2 V9.9 L49 10.6 Z');
      g.save(); g.translate(62.6, 5.4); g.scale(2.1, 2.1); g.translate(-32.2, -2.1); rain(g); g.restore();
    } },
];

/** `px`: how wide the picture is */
export function livery(a: Airline, px: number, aniso: number, big = false): THREE.CanvasTexture {
  const LEN = big ? JUMBO_LONG : LONG, UP = big ? JUMBO_TALL : TALL;
  const c = document.createElement('canvas'), k = px / LEN, h = Math.round(UP * k); c.width = px; c.height = h * 2;
  const g = c.getContext('2d')!, say = (t: string, x: number, y: number, size: number, ink: string, face = a.face): void => { g.save(); g.translate(x, y); g.scale(size, size); g.font = face; g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
  for (let side = 0; side < 2; side++) {
    g.save(); g.translate(0, side * h); g.beginPath(); g.rect(0, 0, px, h); g.clip(); g.scale(k, k); g.fillStyle = a.body; g.fillRect(0, 0, LEN, UP);
    // (the picture runs nose to tail on both; on the right side one sees it from behind, so its letters are laid on turned round)
    if (big) a.jumbo(g); else a.paint(g); if (side) { g.translate(LEN, 0); g.scale(-1, 1); }
    // (the lettering reads the right way on both sides: aft of the front door)
    const [x, y, size] = big ? [22.5, 11.42, a.at[2] * 1.5] : a.at; g.font = a.face; const wide = g.measureText(a.name).width * size; say(a.name, side ? LEN - x - wide : x, y, size, a.ink);
    if (a.tail && !big) { const w = g.measureText(a.tail[0]).width * a.tail[3]; say(a.tail[0], side ? LEN - a.tail[1] - w : a.tail[1], a.tail[2], a.tail[3], '#c8281e'); }
    const no = '9G-' + a.id.slice(0, big ? 2 : 3).toUpperCase() + (big ? 'J' : ''), rs = big ? 0.62 : 0.30, low = a.id === 'trotro', f = '700 1px "Helvetica Neue", Arial', [rx, ry] = big ? [low ? 35 : 39, low ? 11.9 : 13.55] : low ? [21.4, 5.34] : [23.0, 4.72];
    g.font = f; const rw = g.measureText(no).width * rs; say(no, side ? LEN - rx - rw : rx, ry, rs, a.ink, f);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; memory.add('planes', px * h * 2 * 5.34);
  return t;
}

/** the small pictures (wasm/accra-airport plane: boxes in 255ths): the flight deck's board, pedestal and overhead, the lit signs, the rows' numbers, notices */
export function pictures(a: Airline, aniso: number): THREE.CanvasTexture {
  const U = 8, c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d')!; g.scale(2048 / 2040, 2048 / 2040); g.fillStyle = '#15171a'; g.fillRect(0, 0, 2048, 2048);
  const box = (x: number, y: number, w: number, h: number, f: () => void): void => { g.save(); g.beginPath(); g.rect(x * U, y * U, w * U, h * U); g.clip(); g.translate(x * U, y * U); f(); g.restore(); };
  const rr = (x: number, y: number, w: number, h: number, r: number, fill: string): void => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const font = (w: number, px: number): string => `${w} ${px}px "Helvetica Neue", Arial, sans-serif`;
  const knob = (x: number, y: number, r: number): void => { g.fillStyle = '#0b0c0e'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#8a9099'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = '#e8eaec'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 0.6, y - r * 0.6); g.stroke(); };
  const screw = (x: number, y: number): void => { g.fillStyle = '#2b3036'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); };
  // ---- the board: 1280 x 352
  box(0, 0, 160, 44, () => {
    g.fillStyle = '#737c87'; g.fillRect(0, 0, 1280, 352); for (const x of [250, 425, 600, 680, 855, 1030]) { g.fillStyle = '#353c44'; g.fillRect(x - 1, 0, 2, 352); }
    const face = (x: number, f: () => void): void => { rr(x - 72, 70, 144, 168, 8, '#17191c'); rr(x - 62, 80, 124, 148, 4, '#020304'); g.save(); g.beginPath(); g.rect(x - 62, 80, 124, 148); g.clip(); g.translate(x, 154); f(); g.restore(); };
    const flying = (): void => { g.fillStyle = '#1f7fd0'; g.fillRect(-34, -50, 68, 48); g.fillStyle = '#8a5a26'; g.fillRect(-34, -2, 68, 44); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); for (const y of [-34, -18, -2, 14, 30]) { const w = y === -2 ? 34 : 12; g.moveTo(-w, y); g.lineTo(w, y); } g.stroke(); g.fillStyle = '#ffd21f'; g.fillRect(-26, -4, 16, 4); g.fillRect(10, -4, 16, 4); for (const x of [-58, 40]) { rr(x, -52, 18, 96, 0, '#23272c'); g.fillStyle = '#35e06a'; g.font = font(600, 9); for (let i = 0; i < 6; i++) g.fillText(String((i * 20 + 80)), x, -40 + i * 16); } g.strokeStyle = '#e8e8e8'; g.beginPath(); g.arc(0, 84, 34, 3.6, 5.8); g.stroke(); };
    const map = (): void => { g.strokeStyle = '#d8dadc'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 40, 82, 3.75, 5.67); g.stroke(); g.beginPath(); g.arc(0, 40, 44, 3.75, 5.67); g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]); g.strokeStyle = '#e24be0'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 40); g.lineTo(6, -8); g.lineTo(-22, -44); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 32); g.lineTo(6, 48); g.lineTo(-6, 48); g.fill(); g.fillStyle = '#35e06a'; g.font = font(600, 10); g.fillText('ACC', -46, -40); g.fillText('KMS', 14, -52); };
    const engines = (): void => { for (const x of [-30, 30]) for (const [y, v] of [[-44, 0.7], [-4, 0.62]] as const) { g.strokeStyle = '#35e06a'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 16, 2.4, 2.4 + 4.6 * v); g.stroke(); g.fillStyle = '#e8fff0'; g.font = font(600, 10); g.textAlign = 'center'; g.fillText((v * 100).toFixed(1), x, y + 4); } g.textAlign = 'left'; g.fillStyle = '#35e06a'; g.font = font(600, 9); ['FUEL 4120', 'OIL  62  61', 'APU  AVAIL', 'DOORS'].forEach((t, i) => { g.fillStyle = i === 3 ? '#ffb01f' : '#35e06a'; g.fillText(t, -52, 28 + i * 12); }); };
    face(165, flying); face(338, map); face(512, engines); face(768, engines); face(942, map); face(1115, flying);
    rr(612, 92, 56, 70, 4, '#17191c'); rr(618, 98, 44, 50, 2, '#1f7fd0'); g.fillStyle = '#8a5a26'; g.fillRect(618, 124, 44, 24);
    g.fillStyle = '#dfe3e6'; g.font = font(700, 9); for (let i = 0; i < 14; i++) { const x = 60 + i * 88; rr(x, 22, 34, 20, 3, ['#f2f2ea', '#3a4148', '#3a4148', '#b23a2c'][i % 4]); } for (let i = 0; i < 11; i++) { knob(90 + i * 110, 290, 11); g.fillStyle = '#cfd4d8'; g.fillText(['BRT', 'CRS', 'BARO', 'HDG', 'SPD', 'ALT', 'VS', 'NAV', 'ILS', 'DH', 'LTS'][i], 79 + i * 110, 316); }
    for (let i = 0; i < 26; i++) { screw(12 + i * 50, 8); screw(12 + i * 50, 344); }
  });
  // ---- the pedestal, front at the top: 256 x 600
  box(160, 0, 32, 75, () => { g.fillStyle = '#737c87'; g.fillRect(0, 0, 256, 600); for (const x of [14, 142]) { rr(x, 14, 100, 74, 4, '#17191c'); rr(x + 8, 20, 84, 44, 2, '#020304'); g.fillStyle = '#35e06a'; g.font = font(600, 9); ['FPLN  DGAA', 'RWY 21', 'V1 128 VR 131', 'FL 330'].forEach((t, i) => g.fillText(t, x + 12, 31 + i * 10)); }
    for (let r = 0; r < 5; r++) for (let q = 0; q < 14; q++) if (q !== 6 && q !== 7) rr(16 + q * 16.5, 96 + r * 12, 12, 9, 2, '#22262b'); rr(24, 168, 208, 120, 6, '#30363d'); for (const x of [70, 105, 150, 186]) { g.fillStyle = '#0b0c0e'; g.fillRect(x - 3, 176, 6, 104); }
    for (let r = 0; r < 6; r++) { rr(10, 300 + r * 48, 236, 44, 3, r % 2 ? '#434b54' : '#3f4750'); for (let q = 0; q < 5; q++) if ((r + q) % 3) knob(34 + q * 46, 322 + r * 48, 10); else { rr(22 + q * 46, 312 + r * 48, 24, 18, 3, '#d9dbd4'); } } rr(90, 398, 76, 20, 2, '#0a0202'); g.fillStyle = '#ff4a2a'; g.font = font(700, 16); g.fillText('124.60', 100, 414); });
  // ---- overhead: 504 x 400
  box(192, 0, 63, 50, () => { g.fillStyle = '#4b545e'; g.fillRect(0, 0, 504, 400); for (let i = 1; i < 5; i++) { g.fillStyle = '#353c44'; g.fillRect(i * 100, 0, 2, 400); } for (let r = 0; r < 5; r++) for (let q = 0; q < 11; q++) { const x = 32 + q * 44, y = 44 + r * 76; g.fillStyle = '#dfe3e6'; g.font = font(700, 8); g.textAlign = 'center'; g.fillText(['GEN', 'PUMP', 'BLEED', 'ICE', 'APU', 'HYD', 'PACK'][(r * 3 + q) % 7], x, y - 20); if ((r + q) % 4 === 1) { rr(x - 13, y - 12, 26, 22, 3, '#17191c'); if ((r * q) % 3 === 0) { g.fillStyle = '#ffb01f'; g.fillText('OFF', x, y + 2); } else { g.fillStyle = '#35e06a'; g.fillText('ON', x, y + 2); } } else { g.strokeStyle = '#1b1e22'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); } } g.textAlign = 'left'; });
  // ---- lit signs: the way out; no smoking and belts
  box(0, 50, 40, 14, () => { g.fillStyle = '#f4f6f2'; g.fillRect(0, 0, 320, 112); g.fillStyle = '#c51f1a'; g.font = font(800, 92); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', 160, 60); });
  box(40, 50, 30, 14, () => { g.fillStyle = '#1a1c1f'; g.fillRect(0, 0, 240, 112); g.strokeStyle = g.fillStyle = '#ffc04a'; g.lineWidth = 7; g.beginPath(); g.arc(62, 56, 36, 0, 7); g.stroke(); g.fillRect(40, 51, 34, 10); g.beginPath(); g.moveTo(37, 31); g.lineTo(87, 81); g.stroke(); g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(140, 60); g.lineTo(164, 60); g.moveTo(190, 60); g.lineTo(214, 60); g.stroke(); g.lineWidth = 6; g.strokeRect(164, 45, 26, 30); g.beginPath(); g.arc(177, 26, 9, 0, 7); g.fill(); });
  // ---- the rows (no 13, as on every plane)
  for (let side = 0; side < 2; side++) for (let r = 0; r < 23; r++) box((r % 8) * 18, 76 + ((r / 8) | 0) * 9 + (side ? 28 : 0), 18, 9, () => { const n = side ? r + 2 : r + 1, no = n > 12 ? n + 1 : n; g.fillStyle = '#e4e3dd'; g.fillRect(0, 0, 144, 72); g.fillStyle = '#2a2d31'; g.textBaseline = 'middle'; g.font = font(700, 46); g.fillText(String(no), 8, 39); g.font = font(600, 28); g.fillText(side ? 'D F' : 'A C', 78, 40); });
  // ---- the lavatory; how the exit opens; the oven's clock; the airline on the wall
  box(160, 76, 36, 18, () => { g.fillStyle = '#cfcdc4'; g.fillRect(0, 0, 288, 144); g.fillStyle = '#2a2d31'; for (const [x, skirt] of [[70, 0], [140, 1]]) { g.beginPath(); g.arc(x, 30, 13, 0, 7); g.fill(); g.beginPath(); if (skirt) { g.moveTo(x, 44); g.lineTo(x + 26, 100); g.lineTo(x - 26, 100); } else g.rect(x - 17, 46, 34, 50); g.fill(); g.fillRect(x - 11, 96, 8, 34); g.fillRect(x + 3, 96, 8, 34); } g.fillRect(104, 18, 3, 112); rr(190, 52, 86, 34, 6, '#2f8a3a'); g.fillStyle = '#fff'; g.font = font(700, 19); g.textAlign = 'center'; g.fillText('VACANT', 233, 76); });
  box(200, 76, 36, 20, () => { g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, 288, 160); g.fillStyle = '#c51f1a'; g.fillRect(0, 0, 288, 36); g.fillStyle = '#fff'; g.font = font(800, 26); g.textAlign = 'center'; g.fillText('TO OPEN', 144, 28); g.fillStyle = '#2a2d31'; g.font = font(600, 19); ['1  Look outside first', '2  Lift the cover', '3  Pull the handle down'].forEach((t, i) => { g.textAlign = 'left'; g.fillText(t, 22, 68 + i * 32); }); });
  box(236, 76, 18, 40, () => { g.fillStyle = '#2b2f34'; g.fillRect(0, 0, 144, 320); rr(18, 22, 108, 48, 4, '#0a0202'); g.fillStyle = '#ff5a30'; g.font = font(700, 34); g.textAlign = 'center'; g.fillText('18:30', 72, 58); for (let i = 0; i < 6; i++) rr(24 + (i % 2) * 54, 96 + ((i / 2) | 0) * 62, 42, 40, 6, '#c9ccce'); });
  box(100, 132, 60, 36, () => { g.fillStyle = a.cloth; g.fillRect(0, 0, 480, 288); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fbf6ea'; const f = a.face.replace('1px', '58px'); g.font = f; const w = a.name.split(' '); w.forEach((t, i) => g.fillText(t, 240, 144 + (i - (w.length - 1) / 2) * 70, 440)); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; memory.add('planes', 2048 * 2048 * 5.34);
  return t;
}
