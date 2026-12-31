// The Wardrobe's Make section (Bespoke P3.4, ADR-0028 B6): a garment made from a block in the editor. Pick a block
// (or start from one of the repo's recipes), set its parameters, its parts and its fabric; each change made again in
// the importer's worker when the control is let go (a select at once, a number when it has rested a slider's pause),
// at the editor level alone (pipeline.ts ImportOptions.preview: bound and fitted at rest, without its own correctives
// or the street's levels), and worn by the character in its slot over the outfit until the section is left. The
// remake's time is shown, each part of it. "Copy recipe" gives the recipe as JSON: kept in tools/human/bespoke/recipes
// it is packed with the rest (tools/human/bespoke/pack.mjs), its QA and its look-check run on every band.
//
// ADR-0039 (Kobina's #7, #9, #13): the garment in hand is edited in the Garment tab on the right (GarmentPanel.tsx:
// makeItems here), shown when one is taken in hand; this section keeps the start, the status and the saves. "Save to
// the Outfit list" sends the recipe to the sandbox (POST /__bespoke), which keeps it in tools/human/bespoke/recipes/
// saved/ and packs it on its line's bands as every recipe is; the library is read again, and it is in the Outfit's
// lists. "Cloth in motion" makes its own correctives with it (the drape at the key poses), so it moves as it will.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { Panel } from '../../ui/panel/Panel';
import { button, buttons, check, custom, group, note, row, select, slider, sub, text, toggle, type Items } from '../../ui/panel/items';
import { BLOCKS, COLOUR_BLOCKS_MAX, applies, categoryOf, checkRecipe, paramsOf, type ColourBlock, type ParamValue, type Recipe, type RecipeCloth, type RecipePart } from '../../../human/wardrobe/bespoke/recipe';
import { COLLARS, COLLAR_STYLES, CUFF_STYLES, FRONT_POCKETS, PART_KINDS, PART_RANGES, POCKET_STYLES, ZIP_LENGTHS, buttonTone, collarOf, cuffHeight, partLooks } from '../../../human/wardrobe/bespoke/parts';
import type { MakeHandle } from '../../../human/wardrobe/bespoke/handles';
import { MakeGizmo, type HandleEdit } from './makeGizmo';
import { REGISTRY, adultShape, bandOf, wearable } from '../../../human/wardrobe/format/registry';
import { ADULT_AGE } from '../../../human/contract';
import type { AgeBand, GarmentLine } from '../../../human/wardrobe/format/types';
import { useHuman, type HumanEditor } from '../model';
import type { WardrobeDriver } from './driver';
import { FABRICS_URL } from '../../../human/wardrobe/look/detail';
import { importer, want } from './ImporterPanel';
import { revealGarment } from './garmentTab';
import type { MakeFabric } from '../../../human/wardrobe/look/fabrics';
import type { ImportReply } from './importer/protocol';
import { cssRgb, rgbCss } from '../../../human/wardrobe/look/library';
import { FabricColours, FabricPicker } from './FabricPicker';
import { keyOfRecipe, offersNow, paletteOf, recipeOfKey } from '../../../human/wardrobe/look/fabrics';
import { useMadeCloth } from './live';
import { keepMaking, makingFrom } from './making';
import type { RGB } from '../../../human/wardrobe/format/types';
import { Combobox, type ComboOption } from '../../ui/Combobox';
import { GarmentPicture } from './thumbs';

/** the repo's recipes, to start from (tools/human/bespoke/recipes) */
const RECIPES = Object.values(import.meta.glob<Recipe>('../../../../tools/human/bespoke/recipes/*.json', { eager: true, import: 'default' }))
  .sort((a, b) => a.id.localeCompare(b.id));
/** the recipes' variants (tools/human/bespoke/recipes/variants: a recipe with its fabric, colours, lengths or parts
 *  changed), under their own heading */
const VARIANTS = Object.values(import.meta.glob<Recipe>('../../../../tools/human/bespoke/recipes/variants/*.json', { eager: true, import: 'default' }))
  .sort((a, b) => a.id.localeCompare(b.id));
/** the blocks the section makes (ADR-0037: the skirt, the dress and the onesie too; the bra and the brief are the
 *  base layer's, adult-only, and made by recipe) */
const MADE_BLOCKS = ['bodice', 'trouser', 'skirt', 'dress', 'onesie'];
/** a block's heading in the recipe's list */
const LINE_LABEL: Record<string, string> = { men: 'men\'s', women: 'women\'s', unisex: 'unisex', toddler: 'toddler\'s' };
const BLOCK_TITLES: Record<string, string> = { bodice: 'Tops', trouser: 'Trousers and shorts', skirt: 'Skirts', dress: 'Dresses', onesie: 'One-pieces' };
/** a number's rest before it is made again: the slider's pause (ms) */
export const SLIDER_PAUSE = 300;
/** each part's own settings (parts.ts) */
const PART_SETTINGS: Record<string, { key: string; options: string[]; title: string }> = {
  collar: { key: 'style', options: [...COLLAR_STYLES], title: 'Collar' },
  placket: { key: 'length', options: ['full', 'short'], title: 'Placket' },
  cuffs: { key: 'style', options: [...CUFF_STYLES], title: 'Cuff' },
  pocket: { key: 'style', options: [...POCKET_STYLES], title: 'Pocket' },
  zip: { key: 'length', options: [...ZIP_LENGTHS], title: 'Zip' },
  neckBand: { key: 'style', options: ['rib', 'binding'], title: 'Neck band' },
  fly: { key: 'end', options: ['flush', 'tab'], title: 'Band end' },
};
const PART_TITLES: Record<string, string> = { collar: 'Collar', placket: 'Placket', cuffs: 'Cuffs', pocket: 'Pocket', waistband: 'Waistband', beltLoops: 'Belt loops', fly: 'Fly and its flap', pockets: 'Pockets', drawstring: 'Drawstring', snaps: 'Snaps', zip: 'Zip', hood: 'Hood', hemBand: 'Hem band', neckBand: 'Neck band', armBands: 'Armholes bound' };
/** a parameter's hint in the section, where it needs one */
const PARAM_HINTS: Record<string, string> = {
  sleeveWidth: 'More ease all down the sleeve (m over each side of the arm): a slim sleeve at its least, a full one at its most',
  sleeveEnd: 'More ease toward the sleeve\'s end (a long sleeve\'s from the elbow): full at the wrist, gathered into its cuff',
  sleeveHem: 'How deep the sleeve\'s hem is turned up: its row sewn this far from the edge (0: the cloth\'s own, 6 mm woven, 1.5 cm knit)',
  hemShape: 'Its hem\'s line: straight, curved (a casual shirt\'s, up 3.5 cm at the side seams) or a shirttail (a dress shirt\'s, up 7 cm at the sides, its back 3 cm longer)',
  waistSize: 'Its waist\'s girth over the body\'s (m): 0 cut snug on the waist, more a looser waist, up to 25 cm round (a trouser\'s 20), eased out down to the hips; under 0 taken in onto the skin, its inside on it at the least (a dress\'s at its seam to the skirt)',
  waistHeight: 'Its waist up or down from where it is cut (m): trousers\' and skirts\' waistbands, a dress\'s seam between its bodice and skirt (up, an empire waist; down, a dropped one)',
  layer: 'Its slot: the inner layer (a tee, a shirt), the mid (a hoodie, a jumper, worn over the inner) or the outer (a jacket, over both). A mid or an outer top is made further off the body',
};
/** a block's own hint for a parameter, over PARAM_HINTS: a skirt's and a dress's hem moved both ways from its length */
const BLOCK_HINTS: Record<string, Record<string, string>> = {
  skirt: { hemLength: 'Its hem moved from the length picked (m): up to 15 cm shorter (under 0) or 30 cm longer, so a mini, a knee or a full one is any length between. Made again when it rests' },
  dress: { hemLength: 'Its hem moved from the length picked (m): up to 15 cm shorter (under 0) or 30 cm longer, so a hip, a knee or a full one is any length between. Made again when it rests' },
};
/** a block's own names for a choice's values, over words(): a dress's tight fit is a pencil, its shortest a hip length */
const VALUE_LABELS: Record<string, Record<string, Record<string, string>>> = {
  skirt: { fit: { bodycon: 'Bodycon' } },
  dress: { fit: { tight: 'Pencil', bodycon: 'Bodycon' }, length: { booty: 'Hip (booty)' } },
};
const valueLabel = (block: string, k: string, v: string) => VALUE_LABELS[block]?.[k]?.[v] ?? words(v);

