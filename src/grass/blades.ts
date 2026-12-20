// A tile of grass blades for the blade rings (src/render/grass.ts), made in the grass worker by Rust (wasm/accra-grass
// make.rs Tile; the TypeScript it was is kept for the check, tools/grass/ts). A blade's vertices carry only which side of
// it they are on and which of its heights (the shader makes the shape: a leaf narrowing to its tip, or a seed stalk with
// its head), and the blade's place in the tile, the share of the density it stands at and a seed. Three shapes, by
// distance: near, seven vertices (three pairs and the tip, five triangles); then one triangle; far, a tuft of three
// blades on one foot (five vertices, three triangles: the base pair shared). A mown blade ends in a cut, two corners wide:
// near six vertices (it curves), then four.
//   The triangles are listed in the order of the blades' shares, lowest first, so a ring drawing fewer blades draws the
// first part of the list (setDrawRange): thinning a tile is drawing less of it, with nothing made again.

export type BladeShape = 'fine' | 'tri' | 'tuft' | 'cut' | 'cutfine';

export interface BladeTile {
  pos: Float32Array;
  blade: Float32Array;
  index: Uint16Array;
  /** blades (tufts) in it, and the indices each takes */
  count: number;
  per: number;
}
