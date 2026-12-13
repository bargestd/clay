// An outfit worn at any age (Kobina, 27 Nov 2026: "when I reduce the person's age to anything below 18, whatever
// clothes they're wearing goes off"; 7 Dec 2026: "unless a piece of clothing has age range set, any human at any age
// should be able to wear it. resized to fit their body size"). Every garment in the library is packed for one band or
// a few (bespoke/adult/men-tee-crew, bespoke/teen/men-tee-crew, fixture/child/tee...): the bands it was fitted and
// checked on. The outfit as chosen is kept (the DNA's); what is worn is each garment's best form for this body:
// - its version packed for this body's band, when there is one: the same garment (the id with its band put in, the
//   same family), else the same garment in another cut (a men's tee at 6 is the unisex child one), said so;
// - else the garment itself, fitted to the body, whatever band it was packed for (wearable(): no age range set, no
//   adult-only shape under 18);
// - else, when this body may not wear it (its age range, D4's adult-only shapes, D3's line), a stand-in of the same
//   kind it may wear (the same category, the same recipe block and parameters, the best QA, the words of its name),
//   said so;
// - else nothing, said so: an adult-only shape under 18 with nothing like it, a toddler's onesie at 8.
// No rule is loosened: what is worn is always wearable() on this body, and the garment chosen comes back when the age
// does. A pure function over the library's index (the editor's) and its lookups, so the game's outfit can take it too.
import { BASE_LAYER_GARMENT, type Outfit, type OutfitItem } from '../../contract';
import { REGISTRY, adultShape, agesFor, agesText, bandOf, categorySpec, cutFor, fillsOf, wearable, type Wearer } from './registry';
import type { AgeBand, AgeRange, Category, GarmentLine } from './types';

/** what this reads of a garment: the library index's entry (src/human/wardrobe/look/library.ts LibraryGarment) */
export interface VersionedGarment {
  id: string; name: string; category: Category; layer: string; ageBands: readonly AgeBand[];
  line?: GarmentLine; ages?: AgeRange; recipe?: { block: string; params: Record<string, unknown> };
  qa?: string; options?: { tuckable?: boolean; defaultTucked?: boolean }; tintSlots?: readonly { name: string }[];
}

/** what is worn for an item of the outfit: its version for this band, a stand-in, or nothing */
export type AgeSwitchHow = 'version' | 'stand-in' | 'none';
export interface AgeSwitch {
  /** the outfit's item (its index: the outfit worn keeps the outfit's order) */
  item: number;
  /** the garment chosen (the outfit's), and the one worn in its place (null: none) */
  from: string; to: string | null;
  how: AgeSwitchHow;
  /** in the window's words */
  message: string;
}

const BANDS = new Set<string>(REGISTRY.bands.map((b) => b.name));
const QA_RANK: Record<string, number> = { pass: 0, warn: 1, unchecked: 2, fail: 3 };
/** the Wardrobe's own garments first, then the artists' and imported ones, the fixtures (the pipeline's plain shapes) last */
const sourceRank = (id: string) => (id.startsWith('bespoke/') ? 0 : id.startsWith('fixture/') ? 2 : 1);

/** a garment's family: its id without its band (bespoke/adult/men-tee-crew and bespoke/teen/men-tee-crew are one) */
export function familyOf(id: string): string { return id.split('/').filter((s) => !BANDS.has(s)).join('/'); }
/** its family without its line (bespoke/men-tee-crew and bespoke/unisex-tee-crew are one garment, two cuts) */
function stemOf(g: VersionedGarment): string {
  const f = familyOf(g.id);
  return g.line ? f.replace(new RegExp(`(^|/)${g.line}-(?=[^/]+$)`), '$1') : f;
}
/** a name without its band's "(adult)" */
export const plainName = (name: string) => name.replace(/\s*\((?:infant|child|teen|adult)\)\s*$/, '');
const words = (name: string) => new Set(plainName(name).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1 && w !== 'mh'));

/** a band's ages in words, or several bands' together ("18 and over", "10 to 17", "under 3", "3 and over") */
export function agesOf(bands: readonly AgeBand[]): string {
  const bs = REGISTRY.bands.filter((b) => bands.includes(b.name));
  if (!bs.length) return 'no age';
  const from = Math.min(...bs.map((b) => b.from)), to = Math.max(...bs.map((b) => b.to));
  return to >= 1000 ? `${from} and over` : from <= 0 ? `under ${to}` : `${from} to ${to - 1}`;
}

/** why this body can't wear a garment, in words: an adult-only shape, or the ages it (or its line) is made for */
function whyNot(g: VersionedGarment, who: Wearer): string {
  const shape = who.age >= 18 ? null : adultShape(g);
  if (shape) return `adult-only (${shape.startsWith('a base.') ? 'underwear' : shape})`;
  const r = agesFor(g);
  if (r) return `made for ${agesText(r)}${!g.ages && g.line ? ` (the ${g.line} line)` : ''}`;
  return 'not for this body';
}

