// The hair's LOD handshake (PROMPT §8, §11.1; ADR-0012): the hair switches level in step with the body. The body's
// level (the street's levels, §11.1) picks what every kind of hair draws as, from one table, so no hair keeps a finer
// level than its body or drops to a coarser one before it:
//
//   level    head hair                                      lashes, brows, beard        body hair
//   editor   Clay's strands (the hair system's finest)      strands                     strands, terminal and vellus
//   close    Clay's cards, by the screen from LOD 0         strands                     strands, terminal only (0.6)
//   near     the street's cards within Quality.hairCards,   lashes, brows: the skin's   none: baked into the skin or
//            dissolving out; the scalp map beyond (the      paint; beard: the cards'    nothing, as the gate decides
//            editor shows Clay's coarsest cards for them)   (the face kit's at runtime)
//   middle   the scalp map (Clay's LOD 3 stand-in at most)  the skin's paint            none
//   far      the scalp map: the hair's colour on the skin   the skin's paint (the far   none
//                                                           skin is colour per vertex:
//                                                           baked into it, for nothing)
//
// The skin's hair paint (paint.ts: the scalp's tint, the brows' and the beard's shadow) is on at every level that has
// hair: it is what the cards stand on, and all that is left of them further out (the street's scalp map does the same).
// The brows' and the beard's paint stay to the farthest level: a bearded face at 100 m is still a bearded face, and the
// far skin's colour per vertex (ADR-0011) takes them as it takes the scalp's, at no cost.
// Body hair at near and beyond is nothing until the gate shows room for an albedo-and-normal overlay (Phase 10).
import type { BodyHairOrder } from './body';
import type { HairOrder } from './runtime';

export const BODY_LEVELS = ['editor', 'close', 'near', 'middle', 'far'] as const;
export type BodyLevel = (typeof BODY_LEVELS)[number];

export interface HairAtLevel {
  /** the head's hair: Clay's strands; Clay's cards from `lod` (finer by the screen never); the street's baked cards;
   *  or the scalp map alone */
  head: { as: 'strands' | 'cards' | 'street' | 'scalp'; lod: number };
  /** the lashes, brows, moustache and beard: strands, or the skin's paint alone */
  face: 'strands' | 'paint' | 'none';
  /** the body's hair: its strands (the share of the terminal hairs kept, the vellus or not), or none */
  body: { as: 'strands' | 'none'; terminal: number; vellus: boolean };
}

export const HAIR_AT: Readonly<Record<BodyLevel, HairAtLevel>> = {
  editor: { head: { as: 'strands', lod: 0 }, face: 'strands', body: { as: 'strands', terminal: 1, vellus: true } },
  close: { head: { as: 'cards', lod: 0 }, face: 'strands', body: { as: 'strands', terminal: 0.6, vellus: false } },
  near: { head: { as: 'street', lod: 2 }, face: 'paint', body: { as: 'none', terminal: 0, vellus: false } },
  middle: { head: { as: 'scalp', lod: 3 }, face: 'paint', body: { as: 'none', terminal: 0, vellus: false } },
  far: { head: { as: 'scalp', lod: 3 }, face: 'paint', body: { as: 'none', terminal: 0, vellus: false } },
};

/** the head's and face's order at a level. The head's style is grown at every level (the skin's scalp paint is made
 *  from it), at the level's cards, and drawn only where headDrawnAt says; the street's cards are the runtime's
 *  (src/hair/street.ts, the slot's hair.bin), and the editor shows Clay's coarsest cards in their place */
export function hairOrderAt(o: HairOrder | null, level: BodyLevel): HairOrder | null {
  if (!o) return null;
  // (the face's hair is grown wherever the skin paints it, and drawn where faceDrawnAt says)
  const at = HAIR_AT[level], face = at.face !== 'none';
  return {
    ...o,
    show: { ...o.show, beard: face && o.show.beard, moustache: face && o.show.moustache, brows: face && o.show.brows },
    face: face ? o.face : { ...o.face, lashes: { ...o.face.lashes, length: 0 } },
    as: at.head.as === 'strands' ? 'strands' : 'cards',
    lod: Math.max(o.lod, at.head.as === 'strands' || at.head.as === 'cards' ? at.head.lod : 3),
    faceCards: at.face === 'paint',
  };
}

/** whether the face's strands are drawn at a level (beyond: the skin's paint of the brows and the beard alone) */
export function faceDrawnAt(level: BodyLevel): boolean { return HAIR_AT[level].face === 'strands'; }

/** whether the head's grown hair is drawn at a level (beyond: the skin's scalp paint alone) */
export function headDrawnAt(level: BodyLevel): boolean { return HAIR_AT[level].head.as !== 'scalp'; }

/** the body's hair at a level (null: none) */
export function bodyHairOrderAt(o: BodyHairOrder | null, level: BodyLevel): BodyHairOrder | null {
  const at = HAIR_AT[level].body;
  if (!o || at.as === 'none') return null;
  if (at.terminal === 1 && at.vellus) return o;
  const regions = { ...o.regions };
  for (const k of Object.keys(regions) as (keyof typeof regions)[]) regions[k] = { ...regions[k], density: regions[k].density * at.terminal };
  return { ...o, regions, vellus: at.vellus ? o.vellus : 0 };
}
