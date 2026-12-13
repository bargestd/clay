// Bespoke's recipe (ADR-0029, D8): a garment's source, a few hundred bytes of JSON. It names a block, the line it is
// for, its bands, the block's parameters and parts, its fabric and its tints. The block (blocks.json) says what the
// parameters may be and which category they give; the registry (registry.json lines and adultOnly) says who may wear
// it. A recipe never says it is adult-only: its shape does (D4, registry.ts adultShape).
//
// The packed garment keeps the recipe beside it (recipe.json) and in its manifest (`recipe`), so a block fixed once
// repacks every garment made from it, and wearable() reads the shape wherever the garment goes.

import raw from './blocks.json' with { type: 'json' };
import { REGISTRY, adultShape } from '../format/registry';
import { AGE_BANDS, GARMENT_LINES } from '../format/types';
import type { AgeBand, Category, FitTemplate, GarmentLine, RGB, TintClass } from '../format/types';
import type { GarmentPin } from '../../contract';

export const RECIPE_SCHEMA = 1;

export type Construction = 'tube' | 'shell' | 'hang';
export type ParamValue = string | number;
export interface ParamSpec {
  is?: string[]; min?: number; max?: number; default: ParamValue;
  /** where it applies (ADR-0038): while each named parameter has one of its values, or is over `above` (a number: a
   *  skirt's drape while it has a flare); elsewhere it changes nothing */
  when?: Record<string, string[] | { above: number }>;
  /** … and while the recipe has this part (a trouser's `waist` sizes its waistband) */
  part?: string;
  /** the values of others a value but its default needs to show (a slit needs a height): the Make section sets them
   *  when it is chosen and they are at their defaults */
  with?: Record<string, ParamValue>;
  /** what it changes that isn't the shape: how the garment is worn (`worn`: tucked in or out by default), or its look
   *  alone (`sleeveHem`: where the hem's row is sewn) */
  affects?: 'tuck' | 'look';
}
export interface BlockSpec {
  construction: Construction;
  lines: GarmentLine[];
  /** the category: fixed, or by a parameter's value */
  category: Category | { param: string; map: Record<string, Category> };
  params: Record<string, ParamSpec>;
  /** a line's own defaults (the women's bodice shaped at the bust and waist, D5) */
  byLine?: Partial<Record<GarmentLine, Record<string, ParamValue>>>;
  parts: string[];
}
export const BLOCKS = (raw as unknown as { blocks: Record<string, BlockSpec> }).blocks;

/** a part on a block: its kind, and its own settings (a collar's style, buttons' count) */
/** a part: its kind and its settings. Any part may be in a look of its own (Kobina, 26 Nov: "garments are sometimes
 *  not made of the same fabric in every part"): `tint` its own colour, `fabric` its own fabric (a library source as the
 *  recipe's, with its `pattern` 'fabric' for the fabric's own colours and its `fabricScale`). `streetClass`: the street's
 *  colour class its look is drawn in (its tint slot's; none: the garment's main's), for a part the street must not paint
 *  in the cloth's colour: a hi-vis vest's tape (ACC, its own colour carried) and its dark bindings (DARK) */
export interface RecipePart { kind: string; tint?: RGB; fabric?: string; pattern?: string; fabricScale?: number; fabricColours?: RGB[]; streetClass?: TintClass; [k: string]: unknown }

