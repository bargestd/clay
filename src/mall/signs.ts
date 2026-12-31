// What a shop is (shops.json), and the mall's own name. The signs are solid letters made in wasm/accra-mall (front.rs, letters.rs) from tools/mall/letters.py.
export const NAME = 'Chale City Mall';
/** `front`: its kind, its frame, its door, where along (left, centre, right), its sign, its head (fronts.ts) */
export interface Shop { id: string; name: string; slogan: string; trade: string; bg: string; fg: string; accent: string; face: string; mark: string; front: string }
