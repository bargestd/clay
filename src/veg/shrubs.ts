// The shrubs' tables (28 Oct 2026, Kobina: "let's completely remake the shrubs ... about 15 shrubs ... all shapes and
// colors"; remade again as thirty on 4 Nov 2026: "if < 30, make 30 of them. high quality and beautiful", then the banana
// and the monstera, thirty-two, every value of the kind's five bits). A shrub is
// species 5 (src/veg/species.ts) with a 5-bit kind: in the instance record's third byte from bit 3, where a tree keeps
// its trunk's bend and a seed bit (shrubs do not bend). The pipeline (vegetation.py) deals the first sixteen into the
// placement's x_hi byte above the position's 4 bits, and the page deals the other fourteen among them by patch
// (shrubKindDealt). The models are tools/veg/shrubs.mjs's (public/veg/shrubs.bin, in this order), textured from the
// painted atlas (tools/veg/shrubtex.ts), drawn by src/render/shrubs.ts; the selector (wasm/accra-veg) lists them by kind.

export const SHRUB_SP = 5;
/** a shrub's model is drawn at this many times its record's scale: shrubs keep the size classes they have always had
 *  (pipeline vegetation.py: a crown of 0.9 to 2.3 m over the old model's 6.1, scales of 0.15 to 0.38), so packs, edits
 *  and road plantings made before the kinds draw the new models at their own size (about 1, give or take a half) */
export const SHRUB_SCALE = 3.8;
/** the kinds, in the order of tools/veg/shrubs.mjs KINDS */
export const SHRUB_KINDS = ['ti-red', 'ti-pink', 'dracaena', 'fern', 'hibiscus', 'bougainvillea', 'croton', 'ixora', 'roundleaf',
  'duranta', 'copperleaf', 'plantain', 'cassava', 'cocoyam', 'snake', 'guinea-grass', 'allamanda', 'oleander', 'barbados', 'lantana',
  'heliconia', 'canna', 'areca', 'sago', 'agave', 'caladium', 'cornplant', 'elephant-grass', 'siam-weed', 'calotropis', 'banana', 'monstera'] as const;
export const N_SHRUB = SHRUB_KINDS.length;
/** some kinds stand in more than one shape (30 Dec 2026, Kobina: "proper variations like we have for the palm plants"): shapes after the kinds in shrubs.bin, tools/veg/shrubs.mjs; which one a
 *  plant takes is its seed's, or, a bird of paradise, its colour's (wasm/accra-veg `shape`): the table there and this list are one */
export const SHRUB_SHAPES = ['fern-2', 'fern-3', 'plantain-2', 'plantain-3', 'banana-2', 'banana-3', 'strelitzia', 'strelitzia-2'] as const;
/** every shrub model drawn, in the selector's order */
export const SHRUB_MODELS: readonly string[] = [...SHRUB_KINDS, ...SHRUB_SHAPES];
/** a heliconia of these colours (the last two) is a bird of paradise */
export const SHRUB_HELICONIA = 20, STRELITZIA_TONE = 6;
/** what the editor and the overlay call them */
export const SHRUB_NAMES = ['Ti plant, red', 'Ti plant, pink', 'Dracaena (song of India)', 'Sword fern', 'Hibiscus', 'Bougainvillea', 'Croton',
  'Ixora', 'Round-leaf shrub', 'Golden duranta', 'Copperleaf', 'Plantain', 'Cassava', 'Cocoyam', 'Snake plant', 'Guinea grass', 'Allamanda',
  'Oleander', 'Pride of Barbados', 'Lantana', 'Heliconia, bird of paradise', 'Canna lily', 'Areca palm', 'Sago palm', 'Agave', 'Caladium', 'Corn plant (dracaena)',
  'Elephant grass', 'Siam weed', 'Sodom apple (calotropis)', 'Banana', 'Monstera'] as const;

/** kinds planted in gardens, compounds and along roads, and kinds that grow wild on open ground (pipeline vegetation.py
 *  deals them by the same lists; weights are how common each is) */
