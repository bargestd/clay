// What floats, is ridden or held in the hand, in the place worker: the fishing canoes from a paddler's dugout to the purse-seiners, whole and
// broken, the jet skis, the fishing boat, the paddle, the steering oar and the fishing rod, each at three levels of detail (near, middle,
// far: src/render/placedAssets.ts draws them, wasm/accra-sea levels.rs picks). They are made in Rust (craft.rs), and what each is in numbers
// is Rust's too (craft_table.rs); this is the hand-over. The jet skis, the fishing boat, the rod and the canoes' outboard come from outside,
// brought down by the remesher and packed by tools/models/craftpack.mjs: textures/craft.bin their shapes, craft_*.ktx2 their pictures and the
// canoes' painted sides (src/render/kit/material.ts craftTextures).
import { USUAL_LOAD } from '../shore/boats';
import init, { CraftPack, craftFloods, craftLies, craftNumbers, craftPaints, craftStations } from '../wasm/sea/accra_sea.js';
import type { PartData, TemplateData } from './assetGeo';

/** wasm/accra-sea craft_table.rs CANOE .. ROD */
const KINDS: Record<string, number> = { 'accra/canoe': 0, 'accra/canoe-bow': 1, 'accra/canoe-stern': 2, 'accra/canoe-broken': 3, 'accra/jetski': 4, 'accra/canoe-small': 5, 'accra/canoe-large': 6,
  'accra/canoe-largest': 7, 'accra/fishing-boat': 8, 'accra/paddle': 9, 'accra/oar': 10, 'accra/fishing-rod': 11 };
const nameOf = (id: string): string => id.split('#')[0].split('~')[0];
/** which kind a model is (undefined: none of these) */
export const craftKind = (id: string): number | undefined => KINDS[nameOf(id)];
/** the first of the 14 m canoe's designs (props.json `signs`); the others' begin at 0 */
const CANOE0 = 18;
/** a canoe's design (0 to 3), and her model whatever it is: one a size (craft.rs ANY; its design is its placement's) */
export const designOf = (id: string): number => Math.max(0, Number(id.split('#')[1]?.split('~')[0] ?? 0) - (craftKind(id)! < 4 ? CANOE0 : 0)) & 3;
export const anyDesign = (id: string): string => (isCanoe(id) ? nameOf(id) : id);
/** craft.rs ANY */
const ANY = 99;
/** a whole canoe's model with her motor tilted up, for one that does not float */
export const DRAWN_UP = '~up';
/** the model a craft has under the player: a jet ski's nearest level is then twice as fine, his camera two to five metres off it (craft.rs RIDDEN);
 *  the others are what they are to everybody */
export const underPlayer = (id: string): string => (craftKind(id) === 4 ? `${id}${DRAWN_UP}` : id);
/** has levels of detail, is one of these */
export const isCraft = (id: string): boolean => nameOf(id) in KINDS;
/** floats, whole; is a canoe; has an outboard to tilt up on the beach */
export const isAfloat = (id: string): boolean => { const k = craftKind(id); return k === 0 || (k !== undefined && k >= 4 && k <= 8); };
export const isCanoe = (id: string): boolean => { const k = craftKind(id); return k === 0 || (k !== undefined && k >= 5 && k <= 7); };
export const tilts = (id: string): boolean => isCanoe(id) && craftKind(id) !== 5;

/** her hull in numbers (craft_table.rs), in her model's frame (bow at -x): `stations` half her width, her keel and her side's top at places
 *  evenly from her bow (0) to her stern (1); `rail`: 0 where her sections are round; `moored`, `laden`: the still water against her with
 *  nobody aboard and with her crew; `floods`: what she is to the boats that take on water (craft_table.rs floods); `steered` about `pivot`, `turns` either way; `flags`: x, y, pole, length and height of each */
