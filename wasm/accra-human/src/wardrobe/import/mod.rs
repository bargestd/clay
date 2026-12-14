//! The importer's wasm side (Phase H, ADR-0024): what the TypeScript pipeline (`src/human/wardrobe/import/`) can't do
//! fast enough in JavaScript. The rest of §10 step 6 is the fit's own modules: bind, transfer_skin, repose, cages, hide,
//! and `WardrobeGarment::lod`, which writes a level.
//!
//!   reduce  H5  a level by half-edge collapses on the file's own UVs
//!   outer       a garment's street levels made again by Kobina's remesh: the editor level's outer surface, the
//!               remesh's input and its output as a level's cloth (Adam at scale, items 3 and 4, 14 Dec 2026)

pub mod outer;
pub mod reduce;

#[cfg(test)]
mod tests;
