// The plants that grow in the grass (src/grass/settings.ts PLANT_KINDS), made in the grass worker by Rust
// (wasm/accra-grass plants.rs; the TypeScript it was is kept for the check, tools/grass/ts): each kind one model at
// two levels of detail (near: every leaf, petal and floret; far: a third of the leaves, larger, the flowers kept, for
// they are what reads at a distance), drawn instanced by src/render/grassPlants.ts. Geometry only, coloured by vertex
// (no texture, so no pixel is thrown away: an alpha-tested leaf costs the whole screen area it covers): leaves are
// strips folded along their midrib, drooping, toothed or lobed by their outline; stems are thin tubes; flowers are
// petals round an eye, florets in flat heads, puffs of stamens or trumpets. A flower vertex carries a shade instead of a
// colour (its alpha 255): the layer gives each plant one of its kind's colours.
//   Vertices: position (m, the plant's foot at the origin, y up), colour (linear rgb; a: 0 as it is, 255 a flower's
//   shade in r, 128 a flower's part in its own colour: an eye, a throat), sway (0 at the foot .. 1 at the tips: how far
//   the wind moves it). With the flowers off the layer drops every vertex whose alpha is not 0.

export interface PlantMesh {
  pos: Float32Array;
  nrm: Int8Array;
  col: Uint8Array;
  sway: Uint8Array;
  index: Uint16Array;
}