/** whether a recipe with this parameter's value is a shape the body may be offered: under 18 no adult-only one (D4,
 *  registry adultShape: the editor never offers it) */
function offered(r: Recipe, key: string, value: ParamValue, age: number): boolean {
  if (age >= ADULT_AGE) return true;
  const x = { ...r, params: { ...r.params, [key]: value } };
  try { return adultShape({ category: categoryOf(x), recipe: { block: x.block, params: paramsOf(x) } }) === null; } catch { return false; }
}
/** a number's largest value the body may be offered (the slit's height under 18: D4's slit above mid-thigh) */
function offeredMax(r: Recipe, key: string, min: number, max: number, age: number): number {
  if (offered(r, key, max, age)) return max;
  let lo = min, hi = max;
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (offered(r, key, m, age)) lo = m; else hi = m; }
  return lo;
}
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

type OwnCost = NonNullable<Extract<ImportReply, { type: 'make' }>['own']>;
interface MakeUi {
  recipe: Recipe | null;
  busy: boolean; error: string;
  /** the last remake's times (ms): the reference, made, bound and fitted, worn (all of it: `total`), then its look */
  ms: { reference: number; make: number; compute: number; wear: number; total: number; look?: number } | null;
  issues: string[];
  fabrics: MakeFabric[];
  made: number;
  /** its own correctives made with it (ADR-0039): the cloth in motion; and what the last ones cost */
  motion: boolean; own: OwnCost | null;
  /** the saves: the name it is saved by, one on its way, the last one's outcome, and the saved recipes */
  saveName: string; saving: boolean; saveNote: { text: string; bad: boolean } | null; saved: Recipe[];
  /** the last made garment's handles for the picture (bespoke/handles.ts), and whether they are shown */
  handles: MakeHandle[]; showHandles: boolean;
}
export const useMake = create<MakeUi>(() => ({ recipe: null, busy: false, error: '', ms: null, issues: [], fabrics: [], made: 0, motion: false, own: null, saveName: '', saving: false, saveNote: null, saved: [], handles: [], showHandles: true }));
const set = useMake.setState;
const get = useMake.getState;

/** a recipe's id for the made garment's manifest: a new one a remake (the worker's caches keep by id) */
let serial = 0;

/** the lines a body can wear of a block's (D3: the line's bands; every line on any body, ADR-0035) */
function linesFor(block: string, band: AgeBand | null): GarmentLine[] {
  return (BLOCKS[block]?.lines ?? []).filter((l) => {
    const x = REGISTRY.lines[l] as { bands: AgeBand[] } | undefined;
    return !!x && !!band && x.bands.includes(band);
  });
}

/** a new recipe of a block for the body on show: the line its sex leans to (the men's from 0.5, the women's below),
 *  else the first it can wear; any other is a select away */
function fresh(block: string, band: AgeBand | null, sex: number): Recipe {
  const lines = linesFor(block, band), lean: GarmentLine = sex >= 0.5 ? 'men' : 'women';
  const line = lines.includes(lean) ? lean : lines.find((l) => l !== 'unisex') ?? lines[0] ?? 'unisex';
  return { schema: 1, id: `${line}-${block}`, name: `${words(block)} (made)`, line, block, bands: band ? [band] : ['adult'], params: {}, parts: [], weave: 'woven' };
}

async function remake(driver: WardrobeDriver): Promise<void> {
  const r0 = get().recipe, dna = useHuman.getState().dna;
  if (!r0 || !dna) return;
  const band = bandOf(dna.body.age);
  if (!band) return;
  const n = ++serial;
  set({ busy: true, error: '' });
  try {
    const recipe = checkRecipe({ ...r0, bands: [band] });
    // (the one in its own colours when its pattern is the fabric's, as a part's)
    const fabric = get().fabrics.find((f) => f.source === recipe.fabric && !!f.colour === (recipe.pattern === 'fabric')) ?? get().fabrics.find((f) => f.source === recipe.fabric || f.name === recipe.fabric?.split(':')[1]);
    // (each part in a fabric of its own: its library entry, the one in its own colours when its pattern is the fabric's)
    const partFabrics: Record<string, MakeFabric & { scale?: number }> = {};
    for (const l of partLooks(recipe.parts)) {
      if (!l.part.fabric) continue;
      const own = l.part.pattern === 'fabric', f = get().fabrics.find((x) => x.source === l.part.fabric && !!x.colour === own) ?? get().fabrics.find((x) => x.source === l.part.fabric);
      if (f) partFabrics[l.slot] = { ...f, ...(l.part.fabricScale !== undefined ? { scale: l.part.fabricScale } : {}) };
    }
    const { c } = importer();
    const t0 = performance.now();
    // (made on the character's own body: the line picks the cut; the fit then starts from this body)
    const body = JSON.stringify(dna.body).slice(1, -1);
    const r = want(await c.ask({ type: 'make', recipe, band, body, ...(fabric ? { fabric } : {}), ...(Object.keys(partFabrics).length ? { partFabrics } : {}), ...(get().motion ? { motion: true } : {}) }), 'make');
    // (a later change already on its way: this one is not worn)
    if (n !== serial) return;
    const id = `made/${recipe.id}/${n}`;
    const manifest = { ...r.manifest, id, name: `${recipe.name}` };
    const wear = await driver.wearMade(manifest, r.lod);
    // (its colour, the recipe's tint: drawn over the fabric, as the Outfit tab's)
    const tints = get().recipe?.tints;
    if (tints) driver.setMadeTint(id, { main: tints.main });
    const ms = { reference: r.ms.reference, make: r.ms.make, compute: r.ms.compute, wear, total: performance.now() - t0 };
    set({ ms, issues: r.issues, made: get().made + 1, busy: false, own: r.own ?? null, handles: r.handles ?? [] });
    // (its look after it is worn: the seams and the folds a moment later)
    const l = want(await c.ask({ type: 'look' }), 'look');
    if (n !== serial) return;
    driver.setMadeLook(id, l.detail, l.rgba);
    set({ ms: { ...ms, look: l.ms } });
  } catch (e) {
    if (n === serial) set({ error: e instanceof Error ? e.message : String(e) });
  } finally { if (n === serial) set({ busy: false }); }
}

/** the made garment's colour (Kobina's #6): its recipe's `tints.main`, drawn at once over its fabric (no remake), kept
 *  in the recipe it copies; "As made" the fabric's own or the grey */
function MadeColour({ driver }: { driver: WardrobeDriver }) {
  const r = useMake((x) => x.recipe), made = useMake((x) => x.made);
  if (!r) return null;
  const f = useMake.getState().fabrics.find((x) => x.source === r.fabric);
  const own: RGB = f?.colour ? [1, 1, 1] : [0.62, 0.63, 0.6];
  const c = r.tints?.main ?? own;
  const put = (main: RGB | null) => {
    set({ recipe: { ...r, tints: main ? { ...(r.tints ?? {}), main } : undefined } });
    keepMaking(`${r.name}: colour`, true);
    const id = driver.madeId;
    if (id) driver.setMadeTint(id, { main: main ?? own });
  };
  // (its buttons' colour (Kobina, 26 Nov: "I should be able to set button color"): tonal to the cloth until set, drawn
  // at once (the made garment's buttons slot) and kept in the recipe's tints)
  const id = driver.madeId, hasButtons = !!id && !!driver.garment(id)?.tintSlots.some((x) => x.name === 'buttons');
  const putButtons = (b: RGB) => {
    set({ recipe: { ...r, tints: { ...(r.tints ?? { main: c }), buttons: b } } });
    keepMaking(`${r.name}: buttons' colour`, true);
    if (id) driver.setMadeTint(id, { buttons: b });
  };
  void made;
  return (
    <div className="chm-wd-tints" role="group" aria-label="The garment's colour">
      <label className="chm-wd-tint" title={f?.colour ? 'Over the fabric\'s own colours' : 'Its colour'}>
        <input type="color" value={rgbCss(c)} aria-label="The garment's colour" onChange={(e) => put(cssRgb(e.target.value))} />
        <span>{f?.colour ? 'Tint' : 'Colour'}</span>
      </label>
      {hasButtons && (
        <label className="chm-wd-tint" title="Its buttons' colour: tonal to the cloth until set">
          <input type="color" value={rgbCss(r.tints?.buttons ?? buttonTone(c))} aria-label="The buttons' colour" onChange={(e) => putButtons(cssRgb(e.target.value))} />
          <span>Buttons</span>
        </label>
      )}
      {r.tints && <button type="button" className="chm-link" onClick={() => put(null)}><Icon name="chm.reset" size={12} /> As made</button>}
    </div>
  );
}

