// J6: a dressed street person's colours (ADR-0026): each colour class of their packed variant (dressed.ts
// DRESSED_CLASSES) from Clay's own palettes (clothing.ts PALETTES, as the people program tints its people: tops, jeans,
// chinos, shirts, suits, trainers, leather, flats, dresses, bottoms), by the outfit kind; the print only on a print
// outfit's (ADR-0015: a print is a traditional garment's own, never put on a casual or formal one), the print outfits
// worn by 1 in 40 of each sex (kindShares), and whether the person wears the kind's hat (an optional part, 1 in 3).
// Packed as 4 floats a class (RGB, linear), the TOP's fourth the print, the ACC's the hat: the crowd reads its four
// per-instance colours from it (crowd-bench: aTop, aBottom with the hat bit, aShoes, aOuter; the skin a uniform), which
// cost no texture fetch a vertex where a palette texture of a texel a class did (ADR-0026).
import { DRESSED_CLASSES, type DressedClass } from './dressed';

/** Clay's palettes by key (clothing.ts PALETTES: hex without '#'), as the people program has them */
export type Palettes = Record<string, string[]>;

/** which of Clay's palettes each class takes its colour from, by outfit kind (clothing.ts OUTFIT_KINDS' names) */
export const KIND_PALETTES: Record<string, Partial<Record<DressedClass, string>>> = {
  tee_jeans: { TOP: 'tops', BOTTOM: 'jeans', SHOES: 'trainers', ACC: 'tops' },
  tee_chinos: { TOP: 'tops', BOTTOM: 'chinos', SHOES: 'trainers' },
  polo: { TOP: 'tops', BOTTOM: 'chinos', SHOES: 'trainers' },
  tee_shorts: { TOP: 'tops', BOTTOM: 'chinos', SHOES: 'trainers', ACC: 'tops' },
  office: { TOP: 'shirts', BOTTOM: 'suits', SHOES: 'leather' },
  suit: { TOP: 'shirts', BOTTOM: 'suits', OUTER: 'suits', SHOES: 'leather' },
  top_jeans: { TOP: 'tops', BOTTOM: 'jeans', SHOES: 'flats' },
  top_trousers: { TOP: 'tops', BOTTOM: 'chinos', SHOES: 'flats' },
  // (Bespoke P7.1: the kinds drawn from its recipes; a skirt and a dress in the dresses' palette, the beach's shorts in
  // the bottoms', its shirt plain: a print is never put on it, ADR-0015)
  top_skirt: { TOP: 'tops', BOTTOM: 'dresses', SHOES: 'flats' },
  dress: { TOP: 'dresses', SHOES: 'flats' },
  beach_shirt: { TOP: 'tops', BOTTOM: 'bottoms', SHOES: 'trainers', ACC: 'tops' },
};
/** the classes no palette gives (sRGB hex): the base layer's knit, the soles, the trims */
const FIXED: Partial<Record<DressedClass, string>> = { KNIT: '9d9a95', DARK: '151618', WHITE: 'f2f0ea', SOLE: '2a2a2c', GOLD: 'c9a23a', OUTER: '2d3036', ACC: '9a2a24' };
/** the share of each sex the print outfits take on the Wardrobe's path (ADR-0015: 1 in 40, Kobina), and the hat worn
 *  when the kind has one */
export const PRINT_SHARE = 1 / 40;
export const HAT_SHARE = 1 / 3;

const lin = (hex: string): [number, number, number] => [0, 2, 4].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}) as [number, number, number];

/** sRGB 0..1 to linear */
const linOf = (rgb: [number, number, number]): [number, number, number] => rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
/** one of Clay's outfit kinds (clothing.ts OUTFIT_KINDS) */
export type OutfitKind = { name: string; female: boolean; share: number; print?: boolean };

/** each kind's chance among `offered` (one sex's, those packed): the print kinds together PRINT_SHARE, split by Clay's
 *  shares, the rest the remainder by theirs (ADR-0015; Clay's own shares stay as they are in Clay). A sex offered no
 *  print kind (none is packed yet) takes the rest whole, and offered only prints takes them whole */
export function kindShares(offered: OutfitKind[]): Map<string, number> {
  const prints = offered.filter((o) => o.print), rest = offered.filter((o) => !o.print);
  const sum = (a: OutfitKind[]) => a.reduce((s, o) => s + o.share, 0);
  const want = !prints.length ? 0 : !rest.length ? 1 : PRINT_SHARE;
  const out = new Map<string, number>();
  for (const o of prints) out.set(o.name, (want * o.share) / sum(prints));
  for (const o of rest) out.set(o.name, ((1 - want) * o.share) / sum(rest));
  return out;
}

/** a person's palette: 4 floats a class (linear RGB, and the TOP's print and the ACC's hat in alpha); `skin` linear;
 *  `print` whether the kind is a print outfit (clothing.ts OUTFIT_KINDS' print) */
export function personPalette(kind: string, palettes: Palettes, skin: [number, number, number], rnd: () => number, print = false,
  own?: { look?: Partial<Record<string, string>>; classColours?: Partial<Record<string, [number, number, number]>> }): Float32Array {
  // (`own`: what the packed record has of its own: a Wardrobe kind's palettes by class (its look), a uniform's colours
  // by class, sRGB as Clay's tints are; dressed.ts DressedRecord)
  const out = new Float32Array(DRESSED_CLASSES.length * 4), by = KIND_PALETTES[kind] ?? own?.look ?? {};
  const pick = (key: string | undefined) => { const p = key ? palettes[key] : undefined; return p?.length ? p[Math.floor(rnd() * p.length)] : undefined; };
  let bottom: string | undefined;
  DRESSED_CLASSES.forEach((c, i) => {
    let hex = c === 'SKIN' ? null : pick(by[c]) ?? FIXED[c] ?? 'ff00ff';
    // (a suit: the jacket the trousers' cloth)
    if (c === 'BOTTOM') bottom = hex ?? undefined;
    if (c === 'OUTER' && kind === 'suit' && bottom) hex = bottom;
    const fixed = own?.classColours?.[c];
    out.set(hex === null ? skin : fixed ? linOf(fixed) : lin(hex), 4 * i);
  });
  const top = DRESSED_CLASSES.indexOf('TOP'), acc = DRESSED_CLASSES.indexOf('ACC');
  out[4 * top + 3] = print ? 1 : 0;
  out[4 * acc + 3] = by.ACC && rnd() < HAT_SHARE ? 1 : 0;
  return out;
}