export interface CraftData { kind: number; long: number; beam: number; moored: number; laden: number; open: boolean; rail: number; pivot: [number, number, number]; turns: number; stations: Float32Array; floods: Float32Array; flags: Float32Array;
  /** a canoe's: every size's designs (src/render/kit/material.ts craftPaints) */ paints?: Float32Array;
  /** what of each level turns when she is steered (a rod: its crank): where in its indices that begins, how many */ steers: [number, number][];
  /** what of each level is not in her while somebody has it in their hands (the fishing boat's rod): how many of its last indices */ lent: number[] }
/** as many as the boats that take on water are asked by (wasm/accra-shore boats.rs STATIONS) */
export const STATIONS = 29;
/** where the ground is asked for under what lies on it (craft_table.rs LIES_AT), along it and then to either side */
const LIES_AT = 11, under = new Float32Array(LIES_AT + 2);
/** how a craft on the ground at x, y (north), turned `turn`, lies on it: up towards her stern, up towards her left (rad), her origin's height.
 *  A beach falls a metre and a half under a canoe of 14: level she hung over it at one end and was in it at the other */
export function lies(asset: string, x: number, y: number, turn: number, long: number, beam: number, foot: number, height: (x: number, y: number) => number): Float32Array | null {
  const kind = craftKind(asset);
  if (kind === undefined) return null;
  const c = Math.cos(turn), s = Math.sin(turn), half = beam / 2;
  for (let i = 0; i < LIES_AT; i++) { const d = (i / (LIES_AT - 1) - 0.5) * long; under[i] = height(x + c * d, y + s * d); }
  under[LIES_AT] = height(x - s * half, y + c * half);
  under[LIES_AT + 1] = height(x + s * half, y - c * half);
  return craftLies(kind, long, beam, foot, under);
}
/** what the kernel says of a kind, its wasm being there (src/render/gpuocean/sea.ts initSea, or in the worker below) */
export function craftData(kind: number): CraftData | null {
  const n = craftNumbers(kind);
  return n.length ? { kind, long: n[0], beam: n[1], moored: n[2], laden: n[3], open: n[4] > 0, rail: n[5], pivot: [n[6], n[7], n[8]], turns: n[9], stations: craftStations(kind, STATIONS), floods: craftFloods(kind, USUAL_LOAD[kind] ?? 0, STATIONS), flags: CraftPack.flags(kind), steers: [], lent: [] } : null;
}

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
  const [name, up] = id.split('~'), v = name.split('#')[1], kind = craftKind(id)!, design = v === undefined && isCanoe(id) ? ANY : Math.max(0, Number(v ?? 0) - (kind < 4 ? CANOE0 : 0));
  const k = await packed(url), levels: PartData[] = [];
  let box: number[] = [], bytes = 0;
  const far = [...CraftPack.far(kind)], craft = craftData(kind), steers: [number, number][] = [], lent: number[] = [];
  for (let l = 0; l <= far.length; l++) {
    const m = k.make(kind, design, l, !!up, flags);
    if (!m) return null;
    const attrs: PartData['attrs'] = {
      position: { array: m.places(), itemSize: 3, normalized: false }, normal: { array: m.normals(), itemSize: 3, normalized: false },
      color: { array: m.colours(), itemSize: 3, normalized: true }, aKUv: { array: m.uvs(), itemSize: 2, normalized: false }, aKit: { array: m.kit(), itemSize: 4, normalized: false },
    };
    const index = m.indices();
    if (!l) box = [...m.bounds()];
    steers.push([...m.steers()] as [number, number]);
    lent.push(m.lent()[1]);
    m.free();
    for (const a of Object.values(attrs)) bytes += a.array.byteLength;
    bytes += index.byteLength;
    levels.push({ slot: 'kit', attrs, index });
  }
  const hull = k.hull(kind);
  return { parts: [levels[0]], box, fit: 1, bytes, lods: { far, parts: levels.slice(1).map((p) => [p]) }, ...(hull.length ? { hull } : {}), ...(craft ? { craft: { ...craft, steers, lent, ...(design === ANY ? { paints: craftPaints() } : {}) }, draft: craft.moored } : {}) };
}
