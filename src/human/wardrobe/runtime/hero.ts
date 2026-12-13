// J7: the main character's clothes through the wardrobe (PROMPT J7; ADR-0026). Clay draws him in his own pack
// (tools/npc/hero/build.py; src/npc/hero.ts): the cargo pants, the Air Max, the bucket hat and his shirts, one worn,
// each moved by the rings the editor edits (settings.hero: src/npc/heroRings.ts). The wardrobe has his shoes and hat
// in its library (Phase H's importer, from the same files in Clay's models/clothing) and, for his clothes, the
// recipes' nearest them (HERO_GARMENTS), so his outfit is an Outfit of them, and his ring edits are carried onto the
// wardrobe's rings by what each ring is: the numbers are the same
// (GarmentRingEdit is heroRings.ts's RingEdit: height, across, forward; tilt, turn, tilt; size, width, depth, length).
// A ring of his with no ring of the wardrobe's at its place (the pants' hip, thigh, knee and shin, the tee's chest and
// belly and its sleeves' tops, the hat's top, the shoes' front and middle: the wardrobe rings a garment at its
// openings, and its whole) is listed, not carried. His fourth shirt, the plain tee on a hanger, is left out as Clay
// leaves it out (dress.py SHIRTS): made lying flat on its hanger, it imports as a sheet (Phase J's worklog).
import type { GarmentRingEdit, Outfit, OutfitItem } from '../../contract';

/** his garments in the wardrobe's library, by Clay's names for them (dress.py GARMENTS). His clothes are the
 *  recipes' nearest his own since the imported clothes left the library (Kobina, 28 Nov 2026: "let's remove the
 *  garments on our outfits list not made from our recipes"): the cargo trousers for his cargo pants; his shoes and
 *  hat are still the imported ones (the Outfit keeps outside shoes and hats) */
export const HERO_GARMENTS: Record<'pants' | 'shoes' | 'hat', string> = {
  pants: 'bespoke/adult/men-trousers-cargo', shoes: 'artist/airmax-model-0', hat: 'artist/bucket-hat',
};
/** his shirts by their ids in settings.hero `shirt` (dress.py SHIRTS), the first the one he wears until one is chosen:
 *  the recipes' nearest each (the colour block tee's the orange-yoked tee, the tie-dye tee's the recipe's tie-dye, the
 *  V-neck with long sleeves the long-sleeved tee, its cuffs his sleeve edits' rings) */
export const HERO_SHIRTS: { id: string; garment: string; name: string }[] = [
  { id: 'colorblock', garment: 'bespoke/adult/men-tee-yoke-orange', name: 'Colour block tee' },
  { id: 'tiedye', garment: 'bespoke/adult/men-tee-tiedye', name: 'Tie-dye tee' },
  { id: 'vneck', garment: 'bespoke/adult/unisex-tee-long', name: 'Long-sleeved tee' },
];

/** his rings (tools/npc/hero/rings.py ORDER: garment, ring, side) to the wardrobe's ring names, in order of preference
 *  (a short sleeve's opening is `sleeve`, a long one's `cuff`); a whole is a garment's `whole` */
const RINGS: Record<string, string[]> = {
  'pants:waist': ['waist'], 'pants:foot:l': ['ankle.L'], 'pants:foot:r': ['ankle.R'],
  'tee:neck': ['neck'], 'tee:waist': ['hem'],
  'tee:sleeve_end:l': ['sleeve.L', 'cuff.L'], 'tee:sleeve_end:r': ['sleeve.R', 'cuff.R'],
  'hat:bottom': ['rim'],
  'shoes:opening:l': ['collar.L'], 'shoes:opening:r': ['collar.R'],
};

/** an edit's key in settings.hero, read: its garment, its ring, its side, and the shirt a tee's is for */
function parseKey(key: string): { garment: string; ring: string; side: 'l' | 'r' | null; shirt: string | null } | null {
  const [base, shirt = null] = key.split('@');
  const m = /^(pants|tee|hat|shoes)_(.+?)(?:_([lr]))?$/.exec(base);
  if (!m) return null;
  return { garment: m[1], ring: m[2], side: (m[3] as 'l' | 'r' | undefined) ?? null, shirt };
}

