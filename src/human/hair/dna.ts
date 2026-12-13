// The DNA's hair (PROMPT §8): what the hair worker is asked to grow, and the colours, from a character's DNA.
//
// - **hair**: `slot` is one of Clay's street slots (`s0`..`s15`: its style, src/hair/slots.ts SLOT_DEFAULTS), a style's
//   id (his, or a child's of ours: styles.ts), or 'none'; '' is the age's default (a newborn's down, a toddler's curls
//   or wisps; none past four). Extra fields: `style` (an id, before `slot`), `settings` (his StyleSettings), `edits`
//   (his grooming).
// - **eyebrows**: `slot` one of his brow presets (BROW_PRESETS), 'none', or '' for his natural brows; extra `brows`,
//   his BrowParams over the preset. A small child's are faint.
// - **eyelashes**: strands always ('none' for none); extra `lashes`, his LashParams. (`cards` is the face's lash cards,
//   drawn when the strands are not: the far levels, a stage without the hair.)
// - **facialHair**: `slot` one of his beard presets (BEARD_PRESETS, with the moustache it is worn with), extra
//   `moustache` (a moustache preset), `beard` and `moustacheParams` (his numbers over them). Never on a child.
// - **Colour**: one melanin hair colour (his pigment model: eumelanin, pheomelanin's share, grey strands), the hair's own
//   (`hair.colour`) or the skin's and the age's when it has none; the brows, the lashes and the beard take it unless they
//   have their own and `colorFromHair` is off.
import { BEARD_PRESETS, BROW_PRESETS, DEFAULT_LASHES, MOUSTACHE_PRESETS, beardPreset, browPreset, moustachePreset, type FaceConfig } from '../../hair/vendor/head/face';
import { SLOT_DEFAULTS } from '../../hair/slots';
import type { HairColor } from '../../hair/vendor/hair/style';
import type { HairColour, HumanDNA } from '../dna.gen';
import type { HairOrder } from './runtime';
import type { HairScalp } from './protocol';
import { hairStyle } from './styles';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const extra = (r: unknown) => (r ?? {}) as Record<string, unknown>;
const colour = (c: HairColour | undefined): HairColor | null => (c && c.length >= 3 ? { melanin: clamp(c[0]), redness: clamp(c[1]), grey: clamp(c[2]) } : null);

/** no facial hair before this age (years) */
export const BEARD_FROM_AGE = 15;

/** the head's style id (null: none) */
export function styleOf(dna: HumanDNA): string | null {
  const e = extra(dna.hair);
  const asked = typeof e.style === 'string' && e.style ? e.style : dna.hair.slot;
  if (asked === 'none') return null;
  const slot = /^s(\d+)$/.exec(asked ?? '');
  if (slot) return SLOT_DEFAULTS[Number(slot[1])]?.style ?? null;
  if (asked && hairStyle(asked)) return asked;
  const age = dna.body.age;
  if (age < 1) return 'baby-fuzz';
  if (age < 4) return dna.skin.melanin > 0.45 ? 'baby-curls' : 'baby-wisps';
  return null;
}

/** the hair's colour: its own, or the skin's (darker skin, darker hair; fair skin, fair hair, warmer, redder with
 *  more pheomelanin), lighter in a small child, greying with age. The grey strands' share starts in the mid-thirties
 *  in fair skin and the mid-forties in the darkest (the onset by ancestry: Tobin & Paus 2001, the skin standing in for
 *  it), and is about a quarter twenty years on (Panhard et al. 2012: 45 to 65, mean cover 27%) */
export function hairColourOf(dna: HumanDNA): HairColor {
  const own = colour(dna.hair.colour);
  if (own) return own;
  const m = clamp(dna.skin.melanin), pheo = clamp(dna.skin.pheomelaninRatio), age = dna.body.age;
  const melanin = (m < 0.3 ? mix(0.3, 0.72, m / 0.3) : mix(0.72, 1, smooth(0.3, 0.75, m))) * mix(0.7, 1, smooth(0, 6, age));
  const redness = clamp(0.05 + 0.18 * (1 - smooth(0.2, 0.8, m)) + (pheo - 0.5) * 0.6 * (1 - m), 0, 0.8);
  const onset = mix(33, 44, smooth(0.3, 0.9, m));
  return { melanin, redness, grey: 0.8 * smooth(onset, onset + 50, age) };
}

/** whether the face's hair coils (a beard and brows go as the head's hair does: afro-textured styles, or the skin's
 *  guess without one) */
function coily(dna: HumanDNA, style: string | null): boolean {
  const s = style ? hairStyle(style) : undefined;
  if (s?.category === 'afro-men' || s?.category === 'afro-women' || style === 'baby-curls') return true;
  return !s && dna.skin.melanin > 0.55;
}

