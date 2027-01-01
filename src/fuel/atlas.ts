// The fuel stations' signs in one sheet, public/textures/fuel-signs.ktx2, drawn by tools/fuel/signs.mjs (which imports this file):
// 2048 x 4096 texels. Its upper half is 4 x 4 square cells of 512 (a company's mark; the prices, the notices), its lower half 2 x 8
// wide ones of 1024 x 256 (a company's name; the shops' names and the small signs, four to a cell). A drawing is a rectangle of one
// cell, in texels from the cell's top left; drawings that share a cell keep 16 apart, so the smaller mip levels do not run one into
// the next. A face shows one by its finish, 16 + the cell (0 to 15 square, 16 to 31 wide), and its uv
// (src/render/heroMaterial.ts). Plain data with no imports, so Node runs it as it is.

/** [cell, x0, y0, x1, y1] */
export type Rect = readonly [number, number, number, number, number];

/** the companies, in the order of their cells */
export const COMPANIES = ['boilmax', 'subtotal', 'snail', 'onestar', 'bushcat', 'allegedly', 'skimps', 'petrosorry', 'gulp', 'zzzen', 'topup', 'goodluck'] as const;
export type Company = (typeof COMPANIES)[number];

/** a whole square cell, a whole wide one, a quarter of a wide one (aspect 4) */
const square = (cell: number): Rect => [cell, 8, 8, 504, 504];
const wide = (cell: number): Rect => [16 + cell, 12, 8, 1012, 248];
const quarter = (cell: number, k: number): Rect => { const x = (k & 1) * 512, y = (k >> 1) * 128; return [16 + cell, x + 8, y + 8, x + 504, y + 120]; };

type MarkId = `${Company}-mark`;
type NameId = `${Company}-name`;
type ShopId = `${Company}-shop`;
const each = <K extends string>(f: (c: Company, k: number) => [K, Rect]): Record<K, Rect> => Object.fromEntries(COMPANIES.map(f)) as Record<K, Rect>;

export const DRAWINGS = {
  // the mark alone (square, clear round it) and the name with its mark (wide, clear round it)
  ...each<MarkId>((c, k) => [`${c}-mark`, square(k)]),
  ...each<NameId>((c, k) => [`${c}-name`, wide(k)]),
  // the prices by the road: three fuels in red figures, and in white; the notices on a column; what the far end of an island says
  'price-red': square(12) as Rect, 'price-white': square(13) as Rect, notices: square(14) as Rect, 'pump-face': square(15) as Rect,
  // the shops' names
  ...each<ShopId>((c, k) => [`${c}-shop`, quarter(12 + (k >> 2), k & 3)]),
  // the small signs
  entry: quarter(15, 0), exit: quarter(15, 1), service: quarter(15, 2), air: quarter(15, 3),
} as const satisfies Record<string, Rect>;

export type LogoId = keyof typeof DRAWINGS;

/** a cell's size in texels */
export const cellSize = (cell: number): [number, number] => (cell < 16 ? [512, 512] : [1024, 256]);

/** width / height of a drawing */
export function aspectOf(id: LogoId): number {
  const [, x0, y0, x1, y1] = DRAWINGS[id];
  return (x1 - x0) / (y1 - y0);
}
