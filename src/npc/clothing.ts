// Clothing (the editor's people library, its Clothing tab; Kobina, 18 Oct 2026: "hair next, then clothing"): the
// colours everyone's clothes are dyed from (the simulation's palettes, wasm/accra-sim ped.rs P_*), what the street wears
// (Kobina, 31 Oct 2026: "In Accra most men wear t shirts and jeans, khakis of different colors. some wear shorts, beach
// shirt and shorts, suits, kaftan. rarely the funny African prints. that for women. even the women like to wear casual,
// non African print clothing too"): each outfit's share of its sex and the men's share, the share of the people at a
// beach in the beach's own clothes, and the Sketchfab dress's skirt length (the people's shader: src/npc/materials.ts
// uSkirt). Saved in the world edits (settings.clothing), read when street life starts; the simulation takes them for the
// people it dresses from then on.
// Cost: nothing a frame (a few numbers to the worker on a change; one uniform).
import type { SettingValue } from '../data/worldEdits';

/** the palettes, in the simulation's order (ped.rs P_*), with the colours as built */
export const PALETTES: { key: string; name: string; hint: string; colours: string[] }[] = [
  { key: 'tops', name: 'Tops', hint: 'Tees, tops and blouses.', colours: ['f2f0ea', 'e9e6dc', 'f6f4ee', 'd9382e', 'e8b820', '2f6fc0', '1f8a55', 'f08a24', 'e06a8c', '7a3fa0', '15161a', '3a3d44', '9aa4ae', '84c8e8', 'f4d95a', 'c4302a', '2a8a8a', 'b5651d', '6fbf73', 'e9e2c8'] },
  { key: 'bottoms', name: 'Bottoms', hint: 'Trousers, jeans and shorts.', colours: ['23324e', '2d4266', '4a6591', '16171a', '2a2c30', '8c7a56', 'b8a888', '55585e', '5a3a26', 'd8d2c2', '3c4a34', '1c2438'] },
  { key: 'dresses', name: 'Dresses and cloth', hint: 'Dresses, skirts, and kaba and slit (their prints are over these).', colours: ['d9382e', 'e8b820', '1f8a55', '2f6fc0', 'f08a24', '7a3fa0', 'e06a8c', 'f2f0ea', '15161a', '2a8a8a', 'c45a1e', '8a1c3a'] },
  { key: 'shirts', name: 'Shirts', hint: 'Office shirts.', colours: ['f4f3ee', 'f4f3ee', 'dfe8f2', 'bcd0e6', 'f0e2d4', 'e7dcee', 'd9e6d6', 'f3ecc6'] },
  { key: 'suits', name: 'Suits', hint: 'Office trousers, and an outer layer.', colours: ['1c1d21', '2d3036', '1d2536', '4b4e53', '3e4a5e', '6b5a48'] },
  { key: 'bags', name: 'Bags', hint: 'Bags and what is carried.', colours: ['16171a', '3a2416', '6a3f22', '9a2a24', '1d2b45', 'b89a72', '2e7a4e', 'd8cfc0'] },
  { key: 'trainers', name: 'Trainers', hint: 'Closed shoes of the casual and sports wear.', colours: ['f2f2ee', 'f2f2ee', '17181b', '17181b', 'c8281e', '2456a8', '7a7d82', '1f7a4a'] },
  { key: 'leather', name: 'Leather shoes', hint: 'The office\'s shoes.', colours: ['121214', '121214', '2e1b10', '6b4426'] },
  { key: 'flats', name: 'Flats', hint: 'A woman\'s closed flat shoes.', colours: ['121214', '121214', '8a1f24', 'a57a4c', '1d2b45', 'c9a23a', 'e9e6dc', '5a2a3a'] },
  { key: 'slides', name: 'Sandals and slides', hint: 'Open footwear.', colours: ['121214', '121214', '3a2416', '1f4f9a', 'b4322a', '1f7a4a', 'd85a8a', 'e9e6dc'] },
  { key: 'jeans', name: 'Jeans', hint: 'Jeans and denim shorts and skirts.', colours: ['1c2a4a', '22335a', '2d4266', '3d5680', '5b7aa6', '7f98bb', '18191d', '2e3036', '4f535b', '14203a'] },
  { key: 'chinos', name: 'Chinos and khakis', hint: 'Chinos, khakis and shorts.', colours: ['b59f74', 'cdb991', 'd8c9a8', 'a89e8a', '5d6340', '4a5233', '1f2a44', '6b4a2e', '9c7650', '7a7b7e', '3c3e44', '5e1f2a', '8a4524', 'e6dcc4', '18191c', '8fa9c4'] },
  { key: 'kaftans', name: 'Kaftans', hint: 'A kaftan\'s cloth (its trousers match).', colours: ['f2f0ea', 'f2f0ea', 'e8dcc0', '9cc0e0', '1f2c4f', '151618', '5a1b2a', '5e4030', '8a8d92', '5a6142', 'b8913c', '24438f', '1d5e62', 'c9b79a'] },
];

