// The road signs' faces (src/render/signs/signs.ts). Two texture arrays:
//   the fixed designs, drawn once on a canvas at load, square: STOP, give way, the speed limits, no entry, bus stop;
//   the lettering of the name plates and the direction boards (a street's name, a row of a board: its arrow and its
//   destinations), drawn into a layer only while a sign that shows it is near the camera, the least recently used
//   layer given up for a new one (a fixed number of layers: Quality.signText sets their height).
// Ghana's signs are the British pattern: a red octagon with STOP, a white triangle point down with a red border, a red
// ring with black numerals, white lettering on green for names and directions; a warning a red-bordered triangle point
// up (a speed ramp's over its SPEED RAMP plate).
import * as THREE from 'three';
import { memory } from '../../stream/memory';

type Ctx = OffscreenCanvasRenderingContext2D;
const RED = '#c8102e', WHITE = '#f6f6f2', BLACK = '#111111', GREEN = '#00653a', BLUE = '#1b4fa0';
const FONT = 'Arial, Helvetica, sans-serif';

/** the speed limits the designs have, in their layers' order after 'speed' */
export const SPEEDS = [30, 50, 60, 80, 100] as const;

function polygon(c: Ctx, n: number, cx: number, cy: number, r: number, rot: number): void {
  c.beginPath();
  for (let k = 0; k < n; k++) { const a = rot + (k * Math.PI * 2) / n; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  c.closePath();
}

const DESIGNS: { id: string; draw: (c: Ctx, s: number) => void }[] = [
  { id: 'stop', draw: (c, s) => {
    polygon(c, 8, s / 2, s / 2, s * 0.5, Math.PI / 8); c.fillStyle = WHITE; c.fill();
    polygon(c, 8, s / 2, s / 2, s * 0.46, Math.PI / 8); c.fillStyle = RED; c.fill();
    c.fillStyle = WHITE; c.font = `bold ${s * 0.27}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('STOP', s / 2, s / 2 + s * 0.01, s * 0.8);
  } },
  { id: 'giveway', draw: (c, s) => {
    // point down, its top edge at the top of the square (the face's uv is the square)
    const tri = (r: number) => { c.beginPath(); c.moveTo(s / 2 - r, s * 0.06 + (s / 2 - r) * 0.58); c.lineTo(s / 2 + r, s * 0.06 + (s / 2 - r) * 0.58); c.lineTo(s / 2, s * 0.06 + (s / 2 - r) * 0.58 + r * 1.732); c.closePath(); };
    tri(s * 0.5); c.fillStyle = RED; c.fill();
    tri(s * 0.33); c.fillStyle = WHITE; c.fill();
  } },
  ...SPEEDS.map((v) => ({ id: `speed${v}`, draw: (c: Ctx, s: number) => {
    c.beginPath(); c.arc(s / 2, s / 2, s * 0.5, 0, Math.PI * 2); c.fillStyle = RED; c.fill();
    c.beginPath(); c.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2); c.fillStyle = WHITE; c.fill();
    c.fillStyle = BLACK; c.font = `bold ${s * (v >= 100 ? 0.3 : 0.38)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(v), s / 2, s / 2 + s * 0.02, s * 0.66);
  } })),
  { id: 'noentry', draw: (c, s) => {
    c.beginPath(); c.arc(s / 2, s / 2, s * 0.5, 0, Math.PI * 2); c.fillStyle = RED; c.fill();
    c.fillStyle = WHITE; c.fillRect(s * 0.18, s * 0.42, s * 0.64, s * 0.16);
  } },
  { id: 'ramp', draw: (c, s) => {
    // a speed ramp's warning (src/gen/roads.ts rampSigns), as signs.ts WARN lays it on the square: a triangle point up,
    // 0.72 of the square wide from 0.02 down, red-bordered, the ramp in black on a line; under it a white plate, black
    // edged, SPEED RAMP
    const tri = (w: number, dy: number) => { const h = w * 0.866, ax = s / 2, ay = s * 0.02 + dy; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + w / 2, ay + h); c.lineTo(ax - w / 2, ay + h); c.closePath(); };
    tri(s * 0.72, 0); c.fillStyle = RED; c.fill();
    tri(s * 0.5, s * 0.125); c.fillStyle = WHITE; c.fill();
    c.fillStyle = BLACK;
    c.fillRect(s * 0.32, s * 0.525, s * 0.36, s * 0.025);
    c.beginPath(); c.moveTo(s * 0.38, s * 0.527); c.lineTo(s * 0.44, s * 0.455); c.lineTo(s * 0.56, s * 0.455); c.lineTo(s * 0.62, s * 0.527); c.closePath(); c.fill();
    c.fillStyle = BLACK; c.fillRect(s * 0.12, s * 0.7, s * 0.76, s * 0.26);
    c.fillStyle = WHITE; c.fillRect(s * 0.135, s * 0.715, s * 0.73, s * 0.23);
    c.fillStyle = BLACK; c.font = `bold ${s * 0.12}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('SPEED RAMP', s / 2, s * 0.833, s * 0.68);
  } },
  { id: 'busstop', draw: (c, s) => {
    c.fillStyle = WHITE; c.fillRect(0, 0, s, s);
    c.fillStyle = BLUE; c.fillRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    // a bus, side on: its body, windows, wheels
    c.fillStyle = WHITE;
    c.beginPath(); c.roundRect(s * 0.18, s * 0.16, s * 0.64, s * 0.36, s * 0.05); c.fill();
    c.fillStyle = BLUE;
    for (let k = 0; k < 4; k++) c.fillRect(s * (0.22 + k * 0.14), s * 0.21, s * 0.1, s * 0.12);
    c.beginPath(); c.arc(s * 0.32, s * 0.53, s * 0.06, 0, Math.PI * 2); c.arc(s * 0.68, s * 0.53, s * 0.06, 0, Math.PI * 2); c.fill();
    c.fillStyle = WHITE; c.font = `bold ${s * 0.15}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('BUS STOP', s / 2, s * 0.78, s * 0.84);
  } },
];

