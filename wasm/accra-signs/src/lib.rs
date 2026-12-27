//! Road signs on High and Ultra (Kobina, 26 Dec 2026: "upgrade road signs in the game ... the surface material has to be
//! reflective ... support grime and rain stains"; docs/research/road-signs). Three parts, two users:
//!   mesh.rs    a sign's geometry at a level, once at load (the page);
//!   face.rs    a drawn face's four inks turned into a signed distance layer and its mips (src/workers/signs.worker.ts);
//!   select.rs  which signs are drawn at which level with which face layer, on a refresh (the page).
pub mod face;
pub mod mesh;
pub mod select;
