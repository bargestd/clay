// The sea's pictures that are worked out and not loaded, as bytes: the noise its waves and its foam scroll (wasm/accra-sea noise.rs), and
// with the surf the plates of its foam and the torn water of the spray (froth.rs). Made in the water worker, which is ended after its
// answer (sea.ts seaPictures), so that what they are worked out with goes with it: made on the page they left its module a hundred
// megabytes larger for good, and held the page up for a third of a second.
export type SeaModule = typeof import('../../wasm/sea/accra_sea.js');

export interface PicturesRequest { pictures: true; noise?: boolean; froth?: boolean; film?: boolean }
/** `numbers`: the side of them all (texels), the gravity waves along it, their shift's slope a texel, the ripples along it */
export interface NoiseMade { numbers: Float64Array; gravity: Uint16Array<ArrayBuffer>; heights: Float32Array<ArrayBuffer>; ripples: Uint16Array<ArrayBuffer>; rippleHeight: Float32Array<ArrayBuffer>; pattern: Uint16Array<ArrayBuffer> }
/** `sizes`: the bubbles' side, the mats' and how many layers those have */
export interface FrothMade { sizes: readonly [number, number, number]; bubbles: Uint8Array<ArrayBuffer>; mats: Uint8Array<ArrayBuffer> }
export interface FilmMade { side: number; data: Uint8Array<ArrayBuffer> }
export interface Pictures { noise: NoiseMade | null; froth: FrothMade | null; film: FilmMade | null }

export function makePictures(k: SeaModule, m: PicturesRequest): Pictures {
  const [bubbles, mats, layers, film] = k.froth_sizes(), n = m.noise ? new k.SeaNoiseMade() : null;
  const noise = n && { numbers: n.numbers(), gravity: n.gravity(), heights: n.heights(), ripples: n.ripples(), rippleHeight: n.ripple_height(), pattern: n.pattern() } as NoiseMade;
  n?.free();
  return {
    noise,
    froth: m.froth ? { sizes: [bubbles, mats, layers], bubbles: k.froth_plate(0) as Uint8Array<ArrayBuffer>, mats: k.froth_plate(1) as Uint8Array<ArrayBuffer> } : null,
    film: m.film ? { side: film, data: k.froth_plate(2) as Uint8Array<ArrayBuffer> } : null,
  };
}

/** their bytes, to be handed over and not copied */
export function picturesBuffers(p: Pictures): ArrayBuffer[] {
  const { noise: n, froth: f, film } = p;
  return [...(n ? [n.gravity, n.heights, n.ripples, n.rippleHeight, n.pattern] : []), ...(f ? [f.bubbles, f.mats] : []), ...(film ? [film.data] : [])].map((a) => a.buffer);
}
