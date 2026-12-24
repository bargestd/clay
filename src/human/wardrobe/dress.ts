// A person dressed (moved from the Adam window's Wardrobe driver, src/editor/human/wardrobe/driver.ts, 6 Dec 2026,
// so a person made outside the window wears its outfit as the window shows it): the outfit as this body wears it (each
// garment its version for the age, the base layer under 18, items with a problem left out), what the wardrobe's worker
// fits and how each garment looks, the pants under it, and a fit shown on the figure. The driver adds the window's own
// on top: garments made in Make, previews, the live cloth, the pins.
import type { HumanDNA } from '../dna.gen';
import type { HumanFigure } from '../figure';
import { BASE_LAYER_GARMENT, type Outfit, type OutfitItem } from '../contract';
import { validateOutfit, type OutfitIssue } from './format/outfit';
import { forWearer, type AgeSwitch } from './format/versions';
import { fillsOf } from './format/registry';
import { GARMENT_LEVELS, type RGB } from './format/types';
import type { FittedGarment } from './runtime/fitter';
import type { WearItem } from './runtime/protocol';
import { asManifest, drapes, pantsWorn, type LibraryGarment } from './look/library';
import type { GarmentView, ItemLook } from './look/view';
import type { GarmentPin } from '../contract';
import { LIVE, liveCategory, liveStiffness } from './runtime/live';
import type { GarmentCloth } from './runtime/liveCloth';
import { pinVertices } from './runtime/pins';
import { clothOfFabric, keyOfFabric } from './look/fabrics';

/** the outfit as worn by a DNA: each garment its version packed for the body's band, else itself fitted to the body,
 *  else (an age range set, an adult-only shape under 18) a stand-in (versions.ts), the base layer put on under 18, items
 *  with a problem left out */
export function wornBy(dna: HumanDNA, outfit: Outfit, library: readonly LibraryGarment[], garment: (id: string) => LibraryGarment | undefined): { worn: Outfit; issues: OutfitIssue[]; switches: AgeSwitch[] } {
  const aged = forWearer(outfit, { age: dna.body.age, sex: dna.body.sex }, library as LibraryGarment[]);
  const c = validateOutfit(aged.outfit, dna.body.age, (id) => { const g = garment(id); return g ? asManifest(g) : undefined; }, dna.body.sex);
  return { worn: c.worn, issues: c.issues, switches: aged.switches };
}

/** the pants under it all as the DNA has them, and none under a base layer's own bottom: briefs, a bikini's */
export function pantsUnder(dna: HumanDNA, worn: Outfit, garment: (id: string) => LibraryGarment | undefined): boolean {
  return pantsWorn(dna) && !worn.items.some((i) => i.slot === 'base' && fillsOf(garment(i.garment)?.category ?? 'base.top').includes('bottom'));
}

/** what the wardrobe's worker fits (a placed shoe is drawn on its own, the base layer by the figure) and how each
 *  fitted garment looks */
export function fitItems(worn: Outfit, lib: (id: string) => LibraryGarment | undefined): { fits: OutfitItem[]; items: WearItem[]; looks: ItemLook[] } {
  const fits = worn.items.filter((i) => i.garment !== BASE_LAYER_GARMENT && !lib(i.garment)?.placed);
  const items: WearItem[] = fits.map((i) => ({ id: i.garment, slot: i.slot, ...(i.tucked !== undefined ? { tucked: i.tucked } : {}), ...(i.rings ? { rings: i.rings } : {}), ...(i.drape && drapes(i.drape) ? { drape: { ...(i.stiffness !== undefined ? { soft: 1 - i.stiffness } : {}), ...i.drape } } : {}) }));
  const looks: ItemLook[] = fits.map((i) => ({ tint: i.tint as Record<string, RGB> | undefined, colours: i.colours, art: i.art, fabric: i.fabric, fabricScale: i.fabricScale, fabricColours: i.fabricColours }));
  return { fits, items, looks };
}

/** a fit drawn on the figure at garment level `level`: the garments, the pants' legs cut where they would show, the
 *  body's triangles the outfit hides */
export function showFit(st: HumanFigure, view: GarmentView, garments: FittedGarment[], hidden: Uint32Array, looks: ItemLook[], level: number, taken = false): void {
  view.show(garments, looks);
  // (the figure's cover and hide, unless it took them with a switch made in its body worker: figure.ts takeForm)
  if (!taken) {
    st.setPantsCover(garments, trimsPants(garments));
    st.setGarmentHide(hidden, GARMENT_LEVELS[level]);
  }
  view.setLevel(level);
  view.setHidden(st.garmentHiddenIndex());
}
/** the pants' legs cut where they would show under these garments: under shorts or trousers (a skirt's or a dress's
 *  keep theirs) */
export const trimsPants = (garments: readonly FittedGarment[]): boolean => garments.some((g) => g.manifest.category === 'bottom.shorts' || g.manifest.category === 'bottom.trousers');

/** a worn garment's cloth as the Garment tab's Physics shows it (ADR-0043): its stiffness (0 to 1), its weight (g/m²)
 *  and its wrinkles (0 to 2) now, and as made: its fabric's (the outfit's pick, else the one it was made in), else its
 *  recipe's stiffness, else its kind's */
