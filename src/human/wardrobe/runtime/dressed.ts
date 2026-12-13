// J6: the street's dressed people as packed (tools/human/wardrobe/street_pack.mjs; ADR-0026): each archetype variant in
// each outfit kind the library dresses, a mesh a street level, read here for the people program (and crowd-bench).
// public/data/v1/npc/human/dressed/index.json lists them; each <variant>.<kind>.bin is
//   "HDRS", u32 version (1), u32 the header's bytes, the header (JSON: the levels, the arrays' names, each level's
//   vertex and index counts), then each level's arrays in the header's order, each 4-aligned:
//   position f32×3 (the street rest), normal i8×4 (×127), skinIndex u8×4 (the street's 18 bones), skinWeight u8×4
//   (/255, summing to 255), cls u8 (CLASSES), opt u8 (1: an optional part, a hat, shown by a bit a person), rowTri
//   u16×3 and rowBary u16×2 (/65535: the level vertices the identity row is carried from, and the weights on the
//   second and third), index u32.

/** a vertex's colour class: the skin, the base layer's knit, then the tint slots' classes (TintClass) */
export const DRESSED_CLASSES = ['SKIN', 'KNIT', 'TOP', 'BOTTOM', 'SHOES', 'OUTER', 'ACC', 'DARK', 'WHITE', 'SOLE', 'GOLD'] as const;
export type DressedClass = (typeof DRESSED_CLASSES)[number];

export interface DressedLevel {
  name: 'near' | 'middle' | 'far';
  vertices: number;
  position: Float32Array; normal: Int8Array; skinIndex: Uint8Array; skinWeight: Uint8Array;
  cls: Uint8Array; opt: Uint8Array; rowTri: Uint16Array; rowBary: Uint16Array; index: Uint32Array;
}

/** a level's record in index.json: how it was made */
export interface DressedLevelRecord {
  /** mesh: every garment drawn; mixed: some painted on the body; paint: all painted (the far level) */
  mode: 'mesh' | 'mixed' | 'paint';
  triangles: number; vertices: number; budget: number; within: boolean;
  bodyTriangles: number; bodyRemoved: number; garmentTriangles: number;
  painted: string[]; leftOff?: string[]; reduced?: string[]; pushed: number;
}
export interface DressedRecord {
  variant: string; kind: string; sex: 'm' | 'f'; band: string; minor: boolean;
  garments: { id: string; tucked: boolean | null; optional: boolean }[];
  /** the shoes' stance (J5): each foot's pitch (radians, about x) and the hips' lift (m), for the clip */
  heel: { pitch: [number, number]; lift: number; shoe: string } | null;
  levels: Record<'near' | 'middle' | 'far', DressedLevelRecord>;
  file: string; bytes: number;
  /** a uniform's (the police's, the railway's): `police`, `rail` */
  police?: boolean; rail?: boolean;
  /** a Wardrobe kind's, and the railway's shoes: which of Clay's palettes each class takes its colour from */
  look?: Partial<Record<string, string>>;
  /** the railway's: its own colour by class (sRGB 0..1, as Clay's tints are), its uniform's set's */
  classColours?: Partial<Record<string, [number, number, number]>>;
}
export interface DressedIndex {
  version: 1; classes: string[]; budget: Record<string, number>;
  /** Clay's outfit kinds (clothing.ts OUTFIT_KINDS) the library dresses, and those it can't yet */
  kinds: Record<string, { label: string; female: boolean; share: number }>;
  unpacked: Record<string, { label: string; female: boolean; share: number; why: string }>;
  combos: DressedRecord[];
}

const ARRAYS = { position: [Float32Array, 3], normal: [Int8Array, 4], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4], cls: [Uint8Array, 1], opt: [Uint8Array, 1],
  rowTri: [Uint16Array, 3], rowBary: [Uint16Array, 2], index: [Uint32Array, 0] } as const;

export function readDressed(buf: ArrayBuffer): DressedLevel[] {
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HDRS') throw new Error('dressed: not HDRS');
  if (dv.getUint32(4, true) !== 1) throw new Error(`dressed: version ${dv.getUint32(4, true)}, this reads 1`);
  const hl = dv.getUint32(8, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, hl))) as { levels: DressedLevel['name'][]; arrays: (keyof typeof ARRAYS)[]; counts: { vertices: number; indices: number }[] };
  const pad = (x: number) => (x + 3) & ~3;
  let off = pad(12 + hl);
  return head.levels.map((name, li) => {
    const c = head.counts[li], out: Record<string, unknown> = { name, vertices: c.vertices };
    for (const a of head.arrays) {
      const [T, k] = ARRAYS[a], n = k ? k * c.vertices : c.indices;
      if (off + n * T.BYTES_PER_ELEMENT > buf.byteLength) throw new Error(`dressed: ${name}.${a} past the end`);
      out[a] = new T(buf.slice(off, off + n * T.BYTES_PER_ELEMENT));
      off += pad(n * T.BYTES_PER_ELEMENT);
    }
    return out as unknown as DressedLevel;
  });
}
