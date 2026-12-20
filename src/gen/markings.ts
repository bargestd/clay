// Road markings as the editor edits them (Kobina, 3 Dec 2026: "I also can't quite edit road markings"): the styles a
// marking may be painted in, the decal each is drawn as (src/gen/roads.ts markingDecal, the decal shader in
// src/render/roadMaterial.ts), the width each starts at, and the city's own look of its marking lines (the road pack's
// mk_* lines: pipeline pack.py LINE_KIND). Shared by the generation workers (src/gen/roads.ts) and the editor
// (src/editor/modules/markings.tsx, src/editor/panels/marking.tsx); nothing here runs in a frame.
import { hash32, rand01 } from '../core/hash';
import type { MarkStyle } from '../data/worldEdits';

/** the road pack's marking line kinds (pack.py LINE_KIND mk_*; src/gen/roads.ts LK): an arrow's type is its width byte
 *  over ten, the others' width in decimetres */
export const MARK_LK = { centreDash: 20, centreSolid: 21, laneDash: 22, edge: 23, stop: 24, zebra: 25, arrow: 27 } as const;
/** whether a road pack line kind is a marking the editor edits (the ruts, 26, are the ground's, not paint) */
export const isMarkLine = (lk: number): boolean => (lk >= MARK_LK.centreDash && lk <= MARK_LK.zebra) || lk === MARK_LK.arrow;

/** the decal kinds a marking is drawn as (the decal vertex's kind byte; src/gen/roadKinds.ts DK has 1 to 16). For 1 to
 *  6 and 17 to 22 the size byte's low 2 bits are the colour (0 white, 1 yellow, 2 a concrete joint), its bits 2 to 7 the
 *  kind's own number: custom dashes' dash (0.25 m units, the gap in the seed byte, 0.25 m units), a hatched area's
 *  stripes' width (0.05 m units). 17 to 19: two lines in one ribbon, each a third of its width, a third apart (18 the
 *  w < 0 half dashed 3 m in 9 m, the w > 0 half solid; 19 the other way round). 20: a hatched area's triangles, u along
 *  its main axis and w across it in metres. 21: give-way triangles along a ribbon, pointing to w = -1 */
export const MDK = { dash: 1, solid: 2, laneDash: 3, edge: 4, stop: 5, zebra: 6, arrow: 14, double: 17, dashSolid: 18, solidDash: 19, hatch: 20, giveWay: 21, customDash: 22 } as const;

/** the styles, as Properties and the Draw Marking tool list them */
export const MARK_STYLES: readonly { id: MarkStyle; label: string; hint: string }[] = [
  { id: 'solid', label: 'Solid line', hint: 'One unbroken line (no overtaking, a lane\'s edge)' },
  { id: 'dash', label: 'Centre dashes (3 m in 9 m)', hint: 'A road\'s centre line: 3 m of paint, 6 m of gap' },
  { id: 'laneDash', label: 'Lane dashes (3 m in 12 m)', hint: 'Between two lanes one way: 3 m of paint, 9 m of gap' },
  { id: 'customDash', label: 'Dashes (your lengths)', hint: 'Dashes of the length, and gaps of the length, set below' },
  { id: 'double', label: 'Double solid', hint: 'Two solid lines: Width is both lines and the gap between them' },
  { id: 'dashSolid', label: 'Dashed beside solid', hint: 'Dashes on the left of the way the line runs, a solid line on its right' },
  { id: 'solidDash', label: 'Solid beside dashed', hint: 'A solid line on the left of the way the line runs, dashes on its right' },
  { id: 'edge', label: 'Edge line', hint: 'The solid line along a carriageway\'s edge' },
  { id: 'stop', label: 'Stop line', hint: 'A wide line across a lane where traffic stops' },
  { id: 'zebra', label: 'Zebra crossing', hint: 'Draw it across the road: Width is how deep the crossing is along the road' },
  { id: 'giveWay', label: 'Give-way triangles', hint: 'A row of triangles across a lane, pointing to the left of the way it is drawn' },
  { id: 'hatch', label: 'Hatched area', hint: 'A closed outline filled with diagonal stripes (a ghost island): Width is the stripes\'' },
  { id: 'arrow', label: 'Arrow', hint: 'A lane arrow from its tail to its tip, the way traffic goes' },
];
export const MARK_STYLE_IDS = new Set<string>(MARK_STYLES.map((s) => s.id));
/** the arrows' types (an arrow's `arrow` is its place here + 1), as the decal shader draws them */
export const ARROW_TYPES = ['Straight', 'Left', 'Right', 'Straight and left', 'Straight and right', 'Left and right'] as const;
export const MARK_COLOURS = ['White', 'Yellow'] as const;

/** a city line's own style (null: not a marking the editor edits) */
export function styleOfLine(lk: number): MarkStyle | null {
  switch (lk) {
    case MARK_LK.centreDash: return 'dash';
    case MARK_LK.centreSolid: return 'solid';
    case MARK_LK.laneDash: return 'laneDash';
    case MARK_LK.edge: return 'edge';
    case MARK_LK.stop: return 'stop';
    case MARK_LK.zebra: return 'zebra';
    case MARK_LK.arrow: return 'arrow';
    default: return null;
  }
}

