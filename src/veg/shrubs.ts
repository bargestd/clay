// The shrubs' tables (28 Oct 2026, Kobina: "let's completely remake the shrubs ... about 15 shrubs ... all shapes and
// colors"). A shrub is species 5 (src/veg/species.ts) with a 4-bit kind: in the placement's x_hi byte above the
// position's 4 bits (pipeline vegetation.py), and in the instance record's third byte where a tree keeps its trunk's
// bend (bits 3-6; shrubs do not bend). The models are tools/veg/shrubs.mjs's (public/veg/shrubs.bin, in this order),
// drawn by src/render/shrubs.ts; the selector (wasm/accra-veg) lists them by kind.

export const SHRUB_SP = 5;
/** a shrub's model is drawn at this many times its record's scale: shrubs keep the size classes they have always had
 *  (pipeline vegetation.py: a crown of 0.9 to 2.3 m over the old model's 6.1, scales of 0.15 to 0.38), so packs, edits
 *  and road plantings made before the kinds draw the new models at their own size (about 1, give or take a half) */
export const SHRUB_SCALE = 3.8;
/** the kinds, in the order of tools/veg/shrubs.mjs KINDS */
export const SHRUB_KINDS = ['ti-red', 'ti-pink', 'dracaena', 'fern', 'hibiscus', 'bougainvillea', 'croton', 'ixora', 'roundleaf',
  'duranta', 'copperleaf', 'plantain', 'cassava', 'cocoyam', 'snake', 'guinea-grass'] as const;
export const N_SHRUB = SHRUB_KINDS.length;
/** what the editor and the overlay call them */
export const SHRUB_NAMES = ['Ti plant, red', 'Ti plant, pink', 'Dracaena (song of India)', 'Sword fern', 'Hibiscus', 'Bougainvillea', 'Croton',
  'Ixora', 'Round-leaf shrub', 'Golden duranta', 'Copperleaf', 'Plantain', 'Cassava', 'Cocoyam', 'Snake plant', 'Guinea grass'] as const;

/** kinds planted in gardens, compounds and along roads, and kinds that grow wild on open ground (pipeline vegetation.py
 *  deals them by the same lists; weights are how common each is) */
export const SHRUB_GARDEN: readonly (readonly [number, number])[] = [
  [0, 9], [1, 5], [2, 9], [3, 5], [4, 10], [5, 9], [6, 10], [7, 8], [8, 6], [9, 7], [10, 7], [11, 5], [12, 4], [13, 3], [14, 6],
];
export const SHRUB_WILD: readonly (readonly [number, number])[] = [[15, 34], [12, 12], [11, 8], [8, 14], [3, 8], [13, 6], [10, 3], [5, 3]];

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
/** a kind's colours (sRGB) and pattern; `flowers` / `bodies`: the colour that tone t (0..7) takes in slot 4 / slot 0 */
interface Look {
  body: Hex; body2: Hex; margin: Hex; vein: Hex; flower: Hex; eye: Hex; stem: Hex; dry: Hex;
  /** margin band (share of the half-width), vein strength, mottle of body2, transverse bands of body2 */
  a?: [number, number, number, number];
  /** gloss 0..1, dry tips (share of the length), lengthwise streaks of the margin colour, body2 at the base (share) */
  b?: [number, number, number, number];
  /** whole leaves in body2 (share), stems in the eye colour above this variation (petioles; 0 none), rings on stems,
   *  lateral veins (pairs along the leaf) */
  c?: [number, number, number, number];
  /** the impostor's colour: share of the flower colour in it */
  bloom?: number;
  flowers?: Hex[];
  bodies?: Hex[];
}

