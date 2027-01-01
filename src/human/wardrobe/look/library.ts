// The Wardrobe's library as the editor sees it (I1): the packed garments' index (tools/human/wardrobe/import_pack.mjs
// writes it beside the garments, public/data/v1/npc/garments/index.json), and the outfit the DNA keeps. The index has
// what the pickers need (the name, the slot, the bands, the tuck, the tint slots, the QA); a garment's levels are
// the wardrobe worker's to fetch (runtime/worker.ts).
//
// The DNA keeps the outfit in `wardrobe` (dna.gen.ts WardrobeRef: an id and the fields the Wardrobe owns): one entry
// an item, `{ id, slot, tint?, tucked?, rings? }` (Q8: every character's outfit keeps its rings). The built-in base
// layer is never written there: under 18 it is put on as the outfit is worn (format/outfit.ts validateOutfit, W12).
import type { HumanDNA, WardrobeRef } from '../../dna.gen';
import { ART_SIDES, BASE_LAYER_GARMENT, type GarmentArt, type GarmentColours, type GarmentDrape, type GarmentPin, type GarmentRingEdit, type Outfit, type OutfitItem } from '../../contract';
import { wearItem } from '../format/outfit';
import { JEWELLERY_ID } from '../jewellery/jewel';
import { REGISTRY, fillsOf, stacks, wearable, type Wearer } from '../format/registry';
import type { AgeBand, AgeRange, Category, FitTemplate, GarmentLine, GarmentManifest, LayerSlot, RGB, TintClass } from '../format/types';
import { liveCategory } from '../runtime/live';
import type { RecipeCloth } from '../bespoke/recipe';

import { GARMENTS_URL, SHOES_URL } from '../../roots';
export { GARMENTS_URL, SHOES_URL };
/* (SHOES_URL: the placed shoes, tools/human/wardrobe/shoes/import.mjs: the drive's models as made, fitted at the age stops) */

export interface LibraryGarment {
  id: string; name: string; category: Category; layer: LayerSlot; ageBands: AgeBand[]; fitTemplate: FitTemplate;
  options: { tuckable?: boolean; defaultTucked?: boolean };
  tintSlots: { name: string; class: TintClass; default: RGB }[];
  /** the importer's QA (§14): pass, warn, fail, or unchecked */
  qa: string;
  licence: string; source: string;
  /** Bespoke D3, D4: its line and its recipe's shape (what wearable() reads); none for the artists' and the fixtures */
  line?: GarmentLine;
  /** W11 (7 Dec 2026): the ages it is worn at, when it sets them; none, any age, fitted to the body */
  ages?: AgeRange;
  recipe?: { block: string; params: Record<string, string | number | boolean>; cloth?: RecipeCloth };
  /** its cloth's fabric as made (a Bespoke garment's: the library's entry, its tile and its recipe's scale) */
  fabric?: { name: string; tileM: [number, number]; scale?: number; colours?: RGB[] };
  /** a recipe's variant's: the recipe it is made from (recipe.ts variantOf); the pickers list it under Variants */
  variantOf?: string;
  /** a uniform's (tools/human/wardrobe/uniforms/<id>.json): the service it is of; the pickers list it under Uniforms */
  uniform?: string;
  /** a placed shoe's (shoes/shoe.ts): its model in SHOES_URL, its colourway, its kind and cut. Not the wardrobe worker's:
   *  the shoe view places it on the feet by its fit at the age stops */
  placed?: { model: string; look: string | null; kind: string; cut: string };
  /** false: packed for the tools (the checks, the street's hero) and kept off the editor's lists (samples.mjs OFF_LIST) */
  listed?: boolean;
}

