// The fabric library as the editor offers it (Kobina, 25 Nov: "how do I change fabric?", "the fabric texture looks
// really blocky and larger than they should be"). public/data/v1/npc/fabrics/index.json lists each map set and the
// metres its tile covers, as its source gives it. Not every size is the weave's own:
// - Poly Haven's are measured scans (a waffle piqué's cells really are 7 mm: it was the polo's choice that was wrong, a
//   polo's piqué is about 1.5–2 mm);
// - ambientCG's are guesses (Fabric061–066's checks read 3 mm at the guessed 40 cm, a basket weave's are about 1 mm);
// - a few are not plain cloth at all (denim_fabric has two sewn seams in its 10 cm tile, which drew stripes down every
//   leg of the jeans; Fabric046–049 are quilted panels).
// So each entry here has a correction to its tile (`scale`, the weave's real size over the source's), a group for the
// picker, and whether it is offered for a whole garment. A garment's own fabric scale (the Outfit settings', Make's)
// multiplies the corrected one. A few entries are offered twice: the waffle piqué as itself and as a polo's piqué.
import { FABRICS_URL } from './detail';

/** a fabric library entry (public/data/v1/npc/fabrics/index.json) */
export interface MakeFabric { name: string; tileM: [number, number]; source: string; title: string; colour: boolean; weave: 'knit' | 'woven' | 'stretch';
  /** it has a swatch (swatch.jpg): its colour map as photographed, for the picker (tools/human/bespoke/fabric.mjs) */
  swatch?: boolean;
  /** its group in the picker, where its source gives one (fabrics.ts FabricGroup; Binary Cloth's) */
  group?: string;
  /** whether it is CC0 (false: Binary Cloth's, no licence stated, not free: added at Kobina's own risk, 27 Nov), and
   *  its licence as its source states it */
  cc0?: boolean; licence?: string;
  /** an entry in its own colours: its main colours (sRGB 0..1), most of its cloth first, each with its share (at most
   *  four: tools/human/bespoke/fabric.mjs paletteOf), each a colour the picker can change (Recipe.fabricColours) */
  palette?: { rgb: [number, number, number]; share: number }[] }

export type FabricGroup = 'shirting' | 'denim' | 'knit' | 'fleece' | 'wool' | 'dressy' | 'pile' | 'pattern' | 'rough' | 'leather' | 'quilted';
export const GROUP_TITLES: Record<FabricGroup, string> = {
  shirting: 'Shirting and cotton', denim: 'Denim and twill', knit: 'Jersey and knits', fleece: 'Fleece and sweats', wool: 'Wool and suiting',
  dressy: 'Satin, crepe and velvet', pile: 'Corduroy, pile and fur', pattern: 'Patterned', rough: 'Canvas and rough weaves', leather: 'Leather', quilted: 'Quilted',
};