/** what the street wears, in the simulation's order (wasm/accra-sim ped.rs OUTFITS): what it is, a woman's, how common as
 *  built (percent of their sex), whether it is an African print */
export const OUTFIT_KINDS: { name: string; label: string; female: boolean; share: number; print?: boolean }[] = [
  { name: 'tee_jeans', label: 'T-shirt and jeans', female: false, share: 31 },
  { name: 'tee_chinos', label: 'T-shirt and chinos or khakis', female: false, share: 25 },
  { name: 'polo', label: 'Polo or collared shirt', female: false, share: 8 },
  { name: 'tee_shorts', label: 'T-shirt and shorts', female: false, share: 8 },
  { name: 'office', label: 'Office shirt and trousers', female: false, share: 8 },
  { name: 'kaftan', label: 'Kaftan', female: false, share: 6 },
  { name: 'beach_shirt', label: 'Beach shirt and shorts', female: false, share: 5 },
  { name: 'suit', label: 'Suit', female: false, share: 4 },
  { name: 'print_shirt', label: 'African print shirt', female: false, share: 3, print: true },
  { name: 'smock', label: 'Smock (fugu)', female: false, share: 2, print: true },
  { name: 'top_jeans', label: 'Top and jeans', female: true, share: 24 },
  { name: 'top_trousers', label: 'Top and trousers', female: true, share: 14 },
  { name: 'top_skirt', label: 'Blouse or top and skirt', female: true, share: 16 },
  { name: 'dress', label: 'Dress', female: true, share: 24 },
  { name: 'print_dress', label: 'African print dress', female: true, share: 8, print: true },
  { name: 'kaba', label: 'Kaba and slit', female: true, share: 7, print: true },
  { name: 'print_top', label: 'African print top', female: true, share: 4, print: true },
];
/** the share of the grown people who are men, as built */
export const MEN_DEFAULT = 0.5;

/** the street's bodies by variant name (the people library's pictures): what each comes in, whose (built here or a
 *  Sketchfab person), what is special */
export const BODIES: { name: string; label: string; own: boolean; female: boolean; beach?: boolean; skirt?: boolean }[] = [
  { name: 'm_tee', label: 'Tee and trousers', own: false, female: false },
  { name: 'f_dress', label: 'Dress', own: false, female: true },
  { name: 'm_shorts', label: 'Jersey and shorts', own: false, female: false },
  { name: 'f_casual', label: 'Top and jeans', own: false, female: true },
  { name: 'f_kaba', label: 'Kaba and slit', own: false, female: true },
  { name: 'm_shirt', label: 'Loose shirt', own: false, female: false },
  { name: 'f_skirt', label: 'Blouse and skirt', own: false, female: true },
  { name: 'm_office', label: 'Office wear', own: false, female: false },
  { name: 'lp_f_beach', label: 'Crop top and hot pants', own: true, female: true, beach: true },
  { name: 'lp_m_tee', label: 'The man (his garments)', own: true, female: false },
  { name: 'lp_f_casual', label: 'Top and trousers', own: true, female: true },
  { name: 'lp_f_dress', label: 'Dress, blouse and skirt', own: true, female: true, skirt: true },
];

export const BEACH_DEFAULT = 0.3;
export const SKIRT_DEFAULT = 1;

