// The road signs' faces (src/render/signs): drawn here on four canvases, an ink each (src/render/signs/draw.ts), and baked
// into a distance layer with its mips by wasm/accra-signs (face.rs), which goes back transferred for one layer's upload.
// The fixed designs once at load; a board or a street's name the first time one comes near.
import init, { Face } from '../wasm/signs/accra_signs.js';
import { BOARD_FONT, INKS, NAME_FONT, drawBoard, drawFixed, drawName, type BoardSpec, type Pens } from '../render/signs/draw';
import type { FixedDesign } from '../render/signs/faces';
import type { WorkerScope } from './protocol';

/** kind 0 a board (`text` its BoardSpec as JSON), 1 a street's name, 2 a fixed design (its id) */
export interface SignAsk { kind: number; layer: number; id: number; text: string; w: number; h: number; /** the part of the layer's height the drawing takes */ part: number }
export interface SignFace { kind: number; layer: number; id: number; w: number; h: number; px: Uint8Array; ms: number }

const scope = self as unknown as WorkerScope;
const base = import.meta.env.BASE_URL;
const ready = (async () => {
  const fonts = (self as unknown as { fonts: FontFaceSet }).fonts;
  await Promise.all([init(), ...[BOARD_FONT, NAME_FONT].map(async (n) => {
    // (without its font a sign is still lettered, in the browser's own)
    try { fonts.add(await new FontFace(n, `url(${base}fonts/${n}.woff2)`, { weight: '700' }).load()); } catch (e) { console.warn(`${n}:`, e); }
  })]);
})();
const SS = 2;
const sets = new Map<string, { pens: Pens; face: Face }>();

scope.onmessage = async (e: MessageEvent<SignAsk>) => {
  await ready;
  const { kind, layer, id, text, w, h, part } = e.data, t0 = performance.now(), key = `${w}x${h}`;
  let s = sets.get(key);
  if (!s) {
    s = { face: new Face(w, h), pens: Object.fromEntries(INKS.map((k) => {
      const c = new OffscreenCanvas(w * SS, h * SS).getContext('2d', { willReadFrequently: true })!;
      c.fillStyle = c.strokeStyle = '#fff';
      return [k, c];
    })) as Pens };
    sets.set(key, s);
  }
  for (const k of INKS) s.pens[k].clearRect(0, 0, w * SS, h * SS);
  if (kind === 2) drawFixed(s.pens, text as FixedDesign, w * SS);
  else if (kind === 1) drawName(s.pens, text, w * SS, h * SS);
  else drawBoard(s.pens, JSON.parse(text) as BoardSpec, w * SS, h * SS * part);
  INKS.forEach((k, i) => s.face.ink(i, s.pens[k].getImageData(0, 0, w * SS, h * SS).data as unknown as Uint8Array));
  const px = s.face.bake(), a: SignFace = { kind, layer, id, w, h, px, ms: performance.now() - t0 };
  scope.postMessage(a, [px.buffer]);
};