export interface ClothRow {
  /** the library garment's id (the garment in hand's own) and its name */
  id: string; name: string;
  /** moved by the live cloth (a shoe, a hat, glasses: not) */
  live: boolean;
  /** a Bespoke top, made again on the wearer at its stiffness (ADR-0042) */
  remade: boolean;
  /** the garment in hand in Make (its edits the Make section's, not the outfit's) */
  inHand: boolean;
  /** its fabric's picker key, when it has one */
  fabric: string | null;
  /** as made: its fabric's, under what Make saved with it (`saved`: its recipe's cloth); the garment in hand's its
   *  fabric's (what it has now is saved with it) */
  made: { stiffness: number; weight: number; wrinkles: number; carry: { opening: boolean; rest: boolean }; pins: GarmentPin[] };
  saved: boolean;
  now: { stiffness: number; weight: number; wrinkles: number };
  /** what carries it by rule (its opening's band, named; its cloth resting on the shoulders), and its pins by hand with
   *  the render vertices they pin */
  opening: string | null;
  carry: { opening: boolean; rest: boolean };
  pins: GarmentPin[];
  mine: Uint32Array;
}

/** the garment in hand's own cloth (the window's Make: useMadeCloth) */
export interface InHandCloth { stiffness?: number; weight?: number; wrinkles?: number; carry?: { opening?: boolean; rest?: boolean }; pins?: GarmentPin[] }

/** each garment's cloth now (ClothRow): the outfit's stiffness, weight, wrinkles, rules and pins (the garment in hand's,
 *  Make's), else as made: what Make saved with it (its recipe's cloth; a fabric picked in the outfit over its stiffness
 *  and weight), else its fabric's (the outfit's pick, else the one it was made in), else its recipe's stiffness, else
 *  its kind's; the weight from the stiffness without a fabric (the window's driver's clothAgain). `idOf` a fitted
 *  garment's library id (a garment made again on the wearer is its library garment's), `inHand` the id of the one in
 *  Make's hand and `made` its cloth */
export function clothRows(fitted: readonly FittedGarment[], o: { worn: Outfit; garment: (id: string) => LibraryGarment | undefined; idOf: (g: FittedGarment) => string; inHand?: string | null; made?: InHandCloth }): ClothRow[] {
return fitted.map((g): ClothRow => {
    const id = o.idOf(g), lg = o.garment(id), item = o.worn.items.find((i) => i.garment === id);
    const inHand = !!o.inHand && o.inHand === id;
    const fabric = item?.fabric ?? (lg?.fabric ? keyOfFabric(lg.fabric) : null), fab = fabric ? clothOfFabric(fabric) : null;
    const p = lg?.recipe?.params.stiffness, recipe = typeof p === 'number' ? p : undefined;
    // (what Make saved with it: not the garment in hand's, whose own is in useMadeCloth and saved again)
    const rc = inHand ? undefined : lg?.recipe?.cloth, picked = item?.fabric !== undefined;
    // (a fabric picked in the outfit is that fabric's cloth; as made, the recipe's stiffness, tuned for its fabric)
    const stiffness = (picked ? fab?.stiffness : undefined) ?? recipe ?? (picked ? undefined : rc?.stiffness) ?? fab?.stiffness ?? liveStiffness(g.manifest.category, g.manifest.layer);
    const weight = (picked ? undefined : rc?.weight) ?? fab?.weight ?? Math.round(1000 * (LIVE.rhoSoft + (LIVE.rhoStiff - LIVE.rhoSoft) * stiffness));
    const asMade = { stiffness, weight, wrinkles: rc?.wrinkles ?? 1, carry: { opening: rc?.carry?.opening !== false, rest: rc?.carry?.rest !== false }, pins: rc?.pins ?? [] };
    const made = o.made ?? {}, own = inHand ? { stiffness: lg?.recipe?.block === 'bodice' ? undefined : made.stiffness, weight: made.weight, wrinkles: made.wrinkles, carry: made.carry, pins: made.pins } : item ?? {};
    const m = g.manifest, opening = m.openings.some((o) => o.name === 'neck') ? 'neckline' : m.openings.some((o) => o.name === 'waist') ? 'waistband' : null;
    // (an item's own rules and pins over the saved ones: its pins [] when it has none of the saved)
    const pins = own.pins ?? asMade.pins, carry = { ...asMade.carry, ...(own.carry ?? {}) };
    return {
      id, name: lg?.name ?? id, live: liveCategory(g.manifest.category), remade: lg?.recipe?.block === 'bodice', inHand, fabric,
      made: asMade, saved: !!rc, now: { stiffness: own.stiffness ?? stiffness, weight: own.weight ?? weight, wrinkles: own.wrinkles ?? asMade.wrinkles },
      opening, carry: { opening: carry.opening !== false, rest: carry.rest !== false }, pins,
      mine: pins.length ? pinVertices(g, pins).pins : new Uint32Array(0),
    };
  });
}

/** the live cloth's settings for each garment (undefined: not simulated), from its row: its stiffness and weight, its
 *  rules when one is off, its pins' render vertices */
export function clothOfRows(rows: readonly ClothRow[], fitted: readonly FittedGarment[]): (GarmentCloth | undefined)[] {
return rows.map((r, i) => {
    if (!r.live) return undefined;
    const by = r.pins.length ? pinVertices(fitted[i], r.pins) : null;
    return { stiffness: r.now.stiffness, weight: r.now.weight, ...(!r.carry.opening || !r.carry.rest ? { carry: { opening: r.carry.opening, rest: r.carry.rest } } : {}),
      ...(by ? { pins: by.pins, unpins: by.unpins } : {}) };
  });
}