const LOOKS: readonly Look[] = [
  // ti red (Cordyline fruticosa): maroon-purple straps, a green base, pink-red edges, some green mottling; tan canes
  { body: '#6a1d3c', body2: '#46602a', margin: '#c43a62', vein: '#2a0a18', flower: '#c870a0', eye: '#e8c8d8', stem: '#7a6a52', dry: '#6e4a2a',
    a: [0.1, 0.45, 0.35, 0], b: [0.6, 0.05, 0.25, 0.3], c: [0.12, 0, 0.5, 0], bodies: ['#6a1d3c', '#561632', '#742236', '#5e2448', '#6e3228', '#521838', '#6a1d3c', '#7a3424'] },
  // ti pink: dark maroon with hot pink edges and streaks, many narrow leaves
  { body: '#64203f', body2: '#56303a', margin: '#f0508a', vein: '#300c1e', flower: '#f0508a', eye: '#f6d0e0', stem: '#6e5c48', dry: '#6a4628',
    a: [0.2, 0.35, 0.15, 0], b: [0.55, 0.04, 0.6, 0.12], c: [0.06, 0, 0.5, 0], bodies: ['#64203f', '#6c2246', '#5a1a38', '#70284a', '#64203f', '#561a36', '#6a2040', '#5e223c'] },
  // dracaena / song of India: green straps with broad yellow margins and fine stripes
  { body: '#3c6a1e', body2: '#5a7c26', margin: '#d8c23c', vein: '#2e5418', flower: '#e8e0c0', eye: '#f0e8d0', stem: '#7e6e4c', dry: '#7a5a2c',
    a: [0.32, 0.25, 0, 0], b: [0.55, 0.04, 0.3, 0], c: [0, 0, 0.6, 0], bodies: ['#3c6a1e', '#36621a', '#447224', '#3c6a1e', '#30581a', '#3c6a1e', '#466e20', '#3a661c'] },
  // sword fern: fresh green leaflets, a brown-green rachis, a few brown ones
  { body: '#5a8c2a', body2: '#4a7a22', margin: '#66962e', vein: '#4a6e20', flower: '#4a7a22', eye: '#4a7a22', stem: '#4e5a26', dry: '#7a5a2a',
    a: [0, 0.2, 0, 0], b: [0.35, 0.05, 0, 0], c: [0.08, 0, 0, 0], bodies: ['#4a7a22', '#44721e', '#528428', '#3e6c1e', '#4a7a22', '#507e24', '#467620', '#4a7a22'] },
  // hibiscus: dark glossy leaves, big flowers (tone: red, pink, orange, yellow, peach, white-pink, deep red, magenta)
  { body: '#22461a', body2: '#2c561e', margin: '#264c1c', vein: '#3c6826', flower: '#d0102a', eye: '#5a0010', stem: '#5a4a36', dry: '#7a5a2a',
    a: [0, 0.35, 0, 0], b: [0.85, 0, 0, 0], c: [0.04, 0, 0, 3], bloom: 0.1,
    flowers: ['#d0102a', '#f06e9a', '#f07a1c', '#f0c41c', '#f0a080', '#f4d4dc', '#a00818', '#c01e70'] },
  // bougainvillea: dark leaves, papery bracts (tone: magenta, purple, orange, white, red, pink, salmon, magenta)
  { body: '#2a4e1a', body2: '#365c20', margin: '#2a4e1a', vein: '#34581e', flower: '#c8148a', eye: '#f0e8c0', stem: '#5a4a2e', dry: '#7a5a2a',
    a: [0, 0.2, 0, 0], b: [0.5, 0, 0, 0], c: [0.03, 0, 0, 0], bloom: 0.26,
    flowers: ['#c8148a', '#9a2a9a', '#e8702a', '#eee4dc', '#c81a3a', '#f07cb0', '#f08c6c', '#d4208e'] },
  // croton: thick glossy leaves, green, yellow, orange, red and maroon, with yellow veins and spots
  { body: '#2e5a1c', body2: '#8a1810', margin: '#d8b41e', vein: '#e0bc22', flower: '#d8b41e', eye: '#d8b41e', stem: '#5a4030', dry: '#7a4a24',
    a: [0.07, 0.75, 0.55, 0], b: [0.9, 0, 0, 0], c: [0.45, 0, 0, 3.5], bloom: 0.08,
    bodies: ['#2e5a1c', '#3a5a18', '#28501a', '#6a5a14', '#2e5a1c', '#5a2414', '#2e5a1c', '#3a4a16'] },
  // ixora: small dark leathery leaves, round heads of florets (tone: red-orange, red, orange, yellow, pink, scarlet, coral, red)
  { body: '#1e3e18', body2: '#284c1a', margin: '#1e3e18', vein: '#2c5220', flower: '#e8401a', eye: '#90180c', stem: '#4a3a2a', dry: '#6a4a24',
    a: [0, 0.3, 0, 0], b: [0.8, 0, 0, 0], c: [0.03, 0, 0, 0], bloom: 0.12,
    flowers: ['#e8401a', '#d01818', '#f07018', '#f0b418', '#f07898', '#ff2a10', '#f06a4a', '#c81414'] },
  // the round-leaf shrub (his fourth picture): glossy mid-green, some leaves yellowing, grey stems
  { body: '#386a20', body2: '#c4ac2c', margin: '#386a20', vein: '#4a7a2a', flower: '#386a20', eye: '#386a20', stem: '#8a8476', dry: '#8a6a2a',
    a: [0, 0.18, 0, 0], b: [0.75, 0, 0, 0], c: [0.08, 0, 0, 2], bodies: ['#386a20', '#326220', '#407226', '#386a20', '#2e5c1c', '#3c6e22', '#386a20', '#42701e'] },
  // golden duranta: small lime-yellow leaves
  { body: '#a4b42c', body2: '#78982a', margin: '#a4b42c', vein: '#94a82e', flower: '#a4b42c', eye: '#a4b42c', stem: '#6a5a3a', dry: '#8a7a3a',
    a: [0, 0.1, 0.2, 0], b: [0.5, 0, 0, 0], c: [0.15, 0, 0, 0], bodies: ['#a4b42c', '#98aa2a', '#b0bc34', '#8aa42a', '#a4b42c', '#b4be30', '#9cb02c', '#a4b42c'] },
  // copperleaf (Acalypha): bronze to copper-red, mottled green and pink at the edges
  { body: '#7a2416', body2: '#3a4a1c', margin: '#d05e7a', vein: '#521810', flower: '#7a2416', eye: '#7a2416', stem: '#6a3a26', dry: '#6a3a1a',
    a: [0.07, 0.3, 0.7, 0], b: [0.55, 0, 0, 0], c: [0.1, 0, 0, 3], bodies: ['#7a2416', '#6a1c16', '#8a3218', '#5a2a14', '#7a2416', '#8a2420', '#6a2a18', '#7a2416'] },
  // plantain: bright green paddles, a pale midrib, browning torn edges; a green stem blotched dark
  { body: '#4a8826', body2: '#3a701e', margin: '#5a9430', vein: '#b0c460', flower: '#4a8826', eye: '#4a8826', stem: '#5e7c30', dry: '#7a5a30',
    a: [0, 0.4, 0, 0], b: [0.45, 0.12, 0, 0], c: [0.05, 0, 0.3, 14], bodies: ['#4a8826', '#448222', '#529030', '#40801e', '#4a8826', '#56922c', '#468424', '#4a8826'] },
  // cassava: dark green palmate lobes, red petioles, pale grey-brown knobbly stems
  { body: '#2e5a1e', body2: '#3c6a24', margin: '#2e5a1e', vein: '#7a9244', flower: '#2e5a1e', eye: '#a0282a', stem: '#7a6c58', dry: '#7a5a2a',
    a: [0, 0.45, 0, 0], b: [0.45, 0, 0, 0], c: [0.05, 0.84, 0.9, 0], bodies: ['#2e5a1e', '#34621e', '#28521a', '#3a6822', '#2e5a1e', '#305c1c', '#2e5a1e', '#365e20'] },
  // cocoyam: big heart leaves, pale veins, green petioles
  { body: '#3e6a24', body2: '#4a7a2c', margin: '#3e6a24', vein: '#9ab456', flower: '#3e6a24', eye: '#3e6a24', stem: '#4a6a28', dry: '#7a5a2a',
    a: [0, 0.6, 0, 0], b: [0.35, 0, 0, 0], c: [0.05, 0, 0, 6], bodies: ['#3e6a24', '#386222', '#46722a', '#3e6a24', '#34601e', '#42702a', '#3e6a24', '#3a6620'] },
  // snake plant: dark green swords with grey-green bands and yellow edges
  { body: '#26461e', body2: '#6a8850', margin: '#c8b43c', vein: '#1c3618', flower: '#26461e', eye: '#26461e', stem: '#26461e', dry: '#7a6a2a',
    a: [0.1, 0.1, 0, 0.75], b: [0.5, 0, 0, 0], c: [0, 0, 0, 0], bodies: ['#26461e', '#22401c', '#2c4e22', '#26461e', '#1e3c1a', '#2a4a20', '#26461e', '#24441e'] },
  // guinea grass: olive to straw-green blades, dry tips, tan plumes
  { body: '#687a2e', body2: '#8a8a3e', margin: '#687a2e', vein: '#7a8a38', flower: '#b09a60', eye: '#b09a60', stem: '#b0985a', dry: '#a88e58',
    a: [0, 0.15, 0.25, 0], b: [0.3, 0.3, 0, 0], c: [0.18, 0, 0, 0], bodies: ['#687a2e', '#5e7228', '#728232', '#7a8a3a', '#647626', '#6e7e30', '#5a6e26', '#808a40'] },
];

