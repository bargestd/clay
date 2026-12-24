// The wardrobe worker's setup in Node (src/human/wardrobe/runtime/worker.ts 'load'), for Phase J's and K's checks: the
// wasm, the pack's two Humans (the character's with the face, the references' without), the body, the rig, the
// contract and its base layer, a Fitter over them; the library's garments read at any level.
import '../ts_hooks.mjs';
import { readFileSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { PACK } from './lib.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
export const js = await import(url('src/wasm/human/accra_human.js'));
export const wasm = js.initSync({ module: readFileSync(here('src/wasm/human/accra_human_bg.wasm')) });
export const { Fitter } = await import(url('src/human/wardrobe/runtime/fitter.ts'));
export const C = await import(url('src/human/contract.ts'));
export const F = await import(url('src/human/wardrobe/format/index.ts'));
export const LIB = await import(url('src/human/wardrobe/look/library.ts'));
export const { DNA_DEFAULT } = await import(url('src/human/dna.gen.ts'));
export const tsModule = (p) => import(url(p));

export const GARMENTS = here('public/data/v1/npc/garments');
export const read = (f) => readFileSync(`${PACK}/${f}`), text = (f) => readFileSync(`${PACK}/${f}`, 'utf8');
export const RIG = JSON.parse(text('rig.json'));
const manifest = text('human.json');
const parts = JSON.parse(manifest).bundles.map((b) => read(b.file));
const offsets = [0];
for (const p of parts) offsets.push(offsets.at(-1) + p.length);
export function human(face = true) {
  const h = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
  h.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
  if (face) h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
  if (face) h.load_levels(read('levels.bin'));
  return h;
}
export const contract = JSON.parse(text('contract.json'));
const cbin = read('contract.bin');
export const { baseLayer: field } = C.readContractBin(cbin.buffer.slice(cbin.byteOffset, cbin.byteOffset + cbin.byteLength), contract);
export const HEAD = RIG.street.bones.indexOf('head');

/** a Fitter as the worker makes it */
export function fitterOf({ face = true, layer = true } = {}) {
  const h = human(face), hr = human(false);
  const W = new js.WardrobeBody(read('base.bin'), read('cage.bin'));
  const R = new js.WardrobeRig(text('rig.json'), read('rig-weights.bin'));
  const tri = W.triangles();
  let n = 0;
  for (const v of tri) if (v >= n) n = v + 1;
  const f = new Fitter(js, h, W, R, contract, n, HEAD, hr, layer ? { field, iso: contract.baseLayer.iso, offset: contract.baseLayer.offset } : null);
  return { f, h, W, R, n, tri };
}

export const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
export const library = JSON.parse(readFileSync(`${GARMENTS}/index.json`, 'utf8')).garments;
const cache = new Map();
/** a garment's manifest and one level (0 the editor's), as the worker reads them */
export function dataOf(id, level = 0) {
  const key = `${id}#${level}`;
  let d = cache.get(key);
  if (!d) {
    const m = JSON.parse(readFileSync(`${GARMENTS}/${id}/garment.json`, 'utf8'));
    const l = m.lods.find((x) => x.level === LEVELS[level]);
    if (!l) throw new Error(`${id}: no level ${LEVELS[level]}`);
    const b = readFileSync(`${GARMENTS}/${id}/${l.file}`);
    d = { manifest: m, lod: F.readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), level };
    cache.set(key, d);
  }
  return d;
}
/** a preset's items on a band, as FitItems at a level */
export function presetFit(id, band, level = 0) {
  const p = LIB.PRESET_OUTFITS.find((x) => x.id === id);
  return LIB.presetItems(p, library, band).map((i) => ({ garment: dataOf(i.garment, level), slot: i.slot, tucked: i.tucked, id: i.garment }));
}
export const dnaText = (body) => JSON.stringify({ ...DNA_DEFAULT, body: { ...DNA_DEFAULT.body, ...body } });