/** the library's index (fetched once a window), the placed shoes' after the garments' (none when theirs is missing) */
export async function loadLibrary(url = GARMENTS_URL): Promise<LibraryGarment[]> {
  const r = await fetch(new URL('index.json', new URL(url, location.href)));
  if (!r.ok) throw new Error(`the garments' index: HTTP ${r.status}`);
  const j = (await r.json()) as { version: number; garments: LibraryGarment[] };
  if (j.version !== 1) throw new Error(`the garments' index is version ${j.version}, not 1`);
  const shoes = await fetch(new URL('index.json', new URL(SHOES_URL, location.href)))
    .then((x) => (x.ok ? x.json() as Promise<{ version: number; shoes: LibraryGarment[] }> : null)).catch(() => null);
  // (a garment kept for the tools alone is not the editor's: listed false)
  const garments = j.garments.filter((g) => g.listed !== false);
  return shoes?.version === 1 ? [...garments, ...shoes.shoes] : garments;
}

/** an index entry as the outfit's validation reads a manifest (its id, slot, bands, category, tuck, tint slots) */
export function asManifest(g: LibraryGarment): GarmentManifest {
  return { ...g, tintSlots: g.tintSlots.map((t, i) => ({ ...t, materialIndex: i })) } as unknown as GarmentManifest;
}

/** the outfit with the garment of `slot` and `part` (null: none) put on, the rest kept */
export function withGarment(o: Outfit, slot: LayerSlot, part: string | null, g: LibraryGarment | null, lib: (id: string) => LibraryGarment | undefined): Outfit {
  // (what a garment takes in its slot: a dress or a onepiece both the top and the bottom, Bespoke D9)
  const fills = (i: OutfitItem) => { const x = lib(i.garment); return x ? fillsOf(x.category) : []; };
  const taking = g ? fillsOf(g.category) : part ? [part] : [];
  const keep = o.items.filter((i) => i.garment !== BASE_LAYER_GARMENT && !(i.slot === slot && (!stacks(slot) || fills(i).some((f) => taking.includes(f)))));
  if (g) keep.push(wearItem(asManifest(g)));
  return { items: keep };
}

/** a manifest as the library lists it (the Make section's garments, made in the editor and not in the index) */
export function libraryOf(m: GarmentManifest, qa = 'unchecked'): LibraryGarment {
  return {
    id: m.id, name: m.name, category: m.category, layer: m.layer, ageBands: m.ageBands, fitTemplate: m.fitTemplate, options: m.options,
    tintSlots: m.tintSlots.map((t) => ({ name: t.name, class: t.class, default: t.default })), qa,
    licence: m.license.licence, source: m.license.source, ...(m.line ? { line: m.line } : {}), ...(m.ages ? { ages: m.ages } : {}),
    ...(m.recipe ? { recipe: { block: m.recipe.block, params: m.recipe.params, ...(m.recipe.cloth ? { cloth: m.recipe.cloth as RecipeCloth } : {}) } } : {}),
    ...(m.materials.find((x) => x.fabric)?.fabric ? { fabric: m.materials.find((x) => x.fabric)!.fabric } : {}),
  };
}

/** a cloth's weight as the editor takes it, g/m² (a voile's to a heavy leather's) */
export const WEIGHT_RANGE = [40, 800] as const;

/** the room a one-time drape may give a garment (m) */
export const ROOM_RANGE = [-0.02, 0.06] as const;
/** a one-time drape as kept (GarmentDrape), in its ranges; null when it is not one */
export function drapeOf(x: unknown): GarmentDrape | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>, num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : undefined);
  const room = num(r.room, ROOM_RANGE[0], ROOM_RANGE[1]), soft = num(r.soft, 0, 1);
  return { fall: num(r.fall, 0, 1) ?? 0, ...(room ? { room } : {}), ...(soft !== undefined ? { soft } : {}) };
}
/** whether it changes the fit at all */
/** the drape `Drape all` gives, and the one for a made-up crowd: hung free, a centimetre of room */
export const DRAPED: GarmentDrape = { fall: 1, room: 0.01, soft: 0.6 };
export const drapes = (d: GarmentDrape): boolean => d.fall > 0 || !!d.room;
/** an outfit with its clothes draped once (`d`; null: as fitted): its shoes, hats, glasses and base layer as they are.
 *  The game's own way to it, and the window's "Drape all" */
