// The boats' models, in the place worker: the fishing canoes, whole and broken, and the jet skis, each at three levels of detail
// (near, middle, far: src/render/placedAssets.ts draws them, wasm/accra-sea levels.rs picks). They are made in Rust (craft.rs); this
// is the hand-over. The jet skis and the canoes' outboard come from outside, brought down by the remesher and packed by
// tools/models/craftpack.mjs: textures/craft.bin their shapes, craft_*.ktx2 their pictures and the canoes' painted sides
// (src/render/kit/material.ts craftTextures).
import init, { CraftPack } from '../wasm/sea/accra_sea.js';
import type { PartData, TemplateData } from './assetGeo';

/** wasm/accra-sea craft.rs CANOE .. JET */
const KINDS: Record<string, number> = { 'accra/canoe': 0, 'accra/canoe-bow': 1, 'accra/canoe-stern': 2, 'accra/canoe-broken': 3, 'accra/jetski': 4 };
/** the first of the canoes' designs (props.json `signs`) */
const CANOE0 = 18;
/** a whole canoe's model with her motor tilted up, for one that does not float */
export const DRAWN_UP = '~up';
/** has levels of detail, is one of these */
export const isCraft = (id: string): boolean => id.split('#')[0] in KINDS;
/** wants the craft's own pictures (the wrecks' painted sides are in them too) */
export const JETSKI = 'accra/jetski#';

let pack: Promise<CraftPack> | null = null;
const packed = (url: string): Promise<CraftPack> => (pack ??= (async () => {
  const [bytes] = await Promise.all([
    fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }).catch((e: unknown) => { console.warn('craft', e); return new ArrayBuffer(0); }),
    init(),
  ]);
  return new CraftPack(new Uint8Array(bytes));
})());

/** one of them, near to far, as the kit's one-sided material draws it (one part each); `url`: textures/craft.bin; `flags`: a canoe
 *  with her flags in the model (they are the flag asset's otherwise) */
export async function craftTemplate(id: string, url: string, flags: boolean): Promise<TemplateData | null> {
  const [name, up] = id.split('~'), [base, v] = name.split('#'), kind = KINDS[base];
  const k = await packed(url), levels: PartData[] = [];
  let box: number[] = [], bytes = 0;
  const far = [...CraftPack.far(kind)];
  for (let l = 0; l <= far.length; l++) {
    const m = k.make(kind, base === 'accra/jetski' ? Number(v ?? 0) : Math.max(0, Number(v ?? CANOE0) - CANOE0), l, !!up, flags);
    if (!m) return null;
    const attrs: PartData['attrs'] = {
      position: { array: m.places(), itemSize: 3, normalized: false }, normal: { array: m.normals(), itemSize: 3, normalized: false },
      color: { array: m.colours(), itemSize: 3, normalized: true }, aKUv: { array: m.uvs(), itemSize: 2, normalized: false }, aKit: { array: m.kit(), itemSize: 4, normalized: false },
    };
    const index = m.indices();
    if (!l) box = [...m.bounds()];
    m.free();
    for (const a of Object.values(attrs)) bytes += a.array.byteLength;
    bytes += index.byteLength;
    levels.push({ slot: 'kit', attrs, index });
  }
  const hull = k.hull(kind);
  return { parts: [levels[0]], box, fit: 1, bytes, lods: { far, parts: levels.slice(1).map((p) => [p]) }, ...(hull.length ? { hull } : {}) };
}