interface Correction { group: FabricGroup; scale?: number; hide?: boolean; title?: string; instead?: string }
const FIX: Record<string, Correction> = {
  stretch_poplin: { group: 'shirting', title: 'Poplin (stretch)' }, rough_linen: { group: 'shirting', title: 'Linen' }, bi_stretch: { group: 'shirting', title: 'Bi-stretch' },
  terlenka: { group: 'shirting', title: 'Terlenka' }, gingham_check: { group: 'pattern', title: 'Gingham check' }, book_pattern: { group: 'pattern', title: 'Book pattern' },
  fabric_pattern_05: { group: 'pattern' }, 'fabric_pattern_05.colour': { group: 'pattern' }, Fabric079: { group: 'pattern', title: 'Stripes' },
  // (the seams sewn into its tile: never a whole garment's, and a garment packed in it drawn in the washed denim)
  denim_fabric: { group: 'denim', hide: true, instead: 'denmin_fabric_02' },
  denmin_fabric_02: { group: 'denim', title: 'Denim, washed' }, denim_fabric_03: { group: 'denim', title: 'Denim, raw', scale: 0.45 },
  denim_fabric_04: { group: 'denim', title: 'Denim, mid', scale: 0.6 }, denim_fabric_05: { group: 'denim', title: 'Denim, dark', scale: 0.45 },
  denim_fabric_06: { group: 'denim', title: 'Denim, light', scale: 0.6 }, poly_wool_herringbone: { group: 'wool', title: 'Herringbone' },
  cotton_jersey: { group: 'knit', title: 'Cotton jersey', scale: 0.45 }, jersey_melange: { group: 'knit', title: 'Jersey, melange', scale: 0.6 },
  waffle_pique_cotton: { group: 'knit', title: 'Waffle' }, terry_cloth: { group: 'knit', title: 'Terry' },
  jogging_melange: { group: 'fleece', title: 'Sweat, melange', scale: 0.7 }, knitted_fleece: { group: 'fleece', title: 'Knitted fleece', scale: 0.6 },
  polar_fleece: { group: 'fleece', title: 'Polar fleece' }, scuba_suede: { group: 'fleece', title: 'Scuba suede' },
  caban: { group: 'wool', title: 'Caban (coat wool)' }, wool_boucle: { group: 'wool', title: 'Bouclé' }, Fabric085: { group: 'wool', title: 'Chunky knit' },
  crepe_satin: { group: 'dressy', title: 'Crepe satin' }, crepe_georgette: { group: 'dressy', title: 'Georgette' }, velour_velvet: { group: 'dressy', title: 'Velvet' },
  floral_jacquard: { group: 'dressy', title: 'Floral jacquard' }, quatrefoil_jacquard_fabric: { group: 'dressy', title: 'Quatrefoil jacquard' },
  ribbed_corduroy: { group: 'pile', title: 'Corduroy' }, curly_teddy_checkered: { group: 'pile', title: 'Teddy, checked' }, curly_teddy_natural: { group: 'pile', title: 'Teddy' },
  faux_fur_geometric: { group: 'pile', title: 'Faux fur' }, Fabric084: { group: 'pile', title: 'Microfibre fur' },
  hessian_230: { group: 'rough', title: 'Hessian' }, hessian_380: { group: 'rough', title: 'Hessian, heavy' }, Fabric078: { group: 'rough', scale: 0.5 },
  Fabric061: { group: 'rough', scale: 0.35, title: 'Basket weave 1' }, Fabric062: { group: 'rough', scale: 0.35, title: 'Basket weave 2' },
  Fabric063: { group: 'rough', scale: 0.35, title: 'Basket weave 3' }, Fabric064: { group: 'rough', scale: 0.35, title: 'Basket weave 4' },
  Fabric065: { group: 'rough', scale: 0.35, title: 'Rib weave' }, Fabric066: { group: 'rough', scale: 0.35, title: 'Canvas' },
  Fabric046: { group: 'quilted', title: 'Quilted 1' }, Fabric047: { group: 'quilted', title: 'Quilted 2' }, Fabric048: { group: 'quilted', title: 'Quilted 3' }, Fabric049: { group: 'quilted', title: 'Quilted 4' },
};
/** the entries offered a second time at another scale: a polo's piqué is the waffle's weave at a quarter of its size */
const ALSO: { name: string; key: string; title: string; scale: number; group: FabricGroup }[] = [
  { name: 'waffle_pique_cotton', key: 'pique', title: 'Piqué (polo)', scale: 0.24, group: 'knit' },
  { name: 'cotton_jersey', key: 'jersey-fine', title: 'Jersey, fine', scale: 0.3, group: 'knit' },
  { name: 'ribbed_corduroy', key: 'needlecord', title: 'Needlecord', scale: 0.5, group: 'pile' },
];

/** a fabric's cloth as it moves (Kobina, 25 Nov: "what about cloth stiffness and weight"): its weight, g/m², and its
 *  stiffness, 0 a fine jersey to 1 a canvas (the live cloth's, ADR-0043). Each group's typical (a shirting's poplin about
 *  120 g/m², a jeans denim 380 to 400, a sweat's fleece 300, a coat's wool 450 and more), a few entries their own */