export function drapedOutfit(o: Outfit, d: GarmentDrape | null, lib: (id: string) => LibraryGarment | undefined): Outfit {
  return { items: o.items.map((i) => {
    const g = lib(i.garment);
    if (!g || g.placed || !liveCategory(g.category)) return i;
    const { drape: _, ...rest } = i;
    return d && drapes(d) ? { ...rest, drape: d } : rest;
  }) };
}

/** the DNA's outfit (its `wardrobe`: the base layer is not in it) */
export function outfitOf(dna: HumanDNA): Outfit {
  return {
    items: (dna.wardrobe ?? []).filter((r) => typeof r.id === 'string' && typeof r.slot === 'string').map((r) => {
      const it: OutfitItem = { slot: r.slot as string, garment: r.id };
      if (r.tint && typeof r.tint === 'object') it.tint = r.tint as Record<string, [number, number, number]>;
      if (typeof r.tucked === 'boolean') it.tucked = r.tucked;
      if (r.rings && typeof r.rings === 'object') it.rings = r.rings as Record<string, GarmentRingEdit>;
      if (r.colours && typeof r.colours === 'object' && typeof (r.colours as GarmentColours).count === 'number') it.colours = r.colours as GarmentColours;
      // (its prints, one a placement: an outfit kept before, one print, an object)
      const arts = (Array.isArray(r.art) ? r.art : r.art ? [r.art] : []).filter((a): a is GarmentArt => !!a && typeof a === 'object' && typeof (a as GarmentArt).image === 'string' && ART_SIDES.includes((a as GarmentArt).side));
      const sides = new Set<string>(), kept = arts.filter((a) => !sides.has(a.side) && !!sides.add(a.side));
      if (kept.length) it.art = kept;
      if (typeof r.stiffness === 'number' && Number.isFinite(r.stiffness)) it.stiffness = Math.min(1, Math.max(0, r.stiffness));
      if (typeof r.weight === 'number' && Number.isFinite(r.weight)) it.weight = Math.min(WEIGHT_RANGE[1], Math.max(WEIGHT_RANGE[0], r.weight));
      if (typeof r.wrinkles === 'number' && Number.isFinite(r.wrinkles)) it.wrinkles = Math.min(2, Math.max(0, r.wrinkles));
      if (r.carry && typeof r.carry === 'object') {
        const c = r.carry as Record<string, unknown>, carry: NonNullable<OutfitItem['carry']> = {};
        // (either way: a rule turned back on over one Make saved off)
        if (typeof c.opening === 'boolean') carry.opening = c.opening;
        if (typeof c.rest === 'boolean') carry.rest = c.rest;
        if (Object.keys(carry).length) it.carry = carry;
      }
      const dr = drapeOf(r.drape);
      if (dr) it.drape = dr;
      if (Array.isArray(r.pins)) {
        const pins = (r.pins as Record<string, unknown>[]).filter((p) => p && [p.u, p.v, p.r].every((x) => typeof x === 'number' && Number.isFinite(x)))
          .map((p): GarmentPin => ({ u: p.u as number, v: p.v as number, r: Math.min(0.3, Math.max(0.003, p.r as number)), ...(p.off === true ? { off: true } : {}) }));
        // (none kept too: the pins Make saved with it taken away)
        it.pins = pins.slice(0, 200);
      }
      if (typeof r.fabric === 'string' && /^[A-Za-z0-9_.-]+$/.test(r.fabric)) it.fabric = r.fabric;
      if (typeof r.fabricScale === 'number' && Number.isFinite(r.fabricScale)) it.fabricScale = Math.min(4, Math.max(0.1, r.fabricScale));
      const rgb = (c: unknown): c is [number, number, number] => Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1);
      if (Array.isArray(r.fabricColours) && r.fabricColours.length && r.fabricColours.length <= 4 && r.fabricColours.every(rgb)) it.fabricColours = r.fabricColours as [number, number, number][];
      return it;
    }),
  };
}