export interface Recipe {
  schema: number;
  /** the garment's id stem: it is packed as `bespoke/<band>/<id>` on each of its bands */
  id: string;
  name: string;
  line: GarmentLine;
  block: string;
  bands: AgeBand[];
  params: Record<string, ParamValue>;
  parts?: RecipePart[];
  /** a fabric of docs/adam/wardrobe/sources/fabrics.json, `<source>:<id>` (approved 21 Nov 2026) */
  fabric?: string;
  /** the fabric drawn finer (under 1) or coarser than its library tile: a polo's piqué is the waffle piqué at 0.24
   *  (the editor's fabrics.ts corrects each library tile to its weave's real size on top of this) */
  fabricScale?: number;
  /** the material's weave: what the fold maps and the fabric's look follow (D7) */
  weave?: 'knit' | 'woven' | 'stretch';
  /** the tint slots' defaults: main, trim when the garment has a second material, and its buttons' (Kobina, 26 Nov: "I
   *  should be able to set button color"; tonal to the main without it, parts.ts buttonTone), and its hardware's (a part's
   *  `metal` buttons, a buckle, a zip's slider: a uniform's nickel; as its zip's teeth without it, parts.ts metalTone) */
  tints?: { main: RGB; trim?: RGB; buttons?: RGB; metal?: RGB };
  /** a pattern of the fabric's, never a traditional print by default (D10, W15) */
  pattern?: string;
  /** a fabric in its own colours (`pattern` 'fabric') with its colours changed: its palette's (the library index's,
   *  tools/human/bespoke/fabric.mjs paletteOf) in order, each as chosen (Kobina, 27 Nov: "all the fabrics that have
   *  multiple colors should list them separately so that they can be customised properly"). A part's own fabric has
   *  its own (RecipePart.fabricColours) */
  fabricColours?: RGB[];
  /** a variant's: the recipe it is made from with its fabric, colours, lengths or parts changed (recipes/variants;
   *  Kobina, 27 Nov: "let's do something with making a new class of outfit garments from these recipes"). The Outfit
   *  lists the variants under their own heading */
  variantOf?: string;
  /** a uniform's: the service or trade whose outfits it is part of (Kobina, 28 Nov 2026: the Ghana police uniform "as a
   *  new class of outfits in a new tab in our wardrobe, so that we can later add other professional apparel"). The
   *  Wardrobe's Uniforms tab dresses its sets (tools/human/wardrobe/uniforms), the Outfit lists it under its own heading */
  uniform?: string;
  /** its cloth as Make's Physics left it (the editor's live cloth alone: the fit and the packing don't read it) */
  cloth?: RecipeCloth;
  /** blocks of colour across its cloth, each over the ones before (COLOUR_BLOCKS_MAX at most; Kobina, 27 Nov: the
   *  colour-blocked tees, sweatshirts, polo and tanks), each its own tint slot (`block1`…) */
  colourBlocks?: ColourBlock[];
  /** its editor and close levels copied from a model of it (bespoke/copy.ts: the Ghana police uniform's Blender model,
   *  Kobina, 29 Nov 2026): `file` the export in tools/human/bespoke/copies (<file>.json.gz), `looks` the materials of
   *  its pieces in looks of their own by their kind (a zip's tape, a belt's webbing, a flag and its merrowed edge) */
  copy?: { file: string; looks?: RecipePart[] };
}

/** a colour block: a region of the garment's cloth in a colour of its own, drawn over the fabric as the main colour is
 *  (the editor's wardrobe/recolour.ts). The region is read on the garment as fitted, its sleeves let down beside the body:
 *  `above` or `below` a line across it (its height `at` a share of the body's cloth's height, 0 its hem, 1 its top,
 *  rising `tilt` of that height across from its middle to the wearer's left side, falling as much to the right: the
 *  polo's diagonals), or the `sides` (a panel down each side seam, `width` of the half round from the front's middle
 *  to the back's, from `from` up to `to` of the height: a sporty tank's). A part (a collar, a band, a pocket) keeps its
 *  own colour */
export interface ColourBlock {
  tint: RGB;
  region: 'above' | 'below' | 'sides';
  at?: number;
  tilt?: number;
  width?: number;
  from?: number;
  to?: number;
  /** its cloth: the body and the sleeves (the default), the body alone or the sleeves alone */
  on?: 'all' | 'body' | 'sleeves';
}
/** a recipe's colour blocks at most */
export const COLOUR_BLOCKS_MAX = 4;
/** a colour block's tint slot (and its material's name): `block1`… */
export const colourBlockSlot = (i: number) => `block${i + 1}`;
/** a fabric's name: a library source's and its id (docs/adam/wardrobe/sources/fabrics.json) */
export const FABRIC_KEY = /^(polyhaven|ambientcg|made|binarycloth|sketchfab):[A-Za-z0-9_-]+$/;

