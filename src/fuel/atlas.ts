// The fuel stations' logo atlas, public/textures/fuel-logos.png, drawn by tools/fuel/logos.mjs (which imports this
// file): 4 x 8 cells of 256 px. A drawing is a rectangle of one cell, in pixels from the cell's top left; drawings that
// share a cell keep 8 px apart, so the smaller mip levels do not run one into the next. The kit (src/gen/fuel/kit.ts)
// maps a face's uv onto a drawing, and the face's finish 16 + cell picks the cell in the shader
// (src/render/heroMaterial.ts). Plain data with no imports, so Node runs it as it is.

/** [cell, x0, y0, x1, y1] */
export type Rect = readonly [number, number, number, number, number];

/** a whole cell for a drawing of aspect `a` (width / height), centred, 8 px in from the edges */
const full = (cell: number, a: number): Rect =>
  a >= 1 ? [cell, 8, 128 - 120 / a, 248, 128 + 120 / a] : [cell, 128 - 120 * a, 8, 128 + 120 * a, 248];
/** the fourth `j` of a cell, for a name in one line (aspect 4) */
const line = (cell: number, j: number): Rect => [cell, 8, 2 + 64 * j, 248, 62 + 64 * j];

export const DRAWINGS = {
  // GOIL (after Kobina's photographs): the swirl and the name in a line for the canopy's tube, the swirl over the name
  // on the dispensers, the stacks of the blade signs (dark lettering on the totem, white on the entry and exit signs),
  // the LED prices, the shop and card lines, and the entry and exit words standing up
  goil: [0, 8, 8, 248, 83],
  'goil-dsp': [0, 8, 96, 88, 196],
  'goil-blade': [1, 4, 4, 124, 196],
  'goil-blade-w': [1, 132, 4, 252, 196],
  'goil-price': full(2, 1.6),
  'goil-info': full(3, 1.13),
  entry: [4, 8, 8, 56, 248],
  exit: [4, 72, 8, 120, 248],
  // TotalEnergies, Star Oil, Shell, as before
  total: full(5, 3.0),
  'total-totem': full(6, 1.0),
  star: full(7, 4.0),
  'star-totem': full(8, 1.1),
  shell: full(9, 1.0),
  'price-red': full(10, 1.3),
  'price-white': full(11, 1.0),
  excellium: full(12, 3.0),
  'star-price': full(13, 1.0),
  mart: full(14, 2.7),
  // the generic kit's names, four to a cell
  puma: line(15, 0), allied: line(15, 1), engen: line(15, 2), frimps: line(15, 3),
  petrosol: line(16, 0), goodness: line(16, 1), topoil: line(16, 2), pacific: line(16, 3),
  glory: line(17, 0), fraga: line(17, 1), zen: line(17, 2), gulf: line(17, 3),
  unionoil: line(18, 0), lucky: line(18, 1), benab: line(18, 2), compass: line(18, 3),
  agapet: line(19, 0), infin: line(19, 1), maxxon: line(19, 2), nasona: line(19, 3),
} satisfies Record<string, Rect>;

export type LogoId = keyof typeof DRAWINGS;

/** width / height of a drawing */
export function aspectOf(id: LogoId): number {
  const [, x0, y0, x1, y1] = DRAWINGS[id];
  return (x1 - x0) / (y1 - y0);
}