export const paletteKey = (k: number): string => `p_${PALETTES[k].key}`;
export const outfitKey = (name: string): string => `o_${name}`;

/** the shader's: the Sketchfab dress's skirt length (1 as made) */
export const skirtUniform = { value: SKIRT_DEFAULT };

const palettes: string[][] = PALETTES.map((p) => [...p.colours]);
let beach = BEACH_DEFAULT;
/** the outfits' shares by name, and the men's share */
const kinds = new Map<string, number>();
let men = MEN_DEFAULT;
/** where the simulation's numbers go (street life's worker; set when it starts): the palettes, and what the street wears */
let sink: { palette(k: number, c: Float32Array): void; wardrobe(w: Float32Array, men: number, beach: number): void } | null = null;

export function palette(k: number): string[] { return palettes[k]; }
export function beachShare(): number { return beach; }
export function skirt(): number { return skirtUniform.value; }
export function kindShare(name: string): number { return kinds.get(name) ?? OUTFIT_KINDS.find((o) => o.name === name)?.share ?? 0; }
export function menShare(): number { return men; }

/** a palette's colours from their saved form (hex without '#', comma-separated) */
export function parsePalette(v: SettingValue | undefined, k: number): string[] {
  if (typeof v !== 'string') return [...PALETTES[k].colours];
  const out = v.split(',').map((c) => c.trim().replace('#', '').toLowerCase()).filter((c) => /^[0-9a-f]{6}$/.test(c));
  return out.length ? out : [...PALETTES[k].colours];
}

function sendPalette(k: number): void {
  sink?.palette(k, new Float32Array(palettes[k].map((c) => parseInt(c, 16))));
}
function sendWardrobe(): void {
  sink?.wardrobe(new Float32Array(OUTFIT_KINDS.map((o) => kindShare(o.name))), men, beach);
}

export function setPalette(k: number, colours: string[]): void {
  palettes[k] = colours.length ? [...colours] : [...PALETTES[k].colours];
  sendPalette(k);
}
/** what the street wears from now on: each outfit's share by name (the rest as built), the men's share, the beach's
 *  share in its own clothes; and the dress's skirt length (at once) */
export function setClothes(shares: Map<string, number>, menShare: number, beachShare: number, skirtLength: number): void {
  kinds.clear();
  for (const [k, v] of shares) if (Number.isFinite(v)) kinds.set(k, Math.max(0, v));
  men = Math.max(0, Math.min(1, Number.isFinite(menShare) ? menShare : MEN_DEFAULT));
  beach = Math.max(0, Math.min(1, Number.isFinite(beachShare) ? beachShare : BEACH_DEFAULT));
  skirtUniform.value = Math.max(0.5, Math.min(1.6, Number.isFinite(skirtLength) ? skirtLength : SKIRT_DEFAULT));
  sendWardrobe();
}

/** street life's simulation takes these from now on (and has them at once) */
export function clothingTo(s: typeof sink): void {
  sink = s;
  for (let k = 0; k < PALETTES.length; k++) sendPalette(k);
  sendWardrobe();
}

/** what is saved of a clothing record (world edits' settings.clothing, the editor's Clothing row): an outfit's share by
 *  outfitKey, `men`, `beach`, `skirt` */
export function clothesOf(data: Record<string, unknown> | undefined): [Map<string, number>, number, number, number] {
  const shares = new Map<string, number>();
  for (const o of OUTFIT_KINDS) {
    const v = data?.[outfitKey(o.name)];
    if (typeof v === 'number' && Number.isFinite(v)) shares.set(o.name, v);
  }
  const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
  return [shares, num(data?.men, MEN_DEFAULT), num(data?.beach, BEACH_DEFAULT), num(data?.skirt, SKIRT_DEFAULT)];
}

/** the saved clothing (world edits' settings.clothing): palettes by paletteKey, and what clothesOf reads; the rest as built */
export function loadClothing(saved: Record<string, SettingValue> | undefined): void {
  for (let k = 0; k < PALETTES.length; k++) palettes[k] = parsePalette(saved?.[paletteKey(k)], k);
  setClothes(...clothesOf(saved));
  for (let k = 0; k < PALETTES.length; k++) sendPalette(k);
}
