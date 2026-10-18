// Clothing (the editor's people library, its Clothing tab; Kobina, 18 Oct 2026: "hair next, then clothing"): the
// colours everyone's clothes are dyed from (the simulation's palettes, wasm/accra-sim ped.rs P_*), and the street's
// outfits (its people variants: the ones built here and Kobina's Sketchfab ones): how common each is, how often it
// comes in a print, the share of the people at a beach in the beach's own clothes, and the Sketchfab dress's skirt
// length (the people's shader: src/npc/materials.ts uSkirt). Saved in the world edits (settings.clothing), read when
// street life starts; the simulation takes the colours and the outfits for the people it dresses from then on.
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
];

/** the street's outfits by variant name: what it is, whose (built here or a Sketchfab person), what is special */
export const OUTFITS: { name: string; label: string; own: boolean; female: boolean; beach?: boolean; skirt?: boolean }[] = [
  { name: 'm_tee', label: 'Tee and trousers', own: false, female: false },
  { name: 'f_dress', label: 'Dress', own: false, female: true },
  { name: 'm_shorts', label: 'Jersey and shorts', own: false, female: false },
  { name: 'f_casual', label: 'Top and jeans', own: false, female: true },
  { name: 'f_kaba', label: 'Kaba and slit', own: false, female: true },
  { name: 'm_shirt', label: 'Loose shirt', own: false, female: false },
  { name: 'f_skirt', label: 'Blouse and skirt', own: false, female: true },
  { name: 'm_office', label: 'Office wear', own: false, female: false },
  { name: 'lp_f_beach', label: 'Crop top and hot pants', own: true, female: true, beach: true },
  { name: 'lp_m_tee', label: 'Tee and trousers', own: true, female: false },
  { name: 'lp_f_casual', label: 'Top and trousers', own: true, female: true },
  { name: 'lp_f_dress', label: 'Dress', own: true, female: true, skirt: true },
];

export interface OutfitParams {
  /** how common, against the other outfits (1 as built: all alike) */
  weight: number;
  /** the share of its prints as built that stay (1 all, 0 none) */
  print: number;
}
export const OUTFIT_DEFAULT: OutfitParams = { weight: 1, print: 1 };
export const BEACH_DEFAULT = 0.3;
export const SKIRT_DEFAULT = 1;

export const paletteKey = (k: number): string => `p_${PALETTES[k].key}`;
export const outfitKey = (name: string): string => `o_${name}`;

/** the shader's: the Sketchfab dress's skirt length (1 as made) */
export const skirtUniform = { value: SKIRT_DEFAULT };

const palettes: string[][] = PALETTES.map((p) => [...p.colours]);
const outfits = new Map<string, OutfitParams>();
let beach = BEACH_DEFAULT;
/** where the simulation's numbers go (street life's worker; set when it starts): the palettes, and the outfits in the
 *  order of the variants it was given */
let sink: { palette(k: number, c: Float32Array): void; outfits(w: Float32Array, p: Float32Array, beach: number): void; names: string[] } | null = null;

export function palette(k: number): string[] { return palettes[k]; }
export function outfit(name: string): OutfitParams { return outfits.get(name) ?? OUTFIT_DEFAULT; }
export function beachShare(): number { return beach; }
export function skirt(): number { return skirtUniform.value; }

/** a palette's colours from their saved form (hex without '#', comma-separated) */
export function parsePalette(v: SettingValue | undefined, k: number): string[] {
  if (typeof v !== 'string') return [...PALETTES[k].colours];
  const out = v.split(',').map((c) => c.trim().replace('#', '').toLowerCase()).filter((c) => /^[0-9a-f]{6}$/.test(c));
  return out.length ? out : [...PALETTES[k].colours];
}

function sendPalette(k: number): void {
  sink?.palette(k, new Float32Array(palettes[k].map((c) => parseInt(c, 16))));
}
function sendOutfits(): void {
  if (!sink) return;
  sink.outfits(new Float32Array(sink.names.map((n) => outfit(n).weight)), new Float32Array(sink.names.map((n) => outfit(n).print)), beach);
}

export function setPalette(k: number, colours: string[]): void {
  palettes[k] = colours.length ? [...colours] : [...PALETTES[k].colours];
  sendPalette(k);
}
export function setOutfits(map: Map<string, OutfitParams>, beachShare: number, skirtLength: number): void {
  outfits.clear();
  for (const [k, v] of map) outfits.set(k, { ...v });
  beach = Math.max(0, Math.min(1, beachShare));
  skirtUniform.value = Math.max(0.5, Math.min(1.6, skirtLength));
  sendOutfits();
}

/** street life's simulation takes these from now on (and has them at once): `names` its variants in its order */
export function clothingTo(s: typeof sink): void {
  sink = s;
  for (let k = 0; k < PALETTES.length; k++) sendPalette(k);
  sendOutfits();
}

/** the saved clothing (world edits' settings.clothing): palettes by paletteKey, an outfit's [weight, print] by
 *  outfitKey, `beach` and `skirt`; the rest as built */
export function loadClothing(saved: Record<string, SettingValue> | undefined): void {
  for (let k = 0; k < PALETTES.length; k++) palettes[k] = parsePalette(saved?.[paletteKey(k)], k);
  const map = new Map<string, OutfitParams>();
  for (const o of OUTFITS) {
    const a = saved?.[outfitKey(o.name)];
    if (Array.isArray(a)) map.set(o.name, { weight: Number(a[0] ?? 1), print: Number(a[1] ?? 1) });
  }
  setOutfits(map, Number(saved?.beach ?? BEACH_DEFAULT), Number(saved?.skirt ?? SKIRT_DEFAULT));
  for (let k = 0; k < PALETTES.length; k++) sendPalette(k);
}
