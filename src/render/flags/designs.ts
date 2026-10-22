// The flags' designs (src/render/flags/flags.ts): drawn once on a canvas at load into the layers of one texture array,
// at the 3:2 of a flag (Ghana's own proportion), so any flag wears any design by a number on its instance. A design is
// a few lines of drawing here; an image could be one too (drawn into its layer the same way).
//   ghana          red, gold and green with the black star (the Supreme Court's, Jubilee House's, the UG gate's first)
//   ug-*           the UG gate's other six, as its model had them (bands in its colours: the university's own flags are
//                  not modelled from pictures yet)
//   canoe-*        what Fante fishing canoes fly: plain colours, stripes, a cross, a star, diagonals, a chequer
import * as THREE from 'three';
import { memory } from '../../stream/memory';

type Draw = (c: OffscreenCanvasRenderingContext2D, w: number, h: number) => void;

const COL = { red: '#ce1126', gold: '#fcd116', green: '#006b3f', black: '#111111', white: '#f4f4f2', blue: '#1f4fa0', sky: '#5aa9dc',
  yellow: '#f2c21a', canoeRed: '#d1281f', canoeYellow: '#f4c21b', canoeGreen: '#1d8a3c', navy: '#1b2f6b' } as const;

/** a five-pointed star, its points on a circle of radius r round (x, y), one point up */
function star(c: OffscreenCanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.382 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

const bands = (way: 'h' | 'v', ...cols: string[]): Draw => (c, w, h) => {
  cols.forEach((col, i) => {
    c.fillStyle = col;
    if (way === 'h') c.fillRect(0, Math.floor((h * i) / cols.length), w, Math.ceil(h / cols.length) + 1);
    else c.fillRect(Math.floor((w * i) / cols.length), 0, Math.ceil(w / cols.length) + 1, h);
  });
};

/** the designs, in their layers' order */
export const FLAG_DESIGNS: { id: string; name: string; draw: Draw }[] = [
  { id: 'ghana', name: 'Ghana', draw: (c, w, h) => {
    bands('h', COL.red, COL.gold, COL.green)(c, w, h);
    // the star: as tall as the gold band, in its middle
    star(c, w / 2, h / 2 + h * 0.012, (h / 3) * 0.52, COL.black);
  } },
  { id: 'ug-1', name: 'White, blue, white (upright)', draw: bands('v', COL.white, COL.blue, COL.white) },
  { id: 'ug-2', name: 'Green, white, green (upright)', draw: bands('v', COL.green, COL.white, COL.green) },
  { id: 'ug-3', name: 'Blue, yellow, blue', draw: bands('h', COL.blue, COL.yellow, COL.blue) },
  { id: 'ug-4', name: 'Yellow, blue, yellow (upright)', draw: bands('v', COL.yellow, COL.blue, COL.yellow) },
  { id: 'ug-5', name: 'White, sky blue, white', draw: bands('h', COL.white, COL.sky, COL.white) },
  { id: 'ug-6', name: 'Sky blue', draw: bands('h', COL.sky) },
  { id: 'canoe-red', name: 'Red', draw: bands('h', COL.canoeRed) },
  { id: 'canoe-yellow', name: 'Yellow', draw: bands('h', COL.canoeYellow) },
  { id: 'canoe-green', name: 'Green', draw: bands('h', COL.canoeGreen) },
  { id: 'canoe-stripes', name: 'Blue and white stripes', draw: bands('h', COL.navy, COL.white, COL.navy, COL.white, COL.navy) },
  { id: 'canoe-cross', name: 'White with a red cross', draw: (c, w, h) => {
    bands('h', COL.white)(c, w, h);
    c.fillStyle = COL.canoeRed;
    c.fillRect(w * 0.42, 0, w * 0.16, h);
    c.fillRect(0, h * 0.38, w, h * 0.24);
  } },
  { id: 'canoe-star', name: 'Red with a white star', draw: (c, w, h) => {
    bands('h', COL.canoeRed)(c, w, h);
    star(c, w * 0.5, h * 0.52, h * 0.3, COL.white);
  } },
  { id: 'canoe-diagonal', name: 'Green and yellow, halved', draw: (c, w, h) => {
    c.fillStyle = COL.canoeYellow;
    c.fillRect(0, 0, w, h);
    c.beginPath(); c.moveTo(0, h); c.lineTo(w, 0); c.lineTo(w, h); c.closePath();
    c.fillStyle = COL.canoeGreen;
    c.fill();
  } },
  { id: 'canoe-chequer', name: 'Black and white chequer', draw: (c, w, h) => {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? COL.black : COL.white;
      c.fillRect(Math.floor((w * i) / 6), Math.floor((h * j) / 4), Math.ceil(w / 6) + 1, Math.ceil(h / 4) + 1);
    }
  } },
];

/** a design's layer (0, Ghana, for one the catalogue does not have) */
export const designLayer = (id: string | undefined): number => Math.max(0, FLAG_DESIGNS.findIndex((d) => d.id === id));
/** the designs a canoe flies, three a canoe from these by its place */
export const CANOE_DESIGNS = FLAG_DESIGNS.map((d, i) => (d.id.startsWith('canoe-') || d.id === 'ghana' ? i : -1)).filter((i) => i >= 0);

/** every design drawn into a texture array `width` pixels wide (3:2), mipmapped (Quality.flagTex) */
export function designTexture(width: number): THREE.DataArrayTexture {
  const w = width, h = Math.round((width * 2) / 3), n = FLAG_DESIGNS.length;
  const data = new Uint8Array(w * h * 4 * n);
  const cv = new OffscreenCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true })!;
  FLAG_DESIGNS.forEach((d, k) => {
    c.clearRect(0, 0, w, h);
    d.draw(c, w, h);
    data.set(c.getImageData(0, 0, w, h).data, k * w * h * 4);
  });
  const t = new THREE.DataArrayTexture(data, w, h, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  memory.add('flags', w * h * 4 * n * 1.34);
  return t;
}