/** the made garment's fabric in its own colours, each colour its picker (Kobina, 27 Nov: "every fabric its own colour
 *  option", a many-coloured one colour by colour): drawn at once (no remake), kept in the recipe's fabricColours, which
 *  the next remake bakes into its material */
function MadeFabricColours({ driver }: { driver: WardrobeDriver }) {
  const r = useMake((x) => x.recipe);
  if (!r?.fabric) return null;
  const name = offersNow().find((o) => o.key === keyOfRecipe(r))?.f.name ?? '';
  const putColours = (c: RGB[] | undefined) => {
    set({ recipe: { ...get().recipe!, fabricColours: c } });
    keepMaking(`${r.name}: fabric colours`, true);
    const id = driver.madeId;
    if (id) driver.setMadeColours(id, { fabricColours: c ?? paletteOf(name) });
  };
  return <FabricColours name={name} value={r.fabricColours} onChange={putColours} />;
}

/** a colour block's region as Make names it */
const BLOCK_REGIONS: { value: ColourBlock['region']; label: string }[] = [
  { value: 'above', label: 'Above a line' }, { value: 'below', label: 'Below a line' }, { value: 'sides', label: 'Side panels' }];
const BLOCK_ON: { value: NonNullable<ColourBlock['on']>; label: string }[] = [
  { value: 'all', label: 'Body and sleeves' }, { value: 'body', label: 'The body' }, { value: 'sleeves', label: 'The sleeves' }];
/** a new colour block: the next a band under the chest, then the sleeves, then side panels, then the hem */
const BLOCK_STARTS: ColourBlock[] = [
  { tint: [0.16, 0.2, 0.32], region: 'above', at: 0.62 },
  { tint: [0.85, 0.85, 0.82], region: 'above', at: 0, on: 'sleeves' },
  { tint: [0.12, 0.12, 0.13], region: 'sides', width: 0.18 },
  { tint: [0.55, 0.12, 0.12], region: 'below', at: 0.18 },
];

/** a bodice's colour blocks (Kobina, 27 Nov: the colour-blocked tees, sweatshirts, polo and tanks): each a region of the
 *  cloth in its colour, over the ones before; drawn at once over the made garment (no remake: the next one is made
 *  with them), kept in the recipe's colourBlocks, each block a tint slot of its own in the Outfit */
function blockItems(driver: WardrobeDriver): Items {
  const now = () => get().recipe?.colourBlocks ?? [];
  const putBlocks = (next: ColourBlock[], label: string | null, coalesce = false) => {
    const r = get().recipe;
    if (!r) return;
    set({ recipe: { ...r, colourBlocks: next.length ? next : undefined } });
    keepMaking(label === null ? null : `${r.name}: ${label}`, coalesce);
    const id = driver.madeId;
    if (id) driver.setMadeColours(id, { blocks: next });
  };
  const setB = (i: number, patch: Partial<ColourBlock>, label: string | null, coalesce = false) =>
    putBlocks(now().map((b, k) => {
      if (k !== i) return b;
      const next: ColourBlock = { ...b, ...patch };
      for (const f of ['at', 'tilt', 'width', 'from', 'to', 'on'] as const) if (next[f] === undefined) delete next[f];
      return next;
    }), label, coalesce);
  const pct = (v: number | undefined, d: number) => Math.round((v ?? d) * 100);
  const blocks = now();
  return [
    ...blocks.map((b, i) => {
      const n = `Block ${i + 1}`, line = b.region !== 'sides';
      return sub(n, [
        custom(`block-${i}-head`, () => (
          <div className="chm-wd-tints" role="group" aria-label={`${n}: its colour`}>
            <label className="chm-wd-tint" title={`${n}'s colour (in the Outfit, a colour slot of its own)`}>
              <input type="color" value={rgbCss(b.tint)} aria-label={`${n}: its colour`} onChange={(e) => setB(i, { tint: cssRgb(e.target.value) }, 'colour block\'s colour', true)} />
              <span>Colour</span>
            </label>
            <button type="button" className="chm-link" onClick={() => putBlocks(now().filter((_, k) => k !== i), 'colour block taken off')} title={`${n} taken off`}><Icon name="chm.clear" size={12} /> Remove</button>
          </div>
        )),
        select('Region', b.region, BLOCK_REGIONS, (v) => setB(i, { region: v as ColourBlock['region'] }, 'colour block\'s region'), { key: `block-${i}-region`,
          hint: 'Above or below a line across it (a yoke, a hem band, a diagonal), or a panel down each side seam (a sporty tank\'s)' }),
        select('On', b.on ?? 'all', BLOCK_ON, (v) => setB(i, { on: v === 'all' ? undefined : v as ColourBlock['on'] }, 'colour block\'s cloth'), { key: `block-${i}-on`,
          hint: 'Which cloth it colours: the body and the sleeves (the sleeves let down beside it), the body alone or the sleeves alone. A part (a collar, a band, a pocket) keeps its own colour' }),
        line ? slider('Height (%)', pct(b.at, 0.5), [0, 100, 1], (v) => setB(i, { at: Math.round(v) / 100 }, null), { key: `block-${i}-at`, history: `${n}: height`,
          hint: 'Its line\'s height up the cloth: 0 the hem, 100 the top of the shoulders' }) : null,
        line ? slider('Tilt (%)', pct(b.tilt, 0), [-100, 100, 1], (v) => setB(i, { tilt: Math.abs(v) < 0.5 ? undefined : Math.round(v) / 100 }, null), { key: `block-${i}-tilt`, history: `${n}: tilt`,
          hint: 'Its line rising this share of the height toward the wearer\'s left side, falling as much to the right: a diagonal (a polo\'s)' }) : null,
        !line ? slider('Width (%)', pct(b.width, 0.2), [2, 100, 1], (v) => setB(i, { width: Math.round(v) / 100 }, null), { key: `block-${i}-width`, history: `${n}: width`,
          hint: 'Each side panel\'s width: this share of the half round from the front\'s middle to the back\'s' }) : null,
        !line ? slider('From (%)', pct(b.from, 0), [0, 100, 1], (v) => setB(i, { from: Math.round(v) / 100 }, null), { key: `block-${i}-from`, history: `${n}: from`,
          hint: 'Where the side panels start up the cloth: 0 the hem' }) : null,
        !line ? slider('To (%)', pct(b.to, 1), [0, 100, 1], (v) => setB(i, { to: Math.round(v) / 100 }, null), { key: `block-${i}-to`, history: `${n}: to`,
          hint: 'Where the side panels end up the cloth: 100 the top of the shoulders' }) : null,
      ], { key: `block-${i}` });
    }),
    blocks.length < COLOUR_BLOCKS_MAX ? buttons(button('Add a colour block', () => putBlocks([...now(), BLOCK_STARTS[now().length] ?? BLOCK_STARTS[0]], 'colour block added'),
      { title: 'A region of the cloth in a colour of its own, over the blocks before it (four at most)' })) : null,
    !blocks.length && note('None yet: the cloth is one colour, as the Cloth section sets it.', { inline: true }),
  ];
}

/** a part's own look (Kobina, 26 Nov: "garments are sometimes not made of the same fabric in every part but different
 *  fabric, colors and others in other parts"): its colour over the garment's, its fabric the garment's until one is
 *  picked; made again when it rests */
