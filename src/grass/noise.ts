// The blades' noise as a texture (src/render/grass.ts uGNoise), made once in the grass worker by Rust
// (wasm/accra-grass make.rs noise_texture): a lookup in the vertex
// shader in place of the hashing per vertex (the blades are bound by their vertices). 256 x 256 RGBA, repeating every
// 64 m of the world: red and green value noise eight cells across (8 m: the varieties' patches' warp), blue sixty-four
// (1 m: tufts), alpha twenty (3.2 m: mounds); each cell's corners hashed on the cell's place mod its count, so the
// texture tiles without a seam, eased to the second derivative.
export const NOISE_SIZE = 256;
/** metres one repeat of the texture covers */
export const NOISE_SPAN = 64;