export const SHRUB_GARDEN: readonly (readonly [number, number])[] = [
  [0, 9], [1, 5], [2, 9], [3, 5], [4, 10], [5, 9], [6, 10], [7, 8], [8, 6], [9, 7], [10, 7], [11, 5], [12, 4], [13, 3], [14, 6],
  [16, 6], [17, 5], [18, 4], [19, 4], [20, 4], [21, 5], [22, 7], [23, 4], [24, 3], [25, 4], [26, 5], [30, 2], [31, 5],
];
export const SHRUB_WILD: readonly (readonly [number, number])[] = [[15, 34], [12, 12], [11, 8], [8, 14], [3, 8], [13, 6], [10, 3], [5, 3],
  [27, 22], [28, 24], [29, 8], [19, 8]];

/** the banana: a town tree is one, rarely (src/gen/vegetation.ts), as well as the kind a hand or a road may plant */
export const SHRUB_BANANA = 30;
/** of every 1024 street and small trees, this many are bananas instead (Kobina, 4 Nov 2026: "very rare") */
export const BANANA_IN_1024 = 10;

/** the kinds the pipeline does not deal yet (it writes four bits: the first sixteen), dealt here among its
 *  own by patch: a garden kind gives way to a new garden kind in some patches, a wild one to a new wild kind, so
 *  neighbours still share a kind. `u`: a hash of the plant's 30 m patch and its stored kind, 0..1 */
export const NEW_GARDEN: readonly (readonly [number, number])[] = [[16, 6], [17, 5], [18, 4], [19, 3], [20, 4], [21, 5], [22, 7], [23, 4], [24, 3], [25, 4], [26, 5], [31, 5]];
export const NEW_WILD: readonly (readonly [number, number])[] = [[27, 10], [28, 12], [29, 4], [19, 4]];
export function shrubKindDealt(stored: number, u: number): number {
  const wild = stored === 15 || stored === 8, garden = stored <= 2 || stored === 4 || stored === 6 || stored === 7 || stored === 9 || stored === 14;
  if (wild && u < 0.5) return shrubKindOf(u / 0.5, NEW_WILD);
  if (garden && u < 0.42) return shrubKindOf(u / 0.42, NEW_GARDEN);
  return stored;
}

/** both, for shrubs placed before the pipeline dealt kinds (most stand on open ground) */
export const SHRUB_ANY: readonly (readonly [number, number])[] = [...SHRUB_WILD.map(([k, w]) => [k, w * 1.5] as const), ...SHRUB_GARDEN];

/** a kind from a hash (0..1) by one of the lists' weights */
export function shrubKindOf(u: number, list: readonly (readonly [number, number])[] = SHRUB_GARDEN): number {
  let tot = 0;
  for (const [, w] of list) tot += w;
  let x = u * tot;
  for (const [k, w] of list) { if ((x -= w) < 0) return k; }
  return list[list.length - 1][0];
}

type Hex = string;

/** palette slots a row has (src/render/shrubs.ts reads them by number) */
export const SHRUB_SLOTS = 13;
const lin = (h: Hex): [number, number, number] => {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }) as [number, number, number];
};

/** a kind's tones: `far` its colour from afar (the impostor's, before shade), `bloom` the flowers' share of that,
 *  `flowers` what its tinted parts (petals, bracts, a caladium's heart) take at each tone */