function PartLook({ driver, kind }: { driver: WardrobeDriver; kind: string }) {
  const r = useMake((x) => x.recipe);
  const parts = r?.parts ?? [], k = parts.findIndex((x) => x.kind === kind);
  if (!r || k < 0) return null;
  const part = parts[k], main = r.tints?.main ?? [0.62, 0.63, 0.6], c = part.tint ?? main;
  const setLook = (patch: Partial<RecipePart>, later = false) => {
    const next = { ...part, ...patch };
    for (const f of ['tint', 'fabric', 'pattern', 'fabricScale', 'fabricColours'] as const) if (next[f] === undefined) delete next[f];
    put(driver, { parts: parts.map((x, i) => (i === k ? next : x)) }, later, true, later);
  };
  const title = PART_TITLES[kind] ?? words(kind);
  return (
    <div className="chm-wd-partlook" role="group" aria-label={`${title}: its look`}>
      <div className="chm-wd-tints">
        <label className="chm-wd-tint" title={part.tint ? 'Its own colour' : 'The garment\'s colour: pick one of its own'}>
          <input type="color" value={rgbCss(c)} aria-label={`${title}: its colour`} onChange={(e) => setLook({ tint: cssRgb(e.target.value) }, true)} />
          <span>{part.tint ? 'Its colour' : 'Garment\'s colour'}</span>
        </label>
        {part.tint && <button type="button" className="chm-link" onClick={() => setLook({ tint: undefined })}><Icon name="chm.reset" size={12} /> The garment's</button>}
      </div>
      <FabricPicker value={keyOfRecipe(part)} tint={rgbCss(c)} scale={1} none="The garment's fabric"
        onPick={(key) => { const f = key ? recipeOfKey(key) : {}; setLook({ fabric: f.fabric, pattern: f.pattern, fabricScale: f.fabricScale, fabricColours: undefined }); }} />
      {part.pattern === 'fabric' && (
        // (its fabric in its own colours: each colour its picker, made again when it rests)
        <FabricColours name={offersNow().find((o) => o.key === keyOfRecipe(part))?.f.name ?? ''} value={part.fabricColours} label={`${title}: fabric colours`}
          onChange={(c) => setLook({ fabricColours: c }, true)} />
      )}
    </div>
  );
}

export function MakeStatus() {
  const s = useMake();
  const ms = s.ms;
  const text = s.busy ? (s.motion ? 'Making it, and its cloth in motion: a few seconds…' : 'Making…') : s.error ? s.error
    : ms ? `Made and worn in ${Math.round(ms.total)} ms (the reference ${Math.round(ms.reference)}, the editor level ${Math.round(ms.make)}, bound ${Math.round(ms.compute)}${s.own ? ' with its own correctives' : ''}, fitted and worn ${Math.round(ms.wear)}); ${ms.look === undefined ? 'its seams and folds next…' : `its seams and folds ${Math.round(ms.look)} ms after`}`
      : 'Pick a block, or a recipe to start from';
  return <p className={`chm-wd-status${s.error ? ' bad' : ''}`} role="status"><Icon name="chm.bake" size={13} /> {text}</p>;
}

// ---- the garment in hand: a change made again at once (a select) or at a slider's pause
let timer: number | null = null;
/** the garment in hand's stiffness (a top's, its recipe's: ADR-0042), from the Garment tab's Physics; made again when
 *  it rests */
export function setMadeStiffness(driver: WardrobeDriver, v: number): void {
  const r = get().recipe;
  if (r) put(driver, { params: { ...r.params, stiffness: Math.round(v * 100) / 100 } }, true);
}
/** the garment in hand's recipe stiffness (a top's), or null */
export function madeStiffness(): number | null { const r = get().recipe; return r && BLOCKS[r.block]?.params.stiffness ? Number(paramsOf(r).stiffness) : null; }

/** a change to the garment in hand: made again at once, or `later` at a slider's pause; one undo step (making.ts),
 *  or (`step` false) into the one a slider's drag opened; `coalesce`: a colour picker's drag one step */
function put(driver: WardrobeDriver, patch: Partial<Recipe>, later = false, step = !later, coalesce = false): void {
  const was = get().recipe!;
  set({ recipe: { ...was, ...patch } });
  held = driver;
  keepMaking(step ? `${was.name}: ${changeOf(was, patch)}` : null, coalesce);
  if (timer) clearTimeout(timer);
  timer = null;
  if (later) timer = window.setTimeout(() => { timer = null; void remake(driver); }, SLIDER_PAUSE);
  else void remake(driver);
}

/** what a change to the garment in hand changes, for its undo step: a parameter's or a part's name, else the field's */
function changeOf(r: Recipe, patch: Partial<Recipe>): string {
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const p = patch.params && Object.keys(patch.params).find((k) => !same(patch.params![k], r.params[k]));
  if (p) return words(p).toLowerCase();
  if (patch.parts) {
    const was = r.parts ?? [], now = patch.parts;
    const k = now.find((x) => !was.some((y) => same(x, y)))?.kind ?? was.find((y) => !now.some((x) => same(x, y)))?.kind;
    if (k) return (PART_TITLES[k] ?? words(k)).toLowerCase();
  }
  const k = Object.keys(patch).find((x) => !same(patch[x as keyof Recipe], r[x as keyof Recipe])) ?? 'shape';
  return k === 'fabricScale' ? 'weave size' : k === 'tints' ? 'colour' : words(k).toLowerCase();
}

// ---- undo (making.ts): the garment in hand kept in the humans row with its cloth, and put back by an undo or a redo:
// made again as it was then, or taken off (none in hand then)
/** the driver the garment in hand is worn by (the last start's or change's) */
let held: WardrobeDriver | null = null;
makingFrom({
  now: () => get().recipe,
  back: (r) => {
    const cur = get().recipe;
    if (JSON.stringify(r) === JSON.stringify(cur)) return;
    if (timer) clearTimeout(timer);
    timer = null;
    handleDrag = null;
    if (!r) { set({ recipe: null, ms: null, issues: [], own: null, saveNote: null }); serial++; held?.endMade(); return; }
    // (the id and name it was saved by kept: a step from before its save is not another garment)
    const saved = cur && cur.id.startsWith('saved-') && !r.id.startsWith('saved-') && cur.block === r.block ? { id: cur.id, name: cur.name } : {};
    set({ recipe: { ...r, ...saved }, ...(cur ? {} : { ms: null, issues: [], own: null, saveNote: null }) });
    if (held) void remake(held);
  },
});

/** a handle being dragged: its drag's undo step (the history's last when it was opened), null when none is open. A drag
 *  let go where it started sends no release (makeGizmo.ts up), so a step is open only while it is still the last */
let handleDrag: unknown = null;
/** a handle's drag in the picture (makeGizmo.ts) put on the recipe: a parameter (no further than this body may be
 *  offered, as its slider) or a part's field; made again at the drag's pauses and at once on release */
function editHandles(driver: WardrobeDriver, edit: HandleEdit, done: boolean): void {
  const r = get().recipe;
  if (!r) return;
  const params = { ...r.params };
  let parts = r.parts ?? [];
  const age = useHuman.getState().dna?.body.age ?? 0, spec = BLOCKS[r.block];
  for (const e of edit) {
    if ('param' in e.target) {
      const k = e.target.param, ps = spec?.params[k];
      params[k] = ps ? Math.min(e.value, offeredMax(r, k, ps.min ?? 0, ps.max ?? 1, age)) : e.value;
    } else {
      const { part, field } = e.target;
      parts = parts.map((x) => (x.kind === part ? { ...x, [field]: e.value } : x));
    }
  }
  // (one undo step a drag: opened by its first move)
  const top = () => { const p = useEditor.getState().past; return p[p.length - 1] ?? null; };
  const first = handleDrag === null || handleDrag !== top();
  put(driver, { params, parts }, !done, first);
  handleDrag = done ? null : top();
}

/** the handles drawn on the picture while the Make section is shown, a garment is in hand and they are wanted */
function MakeHandles({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const show = useMake((x) => x.showHandles && !!x.recipe);
  useEffect(() => {
    const st = editor.stage;
    if (!st || !show) return;
    const z = new MakeGizmo(st, () => ({ id: driver.madeId, handles: get().handles }), (edit, done) => editHandles(driver, edit, done));
    st.panelTool = z;
    const un = useMake.subscribe((s, p) => { if (s.made !== p.made || s.handles !== p.handles) z.update(); });
    return () => { un(); if (st.panelTool === z) st.panelTool = null; z.dispose(); };
  }, [editor, driver, show]);
  return null;
}

/** a recipe taken in hand: made and worn, its name the one it is saved by, and the Garment tab shown */
export function startMake(rec: Recipe, driver: WardrobeDriver, tint?: RGB): void {
  // (its cloth as saved, if it was: the Physics tab's to change while it is in hand, saved with it again)
  const { cloth, ...r } = structuredClone(rec);
  if (tint) r.tints = { ...(r.tints ?? {}), main: tint };
  set({ recipe: r, ms: null, issues: [], own: null, saveName: rec.id.startsWith('saved-') ? rec.name : '', saveNote: null });
  // (another garment in hand: its cloth as saved with it, else its fabric's)
  useMadeCloth.setState({ ...(cloth ?? {}) }, true);
  held = driver;
  keepMaking(`Make: ${r.name}`);
  void remake(driver);
  revealGarment();
}

/** a saved recipe's id: its line and its name, lower case (saved-<line>-<name>) */
const savedId = (line: string, name: string) => `saved-${line}-${name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'garment'}`;

/** a save's packing as the sandbox reports it (tools/sandbox-server.mjs GET /__bespoke?job=) */
interface SaveJob { id: string; name: string; bands: AgeBand[]; state: 'waiting' | 'packing' | 'done' | 'failed'; rows: { ok: boolean; band: string; line: string }[]; log: string[]; t0: number; ms: number }
/** how often a save's packing is asked after (ms) */
const SAVE_POLL = 4000;
const secs = (ms: number) => (ms < 90e3 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60e3)} min ${Math.round((ms % 60e3) / 1000)} s`);

/** the garment in hand saved to the Outfit list (ADR-0039): the sandbox keeps the recipe and packs it on its line's
 *  bands (never an adult-only shape under 18, D4), this body's band first; each band read into the library as it
 *  lands. The packing takes minutes (the street's levels, the cloth's own correctives at each, the QA): the section
 *  is not held while it goes on */
/** the garment in hand's cloth as the Physics tab left it, to save with its recipe (Kobina, 26 Nov: "Yes, save them"):
 *  its weight, wrinkles, the rules turned off, its pins, and its stiffness unless it is a top's (its params' own) */
function clothToSave(r: Recipe): RecipeCloth | undefined {
  const m = useMadeCloth.getState(), top = !!BLOCKS[r.block]?.params.stiffness;
  const off = { ...(m.carry?.opening === false ? { opening: false } : {}), ...(m.carry?.rest === false ? { rest: false } : {}) };
  const c: RecipeCloth = {
    ...(m.stiffness !== undefined && !top ? { stiffness: m.stiffness } : {}),
    ...(m.weight !== undefined ? { weight: m.weight } : {}),
    ...(m.wrinkles !== undefined ? { wrinkles: m.wrinkles } : {}),
    ...(Object.keys(off).length ? { carry: off } : {}),
    ...(m.pins?.length ? { pins: m.pins } : {}),
  };
  return Object.keys(c).length ? c : undefined;
}

export async function saveMade(driver: WardrobeDriver): Promise<void> {
  const r = get().recipe, dna = useHuman.getState().dna;
  if (!r || get().saving) return;
  const name = get().saveName.trim() || r.name;
  const lineBands = (REGISTRY.lines[r.line] as { bands: AgeBand[] } | undefined)?.bands ?? r.bands;
  const shape = adultShape({ category: categoryOf(r), recipe: { block: r.block, params: paramsOf(r) } });
  const here = dna ? bandOf(dna.body.age) : null;
  const bands = (shape ? lineBands.filter((b) => b === 'adult') : [...lineBands]).sort((a, b) => Number(b === here) - Number(a === here));
  const note = (text: string, bad = false) => set({ saveNote: { text, bad } });
  set({ saving: true });
  note(`Saving “${name}”: packing it on ${bands.join(', then ')}, as every recipe is (the street's levels, the cloth's own correctives, the QA): a top in under a minute, a skirt or a dress minutes. Keep working`);
  try {
    if (!bands.length) throw new Error(`${shape} is adult-only, and the ${r.line} line has no adult band`);
    const cloth = clothToSave(r);
    const recipe = checkRecipe({ ...r, id: savedId(r.line, name), name, bands, ...(cloth ? { cloth } : {}) });
    const res = await fetch('/__bespoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipe }) });
    if (res.status === 404) throw new Error('the sandbox has no /__bespoke: start Adam with npm run dev (tools/sandbox-server.mjs)');
    if (res.status === 409) throw new Error(`“${name}” is being packed already`);
    if (!res.ok) throw new Error(`the sandbox answered ${res.status}: ${await res.text()}`);
    // (the garment in hand is the saved one now: Save again replaces it)
    const cur = get().recipe;
    if (cur) set({ recipe: { ...cur, id: recipe.id, name }, saveName: name });
    let seen = 0, job = (await res.json()) as SaveJob;
    for (;;) {
      const landed = job.rows.length;
      if (landed > seen) {
        seen = landed;
        if (job.rows.some((x) => x.ok)) await driver.loadLibrary(true);
      }
      const ok = job.rows.filter((x) => x.ok).map((x) => x.band), bad = job.rows.filter((x) => !x.ok);
      const left = job.bands.filter((b) => !job.rows.some((x) => x.band === b));
      const so = `${ok.length ? `in the Outfit list for ${ok.join(' and ')}` : ''}${bad.length ? `${ok.length ? '; ' : ''}not for ${bad.map((x) => `${x.band} (${x.line.replace(/^\S+\s+\S+\s*/, '')})`).join(', ')}` : ''}`;
      if (job.state === 'done' || job.state === 'failed') {
        const kept = { ...recipe, bands: recipe.bands.filter((b) => ok.includes(b)) };
        if (ok.length) set({ saved: [...get().saved.filter((x) => x.id !== kept.id), kept] });
        note(job.state === 'done' ? `Saved “${name}” in ${secs(job.ms)}: ${so}` : `Not saved: ${so || job.log.slice(-2).join('; ') || 'nothing packed'}`, job.state !== 'done' || bad.length > 0);
        break;
      }
      note(`Saving “${name}”: ${job.state === 'waiting' ? 'waiting for another save to finish' : `packing on ${left[0] ?? '…'}`} (${secs(Date.now() - job.t0)} so far)${so ? `; ${so}` : ''}. Keep working: the section is free`);
      await new Promise((ok2) => setTimeout(ok2, SAVE_POLL));
      const q = await fetch(`/__bespoke?job=${encodeURIComponent(recipe.id)}`);
      if (!q.ok) throw new Error(`the save's packing: HTTP ${q.status}`);
      job = (await q.json()) as SaveJob;
    }
  } catch (e) {
    note(e instanceof Error ? e.message : String(e), true);
  } finally { set({ saving: false }); }
}