/** a recipe's colour blocks' issues (none: they are fine, or there are none) */
function blockIssues(c: unknown, bad: (field: string, message: string) => void): void {
  if (c === undefined) return;
  if (!Array.isArray(c) || c.length > COLOUR_BLOCKS_MAX) { bad('colourBlocks', `colour blocks are a list of at most ${COLOUR_BLOCKS_MAX}`); return; }
  const within = (v: unknown, lo: number, hi: number) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi);
  c.forEach((b: ColourBlock, k) => {
    const f = `colourBlocks[${k}]`;
    if (!b || typeof b !== 'object') { bad(f, 'a colour block is an object'); return; }
    if (!isRgb(b.tint)) bad(`${f}.tint`, 'a colour block\'s tint is three numbers 0..1');
    if (!['above', 'below', 'sides'].includes(b.region)) bad(`${f}.region`, 'a colour block\'s region is above, below or sides');
    if (!within(b.at, 0, 1)) bad(`${f}.at`, 'its line\'s height is a share 0..1');
    if (!within(b.tilt, -1, 1)) bad(`${f}.tilt`, 'its line\'s tilt is a number -1..1');
    if (!within(b.width, 0, 1)) bad(`${f}.width`, 'its sides\' width is a share 0..1');
    if (!within(b.from, 0, 1) || !within(b.to, 0, 1)) bad(`${f}.from`, 'its sides\' heights are shares 0..1');
    if (b.on !== undefined && !['all', 'body', 'sleeves'].includes(b.on)) bad(`${f}.on`, 'its cloth is all, body or sleeves');
  });
}

/** a garment's own cloth (ADR-0043, amended 26 Nov 2026; Kobina: "Yes, save them"): what a garment worn from the
 *  Outfit starts from, over its fabric's; a worn item's own settings over these (contract.ts OutfitItem) */
export interface RecipeCloth {
  /** how it bends, 0..1 (a top's is its params' `stiffness`, which shapes its drape too: not here) */
  stiffness?: number;
  /** grams a square metre, 40..800 */
  weight?: number;
  /** its creases, 0..2 (1 as ever) */
  wrinkles?: number;
  /** a rule that carries it turned off: its opening's band, its cloth resting on the body */
  carry?: { opening?: boolean; rest?: boolean };
  /** its pins by hand, at most 200 */
  pins?: GarmentPin[];
}

/** a recipe's cloth's issues (none: it is fine, or there is none) */
function clothIssues(c: unknown, bad: (field: string, message: string) => void): void {
  if (c === undefined) return;
  if (!c || typeof c !== 'object' || Array.isArray(c)) { bad('cloth', 'the cloth is an object'); return; }
  const x = c as RecipeCloth;
  const within = (v: unknown, lo: number, hi: number) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi);
  if (!within(x.stiffness, 0, 1)) bad('cloth.stiffness', 'the stiffness is a number 0..1');
  if (!within(x.weight, 40, 800)) bad('cloth.weight', 'the weight is a number 40..800 (g/m²)');
  if (!within(x.wrinkles, 0, 2)) bad('cloth.wrinkles', 'the wrinkles are a number 0..2');
  const k = x.carry as Record<string, unknown> | undefined;
  if (k !== undefined && (!k || typeof k !== 'object' || !Object.entries(k).every(([n, v]) => (n === 'opening' || n === 'rest') && typeof v === 'boolean'))) bad('cloth.carry', 'carry is opening and rest, each true or false');
  const p = x.pins as unknown;
  if (p !== undefined && (!Array.isArray(p) || p.length > 200 || !p.every((q: GarmentPin) => q && typeof q === 'object' && [q.u, q.v].every((n) => typeof n === 'number' && Number.isFinite(n))
    && typeof q.r === 'number' && q.r >= 0.003 && q.r <= 0.3 && (q.off === undefined || typeof q.off === 'boolean')))) bad('cloth.pins', 'pins are at most 200 of u, v, r (0.003..0.3 m) and off');
}