/** a fixed design's layer */
export const designOf = (id: string): number => Math.max(0, DESIGNS.findIndex((d) => d.id === id));
/** the speed limit's design (the nearest the designs have) */
export const speedDesign = (kmh: number): number => designOf(`speed${SPEEDS.reduce((a, b) => (Math.abs(b - kmh) < Math.abs(a - kmh) ? b : a))}`);

/** the fixed designs, `size` pixels square, mipmapped */
export function designTexture(size: number): THREE.DataArrayTexture {
  const n = DESIGNS.length, data = new Uint8Array(size * size * 4 * n);
  const cv = new OffscreenCanvas(size, size), c = cv.getContext('2d', { willReadFrequently: true })!;
  DESIGNS.forEach((d, k) => {
    c.clearRect(0, 0, size, size);
    d.draw(c, size);
    data.set(c.getImageData(0, 0, size, size).data, k * size * size * 4);
  });
  const t = new THREE.DataArrayTexture(data, size, size, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  memory.add('signs', size * size * 4 * n * 1.34);
  return t;
}

/** an arrow for a direction board's row: ahead, left, right, half left, half right */
export type Arrow = 'up' | 'left' | 'right' | 'upleft' | 'upright' | '';

/**
 * Lettering on green, a layer a line (8:1): a name plate's street name, or a direction board's row (its arrow, then its
 * destinations). Layers are given out by the text they show and taken back, the one used longest ago first, when all
 * are taken; a layer is drawn on the page once when given (a canvas, then one layer's upload).
 */
export class TextLayers {
  readonly texture: THREE.DataArrayTexture;
  private readonly w: number;
  private readonly h: number;
  private readonly byText = new Map<string, number>();
  private readonly textOf: string[];
  private readonly used: Float64Array;
  private readonly cv: OffscreenCanvas;
  private readonly c: Ctx;
  private tick = 0;

  /** `h`: a layer's height (px; the width eight times it), `n`: the layers */
  constructor(h: number, private readonly n: number) {
    this.h = h; this.w = h * 8;
    this.texture = new THREE.DataArrayTexture(new Uint8Array(this.w * this.h * 4 * n), this.w, this.h, n);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = 4;
    this.texture.needsUpdate = true;
    this.textOf = new Array<string>(n).fill('');
    this.used = new Float64Array(n);
    this.cv = new OffscreenCanvas(this.w, this.h);
    this.c = this.cv.getContext('2d', { willReadFrequently: true })!;
    memory.add('signs', this.w * this.h * 4 * n * 1.34);
  }

  /** the layer showing `text` (drawn now if it is not yet): "arrow|words" for a board's row, the words for a name */
  layer(text: string): number {
    let k = this.byText.get(text);
    this.tick++;
    if (k !== undefined) { this.used[k] = this.tick; return k; }
    k = 0;
    for (let i = 1; i < this.n; i++) if (this.used[i] < this.used[k]) k = i;
    if (this.textOf[k]) this.byText.delete(this.textOf[k]);
    this.textOf[k] = text;
    this.byText.set(text, k);
    this.used[k] = this.tick;
    this.draw(k, text);
    return k;
  }

  private draw(k: number, text: string): void {
    const { c, w, h } = this;
    const [arrow, words] = text.includes('|') ? text.split('|') as [Arrow, string] : ['' as Arrow, text];
    c.fillStyle = GREEN; c.fillRect(0, 0, w, h);
    let x = h * 0.35;
    if (arrow) { this.arrow(arrow, x + h * 0.38, h / 2, h * 0.36); x += h * 1.05; }
    c.fillStyle = WHITE; c.font = `bold ${h * 0.56}px ${FONT}`; c.textAlign = arrow ? 'left' : 'center'; c.textBaseline = 'middle';
    c.fillText(words, arrow ? x : w / 2, h * 0.53, w - x - h * 0.3);
    const img = c.getImageData(0, 0, w, h).data, data = this.texture.image.data as Uint8Array;
    data.set(img, k * w * h * 4);
    this.texture.addLayerUpdate(k);
    this.texture.needsUpdate = true;
  }

  /** a white arrow, `r` its half length, pointing `way` */
  private arrow(way: Arrow, x: number, y: number, r: number): void {
    const a = { up: -Math.PI / 2, left: Math.PI, right: 0, upleft: (-3 * Math.PI) / 4, upright: -Math.PI / 4, '': 0 }[way];
    const c = this.c;
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = WHITE;
    c.beginPath();
    c.moveTo(r, 0); c.lineTo(r * 0.1, -r * 0.75); c.lineTo(r * 0.1, -r * 0.25); c.lineTo(-r, -r * 0.25); c.lineTo(-r, r * 0.25); c.lineTo(r * 0.1, r * 0.25); c.lineTo(r * 0.1, r * 0.75);
    c.closePath(); c.fill();
    c.restore();
  }
}