/** the drape's parameters (shown under Drape and motion, not the shape), and their hints: a hang's drape (ADR-0036) */
const DRAPE_HINTS: Record<string, string> = {
  drape: 'How far it falls from what holds it up (the waist, the bodice) onto the body under gravity: 0 as made, 1 let fall. Made again when it rests',
};
/** the parameters the Garment tab's Physics sets, not Make's lists (Kobina, 26 Nov: "so they're not repeated"): a top's
 *  stiffness (ADR-0042) */
const PHYSICS_PARAMS = new Set(['stiffness']);

/** the collars as the Neck choice names them */
const COLLAR_TITLES: Record<string, string> = {
  point: 'Point collar', semiSpread: 'Semi-spread collar', spread: 'Spread collar', cutaway: 'Cutaway collar', club: 'Club (round) collar',
  buttonDown: 'Button-down collar', polo: 'Polo collar', mandarin: 'Band (mandarin) collar', camp: 'Camp collar', blouse: 'Blouse collar',
};
const styleOf = (c: RecipePart | undefined) => (c ? (String(c.style ?? 'point') === 'shirt' ? 'point' : String(c.style ?? 'point')) : null);

/** a top's neck and its collar as one choice (Kobina, 25 Nov: "how is collar not a type of neck. and why is there only
 *  one collar type"): the necklines, then each collar on its own neckline (a camp collar's open V, the rest the crew's),
 *  its placket put on with it (a polo's short); a neckline without a collar takes a full placket off with the collar (a
 *  tee has none) and keeps a short one (a Henley's) */