/** a line's reference sex (D5: the women's cut on sex 0, the men's on 1, the rest on the band's own 0.5) */
export const sexOfLine = (line: GarmentLine): number => (line === 'women' ? 0 : line === 'men' ? 1 : 0.5);

export interface RecipeIssue { field: string; message: string }

const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isRgb = (x: unknown) => Array.isArray(x) && x.length === 3 && x.every((c) => typeof c === 'number' && c >= 0 && c <= 1);

/** a block's spec, or a thrown error */
export function blockSpec(name: string): BlockSpec {
  if (!Object.hasOwn(BLOCKS, name)) throw new Error(`bespoke: no block ${name}`);
  return BLOCKS[name];
}

/** the recipe's parameters in full: the block's defaults, the line's, then the recipe's own */
export function paramsOf(r: Pick<Recipe, 'block' | 'line' | 'params'>): Record<string, ParamValue> {
  const b = blockSpec(r.block);
  const out: Record<string, ParamValue> = {};
  for (const [k, s] of Object.entries(b.params)) out[k] = s.default;
  Object.assign(out, b.byLine?.[r.line] ?? {}, r.params);
  return out;
}

/** whether a block's parameter applies to a recipe (its `when` and its `part`, ADR-0038): where it doesn't, it changes
 *  nothing, and the Make section hides it */
export function applies(spec: ParamSpec, r: Pick<Recipe, 'block' | 'line' | 'params' | 'parts'>): boolean {
  const p = paramsOf(r);
  if (spec.when) for (const [k, vs] of Object.entries(spec.when)) if (Array.isArray(vs) ? !vs.includes(String(p[k])) : !(Number(p[k]) > vs.above)) return false;
  if (spec.part && !(r.parts ?? []).some((x) => x.kind === spec.part)) return false;
  return true;
}

/** the category a recipe's block and parameters give */
export function categoryOf(r: Pick<Recipe, 'block' | 'line' | 'params'>): Category {
  const c = blockSpec(r.block).category;
  if (typeof c === 'string') return c;
  const v = String(paramsOf(r)[c.param]);
  const cat = Object.hasOwn(c.map, v) ? c.map[v] : undefined;
  if (!cat) throw new Error(`bespoke: ${r.block}'s ${c.param} ${v} gives no category`);
  return cat;
}

/** the fit template the recipe's ease gives (a block with no ease: skin-tight, the shell's; a hang's, its fit's). A loose bottom is bound as
 *  a regular one: the `loose` template's cage, inflated 2 cm, has the thighs' inner faces cross under the crotch, and
 *  the cloth there was bound to the other leg (Phase 1's matrix: a heavy body's strain past the gate) */
export function templateOf(r: Pick<Recipe, 'block' | 'line' | 'params'>): FitTemplate {
  // (a hang: a tight or bodycon one fitted, else regular. Its cloth stands off the legs below the hips, and is bound to
  // them through the cage as any garment's; its weights are the hang's own, transfer_skin's)
  if (blockSpec(r.block).construction === 'hang') { const f = paramsOf(r).fit; return f === 'tight' || f === 'bodycon' ? 'fitted' : 'regular'; }
  const e = paramsOf(r).ease;
  if (e === 'loose' && categoryOf(r).startsWith('bottom.')) return 'regular';
  return (typeof e === 'string' ? e : 'skinTight') as FitTemplate;
}

/** every problem with a recipe, in a fixed order (an empty list is a valid recipe). The adult-only shape is checked
 *  against its bands: under 18 one is refused here, by the packager and by Outfit (D4) */
