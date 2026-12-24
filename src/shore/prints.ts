// The shapes that are pressed into the sand (docs/research/sea-shore/03-interaction.md 4.3, 06-editable.md "Print shape"):
// each a picture (tools/shore/printbake.py, from the undersides of the game's own shoes, feet and hooves), and how it is
// laid: its length and width over the mark's own, how deep, how high its rim, how much the sand falls back into it. As the
// sand kinds: sixteen are made here, any can be changed or copied, and the copies deleted.
export interface PrintShapeRec {
  id: string;
  name: string;
  /** its picture's place in prints.bin */
  pic: number;
  length: number;
  width: number;
  depth: number;
  rim: number;
  /** the one it was copied from */
  from?: string;
}
const names = ['Trainer', 'Leather shoe', 'Flat sandal', 'Bare foot', 'Horse\'s hoof', 'Cattle\'s hoof', 'Dog\'s paw', 'Bird\'s foot', 'A drag', 'A dent',
  'Car tyre', 'Quad bike tyre', 'Motorbike tyre', 'A drop\'s crater', 'Plain, no pattern', 'Soft hollow'];
const ids = ['trainer', 'leather', 'flat', 'bare', 'hoof', 'cloven', 'paw', 'claw', 'smear', 'dent', 'car', 'quad', 'bike', 'drop', 'plain', 'hollow'];
export const PRINT_SHAPES: readonly PrintShapeRec[] = ids.map((id, pic) => ({ id, name: names[pic], pic, length: 1, width: 1, depth: 1, rim: 1 }));
/** what a mark whose shape is gone is drawn as: a plain dent */
export const PLAIN = 14;
export const PRINT_SHAPE_MOST = 48;
/** pictures in prints.bin, and one picture's size (texels across, along) */
export const PRINT_PICS = { n: 16, w: 64, h: 128 } as const;

const num = (v: unknown, d: number, lo: number, hi: number): number => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
/** the shapes as they stand: the sixteen, each as the world file has it changed, then the made ones */
export function shapesOf(saved: readonly PrintShapeRec[] | undefined): PrintShapeRec[] {
  const by = new Map(PRINT_SHAPES.map((s) => [s.id, s]));
  const clean = (r: PrintShapeRec): PrintShapeRec => {
    const d = by.get(r.id) ?? by.get(r.from ?? '') ?? PRINT_SHAPES[PLAIN];
    return { id: r.id, name: String(r.name || d.name), pic: Math.round(num(r.pic, d.pic, 0, PRINT_PICS.n - 1)), length: num(r.length, 1, 0.3, 3), width: num(r.width, 1, 0.3, 3), depth: num(r.depth, 1, 0, 3), rim: num(r.rim, 1, 0, 3), ...(r.from ? { from: r.from } : {}) };
  };
  const list = (saved ?? []).filter((r) => r && typeof r.id === 'string'), own = new Map(list.map((r) => [r.id, r]));
  return [...PRINT_SHAPES.map((s) => { const r = own.get(s.id); return r ? clean(r) : { ...s }; }), ...list.filter((r) => !by.has(r.id)).map(clean)].slice(0, PRINT_SHAPE_MOST);
}
/** what of them the world file keeps */
export const shapesToSave = (all: readonly PrintShapeRec[]): PrintShapeRec[] => all.filter((s, i) => i >= PRINT_SHAPES.length || (Object.keys({ ...PRINT_SHAPES[i], ...s }) as (keyof PrintShapeRec)[]).some((f) => String(PRINT_SHAPES[i][f]) !== String(s[f])));

/** the table the marks are made with in Rust (wasm/accra-shore prints.rs SHAPE floats each) */
export function shapeTable(all: readonly PrintShapeRec[]): Float32Array {
  const t = new Float32Array(all.length * 6);
  all.forEach((s, i) => t.set([s.pic, s.length, s.width, s.depth, s.rim, 0], i * 6));
  return t;
}
/** how many prints are kept by how many are told a frame (Quality.shorePrints): those of Low lie on the ground as pictures,
 *  the others can come back into the window when the camera does */
export const printsKept = (told: number): number => (told <= 0 ? 0 : told <= 8 ? 64 : told <= 24 ? 1024 : told <= 64 ? 4096 : 8192);
/** how long a print lasts (s): about a quarter of an hour (Kobina, 22 Dec 2026) */
export const PRINT_LIFE = 900;
