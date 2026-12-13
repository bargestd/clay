// The Outfit and its validation (A3; PROMPT §8, W11, W12). An outfit is what a character saves (I2): garment ids by
// slot, tints, tucks and ring edits, never fitted meshes. Validation reports every problem and gives back the outfit
// as it is worn: under 18, or at an age that is not a number, the built-in base layer is always there and cannot be
// taken off (W12; the worker's fit does the same, wardrobe::base_layer_required).
//
// A stacking slot (base, inner, mid, outer) holds one garment of each part, a top and a bottom (§8 puts the shirt and
// the trousers both on inner, and the tuck orders them where they overlap); an attaching slot (feet, head, face) holds
// one garment. So no region ever has more than the four stacking layers §8 allows: the slots make the limit, and there
// is nothing left to count. On a minor the base slot is the built-in base layer's, top and bottom.

import { BASE_LAYER_GARMENT, BASE_LAYER_SLOT, baseLayerRequired } from '../../contract';
import type { Outfit, OutfitItem } from '../../contract';
import { bandOf, categorySpec, fillsOf, stacks, unwearable } from './registry';
import type { GarmentManifest } from './types';

export type { Outfit, OutfitItem };

export interface OutfitIssue { code: 'unknown' | 'slot' | 'band' | 'line' | 'adult' | 'age' | 'conflict' | 'tuck' | 'tint' | 'base-locked'; item: number; message: string }

export interface OutfitCheck {
  issues: OutfitIssue[];
  /** the outfit as worn: the base layer first under 18; items with an issue other than a tint left out */
  worn: Outfit;
}

/** every problem with an outfit for a body of this age and sex, and the outfit as worn. `garment` looks a manifest up.
 *  Who may wear a garment is wearable()'s rule (registry.ts: W11's age range where one is set, Bespoke D3's line, D4's
 *  adult-only shapes); any other garment is worn at any age, fitted to the body */
export function validateOutfit(o: Outfit, age: number, garment: (id: string) => GarmentManifest | undefined, sex: number): OutfitCheck {
  const issues: OutfitIssue[] = [];
  const minor = baseLayerRequired(age);
  const band = bandOf(age);
  if (band === null) issues.push({ code: 'age', item: -1, message: `the age ${String(age)} is not a number: the body is treated as a minor` });
  const keep: boolean[] = o.items.map(() => true);
  // the parts each slot holds, to find two tops (or two bottoms, or two of anything on an attaching slot) in one slot
  const taken = new Map<string, { item: number; parts: string[] }[]>();
  if (minor) taken.set(BASE_LAYER_SLOT, [{ item: -1, parts: ['top', 'bottom'] }]);
  o.items.forEach((it, k) => {
    const drop = (code: OutfitIssue['code'], message: string) => { issues.push({ code, item: k, message }); keep[k] = false; };
    if (it.garment === BASE_LAYER_GARMENT) {
      if (it.slot !== BASE_LAYER_SLOT) drop('slot', 'the built-in base layer is worn in the base slot');
      return;
    }
    const m = garment(it.garment);
    if (!m) return drop('unknown', `no garment ${it.garment}`);
    if (it.slot !== m.layer) return drop('slot', `${m.id} is worn on ${m.layer}, not ${it.slot}`);
    const why = unwearable(m, { age, sex });
    if (why) return drop(why.endsWith('(D4)') ? 'adult' : why.endsWith('(W11)') ? 'band' : 'line', `${m.id}: ${why}`);
    const spec = categorySpec(m.category), parts = fillsOf(m.category);
    if (it.tucked && !(spec.tuckable && m.options.tuckable)) return drop('tuck', `${m.id} does not tuck`);
    const here = taken.get(it.slot) ?? [];
    const clash = here.find((h) => h.parts.some((p) => parts.includes(p)) || !stacks(it.slot));
    if (clash) return drop('conflict', clash.item < 0 ? `under 18 the ${it.slot} slot holds the built-in base layer` : `${m.id} and ${o.items[clash.item].garment} are both on ${it.slot}`);
    here.push({ item: k, parts });
    taken.set(it.slot, here);
    if (it.tint) for (const name of Object.keys(it.tint)) if (!m.tintSlots.some((s) => s.name === name)) issues.push({ code: 'tint', item: k, message: `${m.id} has no tint slot ${name}` });
  });
  let items = o.items.filter((_, k) => keep[k]);
  if (minor) {
    if (!items.some((i) => i.garment === BASE_LAYER_GARMENT)) issues.push({ code: 'base-locked', item: -1, message: 'under 18 the base layer is always worn: it was put back (W12)' });
    items = [{ slot: BASE_LAYER_SLOT, garment: BASE_LAYER_GARMENT }, ...items.filter((i) => i.garment !== BASE_LAYER_GARMENT)];
  }
  return { issues, worn: { items } };
}

/** a garment's default for an outfit item: its slot, its default tuck and tints (Q7: the manifest sets the tuck) */
export function wearItem(m: GarmentManifest, extra: Partial<OutfitItem> = {}): OutfitItem {
  return { slot: m.layer, garment: m.id, ...(m.options.tuckable ? { tucked: !!m.options.defaultTucked } : {}), ...extra };
}