/** how far a stand-in is from the garment chosen (lower is nearer) */
function distance(g: VersionedGarment, c: VersionedGarment, sex: number): number {
  let d = 0;
  if (stemOf(c) !== stemOf(g)) d += 1000;
  if (c.category !== g.category) d += 400;
  if (g.recipe) {
    if (c.recipe?.block !== g.recipe.block) d += 200;
    else for (const [k, v] of Object.entries(g.recipe.params)) if (c.recipe.params[k] !== v) d += 10;
  }
  d += sourceRank(c.id) * 60 + (QA_RANK[c.qa ?? 'unchecked'] ?? 2) * 25;
  d += (c.line === g.line ? 0 : 3) + (cutFor(c.line, sex) ? 0 : 5);
  const mine = words(g.name);
  for (const w of words(c.name)) if (mine.has(w)) d -= 8;
  return d;
}

const sameParts = (a: Category, b: Category) => { const x = fillsOf(a), y = fillsOf(b); return x.length === y.length && x.every((p) => y.includes(p)); };

/** the item worn as `to`: its tint carried by slot (the main colour to the main), its tuck as `to` takes one */
function carried(it: OutfitItem, from: VersionedGarment, to: VersionedGarment): OutfitItem {
  const out: OutfitItem = { ...it, garment: to.id };
  const tuckable = !!categorySpec(to.category).tuckable && !!to.options?.tuckable;
  if (tuckable) out.tucked = it.tucked ?? !!to.options?.defaultTucked; else delete out.tucked;
  if (it.tint) {
    const names = new Set((to.tintSlots ?? []).map((s) => s.name)), main = to.tintSlots?.[0]?.name, was = from.tintSlots?.[0]?.name;
    const tint: Record<string, [number, number, number]> = {};
    for (const [n, c] of Object.entries(it.tint)) if (names.has(n)) tint[n] = c;
    if (main && was && !(main in tint) && it.tint[was]) tint[main] = it.tint[was];
    if (Object.keys(tint).length) out.tint = tint; else delete out.tint;
  }
  return out;
}

/**
 * The outfit as this body wears it: each item the garment chosen, its version for the body's band, a stand-in, or
 * itself left for validateOutfit to report (nothing to wear in its place). The same items in the same order (an
 * issue's `item` is the outfit's), and each switch said. `library` the index; a garment not in it (the Make section's
 * own, an unknown id) is left as it is.
 */
export function forWearer<G extends VersionedGarment>(o: Outfit, who: Wearer, library: readonly G[]): { outfit: Outfit; switches: AgeSwitch[] } {
  const byId = new Map(library.map((g) => [g.id, g]));
  const band = bandOf(who.age) ?? 'infant';
  const ages = agesOf([band]);
  const switches: AgeSwitch[] = [];
  const items = o.items.slice();
  items.forEach((it, k) => {
    const g = it.garment === BASE_LAYER_GARMENT ? undefined : byId.get(it.garment);
    if (!g) return;
    const family = familyOf(g.id), name = plainName(g.name);
    // (what is worn already, the others' choices or stand-ins: a stand-in never doubles one)
    const used = new Set(items.map((x) => x.garment));
    const mayWear = wearable(g, who);
    if (mayWear && g.ageBands.includes(band)) return;
    // its version packed for this band: fitted and checked on bodies of this age, nearer than the garment fitted from
    // another band's (the same family first, then the same garment in another cut: a men's tee under 10 is the
    // unisex one)
    const version = library.find((c) => c.id !== g.id && c.layer === g.layer && familyOf(c.id) === family && c.ageBands.includes(band) && wearable(c, who))
      ?? library.find((c) => c.id !== g.id && !used.has(c.id) && c.layer === g.layer && c.category === g.category && stemOf(c) === stemOf(g) && c.ageBands.includes(band) && wearable(c, who));
    if (version) {
      items[k] = carried(it, g, version);
      const cut = familyOf(version.id) === family ? '' : `, in the ${version.line ?? 'plain'} cut`;
      switches.push({ item: k, from: g.id, to: version.id, how: 'version', message: `${name}: its ${band} version${cut}` });
      return;
    }
    // (none: the garment itself, fitted to this body)
    if (mayWear) return;
    const why = whyNot(g, who);
    const near = library.filter((c) => c.layer === g.layer && !used.has(c.id) && (c.category === g.category || sameParts(c.category, g.category)) && wearable(c, who))
      .map((c) => ({ c, d: distance(g, c, who.sex) }))
      .sort((a, b) => a.d - b.d || (a.c.id < b.c.id ? -1 : 1))[0]?.c;
    if (near) {
      items[k] = carried(it, g, near);
      switches.push({ item: k, from: g.id, to: near.id, how: 'stand-in', message: `${name} is ${why}: ${plainName(near.name)} is worn in its place at this age` });
      return;
    }
    const base = it.slot === 'base' && !(who.age >= 18);
    switches.push({ item: k, from: g.id, to: null, how: 'none',
      message: `${name} is ${why}: ${base ? 'under 18 the base layer is worn in its place' : `nothing like it may be worn at ${ages}, so it is not worn at this age`}` });
  });
  return { outfit: { items }, switches };
}