export function validateRecipe(raw: unknown): RecipeIssue[] {
  const out: RecipeIssue[] = [];
  const bad = (field: string, message: string) => out.push({ field, message });
  if (!raw || typeof raw !== 'object') return [{ field: '', message: 'a recipe is an object' }];
  const r = raw as Partial<Recipe>;
  if (r.schema !== RECIPE_SCHEMA) bad('schema', `schema ${String(r.schema)}, this reads ${RECIPE_SCHEMA}`);
  if (!isStr(r.id) || !/^[a-z0-9][a-z0-9._-]*$/.test(r.id)) bad('id', 'an id is lower case letters, digits and . _ -');
  if (!isStr(r.name)) bad('name', 'a recipe has a name');
  if (!GARMENT_LINES.includes(r.line as never)) bad('line', `unknown line ${String(r.line)}`);
  if (!isStr(r.block) || !Object.hasOwn(BLOCKS, r.block)) { bad('block', `unknown block ${String(r.block)}`); return out; }
  const b = BLOCKS[r.block];
  if (r.line && !b.lines.includes(r.line)) bad('line', `the ${r.block} block is for ${b.lines.join(', ')}, not ${r.line}`);
  const line = r.line && Object.hasOwn(REGISTRY.lines, r.line) ? REGISTRY.lines[r.line] : undefined;
  if (!Array.isArray(r.bands) || !r.bands.length || !r.bands.every((x) => AGE_BANDS.includes(x)) || new Set(r.bands).size !== r.bands.length) bad('bands', 'bands lists infant, child, teen or adult, each once');
  else if (line) for (const x of r.bands) if (!line.bands.includes(x)) bad('bands', `the ${r.line} line is not for ${x} (D3)`);
  const params = r.params && typeof r.params === 'object' ? r.params : null;
  if (!params) bad('params', 'params is an object');
  else for (const [k, v] of Object.entries(params)) {
    const s = Object.hasOwn(b.params, k) ? b.params[k] : undefined;
    if (!s) { bad(`params.${k}`, `the ${r.block} block has no ${k}`); continue; }
    if (s.is ? !(typeof v === 'string' && s.is.includes(v)) : !(typeof v === 'number' && v >= s.min! && v <= s.max!)) bad(`params.${k}`, s.is ? `${k} is one of ${s.is.join(', ')}` : `${k} is a number ${s.min}..${s.max}`);
  }
  (r.parts ?? []).forEach((p, k) => {
    if (!p || !b.parts.includes(p.kind)) bad(`parts[${k}]`, `the ${r.block} block takes ${b.parts.join(', ') || 'no parts'}`);
    else {
      if (p.tint !== undefined && !isRgb(p.tint)) bad(`parts[${k}].tint`, 'a part\'s tint is three numbers 0..1');
      if (p.fabric !== undefined && !(isStr(p.fabric) && FABRIC_KEY.test(p.fabric))) bad(`parts[${k}].fabric`, 'a part\'s fabric is <polyhaven|ambientcg|made|binarycloth|sketchfab>:<id> (sources/fabrics.json)');
      if (p.fabricScale !== undefined && !(typeof p.fabricScale === 'number' && p.fabricScale >= 0.1 && p.fabricScale <= 4)) bad(`parts[${k}].fabricScale`, 'a part\'s fabric scale is a number 0.1..4');
      if (p.streetClass !== undefined && !(isStr(p.streetClass) && p.streetClass in REGISTRY.tintClasses)) bad(`parts[${k}].streetClass`, `a part's street class is one of ${Object.keys(REGISTRY.tintClasses).join(', ')}`);
      if (p.streetClass !== undefined && !p.tint && !p.fabric) bad(`parts[${k}].streetClass`, 'a part in the cloth\'s own look has no street class of its own: give it a tint or a fabric');
    }
  });
  if (r.fabric !== undefined && !(isStr(r.fabric) && FABRIC_KEY.test(r.fabric))) bad('fabric', 'a fabric is <polyhaven|ambientcg|made|binarycloth|sketchfab>:<id> (sources/fabrics.json)');
  if (r.fabricScale !== undefined && !(typeof r.fabricScale === 'number' && r.fabricScale >= 0.1 && r.fabricScale <= 4)) bad('fabricScale', 'the fabric scale is a number 0.1..4');
  if (r.weave !== undefined && !['knit', 'woven', 'stretch'].includes(r.weave)) bad('weave', 'the weave is knit, woven or stretch');
  if (r.variantOf !== undefined && !(isStr(r.variantOf) && /^[a-z0-9][a-z0-9._-]*$/.test(r.variantOf) && r.variantOf !== r.id)) bad('variantOf', 'a variant names another recipe\'s id');
  if (r.uniform !== undefined && !(isStr(r.uniform) && /^[a-z0-9][a-z0-9-]*$/.test(r.uniform))) bad('uniform', 'a uniform is an id: lower case letters, digits and -');
  if (r.tints !== undefined && (!isRgb(r.tints.main) || (r.tints.trim !== undefined && !isRgb(r.tints.trim)) || (r.tints.buttons !== undefined && !isRgb(r.tints.buttons)) || (r.tints.metal !== undefined && !isRgb(r.tints.metal)))) bad('tints', 'tints are main, trim, buttons and metal, three numbers 0..1 each');
  if (r.copy !== undefined) {
    if (!r.copy || !isStr(r.copy.file) || !/^[a-z0-9][a-z0-9._-]*$/.test(r.copy.file)) bad('copy', 'a copy names its export: lower case letters, digits and . _ -');
    (r.copy?.looks ?? []).forEach((p, k) => {
      if (!p || !isStr(p.kind)) bad(`copy.looks[${k}]`, 'a look names the kind of piece it is for');
      else if ((p.tint !== undefined && !isRgb(p.tint)) || (p.fabric !== undefined && !(isStr(p.fabric) && FABRIC_KEY.test(p.fabric)))) bad(`copy.looks[${k}]`, 'a look\'s tint is three numbers 0..1, its fabric <source>:<id>');
    });
  }
  clothIssues(r.cloth, bad);
  blockIssues(r.colourBlocks, bad);
  const colours = (c: unknown) => c === undefined || (Array.isArray(c) && c.length >= 1 && c.length <= 4 && c.every(isRgb));
  if (!colours(r.fabricColours)) bad('fabricColours', 'a fabric\'s colours are one to four colours, three numbers 0..1 each');
  (r.parts ?? []).forEach((p, k) => { if (p && !colours(p.fabricColours)) bad(`parts[${k}].fabricColours`, 'a part\'s fabric colours are one to four colours, three numbers 0..1 each'); });
  if (!out.length) {
    const shape = adultShape({ category: categoryOf(r as Recipe), recipe: { block: r.block, params: paramsOf(r as Recipe) } });
    const minors = r.bands!.filter((x) => x !== 'adult');
    if (shape && minors.length) bad('bands', `${shape} is adult-only: never for ${minors.join(', ')} (D4)`);
  }
  return out;
}

/** a valid recipe, or a thrown error naming every problem */
/** the parts whose looks are a garment's own materials (parts.ts partLooks): a copy's (bespoke/copy.ts), else its parts' */
export function lookPartsOf(r: Pick<Recipe, 'parts' | 'copy'>): RecipePart[] { return r.copy ? r.copy.looks ?? [] : r.parts ?? []; }

export function checkRecipe(raw: unknown): Recipe {
  const issues = validateRecipe(raw);
  if (issues.length) throw new Error(`recipe ${String((raw as Recipe)?.id)}: ${issues.map((i) => `${i.field}: ${i.message}`).join('; ')}`);
  return raw as Recipe;
}

/** what a manifest keeps of a recipe (types.ts RecipeRef): its whole source with the parameters in full, so the
 *  shape wearable() reads is the one it was made with even when a block's defaults change */
export function recipeRef(r: Recipe): Recipe & { params: Record<string, ParamValue> } {
  return { ...r, params: paramsOf(r) };
}