/** the face's hair (his FaceConfig) and what shows */
export function faceOf(dna: HumanDNA, style: string | null): { face: FaceConfig; show: HairOrder['show'] } {
  const age = dna.body.age;
  // brows
  const be = extra(dna.eyebrows);
  const browId = (typeof be.style === 'string' && be.style) || dna.eyebrows.slot || 'natural';
  const brows = { ...browPreset(BROW_PRESETS[browId] ? browId : 'natural'), ...(be.brows as object | undefined) };
  if (browId === 'none') brows.density = 0;
  // (a small child's are faint, fine and short; they fill in through childhood)
  if (age < 8) { const t = smooth(0, 8, age); brows.density *= mix(0.16, 1, t); brows.thickness *= mix(0.62, 1, t); brows.hairLength *= mix(0.45, 1, t); }
  // lashes
  const le = extra(dna.eyelashes);
  const lashes = { ...DEFAULT_LASHES, ...(le.lashes as object | undefined) };
  if (dna.eyelashes.slot === 'none') { lashes.length = 0; lashes.lower = 0; }
  // beard and moustache
  const fe = extra(dna.facialHair);
  const grown = age >= BEARD_FROM_AGE;
  const beardId = grown && dna.facialHair?.slot && BEARD_PRESETS[dna.facialHair.slot] ? dna.facialHair.slot : 'none';
  const beard = { ...beardPreset(beardId), ...(grown ? (fe.beard as object | undefined) : {}) };
  const mId = grown ? (typeof fe.moustache === 'string' && MOUSTACHE_PRESETS[fe.moustache] ? fe.moustache : BEARD_PRESETS[beardId]?.moustache ?? 'none') : 'none';
  const moustache = { ...moustachePreset(mId), ...(grown ? (fe.moustacheParams as object | undefined) : {}) };
  if (!grown) { beard.length = 0; moustache.length = 0; }
  const coil = coily(dna, style);
  beard.coil = moustache.coil = fe.coil === undefined ? coil : !!fe.coil;
  return {
    face: { beard, moustache, brows, lashes },
    show: { hair: !!style, sideburns: !!style, beard: beard.length > 0, moustache: moustache.length > 0, brows: brows.density > 0 },
  };
}

/** what the worker grows for this DNA (null: nothing at all: no hair, no brows, no lashes, no beard) */
export function hairOrderOf(dna: HumanDNA): HairOrder | null {
  const style = styleOf(dna);
  const { face, show } = faceOf(dna, style);
  const e = extra(dna.hair);
  if (!style && !show.brows && !show.beard && !show.moustache && face.lashes.length <= 0) return null;
  return {
    style,
    settings: (e.settings as HairOrder['settings']) ?? {},
    edits: (e.edits as HairOrder['edits']) ?? [],
    face, show, lod: 0, as: 'strands',
    ...(style ? { scalp: scalpOf(dna) } : {}),
  };
}

/** the scalp's own, from the hair's extra fields (`hairline`, `ears`, `sideburns`: HairScalp's); none: his */
export function scalpOf(dna: HumanDNA): HairScalp | undefined {
  const e = extra(dna.hair), o: HairScalp = {};
  if (e.hairline && typeof e.hairline === 'object') o.hairline = e.hairline as HairScalp['hairline'];
  if (e.ears && typeof e.ears === 'object') o.ears = e.ears as HairScalp['ears'];
  if (e.sideburns && typeof e.sideburns === 'object') o.sideburns = e.sideburns as HairScalp['sideburns'];
  return Object.keys(o).length ? o : undefined;
}

/** the dye (his: none, the tips, the top or all of it; a colour, a reach), from the hair's extra `dye` */
export interface HairDyeDna { mode: 'none' | 'tips' | 'top' | 'all'; color: string; reach: number }
export const DEFAULT_DYE: HairDyeDna = { mode: 'none', color: '#d9b36a', reach: 0.45 };
export function dyeOf(dna: HumanDNA): HairDyeDna | null {
  const d = extra(dna.hair).dye as Partial<HairDyeDna> | undefined;
  if (!d || !d.mode || d.mode === 'none') return null;
  return { ...DEFAULT_DYE, ...d };
}
/** the shine (his Look › Shine, 0..1), from the hair's extra `shine`; none: the style's own */
export function shineOf(dna: HumanDNA): number | null {
  const v = extra(dna.hair).shine;
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v) : null;
}

/** how much the hair darkens the skin under it (the scalp's tone and follicles, a beard's skin; his uScalpShade), from
 *  the hair's extra `scalpShade`, 0..1; none: 0, the skin bare under the strands (Kobina, 21 Nov 2026: "some darkening
 *  of the scalp in areas where there is hair … put it behind a slider and set it to 0 by default") */
export function scalpShadeOf(dna: HumanDNA): number {
  const v = extra(dna.hair).scalpShade;
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v) : 0;
}

/** the parts' own colours (his part order: beard, moustache, brows, sideburns, lashes, lower lashes; null the hair's) */
export function partColoursOf(dna: HumanDNA): (HairColor | null)[] {
  if (dna.colorFromHair) return [null, null, null, null, null, null];
  const f = colour(dna.facialHair?.colour), b = colour(dna.eyebrows.colour), l = colour(dna.eyelashes.colour);
  // (the sideburns' own, his: a colour on their shape; else the hair's)
  const sb = (extra(dna.hair).sideburns as { color?: HairColor } | undefined)?.color ?? null;
  return [f, f, b, sb, l, l];
}

/** a key for what the worker grows from (a change of it alone needs a new grow; the colour does not) */
export function hairKey(order: HairOrder | null): string {
  return order ? JSON.stringify(order) : 'none';
}