/** palette slots a row has (src/render/shrubs.ts reads them by number) */
export const SHRUB_SLOTS = 13;
const lin = (h: Hex): [number, number, number] => {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }) as [number, number, number];
};

/**
 * The palette as RGBA bytes: SHRUB_SLOTS wide, a row a kind and tone (kind * 8 + tone). Colours are the square roots of
 * linear colour (as the trees' tone table: 8 bits hold dark greens better that way); slots 8 to 10 are numbers 0..1
 * (the lateral veins' count over 16). Slots: 0 body, 1 body2, 2 margin, 3 vein, 4 flower, 5 eye / petiole, 6 stem,
 * 7 dry, 8 pattern A, 9 pattern B, 10 pattern C, 11 the impostor's sunlit colour, 12 its shaded colour.
 */
export function shrubPalette(): Uint8Array {
  const out = new Uint8Array(SHRUB_SLOTS * N_SHRUB * 8 * 4);
  const put = (row: number, slot: number, c: readonly number[], raw = false) => {
    const at = (row * SHRUB_SLOTS + slot) * 4;
    for (let k = 0; k < 4; k++) out[at + k] = Math.round(Math.min(1, Math.max(0, raw ? (c[k] ?? 0) : Math.sqrt(Math.min(1, c[k] ?? 1)))) * 255);
  };
  LOOKS.forEach((L, kind) => {
    for (let t = 0; t < 8; t++) {
      const row = kind * 8 + t;
      const body = lin(L.bodies?.[t] ?? L.body), flower = lin(L.flowers?.[t] ?? L.flower);
      const cols = [body, lin(L.body2), lin(L.margin), lin(L.vein), flower, lin(L.eye), lin(L.stem), lin(L.dry)];
      cols.forEach((c, s) => put(row, s, [...c, 1]));
      const a = L.a ?? [0, 0, 0, 0], b = L.b ?? [0.5, 0, 0, 0], c = L.c ?? [0, 0, 0, 0];
      put(row, 8, a, true); put(row, 9, b, true); put(row, 10, [c[0], c[1], c[2], c[3] / 16], true);
      // the impostor: the leaves' colour with their margins and second colour in it, and the flowers' share
      const m = Math.min(0.5, a[0] * 0.8), w2 = Math.min(0.5, c[0] * 0.6 + a[2] * 0.25 + a[3] * 0.35), bl = L.bloom ?? 0;
      const mix3 = [0, 1, 2].map((k) => ((body[k] * (1 - w2) + cols[1][k] * w2) * (1 - m) + cols[2][k] * m) * (1 - bl) + flower[k] * bl);
      // (a crown seen from afar is its leaves in their own shade as much as in the sun: darker and a little greyer than a
      // leaf, as the trees' impostor colours are)
      const l = 0.2126 * mix3[0] + 0.7152 * mix3[1] + 0.0722 * mix3[2];
      const far = mix3.map((v) => (v * 0.75 + l * 0.25) * 0.62);
      put(row, 11, [...far, 1]);
      put(row, 12, [...far.map((v) => v * 0.55), 1]);
    }
  });
  return out;
}