function neckItem(driver: WardrobeDriver, r: Recipe, age: number, necks: string[]) {
  const parts = r.parts ?? [], collar = parts.find((x) => x.kind === 'collar'), style = styleOf(collar);
  const value = style ? `collar:${style}` : `neck:${String(paramsOf(r).neck)}`;
  const options = [
    ...necks.map((n) => ({ value: `neck:${n}`, label: n === 'camp' ? 'Open V (no collar)' : n === 'v' ? 'V' : words(n) })),
    ...COLLAR_STYLES.filter((c) => offered(r, 'neck', c === 'camp' ? 'camp' : 'crew', age)).map((c) => ({ value: `collar:${c}`, label: COLLAR_TITLES[c] ?? words(c) })),
  ];
  return select('Neck', value, options, (v) => {
    const [kind, name] = v.split(':');
    const rest = parts.filter((x) => x.kind !== 'collar'), placket = rest.find((x) => x.kind === 'placket');
    if (kind === 'neck') {
      put(driver, { params: { ...r.params, neck: name }, parts: rest.filter((x) => !(collar && x.kind === 'placket' && x.length !== 'short')) });
      return;
    }
    // (a polo's placket short; a shirt's full, unless it was a shirt's already and made short by hand)
    const { length: _l, ...pl } = placket ?? { kind: 'placket' };
    const length = name === 'polo' ? 'short' : style && style !== 'polo' ? placket?.length : undefined;
    put(driver, { params: { ...r.params, neck: name === 'camp' ? 'camp' : 'crew' }, parts: [...rest.filter((x) => x.kind !== 'placket'), { kind: 'collar', style: name }, { ...pl, kind: 'placket', ...(length ? { length } : {}) }] });
  }, { key: 'p-neck', hint: 'The neckline, or a collar on it: a shirt\'s (point, semi-spread, spread, cutaway, club, button-down), a polo\'s, a band, a camp\'s, a blouse\'s. A collar comes with its placket' });
}

/** a collar's shape (its style's as the trade cuts it, parts.ts COLLARS; each changed here kept on the recipe's part) */
function collarItems(driver: WardrobeDriver, r: Recipe) {
  const parts = r.parts ?? [], c = parts.find((x) => x.kind === 'collar'), style = styleOf(c);
  if (!c || !style || !COLLARS[style]) return null;
  const C = collarOf(c), edited = ['stand', 'standBack', 'point', 'spread', 'tie', 'round', 'roll'].some((k) => k in c);
  const setC = (patch: Record<string, number>) => put(driver, { parts: parts.map((x) => (x === c ? { ...x, ...patch } : x)) }, true);
  /** its switches on the part (`open`, `tipButtons`), left off it when off */
  const flags = { ...(c.open === true ? { open: true } : {}), ...(c.tipButtons === true ? { tipButtons: true } : {}) };
  const setFlag = (k: 'open' | 'tipButtons', v: boolean) => put(driver, { parts: parts.map((x) => {
    if (x !== c) return x;
    const { [k]: _, ...rest } = x;
    return v ? { ...rest, kind: x.kind, [k]: true } : { ...rest, kind: x.kind };
  }) });
  const cm = (label: string, key: keyof typeof PART_RANGES.collar, v: number, hint: string) =>
    slider(label, Math.round(v * 1000) / 10, [PART_RANGES.collar[key][0] * 100, PART_RANGES.collar[key][1] * 100, 0.1], (x) => setC({ [key]: Math.round(x * 10) / 1000 }), { key: `collar-${key}`, hint: `${hint}. Made again when it rests` });
  return group(`${COLLAR_TITLES[style]}${edited ? ' · edited' : ''}`, [
    cm('Stand, front (cm)', 'stand', C.stand[0], 'The band\'s height at the front, under the points (the blue dot at its top in the picture)'),
    cm('Stand, back (cm)', 'standBack', C.stand[1], 'The band\'s height at the back of the neck (the blue dot behind)'),
    ...(C.point > 0 ? [
      cm('Point length (cm)', 'point', C.point, 'From the top of the stand beside the middle to each tip (a yellow dot at each tip: down)'),
      cm('Spread (cm)', 'spread', C.spread, 'Between the two tips: a point collar\'s 9, a spread\'s 12, a cutaway\'s 16 (a tip\'s yellow dot: across)'),
      cm('Tie space (cm)', 'tie', C.tie, 'Between the two leaves where they leave the stand'),
      slider('Point rounding', C.round, [0, 1, 0.01], (v) => setC({ round: Math.round(v * 100) / 100 }), { key: 'collar-round', hint: 'The tips cut square (0) or round as a club collar\'s (1). Made again when it rests' }),
      cm('Roll (cm)', 'roll', C.roll, 'How far the leaf stands off the stand where it folds over it'),
    ] : []),
    // (how it is worn and what is on it, not its shape: kept when the shape goes back to the style's)
    C.lap && !parts.some((x) => x.kind === 'zip')
      ? toggle('Open at the neck', c.open === true, (v) => setFlag('open', v), { key: 'collar-open', hint: 'Its top button undone: the stand\'s ends apart, the front open in a V to the first button done up, the points fallen further apart' })
      : null,
    C.point > 0 && style !== 'buttonDown'
      ? toggle('Buttons on the points', c.tipButtons === true, (v) => setFlag('tipButtons', v), { key: 'collar-tip-buttons', hint: 'A small button through each point, as a button-down collar\'s' })
      : null,
    edited ? buttons(button('As the style', () => put(driver, { parts: parts.map((x) => (x === c ? { kind: 'collar', style, ...flags } : x)) }), { title: 'Its shape back to the style\'s' })) : null,
  ], { key: 'make-collar', open: true });
}

/** a placket's own settings: its width, and its buttons (a short one's count and length, a full one's spacing) */
function placketItems(driver: WardrobeDriver, r: Recipe, pl: RecipePart) {
  const parts = r.parts ?? [], short = pl.length === 'short';
  const setP = (patch: Record<string, number | undefined>) => put(driver, { parts: parts.map((x) => (x === pl ? { ...x, ...patch } : x)) }, true);
  return [
    slider('Placket width (cm)', Math.round((Number(pl.width) || (short ? 0.028 : 0.032)) * 1000) / 10, [2, 4.5, 0.1], (v) => setP({ width: Math.round(v * 10) / 1000 }), { key: 'placket-width', hint: 'A polo\'s 2.8, a shirt\'s 3.2, a wide one\'s 3.8. Made again when it rests' }),
    short ? slider('Placket length (cm)', Math.round((Number(pl.drop) || 0.14) * 1000) / 10, [8, 24, 0.5], (v) => setP({ drop: Math.round(v * 10) / 1000 }), { key: 'placket-drop', hint: 'From the neckline down: a polo\'s 12.5 to 15.5, a Henley\'s 8 to 13' }) : null,
    short ? slider('Buttons', Number(pl.buttons ?? 2), [1, 5, 1], (v) => setP({ buttons: Math.round(v) }), { key: 'placket-buttons' })
      : slider('Button spacing (cm)', Math.round((Number(pl.gap) || 0.085) * 1000) / 10, [6, 12, 0.1], (v) => setP({ gap: Math.round(v * 10) / 1000 }), { key: 'placket-gap', hint: 'A shirt\'s are 8 to 9 cm apart, the first 7.3 cm under the collar' }),
  ];
}

/** the garment in hand's controls (the Garment tab's, GarmentPanel.tsx): its shape, its parts, its cloth, its drape
 *  and motion; `walk` plays a walk in it */