export interface FabricCloth { weight: number; stiffness: number }
const GROUP_CLOTH: Record<FabricGroup, FabricCloth> = {
  shirting: { weight: 120, stiffness: 0.4 }, denim: { weight: 390, stiffness: 0.7 }, knit: { weight: 170, stiffness: 0.15 },
  fleece: { weight: 300, stiffness: 0.35 }, wool: { weight: 330, stiffness: 0.55 }, dressy: { weight: 130, stiffness: 0.1 },
  pile: { weight: 330, stiffness: 0.5 }, pattern: { weight: 150, stiffness: 0.35 }, rough: { weight: 330, stiffness: 0.75 },
  leather: { weight: 650, stiffness: 0.85 }, quilted: { weight: 380, stiffness: 0.7 },
};
const OWN_CLOTH: Record<string, Partial<FabricCloth>> = {
  rough_linen: { weight: 180, stiffness: 0.45 }, terlenka: { weight: 200, stiffness: 0.45 }, bi_stretch: { weight: 200, stiffness: 0.3 },
  'jersey-fine': { weight: 130, stiffness: 0.08 }, pique: { weight: 210, stiffness: 0.3 }, waffle_pique_cotton: { weight: 240, stiffness: 0.3 },
  terry_cloth: { weight: 320, stiffness: 0.3 }, polar_fleece: { weight: 250, stiffness: 0.3 }, scuba_suede: { weight: 280, stiffness: 0.45 },
  caban: { weight: 480, stiffness: 0.7 }, Fabric085: { weight: 450, stiffness: 0.45 }, wool_boucle: { weight: 380, stiffness: 0.5 },
  crepe_georgette: { weight: 70, stiffness: 0.05 }, crepe_satin: { weight: 120, stiffness: 0.12 }, velour_velvet: { weight: 280, stiffness: 0.3 },
  floral_jacquard: { weight: 220, stiffness: 0.45 }, quatrefoil_jacquard_fabric: { weight: 220, stiffness: 0.45 },
  needlecord: { weight: 230, stiffness: 0.4 }, curly_teddy_natural: { weight: 420 }, curly_teddy_checkered: { weight: 420 }, faux_fur_geometric: { weight: 450 },
  hessian_230: { weight: 230 }, hessian_380: { weight: 380, stiffness: 0.85 },
};
/** a fabric's cloth by the picker's key or a library name (a `.colour` entry its plain one's) */
export function clothOfFabric(key: string): FabricCloth {
  const also = ALSO.find((a) => a.key === key), name = also?.name ?? key.replace(/\.colour$/, '');
  const group = also?.group ?? FIX[name]?.group ?? (name.startsWith('Leather') || name.includes('leather') ? 'leather' : 'pattern');
  return { ...GROUP_CLOTH[group], ...(OWN_CLOTH[key] ?? OWN_CLOTH[name]) };
}

/** a fabric as the picker offers it: the library entry, its key (its name, or the second entry's), its title, its
 *  group and the correction to its tile */
export interface Offered { key: string; f: MakeFabric; title: string; group: FabricGroup; scale: number; hide: boolean }

export function offered(index: MakeFabric[]): Offered[] {
  const out: Offered[] = [];
  for (const f of index) {
    // (an entry in its own colours as its plain twin is: its group, its correction and whether it is hidden)
    const fix = FIX[f.name] ?? FIX[f.name.replace(/\.colour$/, '')] ?? { group: f.group && f.group in GROUP_TITLES ? f.group as FabricGroup : f.name.startsWith('Leather') || f.name.includes('leather') ? 'leather' as const : 'pattern' as const };
    out.push({ key: f.name, f, title: fix.title ?? f.title.replace(/^Fabric (\d+)$/, 'Weave $1'), group: fix.group, scale: fix.scale ?? 1, hide: !!fix.hide });
  }
  for (const a of ALSO) {
    const f = index.find((x) => x.name === a.name);
    if (f) out.push({ key: a.key, f, title: a.title, group: a.group, scale: a.scale, hide: false });
  }
  return out;
}

/** an entry's own colours (its palette's, sRGB 0..1, most of its cloth first), by its library name: none for an entry
 *  drawn in the garment's colour */
export function paletteOf(name: string): [number, number, number][] {
  return (indexNow?.find((x) => x.name === name)?.palette ?? []).map((p) => p.rgb);
}

