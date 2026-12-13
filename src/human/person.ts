// The person's look from its DNA: what the Adam window's store put on its stage after each bake (moved from
// src/editor/human/model.ts, 6 Dec 2026, so a person made outside the window shows the same): the base layer under 18,
// the face's parts, the hair (head, face and body), the eyes, the mouth, the skin, the lines at rest, the muscles'
// definition and the far level's colours. The lash sets and the teeth's age were the Head mode's (head.ts).
import type { HumanDNA } from './dna.gen';
import type { HumanFigure } from './figure';
import { baseLayerRequired } from './contract';
import { dyeOf, hairColourOf, hairKey, hairOrderOf, partColoursOf, scalpShadeOf, shineOf, styleOf } from './hair/dna';
import { bodyHairColourOf, bodyHairKey, bodyHairOrderOf } from './hair/body';
import { bodyHairOrderAt, hairOrderAt, type BodyLevel } from './hair/lod';

/** the lash cards (MakeHuman's four sets) stand in until Phase 8 brings Clay's hair system's strand lashes */
export const LASH_CARDS = ['lashes-01', 'lashes-02', 'lashes-03', 'lashes-04'] as const;
/** the lash set a DNA shows: `eyelashes.cards` (kept as the hair reference's own field), the first set by default */
export function lashesOf(d: HumanDNA): string | null {
  const c = d.eyelashes.cards;
  if (c === 'none') return null;
  return typeof c === 'string' && (LASH_CARDS as readonly string[]).includes(c) ? c : LASH_CARDS[0];
}
/** teeth from half a year (mixed dentition waits for Phase 7) */
export const TEETH_FROM_AGE = 0.5;

/** what a figure's hair was last grown from (a new grow only when it changes): the head's and the face's, the body's */
export interface Grown { hair: string; bodyHair: string }

/** the DNA's hair onto the figure (src/human/hair/dna.ts): a new grow when what it grows from changed, the colour
 *  always (a uniform) */
export function showHair(s: HumanFigure, dna: HumanDNA, level: BodyLevel, grown: Grown): void {
  const order = hairOrderAt(hairOrderOf(dna), level), key = hairKey(order);
  if (key !== grown.hair) { grown.hair = key; s.setHair(order); }
  s.hair.setColour(hairColourOf(dna), partColoursOf(dna));
  s.hair.setShine(shineOf(dna));
  s.hair.setScalpShade(scalpShadeOf(dna));
  s.hair.setDye(dyeOf(dna));
  // the body's: the regions' (the DNA's, or the age's and the sex's), new strands when they change
  const body = bodyHairOrderAt(bodyHairOrderOf(dna), level), bkey = bodyHairKey(body);
  if (bkey !== grown.bodyHair) { grown.bodyHair = bkey; s.setBodyHair(body); }
  s.hair.setBodyColour(bodyHairColourOf(dna));
}

/** the DNA's look onto the figure */
export function showLook(s: HumanFigure, dna: HumanDNA, level: BodyLevel, grown: Grown): void {
  // (the minors safeguard, PROMPT §2: under 18 the base layer is always on; nothing else sets it)
  s.setBaseLayer(baseLayerRequired(dna.body.age));
  s.setParts({ lashes: lashesOf(dna), teeth: dna.body.age >= TEETH_FROM_AGE });
  showHair(s, dna, level, grown);
  s.setEyes(dna.eyes, dna.body.age);
  s.setMouth(dna.mouth, dna.skin, dna.body.age);
  s.setSkin(dna.skin, dna.body.age, dna.face.lips);
  // (the lines at rest are the skin's: a drag in Skin › Detail is look-only)
  s.setWrinkleAge(dna.body.age, dna.skin.wrinkles);
  s.setDefinition(dna.body);
  s.setFarLook(dna.skin, styleOf(dna) ? hairColourOf(dna) : null);
}