export function makeItems(driver: WardrobeDriver, age: number, band: AgeBand | null, walk?: () => void): Items {
  const s = get(), r = s.recipe;
  if (!r || !BLOCKS[r.block]) return [];
  const spec = BLOCKS[r.block], p = paramsOf(r), lines = linesFor(r.block, band);
  const parts = r.parts ?? [];
  const has = (k: string) => parts.find((x) => x.kind === k);
  const setPart = (k: string, on: boolean, extra: Partial<RecipePart> = {}) => put(driver, { parts: on ? [...parts.filter((x) => x.kind !== k), { kind: k, ...(has(k) ?? {}), ...extra }] : parts.filter((x) => x.kind !== k) });
  // (a parameter only where it applies, ADR-0038: elsewhere it changes nothing. A value but the default given what it
  // needs of others at their defaults, its `with`: a slit a height, at 0 there is no slit)
  const param = ([k, ps]: [string, (typeof spec.params)[string]]) => {
    const needs = (v: string): Record<string, ParamValue> => {
      const out: Record<string, ParamValue> = {};
      if (v === ps.default) return out;
      for (const [w, x] of Object.entries(ps.with ?? {})) {
        const ws = spec.params[w];
        if (!ws || p[w] !== ws.default) continue;
        out[w] = typeof x === 'number' ? Math.min(x, offeredMax({ ...r, params: { ...r.params, [k]: v } }, w, ws.min ?? 0, ws.max ?? 1, age)) : x;
      }
      return out;
    };
    if (ps.is) return select(words(k), String(p[k]), ps.is.filter((v) => v === p[k] || offered(r, k, v, age)).map((v) => ({ value: v, label: valueLabel(r.block, k, v) })), (v) => put(driver, { params: { ...r.params, [k]: v, ...needs(v) } }),
      { key: `p-${k}`, ...(ps.affects === 'tuck' ? { hint: 'How it is worn: tucked into a bottom, or out over it' } : BLOCK_HINTS[r.block]?.[k] ?? PARAM_HINTS[k] ? { hint: BLOCK_HINTS[r.block]?.[k] ?? PARAM_HINTS[k] } : {}) });
    const lo = ps.min ?? 0, hi = offeredMax(r, k, lo, ps.max ?? 1, age);
    return slider(words(k), Math.min(hi, Number(p[k])), [lo, hi, ((ps.max ?? 1) - lo) / 100], (v) => put(driver, { params: { ...r.params, [k]: Math.min(hi, v) } }, true),
      { key: `p-${k}`, hint: DRAPE_HINTS[k] ?? BLOCK_HINTS[r.block]?.[k] ?? PARAM_HINTS[k] ?? 'Made again when it rests' });
  };
  const shape = Object.entries(spec.params).filter(([k, ps]) => !(k in DRAPE_HINTS) && !PHYSICS_PARAMS.has(k) && applies(ps, r));
  const drape = Object.entries(spec.params).filter(([k, ps]) => k in DRAPE_HINTS && applies(ps, r));
  const own = s.own;
  return [
    group(`${words(r.block)}: the shape`, [
      toggle('Handles in the picture', s.showHandles, (v) => set({ showHandles: v }), { key: 'make-handles',
        hint: 'Dots on the garment to drag: green a length, red a width, blue a height, yellow a collar\'s tip (down its point\'s length, across its spread). Their values show by the pointer; it is made again as you pause and when you let go' }),
      select('Line', r.line, lines.map((l) => ({ value: l, label: words(l) })), (v) => put(driver, { line: v as GarmentLine, ...(r.id.startsWith('saved-') ? {} : { id: `${v}-${r.block}` }) }), { hint: 'The cut: the men\'s, the women\'s or the unisex, on any body (made on this one; packed on the line\'s reference)' }),
      ...shape.map((e) => (e[0] === 'neck' && spec.parts.includes('collar') && e[1].is ? neckItem(driver, r, age, e[1].is.filter((v) => v === p.neck || offered(r, 'neck', v, age))) : param(e))),
    ], { key: 'make-shape', open: true }),
    collarItems(driver, r),
    group('Parts', spec.parts.filter((k) => (PART_KINDS as readonly string[]).includes(k) && !(k === 'collar' && 'neck' in spec.params)).flatMap((k) => {
      if (k === 'pockets') {
        // (a recipe's pockets: one style a part, the front's one of FRONT_POCKETS, and the back's and the cargo's)
        const pk = parts.filter((x) => x.kind === 'pockets'), front = pk.find((x) => (FRONT_POCKETS as readonly string[]).includes(String(x.style)));
        const withPockets = (keep: (x: RecipePart) => boolean, add?: RecipePart) => put(driver, { parts: [...parts.filter((x) => x.kind !== 'pockets' || keep(x)), ...(add ? [add] : [])] });
        const isFront = (x: RecipePart) => (FRONT_POCKETS as readonly string[]).includes(String(x.style));
        return [
          select('Front pockets', String(front?.style ?? 'none'), [{ value: 'none', label: 'None' }, ...FRONT_POCKETS.map((o) => ({ value: o, label: words(o) }))],
            (v) => withPockets((x) => !isFront(x), v === 'none' ? undefined : { kind: 'pockets', style: v }), { key: 'part-pockets-front', hint: 'A slant, a jeans scoop (with its coin pocket) or a side seam\'s: the front panel\'s edge turned along the mouth' }),
          check('Back pockets', pk.some((x) => x.style === 'back'), (v) => withPockets((x) => x.style !== 'back', v ? { kind: 'pockets', style: 'back' } : undefined), { key: 'part-pockets-back' }),
          check('Cargo pockets', pk.some((x) => x.style === 'cargo'), (v) => withPockets((x) => x.style !== 'cargo', v ? { kind: 'pockets', style: 'cargo' } : undefined), { key: 'part-pockets-cargo', hint: 'On each thigh\'s outer side, a flap and its snap over each' }),
        ];
      }
      const on = has(k), st = PART_SETTINGS[k];
      return [
        check(PART_TITLES[k] ?? words(k), !!on, (v) => setPart(k, v), { key: `part-${k}` }),
        on && st ? select(`${st.title} style`, String(on[st.key] === 'shirt' ? 'point' : on[st.key] ?? st.options[0]), st.options.map((o) => ({ value: o, label: words(o) })), (v) => setPart(k, true, { [st.key]: v }), { key: `part-${k}-style` }) : null,
        ...(on && k === 'placket' ? placketItems(driver, r, on) : []),
        on && k === 'cuffs' ? slider('Cuff height (cm)', Math.round(cuffHeight(on) * 1000) / 10, [PART_RANGES.cuffs.height[0] * 100, PART_RANGES.cuffs.height[1] * 100, 0.1],
          (v) => put(driver, { parts: parts.map((x) => (x === on ? { ...x, height: Math.round(v * 10) / 1000 } : x)) }, true),
          { key: 'cuff-height', hint: 'From its foot at the wrist to its top: a shirt\'s barrel cuff 6.5, a rib\'s 7 (the blue dot at its top in the picture). Made again when it rests' }) : null,
        on ? custom(`part-${k}-look`, () => <PartLook driver={driver} kind={k} />) : null,
      ];
    }), { key: 'make-parts', open: true }),
    group('Cloth', [
      // (the library's swatches by group at their real scale: a fabric with its own colours is a second entry of the
      // same source, `<id>.colour`, the recipe's pattern 'fabric'; a second entry at another scale its fabricScale)
      custom('make-fabric', () => <FabricPicker value={keyOfRecipe(r)} tint={rgbCss(r.tints?.main ?? [0.62, 0.62, 0.6])} scale={1}
        onPick={(k) => put(driver, { ...(k ? recipeOfKey(k) : { fabric: undefined, fabricScale: undefined, pattern: undefined }), fabricColours: undefined })} />),
      r.pattern === 'fabric' ? custom('make-fabric-colours', () => <MadeFabricColours driver={driver} />) : null,
      r.fabric ? slider('Weave size', r.fabricScale ?? 1, [0.2, 3, 0.01], (v) => put(driver, { fabricScale: Math.abs(v - 1) < 0.005 ? undefined : Math.round(v * 100) / 100 }, true),
        { key: 'make-fabric-scale', hint: 'The weave finer (under 1) or coarser than the fabric\'s real size: each swatch is 4 cm of the cloth as drawn' }) : null,
      custom('make-colour', () => <MadeColour driver={driver} />),
      select('Weave', r.weave ?? 'woven', ['woven', 'knit', 'stretch'].map((w) => ({ value: w, label: words(w) })), (v) => put(driver, { weave: v as Recipe['weave'] }), { hint: 'What the folds and the seams follow: a knit\'s softer and its hems twin-stitched' }),
    ], { key: 'make-cloth', open: true }),
    r.block === 'bodice' && group('Colour blocks', blockItems(driver), { key: 'make-blocks', open: !!r.colourBlocks?.length }),
    group('Drape and motion', [
      ...drape.map(param),
      toggle('Cloth in motion', s.motion, (v) => { set({ motion: v }); void remake(driver); },
        { hint: 'Its own correctives made with it, as the packer makes them: a skirt\'s or a dress\'s cloth draped at each key pose of the hips and knees (our XPBD solver), any garment pushed off the body at each; it then moves as it will in a walk. Each change takes seconds with it on' }),
      own ? row('Its motion', `${own.drapePoses ? `${own.drapePoses} poses draped (${own.drapeFrames} frames) in ${(own.drapeMs / 1000).toFixed(1)} s, then ` : ''}pushed out at ${own.pushPoses} in ${(own.pushMs / 1000).toFixed(1)} s${own.mirrored ? ', mirrored' : ''}`) : null,
      walk ? buttons(button(<><Icon name="chm.play" size={12} /> Walk in it</>, walk, { title: 'The walk played (the Anim tab and the bar under the view have every clip): the garment follows the body; with Cloth in motion its cloth swings as made' })) : null,
      !drape.length && !spec.params.stiffness && note('Its hang is cut, not draped (ADR-0036): its motion is its own correctives.', { inline: true }),
      note('Its cloth\'s stiffness, weight and wrinkles are in the Physics tab, beside this one.', { inline: true }),
    ], { key: 'make-drape', open: true }),
    s.issues.length > 0 && group('Notes', s.issues.map((t, k) => note(t, { inline: true, key: `iss-${k}`, tone: t.startsWith('error') ? 'warn' : 'info' })), { key: 'make-notes' }),
  ];
}