/** an outfit as the DNA keeps it (without the base layer; an empty tint or ring set left out) */
export function refsOf(o: Outfit): WardrobeRef[] {
  return o.items.filter((i) => i.garment !== BASE_LAYER_GARMENT).map((i) => {
    const r: WardrobeRef = { id: i.garment, slot: i.slot };
    if (i.tint && Object.keys(i.tint).length) r.tint = i.tint;
    if (i.tucked !== undefined) r.tucked = i.tucked;
    if (i.rings && Object.keys(i.rings).length) r.rings = i.rings;
    if (i.colours && i.colours.count > 1) r.colours = i.colours;
    if (i.art?.length) r.art = i.art;
    if (i.stiffness !== undefined) r.stiffness = i.stiffness;
    if (i.weight !== undefined) r.weight = i.weight;
    if (i.wrinkles !== undefined) r.wrinkles = i.wrinkles;
    if (i.carry && Object.keys(i.carry).length) r.carry = i.carry;
    if (i.drape && drapes(i.drape)) r.drape = i.drape;
    if (i.pins) r.pins = i.pins;
    if (i.fabric !== undefined) r.fabric = i.fabric;
    if (i.fabricScale !== undefined && i.fabricScale !== 1) r.fabricScale = i.fabricScale;
    if (i.fabricColours?.length) r.fabricColours = i.fabricColours;
    return r;
  });
}

/** the adults' pants (the stage's setPants, baseLayer.ts PANTS): worn by default, so the DNA keeps only their taking
 *  off, an entry with this id and `worn: false` and no slot (outfitOf passes it by, as the game's outfit does an id it
 *  does not know of) */
export const PANTS_ID = 'Adam/pants';
export function pantsWorn(dna: HumanDNA): boolean { return !(dna.wardrobe ?? []).some((r) => r.id === PANTS_ID && r.worn === false); }
/** the DNA's `wardrobe` for an outfit, the pants' choice kept (or set, `pants`), and the jewellery worn kept
 *  (jewellery/jewel.ts JEWELLERY_ID: its own entry, no slot) */
export function wardrobeOf(dna: HumanDNA, o: Outfit, pants = pantsWorn(dna)): WardrobeRef[] {
  const r = refsOf(o), jewels = (dna.wardrobe ?? []).filter((w) => w.id === JEWELLERY_ID);
  return [...r, ...(pants ? [] : [{ id: PANTS_ID, worn: false }]), ...jewels];
}

/** an RGB (0..1) as CSS, and back */
export const rgbCss = (c: RGB) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
export function cssRgb(s: string): RGB {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s.trim());
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.8, 0.8, 0.8];
}