interface Look30 { far: Hex; bloom?: number; flowers?: readonly Hex[] }
const RED_PINK = ['#d0102a', '#f06e9a', '#f07a1c', '#f0c41c', '#f0a080', '#f4d4dc', '#a00818', '#c01e70'];
/** in the order of SHRUB_KINDS */
const LOOKS30: readonly Look30[] = [
  { far: '#5a1e32' }, { far: '#6a2848' }, { far: '#5a7a2a' }, { far: '#4f8a28' },
  { far: '#28501c', bloom: 0.1, flowers: RED_PINK },
  { far: '#2e521c', bloom: 0.32, flowers: ['#c8148a', '#9a2a9a', '#e8702a', '#eee4dc', '#c81a3a', '#f07cb0', '#f08c6c', '#d4208e'] },
  { far: '#5a5a1c' },
  { far: '#22441a', bloom: 0.14, flowers: ['#e8401a', '#d01818', '#f07018', '#f0b418', '#f07898', '#ff2a10', '#f06a4a', '#c81414'] },
  { far: '#35661f' }, { far: '#9aae2a' }, { far: '#6e2416' }, { far: '#457f24' }, { far: '#2e5a1e' }, { far: '#3c6c24' }, { far: '#2c4a20' }, { far: '#6a7a2e' },
  { far: '#2a541c', bloom: 0.14, flowers: ['#f2c414', '#f0b80c', '#f6d040', '#f2c414', '#e8a80c', '#f2c414', '#a8508a', '#f6d84a'] },
  { far: '#30502a', bloom: 0.2, flowers: ['#f080a8', '#f4ece8', '#d02a4a', '#f4b0c4', '#f09080', '#e05080', '#f6f0ec', '#f080a8'] },
  { far: '#3c6a24', bloom: 0.25, flowers: ['#f04a10', '#e01e10', '#f0b010', '#f07010', '#e83a14', '#f05a10', '#f0c020', '#d81a1a'] },
  { far: '#2e5420', bloom: 0.2, flowers: ['#f0609a', '#e83a2a', '#f08a1a', '#a050c0', '#f2ece4', '#f2c418', '#f07090', '#d83030'] },
  { far: '#336e24', bloom: 0.1, flowers: ['#e01e1e', '#f04a14', '#f08a10', '#e01e1e', '#f04a6a', '#f0c418', '#d8141e', '#e83a14'] },
  { far: '#3e6a2a', bloom: 0.15, flowers: ['#e01e1e', '#f07010', '#f2c414', '#f07090', '#e83a14', '#ff3a1a', '#f08a10', '#f2d040'] },
  { far: '#56902e' }, { far: '#22441a' }, { far: '#6a8a7c' },
  { far: '#4a7a30', bloom: 0.4, flowers: ['#f080a0', '#d82a4a', '#f2eeec', '#f4b8c8', '#e05a7a', '#f0f4e8', '#f080a0', '#c8203a'] },
  { far: '#3a6a20' }, { far: '#4e7626' }, { far: '#3f7026' }, { far: '#80987e' }, { far: '#4a8a2a' }, { far: '#244c1c' },
];
/** the kinds with petals, bracts or hearts in their tone's own colour */
export const SHRUB_FLOWERS: readonly boolean[] = LOOKS30.map((l) => !!l.flowers);
/** each tone's leaf tint: a stand's own greens, a little apart */
const TINTS: readonly (readonly [number, number, number])[] = [[1, 1, 1], [0.92, 1, 0.9], [1.06, 1.03, 0.94], [0.96, 0.96, 1], [1, 1.04, 0.92], [0.9, 0.95, 0.9], [1.04, 1, 0.98], [0.97, 1.02, 1.02]];

/**
 * The palette as RGBA bytes: SHRUB_SLOTS wide, a row a kind and tone (kind * 8 + tone), square roots of linear colour
 * (8 bits hold dark greens better that way). Slots: 0 the leaf tint (stored so that the shader's x 1.6 gives the
 * multiplier), 4 the colour of the tinted parts (petals, bracts), 11 and 12 the impostor's sunlit and shaded colour
 * (src/render/vegetation.ts farMaterial); the others unused.
 */
export function shrubPalette(): Uint8Array {
  const out = new Uint8Array(SHRUB_SLOTS * N_SHRUB * 8 * 4);
  const put = (row: number, slot: number, c: readonly number[]) => {
    const at = (row * SHRUB_SLOTS + slot) * 4;
    for (let k = 0; k < 4; k++) out[at + k] = Math.round(Math.min(1, Math.max(0, Math.sqrt(Math.min(1, c[k] ?? 1)))) * 255);
  };
  LOOKS30.forEach((L, kind) => {
    for (let t = 0; t < 8; t++) {
      const row = kind * 8 + t, flower = lin(L.flowers?.[t] ?? L.far), leaf = lin(L.far), bl = L.bloom ?? 0;
      put(row, 0, [...TINTS[t].map((v) => v / 1.6), 1]);
      put(row, 4, [...flower, 1]);
      const mix3 = [0, 1, 2].map((k) => leaf[k] * (1 - bl) + flower[k] * bl);
      const l = 0.2126 * mix3[0] + 0.7152 * mix3[1] + 0.0722 * mix3[2];
      const far = mix3.map((v) => (v * 0.75 + l * 0.25) * 0.62);
      put(row, 11, [...far, 1]);
      put(row, 12, [...far.map((v) => v * 0.55), 1]);
    }
  });
  return out;
}