/** the save's controls: the name, Save, its outcome */
export function saveItems(driver: WardrobeDriver): Items {
  const s = get(), r = s.recipe;
  if (!r) return [];
  const name = s.saveName.trim() || r.name, again = s.saved.some((x) => x.id === savedId(r.line, name));
  return [
    text('Name', s.saveName || r.name, (v) => set({ saveName: v }), { key: 'save-name' }),
    buttons(
      button(<><Icon name="chm.pack" size={12} /> {s.saving ? 'Saving…' : again ? 'Save again' : 'Save to the Outfit list'}</>, () => void saveMade(driver),
        { title: again ? `Replaces the saved “${name}”: packed again on its bands` : 'Kept in tools/human/bespoke/recipes/saved and packed on its line\'s bands (the line\'s reference, the QA, the street\'s levels): then in the Outfit\'s lists, on any body' }),
    ),
    s.saveNote && note(s.saveNote.text, { inline: true, tone: s.saveNote.bad ? 'warn' : 'tip', key: 'save-note' }),
  ];
}

export function MakePanel({ editor, driver }: { editor: HumanEditor; driver: WardrobeDriver }) {
  const s = useMake();
  const dna = useHuman((x) => x.dna);
  const band = dna ? bandOf(dna.body.age) : null, sex = dna?.body.sex ?? 0.5;
  // (made on the character's own body: a body edit makes it again, at the slider's pause)
  const bodyKey = dna ? JSON.stringify(dna.body) : '';
  useEffect(() => {
    if (!get().recipe || !bodyKey) return;
    if (timer) clearTimeout(timer);
    timer = window.setTimeout(() => { timer = null; void remake(driver); }, SLIDER_PAUSE);
  }, [bodyKey, driver]);
  // (the fabric library's index and the saved recipes once; the made garment taken off when the section is left)
  useEffect(() => {
    if (!get().fabrics.length) void fetch(new URL('index.json', new URL(FABRICS_URL, location.href))).then((r) => (r.ok ? r.json() : [])).then((f: MakeFabric[]) => set({ fabrics: f })).catch(() => {});
    void fetch('/__bespoke').then((r) => (r.ok ? r.json() : [])).then((x: Recipe[]) => set({ saved: Array.isArray(x) ? x : [] })).catch(() => {});
    return () => { if (timer) clearTimeout(timer); timer = null; driver.endMade(); };
  }, [driver]);
  const [, redraw] = useState(0);
  const r = s.recipe;
  const start = (rec: Recipe) => { startMake(rec, driver); redraw((x) => x + 1); };
  const age = dna?.body.age ?? 0;
  // (the repo's recipes and the saved ones this body may wear: its band's line, and no adult-only shape under 18, D4)
  const may = (x: Recipe) => MADE_BLOCKS.includes(x.block) && linesFor(x.block, band).includes(x.line) && !!band
    && wearable({ category: categoryOf(x), ageBands: [band], line: x.line, recipe: { block: x.block, params: paramsOf(x) } }, { age, sex });
  const starts = RECIPES.filter(may), saved = s.saved.filter(may);
  const variants = VARIANTS.filter(may);
  // (a combobox with a search, Kobina's flow of 25 Nov (ADR-0041): yours first, then the repo's by block, each with its
  // line, so "men" or "skirt" finds them; the recipe in hand's shown while it is one of them)
  // (a name two of them share carries its line in the label: the men's and the unisex V-neck tees read as one twice)
  const named = (x: Recipe, all: Recipe[]) => (all.some((y) => y !== x && y.name === x.name) ? `${x.name} (${LINE_LABEL[x.line] ?? x.line})` : x.name);
  // (each with its picture: the garment packed from it on this body's band, tools/human/bespoke/pack.mjs)
  const picture = (x: Recipe) => <GarmentPicture id={band ? `bespoke/${band}/${x.id}` : null} />;
  const options: ComboOption[] = [
    ...saved.map((x) => ({ value: x.id, label: named(x, saved), group: 'Saved', detail: x.line, picture: picture(x) })),
    ...starts.map((x) => ({ value: x.id, label: named(x, starts), group: BLOCK_TITLES[x.block] ?? words(x.block), detail: x.line, picture: picture(x) })),
    ...variants.map((x) => ({ value: x.id, label: named(x, variants), group: 'Variants', detail: `${BLOCK_TITLES[x.block] ?? words(x.block)} · ${x.line}`, picture: picture(x) })),
  ];
  const items: Items = [
    custom('status', () => <MakeStatus />),
    group('Start', [
      custom('make-recipe', () => (
        <Combobox label="Recipe" value={r?.id ?? ''} options={options} placeholder="Start from…" empty="No recipe matches" views="chm-make"
          hint="Yours (saved from here) and the repo's recipes (tools/human/bespoke/recipes) this body can wear"
          onChange={(v) => { const x = s.saved.find((y) => y.id === v) ?? RECIPES.find((y) => y.id === v) ?? VARIANTS.find((y) => y.id === v); if (x) start(x); }} />
      )),
      select('Block', r?.block ?? '', [{ value: '', label: 'A block…' }, ...MADE_BLOCKS.filter((b) => linesFor(b, band).length > 0).map((b) => ({ value: b, label: words(b) }))], (v) => { if (v) start(fresh(v, band, sex)); },
        { hint: 'A new garment from a block, at its defaults' }),
    ], { key: 'make-start', open: !r }),
  ];
  if (r && BLOCKS[r.block]) {
    items.push(
      row('In hand', <button type="button" className="chm-link" title="Its shape, its parts, its cloth, its drape and motion: the Garment tab on the right" onClick={revealGarment}>
        <Icon name="chm.garment" size={12} /> {r.name}: the Garment tab
      </button>),
      group('Save', saveItems(driver), { key: 'make-save', open: true }),
      buttons(
        button('Copy recipe', () => { void navigator.clipboard?.writeText(`${JSON.stringify({ ...r, bands: REGISTRY.lines[r.line]?.bands ?? r.bands }, null, 1)}\n`); }, { title: 'The recipe as JSON: kept in tools/human/bespoke/recipes, it is packed on every band of its line with the QA and the look-check' }),
        button('Take it off', () => { const name = r.name; set({ recipe: null, ms: null, issues: [], own: null, saveNote: null }); serial++; driver.endMade(); keepMaking(`Take off ${name}`); }, { title: 'The outfit as the character keeps it' }),
      ),
      row('Made', `${s.made} time${s.made === 1 ? '' : 's'} this session`),
    );
  }
  return <><MakeHandles editor={editor} driver={driver} /><Panel body items={items} /></>;
}