// ---- the Presets tab's Clothing (WardrobePanel.tsx ClothingPresets): outfits made of the library's garments for this body's age, casual first, then
// smart, then the outdoors' (Kobina: casual → formal → traditional; no traditional wear is ever the default)
export const QA_RANK: Record<string, number> = { pass: 0, warn: 1, unchecked: 2, fail: 3 };
export interface PresetOutfit { id: string; title: string; hint: string; parts: { categories: string[]; words: string[]; avoid?: string[]; tucked?: boolean }[] }
// (`words` in the order wanted, the first the best; `avoid` what the outfit is not: cargo pants are not smart)
export const PRESET_OUTFITS: PresetOutfit[] = [
  { id: 'casual', title: 'Casual', hint: 'A T-shirt, jeans or trousers, shoes', parts: [
    { categories: ['top.shortSleeve'], words: ['basic tee', 'tee', 't-shirt'] },
    { categories: ['bottom.trousers', 'bottom.shorts'], words: ['jean', 'trouser', 'cargo'] },
    { categories: ['footwear'], words: ['sneaker', 'skate', 'trainer', 'shoe'], avoid: ['heel', 'oxford', 'police', 'crocs', 'mary'] }] },
  { id: 'smart', title: 'Smart', hint: 'A long-sleeved shirt tucked in, trousers, shoes', parts: [
    { categories: ['top.longSleeve'], words: ['shirt and tie', 'shirt', 'button'], avoid: ['hoodie', 'jumper', 'jacket'], tucked: true },
    { categories: ['bottom.trousers'], words: ['trouser', 'chino', 'woven', 'pant'], avoid: ['cargo', 'jean'] },
    { categories: ['footwear'], words: ['leather', 'mary jane', 'cebo', 'loafer', 'shoe'], avoid: ['heel', 'sneaker', 'trainer', 'skate', 'police', 'striped'] }] },
  { id: 'outdoors', title: 'Outdoors', hint: 'Casual, with a hat and glasses', parts: [
    { categories: ['top.shortSleeve'], words: ['tee', 't-shirt'] },
    { categories: ['bottom.shorts', 'bottom.trousers'], words: ['short', 'cargo'] },
    { categories: ['footwear'], words: ['slide', 'sandal', 'flip', 'sneaker', 'shoe'], avoid: ['heel', 'spiky', 'oxford', 'police'] },
    { categories: ['headwear.hat'], words: ['fishing', 'bucket', 'cap', 'hat'] }, { categories: ['eyewear'], words: ['sunglasses', 'sun', 'glass'], avoid: ['3d', 'goggle', 'ladies'] }] },
];

/** a preset's garments from the library for a body (or a band's reference at sex 0.5): only what it can wear
 *  (wearable: its band, its line, D4's shapes), the best QA first, then a name that says what is wanted */
export function presetItems(p: PresetOutfit, library: LibraryGarment[], who: Wearer | string | null): OutfitItem[] {
  const out: OutfitItem[] = [];
  const band = typeof who === 'string' ? REGISTRY.bands.find((b) => b.name === who) : undefined;
  const w: Wearer | null = typeof who === 'string' ? (band ? { age: band.reference, sex: 0.5 } : null) : who;
  for (const part of p.parts) {
    const fits = library.filter((g) => part.categories.includes(g.category) && g.listed !== false && (w ? wearable(asManifest(g), w) : false)
      && !out.some((i) => i.slot === g.layer && fillsOf(library.find((x) => x.id === i.garment)!.category).some((f) => fillsOf(g.category).includes(f))));
    const tuckedOne = out.find((i) => i.tucked), tuckedLine = tuckedOne && library.find((x) => x.id === tuckedOne.garment)?.line;
    const score = (g: LibraryGarment) => {
      const name = g.name.toLowerCase(), w = part.words.findIndex((x) => name.includes(x));
      // (the placed shoes before any shoe bound to the foot, and the importer's own test garments, `fixture/`, only
      // where a band has nothing else: 20 Dec 2026, every preset wore the test shoes, a loose heel block and bare toes)
      // (and a bottom under a tucked top first of the top's own line: the tuck is made on one reference body, and over
      // another line's the fitter wears the top out)
      return (tuckedLine !== undefined && g.category.startsWith('bottom.') && g.line !== tuckedLine ? 250 : 0) + (g.placed ? 0 : QA_RANK[g.qa] ?? 2) * 100 + (g.id.startsWith('fixture/') ? 1000 : 0) + (part.avoid?.some((x) => name.includes(x)) ? 50 : 0) + (w < 0 ? 20 : w) + part.categories.indexOf(g.category);
    };
    const g = fits.sort((a, b) => score(a) - score(b) || (a.id < b.id ? -1 : 1))[0];
    if (!g) continue;
    const it = wearItem(asManifest(g));
    if (part.tucked && it.tucked !== undefined) it.tucked = true;
    out.push(it);
  }
  return out;
}
