// The registries as data (A4): categories, fit templates, layers and age bands, from registry.json, which the Rust
// side reads too (wardrobe/format.rs). Nothing here branches on a category: a solver reads its spec.

import raw from './registry.json' with { type: 'json' };
import { ADULT_AGE } from '../../contract';
import type { AgeBand, AgeRange, Category, CategorySpec, FitTemplate, GarmentLine, LayerSlot, Registry, TemplateSpec } from './types';

export const REGISTRY = raw as unknown as Registry;

export function categorySpec(c: Category): CategorySpec {
  const s = REGISTRY.categories[c];
  if (!s) throw new Error(`wardrobe: no category ${c}`);
  return s;
}

export function templateSpec(t: FitTemplate): TemplateSpec {
  const s = REGISTRY.templates[t];
  if (!s) throw new Error(`wardrobe: no fit template ${t}`);
  return s;
}

/** the band an age is in (half-open: 2.5 is an infant, ADR-0015); null for an age that is not a number */
export function bandOf(age: number): AgeBand | null {
  if (!Number.isFinite(age)) return null;
  for (const b of REGISTRY.bands) if (age >= b.from && age < b.to) return b.name;
  return age < 0 ? REGISTRY.bands[0].name : REGISTRY.bands[REGISTRY.bands.length - 1].name;
}

/** whether a slot stacks (base, inner, mid, outer) rather than attaches (feet, head, face) */
export function stacks(slot: LayerSlot | string): boolean { return (REGISTRY.layers.stack as string[]).includes(slot); }

/** the parts a category takes in its slot: its own, or more (Bespoke D9: a dress and a onepiece fill the top and the
 *  bottom) */
export function fillsOf(c: Category): string[] { const s = categorySpec(c); return s.fills ?? [s.part]; }

/** who wears a garment: the DNA's age and sex (a body that has neither is a minor of no sex: W12 and D3 never fail
 *  open) */
export interface Wearer { age: number; sex: number }
/** what wearable() reads of a garment: its manifest, or a recipe's packed form before it has one (`ageBands`, the
 *  bands it is packed for, is not read: since 7 Dec 2026 they say which versions there are, not who may wear it) */
export interface WearableGarment { category: Category; ageBands: readonly AgeBand[]; line?: GarmentLine; ages?: AgeRange; recipe?: { block: string; params: Record<string, unknown> } }

/** the age range a garment is worn at: its own, else its line's (the toddler line's under 3), else none (any age) */
export function agesFor(g: Pick<WearableGarment, 'line' | 'ages'>): AgeRange | null {
  if (g.ages) return g.ages;
  const l = g.line !== undefined && Object.hasOwn(REGISTRY.lines, g.line) ? REGISTRY.lines[g.line] : undefined;
  return l?.ages ?? null;
}
/** whether an age is in a range (an age that is not a number is in none) */
export function inAges(r: AgeRange, age: number): boolean { return age >= (r.from ?? 0) && age < (r.to ?? Infinity); }
/** a range in words: "under 3", "18 and over", "3 to 9" */
export function agesText(r: AgeRange): string {
  const from = r.from ?? 0, to = r.to;
  return to === undefined ? `${from} and over` : from <= 0 ? `under ${to}` : `${from} to ${Math.ceil(to) - 1}`;
}

/** the adult-only shape a garment has (Bespoke D4: by its category, or its recipe's block and parameters), or null.
 *  A shape it can't read (an unknown length, a slit's height that isn't a number) counts as adult-only */
export function adultShape(g: Pick<WearableGarment, 'category' | 'recipe'>): string | null {
  const a = REGISTRY.adultOnly;
  if (a.categories.includes(g.category)) return `a ${g.category}`;
  const r = g.recipe;
  if (!r) return null;
  for (const s of a.shapes) {
    const v = s.param === undefined ? undefined : r.params[s.param];
    if (s.blocks.includes(r.block) && (s.param === undefined || (typeof v === 'string' && (s.is ?? []).includes(v)))) return s.name;
  }
  const sl = a.slit;
  if (sl.blocks.includes(r.block)) {
    const side = r.params[sl.side];
    if (side !== undefined && side !== 'none') {
      const len = r.params[sl.length], hv = r.params[sl.height];
      const at = typeof len === 'string' && Object.hasOwn(a.lengths, len) ? a.lengths[len] : undefined;
      const hem = at !== undefined && Object.hasOwn(a.drop, at) ? a.drop[at] : undefined, h = typeof hv === 'number' ? hv : NaN;
      if (hem === undefined || !(h >= 0 && h <= 1)) return `${sl.name} (its length or height unread)`;
      if (h > 0 && hem * (1 - h) < sl.above) return sl.name;
    }
  }
  return null;
}

/** why a garment can't be worn by this body, or null when it can. The one rule the editor's pickers, Outfit, the
 *  packager and the street all ask; there is no toggle around it. format.rs `unwearable` is the same rule (the Bespoke
 *  check compares them on every line, band and end of the sex parameter):
 *  - W11: an age range set (the garment's own, else its line's: the toddler line's under 3) is kept; with none, any
 *    age wears it, fitted to the body (Kobina, 7 Dec 2026: "unless a piece of clothing has age range set, any human at
 *    any age should be able to wear it. resized to fit their body size"). Until then W11 was the bands it was packed
 *    for, which left a child of 4 and up in the base layer's knit (a onesie, to the eye);
 *  - D3: a line is one of the registry's, and its sex range where it gives one (none since ADR-0035);
 *  - D4: an adult-only shape is never worn under 18 (nor at an age that is not a number). */
export function unwearable(g: WearableGarment, who: Wearer): string | null {
  const r = agesFor(g);
  if (r && !inAges(r, who.age)) return `made for ${agesText(r)}, not ${Number.isFinite(who.age) ? `${who.age}` : 'an age that is not a number'} (W11)`;
  if (g.line !== undefined) {
    const l = Object.hasOwn(REGISTRY.lines, g.line) && g.line !== ('//' as never) ? REGISTRY.lines[g.line] : undefined;
    if (!l) return `an unknown line ${String(g.line)} (D3)`;
    if (l.sexFrom !== undefined && !(who.sex >= l.sexFrom)) return `the ${g.line} line is for sex ${l.sexFrom} and over, not ${String(who.sex)} (D3)`;
    if (l.sexBelow !== undefined && !(who.sex < l.sexBelow)) return `the ${g.line} line is for sex under ${l.sexBelow}, not ${String(who.sex)} (D3)`;
  }
  if (!(who.age >= ADULT_AGE)) {
    const shape = adultShape(g);
    if (shape) return `${shape} is adult-only, and the body is ${Number.isFinite(who.age) ? `${who.age}` : 'of no age'} (D4)`;
  }
  return null;
}

/** whether a body is on the side its line's reference is cut for (ADR-0035: lines.<line>.cutFor; a garment with no
 *  line, or a line with no side, is cut for any): the QA tries a packed garment on these bodies, and the editor makes a
 *  line's garment again on a wearer outside them (a men's shirt cut on sex 1, refitted to a woman, strains on her bust) */
export function cutFor(line: GarmentLine | undefined, sex: number): boolean {
  const c = line !== undefined && Object.hasOwn(REGISTRY.lines, line) ? REGISTRY.lines[line].cutFor : undefined;
  if (!c) return true;
  return !(c.sexFrom !== undefined && !(sex >= c.sexFrom)) && !(c.sexBelow !== undefined && !(sex < c.sexBelow));
}

/** whether this body can wear the garment (unwearable's rule) */
export function wearable(g: WearableGarment, who: Wearer): boolean { return unwearable(g, who) === null; }