/** the decal kind a style is drawn as */
export function decalOf(style: MarkStyle): number {
  switch (style) {
    case 'solid': return MDK.solid;
    case 'dash': return MDK.dash;
    case 'laneDash': return MDK.laneDash;
    case 'customDash': return MDK.customDash;
    case 'double': return MDK.double;
    case 'dashSolid': return MDK.dashSolid;
    case 'solidDash': return MDK.solidDash;
    case 'edge': return MDK.edge;
    case 'stop': return MDK.stop;
    case 'zebra': return MDK.zebra;
    case 'giveWay': return MDK.giveWay;
    case 'hatch': return MDK.hatch;
    case 'arrow': return MDK.arrow;
  }
}

/** the thin lines (one line of paint); the twin ones are two lines in one ribbon */
const THIN = new Set<MarkStyle>(['solid', 'dash', 'laneDash', 'customDash', 'edge']);
const TWIN = new Set<MarkStyle>(['double', 'dashSolid', 'solidDash']);
/** styles whose way matters (which side is dashed, where the triangles point, where the arrow goes) */
export const DIRECTED = new Set<MarkStyle>(['dashSolid', 'solidDash', 'giveWay', 'arrow']);
/** the styles drawn along a line (a hatched area is a closed outline) */
export const isLineStyle = (s: MarkStyle): boolean => s !== 'hatch';

/**
 * The width a marking is painted at (m): `given` when it has one, else its style's own, taking a city line's width where
 * the style is of its kind (a centre line restyled as another thin line keeps its width, as a double line three times it:
 * each line as wide as it was). `own` and `cityW`: the city line's style and width (none: a drawn marking); `arrow`: an
 * arrow's type (a straight one is narrower).
 */
export function markWidth(style: MarkStyle, given: number | undefined, own: MarkStyle | null, cityW: number, arrow: number): number {
  if (given !== undefined && given > 0) return given;
  const thin = own && THIN.has(own) && cityW > 0 ? cityW : 0;
  if (THIN.has(style)) return thin || (style === 'edge' ? 0.15 : 0.12);
  if (TWIN.has(style)) return 3 * (thin || 0.12);
  switch (style) {
    case 'stop': return own === 'stop' && cityW > 0 ? cityW : 0.4;
    case 'zebra': return own === 'zebra' && cityW > 0 ? cityW : 3;
    case 'giveWay': return 0.6;
    case 'hatch': return 0.3;
    default: return arrow === 1 ? 0.9 : 2.2;
  }
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** the paint's wear (0 fresh .. 1 worn) as the decal's fade byte: fresh 255, worn 30% (the city's range) */
export const fadeOfWear = (w: number): number => Math.round(255 * (1 - 0.7 * clamp01(w)));
/** a fade byte as wear (0 fresh .. 1 worn) */
export const wearOfFade = (f: number): number => clamp01((1 - f / 255) / 0.7);

/** how worn the city painted its line `k` (the line's index in its road pack) in block ci,cj, as src/gen/roads.ts lays
 *  it (an arrow 40% to 100% bright, a line 30% to 100%), as the decal's fade byte */
export function cityFade(k: number, ci: number, cj: number, arrow: boolean): number {
  const seed = hash32((Math.imul(ci, 4099) ^ Math.imul(cj, 131)) >>> 0);
  return arrow ? cityArrowFade(k, seed) : Math.round(255 * (0.3 + 0.7 * rand01(hash32((k + seed) >>> 0), 7)));
}

/** ... an arrow's, by the block's seed */
export const cityArrowFade = (k: number, seed: number): number => Math.round(255 * (0.4 + 0.6 * rand01(hash32((k + seed) >>> 0), 5)));

/** custom dashes' dash and gap as the decal has them (0.25 m steps; a dash 0.25 to 15.75 m, a gap 0 to 63.75 m) */
export const dashUnits = (dash: number | undefined): number => Math.max(1, Math.min(63, Math.round((dash ?? 3) / 0.25)));
export const gapUnits = (gap: number | undefined): number => Math.max(0, Math.min(255, Math.round((gap ?? 6) / 0.25)));
/** a hatched area's stripes' width as the decal has it (0.05 m steps, 0.05 to 3.15 m) */
export const stripeUnits = (w: number): number => Math.max(1, Math.min(63, Math.round(w / 0.05)));
/** the decal's size byte for a style: the colour, and custom dashes' dash or a hatched area's stripes above it (an
 *  arrow's is its type) */
export function sizeByte(style: MarkStyle, colour: number, width: number, dash: number | undefined, arrow: number): number {
  if (style === 'arrow') return Math.max(1, Math.min(6, Math.round(arrow)));
  const c = colour & 3;
  if (style === 'customDash') return c | (dashUnits(dash) << 2);
  if (style === 'hatch') return c | (stripeUnits(width) << 2);
  return c;
}