/** the entry drawn in place of one that is not plain cloth (a garment packed before it was hidden), or null */
export function insteadOf(name: string): { name: string; tileM: [number, number]; scale?: number } | null {
  const k = FIX[name]?.instead;
  const f = k ? indexNow?.find((x) => x.name === k) : undefined;
  return f ? { name: f.name, tileM: f.tileM } : null;
}

/** a library entry's own correction (`.colour` entries their plain one's) */
export function correctionOf(name: string): number { return FIX[name]?.scale ?? FIX[name.replace(/\.colour$/, '')]?.scale ?? 1; }

/** the metres a tile of a garment's fabric covers as drawn: the library's tile, the recipe's scale (the manifest's
 *  `fabric.scale`), the library entry's correction and the wearer's scale */
export function tileOf(f: { name: string; tileM: [number, number]; scale?: number }, wearer = 1): [number, number] {
  const k = correctionOf(f.name) * (f.scale ?? 1) * wearer;
  return [f.tileM[0] * k, f.tileM[1] * k];
}

let index: Promise<MakeFabric[]> | null = null, indexNow: MakeFabric[] | null = null, offers: Offered[] = [];
/** the library's index (fetched once) */
export function fabricIndex(): Promise<MakeFabric[]> {
  index ??= fetch(new URL('index.json', new URL(FABRICS_URL, location.href))).then((r) => (r.ok ? (r.json() as Promise<MakeFabric[]>) : []))
    .catch(() => [] as MakeFabric[]).then((f) => { indexNow = f; offers = offered(f); return f; });
  return index;
}
/** the index if it is in (null until then) */
export const fabricIndexNow = () => indexNow;
/** what the picker offers, once the index is in */
export const offersNow = () => offers;

/** an outfit item's fabric by its picker key: the library entry and the recipe-level scale the key stands for (a second
 *  entry's over its library entry's correction, so tileOf gives the second entry's), null when unknown or not in yet */
export function fabricOfKey(key: string): { name: string; tileM: [number, number]; scale: number; colour: boolean } | null {
  const o = offers.find((x) => x.key === key);
  return o ? { name: o.f.name, tileM: o.f.tileM, scale: o.scale / correctionOf(o.f.name), colour: o.f.colour } : null;
}

/** a recipe's fabric as the picker's key: its source and its scale (a second entry's when one matches) */
export function keyOfRecipe(r: { fabric?: string; pattern?: string; fabricScale?: number }): string {
  if (!r.fabric) return '';
  const colour = r.pattern === 'fabric';
  const base = offers.find((o) => o.f.source === r.fabric && o.f.colour === colour && o.key === o.f.name);
  if (!base) return '';
  const want = (r.fabricScale ?? 1) * base.scale;
  const also = offers.find((o) => o.f.name === base.f.name && o.key !== o.f.name && Math.abs(o.scale - want) < 1e-3);
  return also?.key ?? base.key;
}

/** a manifest's fabric (a library name and its recipe's scale) as the picker's key */
export function keyOfFabric(f: { name: string; scale?: number }): string {
  const base = offers.find((o) => o.key === f.name);
  if (!base) return f.name;
  const want = (f.scale ?? 1) * base.scale;
  return offers.find((o) => o.f.name === f.name && o.key !== o.f.name && Math.abs(o.scale - want) < 1e-3)?.key ?? base.key;
}

/** the recipe fields a picked key gives: its source, its weave, its pattern and its scale over the library entry's
 *  correction (undefined at 1) */
export function recipeOfKey(key: string): { fabric?: string; weave?: MakeFabric['weave']; pattern?: string; fabricScale?: number } {
  const o = offers.find((x) => x.key === key);
  if (!o) return { fabric: undefined, fabricScale: undefined };
  const s = Math.round((o.scale / correctionOf(o.f.name)) * 1000) / 1000;
  return { fabric: o.f.source, weave: o.f.weave, pattern: o.f.colour ? 'fabric' : undefined, fabricScale: s === 1 ? undefined : s };
}

/** a swatch's picture: the fabric's colour map */
export const swatchUrl = (name: string) => new URL(`${name}/diff.jpg`, new URL(FABRICS_URL, location.href)).href;