export interface HeroOutfit {
  outfit: Outfit;
  /** the shirt he wears (its id) */
  shirt: string;
  /** each edit carried: his key, the garment, the wardrobe's ring */
  carried: { key: string; garment: string; ring: string }[];
  /** each edit not carried, and why */
  dropped: { key: string; why: string }[];
}

/**
 * His outfit from his saved edits (settings.hero: a ring's id to its nine numbers, a whole's to its ten; `off` the
 * garments he has off, by commas; `shirt` the shirt he wears). `ringsOf(garment)`: the wardrobe's ring names on a
 * garment (its openings' names, and `whole`), to choose a sleeve's or a cuff's.
 */
export function heroOutfit(settings: Record<string, unknown> | undefined, ringsOf: (garment: string) => readonly string[]): HeroOutfit {
  const off = new Set(typeof settings?.off === 'string' ? settings.off.split(',').map((s) => s.trim()).filter(Boolean) : []);
  const want = typeof settings?.shirt === 'string' ? settings.shirt : '';
  const shirt = HERO_SHIRTS.find((s) => s.id === want) ?? HERO_SHIRTS[0];
  const items = new Map<string, OutfitItem>();
  const add = (name: string, garment: string, slot: string) => { if (!off.has(name)) items.set(name, { slot, garment }); };
  add('tee', shirt.garment, 'inner');
  add('pants', HERO_GARMENTS.pants, 'inner');
  add('shoes', HERO_GARMENTS.shoes, 'feet');
  add('hat', HERO_GARMENTS.hat, 'head');
  const carried: HeroOutfit['carried'] = [], dropped: HeroOutfit['dropped'] = [];
  for (const [key, v] of Object.entries(settings ?? {})) {
    if (!Array.isArray(v) || (v.length !== 9 && v.length !== 10) || !v.every((x) => typeof x === 'number')) continue;
    const k = parseKey(key);
    if (!k) { dropped.push({ key, why: 'not one of his rings' }); continue; }
    const shirtOf = k.garment === 'tee' ? HERO_SHIRTS.find((s) => s.id === (k.shirt ?? HERO_SHIRTS[0].id)) : null;
    if (k.garment === 'tee' && !shirtOf) { dropped.push({ key, why: `no shirt ${k.shirt} in the library` }); continue; }
    // (a tee's edits are kept for each shirt: only the worn one's are in the outfit, as he draws only it)
    if (k.garment === 'tee' && shirtOf!.id !== shirt.id) continue;
    const item = items.get(k.garment);
    if (!item) { dropped.push({ key, why: `${k.garment} is off` }); continue; }
    const names = ringsOf(item.garment);
    let ring: string | undefined;
    if (k.ring === 'whole') {
      // (a pair's wholes, the shoes', are one in the wardrobe: the left's carried, the right's only if the same)
      if (k.side === 'r') {
        const l = settings?.[key.replace(/_r(@|$)/, '_l$1')];
        if (Array.isArray(l) && l.length === v.length && l.every((x, i) => Math.abs((x as number) - (v[i] as number)) < 1e-6)) continue;
        if (Array.isArray(l)) { dropped.push({ key, why: 'the shoes are one garment: their left whole is carried' }); continue; }
      }
      ring = 'whole';
    } else ring = (RINGS[`${k.garment}:${k.ring}${k.side ? `:${k.side}` : ''}`] ?? []).find((r) => names.includes(r));
    if (!ring) { dropped.push({ key, why: `no ring at his ${k.ring}${k.side ? ` (${k.side})` : ''} on ${item.garment}` }); continue; }
    item.rings = { ...(item.rings ?? {}), [ring]: v.slice() as GarmentRingEdit };
    carried.push({ key, garment: item.garment, ring });
  }
  return { outfit: { items: [...items.values()] }, shirt: shirt.id, carried, dropped };
}
